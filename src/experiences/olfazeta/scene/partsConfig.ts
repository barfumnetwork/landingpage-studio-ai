/**
 * GLB → part mapping. When a real model is dropped in (see PerfumeScene
 * MODEL_URL), meshes are classified into the five logical parts by matching
 * their names against these keyword lists. NEVER assume the GLB uses exact
 * names — extend the arrays here instead of touching the animation code.
 */

import type { PartId } from '../data/product';

export const PART_NAMES: Record<PartId, readonly string[]> = {
  cap: ['cap', 'lid', 'top', 'cover', 'kappe', 'deckel'],
  collar: ['collar', 'ring', 'band', 'kragen', 'copper'],
  pump: ['pump', 'spray', 'sprayer', 'actuator', 'nozzle', 'mechanism', 'zerstauber'],
  neck: ['neck', 'thread', 'hals', 'gewinde'],
  body: ['body', 'bottle', 'flacon', 'glass', 'flasche', 'flakon'],
};

/** Classify a mesh/object name into a part id, or null if unknown. */
export function classifyPart(name: string): PartId | null {
  const lower = name.toLowerCase();
  // Most specific first so "bottle neck" resolves to neck, not body.
  const order: PartId[] = ['collar', 'pump', 'cap', 'neck', 'body'];
  for (const id of order) {
    if (PART_NAMES[id].some((keyword) => lower.includes(keyword))) return id;
  }
  return null;
}
