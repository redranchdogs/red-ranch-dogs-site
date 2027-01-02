"""Render only the fields needed to review this folder. No external assets."""

import json
from html import escape
from pathlib import Path
from string import Template

from group import HEIF, MOVIES, PHOTOS, photos_only
from plans import folder_name
from server import source_url

HERE = Path(__file__).resolve().parent


def page(name, **fields):
    return (
        Template((HERE / name).read_text())
        .substitute(styles=(HERE / "styles.css").read_text(), **fields)
        .encode()
    )


def setup(folder, previous=None, *, indexed=False):
    return page(
        "setup.html",
        folder=escape(folder),
        slug_hidden="" if indexed else "hidden",
        previous=json.dumps(previous).replace("<", "\\u003c"),
    )


def editable_roster(batch, issues):
    # A saved batch can contain custom boundaries and crops. Never replace
    # those with a partial browser form or edit a review eligible for approval.
    return (
        any("clipFolder" not in issue for issue in issues)
        and "batch.json" not in batch["inputs"]
        and len(batch["litters"]) == 1
        and batch["litters"][0]["folder"] == "."
    )


def clip_form(batch, issues):
    litters = {litter["folder"]: litter for litter in batch["litters"]}
    rows = []
    for issue in issues:
        litter = litters[issue["clipFolder"]]
        options = "".join(
            f'<option value="{p["slug"]}">{p["birthOrder"]}. {escape(p["name"])} · {escape(p["collarColor"])}</option>'
            for p in litter["puppies"]
        )
        url = source_url(issue["source"])
        title = escape(issue["source"])
        rows.append(
            f'<figure><video controls playsinline preload="metadata" src="{url}" aria-label="{title}"></video>'
            f'<a href="{url}" target="_blank" rel="noreferrer">{title}</a>'
            f"<label>{escape(folder_name(litter))} · Week {litter['week']}"
            f'<select required><option value="">Choose a puppy</option>{options}'
            '<option value="-">Leave out</option></select></label></figure>'
        )
    return (
        "<aside><h2>Unsure</h2><p>Check each clip against the collar IDs below. Leave out any clip you cannot identify.</p>"
        '<form id="clips"><fieldset><div class="grid">'
        + "".join(rows)
        + "</div><button>Review matches</button></fieldset></form></aside>"
    )


def issue_list(batch, issues):
    if not issues:
        return ""
    if all("clipFolder" in issue for issue in issues):
        return clip_form(batch, issues)
    entries = []
    for issue in issues:
        source = issue["source"]
        title = escape(source) or "This folder"
        ext = Path(source).suffix.lower()
        if (
            source in batch["inputs"]
            and ext in HEIF
            and source not in batch.get("references", {})
        ):
            title += " · Could not read this photo. Try a JPEG copy."
        elif source in batch["inputs"] and ext in PHOTOS | MOVIES:
            kind = ' class="held-photo"' if ext in PHOTOS else ""
            title = f'<a{kind} href="{source_url(source)}" target="_blank" rel="noreferrer">{title}</a>'
        entries.append(f"<li>{title} · {escape(issue['reason'])}</li>")
    correction = (
        '<a href="/roster">Correct roster</a> to recheck the same copies.'
        if editable_roster(batch, issues)
        else "Check the copies and batch file before starting a fresh review."
    )
    return (
        f"<aside><h2>Unsure</h2><p>Approval is on hold. {correction}</p><ul>"
        + "".join(entries)
        + "</ul></aside>"
    )


def puppy_section(pup):
    name = escape(pup["name"])
    treatment = "crop only" if pup["coat"] == "other" else pup["coat"] + " coat"
    parts = [
        (
            f'<section id="puppy-{pup["slug"]}" data-key="{pup["slug"]}" tabindex="-1"><div class="heading">'
            f"<h3>{pup['birthOrder']}. {name}</h3>"
            f'<span class="detail">{escape(pup["collarColor"])} collar · {escape(treatment)}</span></div>'
        )
    ]
    if "marker" in pup:
        marker = pup["marker"]
        url = source_url(marker)
        parts.append(
            f'<a class="id" href="{url}" target="_blank" rel="noreferrer">'
            f'<img src="review/{pup["thumbnail"]}" alt="">Private collar ID · {escape(marker)}</a>'
        )
    parts.append('<div class="grid" data-kind="photos">')
    for pic in pup["photos"]:
        url = "review/" + pic["edit"]
        source = escape(pic["source"])
        parts.append(
            f'<figure data-id="{pic["id"]}"><a href="{url}" target="_blank" rel="noreferrer">'
            f'<img src="{url}" alt="Full edit of {name}">{source}</a>'
            f'<label><input type="radio" required name="{pup["slug"]}" value="{pic["id"]}" '
            f'aria-label="Front photo for {name}, {source}">Front photo</label></figure>'
        )
    parts.append('</div><div class="grid" data-kind="videos">')
    for video in pup["videos"]:
        url = source_url(video["source"])
        source = escape(video["source"])
        parts.append(
            f'<figure data-id="{video["id"]}"><video controls playsinline preload="none" '
            f'aria-label="{name}, {source}" poster="review/{video["frame"]}" src="{url}"></video>'
            f'<a href="{url}" target="_blank" rel="noreferrer">{source}</a>'
            '<p class="clip"></p></figure>'
        )
    return "".join(parts) + "</div></section>"


def contact(batch, issues, token):
    parts = []
    folders = []
    has_clips = False
    for litter in batch["litters"]:
        folder = litter["photosFolder"]
        title = f"{folder_name(litter)} · Week {litter['week']}"
        note = folder.get("path") or folder["reason"]
        folders.append(f"<li>{escape(title)} · {escape(note)}</li>")
        parts.append(
            f"<h2>{escape(folder_name(litter))} · Week {litter['week']}</h2>"
            f'<p class="detail">{escape(litter["breed"])}</p>'
        )
        if photos_only(batch, litter):
            parts.append(
                "<p>Photos only for Mabel this week. No clips or playlist.</p>"
            )
        elif any(pup["videos"] for pup in litter["puppies"]):
            has_clips = True
        parts.extend(puppy_section(pup) for pup in litter["puppies"])
    return page(
        "contact.html",
        viewer=(HERE / "viewer.js").read_text(),
        date=batch["date"],
        issues=issue_list(batch, issues),
        hidden="hidden" if issues else "",
        content="\n".join(parts),
        folders="".join(folders),
        video_note=" Play each clip and put the card clip first." if has_clips else "",
        digest=token,
    )
