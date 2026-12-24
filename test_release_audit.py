"""Wheel evidence and review lifetime."""

import hashlib
import io
import unittest
import zipfile
from unittest.mock import patch

from release_audit import audit_package, inspect_release


class WheelTest(unittest.TestCase):
    def setUp(self):
        data = io.BytesIO()
        with zipfile.ZipFile(data, "w") as archive:
            archive.writestr("demo/__init__.py", b"")
            archive.writestr(
                "demo-1.dist-info/METADATA",
                "Name: demo\nVersion: 1\nRequires-Python: >=3.12\nRequires-Dist: pytz\nRequires-Dist: yarl (>=1)\n",
            )
        self.wheel = dict(
            url="https://files.pythonhosted.org/packages/demo.whl",
            digests={"sha256": hashlib.sha256(data.getvalue()).hexdigest()},
            packagetype="bdist_wheel",
            yanked=False,
        )
        self.enterContext(
            patch("release_audit.read", return_value={"urls": [self.wheel]})
        )
        download = self.enterContext(patch("release_audit.urlopen"))
        download.return_value.__enter__.return_value.read.return_value = data.getvalue()
        self.pack = dict(
            n="demo",
            name="demo",
            release="v1",
            comparison=dict(base="abc", head="def", state="ahead", partial=False),
            pypi=dict(status="verified", version="1"),
            deps=["tzdata", "yarl>=1"],
            optional={},
            py=">=3.13",
        )
        self.tree = dict(
            truncated=False,
            tree=[
                dict(
                    type="blob",
                    path="src/demo/__init__.py",
                    sha="e69de29bb2d1d6434b8b29ae775ad8c2e48c5391",
                )
            ],
        )

    def test_metadata_only_and_expiry(self):
        result = inspect_release(self.pack, self.tree)
        self.assertEqual(result["files"], [])
        self.assertEqual(result["removed"], ["pytz"])
        self.assertEqual(result["added"], ["tzdata"])
        self.assertEqual(result["python"], ">=3.12")
        with patch.dict(
            "release_audit.REVIEWS",
            demo=dict(
                fingerprint=result["fingerprint"],
                status="recommended",
                reason="Time zones",
            ),
        ):
            self.assertEqual(
                inspect_release(self.pack, self.tree)["status"], "recommended"
            )
            for override in [
                dict(py=">=3.14"),
                dict(deps=[]),
                dict(optional={"cli": ["rich"]}),
            ]:
                self.assertNotIn(
                    "status", inspect_release(self.pack | override, self.tree)
                )
            self.tree["tree"][0]["sha"] = "changed"
            changed = inspect_release(self.pack, self.tree)
            self.assertEqual(changed["files"], ["demo/__init__.py"])
            self.assertNotIn("status", changed)

    def test_invalid_digest(self):
        self.wheel["digests"]["sha256"] = "wrong"
        with self.assertRaises(ValueError):
            inspect_release(self.pack, self.tree)

    def test_missing_tree(self):
        audit_package(self.pack, lambda *_: '{"truncated": true}', "owner")
        self.assertNotIn("audit", self.pack)
