Run from the Roots project folder with Python dependencies installed.

    python chat_test.py
    python smoke.py

For the optional browser regression test, install Playwright and a Chromium
browser, then use a fresh isolated database per test. In shell A:

    pip install playwright
    python -m playwright install chromium
    export ROOTS_DB_PATH="$(mktemp -d)/test.db"
    PYTHONPATH="$PWD/tests:$PWD" DEMO_PASSWORD='' python -m uvicorn fixture_server:app --port 8344

In shell B:

    python tests/browser_chat.py

The fixture translation is simulated. Do not point this test at a live family
database; it creates synthetic accounts. The test checks layouts and private
messages, not media connectivity. Stop the fixture server when done.
