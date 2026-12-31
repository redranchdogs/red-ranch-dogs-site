"""Read a local copy of the private folder index. No Drive client or writes."""

import re
from collections import Counter
from datetime import date

INDEX = "drive-folder-index.json"


def valid_id(value):
    return isinstance(value, str) and re.fullmatch(r"[A-Za-z0-9_-]{10,100}", value)


def check_index(index):
    """One ID cannot identify two roots, weeks, media folders or parent groups."""
    if not isinstance(index, dict):
        raise TypeError
    parents = index.get("litterParents", {})
    if not isinstance(parents, dict):
        raise TypeError
    ids = [parents.get("current"), parents.get("previous")]
    for group in ("litters", "parents"):
        entries = index.get(group, {})
        if not isinstance(entries, dict):
            raise TypeError
        for entry in entries.values():
            if not isinstance(entry, dict) or not isinstance(
                entry.get("weeks", {}), dict
            ):
                raise TypeError
            ids.append(entry.get("id"))
            for week in entry.get("weeks", {}).values():
                if not isinstance(week, dict):
                    raise TypeError
                ids.extend(week.get(k) for k in ("id", "photosId", "videosId"))
    known = [value for value in ids if valid_id(value)]
    if len(known) != len(set(known)):
        raise ValueError
    if "verifiedOn" in index:
        day = index["verifiedOn"]
        if not isinstance(day, str) or date.fromisoformat(day).isoformat() != day:
            raise ValueError


def unconfirmed(reason):
    return {"status": "review", "reason": reason}


def resolve(index, litter):
    roots = index.get("litters", {})
    root = roots.get(litter.get("litterSlug"))
    if "driveRootId" in litter:
        key = litter["driveRootId"]
        if not valid_id(key) or (root is not None and root.get("id") != key):
            return unconfirmed("Invalid or conflicting litter folder ID.")
        root = next((r for r in roots.values() if r.get("id") == key), None)
    if not root or not valid_id(root.get("id")):
        return unconfirmed("Check the litter slug and folder ID in the private index.")

    parent = root.get("parentId")
    parents = index.get("litterParents", {})
    name = root.get("name")
    if (
        not valid_id(parent)
        or parent not in (parents.get("current"), parents.get("previous"))
        or not isinstance(name, str)
        or name.strip() in ("", ".", "..")
        or not name.isprintable()
        or "/" in name
        or "\\" in name
    ):
        return unconfirmed("Check the litter folder name and parent ID.")
    location = (
        "Current Litters" if parent == parents.get("current") else "Previous Litters"
    )
    label = f"Week {litter['week']}"
    week = root.get("weeks", {}).get(label, {})
    if not valid_id(week.get("id")) or not valid_id(week.get("photosId")):
        return unconfirmed(f"Check the {label} and Photos folder IDs.")
    # This identifies only the Photos parent. An edited subfolder is a local
    # label, never a verified destination or a request to create a folder.
    return {
        "status": "indexed",
        "verifiedOn": index.get("verifiedOn"),
        "rootId": root["id"],
        "weekId": week["id"],
        "photosId": week["photosId"],
        "path": f"Website Hub / Weekly Media Drops / {location} / {name.strip()} / {label} / Photos",
    }


def map_folders(root, inputs, litters, load):
    """Pin the exact input snapshot to the review, including an optional index."""
    if INDEX not in inputs:
        for litter in litters:
            litter["photosFolder"] = unconfirmed("No private folder index supplied.")
        return
    try:
        index = load(root / INDEX)
        check_index(index)
    except (TypeError, ValueError, OSError):
        for litter in litters:
            litter["photosFolder"] = unconfirmed(
                "Invalid index or duplicate folder IDs."
            )
        return
    matches = [resolve(index, litter) for litter in litters]
    counts = Counter(m["photosId"] for m in matches if m["status"] == "indexed")
    for litter, match in zip(litters, matches, strict=True):
        if counts[match.get("photosId")] > 1:
            match = unconfirmed("Two litters point to the same Photos folder.")
        litter["photosFolder"] = match
