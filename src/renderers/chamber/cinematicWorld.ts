import {
  AdditiveBlending,
  BackSide,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PMREMGenerator,
  Points,
  PointLight,
  RingGeometry,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type Material,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export interface WorldQuality {
  compact: boolean;
  reach: number;
  dust: number;
}

export interface CinematicWorld {
  root: Group;
  near: Group;
  mid: Group;
  far: Group;
  emitterRoles: Record<string, ShaderMaterial[]>;
  lamps: PointLight[];
  floor: Mesh;
  sky: Mesh;
  bayOffset: number;
  beacon: Mesh;
  corridor: number;
  setGlow: (value: number) => void;
  setRoleGain: (role: string, value: number) => void;
  setHaze: (density: number) => void;
  update: (time: number, eye: Vector3) => void;
  dispose: () => void;
}

const CHARCOAL = 0x100e0c;
const STONE = 0x3f3a34;
const DEEP_STONE = 0x1c1916;
const CHAMPAGNE = 0xe6cfa5;
const COOL = 0x8299a0;
const HAZE = 0x4a5160;
const INNER_WARM = 0x7a6248;

const CORRIDOR = 42;
const FLOOR_Y = -46;
const SPRING_Y = 6;
const LINTEL_Y = 62;

const EMITTER_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorld;
  varying vec3 vFaceW;
  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vFaceW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const EMITTER_FACING = /* glsl */ `
  uniform float uHaze;
  float facingFade(vec3 faceW, vec3 world) {
    vec3 toEye = normalize(cameraPosition - world);
    return smoothstep(0.05, 0.34, abs(dot(normalize(faceW), toEye)));
  }
  float hazeFade(vec3 world) {
    float d = uHaze * length(cameraPosition - world);
    return exp(-d * d);
  }
`;

function emitterUniforms(color: number, intensity: number) {
  return {
    uColor: { value: new Color(color) },
    uIntensity: { value: intensity },
    uHaze: { value: 0.0045 },
  };
}

function shaftMaterial(color: number, intensity: number): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: emitterUniforms(color, intensity),
    vertexShader: EMITTER_VERTEX,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vWorld;
      varying vec3 vFaceW;
      ${EMITTER_FACING}
      void main() {
        float across = (vUv.x - 0.5) * 2.0;
        float core = exp(-across * across * 4.6);
        float along = pow(clamp(vUv.y, 0.0, 1.0), 0.9) * (1.0 - smoothstep(0.93, 1.0, vUv.y));
        float near = smoothstep(5.0, 40.0, length(cameraPosition - vWorld));
        float a = core * along * near * hazeFade(vWorld) * uIntensity;
        gl_FragColor = vec4(uColor * a, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    toneMapped: false,
    fog: false,
  });
}

function poolMaterial(color: number, intensity: number): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: emitterUniforms(color, intensity),
    vertexShader: EMITTER_VERTEX,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vWorld;
      varying vec3 vFaceW;
      ${EMITTER_FACING}
      void main() {
        float r = length(vUv - 0.5) * 2.0;
        float near = smoothstep(4.0, 22.0, length(cameraPosition - vWorld));
        float a = exp(-r * r * 4.6) * near * facingFade(vFaceW, vWorld) * hazeFade(vWorld) * uIntensity;
        gl_FragColor = vec4(uColor * a, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    toneMapped: false,
    fog: false,
  });
}

function softEmitter(color: number, intensity: number, power = 2.2): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...emitterUniforms(color, intensity), uPower: { value: power } },
    vertexShader: EMITTER_VERTEX,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform float uPower;
      varying vec2 vUv;
      varying vec3 vWorld;
      varying vec3 vFaceW;
      ${EMITTER_FACING}
      void main() {
        float across = 1.0 - abs(vUv.x - 0.5) * 2.0;
        float along = smoothstep(0.0, 0.16, vUv.y) * (1.0 - smoothstep(0.84, 1.0, vUv.y));
        float near = smoothstep(3.0, 16.0, length(cameraPosition - vWorld));
        float a =
          pow(clamp(across, 0.0, 1.0), uPower) *
          along * near * facingFade(vFaceW, vWorld) * hazeFade(vWorld) * uIntensity;
        gl_FragColor = vec4(uColor * a, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    toneMapped: false,
    fog: false,
  });
}

