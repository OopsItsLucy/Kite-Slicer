#!/usr/bin/env python3
"""Assemble Kite Slicer with either managed components or a local bundled runtime."""
import argparse
import contextlib
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import platform
import plistlib
import re
import shutil
import stat
import subprocess
import sys
import tarfile
import tempfile
import time
import urllib.request
import zipfile

TOOLS = Path(__file__).resolve().parent
SRC = TOOLS.parent
ASSETS = json.loads((TOOLS / "artifacts.json").read_text(encoding="utf-8"))
VERSION = json.loads((SRC / "package.json").read_text(encoding="utf-8"))["version"]
NODE = os.environ.get("NODE", "node")
LONG_PREFIX = "\\\\?\\"
APP_FILES = ("app.js", "desktop.cjs", "preload.cjs", "index.html", "style.css",
             "package.json", "LICENSE", "compatibility.json")
APP_TREES = ("assets", "ui", "lib", "core")
CP_PREFIX = "lib/net45/"
ORCA_PREFIX = "OrcaSlicer-2.5.5/resources/profiles/"


def log(*args):
    print(*args, flush=True)


def long_path(path):
    """Keep long cross-compilation paths accessible to native Windows Python."""
    if os.name == "nt" and re.match(r"^[A-Za-z]:\\", str(path)):
        return Path(LONG_PREFIX + str(path))
    return path


