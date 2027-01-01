# Review website records offline

Run these commands from the website checkout with Node 22.12 or newer. They need no credentials or network access. Keep approved copies in the ignored folder `outputs/private/` on a local, unsynced disk. Keep all exports out of Git, public folders and deployments.

## Refresh the Website Hub comparison

1. Use a single independent snapshot of the Hub captured after the latest website data change. Keep all rows, the original header row, column order and empty cells. Save the four UTF-8 downloads in `outputs/private/hub/` using the names below. Use exactly one CSV or TSV per tab.
2. In that folder make a plain text file named `captured-at.txt`. Enter the actual capture time with its UTC offset, in the form `YYYY-MM-DDTHH:mm:ss-06:00` for Central standard time or `-05:00` for daylight time. UTC with `Z` also works. For separate downloads, use the earliest capture time. If unknown, get a new snapshot. Never use the time you copied the files or replace the snapshot with website-generated exports.
3. Run the comparison and readiness check together.

| Hub tab | CSV filename | TSV filename |
| --- | --- | --- |
| Puppy Tracker | puppy-tracker.csv | puppy-tracker.tsv |
| Litters | litters.csv | litters.tsv |
| Previous Litters | previous-litters.csv | previous-litters.tsv |
| Parent Dogs | parent-dogs.csv | parent-dogs.tsv |

```sh
npm run review:sheets:offline -- outputs/private/hub && npm run check:publish-ready
```

For an existing JSON snapshot, replace the folder argument with its file path. The top-level fields are `capturedAt` and `sheets`. Each exact tab name in `sheets` maps to an array of rows starting with headers, or an object containing that array in `values`.

Only the local `docs/SHEET_SYNC_REVIEW.md` report is replaced. Review its source, capture time, row counts and any flagged row numbers and website column names. The check ignores private note and family display values. It preserves the existing exceptions for additional Previous Litters rows and specifically reviewed missing parent links. It checks the website data fingerprint again at readiness. A pass covers the supplied copy only. It cannot establish current live Hub contents or authorize a sync or release.

A difference, stale capture or future time returns 1. Ask the Website owner to resolve the discrepancy before comparing again. Missing or malformed input returns 2 and leaves any previous report in place. Disregard that previous report for the failed attempt. Keep any approved regenerated report in its own commit.

## Review birth order without writing ranks

Use an existing Barn or CRM export of the complete birth roster, including all siblings. Use one or more JSON, CSV or TSV files. Keep only the necessary identity and birth fields. With no file the command counts the gaps.

```sh
npm run review:birth-order
npm run review:birth-order -- outputs/private/births.json
npm run review:birth-order -- outputs/private/barn.csv outputs/private/crm.json --links outputs/private/links.csv
```

- **Identity** requires the exact website `puppy_slug` and `litter_slug`, or a known source puppy ID. For IDs without a website match, supply a separately verified CSV with headers `puppyId,litterId,puppySlug,litterSlug`. Use one row per mapping. Barn `id` and `litter_id` and CRM `ops_puppy_id` and `ops_litter_id` are supported. Never infer identity from a name, collar or position.
- **Evidence** can be recorded positive `birth_order` values starting at 1, individual `birth_at` timestamps with offsets, or each puppy's `birth_date` (YYYY-MM-DD) and `birth_time` (24-hour Central time, HH:mm or HH:mm:ss). Camel case equivalents and `original_birth_at` are supported. Use recorded fields only. Leave unknown values empty. Never fill in a date from the litter or copy display order into a birth field.
- **JSON** accepts an array of puppy records, a `puppies` array, or `litters` containing nested `puppies`. An outer `tables` or `payload` object is supported. CSV and TSV need a header row and one puppy per row.

The dry run prints public slugs, evidence type, proposed ranks and exceptions. A time-based proposal requires a complete roster with distinct, nonoverlapping times. Missing siblings, conflicts, ties and ambiguous clock changes hold that litter for review. Exit 1 flags unresolved rows, missing input or a change to saved roster order. Exit 2 means the files or identifiers could not be verified. Ask Breeding Ops to check the underlying birth records and CRM to confirm disputed links. Even a clean result makes no changes. Keep the saved roster order until the owner verifies the proposals.
