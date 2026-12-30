"""Build only an offline handoff. The published website and its data are never opened."""

import re
from pathlib import Path
from shutil import copyfile

from group import require, slug


def folder_name(litter):
    return f"{litter['dam']} {litter['number']} + {litter['sire']}"


def ordered(pup, kind, choice):
    by_id = {item["id"]: item for item in pup[kind]}
    return [by_id[i] for i in choice[kind]]


def youtube(batch, order):
    playlists = []
    for litter in batch["litters"]:
        label = f"{folder_name(litter)} | Week {litter['week']}"
        breed = litter["breed"]
        videos, drafts = [], []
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
            if not clips:
                drafts.append({"slug": key, **caption})
            for n, video in enumerate(clips, 1):
                videos.append(
                    {
                        **caption,
                        "title": title + (f" | Clip {n}" if len(clips) > 1 else ""),
                        "key": f"{key}-week-{litter['week']}-{n}",
                        "source": video["source"],
                        "sha256": batch["inputs"][video["source"]],
                    }
                )
        playlists.append(
            {
                "title": label,
                "description": f"{breed} puppies from {litter['dam']} and {litter['sire']} at {litter['week']} weeks.",
                "videos": videos,
                "draftsWithoutClips": drafts,
            }
        )
    return {"status": "draft", "requiresUploadApproval": True, "playlists": playlists}


def write_plans(out, review, batch, order, save):
    drive, cards = [], []
    video_plan = youtube(batch, order)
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
            clip_key = f"{key}-week-{week}-1" if pup["videos"] else None
            puppies.append(
                {
                    "slug": key,
                    "birthOrder": pup["birthOrder"],
                    "mainPhoto": photos[0],
                    "weeklyPhotos": [
                        {"week": f"Week {week}", "folderHint": base, "photos": photos}
                    ],
                    "pendingVideoKey": clip_key,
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
                "Verify all YouTube uploads, processing, visibility, playlist placement and puppy matches before applying any cards."
                if any(p["videos"] for p in video_plan["playlists"])
                else "No clips supplied. Confirm the batch is photo-only before proceeding.",
                "Obtain separate publication approval after verifying the entire batch.",
                "Use only verified URLs for youtube_video_url. No pendingVideoKey means leave the link unchanged.",
                "Replace or prepend only this week's photos and gallery entries. Preserve other weeks and all non-media fields.",
            ],
            "litters": cards,
        },
    )
