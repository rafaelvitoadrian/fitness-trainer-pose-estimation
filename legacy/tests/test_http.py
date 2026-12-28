import io
from types import SimpleNamespace
from unittest.mock import Mock

import cv2
import pytest

from tests.test_tracking import FRAME, pose


@pytest.fixture
def web(tmp_path, monkeypatch):
    monkeypatch.setenv("DB_PATH", str(tmp_path / "main.db"))
    monkeypatch.delenv("SINGLE_USER", raising=False)
    import app

    monkeypatch.setattr(app, "database", app.WorkoutLogger())
    monkeypatch.setattr(app, "workouts", {})
    monkeypatch.setattr(app, "video_analyses", {})
    monkeypatch.setitem(app.app.config, "TESTING", True)
    return app


def test_browser_completion_and_history(web, monkeypatch):
    a, b = web.app.test_client(), web.app.test_client()
    assert a.get("/health").status_code == 200
    assert a.get("/profile").status_code == 200
    assert a.post(
        "/start_exercise", json={"exercise_type": "squat", "sets": 1, "reps": 1}
    ).json["success"]
    assert a.get("/get_status").json["form_grade"] == "N/A"
    assert not b.get("/get_status").json["exercise_running"]
    estimator = Mock()
    monkeypatch.setattr(web, "PoseEstimator", lambda: estimator)
    now = [100.0]
    monkeypatch.setattr(web.time, "monotonic", lambda: now[0])
    for i, angle in enumerate([175, 130, 90, 125, 140, 175]):
        now[0] += 0.5
        estimator.estimate_pose.return_value = SimpleNamespace(
            pose_landmarks=SimpleNamespace(landmark=pose("squat", angle))
        )
        jpeg = cv2.imencode(".jpg", FRAME)[1].tobytes()
        data = a.post(
            "/api/live/frame", data={"frame": (io.BytesIO(jpeg), "x.jpg")}
        ).json
        assert data["workout_completed"] == (i == 5)
    for status in (data, a.get("/get_status").json, a.post("/stop_exercise").json):
        assert status["form_score"] == status["avg_form_score"] == 100
        assert status["form_grade"] == "A+" and status["current_reps"] == 1
    dashboard = a.get("/dashboard").data
    assert b'labels: ["Squat"]' in dashboard
    assert b"100/100 (A+)" in dashboard
    assert b"100/100 (A+)" not in b.get("/dashboard").data


def test_invalid_goals_and_stop_early(web):
    c = web.app.test_client()
    assert (
        c.post(
            "/start_exercise", json={"exercise_type": "plank", "reps": 0}
        ).status_code
        == 400
    )
    c.post("/start_exercise", json={"exercise_type": "plank"})
    assert c.get("/get_status").json["unit"] == "seconds"
    assert c.post("/stop_exercise").json["avg_form_score"] is None
    assert not next(iter(web.workouts.values())).logger.get_recent_workouts()


def test_video_owner_and_missing_score(web):
    a, b = web.app.test_client(), web.app.test_client()
    a.get("/")
    with a.session_transaction() as session:
        owner = session["browser_id"]
    web.video_analyses["sample"] = dict(
        owner=owner,
        status="completed",
        unit="seconds",
        progress=100,
        reps=0,
        form_score=None,
        avg_form_score=None,
        grade="N/A",
        state="ready",
        feedback="",
    )
    path = "/api/video/status/sample"
    assert a.get(path).json["grade"] == "N/A"
    assert b.get(path).json["status"] == "not_found"
    assert b.get("/api/video/processed/sample").status_code == 404


def test_bundled_video_pipeline(web, tmp_path, monkeypatch):
    """Opt in locally with RUN_VIDEO_TEST=1. No trainer labels are assumed."""
    import os
    import time
    from exercises.form import grade, rounded

    if os.getenv("RUN_VIDEO_TEST") != "1":
        pytest.skip("full video inference is opt-in")
    monkeypatch.setattr(web, "UPLOAD_FOLDER", str(tmp_path))
    client = web.app.test_client()
    with open("data/dumbel-workout.mp4", "rb") as video:
        job = client.post(
            "/api/video/upload",
            data={"video": (video, "sample.mp4"), "exercise_type": "bicep_curl"},
        ).json
    assert job["success"]
    limit = time.monotonic() + 300
    while time.monotonic() < limit:
        result = client.get("/api/video/status/" + job["video_id"]).json
        assert result["grade"] == grade(result["form_score"])
        if result["status"] not in ("processing", "queued"):
            break
        time.sleep(0.5)
    assert result["status"] == "completed"
    rows = result["history"]
    assert len(rows) == result["reps"] > 0
    assert {r["side"] for r in rows} == {"left", "right"}
    expected = rounded(sum(r["score"] for r in rows) / len(rows))
    assert expected == result["form_score"] == result["avg_form_score"]
    assert result["has_processed_video"]
    with client.get(
        result["processed_video_url"], headers={"Range": "bytes=0-100"}
    ) as response:
        assert response.status_code == 206
