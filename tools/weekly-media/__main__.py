"""Review private weekly media on this computer. No upload or publishing commands."""

import argparse
import os
import subprocess
import sys
import uuid
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from group import ReviewError, require
from server import serve
from session import Session
from workflow import HERE, approve, exclusive, prepare, review

REPO = HERE.parents[1]


def choose_folder():
    result = subprocess.run(
        ["/usr/bin/osascript", str(HERE / "pick.applescript")],
        text=True,
        capture_output=True,
        check=False,
    )
    require(result.returncode == 0, "Could not open the Mac folder picker")
    name = result.stdout.removesuffix("\n")
    return Path(name) if name else None


def show_in_finder(folder):
    result = subprocess.run(
        ["/usr/bin/open", str(folder)], capture_output=True, check=False
    )
    require(result.returncode == 0, "Could not open the local folder")


def private_path(path):
    require(not path.is_symlink(), "Choose a regular folder")
    path = path.resolve()
    home = Path.home()
    shared = (
        home / "Library/CloudStorage",
        home / "Library/Mobile Documents",
        home / "Public",
        Path("/Users/Shared"),
    )
    require(
        not any(path.is_relative_to(folder) for folder in shared),
        "Use a private local folder outside cloud storage and shared folders",
    )
    if (REPO / "package.json").is_file() and path.is_relative_to(REPO):
        require(
            path.is_relative_to(REPO / "outputs") and path != REPO / "outputs",
            "Use a private folder under outputs/ or outside the repo",
        )
    return path


def review_directory(root):
    # Keep normal Finder sessions outside the website, including the Vite
    # development server. Explicit checkout-local fixtures stay in outputs.
    if root.is_relative_to(REPO / "outputs"):
        return REPO / "outputs/weekly-media"
    return Path.home() / "Red Ranch Weekly Media/Reviews"


def launch(path, open_browser):
    if path is None:
        return 0  # Finder cancellation
    root = private_path(path)
    require(
        root.is_dir() and root not in (Path.home(), Path(root.anchor)),
        "Choose only the folder of local copies for this week",
    )
    if (root / "review/manifest.json").is_file():
        session = Session(root)
    else:
        stamp = datetime.now(ZoneInfo("America/Chicago")).strftime("%Y-%m-%d-%H%M%S")
        run = review_directory(root) / (stamp + "-" + uuid.uuid4().hex[:8])
        require(
            private_path(run) == run and not run.is_relative_to(root),
            "Choose a folder separate from the saved reviews",
        )
        if (root / "batch.json").is_file():
            print("Checking the roster and editing copies…", file=sys.stderr)
            review(root, run)
            session = Session(run)
        else:
            session = Session(run, root)
    if open_browser and sys.platform == "darwin":
        session.reveal = show_in_finder
    serve(session, open_browser)


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser(prog="weekly-media", description=__doc__)
    subs = parser.add_subparsers(dest="action", required=True)
    mac = subs.add_parser("open", help="Pick local copies or reopen a saved review")
    mac.add_argument("folder", type=Path, nargs="?")
    mac.add_argument(
        "--no-open", action="store_true", help="Print the review URL without opening it"
    )
    first = subs.add_parser("review", help="Group and edit into a new private folder")
    first.add_argument("input", type=Path)
    second = subs.add_parser("approve", help="Record Adam's local approval code")
    third = subs.add_parser(
        "prepare", help="Verify approval and stage or recheck plans"
    )
    page = subs.add_parser("serve", help="Serve a saved review on loopback")
    for command in (first, second, third, page):
        command.add_argument("run", type=Path)
    second.add_argument("code")
    args = parser.parse_args()
    if args.action == "open":
        return launch(args.folder or choose_folder(), not args.no_open)
    run = private_path(args.run)
    if args.action == "review":
        status = review(private_path(args.input), run)
        print(
            "Resolve unsure items before approval."
            if status
            else "Review the order and choose any missing fronts."
        )
        print("Use serve with the saved review folder.")
        return status
    if args.action == "serve":
        return serve(Session(run))
    with exclusive(run):
        if args.action == "approve":
            approve(run, args.code)
            print("Approval recorded. Run prepare for the offline handoff.")
        else:
            prepare(run)
            print("Verified local files and plans. Nothing uploaded.")


if __name__ == "__main__":
    try:
        sys.exit(main())
    except ReviewError as exc:
        sys.exit(f"Stopped: {exc}")
    except OSError:
        sys.exit("Stopped. Check the folder, file access and free space on this Mac.")
    except (ValueError, KeyError, TypeError, AttributeError, OverflowError):
        sys.exit(
            "Stopped. Check the roster, drop date and media in the selected folder."
        )
