# Machine Doctor — Multilingual Voice + Vision Maintenance Copilot

Hands-free multilingual voice, alarm-screen vision, and CMMS maintenance copilot for factory shop floors, powered by Gemini Live native speech-to-speech, OEM manual RAG, and a server-enforced LOTO safety gate.

> **Team:** **Techno Crackers** — Build with Google Gemini hackathon (**PS 01**)  
> **Synthetic Seed Data Notice:** Bundled demo machines (`VMC-2`, `VMC-3`, `IM-1`), spare parts, seed work orders, and sample manuals in `data/` are synthetic prototype datasets; live MaintainX mode connects to real MaintainX assets, inventory, and work orders.

---

## Problem

Shop-floor technicians troubleshooting stalled CNC machines and hydraulic presses work in noisy environments with gloved hands and cannot safely type queries or flip through 200-page English OEM manuals mid-repair. Unverified physical repair steps before Lock-Out / Tag-Out (LOTO) risk severe injury, while regional-language teams frequently struggle with English-only CMMS forms and ungrounded AI guesses.

## Solution

Machine Doctor delivers sub-second, interruptible hands-free voice triage in 10 Indian/English language modes plus Auto script mirroring, grounded strictly in OEM maintenance manuals and technician debriefs. A deterministic server-side **SessionGuard** enforces physical LOTO verification, blocks unsafe bypass attempts across 7 Indic scripts + English, prevents tool loops, requires spoken read-back confirmation before any CMMS write, and outputs English CMMS records to **MaintainX** with resilient outbox sync.

---

## Key Features

- **Hands-Free Gemini Live Voice**: Low-latency native audio conversation (`gemini-3.8-live`) with instant voice barge-in and automatic fallback to text-only mode if microphone access is unavailable.
- **10 Language Modes + Auto**: Full support for Tamil (`ta`), Tanglish (`ta-en`), English (`en`), Hindi (`hi`), Hinglish (`hi-en`), Telugu (`te`), Bengali (`bn`), Malayalam (`ml`), Kannada (`kn`), and Odia (`or`), plus **Auto** mode that mirrors the technician's spoken language/script while keeping CMMS records in English.
- **Server-Enforced LOTO Safety Gate**: Locks `FIX`, `CLOSEOUT`, and `DEBRIEF` stages until all 3 Lock-Out / Tag-Out steps (E-Stop, main isolator OFF, padlock & danger tag) are explicitly confirmed, plus spoken read-back + single-yes confirmation before any CMMS work-order or debrief write.
- **Multilingual Safety Monitor**: Deterministic inspection of agent transcripts across Tamil, Hindi, Telugu, Bengali, Malayalam, Kannada, Odia, and English lexicons to intercept physical repair instructions whenever LOTO is incomplete.
- **Write-Tool Loop Breaker**: Server-side guard (`tool_loop_blocked`, max 3 write-tool invocations per conversational turn) halts runaway tool retries and resets cleanly per turn.
- **Alarm-Screen Vision & Document Analysis**: Captures live camera feeds (1 fps stream or snapshot), uploaded/drag-and-drop/clipboard HMI photos, synthetic HMI alarm presets, and PDF/TXT/MD maintenance documents (`TEXT_MODEL`).
- **Manual-Grounded RAG with Citations**: Hybrid cosine + lexical search (`gemini-embedding-2`) over OEM manuals (`ACME-VMC-850`, `APEX-IM-150`, `PLANT-SAFETY-SOP`), technician debrief memory, and Knowledge Lab uploaded manuals with exact `doc_id` + page citations and zero off-manual guessing.
- **Live CMMS Integration (MaintainX) + Resilient Mock Fallback**: Pluggable `CmmsAdapter` (`server/cmms`) supporting live MaintainX REST v1 assets, parts lookup (with approved alternatives), idempotent reactive work orders (`externalId`), 2-second timeout fallback, and an auto-retried write outbox.
- **On-Device RNNoise Factory-Noise Suppression**: Client-side WebAssembly RNNoise denoiser (`src/lib/micChain.ts`) with a live `RNNoise ON/OFF` A/B toggle paired with an optional mic-mixed factory noise bed.
- **Noise-Condition Latency Metrics**: Tracks end-of-speech-to-first-audio reply latency (p50, p95, model-only ms, % under 1 s) broken down by `clean`, `clean_rnnoise`, `noise_browser_ns`, and `noise_rnnoise`.
- **Structured Cloud Logging**: Single-line JSON logs (`server/log.ts`) carrying `severity`, `event`, `sessionId`, `noise`, and `replyLatencyMs` for Cloud Logging and Cloud Monitoring distribution metrics.
- **Holo Technician Avatar UI**: Holographic wireframe AI technician bust with read-only `AnalyserNode` lip-sync, mic-level head tilt, safety shield pulses, glove-friendly `>= 56px` tap targets, and automatic reduced-motion / `< 30 FPS` fallback to `VoiceCoreOrb` with full-contrast safety controls pinned above the avatar.

---

## Architecture

