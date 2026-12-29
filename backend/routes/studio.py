"""Opt-in Content Studio dubbing of short, consented fictional story clips.

Source audio is validated and forwarded without retaining it. Only local job IDs
and provider status are persisted, scoped to the signed-in account. Download
links are short-lived and returned only on an authorized status request.
"""
import io
import os
import re
import secrets
import time
import wave
from datetime import datetime, timezone
from urllib.parse import urlsplit

import requests
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import JSONResponse

from .chat import user
from .family import connect

router = APIRouter(prefix="/studio", tags=["Family Story Studio"])
API = "https://api.sarvam.ai/dubbing"
LANGUAGES = frozenset(
    ("en-IN", "hi-IN", "te-IN", "ta-IN", "kn-IN", "ml-IN", "bn-IN",
     "or-IN", "as-IN", "pa-IN", "gu-IN", "mr-IN")
)
MAX_BYTES = 3_000_000
MAX_SECONDS = 30
JOB_ID = re.compile(r"[A-Za-z0-9_-]{1,128}")
TERMINAL = frozenset(("completed", "partial_failure", "failed", "deleted"))


def _init(db):
    db.executescript("""
        CREATE TABLE IF NOT EXISTS studio_jobs (
            id TEXT PRIMARY KEY, person BIGINT NOT NULL, day TEXT NOT NULL,
            target TEXT NOT NULL, provider_id TEXT, status TEXT NOT NULL,
            UNIQUE(person, day)
        );
        CREATE TABLE IF NOT EXISTS studio_quota (
            day TEXT PRIMARY KEY, calls INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS studio_poll (
            id TEXT PRIMARY KEY, checked BIGINT NOT NULL
        );
    """)


def _enabled(uid):
    # Optional allowlist isolates a controlled verification from the public demo.
    allowed = os.getenv("ROOTS_STUDIO_ALLOWED_USER", "").strip()
    return (os.getenv("ROOTS_STUDIO_ENABLED") == "1"
            and bool(os.getenv("SARVAM_API_KEY"))
            and (not allowed or allowed == str(uid)))


def _reserve(uid, target):
    day = datetime.now(timezone.utc).date().isoformat()
    local_id = secrets.token_hex(16)
    with connect() as db:
        _init(db)
        if db.execute("SELECT id FROM studio_jobs WHERE person=? AND day=?", (uid, day)).fetchone():
            raise HTTPException(429, "One dubbing attempt per account per day. Check your previous job.")
        saved = db.execute(
            """INSERT INTO studio_jobs(id,person,day,target,status)
               VALUES(?,?,?,?,?) ON CONFLICT(person,day) DO NOTHING RETURNING id""",
            (local_id, uid, day, target, "creating"),
        ).fetchone()
        if not saved:
            raise HTTPException(429, "One dubbing attempt per account per day.")
        quota = db.execute(
            """INSERT INTO studio_quota(day,calls) VALUES(?,1)
               ON CONFLICT(day) DO UPDATE SET calls=studio_quota.calls+1
               WHERE studio_quota.calls < 3 RETURNING calls""",
            (day,),
        ).fetchone()
        if not quota:
            # The context manager rolls back the reservation as well.
            raise HTTPException(429, "Today's Story Studio limit has been reached.")
    return local_id


def _update(local_id, uid, status, provider_id=None):
    with connect() as db:
        if provider_id:
            db.execute("UPDATE studio_jobs SET status=?,provider_id=? WHERE id=? AND person=?",
                       (status, provider_id, local_id, uid))
        else:
            db.execute("UPDATE studio_jobs SET status=? WHERE id=? AND person=?",
                       (status, local_id, uid))


def _job(local_id, uid):
    if not JOB_ID.fullmatch(local_id):
        raise HTTPException(404, "Story job not found.")
    with connect() as db:
        _init(db)
        row = db.execute("SELECT * FROM studio_jobs WHERE id=? AND person=?", (local_id, uid)).fetchone()
    if not row:
        raise HTTPException(404, "Story job not found.")
    return row


