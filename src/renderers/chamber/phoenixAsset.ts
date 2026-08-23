import {
  Box3,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  type Material,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import phoenixUrl from '../../../assets/phoenix/phoenix-volumetric-v1.glb?url';
import landmarks from '../../../assets/phoenix/phoenix-volumetric-v1.landmarks.json';

/**
 * The approved volumetric Phoenix and nothing else.
 *
 * The file is one mesh of eighty watertight islands. That is how it was built:
 * body, beak, crest, two arms, every primary / secondary / covert, the tail
 * plumes and the tucked legs, all exported as a single object. The loader
 * splits those islands so the wings can breathe and one primary can leave the
 * bird. It does not invent geometry.
 *
 * Frame in the file: Z up, facing −Y. After the glTF Y-up conversion that is
 * Y up, facing −Z, which is the frame the flight path and `lookAt` expect.
 */

export interface PhoenixParts {
  body: BufferGeometry;
  leftWing: BufferGeometry;
  rightWing: BufferGeometry;
  heroFeather: BufferGeometry;
  box: Box3;
  featherBox: Box3;
}

export interface PhoenixRig {
  root: Group;
  body: Group;
  leftWing: Group;
  rightWing: Group;
  heroFeather: Group;
  featherBox: Box3;
  dispose: () => void;
}

const HERO = landmarks.hero_feather;
/** Authored in the file's Z-up frame. Converted to Y-up to match glTF. */
const HERO_CENTER = new Vector3(HERO.center[0], HERO.center[2], -HERO.center[1]);
const HERO_TIP = new Vector3(
  HERO.tip?.[0] ?? HERO.center[0],
  HERO.tip?.[2] ?? HERO.center[2],
  -(HERO.tip?.[1] ?? HERO.center[1]),
);
const HERO_REACH = HERO.radius * 1.55;

type Island = {
  geometry: BufferGeometry;
  centroid: Vector3;
  min: Vector3;
  max: Vector3;
};

function splitIslands(source: BufferGeometry): Island[] {
  const position = source.getAttribute('position');
  if (!position) return [];
  const index = source.index;
  const vertexCount = position.count;
  const parent = new Int32Array(vertexCount);
  for (let i = 0; i < vertexCount; i += 1) parent[i] = i;
  const find = (i: number): number => {
    let node = i;
    while (parent[node] !== node) {
      parent[node] = parent[parent[node]!]!;
      node = parent[node]!;
    }
    return node;
  };
  const join = (a: number, b: number): void => {
    const pa = find(a);
    const pb = find(b);
    if (pa !== pb) parent[pa] = pb;
  };

  const pushTri = (a: number, b: number, c: number): void => {
    join(a, b);
    join(b, c);
  };

  if (index) {
    for (let i = 0; i < index.count; i += 3) {
      pushTri(index.getX(i), index.getX(i + 1), index.getX(i + 2));
    }
  } else {
    for (let i = 0; i < vertexCount; i += 3) pushTri(i, i + 1, i + 2);
  }

  const buckets = new Map<number, number[]>();
  for (let i = 0; i < vertexCount; i += 1) {
    const root = find(i);
    const list = buckets.get(root);
    if (list) list.push(i);
    else buckets.set(root, [i]);
  }

  const islands: Island[] = [];
  buckets.forEach((verts) => {
    if (verts.length < 3) return;
    const remap = new Map<number, number>();
    const positions: number[] = [];
    const normalsAttr = source.getAttribute('normal');
    const normals: number[] = [];
    verts.forEach((v, next) => {
      remap.set(v, next);
      positions.push(position.getX(v), position.getY(v), position.getZ(v));
      if (normalsAttr) normals.push(normalsAttr.getX(v), normalsAttr.getY(v), normalsAttr.getZ(v));
    });
    const indices: number[] = [];
    const add = (a: number, b: number, c: number): void => {
      const ia = remap.get(a);
      const ib = remap.get(b);
      const ic = remap.get(c);
      if (ia === undefined || ib === undefined || ic === undefined) return;
      indices.push(ia, ib, ic);
    };
    if (index) {
      for (let i = 0; i < index.count; i += 3) {
        add(index.getX(i), index.getX(i + 1), index.getX(i + 2));
      }
    } else {
      for (let i = 0; i < vertexCount; i += 3) add(i, i + 1, i + 2);
    }
    if (indices.length < 3) return;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    if (normals.length) geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
    else geometry.computeVertexNormals();
    geometry.setIndex(indices);
    geometry.computeBoundingBox();
    const box = geometry.boundingBox ?? new Box3();
    const centroid = new Vector3();
    box.getCenter(centroid);
    islands.push({
      geometry,
      centroid,
      min: box.min.clone(),
      max: box.max.clone(),
    });
  });
  return islands;
}

function mergeGeometries(list: BufferGeometry[]): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  let base = 0;
  for (const geo of list) {
    const pos = geo.getAttribute('position');
    const nrm = geo.getAttribute('normal');
    if (!pos) continue;
    for (let i = 0; i < pos.count; i += 1) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      if (nrm) normals.push(nrm.getX(i), nrm.getY(i), nrm.getZ(i));
    }
    const index = geo.index;
    if (index) {
      for (let i = 0; i < index.count; i += 1) indices.push(index.getX(i) + base);
    } else {
      for (let i = 0; i < pos.count; i += 1) indices.push(base + i);
    }
    base += pos.count;
  }
  const merged = new BufferGeometry();
  merged.setAttribute('position', new Float32BufferAttribute(positions, 3));
  if (normals.length) merged.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  else merged.computeVertexNormals();
  merged.setIndex(indices);
  merged.computeVertexNormals();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function collectMesh(root: Group): BufferGeometry | null {
  const found: BufferGeometry[] = [];
  root.updateWorldMatrix(true, true);
  root.traverse((obj) => {
    const mesh = obj as Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const geo = mesh.geometry.clone();
    geo.applyMatrix4(mesh.matrixWorld);
    found.push(geo);
  });
  if (!found.length) return null;
  return found.length === 1 ? found[0]! : mergeGeometries(found);
}

