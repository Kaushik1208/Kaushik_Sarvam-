# Roots & Rings
**Call Family More • Sarvam Year-End Hackathon**

What happened to the brass cup Ammamma used to measure rice? A family story becomes a reason to call again. Select one memory, see the words that inspired the question, review a suggested follow-up, then save the answer with permission. The original stays intact.

## Mac quick start
Extract the ZIP into its own directory. Keep your original project as a backup. Open Terminal in this folder. Use Python 3.11 or 3.12 with venv support.

    cp -n .env.example .env
    open -e .env

Enter SARVAM_API_KEY in .env, save, then run:

    bash Start.command

Visit http://127.0.0.1:8000. The bundle already contains the built UI. No second terminal is needed. Stop previous Uvicorn servers first. With no key you can test local storage, the sample, reminders and the dialer. AI calls require access and consume credits. Swagger is at /docs.

## Chat edition — V3 readability & translation update

The chat page uses a responsive font scale for wide displays, an Aa large-text control, a permanently visible message composer, scrollable shortcuts, network recovery status and independent reading and writing language controls. Use Command + 0 to reset browser zoom. Translation detects the actual text language; stale translations from older versions are ignored. Share the invitation link only with household members who can reach the server.

Deployment: see [deploy/README.md](deploy/README.md) for persistent hosting and the Vercel gateway.

Create two different accounts in a regular window and an incognito window on the same computer. Select the other person and send a Telugu message. Set the receiver's reading language to English, translate and compare with the original. Try a voice note without a caption for transcription. Translate a reply before sending. Open More shortcuts or Family tools & memories for the original demo below.

Use fictional data only. One server represents one household. Registration is open within the demo, the family room and memory vault are shared and legacy endpoints do not enforce chat accounts. Saving a DM to the vault shares it. Data is stored in SQLite without end-to-end encryption. Translation sends content to Sarvam and uses credits. Auto translation covers the latest 20 messages in the selected chat, including your own. Bulk translation covers loaded messages. Audio with a caption uses the caption. Photo contents, interface labels and live calls are outside chat translation.

Experimental WebRTC calls require both accounts online and microphone/camera permission. Media connection timed out during testing. No TURN relay is included. Use voice notes for the demo. This local build does not sync WhatsApp contacts or messages. Use localhost for browser permissions.

## A 90-second demonstration inside Family tools
1. Start with a clean database. Choose Try Ammamma’s story. Show the original line about the brass cup. Everything in this example is fictional.
2. Click Ask about this next. Point to the source story and the generated question. Prism provides a second model opinion, never proof of accuracy. Discard any unsupported question. If Prism fails, the UI explicitly labels it unavailable.
3. Choose Write the answer. Add a detail such as “Her sister gave it to her.” Review and save with consent. Select that new memory for a different follow-up. Alternatively record the response via Voice Bridge.
4. Use a 5–10 second Telugu recording of your own. Preview, approve, transcribe, translate into English and play. Compare Dictate with the original. Save the reviewed text under the right person. WhatsApp prepares text only and passes it to WhatsApp when clicked.
5. Return to Family Circle, choose the contact and open the phone dialer on a supported phone. No call is placed automatically. Mark completion manually and check the reminder. Large text is available in the navigation.

## Integration evidence and checks
Only select services you actually ran in your account. No live provider credentials, signed media links or family data belong in the repo.
* Token Factory hosts the 105B and Prism calls. It is not a third independent model. See backend/services/sarvam.py and backend/routes/stories.py.
* Sarvam 105B creates suggestions from up to five memories, or one follow-up from the chosen memory (first 4,000 characters). Prism classifies that follow-up as Grounded or Revise. Verify both calls with the sample.
* Saaras, Mayura and Bulbul handle transcription, translation and playback in backend/routes/voice.py. Start with Telugu ↔ English. The language dropdown does not guarantee all pair combinations. Recordings stop near 28 seconds. Uploads should be under 30 seconds and 10 MB. Keep translation below 1,000 characters.
* Dictate and Document AI live in backend/routes/stories.py. Try a spoken self-correction, then a short printed letter photo. Review before saving. Document parsing polls for roughly a minute plus request time. Check job status before retrying a timeout.
* Optional Content Studio companion: dub.py uses the Sarvam dubbing API separately. With a consented MP4 and an authorized preset voice ID, run .venv/bin/python -m pip install sarvamai==0.1.52 then .venv/bin/python dub.py story.mp4 PRESET_ID --consent. Defaults to Telugu to English. This starts a billable job, disables cloning and prints private, expiring links. Never publish them. API usage may be counted differently from Studio use.
* Voice Agents requires your own deployed agent. Use the brief in docs/agent.md. If you have an HTTPS page hosting the agent, set VITE_AGENT_URL in frontend/.env.local before building. This is a link to your agent, not an embedded SDK or automatic call.
* Indus Cowork is manual. Expand Plan a reunion on the chosen memory. Copy the brief, review or redact, paste into Cowork and review its proposed activity. Copying alone is not usage.

## Development, tests and deployment
Backend: bash Start.command. Frontend: cd frontend then npm ci and npm run dev (Node 24). For a release run npm run lint and npm run build. Restart FastAPI to serve the new dist. In development use 5173 or 5174 and no DEMO_PASSWORD. Run .venv/bin/python -m pip install httpx and .venv/bin/python smoke.py from root for mocked integration tests.

For a hosted demonstration, use the Dockerfile with an HTTPS host, private environment secrets SARVAM_API_KEY and DEMO_PASSWORD, and username judge. Use a unique strong password. Share access privately. The Docker image requires a password. Configure platform request limits and API budgets. Data is shared by everyone with the password and ephemeral on container replacement. Use only synthetic data. This is a single-household prototype with no user isolation. No hosting is included.

## Privacy
SQLite stores profiles and text locally on the server. Frequencies are browser local. Audio is sent for requested processing and not saved in SQLite. Text, files and relevant family details leave the device when using AI services. Deleting local text cannot retract third-party processing. The phone field is held in React state. Get permission before storing or sharing information.

## Updating an existing GitHub repository (Mac)

Extract this ZIP into a separate folder. If updating a prior checkout, inspect
git status and back up any unpublished work first. Copy the new project files
into the original checkout (not into a nested Roots folder). Preserve .git,
.env, virtual environments, and SQLite files. Run npm ci and npm run build in
frontend, then launch the FastAPI server from the repository root. Do not
commit API keys, databases, recordings or node_modules. Check the staged filenames
before committing. Push to the existing origin/main; do not force push.
