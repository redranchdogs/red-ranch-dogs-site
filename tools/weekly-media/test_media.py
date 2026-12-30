"""Offline integration tests. All media, front choices and approvals here are fictional."""

import io
import json
import re
import subprocess
import sys
import unittest
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory

import imaging
import numpy as np
from group import group
from PIL import Image, ImageCms, ImageDraw

TOOL = Path(__file__).resolve().parent


def decision(token, choices):
    return sha256(f"Adam:{token}:{choices}".encode()).hexdigest() + ":" + choices


def read(path):
    return json.loads(path.read_bytes())


def photo(file, color, ribbon=None):
    image = Image.new("RGB", (120, 180), color)
    if ribbon:
        ImageDraw.Draw(image).rectangle((54, 12, 66, 138), fill=ribbon)
    exif = Image.Exif()
    exif[270] = "Private"
    image.save(file, exif=exif)


def movie(path, color):
    subprocess.run(
        [
            "ffmpeg",
            "-nostdin",
            "-loglevel",
            "error",
            "-f",
            "lavfi",
            "-i",
            f"color={color}:s=64x48:d=0.3",
            "-c:v",
            "mpeg4",
            str(path),
        ],
        check=True,
    )


class MediaTest(unittest.TestCase):
    def setUp(self):
        outputs = TOOL.parents[1] / "outputs"
        outputs.mkdir(exist_ok=True)
        tmp = TemporaryDirectory(dir=outputs)
        self.addCleanup(tmp.cleanup)
        base = Path(tmp.name)
        self.root = base / "drop"
        self.run_dir = base / "result"
        self.raw = self.root / "one"
        self.raw.mkdir(parents=True)
        photo(self.raw / "IMG_2.jpg", "tan", "green")
        photo(self.raw / "IMG_3.jpg", "peru")
        photo(self.raw / "IMG_10.jpg", "wheat", "blue")
        photo(self.raw / "IMG_11.jpg", "sienna")
        photo(self.raw / "IMG_12.jpg", "salmon")
        self.litter = {
            "folder": "one",
            "dam": "Hazel",
            "number": 2,
            "sire": "Oak",
            "week": 4,
            "breed": "Mini Goldendoodle",
            "puppies": [
                {"name": "Zig", "birthOrder": 2, "collarColor": "Green", "coat": "red"},
                {"name": "Dot", "birthOrder": 1, "collarColor": "Blue", "coat": "red"},
            ],
            "collarIds": {"IMG_2.jpg": "auto", "IMG_10.jpg": "auto"},
        }
        self.data = {"date": "2026-12-30", "litters": [self.litter]}
        self.config = self.root / "batch.json"
        self.config.write_text(json.dumps(self.data))

    def cli(self, *args, ok=True):
        r = subprocess.run(
            [sys.executable, TOOL, *args], check=False, text=True, capture_output=True
        )
        self.assertEqual(r.returncode == 0, ok, r.stderr + r.stdout)
        self.assertNotIn("Traceback", r.stderr)
        return r

    def review(self):
        self.config.write_text(json.dumps(self.data))
        self.cli("review", self.root, self.run_dir)
        html = (self.run_dir / "contact.html").read_text()
        self.assertNotIn('type="radio" checked', html)
        return re.search(r"'Adam:([0-9a-f]{64}):'", html)[1]

    def grouping(self):
        inputs = {
            p.relative_to(self.root).as_posix(): p.name
            for p in self.root.rglob("*")
            if p.is_file()
        }
        return group(self.root, self.data, inputs)

    def test_uncertain_marker_breaks_sequence(self):
        photo(self.raw / "IMG_10.jpg", "gray")
        r = self.cli("review", self.root, self.run_dir, ok=False)
        self.assertEqual(r.returncode, 2)
        pending = read(self.run_dir / "review/needs-a-person.json")
        self.assertTrue(
            {"one/IMG_10.jpg", "one/IMG_11.jpg", "one/IMG_12.jpg"}
            <= {p["source"] for p in pending}
        )
        self.cli("approve", self.run_dir, "made-up:1,2", ok=False)
        self.assertFalse((self.run_dir / "approval.json").exists())

    def test_conflicting_color_and_unmarked_id(self):
        self.litter["collarIds"]["IMG_2.jpg"] = "Blue"
        photo(self.raw / "IMG_13.jpg", "gray", "blue")
        problems = self.grouping()
        self.assertEqual(
            [x["source"] for x in problems],
            ["one/IMG_2.jpg", "one/IMG_3.jpg", "one/IMG_13.jpg"],
        )

    def test_tied_numbers(self):
        movie(self.raw / "IMG_3.mov", "red")
        self.assertEqual(len(self.grouping()), 6)

    def test_auto_discovery(self):
        self.litter["collarIds"] = "auto"
        self.assertEqual(self.grouping(), [])
        self.assertEqual(
            [p["marker"] for p in self.litter["puppies"]],
            ["one/IMG_10.jpg", "one/IMG_2.jpg"],
        )

    def test_explicit_capture_order_and_color(self):
        self.litter["puppies"][0]["collarColor"] = "Orange"
        self.litter["collarIds"]["IMG_2.jpg"] = "Orange"
        photo(self.raw / "IMG_2.jpg", "tan", "orange")
        self.litter["captureOrder"] = [
            "IMG_10.jpg",
            "IMG_3.jpg",
            "IMG_2.jpg",
            "IMG_12.jpg",
            "IMG_11.jpg",
        ]
        self.assertEqual(self.grouping(), [])
        self.assertEqual(
            [pic["source"] for pic in self.litter["puppies"][1]["photos"]],
            ["one/IMG_12.jpg", "one/IMG_11.jpg"],
        )

    def test_missing_marker_and_unknown_file(self):
        (self.raw / "IMG_10.jpg").unlink()
        (self.root / "loose.mov").write_bytes(b"unknown")
        problems = self.grouping()
        self.assertIn("loose.mov", [p["source"] for p in problems])
        self.assertFalse(any(p["photos"] for p in self.litter["puppies"]))

    def test_gap(self):
        photo(self.raw / "IMG_9999.jpg", "tan")
        self.assertIn("gap", self.grouping()[0]["reason"])

    def test_collar_as_photo(self):
        self.litter["crops"] = {"IMG_10.jpg": {"y0": 0.12}}
        issues = self.grouping()
        self.assertIn("Collar IDs", issues[0]["reason"])
        self.assertFalse(
            any(
                pic["source"].endswith("IMG_10.jpg")
                for p in self.litter["puppies"]
                for pic in p["photos"]
            )
        )

    def test_bad_roster(self):
        self.litter["puppies"][1]["birthOrder"] = 2
        with self.assertRaisesRegex(ValueError, "birth order"):
            self.grouping()

    def test_symlink(self):
        (self.raw / "IMG_0.jpg").symlink_to(self.raw / "IMG_12.jpg")
        self.cli("review", self.root, self.run_dir, ok=False)
        self.assertFalse(self.run_dir.exists())

    def test_fronts_and_plans(self):
        movie(self.raw / "IMG_4.mov", "red")
        movie(self.raw / "IMG_13.mp4", "blue")
        second = self.root / "two"
        second.mkdir()
        photo(second / "IMG_1.jpg", "khaki", "blue")
        photo(second / "IMG_2.jpg", "ivory")
        self.data["litters"].append(
            {
                **self.litter,
                "folder": "two",
                "dam": "Fern",
                "puppies": [{**self.litter["puppies"][1], "coat": "cream"}],
                "collarIds": {"IMG_1.jpg": "auto"},
            }
        )
        run = self.run_dir
        self.cli("review", self.root, run, "--approve", ok=False)
        token = self.review()
        manifest = read(run / "review/manifest.json")
        first, second = manifest["litters"][0]["puppies"]
        self.assertEqual([first["name"], second["name"]], ["Dot", "Zig"])
        self.assertEqual(first["videos"][0]["source"], "one/IMG_13.mp4")
        self.assertEqual(second["photos"][0]["source"], "one/IMG_3.jpg")
        self.assertEqual(len(list((run / "review").glob("frame*"))), 2)
        self.assertEqual({p.name for p in run.iterdir()}, {"review", "contact.html"})
        self.cli("prepare", run, ok=False)
        for suffix in ["", "1", "3,4,6", "4,1,6"]:
            self.cli("approve", run, decision(token, suffix), ok=False)
        self.assertFalse((run / "approval.json").exists())
        self.cli("approve", run, decision(token, "2,4,6").replace(":2", ":1"), ok=False)
        self.cli("approve", run, decision(token, "2,4,6"))
        self.assertFalse((run / "prepared").exists())
        self.cli("approve", run, decision(token, "1,4,6"), ok=False)
        self.cli("prepare", run)
        out = run / "prepared"
        plans = read(out / "01-youtube.json")["playlists"]
        self.assertEqual(len(plans), 1)
        a, b = plans[0]["videos"]
        self.assertIn("Dot", a["title"])
        self.assertIn("Zig", b["title"])
        self.assertIn("Mini Goldendoodle", a["description"])
        self.assertTrue(
            read(out / "02-drive.json")[0]["folder"].endswith(
                "Hazel 2 + Oak / Week 4 / Photos / Edited - Dot"
            )
        )
        cards = read(out / "03-cards.json")["litters"]
        puppy = cards[0]["puppies"][0]
        self.assertEqual(puppy["pendingVideoKey"], a["key"])
        self.assertIsNone(cards[1]["puppies"][0]["pendingVideoKey"])
        self.assertEqual(
            puppy["mainPhoto"],
            "/images/puppies/2026-12-30-week-4/hazel-oak/hazel-dot-week-4-img-12.jpg",
        )
        self.assertEqual(puppy["mainPhoto"], puppy["weeklyPhotos"][0]["photos"][0])
        self.assertEqual(len(list(out.rglob("*.jpg"))), 4)
        for jpeg in out.rglob("*.jpg"):
            with Image.open(jpeg) as im:
                self.assertEqual(im.size, (1120, 1400))
                self.assertLess(jpeg.stat().st_size, 400 * 1024)
                self.assertFalse(im.getexif())
                profile = ImageCms.ImageCmsProfile(io.BytesIO(im.info["icc_profile"]))
                self.assertIn("srgb", ImageCms.getProfileDescription(profile).lower())
        self.cli("prepare", run)
        (out / "03-cards.json").write_text("{}")
        self.cli("prepare", run, ok=False)

    def test_exact_review(self):
        movie(self.raw / "standalone.mov", "teal")
        self.litter["videoColors"] = {"standalone.mov": "Blue"}
        run = self.run_dir
        token = self.review()
        self.cli("approve", run, decision(token, "2,4"))
        for file in [
            self.config,
            self.raw / "IMG_10.jpg",
            self.raw / "IMG_11.jpg",
            self.raw / "standalone.mov",
            run / "review/photo-2.jpg",
            run / "review/manifest.json",
            run / "review/needs-a-person.json",
            run / "review/frame-3.jpg",
            run / "contact.html",
            run / "approval.json",
        ]:
            old = file.read_bytes()
            file.write_bytes(old + b"x")
            self.cli("prepare", run, ok=False)
            self.assertFalse((run / "prepared").exists())
            file.write_bytes(old)
        approval = read(run / "approval.json")
        approval["record"]["fronts"]["hazel-dot"] = 1
        (run / "approval.json").write_text(json.dumps(approval))
        self.cli("prepare", run, ok=False)
        self.run_dir = run.parent / "other"
        other_token = self.review()
        self.cli("approve", self.run_dir, decision(token, "2,4"), ok=False)
        photo(self.raw / "IMG_14.jpg", "tan")
        self.cli("approve", self.run_dir, decision(other_token, "2,4"), ok=False)

    def test_global_red(self):
        pixels = np.array(
            [[[0, 0, 0], [100, 50, 25], [245, 178, 133], [250, 250, 250]]], np.uint8
        )
        out = imaging.grade_red(Image.fromarray(pixels))
        np.testing.assert_allclose(out[0, 3], (250 / 255) ** 0.82, rtol=1e-6)
        self.assertAlmostEqual(float(out[0, 2].max()), 1, places=5)
        y = (pixels[0, 1] / 255) @ np.array([0.2126, 0.7152, 0.0722])
        np.testing.assert_allclose(
            out[0, 1], y**0.82 * (1 + 1.12 * (pixels[0, 1] / 255 / y - 1)), rtol=1e-6
        )


if __name__ == "__main__":
    unittest.main()
