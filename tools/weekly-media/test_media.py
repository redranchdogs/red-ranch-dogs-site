"""Offline integration tests. All media, front choices and approvals here are fictional."""

import io
import json
import runpy
import shutil
import subprocess
import sys
import unittest
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import numpy as np
from PIL import Image, ImageCms, ImageDraw

import imaging
import workflow
from folders import INDEX, map_folders
from group import group, photos_only, validate
from plans import youtube
from server import byte_range
from session import Session
from workflow import encoded, initial_choices, inventory, prepare

TOOL = Path(__file__).resolve().parent
BROWSER_FLAGS = []


def local_request(request, timeout=15):
    try:
        return urlopen(request, timeout=timeout)
    except HTTPError as error:
        error.close()
        raise


def read(path):
    return json.loads(path.read_bytes())


def photo(file, color, ribbon=None):
    image = Image.new("RGB", (120, 180), color)
    if ribbon:
        ImageDraw.Draw(image).rectangle((54, 12, 66, 138), fill=ribbon)
    exif = Image.Exif()
    exif[270] = "Private"
    image.save(file, exif=exif)


def movie(path, color, codec="mpeg4"):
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
            codec,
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

    def serve(self, *args):
        server = subprocess.Popen(args, stdout=subprocess.PIPE, text=True)
        self.addCleanup(server.stdout.close)
        self.addCleanup(server.wait, 5)
        self.addCleanup(server.terminate)
        self.url = server.stdout.readline().strip()
        self.assertTrue(self.url.startswith("http://127.0.0.1:"))

    def review(self):
        self.config.write_text(json.dumps(self.data))
        self.cli("review", self.root, self.run_dir)
        html = (self.run_dir / "contact.html").read_text()
        self.assertNotIn('type="radio" checked', html)
        self.serve(sys.executable, TOOL, "serve", self.run_dir)
        return self.state()

    def state(self, update=None, origin=None, path="state"):
        request = Request(
            self.url + path,
            data=json.dumps(update).encode() if update is not None else None,
            headers={
                "Content-Type": "application/json",
                "Origin": origin or self.url.rstrip("/"),
            },
        )
        with local_request(request, timeout=15) as response:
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
        pending = self.grouping()
        self.assertEqual([i["source"] for i in pending], ["one/IMG_3.mov"])
        self.assertEqual(pending[0]["clipFolder"], "one")
        self.assertTrue(
            all(not p["videos"] and p["photos"] for p in self.litter["puppies"])
        )

    @unittest.skipUnless(Path("/usr/bin/sips").exists(), "macOS HEIF support")
    def test_rotated_iphone_copies_and_private_reference(self):
        # Make a landscape file whose orientation tag turns the ID upright.
        for stem, ext in (("IMG_10", ".HEIC"), ("IMG_11", ".heif")):
            original = self.raw / (stem + ".jpg")
            native = self.raw / (stem + ".heic")
            with Image.open(original) as photo:
                landscape = photo.transpose(Image.Transpose.ROTATE_90)
                exif = photo.getexif()
                exif[274] = 6
            landscape.save(original, quality=98, exif=exif)
            subprocess.run(
                [
                    "/usr/bin/sips",
                    "-s",
                    "format",
                    "heic",
                    str(original),
                    "--out",
                    str(native),
                ],
                capture_output=True,
                check=True,
            )
            original.unlink()
            native.rename(self.raw / (stem + ext))
        self.litter["collarIds"] = "auto"
        before = inventory(self.raw)
        initial = self.review()
        run = self.run_dir
        manifest = read(run / "review/manifest.json")
        first = manifest["litters"][0]["puppies"][0]
        self.assertEqual(first["marker"], "one/IMG_10.HEIC")
        self.assertEqual(first["photos"][0]["source"], "one/IMG_11.heif")
        self.assertEqual(list(manifest["references"]), [first["marker"]])
        with local_request(self.url + "source/" + first["marker"]) as response:
            self.assertEqual(response.getheader("Content-Type"), "image/jpeg")
            with Image.open(io.BytesIO(response.read())) as image:
                self.assertEqual(image.size, (120, 180))
                self.assertFalse(image.getexif())
        with self.assertRaises(HTTPError):
            local_request(self.url + "source/one/IMG_11.heif")
        selected = self.select(initial, 1, 3)
        ack = self.state(dict(selected, confirmed=True), path="approve")
        self.state(ack, path="prepare")
        self.assertEqual(inventory(self.raw), before)
        self.assertFalse(
            any(p.suffix.lower() in {".heic", ".heif", ".png"} for p in run.rglob("*"))
        )
        private = run / "review" / manifest["references"][first["marker"]]
        self.assertNotIn(
            private.read_bytes(),
            [p.read_bytes() for p in (run / "prepared").rglob("*.jpg")],
        )
        with Image.open(run / "review" / first["photos"][0]["edit"]) as image:
            self.assertEqual(image.size, (1120, 1400))
            self.assertFalse(image.getexif())

    def test_unreadable_iphone_photo_blocks_approval(self):
        (self.raw / "IMG_10.jpg").unlink()
        (self.raw / "IMG_10.HEIC").write_bytes(b"not a photo")
        self.litter["collarIds"] = "auto"
        self.config.write_text(json.dumps(self.data))
        before = inventory(self.root)
        self.assertEqual(
            self.cli("review", self.root, self.run_dir, ok=False).returncode, 2
        )
        session = Session(self.run_dir)
        self.assertIn(b"Try a JPEG copy", session.page)
        self.assertNotIn("/source/one/IMG_10.HEIC", session.files)
        with self.assertRaises(ValueError):
            session.request("/approve", {"confirmed": True})
        self.assertFalse((self.run_dir / "review/youtube-drafts.json").exists())
        self.assertEqual(inventory(self.root), before)

    def test_auto_discovery(self):
        self.litter["collarIds"] = "auto"
        self.assertEqual(self.grouping(), [])
        self.assertEqual(
            [p["marker"] for p in self.litter["puppies"]],
            ["one/IMG_10.jpg", "one/IMG_2.jpg"],
        )

    def held_manual_review(self):
        session = Session(self.run_dir, self.raw)
        form = dict(self.litter, date=self.data["date"])
        form["puppies"] = list(reversed(form["puppies"]))
        wrong = deepcopy(form)
        wrong["puppies"][0]["collarColor"] = "Pink"
        session.request("/start", wrong)
        self.assertTrue(session.issues)
        return session, form

    def test_correct_only_current_held_manual_roster(self):
        session, form = self.held_manual_review()
        old = inventory(self.run_dir)
        before = inventory(self.raw)
        page = session.request("/roster")
        self.assertIn(b"Pink", page)
        self.assertNotIn(b"IMG_10.jpg", page)
        for invalid in [form, dict(form, review="wrong")]:
            with self.assertRaises(ValueError):
                session.request("/start", invalid)
        change = dict(form, review=session.token)
        added = self.raw / "added.jpg"
        photo(added, "peachpuff")
        with self.assertRaises(ValueError):
            session.request("/start", change)
        added.unlink()
        self.assertTrue(session.request("/start", change)["started"])
        self.assertEqual(inventory(self.run_dir), old)
        self.assertEqual(inventory(self.raw), before)
        self.assertNotEqual(session.run, self.run_dir)
        state = session.request("/state")
        self.assertFalse(state["approved"] or state["prepared"])
        self.assertTrue(all(p["front"] is None for p in state["order"].values()))
        with self.assertRaises(ValueError):
            session.request("/roster")
        with self.assertRaises(ValueError):
            session.request("/start", dict(form, review=session.token))

    def test_correct_roster_in_browser(self):
        self.held_manual_review()
        before = inventory(self.run_dir)
        self.serve(sys.executable, TOOL, "serve", self.run_dir)
        subprocess.run(
            ["node", TOOL / "test_review.mjs", self.url, "correct", *BROWSER_FLAGS],
            check=True,
            timeout=90,
        )
        self.assertEqual(inventory(self.run_dir), before)
        self.assertFalse(self.state()["approved"])
        with self.assertRaises(HTTPError):
            local_request(self.url + "roster")

    def test_raw_folder_clip_decisions(self):
        movie(self.raw / "second-camera.mp4", "teal")
        movie(self.raw / "unknown.mov", "red")
        before = inventory(self.raw)
        session = Session(self.run_dir, self.raw)
        form = dict(self.litter, date=self.data["date"])
        form["puppies"] = list(reversed(form["puppies"]))
        session.request("/start", form)
        self.assertEqual(len(session.issues), 2)
        self.assertFalse((self.run_dir / "review/youtube-drafts.json").exists())
        matching = {"review": session.token, "decisions": ["hazel-dot", "-"]}
        for bad in ([], ["hazel-dot"], ["", "-"], ["other-litter", "-"]):
            with self.assertRaises(ValueError):
                session.request("/clips", dict(matching, decisions=bad))
        with self.assertRaises(ValueError):
            session.request("/clips", dict(matching, review="stale"))
        session.request("/clips", matching)
        self.assertNotEqual(session.run, self.run_dir)
        self.assertEqual(inventory(self.raw), before)
        self.assertFalse(session.issues)
        result = session.request("/state")
        self.assertFalse(result["approved"] or result["prepared"])
        self.assertTrue(all(p["front"] is None for p in result["order"].values()))
        self.assertEqual(len(result["order"]["hazel-dot"]["videos"]), 1)
        playlist = read(session.run / "review/youtube-drafts.json")["playlists"][0]
        self.assertEqual(
            [v["source"] for v in playlist["videos"]], ["second-camera.mp4"]
        )
        with self.assertRaises(ValueError):
            session.request("/clips", matching)

    def test_changed_or_invalid_unmatched_clip(self):
        clip = self.raw / "unknown.mp4"
        clip.write_bytes(b"broken")
        self.cli("review", self.root, self.run_dir, ok=False)
        session = Session(self.run_dir)
        match = {"review": session.token, "decisions": ["hazel-dot"]}
        clip.write_bytes(b"different")
        with self.assertRaises(ValueError):
            session.request("/clips", match)
        clip.write_bytes(b"broken")
        session.request("/clips", match)
        self.assertIn("Cannot preview movie", session.issues[0]["reason"])
        self.assertFalse((session.run / "review/youtube-drafts.json").exists())
        with self.assertRaises(ValueError):
            session.request("/approve", dict(match, confirmed=True))

    def test_clip_matching_in_browser(self):
        movie(self.raw / "Clip A.mov", "teal")
        movie(self.raw / "Clip B.mov", "orange")
        before = inventory(self.root)
        self.assertEqual(
            self.cli("review", self.root, self.run_dir, ok=False).returncode, 2
        )
        self.serve(sys.executable, TOOL, "serve", self.run_dir)
        with self.assertRaises(HTTPError) as err:
            self.state({}, "https://example.org", "clips")
        self.assertEqual(err.exception.code, 403)
        subprocess.run(
            ["node", TOOL / "test_review.mjs", self.url, "clips", *BROWSER_FLAGS],
            check=True,
            timeout=90,
        )
        after = self.state()
        self.assertEqual(inventory(self.root), before)
        self.assertEqual(len(after["order"]["hazel-zig"]["videos"]), 1)
        self.assertFalse(after["prepared"] or after["approved"])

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

    def folder_index(self):
        self.litter["litterSlug"] = "hazel-oak-december"
        return {
            "verifiedOn": "2026-12-29",
            "litterParents": {
                "current": "sample_current",
                "previous": "sample_previous",
            },
            "litters": {
                "hazel-oak-december": {
                    "id": "sample_root_id",
                    "parentId": "sample_previous",
                    "name": "Hazel + Oak",
                    "path": "Current Litters / Stale Name",
                    "weeks": {
                        "Week 4": {
                            "id": "sample_week_id",
                            "photosId": "sample_photos_id",
                            "videosId": "sample_videos_id",
                        }
                    },
                }
            },
        }

    def test_indexed_photos_follow_parent_id_and_stay_private(self):
        index = self.folder_index()
        path = self.root / INDEX
        path.write_bytes(encoded(index))
        state = self.select(self.review(), 1, 3)
        page = (self.run_dir / "contact.html").read_text()
        expected = "Website Hub / Weekly Media Drops / Previous Litters / Hazel + Oak / Week 4 / Photos"
        self.assertIn(expected, page)
        self.assertNotIn("sample_photos_id", page)
        self.assertNotIn("Stale Name", page)
        for route in ("source/" + INDEX, "review/manifest.json", "02-drive.json"):
            with self.assertRaises(HTTPError):
                local_request(self.url + route)
        self.cli("prepare", self.run_dir, ok=False)
        self.cli("approve", self.run_dir, state["code"])
        self.cli("prepare", self.run_dir)
        out = self.run_dir / "prepared"
        drive = read(out / "02-drive.json")
        self.assertEqual([row["birthOrder"] for row in drive], [1, 2])
        for row in drive:
            folder = row["photosFolder"]
            self.assertEqual(folder["path"], expected)
            self.assertEqual(folder["status"], "indexed")
            self.assertEqual(folder["photosId"], "sample_photos_id")
            self.assertEqual(folder["rootId"], "sample_root_id")
            self.assertEqual(folder["weekId"], "sample_week_id")
            self.assertEqual(folder["verifiedOn"], index["verifiedOn"])
            self.assertTrue(
                all((out / "drive" / name).is_file() for name in row["files"])
            )
        for name in ("01-youtube.json", "03-cards.json"):
            text = (out / name).read_text()
            for marker in (
                "sample_",
                "Weekly Media Drops",
                "folderHint",
                "driveRootId",
            ):
                self.assertNotIn(marker, text)
        before = inventory(out)
        path.write_bytes(encoded(dict(index, verifiedOn="2026-12-30")))
        self.cli("prepare", self.run_dir, ok=False)
        self.assertEqual(inventory(out), before)
        with self.assertRaises(HTTPError):
            self.state()

    def test_folder_index_never_guesses_or_reuses_a_destination(self):
        index = self.folder_index()
        path = self.root / INDEX
        root = index["litters"]["hazel-oak-december"]
        label = "Week 4"
        week = root["weeks"][label]

        def check(raw, *litters):
            path.write_bytes(raw)
            map_folders(self.root, {INDEX}, litters, workflow.load)
            return [row["photosFolder"] for row in litters]

        def unresolved(raw, *litters):
            for folder in check(raw, *litters):
                self.assertEqual(set(folder), {"status", "reason"})
                self.assertEqual(folder["status"], "review")

        for raw in (
            b"[]",
            b"invalid",
            b'{"litters": {}, "litters": {}}',
            b'{"litters": []}',
            b'{"verifiedOn":"invalid"}',
        ):
            unresolved(raw, self.litter)
        for row, key, value in (
            (root, "id", ""),
            (root, "id", "http://example.invalid/photos"),
            (root, "parentId", "other_parent_id"),
            (root, "name", "Hazel / Week 4"),
            (root, "name", ".."),
            (root, "weeks", {}),
            (root, "weeks", {label: []}),
            (week, "id", ""),
            (week, "photosId", "incomplete id"),
            (week, "photosId", week["videosId"]),
            (week, "photosId", root["id"]),
            (week, "photosId", root["parentId"]),
            (index, "parents", {"another": {"id": week["photosId"]}}),
        ):
            with self.subTest(key=key, value=value), patch.dict(row, {key: value}):
                unresolved(encoded(index), self.litter)
        raw = encoded(index)
        for key in ("", week["id"], week["photosId"], "unknown_root_id", True):
            unresolved(raw, dict(self.litter, driveRootId=key))
        unmatched = dict(self.litter, litterSlug="renamed")
        unresolved(raw, unmatched)
        renamed = dict(unmatched, driveRootId=root["id"])
        self.assertEqual(check(raw, renamed)[0]["photosId"], week["photosId"])
        unresolved(raw, self.litter, renamed)
        with patch.dict(root, {"parentId": "sample_current"}):
            self.assertIn(
                "/ Current Litters /", check(encoded(index), self.litter)[0]["path"]
            )

    def test_raw_drop_with_private_index_and_clip_correction(self):
        index = self.folder_index()
        (self.raw / INDEX).write_bytes(encoded(index))
        movie(self.raw / "Another.mov", "teal")
        form = dict(self.litter, date=self.data["date"])
        form["puppies"] = list(reversed(form["puppies"]))
        session = Session(self.run_dir, self.raw)
        self.assertIn(b"Website litter slug", session.page)
        self.assertTrue(session.request("/start", form)["started"])
        self.assertEqual(len(session.issues), 1)
        session.request("/clips", {"review": session.token, "decisions": ["hazel-zig"]})
        self.addCleanup(shutil.rmtree, session.run)
        self.assertFalse(session.issues)
        folder = session.batch["litters"][0]["photosFolder"]
        self.assertEqual(folder["photosId"], "sample_photos_id")
        self.assertFalse(session.request("/state")["approved"])

    def site_cards(self):
        site = self.root.parent / "site"
        site.mkdir()
        self.enterContext(patch("workflow.SITE_DATA", site))
        litter = {
            "slug": "hazel-oak-december",
            "mamaSlug": "hazel",
            "studSlug": "oak",
            "puppySlugs": ["hazel-zig", "hazel-dot"],
        }
        base = "/images/puppies/2026-12-30-week-4/hazel-oak/"
        first = base + "hazel-dot-week-4-img-11.jpg"
        dot = {
            "slug": "hazel-dot",
            "litterSlug": litter["slug"],
            "mainPhoto": base + "hazel-dot-week-4-img-12.jpg",
            "image": first,
            "photos": [first],
            "weeklyPhotos": [{"week": "Week 4", "photos": [first]}],
        }
        zig = {
            "slug": "hazel-zig",
            "litterSlug": litter["slug"],
            "image": base + "hazel-zig-week-4-img-3.jpg",
        }
        (site / "litters.json").write_bytes(encoded([litter]))
        (site / "puppies.json").write_bytes(encoded([zig, dot]))
        return site, litter, dot, zig

    def test_card_fronts_are_editable_defaults_only_on_creation(self):
        site, _, dot, zig = self.site_cards()
        photo(self.raw / "IMG_13.jpg", "khaki")
        movie(self.raw / "IMG_14.mp4", "red")
        movie(self.raw / "IMG_15.mov", "blue")
        self.assertEqual(workflow.review(self.root, self.run_dir), 0)
        session = Session(self.run_dir)
        state = session.request("/state")
        self.assertEqual(
            state["order"],
            {
                "hazel-dot": {"front": 2, "photos": [2, 1, 3], "videos": [4, 5]},
                "hazel-zig": {"front": 6, "photos": [6], "videos": []},
            },
        )
        self.assertFalse(state["approved"] or state["prepared"])
        self.cli("prepare", self.run_dir, ok=False)
        state["order"]["hazel-dot"].update(front=3, photos=[3, 2, 1], videos=[5, 4])
        saved = session.request("/state", state)
        dot["mainPhoto"] = dot["image"]
        (site / "puppies.json").write_bytes(encoded([dot, zig]))
        self.assertEqual(Session(self.run_dir).request("/state"), saved)

    def test_partial_prefill_in_browser(self):
        site, _, dot, _ = self.site_cards()
        (site / "puppies.json").write_bytes(encoded([dot]))
        self.assertEqual(workflow.review(self.root, self.run_dir), 0)
        self.serve(sys.executable, TOOL, "serve", self.run_dir)
        subprocess.run(
            ["node", TOOL / "test_review.mjs", self.url, "prefill", *BROWSER_FLAGS],
            check=True,
            timeout=90,
        )
        state = self.state()
        self.assertEqual(state["order"]["hazel-dot"]["front"], 1)
        self.assertFalse(state["approved"] or state["prepared"])

    def test_unmatched_cards_stay_manual(self):
        site, litter, dot, zig = self.site_cards()
        self.assertEqual(workflow.review(self.root, self.run_dir), 0)
        batch = read(self.run_dir / "review/manifest.json")
        main = dot["mainPhoto"]
        for change in (
            {"mainPhoto": "", "image": ""},
            {"mainPhoto": main.replace("12-30", "12-23")},
            {"mainPhoto": main.replace("week-4", "week-3")},
            {"mainPhoto": main.replace("hazel-dot", "hazel-zig")},
            {"mainPhoto": main.replace("img-12", "img-3")},
            {"mainPhoto": main.replace("img-12", "photo-2")},
            {"visibility": " Hidden "},
            {"litterSlug": "other"},
        ):
            with self.subTest(change=change):
                (site / "puppies.json").write_bytes(encoded([dict(dot, **change), zig]))
                order = initial_choices(batch)["order"]
                self.assertEqual(order["hazel-dot"]["photos"], [1, 2])
                self.assertIsNone(order["hazel-dot"]["front"])
                self.assertEqual(order["hazel-zig"]["front"], 3)
        (site / "puppies.json").write_bytes(encoded([dot, dot]))
        self.assertIsNone(initial_choices(batch)["order"]["hazel-dot"]["front"])
        (site / "puppies.json").write_bytes(encoded([dot]))
        litters = site / "litters.json"
        for change in (
            {"visibility": "private"},
            {"status": "Planned Litter"},
            {"studSlug": "other"},
            {"puppySlugs": ["hazel-zig"]},
        ):
            with self.subTest(change=change):
                litters.write_bytes(encoded([dict(litter, **change)]))
                self.assertIsNone(initial_choices(batch)["order"]["hazel-dot"]["front"])
        litters.write_bytes(b"invalid")
        self.assertIsNone(initial_choices(batch)["order"]["hazel-dot"]["front"])
        litters.unlink()
        self.assertIsNone(initial_choices(batch)["order"]["hazel-dot"]["front"])

    def test_ambiguous_camera_number_leaves_only_that_front_blank(self):
        self.site_cards()
        photo(self.raw / "IMG-12.png", "khaki")
        self.litter["captureOrder"] = [
            "IMG_2.jpg",
            "IMG_3.jpg",
            "IMG_10.jpg",
            "IMG_11.jpg",
            "IMG_12.jpg",
            "IMG-12.png",
        ]
        self.config.write_bytes(encoded(self.data))
        self.assertEqual(workflow.review(self.root, self.run_dir), 0)
        order = read(self.run_dir / "choices.json")["order"]
        self.assertIsNone(order["hazel-dot"]["front"])
        self.assertEqual(order["hazel-dot"]["photos"], [1, 2, 3])
        self.assertEqual(order["hazel-zig"]["front"], 4)
        # A confirmed order can disambiguate two cameras with the same
        # counter. Both edits must survive the approved handoff.
        session = Session(self.run_dir)
        state = session.request("/state")
        state["order"]["hazel-dot"].update(front=3, photos=[3, 2, 1])
        selected = session.request("/state", state)
        approved = session.request("/approve", dict(selected, confirmed=True))
        session.request("/prepare", approved)
        out = self.run_dir / "prepared"
        card = read(out / "03-cards.json")["litters"][0]["puppies"][0]
        urls = card["weeklyPhotos"][0]["photos"]
        self.assertEqual(card["mainPhoto"], urls[0])
        self.assertEqual(len(set(urls)), 3)
        self.assertTrue(urls[-1].endswith("img-11.jpg"))
        for url, number in zip(urls, [3, 2, 1], strict=True):
            self.assertEqual(
                (out / "public" / url.lstrip("/")).read_bytes(),
                (self.run_dir / f"review/photo-{number}.jpg").read_bytes(),
            )
        self.assertEqual(len(list((out / "drive").rglob("*.jpg"))), 4)
        self.assertTrue(session.request("/state")["prepared"])

    def test_site_front_cannot_select_a_marker_or_held_photo(self):
        site, _, dot, zig = self.site_cards()
        photo(self.raw / "IMG_13.jpg", "gray", "blue")
        photo(self.raw / "IMG_14.jpg", "khaki")
        dot["mainPhoto"] = dot["mainPhoto"].replace("img-12", "img-14")
        zig["image"] = zig["image"].replace("img-3", "img-2")
        (site / "puppies.json").write_bytes(encoded([dot, zig]))
        self.assertEqual(workflow.review(self.root, self.run_dir), 2)
        held = read(self.run_dir / "review/needs-a-person.json")
        self.assertIn("one/IMG_14.jpg", [issue["source"] for issue in held])
        order = read(self.run_dir / "choices.json")["order"]
        self.assertTrue(all(choice["front"] is None for choice in order.values()))
        self.assertFalse((self.run_dir / "approval.json").exists())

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
                "week": 2,
                "puppies": [{**self.litter["puppies"][1], "coat": "cream"}],
                "collarIds": {"IMG_1.jpg": "auto"},
            }
        )
        self.data["litters"].reverse()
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
        plan = read(out / "01-youtube.json")
        plans = plan["playlists"]
        self.assertEqual(len(plans), 1)
        self.assertIn("Mini Goldendoodle", plans[0]["description"])
        self.assertEqual(plan["status"], "dry-run")
        self.assertIs(plan["uploadEnabled"], False)
        self.assertTrue(read(out / "03-cards.json")["requiresPublishApproval"])
        self.assertEqual(read(out / "03-cards.json")["status"], "blocked")
        a, b = plans[0]["videos"]
        self.assertIn("Dot", a["title"])
        self.assertIn("Zig", b["title"])
        self.assertIn("Mini Goldendoodle", a["description"])
        self.assertEqual([a["birthOrder"], b["birthOrder"]], [1, 2])
        for clip in (a, b):
            self.assertTrue(clip["localFile"].startswith("private-clips/"))
            self.assertEqual(
                (out / clip["localFile"]).read_bytes(),
                (self.root / clip["source"]).read_bytes(),
            )
        self.assertFalse(list((out / "public").rglob("*.mov")))
        first_copy = read(out / "02-drive.json")[0]
        self.assertEqual(
            first_copy["localFolder"], "Hazel 2 + Oak/Week 4/Photos/Edited - Dot"
        )
        self.assertEqual(first_copy["photosFolder"]["status"], "review")
        self.assertNotIn("path", first_copy["photosFolder"])
        self.assertNotIn("Current Litters", (out / "02-drive.json").read_text())
        cards = read(out / "03-cards.json")["litters"]
        self.assertEqual(
            [l["litter"] for l in cards], ["Hazel 2 + Oak", "Fern 2 + Oak"]
        )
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

    def test_read_only_verification_uses_approved_inputs(self):
        movie(self.raw / "IMG_13.mov", "teal")
        selected = self.select(self.review(), 1, 4)
        run = self.run_dir
        self.cli("approve", run, selected["code"])
        with self.assertRaises(ValueError):
            prepare(run, verify_only=True)
        out = run / "prepared"
        self.assertFalse(out.exists())
        prepare(run)
        before = inventory(out)
        session = Session(run)
        opened = []
        session.reveal = opened.append
        with (
            patch("workflow.copyfile", side_effect=AssertionError("copied twice")),
            patch(
                "workflow.TemporaryDirectory", side_effect=AssertionError("restaged")
            ),
        ):
            prepare(run)
            ready = session.request("/state")
            session.request("/prepare", ready)
            session.request("/reveal", ready)
        self.assertEqual(opened, [out])
        self.assertEqual(inventory(out), before)
        # Changing the local copy and its receipt together cannot validate it.
        clip = next(out.rglob("*.mov"))
        clip.write_bytes(b"changed clip")
        receipt = read(out / "receipt.json")
        files = inventory(out)
        files.pop("receipt.json")
        receipt["files"] = files
        (out / "receipt.json").write_bytes(encoded(receipt))
        with self.assertRaises(ValueError):
            session.request("/state")
        with self.assertRaises(ValueError):
            session.request("/reveal", ready)
        self.assertEqual(opened, [out])
        self.cli("prepare", run, ok=False)
        self.assertEqual(clip.read_bytes(), b"changed clip")

    def test_incomplete_media_copy_never_becomes_prepared(self):
        movie(self.raw / "IMG_13.mov", "teal")
        selected = self.select(self.review(), 1, 4)
        run = self.run_dir
        self.cli("approve", run, selected["code"])
        before = inventory(run)

        def interrupted(source, target):
            if source.suffix == ".mov":
                target.write_bytes(b"incomplete")
            else:
                shutil.copyfile(source, target)

        with (
            patch("workflow.copyfile", interrupted),
            self.assertRaisesRegex(ValueError, "Incomplete media copy"),
        ):
            prepare(run)
        self.assertFalse((run / "prepared").exists())
        self.assertEqual(inventory(run), before)
        prepare(run)
        self.assertTrue((run / "prepared/receipt.json").is_file())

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
                local_request(self.url + path, timeout=15)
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
        state = self.state()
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
        restored = self.state()
        restored["order"]["hazel-dot"]["videos"].reverse()
        changed = self.state(restored)
        self.cli("prepare", run, ok=False)
        self.cli("approve", run, changed["code"])
        changed = self.state()
        changed["order"]["hazel-dot"].update(front=3, photos=[3, 2, 1])
        final = self.state(changed)
        self.cli("prepare", run, ok=False)
        self.cli("approve", run, final["code"])
        self.cli("prepare", run)
        clips = read(run / "prepared/01-youtube.json")["playlists"][0]["videos"]
        self.assertEqual(
            final["playlists"][0]["videos"],
            [{k: v for k, v in c.items() if k != "localFile"} for c in clips],
        )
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
        movie(
            self.raw / "IMG_5.mp4", "teal", "libx264" if BROWSER_FLAGS else "libvpx-vp9"
        )
        movie(self.raw / "IMG_6.mov", "red")
        self.litter.update(
            collarIds="auto",
            puppies=[
                {"name": "Dot", "birthOrder": 1, "collarColor": "Pink", "coat": "red"}
            ],
        )
        self.review()
        subprocess.run(
            ["node", TOOL / "test_review.mjs", self.url, *BROWSER_FLAGS],
            check=True,
            timeout=90,
        )
        self.assertTrue((self.run_dir / "prepared/receipt.json").is_file())

    def test_show_verified_files_in_finder(self):
        state = self.review()
        session = Session(self.run_dir)
        opened = []
        session.reveal = opened.append
        self.assertFalse(session.request("/state")["canReveal"])
        with self.assertRaises(ValueError):
            session.request("/reveal", state)
        selected = self.select(state, 1, 3)
        signed = self.state(dict(selected, confirmed=True), path="approve")
        with self.assertRaises(ValueError):
            session.request("/reveal", signed)
        prepared = self.state(signed, path="prepare")
        self.assertFalse(prepared["canReveal"])  # CLI never invokes Finder
        with self.assertRaises(HTTPError):
            self.state(prepared, path="reveal")
        with self.assertRaises(ValueError):
            session.request("/reveal", signed)
        self.assertEqual(opened, [])
        result = session.request("/reveal", dict(prepared, folder="other"))
        self.assertTrue(result["canReveal"])
        self.assertEqual(opened, [self.run_dir / "prepared"])
        (opened[0] / "01-youtube.json").write_text("changed")
        with self.assertRaises(ValueError):
            session.request("/reveal", result)
        self.assertEqual(len(opened), 1)
        launcher = runpy.run_path(str(TOOL / "__main__.py"))
        with patch("subprocess.run") as finder:
            finder.return_value.returncode = 0
            launcher["show_in_finder"](opened[0])
            finder.assert_called_once_with(
                ["/usr/bin/open", str(opened[0])], capture_output=True, check=False
            )
            finder.return_value.returncode = 1
            with self.assertRaises(ValueError):
                launcher["show_in_finder"](opened[0])

    def test_finder_launch_and_resume(self):
        launcher = runpy.run_path(str(TOOL / "__main__.py"))
        with patch("subprocess.run") as picker:
            picker.return_value.returncode = 0
            picker.return_value.stdout = "\n"
            self.assertIsNone(launcher["choose_folder"]())
            self.assertEqual(launcher["launch"](None, False), 0)
            picker.return_value.stdout = "/local/Week 2's photos/\n"
            self.assertEqual(
                launcher["choose_folder"](), Path("/local/Week 2's photos")
            )
            picker.return_value.returncode = 1
            with self.assertRaisesRegex(ValueError, "picker"):
                launcher["choose_folder"]()
        before = inventory(self.raw)
        self.serve(TOOL / "Review weekly media.command", "--no-open", self.raw)
        form = dict(self.litter, date=self.data["date"])
        form["puppies"] = list(reversed(form["puppies"]))
        with self.assertRaises(HTTPError):
            self.state(form, "https://example.org", "start")
        bad = dict(form, puppies=[form["puppies"][0]] * 2)
        self.assertIn("Duplicate", self.state(bad, path="start")["error"])
        self.assertTrue(self.state(form, path="start")["started"])
        run = self.auto_run()
        self.assertEqual(run.stat().st_mode & 0o077, 0)
        self.assertEqual(inventory(self.raw), before)
        self.assertFalse((self.raw / "batch.json").exists())
        with self.assertRaises(HTTPError):
            self.state(form, path="start")
        self.run_dir = run
        selected = self.select(self.state(), 2, 3)
        self.serve(sys.executable, TOOL, "open", "--no-open", run)
        self.assertEqual(self.state(), selected)

    def auto_run(self):
        run = Path(self.state()["folder"])
        self.assertEqual(run.parent, TOOL.parents[1] / "outputs/weekly-media")
        self.addCleanup(shutil.rmtree, run)
        return run

    def test_setup_in_browser(self):
        for indexed in (False, True):
            with self.subTest(indexed=indexed):
                if indexed:
                    (self.raw / INDEX).write_bytes(encoded(self.folder_index()))
                self.serve(sys.executable, TOOL, "open", "--no-open", self.raw)
                flags = ["indexed"] if indexed else []
                subprocess.run(
                    [
                        "node",
                        TOOL / "test_review.mjs",
                        self.url,
                        "setup",
                        *flags,
                        *BROWSER_FLAGS,
                    ],
                    check=True,
                    timeout=90,
                )
                self.auto_run()
                self.assertFalse(self.state()["approved"])

    def test_confirmation_and_stale_tabs(self):
        initial = self.review()
        for action in ("approve", "prepare"):
            with self.assertRaises(HTTPError):
                self.state(dict(initial, confirmed=True), path=action)
        stale = self.select(initial, 1, 3)
        for request in (
            stale,
            dict(stale, confirmed=False),
            dict(stale, confirmed=1),
            dict(stale, confirmed=True, review="wrong"),
        ):
            with self.assertRaises(HTTPError):
                self.state(request, path="approve")
        changed = deepcopy(stale)
        changed["order"]["hazel-dot"].update(photos=[2, 1], front=2)
        current = self.state(changed)
        with self.assertRaises(HTTPError):
            self.state(dict(stale, confirmed=True), path="approve")
        self.assertFalse((self.run_dir / "approval.json").exists())
        ack = self.state(dict(current, confirmed=True), path="approve")
        self.assertTrue(ack["approved"])
        self.assertFalse(ack["prepared"])
        with self.assertRaises(HTTPError):
            self.state(ack, "https://example.org", "prepare")
        done = self.state(ack, path="prepare")
        self.assertTrue(done["prepared"])
        self.assertTrue(self.state(done, path="prepare")["prepared"])
        done["order"]["hazel-dot"].update(photos=[1, 2], front=1)
        retired = self.state(done)
        self.assertFalse(retired["approved"] or retired["prepared"])
        with self.assertRaises(HTTPError):
            self.state(ack, path="prepare")

    def test_same_week_litters_need_dates(self):
        other = deepcopy(self.litter)
        other.update(dam="Fern", folder="other")
        self.data["litters"].append(other)
        with self.assertRaisesRegex(ValueError, "birthDate"):
            validate(self.data)
        self.litter["birthDate"] = "2026-12-02"
        other["birthDate"] = "2026-11-30"
        validate(self.data)
        self.assertEqual([l["dam"] for l in self.data["litters"]], ["Fern", "Hazel"])

    def test_photo_only_date_boundaries_and_planner_guard(self):
        movie(self.raw / "IMG_13.mp4", "red")
        self.litter["dam"] = "MaBel"
        self.assertEqual(self.grouping(), [])
        self.data["inputs"] = inventory(self.root)
        # Exercise the plan guard even with a clip already assigned.
        self.litter["puppies"][0]["videos"] = [{"id": 1, "source": "one/IMG_13.mp4"}]
        for p in self.litter["puppies"]:
            p["photos"] = []
        order = initial_choices(self.data)["order"]
        for day, stop in [
            ("2026-12-27", False),
            ("2026-12-28", True),
            ("2026-12-31", True),
            ("2027-01-03", True),
            ("2027-01-04", False),
        ]:
            self.data["date"] = day
            self.assertIs(photos_only(self.data, self.litter), stop)
            self.assertEqual(len(youtube(self.data, order)["playlists"]), int(not stop))

    def test_no_mabel_videos_in_any_plan(self):
        movie(self.raw / "IMG_4.mov", "red")
        second = self.root / "two"
        second.mkdir()
        photo(second / "IMG_1.jpg", "khaki", "blue")
        # Keep the second puppy's portrait distinct from the first litter.
        photo(second / "IMG_2.jpg", "peachpuff")
        movie(second / "IMG_3.mov", "blue")
        (second / "assigned.M4V").write_bytes(b"unused")
        self.data["litters"].insert(
            0,
            {
                **self.litter,
                "dam": "Mabel",
                "folder": "two",
                "week": 2,
                "puppies": [self.litter["puppies"][1]],
                "collarIds": "auto",
                "captureOrder": ["IMG_1.jpg", "IMG_2.jpg", "IMG_3.mov"],
                "videoColors": {"assigned.M4V": "Blue"},
            },
        )
        before = inventory(second)
        state = self.review()
        manifest = read(self.run_dir / "review/manifest.json")
        self.assertEqual(manifest["litters"][1]["omittedClips"], 2)
        self.assertFalse(state["order"]["mabel-dot"]["videos"])
        self.assertNotIn("mabel", json.dumps(state["playlists"]).lower())
        self.assertIn(
            "Photos only for Mabel", (self.run_dir / "contact.html").read_text()
        )
        selected = self.select(state, 1, 3, 5)
        ack = self.state(dict(selected, confirmed=True), path="approve")
        self.state(ack, path="prepare")
        out = self.run_dir / "prepared"
        for path in [
            self.run_dir / "review/youtube-drafts.json",
            out / "01-youtube.json",
        ]:
            plan = read(path)
            self.assertNotIn("mabel", path.read_text().lower())
            self.assertEqual(len(plan["playlists"]), 1)
            self.assertEqual(
                plan["playlists"][0]["videos"][0]["source"], "one/IMG_4.mov"
            )
        cards = read(out / "03-cards.json")
        self.assertEqual(cards["requiredVideoKeys"], ["hazel-zig-week-4-1"])
        self.assertIsNone(cards["litters"][1]["puppies"][0]["pendingVideoKey"])
        self.assertEqual(len(list(out.rglob("*.mov"))), 1)
        self.assertFalse(list(out.rglob("*.m4v")))
        self.assertEqual(inventory(second), before)

    def test_movie_byte_ranges(self):
        path = self.raw / "IMG_13.mov"
        movie(path, "red")
        self.review()
        body = path.read_bytes()
        for value, expected in [
            ("bytes=0-1", body[:2]),
            ("bytes=5-", body[5:]),
            ("bytes=-5", body[-5:]),
            ("bytes=3-99999", body[3:]),
        ]:
            with local_request(
                Request(self.url + "source/one/IMG_13.mov", headers={"Range": value}),
                timeout=15,
            ) as response:
                self.assertEqual(response.status, 206)
                self.assertEqual(response.headers["Accept-Ranges"], "bytes")
                self.assertEqual(response.read(), expected)
        for bad in [
            "bytes=1-0",
            "bytes=-0",
            "bytes=2-3,5-6",
            "bytes=99999-",
            "bytes=-",
        ]:
            with self.assertRaises(ValueError):
                byte_range(bad, len(body))
            with self.assertRaises(HTTPError) as err:
                local_request(
                    Request(self.url + "source/one/IMG_13.mov", headers={"Range": bad}),
                    timeout=15,
                )
            self.assertEqual(err.exception.code, 416)

    def test_approval_and_preparation_make_other_tabs_stale(self):
        first = self.select(self.review(), 1, 3)
        approved = self.state(dict(first, confirmed=True), path="approve")
        self.assertRegex(
            read(self.run_dir / "approval.json")["record"]["approvedAt"], r"-0[56]:00$"
        )
        first["order"]["hazel-dot"].update(photos=[2, 1], front=2)
        with self.assertRaises(HTTPError):
            self.state(first)
        done = self.state(approved, path="prepare")
        approved["order"] = first["order"]
        with self.assertRaises(HTTPError):
            self.state(approved)
        self.assertEqual(self.state(), done)

    def test_no_partial_archive_on_conflict(self):
        first = self.select(self.review(), 1, 3)
        approved = self.state(dict(first, confirmed=True), path="approve")
        done = self.state(approved, path="prepare")
        archive = self.run_dir / "superseded" / done["revision"]
        (archive / "prepared").mkdir(parents=True)
        before = inventory(self.run_dir)
        done["order"]["hazel-dot"].update(photos=[2, 1], front=2)
        with self.assertRaises(HTTPError):
            self.state(done)
        self.assertEqual(inventory(self.run_dir), before)
        self.assertTrue(self.state()["prepared"])

    def test_changed_media_stops_open_review(self):
        page = self.review()
        for path in (
            self.raw / "IMG_11.jpg",
            self.run_dir / "review/id-1.jpg",
            self.run_dir / "review/photo-2.jpg",
        ):
            original = path.read_bytes()
            path.write_bytes(original + b"x")
            with self.assertRaises(HTTPError):
                self.state()
            with self.assertRaises(HTTPError):
                self.state(page)
            path.write_bytes(original)
            self.assertEqual(self.state(), page)

    def test_held_review_blocks_all_local_actions(self):
        photo(self.raw / "IMG_10.jpg", "gray")
        result = self.cli("review", self.root, self.run_dir, ok=False)
        self.assertEqual(result.returncode, 2)
        self.serve(sys.executable, TOOL, "serve", self.run_dir)
        with local_request(self.url, timeout=15) as page:
            self.assertIn(b"<h2>Unsure</h2>", page.read())
        with self.assertRaises(HTTPError):
            local_request(self.url + "roster")
        for path in ("state", "approve", "prepare", "reveal", "start"):
            with self.assertRaises(HTTPError) as err:
                self.state({"confirmed": True}, path=path)
            self.assertEqual(err.exception.code, 409)
        self.assertFalse((self.run_dir / "approval.json").exists())
        self.assertFalse((self.run_dir / "prepared").exists())

    def test_playlists_for_two_litters(self):
        movie(self.raw / "IMG_4.mp4", "red")
        second = self.root / "two"
        second.mkdir()
        photo(second / "IMG_1.jpg", "khaki", "blue")
        photo(second / "IMG_2.jpg", "peachpuff")
        movie(second / "IMG_3.mov", "blue")
        self.data["litters"].insert(
            0,
            {
                **self.litter,
                "dam": "Fern",
                "folder": "two",
                "week": 1,
                "puppies": [self.litter["puppies"][1]],
                "collarIds": "auto",
                "breed": "Mini Bernedoodle",
            },
        )
        self.review()
        plan = read(self.run_dir / "review/youtube-drafts.json")
        self.assertEqual(
            [p["title"] for p in plan["playlists"]],
            ["Hazel 2 + Oak | Week 4", "Fern 2 + Oak | Week 1"],
        )
        for item, breed in zip(
            plan["playlists"], ["Mini Goldendoodle", "Mini Bernedoodle"], strict=True
        ):
            self.assertIn(breed, item["description"])
            self.assertNotIn("1 weeks", item["description"])
            self.assertIn(breed, item["videos"][0]["description"])

    def test_archive_restored_on_interrupted_save(self):
        first = self.select(self.review(), 1, 3)
        approved = self.state(dict(first, confirmed=True), path="approve")
        self.state(approved, path="prepare")
        before = inventory(self.run_dir)
        session = Session(self.run_dir)
        update = session.request("/state")
        update["order"]["hazel-dot"].update(photos=[2, 1], front=2)
        with (
            patch.object(Path, "replace", side_effect=OSError("disk error")),
            self.assertRaises(OSError),
        ):
            session.request("/state", update)
        self.assertEqual(inventory(self.run_dir), before)
        self.assertTrue(session.request("/state")["prepared"])

    def test_other_coats_do_not_get_red_or_cream_treatment(self):
        path = self.run_dir.parent / "other.jpg"
        src = self.raw / "IMG_3.jpg"
        with (
            patch.object(imaging, "grade_red") as red,
            patch.object(imaging.cream, "grade") as cream,
        ):
            imaging.edit(src, path, "other", {})
            red.assert_not_called()
            cream.assert_not_called()
        with Image.open(src) as original, Image.open(path) as copy:
            self.assertEqual(copy.size, (1120, 1400))
            self.assertFalse(copy.getexif())
            np.testing.assert_allclose(
                copy.getpixel((50, 50)), original.getpixel((50, 50)), atol=2
            )
        self.litter["puppies"][0]["coat"] = "other"
        self.assertEqual(self.grouping(), [])

    def test_private_path_and_bad_input_stay_out_of_log(self):
        nonexistent = self.root.parent / "private-fixture-name"
        result = self.cli("serve", nonexistent, ok=False)
        self.assertNotIn(nonexistent.name, result.stderr)
        result = self.cli("review", self.root, TOOL / "public", ok=False)
        self.assertFalse((TOOL / "public").exists())
        self.data["date"] = "private-fixture-date"
        self.config.write_text(json.dumps(self.data))
        result = self.cli("review", self.root, self.run_dir, ok=False)
        self.assertNotIn(self.data["date"], result.stderr)
        self.assertFalse(self.run_dir.exists())

    def test_private_finder_reviews_live_outside_the_site(self):
        launcher = runpy.run_path(str(TOOL / "__main__.py"))
        home = Path.home()
        self.assertEqual(
            launcher["review_directory"](home / "Local copies/Week 4"),
            home / "Red Ranch Weekly Media/Reviews",
        )
        self.assertFalse(
            launcher["review_directory"](home).is_relative_to(TOOL.parents[1])
        )
        for path in (
            home / "Library/CloudStorage/Example/Week 4",
            home / "Library/Mobile Documents/Example/Week 4",
            home / "Public/Week 4",
            Path("/Users/Shared/Week 4"),
            TOOL.parents[1] / "public/Week 4",
        ):
            with self.assertRaisesRegex(ValueError, "private"):
                launcher["private_path"](path)

    def test_built_site_check_rejects_private_paths_and_text_without_logging_them(self):
        site = self.root.parent / "dist"
        site.mkdir()
        for name in ("index.html", "second.html", "sitemap.xml"):
            (site / name).write_text("Public page")

        def inspect():
            return subprocess.run(
                ["node", TOOL / "check_public_build.mjs"],
                check=False,
                cwd=site.parent,
                capture_output=True,
                text=True,
            )

        def hints(name):
            return json.dumps(
                [
                    {
                        "photoFolderHint": f"Website Hub / Weekly Media Drops / {group} Litters / {name}"
                    }
                    for group in ("Current", "Previous")
                ],
                separators=(",", ":"),
            )

        (site / "public.js").write_text(hints("Example"))
        self.assertEqual(inspect().returncode, 0)
        for name, content in (
            ("leak.js", hints("choices.json")),
            ("private.js", '"folder":"Red Ranch Weekly Media/Reviews"'),
            ("choices.json", "{}"),
            ("private-clips/fictional.mov", ""),
            ("bundle.js", "/tools/weekly-media/contact.html"),
            ("page.html", "Approve selections"),
            ("map.xml", "review/manifest.json"),
            ("config.json", "drive-folder-index.json"),
        ):
            file = site / name
            file.parent.mkdir(exist_ok=True)
            file.write_text(content)
            result = inspect()
            self.assertNotEqual(result.returncode, 0)
            self.assertNotIn("fictional.mov", result.stderr)
            file.unlink()
            if file.parent != site:
                file.parent.rmdir()
        self.assertEqual(inspect().returncode, 0)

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
    if "--webkit" in sys.argv:
        sys.argv.remove("--webkit")
        BROWSER_FLAGS.append("--webkit")
    unittest.main()
