"""Build only an offline handoff. The published website and its data are never opened."""

import re
from hashlib import file_digest
from pathlib import Path
from shutil import copyfile

from group import photos_only, require, slug


def folder_name(litter):
    return f"{litter['dam']} {litter['number']} + {litter['sire']}"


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


def copy_clips(out, batch, video_plan):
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
            target = out / path
            target.parent.mkdir(parents=True, exist_ok=True)
            copyfile(source, target)
            with target.open("rb") as stream:
                require(
                    file_digest(stream, "sha256").hexdigest() == video["sha256"],
                    "Clip changed during preparation",
                )
            video["localFile"] = path.as_posix()


def write_plans(out, review, batch, order, save):
    drive, cards = [], []
    video_plan = youtube(batch, order)
    copy_clips(out, batch, video_plan)
    first_clips = {}
    for playlist in video_plan["playlists"]:
        for video in playlist["videos"]:
            first_clips.setdefault(video["puppy"], video["key"])
    for litter in batch["litters"]:
        dam, sire, week = (litter[k] for k in ("dam", "sire", "week"))
        folder = folder_name(litter)
        base = f"Website Hub / Weekly Media Drops / Current Litters / {folder} / Week {week} / Photos"
        directory = (
            f"/images/puppies/{batch['date']}-week-{week}/{slug(dam + ' ' + sire)}"
        )
        gallery, puppies = [], []
        for pup in litter["puppies"]:
            name, key = pup["name"], pup["slug"]
            photos = []
            dest = Path(folder) / f"Week {week}" / "Photos" / f"Edited - {name}"
            files = []
            for n, pic in enumerate(ordered(pup, "photos", order[key]), 1):
                require(pic["source"] != pup["marker"], "Cannot stage a collar ID")
                # Keep camera numbers, never arbitrary filenames, in public paths.
                camera = re.fullmatch(
                    r"img[_-]([0-9]+)", Path(pic["source"]).stem.lower()
                )
                stem = "img-" + camera[1] if camera else f"photo-{pic['id']}"
                url = f"{directory}/{key}-week-{week}-{stem}.jpg"
                target = out / ("public" + url)
                target.parent.mkdir(exist_ok=True, parents=True)
                require(not target.exists(), "Website filename collision")
                copyfile(review / pic["edit"], target)
                photos.append(url)
                relative = dest / f"{n:02d} - {name} - Week {week} - {stem}.jpg"
                local = out / "drive" / relative
                local.parent.mkdir(parents=True, exist_ok=True)
                require(not local.exists(), "Drive filename collision")
                copyfile(target, local)
                files.append(relative.as_posix())
            gallery.append(photos[0])
            drive.append(
                {
                    "folder": f"{base} / Edited - {name}",
                    "birthOrder": pup["birthOrder"],
                    "files": files,
                }
            )
            puppies.append(
                {
                    "slug": key,
                    "birthOrder": pup["birthOrder"],
                    "mainPhoto": photos[0],
                    "weeklyPhotos": [
                        {"week": f"Week {week}", "folderHint": base, "photos": photos}
                    ],
                    "pendingVideoKey": first_clips.get(key),
                }
            )
        cards.append(
            {"litter": folder, "weeklyUpdateGallery": gallery, "puppies": puppies}
        )
    save(out / "01-youtube.json", video_plan)
    save(out / "02-drive.json", drive)
    save(
        out / "03-cards.json",
        {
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
    )
