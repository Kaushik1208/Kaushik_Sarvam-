"""Browser regression for Day 5 UI. Uses synthetic data and mocked AI responses.
Run against tests/fixture_server.py with a fresh isolated database.
"""
import os
import io
import wave
from playwright.sync_api import sync_playwright, expect

BASE = os.getenv("ROOTS_TEST_URL", "http://localhost:8354")
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"), args=["--no-sandbox", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"])
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    errors = []
    calls = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.set_default_timeout(10000)
    page.goto(BASE)
    page.locator("input[name=name]").fill("Day5Tester")
    page.locator("input[name=password]").fill("fictional-pass")
    page.get_by_text("Join family", exact=True).click()
    page.locator(".contact").first.wait_for()
    page.locator(".contact").first.click()
    composer = page.locator(".compose textarea")
    composer.fill("Original draft")

    def fake(route):
        req = route.request
        path = req.url.split(BASE)[-1]
        assert req.headers.get("x-session"), "Missing session"
        body = req.post_data_json if req.method == "POST" else None
        calls.append((path, body))
        if req.method == "POST":
            assert body["consent"] is True
            assert "language" in body
        if path.endswith("/replies"):
            data = {"replies": ["Would you share the recipe?", "Let's cook together."], "context_count": 2}
        elif path.endswith("/summary"):
            data = {"summary": "Ammamma shared a recipe.", "topics": ["Cooking"], "follow_ups": ["Ask about childhood"], "context_count": 2}
        elif path.endswith("/practice"):
            data = {"coach_reply": "I'd love to tell you.", "tip": "Ask one question at a time.", "question": "What dish did you enjoy?"}
        elif path.endswith("/coach"):
            data = {"agent_url": None, "configured": False, "practice_prompt": "Practice listening.", "manual": True}
            if req.method == "POST":
                data["prompt"] = "Practice asking about a fictional recipe."
        elif path.endswith("/reunion"):
            data = {"brief": "Review possible reunion plans.", "manual": True, "cowork_url": "https://indus.sarvam.ai/"}
        elif path.endswith("/follow-ups"):
            data = {"questions": [{"question": "Who taught you?", "review": "Grounded"}, {"question": "Where did the recipe start?", "review": "Revise"}], "context_count": 1}
        else:
            route.continue_()
            return
        route.fulfill(status=200, json=data)

    page.route("**/day5/**", fake)
    speech_calls = []
    def fake_speech(route):
        req = route.request
        assert req.headers.get("x-session")
        speech_calls.append(req.url)
        if req.url.endswith("/transcribe"):
            assert "multipart/form-data" in req.headers["content-type"]
            route.fulfill(status=200, json={"transcript": "Can you share a fictional cooking story?"})
        else:
            assert req.post_data_json["text"] == "I'd love to tell you."
            assert req.post_data_json["language"] == "en-IN"
            data = io.BytesIO()
            with wave.open(data, "wb") as audio:
                audio.setnchannels(1)
                audio.setsampwidth(2)
                audio.setframerate(8000)
                audio.writeframes(b"\0\0" * 8000)
            route.fulfill(status=200, content_type="audio/wav", body=data.getvalue())
    page.route("**/voice/transcribe", fake_speech)
    page.route("**/voice/speak", fake_speech)
    page.get_by_role("button", name="Family AI tools", exact=True).click()
    dialog = page.get_by_role("dialog")
    dialog.wait_for()
    generate = dialog.get_by_role("button", name="Suggest replies")
    assert generate.is_disabled() and not calls
    dialog.locator("input[type=checkbox]").check()
    generate.click()
    dialog.get_by_text("Would you share the recipe?", exact=True).wait_for()
    assert calls[-1] == ("/day5/chat/0/replies", {"consent": True, "language": "en-IN"})
    page.once("dialog", lambda d: d.dismiss())
    dialog.get_by_role("button", name="Use as draft").first.click()
    assert composer.input_value() == "Original draft"
    assert dialog.is_visible()
    page.once("dialog", lambda d: d.accept())
    dialog.get_by_role("button", name="Use as draft").first.click()
    dialog.wait_for(state="hidden")
    assert composer.input_value() == "Would you share the recipe?"
    print("PASS: consent gates replies, selected chat and session, draft cancel/accept; no auto-send")

    page.get_by_role("button", name="Family AI tools", exact=True).click()
    dialog.get_by_role("button", name="Summary", exact=True).click()
    dialog.locator("input[type=checkbox]").check()
    dialog.get_by_role("button", name="Summarize conversation").click()
    dialog.get_by_text("Ammamma shared a recipe.", exact=True).wait_for()
    assert dialog.get_by_text("Cooking", exact=True).is_visible()
    dialog.get_by_role("button", name="Voice coach", exact=True).click()
    dialog.get_by_text("Agent not connected.", exact=True).wait_for()
    dialog.get_by_label("What would you like to practice?").fill("Ask about a recipe")
    dialog.locator("input[type=checkbox]").first.check()
    dialog.get_by_role("button", name="Prepare practice prompt").click()
    dialog.get_by_label("Review and edit the practice prompt").wait_for()
    dialog.get_by_text("Optional: Record your practice message (Saaras)").click()
    dialog.get_by_role("button", name="Start recording").click()
    dialog.get_by_role("button", name="Stop recording").wait_for()
    page.wait_for_timeout(1000)
    dialog.get_by_role("button", name="Stop recording").click()
    dialog.get_by_role("button", name="Clear recording").wait_for()
    assert not speech_calls
    transcribe = dialog.get_by_role("button", name="Transcribe practice recording")
    assert transcribe.is_disabled()
    dialog.get_by_label("I have permission to send this recording to Sarvam Saaras for transcription.").check()
    transcribe.click()
    expect(dialog.get_by_label("Your practice message")).to_have_value("Can you share a fictional cooking story?")
    dialog.get_by_label("I have permission to send my scenario and practice reply to Sarvam 105B.").check()
    dialog.get_by_role("button", name="Get coaching feedback").click()
    dialog.get_by_text("Ask one question at a time.", exact=True).wait_for()
    playback = dialog.get_by_role("button", name="Generate Bulbul playback")
    assert playback.is_disabled() and len(speech_calls) == 1
    dialog.get_by_label("I have permission to send the generated practice response to Sarvam Bulbul for spoken playback.").check()
    playback.click()
    audio = dialog.get_by_label("Review generated practice response audio")
    audio.wait_for()
    assert audio.evaluate("e => e.src.startsWith('blob:') && e.paused")
    assert len(speech_calls) == 2
    dialog.get_by_role("button", name="Reunion plan", exact=True).click()
    dialog.get_by_label("Occasion", exact=True).fill("Fictional family gathering")
    dialog.get_by_role("button", name="Make a brief without AI").click()
    assert "Fictional family gathering" in dialog.get_by_label("Review, redact and edit before copying").input_value()
    assert dialog.get_by_role("link", name="Open Indus Cowork").is_visible()
    dialog.locator("input[type=checkbox]").check()
    dialog.get_by_role("button", name="Generate AI planning brief").click()
    expect(dialog.get_by_label("Review, redact and edit before copying")).to_have_value("Review possible reunion plans.")
    page.set_viewport_size({"width": 390, "height": 844})
    assert page.evaluate("document.querySelector('dialog').getBoundingClientRect().width <= innerWidth")
    page.keyboard.press("Escape")
    dialog.wait_for(state="hidden")
    assert composer.is_visible()
    assert composer.input_value() == "Would you share the recipe?"
    print("PASS: summary, coach prep + Saaras recording/transcription + 105B rehearsal + Bulbul playback, consent and no autoplay, Cowork manual handoff, mobile dialog & Escape")

    # Family tools use a fictional shared memory; test backend fixture saves local sample only.
    page.get_by_title("Family tools", exact=True).click()
    page.get_by_role("button", name="Try Ammamma’s story").click()
    page.get_by_role("button", name="Ask about this next", exact=True).wait_for()
    before = len(calls)
    page.once("dialog", lambda d: d.dismiss())
    page.get_by_role("button", name="Ask about this next", exact=True).click()
    assert len(calls) == before
    page.once("dialog", lambda d: d.accept())
    page.get_by_role("button", name="Ask about this next", exact=True).click()
    page.get_by_text("Who taught you?", exact=True).wait_for()
    page.get_by_text("Prism review · Grounded", exact=True).wait_for()
    assert page.get_by_text("Selected source:", exact=True).is_visible()
    page.get_by_role("button", name="Write the answer").first.click()
    assert "Who taught you?" in page.get_by_label("Write a family story").input_value()
    assert not errors, errors
    print("PASS: memory follow-up consent, source, Prism result and reviewed draft; no browser errors")
    browser.close()
