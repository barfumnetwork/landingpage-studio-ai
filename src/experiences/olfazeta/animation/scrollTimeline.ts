/**
 * The deterministic master timeline.
 *
 * Given a single normalized scroll progress `p` (0 → 1) it produces the full
 * scene state: every part transform, the camera, and the background colour.
 * Nothing here reads time or previous frames, so `state(0.2)` is identical
 * whether the user arrived by scrolling down or back up.
 */

import {
  BACKGROUND_KEYS,
  CAMERA_KEYS,
  ORBIT,
  PART_MOTION,
  PHASES,
  type CameraKey,
} from './animationConfig';
import type { PartId } from '../data/product';
import { clamp, invLerp, lerp, lerpVec3, smoothstep, type Vec3 } from '../lib/math';

export interface PartState {
  readonly extension: number; // 0 assembled → 1 fully separated
  readonly offset: Vec3; // in model-height units
  readonly rotation: Vec3; // radians
}

export interface CameraState {
  readonly position: Vec3;
  readonly target: Vec3;
  readonly fov: number;
}

const PART_IDS: readonly PartId[] = ['cap', 'collar', 'pump', 'neck', 'body'];

/**
 * Extension scalar for one part: eases 0→1 across its `separate` window, holds
 * at 1, then eases 1→0 across its `reassemble` window. Reversible by design.
 */
function partExtension(p: number, id: PartId): number {
  const motion = PART_MOTION[id];
  const out = smoothstep(motion.separate[0], motion.separate[1], p);
  const back = smoothstep(motion.reassemble[0], motion.reassemble[1], p);
  return clamp(out - back);
}

export function partState(p: number, id: PartId): PartState {
  const motion = PART_MOTION[id];
  const e = partExtension(p, id);
  return {
    extension: e,
    offset: [motion.offset[0] * e, motion.offset[1] * e, motion.offset[2] * e],
    rotation: [motion.rotation[0] * e, motion.rotation[1] * e, motion.rotation[2] * e],
  };
}

export function allPartStates(p: number): Record<PartId, PartState> {
  return {
    cap: partState(p, 'cap'),
    collar: partState(p, 'collar'),
    pump: partState(p, 'pump'),
    neck: partState(p, 'neck'),
    body: partState(p, 'body'),
  };
}

/** Overall explosion amount (max of every part) — handy for lighting/UI cues. */
export function explosionAmount(p: number): number {
  return PART_IDS.reduce((max, id) => Math.max(max, partExtension(p, id)), 0);
}

function neighbourKeys<T extends { at: number }>(keys: readonly T[], p: number): [T, T, number] {
  if (p <= keys[0].at) return [keys[0], keys[0], 0];
  const last = keys[keys.length - 1];
  if (p >= last.at) return [last, last, 0];
  for (let i = 0; i < keys.length - 1; i += 1) {
    const a = keys[i];
    const b = keys[i + 1];
    if (p >= a.at && p <= b.at) {
      return [a, b, smoothstep(a.at, b.at, p)];
    }
  }
  return [last, last, 0];
}

export function cameraState(p: number): CameraState {
  const [a, b, t] = neighbourKeys<CameraKey>(CAMERA_KEYS, p);
  const position = lerpVec3(a.position, b.position, t);
  const target = lerpVec3(a.target, b.target, t);
  const fov = lerp(a.fov, b.fov, t);

  // Subtle deterministic orbit during the exploded / technical hold.
  const orbit = invLerp(ORBIT.window[0], ORBIT.window[1], p);
  if (orbit > 0 && orbit < 1) {
    const wave = Math.sin(orbit * Math.PI); // 0 → 1 → 0 across the window
    const yaw = Math.sin(orbit * Math.PI * 2) * ORBIT.yawAmplitude;
    const radius = Math.hypot(position[0], position[2]);
    const baseAngle = Math.atan2(position[0], position[2]);
    position[0] = Math.sin(baseAngle + yaw) * radius + wave * ORBIT.xDrift * 0.15;
    position[2] = Math.cos(baseAngle + yaw) * radius;
  }

  return { position, target, fov };
}

export function backgroundColor(p: number): number {
  const [a, b, t] = neighbourKeys(BACKGROUND_KEYS, p);
  const ca = a.color;
  const cb = b.color;
  const ar = (ca >> 16) & 0xff;
  const ag = (ca >> 8) & 0xff;
  const ab = ca & 0xff;
  const br = (cb >> 16) & 0xff;
  const bg = (cb >> 8) & 0xff;
  const bb = cb & 0xff;
  const r = Math.round(lerp(ar, br, t));
  const g = Math.round(lerp(ag, bg, t));
  const bl = Math.round(lerp(ab, bb, t));
  return (r << 16) | (g << 8) | bl;
}

export interface PhaseInfo {
  readonly index: number;
  readonly id: string;
  readonly local: number; // 0 → 1 progress within the current phase
}

export function currentPhase(p: number): PhaseInfo {
  for (let i = 0; i < PHASES.length; i += 1) {
    const phase = PHASES[i];
    if (p < phase.end || i === PHASES.length - 1) {
      return { index: i, id: phase.id, local: invLerp(phase.start, phase.end, p) };
    }
  }
  return { index: 0, id: PHASES[0].id, local: 0 };
}

/** How close we are to the technical/orthographic look (drives HTML overlay). */
export function technicalAmount(p: number): number {
  return smoothstep(0.8, 0.84, p) * (1 - smoothstep(0.9, 0.92, p));
}
