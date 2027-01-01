#!/usr/bin/env python3
"""Check package structure, processor targets, resource integrity and privacy flags."""
import argparse
import gzip
import hashlib
import json
import plistlib
import posixpath
import re
import stat
import struct
import unicodedata
import zipfile
from pathlib import Path


def require(condition, label):
    if not condition:
        raise ValueError(label)


def apple_cpus(head):
    if head.startswith(b"\xcf\xfa\xed\xfe"):
        return {struct.unpack_from("<I", head, 4)[0]}
    if head.startswith(b"\xfe\xed\xfa\xcf"):
        return {struct.unpack_from(">I", head, 4)[0]}
    if head[:4] in (b"\xca\xfe\xba\xbe", b"\xca\xfe\xba\xbf"):
        n = struct.unpack_from(">I", head, 4)[0]
        stride = 20 if head[3] == 190 else 32
        return {struct.unpack_from(">I", head, 8 + i * stride)[0] for i in range(n)}
    raise ValueError("Invalid Mach-O magic")


def check_app(read, exists, expect_private):
    data = json.loads(read("distribution.json"))
    pkg = json.loads(read("package.json"))
    require(data["version"] == pkg["version"], "Version mismatch")
    require(pkg["productName"] == "Kite Slicer" and pkg["name"] == "kite-slicer", "Package identity mismatch")
    for item in ("app.js", "desktop.cjs", "preload.cjs", "core/engine-worker.cjs", "ui/base.mjs",
                 "lib/three.js", "index.html", "style.css", "assets/icons.svg", "assets/icon.png",
                 "compatibility.json", "LICENSE"):
        require(exists(item), "Missing " + item)
    if "handbook" in data or exists("ui/handbook.mjs"):
        chapters = data.get("handbook", {})
        require(len(chapters) >= 30 and "EINSTIEG.md" in chapters, "Incomplete handbook")
        for name, digest in chapters.items():
            require(re.fullmatch(r"[A-Z-]+\.md", name), "Unexpected handbook name")
            page = "docs/" + name
            require(exists(page) and hashlib.sha256(read(page)).hexdigest() == digest,
                    "Missing or changed handbook page " + name)
    require(data["personal"] == bool(exists("local/device.json")), "Unexpected device data")
    require(data["personal"] == expect_private, "Unexpected private build flag")
    if expect_private:
        require("saved" in json.loads(read("local/device.json")), "No local profile associations")
    images = json.loads(read("covers/index.json"))
    if data.get("managed"):
        require(not expect_private and not images, "Public installer must contain neutral profiles only")
        require(not exists("runtime/cp/CrealityPrint.exe"), "Embedded runtime in public package")
        require(all(exists("setup/" + name) for name in
                    ("index.html", "setup.css", "setup.js", "preload.cjs", "host.cjs")), "Setup incomplete")
        pins = json.loads((Path(__file__).parent / "artifacts.json").read_text(encoding="utf-8"))
        keys = ("cp-win", "orca-win") if data["platform"] == "win-x64" else ("cp-mac-arm64", "cp-mac-x64", "orca-mac")
        require(json.loads(read("runtime.json")) == {k: pins[k] for k in keys}, "Wrong runtime manifest")
    else:
        require(len(images) > 400, "Incomplete printer imagery")
    for index in images.values():
        require(exists(f"covers/{index}.png"), f"Missing cover {index}")
    profiles = json.loads(gzip.decompress(read("profiles.gz")))
    require(profiles.get("version") == 2 and "Creality" in profiles.get("cp", {}) and
            "BBL" in profiles.get("orca", {}), "Profiles missing")
    print("Kite Slicer", data["version"], data["platform"], "private" if expect_private else "generic",
          len(images), "printer images", flush=True)
    return data


def check_windows(root, private):
    app = root / "resources/app"
    require(not (root / "resources/default_app.asar").exists(), "Electron demo included")
    require(not (app / "local").exists() or private, "Unexpected local directory")
    data = check_app(lambda name: (app / name).read_bytes(), lambda name: (app / name).is_file(), private)
    require(data["platform"] == "win-x64", "Incorrect platform metadata")
    binaries = [root / "Kite Slicer.exe"]
    if data.get("managed"):
        require(not (app / "runtime").exists(), "Unexpected bundled engines")
    else:
        binaries += [app / "runtime/cp/CrealityPrint.exe", app / "runtime/cp/CrealityPrint_Slicer.dll",
                     app / "runtime/orca/orca-slicer.exe"]
    for binary in binaries:
        with binary.open("rb") as stream:
            head = stream.read(1024)
        offset = struct.unpack_from("<I", head, 0x3c)[0]
        require(head[:2] == b"MZ" and head[offset:offset+6] == b"PE\x00\x00d\x86", "Bad x64 PE binary " + binary.name)
    print("Windows x64 verified.", "Managed components." if data.get("managed") else "Bundled engines.")


