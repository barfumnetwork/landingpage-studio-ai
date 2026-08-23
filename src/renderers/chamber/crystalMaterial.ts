import { AdditiveBlending, Color, FrontSide, ShaderMaterial, Vector2, Vector3, type CubeTexture, type Texture } from 'three';

/**
 * Dark smoked crystal for the approved Phoenix.
 *
 * Thin wing / feather sheets sample the live hall (screen pre-pass) with a
 * bent UV so an opening behind a wing is visibly transmitted and refracted.
 * Body mass stays charcoal. Champagne lives only in the Fresnel.
 *
 * Cube-map refraction is the fallback when the hall pre-pass is not ready
 * (lab GPUs that skip Three's MeshPhysical transmission).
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

const bodyFragment = /* glsl */ `
uniform samplerCube uEnv;
uniform sampler2D uScene;
uniform vec2 uRes;
uniform float uHasScene;
uniform vec3 uRim;
uniform vec3 uSheen;
uniform vec3 uAbsorb;
uniform vec3 uKey;
uniform vec3 uFill;
uniform float uIor;
uniform float uDispersion;
uniform float uRimGain;
uniform float uSpecGain;
uniform float uEnvGain;
uniform float uThickness;
uniform float uAtten;
uniform float uMatte;
uniform vec3 uFogColor;
uniform float uFogDensity;

varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vLocal;

float specular(vec3 n, vec3 v, vec3 l, float power) {
  vec3 h = normalize(v + l);
  return pow(max(dot(n, h), 0.0), power);
}

void main() {
  vec3 n = normalize(vNormalW);
  vec3 v = normalize(cameraPosition - vWorld);
  if (dot(n, v) < 0.0) n = -n;

  float ndv = clamp(dot(n, v), 0.0, 1.0);
  float fres = pow(1.0 - ndv, 3.6);
  float grazing = pow(1.0 - ndv, 1.6);
  float facing = ndv;

  vec3 cubeRefr;
  cubeRefr.r = textureCube(uEnv, normalize(refract(-v, n, 1.0 / (uIor - uDispersion)))).r;
  cubeRefr.g = textureCube(uEnv, normalize(refract(-v, n, 1.0 / uIor))).g;
  cubeRefr.b = textureCube(uEnv, normalize(refract(-v, n, 1.0 / (uIor + uDispersion)))).b;
  vec3 refl = textureCube(uEnv, reflect(-v, n)).rgb;

  vec2 uv = gl_FragCoord.xy / max(uRes, vec2(1.0));
  float bend = (0.016 + grazing * 0.028) * (1.15 + (1.0 - facing) * 0.4);
  vec2 offset = n.xy * bend;
  vec3 screen;
  screen.r = texture2D(uScene, clamp(uv + offset * 1.06, 0.0, 1.0)).r;
  screen.g = texture2D(uScene, clamp(uv + offset, 0.0, 1.0)).g;
  screen.b = texture2D(uScene, clamp(uv + offset * 0.95, 0.0, 1.0)).b;
  vec3 split = mix(cubeRefr, screen, uHasScene);

  float core = exp(-12.0 * (vLocal.x * vLocal.x + vLocal.z * vLocal.z * 0.35));
  float wing = smoothstep(0.16, 0.5, abs(vLocal.x));
  float sheet = max(wing, pow(1.0 - core, 1.4));
  float path = mix(uThickness * 0.04, uThickness * 3.4, core * facing);
  vec3 beer = exp(-uAbsorb * (path * uAtten * 3.6));
  float luma = dot(split, vec3(0.3, 0.5, 0.2));
  float window = smoothstep(0.22, 0.62, luma);
  vec3 smoked = split * beer * vec3(0.2, 0.22, 0.26);
  vec3 transmit = mix(smoked, split * beer * vec3(0.38, 0.34, 0.28), window);
  vec3 interior = uAbsorb * (0.035 + core * facing * 0.16);

  float glass = mix(0.38, 0.05, core * facing);
  glass = mix(glass, 0.46, sheet * (0.4 + grazing * 0.45));
  glass = mix(glass, min(glass + 0.16, 0.52), window * sheet);
  vec3 color = mix(interior, transmit * uEnvGain, clamp(glass, 0.04, 0.55));
  color += refl * fres * 0.01 * uEnvGain;
  color += uRim * pow(fres, 3.0) * 0.055 * uRimGain;
  color += uSheen * pow(grazing, 3.8) * 0.016;

  if (uFogDensity > 0.0) {
    float dist = length(cameraPosition - vWorld);
    float f = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
    color = mix(color, uFogColor * 0.55, clamp(f, 0.0, 0.55));
  }

  if (uMatte > 0.5) {
    color = vec3(0.96);
  }

  gl_FragColor = vec4(color, 1.0);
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
uniform float uMatte;
uniform vec3 uFogColor;
uniform float uFogDensity;

varying vec3 vWorld;
varying vec3 vNormalW;

void main() {
  vec3 n = normalize(vNormalW);
  vec3 v = normalize(cameraPosition - vWorld);
  if (dot(n, v) < 0.0) n = -n;
  float ndv = clamp(dot(n, v), 0.0, 1.0);
  float fres = pow(1.0 - ndv, 4.4);
  vec3 split;
  split.r = textureCube(uEnv, refract(-v, n, 1.0 / (uIor - uDispersion))).r;
  split.g = textureCube(uEnv, refract(-v, n, 1.0 / uIor)).g;
  split.b = textureCube(uEnv, refract(-v, n, 1.0 / (uIor + uDispersion))).b;
  vec3 glow = uRim * fres * 0.12 * uRimGain;
  glow += split * pow(1.0 - ndv, 2.2) * 0.16;
  glow += uSheen * pow(1.0 - ndv, 3.4) * 0.04;
  glow *= 1.0 - uMatte;
  gl_FragColor = vec4(glow, 1.0);
}
`;

