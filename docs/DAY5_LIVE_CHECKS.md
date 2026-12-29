# Day 5 — live Sarvam integration checks

**Test date:** 29 December 2026 (IST)
**Target:** [Roots & Rings production application](https://roots-and-rings-sarvam.vercel.app), prior to the Day 5 release.
**Method:** Actual requests through the authenticated production application's provider-backed endpoints (not fixtures or mocks). A newly registered fictional test account, a one-sentence fictional story, a synthetic audio sample and a one-page fictional PDF were used. No private family/chat data, API keys, account tokens, signed media URLs or user documents were inspected or included below.

| Sarvam product | Application endpoint and provider operation | Live result |
|---|---|---|
| Sarvam 105B | `POST /stories/{memory_id}/next` → `/v2/chat/completions` | **PASS — HTTP 200.** Generated a question about the supplied fictional memory of planting a mango seed in a blue clay pot. |
| Token Factory | Same live authenticated 105B completion call | **PASS via 105B integration.** This is the model API access layer, not a second independent inference request. |
| Sarvam Prism | Same story follow-up endpoint → `/v2/systemone` | **PASS — HTTP 200.** Model review returned `Grounded`; this is a model evaluation, not a guarantee of truth. |
| Mayura / Sarvam Translate | `POST /voice/translate` → `/translate` | **PASS — HTTP 200.** Returned non-empty Telugu text for the fictional English garden sentence. This verifies service execution, not translation-quality benchmarking. |
| Bulbul | `POST /voice/speak` → `/text-to-speech` | **PASS — HTTP 200.** Decodable WAV; duration 2.99 seconds, 131,756 bytes. Text: “Grandmother and I planted a mango seed.” |
| Saaras | `POST /voice/transcribe` → `/speech-to-text` | **PASS — HTTP 200.** The generated English WAV transcribed as “Grandmother and I planted a mango seed.” |
| Dictate | `POST /stories/dictate` → `/v2/dictate` | **PASS — HTTP 200.** Recognized transcript and text both returned “Grandmother and I planted a mango seed.” |
| Document AI | `POST /stories/letter` → `/doc-ai/v1/job/parse` plus job status and results | **PASS — HTTP 200.** Job status `completed`; extracted “Fictional letter for a software test” and the garden sentence from the generated one-page PDF. |
| Voice Agents | Account-specific published agent / web integration | **Not live-run in this test.** A published agent, account access, and enabled deployment channel must be configured and tested separately. |
| Content Studio | Dubbing job lifecycle | **Not live-run in this test.** Requires an entitled workspace and an explicitly authorized real media job (may consume separately priced credits). |
| Indus Cowork | Signed-in manual transfer / planning workflow | **Not live-run in this test.** Manual workflow requires opening Cowork in an authorized account and reviewing the generated plan; copying a brief alone is not execution. |

**Cleanup:** The test-created story and member were deleted via their exact IDs (HTTP 200), and the fictional test session was logged out (HTTP 200). No existing member, memory, or chat was accessed or changed. The API has no chat-account deletion endpoint, so the new fictional account record remains. Temporary generated audio/PDF files were removed.

**Interpretation:** Eight of the eleven product labels have successful live integration evidence within the scope above (seven distinct provider capabilities, including 105B accessed through Token Factory). The remaining three should not be represented as actual end-to-end live execution until their respective account/workspace requirements are satisfied. These results apply to the tested production build before the Day 5 release and do not replace regression tests of the updated deployment.

## Day 5 release candidate: real provider regression

The updated build was deployed to a protected Vercel production-target release candidate without moving the live domain or enabling live dubbing. The following provider-backed checks on the candidate used authenticated fictional accounts and the existing persistent database. No shared household content was read or modified.

| New feature | Result |
|---|---|
| Synthetic one-to-one message and reply | HTTP 200, both sent successfully |
| Context-aware smart replies | HTTP 200, non-empty reply drafts, exactly two selected-chat messages |
| Conversation summary | HTTP 200, non-empty summary of the same two messages |
| Conversation coach prompt | HTTP 200, 105B returned a draft |
| Text rehearsal | HTTP 200, coach reply, tip and question returned |
| Reunion planner | HTTP 200, non-empty 105B brief, manual Cowork handoff explicitly identified |
| Memory Vault contextual follow-ups | HTTP 200, three questions generated from two synthetic related memories; Prism returned `Grounded` for all three |
| Consent refusal | HTTP 422, request rejected |
| Unauthenticated coach | HTTP 401, session protection enforced |
| Story Studio config | HTTP 200, manual mode available; live dubbing kept disabled |

The two synthetic test family members and their memories were removed after the respective checks. Test peer session logged out; synthetic DM messages remain scoped to those test accounts (there is no account or DM deletion API).

Local regression passed: original chat and smoke tests, new Day 5 API and Content Studio mocked lifecycle tests, frontend lint and production build, original browser regression across six viewport sizes, and new browser regression covering consent, selected conversation, draft handling, summaries, rehearsal recording-to-text and optional audio playback, manual reunion handoff, and Memory Vault source/review. Browser-side provider calls were mocked, separate from the real API evidence above.

The deployed Voice Agents workspace is not configured: no live Voice Agents session has been claimed. Content Studio's real dubbing pathway is implemented and mocked-tested but remains disabled until separately priced credit use and entitlement are approved. Cowork planning is an explicit review-and-copy workflow that must be run in a signed-in Cowork workspace; it has not been claimed as live Cowork execution.
