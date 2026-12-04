# 02: Architecture

## 1. Diagram (text)
```
Technician device (browser)                 Cloud Run (FastAPI, us-central1)                 Google Cloud
┌───────────────────────────┐   WebSocket   ┌─────────────────────────────────────┐   ┌───────────────────────┐
│ mic -> RNNoise(WASM) ->   │ ───audio────> │ /ws/session  (one per breakdown)    │<->│ Gemini Live API (Vertex)│
│  PCM16 16k chunks         │ ───frames───> │  - opens Live session (google-genai)│   │ native audio, VAD,     │
│ camera -> JPEG on demand  │ <──audio───── │  - pumps audio/frames in            │   │ barge-in, tool calls   │
│ speaker queue (flush on   │ <──events──── │  - handles tool_call -> tools/      │   └───────────────────────┘
│  "interrupted")           │               │  - confirmation guard               │   ┌───────────────────────┐
│ UI: transcript, checklist,│               │  - stage manager (prompt cards)     │<->│ Firestore (parts,      │
│  citations, latency       │               │  - metrics (latency, usage_metadata)│   │ machines, work orders, │
└───────────────────────────┘               │ /dashboard (supervisor, SSE/WS)     │   │ debriefs)              │
                                            └─────────────────────────────────────┘   │ Embeddings + vector    │
                                                                                       │ search (manuals/SOP)   │
                                                                                       └───────────────────────┘
```

## 2. Modules (suggested repo layout)
```
app/
  main.py            FastAPI app, routes, static files
  live_session.py    LiveSession class: connect, pump, receive loop, resume, compression
  stages.py          Stage manager + prompt cards (text from 04_AGENT_PROMPTS.md)
  tools/             registry.py, manuals.py, parts.py, workorders.py, debrief.py
  guard.py           Confirmation guard + safety gate
  rag.py             Chunking by [[PAGE n]], embeddings, search, citations
  metrics.py         Per-turn latency, tokens, cost (Rs), events bus for dashboard
  store.py           Firestore or in-memory store, seeded from data/*.json
static/
  index.html app.js audio-worklet.js dashboard.html
data/ tools/ scripts/ Dockerfile requirements.txt .env.example README.md
```

## 3. Session lifecycle
1. Browser connects `/ws/session?lang=ta`. Server creates a `LiveSession` with the system prompt (04) and tool declarations (tools/tool_schemas.json). Stage = DIAGNOSE.
2. Audio chunks (PCM16, 16 kHz) stream in via `session.send_realtime_input(audio=Blob(...))`. Camera frames only when the user taps "show screen" or the agent asks (`request_frame` event); send JPEG, about 1 fps while active, then stop.
3. Model audio streams out (24 kHz PCM). When the model signals `server_content.interrupted`, tell the browser to flush its playback queue immediately (this is barge-in).
4. `tool_call` messages: run the tool, time it, send `send_tool_response`. Emit an event to the dashboard.
5. Stage changes (DIAGNOSE -> FIX -> CLOSEOUT -> DEBRIEF) are triggered by server rules (tool results, user confirmations), then a new prompt card is injected (see section 6 about `turn_complete`).
6. Enable `context_window_compression` (sliding window) and `session_resumption`. On `go_away`, reconnect with the latest handle. Audio-only sessions without compression are limited to about 15 min and connections last about 10 min per Google's session docs, and video counts against shorter limits.
7. End: save transcript + metrics + WO ids to Firestore.

