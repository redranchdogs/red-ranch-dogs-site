# Website Health Check / Website Debugger Workflow

Owner: **Red Ranch Dogs Website**

Default permission: **read-only inspect, report, and recommend**

This workflow keeps the live Red Ranch Dogs website healthy as puppy/litter data, forms, media, SEO, analytics, and CRM intake continue changing. It reuses the existing website repo checks instead of creating a separate app.

## Offline accuracy and daily review

**Each morning**, open the [Website Health runs](https://github.com/redranchdogs/red-ranch-dogs-site/actions/workflows/website-health.yml). Find the latest **scheduled** run for the default branch. Look for the daily report and, on Mondays, the separate weekly report. A passing PR, a push or a manual check cannot stand in for a missed schedule. The scheduled times are 6:15 am and Monday 6:45 am Central in winter, one hour later in daylight time.

1. Match the artifact name to the check (daily or weekly), event (schedule), run ID from the URL, attempt and outcome. The run ID differs from the shorter run number in the list. Read `STATUS.md` first. Compare the commit, attempt and generation times with that run. The daily file is `WEBSITE_HEALTH_LIGHT_REPORT.md`. The weekly set adds `VISUAL_QA_REPORT.md`, `CONTENT_FRESHNESS_REVIEW.md` and `MOBILE_TEMPLATE_QA.md`.
2. Treat a missing run, cancellation, timeout, absent artifact, incomplete set, failed result or mismatched timestamp as an exception. Inspect the first failed step and the available reports. Keep the previous result dated. A checkout, file modification time or newly generated dashboard cannot prove a fresh pass. The local dashboard accepts only complete standalone daily reports up to 30 hours old. It treats old formats and hosted files copied into the checkout as unverified. The 30-hour limit allows six extra hours after the daily interval.
3. For an accuracy exception, use the printed public route or file and position. Compare the affected cards, profiles, application summary and records in birth order. The Website owner verifies display. Refer disputed statuses and prices to the record owner before editing anything. Do not infer a sale, payment or assignment from a label.

### Check a downloaded report

On GitHub, confirm the latest scheduled run for that check finished successfully. If the latest run failed or was canceled, keep the exception open even if an earlier run passed. Extract the artifact into its own empty folder outside the checkout.

Use the folder containing `STATUS.md`, then `daily` or `weekly`, the run ID, the attempt number and the full 40-character commit from the GitHub run. Get these values from GitHub independently of the download. Replace the fictional values in this example.

```sh
npm run check:health-report -- "$HOME/Downloads/website-health" daily 111 1 aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
```

This read-only command checks the report set, schedule, timestamps, result and file checksums without contacting GitHub. A daily set expires 30 hours after the check began. A weekly set expires after 174 hours, a week plus six hours. If verification fails, inspect the run and keep the last good evidence dated. A local pass cannot establish that the download came from GitHub, prove a newer run succeeded or replace a missing scheduled run.

### Reproduce the checks offline

**To reproduce locally**, install the locked dependencies with `npm ci` on a machine with Node 22.12 or later. Installation needs the registry or a populated npm cache. After setup, run these commands from the checkout without credentials or a network connection.

```sh
npm run check:accuracy
npm run test:accuracy
npm run test:health
npm run test:recovery
```

The checker renders the app in memory with the optional CRM feed off. It compares the public catalog with the homepage, breed tabs, profiles, application summaries, litter pages, archives, pricing chart and crawler sections. It checks selection timing, nonrefundable stud fees and separate travel costs. It exits with 0 for a match, 1 for differences or 2 if the check cannot finish. Review each finding before a release. The command never changes source records or regenerates files.

Puppies follow birth rank within the litter. Older rosters without ranks keep their recorded order, which cannot independently prove chronology. Litter lists use birth dates or expected dates, with unknowns last. Matched puppies display as Reserved. A complete selected roster belongs in Previous Litters even when the raw status is still Current. A pending, incomplete or empty roster cannot prove selection. The checker reports conflicts and leaves all decisions with the owner.

The archive check compares each name, date and puppy count with its saved roster. It also checks the order of names on older pages without a modern litter profile. `npm run test:accuracy` replaces the catalog in memory with fictional litters to rehearse the last selection, mixed prices, pending puppies and a litter awaiting individual profiles. Leave the real data files in place.

Older puppy profiles that link directly to a historical page may show their recorded price. The checker counts those profiles separately. A different price or a puppy-specific application on a closed profile, including the mobile action, is a finding. A price alone does not mean a puppy is available.

**Watch for Sold and Gone home labels.** The current automatic archive recognizes Reserved and Matched. A complete selected roster that also contains Sold or Gone home can remain on the Current page and show prices. The checker reports that mismatch. Have the Website owner review the archive display before release. Preserve the recorded selection labels.

The offline check covers the saved public data and initial React render. The browser smoke tests also check prices, order, profile links and labels after the app loads. A changed listing can leave the sitemap or search summaries out of date. If the records are approved, regenerate those files locally with `npm run seo:crawler`, inspect the diff and run the offline check again. Live CRM, browser interactions, payments, real submissions and backups require separate evidence. See the [offline recovery checklist](WEBSITE_DATA_RECOVERY.md). The existing `health:daily` command also makes public GET requests. Do not use it for an offline rehearsal.

## Ownership Boundary

The Website project owns:

- public marketing pages
- public forms and `/api/forms`
- approved public puppy, litter, parent, guardian, stud-service, pricing, FAQ, and waitlist display
- website analytics/tracking implementation
- website deployment workflow
- Website Hub alignment checks for public website data

The Website Health Check may inspect and report on:

- public website routes
- public form behavior and local/API contracts
- generated review docs
- source data files
- Website Hub sheet alignment status
- public-safe CRM intake handoff contract
- analytics implementation signals

It must not edit CRM, Breeding Ops, Google Sheets, Google Drive, ads, payment systems, DNS, hosting settings, Vercel settings, production env vars, or production data unless Adam explicitly approves that exact action.

## Existing Checks To Reuse

The repo already has strong health-check scripts. Use these as the first layer before adding anything new.

| Area | Existing command | Output |
| --- | --- | --- |
| Website QA agent rollup | `npm run agent:website-qa` | `docs/WEBSITE_QA_AGENT_REPORT.md` |
| Live/content operations status | `npm run ops:status` | `docs/OPERATIONS_STATUS.md` |
| Public data validation | `npm run validate:content` | terminal result |
| Buyer journey and form contract | `npm run check:buyer-flow` | terminal result |
| Local form API safety tests | `npm run test:forms` | terminal result |
| Website Hub sheet alignment | `npm run review:sheets` | `docs/SHEET_SYNC_REVIEW.md` |
| Current litter media paths | `npm run review:current-media` | terminal result |
| Mobile/desktop route rendering | `npm run review:visual` | `docs/VISUAL_QA_REPORT.md` |
| SEO metadata and route basics | `npm run review:seo` | `docs/SEO_METADATA_REPORT.md` |
| Sitemap/AI crawler files | `npm run seo:crawler` | `public/sitemap.xml`, `public/llms.txt`, `public/llms-full.txt` |
| Analytics/event contract | `npm run review:analytics` | `docs/CONVERSION_ANALYTICS_REVIEW.md` |
| CRM intake handoff contract | `npm run review:crm-intake` | `docs/CRM_INTAKE_ALIGNMENT_REVIEW.md` |
| Public safety scan | `npm run review:safety` | `docs/PUBLIC_SAFETY_REVIEW.md` |
| Broken routes and redirects | `node scripts/verify-routes.mjs` | terminal result |
| Real browser public route smoke | `npm run check:public-routes` | terminal result |
| Daily Light Check wrapper | `npm run health:daily` | `docs/WEBSITE_HEALTH_LIGHT_REPORT.md` |
| Full publish gate | `npm run publish:check` | multiple review docs and build checks |

## Open-Source Tool Fit

Use the repo's existing checks first. Add more tooling only when it catches a real class of issue the current scripts miss.

| Tool | Current decision | Why |
| --- | --- | --- |
| Playwright | **Use now** | Already installed and used by `check:public-routes`, `review:visual`, `review:seo`, `review:mobile-nav`, and `review:mobile-templates`. Best first layer for browser smoke testing. |
| Lychee | **Defer** | Useful for broad external broken-link checks, but the repo already checks internal routes/redirects. Add later if external-link drift becomes a recurring issue. |
| Lighthouse CI / Lighthouse | **Defer** | Useful for performance/SEO/accessibility budgets, but likely noisy until a baseline and thresholds are chosen. Start with weekly/manual lighthouse before making it blocking. |
| axe-core / Playwright accessibility | **Defer as next QA slice** | Useful for forms and key public pages. Add after the Daily Light Check is stable so accessibility failures can be triaged without turning daily checks noisy. |

## Daily Light Check

Purpose: catch obvious urgent issues without creating daily noise.

Run daily or when Adam asks, especially during active puppy availability windows.

Recommended command set:

```bash
npm run health:daily
```

The Daily Light Check also runs source-of-truth and redirect verification so stale availability copy or a broken legacy destination cannot pass the daily report.

The daily wrapper runs:

```bash
npm run check:accuracy
npm run check:source
npm run verify:routes
npm run agent:website-qa
npm run check:buyer-flow
npm run test:forms
npm run check:public-routes
```

It also pings the live public homepage, available puppies page, current litters page, and apply page.

Daily report should stay short:

- Site live: pass/fail
- Homepage loads: pass/fail
- Key pages load: pass/fail
- Forms contract looks functional: pass/fail
- Latest generated QA report status: pass/fail
- Urgent issues only

Daily Light Check should not:

- run the full debugger unless something looks wrong
- write production test leads
- sync sheets
- deploy
- change website content
- change analytics/tracking

## Weekly Full Health Check

Purpose: full Website QA pass, once per week.

Recommended command set:

```bash
npm run check:accuracy
npm run validate:content
npm run check:buyer-flow
npm run test:forms
npm run ops:status
npm run agent:website-qa
npm run review:current-media
npm run review:visual
npm run review:seo
npm run review:analytics
npm run review:crm-intake
npm run review:safety
npm run review:sheets
npm run check:publish-ready
node scripts/verify-routes.mjs
```

Use `npm run publish:check` when the weekly pass should also prove the production build/package path:

```bash
npm run health:weekly
```

GitHub Actions runs the repository-only weekly check with `npm run health:weekly:ci`. The local `health:weekly` command remains the full operational check because it includes the authenticated, read-only Website Hub sheet comparison.

## Scheduled Checks

`.github/workflows/website-health.yml` runs:

- Daily Light Check every morning.
- Weekly repository health check every Monday morning.
- After-change checks on pushes to `main` or `codex/launch-candidate` and pull requests to `main`.

Daily and weekly jobs have independent run groups. A new push or PR revision supersedes only its own event and ref. The workflow uses read-only repository permissions and pinned action revisions. It does not deploy, write sheets or need production credentials.

The hosted wrapper creates an empty report directory outside the checkout. A report needs its expected sections, completion marker, single status, matching timestamps, event and run details to reach the artifact folder. A failed command stays failed. An incomplete set can retain verified reports under an incomplete label. If no report qualifies, there is no artifact. The upload step skips canceled jobs. The weekly command explicitly writes the freshness report.

Weekly report format:

```text
Website Health Check - Weekly Full

Status: PASS / WATCH / FAIL

Urgent Issues:
- ...

Recommended Fixes:
- ...

Optional Improvements:
- ...

Needs Adam Approval:
- ...

Checks Run:
- ...

Notes:
- ...
```

Weekly Full Health Check should cover:

- forms and submission paths
- puppy, litter, parent dog, available puppy, upcoming litter, application, waitlist, pricing, FAQ, guardian, and stud-service pages
- Website Hub / source-of-truth alignment where applicable
- media/photo/video paths
- mobile layout and important responsive pages
- broken links, redirects, and route coverage
- SEO basics: titles, meta descriptions, sitemap, robots, redirects, canonical URLs, indexing posture
- analytics and conversion tracking signals
- CRM intake path and lead attribution handoff
- public safety: no private CRM/Breeding Ops data leaking into public website data

## After Major Website Changes

Purpose: focused check tied to what changed.

Run after any of these:

- add a litter
- update available puppies
- update puppy photos/videos
- change forms
- change application or waitlist flow
- change pricing/application pages
- deploy code
- update analytics/tracking
- change media folders
- change public puppy/litter/parent dog data

Use the smallest relevant check set first:

| Change type | Focused checks |
| --- | --- |
| Puppy data/status/photos | `npm run check:accuracy`, `npm run validate:content`, `npm run check:buyer-flow`, `npm run review:current-media`, `npm run review:sheets`, `npm run check:publish-ready` |
| Litter data/gallery | `npm run check:accuracy`, `npm run validate:content`, `npm run review:current-media`, `npm run review:sheets`, `node scripts/verify-routes.mjs` |
| Parent profiles | `npm run validate:content`, `npm run review:sheets`, `npm run review:seo` |
| Forms/API | `npm run test:forms`, `npm run check:buyer-flow`, `npm run review:crm-intake`, `npm run review:analytics` |
| SEO/routes | `npm run seo:crawler`, `npm run review:seo`, `node scripts/verify-routes.mjs` |
| Analytics/tracking | `npm run review:analytics`, `npm run test:forms`, `npm run check:buyer-flow` |
| Mobile/template UX | `npm run review:visual`, `npm run review:mobile-nav`, `npm run review:mobile-templates`, `npm run lint` |
| Pre-deploy confidence | `npm run publish:check` |

Convenience commands:

```bash
npm run health:change:puppies
npm run health:change:litters
npm run health:change:forms
npm run health:change:seo
npm run health:change:mobile
npm run health:change:predeploy
```

If a website content change touches source-of-truth sheets, run the appropriate sync/review process before calling it done:

```bash
npm run sync:puppies
npm run sync:litters
npm run sync:parents
npm run sync:previous-litters
npm run sync:waitlist
npm run review:sheets
npm run check:publish-ready
```

Only run the specific sync command for the data area that changed unless Adam approves a broader sync.

## Approval Rules

No approval needed for:

- reading repo files
- running local read-only checks
- generating local review docs
- recommending fixes
- local code changes Adam has requested, as long as they do not publish or mutate production systems

Approval required before:

- deploying or changing live public behavior
- syncing or mutating Google Sheets
- changing Google Drive folders/files
- changing Vercel settings, DNS, env vars, domains, or hosting settings
- submitting a live production form test row
- touching CRM, Breeding Ops, ads, payments, or customer communication systems
- making cross-app writes

## Issue Severity

Urgent:

- site down
- homepage unavailable
- apply/contact/guardian/stud forms broken
- available puppies missing or clearly wrong
- private CRM/Breeding Ops data exposed publicly
- sitemap/robots/canonical failure that blocks indexing
- broken deploy or route failure on major buyer pages

Recommended Fix:

- sheet drift
- media folder/photo mismatch
- mobile layout issue on key pages
- analytics attribution gap
- stale public availability copy
- broken non-critical internal links

Optional Improvement:

- copy refinement
- SEO polish
- image compression
- design polish
- expanded reporting
- better automation after the workflow is proven

## Investigate the daily results

The [Daily Light Check](#daily-light-check) writes four page results and seven local results. Each must occur exactly once. A failed page request or urgent check fails the run. The Website QA rollup is advisory. Read Watch Items even when the daily status passes.

The hosted report names a failing command without copying its raw output. Check out the recorded revision locally, install its locked dependencies and run the command shown in Local Checks. Keep private details in the local workspace. Use `npm run test:health` to exercise the report writer and the failure cases with simulated requests and commands.

Standalone runs write `docs/WEBSITE_HEALTH_LIGHT_REPORT.md`. Hosted runs use a separate directory for each attempt. Follow [the downloaded report instructions](#check-a-downloaded-report) to check that evidence.

The schedules above already exist. Changes to their timing or report destination need separate approval.

## Available puppy display

Adam's default preference is to show verified available puppy cards on the homepage as well as the Available Puppies page. Honor an explicit exception for a litter or puppy, and preserve reservations and family assignments. Check the current owner records and public display status before making availability changes.
