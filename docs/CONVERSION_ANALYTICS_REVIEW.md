# Conversion Analytics Review

This is the lightweight analytics contract for the public Red Ranch Dogs website. Vercel Web Analytics remains enabled for traffic and device trends. GA4 is a secondary analytics layer when `VITE_GA_MEASUREMENT_ID` is configured. The Google Sheets / CRM intake path remains the source of truth for actual leads.

## Current Tracked Events

| Event | Source | How to read it |
| --- | --- | --- |
| `cta_apply_click` | Navigation click | Behavior signal only |
| `cta_call_click` | Navigation click | Behavior signal only |
| `cta_email_click` | Navigation click | Behavior signal only |
| `cta_reserve_click` | Form lifecycle | Behavior signal only |
| `cta_text_click` | Navigation click | Behavior signal only |
| `form_start` | Form lifecycle | Behavior signal only |
| `form_submit_attempt` | Form lifecycle | Behavior signal only |
| `form_submit_error` | Form lifecycle | Behavior signal only |
| `form_submit_success` | Form lifecycle | Compare totals by form type with intake records |
| `form_validation_error` | Form lifecycle | Behavior signal only |
| `puppy_buyer_application_success` | Form lifecycle | Behavior signal only |
| `puppy_buyer_inquiry_success` | Form lifecycle | Behavior signal only |
| `social_google_reviews_click` | Navigation click | Behavior signal only |
| `social_instagram_click` | Navigation click | Behavior signal only |
| `view_application_waitlist_click` | Navigation click | Behavior signal only |
| `view_available_puppies_click` | Navigation click | Behavior signal only |
| `view_breed_page_click` | Navigation click | Behavior signal only |
| `view_current_litters_click` | Navigation click | Behavior signal only |
| `view_guardian_program_click` | Navigation click | Behavior signal only |
| `view_litter_click` | Navigation click | Behavior signal only |
| `view_parent_click` | Navigation click | Behavior signal only |
| `view_pickup_delivery_click` | Navigation click | Behavior signal only |
| `view_pricing_click` | Navigation click | Behavior signal only |
| `view_process_click` | Navigation click | Behavior signal only |
| `view_puppy_or_breed_click` | Navigation click | Behavior signal only |
| `view_stud_services_click` | Navigation click | Behavior signal only |
| `view_upcoming_litters_click` | Navigation click | Behavior signal only |

## Action Tracking Review

| Buyer action | Expected event | Status | Path | Source of truth |
| --- | --- | --- | --- | --- |
| Apply CTA | `cta_apply_click` | Tracked | /apply | Lead Queue when the form submits |
| Text Us tap | `cta_text_click` | Tracked | sms link | Phone/message history |
| Available Puppies view | `view_available_puppies_click` | Tracked | /puppies/available | Vercel page view + CTA event |
| Current Litters view | `view_current_litters_click` | Tracked | /puppies/current-litters | Vercel page view + CTA event |
| Litter detail view | `view_litter_click` | Tracked | /litters/* | Vercel page view + CTA event |
| Puppy application received | `puppy_buyer_application_success` | Tracked | /api/forms | CRM application intake |
| Successful form | `form_submit_success` | Tracked | /api/forms | Website Leads + Lead Queue |

## Attribution Contract

The website preserves first-touch and last-touch marketing attribution in first-party browser storage, then submits the captured fields with successful lead forms.

Tracked attribution fields:

- `landingPage`
- `referrer`
- `utmSource`
- `utmMedium`
- `utmCampaign`
- `utmContent`
- `utmTerm`
- `gclid`
- `gbraid`
- `wbraid`
- `firstLandingPage`
- `firstReferrer`
- `firstUtmSource`
- `firstUtmMedium`
- `firstUtmCampaign`
- `firstUtmContent`
- `firstUtmTerm`
- `firstGclid`
- `firstGbraid`
- `firstWbraid`
- `lastLandingPage`
- `lastReferrer`
- `lastUtmSource`
- `lastUtmMedium`
- `lastUtmCampaign`
- `lastUtmContent`
- `lastUtmTerm`
- `lastGclid`
- `lastGbraid`
- `lastWbraid`

Google click IDs are stored as metadata only. Keep names, emails, phone numbers, addresses, message text and private answers out of analytics. The application submission ID stays in the delivery payload for retries and CRM intake. Compare application totals by period because neither analytics event includes that ID.

## GA4 Contract

- GA4 loads only when `VITE_GA_MEASUREMENT_ID` exists.
- Vercel Analytics stays mounted through `<Analytics />`.
- GA4 automatic page views are disabled with `send_page_view: false`; the SPA sends one `page_view` event after route changes.
- GA4 mirrors `puppy_buyer_application_success`, `puppy_buyer_inquiry_success`, `form_start`, `form_submit_success`, `cta_apply_click`, `cta_text_click`, `view_available_puppies_click`, and `view_litter_click`.
- GA4 event payloads use non-private labels such as `form_type`, `page_path`, `from_path`, and `link_target`.
- Count `puppy_buyer_application_success` once per confirmed application. The same receipt also emits `form_submit_success` across form types. Adding them double-counts applications.
- Do not connect GA4 key events to Google Ads until Adam explicitly approves that separate step.

## First Live Readout

Use this as the first live analytics pass after the site has had a few real traffic days:

1. In Vercel Analytics, compare mobile, desktop, and tablet traffic for Home, Available Puppies, Current Litters, Apply, Contact, and litter detail pages.
2. In GA4 Realtime or DebugView, confirm route changes produce page views without duplicates.
3. Check whether Apply, Text Us, Available Puppies, litter-detail clicks, form starts, and successful forms appear as GA4 events.
4. Compare `form_submit_success` counts with rows added to Lead Queue for the same period.
5. If page views are high but form starts are low, review that page for CTA placement and clarity.
6. If form starts are high but successful submissions are low, review form validation, field burden, and error messaging before changing the CRM.

## Conversion Questions To Review Weekly

1. How many visitors reached Available Puppies, Current Litters, Apply, Contact, Guardian Application, and Stud Services?
2. How many form starts became successful submissions?
3. Which CTA paths are producing real rows in Lead Queue?
4. Are mobile visitors tapping Apply, Text Us, or View Current Litters from the expected pages?
5. Do any popular pages have traffic but no matching lead activity?

## Source Of Truth

- Vercel Analytics: page views, referrers, device and visitor behavior, and supported custom events.
- GA4: secondary page-view and event trend reporting when `VITE_GA_MEASUREMENT_ID` is configured.
- Website Leads: immutable raw submission archive.
- Lead Queue: daily working inbox and first CRM handoff point.
- Submission ID: stable join key between website submission, Lead Queue, email notification, and future CRM record.

## Notes For The CRM Build

- Treat `form_submit_success` as a helpful analytics signal, but do not use analytics as the official lead record.
- Lead Queue should remain the CRM intake source until the CRM owns the form backend.
- If an analytics platform does not expose every custom event clearly on the current plan, continue using Lead Queue counts for conversion truth and analytics for visitor behavior.
