#!/usr/bin/env python3
"""Measure A / B / C on the FLIGHT refraction proof PNG."""

from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image


def lum(rgb: tuple[int, int, int]) -> float:
    r, g, b = rgb
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def ndc_x(width: int, x: float) -> int:
    return round(((x + 1) * 0.5) * (width - 1))


def ndc_y(height: int, y: float) -> int:
    return round((1 - (y + 1) * 0.5) * (height - 1))


def mean(samples: list[tuple[int, int, int]]) -> list[int]:
    if not samples:
        return [0, 0, 0]
    n = len(samples)
    return [round(sum(s[i] for s in samples) / n) for i in range(3)]


def sample(img: Image.Image, x: int, y: int) -> tuple[int, int, int]:
    x = min(max(x, 0), img.width - 1)
    y = min(max(y, 0), img.height - 1)
    px = img.getpixel((x, y))
    return (px[0], px[1], px[2])


def local_minima(vals: list[float], min_sep: int = 10) -> list[int]:
    out: list[int] = []
    for i in range(2, len(vals) - 2):
        if vals[i] < vals[i - 1] and vals[i] < vals[i + 1] and vals[i] < 90:
            if not out or i - out[-1] >= min_sep:
                out.append(i)
    return out


def main() -> None:
    proof_path, hall_path, frame_path, out_path = sys.argv[1:5]
    bird = Image.open(proof_path).convert("RGB")
    hall = Image.open(hall_path).convert("RGB")
    meta = json.loads(Path(frame_path).read_text())
    frame = meta.get("frame") or {}
    box = frame.get("ndc") or {"minX": -0.2, "maxX": 0.4, "minY": -0.5, "maxY": 0.55}
    w, h = bird.size
    x0 = max(8, ndc_x(w, box["minX"]) - 90)
    x1 = min(w - 8, ndc_x(w, box["maxX"]) + 90)
    y_scan = min(max(ndc_y(h, (box["minY"] + box["maxY"]) * 0.42), 40), h - 40)
    bird_left = ndc_x(w, box["minX"])
    bird_right = ndc_x(w, box["maxX"])

    hall_L = [lum(sample(hall, x, y_scan)) for x in range(x0, x1 + 1)]
    bird_L = [lum(sample(bird, x, y_scan)) for x in range(x0, x1 + 1)]
    mins = local_minima(hall_L)
    xs = list(range(x0, x1 + 1))
    hall_min_x = [xs[i] for i in mins]
    outside = [i for i in mins if xs[i] < bird_left - 6]
    through = [i for i in mins if bird_left <= xs[i] <= bird_right]
    pick_a = outside[-1] if outside else (mins[0] if mins else None)
    pick_b = through[len(through) // 2] if through else (through[0] if through else None)

    a_samples: list[tuple[int, int, int]] = []
    b_samples: list[tuple[int, int, int]] = []
    b_x = None
    a_x = None
    if pick_a is not None:
        a_x = xs[pick_a]
        for dy in range(-4, 5):
            a_samples.append(sample(hall, a_x, y_scan + dy))
    if pick_b is not None:
        expected = xs[pick_b]
        best_x = expected
        best = 1e9
        for x in range(bird_left, bird_right + 1):
            L = lum(sample(bird, x, y_scan))
            # Prefer a dark-ish transmitted bar near the hall bar, not a gap.
            score = abs(x - expected) * 0.35 + L
            if 8 < L < 140 and score < best:
                best = score
                best_x = x
        b_x = best_x
        for dy in range(-4, 5):
            b_samples.append(sample(bird, best_x, y_scan + dy))

    c_x = round(ndc_x(w, box["maxX"] * 0.62 + box["minX"] * 0.38))
    c_y = ndc_y(h, box["minY"] + 0.1)
    c_samples = [sample(bird, c_x + dx, c_y + dy) for dy in range(-3, 4) for dx in range(-3, 4)]

    A = mean(a_samples)
    B = mean(b_samples)
    C = mean(c_samples)
    report = {
        "size": [w, h],
        "scanY": y_scan,
        "birdX": [bird_left, bird_right],
        "hallMinima": hall_min_x,
        "A": {"xy": [a_x, y_scan], "rgb": A, "L": round(lum(tuple(A)))},
        "B": {"xy": [b_x, y_scan], "rgb": B, "L": round(lum(tuple(B)))},
        "C": {"xy": [c_x, c_y], "rgb": C, "L": round(lum(tuple(C)))},
        "hasScene": frame.get("hasScene"),
        "fill": frame.get("fill"),
        "scanHall": [round(v) for v in hall_L[::8]],
        "scanBird": [round(v) for v in bird_L[::8]],
    }
    Path(out_path).write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2))
    print(f"A RGB: {A[0]}, {A[1]}, {A[2]}")
    print(f"B RGB: {B[0]}, {B[1]}, {B[2]}")
    print(f"C RGB: {C[0]}, {C[1]}, {C[2]}")


if __name__ == "__main__":
    main()
