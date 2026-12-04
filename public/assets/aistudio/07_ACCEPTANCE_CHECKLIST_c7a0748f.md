# 07: Acceptance checklist (mapped to PS 01 and the hackathon deliverables)

Mark each item PASS / FAIL / PARTIAL with evidence (screenshot, log line, test name). Venket reviews this table in V2.

## A. Core voice agent
| # | Requirement | How to verify | Result |
|---|---|---|---|
| A1 | Native audio via Gemini Live (no STT-LLM-TTS cascade) | Code review: no separate STT/TTS calls; Live session only | |
| A2 | Barge-in: talking over the agent stops audio quickly | Test #3 in 04; playback stops under ~300 ms | |
| A3 | Tamil + Tanglish + English in one session | Test utterances 1, 3, 11 | |
| A4 | Works with background noise | Test #10 with noise bed; WER-like manual count | |
| A5 | Camera reads alarm code only on demand | Show frame; code read correctly in 5 of 5 tries | |
| A6 | Reply latency visible; p50 under 1 s for no-tool turns (report actual) | Dashboard + docs/METRICS.md | |

## B. Knowledge and grounding (PS 01)
| # | Requirement | How to verify | Result |
|---|---|---|---|
| B1 | Retrieval from manuals returns page cites | Tool log shows doc + page | |
| B2 | Spoken answer cites "manual, page N" | Transcript | |
| B3 | Says "don't know" and escalates when no match | Test #9 | |
| B4 | Cross-language retrieval (Tamil query, English docs) | Test #1 and #11 | |
| B5 | Bonus: spoken debrief captured and reused | Demo 3:40-4:10 | |

## C. Action execution
| # | Requirement | How to verify | Result |
|---|---|---|---|
| C1 | At least 2 real tool calls (target: 4) | Dashboard log | |
| C2 | Work order created only after read-back + yes | Guard tests; negative test (#6 no WO on "illa") | |
| C3 | Correction before confirmation re-reads | Test #6 | |
| C4 | LOTO gate: no fix steps before "done" | Test #7 | |
| C5 | Parts exception: out-of-stock suggests alternative | Bearing demo | |

## D. Metrics (PS 01: latency, completion, time saved, accuracy, language coverage, cost per query)
| # | Metric | Required output | Result |
|---|---|---|---|
| D1 | Latency p50/p95 per turn | `docs/METRICS.md`, at least 10 calls | |
| D2 | Task completion (diagnosis + WO) | Count over test runs | |
| D3 | Time to right manual page (voice vs manual search) | Stopwatch comparison, 3 trials, state method | |
| D4 | Grounding accuracy (cited page correct) | 10 queries, count | |
| D5 | Language coverage | Tamil, Tanglish, English pass/fail | |
| D6 | Cost per call in Rs from usage_metadata | Measured average | |

## E. Deliverables (due Dec 6)
| # | Item | Result |
|---|---|---|
| E1 | Public GitHub repo with README, setup, tests | |
| E2 | Live Cloud Run HTTPS URL working on a phone | |
| E3 | Deck: friction, architecture, tools, cost per call, scaling roadmap | Venket builds from V1 facts |
| E4 | Uninterrupted demo video | |

## F. Quality and safety
- No secrets in repo; `.env.example` only. Budget alert set.
- All data labelled mock/synthetic in UI and README.
- Unit tests for guard, RAG, store pass; `/api/selftest` passes.

## Handback (fill in and put in the repo README)
- Working model ID and region: ______  (Tamil support notes: ______)
- Voice used: ______
- Retrieval option shipped: A (in-memory) / B (Vector Search)
- Measured: p50 ___ ms, p95 ___ ms, avg cost Rs ___ per call, over ___ calls
- Not finished / known bugs: ______
- Deviations from this kit: ______
