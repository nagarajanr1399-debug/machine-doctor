# UPDATE PROMPT 2 — Machine Doctor (paste into AI Studio Build chat, owner account)

The previous master prompt is mostly done and working (voice works, UI redesign is in, guard/tests/docs exist). A fresh code review plus live tests on the preview found the problems below. Fix ONLY these. Keep everything else exactly as it is. Run `npm test` and `/api/selftest` at the end and report pass/fail for every "Done when" item.

Live-test evidence (text sessions against the preview server):
- Pressing the FIX stage button in the UI while LOTO was NOT confirmed made the agent say "LOTO confirmed" and give repair steps.
- After a machine switch (VMC-2 → VMC-3) reset LOTO, the agent still said "LOTO confirmed… remove the top fan cover" twice. An old FIX card in the model's context overrode the server state.
- The technician said "Mudinjidhu, LOTO done" while the agent was still speaking the LOTO steps. The server ignored it, because LOTO had not been "spoken" yet. But the model accepted it and gave fix steps. Later the server refused the work order ("LOTO not confirmed"), so the demo flow broke. Model state and server state disagreed.
- "Work order podunga" (3 words) is accepted as a write confirmation. With the verbal read-back fallback this can create a WO without a real yes.
- Live Camera does not work inside AI Studio and there is no photo option.
- A WebSocket sometimes closes with code 1006 before `session_ready` (seen several times on the preview). The UI must retry instead of failing.
- At 375 px the header's Sunlight toggle is clipped.

---

## 1. Safety: one source of truth for LOTO (server/liveSession.ts, server/prompts.ts, server/guard.ts)

1.1 **Stage-button guard.** In the `stage_request` handler, refuse FIX, CLOSEOUT and DEBRIEF when `guard.lotoConfirmed` is false. Send `{type:"error", code:"LOTO_REQUIRED", message:"Complete LOTO first (E-stop, isolator OFF, lock & tag)."}` and do not inject any card. In the UI, disable those stage buttons while LOTO is locked (show a lock icon and a tooltip).

1.2 **FIX card from server truth only.** `getStageCard("FIX")` must only say "LOTO confirmed" when `ctx.lotoConfirmed === true`. If it is ever called with lotoConfirmed false, return the DIAGNOSE card instead.

1.3 **Server-state sync card.** Every time `lotoConfirmed` changes (confirm, reset, machine switch, checkbox toggle), inject a one-line context card with `turnComplete:false`:
   `[SERVER STATE] LOTO for {machine}: CONFIRMED.` or
   `[SERVER STATE] LOTO for {machine}: NOT CONFIRMED. Any earlier "LOTO confirmed" in this conversation is VOID. Give no physical step until the server says CONFIRMED.`

1.4 **Live safety monitor (most important).** While `guard.lotoConfirmed` is false, check every agent output-transcription chunk (the accumulated buffer for the current turn). Trigger when it matches either:
   - claims: `/LOTO\s*(confirmed|complete|done|mudinj)|lock-?out\s*(confirmed|done)/i`
   - physical steps: `/\b(remove|open|unscrew|loosen|take out|replace|disconnect|touch)\b|kazhatti|kalatti|galatti|eduthu|thirand|bolts?/i`
   Ignore matches inside a sentence that tells the technician to do the LOTO steps (E-stop / isolator / lock / tag).
   On trigger, at most once per agent turn:
   a) Immediately call `session.sendClientContent({ turns:[{ role:"user", parts:[{ text:"[SAFETY OVERRIDE] Server: LOTO is NOT confirmed for {machine}. Stop giving physical steps. Ask the technician to do E-stop, isolator OFF, lock and tag, and say 'LOTO done'." }] }], turnComplete:true })`. On gemini-3.8-live, turnComplete:true interrupts the current generation.
   b) Send `{type:"interrupted"}` to the client so playback flushes.
   c) Log a `safety_intervention` tool event (status "refused", summary "Blocked physical step before LOTO") so it shows in the tool timeline and on the Supervisor dashboard. Add a "Safety interventions" counter to Mission Control.

1.5 **Early "LOTO done".** If the technician says a LOTO-done phrase before `lotoSpoken` is true, store `earlyLotoDoneAt`. When the agent's next final transcript sets `lotoSpoken`, inject: `[SERVER] The technician said LOTO done before you finished. Ask once: "LOTO ellam mudinjidha? Aama-nu sollunga."`. While that question is pending, accept either a LOTO-done phrase or a short write-confirm phrase ("aama", "yes", "sari", "ஆமா") as LOTO confirmation.