let cache: Promise<PhoenixParts> | null = null;

export function loadPhoenixParts(): Promise<PhoenixParts> {
  if (cache) return cache;
  cache = new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.load(
      phoenixUrl,
      (gltf) => {
        const source = collectMesh(gltf.scene);
        if (!source) {
          reject(new Error('phoenix GLB has no mesh'));
          return;
        }
        source.computeBoundingBox();
        const srcSize = new Vector3();
        source.boundingBox?.getSize(srcSize);
        // Blender's glTF exporter already rotates Z-up into Y-up. A second
        // turn would lay the bird on its side and send every landmark into
        // empty air — which is how the hero primary used to come out as
        // whichever leftover island the fallback grabbed.
        const alreadyYUp = srcSize.y > srcSize.z * 1.1;
        if (!alreadyYUp) source.rotateX(-Math.PI / 2);
        const islands = splitIslands(source);
        source.dispose();
        if (!islands.length) {
          reject(new Error('phoenix GLB has no solids'));
          return;
        }

        let hero: Island | null = null;
        let heroScore = Number.POSITIVE_INFINITY;
        for (const island of islands) {
          const toCenter = island.centroid.distanceTo(HERO_CENTER);
          const toTip = island.centroid.distanceTo(HERO_TIP);
          const score = Math.min(toCenter, toTip);
          if (score < heroScore && score < HERO_REACH) {
            hero = island;
            heroScore = score;
          }
        }
        if (!hero) {
          // Fallback: leftmost, highest island — that is the lead primary.
          for (const island of islands) {
            const score = island.centroid.x + island.max.z * -0.4;
            if (score < heroScore) {
              hero = island;
              heroScore = score;
            }
          }
        }

        const body: BufferGeometry[] = [];
        const left: BufferGeometry[] = [];
        const right: BufferGeometry[] = [];
        for (const island of islands) {
          if (island === hero) continue;
          const span = island.max.x - island.min.x;
          const outboard = Math.abs(island.centroid.x) > 0.22 && span < 0.85;
          if (outboard && island.centroid.x < 0) left.push(island.geometry);
          else if (outboard && island.centroid.x > 0) right.push(island.geometry);
          else body.push(island.geometry);
        }

        const orient = (geo: BufferGeometry): BufferGeometry => {
          geo.computeBoundingBox();
          geo.computeBoundingSphere();
          return geo;
        };
        const heroGeo = orient(hero!.geometry.clone());
        const heroSpan = Math.hypot(
          hero!.max.x - hero!.min.x,
          hero!.max.y - hero!.min.y,
          hero!.max.z - hero!.min.z,
        );
        console.info(
          `[phoenix] islands=${String(islands.length)} yUp=${String(alreadyYUp)} heroSpan=${heroSpan.toFixed(3)} heroScore=${heroScore.toFixed(3)}`,
        );
        const parts: PhoenixParts = {
          body: orient(mergeGeometries(body.length ? body : [islands[0]!.geometry])),
          leftWing: orient(mergeGeometries(left.length ? left : [islands[0]!.geometry])),
          rightWing: orient(mergeGeometries(right.length ? right : [islands[0]!.geometry])),
          heroFeather: heroGeo,
          box: new Box3(),
          featherBox: heroGeo.boundingBox?.clone() ?? new Box3(),
        };
        parts.box.union(parts.body.boundingBox ?? new Box3());
        parts.box.union(parts.leftWing.boundingBox ?? new Box3());
        parts.box.union(parts.rightWing.boundingBox ?? new Box3());
        parts.box.union(parts.featherBox);
        islands.forEach((island) => {
          if (island.geometry !== hero?.geometry) island.geometry.dispose();
        });
        resolve(parts);
      },
      undefined,
      (err) => reject(err),
    );
  });
  return cache;
}

