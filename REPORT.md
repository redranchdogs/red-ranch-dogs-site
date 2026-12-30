# Wave 6c · Stud services for breeders

December 30, 2026 · [Draft PR #147](https://github.com/redranchdogs/red-ranch-dogs-site/pull/147) · `codex/wave6c-03-stud-services` · Website only

## What changed

Our Studs now lists 13 dogs in the first HTML response, with portraits, breed, weight, profile links and an inquiry for each dog. A breeder can jump to one of four breeds. Choosing **Inquire** fills in the preferred stud and moves to the existing form. The choice can be changed or cleared without losing other fields. **Start stud inquiry** also works without choosing a dog.

The two main pages used to show the same 14,109px page on a phone. Stud Services now covers Salado, side-by-side AI, shipped semen and the existing test requirement, then links to breeds and the two supporting pages. The latter use short excerpts from the existing site. I removed prescriptive testing schedules, outcome language and repetitive steps. The parent directory still includes outside studs and now links breeders to the separate service catalog.

## What the search data says

The brief gives Our Studs 25 clicks on 853 impressions at average position 2.3 (2.93% click-through). The supplied US export for October 1 to December 28, 2026 gives **50 clicks on 1,493 impressions at 3.3** (3.35%) in its all-query page table. The Goldendoodle-only page table has 0 clicks on 4 impressions at 5.0 for this URL. These are separate measurements. The difference between the brief and export is unresolved.

The same all-query table shows 14 clicks on 209 impressions for /parents/studs, 0 on 23 for reproductive education and 0 on 14 for reproductive services. The export has no separate row for the retired shipping URL. Its permanent redirect in vercel.json and client redirect still lead to /stud-services. No new page, redirect, sitemap entry or canonical was needed.

Source file on this Mac is `~/codex-wave6-2026-12-30/inputs/gsc-goldendoodle-us-2026-10-01_2026-12-28.tsv`. After an approved release, compare matching US search filters and date lengths by page and query. Ranking, clicks and actual inquiry volume remain unmeasured for this draft.

## Before and after on a phone

Untouched #146 at `764fb7d` compared with `edd9727`, using the same local production preview at 390 × 844 CSS pixels. Heights include the shared header and footer. Positions are measured from the page top, rounded to the nearest pixel. Links count anchors in the initial main element before JavaScript.

| Page and screenshot | HTML links | Total height (px) | First inquiry link (px) |
| --- | ---: | ---: | ---: |
| [Stud Services](docs/visuals/wave6c-studs/stud-services.webp) | 3 → 8 | 14,109 → 3,246 | None → 310 |
| [Our Studs](docs/visuals/wave6c-studs/our-studs.webp) | 1 → 33 | 14,109 → 5,908 | None → 310 |
| [Reproductive Services](docs/visuals/wave6c-studs/reproductive-services.webp) | 1 → 3 | 1,892 → 1,418 | 1,035 → 243 |
| [Reproductive Education](docs/visuals/wave6c-studs/reproductive-education.webp) | 1 → 3 | 2,485 → 1,416 | 1,627 → 310 |
| [Stud parents](docs/visuals/wave6c-studs/studs.webp) | 14 → 15 | 11,840 → 11,884 | One new link to the catalog |

The first dog moved from 2,071px to 550px. The inquiry section moved from 11,330px to 684px on Stud Services and to 3,346px on Our Studs. Main text on Our Studs went from 760 to 368 words after JavaScript. The new two-column breed links fit the phone width. All five full-page captures were inspected. Original PNGs use the same filenames under `~/codex-wave6c-2026-12-30/results/03-stud-services/screens/`.

## Page titles and search snippets

All five pages retained their self-canonicals and returned 200 from the production preview. The original titles were generic page labels. The new titles below omit the common Red Ranch Dogs suffix.

| URL | New title | Description and link changes |
| --- | --- | --- |
| /stud-services | Dog Stud Services in Salado, Texas | Names breeds, location, AI and shipping. Links to the four groups and supporting pages. |
| /stud-services/our-studs | Goldendoodle & Bernedoodle Studs in Texas | Covers all four breeds and comparison by weight. The original HTML offered only a Home link and no dogs. |
| /stud-services/reproductive-services | Stud Services in Salado &#124; AI and Shipping | Replaces generic wording with existing coordination language and a direct inquiry. |
| /stud-services/reproductive-education | Breeding Timing and Progesterone Testing | Identifies the details breeders can share with an inquiry. |
| /parents/studs | Sires of Red Ranch Litters | Distinguishes the parent directory and outside studs from the breeder catalog. |

## Record checks and exceptions

- Matched the original 3 Bernedoodles, 6 Goldendoodles, 3 Poodles and 1 Cavalier to public parent records. Twelve old links used redirect paths. All 13 now target the canonical parent profiles. No outside stud is promoted for service.
- Verified 12 profiles display Embark links on the local site. No test results are inferred. Tex has no linked record. The directory points to profiles for genetics instead of duplicating clipped or incomplete genetics lines.
- The site checks every generated HTML file and both sitemaps for prices. The directory keeps 12 verified $1,500 fees in the interactive UI. The build contains the dog facts and inquiry destinations. Fees and form controls require JavaScript. There is no fallback amount or shipping quote.
- Garth Brooks has a $2,000 catalog fee and the agreement lists $1,500 with no exception. I omitted his amount from the comparison. I did not edit either source, the agreement route, contract, form delivery or signing flow. The selector now uses only the public catalog, excluding the legacy John Wayne entry.
- No parent or litter record, litter status, date, puppy order, reservation language, deposit or waitlist changes. Tilly + Cash remains linked from Upcoming Litters and Bernedoodles with tentative timing. No changes to Mabel + Bram, Cavapoo content or homepage title. No messages, live form calls, live record changes or production release.

## Files and merge order

- `src/studServices.js` shares the catalog, page copy, breed anchors and links between React and the generated HTML. `src/data/siteData.js` drops the duplicate catalog fields and retired advice. The underlying stud detail records are unchanged.
- `src/App.jsx`, `src/buyerSeo.js` and `src/styles.css` handle the picker, page routes, titles, descriptions, phone layout and parent-directory link.
- `scripts/generate-link-preview-pages.mjs`, `scripts/check-jsonld.mjs` and `scripts/smoke-public-routes.mjs` render and test initial links, profile routes, inquiry selections and the omitted fee. The five WebP captures are under `docs/visuals/wave6c-studs/`. This report retains the inherited reports below.

**Recommended order after approval** is #144, #143, #145, #146, then #147. #142 is independent documentation. All three Wave 6 runner jobs exited successfully. I fetched and reviewed all five earlier branches and fast-forwarded only this job's branch from `5262db6` to #146 at `764fb7d`, which includes #143 and #145. The draft targets #146 so the earlier breed, application, CSS, renderer, schema and report changes remain intact.

The separate #144 branch also touches App, CSS, buyerSeo, the renderer, schema tests, route smoke tests and REPORT.md. At integration preserve both the litter and breeder code paths, assertions, styles and reports. Retarget each child after its prerequisite lands and rerun CI and preview checks. No integration was performed with #144. #138 and #140 were left alone.

## Checks

- The copied dependencies lacked @vercel/functions on the untouched base. Restoring the declared packages locally with npm install --ignore-scripts --no-save --no-audit --no-fund --prefer-offline fixed the build without a manifest or lockfile change. The base then passed the build.
- `npm run lint` and `npm run build` passed. The build checked 199 sitemap pages and scanned 201 HTML files. No standalone typecheck or generic test script exists.
- `npm run preview -- --host 127.0.0.1 --port 4283 --strictPort` served the production build. All 62 initial links and fragment targets across the five pages passed. Titles, descriptions, self-canonicals and profile identities were checked. `npm run check:public-routes -- --preview` passed 112 routes at two widths plus the mobile menu.
- The in-app browser host was unavailable. Playwright Chromium and WebKit passed the production preview at 320, 390, 768 and 1440px. At 390px both engines verified the four breed anchors, four first-screen inquiry links, 13 selections, changing and clearing a preference and preserving other fields. Each form blocked empty submission and sent exactly one intercepted request to a mock on valid input. Live delivery was never attempted.
- The first CI run stopped when the source scanner parsed an inline arrow function before the selector's accessible label. Moving the label earlier preserved the control and passed `npm run check:form-contract`.
- The full rerun of `npm run health:change:ci` passed, including the form and stud agreement tests, 173 cohesion checks, 199 sitemap URLs, 109 redirects and 118 routes at two widths plus the mobile menu. Across 215 rendered states, 12,804 internal links produced no errors. Disk free stayed above 100 GiB.

## Facts Adam must supply

- Confirm the fee for Garth Brooks before publishing a figure. The catalog and agreement disagree.
- Provide Tex’s public testing record if one should be linked.
- Confirm whether John Wayne still belongs in the inquiry choices. His historical page redirects to the parent directory, and he has no public parent profile or catalog listing.

---

# Wave 6c · From visitor to puppy application

December 30, 2026 · [Draft PR #146](https://github.com/redranchdogs/red-ranch-dogs-site/pull/146) · `codex/wave6c-02-visitor-application` · Website only

## What a visitor experiences

**One tap from the first screen on all five pages.** Previously, a visitor could open the menu and tap Apply, or scroll to an existing link. The menu opened a general form even from a breed page. The new phone header uses the Instagram slot for an underlined Apply link. Instagram remains in the footer and desktop header. The existing menu now also retains the breed. Home and Available open the general application. A default tab does not establish a family's preference.

| Starting page | First direct Apply link before, px from top | After | Taps without scrolling |
| --- | ---: | ---: | ---: |
| Home | 3,669 | 21 | 2 → 1 |
| Goldendoodle | 3,580 | 21 | 2 → 1 |
| Cavapoo | 6,728 | 21 | 2 → 1 |
| Bernedoodle | 4,280 | 21 | 2 → 1 |
| Available Puppies | 1,401 (footer) | 21 | 2 → 1 |

The path remains one form followed by a receipt. The general form still asks for a breed, including “Not sure yet.” On a breed entry, the family can keep the preselection or change it. Choosing multiple breeds clears the single breed ID. Choosing a different breed updates the heading, submitted ID and conversion. Previously the original ID survived an edit. No added fields, gates, extra forms, deposit steps or changes to the paths for families already in contact.

I removed repeated breed prompts, shortened the instruction and placed choices in two columns where they fit. Each label retains a 48 px tap area. At 390 px the first field on a breed application moves from y=458 to 407 and Submit from y=1,624 to 1,371. General Submit moves from y=1,585 to 1,449. The optional section still starts closed on these paths. The application, waitlist, deposit and reservation policy wording is unchanged.

## Production build measurements

| Page | Height (px) | LCP (ms) | Transfer (kB) | Requests |
| --- | ---: | ---: | ---: | ---: |
| Home | 5,821 → 5,821 | 56 → 48 | 681.5 → 681.8 | 17 → 17 |
| Goldendoodle | 8,033 → 8,033 | 52 → 60 | 864.5 → 632.7 | 22 → 19 |
| Cavapoo | 7,586 → 7,586 | 52 → 52 | 426.3 → 426.6 | 13 → 13 |
| Bernedoodle | 5,137 → 5,181 | 48 → 48 | 673.3 → 565.6 | 19 → 17 |
| Available Puppies | 1,572 → 1,572 | 48 → 44 | 574.0 → 373.8 | 14 → 13 |
| General application | 2,317 → 2,181 | 40 → 40 | 277.4 → 258.0 | 11 → 10 |
| Goldendoodle application | 2,356 → 2,102 | 40 → 40 | 277.4 → 277.7 | 11 → 11 |
| Cavapoo application | 2,356 → 2,102 | 44 → 40 | 277.4 → 277.7 | 11 → 11 |
| Bernedoodle application | 2,356 → 2,102 | 44 → 44 | 277.4 → 277.7 | 11 → 11 |

Before is #145 at `53aa22c`. After is the code in `95b8ac7`. Local Vite production preview ran via `npm run preview -- --host 127.0.0.1 --port 4692 --strictPort`. Each pair is before → after. Three fresh Chromium contexts per URL, 390 × 844 CSS pixels, 2× pixel density, touch, unthrottled local network, same interception rules. Measured scroll height, largest contentful paint via PerformanceObserver and positive navigation/resource transfer sizes at network idle before scrolling. Figures are medians, decimal kB. Pages were then scrolled to load photos for full captures. Query-specific application measurements are fresh visits, separate from the actual in-site tap tests.

- Available Puppies has **no listed puppies** in this build. Its previous reported 16,700 px height was not reproduced. No comparison against a different inventory. The Ridge preview now uses an existing 400 px WebP (34,834 bytes transferred) instead of a 1,200 px JPEG (215,647 bytes). No original or crop changes.
- The portrait columns on Goldendoodle and Bernedoodle now tell Chromium their display width in the initial HTML and React. Three 800 px Goldendoodle requests and two large Bernedoodle requests disappeared at this viewport. Bernedoodle gains 44 px for its application link in the pairing navigation.
- Routing disables HTTP caching. Preloaded and mounted images can both appear, and one 19,704-byte logo request varied between runs on Available and Apply. The full 200 kB difference on Available includes that variation. There is no evidence here of faster real-world LCP or higher conversion. Goldendoodle LCP rose by 8 ms locally.

## Application analytics and privacy

Count **puppy_buyer_application_success** once for a confirmed application. The generic **form_submit_success** also fires for the same receipt. Adding the two would count one family twice.

- In the local 390 px journey test, each entry produced one Apply click, one form start across repeated focus, one generic success and one application conversion in each of the Vercel queue and GA4 data layer. GA4 recorded two page views for the two routes. Vercel also recorded one submission attempt. The test used a local GA4 test ID and intercepted network calls.
- The tests compare queued events against synthetic name, signature, phone, email, message and submission ID values. Application delivery retains the ID for retry protection and CRM intake. I excluded it from both success events for applications. Compare analytics and CRM totals by period. No personal answers were present. Text-link tracking now records just the channel without the destination number. No contact app was opened and no messages were sent.
- Validation blocked an incomplete submission. A mocked 503 retained answers, 409 preserved contact-first instructions, and no failed application counted as a conversion. Pending and completed states protected against duplicates. Litter, previous-litter, puppy edit and inquiry checks used local data or fixtures. CRM records remain authoritative. No live form, CRM, notification, waitlist or analytics delivery was tested.

## Evidence and files

- `src/App.jsx` and `src/styles.css` implement the header, application choices, editable breed context, analytics filtering and preview image selection.
- `src/photoSizes.js`, `src/goldendoodleHub.js` and `src/bernedoodleHub.js` size portraits. The Bernedoodle module also renders its direct link. `scripts/prerender-page-data.mjs` adds the missing Cavapoo and Available links to the built HTML.
- `scripts/check-application-journey.mjs` and `scripts/check-ga4-contract.mjs` check both analytics queues. `scripts/generate-conversion-analytics-review.mjs` and the separately regenerated `docs/CONVERSION_ANALYTICS_REVIEW.md` distinguish the application event from generic success.
- This `REPORT.md` preserves the prior reports below. [Before screenshots](docs/visuals/wave6c-application/before) and [after screenshots](docs/visuals/wave6c-application/after) contain all nine full pages per pass as pixel-verified lossless WebP files.
- The local run folder is `~/codex-wave6c-2026-12-30/results/02-visitor-application/`. Original PNGs are in `screens/before/` and `screens/after/` with a full page and a `-top.png` first screen per URL. Raw captures are in `before.json` and `after.json`. The local scripts are `measure.cjs`, `runpaths.cjs`, `paths-webkit.cjs`, `verify.cjs` and `table.cjs`.

## Recommended merge order after approval

1. Wave 6 #142 is independent documentation. Integrate #144 (past litter routes), then #143 (Goldendoodle hub), then Wave 6c #145 (breed pages).
2. This draft follows #145. I rebased only my empty branch onto its head `53aa22c`, which includes #143. Targeting `codex/wave6c-01-breed-pages` keeps their changes out of the review. Stack the Wave 6c stud job next if it touches shared files.
3. #143 and #145 share `src/App.jsx`, `src/styles.css`, the respective breed modules and `REPORT.md` with this work. I edited the inherited versions and retained the earlier reports. #144 also touches the app, styles, report and `scripts/prerender-page-data.mjs`. Its litter history and archive links belong alongside this draft's breed and Available links. Keep both archive and breed renderers, schema tests and CSS during integration, and preserve each report. Retarget children once their prerequisites land and rerun route, schema, link, phone and intake checks. No integration was performed here.

## Verification

- `npm run health:change:ci` passed twice, including the final application ID change. The final run checked 118 public routes at two widths plus mobile menu interaction, 173 site cohesion checks, 199 sitemap pages for JSON-LD and the bundle limits. Mock failure messages during form tests were expected. See `health-final.log` in the local run folder.
- The first build of untouched #145 stopped when Vite could not resolve `@vercel/functions`. The copied dependencies lacked five declared packages. `npm ci --offline --no-audit --no-fund` restored the locked set locally without manifest edits. The unchanged base then built successfully before measurement.
- `npm run lint`, `npm run build`, `npm run review:analytics`, `npm run check:ga4`, `npm run check:application-journey`, `npm run check:application-layout` and `npm run test:forms` passed. There is no typecheck script.
- Verified one intercepted request and receipt per start using Chromium and WebKit on the production preview. Checked the menu, Back navigation and the 44 px minimum header tap target across 320, 390, 430, 768, 1024 and 1440 px, with desktop Instagram retained. Reviewed both sets of phone captures. All nine 390 px views fit horizontally.
- The initial served HTML now includes the correct Apply destination on all five entry pages. All nine title and canonical comparisons passed, including the homepage title and Cavapoo route. Application queries canonicalize to `/apply`. Tilly + Cash is linked from Upcoming Litters and the Bernedoodle page as planned, late February 2027 tentative, with pregnancy and timing unconfirmed. It was never removed. Mabel + Bram stays as inherited, upcoming. No litter, price, date, reservation, folder or photo records changed.
- No live data, business settings, production releases, messages, campaigns or changes to #138 or #140. Test scripts used local fixtures. Disk space remained above 100 GiB.

## Facts Adam must supply

None for the application changes. Actual conversion impact and long-list performance under a future inventory remain unmeasured. No changes to resolve the earlier breed and litter data questions are part of this draft.

## Earlier reports

The following reports are retained from the parent branch. The order and verification above apply to this draft.

# Wave 6c · Bernedoodle puppies and Cavapoo search performance

December 30, 2026 · [Draft PR #145](https://github.com/redranchdogs/red-ranch-dogs-site/pull/145) · `codex/wave6c-01-breed-pages`

## Bernedoodle page

The US Web baseline was 53 clicks / 3,353 impressions (1.58%, position 13.2). “Bernedoodle puppies texas” had 22 / 651 (3.38%, position 9.8). Keep the existing Texas title, specific Micro description, URL and canonical. The search data shows a relevant query with clicks, with no evidence isolating a metadata problem. The earlier HTML already had the size table but repeated the same pairing link, omitted the planning caveat, and had no individual parent links or photos.

- The [breed page](https://www.redranchdogs.com/puppies/bernedoodle-puppies) now leads with the public upcoming pairing. Tilly + Cash remained on Upcoming Litters throughout. The draft uses the planned status, “Late February 2027 (tentative)” and “Pregnancy and timing are not yet confirmed.” from the source. Neither restoration nor a status edit was necessary. No born Bernedoodle litter is shown. The past puppy named Bram belongs to Kylie + Ranger. He is unrelated to the Mabel + Bram listing decision.
- Micro 15–25 lbs and Mini 25–40 lbs match the breed record, pricing table and v2 graphic after #139. The pairing has its own estimate of 15–25 pounds. The page links to Embark genetic health screening through the public profiles of Tilly, Johnny Cash and Kylie. No unsupported result, private profile or testing claim for an outside parent was added.
- Reviewed the lead image and all six Kylie + Ranger week-six portraits. The two previews use October then Bram, followed by a link to the Tilly + Redford archive. The archive has a parent photo, with no individual puppy portraits in its record. No inferred identities. The two named previews use the repository birth-order sorter. Without numeric ranks it retains the order shared by the public puppy array, litter roster and archive. The full Kylie + Ranger litter is linked.
- A single concise pairing summary replaces repeated cards. The size guide, coat guide, parent profiles, pricing, application steps and archives are linked in HTML and React. The existing availability and waitlist sections remain. No Cavapoo content, metadata or homepage title change.
- Files changed are `src/bernedoodleHub.js` (shared rendering), `src/App.jsx` (interactive page and return links), `src/breedGuides.js` (avoid the duplicate forward-looking example), `src/data/puppyGuide.js` (size article), `src/styles.css` (portrait layout and parent weights), `scripts/generate-link-preview-pages.mjs` (prerender), `scripts/check-jsonld.mjs` (HTML regressions) and `REPORT.md` (this review).

### Measured against untouched #143

| Initial HTML | Before | Draft |
| --- | ---: | ---: |
| Sitemap pages linking to Bernedoodles | 2 | 10 |
| Distinct Bernedoodle page destinations | 5 | 18 |
| Bernedoodle puppy portraits | 0 | 2 |
| Bernedoodle main words including FAQs, split on whitespace | 258 | 318 |
| Sitemap pages linking to Goldendoodles | 26 | 26 |

These are local crawl measurements. Ranking impact is unknown. The HTML comparison found nine changed main elements. No title, description or canonical differences. The Cavapoo and Goldendoodle main elements were unchanged.

## Cavapoo diagnosis

The strongest explanation supported by the data is **query mix**. US Web for the [exact page](https://www.redranchdogs.com/puppies/cavapoo-puppies) had 605 clicks on 119,766 impressions (0.505%, mean position 5.7) from Oct 1 through Dec 28, 2026. The two broad queries alone produced 93,326 **mobile** impressions in the supplied rows, equal to 77.9% of the page total, with 318 clicks (0.34%). The displayed Texas rows together produced 80 clicks on 585 impressions (13.68%). People searching for a local breeder may find a Salado result more relevant than people researching a breed. Intent and location within the US are inferences.

### US Web, exact page, selected rows

Each cell gives clicks / impressions, CTR and mean position. A blank means unavailable. CTR uses sums of counts, never an average of percentages.

| Query | Mobile | Desktop | Tablet |
| --- | --- | --- | --- |
| cavapoo puppies | 250 / 53,227 · 0.47% · 8.0 | 41 / 4,766 · 0.86% · 7.7 | 5 / 611 · 0.82% · 7.5 |
| cavapoo | 68 / 40,099 · 0.17% · 2.1 | 15 / 3,866 · 0.39% · 3.6 | |
| cavapoo texas | 30 / 135 · 22.22% · 4.2 | 6 / 39 · 15.38% · 2.2 | |
| cavapoo puppies texas | 17 / 205 · 8.29% · 4.7 | | |
| cavapoo breeders in texas | 13 / 91 · 14.29% · 3.7 | 4 / 48 · 8.33% · 4.9 | |
| cavapoo puppies in texas | 10 / 67 · 14.93% · 4.2 | | |
| cavapoo for sale | 4 / 1,449 · 0.28% · 12.3 | | |
| mini cavapoo puppies | 11 / 569 · 1.93% · 6.3 | | |

- **Device and position.** For the same two broad terms, desktop had 56 / 8,632 (0.65%). Both mobile CTRs trail desktop individually. Position around eight may contribute for “cavapoo puppies”. “Cavapoo” gets even fewer clicks per impression at mean mobile position 2.1. Mean position alone cannot identify the layout or explain the gap. Devices, query mix, competition and placement are confounded. The small Texas samples do not establish a reliable device advantage.
- **Reconciliation.** The brief lists “cavapoo puppies” at 351 / 59,500 (0.59%) and “cavapoo” at 85 / 45,914 (0.19%). Those sum to 88.0% of page impressions if assigned entirely to this URL. The supplied page/device rows sum to 296 / 58,604 and 83 / 43,965 respectively, together 85.6%. The former differs even with all three device rows present. A property-wide query total can include other pages. Scope or extraction differences remain unresolved. Do not assign the gaps to tablet, hidden queries or any placement.
- **Appearance.** No Web search-appearance rows were returned. That cannot establish zero enhanced placements. The supplied generative AI subset was 44 / 2,736 (1.61%, 2.28% of Web impressions), already counted in Web. Its higher observed CTR and small share make it a poor explanation for the overall low rate.
- **Images.** Separate Image search had 118 / 141,426 (0.083%, position 18.5). It shows substantial image exposure. It cannot identify image packs in Web. Never add those impressions to Web. Daily Web impressions moved from 1,167 on Nov 15 to about 112–161 per day on Nov 16–19 and 2,364 on Nov 21. Clicks usually stayed around 2–15 daily. Without daily query and placement evidence the cause of the jumps is unknown.
- **Sources.** Owner brief and wave 6c `inputs/gsc-cavapoo-breakdown.md` (Dec 30). Searched wave folders, Dec 28 burst, Documents and Downloads for exports. Wave 6's `inputs/gsc-goldendoodle-us-2026-10-01_2026-12-28.tsv` has a non-US-only All pages table, excluded here. The Dec 28 SEO report's Cavapoo test section used an earlier 0.42% figure without a matched window. It is not a trend baseline.

### Live and locally served search inputs

On Dec 30, the [live source](https://www.redranchdogs.com/puppies/cavapoo-puppies) and local production response agreed. Title **Micro Cavapoo breeder in Texas | Red Ranch Dogs**, self-canonical HTTPS www URL with no trailing slash, index/follow. The existing description reads “Micro Cavapoo breeder in Texas based in Salado, TX. Meet our health-tested parents, see upcoming litters and find out how to join the Cavapoo waitlist.”

The initial main element had 36 whitespace-delimited words, heading “Cavapoo Puppies”, the description and three links (Maisie + Wyatt, available puppies and waitlist). JSON-LD contained Organization, WebPage and BreadcrumbList, without a page image. Open Graph and Twitter used the logo. There was a responsive, high-priority Cavapoo photo preload but no inline image in that initial main element. Local React rendered an eager responsive photo with alt “Cavapoo puppy from Red Ranch Dogs”. The live and local initial main, JSON-LD and image preload matched byte for byte. No evidence of a title or canonical mismatch. Direct US Google checks for the two broad terms and “cavapoo texas” returned no readable result listings. Actual historical snippets, image placements and Google's chosen canonical are unverified.

### Missing pulls

Use the documented domain property `sc-domain:redranchdogs.com`, inclusive 2026-10-01 to 2026-12-28, final data, United States (country equals `usa`), page equals `https://www.redranchdogs.com/puppies/cavapoo-puppies`. Pull clicks, impressions, CTR and position, without a query filter. Paginate each grouping separately. Keep totals and grouped results separate.

| Search type | Dimensions for each pull | Question |
| --- | --- | --- |
| Web | page, then page × query, page × device, page × query × device | Reconcile the selected rows and recover full device totals. Repeat query × page **without the page restriction**, filtering just the two exact broad queries, to locate any other landing pages. |
| Web | date × page, then date × query × device with the exact page filter | Determine which terms and devices drive spikes and compare daily position bands. |
| Web | search appearance, then date × device × query for each available appearance separately | Confirm coverage and isolate visible features. Retain empty responses as unknown. Use the separate generative AI feature report for page × date and available device detail, within Web. |
| Image | page, page × query × device, then date × device | Identify image terms, devices and timing separately. A Web image placement still needs an observed search result. |

## One proposed Cavapoo test, unapplied

Change **only the search meta description** to “Meet our Micro Cavapoo puppies in Salado, Texas. See the Maisie + Wyatt F1B pairing, meet the parents and check litter plans.” Keep the current title, URL, canonical, visible copy, social tags and structured data fixed. Isolate the tag from the shared description, which also feeds the initial paragraph. The [linked pairing](https://www.redranchdogs.com/litters/maisie-wyatt-2026) documents F1B Micro Cavapoo. Verify it is still public before starting. This gives puppy searchers a concrete reason to visit while retaining the local signal. It makes no availability promise.

Record the current snippet first. After an approved release and verified recrawl, compare the next 28 complete days with the last 28 complete pre-change days, matched by weekday. Primary metric is US Web CTR on this exact page for mobile “cavapoo puppies”. Compare daily mean positions in bands 1–3, 4–10 and below 10 with baseline impression weights. Track absolute clicks, Texas and Micro query clicks, device mix and impression spikes separately. [Google may choose other snippet text](https://developers.google.com/search/docs/appearance/snippet). If the new snippet is unseen, impressions are sparse or rank mix is incomparable, call the result inconclusive. Keep only with improved comparable CTR and no sustained loss in target clicks. Otherwise restore the exact original description above, remove the isolated override and verify the served tag after rollback. A time comparison is directional.

## Recommended merge order after approval

1. Integrate Wave 6 #144 (past litter routes), then #143 (Goldendoodle hub). #142 is independent documentation and can go at any point. The Wave 6 runner recorded success for all three jobs. No earlier Wave 6c draft or remote branch was present.
2. Apply this Wave 6c change after #143. The branch fast-forwarded from main `5262db6` to #143 `abd658a` before edits. The PR targets `codex/wave6-01-goldendoodle-hub` to isolate this diff. After the prerequisite lands, retarget the child to the approved integration base, preserving only its own commits. Follow with Wave 6c conversion and stud work in that order, stacking if they share these files.
3. #143 overlaps in App, the generator, JSON-LD checks, CSS, breed guides, the size article and REPORT.md. I reused its rendering pattern, added separate Bernedoodle sections and links, kept its size-guide link and retained its report below. #144 shares `src/App.jsx`, `src/styles.css`, `scripts/check-jsonld.mjs`, `scripts/generate-link-preview-pages.mjs` and `REPORT.md`. A read-only tree comparison predicts conflicts in the generator, CSS and report. In later integration retain #144's archive imports, history/gallery branches and helpers alongside both breed renderers and contextual links. Keep both sets of CSS and separate reports, then rerun route, schema, link and mobile checks. App and schema checks combined cleanly in the comparison. The Kylie + Ranger link already targets #144's surviving /litters/ URL.
4. No PR was merged or deployed. No changes to #138, #140, previous branches, website data records, prices, dates, policies, forms or settings.

## Verification

- The untouched #143 build initially failed because the copied node_modules lacked five declared dependencies, including @vercel/functions. A local npm install with scripts disabled restored the dependencies without changing package files. The untouched build then passed. An intermediate Bernedoodle build exposed the FAQ check's early stop at a nested closing div. The portrait links now use a labelled nav. No check was weakened.
- Final `npm run lint`, `npm run build` and `npm run health:change:ci` passed. No standalone test or typecheck script exists. The CI suite included local fixture tests, birth order, buyer flow, schema, snapshots, guide and navigation tests. 199 sitemap pages, 227 rendered states, 13,429 internal link occurrences, zero link or render failures. Public smoke covered 118 routes across two viewports and the mobile menu. Initial JS 672.5 KB of 720 KB, CSS 158.3 KB of 175 KB. More than 100 GB free.
- `npm run preview` on loopback port 4691 served the production files. The in-app browser host was unavailable. Playwright Chromium verified HTTP 200 and equality with built files, all 18 link destinations and canonical targets, and the Tilly + Cash link on filtered Upcoming Litters. No missing destinations or overflow at 320, 390 and 1440px with JavaScript on and off. The 390px review led to separate timing text and keeping parent weights together. All nine changed pages were 390px wide with zero broken images.
- Local evidence in `~/codex-wave6c-2026-12-30/results/01-breed-pages/` includes `qa-final.log`, `base.json`, `after.json`, `live-cav.html`, `lint-final.log`, `build-final.log` and `ci.log`. The `screens/` folder contains full-page PNGs named `bernedoodle-puppies`, `bernedoodle-parents`, `kylie`, `tilly`, `johnny-cash`, `micro-and-mini-doodle-size-estimates`, `pricing`, `how-it-works` and `previous-litters-bernedoodles`. Additional controls are `bernedoodle-puppies-nojs.png`, `upcoming-litters.png` and `cavapoo-puppies.png`.

## Facts Adam must supply

- Only if the published order is wrong, supply the corrected Kylie + Ranger birth order. Numeric ranks are absent, and all three published lists agree. No additional facts are needed to keep Tilly + Cash planned. Search breakdown gaps require the exports listed above.

---

## Prior Wave 6 report retained for context

The following is the original #143 report. Its Tilly + Cash question was resolved by Adam on Dec 30. The pairing stays public, planned and unconfirmed. Its earlier integration notes are superseded by the Wave 6c order above.

# Wave 6 · Goldendoodle hub

December 30, 2026 · [Draft PR #143](https://github.com/redranchdogs/red-ranch-dogs-site/pull/143) · `codex/wave6-01-goldendoodle-hub` based on `5262db6` · No merge or deployment

## Why the homepage wins this traffic

The homepage was the most prominent route in the US query data and the most linked of these three destinations in the initial HTML. Its title and H1 both lead with Goldendoodle and include the broad puppy intent. The breed page's title narrows the audience to Petite Mini breeder searches. A reader arriving at a parent profile or the generations guide had no direct path to the hub in that initial response. The new links make the existing breed page a natural next step for those readers.

This is a hypothesis about discoverability and intent. The crawl cannot establish how Google rendered or ranked these pages. Cavapoo also had only two incoming HTML links and a shorter body, yet outperformed the Goldendoodle page across all queries. Word counts and link counts alone do not explain rankings. Neither the selected canonical in Google's index nor comparable external link data is in this export. The window ends on the day of #135, so it cannot measure that rewrite.

### Search Console evidence

Source file `inputs/gsc-goldendoodle-us-2026-10-01_2026-12-28.tsv` under the Wave 6 folder, US, October 1 through December 28. I also reviewed the December 28 SEO research in `10-research-seo/REPORT.md`.

| Query set or landing page | Clicks | Impressions | Avg. position |
|---|---:|---:|---:|
| 182 one-word Goldendoodle query rows | 45 | 2,724 | |
| Homepage for those queries | 45 | 2,361 | 21.3 |
| Goldendoodle hub for those queries | 0 | 191 | 25.4 |
| Goldendoodle parents for those queries | 0 | 147 | 23.6 |
| Doodle generations for those queries | 0 | 71 | 21.8 |
| 49 two-word golden doodle query rows | 11 | 3,502 | |
| golden doodle puppies alone | 2 | 1,700 | |

The query and landing-page tables have different aggregation. Do not add page impressions to query totals or assign the two-word clicks to a URL without a breakdown. “Goldendoodle puppy mom & dad” had 141 impressions and zero clicks. “Mini goldendoodle” had four clicks on 28 impressions. The parent links and pairing examples address those interests without extra location pages.

The TSV's all-query page table differs from the brief. It lists **8 clicks on 954 impressions at 10.4** for the hub and **752 on 141,308 at 5.8** for Cavapoo. The brief gives 2 on 444 at 13.8 and 605 on 119,766 respectively. I used the supplied file for analysis and kept the matching Goldendoodle-filtered baseline separate. The cause of the all-query discrepancy is unknown.

### Live HTML compared with the local build

I fetched all 199 sitemap URLs directly from www.redranchdogs.com and all 199 from the production build via local preview. All returned 200 without following redirects and each declared its own www URL as canonical. I counted whitespace-separated body text after removing scripts, styles, noscript and tags, decoding entities and including FAQ answers in details. This excludes head text, so counts differ from the brief's estimates. Incoming counts are literal internal anchors from other sitemap pages, excluding self-links, scripts, schema and the hydrated navigation.

| URL | Body words live → build | Outgoing internal links | Incoming links | Linking pages |
|---|---:|---:|---:|---:|
| / | 43 → 56 | 16 → 17 | 67 → 67 | 67 → 67 |
| /puppies/goldendoodle-puppies | 262 → 542 | 7 → 34 | 2 → 27 | 2 → 26 |
| /puppies/cavapoo-puppies | 36 → 36 | 3 → 3 | 2 → 2 | 2 → 2 |

All three have Organization, WebPage and BreadcrumbList markup. The homepage also has LocalBusiness with PostalAddress. Goldendoodle has FAQPage with four matching questions and answers. These types, titles, descriptions and H1s are unchanged.

**Homepage**

- Title “Red Ranch Dogs | Goldendoodle, Cavapoo & Bernedoodle Puppies in Texas”
- Description “Country-raised Goldendoodle, Cavapoo, and Bernedoodle puppies from Red Ranch Dogs in Salado, Texas.”
- H1 “Goldendoodle, Cavapoo & Bernedoodle Puppies” and no H2. The initial body is the Central Texas line and a directory covering availability, litters, breeds, parents, the guide and buyer paths. All original links remain. Its incoming anchors all read “Home”, including 37 from parent routes.

**Goldendoodle hub**

- Title “Petite Mini Goldendoodle Breeder in Texas | Red Ranch Dogs”
- Description “Meet our Petite Mini and Mini Goldendoodles in Salado, Texas. Compare adult weights and coats, meet health-tested parents and explore upcoming litters.”
- H1 “Petite Mini Goldendoodles in Texas”. The only previous H2 was “Health testing”. The live page had the Salado introduction, adult estimates, Evie + Waylon, general testing, FAQs and links to two other pairings, filtered availability, current and upcoming litters and the waitlist. It lacked links to individual parents, pricing, pickup, example puppies and supporting guides.
- The build has six H2s covering litters, adult size, comparing puppies, parents and health testing, past puppies, and application through pickup. There are 32 distinct internal destinations.
- Keep the title and description while measuring #135 and this work. They still describe the page. There is no post-rewrite evidence for a title test yet. After an approved release and recrawl, compare matched 28-day US windows by landing URL and device, split by both spellings, general puppy, Micro, Petite Mini and Texas breeder terms. Track homepage and hub together for lost clicks, and keep a separate Cavapoo comparison. Confirm the indexed canonical and displayed snippet before considering a broader title.

**Cavapoo**

- Title “Micro Cavapoo breeder in Texas | Red Ranch Dogs”
- Description “Micro Cavapoo breeder in Texas based in Salado, TX. Meet our health-tested parents, see upcoming litters and find out how to join the Cavapoo waitlist.”
- H1 “Cavapoo Puppies” and no H2. Its short introduction links to Maisie + Wyatt, available puppies and the waitlist. The original and final build bodies match byte for byte.

**Anchor audit**

The homepage and /puppies retain “Goldendoodle Puppies” and “Cavapoo Puppies”. The extra homepage link reads “Compare our Goldendoodle sizes and litters”. The directory and 20 parent profiles use “Goldendoodle puppies and litters”. This includes Wyatt Earp because he is the sire of a public Goldendoodle litter. Coat traits uses “our Goldendoodle puppies”, generations uses “Meet our Goldendoodle puppies” in HTML and keeps its existing interactive button, and the size guide uses “Compare our Goldendoodle sizes”. The route-by-route counts and exact anchor text, including zeros, are in the local results.

## Implementation and source checks

- `src/goldendoodleHub.js` shares the litter summary, parent profiles, historical portraits, buyer steps and contextual links between the static generator and React. It reads public records, requires the whole known litter for a reserved or pending summary and never infers an opening from dates. It links to public profiles with documented Embark screening and invites questions where there is no public record link. Bram has no public profile link.
- `scripts/generate-link-preview-pages.mjs` emits these sections at build time. The existing guide supplies weight rows and FAQs. No snapshot, sitemap or canonical changes.
- `src/App.jsx` connects the homepage, Goldendoodle hub and parent routes. Full current and planned cards remain. The photo comparison and historical links replace a long stack of previous litter cards. Available Goldendoodle cards follow the existing within-litter birth-order helper.
- `src/breedGuides.js` identifies Evie + Waylon as a past estimate. The three existing Goldendoodle adult estimates match both breed and pricing records after #139. Micro is 10–15 lbs, Petite Mini 15–20 lbs and Mini 20–40 lbs. Pairings and individual puppies vary.
- `src/BreedEducation.jsx` and `src/data/puppyGuide.js` add the coat and size links. `src/styles.css` handles mobile portraits, text links and the no-JavaScript layout.
- `scripts/check-jsonld.mjs` checks the built inbound anchors, hub destinations, puppy images and excluded content. `REPORT.md` records this review.
- Verified the existing hero and the portraits for Penn, Liberty and Firecracker visually. One public puppy per example litter, arranged by size. These photos show puppies. The weights are estimates for adulthood. No new media or source JSON edits.

## Verification

- The untouched base passed build and bundle budget. The first implementation exposed a nested markup issue in the FAQ check and removed cards expected by the litter-card test. I fixed the markup, restored current and planned cards, and reran the checks. Both tests now pass without relaxing existing assertions.
- `npm run lint`, `npm run build`, `npm run check:jsonld` and `npm run review:seo` passed. SEO review covered 199 routes with zero blockers or warnings. There is no typecheck script.
- `npm run health:change:ci` passed on rerun, including content, source, birth order, snapshot, site cohesion, route verification, rendered links, image versions and bundle budgets. There were no link or render errors across 227 states and 13,414 internal links. The standalone `npm run check:public-routes` also passed 118 routes across mobile and desktop plus the mobile menu.
- **Additional preview check failed on both versions.** `npm run check:public-routes -- --preview` checked 112 routes in two viewports. Its only failure was the mobile /puppies/available Mabel + Bram preview image. I built an untouched `git archive 5262db6` inside the ignored output folder and reproduced the same failure. The check reads image completion without waiting for lazy images. Both photos decoded in 10 of 10 separate 390px checks. Timing is a plausible cause. I left that page, its images and the smoke test unchanged. The two builds differ in body markup only on the 26 reviewed routes.
- `npm run preview` on loopback port 4611 served the production build. Playwright captured and I reviewed the hub, home, three guides, parent directory and 20 profiles at 390px. All 26 returned 200 with 390px document width and no broken images. I checked the hub with JavaScript disabled as well. The in-app browser host was unavailable. The first mobile pass led to tighter text links and a two-column portrait layout. No live forms were submitted.
- A separate Playwright comparison at 320, 390, 768 and 1440px with JavaScript both off and on found all 32 hub destinations, the same title, description and canonical, three portraits and the expected pairing labels at every width. No overflow or clipping in the new sections.
- The legacy /goldendoodle-dams path returned 308 to /parents/goldendoodle-parents both live and locally. Both Georgia + Waylon paths still return 200 and self-canonicalize. The root Honey + Bram, June + Waylon and Phoebe + Waylon pages have no matching /litters/ sitemap route. Job 02 owns these decisions.
- Local evidence is under `~/codex-wave6-2026-12-30/results/01-goldendoodle-hub/`. See `incoming.tsv`, `live.json`, `built.json`, `SEO_METADATA_REPORT.md` and `screens/*.png`. The hub files are `screens/puppies-goldendoodle-puppies.png` and `screens/puppies-goldendoodle-puppies-nojs.png`. The generated SEO review stayed in results to avoid unrelated documentation churn.

## Integration notes

Suggested order for a later authorized integration is Job 02, Job 01, then Job 03. Review adjacent changes in `src/App.jsx`, `scripts/generate-link-preview-pages.mjs` and any shared test or stylesheet edits. Preserve each job’s root REPORT.md under a separate name during integration. Repeat the route crawl, link and schema checks after combining. No change here to litter detail templates, redirects, source data, #138 or #140.

## Facts Adam must supply

- Resolve Whitley + Wyatt’s lifecycle for any future change. The brief calls the litter active. Both the public previous-litters page and the repository classify it as previous and all nine profiles are reserved. The hub follows that classification and shows fully reserved. Luna Rose + Sundance remains current with waitlist pending. Mabel + Bram remains in the upcoming group, pending #138.
- Confirm the existing go-home windows with the record owner. November 8 to December 30–January 1 for Whitley and December 1 to January 23–24 for Luna Rose both fall short of eight weeks. No dates were edited or copied into the new summaries. Existing cards and detail pages still use the source estimates.
- Confirm the correction for Tilly + Cash with the listing owner. I verified the live upcoming page still links to that pairing. It does not appear in the Goldendoodle hub. No status was changed.
