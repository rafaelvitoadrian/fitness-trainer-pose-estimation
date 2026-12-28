"""Timestamped motion samples. Angles are in degrees and times in seconds."""

from dataclasses import dataclass, field
from math import atan2, degrees, hypot, isfinite
from statistics import mean


SCALE = [
    (95, "A+"),
    (90, "A"),
    (85, "B+"),
    (80, "B"),
    (75, "C+"),
    (70, "C"),
    (60, "D"),
    (0, "F"),
]


def rounded(value):
    return int(value + 0.5)


def grade(score):
    if score is None:
        return "N/A"
    return next(label for minimum, label in SCALE if rounded(score) >= minimum)


def color(score):
    return {
        "A": (0, 200, 90),
        "B": (235, 150, 50),
        "C": (15, 200, 245),
        "D": (0, 140, 255),
        "F": (60, 76, 231),
        "N": (155, 155, 155),
    }[grade(score)[0]]


def quality(error, tolerance, span):
    return max(0, 100 - 100 * max(0, error - tolerance) / span)


def angle(a, b, c):
    x, y = a[0] - b[0], a[1] - b[1]
    u, v = c[0] - b[0], c[1] - b[1]
    if min(hypot(x, y), hypot(u, v)) < 1:
        raise ValueError("Degenerate limb")
    return degrees(atan2(abs(x * v - y * u), x * u + y * v))


@dataclass
class Sample:
    angle: float
    posture: float  # deviation from target
    asymmetry: float = 0
    sides: tuple = ()


def measure(name, landmarks, shape, visibility):
    """Return one sample per arm for curls, one combined sample otherwise."""
    h, w = shape[:2]

    def point(index):
        p = landmarks[index]
        if not (p.visibility >= visibility and 0 <= p.x <= 1 and 0 <= p.y <= 1):
            raise ValueError("Unreliable landmark")
        return p.x * w, p.y * h

    def side(i):
        shoulder, hip = point(11 + i), point(23 + i)
        if name in ("plank", "push_up"):
            ankle = point(27 + i)
            # Reject standing poses that also have a straight hip.
            if abs(ankle[0] - shoulder[0]) <= abs(ankle[1] - shoulder[1]):
                raise ValueError("Need horizontal body")
            line = angle(shoulder, hip, ankle)
            if name == "plank":
                elbow = point(13 + i)
                if elbow[1] <= shoulder[1]:
                    raise ValueError("Need supported shoulders")
                vertical = (shoulder[0], shoulder[1] + h)
                return Sample(line, angle(vertical, shoulder, elbow))
            return Sample(angle(shoulder, point(13 + i), point(15 + i)), 180 - line)
        if name == "bicep_curl":
            elbow = point(13 + i)
            return Sample(
                angle(shoulder, elbow, point(15 + i)), angle(hip, shoulder, elbow)
            )
        knee, ankle = point(25 + i), point(27 + i)
        knee_angle = angle(hip, knee, ankle)
        if name == "squat":
            return Sample(knee_angle, angle(shoulder, hip, (hip[0], hip[1] - h)))
        # Knee flexion relative to hip hinge, a 2D proxy for deadlift posture.
        hinge = angle(shoulder, hip, knee)
        return Sample(hinge, abs((180 - knee_angle) - 0.5 * (180 - hinge)))

    sides = {}
    for i, key in enumerate(("left", "right")):
        try:
            sides[key] = side(i)
        except (ValueError, IndexError, TypeError, AttributeError):
            pass
    if name == "bicep_curl":
        return sides
    if len(sides) != 2:
        return {}
    a, b = sides.values()
    return {
        "body": Sample(
            (a.angle + b.angle) / 2,
            max(a.posture, b.posture),
            abs(a.angle - b.angle),
            (a.angle, b.angle),
        )
    }


@dataclass
class Cycle:
    extension: float = 0
    start: float = None
    last: float = None
    samples: list = field(default_factory=list)
    reached: bool = False

    def update(self, sample, t, cfg):
        if self.last is not None and t - self.last > cfg["max_gap"]:
            self.clear()
        self.last = t
        a = sample.angle
        if self.start is None:
            if a >= cfg["ready"]:
                self.extension = max(self.extension, a)
            # Calibrate return threshold to observed extension within safe bounds.
            if not self.extension or a > self.extension - cfg["travel"]:
                return
            self.start = t
        self.samples.append(sample)
        self.reached |= a <= cfg["bottom"]
        elapsed = t - self.start
        if elapsed > cfg["timeout"]:
            self.clear()
        elif a >= max(cfg["ready"], self.extension - 12):
            valid = (
                self.reached and elapsed >= cfg["minimum"] and len(self.samples) >= 3
            )
            samples = self.samples
            self.clear()
            self.extension = a
            if valid:
                return samples, elapsed

    def clear(self):
        self.start = self.last = None
        self.extension = 0
        self.samples = []
        self.reached = False


