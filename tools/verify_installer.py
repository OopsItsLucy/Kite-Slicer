#!/usr/bin/env python3
"""Read back our MSI and compare all files with a previously validated desktop.

This uses read-only Windows Installer database APIs and a temporary directory.
It does not run setup, register a package, add shortcuts or write the registry.
"""
import argparse
import ctypes
import os
import subprocess
import tempfile
from pathlib import Path
from hashlib import sha256
from installer import m, inventory, check_windows


def require(ok, label):
    if not ok:
        raise ValueError(label)


def rows(db, name):
    quote = chr(96)
    view = db.OpenView("SELECT * FROM " + quote + name + quote)
    view.Execute(None)
    try:
        record = view.Fetch()
        while record:
            yield tuple(record.GetString(i + 1) for i in range(record.GetFieldCount()))
            record = view.Fetch()
    finally:
        view.Close()


def cabinet(msi, target):
    api = ctypes.windll.msi
    ref = ctypes.byref
    database, statement, record = [ctypes.c_uint32() for _ in range(3)]
    def check(code):
        if code:
            raise OSError("Windows Installer status " + str(code))
    try:
        check(api.MsiOpenDatabaseW(ctypes.c_wchar_p(str(msi)), None, ref(database)))
        sql = "SELECT ~Data~ FROM ~_Streams~ WHERE ~Name~='Kite.cab'".replace("~", chr(96))
        check(api.MsiDatabaseOpenViewW(database, ctypes.c_wchar_p(sql), ref(statement)))
        check(api.MsiViewExecute(statement, 0))
        check(api.MsiViewFetch(statement, ref(record)))
        buffer = ctypes.create_string_buffer(1024 * 512)
        with target.open("xb") as file:
            while True:
                amount = ctypes.c_uint32(len(buffer))
                check(api.MsiRecordReadStream(record, 1, buffer, ref(amount)))
                if not amount.value:
                    break
                file.write(buffer.raw[:amount.value])
    finally:
        for handle in (record, statement, database):
            if handle.value:
                api.MsiCloseHandle(handle)


def validate(db, root):
    si = db.GetSummaryInformation(0)
    require(si.GetProperty(m.PID_WORDCOUNT) == 10, "Per-user compressed media flag")
    require(si.GetProperty(m.PID_TEMPLATE) in (b"x64;1031", "x64;1031"), "Platform or language metadata")
    props = dict(rows(db, "Property"))
    require("ALLUSERS" not in props and props["ProductLanguage"] == "1031", "Installation context or language")
    require(not list(rows(db, "CustomAction")), "Unexpected custom actions")
    execute = {action: int(seq) for action, cond, seq in rows(db, "InstallExecuteSequence")}
    require(execute["FindRelatedProducts"] < execute["LaunchConditions"], "Upgrade detection")
    require(execute["InstallInitialize"] < execute["RemoveExistingProducts"] < execute["ProcessComponents"], "Upgrade sequence")
    for action in ("InstallFiles", "RemoveFiles", "RegisterProduct", "PublishProduct", "PublishFeatures",
                   "RemoveRegistryValues", "WriteRegistryValues", "CreateShortcuts", "RemoveShortcuts", "InstallFinalize"):
        require(action in execute, action)
    dirs = {key: (parent, name.split("|")[-1]) for key, parent, name in rows(db, "Directory")}
    require(dirs["KiteFolder"] == ("UserPrograms", "Kite Slicer") and
            dirs["UserPrograms"] == ("LocalAppDataFolder", "Programs"), "Destination path")
    for row in rows(db, "RemoveFile"):
        require(not row[2] and row[-1] == "2" and row[3] not in {"ProgramMenuFolder", "UserPrograms", "LocalAppDataFolder"},
                "Only remove an empty application folder at uninstall")
    reg = {r[0]:r for r in rows(db, "Registry")}
    require(all(r[1] == "1" and r[2] == r"Software\Kite Slicer\Components" for r in reg.values()), "Foreign registry key")
    owners = set(row[1] for row in rows(db, "FeatureComponents"))
    components = {}
    for cid, code, directory, flags, cond, marker in rows(db, "Component"):
        require(cid in owners and flags == "260" and reg[marker][-1] == cid, "Invalid component " + cid)
        components[cid] = directory
    def resolve(key, file):
        visited = set()
        while key != "KiteFolder":
            require(key in dirs and key not in visited and key != "TARGETDIR", "Unexpected directory " + key)
            visited.add(key)
            key, name = dirs[key]
            file = Path(name) / file
        return file
    entries = {}
    sequence = set()
    for fid, cid, name, size, version, lang, flags, order in rows(db, "File"):
        path = resolve(components[cid], Path(name.split("|")[-1]))
        require(not path.is_absolute() and ".." not in path.parts, "Unexpected file location")
        require(path.is_relative_to(".") and (root / path).stat().st_size == int(size), "File size " + path.name)
        entries[fid] = path
        sequence.add(int(order))
    require(sequence == set(range(1, len(entries)+1)), "File sequencing")
    require(set(entries.values()) == set(inventory(root)) and len(set(entries.values())) == len(entries), "Installation tree")
    media = list(rows(db, "Media"))
    require(len(media) == 1 and int(media[0][1]) == len(entries) and media[0][3] == "#Kite.cab", "Media coverage")
    links = list(rows(db, "Shortcut"))
    require(len(links) == 1 and links[0][1] == "ProgramMenuFolder" and links[0][4].startswith("[#")
            and entries[links[0][4][2:-1]].as_posix() == "Kite Slicer.exe", "Start menu destination")
    controls = {(row[0], row[1]) for row in rows(db, "Control")}
    for d in rows(db, "Dialog"):
        for key in d[-3:]:
            require((d[0], key) in controls, "Missing default control")
    print(props["ProductName"], props["ProductVersion"], len(components), "components,", len(entries), "files")
    return entries


def digest(path):
    with path.open("rb") as f:
        h = sha256()
        while chunk := f.read(1024*1024):
            h.update(chunk)
        return h.digest()


def check(msi, root, private):
    check_windows(root, private)
    require(ctypes.windll.msi.MsiVerifyPackageW(ctypes.c_wchar_p(str(msi))) == 0, "Invalid Windows Installer format")
    db = m.OpenDatabase(str(msi), m.MSIDBOPEN_READONLY)
    entries = validate(db, root)
    del db
    with tempfile.TemporaryDirectory(prefix="kite-unpack-") as directory:
        cab = Path(directory) / "Kite.cab"
        files = Path(directory) / "contents"
        files.mkdir()
        cabinet(msi, cab)
        expand = Path(os.environ["SystemRoot"]) / "System32/expand.exe"
        subprocess.run([expand, cab, "-F:*", files], check=True, stdout=subprocess.DEVNULL)
        require({p.name for p in files.iterdir()} == set(entries), "Unexpected cabinet entries")
        for fid, path in entries.items():
            require(digest(files / fid) == digest(root / path), "Content mismatch in " + path.as_posix())
    print("All payload hashes match. Installation and removal still require testing in a disposable Windows session.")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("msi", type=Path)
    cli.add_argument("desktop", type=Path)
    cli.add_argument("--private", action="store_true")
    args = cli.parse_args()
    check(args.msi.resolve(), args.desktop.resolve(), args.private)
