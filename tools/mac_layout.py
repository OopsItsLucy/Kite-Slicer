"""Finder layout for the distribution volume. Does not launch Finder."""
from pathlib import Path
import os
import shutil
import subprocess
import sys
import time

from build import TOOLS, acquire
from verify_build import require

BACKGROUND = ".background.tiff"
LOCATIONS = {"Kite Slicer.app": (162, 205), "Applications": (518, 205)}
SIZE = (680, 414)


def modules(options):
    # Both are pure Python, build-only MIT packages. Use the same verified
    # offline cache as the desktop builder, never a global pip install.
    for lib in ("mac-alias", "mac-ds-store"):
        path = str(acquire(lib, options))
        if path not in sys.path:
            sys.path.insert(0, path)
    from mac_alias import Alias
    from ds_store import DSStore
    return Alias, DSStore


def prepare_art(stage, work):
    images = []
    for scale, suffix in ((1, ""), (2, "@2x")):
        source = TOOLS / ("mac-background" + suffix + ".png")
        header = source.read_bytes()[:24]
        dimensions = tuple(int.from_bytes(header[i:i+4], "big") for i in (16, 20))
        require(dimensions == tuple(v * scale for v in SIZE), "Wrong background resolution")
        tiff = work / ("mac-background" + suffix + ".tiff")
        dpi = str(72 * scale)
        subprocess.run(["sips", "-s", "format", "tiff", "-s", "dpiWidth", dpi,
                        "-s", "dpiHeight", dpi, source, "--out", tiff], check=True)
        images.append(tiff)
    subprocess.run(["tiffutil", "-cathidpicheck", *images, "-out", stage / BACKGROUND], check=True)
    shutil.copyfile(TOOLS.parent / "assets/icon.icns", stage / ".VolumeIcon.icns")


def write_layout(store, root, alias):
    window = {field: False for field in ("ShowStatusBar", "ShowToolbar", "ShowPathbar",
              "ContainerShowSidebar", "ShowSidebar", "ShowTabView", "PreviewPaneVisibility")}
    window.update(WindowBounds="{{140, 110}, {%d, %d}}" % SIZE, SidebarWidth=0)
    icons = dict(viewOptionsVersion=1, backgroundType=2, backgroundImageAlias=alias,
                 backgroundColorRed=.96, backgroundColorGreen=.98, backgroundColorBlue=.99,
                 gridOffsetX=0., gridOffsetY=0., gridSpacing=100., arrangeBy="none",
                 showIconPreview=True, showItemInfo=False, labelOnBottom=True,
                 textSize=13., iconSize=96., scrollPositionX=0., scrollPositionY=0.)
    with store.open(str(root / ".DS_Store"), "w+") as layout:
        layout["."]["vSrn"] = (b"long", 1)
        layout["."]["bwsp"] = window
        layout["."]["icvp"] = icons
        layout["."]["icvl"] = (b"type", b"icnv")
        for name, pos in LOCATIONS.items():
            layout[name]["Iloc"] = pos


def check_layout(root, libs):
    alias, store = libs
    require((root / BACKGROUND).stat().st_size > 10000 and
            (root / ".VolumeIcon.icns").stat().st_size > 1024, "Missing disk artwork")
    with store.open(str(root / ".DS_Store"), "r") as layout:
        require(layout["."]["icvl"] == (b"type", b"icnv"), "Finder must use icon view")
        view = layout["."]["icvp"]
        require(view["iconSize"] == 96 and view["backgroundType"] == 2, "Wrong Finder style")
        ref = alias.from_bytes(view["backgroundImageAlias"])
        require(ref.target.cnid == (root / BACKGROUND).stat().st_ino, "Stale background alias")
        require(ref.target.posix_path == "/" + BACKGROUND and not ref.target.cnid_path,
                "Invalid background path")
        for name, pos in LOCATIONS.items():
            require(layout[name]["Iloc"] == pos, "Wrong Finder position " + name)
    print("Verified Finder layout, background file ID and both draggable icons", flush=True)


def background_ref(alias, root):
    # macOS maps /var to /private/var. Alias.for_file compares paths to
    # statfs().f_mntonname. Mixing the two can include APFS ancestors with
    # 64-bit IDs in the HFS+ alias (whose path elements are 32-bit).
    root = root.resolve(strict=True)
    file = (root / BACKGROUND).resolve(strict=True)
    require(file.parent == root and file.stat().st_dev == root.stat().st_dev,
            "The background must be at the root of this disk")
    ref = alias.for_file(str(file))
    require(ref.target.cnid == file.stat().st_ino, "Unexpected background file ID")
    # Only the volume and the file participate in this root-level alias.
    # Preserve the volume/file creation dates and real HFS+ CNIDs. No path
    # to the builder's temporary mount should travel with the image.
    name = ref.volume.name
    if isinstance(name, bytes):
        name = name.decode("utf-8")
    require(name == "Kite Slicer", "Unexpected disk name")
    ref.volume.posix_path = "/Volumes/" + name
    ref.target.folder_name = name
    ref.target.cnid_path = []
    ref.target.carbon_path = name + ":" + BACKGROUND
    ref.target.posix_path = "/" + BACKGROUND
    return ref.to_bytes()


def detach(image):
    # A busy eject may already have unmounted the file system, so its
    # mount point is no longer a valid detach target. Re-query the
    # disk identifier belonging to this build's image on each attempt.
    import plistlib
    import re
    image = image.resolve(strict=True)
    for i in range(5):
        info = subprocess.check_output(["hdiutil", "info", "-plist"])
        records = [row for row in plistlib.loads(info)["images"]
                   if row.get("image-path") and Path(row["image-path"]).resolve() == image]
        if not records:
            return
        require(len(records) == 1, "Ambiguous disk attachment")
        devices = {re.match(r"^(/dev/disk\d+)(?:s\d+)*$", item.get("dev-entry", ""))
                   for item in records[0]["system-entities"]}
        disks = {m.group(1) for m in devices if m}
        require(len(disks) == 1, "Ambiguous disk identifier")
        result = subprocess.run(["hdiutil", "detach", disks.pop()])
        if not result.returncode:
            return
        if i < 4:
            time.sleep(i + 1)
    result.check_returncode()


def personalise(image, work, libs):
    alias, store = libs
    root = Path(work).resolve(strict=True) / "design"
    root.mkdir()
    # Resolve the background alias on the actual disk. An alias constructed
    # in the staging directory points at a different volume after copying.
    subprocess.run(["hdiutil", "attach", "-readwrite", "-nobrowse", "-noautoopen",
                    "-mountpoint", root, image], check=True)
    try:
        require(os.path.ismount(root) and (root / BACKGROUND).is_file(),
                "Cannot configure an unmounted staging folder")
        write_layout(store, root, background_ref(alias, root))
        subprocess.run(["/usr/bin/SetFile", "-a", "C", root], check=True)
        check_layout(root, libs)
    finally:
        detach(image)
