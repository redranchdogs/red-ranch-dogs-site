# Weekly puppy media on a Mac

**[Start here for staff](Start%20here.txt)** is the one-page Finder guide. Staff can review and save selections. Only Adam confirms them.

This tool edits **local copies**. It has no uploader, account connection, website import or publish command. A YouTube plan is a dry run. Keep everything on a trusted, unsynced Mac outside public and shared folders.

## Start in Finder

1. Double-click **Review weekly media.command** here. Choose a folder of local copies for **one litter and one week**. A flat folder or a week with `Photos/` and `Videos/` works. Cancel leaves the folder alone.
2. Enter the parents, litter number, breed type, drop date in Central time and age in weeks. Add puppies **first born first** with verified collar colors and coat types. Choose **Review copies**. If the folder already has a `batch.json`, the tool reads that roster instead.
3. Compare each private collar ID with its group and play the clips. Click a photo for **Full size**. **Previous** and **Next** or the left and right keys stay with that puppy. Press Escape to close. To fill or change a front, choose **Use as front** on a forward-facing photo or check it in the grid. Use **Earlier** and **Later** for the remaining pictures and clips. The first clip is the card proposal.
4. If anything looks wrong, stop. **Unsure** blocks approval. Open a held photo to inspect it. For a typo in a manually entered roster, use **Correct roster**. For clips with a separate camera sequence, check the video, pick a puppy from that litter or choose **Leave out**, then choose **Review matches**. Both corrections recheck the same copies and start a new review. For changed files or a corrected `batch.json`, reopen the source folder. No ID is a front candidate. A missing preview, a stale tab or a failed save needs a reload and verification before continuing.
5. Only Adam should check the confirmation and choose **Approve selections**. Then choose **Prepare local files**. Neither action sends anything. Use **Verify local files** before relying on the result. On Mac the launcher also offers **Show in Finder** after preparation. A saved edit moves prior approval and output to `superseded/` and requires fresh approval, even after undoing the edit.

New reviews read the public puppy card from this checkout’s `src/data/litters.json` and `puppies.json` (`mainPhoto`, then `image`). If exactly one eligible photo matches the card for this drop and week by camera number, it moves to the front. The rest stay in order. Unmatched fronts stay blank. Two portraits for the same puppy with a shared camera number get separate review numbers in the prepared files. Resuming keeps saved choices. Prefilling never grants approval.

Keep Terminal open while reviewing. Press Control-C there when finished. To resume, launch again and choose the **saved review folder** shown on the page. Finder keeps normal reviews under **Red Ranch Weekly Media/Reviews** in your Mac home folder. Choosing the source copies starts fresh. Keep the copies in place. The tool rechecks their contents and the review, selections and tool version. Rebuild old reviews after a tool update. Local confirmation records a decision on a trusted computer without authenticating an account.

**Mabel is photo-only for December 28, 2026 through January 3, 2027 inclusive.** The drop date controls this rule. The tool omits her clips even when supplied and matched. It makes no playlist, draft captions, clip copies or video keys for her that week. Other litters still get their own dry runs if they have clips.

## One-time setup

Use Python 3.12, NumPy and Pillow. Videos also need local ffmpeg. The launcher uses the environment below or an existing offline uv cache. To set up a new checkout from its root with Python 3.12 installed, run these commands.

```sh
python3.12 -m venv outputs/media-env
outputs/media-env/bin/python -m pip install -r tools/weekly-media/requirements.txt
```

The page listens only on a random port on `127.0.0.1`. The launcher opens the default browser and prints the local address. Opening the saved HTML file directly leaves editing disabled. Camera files, ID shots, receipts, paths and video originals are private. Keep them outside Git, synced folders and the site. The launcher rejects standard macOS cloud and shared paths. It cannot identify every sync service. Checkout-local test inputs under `outputs/` keep reviews in ignored `outputs/weekly-media/`. Reserve that location for synthetic fixtures because a website development server could serve checkout files.

## Batch files and matching

For multiple litters, put one folder per litter next to `batch.json`. Each contains only that week’s copies. Supply each litter’s `birthDate` for oldest-first display, listing same-day litters in verified birth order. Older rosters without dates work when ages are distinct. A one-litter batch can use `"folder": "."` for media right next to the roster.

```json
{
  "date": "2026-12-30",
  "litters": [{
    "dam": "Hazel", "number": 2, "sire": "Oak", "birthDate": "2026-12-02",
    "folder": "Hazel 2 + Oak", "week": 4, "breed": "Mini Goldendoodle",
    "puppies": [
      {"name": "Dot", "birthOrder": 1, "collarColor": "Blue", "coat": "red"},
      {"name": "Zig", "birthOrder": 2, "collarColor": "Orange", "coat": "cream"}
    ],
    "collarIds": "auto"
  }]
}
```

