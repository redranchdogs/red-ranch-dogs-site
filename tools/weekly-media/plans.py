"""Build only an offline handoff. The published website and its data are never opened."""

import re
from collections import Counter
from pathlib import Path

from group import photos_only, require, slug


def folder_name(litter):
    return f"{litter['dam']} {litter['number']} + {litter['sire']}"


def camera_stem(source):
    # Only camera numbers survive across reviews. Never expose arbitrary filenames.
    camera = re.fullmatch(r"img[_-]([0-9]+)", Path(source).stem.lower())
    return f"img-{camera[1]}" if camera else None


def photo_url(batch, litter, key, stem):
    week = litter["week"]
    parents = slug(litter["dam"] + " " + litter["sire"])
    return f"/images/puppies/{batch['date']}-week-{week}/{parents}/{key}-week-{week}-{stem}.jpg"


def ordered(pup, kind, choice):
    by_id = {item["id"]: item for item in pup[kind]}
    return [by_id[i] for i in choice[kind]]


def youtube(batch, order):
    playlists = []
    for litter in batch["litters"]:
        if photos_only(batch, litter):
            continue
        label = f"{folder_name(litter)} | Week {litter['week']}"
        breed = litter["breed"]
        videos = []
        for pup in litter["puppies"]:
            key, name = pup["slug"], pup["name"]
            clips = ordered(pup, "videos", order[key])
            title = f"{name} | {label} | Red Ranch Dogs"
            caption = {
                "title": title,
                "description": (
                    f"{name} is a {breed} puppy from {litter['dam']} and {litter['sire']}. "
                    f"Week {litter['week']} at Red Ranch Dogs."
                ),
            }
            for n, video in enumerate(clips, 1):
                videos.append(
                    {
                        **caption,
                        "puppy": key,
                        "birthOrder": pup["birthOrder"],
                        "title": title + (f" | Clip {n}" if len(clips) > 1 else ""),
                        "key": f"{key}-week-{litter['week']}-{n}",
                        "source": video["source"],
                        "sha256": batch["inputs"][video["source"]],
                    }
                )
        if not videos:
            continue
        playlists.append(
            {
                "title": label,
                "description": f"{breed} puppies from {litter['dam']} and {litter['sire']}. Week {litter['week']} at Red Ranch Dogs.",
                "videos": videos,
            }
        )
    return {"status": "dry-run", "uploadEnabled": False, "playlists": playlists}


def plan_clips(batch, video_plan, copies):
    """Keep ordered originals private and separate from the website JPEGs."""
    by_puppy = {
        pup["slug"]: (folder_name(litter), litter["week"], pup["name"])
        for litter in batch["litters"]
        for pup in litter["puppies"]
    }
    for playlist in video_plan["playlists"]:
        for index, video in enumerate(playlist["videos"], 1):
            folder, week, name = by_puppy[video["puppy"]]
            source = Path(batch["root"]) / video["source"]
            path = (
                Path("private-clips")
                / folder
                / f"Week {week}"
                / "Videos"
                / f"{video['birthOrder']:02d} - {name}"
                / f"{index:02d} - {name}{source.suffix.lower()}"
            )
            require(path not in copies, "Video filename collision")
            copies[path] = source
            video["localFile"] = path.as_posix()


def handoff(review, batch, order):
    """Describe every file from the approved order without writing media."""
    drive, cards = [], []
    copies = {}
    video_plan = youtube(batch, order)
    plan_clips(batch, video_plan, copies)
    first_clips = {}
    for playlist in video_plan["playlists"]:
        for video in playlist["videos"]:
            first_clips.setdefault(video["puppy"], video["key"])
    for litter in batch["litters"]:
        week = litter["week"]
        folder = folder_name(litter)
        gallery, puppies = [], []
        for pup in litter["puppies"]:
            name, key = pup["name"], pup["slug"]
            photos = []
            dest = Path(folder) / f"Week {week}" / "Photos" / f"Edited - {name}"
            files = []
            counters = Counter(camera_stem(pic["source"]) for pic in pup["photos"])
            for n, pic in enumerate(ordered(pup, "photos", order[key]), 1):
                require(pic["source"] != pup["marker"], "Cannot stage a collar ID")
                # Never arbitrarily award a repeated camera number to the first
                # image in the list. Use the unique review IDs for both edits.
                stem = camera_stem(pic["source"])
                if stem is None or counters[stem] > 1:
                    stem = f"photo-{pic['id']}"
                url = photo_url(batch, litter, key, stem)
                target = Path("public" + url)
                require(target not in copies, "Website filename collision")
                copies[target] = review / pic["edit"]
                photos.append(url)
                relative = dest / f"{n:02d} - {name} - Week {week} - {stem}.jpg"
                local = Path("drive") / relative
                require(local not in copies, "Drive filename collision")
                copies[local] = review / pic["edit"]
                files.append(relative.as_posix())
            gallery.append(photos[0])
            drive.append(
                {
                    "localFolder": dest.as_posix(),
                    "photosFolder": litter["photosFolder"],
                    "birthOrder": pup["birthOrder"],
                    "files": files,
                }
            )
            puppies.append(
                {
                    "slug": key,
                    "birthOrder": pup["birthOrder"],
                    "mainPhoto": photos[0],
                    "weeklyPhotos": [{"week": f"Week {week}", "photos": photos}],
                    "pendingVideoKey": first_clips.get(key),
                }
            )
        cards.append(
            {"litter": folder, "weeklyUpdateGallery": gallery, "puppies": puppies}
        )
    documents = {
        "01-youtube.json": video_plan,
        "02-drive.json": drive,
        "03-cards.json": {
            "status": "blocked",
            "requiresPublishApproval": True,
            "requiredVideoKeys": [
                video["key"]
                for playlist in video_plan["playlists"]
                for video in playlist["videos"]
            ],
            "instructions": [
                "Dry run only. No videos or playlists have been uploaded."
                if first_clips
                else "Photo-only batch. Preserve all existing video links.",
                "Obtain separate publication approval after verifying the entire batch.",
                "Use only verified URLs for youtube_video_url. No pendingVideoKey means leave the link unchanged.",
                "Replace or prepend only this week's photos and gallery entries. Preserve other weeks and all non-media fields.",
            ],
            "litters": cards,
        },
    }
    return documents, copies
