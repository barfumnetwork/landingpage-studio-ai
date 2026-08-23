import {
  AdditiveBlending,
  Color,
  FrontSide,
  MeshPhysicalMaterial,
  ShaderMaterial,
  Vector3,
  type CubeTexture,
  type Texture,
} from 'three';

/**
 * Dark smoked crystal for the approved Phoenix, in two layers.
 *
 * The body is transmissive: the hall is refracted through it in screen space
 * and attenuated by Beer-Lambert. Darkness lives in `attenuationColor` over
 * `attenuationDistance`, not in `color`. Painting the body near-black kills
 * transmission and the bird renders as a silhouette.
 *
 * The additive pass adds only what physics will not volunteer: a champagne
 * Fresnel edge, a little dispersion, and broad speculars. Champagne enters
 * through light, never as an outline.
 */

export interface CrystalLook {
  rim?: number;
  attenuation?: number;
  sheen?: number;
  ior?: number;
  dispersion?: number;
  attenuationDistance?: number;
  rimGain?: number;
  specGain?: number;
  thickness?: number;
  roughness?: number;
  envIntensity?: number;
}

const vertexShader = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vLocal;

void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vLocal = position;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const edgeFragment = /* glsl */ `
uniform samplerCube uEnv;
uniform vec3 uRim;
uniform vec3 uSheen;
uniform vec3 uKey;
uniform vec3 uFill;
uniform float uIor;
uniform float uDispersion;
uniform float uRimGain;
uniform float uSpecGain;
uniform float uTime;
uniform float uMatte;
uniform vec3 uFogColor;
uniform float uFogDensity;

varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vLocal;

float hash(vec3 p) {
  return fract(sin(dot(p, vec3(17.13, 31.71, 11.37))) * 43758.5453);
}

float specular(vec3 n, vec3 v, vec3 l, float power) {
  vec3 h = normalize(v + l);
  return pow(max(dot(n, h), 0.0), power);
}

void main() {
  vec3 n = normalize(vNormalW);
  vec3 v = normalize(cameraPosition - vWorld);
  if (dot(n, v) < 0.0) n = -n;

  float ndv = clamp(dot(n, v), 0.0, 1.0);
  float fres = pow(1.0 - ndv, 4.2);
  float grazing = pow(1.0 - ndv, 1.8);

  vec3 split;
  split.r = textureCube(uEnv, refract(-v, n, 1.0 / (uIor - uDispersion))).r;
  split.g = textureCube(uEnv, refract(-v, n, 1.0 / uIor)).g;
  split.b = textureCube(uEnv, refract(-v, n, 1.0 / (uIor + uDispersion))).b;

  vec3 glow = uRim * pow(fres, 2.1) * 0.16 * uRimGain;
  glow += split * grazing * 0.22;
  glow += uSheen * pow(grazing, 3.6) * 0.05;

  float sKey = specular(n, v, uKey, 42.0) * 0.03;
  float sFill = specular(n, v, uFill, 22.0);
  glow += uRim * sKey * uSpecGain;
  glow += uSheen * sFill * 0.03 * uSpecGain;

  if (uFogDensity > 0.0) {
    float dist = length(cameraPosition - vWorld);
    float f = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
    glow = mix(glow, uFogColor * 0.2, clamp(f, 0.0, 1.0));
  }

  glow *= 1.0 - uMatte;
  gl_FragColor = vec4(glow, 1.0);
}
`;

export interface CrystalMaterials {
  body: MeshPhysicalMaterial;
  edge: ShaderMaterial;
  setEnv: (texture: CubeTexture | Texture | null) => void;
  setFog: (color: Color, density: number) => void;
  setMatte: (on: boolean) => void;
  setLook: (envIntensity: number, rimGain: number, specGain: number) => void;
  update: (time: number) => void;
  dispose: () => void;
}

export function createCrystalMaterials(look: CrystalLook = {}): CrystalMaterials {
  const rim = look.rim ?? 0xe6cfa5;

  const body = new MeshPhysicalMaterial({
    color: 0xf4f6f8,
    metalness: 0,
    roughness: look.roughness ?? 0.1,
    transmission: 1,
    thickness: look.thickness ?? 0.28,
    ior: look.ior ?? 1.5,
    attenuationColor: new Color(look.attenuation ?? 0x2a333c),
    attenuationDistance: look.attenuationDistance ?? 6.5,
    specularColor: new Color(0xead9b8),
    specularIntensity: 0.06,
    clearcoat: 0.02,
    clearcoatRoughness: 0.62,
    envMapIntensity: look.envIntensity ?? 0.7,
    side: FrontSide,
    transparent: true,
    depthWrite: true,
  });

  const uniforms = {
    uEnv: { value: null as CubeTexture | Texture | null },
    uRim: { value: new Color(rim) },
    uSheen: { value: new Color(look.sheen ?? 0x8299a0) },
    uKey: { value: new Vector3(-0.42, 0.78, 0.46).normalize() },
    uFill: { value: new Vector3(0.66, 0.2, -0.72).normalize() },
    uIor: { value: look.ior ?? 1.5 },
    uDispersion: { value: look.dispersion ?? 0.012 },
    uRimGain: { value: look.rimGain ?? 0.28 },
    uSpecGain: { value: look.specGain ?? 0.08 },
    uTime: { value: 0 },
    uMatte: { value: 0 },
    uFogColor: { value: new Color(0x2a2c34) },
    uFogDensity: { value: 0 },
  };

  const edge = new ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader: edgeFragment,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: FrontSide,
  });

  return {
    body,
    edge,
    setEnv(texture) {
      uniforms.uEnv.value = texture;
      body.envMap = (texture as Texture) ?? null;
      body.needsUpdate = true;
    },
    setFog(color, density) {
      uniforms.uFogColor.value.copy(color);
      uniforms.uFogDensity.value = density;
    },
    setMatte(on) {
      uniforms.uMatte.value = on ? 1 : 0;
      body.transmission = on ? 0 : 1;
      body.color.setHex(on ? 0xf4f4f4 : 0xf4f6f8);
      body.roughness = on ? 1 : (look.roughness ?? 0.1);
      body.clearcoat = on ? 0 : 0.02;
      body.transparent = !on;
      body.needsUpdate = true;
    },
    setLook(envIntensity, rimGain, specGain) {
      body.envMapIntensity = envIntensity;
      uniforms.uRimGain.value = rimGain;
      uniforms.uSpecGain.value = specGain;
    },
    update(time) {
      uniforms.uTime.value = time;
    },
    dispose() {
      body.dispose();
      edge.dispose();
    },
  };
}
