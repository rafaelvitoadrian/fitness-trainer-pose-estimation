"""One workout controller per browser, shared by both camera transports."""

import threading
import time
from exercises.engine import ExerciseEngine
from exercises.form import grade


class Workout:
    def __init__(self, logger):
        self.logger = logger
        self.lock = threading.RLock()
        self.engine = ExerciseEngine()
        self.goal = self.sets = self.completed = 0
        self.running = False
        self.estimator = None
        self.touched = time.monotonic()
        self.feedback = ""

    def start(self, name, goal, sets):
        engine = ExerciseEngine()
        if not engine.set_exercise(name):
            return False
        self.engine = engine
        self.goal, self.sets, self.completed = goal, sets, 0
        self.started = time.monotonic()
        if name == "plank":
            engine.exercise.target_duration = goal
        self.running = True
        self.feedback = ""
        return True

    def status(self):
        data = self.engine.get_status()
        score = data.get("avg_form_score")
        return dict(
            success=True,
            exercise_running=self.running,
            current_reps=self.engine.get_counter(),
            current_set=self.completed + int(self.running),
            total_sets=self.sets,
            rep_goal=self.goal,
            unit=data.get("unit", "reps"),
            feedback=self.feedback,
            last_result=data.get("last_result"),
            counter_left=data.get("counter_left"),
            counter_right=data.get("counter_right"),
            form_score=score,
            avg_form_score=score,
            form_grade=grade(score),
            workout_completed=bool(self.sets and self.completed == self.sets),
        )

    def stop(self):
        if not self.running:
            return
        ex = self.engine.exercise
        total = self.completed * self.goal + (
            ex.counter if self.completed < self.sets else 0
        )
        if ex.tracker and ex.name != "plank":
            total = len(ex.tracker.history)
        history = ex.tracker.history if ex.tracker else []
        if total or history:
            self.logger.log_workout(
                self.engine.exercise_name,
                self.completed,
                0 if ex.name == "plank" else total,
                int(time.monotonic() - self.started),
                self.engine.get_status()["avg_form_score"],
                history=history,
            )
        self.running = False

    def process(self, frame, landmarks, timestamp=None, overlay=False):
        self.touched = time.monotonic()
        if not self.running:
            return self.status()
        result = self.engine.process_frame(frame, landmarks, timestamp)
        self.feedback = " ".join(item["message"] for item in result.get("feedback", []))
        if overlay:
            self.engine.draw_status_overlay(frame, self.goal, self.sets, self.completed)
            self.engine.draw_form_score(frame)
        done = self.engine.get_counter() >= self.goal
        if done:
            self.completed += 1
            if self.completed == self.sets:
                self.stop()
            else:
                self.engine.reset(next_set=True)
        return dict(self.status(), set_completed=done)
