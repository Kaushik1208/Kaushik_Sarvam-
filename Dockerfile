FROM node:24-slim AS build
WORKDIR /app/frontend
COPY frontend/ ./
RUN npm ci && npm run build
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend backend
COPY --from=build /app/frontend/dist frontend/dist
CMD ["sh","-c","test -n \"$DEMO_PASSWORD\" && exec python -m uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