def _provider(method, path, **kwargs):
    key = os.getenv("SARVAM_API_KEY")
    if not key:
        raise HTTPException(503, "Content Studio credentials are not configured.")
    try:
        response = requests.request(
            method, API + path, headers={"api-subscription-key": key},
            timeout=(5, 15), allow_redirects=False, **kwargs,
        )
    except requests.RequestException:
        raise HTTPException(502, "Cannot reach Content Studio. Check the job before retrying.") from None
    if not 200 <= response.status_code < 300:
        if response.status_code in (401, 403):
            raise HTTPException(502, "Content Studio access is not authorized for this account.")
        if response.status_code == 402:
            raise HTTPException(502, "Content Studio requires an active plan or credits.")
        if response.status_code == 429:
            raise HTTPException(502, "Content Studio is rate limited. Check the job later.")
        raise HTTPException(502, f"Content Studio returned HTTP {response.status_code}. Check input and account access.")
    try:
        data = response.json().get("data")
    except (ValueError, AttributeError):
        data = None
    if not isinstance(data, dict):
        raise HTTPException(502, "Unexpected Content Studio response.")
    return data


def _signed_https(url, *, upload=False):
    """Only accept documented Sarvam / Azure signed URLs, no redirects or credentials."""
    if not isinstance(url, str) or len(url) > 4096:
        return False
    try:
        parsed = urlsplit(url)
        host = parsed.hostname or ""
        return (
            parsed.scheme == "https" and not parsed.username and not parsed.password
            and parsed.port in (None, 443) and bool(parsed.query)
            and (
                (host == "api.sarvam.ai" and parsed.path.startswith(
                    "/dubbing/uploads/" if upload else "/dubbing/exports/"
                )) or host.endswith(".blob.core.windows.net")
            )
        )
    except ValueError:
        return False


def _clean_wav(file):
    if file.content_type not in ("audio/wav", "audio/x-wav", "audio/wave", "application/octet-stream"):
        raise HTTPException(422, "Use a short, uncompressed WAV audio file.")
    data = file.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "Story audio must be under 3 MB.")
    try:
        with wave.open(io.BytesIO(data), "rb") as wav:
            channels, width, rate, frames = (wav.getnchannels(), wav.getsampwidth(), wav.getframerate(), wav.getnframes())
            if (
                wav.getcomptype() != "NONE" or channels not in (1, 2) or width not in (1, 2, 3, 4)
                or not 8000 <= rate <= 48000 or not 1 <= frames / rate <= MAX_SECONDS
            ):
                raise ValueError("format")
            pcm = wav.readframes(frames)
            if len(pcm) != frames * channels * width:
                raise ValueError("truncated")
        # Rewrite WAV without arbitrary chunks/metadata, avoiding accidental disclosure.
        output = io.BytesIO()
        with wave.open(output, "wb") as clean:
            clean.setnchannels(channels)
            clean.setsampwidth(width)
            clean.setframerate(rate)
            clean.writeframes(pcm)
        return output.getvalue()
    except (ValueError, EOFError, wave.Error, ZeroDivisionError):
        raise HTTPException(422, "Use a valid PCM WAV of 1–30 seconds (8–48 kHz).") from None


@router.get("/config")
def config(uid: int = Depends(user)):
    with connect() as db:
        _init(db)
        row = db.execute(
            "SELECT id,status,target FROM studio_jobs WHERE person=? ORDER BY day DESC LIMIT 1", (uid,)
        ).fetchone()
    return {
        "enabled": _enabled(uid),
        "mode": "live_api" if _enabled(uid) else "manual_only",
        "max_seconds": MAX_SECONDS,
        "max_bytes": MAX_BYTES,
        "last_job": dict(row) if row else None,
    }


