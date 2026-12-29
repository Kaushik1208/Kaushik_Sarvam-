# Existing direct Vercel deployment

The production app is hosted at https://roots-and-rings-sarvam.vercel.app .
FastAPI serves the built React UI and API from the same origin. The production
database is persistent PostgreSQL; SQLite is still supported locally.

Preserve existing Vercel project linkage and all existing environment variables.
Required server credentials are `DATABASE_URL` (or `POSTGRES_URL`) and
`SARVAM_API_KEY`. In private demo mode use `DEMO_PASSWORD`; in the existing
public judging mode `ROOTS_PUBLIC_DEMO=1`, the browser HTTP Basic prompt is
removed but in-app account/session authentication remains required for AI
and family routes. Public-mode storage is isolated in its own PostgreSQL schema.
Use fictional data only.

Optional configuration:
- `ROOTS_VOICE_AGENT_URL`: published public HTTPS agent URL, without query
  secrets, credentials or fragments. The Voice Agents link remains pending until
  a separately authorized agent is published.
- `ROOTS_STUDIO_ENABLED=1`: explicitly enables new short single-speaker dubbing
  jobs, subject to account and global quota. Default off pending owner
  entitlement and billing/credits confirmation.
- `ROOTS_STUDIO_ALLOWED_USER`: optional demo-account ID allowlist for a controlled verification.

Never pull credentials into public logs, commit secrets, reset the database,
change the current Vercel project, or rotate existing environment settings during
routine releases. Build from the repo root via the linked Vercel CLI project.
The existing `vercel.json` builds the frontend and configures FastAPI.

Verify after any release: root UI, app health, in-app sign-in, unauthenticated
protected routes return 401, synthetic account chat, translation and new tools;
use synthetic test data and remove only that data where supported. Ensure no
production schema or existing account is deleted. Keep uploaded media below
platform request size limits. This is a public demo, not a secure household
messaging product.
