"""Offline integration tests. All media, front choices and approvals here are fictional."""

import io
import json
import subprocess
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import numpy as np
from PIL import Image, ImageCms, ImageDraw

import imaging
from group import group

TOOL = Path(__file__).resolve().parent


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
        server = subprocess.Popen(
            [sys.executable, TOOL, "serve", self.run_dir],
            stdout=subprocess.PIPE,
            text=True,
        )
        self.addCleanup(server.stdout.close)
        self.addCleanup(server.wait, 5)
        self.addCleanup(server.terminate)
        self.url = server.stdout.readline().strip()
        self.assertTrue(self.url.startswith("http://127.0.0.1:"))
        return self.state()

    def state(self, update=None, origin=None):
        request = Request(
            self.url + "state",
            data=json.dumps(update).encode() if update is not None else None,
            headers={
                "Content-Type": "application/json",
                "Origin": origin or self.url.rstrip("/"),
            },
        )
        with urlopen(request, timeout=5) as response:
            return json.load(response)

    def select(self, state, *picks):
        pups = read(self.run_dir / "review/manifest.json")["litters"]
        keys = [p["slug"] for l in pups for p in l["puppies"]]
        for key, front in zip(keys, picks, strict=True):
            choice = state["order"][key]
            self.assertIsNone(choice["front"])
            choice["photos"].remove(front)
            choice["photos"].insert(0, front)
            choice["front"] = front
        return self.state(state)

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
        self.assertIn("<h2>Unsure</h2>", (self.run_dir / "contact.html").read_text())
        self.assertFalse((self.run_dir / "review/youtube-drafts.json").exists())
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
        initial = self.review()
        manifest = read(run / "review/manifest.json")
        first, second = manifest["litters"][0]["puppies"]
        self.assertEqual([first["name"], second["name"]], ["Dot", "Zig"])
        self.assertEqual(first["videos"][0]["source"], "one/IMG_13.mp4")
        self.assertEqual(second["photos"][0]["source"], "one/IMG_3.jpg")
        self.assertEqual(len(list((run / "review").glob("frame*"))), 2)
        self.assertEqual(
            {p.name for p in run.iterdir()}, {"review", "contact.html", "choices.json"}
        )
        self.cli("prepare", run, ok=False)
        self.cli("approve", run, initial["code"], ok=False)
        selected = self.select(initial, 2, 4, 6)
        self.cli("approve", run, initial["code"], ok=False)
        self.cli("approve", run, selected["code"])
        self.assertFalse((run / "prepared").exists())
        self.cli("approve", run, selected["code"], ok=False)
        self.cli("prepare", run)
        out = run / "prepared"
        plans = read(out / "01-youtube.json")["playlists"]
        self.assertEqual(len(plans), 2)
        self.assertEqual(plans[1]["videos"], [])
        self.assertEqual(len(plans[1]["draftsWithoutClips"]), 1)
        self.assertIn("Mini Goldendoodle", plans[1]["description"])
        self.assertTrue(read(out / "01-youtube.json")["requiresUploadApproval"])
        self.assertTrue(read(out / "03-cards.json")["requiresPublishApproval"])
        self.assertEqual(read(out / "03-cards.json")["status"], "blocked")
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
        self.assertEqual(len(list((out / "public").rglob("*.jpg"))), 4)
        self.assertEqual(len(list((out / "drive").rglob("*.jpg"))), 4)
        folder = out / "drive/Hazel 2 + Oak/Week 4/Photos/Edited - Dot"
        self.assertEqual(
            [f.name for f in sorted(folder.iterdir())],
            ["01 - Dot - Week 4 - img-12.jpg", "02 - Dot - Week 4 - img-11.jpg"],
        )
        self.assertEqual(
            next(iter(sorted(folder.iterdir()))).read_bytes(),
            (out / ("public" + puppy["mainPhoto"])).read_bytes(),
        )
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
        initial = self.review()
        selected = self.select(initial, 2, 4)
        self.cli("approve", run, selected["code"])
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
            run / "choices.json",
            run / "review/youtube-drafts.json",
        ]:
            old = file.read_bytes()
            file.write_bytes(old + b"x")
            self.cli("prepare", run, ok=False)
            self.assertFalse((run / "prepared").exists())
            file.write_bytes(old)
        approval = read(run / "approval.json")
        approval["record"]["choices"]["order"]["hazel-dot"]["front"] = 1
        (run / "approval.json").write_text(json.dumps(approval))
        self.cli("prepare", run, ok=False)
        self.run_dir = run.parent / "other"
        other = self.select(self.review(), 2, 4)
        self.cli("approve", self.run_dir, selected["code"], ok=False)
        photo(self.raw / "IMG_14.jpg", "tan")
        self.cli("approve", self.run_dir, other["code"], ok=False)

    def test_ribbons_and_distractors(self):
        path = self.run_dir.parent / "test.png"
        for color in ("orange", "deeppink", "black", "green", "purple", "blue"):
            with self.subTest(color=color):
                photo(path, "tan", color)
                self.assertEqual(
                    imaging.collar(path), "pink" if color == "deeppink" else color
                )
                photo(path, color)
                self.assertIsNone(imaging.collar(path))
        photo(path, "gray", "cyan")
        self.assertEqual(imaging.collar(path), "ambiguous")
        image = Image.new("RGB", (120, 180), "gray")
        draw = ImageDraw.Draw(image)
        draw.rectangle((44, 20, 54, 122), fill="blue")
        draw.rectangle((63, 20, 73, 122), fill="orange")
        image.save(path)
        self.assertEqual(imaging.collar(path), "ambiguous")
        image.save(self.raw / "IMG_10.jpg")
        pending = self.grouping()
        self.assertEqual(
            [p["source"] for p in pending],
            ["one/IMG_10.jpg", "one/IMG_11.jpg", "one/IMG_12.jpg"],
        )

    def test_invalid_edits_and_foreign_origin(self):
        state = self.review()
        for bad in ([1, 1], [1, 3], [1], [True, 2], [1, 2, 3]):
            state["order"]["hazel-dot"]["photos"] = bad
            with self.assertRaises(HTTPError) as rejected:
                self.state(state)
            self.assertEqual(rejected.exception.code, 409)
        with self.assertRaises(HTTPError) as rejected:
            self.state(self.state(), "https://example.org")
        self.assertEqual(rejected.exception.code, 403)
        for path in (
            "choices.json",
            "source/batch.json",
            "source/one/IMG_3.jpg",
            "review/manifest.json",
            "../batch.json",
        ):
            with self.assertRaises(HTTPError):
                urlopen(self.url + path, timeout=5)
        self.assertEqual(self.state()["revision"], state["revision"])

    def test_reordering_and_reapproval(self):
        photo(self.raw / "IMG_13.jpg", "khaki")
        movie(self.raw / "IMG_14.mov", "blue")
        movie(self.raw / "IMG_15.mov", "red")
        run = self.run_dir
        state = self.select(self.review(), 2, 6)
        self.cli("approve", run, state["code"])
        self.cli("prepare", run)
        old_code = state["code"]
        choice = state["order"]["hazel-dot"]
        choice["photos"] = [2, 3, 1]
        new = self.state(state)
        self.assertFalse(new["approved"])
        self.assertFalse((run / "approval.json").exists())
        self.assertFalse((run / "prepared").exists())
        self.cli("prepare", run, ok=False)
        self.cli("approve", run, old_code, ok=False)
        with self.assertRaises(HTTPError):
            self.state(state)
        new["order"]["hazel-dot"]["photos"] = [2, 1, 3]
        restored = self.state(new)
        self.assertNotEqual(restored["code"], old_code)
        self.cli("approve", run, old_code, ok=False)
        self.cli("approve", run, restored["code"])
        restored["order"]["hazel-dot"]["videos"].reverse()
        changed = self.state(restored)
        self.cli("prepare", run, ok=False)
        self.cli("approve", run, changed["code"])
        changed["order"]["hazel-dot"].update(front=3, photos=[3, 2, 1])
        final = self.state(changed)
        self.cli("prepare", run, ok=False)
        self.cli("approve", run, final["code"])
        self.cli("prepare", run)
        clips = read(run / "prepared/01-youtube.json")["playlists"][0]["videos"]
        self.assertEqual(
            [v["source"] for v in clips], ["one/IMG_15.mov", "one/IMG_14.mov"]
        )
        cards = read(run / "prepared/03-cards.json")
        self.assertEqual(cards["requiredVideoKeys"], [c["key"] for c in clips])
        puppy = cards["litters"][0]["puppies"][0]
        self.assertEqual(puppy["pendingVideoKey"], clips[0]["key"])
        self.assertEqual(
            [x[-6:] for x in puppy["weeklyPhotos"][0]["photos"]],
            ["13.jpg", "12.jpg", "11.jpg"],
        )

    def test_browser(self):
        for child in self.raw.iterdir():
            child.unlink()
        photo(self.raw / "IMG_1.jpg", "tan", "deeppink")
        photo(self.raw / "IMG_2.jpg", "peru")
        photo(self.raw / "IMG_3.jpg", "khaki")
        photo(self.raw / "IMG_4.jpg", "sienna")
        movie(self.raw / "IMG_5.mov", "teal")
        movie(self.raw / "IMG_6.mov", "red")
        self.litter.update(
            collarIds="auto",
            puppies=[
                {"name": "Dot", "birthOrder": 1, "collarColor": "Pink", "coat": "red"}
            ],
        )
        self.review()
        subprocess.run(
            ["node", TOOL / "test_review.mjs", self.url], check=True, timeout=35
        )
        self.assertFalse((self.run_dir / "approval.json").exists())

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