- Use JPEG, PNG or Mac HEIC/HEIF photos and MOV, MP4 or M4V clips. A collar photo starts each group and the next collar photo ends it. Camera numbers link photos and clips across subfolders. Use the original clip link if the browser cannot play a format. Never approve a clip you cannot verify.
- For iPhone stills the Mac uses its built-in `sips` converter. It removes temporary PNGs after editing and keeps private JPEG references for IDs and held photos. If a file cannot be read, use a JPEG copy and start again. A Live Photo's matching MOV with the same number needs a separate clip decision.
- Auto detection looks for narrow blue, green, purple, orange, pink and black ribbons. Lighting and other objects can mislead it. Weak, mixed, conflicting or repeated matches are held. For missed boundaries supply one verified path per puppy, such as `"collarIds": {"Photos/IMG_0001.JPG": "Blue", "Photos/IMG_0005.JPG": "Orange"}`. An explicit color cannot override conflicting or ambiguous evidence.
- For another camera, verify clips first and use `"videoColors": {"Videos/clip.mov": "Blue"}`. Drop unwanted media with `"exclude": ["Photos/IMG_0003.JPG"]`. Mixed prefixes, tied numbers, jumps over 100 or a counter rollover need a confirmed `captureOrder` list of relative paths. Include every ID and sequence file once. Omit separately matched clips and excluded files.
- Photos use the widest centered 4∶5 crop by default. Optional `crops` keys are relative paths. Values may specify `y0` (top), `cx` (horizontal center), `width` and `faceOriginal` (left, top, right, bottom) as upright original fractions. White and cream faces default to the upper middle of the crop.
- Red gets one even edit across the entire crop at gamma 0.82 and saturation 1.12, without a coat cutout. White and cream retain the separate 0.920 highlight target and detail treatment. Choose **Other** (`other` in a roster) for crop and resize only, without either color treatment. Output is 1120 × 1400 sRGB JPEG under 400 KiB without EXIF. An optional puppy `slug` overrides the default from dam and puppy name.

## Optional Drive folder check

You can prepare local copies with no index. **Check Drive folders** shows where a private index points or what needs checking. A blank destination never means to create a new folder.

If you already have a verified private folder index, put a **copy** named `drive-folder-index.json` in the top folder of the drop. Enter the exact website litter slug in the form or supply `litterSlug` in each litter in `batch.json`. A batch can also give a verified `driveRootId` to follow a renamed litter. A slug and ID that point to different entries need review. No match is made by parent names, folder labels or URLs.

The index uses the website folder planner's format. This example is fictional.

```json
{
  "verifiedOn": "2026-12-29",
  "litterParents": {"current": "example_current_id", "previous": "example_previous_id"},
  "litters": {
    "hazel-oak-december": {
      "id": "example_root_id", "parentId": "example_current_id", "name": "Hazel 2 + Oak",
      "weeks": {"Week 4": {"id": "example_week_id", "photosId": "example_photos_id", "videosId": "example_videos_id"}}
    }
  }
}
```

Only the exact litter, known parent, week and Photos IDs establish a reference. Current or Previous comes from the parent ID. Stale paths are ignored. Missing, repeated or conflicting IDs leave the destination out of the plan. Check the snapshot date and confirm the Photos ID before any separate use. Changing the index requires a fresh review.

## What stays on this Mac

Use **First missing front** to jump to the next puppy still awaiting a choice. Open **Preview YouTube playlists** under **Local files** for the current titles, breed descriptions and clip order. It updates after each save and is hidden when there are no eligible clips.

A clean review has initial titles and descriptions in `review/youtube-drafts.json`. The approved order is in `prepared/` after preparation. Use only the current verified files.

- `01-youtube.json` is a dry run with one playlist per litter and week with clips, breed-specific descriptions, clip order and checksums. `private-clips/` holds numbered copies by puppy. Originals can include private metadata.
- `02-drive.json` lists local copies in `drive/<Dam> <number> + <Sire>/Week N/Photos/Edited - <Name>/`. Numeric prefixes preserve photo order. The separate `photosFolder` field records a private indexed reference or a reason to check it. The local name does not verify a Drive destination.
- `03-cards.json` is a blocked proposal with fronts first and a local `public/images/puppies/` tree. Preserve existing video links for photo-only puppies. Any publication is separate and outside this tool.
- `receipt.json` records approval and file checksums. Verification checks each output against the approved inputs without copying the videos again. A changed file or receipt blocks verification and Finder access. To set the work aside, stop the server and keep the review folder separate from future work. No live rollback is needed.

## Terminal and tests

From the checkout root, the following commands open a folder without Finder or serve a saved review. The second command uses the folder created by the first.

```sh
copies="$HOME/Red Ranch Weekly Media/Drops/Week 4"
review="$HOME/Red Ranch Weekly Media/Reviews/Week 4"
outputs/media-env/bin/python tools/weekly-media review "$copies" "$review"
outputs/media-env/bin/python tools/weekly-media serve "$review"
```

An uncertain review returns exit 2 and is still viewable. For CLI approval, the confirmation checkbox reveals **Approval code for Terminal**. Use that exact code for `approve` before `prepare`.

```sh
outputs/media-env/bin/python tools/weekly-media approve "$review" 'PASTE-CODE-HERE'
outputs/media-env/bin/python tools/weekly-media prepare "$review"
```

With the repository’s Node dependencies, Playwright Chromium and ffmpeg installed, run `outputs/media-env/bin/python tools/weekly-media/test_media.py -v`. Add `--webkit` to repeat with Playwright WebKit. The synthetic playback checks use ffmpeg with VP9 for Chromium and H.264 for WebKit. Tests generate fictional media, decisions and approvals in ignored temporary folders.

Run `npm run build`, then `node tools/weekly-media/check_public_build.mjs` to check built pages, filenames and text bundles for private review references. This checks recognizable tool markers and cannot identify a renamed private photograph by sight. Keep all real media out of the checkout.
