# Hosting Roots & Rings

This is a single-household demonstration. Use synthetic names and memories.
The whole demo is protected by the DEMO_PASSWORD setting. It is not end-to-end
encrypted and it is not ready for unrestricted public use. Share the judge
password separately. Never commit .env, private databases or API keys.

## 1. Persistent backend

Use a Docker web service on a host with a persistent volume, for example Render.
Deploy this project using the included Dockerfile. On Render, choose Docker, a
single instance and a paid plan that supports a persistent disk. Review pricing
before creating it. Mount the disk at /data. Set these variables in the host's
secret configuration:

- ROOTS_DB_PATH=/data/roots.db
- DEMO_PASSWORD: a strong unique demo password (HTTP Basic username judge)
- SARVAM_API_KEY: your own Sarvam key

The Dockerfile builds the frontend and serves it together with the API. The
host must provide HTTPS and route the assigned PORT to the service. Open its
HTTPS address and sign in as judge, then create two separate app accounts and
verify messages and translation. Restart the service and confirm the data is
retained. The Docker build requires npm and PyPI access.

## 2. Optional Vercel gateway

Vercel functions do not provide persistent writable SQLite storage. The
gateway configuration forwards all routes to the persistent service to keep
frontend and API on one origin and retain the existing authentication.

From the project root, replacing the example origin with your actual service:

    python3 deploy/prepare_vercel.py https://YOUR-BACKEND.onrender.com
    cd deploy/vercel-gateway
    npx vercel login
    npx vercel deploy

Use the preview URL to test Basic Auth, registration in two browser sessions,
DM delivery, translation and audio uploads. Confirm no data is accessible
without the demo password and no response is publicly cached. Once verified:

    npx vercel deploy --prod

The gateway does not create or host the database itself. If the proxy does not
pass authentication or larger uploads correctly, use the backend's own HTTPS
URL for the judges. No live deployment has been performed from this workspace.
Voice/video calls remain experimental and need suitable STUN/TURN networking.
