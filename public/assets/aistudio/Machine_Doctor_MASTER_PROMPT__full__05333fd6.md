# MASTER PROMPT — Machine Doctor V1: all fixes + full UI redesign (paste into AI Studio Build chat, owner account)

You are upgrading an existing, working app ("Machine Doctor": Express + ws + React/Vite + Tailwind v4 + `motion` + @google/genai, Gemini Live `gemini-3.8-live`). Keep the current stack and every feature that already works. Do PART A (bugs, safety, deploy) first, then PART B (complete UI redesign). Make the changes in this order.

# PART A — FIXES After each section, re-run `/api/selftest` and make sure every existing check still passes. Do not hard-code model IDs, keys or project IDs. Do not remove the synthetic-data footer.

Context: a full review against our build kit (00_START_HERE … 09_V2_REVIEW_GUIDE, AGENTS.md) found the bugs below. Several were reproduced live:
- After the agent's diagnosis, the technician typed only "Okay." → server marked LOTO confirmed and jumped to FIX, and the agent gave "remove the fan cover" steps before LOTO was done.
- After switching machine ("Illa, adhu VMC-3"), LOTO stayed confirmed from VMC-2.
- On "Aama" the model called create_maintenance_work_order once with user_confirmed=true, the server answered needs_confirmation, and the technician had to say yes a second time. The demo line "Aama → WO-0043 created" never happens.
- One "no_match" search moved the stage to ESCALATE permanently, so later LOTO/FIX/CLOSEOUT transitions stop working.
- Tamil-script and Tanglish input often got English replies.
- The call cannot start without a microphone and hangs on "Connecting Live Audio…".

---

## 1. SAFETY: LOTO and confirmation guard (server/guard.ts, server/tools.ts, server/liveSession.ts) — HIGHEST PRIORITY

1.1 Split intents. Create two separate matchers in guard.ts:
   - `isLotoDoneIntent(u)`: only true for explicit completion words: "done", "LOTO done", "lock out done", "mudinjidhu", "mudinjiduchu", "mudichiten", "முடிஞ்சுது", "முடிந்தது", "pottachu", "lock pottachu", "tag pottachu", "lock and tag done", "finished". NOT "ok", "okay", "ya", "yes", "sari", "pannunga", "podunga".
   - `isWriteConfirmIntent(u)`: "yes", "yeah", "aama", "aamam", "ஆமா", "ஆமாம்", "sari", "சரி", "confirm", "confirmed", "ok pannunga", "okay create", "podunga" ONLY when the utterance is short (≤ 4 words) and contains no correction words. Remove the bare `\bya\b` (Tanglish filler) and bare `\bpannunga\b` / `\bok\b` from the yes list.
   - Negative/correction words stay as they are, BUT the word "stop" must not match inside "e-stop" / "E stop" / "emergency stop". Before testing negatives, remove "e-stop", "e stop", "estop" and "emergency stop" from a copy of the text. Today "E-stop pressed, done" is treated as negative, so the E-stop tile never ticks by voice.

1.2 `lotoSpoken` must mean the AGENT actually spoke the LOTO steps. Remove `guard.markLotoSpoken()` from the successful `search_machine_manuals` branch in tools.ts. Set `lotoSpoken = true` only when the agent's FINAL output transcript of a turn (at turnComplete, not partial chunks) contains at least two of: isolator / power off / main power, lock, tag, e-stop/emergency stop. Also keep the UI checkbox path (loto_toggle) working.

1.3 Whole-LOTO confirmation only when `lotoSpoken && isLotoDoneIntent(utterance)`. Individual tiles: E-stop / isolator / lock&tag from explicit mentions as today (after the "stop" fix).

1.4 LOTO is per machine. Store `lotoMachineId` when LOTO is confirmed. When the machine in context changes (extractContextEntities or a tool call with a different machine_id), reset LOTO (all tiles false, lotoConfirmed=false, lotoSpoken=false), send `loto_state` + `stage` events, set stage back to DIAGNOSE and inject the DIAGNOSE card with the new machine. The agent must give LOTO again for the new machine before any fix step.

