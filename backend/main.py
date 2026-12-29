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
from fastapi.responses import FileResponse
from fastapi import Request
import os, secrets, base64

dist = Path(__file__).resolve().parents[1]/'frontend'/'dist'

@app.middleware("http")
async def private_demo(request: Request, call_next):
    password = os.getenv("DEMO_PASSWORD")
    if password and request.method != 'OPTIONS':
        expected='Basic '+base64.b64encode(('judge:'+password).encode()).decode()
        if not secrets.compare_digest(request.headers.get('authorization','').encode(),expected.encode()):
            return Response(status_code=401,headers={'WWW-Authenticate':'Basic realm="Roots"'})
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
