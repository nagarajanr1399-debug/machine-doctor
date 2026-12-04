# 03: Build Prompts (paste into your AI coding agent, in order)

How to use: start the agent in an empty repo with this kit's `AGENTS.md`, `02_ARCHITECTURE.md`, `04_AGENT_PROMPTS.md`, `tools/tool_schemas.json` and `data/` copied in (or readable). Paste one prompt at a time. Do not move on until "Done when" passes. Commit after each prompt.

---
## P0: Scaffold and config
```
Create a Python 3.12 FastAPI project "machine-doctor" following the layout in 02_ARCHITECTURE.md section 2. Add requirements.txt (fastapi, uvicorn[standard], google-genai, google-cloud-firestore, numpy, pydantic-settings, python-dotenv), .env.example (GCP_PROJECT, GCP_LOCATION, LIVE_MODEL, EMBED_MODEL, USD_INR=88, DEMO_ACCESS_CODE), config.py reading env, a /healthz route, Dockerfile (python:3.12-slim, uvicorn on $PORT), .gitignore (.env, .venv, __pycache__). Do not hard-code model IDs or project IDs.
```
Done when: `uvicorn app.main:app` runs, `/healthz` returns ok, container builds.

## P1: Live session core (audio only, no tools yet)
```
Implement app/live_session.py and the /ws/session WebSocket. Use google-genai with genai.Client(vertexai=True, project, location) and client.aio.live.connect(model=LIVE_MODEL, config=LiveConnectConfig(...)). Config: response_modalities=["AUDIO"], system_instruction from 04_AGENT_PROMPTS.md (SYSTEM PROMPT), input_audio_transcription and output_audio_transcription enabled, speech_config with a prebuilt voice name from env VOICE_NAME (default none), context_window_compression=ContextWindowCompressionConfig(sliding_window=SlidingWindow()), session_resumption=SessionResumptionConfig(handle=...). Do NOT set thinking_config. Browser protocol over the WebSocket: binary frames = PCM16 16k mic audio in / PCM16 24k model audio out; JSON text frames for events: transcript_user, transcript_agent, interrupted, tool_event, stage, latency, cost, error. Forward mic audio with session.send_realtime_input(audio=types.Blob(data=..., mime_type="audio/pcm;rate=16000")). On server_content.interrupted send {"type":"interrupted"}. Handle go_away by reconnecting with the last resumption handle. Keep everything model-specific inside one build_config() function.
```
Done when: speaking to it locally gets a spoken reply; talking over it stops playback within about 300 ms; transcripts appear.

## P2: Browser client
```
Build static/index.html + app.js + audio-worklet.js (no frameworks). Features: big "Tap once, then just talk" button; getUserMedia audio with echoCancellation/noiseSuppression; AudioWorklet that downsamples to 16 kHz PCM16 and sends 20-40 ms chunks; playback queue for 24 kHz PCM16 that flushes instantly on {"type":"interrupted"}; camera preview with a "Show screen" button that sends one JPEG frame (max 1024 px, quality 0.7) as a JSON/binary message the server forwards via send_realtime_input(video=Blob(mime_type="image/jpeg")); transcript panel (user + agent); safety checklist tiles (E-stop, Isolator OFF, Lock & tag) that the server updates; citation chip showing "Manual, page N"; latency and cost tiles. Mobile-first, large touch targets, Tamil-capable font (Noto Sans Tamil).
```
Done when: works on a phone over HTTPS (use a tunnel or deploy early), Tamil text renders, playback flushes on barge-in.

## P3: Mock backend + seed data
```
Implement app/store.py with a Store interface and two backends: InMemoryStore (default) and FirestoreStore (if FIRESTORE=1). Seed from data/machines.json, data/spare_parts.json, data/work_orders_seed.json. Methods: get_machine(id), find_part(query|part_no), reserve_part?, create_work_order(...)->WO id like "WO-0043" (continue numbering from the seed), save_debrief(...), list_events(). Add scripts/seed_firestore.py. Write pytest tests for each method.
```
Done when: tests pass; `python scripts/validate_data.py` passes.

