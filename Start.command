#!/bin/bash
set -e
cd "$(dirname "$0")"
if [ ! -f .env ]; then
  cp .env.example .env
  echo 'Edit .env with your Sarvam API key to enable AI. Restart after saving.'
fi
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
if [ ! -f frontend/dist/index.html ]; then
  (cd frontend && npm ci && npm run build)
fi
exec .venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