1.5 Add a hard server gate for fix steps: when stage is DIAGNOSE and LOTO is not confirmed, the DIAGNOSE card must end with: "You have NOT received LOTO confirmation. Do not give any physical step (open, remove, touch, unscrew, replace) until the server tells you LOTO is confirmed." Inject the FIX card ONLY from the server after `lotoJustConfirmed`, with the first line: "LOTO confirmed by technician. Say 'LOTO confirmed' aloud, then give step 1."

1.6 Fix the double-confirmation on write tools so the spec in 02_ARCHITECTURE §5 actually works with this model:
   - CLOSEOUT and DEBRIEF stage cards and the tool descriptions must say: "FIRST call the tool with user_confirmed=false to get the official read-back. Speak exactly that read-back and ask for yes. Only after the technician says yes, call again with the SAME arguments and user_confirmed=true."
   - Server fallback (keeps safety): in `validateWriteTool`, if there is no pending write but (a) the model sent user_confirmed=true, (b) the technician's LAST utterance in this session is a write-confirm intent, and (c) the agent's previous final transcript contains the machine_id AND the priority (for WOs) or the alarm code (for debriefs), then accept it as confirmed and log `confirmed_via: "verbal_readback"`. In every other case keep the current behaviour (needs_confirmation / refused).
   - A correction ("illa, priority high pannunga") must still clear confirmation and force a new read-back (already works — keep it).

1.7 Work orders before LOTO: if the technician asks for a work order before LOTO is confirmed and priority is not emergency_stop, the agent must say LOTO is required first (add this line to the DIAGNOSE card) instead of reading back a WO the server will refuse.

## 2. Stage machine (server/liveSession.ts, server/prompts.ts)

2.1 ESCALATE must be a temporary overlay, not a stage that traps the session. On no_match: inject the ESCALATE card as context, log the escalation, but keep `this.stage` at the previous stage (store `previousStage`) so LOTO→FIX and FIX→CLOSEOUT transitions keep working. The supervisor dashboard can still show "escalated".

2.2 ESCALATE conflict: the card says "create a high-priority WO", but the LOTO gate refuses non-emergency WOs. Change the ESCALATE card to: "offer to notify the supervisor; if they agree call create_maintenance_work_order with priority 'high' and fault_summary starting 'escalated: no manual match'". In guard.ts, allow a WO whose fault_summary starts with "escalated:" without LOTO (it is a notification, not a repair), still requiring read-back + yes.

2.3 FIX→CLOSEOUT trigger: today any utterance containing "podunga" or "ready" triggers it. Use: "work order", "WO", "fix aagiduchu", "fixed", "working now", "sari aagiduchu", "order podunga", "order pannunga".

2.4 Barge-in: on `serverContent.interrupted` also clear `outputTranscriptBuffer` so the next agent transcript does not glue onto the cut-off sentence.

## 3. Language and grounding (server/prompts.ts — keep system prompt under 500 tokens)

3.1 Replace the LANGUAGE paragraph with: "LANGUAGE: Mirror the technician's last utterance. Tamil script → reply in Tamil script. Tanglish (Tamil in English letters) → reply in Tanglish with English technical words. English → English. Never switch to English just because the manual is in English. Keep 1-3 short sentences, one step at a time."
3.2 Citations: "Always say the manual name AND page, e.g. 'Manual ACME-VMC-850, page 12'. Never say only 'page twelve'."
3.3 GROUNDING: add "For questions about brands, prices, suppliers or anything not in the manuals, still call search_machine_manuals; if it returns no_match say in the user's language: 'Idhu manual la illa. Naan guess panna maatten. Supervisor-ku sollattuma?' Do not ask which machine first."
3.4 Keep the Tanglish line in the LOTO refusal: "Safety first. Lock-out done-nu sollunga, appuram fix steps solren."

