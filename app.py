# CRITICAL: Set environment variables BEFORE any TensorFlow/MediaPipe imports
import os
os.environ["TF_ENABLE_ONEDNN_OPTS"] = "0"
os.environ["OMP_NUM_THREADS"] = "1"
os.environ["TF_NUM_INTEROP_THREADS"] = "1"
os.environ["TF_NUM_INTRAOP_THREADS"] = "1"
os.environ["TF_CPP_MIN_LOG_LEVEL"] = "2"  # Suppress TF warnings

from flask import Flask, render_template, Response, request, jsonify, session
import cv2
import threading
import time
import sys
import traceback
import logging
import uuid
import numpy as np

# Set up logging
logging.basicConfig(level=logging.DEBUG, 
                   format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
                   handlers=[logging.StreamHandler()])
logger = logging.getLogger(__name__)

# Import attempt with error handling
try:
    from pose_estimation.estimation import PoseEstimator
    from exercises.loader import get_available_exercises, get_exercise_info
    logger.info("Successfully imported pose estimation modules")
except ImportError as e:
    logger.error(f"Failed to import required modules: {e}")
    traceback.print_exc()
    sys.exit(1)

from db.workout_logger import WorkoutLogger
from exercises.workout import Workout
from exercises.form import grade
from werkzeug.local import LocalProxy
from werkzeug.utils import secure_filename

database = WorkoutLogger()

logger.info("Setting up Flask application")
app = Flask(__name__)
app.secret_key = os.environ.get("SECRET_KEY") or database.session_key()

camera = None
workouts = {}
registry_lock = threading.Lock()


@app.before_request
def identify_browser():
    if request.endpoint not in ("health", "static") and "browser_id" not in session:
        session["browser_id"] = uuid.uuid4().hex
        session.permanent = True


def current_workout():
    key = session["browser_id"]
    with registry_lock:
        if key not in workouts:
            path = database.db_path + "." + key + ".db"
            logger_db = database if os.getenv("SINGLE_USER") == "1" else WorkoutLogger(path)
            workouts[key] = Workout(logger_db)
        workout = workouts[key]
        workout.touched = time.monotonic()
        return workout


workout_logger = LocalProxy(lambda: current_workout().logger)


def process_camera(workout, frame, overlay=False):
    with workout.lock:
        if workout.estimator is None:
            workout.estimator = PoseEstimator()
        timestamp = time.monotonic()
        result = workout.estimator.estimate_pose(frame, workout.engine.exercise_name)
        points = result.pose_landmarks.landmark if result.pose_landmarks else []
        status = workout.process(frame, points, timestamp, overlay)
        if not overlay:
            status["landmarks"] = [[round(p.x, 4), round(p.y, 4), round(p.visibility, 2)]
                                   for p in points]
        return status


# FPS tracking
fps_counter = 0
fps_start_time = time.time()
current_fps = 0

# Video analysis storage
UPLOAD_FOLDER = 'uploads'
OUTPUT_FOLDER = 'output'
os.makedirs(UPLOAD_FOLDER, exist_ok=True)
os.makedirs(OUTPUT_FOLDER, exist_ok=True)
video_analyses = {}  # Store ongoing video analyses

# Video upload limits & concurrency control
MAX_VIDEO_SIZE_MB = int(os.environ.get("MAX_VIDEO_SIZE_MB", "50"))
MAX_VIDEO_DURATION_SEC = int(os.environ.get("MAX_VIDEO_DURATION_SEC", "120"))
MAX_CONCURRENT_VIDEOS = max(1, int(os.environ.get("MAX_CONCURRENT_VIDEOS", "2")))
VIDEO_RETENTION_HOURS = float(os.environ.get("VIDEO_RETENTION_HOURS", "24"))
video_semaphore = threading.Semaphore(MAX_CONCURRENT_VIDEOS)


