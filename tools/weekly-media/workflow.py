"""Review, approval and preparation shared by the Mac launcher and CLI."""

import fcntl
import json
import os
import uuid
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from datetime import datetime
from hashlib import file_digest, sha256
from pathlib import Path
from shutil import copyfile
from tempfile import TemporaryDirectory
from zoneinfo import ZoneInfo

from folders import map_folders
from group import group, require, slug
from page import contact
from plans import camera_stem, handoff, photo_url, youtube

HERE = Path(__file__).resolve().parent
SITE_DATA = HERE.parents[1] / "src/data"


def encoded(data):
    return (json.dumps(data, indent=2, allow_nan=False, sort_keys=True) + "\n").encode()


def digest(data):
    return sha256(encoded(data)).hexdigest()


def save(file, data):
    with file.open("xb") as stream:
        stream.write(encoded(data))


def unique(pairs):
    result = dict(pairs)
    require(len(result) == len(pairs), "Duplicate JSON key")
    return result


def load(path):
    require(path.is_file() and not path.is_symlink(), f"Missing or unsafe {path.name}")
    return json.loads(path.read_bytes(), object_pairs_hook=unique)


def checksum(file):
    with file.open("rb") as stream:
        return file_digest(stream, "sha256").hexdigest()


def inventory(root, fingerprint=checksum):
    def fail(error):
        raise error

    require(root.is_dir() and not root.is_symlink(), "Missing or unsafe folder")
    files = {}
    for directory, dirs, names in os.walk(root, onerror=fail):
        for name in dirs + names:
            path = Path(directory) / name
            require(not path.is_symlink(), "Symlinks are not allowed")
        for name in names:
            if name == ".DS_Store":
                continue
            path = Path(directory) / name
            require(path.is_file(), "Expected regular files")
            files[path.relative_to(root).as_posix()] = fingerprint(path)
    return files


def media_snapshot(run, root):
    # Avoid hashing gigabytes of clips after every click. Rebuild the complete
    # checksums on open, reload, approval, preparation and verification.
    def stamp(path):
        info = path.stat()
        return (
            info.st_dev,
            info.st_ino,
            info.st_size,
            info.st_mtime_ns,
            info.st_ctime_ns,
        )

    return (
        inventory(root, stamp),
        inventory(run / "review", stamp),
        stamp(run / "contact.html"),
    )


def tool_version():
    return {
        name: checksum(HERE / name)
        for name in (
            "__main__.py",
            "workflow.py",
            "session.py",
            "page.py",
            "setup.html",
            "styles.css",
            "group.py",
            "folders.py",
            "plans.py",
            "imaging.py",
            "cream.py",
            "contact.html",
            "viewer.js",
            "server.py",
            "requirements.txt",
        )
    }


def puppies(batch):
    for litter in batch["litters"]:
        yield from litter["puppies"]


def render(root, private, batch, issues, decoded):
    import imaging

    def process(job):
        pup, item, kind = job
        src = root / item["source"]
        try:
            if kind == "photos":
                imaging.edit(
                    decoded.get(src, src),
                    private / item["edit"],
                    pup["coat"],
                    item["crop"],
                )
            else:
                imaging.frame(src, private / item["frame"])
        except OSError:
            return {"source": item["source"], "reason": "Could not read or save media"}
        except ValueError as error:
            return {"source": item["source"], "reason": str(error)}

    jobs = []
    for index, pup in enumerate(puppies(batch), 1):
        if "marker" in pup:
            pup["thumbnail"] = f"id-{index}.jpg"
            marker = root / pup["marker"]
            imaging.private_photo(
                decoded.get(marker, marker), private / pup["thumbnail"], thumbnail=True
            )
        for kind in ("photos", "videos"):
            for item in pup[kind]:
                number = len(jobs) + 1
                if kind == "photos":
                    item.update(id=number, edit=f"photo-{number}.jpg")
                else:
                    item.update(id=number, frame=f"frame-{number}.jpg")
                jobs.append((pup, item, kind))
    # White edits take longer. Preserve the assigned review numbers and display order.
    jobs.sort(key=lambda job: job[0]["coat"] == "red")
    with ThreadPoolExecutor(max_workers=4) as pool:
        for (pup, item, kind), error in zip(jobs, pool.map(process, jobs)):
            if error:
                issues.append(error)
                pup[kind].remove(item)
    for pup in puppies(batch):
        if not pup["photos"]:
            issues.append(
                {"source": pup["slug"], "reason": "No usable front candidates"}
            )
    # Browsers without HEIF support still need to show the private reference.
    references = {p["marker"] for p in puppies(batch) if "marker" in p}
    references.update(issue["source"] for issue in issues)
    for index, name in enumerate(sorted(references)):
        src = decoded.get(root / name)
        if src is not None:
            filename = f"reference-{index}.jpg"
            imaging.private_photo(src, private / filename)
            batch.setdefault("references", {})[name] = filename


