# AGENTS.md: instructions for an AI coding agent building Machine Doctor V1

You are building a hackathon prototype. Follow `03_BUILD_PROMPTS.md` one prompt at a time; after each, run its "Done when" checks before moving on.

## Rules
- Python 3.12, FastAPI, `google-genai` SDK (Vertex mode: `genai.Client(vertexai=True, project=..., location=...)`). Frontend: plain HTML/JS/Web Audio (no framework build step).
- The Live model ID, project, region come from `.env` (`LIVE_MODEL`, `GCP_PROJECT`, `GCP_LOCATION`). Never hard-code them.
- No STT/TTS cascade. Audio goes browser -> your WebSocket -> Gemini Live -> back. Input PCM 16-bit 16 kHz mono; output PCM 16-bit 24 kHz (verify at preflight).
- Do not send `thinking_config`/`thinking_level` for `gemini-3.8-live`.
- Write tools (`create_maintenance_work_order`, `ingest_technician_debrief`) must be refused by the server unless a spoken-confirmation flag was set by the confirmation guard (see 02_ARCHITECTURE.md section 5). Never rely on the model alone.
- Keep the system prompt under 500 tokens. Stage prompt cards are separate (04_AGENT_PROMPTS.md).
- Never invent manual content. Retrieval returns only text from `data/knowledge/`.
- No secrets in the repo. Use Secret Manager / env vars. `.env` is git-ignored; commit `.env.example`.
- If something in this kit contradicts the official Google docs you can read, trust the docs, fix the code, and note it in `NOTES_FOR_REVIEWER.md` in the repo.
- Commit small, with clear messages. Keep a `CHANGELOG.md`.
- All sample data is mock/synthetic. Label it as such in the UI footer.
