/**
 * Optional GLB pipeline.
 *
 * Loads a real model and sorts its meshes into the five logical parts using
 * the keyword map in partsConfig. Meshes are re-parented with `attach()` so
 * their world transforms are preserved. Anything unrecognised falls back to
 * the body group, so an unexpected export still assembles into something.
 *
 * Returns null on any failure — the caller keeps the procedural bottle, so a
 * missing or broken model never blocks the experience.
 */

import { Group, Mesh, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { PartId } from '../data/product';
import { classifyPart } from './partsConfig';
import type { PartMap } from './buildBottle';

export interface LoadedModel {
  root: Group;
  parts: PartMap;
}

export async function loadModel(url: string): Promise<LoadedModel | null> {
  try {
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(url);
    const source = gltf.scene;
    source.updateWorldMatrix(true, true);

    const groups: Record<PartId, Group> = {
      cap: new Group(),
      collar: new Group(),
      pump: new Group(),
      neck: new Group(),
      body: new Group(),
    };

    // Collect meshes first (attach() mutates the tree we are traversing).
    const meshes: Mesh[] = [];
    source.traverse((child) => {
      if ((child as Mesh).isMesh) meshes.push(child as Mesh);
    });
    if (meshes.length === 0) return null;

    for (const mesh of meshes) {
      const named = findNamedAncestor(mesh);
      const part = classifyPart(named) ?? 'body';
      groups[part].attach(mesh);
    }

    const root = new Group();
    root.name = 'olfazeta-bottle-gltf';
    root.add(groups.cap, groups.collar, groups.pump, groups.neck, groups.body);

    return { root, parts: groups };
  } catch (error) {
    console.error('[olfazeta] GLB load failed, using procedural bottle', error);
    return null;
  }
}

/** Walk up until we hit a node whose name classifies, else use the mesh name. */
function findNamedAncestor(mesh: Object3D): string {
  let node: Object3D | null = mesh;
  while (node) {
    if (node.name && classifyPart(node.name)) return node.name;
    node = node.parent;
  }
  return mesh.name;
}
