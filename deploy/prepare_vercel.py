"""Generate a Vercel gateway project pointing to an existing HTTPS backend."""
import json
from pathlib import Path
from urllib.parse import urlsplit
import argparse

parser = argparse.ArgumentParser()
parser.add_argument("backend_url", help="HTTPS origin of the deployed Roots & Rings backend")
args = parser.parse_args()
url = urlsplit(args.backend_url)
if url.scheme != "https" or not url.netloc or url.username or url.password or url.path not in ("", "/") or url.query or url.fragment:
    parser.error("Supply the HTTPS origin only, without credentials or paths.")
backend = args.backend_url.rstrip("/")
out = Path(__file__).resolve().parent / "vercel-gateway"
(out / "public").mkdir(parents=True, exist_ok=True)
(out / "public" / "ready.txt").write_text("Roots & Rings gateway\n")
(out / "vercel.json").write_text(json.dumps({
    "$schema": "https://openapi.vercel.sh/vercel.json",
    "framework": None,
    "outputDirectory": "public",
    "rewrites": [{"source": "/:path*", "destination": backend + "/:path*"}]
}, indent=2) + "\n")
print("Prepared:",out)
print("Run npx vercel deploy from that directory after verifying your backend.")
