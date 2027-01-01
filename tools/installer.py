#!/usr/bin/env python3
"""Per-user x64 desktop installer. The app itself does not need Python."""
import argparse
import ctypes
import json
from pathlib import Path
import shutil
import sys
import tempfile
import uuid
import re
import warnings

if sys.platform != "win32" or not (3, 11) <= sys.version_info[:2] < (3, 13):
    raise SystemExit("The optional MSI builder requires CPython 3.11 or 3.12 on Windows.")
with warnings.catch_warnings():
    warnings.simplefilter("ignore", DeprecationWarning)
    import msilib as m
    from msilib import schema, sequence

from verify_build import check_windows

NS = uuid.UUID("c0aac3db-428b-433a-9bca-f215327fa858")
PRODUCT = "Kite Slicer"
VENDOR = "Kite Slicer contributors"
ICON = "Kite.exe"


def guid(name):
    return "{" + str(uuid.uuid5(NS, name.casefold())).upper() + "}"


def version_for_msi(version):
    # MSI compares three numeric fields. The release sorts after the previews.
    found = re.fullmatch(r"(\d+)\.(\d+)\.(\d+)(?:-preview\.(\d+))?", version)
    if not found:
        raise ValueError("Unsupported application version")
    a, b, c, pre = found.groups()
    if max(int(a), int(b)) > 255 or int(c) > 654 or pre and not 0 < int(pre) < 99:
        raise ValueError("Unsupported Windows Installer version range")
    return f"{int(a)}.{int(b)}.{int(c) * 100 + int(pre or '99')}"


def inventory(root):
    entries = []
    for path in sorted(root.rglob("*"), key=lambda f: f.as_posix().casefold()):
        if path.lstat().st_file_attributes & 0x400:
            raise ValueError("Reparse points are not valid package input.")
        if path.is_file():
            rel = path.relative_to(root)
            if path.stat().st_size >= 2**31 or any(
                any(ch in part for ch in '|:*?"/\\<>') or len(part) > 240 for part in rel.parts
            ):
                raise ValueError("Invalid MSI input name or size.")
            entries.append(rel)
    if not entries or len(entries) >= 32767 or sum((root / p).stat().st_size for p in entries) >= 1_940_000_000:
        raise ValueError("Payload does not fit the single cabinet.")
    return entries


def file_info(path):
    dll = ctypes.windll.msi
    ver, lang = ctypes.create_unicode_buffer(256), ctypes.create_unicode_buffer(256)
    n, size = ctypes.c_uint32(256), ctypes.c_uint32(256)
    src = ctypes.c_wchar_p(str(path))
    if dll.MsiGetFileVersionW(src, ver, ctypes.byref(n), lang, ctypes.byref(size)) == 0 and ver.value:
        return ver.value, lang.value or None, None
    data = (ctypes.c_int32 * 5)(20, 0, 0, 0, 0)
    status = dll.MsiGetFileHashW(src, 0, ctypes.byref(data))
    if status:
        raise ValueError(f"Unable to obtain file metadata ({status})")
    return None, None, tuple(data[1:])


