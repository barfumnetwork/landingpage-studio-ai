import { Vector3 } from 'three';

/**
 * Authored camera. Scroll is cinematic time. Keys store a direction and a fill;
 * distance is solved per frame from the subject's real silhouette.
 */

export interface Key {
  t: number;
  dir: [number, number, number];
  fill: number;
  fov: number;
  aim: [number, number, number];
  roll: number;
  bias: [number, number];
}

export interface FlightKey {
  t: number;
  pos: [number, number, number];
}

export const BEATS = {
  awaken: 0.0,
  ascension: 0.15,
  flight: 0.35,
  feather: 0.55,
  infinity: 0.75,
  rebirth: 1.0,
} as const;

export const FLIGHT_PATH: FlightKey[] = [
  { t: 0.0, pos: [9.0, -13.0, -22.0] },
  { t: 0.08, pos: [6.5, -10.0, -36.0] },
  { t: 0.16, pos: [2.5, -5.0, -58.0] },
  { t: 0.26, pos: [-3.5, 1.0, -78.0] },
  { t: 0.36, pos: [3.5, 8.0, -116.0] },
  { t: 0.46, pos: [-2.5, 12.0, -152.0] },
  { t: 0.56, pos: [3.0, 14.0, -186.0] },
  { t: 0.66, pos: [-2.0, 16.0, -218.0] },
  { t: 0.76, pos: [2.0, 18.5, -248.0] },
  { t: 0.86, pos: [-1.0, 21.0, -276.0] },
  { t: 0.94, pos: [0.6, 20.0, -298.0] },
  { t: 1.0, pos: [0.0, 18.0, -316.0] },
];

const LANDSCAPE: Key[] = [
  { t: 0.0, dir: [0.42, -0.05, 0.88], fill: 0.48, fov: 36, aim: [0, 0.08, 0], roll: 0.012, bias: [0.14, 0.08] },
  { t: 0.15, dir: [0.54, -0.06, 0.68], fill: 0.5, fov: 36, aim: [0, 0.1, 0], roll: 0.008, bias: [0.14, 0.06] },
  { t: 0.26, dir: [0.56, -0.07, -0.78], fill: 0.52, fov: 36, aim: [0, 0.1, 0], roll: -0.012, bias: [0.12, 0.05] },
  { t: 0.35, dir: [0.6, -0.08, -0.76], fill: 0.54, fov: 36, aim: [0, 0.1, 0], roll: -0.016, bias: [0.12, 0.04] },
  { t: 0.45, dir: [0.58, -0.06, -0.28], fill: 0.5, fov: 38, aim: [0, 0.08, 0], roll: 0.01, bias: [0.1, 0.04] },
  { t: 0.55, dir: [0.38, -0.05, 0.9], fill: 0.42, fov: 36, aim: [0, 0.04, 0], roll: 0.008, bias: [-0.14, 0.02] },
  { t: 0.65, dir: [0.48, -0.07, 0.82], fill: 0.4, fov: 42, aim: [0, 0.06, 0], roll: 0.0, bias: [0.02, 0.05] },
  { t: 0.75, dir: [0.48, -0.08, 0.82], fill: 0.44, fov: 40, aim: [0, 0.06, 0], roll: -0.01, bias: [-0.08, 0.04] },
  { t: 0.88, dir: [0.42, -0.04, 0.88], fill: 0.46, fov: 38, aim: [0, 0.08, 0], roll: 0.008, bias: [0.1, 0.05] },
  { t: 1.0, dir: [0.36, -0.03, 0.92], fill: 0.44, fov: 36, aim: [0, 0.06, 0], roll: 0.0, bias: [0.1, 0.06] },
];

const PORTRAIT_375: Key[] = [
  { t: 0.0, dir: [0.32, -0.05, 0.93], fill: 0.36, fov: 44, aim: [0, 0.06, 0], roll: 0.008, bias: [0.0, 0.12] },
  { t: 0.15, dir: [0.46, -0.06, 0.78], fill: 0.38, fov: 45, aim: [0, 0.08, 0], roll: 0.006, bias: [0.0, 0.12] },
  { t: 0.26, dir: [0.52, -0.08, -0.8], fill: 0.38, fov: 45, aim: [0, 0.08, 0], roll: -0.01, bias: [0.0, 0.1] },
  { t: 0.35, dir: [0.54, -0.08, -0.78], fill: 0.4, fov: 45, aim: [0, 0.08, 0], roll: -0.012, bias: [0.0, 0.1] },
  { t: 0.45, dir: [0.5, -0.06, -0.16], fill: 0.38, fov: 46, aim: [0, 0.06, 0], roll: 0.008, bias: [0.0, 0.1] },
  { t: 0.55, dir: [0.28, -0.04, 0.95], fill: 0.32, fov: 46, aim: [0, 0.02, 0], roll: 0.006, bias: [-0.04, 0.06] },
  { t: 0.65, dir: [0.38, -0.06, 0.89], fill: 0.34, fov: 48, aim: [0, 0.04, 0], roll: 0.0, bias: [0.0, 0.08] },
  { t: 0.75, dir: [0.5, -0.1, 0.82], fill: 0.32, fov: 48, aim: [0, 0.06, 0], roll: -0.008, bias: [0.0, 0.08] },
  { t: 0.88, dir: [0.34, -0.05, 0.93], fill: 0.34, fov: 46, aim: [0, 0.06, 0], roll: 0.006, bias: [0.0, 0.1] },
  { t: 1.0, dir: [0.26, -0.03, 0.96], fill: 0.34, fov: 44, aim: [0, 0.05, 0], roll: 0.0, bias: [0.0, 0.1] },
];

