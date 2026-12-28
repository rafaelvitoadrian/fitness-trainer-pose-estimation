

# 🏋️ Fitness Trainer with AI Pose Estimation

An AI-powered web application that tracks your exercises using computer vision and provides real-time form feedback with scoring.

![Python](https://img.shields.io/badge/Python-3.11-blue.svg)
![Flask](https://img.shields.io/badge/Flask-2.2+-green.svg)
![MediaPipe](https://img.shields.io/badge/MediaPipe-Pose-orange.svg)
![License](https://img.shields.io/badge/License-MIT-yellow.svg)

---

## ✨ Features

### 🎥 Real-time Exercise Tracking
- 📷 **Real-time Pose Estimation** using MediaPipe
- 🎯 **18 Built-in Exercises** - Full body workout coverage
- 📊 **Form Score System** (0-100) with A-F grading
- 🔄 **Automatic Rep Counting** with state machine logic
- 💬 **Real-time Form Feedback** - Instant correction tips

### 📹 Video Analysis Mode
- 🎬 **Upload & Analyze Videos** - Process pre-recorded workout videos
- 🦴 **Skeleton Overlay** - See your pose detection on processed video
- 📈 **Live Statistics Panel** - Real-time rep count, form score, and state
- 🖥️ **Processing Terminal** - Watch analysis progress with detailed logs
- 💾 **H.264 Video Output** - Browser-compatible processed videos with imageio-ffmpeg

### 👤 User Profile System
- 📋 **Personal Information** - Track your fitness journey
- 🎯 **Customizable Goals** - Set weekly workout and rep targets
- 🏅 **Achievement System** - Unlock badges for milestones
- 📊 **Activity Charts** - Visualize your workout history
- ❤️ **Favorite Exercises** - Track your most-used exercises
- ⚙️ **Settings** - Dark mode, notifications, units preference

### 📊 Dashboard
- 📈 **Workout Statistics** - Total workouts, reps, streaks
- 📉 **Weekly Activity Charts** - Visualize your progress
- 🥧 **Exercise Distribution** - See which exercises you do most
- 📋 **Recent Workouts** - Quick view of latest sessions

### ⚙️ Extensible Architecture
- 📝 **YAML-based Exercise Definitions** - Add new exercises without writing code!
- 🔀 **Three Exercise Types** - Standard, Bilateral (left/right), Duration-based
- 🎨 **Customizable Visualization** - Colors, highlighted joints per exercise

---

## 🏗️ System Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                        FRONTEND (Web UI)                             │
│         index.html ← video stream (MJPEG) ← form feedback            │
└────────────────────────────────┬────────────────────────────────────┘
                                 │ HTTP/WebSocket
┌────────────────────────────────▼────────────────────────────────────┐
│                         BACKEND (Flask)                              │
│                            app.py                                    │
│   • Video capture & streaming                                        │
│   • REST API endpoints                                               │
│   • Session management                                               │
└────────────────────────────────┬────────────────────────────────────┘
                                 │
┌────────────────────────────────▼────────────────────────────────────┐
│                      EXERCISE ENGINE                                 │
│  ┌────────────────┐  ┌────────────────┐  ┌────────────────┐         │
│  │  BaseExercise  │  │    Loader      │  │     Engine     │         │
│  │   (FSM Core)   │  │  (YAML→Obj)    │  │   (Wrapper)    │         │
│  │                │  │                │  │                │         │
│  │ • State Machine│  │ • Parse YAML   │  │ • process_frame│         │
│  │ • Rep Counter  │  │ • Validate     │  │ • draw_overlay │         │
│  │ • Form Score   │  │ • Create Obj   │  │ • draw_score   │         │
│  │ • Feedback     │  │                │  │                │         │
│  └────────────────┘  └────────────────┘  └────────────────┘         │
│         ▲                                                            │
│         │ inheritance                                                │
│  ┌──────┴───────┐  ┌────────────────┐                               │
│  │  Bilateral   │  │   Duration     │                               │
│  │  Exercise    │  │   Exercise     │                               │
│  │ (L/R sides)  │  │ (time-based)   │                               │
│  └──────────────┘  └────────────────┘                               │
└────────────────────────────────┬────────────────────────────────────┘
                                 │ loads
┌────────────────────────────────▼────────────────────────────────────┐
│                    YAML DEFINITIONS (18 exercises)                   │
│  squat.yaml │ push_up.yaml │ plank.yaml │ deadlift.yaml │ ...       │
│                                                                      │
│  Each YAML contains:                                                 │
│  • Angle definitions (landmarks, ranges)                             │
│  • State machine (states, transitions, conditions)                   │
│  • Counter rules (when to count a rep)                               │
│  • Form feedback rules (warnings, priorities)                        │
│  • Tempo guidance (up/down/hold timing)                              │
│  • Visualization config (colors, highlighted joints)                 │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 📊 Form Score System

Squat, Push Up, Deadlift, Bicep Curl and Plank use the timestamped tracker in
`exercises/form.py`. Their YAML `tracking` blocks control this path. The older
state, counter and feedback blocks are retained for the legacy API. The other
13 exercises continue to use the legacy engine and do not have the same coverage.

Start each dynamic exercise fully extended. Keep the required joints in view.
The tracker learns the observed extension, requires movement of at least 25°,
checks depth and counts only on return to extension. A missing joint or a gap
over 0.75 seconds interrupts the affected cycle. A completed score stays in the
session average. Videos use frame index divided by FPS, which assumes constant
frame rate. Live tracking uses monotonic time.

| Exercise | Primary movement | Ready / depth threshold | Target | Tempo |
|---|---|---|---|---|
| Squat | Knee bend | 160° / 110° | 90° | 2–4 s |
| Push Up | Elbow bend with horizontal body | 155° / 110° | 90° | 1.5–4 s |
| Deadlift | Hip hinge starting upright | 160° / 110° | 85° | 2–5 s |
| Bicep Curl | Each arm separately | 150° / 65° | 40° | 1.5–4 s |
| Plank | Horizontal body and supported shoulders | Hip ≥150°, upper arm ≤45° from vertical | Straight line | Full seconds |

Squat, Push Up and Deadlift use range of motion (30%), posture (25%),
stability (15%), tempo (15%) and left/right symmetry (15%). Curls omit symmetry
and normalize the other four weights to 100%. Both arms completing a curl
together count as two. For plank the weights are line alignment (45%), arm
position (25%), stability (20%) and symmetry (10%). Live plank goals require
consecutive seconds. The session history and video total include every completed
valid second, including those before an interruption. Plank adds zero repetitions
to the profile.

### Grade Scale

The session score is the mean of the recorded integer scores across sets,
rounded half up. The API returns the same value for `form_score` and
`avg_form_score`. The latest individual score is in `last_result`. Before
the first completed movement or hold second the score is null and grade is N/A.

| Score | Grade |
|---|---|
| 95–100 | A+ |
| 90–94 | A |
| 85–89 | B+ |
| 80–84 | B |
| 75–79 | C+ |
| 70–74 | C |
| 60–69 | D |
| 0–59 | F |

These are provisional 2D heuristics. Camera angle, occlusion and body proportions
affect the measurements. The thresholds still require independent trainer review.

### Testing and evaluation

Use Python 3.11 or 3.12. The complete test suite includes an upload, inference,
H.264 export and download of the bundled curl video. CI runs it before publishing.

```bash
python -m pip install -r requirements.txt pytest
python -m pytest -q
RUN_VIDEO_TEST=1 python -m pytest -q
python video_processor.py data/dumbel-workout.mp4 bicep_curl result.json
python evaluate.py labels.csv
```

For independent validation, provide a CSV with header
`exercise,result,count,score`. Each row contains the exercise ID, JSON path
relative to the CSV, manually counted reps (valid seconds for plank) and
an optional trainer score. Use consented clips with varied viewpoints, speeds,
incomplete movements and interruptions. Report count error, exact match rate,
score error and missing scores by exercise. Keep evaluation subjects separate
from those used for tuning. The bundled video has no trainer labels.

### Sessions and deployment

Browser cookies isolate workout state, profiles, history and uploaded jobs.
Each browser uses a SQLite file beside `DB_PATH`. Keep this directory private
and persistent. The app uses `SECRET_KEY` or generates a signing key in the
main database. Losing the browser cookie or rotating the key breaks access to
that browser's history. Existing shared data remains in the original database.
For an explicitly single-user installation, set `SINGLE_USER=1` to use that
database for profile and history. This shares those records across browsers.

Use one Gunicorn worker with multiple threads as configured in
the Dockerfile. Live sessions are held in memory and expire after 30 minutes
of inactivity. Use browser cameras for multiple users. The optional host
camera is a shared device. Session isolation does not provide user accounts.
Build locally with `docker compose up --build`.

---

## 📁 Available Exercises (18)

### Upper Body
- 💪 **Hammer Curl** - Bicep curl with neutral grip
- 💪 **Bicep Curl** - Classic bicep exercise (bilateral)
- 💪 **Tricep Dip** - Chair/bench dips for triceps
- 💪 **Shoulder Press** - Overhead pressing
- 💪 **Lateral Raise** - Side delt raises
- 💪 **Push Up** - Classic chest exercise

### Lower Body
- 🦵 **Squat** - Bodyweight squat
- 🦵 **Lunge** - Forward lunge (bilateral)
- 🦵 **Side Lunge** - Lateral lunge
- 🦵 **Deadlift** - Romanian deadlift for hamstrings
- 🦵 **Glute Bridge** - Hip bridge for glutes
- 🦵 **Calf Raise** - Standing calf raises
- 🦵 **Wall Sit** - Isometric hold (duration)

### Cardio / Full Body
- 🔥 **Mountain Climber** - Dynamic core/cardio
- 🔥 **High Knees** - Running in place
- 🔥 **Jumping Jack** - Classic cardio move
- 🔥 **Leg Raise** - Lying leg raises for abs
- 🧘 **Plank** - Core hold (duration)

---

## 🚀 Quick Start

### 1. Clone & Install

```bash
git clone https://github.com/rafaelvitoadrian/fitness-trainer-pose-estimation.git
cd fitness-trainer-pose-estimation

# Create virtual environment (optional)
python -m venv venv
source venv/bin/activate  # Linux/Mac
# or: venv\Scripts\activate  # Windows

# Install dependencies
pip install -r requirements.txt
```

### 2. Run the Application

```bash
python app.py
```

### 3. Open in Browser

Navigate to: **http://127.0.0.1:5000**

---

## ➕ Adding New Exercises

**No coding required!** Just create a YAML file:

### Step 1: Create YAML in `exercises/definitions/`

```yaml
# exercises/definitions/my_new_exercise.yaml
name: "My New Exercise"
type: "standard"  # or "bilateral" / "duration"
description: "Description of the exercise"

# Define body angles to track
angles:
  primary_angle:
    landmarks: [11, 13, 15]  # MediaPipe landmark IDs
    range: [30, 170]         # Valid angle range

# State machine definition
states:
  - name: "START"
    condition:
      angle: "primary_angle"
      operator: ">"
      value: 150
    next_state: "MIDDLE"
    feedback: "Starting position"
    
  - name: "MIDDLE"
    condition:
      angle: "primary_angle"
      operator: "<"
      value: 60
    next_state: "END"
    feedback: "Good form!"
    
  - name: "END"
    condition:
      angle: "primary_angle"
      operator: ">"
      value: 150
    next_state: "START"
    feedback: "Rep complete!"

# When to count a rep
counter:
  increment_on: "END"

# Form warnings
feedback:
  - name: "form_warning"
    description: "Bad form detected"
    angle: "primary_angle"
    condition:
      operator: "<"
      value: 30
    message: "Don't go too low!"
    priority: 1

# Tempo in seconds
tempo:
  up_seconds: 1.0
  down_seconds: 2.0
  hold_seconds: 0.5

# Display settings
visualization:
  primary_angle: "primary_angle"
  show_angles: ["primary_angle"]
  highlight_landmarks: [11, 13, 15]
  color_scheme: "green"
```

### Step 2: Test

```bash
python test_engine.py
```

### Step 3: Use

Restart the app - your exercise is now available!

---

## 📍 MediaPipe Landmarks Reference

```
 0  = NOSE                    
11  = LEFT_SHOULDER       12 = RIGHT_SHOULDER
13  = LEFT_ELBOW          14 = RIGHT_ELBOW
15  = LEFT_WRIST          16 = RIGHT_WRIST
23  = LEFT_HIP            24 = RIGHT_HIP
25  = LEFT_KNEE           26 = RIGHT_KNEE
27  = LEFT_ANKLE          28 = RIGHT_ANKLE
31  = LEFT_FOOT_INDEX     32 = RIGHT_FOOT_INDEX
```

---

## 📂 Project Structure

```
fitness-trainer-pose-estimation/
├── 📄 app.py                    # Flask application + video streaming
├── 📄 video_processor.py        # Standalone video analysis with skeleton overlay
├── 📄 main.py                   # CLI runner (standalone)
├── 📄 requirements.txt
│
├── 📁 exercises/
│   ├── 📄 base_exercise.py      # FSM engine (BaseExercise, Bilateral, Duration)
│   ├── 📄 loader.py             # YAML loader & validator
│   ├── 📄 engine.py             # High-level API wrapper
│   └── 📁 definitions/          # 🎯 YAML exercise files (18 exercises)
│       ├── squat.yaml
│       ├── push_up.yaml
│       ├── hammer_curl.yaml
│       ├── bicep_curl.yaml
│       ├── tricep_dip.yaml
│       ├── shoulder_press.yaml
│       ├── lateral_raise.yaml
│       ├── lunge.yaml
│       ├── side_lunge.yaml
│       ├── deadlift.yaml
│       ├── glute_bridge.yaml
│       ├── calf_raise.yaml
│       ├── wall_sit.yaml
│       ├── plank.yaml
│       ├── mountain_climber.yaml
│       ├── high_knees.yaml
│       ├── jumping_jack.yaml
│       └── leg_raise.yaml
│
├── 📁 pose_estimation/
│   ├── 📄 estimation.py         # MediaPipe wrapper
│   └── 📄 angle_calculation.py  # Angle math
│
├── 📁 feedback/
│   ├── 📄 indicators.py         # UI components
│   ├── 📄 information.py        # Exercise metadata
│   └── 📄 layout.py
│
├── 📁 db/
│   └── 📄 workout_logger.py     # Workout history logging
│
├── 📁 templates/
│   ├── 📄 index.html            # Home - Real-time exercise tracking
│   ├── 📄 video_analysis.html   # Video upload & analysis page
│   ├── 📄 dashboard.html        # Stats dashboard
│   └── 📄 profile.html          # User profile & settings
│
└── 📁 static/
    ├── 📁 css/
    │   ├── 📄 style.css         # Global styles
    │   ├── 📄 dashboard.css     # Dashboard page styles
    │   ├── 📄 profile.css       # Profile page styles
    │   └── 📄 video_analysis.css # Video analysis styles
    ├── 📁 js/
    │   ├── 📄 script.js         # Main page JavaScript
    │   ├── 📄 dashboard.js      # Dashboard functionality
    │   ├── 📄 profile.js        # Profile page functionality
    │   └── 📄 video_analysis.js # Video analysis functionality
    └── 📁 images/
```

---

## 🔌 API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/` | GET | Home page - Real-time exercise tracking |
| `/video_analysis` | GET | Video upload & analysis page |
| `/dashboard` | GET | Workout statistics dashboard |
| `/profile` | GET | User profile & settings |
| `/video_feed` | GET | MJPEG video stream |
| `/start_exercise` | POST | Start tracking an exercise |
| `/stop_exercise` | POST | Stop current exercise |
| `/get_status` | GET | Get current rep count & form score |
| `/exercises` | GET | List all available exercises |
| `/api/video/upload` | POST | Upload video for analysis |
| `/api/video/status/<id>` | GET | Get video analysis status |
| `/api/video/processed/<id>` | GET | Download processed video |
| `/api/profile/update` | POST | Update user profile |

---

## 🖼️ Screenshots

### Home - Real-time Tracking
Real-time pose estimation with skeleton overlay and form feedback.

### Video Analysis
Upload videos, analyze with skeleton overlay, and download processed results.

### Profile
Personal stats, achievements, goals tracking, and customizable settings.

---

## 🛠️ Technologies

- **Flask** - Web framework
- **OpenCV** - Computer vision & video processing
- **MediaPipe** - Google's pose estimation model
- **imageio-ffmpeg** - H.264 video encoding for browser compatibility
- **PyYAML** - Exercise definition parsing
- **Chart.js** - Interactive charts for dashboard
- **HTML/CSS/JS** - Modern responsive frontend

---

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/new-exercise`)
3. Add your YAML exercise definition
4. Run tests (`python test_engine.py`)
5. Commit changes (`git commit -am 'Add new exercise'`)
6. Push to branch (`git push origin feature/new-exercise`)
7. Create Pull Request

---

## 📜 License

MIT License - see [LICENSE](LICENSE) file for details.

---

## 🙏 Acknowledgments

- [MediaPipe](https://mediapipe.dev/) by Google
- [OpenCV](https://opencv.org/) community
- [Flask](https://flask.palletsprojects.com/) framework

---

**Made with ❤️ for fitness enthusiasts**
