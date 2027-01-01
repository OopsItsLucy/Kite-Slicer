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
        for name, pos in LOCATIONS.items():
            require(layout[name]["Iloc"] == pos, "Wrong Finder position " + name)
    print("Verified Finder layout, background file ID and both draggable icons", flush=True)


def personalise(image, work, libs):
    alias, store = libs
    root = Path(work) / "design"
    root.mkdir()
    # Resolve the background alias on the actual disk. An alias constructed
    # in the staging directory points at a different volume after copying.
    subprocess.run(["hdiutil", "attach", "-readwrite", "-nobrowse", "-noautoopen",
                    "-mountpoint", root, image], check=True)
    try:
        require(os.path.ismount(root) and (root / BACKGROUND).is_file(),
                "Cannot configure an unmounted staging folder")
        write_layout(store, root, alias.for_file(str(root / BACKGROUND)).to_bytes())
        subprocess.run(["/usr/bin/SetFile", "-a", "C", root], check=True)
        check_layout(root, libs)
    finally:
        for i in range(4):
            result = subprocess.run(["hdiutil", "detach", root])
            if not result.returncode:
                break
            if i == 3:
                result.check_returncode()
            time.sleep(i + 1)
