"""Roll up public PyFleet snapshots by repository and UTC date."""

import json
import re
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

DAYS = 365


def rollup(previous, pack, today):
    cutoff = today - timedelta(days=DAYS - 1)
    rows = {}
    for key, row in previous.items():
        day = date.fromisoformat(key)
        if day > today:
            raise ValueError("Refusing to overwrite newer history")
        if day >= cutoff:
            rows[day.isoformat()] = row

    declarations = {
        "runtime": pack["deps"],
        "dev": pack["dev"],
        **{f"extra/{k}": v for k, v in pack["optional"].items()},
    }
    rows[today.isoformat()] = {
        "python": pack["py"],
        "coverage": pack["cov"],
        "tests": pack["tests"],
        "ci": pack["history"][0][2],
        "stars": pack["stars"],
        "dependencies": sorted(
            f"{group}: {item}"
            for group, items in declarations.items()
            for item in items
        ),
    }
    return rows


def generate(data, archive, output):
    today = datetime.fromisoformat(data["updated"]).astimezone(timezone.utc).date()
    output.mkdir(parents=True, exist_ok=True)
    seen = set()
    for pack in data["packs"]:
        key = pack["repositoryId"]
        if not re.fullmatch(r"[a-zA-Z0-9_=-]+", key) or key in seen:
            raise ValueError("Invalid or duplicate repository identifier")
        seen.add(key)
        path = archive / f"{key}.json"
        previous = json.loads(path.read_text()) if path.exists() else {}
        rows = rollup(previous, pack, today)
        (output / path.name).write_text(
            json.dumps(rows, sort_keys=True, indent=1) + "\n"
        )


if __name__ == "__main__":
    generate(
        json.loads(Path("public/data.json").read_text()),
        Path("archive/history"),
        Path("public/history"),
    )