const STONE_NOISE = /* glsl */ `
float stoneHash(vec3 p) {
  return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
}
float stoneNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = stoneHash(i);
  float n100 = stoneHash(i + vec3(1.0, 0.0, 0.0));
  float n010 = stoneHash(i + vec3(0.0, 1.0, 0.0));
  float n110 = stoneHash(i + vec3(1.0, 1.0, 0.0));
  float n001 = stoneHash(i + vec3(0.0, 0.0, 1.0));
  float n101 = stoneHash(i + vec3(1.0, 0.0, 1.0));
  float n011 = stoneHash(i + vec3(0.0, 1.0, 1.0));
  float n111 = stoneHash(i + vec3(1.0, 1.0, 1.0));
  return mix(
    mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
    mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
    f.z
  );
}
float stoneFbm(vec3 p) {
  return stoneNoise(p) * 0.55 + stoneNoise(p * 2.7) * 0.28 + stoneNoise(p * 7.3) * 0.17;
}
`;

function weatherStone(
  material: MeshStandardMaterial,
  floorY: number,
  fade?: { gone: number; full: number },
  paving?: number,
): MeshStandardMaterial {
  if (fade) {
    material.transparent = true;
    material.depthWrite = false;
  }
  const fadeKey = fade ? `f${fade.gone}-${fade.full}` : 'solid';
  const paveKey = paving ? `p${paving}` : 'wall';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uFloorY = { value: floorY };
    shader.uniforms.uFadeGone = { value: fade ? fade.gone : -1 };
    shader.uniforms.uFadeFull = { value: fade ? fade.full : 0 };
    shader.uniforms.uPaving = { value: paving ?? 0 };
    shader.vertexShader = `varying vec3 vStoneW;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n  vStoneW = (modelMatrix * vec4(transformed, 1.0)).xyz;',
    );
    shader.fragmentShader = `varying vec3 vStoneW;\nuniform float uFloorY;\nuniform float uFadeGone;\nuniform float uFadeFull;\nuniform float uPaving;\n${STONE_NOISE}\n${shader.fragmentShader}`
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  diffuseColor.a *= smoothstep(uFadeGone, uFadeFull, length(cameraPosition - vStoneW));
  float grain = stoneFbm(vStoneW * 0.34);
  float coarse = stoneFbm(vStoneW * 0.052);
  float bedding = smoothstep(0.5, 0.0, abs(fract(vStoneW.y * 0.14) - 0.5) - 0.44);
  float perpend = smoothstep(0.5, 0.0, abs(fract(vStoneW.x * 0.11 + vStoneW.z * 0.11 + floor(vStoneW.y * 0.14) * 0.5) - 0.5) - 0.46);
  float joint = 1.0 - max(bedding, perpend) * 0.62;
  float contact = smoothstep(0.0, 26.0, vStoneW.y - uFloorY);
  float settle = mix(0.4, 1.25, smoothstep(uFloorY, uFloorY + 120.0, vStoneW.y));
  float relief = 0.26 + grain * 0.95 + coarse * 0.66;
  if (uPaving > 0.0) {
    vec2 cell = vStoneW.xz / uPaving;
    vec2 edge = abs(fract(cell) - 0.5);
    float cut = smoothstep(0.5, 0.44, max(edge.x, edge.y));
    float lay = stoneHash(vec3(floor(cell), 0.0));
    relief = (0.72 + coarse * 0.34 + lay * 0.2) * mix(0.42, 1.0, cut);
    settle = 1.0;
    joint = 1.0;
    contact = 1.0;
  }
  diffuseColor.rgb *= relief * settle * joint * mix(0.42, 1.0, contact);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
  roughnessFactor *= 0.7 + stoneFbm(vStoneW * 0.62) * 0.6;`,
      );
  };
  material.customProgramCacheKey = () => `weathered-stone-${fadeKey}-${paveKey}`;
  return material;
}

type PlaceFn = (
  parent: Group,
  geometry: BufferGeometry,
  material: Material,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  ry?: number,
  rz?: number,
) => Mesh;

/**
 * A physically framed architectural opening. Light lives on the far wall of
 * a recessed room. Mullions give the crystal something to warp.
 */
