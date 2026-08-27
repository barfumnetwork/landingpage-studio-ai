/**
 * Procedural olfazeta bottle.
 *
 * Builds the five logical parts as separate Groups (cap, collar, pump, neck,
 * body) so the scroll timeline can move each independently. The silhouette
 * follows the reference: a wide rounded shoulder tapering to a narrower base,
 * a threaded neck, a gloss-black spray pump, a copper collar and a flared
 * tortoiseshell cap.
 *
 * A `PartMap` of the same shape is what a swapped-in GLB must produce, so the
 * rest of the scene is model-agnostic.
 */

import {
  CylinderGeometry,
  Group,
  LatheGeometry,
  Mesh,
  Object3D,
  TorusGeometry,
  Vector2,
} from 'three';
import type { PartId } from '../data/product';
import { createMaterials, type BottleMaterials } from './materials';

export interface PartMap {
  cap: Object3D;
  collar: Object3D;
  pump: Object3D;
  neck: Object3D;
  body: Object3D;
}

export interface BottleBuild {
  root: Group;
  parts: PartMap;
  materials: BottleMaterials;
  dispose: () => void;
}

function latheProfile(points: [number, number][]): LatheGeometry {
  return new LatheGeometry(
    points.map(([x, y]) => new Vector2(x, y)),
    96,
  );
}

export function buildBottle(): BottleBuild {
  const materials = createMaterials();
  const geometries: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(g: T): T => {
    geometries.push(g);
    return g;
  };

  const root = new Group();
  root.name = 'olfazeta-bottle';

  // ── BODY ── architectural truncated-cone vessel: flat bottom, straight
  // tapered sides, a SHARP shoulder edge (short vertical + tight bevel) and a
  // flat top shoulder — not a rounded urn. The cross-section is then flattened
  // (depth < width) to match the real 74 × 50 mm footprint.
  const ELLIPSE = 0.72; // depth / width ≈ 50 / 74
  const bodyProfile: [number, number][] = [
    [0.0, -1.62], // bottom centre
    [0.4, -1.62], // flat bottom
    [0.45, -1.57], // tight bottom bevel
    [0.462, -1.5],
    [0.63, 0.58], // long straight taper up to the widest shoulder
    [0.635, 0.66], // near-vertical shoulder wall → crisp edge
    [0.6, 0.71], // tight shoulder bevel
    [0.5, 0.74], // flat top shoulder
    [0.28, 0.745],
    [0.2, 0.745], // neck bore
  ];
  const bodyGeo = track(latheProfile(bodyProfile));
  bodyGeo.scale(1, 1, ELLIPSE);
  const bodyMesh = new Mesh(bodyGeo, materials.body);
  bodyMesh.name = 'body-glass';
  bodyMesh.castShadow = true;
  const body = new Group();
  body.name = 'part-body';
  body.add(bodyMesh);

  // Label — a curved segment on the front (+Z), flattened by the same factor so
  // it hugs the elliptical face and reads almost flat, like the real bottle.
  const labelGeo = track(new CylinderGeometry(0.6, 0.605, 0.74, 48, 1, true, -0.44, 0.88));
  labelGeo.scale(1, 1, ELLIPSE);
  const label = new Mesh(labelGeo, materials.label);
  label.name = 'body-label';
  label.position.set(0, 0.03, 0);
  body.add(label);

  // ── NECK ── short threaded cylinder above the shoulder (hidden when capped).
  const neck = new Group();
  neck.name = 'part-neck';
  const neckCore = new Mesh(
    track(new CylinderGeometry(0.185, 0.205, 0.28, 40)),
    materials.neck,
  );
  neckCore.position.y = 0.86;
  neck.add(neckCore);
  for (let i = 0; i < 4; i += 1) {
    const thread = new Mesh(track(new TorusGeometry(0.188, 0.014, 8, 40)), materials.neck);
    thread.rotation.x = Math.PI / 2;
    thread.position.y = 0.77 + i * 0.04;
    neck.add(thread);
  }

  // ── PUMP ── gloss-black spray mechanism seated in the neck.
  const pump = new Group();
  pump.name = 'part-pump';
  const ferrule = new Mesh(track(new CylinderGeometry(0.2, 0.2, 0.16, 40)), materials.pump);
  ferrule.position.y = 0.96;
  pump.add(ferrule);
  const shoulderRings = new Mesh(
    track(new CylinderGeometry(0.17, 0.2, 0.1, 40)),
    materials.pumpMatte,
  );
  shoulderRings.position.y = 1.06;
  pump.add(shoulderRings);
  const stem = new Mesh(track(new CylinderGeometry(0.12, 0.12, 0.16, 32)), materials.pump);
  stem.position.y = 1.16;
  pump.add(stem);
  const actuator = new Mesh(
    track(new CylinderGeometry(0.135, 0.12, 0.11, 32)),
    materials.pump,
  );
  actuator.position.y = 1.25;
  pump.add(actuator);
  const nozzle = new Mesh(track(new CylinderGeometry(0.03, 0.03, 0.06, 16)), materials.pumpMatte);
  nozzle.rotation.z = Math.PI / 2;
  nozzle.position.set(0.12, 1.25, 0);
  pump.add(nozzle);
  const dipTube = new Mesh(track(new CylinderGeometry(0.018, 0.018, 1.05, 12)), materials.pumpMatte);
  dipTube.position.y = 0.33;
  pump.add(dipTube);

  // ── COLLAR ── copper ring that sits on the shoulder, below the cap.
  const collar = new Group();
  collar.name = 'part-collar';
  const collarMesh = new Mesh(
    track(new CylinderGeometry(0.3, 0.3, 0.16, 48)),
    materials.collar,
  );
  collarMesh.position.y = 0.82;
  collar.add(collarMesh);

  // ── CAP ── flared tortoiseshell frustum (wider at the top), skirt covers
  // the pump + neck threads when assembled.
  const cap = new Group();
  cap.name = 'part-cap';
  const capMesh = new Mesh(track(new CylinderGeometry(0.56, 0.44, 0.7, 64)), materials.cap);
  capMesh.position.y = 1.23;
  capMesh.castShadow = true;
  cap.add(capMesh);
  const capInner = new Mesh(
    track(new CylinderGeometry(0.4, 0.4, 0.22, 48)),
    materials.pumpMatte,
  );
  capInner.position.y = 0.99;
  cap.add(capInner);

  root.add(body, neck, pump, collar, cap);

  const parts: PartMap = { cap, collar, pump, neck, body };

  return {
    root,
    parts,
    materials,
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.dispose();
    },
  };
}

export const PART_ORDER: readonly PartId[] = ['body', 'neck', 'pump', 'collar', 'cap'];
