# Lead source attribution

Every site form uses the same first-party attribution capture and signed CRM delivery. A touch records the supported UTM values, Google and social click IDs, referring page, landing page and capture time. Page URLs keep the origin and path. Campaign data travels in separate allowlisted fields. Arbitrary URL parameters, fragments and credentials are excluded from the new touch objects. This capture adds no browser calls to ad or analytics providers and adds no fields to the existing GA4 form events.

The first touch is the earliest active acquisition. An external referrer or a new tagged entry can replace the last touch. Same-site navigation, reloads, browser history and untagged returns preserve active touches. A form picks up attribution recorded in other tabs and keeps the same attribution and submission ID on retry. Touches become ineligible 90 days after capture. The browser can still submit when storage is unavailable. Attribution capture honors Global Privacy Control and Do Not Track.

The form API accepts the nested `attribution.firstTouch` and `attribution.lastTouch` fields and retains existing flat fields for older callers. Both formats strip URL queries, fragments and credentials. The current Sheet backup keeps its existing columns. Full touch records, including TikTok and Meta click IDs, travel through signed CRM intake. If a CRM receipt cannot be read or confirmed, the API makes one retry with the same event ID and a fresh signature. The form also accepts a confirmed Sheet or email fallback.

The CRM normalizes both touches and uses the earliest available touch for the acquisition channel shown in the report. Both repositories carry identical copies of `src/lead-source.mjs` and `contracts/lead-source-cases.json`:

- A Google click ID, a Google Ads tag, or a Google source or referrer with a paid search medium maps to Google Ads. An unpaid Google source or referral maps to Google organic.
- A TikTok click ID maps to TikTok. An Instagram, Facebook, TikTok or YouTube tag or recognized referrer maps to that channel. A Facebook click ID without other channel evidence maps to Facebook. Instagram evidence takes precedence over a shared Meta click ID.
- An additional organic or referral source maps to Other organic or referral. A captured landing with no acquisition evidence maps to Direct. Missing data or an unrecognized paid source maps to Unknown.

`npm run test:forms` checks the shared source table, expiry, payload validation and signed intake. `npm run check:lead-source-browser` runs fictional submissions locally in Chromium and WebKit and can save 390x844 screenshots using `LEAD_SOURCE_SCREENSHOT_DIR`.
