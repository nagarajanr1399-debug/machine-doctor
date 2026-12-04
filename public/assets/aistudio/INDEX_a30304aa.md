# INDEX: file-by-file summary (for a reviewing AI/agent)

Kit for building **Machine Doctor V1**, a Tamil/Tanglish voice+camera maintenance copilot (Gemini Live native audio, FastAPI on Cloud Run, 4 tools, RAG over manuals). Audience: a developer or coding agent. Reviewer should check each file against the criteria noted.

| File | What it is | Review it for |
|---|---|---|
| `00_START_HERE.md` | Entry point: product summary, reading order, non-negotiables, top 3 risks, handback list | Is the scope clear and achievable by Dec 6? |
| `AGENTS.md` | Rules for an AI coding agent (stack, no cascade, write-guard, no secrets) | Do rules match hackathon requirements? |
| `01_SETUP_GUIDE.md` | GCP project, APIs, auth, Live model-ID preflight, local run, Cloud Run deploy, Vector Search/Firestore options | Are commands plausible and is the model-ID risk handled? |
| `02_ARCHITECTURE.md` | Components, data flow, session lifecycle, confirmation guard, latency/cost instrumentation, `gemini-3.8-live` behaviour notes, risks | Is the design minimal, safe and demo-able? |
| `03_BUILD_PROMPTS.md` | Prompts P0-P10 to paste into a coding agent, each with Done-when checks | Order/dependencies, testability |
| `04_AGENT_PROMPTS.md` | Runtime agent: system prompt (<500 tokens), 4 stage prompt cards, language and safety rules, escalation lines, test utterances | Safety-first, grounding, Tanglish quality |
| `tools/tool_schemas.json` | Function declarations for the 4 tools (JSON schema) | Match to the draft submission's tool list |
| `data/machines.json`, `data/spare_parts.json`, `data/work_orders_seed.json` | Mock backend seed (Firestore or in-memory) | Realism, consistency with manuals |
| `data/knowledge/*.md` | **Synthetic** manuals/SOP with `[[PAGE n]]` markers + a seed debrief | Chunkable by page; no fake real-OEM claims |
| `scripts/preflight_live_model.py` | Tries candidate Live model IDs/regions and does a text round-trip | Correct SDK usage |
| `scripts/validate_data.py` | Checks that parts/machines referenced in manuals exist in data | Data integrity |
| `06_DEMO_SCRIPT.md` | Timed demo video script (Tanglish lines, barge-in, noise, tools) | Covers every PS 01 demo item |
| `07_ACCEPTANCE_CHECKLIST.md` | Pass/fail checklist mapped to PS 01 judging items, plus handback | Complete and measurable |
| `08_REFERENCES.md` | Links with verification status and what is unverified | Honesty about uncertainty |
| `09_V2_REVIEW_GUIDE.md` | What Venket/reviewer will check in V1 and likely V2 backlog | Alignment with roadmap |

Known gaps (stated, not hidden): Vertex AI docs for `gemini-3.8-live` (regions, access, languages, voices, pricing) could not be read; Tamil support and exact voice names must be confirmed in preflight. Cost figures from the draft deck are estimates until measured.