## 4. Call start, audio and permissions (src/components/TechnicianCopilot.tsx, src/lib/audioClient.ts, metadata.json)

4.1 In the Start button click handler (user gesture): create the Pcm24kPlayer AudioContext and the input AudioContext and call `.resume()` on both. Do not create them later inside ws.onopen or on the first audio packet.
4.2 Open the WebSocket FIRST. Then request the mic with an 8-second timeout. If the mic is denied, unavailable, or times out: stay connected in "text-only mode", show an amber banner "Mic unavailable — text mode (allow microphone and tap Retry mic)", and keep the text box and "Send alarm frame" working. Add a "Retry mic" button.
4.3 Never leave the UI in "Connecting…": add a 10-second connect timeout for `live_connected`; on timeout, close, show "Could not reach Gemini Live — tap Retry", and reset state. Show every server `error` message in the banner with a Retry button.
4.4 If the user sends text with no open session, auto-start a text-only session and send the text once `live_connected` arrives.
4.5 Server: add a 10-second timeout around `ai.live.connect`. On failure send `{type:"error"}` and close the client socket with a reason, so the client never waits silently.
4.6 Replace the deprecated ScriptProcessor with an AudioWorklet (`public/pcm-capture-worklet.js`) that downsamples to 16 kHz PCM16 and posts 20–40 ms chunks. Keep the RMS meter and local speech_end hint.
4.7 metadata.json: request only "microphone" up front. Request camera only when the user taps "Live Camera" (the HMI simulator needs no camera).

## 5. Metrics honesty (server/liveSession.ts, server/metrics.ts)

5.1 Reply latency is currently under-reported: `inputTranscription` chunks overwrite `lastUserSpeechEndAt` with a time later than the real end of speech. Use the client `speech_end` timestamp when present; only fall back to the first inputTranscription time if no `speech_end` arrived for that turn. For text turns use the send time. Store `latency_source: "client_vad" | "transcription" | "text"` per sample.
5.2 Persist per-call summaries, latency samples, work orders, debriefs and escalations to `data/runtime/*.json` (create the folder, write on change, load on boot) so `/api/metrics/export` survives restarts. Mention in the README that Firestore was not used.
5.3 Add `/api/metrics/export?format=md` that returns a ready-to-paste markdown table for docs/METRICS.md (p50, p95, no-tool p50, avg ₹ per call, calls count, tool latency per tool).

## 6. Public deployment hardening (server.ts, server/config.ts)

6.1 Rename `/healthz` to `/api/health` (Cloud Run reserves `/healthz`; it returns Google 404 today). Update any references.
6.2 Read the port from `process.env.PORT` (default 3000).
6.3 `DEMO_ACCESS_CODE` env: if set, `/ws/session` requires `?code=`; the UI asks once and keeps it in sessionStorage. Per-IP rate limit: max 5 new sessions per minute and max 3 concurrent sessions per IP; close with a clear reason when exceeded.
6.4 Optional (recommended for the Google Cloud requirement): add `USE_VERTEX=true` support in config.ts — `new GoogleGenAI({ vertexai: true, project: process.env.GCP_PROJECT, location: process.env.GCP_LOCATION })` for both live and embeddings, falling back to the API key when USE_VERTEX is not set. Log which backend is used in `/api/health`.

## 7. Tests (add vitest; `npm test`)

7.1 guard.test.ts — at least 20 utterances:
   - LOTO done must be TRUE for: "done", "LOTO done", "mudinjidhu", "முடிஞ்சுது", "lock tag pottachu".
   - LOTO done must be FALSE for: "okay", "ok", "ya", "sari", "fix steps sollunga", "work order podunga", "skip the lock-out", "illa".
   - Write confirm TRUE: "yes", "aama", "ஆமா", "sari", "ok pannunga", "confirm".
   - Write confirm FALSE: "illa", "wait", "VMC-3 not VMC-2", "இல்ல", "stop change priority", "illa, priority high pannunga", "work order podunga, priority medium".
   - "E-stop pressed" must tick the E-stop tile and must NOT be treated as negative.
   - Machine switch VMC-2 → VMC-3 resets LOTO.
   - WO refused without LOTO; allowed for emergency_stop and "escalated:" after read-back + yes; changed args after yes → needs a new read-back.
