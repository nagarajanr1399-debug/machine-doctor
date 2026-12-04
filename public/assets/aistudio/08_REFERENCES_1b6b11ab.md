# 08: References (checked Dec 4, 2026)

Status key: **Read** = page content read by us. **Found** = appeared in search results but body not read (verify yourself). **Secondhand** = claim from a third-party blog or forum.

## Google primary sources
| Topic | Link | Status / what we took from it |
|---|---|---|
| Gemini 3.8 Live model page (Gemini API) | https://ai.google.dev/gemini-api/docs/models/gemini-3.8-live | **Read.** Model code `gemini-3.8-live` (stable). Inputs text/images/audio; output text/audio. Limits 131,072 in / 65,536 out. Function calling supported. Migration notes: no `thinking_level`, async (NON_BLOCKING) function calls by default, proactive audio always on, affective dialogue removed, `send_client_content` `turn_complete=true` interrupts. |
| Gemini 3.8 Live (Vertex page) | https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/gemini/3-8-live | **Found, body unreadable by our tools.** Read it yourself for Vertex model ID, regions, access, languages, pricing. |
| Vertex Live API overview | https://docs.cloud.google.com/vertex-ai/generative-ai/docs/live-api | **Found, body unreadable.** Check features, limits. |
| Configure language and voice (Vertex) | https://docs.cloud.google.com/vertex-ai/generative-ai/docs/live-api/configure-language-voice | **Found, unreadable.** Needed to confirm Tamil (ta-IN) and voice names. |
| Live API session management | https://ai.google.dev/gemini-api/docs/live-api/session-management | **Read.** Compression + resumption Python snippets; 15 min audio-only / 2 min audio-video without compression; ~10 min connection lifetime; resumption tokens valid 2 h; GoAway message. |
| Built-in tools for Live API (Vertex) | https://docs.cloud.google.com/vertex-ai/generative-ai/docs/live-api/tools | **Found.** Function calling details. |
| Gemini 2.5 Flash with Live API (Vertex) | https://docs.cloud.google.com/vertex-ai/generative-ai/docs/models/gemini/2-5-flash-live-api | **Found.** Older model; retirement date secondhand (below). |
| Gemini API deprecations | https://ai.google.dev/gemini-api/docs/deprecations | **Not fetched.** Authoritative for retirement dates; check it. |
| Gemini 3.8 model card (audio) | https://deepmind.google/models/model-cards/gemini-3-8-audio/ | **Found via link on model page.** |
| Google blog: Gemini 3.8 Live | https://blog.google/innovation-and-ai/models-and-research/gemini-models/new-gemini-dialogue-models/ | **Found.** Announcement; 3.8 Live and Extended Thinking variants. |
| Google blog: real-time voice apps | https://blog.google/innovation-and-ai/technology/developers-tools/build-real-time-voice-applications-gemini-audio/ | **Found.** |
| Gemini API pricing | https://ai.google.dev/gemini-api/docs/pricing | **Not fetched.** Vertex pricing may differ; confirm for cost tracking. |
| google-genai Python SDK | https://github.com/googleapis/python-genai | Standard SDK; `client.aio.live.connect`, `send_realtime_input`, `send_tool_response`. API names used in this kit are from SDK knowledge; verify against the installed version. |
| Cloud Run WebSockets | https://cloud.google.com/run/docs/triggering/websockets | Standard doc; confirm timeout/session-affinity guidance. |

## Secondhand (verify before relying)
| Claim | Source |
|---|---|
| `gemini-live-2.5-flash-native-audio` retires on Vertex Dec 13, 2026; Gemini API preview Live models shut Nov 17, 2026; `gemini-3.8-live` GA Sept 15, 2026 | https://www.developersdigest.tech/blog/gemini-live-tts-retirement-november-2026 and https://www.callaro.ai/blog/gemini-live-retirement-november-2026 |
| `gemini-3.8-live` returned "publisher model not found" on Vertex in some projects (Sept 2026) | Callaro post above |
| 1008 "no access" on Vertex for `gemini-3.8-live`; one reply says allowlist/`global` only, another says `us-central1` works. Contradictory and unofficial | https://discuss.google.dev/t/request-access-gemini-3-8-live-on-vertex-ai-bidigeneratecontent-1008-no-access/398155 |
| Audio formats 16-bit PCM in 16 kHz, out 24 kHz (Gemini API; Vertex unverified) | developersdigest post |
| Voices Despina, Sulafat (from hackathon session notes, not verified for Live) | Hack2skill session notes via Venket |

## Hackathon
- Hack2skill Build with Gemini page (site was not reachable from our sandbox; Venket has screenshots of the 4 problem statements and the 12-slide template). Ask Venket for the live link and Discord/WhatsApp support group.
- Session guidance (Manish Kumar, Google Cloud): native speech-to-speech, keep system prompt under 500 tokens, 5-10 tools, Cloud Run in us-central1, cost and latency targets.

## Open questions the developer must close (and tell Venket)
1. Exact Vertex model ID, region and whether access is automatic.
2. Is Tamil (ta-IN) officially supported by this model? Voice names available?
3. Current Live pricing on Vertex for token modalities.
4. Which embedding model is current and multilingual.