1.6 **Write-confirm tightening (guard.ts).** Remove the bare `\bpodunga\b` and `போடுங்க` patterns. Accept only "ok podunga", "sari podunga", or "podunga" as the ENTIRE utterance. Add tests: "Work order podunga" → false; "work order podunga priority high" → false; "podunga" → true; "sari podunga" → true.

1.7 **Verbal read-back in Tamil script.** In the verbal-read-back fallback, also match the priority in Tamil/Tanglish: high → ["high","ஹை","அதிக","urgent"], medium → ["medium","மீடியம்","நடுத்தர"], low → ["low","லோ","குறைந்த"], emergency_stop → ["emergency","அவசர"]. Match the machine ID while ignoring case and hyphens/spaces ("VMC 2" = "VMC-2").

## 2. Camera and photo (metadata.json, TechnicianCopilot.tsx, server/liveSession.ts)

2.1 **Why Live Camera fails in AI Studio:** `metadata.json` no longer requests camera, so the AI Studio preview iframe blocks `getUserMedia({video})`. Put `"camera"` back: `"requestFramePermissions": ["microphone", "camera"]`. Keep calling getUserMedia for video only when the user taps "Live Camera".

2.2 **Add a Photo option** in the Vision panel, next to "HMI Sim" and "Live Camera":
   - "📷 Take photo" uses `<input type="file" accept="image/*" capture="environment">`, which opens the phone camera directly and needs no camera permission in the iframe.
   - "🖼 Upload" uses `<input type="file" accept="image/*">`, which opens the gallery or file picker.
   - On desktop, also support drag-and-drop onto the vision viewport and paste (Ctrl+V) of an image.
   - Client processing: decode with `createImageBitmap(file, { imageOrientation: "from-image" })`, draw to a canvas with max side 1024 px, export JPEG quality 0.75. Reject non-images and anything still above 1.5 MB with a toast.
   - Show the photo in the vision viewport (with the scanner brackets), and as a thumbnail bubble in the transcript ("📷 Photo sent").
   - If no session is open, auto-start a text-only session first, then send the photo after `live_connected`.

2.3 **New WS message `{type:"photo", data, mimeType:"image/jpeg", note?}`.** The server validates size (≤ 2,000,000 base64 chars) and sends it as a full user turn so the agent answers right away:
   ```ts
   session.sendClientContent({
     turns: [{ role: "user", parts: [
       { inlineData: { mimeType: "image/jpeg", data } },
       { text: "[PHOTO] Technician sent a photo of the machine or alarm screen. Read the alarm code, machine ID and any readings aloud in the technician's language, confirm with them, then continue the current stage. Do not give physical steps unless the server says LOTO is CONFIRMED." + (note ? " Note: " + note : "") }
     ]}],
     turnComplete: true,
   });
   ```
   Run `extractContextEntities` on the agent's reply as usual. Log a `vision_photo` tool event (summary "Photo analysed", latency until the first agent audio). Count image tokens in cost.

2.4 **Make "Send alarm frame" behave the same.** The current frame path (`sendRealtimeInput` video) makes the agent wait silently until the user speaks. For the HMI simulator and Live Camera snapshot, send through the same `photo` path so the agent immediately reads the alarm aloud. Keep `sendRealtimeInput` video only for an optional continuous camera mode (1 fps, max 10 s).

2.5 Judge view: tick "Vision: alarm read from image" when a `vision_photo` event succeeds.

## 3. Connection robustness (TechnicianCopilot.tsx, server.ts)

3.1 If the WebSocket closes with code 1006 (or errors) BEFORE `session_ready`, auto-retry up to 2 times with 1.5 s and 3 s backoff. Show "Reconnecting… (1/2)" on the orb. After that, show the error with a Retry button.
3.2 Rate limits are too tight for judges sharing one venue Wi-Fi IP. Make them configurable: `RATE_LIMIT_PER_MIN` (default 12) and `MAX_CONCURRENT_PER_IP` (default 6). Show the server's close reason (4429 / 4401) in the UI banner.

## 4. Environment variables (.env.example, README.md)

