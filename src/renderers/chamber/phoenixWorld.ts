import {
  AmbientLight,
  Box3,
  Color,
  CubeCamera,
  DirectionalLight,
  Fog,
  FogExp2,
  HemisphereLight,
    type Object3D,
  PerspectiveCamera,
  Quaternion,
  Scene,
  Sphere,
  Vector3,
  WebGLCubeRenderTarget,
  WebGLRenderTarget,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  NoToneMapping,
} from 'three';
import { createRendererRuntime, isDesktopPointer } from '../shared/createRendererRuntime';
import { buildPhoenixRig, loadPhoenixParts, type PhoenixRig } from './phoenixAsset';
import { createCrystalMaterials } from './crystalMaterial';
import { createBackLight, createChamberEnvironment, createCinematicWorld } from './cinematicWorld';
import {
  BEATS,
  createCameraTrack,
  fitDistance,
  orbitAngle,
  sampleFlight,
  type CameraSample,
} from './cinematicCamera';
import {
  createCinematicState,
  createMasterTimeline,
  findFilmScroller,
  findFilmTrigger,
  type CinematicClock,
} from './cinematicTimeline';
import { createPostChain, type PostChain } from './postFx';
import styles from './ChamberVoid.module.css';

/**
 * Haze brighter than the stone: aerial perspective. Distance goes lighter,
 * so the nave reads as layers instead of a dark room of grey boxes.
 */
const FOG_COLOR = 0x6a7380;
const BG_COLOR = 0x12151b;

function readSilhouetteFlag(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as Window & { __PHOENIX_SILHOUETTE__?: boolean };
  if (w.__PHOENIX_SILHOUETTE__) return true;
  try {
    return new URLSearchParams(window.location.search).get('phoenix') === 'silhouette';
  } catch {
    return false;
  }
}

function isPortraitHost(node: HTMLDivElement): boolean {
  const width = node.clientWidth || window.innerWidth;
  const height = node.clientHeight || window.innerHeight;
  return height > width * 1.05 && Math.min(width, window.innerWidth) <= 820;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / Math.max(edge1 - edge0, 1e-6)));
  return t * t * (3 - 2 * t);
}

export interface PhoenixWorldOptions {
  still?: boolean;
}

