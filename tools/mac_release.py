#!/usr/bin/env python3
"""Build a universal macOS disk image and validate the actual copy users install."""
import argparse
import os
from pathlib import Path
import platform
import plistlib
import shutil
import stat
import subprocess
import sys
import tempfile
import time
import zipfile

from build import (NODE, TOOLS, acquire, app_files, log, mac_info, sha256)
from verify_build import check_app, require
import mac_layout

NAME = "Kite Slicer"
APP = NAME + ".app"
SNAPSHOTS = ("v8_context_snapshot.arm64.bin", "v8_context_snapshot.x86_64.bin")


def run(*args):
    subprocess.run(args, check=True)


def combine(arm_zip, intel_zip, stage):
    """Match the two verified archives. Merge only Mach-O files with lipo."""
    arms, intel = stage / "arm", stage / "intel"
    run("ditto", "-x", "-k", arm_zip, arms)
    run("ditto", "-x", "-k", intel_zip, intel)
    with zipfile.ZipFile(arm_zip) as a, zipfile.ZipFile(intel_zip) as x:
        left = {i.filename: (i.CRC, i.file_size) for i in a.infolist()}
        right = {i.filename: (i.CRC, i.file_size) for i in x.infolist()}
        only_arm, only_intel = set(left) - set(right), set(right) - set(left)
        require(len(only_arm) == len(only_intel) == 1, "Unexpected architecture-specific files")
        require(Path(next(iter(only_arm))).name == SNAPSHOTS[0], "Missing ARM V8 snapshot")
        for rel in only_intel:
            require(Path(rel).name == SNAPSHOTS[1], "Missing x86-64 V8 snapshot")
            shutil.copy2(intel / rel, arms / rel)
        merged = 0
        for rel in sorted(set(left) & set(right)):
            if left[rel] == right[rel]:
                continue
            one, two = arms / rel, intel / rel
            for file in (one, two):
                require(stat.S_ISREG(file.lstat().st_mode), "Unexpected file " + rel)
                with file.open("rb") as binary:
                    require(binary.read(4) == b"\xcf\xfa\xed\xfe", "Unexpected architecture difference " + rel)
            combined = stage / "universal.tmp"
            run("lipo", "-create", one, two, "-output", combined)
            run("lipo", combined, "-verify_arch", "arm64", "x86_64")
            combined.chmod(one.stat().st_mode & 0o777)
            combined.replace(one)
            merged += 1
        require(merged == 14, "Recheck the native Electron archive layout")
        log(merged, "universal Mach-O files and both V8 snapshots")
    return arms


def sign_local(bundle):
    """Ad-hoc integrity only. No Apple identity, hardened runtime or notarization."""
    def sign(file):
        run("codesign", "--force", "--sign", "-", "--timestamp=none", file)
    frameworks = bundle / "Contents/Frameworks"
    for file in sorted(frameworks.rglob("*")):
        if file.is_symlink() or not file.is_file():
            continue
        if file.suffix == ".dylib" or file.name in ("app_shim_loader", "chrome_crashpad_handler", "ShipIt"):
            sign(file)
    for part in sorted(frameworks.glob("*.framework")):
        sign(part)
    for helper in sorted(frameworks.glob("*.app")):
        sign(helper)
    sign(bundle)
    run("codesign", "--verify", "--deep", "--strict", "--verbose=2", bundle)


