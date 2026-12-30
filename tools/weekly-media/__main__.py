"""One offline CLI with distinct review, approval and preparation phases."""

import argparse
import json
import os
import sys
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from hashlib import file_digest, sha256
from html import escape
from pathlib import Path
from string import Template
from tempfile import TemporaryDirectory

from group import group, require
from plans import write_plans

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]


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


def inventory(root):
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
            files[path.relative_to(root).as_posix()] = checksum(path)
    return files


def tool_version():
    return {
        name: checksum(HERE / name)
        for name in (
            "__main__.py",
            "group.py",
            "plans.py",
            "imaging.py",
            "cream.py",
            "contact.html",
        )
    }


def puppies(batch):
    for litter in batch["litters"]:
        yield from litter["puppies"]


def contact(batch, issues, token):
    root = Path(batch["root"])

    def original(name):
        return escape((root / name).as_uri())

    parts = []
    for litter in batch["litters"]:
        parts.append(
            f"<h2>{escape(litter['dam'])} {litter['number']} + {escape(litter['sire'])} · Week {litter['week']}</h2><p>{escape(litter['breed'])}</p>"
        )
        for pup in litter["puppies"]:
            name = escape(pup["name"])
            parts.append(
                f"<section><h3>{pup['birthOrder']}. {name} · {escape(pup['collarColor'])} collar · {pup['coat']} coat</h3>"
            )
            if "marker" in pup:
                marker = pup["marker"]
                parts.append(
                    f'<a class="id" href="{original(marker)}" target="_blank"><img src="{original(marker)}" alt="">Internal ID · {escape(marker)}</a>'
                )
            parts.append('<div class="grid">')
            for pic in pup["photos"]:
                url = "review/" + pic["edit"]
                parts.append(
                    f'<figure><a href="{url}" target="_blank"><img src="{url}" alt="{name}">{escape(pic["source"])}</a>'
                    f'<label><input type="radio" required name="{pup["slug"]}" value="{pic["id"]}"> Front {pic["id"]}</label></figure>'
                )
            for n, video in enumerate(pup["videos"]):
                url = original(video["source"])
                parts.append(
                    f'<figure><a href="{url}" target="_blank"><img src="review/{video["frame"]}" alt="{name} video">{escape(video["source"])}</a>'
                    f"<p>{'Card video' if not n else 'Playlist video'}</p></figure>"
                )
            parts.append("</div></section>")
    alert = ""
    if issues:
        alert = (
            "<aside><h2>Needs a person</h2>"
            + "".join(
                f"<p>{escape(i['source'])} · {escape(i['reason'])}</p>" for i in issues
            )
            + "</aside>"
        )
    return (
        Template((HERE / "contact.html").read_text())
        .substitute(
            date=batch["date"],
            issues=alert,
            hidden="hidden" if issues else "",
            content="\n".join(parts),
            digest=token,
        )
        .encode()
    )


def render(root, private, batch, issues):
    import imaging

    def process(job):
        pup, item, kind = job
        src = root / item["source"]
        try:
            if kind == "photos":
                imaging.edit(src, private / item["edit"], pup["coat"], item["crop"])
            else:
                imaging.frame(src, private / item["frame"])
        except (ValueError, OSError) as error:
            return {"source": item["source"], "reason": str(error)}

    jobs = []
    for pup in puppies(batch):
        for kind in ("photos", "videos"):
            for item in pup[kind]:
                number = len(jobs) + 1
                if kind == "photos":
                    item.update(id=number, edit=f"photo-{number}.jpg")
                else:
                    item.update(frame=f"frame-{number}.jpg")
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


def review(root, run):
    require(not run.exists(), "Use a new review directory")
    require(not run.is_relative_to(root), "Keep the review outside the input")
    inputs = inventory(root)
    batch = load(root / "batch.json")
    require("batch.json" in inputs, "Name the configuration batch.json")
    issues = group(root, batch, inputs)
    batch.update(
        root=str(root), inputs=inputs, tool=tool_version(), reviewId=uuid.uuid4().hex
    )
    run.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=run.parent) as tmp:
        private = Path(tmp) / "review"
        private.mkdir()
        render(root, private, batch, issues)
        require(inventory(root) == inputs, "Inputs changed during review")
        save(private / "manifest.json", batch)
        save(private / "needs-a-person.json", issues)
        token = digest(inventory(private))
        (Path(tmp) / "contact.html").write_bytes(contact(batch, issues, token))
        require(not run.exists(), "Review already exists")
        Path(tmp).rename(run)
    print(run / "contact.html")
    if issues:
        print(f"Needs a person ({len(issues)}). Fix the drop and review again.")
        return 2
    print("Choose fronts and confirm in the contact sheet. No plans prepared.")
    return 0


