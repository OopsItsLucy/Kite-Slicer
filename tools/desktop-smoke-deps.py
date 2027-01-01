#!/usr/bin/env python3
"""Install the pinned desktop test harness under a temporary build directory."""
import base64
import hashlib
from pathlib import Path
import shutil
import sys
import tarfile
import tempfile
import urllib.request

VERSION = "1.62.1"
INTEGRITY = "wPYSwEBJY9GHraISXqyqtx0na0LpO3XEX7jNDhntbex7tzUS7kLnZsOlFruFJB4Hi/rhDMjXGqHewDZ68nYZVw=="
url = "https://registry.npmjs.org/playwright-core/-/playwright-core-" + VERSION + ".tgz"
dest = Path(sys.argv[1]) / "playwright-core"
if not dest.exists():
    with tempfile.TemporaryDirectory() as directory:
        archive = Path(directory) / "smoke.tgz"
        urllib.request.urlretrieve(url, archive)
        if hashlib.sha512(archive.read_bytes()).digest() != base64.b64decode(INTEGRITY):
            raise ValueError("Unexpected Playwright archive")
        with tarfile.open(archive, "r:gz") as src:
            src.extractall(directory, filter="data")
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copytree(Path(directory) / "package", dest)
print(dest)
