/**
 * Luxury perfume lighting: a crisp key, a cool rim to carve the black glass
 * off the black background, a soft warm fill, and a low ambient so nothing
 * ever crushes to a dead black shape.
 */

import { AmbientLight, DirectionalLight, Group, PointLight } from 'three';

export interface LightingRig {
  group: Group;
  dispose: () => void;
}

export function createLighting(): LightingRig {
  const group = new Group();
  group.name = 'lighting';

  const key = new DirectionalLight(0xfff4e2, 2.6);
  key.position.set(3.2, 5, 4);

  const rim = new DirectionalLight(0x9fb4d6, 3.2);
  rim.position.set(-4, 2.5, -3.5);

  const fill = new DirectionalLight(0xffd9a8, 0.9);
  fill.position.set(-2.5, -1, 3);

  const copperGlow = new PointLight(0xffb066, 8, 6, 2);
  copperGlow.position.set(1.4, 1.3, 2.2);

  const ambient = new AmbientLight(0x40434d, 0.5);

  group.add(key, rim, fill, copperGlow, ambient);

  return {
    group,
    dispose() {
      key.dispose();
      rim.dispose();
      fill.dispose();
      copperGlow.dispose();
      ambient.dispose();
    },
  };
}
