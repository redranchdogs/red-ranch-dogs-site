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

## Check public accuracy offline

After installing the locked dependencies, run `npm run check:accuracy` from the website folder. It compares public records, rendered pages and search summaries without starting a browser or accessing a live service. Run `npm run test:accuracy`, `npm run test:health` and `npm run test:recovery` for the offline regression tests.

See [Website Health and report freshness](docs/WEBSITE_HEALTH_CHECK_WORKFLOW.md#offline-accuracy-and-daily-review), [how to check a downloaded report](docs/WEBSITE_HEALTH_CHECK_WORKFLOW.md#check-a-downloaded-report) and [the separate website data recovery checklist](docs/WEBSITE_DATA_RECOVERY.md).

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

## Optional CRM integration

Both switches default to off. Keep all configuration server-side.

- `WEBSITE_CRM_SNAPSHOT_ENABLED` requires `WEBSITE_CRM_SNAPSHOT_URL` (the full HTTPS CRM public-snapshot endpoint) and `WEBSITE_CRM_SNAPSHOT_TOKEN` at build time and runtime. Vite emits only the enabled decision. Changing modes requires rebuilding. The browser requests `/api/puppy-availability` without caching. The function reads CRM on demand and sends only approved slugs, freshness limits and a review indicator.
- Each existing, publicly listed puppy needs both static approval and a unique exact canonical URL match marked `available`. Both listing pages omit unconfirmed puppies. Failures show a review message. Profile routes and the sitemap stay intact. The server keeps published breed totals in `readSnapshot().counts` on success. They do not determine positions or change the public waitlist.
- `WEBSITE_CRM_EXTENDED_INTAKE_ENABLED` adds contact, guardian, stud and waitlist to the existing signed application and newsletter path using `CRM_INTAKE_URL` and `CRM_INTAKE_PRIVATE_KEY`. Only explicit consent fields travel as evidence. Reply preferences remain separate. The same submission ID identifies both signed attempts. CRM failure leaves the existing delivery paths in control of the visitor response.

Run `npm run test:snapshot` and `npm run test:forms` with local fixtures.

## Deployment

This project is configured for Vercel:

- Static app served from Vite output.
- `/api/forms` handled as a Vercel serverless function.
- SPA rewrites preserve Squarespace-style paths.

Do not move DNS from Squarespace until every public page has been reviewed and the final URL/redirect map has been approved.
