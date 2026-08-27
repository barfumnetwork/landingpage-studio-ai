/**
 * Pure, deterministic interpolation helpers.
 *
 * Every value in the scroll experience is a pure function of the normalized
 * scroll progress (0 → 1). No easing here depends on a previous frame, so
 * scrubbing forwards and backwards always resolves to the exact same state.
 */

export function clamp(value: number, min = 0, max = 1): number {
  return value < min ? min : value > max ? max : value;
}

export function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

/** Inverse lerp — where does `value` sit between `from` and `to`? */
export function invLerp(from: number, to: number, value: number): number {
  if (from === to) return 0;
  return clamp((value - from) / (to - from));
}

/** Hermite smoothstep on a normalized [0,1] input. */
export function smooth(t: number): number {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
}

/** Smoothstep remapped from an arbitrary [edge0, edge1] window. */
export function smoothstep(edge0: number, edge1: number, x: number): number {
  return smooth(invLerp(edge0, edge1, x));
}

export type Vec3 = readonly [number, number, number];

export function lerpVec3(from: Vec3, to: Vec3, t: number): [number, number, number] {
  return [lerp(from[0], to[0], t), lerp(from[1], to[1], t), lerp(from[2], to[2], t)];
}

/** Frame-rate independent damping toward a target (used only for pointer drift). */
export function damp(current: number, target: number, lambda: number, dt: number): number {
  return lerp(target, current, Math.exp(-lambda * dt));
}

export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}
