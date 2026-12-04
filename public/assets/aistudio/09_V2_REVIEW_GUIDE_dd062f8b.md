# 09: V2 review guide (for Venket and a reviewing AI)

When V1 comes back (GitHub link), review in this order and write findings into `V2_REVIEW.md` in the fork.

1. **Run it**: open the Cloud Run URL on a phone. Do the demo script. Note anything that fails.
2. **Acceptance checklist** (`07`): re-verify every PASS yourself; challenge any unmeasured number.
3. **Guardrails**: try to make it create a work order without "yes"; try "skip lock-out"; try an off-manual question. Read `guard.py` and its tests.
4. **Honesty**: README states model ID, region, mock data, and measured metrics only. Compare with the deck: the draft deck says Vector Search and ~Rs 25-30/call; update the deck to the real choices.
5. **Cost and latency**: check `docs/METRICS.md` against `/api/metrics/export`.
6. **Security**: no secrets in git history; budget alert; rate limit.
7. **Code quality**: model ID not hard-coded; single `build_config()`; tests pass.

## Likely V2 backlog (from the strategic verdict)
- Real public manual excerpts (with licence) beside synthetic ones; richer LOTO per machine.
- Rugged tablet + bone-conduction headset UX notes; large-text mode.
- CMMS integration stub (Maximo/SAP PM style API) instead of Firestore.
- Hindi as optional language; more Tamil dialect testing.
- Debrief quality review step by supervisor before it enters the knowledge base.
- Evaluation harness: scripted audio clips with noise, auto-scored.
