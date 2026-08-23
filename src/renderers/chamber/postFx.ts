import {
  HalfFloatType,
  Vector2,
  WebGLRenderTarget,
  type Scene,
  type PerspectiveCamera,
  type WebGLRenderer,
} from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

const gradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uVignette: { value: 0.42 },
    uGrain: { value: 0.03 },
    uAberration: { value: 0.0009 },
    uLift: { value: 0.004 },
    uTime: { value: 0 },
    uResolution: { value: new Vector2(1, 1) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uAberration;
    uniform float uLift;
    uniform float uTime;
    uniform vec2 uResolution;
    varying vec2 vUv;

    float noise(vec2 p) {
      return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float r2 = dot(centered, centered);
      vec2 shift = centered * uAberration * (0.4 + r2 * 2.4);
      vec3 color;
      color.r = texture2D(tDiffuse, vUv + shift).r;
      color.g = texture2D(tDiffuse, vUv).g;
      color.b = texture2D(tDiffuse, vUv - shift).b;
      float vig = 1.0 - uVignette * pow(clamp(r2 * 2.05, 0.0, 1.0), 1.35);
      color *= vig;
      color += vec3(0.7, 0.85, 1.0) * uLift * (1.0 - clamp(dot(color, vec3(0.333)), 0.0, 1.0));
      float g = noise(vUv * uResolution * 0.5 + uTime) - 0.5;
      float luma = clamp(dot(color, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0);
      color += g * uGrain * (1.0 - luma * 0.7);
      gl_FragColor = vec4(max(color, 0.0), 1.0);
    }
  `,
};

export interface PostChain {
  composer: EffectComposer;
  render: (dt: number) => void;
  resize: (width: number, height: number) => void;
  setBloom: (strength: number) => void;
  dispose: () => void;
}

export function createPostChain(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: PerspectiveCamera,
  options: {
    width: number;
    height: number;
    bloom: number;
    grain: number;
    vignette: number;
    samples: number;
  },
): PostChain {
  const target = new WebGLRenderTarget(options.width, options.height, {
    type: HalfFloatType,
    samples: options.samples,
  });
  const composer = new EffectComposer(renderer, target);
  composer.setSize(options.width, options.height);
  composer.addPass(new RenderPass(scene, camera));

  const bloom = new UnrealBloomPass(
    new Vector2(options.width, options.height),
    options.bloom,
    0.6,
    1.05,
  );
  composer.addPass(bloom);

  const grade = new ShaderPass(gradeShader);
  grade.uniforms.uGrain.value = options.grain;
  grade.uniforms.uVignette.value = options.vignette;
  grade.uniforms.uResolution.value.set(options.width, options.height);
  composer.addPass(grade);
  composer.addPass(new OutputPass());

  let time = 0;
  return {
    composer,
    render(dt) {
      time += dt;
      grade.uniforms.uTime.value = time;
      composer.render(dt);
    },
    resize(width, height) {
      composer.setSize(width, height);
      bloom.setSize(width, height);
      grade.uniforms.uResolution.value.set(width, height);
    },
    setBloom(strength) {
      bloom.strength = strength;
    },
    dispose() {
      bloom.dispose();
      composer.dispose();
      target.dispose();
    },
  };
}