def review(root, run, batch=None, *, expected_inputs=None):
    import imaging

    require(not run.exists(), "Use a new review directory")
    require(not run.is_relative_to(root), "Keep the review outside the input")
    inputs = inventory(root)
    if expected_inputs is not None:
        require(inputs == expected_inputs, "The copies changed. Start again.")
    elif batch is None:
        batch = load(root / "batch.json")
        require("batch.json" in inputs, "Name the configuration batch.json")
    else:
        require("batch.json" not in inputs, "This folder already has a batch.json")
    run.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=run.parent) as tmp:
        private = Path(tmp) / "review"
        private.mkdir()
        with TemporaryDirectory(dir=tmp) as scratch:
            decoded = imaging.decode_heif(root, inputs, Path(scratch))
            issues = group(root, batch, inputs, decoded=decoded)
            map_folders(root, inputs, batch["litters"], load)
            batch.update(
                root=str(root),
                inputs=inputs,
                tool=tool_version(),
                reviewId=uuid.uuid4().hex,
            )
            render(root, private, batch, issues, decoded)
        require(inventory(root) == inputs, "Inputs changed during review")
        save(private / "manifest.json", batch)
        save(private / "needs-a-person.json", issues)
        data = initial_choices(batch, issues)
        if not issues:
            save(private / "youtube-drafts.json", youtube(batch, data["order"]))
        token = digest(inventory(private))
        save(Path(tmp) / "choices.json", dict(data, review=token))
        (Path(tmp) / "contact.html").write_bytes(contact(batch, issues, token))
        require(not run.exists(), "Review already exists")
        Path(tmp).rename(run)
    if issues:
        return 2
    return 0


def verified(run, allow_issues=False):
    private = run / "review"
    token = digest(inventory(private))
    batch = load(private / "manifest.json")
    issues = load(private / "needs-a-person.json")
    require(
        allow_issues or issues == [],
        "Resolve all items needing a person and review again",
    )
    require(batch["tool"] == tool_version(), "Tool changed. Review again.")
    sheet = run / "contact.html"
    require(
        not sheet.is_symlink() and sheet.read_bytes() == contact(batch, issues, token),
        "Review changed. Review again.",
    )
    require(
        inventory(Path(batch["root"])) == batch["inputs"],
        "Inputs changed. Review again.",
    )
    return batch, token


def public_profiles(filename):
    """Optional website defaults. Missing or ambiguous records need a human pick."""
    try:
        rows = load(SITE_DATA / filename)
    except (OSError, ValueError):
        return {}
    if not isinstance(rows, list):
        return {}
    profiles = {}
    for row in rows:
        if not isinstance(row, dict) or not isinstance(row.get("slug"), str):
            continue
        if str(row.get("visibility", "")).strip().lower() in ("hidden", "private"):
            continue
        key = row["slug"]
        profiles[key] = row if key not in profiles else None
    return profiles


def card_photo(key, litter, profiles, litters):
    # App.jsx joins the public profiles by litterSlug. PuppyCard chooses the portrait.
    puppy = profiles.get(key)
    if not puppy or not isinstance(puppy.get("litterSlug"), str):
        return None
    record = litters.get(puppy["litterSlug"])
    if (
        not record
        or ("litterSlug" in litter and litter["litterSlug"] != puppy["litterSlug"])
        or record.get("mamaSlug") != slug(litter["dam"])
        or record.get("studSlug") != slug(litter["sire"])
    ):
        return None
    status = str(record.get("status", "")).lower()
    roster = record.get("puppySlugs")
    if "planned" in status or "upcoming" in status:
        return None
    if not isinstance(roster, list) or roster.count(key) != 1:
        return None
    return puppy.get("mainPhoto") or puppy.get("image")


def matching_front(batch, litter, pup, card, held):
    if not card:
        return None
    matches = []
    for item in pup["photos"]:
        source = item["source"]
        if source == pup.get("marker") or source in held:
            continue
        stem = camera_stem(source)
        if stem and photo_url(batch, litter, pup["slug"], stem) == card:
            matches.append(item["id"])
    return matches[0] if len(matches) == 1 else None


def initial_choices(batch, issues=()):
    profiles = public_profiles("puppies.json")
    litters = public_profiles("litters.json")
    held = {issue["source"] for issue in issues}
    order = {}
    for litter in batch["litters"]:
        for pup in litter["puppies"]:
            key = pup["slug"]
            card = card_photo(key, litter, profiles, litters)
            front = matching_front(batch, litter, pup, card, held)
            photos = [item["id"] for item in pup["photos"]]
            if front is not None:
                photos.remove(front)
                photos.insert(0, front)
            order[key] = {
                "front": front,
                "photos": photos,
                "videos": [item["id"] for item in pup["videos"]],
            }
    return {"revision": uuid.uuid4().hex, "order": order}


