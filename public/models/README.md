# Models

Drop a real bottle model here as `olfazeta.glb` to replace the procedural
bottle in the `/olfazeta` experience.

Then set `MODEL_URL = '/models/olfazeta.glb'` in
`src/experiences/olfazeta/OlfazetaExperience.tsx`.

Meshes are matched to the five logical parts (cap, collar, pump, neck, body) by
name — see `src/experiences/olfazeta/scene/partsConfig.ts`. If the model fails
to load, the procedural bottle is used automatically.
