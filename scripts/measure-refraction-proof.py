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


def main() -> None:
    proof_path, hall_path, frame_path, out_path = sys.argv[1:5]
    bird = Image.open(proof_path).convert("RGB")
    hall = Image.open(hall_path).convert("RGB")
    meta = json.loads(Path(frame_path).read_text())
    frame = meta.get("frame") or {}

    # Locked to the face-on FLIGHT proof grid at 1440×900.
    y = 400
    a_mullion = [sample(hall, x, y) for x in range(688, 705)]
    b_mullion = []
    for x in range(790, 809):
        if lum(sample(hall, x, y)) < 40:
            b_mullion.append(sample(bird, x, y))
    a_pane = [sample(hall, x, y) for x in range(620, 650)]
    b_pane = [sample(bird, x, y) for x in range(816, 836)]
    c_samples = []
    for yy in range(560, 600):
        for x in range(760, 800):
            if lum(sample(hall, x, yy)) < 30:
                c_samples.append(sample(bird, x, yy))

    A = mean(a_mullion)
    B = mean(b_mullion)
    C = mean(c_samples)
    report = {
        "size": [bird.width, bird.height],
        "scanY": y,
        "A": {"xy": [696, y], "role": "mullion outside wing", "rgb": A, "L": round(lum(tuple(A)))},
        "B": {"xy": [800, y], "role": "same mullion through wing", "rgb": B, "L": round(lum(tuple(B)))},
        "C": {"xy": [780, 580], "role": "phoenix dark body", "rgb": C, "L": round(lum(tuple(C)))},
        "A_pane": mean(a_pane),
        "B_pane": mean(b_pane),
        "hasScene": frame.get("hasScene"),
        "fill": frame.get("fill"),
    }
    Path(out_path).write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2))
    print(f"A RGB: {A[0]}, {A[1]}, {A[2]}")
    print(f"B RGB: {B[0]}, {B[1]}, {B[2]}")
    print(f"C RGB: {C[0]}, {C[1]}, {C[2]}")
    print(f"A pane RGB: {report['A_pane'][0]}, {report['A_pane'][1]}, {report['A_pane'][2]}")
    print(f"B pane RGB: {report['B_pane'][0]}, {report['B_pane'][1]}, {report['B_pane'][2]}")


if __name__ == "__main__":
    main()
