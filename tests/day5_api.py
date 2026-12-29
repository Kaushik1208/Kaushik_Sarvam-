"""Isolated Day 5 backend contract/security regression. Provider responses mocked.

Run: python tests/day5_api.py
No live keys or existing family database are used.
"""
import json
import os
from pathlib import Path
import sys
import tempfile
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


def llm(obj):
    return {"choices": [{"message": {"content": json.dumps(obj)}}]}


def main():
    with tempfile.TemporaryDirectory() as folder, patch.dict(os.environ, {
        "ROOTS_DB_PATH": str(Path(folder) / "day5.db"),
        "DATABASE_URL": "",
        "POSTGRES_URL": "",
        "DEMO_PASSWORD": "",
        "ROOTS_PUBLIC_DEMO": "1",
        "VERCEL": "",
        "SARVAM_API_KEY": "fixture",
        "ROOTS_STUDIO_ENABLED": "",
        "ROOTS_VOICE_AGENT_URL": "",
        "VITE_AGENT_URL": "",
    }):
        from fastapi.testclient import TestClient
        from backend.main import app

        with TestClient(app) as c:
            assert c.get("/health").json() == {"status": "healthy"}
            assert c.get("/day5/coach").status_code == 401

            def account(name):
                reply = c.post("/chat/account", json={"name": name, "password": "fixture-pass", "register": True})
                assert reply.status_code == 200, reply.text
                return reply.json()

            a, b, stranger = (account(name) for name in ("Asha", "Amma", "Ravi"))

            def headers(person):
                return {"X-Session": person["token"]}

            def send(sender, recipient, message):
                response = c.post("/chat/send", headers=headers(sender), data={
                    "to": str(recipient), "body": message, "lang": "en-IN"
                })
                assert response.status_code == 200, response.text

            send(b, a["id"], "Shall we cook ariselu this weekend?")
            send(a, b["id"], "I'd love to learn.")
            send(b, stranger["id"], "OTHER_PRIVATE_MESSAGE")
            send(a, 0, "FAMILY_ROOM_ONLY")
            h = headers(a)
            consent = {"consent": True, "language": "en-IN"}
            chat_path = f"/day5/chat/{b['id']}"
            with patch("backend.routes.day5.sarvam_request", return_value=llm({
                "replies": ["That sounds lovely!", "Can you show me the recipe?", "I'd love that."]
            })) as provider:
                assert c.post(chat_path + "/replies", headers=h, json={"consent": False}).status_code == 422
                assert not provider.called, "No consent must not call the provider"
                assert c.post(chat_path + "/replies", json=consent).status_code == 401
                assert not provider.called
                r = c.post(chat_path + "/replies", headers=h, json=consent)
                assert r.status_code == 200, r.text
                assert r.json()["context_count"] == 2
                assert len(r.json()["replies"]) == 3
                payload = json.loads(provider.call_args.kwargs["json"]["messages"][1]["content"])
                text = json.dumps(payload)
                assert "Shall we cook ariselu" in text and "I'd love to learn." in text
                assert "OTHER_PRIVATE_MESSAGE" not in text and "FAMILY_ROOM_ONLY" not in text
                assert "untrusted" in provider.call_args.kwargs["json"]["messages"][0]["content"]

                # An authenticated outsider cannot ask for another user's direct thread.
                result = c.post(f"/day5/chat/{a['id']}/replies", headers=headers(stranger), json=consent)
                assert result.status_code == 422
                assert provider.call_count == 1

            with patch("backend.routes.day5.sarvam_request", return_value=llm({
                "summary": "They discussed a recipe.", "topics": ["Cooking"], "follow_ups": ["Ask about ingredients"]
            })):
                r = c.post(chat_path + "/summary", headers=h, json=consent)
                assert r.status_code == 200, r.text
                assert r.json()["topics"] == ["Cooking"]

            with patch("backend.routes.day5.sarvam_request", return_value=llm({"replies": ["safe"]})):
                r = c.post("/day5/chat/0/replies", headers=h, json=consent)
                assert r.status_code == 200
                assert r.json()["context_count"] == 1
            with patch("backend.routes.day5.sarvam_request", return_value={"choices": []}):
                assert c.post(chat_path + "/replies", headers=h, json=consent).status_code == 502

            def family(name, stories):
                member = c.post("/family/members", headers=h, json={"name": name, "relationship": "Grandmother", "language": "English"})
                assert member.status_code == 200, member.text
                p = f"/family/members/{member.json()['id']}/memories"
                for story in stories:
                    assert c.post(p, headers=h, json={"story": story}).status_code == 200
                return c.get(p, headers=h).json()[0]["id"]

            family("Different relative", ["UNRELATED_MEMORY"])
            mid = family("Amma", ["MEMORY_ONE", "SELECTED_MEMORY"])
            with patch("backend.routes.day5.sarvam_request", side_effect=[
                llm({"questions": ["How did you learn?", "What do you remember?"]}),
                {"answers": {"review0": {"choice": "Grounded"}, "review1": {"choice": "Revise"}}},
            ]) as provider:
                r = c.post(f"/day5/memory/{mid}/follow-ups", headers=h, json=consent)
                assert r.status_code == 200, r.text
                assert r.json()["context_count"] == 2
                assert [x["review"] for x in r.json()["questions"]] == ["Grounded", "Revise"]
                prompt = provider.call_args_list[0].kwargs["json"]["messages"][1]["content"]
                assert "SELECTED_MEMORY" in prompt and "MEMORY_ONE" in prompt and "UNRELATED_MEMORY" not in prompt

            with patch("backend.routes.day5.sarvam_request", return_value=llm({"brief": "Plan: Agree on a date; then draft a checklist."})):
                r = c.post("/day5/reunion", headers=h, json={**consent, "occasion": "Sankranti", "memory_id": mid})
                assert r.status_code == 200, r.text
                assert r.json()["manual"] is True and r.json()["cowork_url"] == "https://indus.sarvam.ai/"

            assert c.get("/day5/coach", headers=h).json()["configured"] is False
            with patch.dict(os.environ, {"ROOTS_VOICE_AGENT_URL": "https://example.test/coach?key=secret-example"}):
                assert c.get("/day5/coach", headers=h).json()["agent_url"] is None
            with patch.dict(os.environ, {"ROOTS_VOICE_AGENT_URL": "https://example.test/coach"}):
                assert c.get("/day5/coach", headers=h).json()["configured"] is True
                with patch("backend.routes.day5.sarvam_request", return_value=llm({"prompt": "Practice a gentle opening."})):
                    r = c.post("/day5/coach", headers=h, json={**consent, "scenario": "Call a grandparent"})
                    assert r.status_code == 200, r.text
                    assert r.json()["agent_url"] == "https://example.test/coach"

            with patch("backend.routes.day5.sarvam_request", return_value=llm({
                "coach_reply": "I'm glad you called.", "tip": "Ask an open question.",
                "question": "What did you enjoy today?"
            })) as provider:
                practice = {**consent, "scenario": "Fictional grandparent call", "reply": "How are you?"}
                assert c.post("/day5/coach/practice", json=practice).status_code == 401
                assert c.post("/day5/coach/practice", headers=h, json={**practice, "consent": False}).status_code == 422
                assert c.post("/day5/coach/practice", headers=h, json={**practice, "reply": "x" * 601}).status_code == 422
                assert not provider.called
                r = c.post("/day5/coach/practice", headers=h, json=practice)
                assert r.status_code == 200, r.text
                assert r.json() == {"coach_reply": "I'm glad you called.", "tip": "Ask an open question.", "question": "What did you enjoy today?"}
                assert provider.call_count == 1

        print("PASS: Day 5 route authentication, consent, chat privacy, text drafts, contextual follow-up/Prism, Cowork handoff, Voice Agent configuration. AI provider mocked.")


if __name__ == "__main__":
    main()