function framedGallery(
  parent: Group,
  place: PlaceFn,
  geo: { block: BufferGeometry; slab: BufferGeometry },
  mats: { stone: Material; deep: Material; inner: Material; glow: Material },
  spec: {
    x: number;
    y: number;
    z: number;
    w: number;
    h: number;
    depth: number;
    into: 1 | -1;
    mullions?: number;
    bar?: number;
    ry?: number;
  },
): void {
  const { w, h, depth, into } = spec;
  const bars = spec.mullions ?? 3;
  const barW = spec.bar ?? 2.2;
  const jamb = Math.max(2.4, w * 0.16);
  const head = Math.max(2.8, h * 0.1);
  const sill = Math.max(1.8, h * 0.06);
  const thick = 5.2;
  const back = into * depth;
  const reveal = into * 1.6;
  const root = new Group();
  root.position.set(spec.x, spec.y, spec.z);
  root.rotation.y = spec.ry ?? 0;
  parent.add(root);

  place(root, geo.block, mats.deep, -(w + jamb) * 0.5, 0, 0, jamb, h + head + sill, thick);
  place(root, geo.block, mats.deep, (w + jamb) * 0.5, 0, 0, jamb, h + head + sill, thick);
  place(root, geo.block, mats.stone, 0, (h + head) * 0.5, 0, w + jamb * 2.1, head, thick * 1.08);
  place(root, geo.block, mats.deep, 0, -(h + sill) * 0.5, 0, w + jamb * 2.05, sill, thick * 1.04);

  place(root, geo.slab, mats.deep, -w * 0.42, 0, back * 0.5, 1.1, h * 0.96, depth);
  place(root, geo.slab, mats.deep, w * 0.42, 0, back * 0.5, 1.1, h * 0.96, depth);
  place(root, geo.slab, mats.stone, 0, h * 0.46, back * 0.5, w * 0.92, 1.2, depth);
  place(root, geo.slab, mats.deep, 0, -h * 0.46, back * 0.5, w * 0.92, 1.1, depth);

  place(root, geo.block, mats.inner, 0, 0, back, w * 0.98, h * 0.98, 1.4);
  place(root, geo.block, mats.glow, 0, 0, back + into * 0.35, w * 0.9, h * 0.9, 0.35);

  const span = w * 0.72;
  for (let i = 0; i < bars; i += 1) {
    const u = bars === 1 ? 0 : i / (bars - 1) - 0.5;
    place(root, geo.slab, mats.deep, u * span, 0, reveal, barW, h * 0.9, 1.4);
  }
  place(root, geo.slab, mats.deep, 0, h * 0.12, reveal, w * 0.86, Math.max(1.5, barW * 0.7), 1.4);
  place(root, geo.slab, mats.deep, 0, -h * 0.18, reveal, w * 0.86, Math.max(1.3, barW * 0.58), 1.4);
}