def common(db, version, private, root):
    summary = db.GetSummaryInformation(10)
    summary.SetProperty(m.PID_TEMPLATE, "x64;1031")
    summary.SetProperty(m.PID_PAGECOUNT, 500)
    summary.SetProperty(m.PID_WORDCOUNT, 2 | 8)  # Long names, compressed, ordinary user
    summary.SetProperty(m.PID_APPNAME, "Kite Slicer MSI builder")
    summary.SetProperty(m.PID_CODEPAGE, 1252)
    summary.Persist()
    sql = "UPDATE ~Property~ SET ~Value~ = '1031' WHERE ~Property~ = 'ProductLanguage'"
    db.OpenView(sql.replace("~", chr(96))).Execute(None)
    uid = guid("user edition")
    m.add_data(db, "Property", [
        ("UpgradeCode", uid), ("ARPNOMODIFY", "1"), ("ARPPRODUCTICON", ICON),
        ("SecureCustomProperties", "KITEOLDER;KITENEWER"),
        ("DefaultUIFont", "KiteBase"), ("INSTALLLEVEL", "1"),
        ("ARPCOMMENTS", "Kite Slicer " + ("- persönliche Ausgabe" if private else "- Desktop")),
    ])
    m.add_data(db, "Upgrade", [
        (uid, None, version, None, 1, None, "KITEOLDER"),
        (uid, version, None, None, 2 | 256, None, "KITENEWER"),
    ])
    m.add_data(db, "LaunchCondition", [
        ("NOT ALLUSERS", "Kite Slicer wird nur für das aktuelle Konto eingerichtet."),
        ("Installed OR VersionNT64", "Kite Slicer erfordert 64-Bit-Windows."),
        ("Installed OR NOT KITENEWER", "Eine gleich neue oder neuere Ausgabe ist bereits installiert."),
    ])
    m.add_data(db, "Feature", [("KiteDesktop", None, PRODUCT, "Desktop, Rechenmodule und Profile", 1, 1, "KiteFolder", 0)])
    m.add_data(db, "Icon", [(ICON, m.Binary(str(root / "resources/app/assets/icon.ico")))])
    # Detect related products before checking the version. Uninstall older
    # versions in the new transaction, before generation of the script.
    keep = {
        "FindRelatedProducts", "LaunchConditions", "CostInitialize", "FileCost", "CostFinalize",
        "MigrateFeatureStates", "InstallValidate", "InstallInitialize", "RemoveExistingProducts",
        "ProcessComponents", "UnpublishFeatures", "RemoveShortcuts", "RemoveRegistryValues",
        "RemoveFiles", "RemoveFolders", "CreateFolders", "InstallFiles", "CreateShortcuts",
        "WriteRegistryValues", "RegisterUser", "RegisterProduct", "PublishFeatures", "PublishProduct",
        "InstallFinalize", "ExecuteAction"
    }
    for key in ["InstallUISequence", "InstallExecuteSequence"]:
        rows = []
        for act, cond, num in getattr(sequence, key):
            if act not in keep:
                continue
            if act == "LaunchConditions":
                num = 300
            if act == "RemoveExistingProducts":
                num, cond = 1501, "KITEOLDER"
            rows.append((act, cond, num))
        m.add_data(db, key, rows)
    m.add_data(db, "AdminExecuteSequence", sequence.AdminExecuteSequence)
    m.add_data(db, "AdminUISequence", [row for row in sequence.AdminUISequence if row[2] > 0])


