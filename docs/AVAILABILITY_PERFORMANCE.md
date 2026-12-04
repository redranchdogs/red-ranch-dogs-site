# Availability performance

Run `npm run build` and then `npm run check:availability-performance` with the repository's existing Playwright Chromium. The check uses the local build and blocks external requests. Website Health also runs the budget after building.

- Target INP below 200 ms. The check exercises real breed-tab clicks on phone and desktop and budgets Event Timing and a click-to-paint proxy. Production INP requires field measurements.
- The puppy list and its photos should contribute zero layout shift. The check delays the images and compares the positions and sizes of the cards before and after decode.
- Keep the prerendered roster readable without JavaScript. Keep the original portrait as the fallback, supply its dimensions, and defer photos after the first visible row. The budget expects a smaller WebP source for JPEG or PNG originals over 120 KiB.

Keep prices, availability rules and health or genetic claims intact during performance work.
