"""Deterministic sensor traces including full, partial and interrupted cycles."""

import math
from types import SimpleNamespace

import numpy as np
import pytest

from exercises.form import grade, Sample, measure
from exercises.engine import ExerciseEngine
from exercises.loader import load_exercise, get_available_exercises
from exercises.workout import Workout
from db.workout_logger import WorkoutLogger
from video_processor import draw_stats_overlay

MOVES = ["squat", "push_up", "deadlift", "bicep_curl"]
FRAME = np.zeros((480, 640, 3), np.uint8)


def trace(tracker, angles, step=0.5, posture=0, side=None, start=0):
    side = side or ("left" if tracker.name == "bicep_curl" else "body")
    for i, angle in enumerate(angles):
        tracker.update(
            {side: Sample(angle, posture)} if angle else {}, start + i * step
        )


@pytest.mark.parametrize(
    "score,label",
    [
        (None, "N/A"),
        (0, "F"),
        (59, "F"),
        (59.5, "D"),
        (60, "D"),
        (69, "D"),
        (70, "C"),
        (74, "C"),
        (75, "C+"),
        (79, "C+"),
        (79.5, "B"),
        (80, "B"),
        (84, "B"),
        (85, "B+"),
        (89, "B+"),
        (90, "A"),
        (94, "A"),
        (95, "A+"),
        (100, "A+"),
    ],
)
def test_grade(score, label):
    assert grade(score) == label


@pytest.mark.parametrize("name", MOVES)
def test_count_on_complete_return_only(name):
    t = load_exercise(name).tracker
    bottom = t.cfg["ideal"]
    trace(t, [175, 135, bottom, bottom + 14, bottom, 130])
    assert t.counter == 0 and t.score is None
    trace(t, [175, 174, 168, 175], start=3)
    assert t.counter == 1 and t.history[0]["components"]["stability"] < 100


@pytest.mark.parametrize("name", MOVES)
@pytest.mark.parametrize(
    "angles,step",
    [
        ([175, 140, 125, 145, 175], 0.5),
        ([120, 40, 120, 175], 0.5),
        ([175, 125, 40, 125, 175], 0.05),
        ([175, 130, 40, 130, 175], 1),
        ([175, 130, 40, None, 130, 175], 0.5),
    ],
)
def test_reject_invalid_cycles(name, angles, step):
    t = load_exercise(name).tracker
    trace(t, angles, step)
    assert not t.counter and t.score is None


@pytest.mark.parametrize("name", MOVES)
def test_tempo_posture_depth_and_calibration(name):
    t = load_exercise(name).tracker
    ready = t.cfg["ready"]
    angles = [ready, 120, t.cfg["ideal"], 110, 130, ready]
    trace(t, angles)
    assert t.score == 100
    trace(t, angles, start=3, step=0.2, posture=80)
    metrics = t.history[-1]["components"]
    assert metrics["tempo"] < 100 and metrics["posture"] == 0
    assert t.history[-1]["feedback"] and t.score < 100
    angles[2] = t.cfg["bottom"]
    trace(t, angles, start=5)
    assert t.history[-1]["components"]["range"] < 100


def test_independent_curls():
    t = load_exercise("bicep_curl").tracker
    for i, a in enumerate([170, 130, 40, 110, 150, 170]):
        t.update(dict(left=Sample(a, 0), right=Sample(a, 40)), i * 0.5)
    assert t.counter == 2 and t.counts["left"] == t.counts["right"] == 1
    assert t.history[0]["score"] > t.history[1]["score"]


def test_plank_missing_posture_and_duplicates():
    t = load_exercise("plank").tracker
    trace(t, [180, 180, 180])
    assert t.counter == 1 and t.score == 100
    trace(t, [130, 170, 170, None, 180], start=1.5)
    assert t.counter == 0
    trace(t, [160, 160, 160], start=5)
    assert t.counter == 1 and len(t.history) == 2 and t.score < 100
    t.update({}, 6)
    assert t.counter == 1


def pose(name, degrees=180):
    points = [SimpleNamespace(x=0.5, y=0.5, visibility=1.0) for _ in range(33)]

    def put(i, x, y):
        points[i].x = x / 640
        points[i].y = y / 480

    dx, dy = 75 * math.sin(math.radians(degrees)), -75 * math.cos(math.radians(degrees))
    for i in (0, 1):
        put(11 + i, 180, 100)
        put(23 + i, 180, 180)
        put(25 + i, 180, 255)
        put(27 + i, 180 + dx, 255 + dy)
        if name == "deadlift":
            put(25 + i, 180 + dx, 180 + dy)
            put(27 + i, 180 + dx, 255 + dy)
        if name in ("push_up", "plank"):
            put(23 + i, 320, 100)
            put(27 + i, 520, 100)
        put(13 + i, 180, 175)
        put(15 + i, 180 + dx, 175 + dy)
    return points