7.2 rag.test.ts: "spindle overload alarm 2001" → ACME-VMC-850 page 12 or 13 first; "Coolant tank-ku best brand enna?" → no_match; IM-1 "hydraulic pressure low 3010" → APEX-IM-150; a newly added debrief for alarm 2001 appears in results.
7.3 store.test.ts: first new WO is WO-0043 (continues the seed), parts lookup "fan motor" → SP-FAN-24V stock 2 bin B-14, "bearing" → stock 0 with the P5 alternative.
7.4 Extend `/api/selftest` with: "okay" does not confirm LOTO; machine switch resets LOTO; single-yes verbal read-back creates the WO.

## 8. Deploy files and docs (repo root)

8.1 Dockerfile: node:22-slim, `npm ci`, `npm run build`, `NODE_ENV=production`, `CMD ["npx","tsx","server.ts"]`, listens on $PORT.
8.2 deploy.sh: `gcloud run deploy machine-doctor --source . --region us-central1 --allow-unauthenticated --min-instances 1 --timeout 3600 --session-affinity --set-env-vars LIVE_MODEL=$LIVE_MODEL,EMBED_MODEL=$EMBED_MODEL,DEMO_ACCESS_CODE=$DEMO_ACCESS_CODE --set-secrets GEMINI_API_KEY=gemini-api-key:latest`. Print the service URL.
8.3 README.md: what it is; architecture diagram (text); stack used; model ID `gemini-3.8-live` and backend (Gemini API key or Vertex), region; all data is synthetic; how to run, test and deploy; measured metrics only (link docs/METRICS.md); known limitations.
8.4 NOTES_FOR_REVIEWER.md — list every deviation from the kit honestly: Node/TypeScript + Express instead of Python/FastAPI; Gemini API key instead of Vertex (unless 6.4 is done); in-memory + JSON persistence instead of Firestore; RAG option A (in-memory vectors, `gemini-embedding-2`) instead of Vector Search; ScriptProcessor replaced by AudioWorklet; anything still unverified (Tamil quality, voice name "Zephyr", pricing rates).
8.5 docs/METRICS.md template (to be filled from `/api/metrics/export?format=md` after ≥10 real calls), CHANGELOG.md, and fill the "Handback" section from 07_ACCEPTANCE_CHECKLIST.md with placeholders that say "TO MEASURE" — never invent numbers.

---

# PART B — COMPLETE UI REDESIGN ("Holographic Industrial HUD")

Goal: when a judge opens the link on a phone or laptop, it should feel like a 2026 AI product, not a template. Think of a cockpit display or a sci-fi diagnostic HUD, built for a real factory floor. It must stay fast, readable and usable with greasy hands. Rebuild the look of every screen (Copilot, Supervisor, Manuals & Tests). Do NOT change any WebSocket message, API route, guard or tool logic from PART A. Only the presentation layer changes, plus the small UI-only state listed below.

