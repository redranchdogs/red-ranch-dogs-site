# Weekly media folders

Start in `Website Hub / Weekly Media Drops`. New litter folders use `<Dam> <litter number> + <Sire>`. Each `Week N` contains `Photos` and `Videos`. Some older litters also have `Newborn Photos` or edited-photo subfolders.

On December 29, 2026, **Current Litters** held `Luna Rose 1 + Sundance`, `Mabel 1 + Bram` and `Maisie 1 + Wyatt Earp`. **Previous Litters** included `Birdie + Waylon`, `Daisy + Waylon` and `Whitley + Wyatt`. Keep the May `Whitley 1 + Waylon` folder separate from November's `Whitley + Wyatt`. Existing folder names can omit a number or shorten a sire's name. Moving a folder leaves the litter's website status unchanged.

## Check a folder

1. Open the litter by its verified Drive ID. Confirm the parent, pairing, birth date when known and week contents. A link to edited photos may be several levels below the litter.
2. Keep the website slug and folder ID stable across a rename or move. Refresh the name and parent in the local index and update the human-readable hints. Use the litter root for `photoFolderHint` and the actual source folder for each puppy's `folderHint`.
3. Run `npm run drive:media-folders` for litters or `npm run drive:folders` to include parent dogs. Read `outputs/drive-folder-plan.tsv` locally. Each indexed ID appears once, even when multiple sources reference it. The index date records the last metadata check. Confirm a folder in Drive before using it.

The planner runs offline. A missing or conflicting ID produces a review row. A name, path or URL alone never authorizes creation. The old `:write` commands still produce the report, refuse Drive writes and return a nonzero exit code. The previous bridge could create duplicates by walking names.

`npm run photos:rehearsal`, `npm run photos:packet` and the weekly roster use the same index. A next-week photo path requires IDs for the litter, week and Photos folder. If a folder is missing, verify it in Drive before updating the index. A blank path is not a request to create anything.

## Private index

Keep verified IDs outside Git and the public site. Use `outputs/drive-folder-index.json` in this checkout or pass `npm run drive:folders -- --index=/private/path/index.json`. Refresh `name`, `parentId` and `verifiedOn` from read-only Drive metadata after a rename or move. The parent ID decides which location to display. An unknown parent requires review.

Keys are website slugs. An archive normally uses the slug in its href. Set `previousHref` when the archive uses a different route. Parent dog entries use the parent slug, folder ID and path. The following example uses fictional IDs.

```json
{
  "verifiedOn": "2026-12-29",
  "litterParents": { "current": "example_current_id", "previous": "example_previous_id" },
  "litters": {
    "fern-oak": {
      "id": "example_root_id",
      "name": "Fern 1 + Oak",
      "parentId": "example_current_id",
      "previousHref": "/fern-oak-archive",
      "weeks": {
        "Week 1": {
          "id": "example_week_id",
          "photosId": "example_photos_id",
          "videosId": "example_videos_id"
        }
      }
    }
  },
  "parents": {}
}
```