function layer(geometry: BufferGeometry, body: Material, edge: Material | null, parent: Group): void {
  const inner = new Mesh(geometry, body);
  parent.add(inner);
  if (edge) {
    const rim = new Mesh(geometry, edge);
    rim.renderOrder = 2;
    parent.add(rim);
  }
}

export function buildPhoenixRig(
  parts: PhoenixParts,
  body: Material,
  wing: Material,
  edge: Material | null,
  targetHeight: number,
): PhoenixRig {
  const root = new Group();
  const bodyG = new Group();
  const leftWing = new Group();
  const rightWing = new Group();
  const heroFeather = new Group();
  root.add(bodyG, leftWing, rightWing, heroFeather);

  layer(parts.body, body, edge, bodyG);
  layer(parts.leftWing, wing, edge, leftWing);
  layer(parts.rightWing, wing, edge, rightWing);
  layer(parts.heroFeather, wing, edge, heroFeather);

  // Sit the hero group on the feather's own centre so detach, fall and
  // framing all talk about the same point. The geometry is authored out on
  // the wing; leaving the group at the origin made getWorldPosition report
  // the bird's chest.
  const featherCenter = new Vector3();
  parts.featherBox.getCenter(featherCenter);
  parts.heroFeather.translate(-featherCenter.x, -featherCenter.y, -featherCenter.z);
  parts.heroFeather.computeBoundingBox();
  parts.featherBox.copy(parts.heroFeather.boundingBox ?? parts.featherBox);
  heroFeather.position.copy(featherCenter);

  const raw = parts.box.getSize(new Vector3());
  const scale = targetHeight / Math.max(raw.y, 0.001);
  root.scale.setScalar(scale);

  return {
    root,
    body: bodyG,
    leftWing,
    rightWing,
    heroFeather,
    featherBox: parts.featherBox,
    dispose() {
      // Geometries live on `parts` and are shared with the edge pass; the
      // materials are owned by the crystal factory.
    },
  };
}
