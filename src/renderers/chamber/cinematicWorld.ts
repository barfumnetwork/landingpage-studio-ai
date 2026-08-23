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
import { sampleFlight } from './cinematicCamera';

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
  setHaze: (density: number) => void;
  update: (time: number, eye: Vector3) => void;
  dispose: () => void;
}

const CHARCOAL = 0x100e0c;
const STONE = 0x3b3e45;
const DEEP_STONE = 0x22252b;
const CHAMPAGNE = 0xe6cfa5;
const COOL = 0x8299a0;
const HAZE = 0x5c6673;

const GATE_SPACING = 58;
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

function skyDome(): { mesh: Mesh; geometry: BufferGeometry; material: ShaderMaterial } {
  const geometry = new SphereGeometry(560, 32, 20);
  const material = new ShaderMaterial({
    uniforms: {
      uTop: { value: new Color(0x1a1f28) },
      uHorizon: { value: new Color(HAZE) },
      uGlow: { value: new Color(0xd8bb88) },
      uGlowGain: { value: 0.3 },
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
  add(panel, CHAMPAGNE, 1.35, (m) => {
    m.position.set(-1.5, 9, 1.5);
    m.rotation.x = Math.PI / 2;
  });
  add(panel, 0xc58a4b, 0.42, (m) => {
    m.position.set(0, -8, 0);
    m.rotation.x = -Math.PI / 2;
  });
  add(panel, COOL, 0.5, (m) => {
    m.position.set(9, 1, 0);
    m.rotation.y = -Math.PI / 2;
  });
  add(panel, STONE, 0.22, (m) => {
    m.position.set(-9, 1, 0);
    m.rotation.y = Math.PI / 2;
  });
  add(strip, CHAMPAGNE, 2.4, (m) => m.position.set(1.5, 2, -8));
  add(strip, CHAMPAGNE, 1.1, (m) => {
    m.position.set(-7, 2, -4);
    m.rotation.y = 0.8;
  });
  add(strip, COOL, 0.9, (m) => {
    m.position.set(6.5, 2, 7);
    m.rotation.y = -0.6;
  });
  const pmrem = new PMREMGenerator(renderer);
  const target = pmrem.fromScene(envScene, 0.035);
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
  const lit = (role: string, material: ShaderMaterial): ShaderMaterial => {
    emitters.push(own(material));
    (emitterRoles[role] ??= []).push(material);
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
      new MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.52, metalness: 0.08, envMapIntensity: 0.35 }),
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

  const edgeLight = lit('clerestory', softEmitter(CHAMPAGNE, 0.85, 4.2));
  const floorLight = lit('floorline', softEmitter(CHAMPAGNE, 0.3, 3.0));
  const seamWarm = lit('seam', softEmitter(CHAMPAGNE, 0.52, 2.4));
  const seamCool = lit('seam', softEmitter(COOL, 0.4, 2.4));
  const shaftWarm = lit('shaft', shaftMaterial(CHAMPAGNE, 0.42));
  const shaftCool = lit('shaft', shaftMaterial(COOL, 0.3));
  const poolWarm = lit('pool', poolMaterial(CHAMPAGNE, 0.26));
  const poolCool = lit('pool', poolMaterial(COOL, 0.18));

  const floor = place(far, sheet, polished, 0, FLOOR_Y, -reach * 0.45, 320, reach * 1.6, 1);
  floor.rotation.x = -Math.PI / 2;
  for (const side of [-1, 1]) {
    const line = place(far, sheet, floorLight, side * 26, FLOOR_Y + 0.2, -reach * 0.45, 4.5, reach * 1.5, 1);
    line.rotation.x = -Math.PI / 2;
    line.renderOrder = 2;
    place(far, block, stone, side * (CORRIDOR + 13), FLOOR_Y + 3, -reach * 0.45, 30, 6, reach * 1.6);
    place(far, block, deepStone, side * (CORRIDOR + 6.6), FLOOR_Y + 5.2, -reach * 0.45, 3.2, 2.4, reach * 1.6);
  }

  const shafts: Mesh[] = [];
  const bays: Vector3[] = [];
  const lamps: PointLight[] = [];
  for (let i = 0; i < (compact ? 2 : 4); i += 1) {
    const lamp = new PointLight(i % 2 === 1 ? COOL : CHAMPAGNE, 4600, 320, 2);
    lamp.castShadow = false;
    lamps.push(lamp);
    root.add(lamp);
  }

  const gates = Math.max(4, Math.round(reach / GATE_SPACING) + 2);
  for (let i = 0; i < gates; i += 1) {
    const z = 30 - i * GATE_SPACING;
    const wobble = Math.sin(i * 1.9);
    const open = CORRIDOR + wobble * 3;
    const pierWidth = 16 + Math.abs(Math.cos(i * 0.8)) * 8;
    const depth = 17 + (i % 3) * 4;
    const spring = SPRING_Y + wobble * 3;
    const shaftLen = spring - FLOOR_Y;

    for (const s of [-1, 1]) {
      const x = s * (open + pierWidth * 0.5);
      place(mid, block, deepStone, x, FLOOR_Y + 7, z, pierWidth * 1.09, 8, depth * 1.09);
      place(mid, block, stone, x, FLOOR_Y + shaftLen * 0.5 + 4, z, pierWidth, shaftLen, depth);
      place(mid, block, deepStone, x, spring - 0.5, z, pierWidth * 1.14, 5, depth * 1.12);
      for (let f = 0; f < 4; f += 1) {
        place(mid, block, deepStone, s * (open - 0.7), FLOOR_Y + shaftLen * 0.5 + 4, z - depth * 0.36 + f * depth * 0.24, 2.0, shaftLen - 12, 2.0);
      }
      const bayZ = z - GATE_SPACING * 0.5;
      const bayLen = GATE_SPACING - depth;
      place(mid, block, deepStone, s * (open + 14), FLOOR_Y + 46, z - GATE_SPACING * 0.5, 12, 108, bayLen);
      const slot = place(mid, sheet, i % 3 === 1 ? seamCool : seamWarm, s * (open + 7.6), FLOOR_Y + 30, bayZ, bayLen * 0.5, 58, 1, s * Math.PI * 0.5);
      slot.renderOrder = 2;
      bays.push(new Vector3(s * (open - 16), FLOOR_Y + 48, bayZ));
    }

    const vaultR = open + pierWidth * 0.16;
    const arches = compact ? 3 : 8;
    for (let a = 0; a < arches; a += 1) {
      const arc = new Mesh(rib, a % 3 === 1 ? deepStone : stone);
      arc.position.set(0, spring, z + depth * 0.5 - (a / Math.max(arches - 1, 1)) * (GATE_SPACING - 8));
      const heavy = a % 4 === 0;
      arc.scale.set(vaultR, vaultR * 0.94, heavy ? 62 : 34);
      mid.add(arc);
    }

    if (i % 2 === 0) {
      const glow = place(mid, sheet, edgeLight, 0, LINTEL_Y + 14, z - depth, open * 1.5, 13.0, 1);
      glow.renderOrder = 2;
    }

    const crown = place(mid, sheet, i % 3 === 1 ? seamCool : seamWarm, 0, spring + (open + pierWidth * 0.16) * 0.9, z - GATE_SPACING * 0.5, open * 0.34, GATE_SPACING - depth, 1);
    crown.rotation.x = Math.PI / 2;
    crown.renderOrder = 2;

    const zs = z - GATE_SPACING * 0.5;
    const bx = (i % 4 === 1 ? -1 : 1) * (open - 17 - (i % 3) * 5);
    const bw = 15 + (i % 3) * 6;
    const cool = i % 5 === 2;
    const top = spring + (open + pierWidth * 0.16) * 0.9;
    const shaft = place(mid, sheet, cool ? shaftCool : shaftWarm, bx, (top + FLOOR_Y) * 0.5, zs, bw, top - FLOOR_Y, 1);
    shaft.renderOrder = 3;
    shafts.push(shaft);
    const pool = place(far, sheet, cool ? poolCool : poolWarm, bx, FLOOR_Y + 0.4, zs, bw * 2.4, bw * 2.4, 1);
    pool.rotation.x = -Math.PI / 2;
    pool.renderOrder = 2;

    if (i % 3 === 0) {
      place(mid, slab, darkGlass, (i % 6 === 0 ? -1 : 1) * (open - 11), 4 + wobble * 12, z - 26, 2.0, 56, 15, 0.2 * wobble);
    }
  }

  const path = new Vector3();
  const steps = compact ? 6 : 26;
  for (let k = 0; k <= steps; k += 1) {
    const t = k / steps;
    sampleFlight(t, path);
    if (path.z < -reach) continue;
    const s = k % 2 === 0 ? 1 : -1;
    if (k % 3 === 0) {
      const arc = new Mesh(rib, nearDeep);
      arc.position.set(Math.sin(k * 1.3) * 5, path.y - 26 - (k % 3) * 5, path.z - 7);
      const r = 34 + (k % 4) * 6;
      arc.scale.set(r, r * 1.05, 22);
      arc.rotation.z = Math.sin(k * 0.9) * 0.12;
      near.add(arc);
    }
    if (k % 3 === 1) {
      const x = s * (38 + (k % 4) * 4);
      place(near, block, nearStone, x, path.y - 6, path.z - 14, 13, 96, 11, s * 0.22);
      place(near, slab, nearDeep, x - s * 6, path.y - 6, path.z - 14, 3.2, 88, 7, s * 0.22);
    }
  }

  const walls = compact ? 5 : Math.round(gates * 1.6);
  for (let i = 0; i < walls; i += 1) {
    const z = 20 - i * (reach / walls);
    const h = 150 + Math.abs(Math.sin(i * 2.1)) * 90;
    place(far, block, deepStone, -78 - (i % 3) * 14, h * 0.5 + FLOOR_Y, z, 40, h, 40);
    place(far, block, deepStone, 80 + (i % 4) * 12, h * 0.45 + FLOOR_Y, z + 26, 36, h * 0.9, 38);
  }

  const driftStone = own(
    weatherStone(new MeshStandardMaterial({ color: 0x15171b, roughness: 0.9, metalness: 0.04, envMapIntensity: 0.3 }), FLOOR_Y),
  );
  const fragments: Mesh[] = [];
  const fragCount = compact ? 3 : 8;
  for (let i = 0; i < fragCount; i += 1) {
    const z = -60 - (i / fragCount) * reach * 0.62;
    const x = Math.sign(Math.sin(i * 2.3)) * (46 + Math.abs(Math.sin(i * 2.3)) * 14);
    const y = Math.cos(i * 1.7) * 26 + 34;
    const s = 7 + Math.abs(Math.sin(i * 3.1)) * 9;
    fragments.push(place(mid, shard, i % 4 === 0 ? darkGlass : driftStone, x, y, z, s, s * 2.6, s * 0.8, i * 0.7, i * 0.4));
  }

  const endZ = -reach - 110;
  const OPEN_W = 34;
  const archSpring = FLOOR_Y + 74;
  const WALL_W = 190;
  const archFace = own(new RingGeometry(OPEN_W, 340, compact ? 48 : 128, 1, 0, Math.PI));
  const archWall = new Mesh(archFace, deepStone);
  archWall.position.set(0, archSpring, endZ);
  far.add(archWall);
  for (const s of [-1, 1]) {
    place(far, block, deepStone, s * (OPEN_W + WALL_W) * 0.5, (FLOOR_Y + archSpring) * 0.5, endZ, WALL_W - OPEN_W, archSpring - FLOOR_Y, 30);
  }
  const archRing = new Mesh(rib, stone);
  archRing.position.set(0, archSpring, endZ + 14);
  archRing.scale.set(OPEN_W + 2.4, OPEN_W + 2.4, 11);
  far.add(archRing);

  const beaconMat = own(poolMaterial(CHAMPAGNE, 2.2));
  beaconMat.uniforms.uHaze!.value = 0;
  (emitterRoles.beacon ??= []).push(beaconMat);
  const beacon = place(far, sheet, beaconMat, 0, archSpring, endZ - 40, 1, 1, 1);
  const haloMat = own(poolMaterial(CHAMPAGNE, 0.34));
  haloMat.uniforms.uHaze!.value = 0;
  (emitterRoles.beacon ??= []).push(haloMat);
  const halo = place(far, sheet, haloMat, 0, archSpring, endZ - 96, 96, 96, 1);
  halo.renderOrder = 1;

  const windowMat = lit('window', softEmitter(0xd8b483, 0.7, 1.6));
  for (let i = 0; i < (compact ? 4 : 16); i += 1) {
    const z = -20 - i * (reach / (compact ? 4 : 16));
    const side = i % 2 === 0 ? -1 : 1;
    place(far, sheet, windowMat, side * 62, 8 + (i % 5) * 26, z, 4.5, 15, 1, side * Math.PI * 0.5);
  }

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
      sky.material.uniforms.uGlowGain!.value = 0.14 + value * 0.92;
      beaconMat.uniforms.uIntensity!.value = 0.26 + value * 2.1;
      haloMat.uniforms.uIntensity!.value = 0.05 + value * 0.34;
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