function skyDome(): { mesh: Mesh; geometry: BufferGeometry; material: ShaderMaterial } {
  const geometry = new SphereGeometry(560, 32, 20);
  const material = new ShaderMaterial({
    uniforms: {
      uTop: { value: new Color(0x1a1f28) },
      uHorizon: { value: new Color(HAZE) },
      uGlow: { value: new Color(0xd8bb88) },
      uGlowGain: { value: 0.18 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform vec3 uGlow;
      uniform float uGlowGain;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 sky = mix(uHorizon, uTop, pow(h, 0.7));
        float ang = acos(clamp(-vDir.z, -1.0, 1.0));
        float wash = exp(-pow(ang / 0.52, 2.0)) * (1.0 - abs(vDir.y) * 0.7);
        float core = exp(-pow(ang / 0.15, 2.0)) * (1.0 - abs(vDir.y) * 0.85);
        sky += uGlow * (wash * 0.5 + core * 1.15) * uGlowGain;
        gl_FragColor = vec4(sky, 1.0);
      }
    `,
    side: BackSide,
    depthWrite: false,
    toneMapped: true,
    fog: false,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return { mesh, geometry, material };
}

export function createBackLight(): {
  mesh: Mesh;
  setIntensity: (value: number) => void;
  dispose: () => void;
} {
  const geometry = new PlaneGeometry(1, 1);
  const material = new ShaderMaterial({
    uniforms: { uColor: { value: new Color(CHAMPAGNE) }, uIntensity: { value: 0.16 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec2 vUv;
      void main() {
        float r = length(vUv - 0.5) * 2.0;
        float a = pow(clamp(1.0 - r, 0.0, 1.0), 2.6) * uIntensity;
        gl_FragColor = vec4(uColor * a, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    toneMapped: false,
    fog: false,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return {
    mesh,
    setIntensity(value) {
      material.uniforms.uIntensity.value = value;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

function dustField(count: number, reach: number) {
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = (Math.random() - 0.5) * 80;
    positions[i * 3 + 1] = (Math.random() - 0.5) * 80 + 6;
    positions[i * 3 + 2] = -Math.random() * reach + 20;
    seeds[i] = Math.random();
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new Float32BufferAttribute(seeds, 1));
  const material = new ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new Color(CHAMPAGNE) },
      uSize: { value: 2.6 },
    },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      uniform float uTime;
      uniform float uSize;
      varying float vFade;
      void main() {
        vec3 p = position;
        p.y += sin(uTime * 0.11 + aSeed * 31.0) * 1.8;
        p.x += cos(uTime * 0.08 + aSeed * 17.0) * 1.4;
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        float dist = -view.z;
        vFade = smoothstep(1.5, 12.0, dist) * (1.0 - smoothstep(80.0, 210.0, dist)) * (0.3 + aSeed * 0.7);
        gl_PointSize = (uSize * (0.4 + aSeed)) * (30.0 / max(dist, 1.0));
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vFade;
      void main() {
        vec2 d = gl_PointCoord - 0.5;
        float r = length(d);
        if (r > 0.5) discard;
        float a = pow(1.0 - r * 2.0, 2.4) * vFade;
        gl_FragColor = vec4(uColor * a * 1.5, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    toneMapped: false,
    fog: false,
  });
  return { points: new Points(geometry, material), geometry, material };
}

export function createChamberEnvironment(renderer: WebGLRenderer): {
  texture: Texture;
  dispose: () => void;
} {
  const envScene = new Scene();
  envScene.background = new Color(0x1a181c);
  const panel = new PlaneGeometry(14, 14);
  const strip = new PlaneGeometry(1.6, 22);
  const parts: Mesh[] = [];
  const add = (geometry: PlaneGeometry, color: number, intensity: number, place: (m: Mesh) => void) => {
    const mat = new MeshBasicMaterial({ color: new Color(color).multiplyScalar(intensity), side: DoubleSide });
    const mesh = new Mesh(geometry, mat);
    place(mesh);
    envScene.add(mesh);
    parts.push(mesh);
  };
  add(panel, CHAMPAGNE, 0.55, (m) => {
    m.position.set(-1.5, 10, 1.5);
    m.rotation.x = Math.PI / 2;
  });
  add(panel, 0xc58a4b, 0.18, (m) => {
    m.position.set(0, -8, 0);
    m.rotation.x = -Math.PI / 2;
  });
  add(panel, COOL, 0.32, (m) => {
    m.position.set(9, 1, 0);
    m.rotation.y = -Math.PI / 2;
  });
  add(panel, STONE, 0.16, (m) => {
    m.position.set(-9, 1, 0);
    m.rotation.y = Math.PI / 2;
  });
  add(strip, CHAMPAGNE, 0.85, (m) => m.position.set(1.5, 3, -8));
  add(strip, CHAMPAGNE, 0.4, (m) => {
    m.position.set(-7, 3, -4);
    m.rotation.y = 0.8;
  });
  add(strip, COOL, 0.55, (m) => {
    m.position.set(6.5, 3, 7);
    m.rotation.y = -0.6;
  });
  const pmrem = new PMREMGenerator(renderer);
  const target = pmrem.fromScene(envScene, 0.08);
  panel.dispose();
  strip.dispose();
  parts.forEach((mesh) => (mesh.material as MeshBasicMaterial).dispose());
  pmrem.dispose();
  return {
    texture: target.texture,
    dispose() {
      target.dispose();
    },
  };
}

export function createCinematicWorld(quality: WorldQuality): CinematicWorld {
  const { compact, reach, dust } = quality;
  const root = new Group();
  const near = new Group();
  const mid = new Group();
  const far = new Group();
  root.add(far, mid, near);

  const tracked: Array<{ dispose: () => void }> = [];
  const own = <T extends { dispose: () => void }>(item: T): T => {
    tracked.push(item);
    return item;
  };
  const emitters: ShaderMaterial[] = [];
  const emitterRoles: Record<string, ShaderMaterial[]> = {};
  const baseIntensity = new WeakMap<ShaderMaterial, number>();
  const lit = (role: string, material: ShaderMaterial): ShaderMaterial => {
    emitters.push(own(material));
    (emitterRoles[role] ??= []).push(material);
    baseIntensity.set(material, material.uniforms.uIntensity!.value);
    return material;
  };

  const stone = own(
    weatherStone(new MeshStandardMaterial({ color: STONE, roughness: 0.78, metalness: 0.1, envMapIntensity: 1.15 }), FLOOR_Y),
  );
  const deepStone = own(
    weatherStone(new MeshStandardMaterial({ color: DEEP_STONE, roughness: 0.88, metalness: 0.06, envMapIntensity: 0.8 }), FLOOR_Y),
  );
  const polished = own(
    weatherStone(
      new MeshStandardMaterial({ color: 0x2a2e34, roughness: 0.58, metalness: 0.06, envMapIntensity: 0.28 }),
      FLOOR_Y,
      undefined,
      22,
    ),
  );
  const FADE = { gone: 11, full: 34 };
  const nearStone = own(
    weatherStone(new MeshStandardMaterial({ color: STONE, roughness: 0.78, metalness: 0.1, envMapIntensity: 1.15 }), FLOOR_Y, FADE),
  );
  const nearDeep = own(
    weatherStone(new MeshStandardMaterial({ color: DEEP_STONE, roughness: 0.88, metalness: 0.06, envMapIntensity: 0.8 }), FLOOR_Y, FADE),
  );
  const darkGlass = own(
    new MeshStandardMaterial({
      color: 0x0d1015,
      roughness: 0.34,
      metalness: 0.12,
      envMapIntensity: 0.5,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    }),
  );
  const innerWarm = own(
    new MeshStandardMaterial({
      color: INNER_WARM,
      roughness: 0.72,
      metalness: 0.03,
      envMapIntensity: 0.3,
      emissive: new Color(0xb88950),
      emissiveIntensity: 0.72,
    }),
  );
  const innerGlow = own(
    new MeshBasicMaterial({
      color: new Color(0xd2b07a).multiplyScalar(0.88),
      toneMapped: true,
    }),
  );

  const block = own(new RoundedBoxGeometry(1, 1, 1, 1, 0.012));
  const slab = own(new RoundedBoxGeometry(1, 1, 1, 1, 0.03));
  const shard = own(new RoundedBoxGeometry(1, 1, 1, 1, 0.02));
  const sheet = own(new PlaneGeometry(1, 1));
  const rib = own(new TorusGeometry(1, 0.07, 5, compact ? 22 : 44, Math.PI));

  const place = (
    parent: Group,
    geometry: BufferGeometry,
    material: Material,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    ry = 0,
    rz = 0,
  ): Mesh => {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.rotation.y = ry;
    mesh.rotation.z = rz;
    parent.add(mesh);
    return mesh;
  };

  const sky = skyDome();
  own({ dispose: () => sky.geometry.dispose() });
  own(sky.material);
  far.add(sky.mesh);

  const edgeLight = lit('clerestory', softEmitter(CHAMPAGNE, 0.28, 3.8));
  const floorLight = lit('floorline', softEmitter(CHAMPAGNE, 0.06, 3.6));
  lit('seam', softEmitter(CHAMPAGNE, 0.12, 2.6));
  const shaftWarm = lit('shaft', shaftMaterial(CHAMPAGNE, 0.12));
  const shaftCool = lit('shaft', shaftMaterial(COOL, 0.14));
  const poolWarm = lit('pool', poolMaterial(CHAMPAGNE, 0.07));
  const poolCool = lit('pool', poolMaterial(COOL, 0.04));
  const windowMat = lit('window', softEmitter(0xc4a06a, 0.28, 1.8));

  const floor = place(far, sheet, polished, 0, FLOOR_Y, -reach * 0.45, 320, reach * 1.6, 1);
  floor.rotation.x = -Math.PI / 2;
  for (const side of [-1, 1]) {
    const line = place(far, sheet, floorLight, side * 24, FLOOR_Y + 0.18, -reach * 0.45, 2.2, reach * 1.5, 1);
    line.rotation.x = -Math.PI / 2;
    line.renderOrder = 2;
    place(far, block, stone, side * (CORRIDOR + 16), FLOOR_Y + 4, -reach * 0.45, 34, 8, reach * 1.6);
    place(far, block, deepStone, side * (CORRIDOR + 7.2), FLOOR_Y + 3.4, -reach * 0.45, 4.2, 3.2, reach * 1.6);
  }

  const shafts: Mesh[] = [];
  const bays: Vector3[] = [];
  const lamps: PointLight[] = [];

  type BayKind = 'portal' | 'window' | 'chapel' | 'crossing';
  const hall: Array<{ z: number; span: number; pier: number; depth: number; spring: number; kind: BayKind }> = compact
    ? [
        { z: 16, span: 40, pier: 22, depth: 20, spring: 8, kind: 'portal' },
        { z: -58, span: 48, pier: 18, depth: 16, spring: 14, kind: 'window' },
        { z: -148, span: 56, pier: 20, depth: 18, spring: 22, kind: 'crossing' },
      ]
    : [
        { z: 20, span: 38, pier: 24, depth: 22, spring: 6, kind: 'portal' },
        { z: -52, span: 46, pier: 18, depth: 16, spring: 10, kind: 'window' },
        { z: -132, span: 34, pier: 30, depth: 26, spring: 4, kind: 'chapel' },
        { z: -214, span: 60, pier: 20, depth: 18, spring: 18, kind: 'crossing' },
        { z: -300, span: 42, pier: 26, depth: 20, spring: 8, kind: 'window' },
      ];

  hall.forEach((bay, i) => {
    const open = bay.span;
    const pierWidth = bay.pier;
    const depth = bay.depth;
    const spring = SPRING_Y + bay.spring;
    const shaftLen = spring - FLOOR_Y;
    const tall = bay.kind === 'crossing' ? 1.35 : bay.kind === 'chapel' ? 0.88 : 1;

    for (const s of [-1, 1] as const) {
      const x = s * (open + pierWidth * 0.5);
      place(mid, block, deepStone, x, FLOOR_Y + 8, bay.z, pierWidth * 1.12, 10, depth * 1.16);
      place(mid, block, stone, x, FLOOR_Y + shaftLen * 0.5 * tall + 6, bay.z, pierWidth, shaftLen * tall, depth);
      place(mid, block, deepStone, x, spring * tall + 2, bay.z, pierWidth * 1.18, 7, depth * 1.1);
      if (bay.kind === 'chapel') {
        place(mid, block, deepStone, s * (open + 28), FLOOR_Y + 38, bay.z - 18, 22, 76, 36);
      } else {
        place(mid, block, deepStone, s * (open + 18), FLOOR_Y + 52 * tall, bay.z - 22, 14, 96 * tall, 28);
      }
      place(mid, block, deepStone, s * (open + 8), FLOOR_Y + 28, bay.z - 14, 10, 56, 8);
      bays.push(new Vector3(s * (open - 14), FLOOR_Y + 46, bay.z - 16));
    }

    const vaultR = open + pierWidth * 0.12;
    const arc = new Mesh(rib, i % 2 === 0 ? stone : deepStone);
    arc.position.set(0, spring, bay.z);
    arc.scale.set(vaultR, vaultR * (bay.kind === 'crossing' ? 1.12 : 0.92), bay.kind === 'crossing' ? 48 : 28);
    mid.add(arc);

    if (bay.kind === 'window' || bay.kind === 'crossing') {
      const glow = place(mid, sheet, edgeLight, 0, LINTEL_Y + (bay.kind === 'crossing' ? 18 : 8), bay.z - 8, open * 0.72, bay.kind === 'crossing' ? 8 : 5, 1);
      glow.renderOrder = 1;
      for (const s of [-1, 1] as const) {
        const win = place(mid, sheet, windowMat, s * (open + 2), 8 + (i % 2) * 6, bay.z - 6, 1.6, bay.kind === 'crossing' ? 20 : 14, 1, s * Math.PI * 0.5);
        win.renderOrder = 1;
      }
    }

    if (i === 1 || bay.kind === 'crossing') {
      const cool = bay.kind === 'window';
      const top = spring + vaultR * 0.7;
      const bx = (i % 2 === 0 ? -1 : 1) * (open * 0.28);
      const shaft = place(mid, sheet, cool ? shaftCool : shaftWarm, bx, (top + FLOOR_Y) * 0.5, bay.z - 12, 12, top - FLOOR_Y, 1);
      shaft.renderOrder = 3;
      shafts.push(shaft);
      if (bay.kind === 'crossing') {
        const pool = place(far, sheet, cool ? poolCool : poolWarm, bx, FLOOR_Y + 0.35, bay.z - 12, 28, 28, 1);
        pool.rotation.x = -Math.PI / 2;
        pool.renderOrder = 2;
      }
    }

    if (bay.kind === 'chapel') {
      place(mid, slab, darkGlass, (i % 2 === 0 ? -1 : 1) * (open - 8), 6, bay.z - 20, 1.8, 42, 18, 0.12);
    }
  });

  const wallZ = compact
    ? [
        [8, -28],
        [-48, -88],
        [-108, -168],
      ]
    : [
        [12, -24],
        [-72, -108],
        [-148, -178],
        [-228, -258],
      ];
  for (const [a, b] of wallZ) {
    const midZ = (a + b) * 0.5;
    const len = Math.abs(b - a);
    place(mid, block, deepStone, -(CORRIDOR + 2), 8, midZ, 8, 72, len);
    place(mid, block, deepStone, CORRIDOR + 2, 6, midZ, 8, 68, len);
  }

  const galleries = compact
    ? [
        { x: 0, y: 12, z: -72, w: 22, h: 38, depth: 18, into: 1 as const, mullions: 3 },
        { x: -2, y: 14, z: -150, w: 20, h: 36, depth: 18, into: -1 as const, mullions: 3 },
      ]
    : [
        { x: -8, y: 10, z: -96, w: 30, h: 34, depth: 8, into: 1 as const, mullions: 5, bar: 1.5, ry: -0.64 },
        { x: -5, y: 14, z: -202, w: 30, h: 44, depth: 22, into: -1 as const, mullions: 4 },
        { x: 0, y: 16, z: -300, w: 24, h: 42, depth: 20, into: -1 as const, mullions: 3 },
      ];
  for (const gallery of galleries) {
    framedGallery(mid, place, { block, slab }, { stone, deep: deepStone, inner: innerWarm, glow: innerGlow }, gallery);
  }

  place(mid, block, deepStone, 0, 58, -reach * 0.5, CORRIDOR * 2.1, 6, reach * 1.05);
  for (const z of compact ? [-40, -120] : [-40, -120, -200, -270]) {
    const vault = new Mesh(rib, stone);
    vault.position.set(0, 38, z);
    vault.scale.set(CORRIDOR + 6, 22, 18);
    mid.add(vault);
    place(mid, block, stone, -(CORRIDOR - 6), FLOOR_Y + 6, z, 10, 12, 10);
    place(mid, block, stone, CORRIDOR - 6, FLOOR_Y + 6, z, 10, 12, 10);
    place(mid, block, deepStone, -(CORRIDOR - 6), 42, z, 12, 8, 12);
    place(mid, block, deepStone, CORRIDOR - 6, 42, z, 12, 8, 12);
  }

  place(near, block, nearDeep, -36, -8, 6, 18, 52, 14, 0.18);
  place(near, slab, nearStone, 40, -4, -10, 16, 64, 12, -0.22);
  place(near, block, nearDeep, 28, -18, -28, 12, 28, 10, 0.1);

  const farMasses = compact ? 4 : 7;
  for (let i = 0; i < farMasses; i += 1) {
    const z = 8 - i * (reach / farMasses) - (i % 2) * 18;
    const h = 120 + (i % 3) * 55 + (i % 2) * 30;
    const left = -92 - (i % 3) * 18;
    const right = 96 + (i % 4) * 14;
    place(far, block, deepStone, left, h * 0.42 + FLOOR_Y, z, 46, h, 32);
    place(far, block, deepStone, right, h * 0.38 + FLOOR_Y, z + 20, 40, h * 0.86, 36);
  }

  const driftStone = own(
    weatherStone(new MeshStandardMaterial({ color: 0x15171b, roughness: 0.9, metalness: 0.04, envMapIntensity: 0.3 }), FLOOR_Y),
  );
  const fragments: Mesh[] = [];
  const fragCount = compact ? 2 : 5;
  for (let i = 0; i < fragCount; i += 1) {
    const z = -80 - (i / fragCount) * reach * 0.5;
    const x = Math.sign(Math.sin(i * 2.3 + 0.4)) * (52 + Math.abs(Math.sin(i * 1.7)) * 10);
    const y = 18 + Math.cos(i * 1.1) * 16;
    const s = 6 + Math.abs(Math.sin(i * 2.2)) * 6;
    fragments.push(place(mid, shard, i % 3 === 0 ? darkGlass : driftStone, x, y, z, s, s * 2.1, s * 0.7, i * 0.5, i * 0.25));
  }

  const endZ = -reach - 90;
  const OPEN_W = 36;
  const archSpring = FLOOR_Y + 78;
  const WALL_W = 200;
  const archFace = own(new RingGeometry(OPEN_W, 360, compact ? 48 : 128, 1, 0, Math.PI));
  const archWall = new Mesh(archFace, deepStone);
  archWall.position.set(0, archSpring, endZ);
  far.add(archWall);
  for (const s of [-1, 1]) {
    place(far, block, deepStone, s * (OPEN_W + WALL_W) * 0.5, (FLOOR_Y + archSpring) * 0.5, endZ, WALL_W - OPEN_W, archSpring - FLOOR_Y, 36);
  }
  const archRing = new Mesh(rib, stone);
  archRing.position.set(0, archSpring, endZ + 12);
  archRing.scale.set(OPEN_W + 2.2, OPEN_W + 2.2, 14);
  far.add(archRing);

  const beaconMat = own(poolMaterial(CHAMPAGNE, 1.15));
  beaconMat.uniforms.uHaze!.value = 0;
  baseIntensity.set(beaconMat, 1.15);
  (emitterRoles.beacon ??= []).push(beaconMat);
  const beacon = place(far, sheet, beaconMat, 0, archSpring, endZ - 28, 1, 1, 1);

  const dustPack = dustField(dust, reach);
  own({ dispose: () => dustPack.geometry.dispose() });
  own(dustPack.material);
  root.add(dustPack.points);

  return {
    root,
    near,
    mid,
    far,
    emitterRoles,
    lamps,
    floor,
    sky: sky.mesh,
    beacon,
    bayOffset: CORRIDOR + 6,
    corridor: CORRIDOR,
    setGlow(value) {
      sky.material.uniforms.uGlowGain!.value = 0.1 + value * 0.72;
      beaconMat.uniforms.uIntensity!.value = 0.08 + value * 0.45;
    },
    setRoleGain(role, value) {
      for (const material of emitterRoles[role] ?? []) {
        const base = baseIntensity.get(material) ?? 1;
        material.uniforms.uIntensity!.value = base * value;
      }
    },
    setHaze(density) {
      for (const material of emitters) material.uniforms.uHaze!.value = density;
    },
    update(time, eye) {
      dustPack.material.uniforms.uTime.value = time;
      for (let i = 0; i < fragments.length; i += 1) {
        const frag = fragments[i];
        if (!frag) continue;
        frag.rotation.y += 0.0004 * (1 + (i % 3));
        frag.rotation.x = Math.sin(time * 0.05 + i) * 0.14;
      }
      for (const shaft of shafts) {
        shaft.rotation.y = Math.atan2(eye.x - shaft.position.x, eye.z - shaft.position.z);
      }
      if (bays.length) {
        const pairs = bays.length / 2;
        const step = bays.length > 2 ? Math.abs(bays[2]!.z - bays[0]!.z) : 1;
        const centre = Math.round((bays[0]!.z - eye.z) / Math.max(step, 1e-3));
        for (let i = 0; i < lamps.length; i += 1) {
          const pair = Math.min(pairs - 1, Math.max(0, centre + (i < 2 ? 0 : 1)));
          const bay = bays[pair * 2 + (i % 2)];
          if (bay) lamps[i]!.position.copy(bay);
        }
      }
      dustPack.points.position.z = Math.round(eye.z / 60) * 60;
      sky.mesh.position.z = eye.z;
    },
    dispose() {
      tracked.forEach((item) => item.dispose());
    },
  };
}

export const WORLD_COLORS = { CHARCOAL, STONE, CHAMPAGNE, COOL, HAZE };