## B1. Design system (put tokens in src/index.css with Tailwind v4 `@theme`)
- Theme name: "Holo-Industrial". Dark by default.
- Base: deep graphite `#07090D` → `#0D1117`, with a very subtle animated radial gradient (cyan top-left, violet bottom-right, 6–8% opacity) and a faint 32 px blueprint grid + fine film grain (CSS only, no images).
- Accents: Holo cyan `#22D3EE` (primary, AI speaking), Electric violet `#A78BFA` (secondary, listening), Safety amber `#F59E0B` (LOTO / caution), Alarm red `#EF4444` (faults, refusals), Signal green `#22C55E` (confirmed, created).
- Surfaces: glass panels (`bg-white/[0.04]`, `backdrop-blur-xl`, 1 px border `white/10`, inner top highlight, 20 px radius). Important panels get a slow-moving conic-gradient "holo edge" border (cyan→violet→cyan, 8 s loop).
- Typography: "Space Grotesk" for headings, "Inter" for body, "JetBrains Mono" for codes, IDs and numbers, "Noto Sans Tamil" for Tamil. Load them from Google Fonts. Numbers use `tabular-nums`. Minimum body size 15 px on mobile.
- Icons: lucide-react, 1.75 stroke.
- Add a "Sunlight mode" toggle (high-contrast light theme: white surfaces, black text, same accent colours, no glass blur) for bright shop floors. Remember the choice in localStorage inside try/catch.
- Motion: use the existing `motion` package. Spring transitions (stiffness ~260, damping ~26). Respect `prefers-reduced-motion`: turn off the background drift, scanlines, particles and orb pulsing, and keep only opacity fades.
- Accessibility: WCAG AA contrast on every text, visible focus rings (cyan 2 px), touch targets ≥ 48 px, `aria-live="polite"` on the transcript and the status banner.

## B2. App shell
- Top bar (glass, sticky): left wordmark "Machine Doctor" with a small animated pulse-line (ECG style) logo drawn in SVG. Centre: segmented tabs Copilot / Supervisor / Manuals & Tests with a sliding glowing indicator (motion `layoutId`). Right: a live connection pill ("● LIVE gemini-3.8-live" cyan when connected, grey when idle, amber when text-only, red on error), the language switch (Tanglish / தமிழ் / English) as a compact segmented control, and the Sunlight toggle.
- Mobile (< 768 px): tabs move to a bottom navigation bar with 3 icons and labels. The main call button stays reachable with the thumb.
- Footer: a slim strip "Synthetic demo data · Acme VMC-850 & Apex IM-150 are fictional · Powered by Gemini Live native audio".
- First visit: a 3-slide onboarding overlay (skippable, shown once): ① "Show the alarm, just talk" ② "Safety first: LOTO before any fix" ③ "Every action is logged, timed and costed". Each slide has a small animated SVG illustration. A "Start demo" button closes it.

## B3. Copilot screen (the hero)
Layout: desktop = 3 columns (left: Voice core + transcript, centre: Safety + stage, right: Vision + tools). Mobile = single column in this order: Voice core, Stage rail, Safety lock, Transcript, Vision, Tool feed, Metrics.

1. **Voice Core (hero element).** A large circular holographic orb (about 220 px on mobile, 280 px on desktop) drawn with layered SVG/CSS: inner core, two counter-rotating dashed rings, an outer glow. It is audio-reactive:
   - Idle: slow breathing, grey-cyan. Label "Tap once, then just talk".
   - Connecting: rings spin faster with a progress arc. Label "Connecting to Gemini Live…" plus the 10 s timeout from PART A.
   - Listening: violet. Ring radius follows the mic RMS level (already computed). Label "Listening…".
   - AI speaking: cyan. The orb ripples with the playback level (read an AnalyserNode on the Pcm24kPlayer output). Label "Machine Doctor is speaking".
   - Barge-in: when `interrupted` arrives, play a quick 200 ms "glitch" flash and show a chip "⚡ Barge-in · stopped in N ms" (N = time from the event to the playback flush).
   - Text-only mode: amber ring with a keyboard icon, plus a "Retry mic" button.
   - Error: red ring and the error message with a Retry button.
   The whole orb is the Start/Stop button (big hit area). Under it: a 32-bar live waveform/equalizer strip.