def payload(db, root, paths, stage):
    folders = {Path(): "KiteFolder"}
    dirs = [
        ("TARGETDIR", None, "SourceDir"),
        ("LocalAppDataFolder", "TARGETDIR", "."),
        ("ProgramMenuFolder", "TARGETDIR", "."),
        ("UserPrograms", "LocalAppDataFolder", "Programs"),
        ("KiteFolder", "UserPrograms", "KITESL~1|Kite Slicer"),
    ]
    tables = {name: [] for name in ["File", "MsiFileHash", "Registry", "Component", "FeatureComponents", "RemoveFile"]}
    components, owner = {}, {}
    streams = []
    shortcut = None
    for i, rel in enumerate(paths, 1):
        for parent in reversed(rel.parents):
            if parent not in folders:
                symbol = "D%05d" % len(folders)
                folders[parent] = symbol
                dirs.append((symbol, folders[parent.parent], symbol + "|" + parent.name))
        folder = folders[rel.parent]
        full = root / rel
        fid = "F%05d" % i
        version, lang, hashes = file_info(full)
        # Each binary has its own component. Co-install static resources
        # of one directory as a group. Per-user components use HKCU markers.
        unique = version or rel.suffix.lower() in {".exe", ".dll", ".node"}
        identity = ("file:" + rel.as_posix()) if unique else "folder:" + rel.parent.as_posix()
        if identity not in components:
            token = guid(identity).strip("{}").replace("-", "")
            cid, rid = "C" + token, "R" + token
            components[identity] = cid
            owner[folder] = cid
            tables["Component"].append((cid, guid(identity), folder, 256 | 4, None, rid))
            tables["FeatureComponents"].append(("KiteDesktop", cid))
            tables["Registry"].append((rid, 1, r"Software\Kite Slicer\Components", token, "#1", cid))
        cid = components[identity]
        if rel.as_posix() == "Kite Slicer.exe":
            shortcut = (cid, fid)
        short_ext = re.sub("[^A-Z0-9]", "", rel.suffix.upper())[:3]
        short = fid + ("." + short_ext if short_ext else "")
        tables["File"].append((fid, cid, short + "|" + rel.name, full.stat().st_size, version, lang, 512, i))
        if hashes:
            tables["MsiFileHash"].append((fid, 0, *hashes))
        streams.append((str(full), fid))

    if not shortcut:
        raise ValueError("Missing desktop executable")
    for parent, key in folders.items():
        # Empty directories only. Never remove arbitrary contents.
        tables["RemoveFile"].append(("Drop" + key, owner.get(key, shortcut[0]), None, key, 2))
    m.add_data(db, "Directory", dirs)
    for name in ("Component", "FeatureComponents", "Registry", "File", "MsiFileHash", "RemoveFile"):
        if tables[name]:
            m.add_data(db, name, tables[name])
    m.add_data(db, "Shortcut", [
        ("StartMenu", "ProgramMenuFolder", "KITESL~1|Kite Slicer", shortcut[0], "[#" + shortcut[1] + "]",
         None, PRODUCT, None, ICON, 0, 1, "KiteFolder")
    ])
    m.add_data(db, "Media", [(1, len(paths), None, "#Kite.cab", None, None)])
    db.Commit()
    cab = str(stage / "Kite.cab")
    print("Compressing", len(streams), "files", flush=True)
    m.FCICreate(cab, streams)
    m.add_stream(db, "Kite.cab", cab)
    db.Commit()


