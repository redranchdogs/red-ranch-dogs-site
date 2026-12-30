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
