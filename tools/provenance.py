#!/usr/bin/env python3
"""Verify vendored frontend assets. Optionally collect upstream source snapshots."""
import argparse
import hashlib
import json
from pathlib import Path
import tarfile
import zipfile

from build import TOOLS, SRC, ASSETS, acquire, safe_parts


def load(name):
    return json.loads((TOOLS / name).read_text(encoding="utf-8"))


def check_vendor(packages, cached):
    verified = set()
    for ident, package in packages.items():
        wanted = dict(package["files"])
        with tarfile.open(cached[ident], "r:gz") as tgz:
            for info in tgz:
                name = info.name.removeprefix("package/")
                if name not in wanted or not info.isfile():
                    continue
                with tgz.extractfile(info) as file:
                    value = file.read()
                paths = wanted.pop(name)
                for dest in paths if isinstance(paths, list) else [paths]:
                    target = SRC.joinpath(*safe_parts(dest))
                    if target.read_bytes() != value:
                        raise ValueError(f"{dest} differs from {ident}@{package['version']} {name}")
                    verified.add(target)
        if wanted:
            raise ValueError(f"Unmatched upstream members {wanted}")
    local = {SRC / "lib" / "qrcode-LICENSE"}
    files = {f for f in (SRC / "lib").rglob("*") if f.is_file()}
    if files - verified - local:
        raise ValueError(f"Unlisted files in lib {files - verified - local}")
    print(f"Verified {len(verified)} files from {len(packages)} upstream packages")


def bundle(cached, sources, output):
    # The bundle supplements the source tree. Release review still needs to
    # account for downstream build flags and third-party runtime libraries.
    with zipfile.ZipFile(output, "x", compression=zipfile.ZIP_STORED) as target:
        manifest = []
        for name, file in cached.items():
            dest = ("sources/" if name in sources else "vendor/") + file.name
            target.write(file, dest)
            manifest.append(ASSETS[name]["sha256"] + "  " + dest)
        target.writestr("SHA256SUMS", "\n".join(manifest) + "\n")
        for file in ("vendor.json", "sources.json", "artifacts.json"):
            target.write(TOOLS / file, file)
        target.write(SRC / "docs" / "COMPONENTS.md", "COMPONENTS.md")
    with output.open("rb") as f:
        print(output.name, hashlib.file_digest(f, "sha256").hexdigest())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=SRC / ".build-cache")
    parser.add_argument("--offline", action="store_true")
    parser.add_argument("--sources", type=Path, help="Create a new ZIP with upstream archives")
    opts = parser.parse_args()
    opts.cache.mkdir(exist_ok=True, parents=True)
    vendor = load("vendor.json")
    sources = load("sources.json") if opts.sources else {}
    selected = {**vendor, **sources}
    ASSETS.update(selected)
    cached = {key: acquire(key, opts) for key in selected}
    check_vendor(vendor, cached)
    if opts.sources:
        bundle(cached, sources, opts.sources)


if __name__ == "__main__":
    main()
