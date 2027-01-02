"""Roster and capture boundaries. A bad boundary must never extend the previous group."""

import re
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from itertools import pairwise
from pathlib import Path

from folders import INDEX

HEIF = {".heic", ".heif"}
PHOTOS = {".jpg", ".jpeg", ".png"} | HEIF
MOVIES = {".mov", ".mp4", ".m4v"}


class ReviewError(ValueError):
    """A short explanation safe to show without dumping raw inputs."""


def require(ok, message):
    if not ok:
        raise ReviewError(message)


def slug(value):
    return re.sub("[^a-z0-9]+", "-", value.lower()).strip("-")


def positive(n):
    return type(n) is int and n > 0


def photos_only(batch, litter):
    """The drop date is a Central calendar date, independent of age and run time."""
    start = date(2026, 12, 28)
    return slug(litter["dam"]) == "mabel" and start <= date.fromisoformat(
        batch["date"]
    ) < start + timedelta(days=7)


def label(s):
    return (
        isinstance(s, str)
        and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9 '+.-]*", s)
        and s == s.strip()
    )


def validate(batch):
    require(
        set(batch) == {"date", "litters"} and batch["litters"],
        "Expected date and litters",
    )
    require(
        date.fromisoformat(batch["date"]).isoformat() == batch["date"], "Use YYYY-MM-DD"
    )
    folders, targets, pups = set(), set(), set()
    for litter in batch["litters"]:
        required = {
            "folder",
            "week",
            "dam",
            "sire",
            "number",
            "breed",
            "puppies",
            "collarIds",
        }
        options = {
            "birthDate",
            "crops",
            "exclude",
            "captureOrder",
            "videoColors",
            "litterSlug",
            "driveRootId",
        }
        require(required <= litter.keys() <= required | options, "Check litter fields")
        if "litterSlug" in litter:
            key = litter["litterSlug"]
            require(
                isinstance(key, str) and key and key == slug(key),
                "Check the website litter slug",
            )
        folder = litter["folder"]
        require(
            (label(folder) or (folder == "." and len(batch["litters"]) == 1))
            and all(label(litter[k]) for k in ("dam", "sire", "breed")),
            "Invalid folder or label",
        )
        require(
            positive(litter["week"]) and positive(litter["number"]),
            "Expected positive week and litter number",
        )
        if "birthDate" in litter:
            born = date.fromisoformat(litter["birthDate"])
            require(
                born.isoformat() == litter["birthDate"]
                and born.isoformat() <= batch["date"],
                "Check the litter birth date",
            )
        target = (
            slug(litter["dam"]),
            litter["number"],
            slug(litter["sire"]),
            litter["week"],
        )
        require(
            folder.lower() not in folders and target not in targets,
            "Duplicate litter or destination",
        )
        folders.add(folder.lower())
        targets.add(target)
        orders = set()
        names = set()
        require(litter["puppies"], "Empty roster")
        for pup in litter["puppies"]:
            fields = {"name", "collarColor", "birthOrder", "coat"}
            require(fields <= pup.keys() <= fields | {"slug"}, "Check puppy fields")
            require(
                label(pup["name"]) and label(pup["collarColor"]),
                "Expected name and collar color",
            )
            require(slug(pup["name"]) not in names, "Duplicate puppy name")
            names.add(slug(pup["name"]))
            key = pup.setdefault("slug", slug(litter["dam"] + " " + pup["name"]))
            require(
                key and key == slug(key) and key not in pups,
                "Invalid or duplicate puppy slug",
            )
            require(
                pup["coat"] in ("red", "white", "cream", "other"),
                "Choose red, white, cream or other",
            )
            order = pup["birthOrder"]
            require(
                positive(order) and order not in orders,
                "Missing or duplicate birth order",
            )
            orders.add(order)
            pups.add(key)
        litter["puppies"].sort(key=lambda p: p["birthOrder"])

    litters = batch["litters"]
    if any("birthDate" in litter for litter in litters):
        require(
            all("birthDate" in litter for litter in litters),
            "Give every litter a birthDate",
        )
        litters.sort(key=lambda litter: litter["birthDate"])
    else:
        # Older batch files contain only ages for the same weekly drop.
        require(
            len({litter["week"] for litter in litters}) == len(litters),
            "Litters of the same age need a birthDate for each litter",
        )
        litters.sort(key=lambda litter: -litter["week"])


def scan(root, names, decoded):
    # Cache the read for both automatic discovery and the unexpected-ID check.
    import imaging

    def observe(name):
        try:
            path = root / name
            photo = decoded.get(path, path)
            return imaging.collar(photo) if photo is not None else "unreadable"
        except OSError:
            return "unreadable"

    with ThreadPoolExecutor(max_workers=4) as pool:
        return dict(zip(names, pool.map(observe, names)))


def capture_order(litter, sequence, hold):
    if "captureOrder" in litter:
        order = litter["captureOrder"]
        require(
            len(order) == len(set(order)) and set(order) == sequence,
            "captureOrder must cover all active sequence files exactly once",
        )
        return order
    matches = {
        name: re.fullmatch(r"(.*?)([0-9]+)", Path(name).stem.lower())
        for name in sequence
    }
    stems = {m[1] for m in matches.values() if m}
    numbers = {int(m[2]) for m in matches.values() if m}
    if len(stems) != 1 or len(numbers) != len(sequence):
        for name in sorted(sequence):
            hold(
                name,
                "Mixed, missing or tied camera numbers. Supply captureOrder or videoColors.",
            )
        return []
    order = sorted(sequence, key=lambda n: int(matches[n][2]))
    # A rollover or a jump between shoots needs a confirmed order.
    for left, right in pairwise(order):
        if int(matches[right][2]) - int(matches[left][2]) > 100:
            hold(right, "Large capture gap. Verify the sequence with captureOrder.")
            return []
    return order