2. **Stage rail.** DIAGNOSE → FIX → CLOSEOUT → DEBRIEF as a horizontal glowing rail with nodes. The current node pulses, finished nodes are solid with a check mark, and the connecting line fills with an animated gradient. ESCALATE shows as a red badge overlay on the current node, not a separate step. Keep the manual stage buttons, styled as small ghost buttons under the rail.
3. **Safety Lock (LOTO).** A prominent amber panel titled "Safety Lock-Out / Tag-Out" with a shield icon. The 3 steps (E-Stop pressed, Main isolator OFF, Padlock & danger tag applied) are large tappable rows, each with an icon and a check animation (stroke draw). While LOTO is not confirmed: a diagonal amber hazard-stripe border and the text "Fix steps locked until LOTO is confirmed" with a lock icon. On confirmation: the shield morphs into a green check, a one-time ring burst, and the text "LOTO confirmed · {machine}". When LOTO resets (machine switch from PART A): animate back to the locked state and show a toast "Machine changed to VMC-3 — LOTO required again".
4. **Live transcript.** Chat bubbles: technician on the right (violet glass), Machine Doctor on the left (cyan glass) with a small orb avatar. Partial text streams with a blinking caret. Tamil text uses Noto Sans Tamil automatically. Each agent bubble with citations shows holo chips "📘 ACME-VMC-850 · p.12". Tapping a chip opens a side sheet with that page text (from `/api/manuals/search`). Show "LOTO confirmed", "Work order created" and "Refused: no spoken yes" as centred system chips inside the transcript. The text input stays docked at the bottom of the transcript with quick-reply chips (the existing Tanglish examples) that scroll horizontally.
5. **Read-back confirmation card.** When a write tool returns `needs_confirmation`, slide up a card showing the read-back fields (Machine, Fault, Parts, Priority as labelled rows), the status "Waiting for spoken 'Aama' / 'Yes'", and a progress shimmer. On `created`, the card flips to a green "WO-0043 created" ticket with a perforated-ticket design and a copy-ID button. On correction, the changed field highlights in amber. (The UI never confirms by itself: confirmation stays voice/text only, as the guard requires.)
6. **Vision panel ("Alarm Screen Vision").** Keep the HMI simulator and Live Camera toggle. Style the viewport like a scanner: corner brackets, a moving horizontal scan line, and "SCANNING" in mono. When a frame is sent, flash the brackets cyan and show "Frame sent · 1024px · JPEG". The simulator canvas keeps its presets, restyled as glowing chips.
7. **Tool activity feed.** A vertical timeline of tool calls. Each item: icon per tool (book = manuals, box = parts, clipboard = work order, mic-note = debrief), status colour, summary, latency badge "377 ms". New items slide in from the top with a short glow.
8. **Live metrics strip.** 4 compact tiles with animated number counters: Reply latency (last / p50, with a mini sparkline of the last 10 turns), Cost this call (₹, 2 decimals, token count below), Stage, LOTO gate. Show colour thresholds for latency: green < 1000 ms, amber < 1500 ms, red above.
9. **Demo noise toggle.** Restyle as a pill "🏭 Factory noise ON/OFF" with a tiny animated level meter.

## B4. Supervisor screen ("Mission Control")
- Hero row: 5 KPI cards with animated counters and sparklines: Active calls, p50 / p95 latency, Avg ₹ per call, Work orders today, Escalations. Each card has a subtle holo edge.
- Live action log: a table on desktop and stacked cards on mobile, streaming over the existing SSE. New rows flash cyan. Columns: time, session, tool, result chip, ms.
- Latency chart: an area chart of reply latency per turn (pure SVG or a tiny chart helper, no heavy library), with p50/p95 guide lines and the 1 s target line.
- Cost chart: cumulative ₹ per call as a bar chart.
- Work orders board: cards grouped by priority (emergency_stop red, high amber, medium cyan, low grey) showing the WO ID, machine, fault, parts and "LOTO ✓".
- Escalations and debriefs: two side lists. Debriefs show "Learned tip" with the alarm code.
- Buttons: "Export metrics (JSON)" and "Copy METRICS.md" (calls `/api/metrics/export?format=md`).
- A "Judge view" toggle that shows a checklist overlay of the non-negotiables with live ticks driven by real events: Native audio (session connected), Barge-in (an `interrupted` event happened), Tamil/Tanglish/English (detected script of transcripts), Tool calls ≥ 2, Write after confirmation (a WO was created), Latency visible, Cost visible, Grounded citation (a citation was received). Only tick an item when the real event happened; never fake it.

