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

Day 5 server-side tests (mocked provider):
```bash
python tests/day5_api.py
python tests/studio_api.py
```
The new Day 5 browser regression uses the locally built frontend, mocked
provider calls and an isolated test database. Run `python tests/browser_day5.py`
after reading its setup options. See the live evidence document for actual
provider results; fixture responses do not count as live product usage.
