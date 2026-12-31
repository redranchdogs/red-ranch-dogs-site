# Weekly puppy media

Run from the repository root with Python 3.12, NumPy and Pillow on macOS or Linux. Video previews also need a local `ffmpeg` executable. The review server listens only on this computer. The tool uses no accounts or external services.

```sh
python3.12 -m venv outputs/media-env
outputs/media-env/bin/python -m pip install -r tools/weekly-media/requirements.txt
```

## One review per drop

Put working copies in a private, unsynced folder. Keep the originals. The example uses `outputs/drop/batch.json` and the sibling directory `outputs/drop/Hazel 2 + Oak/` containing this week's `Photos/` and `Videos/`. Both flat and nested media work. Each litter needs its own folder and a verified roster. Add additional litters to the same list.

```json
{
  "date": "2026-12-30",
  "litters": [{
    "dam": "Hazel", "number": 2, "sire": "Oak",
    "folder": "Hazel 2 + Oak", "week": 4, "breed": "Mini Goldendoodle",
    "puppies": [
      {"name": "Dot", "birthOrder": 1, "collarColor": "Blue", "coat": "red"},
      {"name": "Zig", "birthOrder": 2, "collarColor": "Orange", "coat": "cream"}
    ],
    "collarIds": {"Photos/IMG_0001.JPG": "auto", "Photos/IMG_0005.JPG": "Orange"},
    "crops": {"Photos/IMG_0006.JPG": {"y0": 0.075, "faceOriginal": [0.23, 0.42, 0.63, 0.64]}}
  }]
}
```

```sh
outputs/media-env/bin/python tools/weekly-media review outputs/drop outputs/week-4
outputs/media-env/bin/python tools/weekly-media serve outputs/week-4
```

Open the printed loopback URL on this computer. Use a private, trusted machine. Stop the server with Control-C when done. Opening the generated HTML file directly leaves editing disabled.

1. Check the private ID reference against each group in birth order. Open each edit at full size and play each clip. ID shots have no selection controls.
2. Choose the cutest forward-facing portrait for each puppy. Nothing starts selected. The front moves to first place. Pick another portrait to replace it.
3. Use Earlier and Later for other photos and for clips within that puppy. The first clip is the proposed card video. Changes save locally and survive reloads. A stale tab must reload before making changes.
4. Only Adam should confirm and generate the approval code. If the server reports a save failure, reload and verify the choices before using any code.

An **Unsure** section or exit 2 blocks approval. Check `review/needs-a-person.json`, correct the working copies or configuration and run `review` in a new directory. Keep reviews outside the checkout or under ignored `outputs/`.

## Matching and edits

- Use JPEG or PNG photos and MOV, MP4 or M4V clips. List one ID per puppy by relative path with an observed color or `"auto"`. Alternatively, `"collarIds": "auto"` searches for narrow blue, green, purple, orange, pink and black ribbons. Color and shape are cues. Lighting, partial ribbons and other objects can mislead the detector, so verify every boundary. Use explicit paths and verified colors for missing detections. Weak, mixed, conflicting and repeated matches stop the group. A missing group count holds the litter. Never use an ID as a portrait.
- Each ID starts a group ending at the next ID. Color chooses the puppy. Camera numbers set capture order across photos and videos, even in separate subfolders. Mixed prefixes, tied numbers, jumps over 100 or a counter rollover need a verified `captureOrder` array of relative paths. Include all ID shots and sequence files once. For clips from a separate camera, supply `"videoColors": {"Videos/clip.mov": "Blue"}` after checking their identities. Omit these and any `exclude` entries from `captureOrder`. Use `"exclude": ["Photos/IMG_0003.JPG"]` to drop unwanted pictures or clips.
- The default is the widest centered 4∶5 crop. Optional `crops` use upright original fractions for top `y0`, horizontal center `cx`, `width` and `faceOriginal` (left, top, right, bottom). For white or cream coats, the face box defaults to the upper middle of the crop. Adjust off-center faces during review.
- Red uses the complete crop with the Dec 30 global edit, gamma 0.82 and saturation 1.12. White and cream use the separate 0.920 highlight target, tone and detail treatment. The output is 1120 × 1400 sRGB JPEG under 400 KiB with EXIF removed. A puppy's optional `slug` overrides the default derived from dam and name.

## Record and prepare

Use the code from Adam's confirmed sheet. Run these as distinct steps.

```sh
outputs/media-env/bin/python tools/weekly-media approve outputs/week-4 'PASTE-CODE-HERE'
outputs/media-env/bin/python tools/weekly-media prepare outputs/week-4
```

The code covers the review, revision, fronts and full photo and video order. This is local confirmation on a trusted computer. It does not authenticate an account. A saved change retires `approval.json` and any prepared files to `superseded/`. Undoing the change still requires a fresh code and approval. Never use superseded outputs.

Before using the files, rerun `prepare`. It verifies inputs, configuration, tool files, edits, frames, assignments, choices, approval and the prepared receipt. Finder’s `.DS_Store` is ignored. If verification fails, stop and create a fresh review. Old static reviews require regeneration.

## Local handoff

A clean review includes initial captions in `review/youtube-drafts.json`. After local approval, use only the current `prepared/` output. It contains the receipt, website JPEGs in `public/images/puppies/`, a Drive folder tree and three plans in birth order.

1. `01-youtube.json` uses the approved clip order with source paths, checksums, titles, breed descriptions and one playlist per litter per week. Caption drafts without clips are separate. Obtain approval for Marketing to upload. Verify every clip’s identity, processing, visibility, playlist and URL before card publication.
2. `02-drive.json` lists files relative to `drive/` under `<Dam> <number> + <Sire>/Week N/Photos/Edited - <Name>/`. Numeric prefixes preserve the selected order when sorted by name. Keep private materials outside family-facing folders.
3. `03-cards.json` is blocked pending separate publication approval. Resolve every required video key first. For a photo-only batch, confirm that scope and preserve existing links. The proposed gallery and weekly photos put each chosen front first. Preserve other weeks and unrelated data.

The tool cannot upload, publish, update Sheets or change live data. For synthetic tests install the repository’s Node dependencies, Playwright Chromium and ffmpeg, then run `outputs/media-env/bin/python tools/weekly-media/test_media.py -v`.
