#!/usr/bin/env python3
"""Wrap a neutral Kite Slicer MSI in a per-user Windows x64 setup executable.

Run on Windows with Python 3.11 or 3.12. The output path must be new.
The only execution during packaging is the setup's read-only --verify mode.
"""
import argparse
import ctypes
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

from installer import PRODUCT, VENDOR, guid, m, version_for_msi
from verify_build import check_windows
from verify_installer import cabinet, digest, require, rows, validate

TOOLS = Path(__file__).resolve().parent
ROOT = TOOLS.parent
WINDOWS = Path(os.environ["SystemRoot"])


def unpack(msi, db, work):
    """Recreate the declared file tree in a fresh directory for the existing checks."""
    dirs = {key: (parent, name) for key, parent, name in rows(db, "Directory")}
    components = {row[0]: row[2] for row in rows(db, "Component")}
    files = {}

    def leaf(pair):
        name = pair.split("|")[-1]
        require(name and name.rstrip(" .") == name and not Path(name).is_reserved()
                and not re.search(r'[<>:"/\\|?*\x00-\x1f]', name), "Unsafe MSI name")
        return name

    for fid, cid, name, *_ in rows(db, "File"):
        require(re.fullmatch(r"F[0-9]{5}", fid), "Invalid cabinet file key")
        folder, path, seen = components[cid], Path(leaf(name)), set()
        while folder != "KiteFolder":
            require(folder not in seen and folder in dirs, "Invalid MSI folder")
            seen.add(folder)
            folder, parent = dirs[folder]
            path = leaf(parent) / path
        files[fid] = path
    require(len(set(files.values())) == len(files), "Duplicate MSI paths")
    cab, content, tree = work / "Kite.cab", work / "files", work / "desktop"
    content.mkdir()
    tree.mkdir()
    cabinet(msi, cab)
    subprocess.run([WINDOWS / "System32/expand.exe", cab, "-F:*", content],
                   check=True, stdout=subprocess.DEVNULL)
    require({p.name for p in content.iterdir()} == set(files), "Unexpected cabinet entries")
    for fid, rel in files.items():
        target = tree / rel
        target.parent.mkdir(exist_ok=True, parents=True)
        (content / fid).rename(target)
    require(validate(db, tree) == files, "MSI file map mismatch")
    check_windows(tree, False)
    return tree


def read_package(msi, stage):
    require(msi.suffix.lower() == ".msi" and msi.is_file(), "Expected an MSI file")
    require(ctypes.windll.msi.MsiVerifyPackageW(ctypes.c_wchar_p(str(msi))) == 0, "Invalid package")
    db = m.OpenDatabase(str(msi), m.MSIDBOPEN_READONLY)
    props = dict(rows(db, "Property"))
    label = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"]
    version = version_for_msi(label)
    require(props.get("ProductCode") == guid("product/" + label + "/False")
            and props.get("ProductName") == PRODUCT and props.get("Manufacturer") == VENDOR
            and props.get("UpgradeCode") == guid("user edition")
            and props.get("ProductVersion") == version
            and props.get("ARPCOMMENTS") == PRODUCT + " - Desktop",
            "Expected the neutral Kite Slicer MSI from this source version")
    require("NOT ALLUSERS" in dict(rows(db, "LaunchCondition")), "Expected a per-user installer")
    checksum = digest(msi).hex()
    size = sum(int(r[3]) for r in rows(db, "File"))
    with tempfile.TemporaryDirectory(dir=stage) as folder:
        tree = unpack(msi, db, Path(folder))
        app = tree / "resources/app"
        data = json.loads((app / "distribution.json").read_text(encoding="utf-8"))
        require(data["personal"] is False and data["version"] == label, "Private or mismatched payload")
        download = 0
        if data.get("managed"):
            manifest = json.loads((app / "runtime.json").read_text(encoding="utf-8"))
            download = sum(item["size"] for item in manifest.values())
        app_hash = digest(tree / "Kite Slicer.exe").hex()

    return f'''using System.Reflection;
[assembly: AssemblyTitle("Kite Slicer Setup")]
[assembly: AssemblyProduct("Kite Slicer")]
[assembly: AssemblyCompany("Kite Slicer contributors")]
[assembly: AssemblyVersion("{version}.0")]
[assembly: AssemblyFileVersion("{label.split("-")[0]}.0")]
[assembly: AssemblyInformationalVersion("{label}")]
internal static class Package {{
    internal const string Version = "{label}";
    internal const string ProductCode = "{props["ProductCode"]}";
    internal const string MsiHash = "{checksum}";
    internal const string AppHash = "{app_hash}";
    internal const long MsiBytes = {msi.stat().st_size}L;
    internal const int InstalledMB = {(size + 999999) // 1000000};
    internal const int DownloadMB = {round(download / 1000000)};
}}
'''


def build(msi, dest):
    require(dest.suffix.lower() == ".exe" and not dest.exists() and not dest.is_symlink(),
            "Provide a new .exe path")
    compiler = WINDOWS / "Microsoft.NET/Framework64/v4.0.30319/csc.exe"
    require(compiler.is_file(), "Missing the Windows .NET Framework x64 compiler")
    dest.parent.mkdir(parents=True, exist_ok=True)
    # Validate the original before copying it. This keeps private inputs out of
    # the staging area and avoids an open database handle during cleanup.
    with tempfile.TemporaryDirectory(prefix="kite-", dir=dest.parent) as folder:
        stage = Path(folder)
        constants = read_package(msi, stage)
        # Relative resource names also allow spaces and commas in user paths.
        # --verify rejects any mismatch against the original's recorded digest.
        shutil.copyfile(msi, stage / "Kite.msi")
        (stage / "Package.cs").write_text(constants, encoding="utf-8")
        target = stage / "KiteSetup.exe"
        assets = ROOT / "assets"
        for name in ("icon.png", "knot.png"):
            shutil.copyfile(assets / name, stage / name)
        subprocess.run([
            compiler, "/nologo", "/target:winexe", "/platform:x64", "/optimize+", "/warnaserror+",
            "/codepage:65001", "/out:KiteSetup.exe", "/resource:Kite.msi,Kite.msi",
            "/reference:System.Windows.Forms.dll", "/reference:System.Drawing.dll",
            "/win32manifest:" + str(TOOLS / "Setup.manifest"), "/win32icon:" + str(assets / "icon.ico"),
            "/resource:icon.png,icon.png", "/resource:knot.png,knot.png",
            "/reference:System.Runtime.Serialization.dll",
            TOOLS / "Setup.cs", TOOLS / "SetupUpdate.cs", "Package.cs"
        ], cwd=stage, check=True)
        subprocess.run([target, "--verify"], cwd=stage, check=True, timeout=120)
        target.rename(dest)
    print("Verified setup", dest, dest.stat().st_size, "bytes")
    print("SHA256", digest(dest).hex())


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("msi", type=Path)
    cli.add_argument("output", type=Path)
    args = cli.parse_args()
    build(args.msi.resolve(), args.output.absolute())
