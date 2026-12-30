"""Build only an offline handoff. The published website and its data are never opened."""

import re
from pathlib import Path
from shutil import copyfile

from group import require, slug


def write_plans(out, review, batch, fronts, save):
    playlists, drive, cards = [], [], []
    for litter in batch["litters"]:
        dam, sire, number, week = (litter[k] for k in ("dam", "sire", "number", "week"))
        folder = f"{dam} {number} + {sire}"
        label = f"{folder} | Week {week}"
        base = f"Website Hub / Weekly Media Drops / Current Litters / {folder} / Week {week} / Photos"
        directory = (
            f"/images/puppies/{batch['date']}-week-{week}/{slug(dam + ' ' + sire)}"
        )
        gallery, puppies, clips = [], [], []
        for pup in litter["puppies"]:
            name, key = pup["name"], pup["slug"]
            photos = []
            for pic in sorted(
                pup["photos"], key=lambda item: item["id"] != fronts[key]
            ):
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
            gallery.append(photos[0])
            drive.append(
                {
                    "folder": f"{base} / Edited - {name}",
                    "files": ["public" + p for p in photos],
                }
            )
            clip_key = None
            for n, video in enumerate(pup["videos"], 1):
                video_id = f"{key}-week-{week}-{n}"
                if n == 1:
                    clip_key = video_id
                title = f"{name} | {label} | Red Ranch Dogs"
                if len(pup["videos"]) > 1:
                    title += f" | Clip {n}"
                clips.append(
                    {
                        "key": video_id,
                        "title": title,
                        "description": f"{name} is a {litter['breed']} puppy from {dam} and {sire}. Week {week} at Red Ranch Dogs.",
                        "source": video["source"],
                        "sha256": batch["inputs"][video["source"]],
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
                    "pendingVideoKey": clip_key,
                }
            )
        if clips:
            playlists.append({"title": label, "videos": clips})
        cards.append(
            {"litter": folder, "weeklyUpdateGallery": gallery, "puppies": puppies}
        )
    save(out / "01-youtube.json", {"playlists": playlists})
    save(out / "02-drive.json", drive)
    save(
        out / "03-cards.json",
        {
            "instructions": [
                "Verify all YouTube uploads, processing, visibility, playlist placement and puppy matches before applying any cards."
                if playlists
                else "No videos supplied.",
                "Use only verified URLs for youtube_video_url. No pendingVideoKey means leave the link unchanged.",
                "Replace or prepend only this week's photos and gallery entries. Preserve other weeks and all non-media fields.",
            ],
            "litters": cards,
        },
    )