class FormTracker:
    def __init__(self, name, cfg):
        self.name, self.cfg = name, cfg
        self.history = []
        self.total_score = 0
        self.set_number = 0
        self.next_set()

    def next_set(self):
        self.set_number += 1
        self.cycles = {key: Cycle() for key in ("left", "right", "body")}
        self.counts = dict.fromkeys(self.cycles, 0)
        self.last_time = self.hold_start = self.previous = None
        self.state, self.feedback = "ready", ""
        self.hold_scores = []
        self.seconds = 0

    @property
    def counter(self):
        return self.seconds if self.name == "plank" else sum(self.counts.values())

    @property
    def score(self):
        if self.history:
            return rounded(self.total_score / len(self.history))

    def record(self, key, t, metrics, weights):
        score = rounded(
            sum(metrics[k] * w for k, w in weights.items()) / sum(weights.values())
        )
        worst = min(metrics, key=metrics.get)
        tip = (
            {
                "range": "Luruskan tubuh."
                if self.name == "plank"
                else "Lengkapi rentang gerak.",
                "posture": self.cfg.get("cue", "Posisikan siku di bawah bahu."),
                "tempo": "Sesuaikan tempo gerakan.",
                "stability": "Jaga gerakan tetap stabil.",
                "symmetry": "Seimbangkan sisi kiri dan kanan.",
            }[worst]
            if metrics[worst] < 75
            else ""
        )
        self.total_score += score
        self.history.append(
            dict(
                side=key,
                set=self.set_number,
                time=round(t, 3),
                score=score,
                grade=grade(score),
                feedback=tip,
                components={k: rounded(v) for k, v in metrics.items()},
            )
        )
        self.feedback = tip

    def finish_cycle(self, key, t, samples, duration):
        cfg = self.cfg
        angles = [p.angle for p in samples]
        depth = min(angles)
        travel = sum(abs(a - b) for a, b in zip(angles, angles[1:]))
        reversal = travel - (angles[0] + angles[-1] - 2 * depth)
        low, high = cfg["tempo"]
        metrics = dict(
            range=quality(abs(depth - cfg["ideal"]), 8, 30),
            posture=quality(max(p.posture for p in samples), cfg["posture"], 30),
            stability=quality(reversal, 8, 45),
            tempo=quality(max(low - duration, duration - high), 0, 1.5),
        )
        weights = dict(range=30, posture=25, stability=15, tempo=15)
        if key == "body":
            metrics["symmetry"] = quality(max(p.asymmetry for p in samples), 8, 25)
            weights["symmetry"] = 15
        self.counts[key] += 1
        self.record(key, t, metrics, weights)

    def hold(self, p, t):
        cfg = self.cfg
        if not p or p.angle < cfg["minimum_line"] or p.posture > cfg["max_arm"]:
            self.hold_start = self.previous = None
            self.hold_scores.clear()
            self.seconds = 0
            self.state = "ready"
            if p:
                self.feedback = "Luruskan tubuh dan posisikan siku di bawah bahu."
            return
        self.state = "hold"
        if self.hold_start is None:
            self.hold_start = t
        self.hold_scores.append(
            (
                quality(180 - p.angle, 5, 25),
                quality(p.posture, 8, 32),
                quality(abs(p.angle - (self.previous or p.angle)), 2, 12),
                quality(p.asymmetry, 5, 20),
            )
        )
        self.previous = p.angle
        if t - self.hold_start + 1e-8 >= self.seconds + 1:
            self.seconds += 1
            keys = ("range", "posture", "stability", "symmetry")
            self.record(
                "hold",
                t,
                dict(zip(keys, map(mean, zip(*self.hold_scores)))),
                dict(zip(keys, (45, 25, 20, 10))),
            )
            self.hold_scores.clear()

    def update(self, samples, t):
        if not isfinite(t) or (self.last_time is not None and t <= self.last_time):
            return
        if (
            self.name == "plank"
            and self.last_time is not None
            and t - self.last_time > self.cfg["max_gap"]
        ):
            self.hold(None, t)
        self.last_time = t
        self.feedback = "" if samples else "Pastikan sendi terlihat jelas di kamera."
        if self.name == "plank":
            self.hold(samples.get("body"), t)
            return
        self.state = "ready"
        for key, cycle in self.cycles.items():
            if key not in samples:
                cycle.clear()
                continue
            p = samples[key]
            if p.posture > self.cfg["posture"] + 10:
                self.feedback = self.cfg["cue"]
            finished = cycle.update(p, t, self.cfg)
            if finished:
                self.finish_cycle(key, t, *finished)
            elif cycle.start is not None:
                self.state = "return" if cycle.reached else "flex"