## 4. Latency measurement
Define "reply latency" = time from last user audio chunk with speech (client VAD end or the server's `input_transcription` finished) to first model audio byte received. Log per turn; show p50/p95 on the dashboard. Also log tool latency separately. Target under 1 s for turns without tools; report honestly otherwise.

## 5. Confirmation guard (safety-critical, build it exactly)
- Write tools: `create_maintenance_work_order`, `ingest_technician_debrief`.
- Agent must first speak the read-back. Server keeps `pending_write = {tool, args_hash}` when the model calls a write tool the first time **without** `user_confirmed=true`; returns `{"status":"needs_confirmation","readback":"..."}`. The model reads it aloud. Only when the user's next transcribed utterance matches a yes-intent (Tamil/Tanglish/English: "yes", "aama", "sari", "confirm", "podunga", "ok pannunga", "ஆமா") does the server mark `confirmed=true`; the model must then re-call with same args and `user_confirmed=true`. The server refuses if args differ from the pending hash or no yes was seen. Log refusals.
- Safety gate: the FIX stage prompt card is only injected after the technician has said LOTO "done" (yes-intent after the LOTO steps were spoken). Track `loto_confirmed` per session; show the checklist ticks in the UI.
- Escalation: if `search_machine_manuals` returns top score below threshold (tune, start 0.55) or zero hits, server returns `{"status":"no_match"}`; the agent must say it doesn't know and offer supervisor escalation (event logged).

## 6. `gemini-3.8-live` behaviour notes (from Google's migration notes via our research; re-verify)
- Model string comes from `.env`. Do **not** send `thinking_config`/`thinking_level`.
- Function calling is non-blocking by default (the model may keep talking while a tool runs). For write tools set `behavior=BLOCKING` in the function declaration so the model waits. For read tools non-blocking is fine and helps latency; if replies sound odd, switch all to BLOCKING.
- Proactive audio always on; affective dialog removed (do not set `enable_affective_dialog`).
- `send_client_content` can be used any time with explicit roles; `turn_complete=true` **interrupts** active generation. For injecting stage cards use `turn_complete=False` (context only), and never inject while the model is speaking unless intended.
- Audio is the response modality; enable `output_audio_transcription` and `input_audio_transcription` to get transcripts for the UI, guard, and logs.
- If you end up on `gemini-live-2.5-flash-native-audio`, features differ (e.g. thinking options, affective dialog); keep a small adapter in `live_session.py` so only one function builds the config.

## 7. Cost tracking
Read `usage_metadata` from server messages when present (prompt/response token counts, by modality). Compute Rs per call = sum(tokens x rate) x USD_INR. Keep rates in `config.py` (confirm on Google's current pricing page, as `gemini-3.8-live` rates were not verified; the draft deck used Gemini 2.5 Flash Live rates: audio in $3/M, audio out $12/M, text in $0.50/M, text out $2/M, and $1 = Rs 88). Show "cost this call" in the UI and on the dashboard. Report measured, not assumed, numbers.

## 8. Retrieval design
- Chunk each `data/knowledge/*.md` by `[[PAGE n]]` markers (one chunk per page, keep `doc`, `page`, `machine`, `alarm_codes` metadata). Chunks are English; the user queries in Tamil/Tanglish, so embed with a multilingual embedding model and also pass alarm code and machine as filters.
- `search_machine_manuals(query, machine_id?, alarm_code?)` returns top 3 chunks, each trimmed to under 200 words, with `doc`, `page`, `score`. The agent speaks in the user's language but quotes doc/page in the form "Manual ACME-VMC-850, page 12".
- Debrief ingestion adds a chunk with `source="debrief"` and tags (machine, alarm), so the same alarm query finds it next time (the "learn" demo moment).

## 9. Security / privacy notes
No real plant data. No PII beyond technician first name. Don't log raw audio by default. Rate-limit the public URL and add the budget alert. Don't commit service-account keys.

## 10. Known risks and fallbacks
| Risk | Fallback |
|---|---|
| Model ID/access on Vertex (see 01 section 3) | Preflight; Model Garden; support ticket; AI Studio key as last resort (disclose) |
| Tamil quality uneven | Instruct "Tanglish: Tamil words in English letters, English technical terms"; test with 20 utterances in `04` |
| Echo/feedback | Earphones, echo cancellation in getUserMedia, RNNoise |
| Vector Search setup time | Use Option A (in-memory vectors) |
| Cost per call above budget | Short replies, compression, snapshots on demand |
