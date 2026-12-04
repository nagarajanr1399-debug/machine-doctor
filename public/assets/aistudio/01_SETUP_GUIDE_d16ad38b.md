# 01: Setup Guide (GCP, Vertex, Live model, local run, Cloud Run)

Time: about 60-90 minutes the first time. Do the steps in order.

## 1. Accounts and credits
- Google account with a **GCP billing account**. New-account $300 credit works. Approved hackathon ideas were told they get $100 credits (announced for Dec 4); ask Venket whether the team has the voucher and which project it was applied to.
- Install: `gcloud` CLI, Python 3.12, Git, Docker (optional; Cloud Build can build for you), Node is NOT needed.

## 2. Create project and enable APIs
```bash
export PROJECT_ID=machine-doctor-<unique>
gcloud projects create $PROJECT_ID
gcloud config set project $PROJECT_ID
gcloud billing projects link $PROJECT_ID --billing-account=<BILLING_ID>
gcloud services enable aiplatform.googleapis.com run.googleapis.com \
  cloudbuild.googleapis.com artifactregistry.googleapis.com \
  firestore.googleapis.com secretmanager.googleapis.com logging.googleapis.com \
  storage.googleapis.com
gcloud auth login
gcloud auth application-default login
```

## 3. Pick and verify the Live model (DO THIS BEFORE WRITING CODE)
Status on Dec 4, 2026 (see `08_REFERENCES.md`):
- Gemini API docs: stable Live model `gemini-3.8-live`.
- Vertex AI: third-party posts say `gemini-live-2.5-flash-native-audio` retires Dec 13, 2026 and `gemini-3.8-live` replaces it; a community thread shows `gemini-3.8-live` giving "no access" on Vertex for some projects in us-central1 and europe-west4, with unverified advice about the `global` location. Google's own Vertex page was not readable for us.

So test, don't assume:
```bash
python -m venv .venv && source .venv/bin/activate
pip install google-genai
export GCP_PROJECT=$PROJECT_ID
python scripts/preflight_live_model.py
```
The script tries candidate (model, location) pairs and prints which one opens a Live session. Copy the winning pair into `.env`:
```
GCP_PROJECT=...
GCP_LOCATION=us-central1      # or global, whatever preflight says
LIVE_MODEL=gemini-3.8-live    # or the one that worked
```
If **no** pair works on Vertex: (a) open Model Garden in the console and search "Live", read the exact model ID and region there; (b) check the project has access (some Gemini 3.x Live models have been reported as allowlist-gated; contact your Google Cloud / hackathon support, mention Hack2skill); (c) as a last-resort fallback for the demo, use the Gemini API (AI Studio key) with the same code via `genai.Client(api_key=...)`, and say so in the README. Tell Venket immediately if you hit (c), since the hackathon asks for Google Cloud usage.

Also confirm in preflight/Model Garden and write down in the repo README: Tamil support level, available voice names (the session notes suggested Despina and Sulafat, unverified), audio formats, max session length.

## 4. Local run
```bash
cp .env.example .env     # fill in
uvicorn app.main:app --reload --port 8080
# open http://localhost:8080 (needs HTTPS or localhost for mic/camera)
```
Use earphones during dev to avoid echo feeding back into the mic.

## 5. Data services (pick the simple option)
**Firestore (recommended for mock backend):** `gcloud firestore databases create --location=us-central1` (Native mode). Seed from `data/*.json` with the P3 prompt. If short on time, use in-memory dicts loaded from JSON and say so; judges accept mock backends.

**RAG, two options:**
- *Option A (fast, recommended for Dec 6):* embed chunks with Vertex AI text embeddings (`text-embedding-005` or the current multilingual embedding model; confirm in docs), keep vectors in memory with numpy cosine search, persist to a JSON file in the container image. The knowledge base is tiny (3 docs), so this meets latency and keeps the build simple.
- *Option B (matches the submission wording):* Vertex AI Vector Search index + endpoint. Slower to create (index deploy can take a long time) and costs money while deployed. Only do this if A works end to end first. The deck says Vector Search, so tell Venket which you shipped.

## 6. Deploy to Cloud Run
```bash
gcloud run deploy machine-doctor \
  --source . --region us-central1 \
  --allow-unauthenticated \
  --min-instances 1 --timeout 3600 \
  --session-affinity \
  --set-env-vars GCP_PROJECT=$PROJECT_ID,GCP_LOCATION=us-central1,LIVE_MODEL=<id> \
  --service-account <sa>@$PROJECT_ID.iam.gserviceaccount.com
```
- Service account needs roles: `roles/aiplatform.user`, `roles/datastore.user`, `roles/logging.logWriter`, `roles/secretmanager.secretAccessor`.
- WebSockets work on Cloud Run; the 3600 s timeout covers long sessions. Keep one instance warm (`--min-instances 1`) so the demo has no cold start.
- Use HTTPS URL only (browser needs it for mic/camera).
- `--allow-unauthenticated` is for the judges' link. Add a simple demo access code in the UI if you worry about abuse; set a budget alert (Billing > Budgets) at Rs 2,000.

## 7. Smoke test after deploy
Open the URL on a phone, grant mic and camera, say "Hello", see transcript, see latency tile. Then run the acceptance checklist (`07`).