const PORTRAIT_390: Key[] = [
  { t: 0.0, dir: [0.34, -0.05, 0.92], fill: 0.38, fov: 44, aim: [0, 0.06, 0], roll: 0.008, bias: [0.0, 0.12] },
  { t: 0.15, dir: [0.48, -0.06, 0.76], fill: 0.4, fov: 45, aim: [0, 0.08, 0], roll: 0.006, bias: [0.0, 0.12] },
  { t: 0.26, dir: [0.54, -0.08, -0.8], fill: 0.4, fov: 45, aim: [0, 0.08, 0], roll: -0.01, bias: [0.0, 0.1] },
  { t: 0.35, dir: [0.56, -0.08, -0.78], fill: 0.42, fov: 45, aim: [0, 0.08, 0], roll: -0.012, bias: [0.0, 0.1] },
  { t: 0.45, dir: [0.52, -0.06, -0.16], fill: 0.4, fov: 46, aim: [0, 0.06, 0], roll: 0.008, bias: [0.0, 0.1] },
  { t: 0.55, dir: [0.3, -0.04, 0.94], fill: 0.34, fov: 46, aim: [0, 0.02, 0], roll: 0.006, bias: [-0.04, 0.06] },
  { t: 0.65, dir: [0.4, -0.06, 0.88], fill: 0.36, fov: 48, aim: [0, 0.04, 0], roll: 0.0, bias: [0.0, 0.08] },
  { t: 0.75, dir: [0.52, -0.1, 0.8], fill: 0.34, fov: 48, aim: [0, 0.06, 0], roll: -0.008, bias: [0.0, 0.08] },
  { t: 0.88, dir: [0.36, -0.05, 0.92], fill: 0.36, fov: 46, aim: [0, 0.06, 0], roll: 0.006, bias: [0.0, 0.1] },
  { t: 1.0, dir: [0.28, -0.03, 0.96], fill: 0.36, fov: 44, aim: [0, 0.05, 0], roll: 0.0, bias: [0.0, 0.1] },
];

const PORTRAIT_430: Key[] = [
  { t: 0.0, dir: [0.36, -0.05, 0.92], fill: 0.36, fov: 44, aim: [0, 0.06, 0], roll: 0.008, bias: [0.0, 0.12] },
  { t: 0.15, dir: [0.5, -0.07, 0.78], fill: 0.38, fov: 45, aim: [0, 0.08, 0], roll: 0.006, bias: [0.0, 0.12] },
  { t: 0.26, dir: [0.56, -0.08, -0.78], fill: 0.38, fov: 45, aim: [0, 0.08, 0], roll: -0.01, bias: [0.0, 0.1] },
  { t: 0.35, dir: [0.58, -0.09, -0.76], fill: 0.4, fov: 45, aim: [0, 0.08, 0], roll: -0.012, bias: [0.0, 0.1] },
  { t: 0.45, dir: [0.54, -0.07, -0.14], fill: 0.38, fov: 46, aim: [0, 0.06, 0], roll: 0.008, bias: [0.0, 0.1] },
  { t: 0.55, dir: [0.32, -0.04, 0.94], fill: 0.32, fov: 46, aim: [0, 0.02, 0], roll: 0.006, bias: [-0.04, 0.06] },
  { t: 0.65, dir: [0.42, -0.06, 0.88], fill: 0.34, fov: 48, aim: [0, 0.04, 0], roll: 0.0, bias: [0.0, 0.08] },
  { t: 0.75, dir: [0.54, -0.1, 0.78], fill: 0.32, fov: 50, aim: [0, 0.06, 0], roll: -0.008, bias: [0.0, 0.08] },
  { t: 0.88, dir: [0.38, -0.05, 0.92], fill: 0.34, fov: 46, aim: [0, 0.06, 0], roll: 0.006, bias: [0.0, 0.1] },
  { t: 1.0, dir: [0.3, -0.03, 0.96], fill: 0.34, fov: 44, aim: [0, 0.05, 0], roll: 0.0, bias: [0.0, 0.1] },
];

