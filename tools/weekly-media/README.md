# Weekly puppy media

Run from the repository root with Python 3.12, NumPy and Pillow. Video previews also need a local `ffmpeg` executable. No credentials or network access are used by the tool.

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
```

Open `outputs/week-4/contact.html` locally in a browser. The review contains private ID references, full-size edited photos, video frames and links to the original clips. Select the cutest forward-facing photo for each puppy. Nothing is preselected. Check the matches, framing and clips before confirming. Only Adam should confirm and generate the code.

If anything needs attention, fix the working copies or configuration and run `review` with a **new output directory**. Exit 2 with a contact sheet means the issues in `review/needs-a-person.json` block approval. A failed command never grants approval. Keep all generated directories outside the checkout or under its ignored `outputs/`.

## Matching and edits

- Use JPEG or PNG photos and MOV, MP4 or M4V clips. List one ID photo per puppy by relative path with an observed color or `"auto"`. A separate `"collarIds": "auto"` setting can discover clear blue, green and purple ID shots across the drop. It looks for a tall, saturated ribbon near the center. It can miss a ribbon or mistake another object for one. Use explicit ID paths and verified colors for other collars, especially warm and dark colors. Check that every ID appears only as an internal reference.
- Each ID starts a group ending at the next ID. Color chooses the puppy. Camera numbers set capture order across photos and videos, even in separate subfolders. Mixed prefixes, tied numbers, jumps over 100 or a counter rollover need a verified `captureOrder` array of relative paths. Include all ID shots and sequence files once. For clips from a separate camera, supply `"videoColors": {"Videos/clip.mov": "Blue"}` after checking their identities. Omit these and any `exclude` entries from `captureOrder`. Use `"exclude": ["Photos/IMG_0003.JPG"]` to drop unwanted pictures or clips.
- The default is the widest centered 4∶5 crop. Optional `crops` use upright original fractions for top `y0`, horizontal center `cx`, `width` and `faceOriginal` (left, top, right, bottom). For white or cream coats, the face box defaults to the upper middle of the crop. Adjust off-center faces during review.
- Red uses the complete crop with the Dec 30 global edit, gamma 0.82 and saturation 1.12. White and cream use the separate 0.920 highlight target, tone and detail treatment. The output is 1120 × 1400 sRGB JPEG under 400 KiB with EXIF removed. A puppy's optional `slug` overrides the default derived from dam and name.

## Record and prepare

Use the code from Adam's confirmed sheet. Run these as distinct steps.

```sh
outputs/media-env/bin/python tools/weekly-media approve outputs/week-4 'PASTE-CODE-HERE'
outputs/media-env/bin/python tools/weekly-media prepare outputs/week-4
```

The code binds the chosen fronts to that specific review. The write-once `approval.json` records Adam's confirmation, time, review digest and picks. This is a local acknowledgment on a trusted computer. It does not authenticate a user account. The tool checks the original files, configuration, tool code, edits, frames, assignments and contact sheet again before preparing anything. It ignores Finder's `.DS_Store`. Rerun `prepare` before using an existing handoff to verify its contents. Discard stale results and review again after any changes.

`prepared/` contains a checksum receipt, website JPEGs under `public/images/puppies/` and three local plans in birth order.

1. `01-youtube.json` lists one playlist per litter with videos for that week, source paths relative to the drop, file hashes, titles and breed descriptions. The first clip for each puppy is the proposed card clip.
2. `02-drive.json` maps the edited JPEGs to `<Dam> <number> + <Sire> / Week N / Photos / Edited - <Name>`.
3. `03-cards.json` proposes the front photo first, one weekly photo entry and a gallery addition. Verify the entire YouTube batch and resolve each pending key to its actual video URL before applying any card changes separately. Preserve earlier weeks and unrelated fields.

There is no upload, publishing, sheet update or live data command. Keep the private review and approval records out of public directories. Run synthetic tests with `outputs/media-env/bin/python tools/weekly-media/test_media.py -v`.
