/**
 * ─────────────────────────────────────────────────────────────────────────
 *  CENTRAL ANIMATION CONFIG
 * ─────────────────────────────────────────────────────────────────────────
 *  This is the single place to tune the whole scroll experience.
 *
 *  • SCROLL_LENGTH_VH ....... total scroll height → controls scroll SPEED /
 *                             pacing. Larger = slower, more room per phase.
 *  • PHASES ................. normalized progress windows (0 → 1) per phase.
 *  • PART_MOTION ............ per-part explode offsets, rotation and the
 *                             separate/re-assemble timing windows.
 *  • CAMERA_KEYS ............ camera position / target / fov keyframes.
 *
 *  All offsets are expressed in MODEL-HEIGHT units (0 → 1), so they stay
 *  correct even when the procedural bottle is swapped for a real GLB of a
 *  different size (see scene/PerfumeScene — the model is normalized first).
 * ─────────────────────────────────────────────────────────────────────────
 */

import type { PartId } from '../data/product';
import type { Vec3 } from '../lib/math';

/** Total scrollable height of the experience, in viewport heights. */
export const SCROLL_LENGTH_VH = 780;

export interface Phase {
  readonly id: string;
  readonly index: string;
  readonly label: string;
  readonly start: number;
  readonly end: number;
}

/** Nine phases spanning the full 0 → 1 scroll timeline. */
export const PHASES: readonly Phase[] = [
  { id: 'product', index: '01', label: 'The Object', start: 0.0, end: 0.12 },
  { id: 'cap', index: '02', label: 'The Cap', start: 0.12, end: 0.25 },
  { id: 'collar', index: '03', label: 'Copper Collar', start: 0.25, end: 0.36 },
  { id: 'pump', index: '04', label: 'Spray Mechanism', start: 0.36, end: 0.5 },
  { id: 'neck', index: '05', label: 'The Neck', start: 0.5, end: 0.6 },
  { id: 'body', index: '06', label: 'The Bottle', start: 0.6, end: 0.72 },
  { id: 'exploded', index: '07', label: 'Exploded View', start: 0.72, end: 0.82 },
  { id: 'technical', index: '08', label: 'Orthographic', start: 0.82, end: 0.9 },
  { id: 'reassembly', index: '09', label: 'Reassembly', start: 0.9, end: 1.0 },
];

export interface PartMotion {
  /** Explode offset added to the assembled position, in model-height units. */
  readonly offset: Vec3;
  /** Extra rotation at full extension, radians [x, y, z]. */
  readonly rotation: Vec3;
  /** Progress window in which the part travels OUT (separates). */
  readonly separate: readonly [number, number];
  /** Progress window in which the part travels back IN (reassembles). */
  readonly reassemble: readonly [number, number];
}

/**
 * Per-part motion. Separation order (top-down): cap → collar → pump → neck →
 * body. Reassembly order (bottom-up): body → neck → pump → collar → cap.
 * The windows deliberately overlap slightly so the choreography flows.
 */
export const PART_MOTION: Record<PartId, PartMotion> = {
  cap: {
    offset: [0, 0.54, 0],
    rotation: [0.12, 0.5, 0.05],
    separate: [0.12, 0.26],
    reassemble: [0.972, 1.0],
  },
  collar: {
    offset: [0, 0.44, 0],
    rotation: [0, 0.9, 0],
    separate: [0.25, 0.37],
    reassemble: [0.954, 0.984],
  },
  pump: {
    offset: [0, 0.24, 0],
    rotation: [0, 0.42, -1.22],
    separate: [0.36, 0.51],
    reassemble: [0.936, 0.966],
  },
  neck: {
    offset: [0, 0.1, 0],
    rotation: [0, 0.4, 0],
    separate: [0.5, 0.61],
    reassemble: [0.918, 0.948],
  },
  body: {
    offset: [0, -0.17, 0],
    rotation: [0, 0.46, 0],
    separate: [0.6, 0.73],
    reassemble: [0.9, 0.93],
  },
};

export interface CameraKey {
  readonly at: number;
  readonly position: Vec3;
  readonly target: Vec3;
  readonly fov: number;
}

/**
 * Camera keyframes. Interpolated with smoothstep between neighbours, so the
 * dolly is buttery and fully deterministic under scrub (forward === reverse).
 * The technical phase narrows the FOV toward a near-orthographic read.
 */
export const CAMERA_KEYS: readonly CameraKey[] = [
  { at: 0.0, position: [0.15, 0.15, 6.35], target: [0, 0.05, 0], fov: 40 },
  { at: 0.12, position: [0.1, 1.2, 6.0], target: [0, 1.25, 0], fov: 40 },
  { at: 0.25, position: [0.45, 2.35, 6.7], target: [0, 2.4, 0], fov: 40 },
  { at: 0.36, position: [1.0, 2.1, 6.4], target: [0.05, 2.15, 0], fov: 40 },
  { at: 0.5, position: [1.4, 1.45, 6.2], target: [0, 1.55, 0], fov: 40 },
  { at: 0.6, position: [0.9, 1.0, 6.0], target: [0, 1.05, 0], fov: 40 },
  { at: 0.72, position: [0.1, 0.5, 8.6], target: [0, 0.5, 0], fov: 40 },
  { at: 0.82, position: [0.0, 0.5, 11.2], target: [0, 0.5, 0], fov: 30 },
  { at: 0.9, position: [0.0, 0.5, 11.4], target: [0, 0.5, 0], fov: 29 },
  { at: 1.0, position: [0.15, 0.15, 6.35], target: [0, 0.05, 0], fov: 40 },
];

/** Background colour keyframes (obsidian → off-white board in technical view). */
export const BACKGROUND_KEYS: readonly { at: number; color: number }[] = [
  { at: 0.0, color: 0x080808 },
  { at: 0.79, color: 0x080808 },
  { at: 0.845, color: 0xe9e6df },
  { at: 0.885, color: 0xe9e6df },
  { at: 0.93, color: 0x0b0b0d },
  { at: 1.0, color: 0x080808 },
];

/**
 * Slow orbit + horizontal drift applied during the exploded / technical
 * phases only. Amplitudes are tiny — the product must read as precise, never
 * chaotic. Deterministic (driven by progress, not time).
 */
export const ORBIT = {
  window: [0.72, 0.9] as const,
  yawAmplitude: 0.32,
  xDrift: 0.55,
} as const;
