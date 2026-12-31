# Website and agreement decisions

December 31, 2026 (Central time)

All 23 items are settled for this draft. The public brand stays Red Ranch Dogs. The [four agreement drafts](https://github.com/redranchdogs/red-ranch-dogs-site/pull/154) are a separate review. This branch does not replace public PDFs, change the live signing process or alter any signed agreement.

The comparison used the [September 17 purchase agreement](../public/agreements/red-ranch-dogs-puppy-purchase-agreement-2026-09-17.pdf), the December 10 individual payment plan, the [current stud terms](../src/studAgreementContract.js) and the guardian review. The decisions below govern the proposed copy where it differs from those sources.

## Choosing a puppy, paying and arranging a return

See the [buyer pages and application](../src/App.jsx), [shared terms](../src/data/puppyPolicy.js), [waitlist wording](../src/data/waitlistPolicy.js), [buyer FAQ](../src/data/faqs.json) and [puppy guide](../src/data/puppyGuide.js).

| Item | Status | Decision |
| --- | --- | --- |
| W1. Seller | Settled | The contracting party is Red Ranch Dogs LLC. We share the agreement and payment terms before payment. |
| W2. Reservation and waitlist | Settled | Among the families we feel comfortable placing an available puppy with, the first to pay the deposit officially reserves that puppy. A $500 non-refundable deposit puts you on the waitlist for your chosen breed and goes toward your puppy’s price. We contact families in deposit order. You have two years from your deposit date to choose a puppy. If you haven’t chosen by then, we remove you from the online waitlist and you lose your place in line. You can still reach out later to use your deposit. The purchase draft explains that returning families rejoin at the back of the current line. |
| W3. Balance and pickup | Settled | Confirm the balance, deadline and go-home date in writing. Full payment must clear before pickup or delivery unless a signed plan sets its own schedule. Handoff is within 7 days after the go-home date unless otherwise agreed in writing. No holding fee applies. After missed payment or pickup, contact the family. Only after 14 days without a response may the reservation be released. The deposit stays usable. |
| W4. Payment plans | Settled | Written quotes set the total. Plans are private and individual. A separate signed plan sets the method, dates and terms. |
| W5. Non-health returns | Settled | The buyer pays for direct return. Possession day is eligible. Receipt is due by 11:59 PM CT on the 14th calendar day after possession. If we cannot accommodate a timely request, the first handoff we offer counts. Refund the price less the $500 deposit once by the original method within 14 calendar days of receipt. No refund after the window. Rehoming help continues at any age. |
| W6. Return and transfer | Settled | Contact us first. Never surrender to a shelter, rescue, pound or research facility. Transfer the chip when rehoming. No third-party transfer before payoff. A current or paid-off plan uses the same window and only amounts paid less the deposit, with remaining installments canceled. The puppy, papers and chip registration return to the LLC. Plan §7 governs default, with no refund. The signed plan controls conflicts. |

## Handoff, health and care

See [What Comes With Your Puppy and fallback answers](../src/data/siteData.js), [the alert template](../lib/puppy-alert-welcome.js) and [crawler summaries](../scripts/generate-crawler-files.mjs).

| Item | Status | Decision |
| --- | --- | --- |
| W7. Delivery | Settled | Delivery and transport fees are separate, paid directly to Nicole Scott and Geoff Scott, not to Red Ranch Dogs, and never count toward the puppy’s balance. The buyer takes responsibility at pickup or delivery handoff. Travel is outside lifetime support. |
| W8. Health package | Settled | Provide age-appropriate vaccinations, deworming, a microchip and a vet exam report. Register the chip and email the details. We guarantee good health at go-home apart from possible intestinal parasites. The buyer pays for treatment, including repeats. |
| W9. Supplies and support | Settled | Every puppy goes home with health and vaccine records, microchip details, a Puppy Pal comfort toy, a food sample, toys and chews, and a care guide. Socialization, early training and lifetime support describe our work with puppies and families. |
| W10. Guarantee and exam | Settled | Two years from possession cover serious inherited or congenital conditions that threaten life or prevent companion function. Notify us within seven calendar days of diagnosis. We encourage an exam within three business days. Skipping it leaves genetic coverage intact. |
| W11. Remedy and exclusions | Settled | Original buyer only. A future replacement of equal or lesser value depends on availability, with no color or sex guarantee. The buyer may keep the dog, receives no original shipping refund and pays replacement travel. We pay agreed costs for requested tests or second opinions. The disclosure lists viral illness, infections, improper bites, stress conditions, hernias, hypoglycemia, parasites, cancer, endocrine disorders and conditions caused by injury, toxins or foreign objects. General vet bills are excluded. |
| W12. Ownership under a plan | Settled | The signed plan sets transfer of ownership, registration papers and chip registration. The guarantee applies while payments are current. |
| W13. Care | Settled | Explain the indoor home, nutrition, wellness and parasite care requirements and the restriction on strenuous exercise before one year. First-year obedience training is recommended. |
| W14. Application | Settled | Link the purchase agreement beside the acknowledgment. Companion only, no breeding rights. Spay or neuter by 18 months, including gonad-sparing surgery, and send proof. Missing proof voids coverage. Publicly posted photos and videos of the dog may be used for marketing. |

## Stud services

See [Stud Services and Reproductive Services](../src/studServices.js) and the [inquiry form](../src/App.jsx).

| Item | Status | Decision |
| --- | --- | --- |
| W15. Brucellosis | Settled | For side-by-side AI and shipped semen, require a negative result dated within 30 days before the first breeding session or shipment. |
| W16. Fees | Settled | $1,500 covers one heat cycle and up to two sessions or shipments, including side-by-side AI in Salado. Pay before breeding or shipment. Shipped semen adds $350 per shipment. The dam owner pays for progesterone testing, the dam’s vet care and courier. Charge the client $125 per guardian session only on a repeat. Itemize other charges before booking. |
| W17. Priority and cancellation | Settled | The $1,500 stud fee is nonrefundable once paid. Priority before the first session or shipment gives full credit within 14 days or a rebreed on the next heat. Later priority moves remaining attempts to the next heat or a substitute, with no new fee. A displaced repeat moves to a later cycle or substitute. Client cancellation gives credit. All stud fee credits are for the same dam within 12 months and never convert to refunds. Missed cycles or no ovulation move to the next heat at no new fee. |
| W18. Repeat | Settled | One repeat on the next heat if a licensed vet certifies nonconception or confirms a pregnancy that produced no live puppy. One live puppy does not qualify. Use the same stud if available or a suitable replacement. Shipping, veterinary and guardian costs remain separate. |
| W19. Shipping | Settled | The dam owner arranges and pays for the receiving clinic and courier. Check viability before first shipment. Only handling by a licensed reproductive veterinary clinic qualifies for the shipped pregnancy guarantee. If viable semen cannot ship or we cannot perform, credit the stud fee or rebreed without counting an attempt. Never refund the stud fee. Refund unused $350 shipment fees. Incurred courier costs remain due. |
| W20. Records and follow-up | Settled | Obtain genetic results, brucellosis result and progesterone timing before service. Afterward collect the whelping date, photos or video and any possible hereditary concerns. Promotional credit is “Red Ranch Dogs”. Puppies belong to the dam owner and may not go to pet stores, research facilities or shelters. |

## Guardian homes

See the [guardian FAQ](../src/data/publicFaqs.js) and [guardian application](../src/App.jsx).

| Item | Status | Decision |
| --- | --- | --- |
| W21. Household pets | Settled | As placement guidance, other pets can be fine as long as they are safely managed and spayed or neutered. |
| W22. Location and moves | Settled | Female guardians live within about 60 minutes of Salado. Stud guardians live in Salado or within about 30 minutes. Give 30 days’ notice before a planned move. A move outside the area ends placement. Return a stud immediately and arrange a female’s return within 7 days. |
| W23. Clinics and costs | Settled | Guardians pay for routine and non-breeding care, including emergencies. We pay for breeding-related care, breeding emergencies and care here during breeding stays. Discuss unclear costs after urgent care. Use a reputable vet of the guardian’s choice for a female. For a stud use Jarrell Animal Hospital, or the nearest emergency clinic if Jarrell is closed or cannot see him promptly in an emergency. Never delay emergency care over payment. |