const BANK: Array<{ t: number; v: number }> = [
  { t: 0.0, v: 0.06 },
  { t: 0.12, v: 0.16 },
  { t: 0.22, v: -0.3 },
  { t: 0.32, v: 0.4 },
  { t: 0.42, v: 0.52 },
  { t: 0.5, v: 0.44 },
  { t: 0.58, v: -0.2 },
  { t: 0.66, v: -0.08 },
  { t: 0.74, v: 0.46 },
  { t: 0.82, v: 0.34 },
  { t: 0.9, v: 0.16 },
  { t: 1.0, v: 0.05 },
];

function catmull(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function segment<T extends { t: number }>(keys: T[], time: number): { i: number; u: number } {
  const last = keys.length - 1;
  if (time <= keys[0]!.t) return { i: 0, u: 0 };
  if (time >= keys[last]!.t) return { i: last - 1, u: 1 };
  for (let i = 0; i < last; i += 1) {
    const a = keys[i]!;
    const b = keys[i + 1]!;
    if (time >= a.t && time <= b.t) {
      return { i, u: (time - a.t) / Math.max(b.t - a.t, 1e-6) };
    }
  }
  return { i: last - 1, u: 1 };
}

function pick<T>(keys: T[], i: number): T {
  return keys[Math.min(keys.length - 1, Math.max(0, i))]!;
}

export function sampleFlight(time: number, out: Vector3): Vector3 {
  const { i, u } = segment(FLIGHT_PATH, time);
  const k0 = pick(FLIGHT_PATH, i - 1).pos;
  const k1 = pick(FLIGHT_PATH, i).pos;
  const k2 = pick(FLIGHT_PATH, i + 1).pos;
  const k3 = pick(FLIGHT_PATH, i + 2).pos;
  return out.set(
    catmull(k0[0], k1[0], k2[0], k3[0], u),
    catmull(k0[1], k1[1], k2[1], k3[1], u),
    catmull(k0[2], k1[2], k2[2], k3[2], u),
  );
}

export interface CameraSample {
  dir: Vector3;
  fill: number;
  fov: number;
  aim: Vector3;
  roll: number;
  biasX: number;
  biasY: number;
}

export function createCameraTrack(portrait: boolean, width = 1440) {
  const keys = !portrait ? LANDSCAPE : width >= 410 ? PORTRAIT_430 : width >= 380 ? PORTRAIT_390 : PORTRAIT_375;
  const dir = new Vector3();
  const aim = new Vector3();

  return function sample(time: number, out: CameraSample): CameraSample {
    const { i, u } = segment(keys, time);
    const k0 = pick(keys, i - 1);
    const k1 = pick(keys, i);
    const k2 = pick(keys, i + 1);
    const k3 = pick(keys, i + 2);
    dir.set(
      catmull(k0.dir[0], k1.dir[0], k2.dir[0], k3.dir[0], u),
      catmull(k0.dir[1], k1.dir[1], k2.dir[1], k3.dir[1], u),
      catmull(k0.dir[2], k1.dir[2], k2.dir[2], k3.dir[2], u),
    );
    aim.set(
      catmull(k0.aim[0], k1.aim[0], k2.aim[0], k3.aim[0], u),
      catmull(k0.aim[1], k1.aim[1], k2.aim[1], k3.aim[1], u),
      catmull(k0.aim[2], k1.aim[2], k2.aim[2], k3.aim[2], u),
    );
    out.dir.copy(dir).normalize();
    out.aim.copy(aim);
    out.fill = catmull(k0.fill, k1.fill, k2.fill, k3.fill, u);
    out.fov = catmull(k0.fov, k1.fov, k2.fov, k3.fov, u);
    out.roll = catmull(k0.roll, k1.roll, k2.roll, k3.roll, u);
    out.biasX = catmull(k0.bias[0], k1.bias[0], k2.bias[0], k3.bias[0], u);
    out.biasY = catmull(k0.bias[1], k1.bias[1], k2.bias[1], k3.bias[1], u);
    return out;
  };
}

export function orbitAngle(time: number): number {
  return Math.sin(time * Math.PI * 0.7) * 0.06;
}

export function flightBank(time: number): number {
  const { i, u } = segment(BANK, time);
  return catmull(pick(BANK, i - 1).v, pick(BANK, i).v, pick(BANK, i + 1).v, pick(BANK, i + 2).v, u);
}

export function fitDistance(
  halfW: number,
  halfH: number,
  fill: number,
  widthCap: number,
  fovDeg: number,
  aspect: number,
): number {
  const vTan = Math.tan((fovDeg * Math.PI) / 360);
  const hTan = vTan * aspect;
  const vertical = halfH / Math.max(vTan * fill, 1e-4);
  const horizontal = halfW / Math.max(hTan * widthCap, 1e-4);
  return Math.max(vertical, horizontal);
}

export interface Damped {
  value: number;
  velocity: number;
}

export function smoothDamp(state: Damped, target: number, smoothTime: number, dt: number): number {
  const omega = 2 / Math.max(smoothTime, 1e-4);
  const x = omega * dt;
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = state.value - target;
  const temp = (state.velocity + omega * change) * dt;
  state.velocity = (state.velocity - omega * temp) * exp;
  state.value = target + (change + temp) * exp;
  return state.value;
}
