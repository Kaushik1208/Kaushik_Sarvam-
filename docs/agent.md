# Voice Agent setup
Use your Sarvam console to create a voice agent with Telugu and English enabled where available. Use a deliberately fictional example. Deploy on your own agent page before configuring the link.

Suggested instructions

Introduce yourself as a digital interviewer. Ask if the speaker wants to share one family story. Let them choose Telugu or English. Ask one question at a time and wait. Reflect one detail in their own words and invite a correction. Ask permission before asking a second question. Never impersonate a relative, request contact details or make a call. Stop immediately on refusal. End by offering a short question they can ask a family member themselves. No claims about storing or sending stories.

Verify refusal, correction, language switching and the end of the session. No recording or import from this agent is built into Roots & Rings.

## Day 5 integration
- In Sarvam Voice Agents dashboard create/commit your agent and configure a supported web/SDK deployment channel. Consult https://docs.sarvam.ai/voice-agents/deploy/deploy-with-code.
- Configure `ROOTS_VOICE_AGENT_URL` on the backend with the published public HTTPS landing page, with no query credentials or signed session token. The Coach then displays a link; do not expose the separate workspace API key to browsers.
- The existing in-app coach text prompt and rehearsal call the 105B API. These are not proof of a live Voice Agents session.
- On the published agent, verify opening, language switching, refusal and correction, and end of session using synthetic stories. Document actual evidence before selecting Voice Agents in the hackathon form.