## P4: RAG over synthetic manuals
```
Implement app/rag.py. Parse each file in data/knowledge/*.md: read the front-matter-style header lines (doc_id, title, machine_id, synthetic) and split on [[PAGE n]] markers into one chunk per page with metadata (doc_id, page, machine_id, alarm_codes extracted from a line starting "Alarms:" if present). Embed chunks with the Vertex embedding model in EMBED_MODEL via google-genai (client.models.embed_content); cache vectors to .cache/embeddings.json keyed by content hash. search(query, machine_id=None, alarm_code=None, k=3) = cosine similarity, boost chunks whose alarm_codes include alarm_code, filter by machine_id when given, trim text to 200 words, return [{doc_id,page,score,text,source}]. Include a debrief chunk type added at runtime. Provide scripts/ingest.py to prebuild the cache. Tests: query "spindle overload alarm 2001" must return ACME-VMC-850 page with the overload procedure first.
```
Done when: tests pass; p95 search under 150 ms excluding embedding call (embedding the query adds latency, measure it and report).

## P5: Tools + registry + confirmation guard
```
Implement app/tools/* and app/guard.py exactly per tools/tool_schemas.json and 02_ARCHITECTURE.md section 5. Registry maps function name -> async handler, measures latency, emits tool_event to the dashboard bus. Guard: pending_write tracking, args hash, yes-intent detection for English/Tamil/Tanglish (include examples: yes, ya, aama, ஆமா, sari, சரி, confirm, ok pannunga, podunga), refuse write tools without confirmation, refuse create_maintenance_work_order if loto_confirmed is false and priority != "emergency_stop" (explain why in the result). Unit-test the guard with at least 15 utterances including negatives ("illa", "wait", "VMC-3 not VMC-2") that must NOT confirm.
```
Done when: tests pass.

## P6: Wire tools + stages into the live loop
```
In live_session.py declare tools from tools/tool_schemas.json (write tools behavior BLOCKING; read tools may be NON_BLOCKING). Handle message.tool_call.function_calls: run via registry, reply with session.send_tool_response(function_responses=[types.FunctionResponse(id=fc.id, name=fc.name, response=result)]). Implement stages.py: DIAGNOSE -> FIX -> CLOSEOUT -> DEBRIEF with the prompt cards from 04_AGENT_PROMPTS.md, injected via send_client_content(turns=[Content(role="user", parts=[Part(text=card)])], turn_complete=False) at the transitions defined in 04. Send stage events to the browser. Track loto_confirmed from the guard.
```
Done when: scripted voice run reaches work order creation only after read-back and "yes"; refusing to confirm leaves no WO.

## P7: Metrics + supervisor dashboard
```
Implement app/metrics.py and static/dashboard.html. Per turn: latency (last user speech end -> first model audio byte), tool latency, token usage from usage_metadata by modality, cost in Rs using rates in config.py. Dashboard (SSE or WebSocket): live action log table (time, tool, result summary, ms), p50/p95 latency, cost this call, escalations, work orders list, stage. Add /api/metrics/export (JSON) for the deck. Persist per-call summaries.
```
Done when: dashboard updates live during a call; export has real numbers.

## P8: Hardening
```
Add: reconnect on go_away using resumption handle; graceful error UI; rate limit + DEMO_ACCESS_CODE gate on /ws/session; max call length 10 min with warning; structured logging to Cloud Logging; "no match" and "low confidence" escalation path; camera frames only on demand; image size cap. Add a /api/selftest route that runs P3-P5 checks.
```
Done when: killing the network for 5 seconds recovers or shows a clear message.

## P9: Deploy
```
Write deploy.sh using `gcloud run deploy --source .` per 01_SETUP_GUIDE.md section 6, with a dedicated service account and least-privilege roles, min-instances 1, timeout 3600, session affinity. Add README "Deploy" section and a Cloud Build-free fallback using docker build/push. Output the service URL.
```
Done when: public HTTPS URL passes the smoke test on a phone.

## P10: Docs, demo prep, handback
```
Write the repo README (what it is, architecture picture, setup, model ID/region that worked, how to run tests, how to deploy, known limitations, metrics measured), NOTES_FOR_REVIEWER.md (deviations from the kit, anything unverified, TODOs), and docs/METRICS.md with measured p50/p95 latency, tokens and Rs per call over at least 10 calls. Add a "Demo mode" toggle that plays the demo noise bed (data/ has no audio; use any royalty-free factory noise file stored in static/ and credit it) so the video shows noise handling. Do not claim any number you did not measure.
```
Done when: `07_ACCEPTANCE_CHECKLIST.md` passes and handback section is filled.
