import { doodleGenerationFaqs, guardianFaqs } from "./data/publicFaqs.js";

// Mark each question up on its primary page only. Breed and process pages
// repeat excerpts from the puppy FAQ. Omit whole answers that mention prices.
const priceText = /[$€£]\s*\d|\b(?:price[sd]?|pricing|priceCurrency|priceRange|offers|aggregateOffer|offerCatalog|hasOfferCatalog|USD)\b/i;

export function buildFAQPage(path, canonical, puppyFaqs, breedGuide) {
  let records;
  if (path === "/process/faq") records = puppyFaqs;
  else if (path === "/guardian-program/faq") records = guardianFaqs.map(([question, answer]) => ({ question, answer }));
  else if (path === "/puppies/doodle-generations") records = doodleGenerationFaqs;
  else if (breedGuide) records = breedGuide.faqs;
  else return null;

  const mainEntity = records
    .filter(({ question, answer }) => question?.trim() && answer?.trim() && !priceText.test(question) && !priceText.test(answer))
    .map(({ question, answer }) => ({
      "@type": "Question",
      name: question,
      acceptedAnswer: { "@type": "Answer", text: answer }
    }));

  return mainEntity.length ? { "@type": "FAQPage", "@id": `${canonical}#faq`, mainEntity } : null;
}