def sha256(file):
    with open(file, "rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def acquire(key, options):
    info = ASSETS[key]
    target = options.cache / info["file"]
    if target.exists():
        if sha256(target) != info["sha256"]:
            raise ValueError(f"{target.name} has an unexpected digest. Check your cache.")
        log("Verified", target.name)
        return target
    if options.offline:
        raise FileNotFoundError(f"Missing offline artifact {target}")
    log("Fetching", info["url"])
    req = urllib.request.Request(info["url"], headers={"User-Agent": "KiteSlicer-Builder/" + VERSION})
    with tempfile.NamedTemporaryFile(dir=options.cache, delete=False) as out:
        temporary = Path(out.name)
        try:
            with urllib.request.urlopen(req, timeout=180) as src:
                if not src.geturl().startswith("https://"):
                    raise ValueError("Non-TLS redirect rejected.")
                shutil.copyfileobj(src, out, length=1024**2)
            out.close()
            if sha256(temporary) != info["sha256"]:
                raise ValueError("Digest mismatch for " + target.name)
            temporary.replace(target)
        finally:
            out.close()
            temporary.unlink(missing_ok=True)
    return target


def safe_parts(name):
    parts = PurePosixPath(name.replace("\\", "/"))
    if parts.is_absolute() or ".." in parts.parts or ":" in str(parts) or "\0" in str(parts):
        raise ValueError(f"Unexpected path {name!r}")
    return parts.parts


def extract_zip(archive, destination, selection=lambda path: path):
    with zipfile.ZipFile(archive) as source:
        for record in source.infolist():
            if record.is_dir():
                continue
            name = selection(record.filename)
            if not name:
                continue
            target = long_path(destination.joinpath(*safe_parts(name)))
            target.parent.mkdir(parents=True, exist_ok=True)
            if target.exists():
                raise ValueError(f"Duplicate file {name}")
            with source.open(record) as contents, target.open("xb") as file:
                shutil.copyfileobj(contents, file, length=1024**2)


def sources(archive, destination, prefix=ORCA_PREFIX, images=True):
    with tarfile.open(archive, "r:gz") as source:
        for record in source:
            if not record.isfile() or not record.name.startswith(prefix):
                continue
            rel = record.name[len(prefix):]
            if not rel.lower().endswith((".json", "_cover.png") if images else ".json"):
                continue
            target = long_path(destination.joinpath(*safe_parts(rel)))
            target.parent.mkdir(parents=True, exist_ok=True)
            with source.extractfile(record) as contents, target.open("xb") as file:
                shutil.copyfileobj(contents, file, length=1024**2)


def app_files(destination, options, inputs, temp):
    destination.mkdir(parents=True, exist_ok=True)
    for name in APP_FILES:
        shutil.copyfile(SRC / name, destination / name)
    for name in APP_TREES:
        shutil.copytree(SRC / name, destination / name, ignore=shutil.ignore_patterns(
            ".DS_Store", "Thumbs.db", "__pycache__", "*.log", "*.tmp", "*.bak"))
    subprocess.run([NODE, TOOLS / "handbook.cjs", destination / "docs"], check=True)
    log("Building profiles")
    orca, cp = temp / "profiles-orca", temp / "profiles-cp"
    managed = getattr(options, "managed", False)
    sources(inputs["orca-source"], orca, images=not managed)
    if managed:
        if options.personal:
            raise ValueError("Public installers must not include a personal configuration")
        sources(inputs["cp-source"], cp, "CrealityPrint-7.3.4/resources/profiles/", images=False)
        shutil.copytree(SRC / "setup", destination / "setup")
        pins = ("cp-win", "orca-win") if options.platform == "win-x64" else ("cp-mac-arm64", "cp-mac-x64", "orca-mac")
        manifest = {key: ASSETS[key] for key in pins}
        (destination / "runtime.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    else:
        prefix = CP_PREFIX + "resources/profiles/"
        extract_zip(inputs["cp-win"], cp, lambda s:
                    s[len(prefix):] if s.startswith(prefix) and s.lower().endswith((".json", "_cover.png")) else None)
    subprocess.run([NODE, TOOLS / "pack.cjs", orca, destination / "profiles.gz", cp], check=True)
    subprocess.run([NODE, TOOLS / "covers.cjs", destination / "covers", cp, orca], check=True)
    if options.personal:
        log("PRIVATE BUILD. Adding local printer and profile data. Do not redistribute.")
        private = destination / "local"
        private.mkdir()
        shutil.copyfile(options.personal / "device.json", private / "device.json")
        for kind in ("machine", "filament", "process"):
            for file in (options.personal / "user" / kind).glob("*.json"):
                output = private / "user" / kind / file.name
                output.parent.mkdir(exist_ok=True, parents=True)
                shutil.copyfile(file, output)
    data = {"version": VERSION, "platform": options.platform, "personal": bool(options.personal), "managed": managed,
            "inputs": {name: ASSETS[name] for name in inputs},
            "handbook": {p.name: sha256(p) for p in sorted((destination / "docs").glob("*.md"))}}
    (destination / "distribution.json").write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")


def windows(destination, app, inputs):
    log("Preparing Windows desktop")
    def select(name):
        if name == "resources/default_app.asar":
            return None
        return "Kite Slicer.exe" if name == "electron.exe" else name
    extract_zip(inputs["electron-win-x64"], destination, select)
    runtime = app / "runtime"
    # Preserve the signed engines, runtime libraries and licenses. Their own
    # launcher, updater, private profiles and web resources are not needed.
    def keep_cp(name):
        if not name.startswith(CP_PREFIX):
            return None
        local = name[len(CP_PREFIX):]
        if "/" not in local and (local in ("CrealityPrint.exe", "LICENSE.txt") or local.lower().endswith(".dll")):
            return local
        return None

    def keep_orca(name):
        if name.startswith("python/") or "/" not in name:
            return name
        return None

    if "cp-win" in inputs:
        extract_zip(inputs["cp-win"], runtime / "cp", keep_cp)
        extract_zip(inputs["orca-win"], runtime / "orca", keep_orca)
        for item in ("cp/CrealityPrint.exe", "cp/CrealityPrint_Slicer.dll", "cp/LICENSE.txt",
                     "orca/orca-slicer.exe", "orca/LICENSE.txt", "orca/python/LICENSE.txt"):
            if not (runtime / item).is_file():
                raise FileNotFoundError(item)
    if "rcedit-win" in inputs:
        version = VERSION.split("-")[0] + ".0"
        subprocess.run([inputs["rcedit-win"], destination / "Kite Slicer.exe", "--set-icon", app / "assets/icon.ico",
                        "--set-version-string", "CompanyName", "Kite Slicer contributors",
                        "--set-version-string", "ProductName", "Kite Slicer",
                        "--set-version-string", "FileDescription", "Kite Slicer",
                        "--set-version-string", "InternalName", "Kite Slicer",
                        "--set-version-string", "OriginalFilename", "Kite Slicer.exe",
                        "--set-version-string", "LegalCopyright", "Kite Slicer contributors and Electron contributors",
                        "--set-file-version", version, "--set-product-version", version], check=True)
    shutil.copytree(app, destination / "resources/app")


def file_info(name, mode):
    info = zipfile.ZipInfo(name, (2026, 12, 31, 0, 0, 0))
    info.create_system = 3
    info.external_attr = (mode & 0xFFFF) << 16
    if stat.S_ISDIR(mode):
        info.external_attr |= 0x10
    else:
        info.compress_type = zipfile.ZIP_DEFLATED
    return info


def add_path(zip_out, name, path, mode=None, link=None):
    if mode is None:
        mode = path.lstat().st_mode
    if stat.S_ISDIR(mode):
        zip_out.writestr(file_info(name.rstrip("/") + "/", mode), b"")
    elif stat.S_ISLNK(mode):
        dest = link if link is not None else os.readlink(path)
        if dest.startswith("/") or re.match("^[a-zA-Z]:", dest):
            raise ValueError(f"Absolute link in application: {name}")
        zip_out.writestr(file_info(name, mode), dest.encode("utf-8"))
    elif stat.S_ISREG(mode):
        info = file_info(name, mode)
        with zip_out.open(info, "w") as out, path.open("rb") as src:
            shutil.copyfileobj(src, out, length=1024**2)
    else:
        raise ValueError(f"Unsupported filesystem object {name}")


def mode_bits(s):
    special = {"l": stat.S_IFLNK, "-": stat.S_IFREG, "d": stat.S_IFDIR}
    if len(s) != 10 or s[0] not in special:
        raise ValueError("Invalid mode " + s)
    return special[s[0]] | sum(1 << (8-i) for i, bit in enumerate(s[1:]) if bit != "-")


def dmg_sevenzip(file, output, folder, archive, prefix, sevenzip):
    listing = subprocess.check_output([sevenzip, "l", "-slt", "-sccUTF-8", file])
    listing = listing.decode("utf-8-sig").replace("\r", "")
    records = {}
    paths = []
    for block in listing.split("\n\n"):
        record = dict(row.split(" = ", 1) for row in block.splitlines() if " = " in row)
        name = record.get("Path", "").replace("\\", "/")
        if not name.startswith(folder + "/") or record.get("Alternate Stream") == "+":
            continue
        safe_parts(name)
        mode = mode_bits(record["Mode"])
        if stat.S_ISLNK(mode) and "Symbolic Link" not in record:
            raise ValueError("Cannot preserve link " + name)
        if name in records:
            raise ValueError("Duplicate DMG entry " + name)
        records[name] = (mode, record)
        if stat.S_ISREG(mode):
            paths.append(name)
    if not any(n.endswith("/Contents/Info.plist") for n in paths):
        raise ValueError(f"No application found in {file.name}")
    output.mkdir()
    manifest = output / "files.txt"
    manifest.write_text("\n".join(paths) + "\n", encoding="utf-8")
    # Only ordinary files are extracted. Restore symlinks inside the ZIP.
    subprocess.run([sevenzip, "x", "-sccUTF-8", "-scsUTF-8", "-y", "-bso0", "-bsp0",
                    "-o" + str(output), file, "@" + str(manifest)], check=True)
    for name in sorted(records):
        mode, rec = records[name]
        path = long_path(output.joinpath(*safe_parts(name)))
        if stat.S_ISREG(mode) and path.stat().st_size != int(rec["Size"]):
            raise ValueError(f"Incorrect extraction of {name}")
        add_path(archive, prefix + name[len(folder):], path, mode, rec.get("Symbolic Link"))


@contextlib.contextmanager
def mounted(image, mountpoint):
    mountpoint.mkdir()
    subprocess.run(["hdiutil", "attach", "-readonly", "-nobrowse", "-mountpoint", mountpoint, image], check=True)
    try:
        yield mountpoint
    finally:
        subprocess.run(["hdiutil", "detach", mountpoint], check=True)


def dmg_bundle(archive, image, target, original, canonical, options):
    log("Embedding", canonical)
    prefix = "Kite Slicer.app/Contents/Resources/app/runtime/" + canonical
    if sys.platform == "darwin" and not options.sevenzip:
        with mounted(image, target) as volume:
            bundle = volume / original.split("/")[-1]
            if not (bundle / "Contents/Info.plist").exists():
                raise FileNotFoundError(bundle)
            for path in sorted(bundle.rglob("*")):
                add_path(archive, prefix + "/" + path.relative_to(bundle).as_posix(), path)
    else:
        if not options.sevenzip:
            raise ValueError("Cross builds require --sevenzip /path/to/7z")
        dmg_sevenzip(image, target, original, archive, prefix, options.sevenzip)


def mac_info(content):
    info = plistlib.loads(content)
    info.pop("ElectronAsarIntegrity", None)  # The upstream demo ASAR is never shipped.
    version = VERSION.split("-")[0]
    info.update(CFBundleName="Kite Slicer", CFBundleDisplayName="Kite Slicer", CFBundleExecutable="Kite Slicer",
                CFBundleIconFile="Kite Slicer.icns", CFBundleIdentifier="org.kiteslicer.desktop",
                CFBundleShortVersionString=version, CFBundleVersion=version,
                LSApplicationCategoryType="public.app-category.graphics-design",
                NSLocalNetworkUsageDescription="3D-Drucker im Heimnetz finden und nach deiner Bestätigung verbinden, den Status und das Kamerabild anzeigen.",
                NSBonjourServices=["_creality._tcp", "_moonraker._tcp", "_octoprint._tcp",
                                   "_prusalink._tcp", "_http._tcp"],
                NSHumanReadableCopyright="Kite Slicer contributors. AGPL-3.0-only.")
    for key in ("NSAudioCaptureUsageDescription", "NSMicrophoneUsageDescription", "NSCameraUsageDescription",
                "NSBluetoothAlwaysUsageDescription", "NSBluetoothPeripheralUsageDescription",
                "NSAppleEventsUsageDescription"):
        info.pop(key, None)
    info["CFBundleDocumentTypes"] = [
        {"CFBundleTypeName": label, "CFBundleTypeExtensions": suffixes, "CFBundleTypeRole": role,
         "LSHandlerRank": "Alternate"} for label, suffixes, role in (
            ("Kite-Projekt", ["slicer"], "Editor"),
            ("3D-Modell", ["3mf", "stl", "step", "stp", "obj", "amf", "ply", "glb", "iges", "igs", "off"], "Viewer"),
            ("Druckbahnen", ["gcode", "gco"], "Viewer"),
        )]
    return plistlib.dumps(info, fmt=plistlib.FMT_XML)


def macos(destination, app, inputs, options, temp):
    log("Preparing macOS application")
    el = inputs["electron-" + options.platform]
    base = "Kite Slicer.app/Contents/Resources/"
    with zipfile.ZipFile(destination, "x", compression=zipfile.ZIP_DEFLATED, compresslevel=4) as archive:
        with zipfile.ZipFile(el) as source:
            for rec in source.infolist():
                name = rec.filename
                if name in ("Electron.app/Contents/Resources/default_app.asar", "Electron.app/Contents/Resources/electron.icns"):
                    continue
                if name.startswith("Electron.app/"):
                    name = "Kite Slicer.app/" + name[len("Electron.app/"):]
                else:
                    name = base + "Electron-" + name
                if name == "Kite Slicer.app/Contents/MacOS/Electron":
                    name = "Kite Slicer.app/Contents/MacOS/Kite Slicer"
                mode = rec.external_attr >> 16
                if stat.S_IFMT(mode) == 0:
                    mode = (stat.S_IFDIR | 0o755) if rec.is_dir() else stat.S_IFREG | 0o644
                content = source.read(rec)
                if name == "Kite Slicer.app/Contents/Info.plist":
                    content = mac_info(content)
                archive.writestr(file_info(name, mode), content, compresslevel=4)
        add_path(archive, base + "Kite Slicer.icns", app / "assets/icon.icns", stat.S_IFREG | 0o644)
        for file in sorted(app.rglob("*")):
            if file.is_file():
                add_path(archive, base + "app/" + file.relative_to(app).as_posix(), file, stat.S_IFREG | 0o644)
        dmg_bundle(archive, inputs["cp-" + options.platform], temp / "cp",
                   "Creality Print App/Creality Print.app", "cp/CrealityPrint.app", options)
        dmg_bundle(archive, inputs["orca-mac"], temp / "orca",
                   "OrcaSlicer.app", "orca/OrcaSlicer.app", options)


def cli():
    parser = argparse.ArgumentParser(description=__doc__)
    default = "win-x64" if os.name == "nt" else ("mac-arm64" if platform.machine() == "arm64" else "mac-x64")
    parser.add_argument("--platform", choices=["win-x64", "mac-arm64", "mac-x64"], default=default)
    parser.add_argument("--cache", type=Path, default=SRC / ".build-cache")
    parser.add_argument("--out", type=Path, help="New directory for Windows or a new ZIP path for macOS")
    parser.add_argument("--managed", action="store_true", help="Build a public Windows app. On macOS use mac_release.py")
    parser.add_argument("--personal", type=Path, help="PRIVATE build only. A prepared directory with device.json and user/")
    parser.add_argument("--sevenzip", type=Path, help="7-Zip executable for building macOS ZIPs outside macOS")
    parser.add_argument("--offline", action="store_true", help="Use verified cached archives only")
    opt = parser.parse_args()
    win = opt.platform == "win-x64"
    if opt.managed and (not win or opt.personal):
        parser.error("--managed requires --platform win-x64 and cannot include --personal")
    opt.cache = opt.cache.resolve()
    opt.cache.mkdir(parents=True, exist_ok=True)
    name = "Kite-Slicer-" + opt.platform + ("-private" if opt.personal else "") + ("" if win else ".zip")
    out = (opt.out or SRC / "dist" / name).resolve()
    if out.exists() or out.is_symlink():
        raise FileExistsError(f"Use a new --out path. {out} already exists.")
    if not win and out.suffix.lower() != ".zip":
        raise ValueError("macOS output must be a ZIP file")
    if opt.personal:
        opt.personal = opt.personal.resolve()
        if not (opt.personal / "device.json").is_file() or not (opt.personal / "user").is_dir():
            raise ValueError("Not a prepared local setup")
    started = time.monotonic()
    keys = ["electron-" + opt.platform, "orca-source", "cp-source" if opt.managed else "cp-win"]
    if win:
        if not opt.managed:
            keys.append("orca-win")
        if os.name == "nt":
            keys.append("rcedit-win")
    else:
        keys.extend(["cp-" + opt.platform, "orca-mac"])
    inputs = {key: acquire(key, opt) for key in keys}
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="stage-", dir=long_path(opt.cache)) as folder:
        temp = Path(folder.removeprefix(LONG_PREFIX))
        app = temp / "app"
        app_files(app, opt, inputs, temp)
        stage = temp / name
        if win:
            windows(stage, app, inputs)
        else:
            macos(stage, app, inputs, opt, temp)
        if out.exists():
            raise FileExistsError(out)
        shutil.move(stage, out)
    log("Built", out, f"in {int(time.monotonic() - started)}s")
    if not win:
        log("SHA256", sha256(out))


if __name__ == "__main__":
    cli()
