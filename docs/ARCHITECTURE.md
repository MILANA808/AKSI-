# AXI integration architecture

## Source inventory (read-only audit)
- `MILANA808/AKSI-`: current public Three.js particle-world prototype and agent browser bridge.
- `MILANA808/aksi_apps`: small vanilla-JS frontend and FastAPI/JWT skeleton; useful as a reference, not a complete AI product.
- `MILANA808/Aksi-love`: private repository with a README-level AI companion concept; no application source was present in its default-branch tree.
- `MILANA808/Milana-backend`: larger FastAPI runtime, chat API, agent task endpoints, memory, permissions, evidence/receipt contracts and the `aksi-globe` simulation.
- `MILANA808/AKSI-GROK-HYBRID`: separate frontend prototype and tests; evaluate before copying code.

## Current integration
- `index.html` is the unified entry point and visual home.
- `world.html` preserves the earlier 3D particle prototype without destroying it.
- `config.js` points to the existing AKSI backend service. It contains no credentials.
- Chat uses the verified backend contract: `POST /api/chat` with `message`, optional `history`, `mode`, and optional server-issued `session_id`.
- The frontend keeps the opaque session ID in memory only. It does not write it to localStorage/sessionStorage because the backend treats it as a bearer secret.
- `GET /health` is a liveness check only; it does not prove model readiness or durable storage.

## Target modules
1. Experience shell: navigation, avatar, chat, accessibility and project library.
2. World engine: procedural scene graph, particle fields, GPU instancing, camera and deterministic seeds.
3. AI gateway: provider-neutral chat/image/video adapters; secrets server-side only.
4. Agent runtime: bounded tasks, journal, checkpoints, explicit permissions and one-time approvals.
5. Memory: scoped conversation/project memory with export, retention and deletion controls.
6. Simulation: event scheduling, levels of detail and persistent world state.
7. Operations: CI, unit/integration tests, health/readiness checks, metrics and deployment.

## Safety and integration rules
- Original repositories are not deleted or rewritten by this branch.
- Private user photos are not included in public assets.
- Never copy proprietary or third-party code across repositories until its license and reuse rights are verified. The Milana-backend repository declares a proprietary license; reuse requires an explicit rights check.
- Never expose API keys, signing keys, session IDs or admin tokens in frontend source or Git.
- A user-visible AI action must be explicit. Task creation must not silently grant browser, internet, download or external-action permissions.
- Long-running work uses bounded retries, durable task state and event-driven status updates rather than a 15-second infinite polling loop.

## Remaining work before a full product claim
- Review and merge this integration branch after CI and visual/API smoke tests.
- Resolve licensing and ownership for any cross-repository code migration.
- Establish a single canonical backend deployment and verify its actual health/readiness/model status.
- Add authenticated project storage, database-backed world persistence and background workers.
- Add provider adapters for image/video generation and test them with configured credentials.
- Implement durable world simulation, editor, export pipeline, observability and end-to-end tests.
- Configure Render to deploy the canonical repo/branch only after review; avoid creating duplicate production services.
