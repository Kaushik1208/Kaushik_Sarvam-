"""Isolated Content Studio contract/security tests. All provider calls are mocked."""
import io
import os
from pathlib import Path
import sys
import tempfile
import wave
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


def audio(seconds=2):
    out = io.BytesIO()
    with wave.open(out, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(8000)
        w.writeframes(b"\x00\x00" * 8000 * seconds)
    return out.getvalue()


def reply(data, status=200):
    return Mock(status_code=status, **{"json.return_value": {"data": data}})


def main():
    with tempfile.TemporaryDirectory() as folder, patch.dict(os.environ, {
        "ROOTS_DB_PATH": str(Path(folder) / "studio.db"),
        "DATABASE_URL": "", "POSTGRES_URL": "", "DEMO_PASSWORD": "",
        "ROOTS_PUBLIC_DEMO": "1", "VERCEL": "",
        "SARVAM_API_KEY": "fixture", "ROOTS_STUDIO_ENABLED": "",
    }):
        from fastapi.testclient import TestClient
        from backend.main import app
        from backend.routes import studio
        with TestClient(app) as c:
            def account(name):
                r = c.post("/chat/account", json={"name": name, "password": "fixture-pass", "register": True})
                assert r.status_code == 200, r.text
                return {"X-Session": r.json()["token"]}

            alice, bob, carol, dan = [account(name) for name in ("Alice", "Bob", "Carol", "Dan")]
            base = {"source": "en-IN", "target": "te-IN", "consent": "true", "single_speaker": "true", "fictional": "true"}

            def start(headers, data=base, clip=None):
                return c.post("/studio/jobs", headers=headers, data=data,
                              files={"file": ("story.wav", clip if clip is not None else audio(), "audio/wav")})

            assert c.get("/studio/config").status_code == 401
            assert c.get("/studio/config", headers=alice).json()["mode"] == "manual_only"
            assert start(alice).status_code == 503
            with patch.dict(os.environ, {"ROOTS_STUDIO_ENABLED": "1", "ROOTS_STUDIO_ALLOWED_USER": "1"}):
                assert c.get("/studio/config", headers=alice).json()["enabled"]
                assert not c.get("/studio/config", headers=bob).json()["enabled"]
                assert start(bob).status_code == 503

            with patch.dict(os.environ, {"ROOTS_STUDIO_ENABLED": "1"}), \
                    patch("backend.routes.studio.requests.request") as req, \
                    patch("backend.routes.studio.requests.put") as put:
                put.return_value = Mock(status_code=201)
                assert start(alice, {**base, "consent": "false"}).status_code == 422
                assert start(alice, {**base, "single_speaker": "false"}).status_code == 422
                assert start(alice, {**base, "fictional": "false"}).status_code == 422
                assert start(alice, {**base, "target": "en-IN"}).status_code == 422
                assert start(alice, {**base, "target": "od-IN"}).status_code == 422
                assert start(alice, clip=b"not a wave").status_code == 422
                assert start(alice, clip=audio(31)).status_code == 422
                assert start(alice, clip=b"X" * (studio.MAX_BYTES + 1)).status_code == 413
                assert not req.called and not put.called

                req.side_effect = [
                    reply({"job_id": "dub_fixture", "upload_url": "https://safe.blob.core.windows.net/clips/fake?sig=x", "voice_cloning": False}),
                    reply({"status": "processing"}),
                ]
                r = start(alice)
                assert r.status_code == 200, r.text
                local_id = r.json()["job_id"]
                assert local_id != "dub_fixture"
                kwargs = req.call_args_list[0].kwargs
                assert kwargs["json"]["voice_cloning"] is False
                assert kwargs["json"]["num_speakers"] == 1
                assert kwargs["json"]["voice_id"] == "ishita"
                assert kwargs["json"]["editor_flow"] is False
                assert kwargs["json"]["export_options"] == ["audio", "srt"]
                assert put.call_args.kwargs["headers"] == {"Content-Type": "audio/wav", "x-ms-blob-type": "BlockBlob"}
                assert put.call_args.kwargs["allow_redirects"] is False
                assert start(alice).status_code == 429
                assert c.get(f"/studio/jobs/{local_id}", headers=bob).status_code == 404
                assert c.get("/studio/config", headers=bob).json()["last_job"] is None

                req.side_effect = [
                    reply({"status": "completed", "progress": 100}),
                    reply({"exports": [
                        {"target_language": "te-IN", "export_type": "audio", "status": "completed", "is_stale": False,
                         "download_url": "https://api.sarvam.ai/dubbing/exports/dub_fixture/te-IN/audio?sig=fake"},
                        {"target_language": "te-IN", "export_type": "srt", "status": "completed", "is_stale": True,
                         "download_url": "https://api.sarvam.ai/dubbing/exports/dub_fixture/te-IN/srt?sig=stale"},
                        {"target_language": "hi-IN", "export_type": "srt", "status": "completed", "download_url": "https://api.sarvam.ai/file?sig=wrong"},
                    ]}),
                ]
                r = c.get(f"/studio/jobs/{local_id}", headers=alice)
                assert r.status_code == 200 and r.headers["cache-control"] == "private, no-store", r.text
                assert len(r.json()["exports"]) == 1, r.text
                assert r.json()["exports"][0]["type"] == "audio"
                assert c.get(f"/studio/jobs/{local_id}", headers=alice).status_code == 429
                assert c.get("/studio/config", headers=alice).json()["last_job"]["id"] == local_id

                # Malformed or unsafe signed upload URLs and provider-forced cloning never get data.
                put.reset_mock()
                req.side_effect = [reply({"job_id": "evil", "upload_url": "https://evil.invalid/upload?sig=x"})]
                r = start(bob)
                assert r.status_code == 502
                assert not put.called
                req.side_effect = [reply({
                    "job_id": "clone", "upload_url": "https://safe.blob.core.windows.net/clips/fake?sig=x",
                    "voice_cloning": True,
                })]
                r = start(carol)
                assert r.status_code == 502
                assert not put.called
                assert start(dan).status_code == 429
                assert c.get("/studio/jobs/evil", headers=bob).status_code == 404
                assert c.get("/studio/jobs/clone", headers=carol).status_code == 404
    print("PASS: Content Studio mocked lifecycle, consent, short WAV, quotas, ownership and signed-link safety")


if __name__ == "__main__":
    main()
