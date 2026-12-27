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
app.include_router(family_router)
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
            detail=str(e)
        )