def verified(run):
    private = run / "review"
    token = digest(inventory(private))
    batch = load(private / "manifest.json")
    issues = load(private / "needs-a-person.json")
    require(issues == [], "Resolve all items needing a person and review again")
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


def selections(batch, ids):
    result = {}
    for pup, num in zip(puppies(batch), ids, strict=True):
        require(
            type(num) is int and num in [p["id"] for p in pup["photos"]],
            "Select a reviewed front for each puppy in birth order",
        )
        result[pup["slug"]] = num
    return result


def approve(run, code):
    batch, token = verified(run)
    supplied, sep, picks = code.partition(":")
    require(
        sep and supplied == sha256(f"Adam:{token}:{picks}".encode()).hexdigest(),
        "Use the approval code from this exact review",
    )
    fronts = selections(batch, [int(n) for n in picks.split(",")])
    record = {
        "review": token,
        "approvedBy": "Adam",
        "approvedAt": datetime.now(UTC).isoformat(),
        "fronts": fronts,
    }
    save(run / "approval.json", {"record": record, "sha256": digest(record)})
    print("Approval recorded. Run prepare for the offline handoff.")


def approved(run):
    receipt = load(run / "approval.json")
    record = receipt["record"]
    require(
        (run / "approval.json").read_bytes() == encoded(receipt)
        and set(receipt) == {"record", "sha256"}
        and receipt["sha256"] == digest(record)
        and record["approvedBy"] == "Adam"
        and record["approvedAt"],
        "Invalid approval",
    )
    batch, token = verified(run)
    require(record["review"] == token, "Approval is for a different review")
    fronts = record["fronts"]
    require(
        fronts == selections(batch, [fronts[p["slug"]] for p in puppies(batch)]),
        "Invalid fronts",
    )
    return batch, receipt


def prepare(run):
    batch, receipt = approved(run)
    target = run / "prepared"
    with TemporaryDirectory(dir=run) as tmp:
        out = Path(tmp)
        write_plans(out, run / "review", batch, receipt["record"]["fronts"], save)
        save(out / "receipt.json", {"approval": receipt, "files": inventory(out)})
        require(approved(run) == (batch, receipt), "Review changed during preparation")
        if target.exists():
            require(
                inventory(target) == inventory(out),
                "Prepared files differ. Review again.",
            )
        else:
            out.rename(target)
    print(f"Verified local files and plans in {target}. Nothing uploaded.")


def main():
    parser = argparse.ArgumentParser(prog="weekly-media", description=__doc__)
    subs = parser.add_subparsers(dest="action", required=True)
    first = subs.add_parser("review", help="Group and edit into a new private folder")
    first.add_argument("input", type=Path)
    second = subs.add_parser(
        "approve", help="Record Adam's approval code from the contact sheet"
    )
    third = subs.add_parser(
        "prepare", help="Verify approval and stage or recheck local plans"
    )
    for command in (first, second, third):
        command.add_argument("run", type=Path)
    second.add_argument("code")
    args = parser.parse_args()
    require(not args.run.is_symlink(), "Use a regular review folder")
    run = args.run.resolve()
    if (REPO / "package.json").is_file() and run.is_relative_to(REPO):
        require(
            run.is_relative_to(REPO / "outputs") and run != REPO / "outputs",
            "Use a private folder under outputs/ or outside the repo",
        )
    if args.action == "review":
        return review(args.input.resolve(), run)
    if args.action == "approve":
        approve(run, args.code)
    else:
        prepare(run)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (ValueError, KeyError, TypeError, OSError, AttributeError) as exc:
        sys.exit(f"Stopped: {exc}")