def _cleanup_old_files():
    """Periodically remove expired uploaded/processed video files."""
    retention_sec = max(600, int(VIDEO_RETENTION_HOURS * 3600))
    while True:
        try:
            cutoff = time.time() - retention_sec
            with registry_lock:
                for key, workout in list(workouts.items()):
                    if time.monotonic()-workout.touched > 1800:
                        with workout.lock:
                            if workout.estimator:
                                workout.estimator.close()
                            del workouts[key]
            for key, job in list(video_analyses.items()):
                if job["status"] != "processing" and job["created"] < cutoff:
                    video_analyses.pop(key, None)
            for folder in (UPLOAD_FOLDER, OUTPUT_FOLDER):
                if not os.path.isdir(folder):
                    continue
                for name in os.listdir(folder):
                    path = os.path.join(folder, name)
                    if not os.path.isfile(path):
                        continue
                    # Preserve bundled sample screenshots in output/images
                    if os.path.getmtime(path) < cutoff:
                        try:
                            os.remove(path)
                            logger.info(f"Cleaned up expired file: {path}")
                        except OSError:
                            pass
        except Exception as exc:
            logger.warning(f"Cleanup worker error: {exc}")
        time.sleep(1800)


_cleanup_thread = threading.Thread(target=_cleanup_old_files, daemon=True)
_cleanup_thread.start()

def initialize_camera():
    global camera
    if camera is None:
        try:
            print("[INFO] Attempting to initialize camera...")
            camera_index = int(os.environ.get("CAMERA_INDEX", "0"))
            if sys.platform == "win32":
                camera = cv2.VideoCapture(camera_index, cv2.CAP_DSHOW)
            else:
                camera = cv2.VideoCapture(camera_index)
            if not camera.isOpened():
                raise Exception("Camera could not be opened. Please check your device.")
            # Optimize camera settings
            camera.set(cv2.CAP_PROP_FRAME_WIDTH, 1280)
            camera.set(cv2.CAP_PROP_FRAME_HEIGHT, 720)
            camera.set(cv2.CAP_PROP_FPS, 30)
            print("[INFO] Camera initialized successfully.")
        except Exception as e:
            print(f"[ERROR] Failed to initialize camera: {e}")
            camera = None
    return camera

def release_camera():
    global camera
    if camera is not None:
        camera.release()
        camera = None