@router.post("/jobs")
def start_job(
    file: UploadFile = File(...), source: str = Form(...), target: str = Form(...),
    consent: bool = Form(False), single_speaker: bool = Form(False),
    fictional: bool = Form(False), uid: int = Depends(user),
):
    if not _enabled(uid):
        raise HTTPException(503, "Live dubbing is disabled. Prepare your story and open Content Studio manually.")
    if not consent or not single_speaker or not fictional:
        raise HTTPException(422, "Confirm permission, one speaker, and fictional demo audio before uploading.")
    if source not in LANGUAGES or target not in LANGUAGES or source == target:
        raise HTTPException(422, "Choose two different supported languages.")
    audio = _clean_wav(file)
    local_id = _reserve(uid, target)
    remote_id = None
    try:
        created = _provider("POST", "/jobs", json={
            "src_lang": source, "target_langs": [target], "export_options": ["audio", "srt"],
            "voice_cloning": False, "voice_id": "ishita", "num_speakers": 1,
            "editor_flow": False, "job_name": "Roots and Rings fictional story",
        })
        remote_id, signed = created.get("job_id"), created.get("upload_url")
        if (
            not isinstance(remote_id, str) or not JOB_ID.fullmatch(remote_id)
            or not _signed_https(signed, upload=True) or created.get("voice_cloning") is True
        ):
            remote_id = None
            raise HTTPException(502, "Content Studio did not provide a safe preset-voice upload.")
        _update(local_id, uid, "uploading", remote_id)
        try:
            # The signed upload URL authorizes storage. Never forward the Sarvam API key.
            uploaded = requests.put(
                signed, data=audio,
                headers={"Content-Type": "audio/wav", "x-ms-blob-type": "BlockBlob"},
                timeout=(5, 15), allow_redirects=False,
            )
        except requests.RequestException:
            raise HTTPException(502, "Could not upload the clip to Content Studio.") from None
        if not 200 <= uploaded.status_code < 300:
            raise HTTPException(502, "Content Studio upload failed.")
        _update(local_id, uid, "starting")
        _provider("POST", f"/jobs/{remote_id}/start")
        _update(local_id, uid, "queued")
    except HTTPException as exc:
        _update(local_id, uid, "needs_check" if remote_id else "failed")
        # Keep the local identifier even for a partial failure. Don't encourage a duplicate paid job.
        return JSONResponse(
            status_code=502,
            content={"detail": exc.detail, "job_id": local_id},
            headers={"Cache-Control": "private, no-store"},
        )
    return {"job_id": local_id, "status": "queued", "target": target}


@router.get("/jobs/{job_id}")
def status(job_id: str, uid: int = Depends(user)):
    row = _job(job_id, uid)
    remote_id = row["provider_id"]
    if not remote_id:
        return {"job_id": job_id, "status": row["status"], "target": row["target"], "exports": []}
    # Polling is per owned job and bounded across serverless instances.
    now = int(time.time())
    with connect() as db:
        allowed = db.execute(
            """INSERT INTO studio_poll(id,checked) VALUES(?,?)
               ON CONFLICT(id) DO UPDATE SET checked=excluded.checked
               WHERE studio_poll.checked <= ? RETURNING id""",
            (job_id, now, now - 10),
        ).fetchone()
        if not allowed:
            raise HTTPException(429, "Please wait 10 seconds before refreshing this job.")
    live = _provider("GET", f"/jobs/{remote_id}/live-status")
    current = live.get("status")
    if current not in ("not_started", "queued", "in_progress", *TERMINAL):
        raise HTTPException(502, "Unknown Content Studio job state.")
    _update(job_id, uid, current)
    progress = live.get("progress")
    progress = max(0, min(100, progress)) if isinstance(progress, (int, float)) else None
    exports = []
    settled = False
    if current in ("completed", "partial_failure"):
        reported = _provider("GET", f"/jobs/{remote_id}/export-status", params={"limit": 10}).get("exports", [])
        if not isinstance(reported, list):
            reported = []
        done = set()
        for item in reported:
            if not isinstance(item, dict) or item.get("target_language") != row["target"]:
                continue
            fmt, state = item.get("export_type"), item.get("status")
            if fmt not in ("audio", "srt"):
                continue
            if state in ("failed", "completed"):
                done.add(fmt)
            url = item.get("download_url")
            if state == "completed" and not item.get("is_stale") and _signed_https(url):
                exports.append({"type": fmt, "download_url": url})
        settled = {"audio", "srt"} <= done
    return JSONResponse({
        "job_id": job_id, "status": current, "progress": progress, "target": row["target"],
        "exports": exports, "exports_settled": settled,
    }, headers={"Cache-Control": "private, no-store"})
