import json
import os
import sqlite3
import threading
from datetime import datetime, timedelta


class WorkoutLogger:
    """SQLite-backed workout and user profile storage."""

    def __init__(self, db_path=None):
        default_dir = os.environ.get("DB_DIR", os.path.join(os.path.dirname(__file__)))
        self.db_path = db_path or os.environ.get("DB_PATH", os.path.join(default_dir, "workouts.db"))
        os.makedirs(os.path.dirname(os.path.abspath(self.db_path)), exist_ok=True)
        self._lock = threading.Lock()
        self._init_db()

    def _connect(self):
        conn = sqlite3.connect(self.db_path, timeout=15)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self):
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS workouts (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    created_at TEXT NOT NULL,
                    workout_date TEXT NOT NULL,
                    exercise_type TEXT NOT NULL,
                    sets INTEGER NOT NULL DEFAULT 1,
                    reps INTEGER NOT NULL DEFAULT 0,
                    duration_seconds INTEGER NOT NULL DEFAULT 0,
                    avg_form_score REAL NOT NULL DEFAULT 0
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS user_profile (
                    id INTEGER PRIMARY KEY CHECK (id = 1),
                    name TEXT DEFAULT '',
                    title TEXT DEFAULT 'Fitness Enthusiast',
                    age INTEGER,
                    gender TEXT,
                    height REAL,
                    weight REAL,
                    updated_at TEXT
                )
                """
            )
            columns = {row["name"] for row in conn.execute("PRAGMA table_info(workouts)")}
            if "history" not in columns:
                conn.execute("ALTER TABLE workouts ADD COLUMN history TEXT DEFAULT '[]'")
                conn.execute("ALTER TABLE workouts ADD COLUMN scored INTEGER DEFAULT 1")
                conn.execute("UPDATE workouts SET scored = 0 WHERE avg_form_score = 0")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_workouts_date ON workouts(workout_date)")
            conn.commit()

    def session_key(self):
        """Persist a random signing key across restarts on a private volume."""
        with self._lock, self._connect() as conn:
            conn.execute("CREATE TABLE IF NOT EXISTS settings (name TEXT PRIMARY KEY, value BLOB)")
            conn.execute("INSERT OR IGNORE INTO settings VALUES ('session_key', ?)", (os.urandom(32),))
            return conn.execute("SELECT value FROM settings WHERE name='session_key'").fetchone()[0]

    def health_check(self):
        with self._lock, self._connect() as conn:
            conn.execute("SELECT 1").fetchone()
        return True

    def log_workout(self, exercise_type, sets, reps, duration_seconds=0, avg_form_score=None, history=None):
        now = datetime.now()
        created_at = now.isoformat(timespec="seconds")
        workout_date = now.strftime("%Y-%m-%d")
        with self._lock, self._connect() as conn:
            cur = conn.execute(
                """
                INSERT INTO workouts (created_at, workout_date, exercise_type, sets, reps, duration_seconds, avg_form_score, history, scored)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    created_at,
                    workout_date,
                    str(exercise_type or "unknown"),
                    int(sets or 0),
                    int(reps or 0),
                    max(0, int(duration_seconds or 0)),
                    float(avg_form_score or 0.0), json.dumps(history or []), int(avg_form_score is not None),
                ),
            )
            conn.commit()
            return {
                "id": cur.lastrowid,
                "date": workout_date,
                "exercise_type": exercise_type,
                "sets": int(sets or 0),
                "reps": int(reps or 0),
                "duration_seconds": max(0, int(duration_seconds or 0)),
                "avg_form_score": avg_form_score,
            }

    def get_recent_workouts(self, limit=5):
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                """
                SELECT id, created_at, workout_date, exercise_type, sets, reps, duration_seconds, avg_form_score, history, scored
                FROM workouts
                ORDER BY id DESC
                LIMIT ?
                """,
                (int(limit),),
            ).fetchall()
        result = []
        for r in rows:
            dur_sec = int(r["duration_seconds"] or 0)
            result.append(
                {
                    "id": r["id"],
                    "date": r["workout_date"],
                    "created_at": r["created_at"],
                    "exercise_type": r["exercise_type"],
                    "sets": int(r["sets"] or 0),
                    "reps": int(r["reps"] or 0),
                    "duration_seconds": dur_sec,
                    "duration": round(dur_sec / 60, 1),
                    "avg_form_score": int(r["avg_form_score"]+0.5) if r["scored"] else None,
                    "history": json.loads(r["history"]),
                }
            )
        return result

    def get_weekly_stats(self):
        today = datetime.now().date()
        start_date = (today - timedelta(days=6)).strftime("%Y-%m-%d")
        stats = {}
        for i in range(6, -1, -1):
            day = (today - timedelta(days=i)).strftime("%Y-%m-%d")
            stats[day] = {"workout_count": 0, "total_reps": 0, "total_duration": 0}

        with self._lock, self._connect() as conn:
            rows = conn.execute(
                """
                SELECT workout_date, COUNT(*) AS cnt, COALESCE(SUM(reps), 0) AS total_reps,
                       COALESCE(SUM(duration_seconds), 0) AS total_duration
                FROM workouts
                WHERE workout_date >= ?
                GROUP BY workout_date
                """,
                (start_date,),
            ).fetchall()

        for r in rows:
            day = r["workout_date"]
            if day in stats:
                stats[day] = {
                    "workout_count": int(r["cnt"] or 0),
                    "total_reps": int(r["total_reps"] or 0),
                    "total_duration": int(r["total_duration"] or 0),
                }
        return stats

    def get_exercise_distribution(self):
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                """
                SELECT exercise_type, COUNT(*) AS cnt
                FROM workouts
                GROUP BY exercise_type
                ORDER BY cnt DESC
                """
            ).fetchall()
        return {r["exercise_type"]: int(r["cnt"]) for r in rows}

    def get_exercise_stats(self):
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                """
                SELECT exercise_type, COUNT(*) AS cnt, COALESCE(SUM(reps), 0) AS total_reps
                FROM workouts
                GROUP BY exercise_type
                ORDER BY cnt DESC
                """
            ).fetchall()
        return [
            {
                "exercise": r["exercise_type"],
                "count": int(r["cnt"]),
                "total_reps": int(r["total_reps"]),
            }
            for r in rows
        ]

    def _calculate_streak_days(self):
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                "SELECT DISTINCT workout_date FROM workouts ORDER BY workout_date DESC"
            ).fetchall()
        if not rows:
            return 0
        dates = {datetime.strptime(r["workout_date"], "%Y-%m-%d").date() for r in rows}
        today = datetime.now().date()
        cursor = today if today in dates else today - timedelta(days=1)
        streak = 0
        while cursor in dates:
            streak += 1
            cursor -= timedelta(days=1)
        return streak

    def get_user_stats(self):
        today_str = datetime.now().strftime("%Y-%m-%d")
        with self._lock, self._connect() as conn:
            row = conn.execute(
                """
                SELECT COUNT(*) AS total_workouts,
                       COUNT(DISTINCT exercise_type) AS total_exercises,
                       COALESCE(SUM(reps), 0) AS total_reps,
                       AVG(CASE WHEN scored THEN avg_form_score END) AS avg_form_score
                FROM workouts
                """
            ).fetchone()
            today_row = conn.execute(
                "SELECT COALESCE(SUM(reps), 0) AS today_reps FROM workouts WHERE workout_date = ?",
                (today_str,),
            ).fetchone()

        return {
            "total_workouts": int(row["total_workouts"] or 0),
            "total_exercises": int(row["total_exercises"] or 0),
            "total_reps": int(row["total_reps"] or 0),
            "today_reps": int(today_row["today_reps"] or 0),
            "avg_form_score": int(row["avg_form_score"]+0.5) if row["avg_form_score"] is not None else None,
            "streak_days": self._calculate_streak_days(),
        }

    def get_dashboard_stats(self):
        user_stats = self.get_user_stats()
        weekly = self.get_weekly_stats()
        user_stats["weekly_workouts"] = sum(d["workout_count"] for d in weekly.values())
        return user_stats

    def get_profile(self):
        with self._lock, self._connect() as conn:
            row = conn.execute("SELECT * FROM user_profile WHERE id = 1").fetchone()
        if not row:
            return {}
        return {
            "name": row["name"] or "",
            "title": row["title"] or "Fitness Enthusiast",
            "age": row["age"],
            "gender": row["gender"],
            "height": row["height"],
            "weight": row["weight"],
        }

    def save_profile(self, data):
        now = datetime.now().isoformat(timespec="seconds")
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO user_profile (id, name, title, age, gender, height, weight, updated_at)
                VALUES (1, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    name = excluded.name,
                    title = excluded.title,
                    age = excluded.age,
                    gender = excluded.gender,
                    height = excluded.height,
                    weight = excluded.weight,
                    updated_at = excluded.updated_at
                """,
                (
                    data.get("name", ""),
                    data.get("title", "Fitness Enthusiast"),
                    data.get("age"),
                    data.get("gender"),
                    data.get("height"),
                    data.get("weight"),
                    now,
                ),
            )
            conn.commit()
        return self.get_profile()
