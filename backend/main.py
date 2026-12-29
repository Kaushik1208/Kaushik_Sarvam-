from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from backend.services.sarvam import generate_conversation
from backend.routes.family import router as family_router
from backend.routes.voice import router as voice_router

app = FastAPI(
    title="Roots & Rings API",
    version="0.1.0",
    
)
from backend.routes.stories import router as stories_router
app.include_router(stories_router)
app.include_router(family_router)
app.include_router(voice_router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174"
    ],
    allow_methods=["*"],
    allow_headers=["*"]
)


class ConversationRequest(BaseModel):
    member: str
    language: str
    interests: str
    last_call: str


@app.get("/")
def home():
    return {
        "project": "Roots & Rings",
        "track": "Call Family More",
        "status": "Running"
    }


@app.get("/health")
def health():
    return {"status": "healthy"}


@app.post("/conversation-starter")
def conversation_starter(data: ConversationRequest):

    try:
        result = generate_conversation(
            data.member,
            data.language,
            data.interests,
            data.last_call
        )

        return {
            "success": True,
            "suggestions": result
        }

    except Exception as e:
        raise HTTPException(
            status_code=502,
            detail="Conversation service unavailable"
        )

from pathlib import Path
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse
from starlette.concurrency import run_in_threadpool
from fastapi import Request
import os, secrets, base64
from datetime import datetime, timezone

dist = Path(__file__).resolve().parents[1]/'frontend'/'dist'

def consume_ai_budget():
    from backend.routes.family import connect
    day = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    with connect() as db:
        db.execute("CREATE TABLE IF NOT EXISTS demo_ai_budget (day TEXT PRIMARY KEY, calls INTEGER NOT NULL)")
        result = db.execute("""INSERT INTO demo_ai_budget(day,calls) VALUES(?,1)
          ON CONFLICT(day) DO UPDATE SET calls=demo_ai_budget.calls+1
          WHERE demo_ai_budget.calls < 120 RETURNING calls""", (day,)).fetchone()
        return result is not None

@app.middleware("http")
async def private_demo(request: Request, call_next):
    password = os.getenv("DEMO_PASSWORD")
    public = os.getenv("ROOTS_PUBLIC_DEMO") == "1"
    if os.getenv("VERCEL") == "1" and not password and not public:
        return Response(status_code=503, content="Deployment requires DEMO_PASSWORD.")
    if password and not public and request.method != 'OPTIONS':
        expected='Basic '+base64.b64encode(('judge:'+password).encode()).decode()
        if not secrets.compare_digest(request.headers.get('authorization','').encode(),expected.encode()):
            return Response(status_code=401,headers={'WWW-Authenticate':'Basic realm="Roots"'})
    path = request.url.path
    if public and request.method != "OPTIONS":
        restricted = path.startswith(("/family/", "/voice/", "/stories/", "/day5/", "/studio/")) or path == "/conversation-starter" or path.startswith("/chat/translate/")
        if restricted:
            from backend.routes.chat import user
            try:
                await run_in_threadpool(user, request.headers.get("x-session", ""))
            except HTTPException as exc:
                return JSONResponse({"detail":exc.detail},status_code=exc.status_code,headers={"Cache-Control":"private, no-store"})
            ai_call = request.method == "POST" and (path.startswith("/voice/") or path.startswith("/chat/translate/") or path == "/conversation-starter" or path.endswith("/suggestions") or path.endswith("/next") or path in {"/stories/dictate", "/stories/letter"} or path.startswith("/day5/") or (path == "/studio/jobs" and os.getenv("ROOTS_STUDIO_ENABLED") == "1"))
            if ai_call and not await run_in_threadpool(consume_ai_budget):
                return JSONResponse({"detail":"Today's public demo AI limit has been reached."},status_code=429,headers={"Cache-Control":"private, no-store"})
    if request.url.path=='/' and dist.joinpath('index.html').exists():
        return FileResponse(dist/'index.html',headers={'Cache-Control':'no-store'})
    response = await call_next(request)
    if not request.url.path.startswith("/assets/"):
        response.headers["Cache-Control"] = "private, no-store"
    return response

from fastapi.responses import Response
if (dist/'assets').exists():
    app.mount('/assets',StaticFiles(directory=dist/'assets'))

from backend.routes.chat import router as chat_router
app.include_router(chat_router)

from backend.routes.day5 import router as day5_router
app.include_router(day5_router)

from backend.routes.studio import router as studio_router
app.include_router(studio_router)
