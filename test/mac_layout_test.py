"""Exercise macOS build-disk lifetimes with no real disks or mounts."""
from pathlib import Path
import errno
import plistlib
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch, call

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import mac_layout as layout


class BuildDisk(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        base = Path(work.name).resolve()
        self.image = base / "kite.dmg"
        self.image.touch()
        self.root = base / "design"
        self.disk = "/dev/disk32"
        self.rows = [{"dev-entry": self.disk},
                     {"dev-entry": self.disk+"s1", "mount-point": str(self.root)}]
        self.read = self.stub(subprocess, "check_output")
        self.run = self.stub(subprocess, "run")
        self.sync = self.stub(layout.os, "sync", create=True)
        self.stub(layout.os.path, "ismount", return_value=True)
        self.stub(layout.time, "sleep")
        self.attached = plistlib.dumps({"system-entities": self.rows})

    def stub(self, obj, key, **options):
        fake = patch.object(obj, key, **options)
        self.addCleanup(fake.stop)
        return fake.start()

    def info(self, rows):
        return plistlib.dumps({"images": [
            {"image-path": str(self.image), "system-entities": rows},
            {"image-path": str(self.image.parent / "other.dmg"),
             "system-entities": [{"dev-entry": "/dev/disk99"}]}]})

    def test_build_writes_are_synced_and_only_our_image_is_detached(self):
        self.read.side_effect = [self.attached, self.info(self.rows)]
        self.run.return_value = subprocess.CompletedProcess([], 0)
        with layout.mounted(self.image, self.root, writable=True) as root:
            self.assertEqual(root, self.root)
            self.sync.assert_not_called()
        self.sync.assert_called_once_with()
        self.run.assert_called_once_with(["hdiutil", "detach", self.disk])

    def test_disk_that_stays_busy_after_unmount(self):
        self.read.side_effect = [self.attached, self.info(self.rows)] + [self.info(self.rows[:1])] * 5
        self.run.side_effect = [subprocess.CompletedProcess([], errno.EBUSY)] * 5 + [
            subprocess.CompletedProcess([], 0)]
        with layout.mounted(self.image, self.root):
            pass
        self.sync.assert_not_called()
        self.assertEqual(self.run.call_args_list, [call(["hdiutil", "detach", self.disk])] * 5
                         + [call(["hdiutil", "detach", "-force", self.disk])])

    def test_disappearing_image_stops_retries(self):
        self.read.side_effect = [self.info(self.rows), plistlib.dumps({"images": []})]
        self.run.return_value = subprocess.CompletedProcess([], errno.EBUSY)
        layout.detach(self.image, self.root, self.disk)
        self.run.assert_called_once_with(["hdiutil", "detach", self.disk])

    def test_changed_device_or_switched_mount_blocks_further_operations(self):
        self.run.return_value = subprocess.CompletedProcess([], errno.EBUSY)
        for different in [[{"dev-entry": "/dev/disk11"}],
                          [{"dev-entry": self.disk, "mount-point": str(self.root.parent)}],
                          self.rows + [{"dev-entry": "/dev/disk3"}]]:
            with self.subTest(different=different):
                self.run.reset_mock()
                self.read.side_effect = [self.info(self.rows)] * 5 + [self.info(different)]
                with self.assertRaises(ValueError):
                    layout.detach(self.image, self.root, self.disk)
                self.assertEqual(self.run.call_args_list, [call(["hdiutil", "detach", self.disk])] * 5)

    def test_other_errors_never_force_eject(self):
        self.read.return_value = self.info(self.rows)
        self.run.return_value = subprocess.CompletedProcess(["hdiutil"], 1)
        with self.assertRaises(subprocess.CalledProcessError):
            layout.detach(self.image, self.root, self.disk)
        self.run.assert_called_once_with(["hdiutil", "detach", self.disk])


if __name__ == "__main__":
    unittest.main()
