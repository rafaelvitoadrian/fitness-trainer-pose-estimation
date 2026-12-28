document.addEventListener('DOMContentLoaded', function() {
    // Elements
    const exerciseGrid = document.getElementById('exercise-grid');
    const exerciseCount = document.getElementById('exercise-count');
    const exerciseInfo = document.getElementById('exercise-info');
    const infoName = document.getElementById('info-name');
    const infoType = document.getElementById('info-type');
    const infoDescription = document.getElementById('info-description');
    const infoNote = document.getElementById('info-note');
    const categoryTabs = document.querySelectorAll('.category-tab');
    const startBtn = document.getElementById('start-btn');
    const stopBtn = document.getElementById('stop-btn');
    const setsInput = document.getElementById('sets');
    const repsInput = document.getElementById('reps');
    const currentExercise = document.getElementById('current-exercise');
    const currentSet = document.getElementById('current-set');
    const currentReps = document.getElementById('current-reps');
    const formScore = document.getElementById('form-score');
    const formGrade = document.getElementById('form-grade');
    
    // Camera & Voice elements
    const videoElement = document.getElementById('video');
    const browserVideo = document.getElementById('browser-video');
    const poseCanvas = document.getElementById('pose-canvas');
    const poseCtx = poseCanvas ? poseCanvas.getContext('2d') : null;
    const videoPlaceholder = document.getElementById('video-placeholder');
    const startCameraBtn = document.getElementById('start-camera-btn');
    const cameraModeSelect = document.getElementById('camera-mode');
    const flipCameraBtn = document.getElementById('flip-camera-btn');
    const voiceCoachBtn = document.getElementById('voice-coach-btn');
    const liveFeedbackEl = document.getElementById('live-feedback');

    // Offscreen canvas for frame upload
    const captureCanvas = document.createElement('canvas');
    const captureCtx = captureCanvas.getContext('2d');

    // Pose skeleton connections (MediaPipe Pose 33 landmarks)
    const POSE_CONNECTIONS = [
        [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
        [11, 23], [12, 24], [23, 24],
        [23, 25], [25, 27], [24, 26], [26, 28],
        [27, 29], [29, 31], [28, 30], [30, 32]
    ];

    // Camera & Voice state
    let cameraStarted = false;
    let mediaStream = null;
    let facingMode = 'user';
    let frameLoopTimer = null;
    let frameInFlight = false;
    let voiceEnabled = true;
    let lastSpokenRep = -1;
    let lastSpokenFeedback = '';
    let lastFeedbackSpeechAt = 0;

    // Variables
    let selectedExercise = null;
    let exercisesData = {};
    let workoutRunning = false;
    let statusCheckInterval = null;
    let currentCategory = 'all';

    // ==================== Voice Coach (Web Speech API) ====================
    function speak(text, priority = false) {
        if (!voiceEnabled || !text || !('speechSynthesis' in window)) return;
        try {
            if (priority) {
                window.speechSynthesis.cancel();
            }
            const utter = new SpeechSynthesisUtterance(text);
            utter.rate = 1.05;
            utter.pitch = 1.0;
            utter.volume = 1.0;
            window.speechSynthesis.speak(utter);
        } catch (err) {
            console.warn('Voice Coach unavailable:', err);
        }
    }

    if (voiceCoachBtn) {
        voiceCoachBtn.addEventListener('click', () => {
            voiceEnabled = !voiceEnabled;
            voiceCoachBtn.textContent = voiceEnabled ? '🔊 Voice: ON' : '🔇 Voice: OFF';
            voiceCoachBtn.classList.toggle('voice-on', voiceEnabled);
            voiceCoachBtn.classList.toggle('voice-off', !voiceEnabled);
            if (!voiceEnabled && 'speechSynthesis' in window) {
                window.speechSynthesis.cancel();
            } else if (voiceEnabled) {
                speak('Voice coach enabled', true);
            }
        });
    }

    // ==================== Skeleton Overlay Drawing ====================
    function drawPoseLandmarks(landmarks) {
        if (!poseCanvas || !poseCtx || !browserVideo) return;
        const w = browserVideo.clientWidth || browserVideo.videoWidth || 640;
        const h = browserVideo.clientHeight || browserVideo.videoHeight || 480;
        if (poseCanvas.width !== w || poseCanvas.height !== h) {
            poseCanvas.width = w;
            poseCanvas.height = h;
        }
        poseCtx.clearRect(0, 0, w, h);
        if (!landmarks || landmarks.length < 33) return;

        poseCtx.lineWidth = 3;
        poseCtx.strokeStyle = '#00e5ff';
        for (const [a, b] of POSE_CONNECTIONS) {
            const lmA = landmarks[a];
            const lmB = landmarks[b];
            if (lmA && lmB && lmA[2] > 0.4 && lmB[2] > 0.4) {
                poseCtx.beginPath();
                poseCtx.moveTo(lmA[0] * w, lmA[1] * h);
                poseCtx.lineTo(lmB[0] * w, lmB[1] * h);
                poseCtx.stroke();
            }
        }

        poseCtx.fillStyle = '#ff4081';
        for (const lm of landmarks) {
            if (lm[2] > 0.4) {
                poseCtx.beginPath();
                poseCtx.arc(lm[0] * w, lm[1] * h, 4, 0, Math.PI * 2);
                poseCtx.fill();
            }
        }
    }

    function getCameraMode() {
        return cameraModeSelect ? cameraModeSelect.value : 'browser';
    }

    // ==================== Camera Control Functions ====================
    async function startBrowserCamera() {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            alert('Browser webcam requires HTTPS or localhost. Switching to Host Server Camera.');
            if (cameraModeSelect) cameraModeSelect.value = 'server';
            startServerCamera();
            return;
        }
        try {
            mediaStream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: facingMode, width: { ideal: 640 }, height: { ideal: 480 } },
                audio: false
            });
            browserVideo.srcObject = mediaStream;
            await browserVideo.play();
            browserVideo.style.display = 'block';
            poseCanvas.style.display = 'block';
            videoElement.style.display = 'none';
            if (videoPlaceholder) videoPlaceholder.style.display = 'none';
            if (flipCameraBtn) flipCameraBtn.style.display = 'inline-block';
            cameraStarted = true;
            startBrowserFrameLoop();
        } catch (err) {
            console.error('Failed to access browser webcam:', err);
            alert('Could not access browser camera: ' + err.message);
        }
    }

    function startBrowserFrameLoop() {
        if (frameLoopTimer) clearInterval(frameLoopTimer);
        frameLoopTimer = setInterval(() => {
            if (!cameraStarted || !browserVideo || browserVideo.readyState < 2 || frameInFlight) return;
            const targetW = 480;
            const aspect = (browserVideo.videoHeight || 480) / (browserVideo.videoWidth || 640);
            const targetH = Math.round(targetW * aspect);
            captureCanvas.width = targetW;
            captureCanvas.height = targetH;
            captureCtx.drawImage(browserVideo, 0, 0, targetW, targetH);

            frameInFlight = true;
            captureCanvas.toBlob((blob) => {
                if (!blob) {
                    frameInFlight = false;
                    return;
                }
                const formData = new FormData();
                formData.append('frame', blob, 'frame.jpg');
                fetch('/api/live/frame', { method: 'POST', body: formData })
                    .then(r => r.json())
                    .then(data => {
                        if (data.success) {
                            drawPoseLandmarks(data.landmarks);
                            applyLiveStatus(data);
                        }
                    })
                    .catch(err => console.warn('Frame analysis error:', err))
                    .finally(() => { frameInFlight = false; });
            }, 'image/jpeg', 0.72);
        }, 125); // ~8 FPS
    }

    function startServerCamera() {
        videoElement.src = '/video_feed';
        videoElement.style.display = 'block';
        if (browserVideo) browserVideo.style.display = 'none';
        if (poseCanvas) poseCanvas.style.display = 'none';
        if (flipCameraBtn) flipCameraBtn.style.display = 'none';
        if (videoPlaceholder) videoPlaceholder.style.display = 'none';
        cameraStarted = true;
    }

    function startCamera() {
        if (cameraStarted) return;
        if (getCameraMode() === 'browser') {
            startBrowserCamera();
        } else {
            startServerCamera();
        }
    }

    function stopCamera() {
        if (frameLoopTimer) {
            clearInterval(frameLoopTimer);
            frameLoopTimer = null;
        }
        if (mediaStream) {
            mediaStream.getTracks().forEach(t => t.stop());
            mediaStream = null;
        }
        if (browserVideo) {
            browserVideo.srcObject = null;
            browserVideo.style.display = 'none';
        }
        if (poseCanvas && poseCtx) {
            poseCtx.clearRect(0, 0, poseCanvas.width, poseCanvas.height);
            poseCanvas.style.display = 'none';
        }
        if (flipCameraBtn) flipCameraBtn.style.display = 'none';
        if (liveFeedbackEl) liveFeedbackEl.classList.add('hidden');

        if (!cameraStarted) return;
        videoElement.src = '';
        videoElement.style.display = 'none';
        if (videoPlaceholder) videoPlaceholder.style.display = 'flex';
        cameraStarted = false;
        fetch('/stop_camera', { method: 'POST' }).catch(() => {});
    }

    if (cameraModeSelect) {
        cameraModeSelect.addEventListener('change', () => {
            if (cameraStarted) {
                stopCamera();
                startCamera();
            }
        });
    }

    if (flipCameraBtn) {
        flipCameraBtn.addEventListener('click', () => {
            facingMode = facingMode === 'user' ? 'environment' : 'user';
            if (cameraStarted && getCameraMode() === 'browser') {
                stopCamera();
                startBrowserCamera();
            }
        });
    }

    if (startCameraBtn) {
        startCameraBtn.addEventListener('click', startCamera);
    }

    window.addEventListener('beforeunload', stopCamera);

    document.querySelectorAll('.nav-link').forEach(link => {
        link.addEventListener('click', () => stopCamera());
    });
    
    // Exercise categories mapping
    const exerciseCategories = {
        upper: ['push_up', 'hammer_curl', 'bicep_curl', 'tricep_dip', 'shoulder_press', 'lateral_raise'],
        lower: ['squat', 'lunge', 'side_lunge', 'deadlift', 'glute_bridge', 'calf_raise', 'wall_sit', 'leg_raise'],
        cardio: ['mountain_climber', 'high_knees', 'jumping_jack', 'plank']
    };
    
    // Exercise type info
    const exerciseTypeInfo = {
        'bilateral': {
            label: '↔️ Bilateral',
            color: '#9b59b6',
            note: '💡 This exercise alternates between left and right sides. Each side counts separately (e.g., left curl = 1, right curl = 2).'
        },
        'duration': {
            label: '⏱️ Duration',
            color: '#e67e22',
            note: '💡 This is a timed hold exercise. The counter shows seconds held in correct position.'
        },
        'standard': {
            label: '🔄 Standard',
            color: '#3498db',
            note: '💡 Standard repetition exercise. Each complete movement cycle counts as 1 rep.'
        }
    };
    
    // Exercise display names and descriptions
    const exerciseDetails = {
        'squat': { name: 'Squat', desc: 'Lower body compound movement targeting quads and glutes', icon: '🦵' },
        'push_up': { name: 'Push Up', desc: 'Upper body pushing exercise for chest and triceps', icon: '💪' },
        'hammer_curl': { name: 'Hammer Curl', desc: 'Bicep curl with neutral grip, alternating arms', icon: '💪' },
        'bicep_curl': { name: 'Bicep Curl', desc: 'Classic bicep exercise alternating between arms', icon: '💪' },
        'tricep_dip': { name: 'Tricep Dip', desc: 'Chair/bench dips for tricep strength', icon: '💪' },
        'shoulder_press': { name: 'Shoulder Press', desc: 'Overhead pressing for shoulder development', icon: '💪' },
        'lateral_raise': { name: 'Lateral Raise', desc: 'Side raises for shoulder width', icon: '💪' },
        'lunge': { name: 'Lunge', desc: 'Forward lunge alternating between legs', icon: '🦵' },
        'side_lunge': { name: 'Side Lunge', desc: 'Lateral lunge for inner thigh and glutes', icon: '🦵' },
        'deadlift': { name: 'Deadlift', desc: 'Hip hinge movement for hamstrings and back', icon: '🦵' },
        'glute_bridge': { name: 'Glute Bridge', desc: 'Hip bridge for glute activation', icon: '🦵' },
        'calf_raise': { name: 'Calf Raise', desc: 'Standing raises for calf muscles', icon: '🦵' },
        'wall_sit': { name: 'Wall Sit', desc: 'Isometric hold against wall for quad endurance', icon: '🦵' },
        'leg_raise': { name: 'Leg Raise', desc: 'Lying leg raises for lower abs', icon: '🔥' },
        'plank': { name: 'Plank', desc: 'Core stabilization hold exercise', icon: '🧘' },
        'mountain_climber': { name: 'Mountain Climber', desc: 'Dynamic cardio with alternating knee drives', icon: '🔥' },
        'high_knees': { name: 'High Knees', desc: 'Running in place with high knee lifts', icon: '🔥' },
        'jumping_jack': { name: 'Jumping Jack', desc: 'Classic full body cardio movement', icon: '🔥' }
    };
    
    // Load exercises from API
    async function loadExercises() {
        try {
            const response = await fetch('/exercises');
            const data = await response.json();
            exercisesData = data;
            exerciseCount.textContent = `(${data.count} exercises)`;
            renderExercises(data.exercises);
        } catch (error) {
            console.error('Error loading exercises:', error);
            exerciseGrid.innerHTML = '<div class="error">Failed to load exercises</div>';
        }
    }
    
    // Render exercise grid
    function renderExercises(exercises) {
        exerciseGrid.innerHTML = '';
        
        let filteredExercises = exercises;
        if (currentCategory !== 'all') {
            filteredExercises = exercises.filter(ex => exerciseCategories[currentCategory]?.includes(ex));
        }
        
        filteredExercises.forEach(exercise => {
            const info = exercisesData.info[exercise] || {};
            const details = exerciseDetails[exercise] || { name: exercise.replace(/_/g, ' '), desc: '', icon: '🏋️' };
            const typeInfo = exerciseTypeInfo[info.type] || exerciseTypeInfo['standard'];
            
            const div = document.createElement('div');
            div.className = 'exercise-option';
            div.setAttribute('data-exercise', exercise);
            div.setAttribute('data-type', info.type || 'standard');
            
            div.innerHTML = `
                <div class="exercise-icon">${details.icon}</div>
                <h3>${details.name}</h3>
                <span class="exercise-type-badge" style="background-color: ${typeInfo.color}">${typeInfo.label}</span>
            `;
            
            div.addEventListener('click', () => selectExercise(exercise, info));
            exerciseGrid.appendChild(div);
        });
    }
    
    // Select exercise
    function selectExercise(exercise, info) {
        // Remove previous selection
        document.querySelectorAll('.exercise-option').forEach(opt => opt.classList.remove('selected'));
        
        // Add selection to clicked
        const selected = document.querySelector(`[data-exercise="${exercise}"]`);
        if (selected) selected.classList.add('selected');
        
        selectedExercise = exercise;
        const hold = exercise === 'plank';
        document.querySelector('label[for="reps"]').textContent = hold ? 'Hold (seconds)' : 'Repetitions';
        repsInput.max = hold ? 3600 : 100;
        repsInput.value = info.reps || 10;
        
        // Show exercise info
        const details = exerciseDetails[exercise] || { name: exercise, desc: '' };
        const typeInfo = exerciseTypeInfo[info.type] || exerciseTypeInfo['standard'];
        
        infoName.textContent = details.name;
        infoType.textContent = typeInfo.label;
        infoType.style.backgroundColor = typeInfo.color;
        infoDescription.textContent = details.desc;
        infoNote.innerHTML = typeInfo.note;
        
        exerciseInfo.classList.remove('hidden');
    }
    
    // Category tab switching
    categoryTabs.forEach(tab => {
        tab.addEventListener('click', function() {
            categoryTabs.forEach(t => t.classList.remove('active'));
            this.classList.add('active');
            currentCategory = this.getAttribute('data-category');
            renderExercises(exercisesData.exercises || []);
        });
    });
    
    // Start workout
    startBtn.addEventListener('click', function() {
        if (!selectedExercise) {
            alert('Please select an exercise first!');
            return;
        }
        
        const sets = parseInt(setsInput.value);
        const reps = parseInt(repsInput.value);
        
        if (isNaN(sets) || sets < 1 || isNaN(reps) || reps < 1) {
            alert('Please enter valid numbers for sets and repetitions.');
            return;
        }
        
        // Start camera first if not started
        startCamera();
        
        // Start the exercise via API
        fetch('/start_exercise', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                exercise_type: selectedExercise,
                sets: sets,
                reps: reps
            }),
        })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                workoutRunning = true;
                lastSpokenRep = 0;
                lastSpokenFeedback = '';
                startBtn.disabled = true;
                stopBtn.disabled = false;
                
                // Update UI
                const details = exerciseDetails[selectedExercise] || { name: selectedExercise };
                currentExercise.textContent = details.name;
                currentSet.textContent = `1 / ${sets}`;
                currentReps.textContent = `0 / ${reps}`;
                currentReps.previousElementSibling.textContent = selectedExercise === 'plank' ? 'Seconds' : 'Repetitions';
                formScore.textContent = '--';
                formGrade.textContent = 'N/A';
                formGrade.className = 'status-value form-grade';
                speak(`Starting ${details.name}. ${sets} sets of ${reps}.`, true);
                
                // Start status polling (primary in server camera mode; fallback in browser mode)
                if (statusCheckInterval) clearInterval(statusCheckInterval);
                statusCheckInterval = setInterval(checkStatus, getCameraMode() === 'browser' ? 1500 : 500);
            } else {
                alert('Failed to start exercise: ' + (data.error || 'Unknown error'));
            }
        })
        .catch(error => {
            console.error('Error:', error);
            alert('An error occurred while starting the exercise.');
        });
    });
    
    // Stop workout
    stopBtn.addEventListener('click', function() {
        fetch('/stop_exercise', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            }
        })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                renderSummary(data);
                speak('Workout stopped.', true);
                resetWorkoutUI();
            }
        })
        .catch(error => {
            console.error('Error:', error);
        });
    });

    function applyLiveStatus(data) {
        if (!workoutRunning) return;

        renderSummary(data);
        if (!data.exercise_running && !data.workout_completed) {
            resetWorkoutUI();
            return;
        }
        if (data.workout_completed) {
            speak('Workout complete! Great job!', true);
            if (liveFeedbackEl) {
                liveFeedbackEl.textContent = '🎉 Workout Complete! Saved to Dashboard.';
                liveFeedbackEl.classList.remove('hidden');
            }
            resetWorkoutUI();
            return;
        }

        if (data.set_completed) {
            speak(`Set ${data.current_set - 1} complete! Take a short rest.`, true);
            lastSpokenRep = 0;
        } else if (typeof data.current_reps === 'number' && data.current_reps > lastSpokenRep) {
            lastSpokenRep = data.current_reps;
            speak(String(data.current_reps), true);
        }

        if (!data.feedback && liveFeedbackEl) liveFeedbackEl.classList.add('hidden');
        if (data.feedback && liveFeedbackEl) {
            liveFeedbackEl.textContent = data.feedback;
            liveFeedbackEl.classList.remove('hidden');
            const now = Date.now();
            if (data.feedback !== lastSpokenFeedback || now - lastFeedbackSpeechAt > 5000) {
                if (now - lastFeedbackSpeechAt > 4000) {
                    lastSpokenFeedback = data.feedback;
                    lastFeedbackSpeechAt = now;
                    speak(data.feedback, false);
                }
            }
        }
    }
    
    // Function to check status
    function checkStatus() {
        fetch('/get_status')
        .then(response => response.json())
        .then(data => applyLiveStatus(data))
        .catch(error => {
            console.error('Error checking status:', error);
        });
    }
    
    function renderSummary(data) {
        currentSet.textContent = `${data.current_set} / ${data.total_sets}`;
        currentReps.textContent = `${data.current_reps} / ${data.rep_goal}`;
        if (selectedExercise === 'bicep_curl' && data.counter_left != null) {
            currentReps.textContent += ` (L ${data.counter_left} · R ${data.counter_right})`;
        }
        formScore.textContent = data.avg_form_score ?? '--';
        const grade = data.form_grade ?? 'N/A';
        formGrade.textContent = grade;
        formGrade.className = 'status-value form-grade grade-' + grade[0].toLowerCase();
    }

    // Reset UI after workout ends
    function resetWorkoutUI() {
        workoutRunning = false;
        lastSpokenRep = -1;
        startBtn.disabled = false;
        stopBtn.disabled = true;
        
        if (statusCheckInterval) {
            clearInterval(statusCheckInterval);
            statusCheckInterval = null;
        }
        
    }
    
    // Initialize
    loadExercises();
});
