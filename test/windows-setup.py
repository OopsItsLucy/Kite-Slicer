"""Compile the real Windows setup with a hidden test form and fake payload."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile

def run(*args, **kwargs):
    result = subprocess.run(*args, **kwargs, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    print(result.stdout.decode("utf8", errors="replace").strip())
    result.check_returncode()


root = Path(__file__).resolve().parents[1]
compiler = Path(os.environ["SystemRoot"]) / "Microsoft.NET/Framework64/v4.0.30319/csc.exe"
with tempfile.TemporaryDirectory(prefix="kite-form-") as folder:
    target = Path(folder) / "FormTest.exe"
    run([
        compiler, "/nologo", "/target:exe", "/main:TestWindow", "/platform:x64",
        "/warnaserror+", "/codepage:65001", "/out:" + str(target),
        "/reference:System.Windows.Forms.dll", "/reference:System.Drawing.dll",
        "/reference:System.Runtime.Serialization.dll",
        r"/resource:assets\icon.png,icon.png", r"/resource:assets\knot.png,knot.png",
        root / "tools/Setup.cs", root / "tools/SetupUpdate.cs", root / "test/SetupWindow.cs",
    ], cwd=root, timeout=60, creationflags=subprocess.CREATE_NO_WINDOW)
    run([target, *sys.argv[1:]], cwd=folder, timeout=45,
                   creationflags=subprocess.CREATE_NO_WINDOW)