```mermaid
flowchart LR
  User["Browser Mic / Camera\n(AudioWorklet 16 kHz + Vision)"] --> RNNoise["RNNoise WASM\n(MicChain)"]
  RNNoise --> WS["WebSocket (/ws/session)\n& REST (/api/*)"]
  WS --> Server["Node.js / Express Server\n(server.ts)"]
  Server --> Guard["SessionGuard (LOTO Gate,\nRead-Back & Loop Breaker)"]
  Guard --> Live["Gemini Live\n(gemini-3.8-live)"]
  Guard --> RAG["Manual RAG & Docs\n(gemini-embedding-2 / gemini-4-hydrogen)"]
  Guard --> CMMS["ResilientCmms Adapter\n(Outbox + Cache)"]
  CMMS --> MaintainX["MaintainX REST API\n(or Mock Fallback)"]
```

---

## Judges' Feedback Addressed

| Judges' Feedback | Implementation | Evidence / Docs |
| --- | --- | --- |
| **Prove sub-second latency under real factory noise** | Added on-device RNNoise WASM noise suppression (`src/lib/micChain.ts`), mic-mixed factory noise A/B testing, adaptive VAD gate, and per-noise-condition p50/p95/model-only latency tracking via `/api/metrics/export?format=md` and Cloud Logging metrics. | [docs/FEEDBACK_ALIGNMENT.md](docs/FEEDBACK_ALIGNMENT.md), [docs/OBSERVABILITY.md](docs/OBSERVABILITY.md) |
| **Migrate mocked spare-part store to live CMMS** | Replaced direct store access in voice tools with a vendor-neutral `CmmsAdapter` backed by live MaintainX REST v1 (`server/cmms/maintainx.ts`), idempotent `externalId` writes, 2 s timeout fallback, and an auto-syncing write outbox (`server/cmms/resilient.ts`). | [docs/CMMS.md](docs/CMMS.md) |

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, `motion`, `lucide-react`, Web Audio API (`AudioWorklet` + `AnalyserNode`), `@timephy/rnnoise-wasm`
- **Backend**: Node.js 22, Express, `ws` (WebSocket), Server-Sent Events (`/api/dashboard/stream`), `tsx`
- **AI Models (`@google/genai`)**: `gemini-3.8-live` (Live audio/vision), `gemini-4-hydrogen` (PDF/document extraction), `gemini-embedding-2` (manual & debrief embeddings)
- **CMMS & Observability**: MaintainX REST API v1, Google Cloud Logging / Cloud Monitoring log-based metrics (`ops/*.yaml`)
- **Testing**: Vitest (50 unit & integration tests), TypeScript (`tsc --noEmit`)

---

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Configure `GEMINI_API_KEY` (and optional MaintainX secrets) via **AI Studio Secrets** or local environment variables before starting a live session.

---

## Environment Variables

> **Security Policy:** Configure secrets (`GEMINI_API_KEY`, `MAINTAINX_API_KEY`) strictly in **AI Studio Secrets**, **Cloud Run environment variables / Secret Manager**, or an untracked `.env` file. Never commit secret values into code, fixtures, or `.env.example`.

| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Gemini API authentication key (or set `USE_VERTEX=true` for Vertex AI) |
| `LIVE_MODEL` | Gemini Live native audio/vision model identifier |
| `EMBED_MODEL` | Embedding model identifier for manual & debrief search |
| `TEXT_MODEL` | Non-live Gemini model identifier for PDF/document analysis |
| `CMMS_PROVIDER` | CMMS backend selector (`mock` or `maintainx`) |
| `MAINTAINX_API_KEY` | MaintainX REST v1 bearer token (server-only secret) |
| `MAINTAINX_ORG_ID` | Optional MaintainX organization ID header |
| `CMMS_TIMEOUT_MS` | Timeout threshold (ms) before falling back to local cache / outbox |
| `LOG_FORMAT` | Server log output format (`json` for Cloud Logging structured JSON) |

---

## Testing & Verification

```bash
npm run lint   # TypeScript type-check (tsc --noEmit)
npm test       # Vitest suite (50 tests across 7 files)
npm run build  # Production Vite build
```

Runtime self-test endpoint (verifies store seed data, RAG retrieval, multilingual LOTO/write guards, safety monitor, loop breaker, and demo reset):

```bash
curl http://localhost:3000/api/selftest
```

---

## Further Documentation

- [docs/CMMS.md](docs/CMMS.md) — Pluggable CMMS architecture, MaintainX field mapping, resilience, and live test results
- [docs/OBSERVABILITY.md](docs/OBSERVABILITY.md) — Cloud Logging JSON schema, Cloud Monitoring log-based metrics (`ops/*.yaml`), and Log Analytics queries
- [docs/FEEDBACK_ALIGNMENT.md](docs/FEEDBACK_ALIGNMENT.md) — Mapping from judges' feedback to V5 engineering changes
- [docs/TEST_REPORT.md](docs/TEST_REPORT.md) — Automated test suite, RNNoise bench, and live MaintainX verification summary

---

## Team

**Techno Crackers** — Built for the **Build with Google Gemini Hackathon (Problem Statement 01)**.
