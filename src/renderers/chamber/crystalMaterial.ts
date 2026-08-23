import { AdditiveBlending, Color, DoubleSide, FrontSide, ShaderMaterial, Vector2, Vector3, type CubeTexture, type Texture } from 'three';

/**
 * Dark smoked crystal. The hall is rendered to a framebuffer first; wing
 * sheets sample that real background with a normal-bent UV. Nothing is
 * painted onto the mesh.
 *
 * Body mass keeps a low mix so the bird stays a physical object. Thin wing
 * surfaces keep a high mix so a mullion behind a wing is still readable,
 * only darker, softer, and shifted.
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
uniform float uSheet;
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

vec3 sampleHall(vec2 uv, float blur) {
  vec2 texel = 1.0 / max(uRes, vec2(1.0));
  vec2 r = clamp(uv, vec2(0.0), vec2(1.0));
  vec3 c = texture2D(uScene, r).rgb;
  if (blur < 0.35) return c;
  vec2 o = texel * blur;
  c += texture2D(uScene, clamp(uv + vec2(o.x, 0.0), 0.0, 1.0)).rgb;
  c += texture2D(uScene, clamp(uv - vec2(o.x, 0.0), 0.0, 1.0)).rgb;
  c += texture2D(uScene, clamp(uv + vec2(0.0, o.y), 0.0, 1.0)).rgb;
  c += texture2D(uScene, clamp(uv - vec2(0.0, o.y), 0.0, 1.0)).rgb;
  return c * 0.2;
}

void main() {
  vec3 n = normalize(vNormalW);
  vec3 v = normalize(cameraPosition - vWorld);
  if (dot(n, v) < 0.0) n = -n;

  float ndv = clamp(dot(n, v), 0.0, 1.0);
  float fres = pow(1.0 - ndv, 3.2);
  float grazing = pow(1.0 - ndv, 1.55);

  vec3 cubeRefr;
  cubeRefr.r = textureCube(uEnv, normalize(refract(-v, n, 1.0 / (uIor - uDispersion)))).r;
  cubeRefr.g = textureCube(uEnv, normalize(refract(-v, n, 1.0 / uIor))).g;
  cubeRefr.b = textureCube(uEnv, normalize(refract(-v, n, 1.0 / (uIor + uDispersion)))).b;
  vec3 refl = textureCube(uEnv, reflect(-v, n)).rgb;

  float thick = mix(1.2, mix(0.18, 0.42, 1.0 - ndv), uSheet);
  float bend = mix(0.01, 0.032, uSheet) + grazing * 0.012;
  vec2 uv = gl_FragCoord.xy / max(uRes, vec2(1.0));
  vec2 offset = n.xy * bend;
  vec3 straight = sampleHall(uv, mix(1.4, 0.7, uSheet));
  vec3 bent = sampleHall(uv + offset, mix(2.0, 1.3, uSheet) + thick * 0.5);
  vec3 screen = mix(straight, bent, mix(0.4, 0.85, uSheet));
  vec3 split = mix(cubeRefr, screen, uHasScene);
  float incoming = dot(split, vec3(0.3, 0.54, 0.16));

  float path = mix(uThickness * 0.05, uThickness * 1.4, thick * ndv);
  vec3 beer = exp(-uAbsorb * (path * uAtten));
  vec3 smoked = split * beer * mix(vec3(0.62, 0.54, 0.44), vec3(1.12, 0.98, 0.78), uSheet);
  vec3 interior = uAbsorb * mix(0.035, 0.012, uSheet);

  float glass = mix(0.48, 0.93, uSheet);
  glass = max(glass, smoothstep(0.1, 0.35, incoming) * mix(0.7, 0.96, uSheet));
  glass *= mix(1.0, 0.78, fres);
  glass = clamp(glass * max(uEnvGain, 0.9), 0.34, 0.97);
  vec3 color = mix(interior, smoked, glass);
  color += split * incoming * mix(0.04, 0.16, uSheet);
  color += refl * fres * mix(0.018, 0.034, uSheet) * uEnvGain;
  color += uRim * pow(fres, 2.8) * mix(0.035, 0.07, uSheet) * uRimGain;
  color += uSheen * pow(grazing, 4.4) * 0.012;

  if (uFogDensity > 0.0 && uSheet < 0.5) {
    float dist = length(cameraPosition - vWorld);
    float f = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
    color = mix(color, uFogColor * 0.45, clamp(f, 0.0, 0.28));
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
uniform float uIor;
uniform float uDispersion;
uniform float uRimGain;
uniform float uMatte;
uniform float uSheet;

varying vec3 vWorld;
varying vec3 vNormalW;

void main() {
  vec3 n = normalize(vNormalW);
  vec3 v = normalize(cameraPosition - vWorld);
  if (dot(n, v) < 0.0) n = -n;
  float ndv = clamp(dot(n, v), 0.0, 1.0);
  float fres = pow(1.0 - ndv, 4.8);
  vec3 glow = uRim * fres * 0.07 * uRimGain;
  glow += uSheen * pow(1.0 - ndv, 3.8) * 0.02;
  glow *= 1.0 - uMatte;
  gl_FragColor = vec4(glow, 1.0);
}
`;

type UniformBag = {
  uEnv: { value: CubeTexture | Texture | null };
  uScene: { value: Texture | null };
  uRes: { value: Vector2 };
  uHasScene: { value: number };
  uSheet: { value: number };
  uRim: { value: Color };
  uSheen: { value: Color };
  uAbsorb: { value: Color };
  uKey: { value: Vector3 };
  uFill: { value: Vector3 };
  uIor: { value: number };
  uDispersion: { value: number };
  uRimGain: { value: number };
  uSpecGain: { value: number };
  uEnvGain: { value: number };
  uThickness: { value: number };
  uAtten: { value: number };
  uTime: { value: number };
  uMatte: { value: number };
  uFogColor: { value: Color };
  uFogDensity: { value: number };
};

export interface CrystalMaterials {
  body: ShaderMaterial;
  wing: ShaderMaterial;
  edge: ShaderMaterial;
  setEnv: (texture: CubeTexture | Texture | null) => void;
  setScene: (texture: Texture | null, width: number, height: number) => void;
  setFog: (color: Color, density: number) => void;
  setMatte: (on: boolean) => void;
  setLook: (envIntensity: number, rimGain: number, specGain: number) => void;
  update: (time: number) => void;
  dispose: () => void;
}

function makeUniforms(look: CrystalLook, sheet: number): UniformBag {
  const rim = look.rim ?? 0xe6cfa5;
  return {
    uEnv: { value: null },
    uScene: { value: null },
    uRes: { value: new Vector2(1, 1) },
    uHasScene: { value: 0 },
    uSheet: { value: sheet },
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
}

export function createCrystalMaterials(look: CrystalLook = {}): CrystalMaterials {
  const bodyUniforms = makeUniforms(look, 0);
  const wingUniforms = makeUniforms(look, 1);
  const bags = [bodyUniforms, wingUniforms];

  const body = new ShaderMaterial({
    uniforms: bodyUniforms,
    vertexShader,
    fragmentShader: bodyFragment,
    side: FrontSide,
    toneMapped: true,
    fog: false,
  });

  const wing = new ShaderMaterial({
    uniforms: wingUniforms,
    vertexShader,
    fragmentShader: bodyFragment,
    side: DoubleSide,
    toneMapped: true,
    fog: false,
  });

  const edge = new ShaderMaterial({
    uniforms: bodyUniforms,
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
    wing,
    edge,
    setEnv(texture) {
      for (const bag of bags) bag.uEnv.value = texture;
    },
    setScene(texture, width, height) {
      for (const bag of bags) {
        bag.uScene.value = texture;
        bag.uRes.value.set(width, height);
        bag.uHasScene.value = texture ? 1 : 0;
      }
    },
    setFog(color, density) {
      for (const bag of bags) {
        bag.uFogColor.value.copy(color);
        bag.uFogDensity.value = density;
      }
    },
    setMatte(on) {
      for (const bag of bags) bag.uMatte.value = on ? 1 : 0;
    },
    setLook(envIntensity, rimGain, specGain) {
      for (const bag of bags) {
        bag.uEnvGain.value = envIntensity;
        bag.uRimGain.value = rimGain;
        bag.uSpecGain.value = specGain;
      }
    },
    update(time) {
      for (const bag of bags) bag.uTime.value = time;
    },
    dispose() {
      body.dispose();
      wing.dispose();
      edge.dispose();
    },
  };
}
