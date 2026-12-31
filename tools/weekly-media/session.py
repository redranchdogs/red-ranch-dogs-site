"""One chosen folder, one loopback review. The browser never chooses filesystem paths."""

from pathlib import Path
from threading import Lock
from uuid import uuid4

from folders import INDEX
from group import MOVIES, photos_only, require, validate
from page import editable_roster, setup
from plans import youtube
from server import review_files
from workflow import (
    approve,
    approved,
    choices,
    digest,
    exclusive,
    load,
    media_snapshot,
    prepare,
    review,
    save_choices,
    verified,
)


def setup_batch(form):
    puppies = [
        {
            "birthOrder": index,
            "name": puppy["name"],
            "collarColor": puppy["collarColor"],
            "coat": puppy["coat"],
        }
        for index, puppy in enumerate(form["puppies"], 1)
    ]
    litter = {k: form[k] for k in ("dam", "sire", "number", "week", "breed")}
    if form.get("litterSlug"):
        litter["litterSlug"] = form["litterSlug"]
    litter.update(folder=".", puppies=puppies, collarIds="auto")
    batch = {"date": form["date"], "litters": [litter]}
    return batch


class Session:
    def __init__(self, run, root=None):
        self.run = run
        self.root = root
        self.token = None
        self.reveal = None
        self.lock = Lock()
        if root is None:
            self.open_review()
        else:
            self.page = setup(root.name, indexed=(root / INDEX).is_file())
            self.files = {}

    def open_review(self):
        self.batch, self.token = verified(self.run, allow_issues=True)
        self.source = Path(self.batch["root"])
        self.snapshot = media_snapshot(self.run, self.source)
        self.issues = load(self.run / "review/needs-a-person.json")
        self.files = review_files(self.run, self.batch, self.issues)
        self.page = (self.run / "contact.html").read_bytes()
        self.root = None

    def check_roster(self, token):
        require(
            self.root is None
            and editable_roster(self.batch, self.issues)
            and token == self.token
            and verified(self.run, allow_issues=True)[1] == self.token,
            "Only a held manual roster can be corrected",
        )

    def correction_form(self):
        self.check_roster(self.token)
        litter = self.batch["litters"][0]
        previous = {k: litter[k] for k in ("dam", "sire", "number", "week", "breed")}
        previous.update(
            date=self.batch["date"],
            litterSlug=litter.get("litterSlug", ""),
            review=self.token,
            puppies=[
                {k: pup[k] for k in ("name", "collarColor", "coat")}
                for pup in litter["puppies"]
            ],
        )
        return setup(self.source.name, previous, indexed=INDEX in self.batch["inputs"])

    def recheck(self, roster, prefix):
        # Always start fresh. Retain the original hold, never any approval.
        run = self.run.with_name(prefix + "-" + uuid4().hex[:12])
        review(self.source, run, roster, expected_inputs=self.batch["inputs"])
        self.run = run
        self.open_review()
        return {"started": True}

    def start(self, form):
        if self.root is None:
            self.check_roster(form.get("review"))
        else:
            require("review" not in form, "Check the current folder")
        batch = setup_batch(form)
        try:
            validate(batch)
        except ValueError as error:
            return {"error": str(error)}
        if self.root is None:
            return self.recheck(batch, "checked-roster")
        review(self.root, self.run, batch)
        self.open_review()
        return {"started": True}

    def match_clips(self, change):
        require(
            self.root is None
            and self.issues
            and all("clipFolder" in issue for issue in self.issues)
            and change["review"] == self.token
            and verified(self.run, allow_issues=True)[1] == self.token,
            "This review cannot accept clip matches",
        )
        decisions = change["decisions"]
        require(
            isinstance(decisions, list) and len(decisions) == len(self.issues),
            "Check every clip",
        )
        if "batch.json" in self.batch["inputs"]:
            roster = load(self.source / "batch.json")
        else:
            roster = setup_batch(
                dict(self.batch["litters"][0], date=self.batch["date"])
            )
        validate(roster)
        litters = {litter["folder"]: litter for litter in roster["litters"]}
        for issue, decision in zip(self.issues, decisions, strict=True):
            litter = litters[issue["clipFolder"]]
            name = Path(issue["source"]).relative_to(litter["folder"])
            require(
                name.suffix.lower() in MOVIES and not photos_only(roster, litter),
                "Only held clips can be matched",
            )
            if decision == "-":
                litter.setdefault("exclude", []).append(name.as_posix())
            else:
                colors = {p["slug"]: p["collarColor"] for p in litter["puppies"]}
                require(decision in colors, "Choose a puppy from this litter")
                litter.setdefault("videoColors", {})[name.as_posix()] = colors[decision]
        return self.recheck(roster, "checked-clips")

    def request(self, path, change=None):
        with self.lock:
            if path == "/roster":
                return self.correction_form()
            if path == "/start":
                return self.start(change)
            if path == "/clips":
                return self.match_clips(change)
            require(self.root is None and not self.issues, "Resolve unsure items")
            with exclusive(self.run):
                return self.state(path, change)

    def state(self, path, change):
        run = self.run
        prepared = run / "prepared"
        if change is None:
            require(verified(run)[1] == self.token, "Review changed")
            self.snapshot = media_snapshot(run, self.source)
        else:
            require(media_snapshot(run, self.source) == self.snapshot, "Media changed")
        data = choices(run, self.batch, self.token)
        if change is not None:
            require(
                change["review"] == self.token
                and change["revision"] == data["revision"]
                and change["approved"] is (run / "approval.json").exists()
                and change["prepared"] is (run / "prepared").exists(),
                "Stale page",
            )
            if path == "/state":
                save_choices(run, self.batch, data, change["order"])
            else:
                require(
                    change["order"] == data["order"],
                    "Check current selections",
                )
                if path == "/approve":
                    require(change["confirmed"] is True, "Confirm the review first")
                    approve(run, digest({"Adam": data}))
                elif path == "/prepare":
                    prepare(run)
                elif path == "/reveal":
                    require(
                        self.reveal is not None and prepared.is_dir(),
                        "Prepare local files in the Mac app first",
                    )
                else:
                    raise ValueError("Unknown action")
        has_approval = (run / "approval.json").exists()
        if has_approval:
            if prepared.exists():
                if path != "/prepare":
                    prepare(run, verify_only=True)
            else:
                approved(run)
        else:
            require(not prepared.exists(), "Prepared files without approval")
        if path == "/reveal":
            # Only the verified, fixed folder of this run may reach Finder.
            require(
                change is not None and prepared.resolve() == prepared,
                "Check the prepared folder",
            )
            self.reveal(prepared)
        return dict(
            data,
            playlists=youtube(self.batch, data["order"])["playlists"],
            canReveal=self.reveal is not None and prepared.is_dir(),
            approved=has_approval,
            prepared=prepared.exists(),
            folder=str(run),
            code=digest({"Adam": data}),
        )