@pytest.mark.parametrize("name", MOVES + ["plank"])
def test_real_landmark_path_and_reset(name):
    engine = ExerciseEngine()
    assert engine.set_exercise(name)
    assert engine.get_status()["form_grade"] == "N/A"
    engine.draw_form_score(FRAME)
    for i, a in enumerate(
        [175, 130, 40 if name == "bicep_curl" else 90, 120, 140, 175]
    ):
        status = engine.process_frame(FRAME, pose(name, a), timestamp=i * 0.5)
    assert status["counter"] == (2 if name in ("bicep_curl", "plank") else 1)
    assert status["form_grade"] == grade(status["avg_form_score"]) != "N/A"
    engine.reset()
    assert engine.get_counter() == 0 and engine.get_status()["form_score"] is None


def test_visibility_orientation_and_scale():
    points = pose("squat", 90)
    assert measure("squat", points, FRAME.shape, 0.5) == measure(
        "squat", points, (960, 1280), 0.5
    )
    assert not measure("plank", points, FRAME.shape, 0.5)
    points[25].visibility = 0.1
    assert not measure("squat", points, FRAME.shape, 0.5)
    points[11].x = -1
    assert list(measure("bicep_curl", points, FRAME.shape, 0.5)) == ["right"]


def test_legacy_and_video_overlay():
    for name in get_available_exercises():
        engine = ExerciseEngine()
        assert engine.set_exercise(name)
        if not engine.exercise.tracker:
            assert engine.process_frame(FRAME, pose(name))["success"]
    for value in (None, 0, 87):
        draw_stats_overlay(FRAME, dict(reps=0, form_score=value, grade=grade(value)))


def test_sets_persistence_and_zero(tmp_path):
    db = WorkoutLogger(str(tmp_path / "workouts.db"))
    workout = Workout(db)
    workout.start("squat", 1, 2)
    for n, bottom in enumerate((90, 108)):
        for i, a in enumerate([175, 130, bottom, 120, 140, 175]):
            status = workout.process(
                FRAME, pose("squat", a), n * 3 + i * 0.5, overlay=True
            )
        assert status["set_completed"]
        if not n:
            assert status["current_reps"] == 0 and status["avg_form_score"] == 100
    assert status["workout_completed"] and status["current_reps"] == 1
    assert status["form_score"] == 95 and status["form_grade"] == "A+"
    workout.stop()
    (row,) = db.get_recent_workouts()
    assert row["reps"] == 2 and len(row["history"]) == 2 and row["avg_form_score"] == 95
    db.log_workout("squat", 1, 1, avg_form_score=0)
    db.log_workout("squat", 1, 1)
    assert db.get_user_stats()["avg_form_score"] == 48


def test_evaluation_reports_coverage(tmp_path):
    import json
    from evaluate import evaluate

    manifest = tmp_path / "labels.csv"
    manifest.write_text(
        "exercise,result,count,score\nplank,one.json,5,80\nplank,two.json,0,\n"
    )
    for filename, count, value in (("one", 3, 75), ("two", 0, None)):
        (tmp_path / f"{filename}.json").write_text(
            json.dumps(
                dict(
                    status="completed", reps=count, unit="seconds", avg_form_score=value
                )
            )
        )
    report = evaluate(manifest)["plank"]
    assert report["count_mae"] == 1 and report["exact_count_fraction"] == 0.5
    assert report["unscored"] == 1 and report["score_mae"] == 5


def test_plank_hold_does_not_log_reps(tmp_path):
    db = WorkoutLogger(str(tmp_path / "db.sqlite"))
    workout = Workout(db)
    workout.start("plank", 2, 1)
    for i in range(5):
        status = workout.process(FRAME, pose("plank"), i / 2)
    assert status["workout_completed"] and status["unit"] == "seconds"
    (row,) = db.get_recent_workouts()
    assert row["reps"] == 0 and len(row["history"]) == 2


def test_symmetry_and_sampling_rate():
    for rate in (8, 30, 60):
        t = load_exercise("squat").tracker
        for i in range(4 * rate + 1):
            angle = 90 + 85 * abs(i / rate - 2) / 2
            t.update({"body": Sample(angle, 10, 35)}, i / rate)
        assert t.counter == 1 and t.score == 85
        assert t.history[0]["components"]["symmetry"] == 0
