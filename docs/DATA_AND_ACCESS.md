# Data, Storage & Access Model

This document describes where Machine Doctor's data lives, how retrieval and persistence work in the current codebase, how access roles are enforced, and the production GCP migration path.

---

## 1. Where Data Lives (Current Implementation)

| Store / Path | Source / Code | Contents | Durability |
|---|---|---|---|
| **Knowledge manuals (`data/knowledge/*.md`)** | `server/rag.ts` | Page-delimited (`[[PAGE n]]`) OEM manuals (`ACME-VMC-850.md`, `APEX-IM-150.md`), plant safety SOP (`PLANT-SAFETY-SOP.md`), and seeded debrief (`DEBRIEF-SEED.md`) | Versioned in the Git repository |
| **Seed asset & catalog JSON (`data/*.json`)** | `server/store.ts` | Synthetic seed machines (`machines.json`), spare parts (`spare_parts.json`), and baseline work orders (`work_orders_seed.json`) | Versioned in the Git repository |
| **In-memory vector index + `.cache/embeddings.json`** | `server/rag.ts` | `gemini-embedding-2` (`EMBED_MODEL`) vectors built in memory over manual + uploaded + debrief chunks, cached on disk keyed by SHA-256 `contentHash` | Rebuildable cache on container disk (falls back to lexical search if API key absent) |
| **Ephemeral runtime JSON (`data/runtime/*.json`)** | `server/store.ts`, `server/metrics.ts`, `server/rag.ts`, `server/cmms/index.ts` | `work_orders.json`, `debriefs.json`, `events.json`, `escalations.json`, `metrics.json`, `uploaded_chunks.json`, and `cmms_outbox.json` (`MD_RUNTIME_DIR` overrides path during tests) | **Ephemeral on container** — survives process restarts on a running instance, resets on container redeploy |
| **Live CMMS (`MaintainX REST v1`)** | `server/cmms/maintainx.ts`, `server/cmms/resilient.ts` | Assets, spare parts catalog, work orders, and debrief comments when `CMMS_PROVIDER=maintainx` (with warm read cache, 2 s timeout, idempotent `externalId` writes, and `cmms_outbox.json` retry queue) | **Durable external system of record** for work orders and parts |

### Notes on Retrieval & Caching (`server/rag.ts`)
- At startup (`RagEngine.loadKnowledgeFiles`), `data/knowledge/*.md` and any `data/runtime/uploaded_chunks.json` are loaded into memory and matched against `.cache/embeddings.json`.
- Missing embeddings are generated via `gemini-embedding-2` and written back to `.cache/embeddings.json` (non-fatal if the filesystem is read-only).
- Search uses hybrid scoring (`0.65` cosine similarity + `0.35` lexical) plus an **alarm-code fast path**: when the alarm code in a query is already known in the index, the query embedding round trip (~300–400 ms) is skipped.

---

## 2. Roles & Access Control

| Role | Surfaces & Endpoints | Capabilities & Guards |
|---|---|---|
| **Technician** | Copilot UI, `/ws/session`, `POST /api/documents/analyze`, `/api/manuals/search`, `/api/manuals/list` | Hands-free Gemini Live voice/text in 10 language modes + Auto, live camera/photo/PDF/TXT/MD vision analysis, read-only manual and spare-parts lookup, 3-step LOTO checklist confirmation, work-order creation, and technician debriefs. Server-side `SessionGuard` blocks physical repair steps and CMMS writes until LOTO + spoken read-back + explicit confirmation, and blocks >3 write-tool calls per turn (`tool_loop_blocked`). Optionally gated on WebSocket connect by `DEMO_ACCESS_CODE`. |
| **Supervisor** | Mission Control dashboard, `GET /api/dashboard/stream` (SSE), `GET /api/metrics/export`, `GET /api/health`, `GET /api/cmms/status`, `GET /api/selftest` | Read-only live monitoring: active sessions, per-machine live LOTO progress (`0/3`–`3/3`) and active alarms, latency p50/p95 by noise condition, Vision reply p50, language drift count, escalations, CMMS outbox status, and JSON/Markdown metrics exports. |
| **Admin** | `POST /api/manuals/upload`, `POST /api/admin/reset-demo` | Indexing new OEM manuals into Knowledge Lab (`<= 15 MB`, max 30 `[[PAGE n]]` pages persisted to `uploaded_chunks.json`) and resetting demo work orders (`WO-0043`) or metrics. Protected by `ADMIN_CODE` (verified via `x-admin-code` header or request body; `/api/health` advertises `requiresAdminCode`). |

---

## 3. Production GCP Migration Path

The current single-container design keeps local setup and Cloud Run evaluation zero-dependency while isolating storage behind `server/store.ts`, `server/rag.ts`, `server/metrics.ts`, and `server/cmms/*`. For multi-instance factory production:

| Concern | Hackathon / Single Container | Production Target on Google Cloud |
|---|---|---|
| **Operational state & telemetry** | `data/runtime/*.json` + in-memory `Store` / `MetricsBus` | **Cloud Firestore** for debriefs, escalation audit logs, tool events, and uploaded manual metadata across Cloud Run replicas (while keeping **MaintainX** as CMMS system of record) |
| **Uploaded OEM manuals & vision photos** | `uploaded_chunks.json` + inline base64 WS/HTTP payloads | **Cloud Storage** (`gs://`) buckets with lifecycle retention and signed URLs |
| **Vector search at fleet scale** | In-memory `ManualChunk[]` + `.cache/embeddings.json` | **Vertex AI Vector Search** (`USE_VERTEX=true` with `gemini-embedding-2`) for thousands of multi-plant manuals |
| **Authentication & RBAC** | Optional `DEMO_ACCESS_CODE` + `ADMIN_CODE` | **Identity-Aware Proxy (IAP)** or **Firebase Authentication** with custom role claims (`technician`, `supervisor`, `admin`) enforced on HTTP and WebSocket upgrades |
| **Secrets & configuration** | `.env` / Cloud Run env + `GEMINI_API_KEY` in Secret Manager | **Google Cloud Secret Manager** for `GEMINI_API_KEY`, `MAINTAINX_API_KEY`, and admin credentials with automatic rotation |
