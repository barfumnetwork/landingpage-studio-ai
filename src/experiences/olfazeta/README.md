# olfazeta — 3D Scroll Product Experience

An immersive, scroll-driven 3D product experience for the **olfazeta Extrait De
Parfum** bottle. Scroll is the master controller: the bottle explodes into its
five components, is inspected from every angle, resolves into an orthographic
"design board", and reassembles — and scrolling back runs the whole thing
exactly in reverse.

Standalone route (no app chrome): **`/olfazeta`**.

## Stack

Built on libraries the project already ships — no new dependencies:

- **Three.js** (vanilla) — the 3D scene, lit with a PMREM studio environment.
- **GSAP ScrollTrigger** (`scrub`) — maps scroll position → a single
  normalized progress `0 → 1`. This is the only signal that drives the scene,
  which is what makes forward and reverse identical.
- **React + TypeScript** — mounts the canvas once and paints the HTML overlays
  directly from `onUpdate` (no per-frame React re-renders).

The bottle is **procedural** (built from Three.js geometry) so the experience
ships with zero binary assets. It is architected to swap in a real GLB — see
below.

## Files

```
OlfazetaExperience.tsx      Orchestrator: canvas, ScrollTrigger, overlays, loader
OlfazetaExperience.module.css
animation/
  animationConfig.ts        ← TUNE HERE: scroll length, phases, offsets, camera
  scrollTimeline.ts         Pure progress → scene state (deterministic)
scene/
  PerfumeScene.ts           Three.js controller (renderer, camera, rAF loop)
  buildBottle.ts            Procedural 5-part bottle + label
  materials.ts              PBR materials + procedural tortoiseshell & label
  lighting.ts               Key / rim / fill / ambient rig
  partsConfig.ts            GLB mesh-name → part mapping
  loadModel.ts              Optional GLB loader (graceful fallback)
ui/StaticExperience.tsx     Reduced-motion / no-WebGL accessible fallback
data/product.ts             Specs, parts, copy source of truth
data/narrative.ts           Per-phase editorial captions
lib/math.ts                 clamp / lerp / smoothstep helpers
```

## How to tune it — everything lives in `animation/animationConfig.ts`

- **Scroll speed / pacing** → `SCROLL_LENGTH_VH` (total scroll height in
  viewport-heights). Larger = slower, more room per phase.
- **Explode distances / gaps** → `PART_MOTION[part].offset` (fractions of the
  model height, so they survive a model swap) and `.rotation`.
- **When each part separates / reassembles** → `PART_MOTION[part].separate`
  and `.reassemble` windows (both in `0 → 1` progress).
- **Camera** → `CAMERA_KEYS` (position / target / fov keyframes, smoothstep
  interpolated). `ORBIT` controls the subtle drift during the exploded hold.
- **Background transitions** → `BACKGROUND_KEYS` (obsidian → off-white board).

## Swapping in a real GLB

1. Export a model whose meshes are named for their parts (cap, collar, pump,
   neck, body — partial matches are fine; extend keywords in
   `scene/partsConfig.ts`).
2. Save it to `public/models/olfazeta.glb`.
3. In `OlfazetaExperience.tsx`, set `const MODEL_URL = '/models/olfazeta.glb'`.

The model is auto-normalized (scaled + centred to a fixed height) and each part
is re-pivoted around its own centroid, so the existing offsets/camera keep
working. If the GLB fails to load, the procedural bottle stays — the experience
never blocks.

## Accessibility

`prefers-reduced-motion` or missing WebGL renders `StaticExperience`: a static
render of the assembled bottle plus the full product story as plain, scrollable
HTML. The 3D canvas is `aria-hidden`; all content is available as text.

## Commands

```
pnpm dev        # http://localhost:5173/olfazeta
pnpm build
pnpm typecheck
pnpm lint
```