def dialogs(db, label, private, root):
    m.add_data(db, "TextStyle", [
        ("KiteBase", "Segoe UI", 9, None, 0), ("KiteHeading", "Segoe UI", 15, None, 1),
        ("KiteSmall", "Segoe UI", 8, None, 0)
    ])
    m.add_data(db, "Binary", [("KiteIcon", m.Binary(str(root / "resources/app/assets/icon.ico")))])
    width, height = 374, 210

    def page(name, title, copy, links, default, modal=True):
        dialog = m.Dialog(db, name, 50, 50, width, height, 3 if modal else 1,
                          "Kite Slicer " + label, links[0][0], default, links[-1][0])
        dialog.control("Logo", "Icon", 17, 15, 29, 29, 1, None, "KiteIcon", None, None)
        dialog.text("Heading", 55, 17, 312, 25, 3, "{\\KiteHeading}" + title)
        dialog.line("Top", 0, 54, width, 0)
        dialog.text("Description", 18, 68, 340, 66, 3, copy)
        dialog.line("Bottom", 0, 164, width, 0)
        nodes = {}
        for j, (action, text) in enumerate(links):
            x = width - 14 - 84 * (len(links) - j)
            nodes[action] = dialog.control(action, "PushButton", x, 178, 80, 19, 3, None,
                                           text, links[(j + 1) % len(links)][0], None)
        return dialog, nodes

    privacy = "Diese Ausgabe enthält persönliche Druckerdaten. Bitte nicht weitergeben." if private else "Die App enthält alle Rechenmodule. Ein Konto ist nicht erforderlich."
    if (root / "resources/app/runtime.json").is_file():
        privacy = "Beim ersten Start richtet Kite die Rechenmodule ein. Danach kannst du offline arbeiten."
    dlg, buttons = page("KiteWelcome", "Kite Slicer installieren",
                        "Kite Slicer wird für dein Windows-Konto installiert. Du findest die Anwendung danach im Startmenü.\r\n\r\n" + privacy,
                        [("Go", "&Installieren"), ("Abort", "&Abbrechen")], "Go")
    dlg.text("Path", 18, 136, 339, 25, 3, "{\\KiteSmall}[KiteFolder]")
    buttons["Go"].event("EndDialog", "Return")
    buttons["Abort"].event("EndDialog", "Exit")
    _, buttons = page("KiteMaintain", "Installation verwalten",
                      "Die Anwendung ist installiert. Reparieren ersetzt fehlende Programmdateien. Entfernen löscht das Programm und seine Verknüpfung. Projekte und lokale Einstellungen bleiben erhalten.",
                      [("Repair", "&Reparieren"), ("DeleteApp", "&Entfernen"), ("Abort", "&Abbrechen")], "Abort")
    buttons["Repair"].event("[REINSTALL]", "ALL", "1", 1)
    buttons["Repair"].event("[REINSTALLMODE]", "vomus", "1", 2)
    buttons["Repair"].event("EndDialog", "Return", "1", 3)
    buttons["DeleteApp"].event("Remove", "ALL", "1", 1)
    buttons["DeleteApp"].event("EndDialog", "Return", "1", 2)
    buttons["Abort"].event("EndDialog", "Exit")
    progress, buttons = page("KiteProgress", "Kite Slicer",
                             "Windows Installer verarbeitet die Programmdateien. Das dauert einen Moment.",
                             [("Abort", "&Abbrechen")], "Abort", False)
    buttons["Abort"].event("SpawnDialog", "KiteCancel")
    bar = progress.control("Meter", "ProgressBar", 18, 124, 338, 11, 3, None, None, None, None)
    bar.mapping("SetProgress", "Progress")
    _, buttons = page("KiteCancel", "Vorgang abbrechen?", "Möchtest du die Installation wirklich abbrechen?",
                      [("CancelYes", "&Ja"), ("CancelNo", "&Nein")], "CancelNo")
    buttons["CancelYes"].event("EndDialog", "Exit")
    buttons["CancelNo"].event("EndDialog", "Return")

    for name, title, text in [
        ("KiteDone", "Vorgang abgeschlossen", "Windows Installer hat die gewünschten Änderungen abgeschlossen."),
        ("KiteQuit", "Vorgang abgebrochen", "Die Installation wurde abgebrochen."),
        ("KiteFailed", "Vorgang fehlgeschlagen", "Prüfe den Speicherplatz und schließe Kite Slicer vor einem neuen Versuch.")
    ]:
        _, buttons = page(name, title, text, [("Finish", "&Schließen")], "Finish")
        buttons["Finish"].event("EndDialog", "Return")
    m.add_data(db, "InstallUISequence", [
        ("KiteWelcome", "NOT Installed AND NOT REMOVE", 1210),
        ("KiteMaintain", "Installed AND NOT REMOVE AND NOT REINSTALL", 1220),
        ("KiteProgress", None, 1250),
        ("KiteDone", None, -1), ("KiteQuit", None, -2), ("KiteFailed", None, -3),
    ])


def build(root, dest, private):
    if dest.exists() or dest.suffix.lower() != ".msi" or dest.is_relative_to(root):
        raise ValueError("Provide a new MSI path outside the source directory.")
    if private and "privat" not in dest.stem.lower():
        raise ValueError("Personalized packages require 'Privat' in their name.")
    paths = inventory(root)
    check_windows(root, private)
    label = json.loads((root / "resources/app/package.json").read_text(encoding="utf-8"))["version"]
    version = version_for_msi(label)
    dest.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="kite-msi-") as directory:
        stage = Path(directory)
        work = stage / "Kite.msi"
        db = m.init_database(str(work), schema, PRODUCT, guid("product/" + label + "/" + str(private)), version, VENDOR)
        common(db, version, private, root)
        dialogs(db, label, private, root)
        payload(db, root, paths, stage)
        del db
        if ctypes.windll.msi.MsiVerifyPackageW(ctypes.c_wchar_p(str(work))) != 0:
            raise ValueError("Windows Installer rejected the package.")
        with work.open("rb") as src, dest.open("xb") as out:
            shutil.copyfileobj(src, out, length=1024**2)
    print("Created", dest.name, version, dest.stat().st_size)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("desktop", type=Path)
    cli.add_argument("output", type=Path)
    cli.add_argument("--private", action="store_true")
    args = cli.parse_args()
    build(args.desktop.resolve(), args.output.resolve(), args.private)