export interface CrystalMaterials {
  body: ShaderMaterial;
  edge: ShaderMaterial;
  setEnv: (texture: CubeTexture | Texture | null) => void;
  setScene: (texture: Texture | null, width: number, height: number) => void;
  setFog: (color: Color, density: number) => void;
  setMatte: (on: boolean) => void;
  setLook: (envIntensity: number, rimGain: number, specGain: number) => void;
  update: (time: number) => void;
  dispose: () => void;
}

export function createCrystalMaterials(look: CrystalLook = {}): CrystalMaterials {
  const rim = look.rim ?? 0xe6cfa5;
  const uniforms = {
    uEnv: { value: null as CubeTexture | Texture | null },
    uScene: { value: null as Texture | null },
    uRes: { value: new Vector2(1, 1) },
    uHasScene: { value: 0 },
    uRim: { value: new Color(rim) },
    uSheen: { value: new Color(look.sheen ?? 0x8299a0) },
    uAbsorb: { value: new Color(look.attenuation ?? 0x2a333c) },
    uKey: { value: new Vector3(-0.42, 0.78, 0.46).normalize() },
    uFill: { value: new Vector3(0.66, 0.2, -0.72).normalize() },
    uIor: { value: look.ior ?? 1.5 },
    uDispersion: { value: look.dispersion ?? 0.012 },
    uRimGain: { value: look.rimGain ?? 0.28 },
    uSpecGain: { value: look.specGain ?? 0.08 },
    uEnvGain: { value: look.envIntensity ?? 0.74 },
    uThickness: { value: look.thickness ?? 0.28 },
    uAtten: { value: 1 / Math.max(look.attenuationDistance ?? 6.5, 0.2) },
    uTime: { value: 0 },
    uMatte: { value: 0 },
    uFogColor: { value: new Color(0x2a2c34) },
    uFogDensity: { value: 0 },
  };

  const body = new ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader: bodyFragment,
    side: FrontSide,
    toneMapped: true,
    fog: false,
  });

  const edge = new ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader: edgeFragment,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: FrontSide,
    toneMapped: true,
    fog: false,
  });

  return {
    body,
    edge,
    setEnv(texture) {
      uniforms.uEnv.value = texture;
    },
    setScene(texture, width, height) {
      uniforms.uScene.value = texture;
      uniforms.uRes.value.set(width, height);
      uniforms.uHasScene.value = texture ? 1 : 0;
    },
    setFog(color, density) {
      uniforms.uFogColor.value.copy(color);
      uniforms.uFogDensity.value = density;
    },
    setMatte(on) {
      uniforms.uMatte.value = on ? 1 : 0;
    },
    setLook(envIntensity, rimGain, specGain) {
      uniforms.uEnvGain.value = envIntensity;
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
