# Website recovery checklist

Use this checklist after a bad release, a missing media folder or a gap in application receipts. A source rollback can restore the site code and its checked-in public copy. It cannot recover a workbook, a camera original or an unprocessed application.

## Practice offline

From a local website checkout with Node 22 or later, run `npm run test:recovery`. This drill uses built-in Node modules, in-memory examples and fictional IDs. It needs no login, browser, backup access or running server. It checks five independent results. The example allows a 24-hour window ending at noon Central on the fictional incident date. For a real incident, agree on the recovery window and use timestamps with an explicit offset. The drill rejects ambiguous times, checks each queue against its own saved order, and compares each fictional acknowledgment with a separately recorded lead and family link.

A green test run proves the rehearsal caught the deliberate failures. It says nothing about the existence, freshness or restorability of real backups. The drill has no input for real exports and no replay or submit step.

## During an incident

Record the first and last affected times in Central time with the UTC offset. Preserve the original evidence and work only on an isolated, access-controlled copy. Keep customer records, workbook IDs, media identifiers and receipt details out of Git, Actions, public tickets and screenshots. Use counts and positions for the handoff.

| Check | Evidence to compare | Stop and hold when |
| --- | --- | --- |
| Code | Website owner matches the last known-good deployment to a full source commit. In a separate local checkout, compare the public files, build and run `npm run check:accuracy`. | The revision is uncertain, the local checks fail or rollback would replace newer approved listings. Do not deploy from the drill. |
| Website Hub | Check the actual workbook IDs and revisions privately. Verify capture time, integrity and that every required tab opens. Compare headers, totals, formulas, dates, puppy ranks and litter order with the approved control copy. | Any copy is missing, stale, from the wrong revision, unreadable or out of order. A recent file modification date is insufficient. |
| Original media | Media owner matches original file IDs, byte counts and checksums by litter, week and puppy in birth order. Preserve the order of shots within each puppy and keep collar ID photos private. | An original is missing, renamed ambiguously, duplicated, changed or assigned to another puppy. A site image, thumbnail, folder name or video link cannot replace it. |
| Submissions | Compare the immutable Website Leads history with the expected first and last Submission IDs, count and sequence. Check the separate Lead Queue against its own saved state and join by Submission ID. Preserve newer work and any rows after the cutoff. | A missing, repeated or changed ID, an unexplained gap, a stale workbook or a queue discrepancy blocks reconciliation. Do not rebuild the queue or overwrite rows. |
| CRM handoffs | In archive order, identify forms expected to reach CRM at that time. Ask the CRM owner to match each receipt to the submission and event IDs, form type, response status and linked lead and family. Account separately for archive-only forms. | An absent reply is outstanding. An ambiguous, duplicate, conflicting or unexpected receipt needs CRM review. A successful browser response, email or analytics event alone cannot prove the link. |

### Workbook coverage

Check **Puppy Tracker**, **Litters**, **Previous Litters**, **Parent Dogs** and **Public Waitlist** across the corresponding Hub workbooks. Litters and Previous Litters share a workbook. The submissions workbook contains **Website Leads** and **Lead Queue**. The Ops Safety contract requires Website Submissions, Working Payments and Master Waitlist. The website Hub copies need separate evidence. Master Waitlist does not establish coverage for Public Waitlist. Workbook export integrity alone cannot confirm formulas, sharing permissions or Apps Script behavior.

### Handoff and decision

Keep a separate verified, missing or uncertain result for each row. Record the source, incident window, counts, order of exceptions, owner, requested verification and blocker. Preserve the original IDs privately. A duplicate CRM response can describe a previously accepted application. Leave it for verification against its original link. Never replay, regenerate IDs, submit a form, contact a family, restore a workbook or change CRM state from this checklist.

The Website owner handles source and public display, the Hub and media owners verify their copies, and CRM owns receipt resolution. Ask Adam for a separate decision on any actual restore or release after the owners account for all newer changes and unresolved handoffs. Keep the pre-incident and current copies intact until that decision.

See also [the website and CRM boundary](CRM_WEBSITE_INTEGRATION_CHECKLIST.md) and [Website Health](WEBSITE_HEALTH_CHECK_WORKFLOW.md).
