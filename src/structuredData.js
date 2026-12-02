import { brand, faqs, guardianProgram } from "./data/siteData.js";
import { publicDollarAmount } from "./litterCardAvailability.js";
import { resolveImageUrl } from "./imageVersions.js";

import { canonicalUrl, siteOrigin } from "./siteUrls.js";
const socialProfiles = [brand.instagram, brand.googleReviews].filter(Boolean);

const primaryServiceAreas = [
  "Salado",
  "Austin",
  "San Antonio",
  "Dallas",
  "Fort Worth",
  "Houston",
  "Dallas-Fort Worth",
  "Waco",
  "Temple",
  "Belton",
  "Georgetown",
  "Round Rock",
  "Killeen",
  "Central Texas",
  "Texas"
];

export function organizationSchema() {
  return {
    "@type": "Organization",
    "@id": `${siteOrigin}/#organization`,
    name: "Red Ranch Dogs",
    url: `${siteOrigin}/`,
    description: "A family-run doodle breeding program in Salado, Texas specializing in Goldendoodles, Cavapoos, and Bernedoodles.",
    logo: `${siteOrigin}/images/seed/red-ranch-dogs-2026-logo-wide.png`,
    sameAs: socialProfiles,
    slogan: brand.tagline,
    foundingLocation: { "@type": "Place", name: "Salado, Texas" },
    contactPoint: [{
      "@type": "ContactPoint",
      telephone: `+1${brand.phone.replace(/\D/g, "")}`,
      email: brand.email,
      contactType: "customer service",
      areaServed: "US"
    }]
  };
}

export function websiteSchema() {
  return {
    "@type": "WebSite",
    "@id": `${siteOrigin}/#website`,
    name: "Red Ranch Dogs",
    url: `${siteOrigin}/`,
    publisher: { "@id": `${siteOrigin}/#organization` }
  };
}

export function localBusinessSchema() {
  return {
    "@type": "LocalBusiness",
    "@id": `${siteOrigin}/#local-business`,
    name: "Red Ranch Dogs",
    url: `${siteOrigin}/`,
    telephone: `+1${brand.phone.replace(/\D/g, "")}`,
    email: brand.email,
    description: "Red Ranch Dogs is a family-run puppy program in Salado, Texas raising Goldendoodles, Cavapoos, and Bernedoodles.",
    image: `${siteOrigin}${brand.logo}`,
    slogan: brand.tagline,
    sameAs: socialProfiles,
    hasMap: brand.googleReviews,
    address: {
      "@type": "PostalAddress",
      addressLocality: "Salado",
      addressRegion: "TX",
      addressCountry: "US"
    },
    areaServed: primaryServiceAreas.map((area) => ({
      "@type": "Place",
      name: area
    })),
    knowsAbout: ["Goldendoodles", "Cavapoos", "Bernedoodles", "Poodle genetics", "Doodle generations", "Doodle puppy waitlists", "Doodle coat traits"],
    contactPoint: [
      {
        "@type": "ContactPoint",
        telephone: `+1${brand.phone.replace(/\D/g, "")}`,
        email: brand.email,
        contactType: "customer service",
        areaServed: "US",
        availableLanguage: "English"
      }
    ],
    parentOrganization: {
      "@id": `${siteOrigin}/#organization`
    }
  };
}

export const doodleGenerationFaqs = [
  {
    question: "Is F1B always better?",
    answer: "No. F1B can be a good fit for lower-shedding goals, but it is not automatically better for every family. Parent traits and the actual pairing matter."
  },
  {
    question: "Are multigen doodles hypoallergenic?",
    answer: "No dog is fully hypoallergenic. Multigen planning can support lower-shedding goals, but allergies are personal and results can vary by family and puppy."
  },
  {
    question: "Why not only breed early generations?",
    answer: "Early generations can be wonderful, but they can also carry more variation. Our multigen focus lets us preserve the traits we want Red Ranch families to experience."
  }
];

function normalizeFaqRecord(record) {
  if (Array.isArray(record)) {
    return {
      question: record[0],
      answer: record[1]
    };
  }

  return {
    question: record?.question,
    answer: record?.answer
  };
}

function faqRecordsForPath(path, faqProfiles, breedProfiles) {
  if (path === "/guardian-program/faq") {
    return guardianProgram.faqs.map(normalizeFaqRecord);
  }

  if (path === "/puppies/doodle-generations") {
    return doodleGenerationFaqs.map(normalizeFaqRecord);
  }

  if (path === "/process/faq") {
    return (faqProfiles.length ? faqProfiles : faqs).map(normalizeFaqRecord);
  }

  const breed = breedProfiles.find((item) => item.route === path);
  if (breed?.faqCategory) {
    return faqProfiles
      .filter((item) => item.category === breed.faqCategory)
      .map(normalizeFaqRecord);
  }

  return [];
}

export function faqSchemaForPath(path, faqProfiles, breedProfiles) {
  const records = faqRecordsForPath(path, faqProfiles, breedProfiles).filter((item) => item.question && item.answer);
  if (!records.length) return null;

  const canonical = canonicalUrl(path);
  return {
    "@type": "FAQPage",
    "@id": `${canonical}#faq`,
    mainEntity: records.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer
      }
    }))
  };
}

// Use a single publicly displayed price and an individual profile. A litter
// without individual profiles, a reserved puppy, or a price range is ineligible.
export function puppyProductSchema(puppy, litter) {
  if (!puppy || !litter || [puppy, litter].some((record) => /^(hidden|private)$/i.test(String(record.visibility || "").trim()))) return null;
  if (String(puppy.status || "").trim().toLowerCase() !== "available" ||
    String(litter.status || "").trim().toLowerCase() !== "current litter") return null;

  const price = publicDollarAmount(puppy.price);
  const photo = resolveImageUrl(puppy.mainPhoto || puppy.image);
  if (!price || !photo) return null;

  const url = canonicalUrl(`/puppies/${puppy.slug}`);
  return {
    "@type": "Product",
    "@id": `${url}#puppy`,
    name: `${puppy.name}, ${puppy.breed} puppy`,
    description: puppy.description || `${puppy.name} is a ${puppy.breed} puppy from the ${puppy.litter} litter.`,
    url,
    image: new globalThis.URL(photo, siteOrigin).href,
    offers: {
      "@type": "Offer",
      "@id": `${url}#offer`,
      url,
      price,
      priceCurrency: "USD",
      availability: "https://schema.org/InStock",
      seller: { "@id": `${siteOrigin}/#local-business` }
    }
  };
}
