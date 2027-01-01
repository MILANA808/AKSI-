# AXI — The Living Universe

Unified AXI entry point for the existing particle-world prototype and the AKSI conversation/runtime services.

## Current product surface
- `index.html`: responsive AXI landing interface, animated Three.js particle field, chat client and API health indicator.
- `world.html`: interactive Three.js particle-world editor with local project library and JSON export.
- `planet.html`: deterministic procedural planet laboratory with terrain, biomes, atmosphere and visual weather.
- `system.html`: interactive scaled Solar System model with selectable bodies, orbit controls, time scale, PNG and JSON export.
- `experiment-lab.html`: browser-side 3D scientific surface experiments (wave, potential well, double well), deterministic parameter sweeps, CSV/JSON/PNG export and optional WebXR immersive viewing with controller run/step controls.
- `config.js`: public API base URL only. Never put secrets here.
- `docs/ARCHITECTURE.md`: integration map and implementation boundaries.

## Live services
- Frontend: https://axi-living-universe.onrender.com
- Backend API configured by default: https://aksi-backend-ym4b.onrender.com
- Canonical backend source: https://github.com/MILANA808/Milana-backend

The frontend checks `GET /health` and sends user-triggered messages to `POST /api/chat`. Chat session identifiers remain in page memory and are not persisted in browser storage. If the API or model provider is unavailable, the interface reports that state rather than pretending the AI responded.

## Local preview
Serve this directory with any static HTTP server (ES modules and CDN imports require HTTP):
```bash
python -m http.server 8080
```
Open http://localhost:8080.

## Deployment
Render static site uses repository root as publish directory. The existing Render service is connected to `main`; this integration branch must be reviewed and merged before it can deploy automatically. Do not deploy an unreviewed branch to the existing public service.

## Model boundaries
The solar-system and planet pages are visual/procedural models, not physical climate or N-body simulations. Browser project storage is local to the current browser unless a separately verified persistent backend is configured.

## Roadmap
See [architecture](docs/ARCHITECTURE.md). This is an integration milestone, not a claim that all long-term autonomous, video-generation, persistent-world or AAA-rendering capabilities are complete.
