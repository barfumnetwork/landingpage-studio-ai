/**
 * Materials for the procedural bottle. All are physically-based so they react
 * correctly to the studio environment map set on the scene. Two textures
 * (tortoiseshell cap + label) are generated procedurally on a canvas so the
 * experience ships with zero binary assets.
 */

import {
  CanvasTexture,
  Color,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  SRGBColorSpace,
  type Texture,
} from 'three';
import { PRODUCT } from '../data/product';

const GOLD = '#d9b877';

export interface BottleMaterials {
  body: MeshPhysicalMaterial;
  neck: MeshPhysicalMaterial;
  pump: MeshStandardMaterial;
  pumpMatte: MeshStandardMaterial;
  collar: MeshStandardMaterial;
  cap: MeshPhysicalMaterial;
  label: MeshStandardMaterial;
  dispose: () => void;
}

/** Glossy black glass — kept just light enough to catch rim + environment. */
function glassBlack(): MeshPhysicalMaterial {
  return new MeshPhysicalMaterial({
    color: new Color('#0b0b0d'),
    metalness: 0.35,
    roughness: 0.16,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    reflectivity: 0.6,
    envMapIntensity: 1.15,
  });
}

function drawTortoise(size = 512): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  // Warm amber base gradient.
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#6b3618');
  grad.addColorStop(0.5, '#48210e');
  grad.addColorStop(1, '#2c1409');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Deterministic pseudo-random mottling (no Math.random — reproducible).
  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const blobs = 120;
  for (let i = 0; i < blobs; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 12 + rand() * 70;
    const dark = rand() > 0.45;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    if (dark) {
      g.addColorStop(0, 'rgba(20, 8, 3, 0.85)');
      g.addColorStop(0.6, 'rgba(30, 12, 5, 0.45)');
      g.addColorStop(1, 'rgba(30, 12, 5, 0)');
    } else {
      g.addColorStop(0, 'rgba(190, 110, 45, 0.5)');
      g.addColorStop(0.7, 'rgba(150, 80, 30, 0.18)');
      g.addColorStop(1, 'rgba(150, 80, 30, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvas;
}

function tortoiseTexture(): CanvasTexture {
  const tex = new CanvasTexture(drawTortoise());
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function drawLabel(width = 620, height = 760): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = '#050505';
  ctx.fillRect(0, 0, width, height);

  const cx = width / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = GOLD;

  // Monogram Z inside a rounded square.
  const box = 150;
  const bx = cx - box / 2;
  const by = 90;
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 8;
  const r = 26;
  ctx.beginPath();
  ctx.moveTo(bx + r, by);
  ctx.arcTo(bx + box, by, bx + box, by + box, r);
  ctx.arcTo(bx + box, by + box, bx, by + box, r);
  ctx.arcTo(bx, by + box, bx, by, r);
  ctx.arcTo(bx, by, bx + box, by, r);
  ctx.closePath();
  ctx.stroke();
  ctx.font = 'italic 700 118px Georgia, "Times New Roman", serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('Z', cx, by + box / 2 + 6);

  ctx.textBaseline = 'alphabetic';
  ctx.font = 'italic 90px Georgia, "Times New Roman", serif';
  ctx.fillText(PRODUCT.brand, cx, 380);

  ctx.font = '34px Georgia, "Times New Roman", serif';
  ctx.fillText(PRODUCT.line, cx, 445);

  // Divider ticks.
  ctx.strokeStyle = 'rgba(217, 184, 119, 0.4)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx - 150, 500);
  ctx.lineTo(cx + 150, 500);
  ctx.stroke();

  ctx.font = '30px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${PRODUCT.volume}. e`, cx - 150, 560);
  ctx.textAlign = 'right';
  ctx.fillText(PRODUCT.volumeImperial, cx + 150, 560);

  return canvas;
}

function labelTexture(): CanvasTexture {
  const tex = new CanvasTexture(drawLabel());
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createMaterials(): BottleMaterials {
  const textures: Texture[] = [];

  const body = glassBlack();
  const neck = glassBlack();
  // Slightly lighter + more reflective so the gloss-black neck still reads
  // against the black background when it separates in the exploded view.
  neck.color = new Color('#17171a');
  neck.roughness = 0.2;
  neck.metalness = 0.55;
  neck.envMapIntensity = 1.5;

  const pump = new MeshStandardMaterial({
    color: new Color('#0a0a0b'),
    metalness: 0.55,
    roughness: 0.22,
    envMapIntensity: 1,
  });
  const pumpMatte = new MeshStandardMaterial({
    color: new Color('#141416'),
    metalness: 0.3,
    roughness: 0.55,
  });

  const collar = new MeshStandardMaterial({
    color: new Color('#b5763a'),
    metalness: 1,
    roughness: 0.22,
    envMapIntensity: 1.4,
  });

  const capMap = tortoiseTexture();
  textures.push(capMap);
  const cap = new MeshPhysicalMaterial({
    map: capMap,
    color: new Color('#8a4a22'),
    metalness: 0.1,
    roughness: 0.12,
    clearcoat: 1,
    clearcoatRoughness: 0.06,
    transmission: 0.18,
    thickness: 1.2,
    ior: 1.5,
    envMapIntensity: 1.2,
  });

  const labelMap = labelTexture();
  textures.push(labelMap);
  const label = new MeshStandardMaterial({
    map: labelMap,
    roughness: 0.42,
    metalness: 0.1,
  });

  return {
    body,
    neck,
    pump,
    pumpMatte,
    collar,
    cap,
    label,
    dispose() {
      [body, neck, pump, pumpMatte, collar, cap, label].forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
