# Red Ranch Dogs Site

Standalone rebuild of `redranchdogs.com` for managed hosting and Codex-driven updates.

## Local Development

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
npm run lint
npm run validate:content
npm run verify:routes
```

## Barn availability

The default build uses the existing Website Hub-backed data under `src/data/`. To test the Barn publication in a local or approved release build, supply these server-side build environment variables and run `npm run build`.

| Variable | Value |
| --- | --- |
| `BARN_AVAILABILITY_ENABLED` | `true` to opt in |
| `BARN_AVAILABILITY_URL` | Full HTTPS URL ending in `/api/v1/inventory-projection` |
| `BARN_AVAILABILITY_TOKEN` | The Website reader's bearer credential |

The build fetches the private v1.0.0 snapshot once. The pinned schema and fictional fixture are in `contracts/availability/`. Keep the credential on the build host and out of `VITE_` variables. Run `npm run test:availability` for the contract and publication tests. Local `npm run dev` uses the checked-in data.

Website publishes claims only for existing public profiles whose listing keys have been approved in the snapshot. The contract's `https://www.redranchdogs.com/puppies/<public-slug>` key matches a puppy slug or a litter slug. Litter links still use their existing `/litters/<public-slug>` canonical routes. Each puppy must refer to the exact listed litter that its website profile already names by slug. The website handles photos, routes, and archives. The projection updates active availability, reviewed prices, and timing on those profiles. It removes old offer copy from active profiles and keeps internal IDs, owner evidence, and credentials out of the published inventory.

A valid empty or partial snapshot shows neutral availability where claims are missing, unlisted, conflicting, or stale. A disabled flag or an unusable snapshot uses the existing website data. A build that consumes Barn shows approved claims for up to six hours and verifies each owner's evidence will still be within the 24-hour limit at that deadline. After the deadline the page shows neutral availability until the next approved build. Crawler text and static share previews use neutral copy for Barn builds because they can be cached longer.

## Content Updates

Most public puppy, litter, parent, pricing, FAQ, and waitlist updates live in structured files under `src/data/`.

The public waitlist page uses `src/data/waitlist.json`, which mirrors the `Public Waitlist` tab in the Website Hub waitlist sheet. Only display-safe fields should be copied into the public data file: breed, position, display name, status, and whether the row should show publicly.

Migration notes:

- `docs/CONTENT_MIGRATION.md` tracks what has been moved from Squarespace and what still needs admin/export access.
- `docs/ACCESS_HANDOFF.md` explains exactly what access is needed and when.
- `docs/FORM_SETUP.md` lists the Google Sheet headers, Apps Script setup, and form environment variables.
- `docs/CONTENT_OPERATIONS.md` explains the Website Hub, weekly photo workflow, and puppy/litter/parent data patterns.
- `docs/LAUNCH_CHECKLIST.md` tracks the final preview, forms, SEO, redirects, and DNS checklist.
- `docs/LAUNCH_READINESS.md` is the short operational checklist for launch checks, weekly photo updates, sheet sync, and form testing.

When new puppy photos arrive:

1. Add optimized images under `public/images/puppies/` or replace the seeded Squarespace CDN URLs after the Squarespace media export.
2. Update the matching structured data file in `src/data/`.
3. Run `npm run build`.
4. Deploy through Vercel after review.

## Forms

The frontend submits puppy application, waitlist, contact, guardian application, stud inquiry, and newsletter forms to `/api/forms`.

Production environment variables:

- `RED_RANCH_BRIDGE_URL`: Google Apps Script bridge web app URL for spreadsheet logging and notification emails.
- `RED_RANCH_BRIDGE_SECRET`: shared secret for bridge requests.
- `FORM_WEBHOOK_URL`: retired; remove it from Vercel during the form-security release.
- `RESEND_API_KEY`: optional Resend API key for email delivery.
- `FORM_TO_EMAIL`: destination email, for example `adam@redranchdogs.com`.
- `FORM_FROM_EMAIL`: verified sender email for Resend.

The included `scripts/website-bridge-apps-script.js` logs submissions to Google Sheets and can send a notification email through Google Apps Script. Resend remains the supported notification fallback. If the bridge and Resend are both unset, local previews accept submissions with a preview message, but production returns a configuration error.

Form smoke test:

```bash
npm run test:forms
```

This checks the local form API handler without sending emails or writing external sheet rows.

The legacy live webhook is retired and is not part of `/api/forms` delivery. Its old test script remains only as historical tooling; do not run it or re-enable the public Apps Script deployment.

## Deployment

This project is configured for Vercel:

- Static app served from Vite output.
- `/api/forms` handled as a Vercel serverless function.
- SPA rewrites preserve Squarespace-style paths.

Do not move DNS from Squarespace until every public page has been reviewed and the final URL/redirect map has been approved.