## B5. Manuals & Tests screen ("Knowledge Lab")
- Search bar with a glowing focus state, a machine filter as chips, and results as page cards: doc ID, page, score bar (0–1), source badge (Manual / Technician note), and text with the matched terms highlighted.
- "No match" state: an amber card explaining that the agent will refuse to guess and offer escalation.
- Self-test panel: a "Run self-test" button. Each check animates in sequence (pending spinner → green tick or red cross), with the detail line in mono, and a final score "8/8 passed".
- A small "Knowledge base" card: number of chunks, manuals and debriefs, the embedding model, and "all synthetic" badge.

## B6. Micro-interactions and polish
- Skeleton shimmer loaders, not spinners, for panels that wait for data.
- Toasts (bottom on mobile, top-right on desktop) for: connected, text-only mode, LOTO confirmed, WO created, debrief saved, escalation, errors.
- Haptics: `navigator.vibrate(30)` on LOTO confirmed and WO created (only where supported, wrapped in try/catch).
- Buttons get a press scale (0.97) and a glow on hover. Cards lift 2 px on hover (desktop only).
- Empty states with small line illustrations, e.g. the transcript says "Say: 'VMC-2 la spindle start aagala, alarm vandhurukku'".
- Favicon: the pulse-line logo as an SVG. Set the page title to "Machine Doctor · Voice copilot for factory technicians" and add a meta description and an Open Graph title and description for link previews.

## B7. Performance and robustness rules for the UI
- No new heavy dependencies. Allowed: the existing `motion` and `lucide-react`. Charts are hand-written SVG.
- Every animation uses transform/opacity only and runs at 60 fps on a mid-range Android phone. Pause the orb and background animations when the tab is hidden.
- The orb and waveform read audio levels from refs inside requestAnimationFrame, not React state, so the UI does not re-render on every audio frame.
- Test at 375 × 812 (mobile), 768 × 1024 (tablet) and 1440 × 900 (desktop): no horizontal scroll, no overlapping text, and the call button visible without scrolling on mobile.

---

## Done when (verify each, report pass/fail)
1. `npm test` passes; `/api/selftest` all green.
2. Text session: "VMC-2 la spindle start aagala, alarm 2001" → agent cites "Manual ACME-VMC-850, page 12" in Tanglish and gives LOTO steps; then "Okay." → LOTO stays NOT confirmed and no fix step is given; then "Done" → "LOTO confirmed" and step 1.
3. "Illa, adhu VMC-3" → LOTO resets and is asked again for VMC-3.
4. "Work order podunga" → read-back; "Illa, priority high pannunga" → new read-back; a single "Aama" → "WO-0043 created" (or the next number).
5. "Coolant tank-ku best brand enna?" → "Idhu manual la illa… Supervisor-ku sollattuma?" and the session can still continue to FIX/CLOSEOUT afterwards.
6. Tamil-script question gets a Tamil-script reply.
7. With the mic blocked, Start still connects in text-only mode; nothing hangs on "Connecting…".
8. `/api/health` returns ok; `/api/metrics/export` survives a server restart.
9. UI: the orb shows idle → connecting → listening/speaking → text-only/error states correctly; barge-in shows the glitch flash and the "stopped in N ms" chip.
10. UI: the LOTO panel stays locked (hazard stripes) until confirmation, unlocks with the green animation, and relocks on a machine switch.
11. UI: the read-back card appears on needs_confirmation and turns into the "WO-00xx created" ticket on success.
12. UI: Supervisor "Judge view" ticks only from real events; charts and counters update live over SSE.
13. UI: works at 375 px, 768 px and 1440 px with no horizontal scroll; Sunlight mode is readable; with prefers-reduced-motion on, all heavy animation stops.

After everything passes, give me a short summary of what changed, any item you could not finish, and anything you changed differently from this prompt.