def generate_frames(workout):
    global fps_counter, fps_start_time, current_fps

    # Initialize camera when video feed starts
    if not initialize_camera():
        print("[ERROR] Camera initialization failed. Exiting frame generation.")
        return

    while True:
        if camera is None:
            if not initialize_camera():
                time.sleep(0.1)
                continue

        success, frame = camera.read()
        if not success:
            print("[WARNING] Failed to read frame from camera. Retrying...")
            retry_count = 0
            while retry_count < 3 and not success:
                time.sleep(0.1)  # Short delay before retry
                success, frame = camera.read()
                retry_count += 1
                print(f"[DEBUG] Retry {retry_count}: Frame read {'successful' if success else 'failed'}.)")

            if not success:
                print("[ERROR] Unable to read frame after multiple retries. Check camera connection.")
                break

        # FPS calculation
        fps_counter += 1
        elapsed = time.time() - fps_start_time
        if elapsed >= 1.0:
            current_fps = fps_counter / elapsed
            fps_counter = 0
            fps_start_time = time.time()

        if workout.running:
            process_camera(workout, frame, overlay=True)
        else:
            # Display welcome message if no exercise is running
            cv2.putText(frame, "Select an exercise to begin", (frame.shape[1]//2 - 180, frame.shape[0]//2),
                       cv2.FONT_HERSHEY_DUPLEX, 0.8, (255, 255, 255), 1)
            
            # Show available exercises
            exercises = get_available_exercises()
            cv2.putText(frame, f"Available: {len(exercises)} exercises", (frame.shape[1]//2 - 120, frame.shape[0]//2 + 40),
                       cv2.FONT_HERSHEY_SIMPLEX, 0.6, (200, 200, 200), 1)
        
        # Display FPS
        cv2.putText(frame, f"FPS: {current_fps:.1f}", (frame.shape[1] - 100, 30),
                   cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 255, 0), 1)
                
        # Encode the frame in JPEG format
        ret, buffer = cv2.imencode('.jpg', frame)
        frame = buffer.tobytes()
        yield (b'--frame\r\n'
               b'Content-Type: image/jpeg\r\n\r\n' + frame + b'\r\n')

@app.route('/')
def index():
    """Home page with exercise selection"""
    logger.info("Rendering index page")
    try:
        return render_template('index.html')
    except Exception as e:
        logger.error(f"Error rendering index: {e}")
        return f"Error rendering template: {str(e)}", 500

@app.route('/dashboard')
def dashboard():
    """Dashboard page with workout statistics"""
    logger.info("Rendering dashboard page")
    try:
        # Get data for the dashboard
        recent_workouts = workout_logger.get_recent_workouts(5)
        weekly_stats = workout_logger.get_weekly_stats()
        distribution = workout_logger.get_exercise_distribution()
        user_stats = workout_logger.get_user_stats()
        
        # Format workouts for display
        formatted_workouts = []
        for workout in recent_workouts:
            formatted_workouts.append({
                'date': workout['date'],
                'exercise': workout['exercise_type'].replace('_', ' ').title(),
                'sets': workout['sets'],
                'score': workout['avg_form_score'],
                'grade': grade(workout['avg_form_score']),
                'history': workout['history'],
                'reps': workout['reps'],
                'duration': f"{workout['duration_seconds'] // 60}:{workout['duration_seconds'] % 60:02d}"
            })
        
        # Calculate total workouts this week
        weekly_workout_count = sum(day['workout_count'] for day in weekly_stats.values())
        
        return render_template('dashboard.html',
                              recent_workouts=formatted_workouts,
                              days=list(weekly_stats),
                              minutes=[round(v['total_duration']/60, 1) for v in weekly_stats.values()],
                              movements=[name.replace('_', ' ').title() for name in distribution],
                              frequencies=list(distribution.values()),
                              weekly_workouts=weekly_workout_count,
                              total_workouts=user_stats['total_workouts'],
                              total_exercises=user_stats['total_exercises'],
                              streak_days=user_stats['streak_days'])
    except Exception as e:
        logger.error(f"Error in dashboard: {e}")
        traceback.print_exc()
        return f"Error loading dashboard: {str(e)}", 500

@app.route('/video_feed')
def video_feed():
    """Video streaming route"""
    return Response(generate_frames(current_workout()),
                   mimetype='multipart/x-mixed-replace; boundary=frame')

@app.route('/stop_camera', methods=['POST'])
def stop_camera():
    """Stop and release camera"""
    workout = current_workout()
    with workout.lock:
        workout.stop()
        if workout.estimator:
            workout.estimator.close()
            workout.estimator = None
    release_camera()
    return jsonify(success=True)


@app.post('/start_exercise')
def start_exercise():
    data = request.get_json(silent=True) or {}
    if not isinstance(data, dict):
        return jsonify(success=False, error="Invalid request"), 400
    name = data.get("exercise_type")
    try:
        sets = int(data.get("sets", 3))
        goal = int(data.get("reps", 30 if name == "plank" else 10))
    except (ValueError, TypeError):
        return jsonify(success=False, error="Invalid goal"), 400
    if name not in get_available_exercises() or not (1 <= sets <= 100 and 1 <= goal <= 3600):
        return jsonify(success=False, error="Invalid exercise or goal"), 400
    workout = current_workout()
    with workout.lock:
        if workout.running:
            return jsonify(success=False, error="Stop the active workout first"), 409
        if not workout.start(name, goal, sets):
            return jsonify(success=False, error="Cannot load exercise"), 400
        return jsonify(success=True, exercise=name, info=get_exercise_info(name))


@app.post('/stop_exercise')
def stop_exercise():
    workout = current_workout()
    with workout.lock:
        workout.stop()
        return jsonify(workout.status())


@app.get('/get_status')
def get_status():
    workout = current_workout()
    with workout.lock:
        return jsonify(workout.status())


@app.route('/exercises', methods=['GET'])
def list_exercises():
    """Return list of all available exercises"""
    exercises = get_available_exercises()
    exercises_info = {ex: get_exercise_info(ex) for ex in exercises}
    return jsonify({
        'exercises': exercises,
        'info': exercises_info,
        'count': len(exercises)
    })

@app.route('/profile')
def profile():
    """User profile page"""
    saved_profile = {}
    try:
        if hasattr(workout_logger, 'get_profile'):
            saved_profile = workout_logger.get_profile() or {}
    except Exception as e:
        logger.warning(f"Could not load saved profile: {e}")

    name = saved_profile.get('name', '')
    initials = ''.join(p[0].upper() for p in name.split()[:2]) if name.strip() else 'FT'
    user = {
        'name': name,
        'initials': initials,
        'title': saved_profile.get('title') or 'Amateur Athlete',
        'joined': 'January 2026',
        'age': saved_profile.get('age'),
        'gender': saved_profile.get('gender'),
        'height': saved_profile.get('height'),
        'weight': saved_profile.get('weight')
    }
    
    # Calculate stats from workout logger
    stats = {
        'total_workouts': 0,
        'total_reps': 0,
        'total_minutes': 0,
        'streak': 0,
        'weekly_workouts': 0,
        'today_reps': 0,
        'avg_form_score': None
    }
    
    # Try to get stats from workout logger
    try:
        workout_stats = workout_logger.get_dashboard_stats()
        stats['total_workouts'] = workout_stats.get('total_workouts', 0)
        stats['streak'] = workout_stats.get('streak_days', 0)
        stats['weekly_workouts'] = workout_stats.get('weekly_workouts', 0)
        stats['today_reps'] = workout_stats.get('today_reps', 0)
        if workout_stats.get('avg_form_score') is not None:
            stats['avg_form_score'] = workout_stats['avg_form_score']
        
        # Get total reps from recent workouts
        recent = workout_logger.get_recent_workouts(100)
        stats['total_reps'] = sum(w.get('reps', 0) for w in recent)
        stats['total_minutes'] = round(sum(w.get('duration', 0) for w in recent), 1)
    except Exception as e:
        logger.warning(f"Could not load workout stats: {e}")
    
    # Get favorite exercises
    favorites = []
    try:
        exercise_stats = workout_logger.get_exercise_stats()
        favorites = [
            {'name': ex['exercise'].replace('_', ' ').title(), 'count': ex['count']}
            for ex in exercise_stats[:5]
        ]
    except Exception as e:
        logger.warning(f"Could not load favorites: {e}")
    
    # Settings defaults
    settings = {
        'notifications': True,
        'dark_mode': False,
        'sounds': True,
        'units': 'metric'
    }
    
    # Calculate progress percentages for goals
    stats['weekly_progress'] = min(100, int((stats['weekly_workouts'] / 5) * 100))
    stats['reps_progress'] = min(100, int((stats['today_reps'] / 50) * 100))
    stats['form_progress'] = min(100, stats['avg_form_score'] or 0)
    
    return render_template('profile.html', 
                          user=user, 
                          stats=stats, 
                          favorites=favorites,
                          settings=settings)

@app.route('/api/profile/update', methods=['POST'])
def update_profile():
    """Update user profile - API endpoint"""
    try:
        data = request.get_json() or {}
        if hasattr(workout_logger, 'save_profile'):
            workout_logger.save_profile(data)
        return jsonify({'success': True, 'message': 'Profile updated'})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

# ============================================
# VIDEO ANALYSIS ROUTES
# ============================================

@app.route('/video_analysis')
def video_analysis():
    """Video analysis page"""
    return render_template('video_analysis.html')

@app.route('/api/video/upload', methods=['POST'])
def upload_video():
    """Upload video for analysis"""
    if 'video' not in request.files:
        return jsonify({'success': False, 'error': 'No video file provided'})
    
    video_file = request.files['video']
    exercise_type = request.form.get('exercise_type')
    
    if exercise_type not in get_available_exercises():
        return jsonify({'success': False, 'error': 'No exercise type specified'})
    
    if video_file.filename == '':
        return jsonify({'success': False, 'error': 'No file selected'})
    
    # Check file size (in memory before saving)
    video_file.seek(0, 2)  # Seek to end
    file_size = video_file.tell()
    video_file.seek(0)  # Seek back to start
    
    max_size_bytes = MAX_VIDEO_SIZE_MB * 1024 * 1024
    if file_size > max_size_bytes:
        return jsonify({
            'success': False, 
            'error': f'Video çok büyük! Max {MAX_VIDEO_SIZE_MB}MB, yüklenen: {file_size / (1024*1024):.1f}MB'
        })
    
    # Generate unique ID
    video_id = str(uuid.uuid4())
    
    # Save video
    filename = f"{video_id}_{secure_filename(video_file.filename)}"
    filepath = os.path.join(UPLOAD_FOLDER, filename)
    video_file.save(filepath)
    
    # Check video duration
    cap = cv2.VideoCapture(filepath)
    if cap.isOpened():
        fps = cap.get(cv2.CAP_PROP_FPS) or 30
        frame_count = cap.get(cv2.CAP_PROP_FRAME_COUNT)
        duration = frame_count / fps
        cap.release()
        
        if duration > MAX_VIDEO_DURATION_SEC:
            os.remove(filepath)  # Delete the uploaded file
            return jsonify({
                'success': False,
                'error': f'Video çok uzun! Max {MAX_VIDEO_DURATION_SEC} saniye, yüklenen: {duration:.0f} saniye'
            })
    
    # Initialize analysis state
    video_analyses[video_id] = {
        'owner': session['browser_id'], 'created': time.time(),
        'unit': 'seconds' if exercise_type == 'plank' else 'reps',
        'status': 'processing',
        'progress': 0,
        'filepath': filepath,
        'exercise_type': exercise_type,
        'reps': 0,
        'form_score': None,
        'avg_form_score': None,
        'grade': 'N/A',
        'state': 'READY',
        'feedback': '',
        'total_frames': 0,
        'processed_frames': 0
    }
    
    # Start background processing using subprocess (queued via semaphore)
    video_analyses[video_id]['status'] = 'queued'
    thread = threading.Thread(target=_run_video_subprocess_queued, args=(video_id,))
    thread.daemon = True
    thread.start()
    
    return jsonify({
        'success': True,
        'video_id': video_id,
        'message': 'Video uploaded, processing queued'
    })

def _run_video_subprocess_queued(video_id):
    """Acquire concurrency slot before running video subprocess."""
    with video_semaphore:
        process_video_subprocess(video_id)

def process_video_subprocess(video_id):
    """Process video in a separate subprocess to avoid memory issues"""
    import subprocess
    import json
    
    logger.info(f"Starting video processing (subprocess) for {video_id}")
    
    analysis = video_analyses.get(video_id)
    if not analysis:
        logger.error(f"Analysis not found for {video_id}")
        return
    
    analysis['status'] = 'processing'
    
    # Output paths
    output_json_path = os.path.join(UPLOAD_FOLDER, f"{video_id}_results.json")
    output_video_path = os.path.join(UPLOAD_FOLDER, f"{video_id}_processed.mp4")
    
    try:
        # Run video processor in subprocess WITH output video
        cmd = [
            sys.executable,  # Use same Python interpreter
            'video_processor.py',
            analysis['filepath'],
            analysis['exercise_type'],
            output_json_path,
            output_video_path  # NEW: Output video with skeleton overlay
        ]
        
        logger.info(f"Running subprocess: {' '.join(cmd)}")
        
        # Inherit logs so a blocking pipe cannot delay progress updates.
        process = subprocess.Popen(
            cmd,
            cwd=os.path.dirname(os.path.abspath(__file__)),
            text=True,
            bufsize=1
        )
        
        # Monitor progress by reading output JSON periodically
        while process.poll() is None:
            time.sleep(0.3)
            try:
                if os.path.exists(output_json_path):
                    with open(output_json_path, 'r') as f:
                        results = json.load(f)
                    analysis.update({key: results[key] for key in (
                        "progress", "reps", "form_score", "avg_form_score", "grade", "state", "feedback"
                    )})
            except (OSError, KeyError, ValueError) as error:
                logger.warning("Could not read video progress: %s", error)

        if process.returncode == 0 and os.path.exists(output_json_path):
            with open(output_json_path, 'r') as f:
                results = json.load(f)
            
            analysis['history'] = results.get('history', [])
            analysis['duration'] = results.get('duration')
            analysis['progress'] = 100
            analysis['reps'] = results.get('reps', 0)
            analysis['form_score'] = results.get('form_score')
            analysis['avg_form_score'] = results.get('avg_form_score')
            analysis['grade'] = results.get('grade', 'N/A')
            analysis['state'] = results.get('state', 'COMPLETED')
            analysis['feedback'] = results.get('feedback', '')
            
            # Get actual output video path from results (extension may have changed)
            actual_output_video = results.get('output_video', output_video_path)
            if actual_output_video and os.path.exists(actual_output_video):
                analysis['processed_video'] = actual_output_video
            elif os.path.exists(output_video_path):
                analysis['processed_video'] = output_video_path
            else:
                # Try .avi extension as fallback
                avi_path = output_video_path.rsplit('.', 1)[0] + '.avi'
                if os.path.exists(avi_path):
                    analysis['processed_video'] = avi_path
                else:
                    analysis['processed_video'] = None
            
            analysis['status'] = results.get('status', 'completed')
            if results.get('error'):
                analysis['status'] = 'error'
                analysis['error'] = results['error']
            
            logger.info(f"Video processing completed: {analysis['reps']} reps, output: {output_video_path}")
        else:
            analysis['status'] = 'error'
            analysis['error'] = f"Video processing failed (exit {process.returncode})"
            logger.error(analysis["error"])
        
        # Cleanup JSON file (keep processed video for download)
        try:
            if os.path.exists(output_json_path):
                os.remove(output_json_path)
            # Delete original video (keep processed one)
            if os.path.exists(analysis['filepath']):
                os.remove(analysis['filepath'])
        except Exception as e:
            logger.warning(f"Cleanup error: {e}")
            
    except Exception as e:
        logger.error(f"Subprocess error: {e}")
        analysis['status'] = 'error'
        analysis['error'] = str(e)

@app.route('/api/video/processed/<video_id>', methods=['GET'])
def get_processed_video(video_id):
    """Serve the processed video with skeleton overlay"""
    from flask import send_file
    
    analysis = video_analyses.get(video_id)
    
    if not analysis or analysis['owner'] != session['browser_id']:
        return jsonify({'error': 'Video ID not found'}), 404
    
    processed_video = analysis.get('processed_video')
    if not processed_video or not os.path.exists(processed_video):
        return jsonify({'error': 'Processed video not ready'}), 404
    
    # Determine MIME type based on extension
    if processed_video.endswith('.avi'):
        mimetype = 'video/x-msvideo'
    elif processed_video.endswith('.webm'):
        mimetype = 'video/webm'
    else:
        mimetype = 'video/mp4'
    
    return send_file(processed_video, mimetype=mimetype, as_attachment=False)

@app.route('/api/video/status/<video_id>', methods=['GET'])
def get_video_status(video_id):
    """Get video analysis status"""
    analysis = video_analyses.get(video_id)
    
    if not analysis or analysis['owner'] != session['browser_id']:
        return jsonify({'status': 'not_found', 'error': 'Video ID not found'})
    
    analysis = analysis.copy()
    # Check if processed video is ready
    has_processed_video = False
    if analysis.get('processed_video') and os.path.exists(analysis.get('processed_video', '')):
        has_processed_video = True
    
    return jsonify({
        'status': analysis['status'],
        'unit': analysis['unit'], 'history': analysis.get('history', []),
        'duration': analysis.get('duration'),
        'progress': analysis['progress'],
        'reps': analysis['reps'],
        'form_score': analysis['form_score'],
        'avg_form_score': analysis['avg_form_score'],
        'grade': analysis['grade'],
        'state': analysis['state'],
        'feedback': analysis['feedback'],
        'has_processed_video': has_processed_video,
        'processed_video_url': f'/api/video/processed/{video_id}' if has_processed_video else None
    })

@app.route('/api/video/analyze_frame', methods=['POST'])
def analyze_video_frame():
    """Analyze a single frame from video (real-time overlay)"""
    if 'frame' not in request.files:
        return jsonify({'success': False, 'error': 'No frame provided'})
    
    video_id = request.form.get('video_id')
    analysis = video_analyses.get(video_id)
    
    if not analysis or analysis['owner'] != session['browser_id']:
        return jsonify({'success': False, 'error': 'Video ID not found'})
    
    # DISABLED: This endpoint creates new PoseEstimator which causes memory issues
    # Video analysis is handled by subprocess instead
    return jsonify({
        'success': False, 
        'error': 'Real-time frame analysis disabled. Use subprocess-based video analysis instead.',
        'reps': analysis.get('reps', 0) if analysis else 0,
        'form_score': analysis.get('form_score') if analysis else None,
        'grade': analysis.get('grade', 'N/A') if analysis else 'N/A',
        'state': analysis.get('state', 'PROCESSING') if analysis else 'PROCESSING',
        'feedback': analysis.get('feedback', '') if analysis else ''
    })

@app.route('/health', methods=['GET'])
def health():
    """Health check endpoint for Docker and load balancers."""
    db_ok = True
    try:
        database.health_check()
    except Exception as exc:
        logger.error(f"DB health check failed: {exc}")
        db_ok = False
    status_code = 200 if db_ok else 503
    return jsonify({
        'status': 'ok' if db_ok else 'degraded',
        'db': 'ok' if db_ok else 'error',
        'exercises': len(get_available_exercises()),
        'max_concurrent_videos': MAX_CONCURRENT_VIDEOS
    }), status_code


@app.route('/api/live/frame', methods=['POST'])
def process_live_browser_frame():
    """Process a single JPEG frame sent from the user's browser webcam."""

    if 'frame' not in request.files:
        return jsonify({'success': False, 'error': 'No frame uploaded'}), 400

    raw = request.files['frame'].read()
    if not raw:
        return jsonify({'success': False, 'error': 'Empty frame'}), 400

    np_arr = np.frombuffer(raw, np.uint8)
    frame = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
    if frame is None:
        return jsonify({'success': False, 'error': 'Invalid image data'}), 400

    return jsonify(process_camera(current_workout(), frame))


if __name__ == '__main__':
    try:
        # List available exercises on startup
        exercises = get_available_exercises()
        logger.info(f"Available exercises: {exercises}")
        
        host = os.environ.get("HOST", "0.0.0.0")
        port = int(os.environ.get("PORT", "5000"))
        logger.info(f"Starting the Flask application on http://{host}:{port}")
        print("=" * 50)
        print("🏋️ FITNESS TRAINER WITH POSE ESTIMATION")
        print("=" * 50)
        print(f"📋 Available exercises: {len(exercises)}")
        for ex in exercises:
            print(f"   • {ex}")
        print("-" * 50)
        print(f"🌐 Open http://127.0.0.1:{port} in your browser")
        print("=" * 50)
        app.run(host=host, port=port, debug=False, threaded=True, use_reloader=False)
    except Exception as e:
        logger.error(f"Failed to start application: {e}")
        traceback.print_exc()
