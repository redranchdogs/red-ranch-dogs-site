"""One chosen folder, one loopback review. The browser never chooses filesystem paths."""

from threading import Lock

from group import require, validate
from page import setup
from server import review_files
from workflow import (
    approve,
    approved,
    choices,
    digest,
    exclusive,
    inventory,
    load,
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
    litter.update(folder=".", puppies=puppies, collarIds="auto")
    batch = {"date": form["date"], "litters": [litter]}
    return batch


class Session:
    def __init__(self, run, root=None):
        self.run = run
        self.root = root
        self.lock = Lock()
        if root is None:
            self.open_review()
        else:
            self.page = setup(root.name)
            self.files = {}

    def open_review(self):
        self.batch, self.token = verified(self.run, allow_issues=True)
        self.issues = load(self.run / "review/needs-a-person.json")
        self.files = review_files(self.run, self.batch, self.issues)
        self.page = (self.run / "contact.html").read_bytes()
        self.root = None

    def start(self, form):
        require(self.root is not None, "A review is already open")
        batch = setup_batch(form)
        try:
            validate(batch)
        except ValueError as error:
            return {"error": str(error)}
        review(self.root, self.run, batch)
        self.open_review()
        return {"started": True}

    def request(self, path, change=None):
        with self.lock:
            if path == "/start":
                return self.start(change)
            require(self.root is None and not self.issues, "Resolve unsure items")
            with exclusive(self.run):
                return self.state(path, change)

    def state(self, path, change):
        run = self.run
        data = choices(run, self.batch, self.token)
        if change is not None:
            require(change["revision"] == data["revision"], "Stale page")
            if path == "/state":
                save_choices(run, self.batch, data, change["order"])
            else:
                require(
                    change["review"] == self.token and change["order"] == data["order"],
                    "Check current selections",
                )
                if path == "/approve":
                    require(change["confirmed"] is True, "Confirm the review first")
                    approve(run, digest({"Adam": data}))
                elif path == "/prepare":
                    prepare(run)
                else:
                    raise ValueError("Unknown action")
        has_approval = (run / "approval.json").exists()
        prepared = run / "prepared"
        if has_approval:
            _, receipt = approved(run)
            if prepared.exists():
                files = inventory(prepared)
                files.pop("receipt.json", None)
                require(
                    load(prepared / "receipt.json")
                    == {"approval": receipt, "files": files},
                    "Check prepared files",
                )
        else:
            require(not prepared.exists(), "Prepared files without approval")
        return dict(
            data,
            approved=has_approval,
            prepared=prepared.exists(),
            folder=str(run),
            code=digest({"Adam": data}),
        )
