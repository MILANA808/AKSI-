# AXI — The Living Universe

Unified AXI entry point for the existing particle-world prototype and the AKSI conversation/runtime services.

## Current product surface
- `index.html`: responsive AXI landing interface, animated Three.js particle field, chat client and API health indicator.
- `world.html`: preserved original interactive Three.js world prototype from the previous index.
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

## Roadmap
See [architecture](docs/ARCHITECTURE.md). This is an integration milestone, not a claim that all long-term autonomous, video-generation, persistent-world or AAA-rendering capabilities are complete.
