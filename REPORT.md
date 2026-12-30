# Wave 6 · Past Goldendoodle litters

December 30, 2026, Central time · [Draft PR #144](https://github.com/redranchdogs/red-ranch-dogs-site/pull/144) · `codex/wave6-02-past-goldendoodle-litters` against `main` · baseline `5262db6`

**Keep one public detail page per litter.** The preview consolidates three duplicate pairs, preserves 14 standalone archives and keeps two galleries of earlier litters. It serves 15 Goldendoodle histories with 85 puppy names, 54 individual portraits, parent information, original adult weight estimates and coat and color possibilities. The two photos on the separate Beatrix + Enzo gallery are additional to those 54. This is draft code. No production release or change to a business record.

## Audit and scope

[Full 79-path audit](litter-url-audit.tsv) records live and preview status, redirect destination, canonical, title, body words, sitemap membership, and exact internal referrers. It covers 18 litter paths, 18 corresponding gallery candidates, 19 previous-litter paths and 24 existing litter, gallery-group or archive aliases. The 24 unpublished paths still return 404. All 24 existing aliases retain their direct destinations. Across the full redirect configuration, no unconditioned destination is itself an unconditioned redirect source.

- I fetched every route in the [live sitemap](https://www.redranchdogs.com/sitemap.xml) and the local production sitemap, plus the extra candidates, without following redirects. All 199 live sitemap responses had the same titles, canonicals, HTML links and word counts as the untouched local build. All 196 preview entries returned 200 with one self-canonical URL. The old roots no longer generate standalone HTML.
- Body words are whitespace-separated text in the initial HTML body, excluding scripts, styles, noscript, the head and image alt attributes. This differs from counters that include titles. The homepage had 43 words and one Goldendoodle hub link, the Goldendoodle hub had 262 words and the Cavapoo hub had 36. These totals and all three titles stayed unchanged. Georgia’s 38-word detail page and 25-word root now lead to one 100-word page.
- HTML referrers are actual anchor destinations from the crawl. The React columns use local server rendering of the baseline and branch, including filter states collapsed to paths and excluding self-links. The initially closed previous-litters accordions were added from archive membership on the baseline and verified by opening all three in preview. They showed 22 distinct destinations, all direct 200s. No live logged-in session or outbound message history was used.
- I used the supplied Oct 1 through Dec 28 US Search Console all-query page rows to choose between twins. The export and brief disagree on some site-wide totals. No ranking or traffic improvement is claimed. The December 28 SEO research recommended historical pairing examples, explicit estimates and links to the breed guide. The existing hub rewrite remains intact.
- The 14 public root-only URLs are `/faye-sundance-may-2026`, `/ginny-butch-spring-2026`, `/whitley-waylon-april-2026`, `/penny-wyatt-spring-2026`, `/honey-bram`, `/june-waylon`, `/phoebe-waylon`, `/beatrix-knox`, `/honey-waylon`, `/phoebe-fynn`, `/phoebe-fynn-2`, `/tilly-redford`, `/faye-bodhe` and `/faye-bodhe-2`. No private twin is promoted. Phoebe + Fynn had separate February and August 2024 litters.
- `/litters/beatrix-enzo-planned-2026/past-puppies` and `/litters/reece-wyatt-summer-2026/past-puppies` show earlier puppies. Their source galleries and subject matter differ from those of the dated detail pages. Both remain self-canonical.

## Full redirect map

All paths below use `https://www.redranchdogs.com`. The same three paths on `redranchdogs.com` go straight to the matching www destination through a host-specific rule before the domain catch-all. No other URL moves or canonical-only substitutions.

| Old URL | New URL | Method | Reason |
| --- | --- | --- | --- |
| `/georgia-waylon-may-2026` | `/litters/georgia-waylon-may-2026` | Permanent 308 | Same May 23 birth date and five puppies. The detail page had search impressions and six HTML referrers versus one for the root. |
| `/reece-wyatt-summer-2026` | `/litters/reece-wyatt-summer-2026` | Permanent 308 | Same July 5 birth date and six puppies. The detail page had search impressions, eight HTML referrers versus one, and a link to an earlier litter gallery. |
| `/kylie-ranger-late-summer-2026` | `/litters/kylie-ranger-late-summer-2026` | Permanent 308 | Same September 22 birth date and six puppies. The detail page had a search click, seven HTML referrers versus one, and the existing `/kylie-ranger` redirect. |

Both URLs in each pair were self-canonical 200s. Only the retained paths appear in the supplied US all-query impression table for those three pairs. A missing row does not prove zero impressions. I found every duplicate archive portrait in its matching public puppy records. No external backlink inventory was supplied. The two `/past-puppies` pages document earlier pairings and keep their own URLs, as do all 14 standalone public root archives.

## Rollback

Before merging, close the draft to leave production unchanged. If merged with commit history intact, create a separate rollback branch from the affected integration tip and run `git revert --no-edit 8be43eec05750eb081c40133666bdbef3b3416b9`. This undoes all runtime changes together, including client routing, host and path redirects, generated crawler files, templates and checks. If squashed, revert the actual squash commit instead. Preserve subsequent work when resolving conflicts. Run `npm run build`, `npm run verify:routes`, `npm run check:rendered-links`, `npm run check:public-routes` and `npm run review:seo`. Regenerate the review document separately and route the rollback through review and the normal approved release. Verify all three roots again serve 200 with their original canonicals and sitemap entries in a fresh browser. Cached permanent redirects can persist.

## What families can see

The same historical notes and metadata feed React and the initial HTML. Public profiles supply the parents’ breeds and weights where available. The notes describe possibilities for each pairing. They make no claims about adult measurements, guaranteed coats or health. For pages without a public puppy profile, a name or approved archive picture stands on its own. The six older archives use existing pictures of the parents, including the combined Phoebe + Fynn portrait where the second individual portrait was missing.

The Goldendoodle archive now links to all 15 histories in served HTML. Each points to [the breed guide](https://www.redranchdogs.com/puppies/goldendoodle-puppies). The earlier Beatrix gallery does too. On the two affected breed cards, the existing secondary button jumps to the retained roster. The shared parent-litter list removes redundant cards. No data files, prices, availability, statuses, dates, hub copy or homepage content changed.

| Historical litter | Original body words | Preview body words | Puppies | Individual portraits |
| --- | ---: | ---: | ---: | ---: |
| `/litters/georgia-waylon-may-2026` | 38 | 100 | 5 | 5 |
| `/litters/beatrix-enzo-planned-2026` | 43 | 115 | 9 | 9 |
| `/litters/lulu-bram-fall-2026` | 35 | 86 | 4 | 4 |
| `/litters/evie-waylon-october-2026` | 41 | 101 | 7 | 7 |
| `/litters/daisy-waylon-october-2026` | 41 | 99 | 6 | 6 |
| `/faye-sundance-may-2026` | 26 | 105 | 6 | 6 |
| `/ginny-butch-spring-2026` | 28 | 102 | 6 | 6 |
| `/whitley-waylon-april-2026` | 26 | 101 | 6 | 6 |
| `/honey-bram` | 19 | 81 | 5 | 5 |
| `/june-waylon` | 18 | 95 | 7 | 0 |
| `/phoebe-waylon` | 20 | 86 | 4 | 0 |
| `/beatrix-knox` | 19 | 93 | 7 | 0 |
| `/honey-waylon` | 18 | 85 | 4 | 0 |
| `/phoebe-fynn` | 18 | 79 | 4 | 0 |
| `/phoebe-fynn-2` | 20 | 77 | 5 | 0 |

## Verification

All listed local commands passed. I used the requested individual checks instead of the full health chain, whose application-journey test simulates form submissions. No typecheck script exists.

| Check | Result |
| --- | --- |
| `npm run lint`, `npm run build`, `npm run validate:content`, `npm run check:source` | Clean lint and build. Content validation and redirect parity passed. The untouched baseline build also passed. |
| `npm run verify:routes`, `npm run check:rendered-links` | 196 sitemap entries, 224 rendered states and 13,209 internal links. No broken links, missing alt text, duplicate IDs or heading failures. |
| `npm run check:public-routes`, `npm run check:site-cohesion`, `npm run check:litter-puppy-cards` | 118 smoke routes at two widths, 173 cohesion checks and 71 card checks. |
| `npm run check:jsonld`, `npm run review:seo` | All 196 routes passed. No metadata warnings or blockers. Added checks for publication, duplicate records, rosters, portrait assets, alt text and breed links. |
| `npm run test:snapshot`, `npm run check:birth-order`, `npm run check:public-profile-links`, `npm run check:bundle-budget`, `npm run check:image-versions` | Passed. Snapshot tests used local fixtures. Initial JS and CSS stayed within budget. |
| Production preview on loopback port 46202 | All three old paths returned 308 in a single hop, preserving a query. Direct and client navigation retained fragments, showed the correct page, and supported Back. The two shared roster buttons landed on the right sections. The apex pattern matched only the three intended paths in a 247-path local configuration check. |
| 390 × 844 Chromium | 52 full-page screenshots including direct aliases, related pages, opened accordions and 16 HTML-only views. Inspected images and tightened phone spacing, added fallback margins and replaced the blank Fynn portrait slot. All new rosters matched React in order and portrait count. |

Screenshots are local in `~/codex-wave6-2026-12-30/results/02-past-goldendoodle-litters/screens/`. A route becomes a filename by dropping its leading slash and replacing subsequent slashes with `--`. For example, `litters--georgia-waylon-may-2026.png` shows React and `litters--georgia-waylon-may-2026--html.png` shows the initial HTML. The accordion images use `puppies--previous-litters--{breed}.png`. The audit is also saved in the same job directory.

**After an approved deployment**, request the old paths on both apex and www with a query. Verify a single permanent response to the www canonical, the live sitemap and actual edge behavior. Local preview skips host conditions. Use Search Console URL Inspection after recrawl to check selected canonicals. A local build cannot verify Google’s selection or a search lift.

## Files and integration order

- `vercel.json`, `scripts/litter-archive-routes.mjs`, `scripts/generate-crawler-files.mjs`, `public/sitemap.xml`, `public/llms-full.txt` handle redirects and crawler destinations.
- `src/App.jsx`, `src/pastGoldendoodles.js`, `src/buyerSeo.js`, `src/PuppyListingCard.jsx`, `src/styles.css` implement the shared history, metadata, navigation, portraits and layout.
- `scripts/prerender-page-data.mjs` and `scripts/generate-link-preview-pages.mjs` put the content into the initial response.
- `scripts/check-jsonld.mjs`, `scripts/check-site-cohesion.mjs` and `scripts/smoke-public-routes.mjs` check the new behavior.
- `docs/SEO_METADATA_REPORT.md` is a separate generated review commit. `litter-url-audit.tsv` and `REPORT.md` contain the evidence and review notes.

Review Job 02 first, then 01, then 03. Preserve both contributions to shared imports, page data, HTML generation and tests. Rebuild all generated files after integration. Resolve any root `REPORT.md` collision by retaining separate job reports. Leave the unrelated litter-status and Drive-path drafts independent. This draft does not authorize a release.

## Facts Adam must supply

- Confirm whether the website should still classify Whitley + Wyatt as previous. The operating brief lists the litter as active and fully reserved, so I left it out of new historical copy. [Upcoming Litters](https://www.redranchdogs.com/puppies/upcoming-litters) still links Tilly + Cash. No status edits were made there or to Mabel + Bram.
- Confirm birth order if the published order is uncertain. The 15 histories have no explicit numeric ranks. I retained the repo’s stable source order and the existing archive rosters. The two earlier Beatrix + Enzo photos have no verified puppy identities or birth date in that gallery.
- Supply approved portraits matched by name for June + Waylon, Phoebe + Waylon, Beatrix + Knox, Honey + Waylon and both Phoebe + Fynn litters if available. No photos were reassigned.
- Confirm generation for June + Waylon, Evie + Waylon and Daisy + Waylon. Confirm the historical size labels for June + Waylon, Ginny + Butch Cassidy and Faye + Sundance against their recorded weight ranges. The new summaries use the numeric estimates. Faye’s parent color field and portrait appear inconsistent, so I omitted her individual color.
- Public profiles and confirmed weights for Bram and Fynn, measured adult puppy weights, final coat outcomes and per-puppy colors would need separate confirmation before adding them. Several old go-home windows begin before eight weeks when compared with the recorded birth or delivery date. No dates were changed or added to the new historical summaries.