def separate_clips(litter, sequence, hold, ask):
    """An unrelated clip counter must not invalidate clear photo boundaries."""
    errors = []
    order = capture_order(litter, sequence, lambda *error: errors.append(error))
    if not errors:
        return order
    clips = {name for name in sequence if Path(name).suffix.lower() in MOVIES}
    if clips:
        photos = capture_order(litter, sequence - clips, lambda *_: None)
        if photos:
            for name in sorted(clips):
                ask(name)
            return photos
    for error in errors:
        hold(*error)
    return []


def group(root, batch, inputs, *, decoded=None):
    validate(batch)
    pending = []
    duplicates = Counter(inputs.values())
    media = set(inputs) - {"batch.json", INDEX}
    unknown = media.copy()
    for litter in batch["litters"]:
        prefix = "" if litter["folder"] == "." else litter["folder"] + "/"
        names = {path.removeprefix(prefix) for path in media if path.startswith(prefix)}
        unknown.difference_update(prefix + name for name in names)

        def hold(name, why, prefix=prefix):
            pending.append({"source": prefix + name, "reason": why})

        def ask(name, prefix=prefix, folder=litter["folder"]):
            pending.append(
                {
                    "source": prefix + name,
                    "reason": "Check the puppy in this clip or leave it out.",
                    "clipFolder": folder,
                }
            )

        photos = sorted(name for name in names if Path(name).suffix.lower() in PHOTOS)
        seen = scan(root / litter["folder"], photos, decoded or {})
        markers = litter["collarIds"]
        if markers == "auto":
            markers = {
                name: "auto"
                for name, color in seen.items()
                if color and name not in litter.get("exclude", [])
            }
            litter["collarIds"] = markers
        ignored = set()
        if photos_only(batch, litter):
            # Even a separately matched or unplayable clip must stay out of this
            # review, its preview frames, the card plan and both YouTube drafts.
            ignored = {name for name in names if Path(name).suffix.lower() in MOVIES}
            litter["omittedClips"] = len(ignored)
            if "captureOrder" in litter:
                litter["captureOrder"] = [
                    name for name in litter["captureOrder"] if name not in ignored
                ]
            if "videoColors" in litter:
                litter["videoColors"] = {
                    name: color
                    for name, color in litter["videoColors"].items()
                    if name not in ignored
                }
        videos = litter.get("videoColors", {})
        excluded = set(litter.get("exclude", [])) | ignored
        crops = litter.get("crops", {})
        for name in sorted(markers.keys() & (excluded | videos.keys() | crops.keys())):
            hold(name, "Collar IDs cannot be selected or discarded")
        require(
            not (videos.keys() & (excluded | crops.keys())),
            "Conflicting video instructions",
        )
        for name in sorted(
            (markers.keys() | videos.keys() | excluded | crops.keys()) - names
        ):
            hold(name, "Missing from drop")
        by_color = {}
        for p in litter["puppies"]:
            color = p["collarColor"].lower()
            if color in by_color:
                hold("", f"Ambiguous roster color {color}")
                by_color[color] = None
            else:
                by_color[color] = p
            p["photos"], p["videos"] = [], []
        # A missing ID could make every following item belong to the wrong puppy.
        active = names - excluded
        sequence = active - videos.keys()
        if (
            not markers
            or not markers.keys() <= sequence
            or len(markers) != len(litter["puppies"])
        ):
            hold("", "List exactly one existing collar ID per puppy")
            for name in sorted(active):
                hold(name, "Unverified capture boundaries")
            continue
        order = separate_clips(litter, sequence, hold, ask)
        current = None
        for name in [*order, *(key for key in videos if key in active)]:
            path = prefix + name
            src = root / path
            ext = src.suffix.lower()
            if duplicates[inputs[path]] > 1:
                hold(
                    name,
                    "Duplicate content. Check identity and remove the duplicate from the drop.",
                )
                current = None
                continue
            if name in markers:
                current = None
                if ext not in PHOTOS:
                    hold(name, "Expected a collar photo")
                    continue
                observed = seen[name]
                if observed in {"unreadable", "ambiguous"}:
                    hold(name, "Unreadable or ambiguous collar ID")
                    continue
                stated = markers[name].lower()
                color = observed if stated == "auto" else stated
                pup = by_color.get(color)
                if not pup or (observed and observed != color) or "marker" in pup:
                    hold(
                        name,
                        "Unclear, conflicting or repeated collar. Verify color and roster.",
                    )
                    continue
                pup["marker"] = path
                current = pup
                continue
            if name in videos:
                pup = by_color.get(videos[name].lower())
                if ext not in MOVIES or not pup:
                    hold(name, "Unverified video or color")
                    continue
            else:
                pup = current
            if not pup:
                if ext in MOVIES and "captureOrder" not in litter:
                    ask(name)
                else:
                    hold(name, "No verified preceding collar")
                continue
            if ext in PHOTOS:
                if "collar" in src.stem.lower() or seen[name]:
                    hold(
                        name,
                        "Unreadable photo or possible unmarked collar ID. Check boundaries.",
                    )
                    current = None
                    continue
                crop = crops.get(name, {})
                require(
                    crop.keys() <= {"y0", "cx", "width", "faceOriginal"},
                    "Check crop fields",
                )
                pup["photos"].append({"source": path, "crop": crop})
            elif ext in MOVIES:
                pup["videos"].append({"source": path})
            else:
                hold(name, "Unsupported media")
                current = None
    for path in sorted(unknown):
        pending.append({"source": path, "reason": "Outside listed litter folders"})
    return pending
