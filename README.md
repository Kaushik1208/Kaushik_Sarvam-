# Roots & Rings
**Call Family More · Sarvam Year-End Hackathon · Day 5**

[Try the live application](https://roots-and-rings-sarvam.vercel.app) · [Live integration evidence](docs/DAY5_LIVE_CHECKS.md)

Roots & Rings is an accessible multilingual family conversation and memory assistant. A Telugu message can become an English conversation, a small memory can lead to the next meaningful call, and a family gathering can begin with a reviewed planning brief. The original words stay intact.

## Features

- **Family chat:** One-to-one chats and a shared family room; attachments, voice notes, per-user reading/writing languages, inline translation, optional automatic translation, a large-text setting, and experimental call controls.
- **Smart replies:** Generate three conversation-aware drafts in your preferred language. Pick a draft, review/edit it, and send manually.
- **Conversation summary:** Review recent messages from the selected chat, key topics and gentle follow-ups. Not an automatic transcript or a summary of the entire conversation.
- **Family Memory Vault:** Save a fictional story with permission; request several questions using the selected story and bounded related memories. Prism reviews suggested questions for grounding. Always check the model review yourself. The original single-story endpoint remains available.
- **Voice Bridge:** Record or upload consented audio, transcribe with Saaras, refine with Dictate, translate with Mayura, and listen with Bulbul. Import a consented letter through Document AI, then review before saving.
- **Family Conversation Coach:** Practice with Sarvam 105B in your chosen language, prepare a roleplay prompt, transcribe a short consented practice recording with Saaras, and request Bulbul playback of the coach response. A separately published Sarvam Voice Agent can be connected through a configured HTTPS URL. The in-app text and recorded-voice rehearsal is not a live Voice Agents session.
- **Family Story Studio:** Review/edit a short story and downloadable production brief, with a manual Content Studio handoff. The genuine asynchronous dubbing API supports short, single-speaker PCM WAV clips, a preset voice (no cloning), and audio/subtitle exports. New paid dubbing jobs are disabled by default pending entitlement and credit confirmation.
- **Family Reunion Planner:** Sarvam 105B drafts an editable reunion brief; explicitly review/copy it into signed-in Indus Cowork. Cowork has no documented public task-submission API in this workflow, and no invitation, booking, message, or external task is sent automatically.
- **Family Circle:** Family profiles, call reminders, optional manual dialer and follow-up reminders. Experimental browser voice/video calls require two online browsers, microphone/camera permissions, and compatible networks; no TURN relay is included.

### Demo walkthrough
1. Join using a fictional name and a strong unique demo password. Open the app in a second browser to create another fictional member.
2. Send a message in Telugu, view its English translation, then open **Family AI tools** in the selected chat. Generate smart replies and summary after reviewing the consent prompt.
3. Open **Family tools & memories**, try Ammamma's fictional story, and request follow-up suggestions in the Memory Vault. Review the Prism label and write a new memory only with permission.
4. Explore the Coach rehearsal, Story Studio and Reunion Planner from chat shortcuts. A manual external-product handoff is labeled as such.
5. Try a short fictional recording or letter in Voice Bridge, then review the output before sharing or saving. Return to Family Circle to choose whom to call next.

## Architecture

```mermaid
flowchart TD
  UI["React + TypeScript / Vite<br/>Responsive chat and family tools"]
  API["FastAPI same-origin API<br/>Session auth and public-demo quota"]
  DB["Persistent PostgreSQL on Vercel<br/>SQLite in local development"]
  TF["Token Factory<br/>Sarvam 105B + Prism"]
  V["Saaras · Dictate · Mayura · Bulbul"]
  D["Document AI"]
  CS["Content Studio dubbing<br/>Feature flag + scoped jobs"]
  H["Voice Agents / Indus Cowork<br/>User-reviewed external handoff"]
  UI --> API
  API --> DB
  API --> TF
  API --> V
  API --> D
  API --> CS
  UI -.-> H
```

- Frontend: `frontend/src/Chat.tsx`, `Day5Tools.tsx`, `StoryStudio.tsx`, `App.tsx`, and existing voice/call components.
- Backend: `backend/routes/chat.py`, `family.py`, `stories.py`, `voice.py`, `day5.py`, `studio.py`; `backend/database.py` selects SQLite or PostgreSQL without destructive migration.
- Smart replies and summaries select bounded text from the authenticated user's active conversation on the server; related memories are restricted to the selected relative. No generated result is automatically sent or saved. Audio or attachments are not included in chat-summary prompts.
- In public-demo mode, existing session authentication protects family and AI routes, and AI requests are limited daily. Studio jobs additionally require consent, one fictional speaker, up to 30 seconds/3 MB, ownership-based lookup, and restricted daily quotas. Signed download URLs are short-lived and are not included in logs or repository evidence.
- Deployment: existing Vercel FastAPI project and persistent PostgreSQL configuration. Public-demo data is isolated from the earlier password-protected schema. No existing database or environment settings need to be replaced.

## Sarvam integration status

See [sanitized live checks](docs/DAY5_LIVE_CHECKS.md) for provider-backed evidence and Day 5 release-candidate regression. These checks used fictional data only, not private family records.

| Product | Implementation | Evidence |
|---|---|---|
| Sarvam 105B | Conversation starters, replies, summaries, coaching, reunion brief, memory questions | Live question generation, smart replies, summary, coach, rehearsal, reunion and contextual follow-ups verified |
| Token Factory | API access for 105B and Prism | Verified through 105B call, not separate inference |
| Sarvam Prism | Review grounded memory questions | Live Grounded responses verified (including three contextual questions) |
| Saaras | Speech-to-text | Live fictional WAV transcribed |
| Bulbul | Speech playback | Live WAV produced |
| Dictate | Transcript refinement | Live fictional recording processed |
| Mayura / Sarvam Translate | Multilingual chat and draft translation | Live Telugu translation returned |
| Document AI | Extract a fictional letter for review | Live PDF extraction completed |
| Voice Agents | Published agent handoff + 105B text rehearsal | Requires separately configured published agent and workspace access; Voice Agents live session not verified |
| Content Studio | Real dubbing API lifecycle plus manual storyboard/brief | Lifecycle tested with mocks; live jobs disabled until credits/entitlement confirmed |
| Indus Cowork | Editable reunion brief and manual handoff | Brief generation is 105B, not Cowork execution; signed-in Cowork task not verified |

Only claim products that have actually been run in your account. [Voice Agents configuration](docs/agent.md) · [Sarvam dubbing API](https://docs.sarvam.ai/creative/api/dubbing/overview) · [Indus Cowork](https://www.sarvam.ai/products/indus-cowork).

## Local development (Mac / Linux)

Install Python 3.11 or 3.12 and Node.js 24 or later. Clone this repository, then:

```bash
cp -n .env.example .env
# Add SARVAM_API_KEY privately to .env, never commit the value.
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
npm --prefix frontend ci
npm --prefix frontend run build
python -m uvicorn backend.main:app --port 8000
```

Open http://127.0.0.1:8000. For local fast iteration use `npm --prefix frontend run dev`. Without a key, non-AI local storage and basic chat remain available. Use an isolated database for testing, never your family database.

### Test suite
```bash
npm --prefix frontend run lint
npm --prefix frontend run build
ROOTS_DB_PATH="$(mktemp -d)/test.db" python chat_test.py
ROOTS_DB_PATH="$(mktemp -d)/test.db" python smoke.py
python tests/day5_api.py
python tests/studio_api.py
```

See [browser regression instructions](tests/README.md). Fixture tests simulate provider responses; do not count mocks as actual Sarvam product use.

### Optional deployment configuration

See [direct Vercel deployment](deploy/VERCEL_DIRECT.md) for the existing production configuration. The existing deployment is public for judging; its registration and shared family areas are intended for fictional data only.

- `SARVAM_API_KEY`: server-only; retain the securely configured key.
- `DATABASE_URL`: server-only persistent database; preserve the existing connection and schema.
- `ROOTS_PUBLIC_DEMO=1`: existing public demo with in-app account sign-in; private-mode password configuration remains supported.
- `ROOTS_VOICE_AGENT_URL`: optional published public HTTPS agent URL, no query/fragment or credentials. Deployment of the actual Sarvam Voice Agent requires its own authorized workspace.
- `ROOTS_STUDIO_ENABLED=1`: opt-in only when authorized dubbing access and pricing/credits are confirmed. Leave unset in public judging deployment. An optional `ROOTS_STUDIO_ALLOWED_USER` can restrict enabled dubbing to one demo account ID during controlled testing.
- Never put provider keys, database URLs, session tokens, private recording files, user records or signed links in Git or public frontend configuration.

## Privacy and limitations

This hackathon prototype is **not an end-to-end encrypted messaging system**. One deployed demo is one household; registered accounts share the family room and vault. DMs are scoped to sender and recipient. Saving a DM to the shared vault changes its audience. Use fictional names, fictional stories and synthetic/consented audio only. AI actions send selected data to Sarvam after permission; deleting local text does not retract third-party processing. Content Studio does not clone voices in this workflow. No private family data is in this repo or demo evidence.

Live WebRTC connectivity, all language/model combinations, and provider accuracy are not guaranteed. A Prism review is another model's opinion, not proof. The app does not sync WhatsApp messages or automatically dial users, send replies, book reunions, or execute external Cowork tasks.