def validate_order(batch, order, complete=False):
    require(set(order) == {p["slug"] for p in puppies(batch)}, "Check puppy list")
    for pup in puppies(batch):
        choice = order[pup["slug"]]
        require(set(choice) == {"front", "photos", "videos"}, "Invalid choices")
        for kind in ("photos", "videos"):
            ids = choice[kind]
            require(
                isinstance(ids, list)
                and all(type(i) is int for i in ids)
                and sorted(ids) == sorted(item["id"] for item in pup[kind]),
                "Each reviewed item must appear once with its own puppy",
            )
        front = choice["front"]
        if complete or front is not None:
            require(
                type(front) is int
                and choice["photos"]
                and front == choice["photos"][0],
                "Choose a front photo for every puppy",
            )


def choices(run, batch, token, complete=False):
    file = run / "choices.json"
    data = load(file)
    require(
        set(data) == {"review", "revision", "order"}
        and data["review"] == token
        and data["revision"] == uuid.UUID(data["revision"]).hex
        and file.read_bytes() == encoded(data),
        "Choices changed or belong to another review",
    )
    validate_order(batch, data["order"], complete)
    return data


@contextmanager
def exclusive(run):
    # Serialize the browser, CLI and any second local review window.
    fd = os.open(run, os.O_RDONLY)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX)
        yield
    finally:
        os.close(fd)


def save_choices(run, batch, data, order):
    validate_order(batch, order)
    if order == data["order"]:
        return
    archive = run / "superseded" / data["revision"]
    current = [run / name for name in ("approval.json", "prepared")]
    require(not any(path.is_symlink() for path in current), "Unsafe prior output")
    moves = [path for path in current if path.exists()]
    if moves:
        require(not archive.parent.is_symlink(), "Unsafe archive")
        require(not archive.exists() and not archive.is_symlink(), "Archive conflict")
    # A new revision also prevents replay after undoing an edit.
    updated = dict(data, order=order, revision=uuid.uuid4().hex)
    with TemporaryDirectory(dir=run) as tmp:
        staged = Path(tmp) / "choices.json"
        save(staged, updated)
        if moves:
            archive.mkdir(parents=True)
        moved = []
        try:
            for path in moves:
                path.rename(archive / path.name)
                moved.append(path)
            staged.replace(run / "choices.json")
        except OSError:
            for path in reversed(moved):
                (archive / path.name).rename(path)
            if moves:
                archive.rmdir()
            raise
        data.update(updated)


def approve(run, code):
    batch, token = verified(run)
    data = choices(run, batch, token, complete=True)
    require(code == digest({"Adam": data}), "Use the current review code")
    record = {
        "choices": data,
        "approvedBy": "Adam",
        "approvedAt": datetime.now(ZoneInfo("America/Chicago")).isoformat(),
    }
    save(run / "approval.json", {"record": record, "sha256": digest(record)})


def approved(run):
    receipt = load(run / "approval.json")
    record = receipt["record"]
    batch, token = verified(run)
    data = choices(run, batch, token, complete=True)
    require(
        (run / "approval.json").read_bytes() == encoded(receipt)
        and set(receipt) == {"record", "sha256"}
        and receipt["sha256"] == digest(record)
        and record["approvedBy"] == "Adam"
        and record["approvedAt"]
        and encoded(record["choices"]) == encoded(data),
        "Invalid or outdated approval",
    )
    return batch, receipt


def prepare(run, *, verify_only=False):
    batch, receipt = approved(run)
    target = run / "prepared"
    review_dir = run / "review"
    documents, copies = handoff(
        review_dir, batch, receipt["record"]["choices"]["order"]
    )
    # Derive the exact expected output from the approved inputs. Checking an
    # existing run never needs a second set of video files or a trusted receipt
    # in the prepared folder.
    expected = {name: digest(data) for name, data in documents.items()}
    for path, source in copies.items():
        if source.parent == review_dir:
            expected[path.as_posix()] = checksum(source)
        else:
            name = source.relative_to(batch["root"]).as_posix()
            expected[path.as_posix()] = batch["inputs"][name]
    documents["receipt.json"] = {"approval": receipt, "files": expected.copy()}
    expected["receipt.json"] = digest(documents["receipt.json"])
    require(not target.is_symlink(), "Unsafe prepared folder")
    if verify_only or target.exists():
        require(inventory(target) == expected, "Prepared files differ. Review again.")
        return
    with TemporaryDirectory(dir=run) as tmp:
        out = Path(tmp)
        for path, source in copies.items():
            destination = out / path
            destination.parent.mkdir(parents=True, exist_ok=True)
            require(not destination.exists(), "Local filename collision")
            copyfile(source, destination)
        for name, data in documents.items():
            save(out / name, data)
        require(inventory(out) == expected, "Incomplete media copy")
        require(approved(run) == (batch, receipt), "Review changed during preparation")
        require(
            not target.exists() and not target.is_symlink(), "Output already exists"
        )
        out.rename(target)
