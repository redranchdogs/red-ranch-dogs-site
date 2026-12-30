"""One offline CLI with distinct review, approval and preparation phases."""

import argparse
import fcntl
import json
import os
import sys
import uuid
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from datetime import UTC, datetime
from hashlib import file_digest, sha256
from html import escape
from pathlib import Path
from string import Template
from tempfile import TemporaryDirectory

from group import group, require
from plans import write_plans, youtube
from server import serve, source_url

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
            "server.py",
            "requirements.txt",
        )
    }


def puppies(batch):
    for litter in batch["litters"]:
        yield from litter["puppies"]


def contact(batch, issues, token):
    def original(name):
        return escape(source_url(name))

    parts = []
    for litter in batch["litters"]:
        parts.append(
            f"<h2>{escape(litter['dam'])} {litter['number']} + {escape(litter['sire'])} · Week {litter['week']}</h2><p>{escape(litter['breed'])}</p>"
        )
        for pup in litter["puppies"]:
            name = escape(pup["name"])
            parts.append(
                f'<section data-key="{pup["slug"]}"><h3>{pup["birthOrder"]}. {name} · {escape(pup["collarColor"])} collar · {pup["coat"]} coat</h3>'
            )
            if "marker" in pup:
                marker = pup["marker"]
                parts.append(
                    f'<a class="id" href="{original(marker)}" target="_blank"><img src="{original(marker)}" alt="">Internal ID · {escape(marker)}</a>'
                )
            parts.append('<div class="grid" data-kind="photos">')
            for pic in pup["photos"]:
                url = "review/" + pic["edit"]
                parts.append(
                    f'<figure data-id="{pic["id"]}"><a href="{url}" target="_blank"><img src="{url}" alt="{name}">{escape(pic["source"])}</a>'
                    f'<label><input type="radio" required name="{pup["slug"]}" value="{pic["id"]}"> Front photo</label></figure>'
                )
            parts.append('</div><div class="grid" data-kind="videos">')
            for video in pup["videos"]:
                url = original(video["source"])
                parts.append(
                    f'<figure data-id="{video["id"]}"><a href="{url}" target="_blank"><img src="review/{video["frame"]}" alt="{name} video">{escape(video["source"])}</a>'
                    '<p class="clip"></p></figure>'
                )
            parts.append("</div></section>")
    alert = ""
    if issues:
        alert = (
            "<aside><h2>Unsure</h2>"
            + "".join(
                f'<p><a href="{original(i["source"])}" target="_blank">{escape(i["source"])}</a> · {escape(i["reason"])}</p>'
                if i["source"] in batch["inputs"]
                else f"<p>{escape(i['source'])} · {escape(i['reason'])}</p>"
                for i in issues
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
        data = initial_choices(batch)
        if not issues:
            save(private / "youtube-drafts.json", youtube(batch, data["order"]))
        token = digest(inventory(private))
        save(Path(tmp) / "choices.json", dict(data, review=token))
        (Path(tmp) / "contact.html").write_bytes(contact(batch, issues, token))
        require(not run.exists(), "Review already exists")
        Path(tmp).rename(run)
    print(f"Open this review with the serve command on {run}")
    if issues:
        print(f"Needs a person ({len(issues)}). Fix the drop and review again.")
        return 2
    print("Choose fronts and order media in the review. Nothing approved.")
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


def initial_choices(batch):
    return {
        "revision": uuid.uuid4().hex,
        "order": {
            p["slug"]: {
                "front": None,
                "photos": [item["id"] for item in p["photos"]],
                "videos": [item["id"] for item in p["videos"]],
            }
            for p in puppies(batch)
        },
    }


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


def open_review(run):
    batch, token = verified(run, allow_issues=True)
    issues = load(run / "review/needs-a-person.json")

    def state(change=None):
        with exclusive(run):
            data = choices(run, batch, token)
            if change is not None:
                require(change["revision"] == data["revision"], "Stale page")
                require(not issues, "Resolve unsure")
                validate_order(batch, change["order"])
                if change["order"] != data["order"]:
                    # A new revision also prevents replay after undoing an edit.
                    data.update(order=change["order"], revision=uuid.uuid4().hex)
                    with TemporaryDirectory(dir=run) as tmp:
                        staged = Path(tmp) / "choices.json"
                        save(staged, data)
                        for name in ("approval.json", "prepared"):
                            if (run / name).exists():
                                require(
                                    not (run / "superseded").is_symlink(),
                                    "Unsafe archive",
                                )
                                archive = run / "superseded" / change["revision"]
                                require(not archive.is_symlink(), "Unsafe archive")
                                archive.mkdir(parents=True, exist_ok=True)
                                require(
                                    not (archive / name).exists(), "Archive conflict"
                                )
                                (run / name).rename(archive / name)
                        staged.replace(run / "choices.json")
            has_approval = (run / "approval.json").exists()
            if has_approval:
                approved(run)
            return dict(
                data,
                approved=has_approval,
                code=digest({"Adam": data}),
            )

    serve(run, batch, issues, state)


def approve(run, code):
    batch, token = verified(run)
    data = choices(run, batch, token, complete=True)
    require(code == digest({"Adam": data}), "Use the current review code")
    record = {
        "choices": data,
        "approvedBy": "Adam",
        "approvedAt": datetime.now(UTC).isoformat(),
    }
    save(run / "approval.json", {"record": record, "sha256": digest(record)})
    print("Approval recorded. Run prepare for the offline handoff.")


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


def prepare(run):
    batch, receipt = approved(run)
    target = run / "prepared"
    with TemporaryDirectory(dir=run) as tmp:
        out = Path(tmp)
        write_plans(
            out, run / "review", batch, receipt["record"]["choices"]["order"], save
        )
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
    page = subs.add_parser("serve", help="Open a private loopback review")
    for command in (first, second, third, page):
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
    if args.action == "serve":
        return open_review(run)
    with exclusive(run):
        if args.action == "approve":
            approve(run, args.code)
        else:
            prepare(run)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (ValueError, KeyError, TypeError, OSError, AttributeError) as exc:
        sys.exit(f"Stopped: {exc}")