def check_mac(file, private):
    with zipfile.ZipFile(file) as z:
        all_names = z.namelist()
        canon = {unicodedata.normalize("NFC", k): k for k in all_names}
        require(len(all_names) == len(canon), "Duplicate ZIP entries")
        require(all(n.startswith("Kite Slicer.app/") and ".." not in n.split("/") for n in all_names), "Unexpected ZIP entry")
        root = "Kite Slicer.app/Contents/"
        base = root + "Resources/app/"
        require(private or not any(k.startswith(base + "local/") for k in all_names), "Unexpected local configuration")
        data = check_app(lambda s: z.read(base+s), lambda name: base+name in canon, private)
        require(data["platform"] in ("mac-arm64", "mac-x64"), "Invalid architecture")
        cpu = 0x0100000C if data["platform"] == "mac-arm64" else 0x01000007
        links = {}
        for record in z.infolist():
            if stat.S_ISLNK(record.external_attr >> 16):
                path = z.read(record).decode()
                require(not path.startswith("/"), "Absolute link")
                links[record.filename] = posixpath.normpath(posixpath.join(posixpath.dirname(record.filename), path))
        for name, target in links.items():
            for _ in range(24):
                via = next((p for p in links if target == p or target.startswith(p + "/")), None)
                if via is None:
                    break
                target = links[via] + target[len(via):]
            else:
                raise ValueError("Circular link " + name)
            require(target in canon or target + "/" in canon or any(p.startswith(target + "/") for p in canon),
                    "Broken symlink " + name)
        files_verified = 0
        for location, entrypoint in ((root, "Kite Slicer"),
                                     (base+"runtime/cp/CrealityPrint.app/Contents/", "CrealityPrint"),
                                     (base+"runtime/orca/OrcaSlicer.app/Contents/", "OrcaSlicer")):
            info = plistlib.loads(z.read(location + "Info.plist"))
            require(info["CFBundleExecutable"] == entrypoint, "Unexpected executable in " + location)
            executable = location + "MacOS/" + entrypoint
            require((z.getinfo(executable).external_attr >> 16) & 0o111, "Missing execute bit " + executable)
            with z.open(executable) as binary:
                require(cpu in apple_cpus(binary.read(1024)), "Architecture mismatch " + executable)
            if location == root:
                require(info["CFBundleIdentifier"] == "org.kiteslicer.desktop", "Incorrect bundle identifier")
                require(info["CFBundleName"] == "Kite Slicer" and info["CFBundleExecutable"] == "Kite Slicer",
                        "Unbranded application")
                version = data["version"].split("-")[0]
                require(info["CFBundleShortVersionString"] == version == info["CFBundleVersion"], "Version mismatch")
                require(info["CFBundleIconFile"] == "Kite Slicer.icns" and
                        z.read(root + "Resources/Kite Slicer.icns")[:4] == b"icns", "Missing application icon")
                require(root + "Resources/default_app.asar" not in canon, "Electron demo included")
                continue
            resources = plistlib.loads(z.read(location + "_CodeSignature/CodeResources"))["files2"]
            for path, hashes in resources.items():
                key = unicodedata.normalize("NFC", location + path)
                require(key in canon, "Resource missing " + key)
                if "hash2" in hashes:
                    require(hashlib.sha256(z.read(canon[key])).digest() == hashes["hash2"], "Changed resource " + key)
                    files_verified += 1
                elif "symlink" in hashes:
                    require(canon[key] in links and z.read(canon[key]).decode() == hashes["symlink"], "Changed link " + key)
        require(z.testzip() is None, "ZIP CRC check failed")
        print(len(all_names), "entries,", len(links), "links,", files_verified,
              "native resource hashes verified. Execution and signing require macOS.")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("target", type=Path)
    cli.add_argument("--private", action="store_true")
    args = cli.parse_args()
    (check_windows if args.target.is_dir() else check_mac)(args.target, args.private)
