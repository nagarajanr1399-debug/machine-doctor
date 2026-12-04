# 06: Demo video script (one uninterrupted take, target 4-5 minutes)

The hackathon asks for an uninterrupted demo showing barge-in, tool calls and code-switching, with latency visible. Rehearse twice. Record screen + phone camera view (picture-in-picture) and the supervisor dashboard side by side. Play factory noise at moderate volume from a speaker near the mic for the whole take. Use earphones for the agent audio so the recording stays clean, and add on-screen captions for the audio.

| Time | Action | What judges must see |
|---|---|---|
| 0:00 | Title card: "Machine Doctor, Techno Crackers, PS 01". Voiceover 15 s: the problem (greasy hands, English manual, senior on another shift). | Problem and user |
| 0:20 | Show the phone with the app and the dashboard. Noise bed on. | Setup, noise |
| 0:30 | Point camera at a printed/screen mock alarm "2001 Spindle overload, VMC-2". Say: "VMC-2 la spindle start aagala, alarm vandhurukku, paarunga." | Vision reads the alarm; Tanglish |
| 0:50 | Agent reads the alarm, gives LOTO steps. Checklist tiles tick as the technician says each. Technician: "Done." | Safety first; guard |
| 1:15 | Agent starts fix: "Manual ACME-VMC-850 page 13..." **Interrupt mid-sentence:** "Illa, wait, adhu VMC-3." | Barge-in + spoken correction, re-plan |
| 1:40 | Agent re-plans for VMC-3, searches again, cites page. Technician switches to English: "Okay, what should I check first?" | Code-switching |
| 2:00 | Technician: "Fan motor stock irukka?" Agent: stock 2, bin B-14. Dashboard shows `check_spare_parts_inventory` with ms. | Tool call 2, latency |
| 2:25 | Technician: "Bearing-um check pannanum, stock irukka?" Agent: 0, alternative P5 needs supervisor approval. | Exception handling |
| 2:45 | "Work order podunga." Agent reads back (machine, fault, parts, priority). Technician: "Illa, priority high pannunga." Agent re-reads. Technician: "Aama." Agent: "WO-0043 created." | Read-back, correction, confirmed write |
| 3:20 | Show dashboard: action log, p50/p95 latency, cost this call, WO list. | Visible latency and cost, view of actions |
| 3:40 | Debrief: senior (second voice) explains a fix in Tanglish for 20-30 s; agent summarises and reads back; "Aama." Saved. | Bonus: capture tribal knowledge |
| 4:10 | Ask the same alarm again; the answer now includes the new debrief tip with source "technician note". | Knowledge reuse |
| 4:30 | Honesty beat: ask something not in manuals ("Coolant best brand enna?"). Agent: doesn't know, offers supervisor. | Grounding, escalation |
| 4:45 | End card: metrics (measured), repo URL, Cloud Run URL. | Deliverables |

## Production notes
- Keep real measured numbers on the end card from `/api/metrics/export`; do not paste the deck's illustrative numbers.
- Print a one-page mock alarm screen (large "ALARM 2001 SPINDLE OVERLOAD VMC-2") to point the camera at; also one for VMC-3.
- Have a backup take if the model mis-hears once; but the final video should be one continuous take, so rehearse until reliable.
- Disclose in the video description that machines, manuals and parts data are mock/synthetic.