def build(options, image):
    if image.exists() or image.is_symlink():
        raise FileExistsError(image)
    options.cache.mkdir(parents=True, exist_ok=True)
    image.parent.mkdir(parents=True, exist_ok=True)
    keys = ("electron-mac-arm64", "electron-mac-x64", "cp-source", "orca-source")
    inputs = {k: acquire(k, options) for k in keys}
    options.platform, options.managed, options.personal = "mac-universal", True, None
    with tempfile.TemporaryDirectory(prefix="kite-build-") as directory:
        temp = Path(directory)
        zipped = combine(inputs[keys[0]], inputs[keys[1]], temp)
        stage = temp / "disk"
        stage.mkdir()
        bundle = stage / APP
        (zipped / "Electron.app").rename(bundle)
        contents = bundle / "Contents"
        (contents / "MacOS/Electron").rename(contents / "MacOS" / NAME)
        info = contents / "Info.plist"
        info.write_bytes(mac_info(info.read_bytes()))
        resources = contents / "Resources"
        for name in ("default_app.asar", "electron.icns"):
            (resources / name).unlink(missing_ok=True)
        for name in ("LICENSE", "LICENSES.chromium.html", "version"):
            shutil.copy2(zipped / name, resources / ("Electron-" + name))
        app_files(resources / "app", options, inputs, temp)
        shutil.copy2(resources / "app/assets/icon.icns", resources / (NAME + ".icns"))
        sign_local(bundle)
        (stage / "Applications").symlink_to("/Applications", target_is_directory=True)
        mac_layout.prepare_art(stage, temp)
        # A hosted runner can briefly hold the disk staging area after
        # signing. Retry only that specific failure, always to a fresh path.
        for attempt in range(3):
            part = temp / ("kite-" + str(attempt) + ".dmg")
            result = subprocess.run(
                ["hdiutil", "create", "-volname", NAME, "-fs", "HFS+", "-format", "UDRW",
                 "-srcfolder", stage, part],
                stderr=subprocess.PIPE, text=True, env={**os.environ, "LC_ALL": "C"})
            if result.stderr:
                print(result.stderr, file=sys.stderr)
            if result.returncode == 0:
                mac_layout.personalise(part, temp, options.layout)
                final = temp / "compressed.dmg"
                run("hdiutil", "convert", part, "-format", "UDZO", "-imagekey", "zlib-level=7",
                    "-o", final)
                with final.open("rb") as src, image.open("xb") as dest:
                    shutil.copyfileobj(src, dest, length=1024**2)
                break
            if attempt == 2 or "resource busy" not in result.stderr.lower():
                result.check_returncode()
            time.sleep(5 * (attempt + 1))
    log("DMG SHA256", sha256(image))


def validate(image, cache, test_desktop, layout):
    run("hdiutil", "verify", image)
    with tempfile.TemporaryDirectory(prefix="kite-copy-") as directory:
        copy = Path(directory) / APP
        with mac_layout.mounted(image, Path(directory) / "volume") as volume:
            require(os.readlink(volume / "Applications") == "/Applications", "Missing install shortcut")
            mac_layout.check_layout(volume, layout)
            run("ditto", volume / APP, copy)
        run("codesign", "--verify", "--deep", "--strict", "--verbose=2", copy)
        contents = copy / "Contents"
        exe = contents / "MacOS" / NAME
        info = plistlib.loads((contents / "Info.plist").read_bytes())
        require(info["CFBundleExecutable"] == NAME, "Wrong bundle executable")
        require(info["CFBundleIdentifier"] == "org.kiteslicer.desktop", "Wrong bundle ID")
        run("lipo", exe, "-verify_arch", "arm64", "x86_64")
        app = contents / "Resources/app"
        require(not (app / "local").exists() and not (app / "runtime").exists(), "Non-public build")
        data = check_app(lambda n: (app / n).read_bytes(), lambda n: (app / n).is_file(), False)
        require(data.get("managed") and data["platform"] == "mac-universal", "Wrong macOS configuration")
        log("Verified copied disk image on", platform.machine(), "minimum macOS", info["LSMinimumSystemVersion"])
        if test_desktop:
            args = [NODE, TOOLS / "desktop-smoke.cjs", exe]
            if cache:
                args.append(cache)
            run(*args)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("image", type=Path)
    cli.add_argument("--cache", type=Path, default=TOOLS.parent / ".build-cache")
    cli.add_argument("--offline", action="store_true", help="Use verified cached upstream downloads")
    cli.add_argument("--verify-only", action="store_true", help="Validate an existing DMG on another CPU")
    cli.add_argument("--test-desktop", action="store_true", help="Run the real app and both engines with isolated settings")
    args = cli.parse_args()
    if sys.platform != "darwin" or args.image.suffix.lower() != ".dmg":
        cli.error("Run on macOS and specify a .dmg output path")
    args.cache = args.cache.resolve()
    args.cache.mkdir(parents=True, exist_ok=True)
    args.layout = mac_layout.modules(args)
    target = args.image.resolve()
    if not args.verify_only:
        build(args, target)
    validate(target, args.cache if args.offline else None, args.test_desktop, args.layout)