export function startPhoenixWorld(
  node: HTMLDivElement,
  compact: boolean,
  immersive: boolean,
  environmentUrl: string | null,
  options: PhoenixWorldOptions = {},
): (() => void) | undefined {
  void environmentUrl;
  const silhouette = readSilhouetteFlag();
  const still = Boolean(options.still);
  const portrait = !compact && isPortraitHost(node);

  if (silhouette) {
    document.documentElement.dataset.phoenixSilhouette = '1';
    node.classList.add(styles.silhouette);
  }

  const runtime = createRendererRuntime({
    node,
    fallbackClass: styles.fallback,
    antialias: compact || silhouette,
    alpha: false,
    desktopDpr: compact ? 1 : immersive ? 1.5 : 1.35,
    mobileDpr: compact ? 1 : 1.15,
    compact,
    toneMapping: silhouette ? 'none' : 'aces',
  });
  if (!runtime) return undefined;
  const gl = runtime;
  const { renderer } = gl;
  const targetExposure = silhouette ? 1 : compact ? 1.12 : 1.16;
  renderer.toneMappingExposure = silhouette || still ? targetExposure : 0;
  renderer.transmissionResolutionScale = compact ? 0.45 : portrait ? 0.6 : 0.75;

  const hazeDensity = compact ? 0.004 : portrait ? 0.0016 : 0.0012;

  const scene = new Scene();
  if (silhouette) {
    scene.background = new Color(0x7a7a7a);
  } else {
    scene.background = new Color(BG_COLOR);
    scene.fog = compact ? new Fog(FOG_COLOR, 8, 60) : new FogExp2(FOG_COLOR, hazeDensity);
  }

  const camera = new PerspectiveCamera(38, 1, 0.1, 900);
  camera.position.set(6, 2, 12);

  const key = new DirectionalLight(0xe8d4b0, silhouette ? 0 : 0.22);
  key.position.set(-28, 42, 18);
  const fill = new DirectionalLight(0x8a99a4, silhouette ? 0 : 0.1);
  fill.position.set(36, 8, -22);
  const bounce = new DirectionalLight(0xb88952, silhouette ? 0 : 0.04);
  bounce.position.set(4, -22, 10);
  const back = new DirectionalLight(0xd7c4a0, silhouette ? 0 : 0.05);
  back.position.set(18, 16, -24);
  const hemi = new HemisphereLight(0x7d8288, 0x1a1714, silhouette ? 0 : 0.16);
  const ambient = new AmbientLight(0x222018, silhouette ? 0 : 0.06);
  const rim = new DirectionalLight(0xd8c49a, silhouette ? 0 : 0.18);
  rim.position.set(22, 18, -16);
  scene.add(key, fill, bounce, back, hemi, ambient, rim);
  scene.add(key.target, fill.target, bounce.target, back.target, rim.target);

  const env = silhouette ? null : createChamberEnvironment(renderer);
  if (env) {
    scene.environment = env.texture;
    gl.track(env);
  }

  const reach = compact ? 120 : portrait ? 300 : 350;
  const world = silhouette ? null : createCinematicWorld({ compact, reach, dust: compact ? 260 : portrait ? 900 : 1800 });
  if (world) {
    scene.add(world.root);
    world.setHaze(hazeDensity);
    gl.track(world);
  }

  const cubeTarget = silhouette
    ? null
    : new WebGLCubeRenderTarget(compact ? 96 : 192, {
        type: HalfFloatType,
        generateMipmaps: true,
        minFilter: LinearMipmapLinearFilter,
        magFilter: LinearFilter,
      });
  const cubeCamera = cubeTarget ? new CubeCamera(0.4, 900, cubeTarget) : null;
  if (cubeTarget) gl.track(cubeTarget);

  const hallTarget = silhouette
    ? null
    : new WebGLRenderTarget(256, 256, {
        type: HalfFloatType,
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        generateMipmaps: false,
        depthBuffer: true,
      });
  if (hallTarget) gl.track(hallTarget);

  const crystal = createCrystalMaterials({
    rim: 0xd4c09a,
    attenuation: 0x2a333c,
    sheen: 0x7d8d94,
    ior: 1.5,
    dispersion: 0.012,
    attenuationDistance: 6.5,
    thickness: 0.28,
    roughness: 0.1,
    envIntensity: compact ? 0.7 : 0.82,
    rimGain: compact ? 0.22 : 0.28,
    specGain: compact ? 0.06 : 0.08,
  });
  crystal.setMatte(silhouette);
  if (env) crystal.setEnv(env.texture);
  if (!silhouette) crystal.setFog(new Color(FOG_COLOR), hazeDensity);
  else crystal.setFog(new Color(0x7a7a7a), 0);
  gl.track(crystal);

  const corridor = 42;
  const backLight = silhouette ? null : createBackLight();
  if (backLight) {
    scene.add(backLight.mesh);
    gl.track(backLight);
  }

  const hostWidth = node.clientWidth || window.innerWidth;
  const sampleCamera = createCameraTrack(portrait, hostWidth);
  const shot: CameraSample = {
    dir: new Vector3(),
    fill: 0.6,
    fov: 38,
    aim: new Vector3(),
    roll: 0,
    biasX: 0,
    biasY: 0,
  };

  const flightPos = new Vector3();
  const flightAhead = new Vector3();
  const heading = new Vector3();
  const subject = new Vector3();
  const desired = new Vector3();
  const lookTarget = new Vector3();
  const featherWorld = new Vector3();
  const featherScale = new Vector3(1, 1, 1);
  const up = new Vector3(0, 1, 0);
  const side = new Vector3();
  const tmp = new Vector3();
  const viewFwd = new Vector3();
  const towards = new Vector3();
  const viewRight = new Vector3();
  const viewUp = new Vector3();
  const prevQuat = new Quaternion();
  const nextQuat = new Quaternion();
  const bounds = new Box3();
  const boundsSphere = new Sphere();
  const hull: Vector3[] = Array.from({ length: 8 }, () => new Vector3());
  const featherHull: Vector3[] = Array.from({ length: 8 }, () => new Vector3());

  let rig: PhoenixRig | null = null;
  let birdRadius = 2.0;
  let envReady = false;
  let post: PostChain | null = null;
  let raf = 0;
  let disposed = false;
  let elapsed = 0;
  let last = performance.now();
  let frame = 0;
  let ready = false;
  let featherDetached = false;
  let featherGrow = 1;
  const featherOrigin = new Vector3();
  const featherPos = new Vector3();
  const featherLocal = new Vector3();
  let pointerX = 0;
  let pointerY = 0;
  let dampX = 0;
  let dampY = 0;
  let lastWidth = 0;
  let lastHeight = 0;
  const allowPointer = isDesktopPointer();
  const forcedTime = (() => {
    if (typeof window === 'undefined') return null;
    const forced = (window as Window & { __PHOENIX_TIME__?: number }).__PHOENIX_TIME__;
    return typeof forced === 'number' ? forced : null;
  })();
  const clock: CinematicClock = createMasterTimeline({
    trigger: findFilmTrigger(node),
    scroller: findFilmScroller(node),
    portrait,
    still,
    compact,
    forced: forcedTime !== null,
    state: createCinematicState(),
  });
  if (compact || still) clock.seek(0.38);
  if (forcedTime !== null) clock.seek(forcedTime);
  const cine = clock.state;
  const targetHeight = compact ? 10 : 14;

  interface Extent {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
  }
  interface FrameProbe {
    time: number;
    radius: number;
    distance: number;
    fov: number;
    fill: number;
    ndc: Extent;
    feather: Extent;
    featherDist: number;
    eye: { x: number; y: number; z: number };
    hasScene: number;
  }
  const probe: FrameProbe = {
    time: 0,
    radius: 0,
    distance: 0,
    fov: 0,
    fill: 0,
    ndc: { minX: 0, maxX: 0, minY: 0, maxY: 0 },
    feather: { minX: 0, maxX: 0, minY: 0, maxY: 0 },
    featherDist: 0,
    eye: { x: 0, y: 0, z: 0 },
    hasScene: 0,
  };
  if (!compact && !silhouette) {
    (window as Window & { __PHOENIX_FRAME__?: () => FrameProbe }).__PHOENIX_FRAME__ = () => probe;
    (window as Window & { __PHOENIX_TUNE__?: unknown }).__PHOENIX_TUNE__ = {
      body: crystal.body,
      wing: crystal.wing,
      edge: crystal.edge,
      lights: { key, fill, bounce, back, hemi, ambient, rim },
      emitters: world?.emitterRoles ?? {},
      backLight,
      lamps: world?.lamps ?? [],
      surfaces: world ? { floor: world.floor, sky: world.sky } : {},
      layers: world ? { near: world.near, mid: world.mid, far: world.far } : {},
      scene,
      clock,
    };
    (window as Window & { __PHOENIX_CINE__?: unknown }).__PHOENIX_CINE__ = {
      hasScrollTrigger: clock.hasScrollTrigger,
      beats: BEATS,
    };
  }

  function projectBox(corners: Vector3[], owner: Object3D, into: Extent): void {
    into.minX = 1;
    into.maxX = -1;
    into.minY = 1;
    into.maxY = -1;
    for (let i = 0; i < corners.length; i += 1) {
      tmp.copy(corners[i]!).applyMatrix4(owner.matrixWorld).project(camera);
      into.minX = Math.min(into.minX, tmp.x);
      into.maxX = Math.max(into.maxX, tmp.x);
      into.minY = Math.min(into.minY, tmp.y);
      into.maxY = Math.max(into.maxY, tmp.y);
    }
  }

  function loadFeatherHull(rigRef: PhoenixRig): void {
    const fb = rigRef.featherBox;
    for (let i = 0; i < 8; i += 1) {
      featherHull[i]!.set(
        i & 1 ? fb.max.x : fb.min.x,
        i & 2 ? fb.max.y : fb.min.y,
        i & 4 ? fb.max.z : fb.min.z,
      );
    }
  }

  function measureFrame(time: number): void {
    if (!rig) return;
    projectBox(hull, rig.root, probe.ndc);
    loadFeatherHull(rig);
    projectBox(featherHull, rig.heroFeather, probe.feather);
    probe.time = time;
    probe.radius = birdRadius;
    probe.distance = camera.position.distanceTo(subject);
    probe.featherDist = camera.position.distanceTo(featherPos);
    probe.fov = camera.fov;
    probe.fill = (probe.ndc.maxY - probe.ndc.minY) / 2;
    probe.eye = { x: camera.position.x, y: camera.position.y, z: camera.position.z };
    probe.hasScene = crystal.wing.uniforms.uHasScene?.value ?? 0;
  }

  function onPointer(event: PointerEvent): void {
    if (!allowPointer || silhouette || compact) return;
    const rect = node.getBoundingClientRect();
    pointerX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointerY = ((event.clientY - rect.top) / rect.height) * 2 - 1;
  }
  node.addEventListener('pointermove', onPointer, { passive: true });

  loadPhoenixParts()
    .then((parts) => {
      if (disposed) return;
      rig = buildPhoenixRig(parts, crystal.body, crystal.wing, silhouette ? null : crystal.edge, targetHeight);
      scene.add(rig.root);
      rig.root.updateWorldMatrix(true, true);
      bounds.copy(parts.box);
      bounds.getBoundingSphere(boundsSphere);
      birdRadius = boundsSphere.radius * rig.root.scale.x * 0.92;
      for (let i = 0; i < 8; i += 1) {
        hull[i]!.set(
          i & 1 ? bounds.max.x : bounds.min.x,
          i & 2 ? bounds.max.y : bounds.min.y,
          i & 4 ? bounds.max.z : bounds.min.z,
        );
      }
      rig.heroFeather.getWorldPosition(featherLocal);
      ready = true;
    })
    .catch(() => {
      node.classList.add(styles.fallback);
    });

  function ensurePost(width: number, height: number): void {
    if (silhouette || compact) return;
    if (!post) {
      post = createPostChain(renderer, scene, camera, {
        width,
        height,
        bloom: portrait ? 0.14 : 0.16,
        grain: portrait ? 0.006 : 0.008,
        vignette: portrait ? 0.22 : 0.28,
        samples: portrait ? 2 : 4,
      });
      return;
    }
    post.resize(width, height);
  }

  function poseWings(rigRef: PhoenixRig, time: number, banking: number): void {
    const beat = Math.sin(time * 0.52);
    const dihedral = beat * 0.07 + 0.02;
    const sweep = Math.sin(time * 0.52 - 0.6) * 0.03;
    rigRef.leftWing.rotation.z = -dihedral + banking * 0.05;
    rigRef.rightWing.rotation.z = dihedral + banking * 0.05;
    rigRef.leftWing.rotation.y = sweep;
    rigRef.rightWing.rotation.y = -sweep;
  }

  function featherFavour(time: number): number {
    return smoothstep(0.52, 0.58, time) * (1 - smoothstep(0.64, 0.7, time));
  }

  function fitCorners(
    corners: Vector3[],
    owner: Object3D,
    reference: Vector3,
    widthCap: number,
    heightCap: number,
    vTan: number,
    hTan: number,
  ): number {
    let need = 0;
    const vSpan = Math.max(vTan * heightCap, 1e-4);
    const hSpan = Math.max(hTan * widthCap, 1e-4);
    for (let i = 0; i < corners.length; i += 1) {
      tmp.copy(corners[i]!).applyMatrix4(owner.matrixWorld).sub(reference);
      const lean = tmp.dot(viewFwd);
      need = Math.max(need, Math.abs(tmp.dot(viewUp)) / vSpan + lean);
      need = Math.max(need, Math.abs(tmp.dot(viewRight)) / hSpan + lean);
    }
    return need;
  }

  function frameSubject(aspect: number, time: number, orbit: number, rigRef: PhoenixRig): void {
    sampleCamera(time, shot);
    subject.copy(flightPos).addScaledVector(up, shot.aim.y * birdRadius);
    viewFwd.copy(shot.dir).applyAxisAngle(up, orbit).normalize();
    viewRight.crossVectors(viewFwd, up);
    if (viewRight.lengthSq() < 1e-6) viewRight.set(1, 0, 0);
    viewRight.normalize();
    viewUp.crossVectors(viewRight, viewFwd).normalize();
    if (shot.roll !== 0) {
      viewRight.applyAxisAngle(viewFwd, shot.roll);
      viewUp.applyAxisAngle(viewFwd, shot.roll);
    }
    const widthCap = Math.min(0.9, 0.97 - Math.abs(shot.biasX));
    const heightCap = Math.min(shot.fill, 0.97 - Math.abs(shot.biasY));
    const vTan = Math.tan((shot.fov * Math.PI) / 360);
    const hTan = vTan * aspect;
    let dist = fitCorners(hull, rigRef.root, subject, widthCap, heightCap, vTan, hTan);

    const favour = featherDetached ? featherFavour(time) : 0;
    if (favour > 0.01) {
      subject.lerp(featherPos, favour * 0.34);
      loadFeatherHull(rigRef);
      const need = fitCorners(featherHull, rigRef.heroFeather, featherPos, widthCap, heightCap * 0.72, vTan, hTan);
      const along = towards.copy(featherPos).sub(subject).dot(viewFwd);
      dist += (need + along - dist) * favour * 0.28;
    }

    dist = Math.min(Math.max(dist, 16), Math.max(birdRadius * 8.5, 34));
    desired.copy(viewFwd).multiplyScalar(dist).add(subject);
    desired.x += dampX * birdRadius * 0.12;
    desired.y += dampY * birdRadius * 0.08;
    const limit = corridor * 0.95;
    if (Math.abs(desired.x) > limit) {
      const before = desired.distanceTo(subject);
      desired.x = Math.sign(desired.x) * limit;
      const after = desired.distanceTo(subject);
      const missing = before * before - after * after;
      if (missing > 0) desired.z += Math.sqrt(missing);
    }
    desired.y = Math.max(-38, Math.min(54, desired.y));
    lookTarget.copy(subject);
    const throwDist = desired.distanceTo(subject);
    const frameHalfH = Math.tan((shot.fov * Math.PI) / 360) * throwDist;
    tmp.copy(subject).sub(desired).normalize();
    side.crossVectors(tmp, up).normalize();
    lookTarget.addScaledVector(side, -shot.biasX * frameHalfH * aspect);
    lookTarget.addScaledVector(up, -shot.biasY * frameHalfH);
  }

  function tick(now: number): void {
    raf = window.requestAnimationFrame(tick);
    if (!gl.isRunning()) {
      last = now;
      return;
    }
    const dt = Math.min((now - last) / 1000, 0.05);
    const settle = Math.min((now - last) / 1000, 0.5);
    last = now;
    elapsed += dt;
    frame += 1;

    const width = node.clientWidth || 1;
    const height = node.clientHeight || 1;
    if (width !== lastWidth || height !== lastHeight) {
      lastWidth = width;
      lastHeight = height;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      const dpr = renderer.getPixelRatio();
      ensurePost(Math.round(width * dpr), Math.round(height * dpr));
      if (hallTarget) {
        const scale = compact ? 0.55 : portrait ? 0.8 : 1;
        hallTarget.setSize(
          Math.max(128, Math.round(width * dpr * scale)),
          Math.max(128, Math.round(height * dpr * scale)),
        );
      }
    }
    const aspect = width / height;

    if (!ready || !rig) {
      renderer.render(scene, camera);
      return;
    }

    if (!silhouette) {
      renderer.toneMappingExposure +=
        (targetExposure - renderer.toneMappingExposure) * (1 - Math.exp(-2.4 * settle));
    }

    dampX += (pointerX - dampX) * (1 - Math.exp(-2.2 * settle));
    dampY += (pointerY - dampY) * (1 - Math.exp(-2.2 * settle));

    const forced = (window as Window & { __PHOENIX_TIME__?: number }).__PHOENIX_TIME__;
    if (typeof forced === 'number') clock.seek(forced);
    const time = cine.time;
    const snap = still || typeof forced === 'number';

    sampleFlight(time, flightPos);
    sampleFlight(Math.min(1, time + 0.012), flightAhead);

    if (silhouette) {
      rig.root.position.set(0, 0, 0);
      rig.root.rotation.set(0, portrait ? Math.PI * 0.78 : Math.PI * 0.62, 0);
      rig.root.updateWorldMatrix(true, true);
      bounds.setFromObject(rig.root);
      bounds.getBoundingSphere(boundsSphere);
      const r = boundsSphere.radius * 0.94;
      const dist = fitDistance(r, r, portrait ? 0.58 : 0.62, 0.88, camera.fov, aspect);
      camera.position.copy(boundsSphere.center).add(tmp.set(portrait ? 0.5 : 0.9, 0.22, 1).normalize().multiplyScalar(dist));
      camera.up.set(0, 1, 0);
      camera.lookAt(boundsSphere.center);
      renderer.render(scene, camera);
      return;
    }

    heading.copy(flightAhead).sub(flightPos);
    if (heading.lengthSq() < 1e-6) heading.set(0, 0, -1);
    heading.normalize();
    const bob = Math.sin(elapsed * 0.5) * 0.36;
    rig.root.position.copy(flightPos);
    rig.root.position.y += bob;
    tmp.copy(rig.root.position).sub(heading);
    rig.root.lookAt(tmp);
    const bank = cine.bank - heading.x * 0.22 + Math.sin(elapsed * 0.28) * 0.025;
    rig.root.rotateZ(bank);
    poseWings(rig, elapsed, bank);
    rig.root.updateWorldMatrix(true, false);

    const featherT = cine.featherT;
    if (featherT > 0.02 && !featherDetached) {
      sampleFlight(BEATS.feather, featherOrigin);
      featherOrigin.add(featherLocal);
      scene.attach(rig.heroFeather);
      featherScale.copy(rig.heroFeather.scale);
      featherDetached = true;
    }
    if (featherDetached) {
      const u = featherT;
      featherWorld.set(
        featherOrigin.x + Math.sin(u * Math.PI * 2) * 2.6 * (1 - u * 0.1) + (portrait ? 2.4 : -0.4),
        featherOrigin.y + Math.sin(u * Math.PI) * 0.9 - u * 0.8,
        featherOrigin.z + u * 10 + Math.sin(u * Math.PI) * 1.4,
      );
      if (snap) rig.heroFeather.position.copy(featherWorld);
      else rig.heroFeather.position.lerp(featherWorld, 1 - Math.exp(-4.2 * settle));
      featherPos.copy(rig.heroFeather.position);
      rig.heroFeather.rotation.set(
        0.35 + Math.sin(u * Math.PI) * 0.18,
        u * Math.PI * 2,
        Math.sin(u * Math.PI * 2) * 0.28 * (1 - u * 0.35),
      );
      featherGrow = 1.82 + u * 0.18;
      rig.heroFeather.scale.copy(featherScale).multiplyScalar(featherGrow);
      rig.heroFeather.updateWorldMatrix(false, false);
    }

    const orbit = orbitAngle(time);
    frameSubject(aspect, time, orbit, rig);

    const overview = (window as Window & { __PHOENIX_OVERVIEW__?: number }).__PHOENIX_OVERVIEW__;
    if (typeof overview === 'number') {
      desired.set(subject.x, subject.y + overview * 0.22, subject.z + overview);
      shot.fov = 60;
      shot.roll = 0;
    }

    if (camera.fov !== shot.fov) {
      camera.fov = shot.fov;
      camera.updateProjectionMatrix();
    }

    if (snap || frame < 3) {
      camera.position.copy(desired);
    } else {
      camera.position.lerp(desired, 1 - Math.exp(-7.2 * settle));
    }
    prevQuat.copy(camera.quaternion);
    camera.up.set(Math.sin(shot.roll), Math.cos(shot.roll), 0);
    camera.lookAt(lookTarget);
    nextQuat.copy(camera.quaternion);
    camera.quaternion.copy(prevQuat).slerp(nextQuat, snap ? 1 : 1 - Math.exp(-8.4 * settle));

    const lit = featherDetached ? featherFavour(time) : 0;
    tmp.copy(rig.root.position).lerp(featherPos, lit * 0.35);
    rim.target.position.copy(tmp);
    rim.target.updateMatrixWorld();
    tmp.copy(rim.target.position).sub(camera.position).normalize();
    rim.position.copy(rim.target.position).addScaledVector(tmp, -18);
    rim.position.y += 14;
    key.position.copy(subject).add(tmp.set(-22, 28, -16));
    key.target.position.copy(subject);
    key.target.updateMatrixWorld();
    fill.position.copy(subject).add(tmp.set(26, 6, 10));
    fill.target.position.copy(subject);
    fill.target.updateMatrixWorld();
    bounce.position.copy(subject).add(tmp.set(2, -18, 4));
    bounce.target.position.copy(subject);
    bounce.target.updateMatrixWorld();
    back.position.copy(subject).add(tmp.set(12, 14, 22));
    back.target.position.copy(subject);
    back.target.updateMatrixWorld();
    key.intensity = cine.keyIntensity;
    fill.intensity = cine.fillIntensity;
    bounce.intensity = cine.bounceIntensity;
    back.intensity = cine.backIntensity;
    hemi.intensity = cine.hemiIntensity;
    ambient.intensity = cine.ambientIntensity;
    rim.intensity = cine.rimIntensity;
    crystal.setLook(
      cine.envSweep,
      (compact ? 0.2 : 0.26) + lit * 0.12,
      (compact ? 0.05 : 0.07) + lit * 0.04,
    );

    if (backLight) {
      tmp.copy(rig.root.position).sub(camera.position).normalize();
      backLight.mesh.position.copy(rig.root.position).addScaledVector(tmp, birdRadius * 5.2);
      backLight.mesh.quaternion.copy(camera.quaternion);
      const spread = birdRadius * (8 + cine.worldGlow * 4);
      backLight.mesh.scale.set(spread, spread, 1);
      backLight.setIntensity(0.02 + cine.worldGlow * 0.03);
    }

    if (world) {
      world.update(elapsed, camera.position);
      world.setGlow(cine.worldGlow);
      world.setRoleGain('shaft', cine.shaftGain);
      world.setRoleGain('pool', cine.poolGain);
      world.setRoleGain('clerestory', cine.clerestoryGain);
      world.setRoleGain('window', 0.35 + cine.shaftGain * 0.25);
      world.setRoleGain('seam', 0.22 + cine.clerestoryGain * 0.18);
      world.setRoleGain('floorline', 0.2 + cine.worldGlow * 0.25);
      world.near.position.x = -dampX * 0.8;
      world.mid.position.x = -dampX * 0.28;
      world.beacon.scale.setScalar(22 + cine.worldGlow * 28);
    }

    crystal.update(elapsed);

    if (cubeCamera && cubeTarget && (!envReady || still || frame < 8 || frame % (compact ? 90 : 10) === 1)) {
      rig.root.visible = false;
      rig.heroFeather.visible = false;
      cubeCamera.position.copy(rig.root.position);
      cubeCamera.update(renderer, scene);
      rig.root.visible = true;
      rig.heroFeather.visible = true;
      crystal.setEnv(cubeTarget.texture);
      envReady = true;
    }

    if (hallTarget && !silhouette) {
      const prevTone = renderer.toneMapping;
      const prevAuto = renderer.autoClear;
      rig.root.visible = false;
      rig.heroFeather.visible = false;
      if (backLight) backLight.mesh.visible = false;
      renderer.toneMapping = NoToneMapping;
      renderer.autoClear = true;
      renderer.setRenderTarget(hallTarget);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.toneMapping = prevTone;
      renderer.autoClear = prevAuto;
      rig.root.visible = true;
      rig.heroFeather.visible = true;
      if (backLight) backLight.mesh.visible = true;
      const drawingW = Math.round((node.clientWidth || 1) * renderer.getPixelRatio());
      const drawingH = Math.round((node.clientHeight || 1) * renderer.getPixelRatio());
      crystal.setScene(hallTarget.texture, drawingW, drawingH);
    }

    const hallOnly = Boolean((window as Window & { __PHOENIX_HALL_ONLY__?: boolean }).__PHOENIX_HALL_ONLY__);
    if (hallOnly) {
      rig.root.visible = false;
      rig.heroFeather.visible = false;
    }
    if (post) post.setBloom(cine.bloom);
    measureFrame(time);
    if (post) post.render(dt);
    else renderer.render(scene, camera);
    if (hallOnly) {
      rig.root.visible = true;
      rig.heroFeather.visible = true;
    }

    if (still) {
      window.cancelAnimationFrame(raf);
      raf = 0;
    }
  }

  raf = window.requestAnimationFrame(tick);

  return () => {
    disposed = true;
    clock.kill();
    if (raf) window.cancelAnimationFrame(raf);
    node.removeEventListener('pointermove', onPointer);
    if (silhouette) {
      delete document.documentElement.dataset.phoenixSilhouette;
      node.classList.remove(styles.silhouette);
    }
    post?.dispose();
    rig?.dispose();
    gl.dispose();
  };
}
