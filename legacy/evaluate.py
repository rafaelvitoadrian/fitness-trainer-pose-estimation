"""Compare completed video_processor JSON files with independent annotations."""

import argparse
import csv
import json
from collections import defaultdict
from pathlib import Path
from statistics import mean


def evaluate(manifest):
    groups = defaultdict(list)
    with manifest.open(encoding="utf-8-sig", newline="") as source:
        for row in csv.DictReader(source):
            data = json.loads((manifest.parent / row["result"]).read_text())
            if data["status"] != "completed":
                raise ValueError(f"Incomplete analysis: {row['result']}")
            name = row["exercise"]
            unit = "seconds" if name == "plank" else "reps"
            if data["unit"] != unit or data.get("exercise", name) != name:
                raise ValueError(f"Exercise mismatch: {row['result']}")
            count_error = abs(data["reps"] - int(row["count"]))
            score = data["avg_form_score"]
            error = None
            if row["score"] and score is not None:
                error = abs(score - float(row["score"]))
            groups[name].append((count_error, error, score is not None))
    report = {}
    for name, rows in groups.items():
        errors = [err for _, err, _ in rows if err is not None]
        report[name] = dict(
            clips=len(rows),
            exact_count_fraction=mean(count == 0 for count, _, _ in rows),
            count_mae=mean(count for count, _, _ in rows),
            unit="seconds" if name == "plank" else "reps",
            unscored=sum(not scored for _, _, scored in rows),
            scored_pairs=len(errors),
            score_mae=mean(errors) if errors else None,
        )
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    print(json.dumps(evaluate(parser.parse_args().manifest), indent=2))
