#!/usr/bin/env python3
"""Inspect local build artifacts and optionally time Android activity launches."""
import argparse
import collections
import json
import math
import pathlib
import re
import statistics
import subprocess
import time
import zipfile

ROOT = pathlib.Path(__file__).resolve().parents[1]


def artifact(path):
    path = pathlib.Path(path)
    with zipfile.ZipFile(path) as archive:
        groups = collections.defaultdict(lambda: [0, 0])
        for entry in archive.infolist():
            parts = entry.filename.split("/")
            if path.suffix == ".aab" and len(parts) > 1:
                parts = parts[1:]
            if parts[0] in ("lib", "dex", "res", "assets", "resources.arsc"):
                group = parts[0]
            elif parts[0].endswith(".dex"):
                group = "dex"
            else:
                group = "other"
            groups[group][0] += entry.file_size
            groups[group][1] += entry.compress_size
    return {"path": str(path), "file_bytes": path.stat().st_size,
            "zip_entries": {k: {"uncompressed_bytes": v[0], "compressed_bytes": v[1]}
                            for k, v in sorted(groups.items())}}


def adb(args, serial):
    cmd = ["adb"] + (["-s", serial] if serial else []) + args
    return subprocess.run(cmd, check=True, text=True, capture_output=True).stdout


def launches(package, activity, count, serial):
    if not re.fullmatch(r"[A-Za-z0-9_.]+", package) or not re.fullmatch(r"[A-Za-z0-9_.$]+", activity):
        raise ValueError("Invalid package or activity name")
    samples = []
    for _ in range(count):
        adb(["shell", "am", "force-stop", package], serial)
        output = adb(["shell", "am", "start", "-W", "-n", package + "/" + activity], serial)
        match = re.search(r"^TotalTime:\s*(\d+)", output, re.MULTILINE)
        if not match or "Status: ok" not in output:
            raise RuntimeError("Launch failed: " + output.strip())
        samples.append(int(match.group(1)))
        time.sleep(1)
    return {"metric": "am start TotalTime, milliseconds; activity display only",
            "samples": samples, "median": statistics.median(samples),
            "p90_nearest_rank": sorted(samples)[math.ceil(len(samples) * .9) - 1]}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--artifact", action="append", default=[], type=pathlib.Path)
    parser.add_argument("--package", help="Installed test package; enables force-stop launch timing")
    parser.add_argument("--activity", default="com.budgett.app.MainActivity")
    parser.add_argument("--serial")
    parser.add_argument("--runs", type=int, default=20)
    args = parser.parse_args()
    if not args.artifact and not args.package:
        parser.error("Provide --artifact or --package")
    if args.runs < 1:
        parser.error("--runs must be positive")
    result = {"artifacts": [artifact(p) for p in args.artifact]}
    if args.package:
        result["launch"] = launches(args.package, args.activity, args.runs, args.serial)
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
