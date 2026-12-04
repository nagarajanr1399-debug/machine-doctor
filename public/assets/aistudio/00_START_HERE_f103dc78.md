# Machine Doctor: V1 Developer Handoff Kit

**Hackathon:** Build with Gemini (Hack2skill x Google Cloud x YourStory), Problem Statement 01.
**Team:** Techno Crackers. **Product owner:** Venket Raj S.
**Your job:** build V1 of the prototype and push it to a public GitHub repo. Venket will fork it and review it as V2.
**Hard deadline:** prototype due **Dec 6, 2026** (repo + live Cloud Run URL + deck + demo video). Plan for about two working days.

## What you are building (one paragraph)
Machine Doctor is a hands-free, Tamil/Tanglish-first voice and camera copilot for maintenance technicians in small factories. A technician shows the alarm screen to the phone camera and talks. The agent (Gemini Live, native audio) reads the alarm, speaks the safety lock-out steps first, guides the fix step by step from manuals with page citations, checks spare-part stock, and raises a work order only after reading it back and hearing "yes". After the repair, a senior's spoken debrief is saved and becomes searchable. A supervisor dashboard shows every action, latency and cost.

## Read in this order
1. `INDEX.md` (2 minutes, map of every file)
2. `01_SETUP_GUIDE.md` (GCP project, APIs, **model-ID preflight**, local run, Cloud Run)
3. `02_ARCHITECTURE.md`
4. `03_BUILD_PROMPTS.md` (paste these into your AI coding agent, in order, P0 to P10)
5. `04_AGENT_PROMPTS.md` and `tools/tool_schemas.json` (the runtime agent's brain)
6. `data/` (mock backend + synthetic manuals to ingest)
7. `06_DEMO_SCRIPT.md`, `07_ACCEPTANCE_CHECKLIST.md`
8. `08_REFERENCES.md` (verified links and what is NOT verified)

If you use an AI coding agent (Claude Code, Gemini CLI, Cursor, etc.), give it `AGENTS.md` first.

## Non-negotiables (judges check these)
- Native speech-to-speech Gemini Live. **No STT -> LLM -> TTS cascade.**
- Barge-in works (technician can interrupt mid-answer).
- Tamil, Tanglish and English in one session, with background noise in the demo.
- At least 2 real tool calls (we have 4), one backend write after spoken read-back confirmation.
- Latency visible on screen. Cost per call visible on screen (from `usage_metadata`).
- Answers grounded in the manuals with page citations. When unsure: say so and escalate.
- Public GitHub repo, live Cloud Run URL, uninterrupted demo video.

## Three things that will bite you (read before starting)
1. **The Live model ID is moving.** In our research (Dec 4, 2026) the Gemini API docs list `gemini-3.8-live` as the stable model, and third-party posts say the older Vertex model `gemini-live-2.5-flash-native-audio` retires **Dec 13, 2026**. Google's Vertex pages could not be read by our tooling, and a community thread reports `gemini-3.8-live` returning "no access" on Vertex for some projects. So: **run `scripts/preflight_live_model.py` first** and put the working model ID in `.env`. Never hard-code it.
2. **`gemini-3.8-live` changes defaults:** function calls are non-blocking by default, no `thinking_config`, proactive audio always on, `send_client_content` with `turn_complete=true` interrupts the model. See `02_ARCHITECTURE.md` section 6.
3. **All manuals in `data/knowledge/` are synthetic** (fictional machine "Acme VMC-850"). Do not present them as real OEM content. If you have a real public manual you may legally use, add it as an extra source and label it.

## What to send back to Venket
Push to GitHub and share the link. Include in the README of the repo: the model ID that worked, the region, measured p50/p95 latency, measured cost per call, and a list of anything you could not finish (see `07_ACCEPTANCE_CHECKLIST.md`, section "Handback").
