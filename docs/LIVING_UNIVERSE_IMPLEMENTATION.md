# AXI — Living Universe implementation checkpoint

## What is implemented in this branch

- The home page keeps the existing AXI visual identity and the Three.js particle backdrop.
- The chat panel uses `api-client.mjs`, a browser adapter for the existing `Milana-backend` contract:
  - HTTPS-only API origin;
  - separate `/health` liveness and `/ready` readiness checks;
  - bounded request timeout and explicit network/CORS/HTTP/invalid-response states;
  - explicit user-triggered `POST /api/chat`;
  - server-issued chat session identifier kept in page memory only (not localStorage/sessionStorage);
  - no automatic retry of a chat POST.
- The world page keeps the Three.js procedural particle experience and adds a local world library:
  - five procedural archetypes;
  - adjustable point density, motion and glow;
  - repeatable world generation from a saved seed;
  - save/load up to 100 world configurations in this browser;
  - PNG snapshot and portable JSON export.
- The world library module validates archetype, seed and parameter bounds. Its tests use an isolated in-memory storage implementation.
- CI syntax-checks the browser modules and runs Node's built-in test runner.

## Canonical project boundaries

- `MILANA808/AKSI-` is the public visual frontend and world experience.
- `MILANA808/Milana-backend` remains the execution plane: chat, memory, agent task worker, approvals, evidence and receipts. The frontend integrates through its documented HTTPS API; backend source is not copied into the public frontend repository.
- `MILANA808/milana808.github.io` remains the separate AKSI research/proof ecosystem and public diary.
- `MILANA808/aksi_apps` is a small application skeleton; the audited source does not add capabilities needed by the current world prototype.
- `MILANA808/Aksi-love` is private and its inspected default-branch tree contained only a README; no application code was copied.

## Open-source technology decisions

- Keep Three.js for the current browser world: the project already uses it, and its point-cloud scene is implemented without a framework migration.
- Babylon.js is a credible alternative for a later larger engine, including clustered lighting and large-world rendering. Do not add both engines to this first product surface.
- ComfyUI is a candidate external media-generation engine because it exposes workflow/API integration for image, video and 3D pipelines. It is not bundled into the static website; GPU hosting, model licensing, workflow security and cost must be assessed before enabling it.
- Existing backend task worker and durable task store are preferred over adding a second orchestration platform. A new orchestrator should be justified by a measured gap, not by novelty.
- No third-party source code has been copied from web search results. Links are technology references, not a claim that those systems are installed.

## Honest limitations

This is a working browser-first world experience, not a completed AAA game engine or AGI system.

Not implemented/verified by this checkpoint:
- server-side account-synced world/project persistence;
- authenticated agent-task UI (the backend task routes require an authenticated user);
- image/video generation provider adapters and configured GPU/model credentials;
- full 3D character/avatar rigging and animation;
- physically simulated billions of independent entities;
- cross-device synchronization and production browser E2E tests.

The particle count is a rendered point cloud, not a count of independently simulated agents or events. The local world library stores configuration, not the full GPU scene state.

## Release and deployment

The Render static site `axi-living-universe` tracks `MILANA808/AKSI-` branch `main` with automatic deploy on commit. Changes in this branch are not public until merged. After merge, verify the exact live deploy SHA and smoke-test the homepage, 3D route, backend CORS, liveness, readiness and chat response. Do not report deployment success based only on a GitHub merge.