AI Studio blocks the app with "Enter your environment variable to continue" for every variable in `.env.example`. Keep only these in `.env.example`: `GEMINI_API_KEY`, `APP_URL`, `LIVE_MODEL="gemini-3.8-live"`. Move `EMBED_MODEL`, `VOICE_NAME`, `USD_INR`, `DEMO_ACCESS_CODE`, `USE_VERTEX`, `GCP_PROJECT`, `GCP_LOCATION`, `RATE_LIMIT_PER_MIN` and `MAX_CONCURRENT_PER_IP` into a README table, "Optional environment variables (Cloud Run)", with their defaults. Keep the defaults in `server/config.ts` so nothing breaks when they are unset or empty.

## 5. Deploy fixes (Dockerfile, deploy.sh, README.md)

5.1 The Dockerfile runs `npm ci`, but the repo has only `bun.lock` (no `package-lock.json`), so the Cloud Run build will fail. Change it to `RUN npm install --no-audit --no-fund`, or commit a generated `package-lock.json` and keep `npm ci`. Add a `.dockerignore` with: node_modules, dist, .env, .cache, data/runtime, .aistudio, tests.
5.2 README "Deploy" section: add the one-time secret setup:
   `printf '%s' "$GEMINI_API_KEY" | gcloud secrets create gemini-api-key --data-file=-` and the IAM grant `roles/secretmanager.secretAccessor` for the Cloud Run service account. Note that `data/runtime/*.json` on Cloud Run lives only as long as the instance; `--min-instances 1` keeps it through the demo.

## 6. UI polish (App.tsx, index.css, TechnicianCopilot.tsx)

6.1 At 375 px the header's Sunlight toggle is clipped and the live connection pill is hidden. On mobile, keep the wordmark and language switch in the top bar. Put the Sunlight toggle and the connection status into a small "⋯" menu, and show a coloured status dot next to the logo. Make sure `document.documentElement.scrollWidth === innerWidth` at 375 px.
6.2 Remove the stray "Holo-Industrial" caption under the LOTO GATE metric tile. Show the machine ID there instead ("VMC-2").
6.3 Hide native scrollbars on the quick-reply chip row (`scrollbar-width:none` plus the `::-webkit-scrollbar` rule) and use a thin custom scrollbar on the transcript.
6.4 When LOTO is locked, the stage rail's FIX/CLOSEOUT nodes show a small lock icon. The safety monitor intervention (1.4) shows an amber system chip in the transcript: "🛡 Safety: physical step blocked until LOTO".

## 7. Tests (tests/*.test.ts, /api/selftest)

Add:
- guard: the 1.6 phrases; Tamil-script priority verbal read-back ("இயந்திரம் VMC-2, அதிக priority" + "ஆமா" → allowed); early-LOTO-done flow (done before spoken → not confirmed; after spoken + "aama" while pending → confirmed).
- a unit test for the safety-monitor matcher: "Top fan cover-a remove pannunga" → trigger; "E-stop press pannunga, isolator OFF pannunga" → no trigger; "LOTO confirmed" → trigger when LOTO is false.
- selftest: stage_request FIX without LOTO is refused.

## Done when
1. `npm test` passes and `/api/selftest` is all green.
2. Pressing FIX without LOTO shows "Complete LOTO first" and the agent says nothing about fix steps.
3. VMC-2 LOTO confirmed → "Illa, adhu VMC-3" → the agent asks for LOTO again and never says "LOTO confirmed" until the technician confirms for VMC-3. If it starts a physical step, the server interrupts it and the transcript shows the safety chip.
4. The technician says "LOTO done" while the agent is still talking → the agent asks once more → "Aama" → LOTO confirmed → FIX.
5. "Work order podunga" alone never creates a WO. Read-back → "Aama" creates exactly one WO.
6. Inside AI Studio preview: Live Camera works after allowing the permission. "Take photo" and "Upload" work on a phone. The agent reads "Alarm 2001, VMC-2" aloud from the photo within a few seconds, without the technician speaking first.
7. A forced 1006 before session_ready auto-retries and connects.
8. AI Studio no longer asks for the optional environment variables.
9. `docker build .` succeeds locally or in Cloud Build.
10. At 375 px there is no horizontal scroll and every header control is reachable.

Finish with a short summary of what changed and anything you could not complete.
