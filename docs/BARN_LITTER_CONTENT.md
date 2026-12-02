# Barn litter publishing

The website can build its existing litter and puppy pages from a Barn export. The first rehearsal uses Whitley and Waylon's November 2026 litter and its nine existing puppy pages. The [Whitley fixture](../contracts/litter-content/whitley-fixture.json) uses the names, collars, sexes, and 27 Week 3 photos already in the website repository, including the 12 updated portraits for Sutton, Liberty, Crosby, and Astor. It represents the proposed export format for local testing.

## What the website reads

- Barn supplies the reviewed puppy names, collars, sexes, weekly photos, individual YouTube videos, and litter YouTube playlist.
- The website supplies the existing public page addresses, design, breed, parent details, and its approved public listing information. Pricing, availability, reservations, and go-home timing stay in the existing ownership workflow.
- The first photo from a puppy's latest week becomes its cover photo. The litter gallery shows one cover per puppy with photos in the latest week. Earlier weeks remain on each puppy's profile.
- The release build reads all selected litters once. If the export is unavailable, stale, incomplete, or fails validation, the build stops before replacing the previous deployment. The normal website build uses the checked-in content.

## Export agreement for the Barn owner

Serve the export at a dedicated read-only HTTPS URL. The website sends a bearer token and repeats the `litter` query parameter for each approved slug, for example `?litter=whitley-waylon-november-2026`.

Return JSON with `version: 1`, `generatedAt` as a UTC timestamp with milliseconds, and `litters` containing the requested set. The export must be created within the last 24 hours.

| Record | Fields |
| --- | --- |
| Litter | `slug`, `approvedForWebsite: true`, `puppies`, optional `youtubePlaylistId` |
| Puppy | `slug`, `approvedForWebsite: true`, `name`, `collar`, `sex` (`female` or `male`), `weeks`, optional `youtubeVideoId` |
| Photo week | `week` as a positive week number, `photos` as a list of public image paths, cover photo first |

The two approval flags represent the explicit Barn review of the litter and each puppy's public data, including every media reference. A photo can use a checked-in file under `/images/puppies/` or `/images/litters/`, or an unsigned HTTPS image on a reviewed public media host. An empty `weeks` list is allowed while approved photos are pending. Use playable public YouTube IDs for videos and playlists.

Use the exact public website slugs and include the full public roster for each requested litter. New slugs need a website route review first. Unknown fields stop the build. Keep the export limited to this table. Use a separate read-only contract for any internal Barn or CRM workflow.

## Before release

1. Have the Barn owner review the export agreement, implement the read-only endpoint, and confirm all nine Whitley puppy records and media against Barn's approved public records. Recheck the Sutton, Liberty, and Lennox collar matches called out in the original Week 3 review.
2. After Adam approves preview configuration, set `BARN_LITTER_CONTENT_ENABLED=true`, `BARN_LITTER_CONTENT_URL`, `BARN_LITTER_CONTENT_TOKEN`, and `BARN_LITTER_CONTENT_LITTERS=whitley-waylon-november-2026` in the preview build environment. Set `BARN_LITTER_CONTENT_IMAGE_ORIGINS` to the approved comma-separated HTTPS origins if photos use a public media host. Keep the token in the host's secret settings.
3. Build and review the preview on a phone. Check all nine cards, cover photos and weekly galleries, videos, permanent links, and availability against the approved website listing. Test a deliberately unavailable or invalid export and confirm the build fails.
4. After Adam approves the production release, repeat the reviewed configuration for production and publish through the site's normal release path. Verify the live litter and all puppy links. Approve any future automatic rebuild trigger separately. A build reads the latest export, so Barn's owner can review new media before the next authorized build.

For local contract checks, run `npm run test:barn-litter-content`.
