
import os
import sqlite3
from pathlib import Path
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from backend.services.sarvam import generate_conversation

router = APIRouter(prefix="/family", tags=["Family"])

DB_PATH = Path(os.environ.get("ROOTS_DB_PATH", str(Path(__file__).resolve().parents[1] / "roots.db")))
DB_PATH.parent.mkdir(parents=True, exist_ok=True)


def connect():
    conn = sqlite3.connect(DB_PATH, timeout=15)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db():
    with connect() as conn:
        conn.executescript("""
            CREATE TABLE IF NOT EXISTS members (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                relationship TEXT NOT NULL,
                language TEXT NOT NULL,
                interests TEXT,
                last_call TEXT
            );

            CREATE TABLE IF NOT EXISTS memories (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                member_id INTEGER NOT NULL,
                story TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY(member_id)
                    REFERENCES members(id) ON DELETE CASCADE
            );
        """)


class FamilyMember(BaseModel):
    name: str = Field(min_length=1)
    relationship: str
    language: str = "English"
    interests: str = ""
    last_call: str = "Unknown"


class Memory(BaseModel):
    story: str = Field(min_length=1)


def utc_now():
    return datetime.now(timezone.utc).isoformat()


init_db()


@router.post("/members")
def add_member(member: FamilyMember):
    with connect() as conn:
        cursor = conn.execute(
            """INSERT INTO members
            (name, relationship, language, interests, last_call)
            VALUES (?, ?, ?, ?, ?)""",
            (
                member.name,
                member.relationship,
                member.language,
                member.interests,
                member.last_call
            )
        )
        return {"success": True, "id": cursor.lastrowid}


@router.get("/members")
def get_members():
    with connect() as conn:
        rows = conn.execute(
            "SELECT * FROM members ORDER BY id DESC"
        ).fetchall()
        return [dict(row) for row in rows]


@router.put("/members/{member_id}")
def update_member(member_id: int, member: FamilyMember):
    with connect() as conn:
        cursor = conn.execute(
            """UPDATE members SET name=?, relationship=?,
            language=?, interests=?, last_call=? WHERE id=?""",
            (
                member.name,
                member.relationship,
                member.language,
                member.interests,
                member.last_call,
                member_id
            )
        )
        if cursor.rowcount == 0:
            raise HTTPException(404, "Member not found")
    return {"success": True}


@router.delete("/members/{member_id}")
def delete_member(member_id: int):
    with connect() as conn:
        cursor = conn.execute(
            "DELETE FROM members WHERE id=?",
            (member_id,)
        )
        if cursor.rowcount == 0:
            raise HTTPException(404, "Member not found")
    return {"success": True}


@router.post("/members/{member_id}/memories")
def save_memory(member_id: int, memory: Memory):
    with connect() as conn:
        member = conn.execute(
            "SELECT id FROM members WHERE id=?",
            (member_id,)
        ).fetchone()

        if not member:
            raise HTTPException(404, "Member not found")

        conn.execute(
            """INSERT INTO memories
            (member_id, story, created_at)
            VALUES (?, ?, ?)""",
            (member_id, memory.story, utc_now())
        )

    return {"success": True}


@router.get("/members/{member_id}/memories")
def get_memories(member_id: int):
    with connect() as conn:
        rows = conn.execute(
            """SELECT * FROM memories
            WHERE member_id=?
            ORDER BY id DESC""",
            (member_id,)
        ).fetchall()

    return [dict(row) for row in rows]


@router.post("/members/{member_id}/log-call")
def log_call(member_id: int):
    with connect() as conn:
        cursor = conn.execute(
            "UPDATE members SET last_call=? WHERE id=?",
            (utc_now(), member_id)
        )

        if cursor.rowcount == 0:
            raise HTTPException(404, "Member not found")

    return {"success": True}


@router.post("/members/{member_id}/suggestions")
def contextual_suggestions(member_id: int):
    with connect() as conn:
        member = conn.execute(
            "SELECT * FROM members WHERE id=?",
            (member_id,)
        ).fetchone()

        if not member:
            raise HTTPException(404, "Member not found")

        memories = conn.execute(
            """SELECT story FROM memories
            WHERE member_id=?
            ORDER BY id DESC LIMIT 5""",
            (member_id,)
        ).fetchall()

    history = "\n".join(row["story"] for row in memories)

    try:
        suggestions = generate_conversation(
            f"{member['name']} ({member['relationship']})",
            member["language"],
            f"{member['interests']}\nPrevious family memories:\n{history}",
            member["last_call"]
        )
    except Exception:
        raise HTTPException(502, "AI generation failed")

    return {
        "success": True,
        "suggestions": suggestions,
        "memories_used": len(memories)
    }
