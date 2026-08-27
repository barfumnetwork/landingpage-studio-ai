/**
 * PerfumeScene — the imperative Three.js controller.
 *
 * React mounts it once against a <canvas>. From then on the ONLY signal that
 * drives the 3D state is `setProgress(p)`: the scroll owns the timeline. The
 * internal rAF loop just renders, applies the pure timeline state for the
 * latest progress, and adds featherweight ambient/pointer motion that never
 * fights the scroll.
 *
 * Model handling is normalized: whether the geometry comes from the procedural
 * builder or a swapped-in GLB, it is scaled + centred to a target height and
 * all explode offsets are expressed as fractions of that height.
 */

import {
  ACESFilmicToneMapping,
  Box3,
  Color,
  Group,
  Mesh,
  Object3D,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { PartId } from '../data/product';
import { clamp, damp, degToRad } from '../lib/math';
import { allPartStates, backgroundColor, cameraState } from '../animation/scrollTimeline';
import { buildBottle, type BottleBuild, type PartMap } from './buildBottle';
import { loadModel } from './loadModel';
import { createLighting, type LightingRig } from './lighting';

const TARGET_HEIGHT = 3.35;

interface PartRig {
  object: Object3D;
  base: Vector3;
}

export interface PerfumeSceneOptions {
  canvas: HTMLCanvasElement;
  lowPower?: boolean;
  /** Optional GLB URL. If it loads, it replaces the procedural bottle. */
  modelUrl?: string | null;
  onReady?: () => void;
}

export class PerfumeScene {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera: PerspectiveCamera;
  private readonly root = new Group();
  private readonly bottle: BottleBuild;
  private readonly lighting: LightingRig;
  private readonly pmrem: PMREMGenerator;
  private readonly rigs = new Map<PartId, PartRig>();
  private readonly bg = new Color();

  private modelRoot: Object3D;
  private swappedRoot: Object3D | null = null;
  private modelHeight = TARGET_HEIGHT;
  private progress = 0;
  private pointerX = 0;
  private pointerY = 0;
  private driftX = 0;
  private driftY = 0;
  private highlight: PartId | null = null;
  private raf = 0;
  private lastTime = 0;
  private running = false;
  private disposed = false;
  private readonly lowPower: boolean;

  constructor({ canvas, lowPower = false, modelUrl = null, onReady }: PerfumeSceneOptions) {
    this.lowPower = lowPower;
    this.renderer = new WebGLRenderer({
      canvas,
      antialias: !lowPower,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, lowPower ? 1.5 : 2));
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = SRGBColorSpace;

    this.bg.setHex(backgroundColor(0));
    this.scene.background = this.bg;

    this.camera = new PerspectiveCamera(40, 1, 0.1, 100);
    this.camera.position.set(0.15, 0.18, 6.35);

    // Studio environment for believable metal + glass reflections.
    this.pmrem = new PMREMGenerator(this.renderer);
    const env = this.pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = env.texture;

    this.lighting = createLighting();
    this.scene.add(this.lighting.group);

    this.bottle = buildBottle();
    this.root.add(this.bottle.root);
    this.scene.add(this.root);

    this.modelRoot = this.bottle.root;
    this.normalizeModel(this.modelRoot, this.bottle.parts);
    this.applyState(0);
    this.resize();
    onReady?.();

    if (modelUrl) void this.swapInModel(modelUrl);
  }

  /** Load a real GLB and swap it in for the procedural bottle if it succeeds. */
  private async swapInModel(url: string): Promise<void> {
    const loaded = await loadModel(url);
    if (!loaded || this.disposed) return;
    this.root.remove(this.bottle.root);
    this.root.scale.setScalar(1);
    this.root.position.set(0, 0, 0);
    this.rigs.clear();
    this.root.add(loaded.root);
    this.swappedRoot = loaded.root;
    this.modelRoot = loaded.root;
    this.normalizeModel(loaded.root, loaded.parts);
    this.applyState(this.progress);
  }

  /**
   * Scale + centre the model to a fixed height and record each part's pivot,
   * so explode offsets (fractions of model height) stay valid for any model.
   */
  private normalizeModel(modelRoot: Object3D, parts: PartMap): void {
    // Work entirely in local space first (root is still identity here).
    const box = new Box3().setFromObject(modelRoot);
    const size = new Vector3();
    const center = new Vector3();
    box.getSize(size);
    box.getCenter(center);
    // Local model height; explode offsets are fractions of this.
    this.modelHeight = size.y || TARGET_HEIGHT;

    // Re-pivot each part around its own centroid (local space, root identity).
    (Object.keys(parts) as PartId[]).forEach((id) => {
      const object = parts[id];
      const partBox = new Box3().setFromObject(object);
      const pivot = new Vector3();
      partBox.getCenter(pivot);
      object.children.forEach((child) => child.position.sub(pivot));
      object.position.copy(pivot);
      this.rigs.set(id, { object, base: pivot.clone() });
    });

    // Now scale + centre the whole model to a fixed world height.
    const scale = TARGET_HEIGHT / this.modelHeight;
    this.root.scale.setScalar(scale);
    this.root.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
  }

  setProgress(p: number): void {
    this.progress = clamp(p);
  }

  setPointer(x: number, y: number): void {
    this.pointerX = x;
    this.pointerY = y;
  }

  setHighlight(part: PartId | null): void {
    if (this.highlight === part) return;
    this.highlight = part;
    this.rigs.forEach((rig, id) => {
      const isOn = id === part;
      rig.object.traverse((child) => {
        const mesh = child as { material?: { emissive?: Color; emissiveIntensity?: number } };
        if (mesh.material && mesh.material.emissive) {
          mesh.material.emissive.setHex(isOn ? 0x2a2320 : 0x000000);
          mesh.material.emissiveIntensity = isOn ? 1 : 0;
        }
      });
    });
  }

  private applyState(p: number): void {
    const states = allPartStates(p);
    this.rigs.forEach((rig, id) => {
      const state = states[id];
      rig.object.position.set(
        rig.base.x + state.offset[0] * this.modelHeight,
        rig.base.y + state.offset[1] * this.modelHeight,
        rig.base.z + state.offset[2] * this.modelHeight,
      );
      rig.object.rotation.set(state.rotation[0], state.rotation[1], state.rotation[2]);
    });

    const cam = cameraState(p);
    // On portrait / narrow screens the tall bottle needs more distance so it
    // stays comfortably framed and leaves room for the overlaid copy.
    const aspect = this.camera.aspect;
    const portrait = aspect < 0.85 ? clamp((0.85 - aspect) / 0.4) : 0;
    const zScale = 1 + portrait * 0.42;
    this.camera.position.set(
      cam.position[0] + this.driftX,
      cam.position[1] + this.driftY,
      cam.position[2] * zScale,
    );
    this.camera.lookAt(cam.target[0], cam.target[1], cam.target[2]);
    if (Math.abs(this.camera.fov - cam.fov) > 0.001) {
      this.camera.fov = cam.fov;
      this.camera.updateProjectionMatrix();
    }

    this.bg.setHex(backgroundColor(p));
  }

  private frame = (time: number): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    const dt = this.lastTime ? Math.min((time - this.lastTime) / 1000, 0.05) : 0.016;
    this.lastTime = time;

    // Pointer parallax — subtle, damped, never scroll-coupled.
    const targetDX = this.pointerX * 0.28;
    const targetDY = this.pointerY * 0.2;
    this.driftX = damp(this.driftX, targetDX, 6, dt);
    this.driftY = damp(this.driftY, targetDY, 6, dt);

    this.applyState(this.progress);

    // Ambient idle rotation only near the hero, faded out as the story begins.
    const heroFade = clamp(1 - this.progress / 0.06);
    if (heroFade > 0.001) {
      this.root.rotation.y = Math.sin(time / 3200) * degToRad(4) * heroFade;
    } else {
      this.root.rotation.y = 0;
    }

    this.renderer.render(this.scene, this.camera);
  };

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = 0;
    this.raf = requestAnimationFrame(this.frame);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  /** One-off render for reduced-motion / static presentation. */
  renderOnce(p = 0): void {
    this.setProgress(p);
    this.applyState(p);
    this.renderer.render(this.scene, this.camera);
  }

  resize(): void {
    const canvas = this.renderer.domElement;
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.lowPower ? 1.5 : 2));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    this.disposed = true;
    this.stop();
    this.bottle.dispose();
    if (this.swappedRoot) {
      this.swappedRoot.traverse((child) => {
        const mesh = child as Mesh;
        if (mesh.isMesh) {
          mesh.geometry?.dispose();
          const material = mesh.material;
          if (Array.isArray(material)) material.forEach((m) => m.dispose());
          else material?.dispose();
        }
      });
    }
    this.lighting.dispose();
    this.pmrem.dispose();
    this.scene.environment?.dispose();
    this.renderer.dispose();
  }
}
