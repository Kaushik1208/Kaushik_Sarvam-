
import os
import base64
import requests

from dotenv import load_dotenv
from fastapi import (
    APIRouter, HTTPException,
    UploadFile, File, Form
)
from fastapi.responses import Response
from pydantic import BaseModel, Field

load_dotenv()

router = APIRouter(
    prefix="/voice",
    tags=["Voice Intelligence"]
)

BASE_URL = "https://api.sarvam.ai"


def sarvam_request(endpoint, **kwargs):
    api_key = os.getenv("SARVAM_API_KEY")

    if not api_key:
        raise HTTPException(500, "Sarvam API key missing")

    try:
        response = requests.post(
            BASE_URL + endpoint,
            headers={
                "api-subscription-key": api_key
            },
            timeout=90, allow_redirects=False,
            **kwargs
        )
    except requests.RequestException:
        raise HTTPException(502, "Cannot reach Sarvam API")

    if not response.ok:
     raise HTTPException(
        status_code=502,
        detail=f"Sarvam error {response.status_code}. Check input and account access."
    )

    return response.json()


class TranslationRequest(BaseModel):
    text: str = Field(min_length=1, max_length=1000)
    source_language: str = "te-IN"
    target_language: str = "en-IN"


class SpeechRequest(BaseModel):
    text: str = Field(min_length=1, max_length=2500)
    language: str = "te-IN"
    speaker: str = "priya"


# SAARAS — Speech to Text

@router.post("/transcribe")
def transcribe(
    file: UploadFile = File(...),
    language: str = Form("unknown")
):
    audio = file.file.read(10 * 1024 * 1024 + 1)

    if not audio:
        raise HTTPException(400, "Empty audio file")

    if len(audio) > 10 * 1024 * 1024:
        raise HTTPException(413, "Audio file too large")

    result = sarvam_request(
        "/speech-to-text",
        files={
            "file": (
                file.filename or "recording.wav",
                audio,
                (file.content_type or "audio/wav").split(";")[0].strip()
            )
        },
        data={
            "model": "saaras:v4",
            "mode": "transcribe",
            "language_code": language
        }
    )

    return {
        "success": True,
        "product": "Saaras",
        "transcript": result.get("transcript"),
        "language": result.get("language_code")
    }


# MAYURA — Translation

@router.post("/translate")
def translate(data: TranslationRequest):
    result = sarvam_request(
        "/translate",
        json={
            "input": data.text,
            "source_language_code": data.source_language,
            "target_language_code": data.target_language,
            "model": "mayura:v1",
            "mode": "classic-colloquial"
        }
    )

    return {
        "success": True,
        "product": "Mayura",
        "translated_text": result.get("translated_text"),
        "target_language": data.target_language
    }


# BULBUL — Text to Speech

@router.post(
    "/speak",
    responses={
        200: {
            "content": {
                "audio/wav": {
                    "schema": {
                        "type": "string",
                        "format": "binary"
                    }
                }
            }
        }
    }
)
def speak(data: SpeechRequest):
    result = sarvam_request(
        "/text-to-speech",
        json={
            "text": data.text,
            "language_code": data.language,
            "model": "bulbul:v3",
            "speaker": data.speaker,
            "output_audio_codec": "wav"
        }
    )

    audios = result.get("audios", [])

    if not audios:
        raise HTTPException(502, "No audio generated")

    audio = base64.b64decode(audios[0])

    return Response(
        content=audio,
        media_type="audio/wav",
        headers={
            "Content-Disposition":
                'inline; filename="roots-voice.wav"'
        }
    )
    