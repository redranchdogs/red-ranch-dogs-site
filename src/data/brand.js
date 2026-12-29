const locality = "Salado";

export const brand = {
  name: "Red Ranch Dogs",
  website: "https://www.redranchdogs.com/",
  tagline: "Country Raised Doodles",
  phone: "512-309-1077",
  sms: "sms:+15123091077",
  email: "support@redranchdogs.com",
  paymentEmail: "adam@redranchdogs.com",
  instagram: "https://www.instagram.com/redranchdogs/",
  googleReviews: "https://www.google.com/maps/search/?api=1&query=Red%20Ranch%20Dogs&query_place_id=ChIJ70JDw_7GNIURHsrR6cWBqXQ",
  location: `${locality}, Texas`,
  regionCode: "TX",
  logo: "/images/seed/red-ranch-dogs-2026-logo-wide.png",
  favicon: "https://images.squarespace-cdn.com/content/v1/5f62b20fcd7dbb04e4f4f5a6/18651cef-f4eb-4430-9ab3-2826e9d3b2fc/favicon.ico?format=100w"
};

export const pickupAreas = [locality, "Central Texas"];
export const pickupAreaSummary = `Most families pick up in ${pickupAreas.join(" or ")}.`;
export const minimumGoHomeWeeks = 8;
export const goHomeAgeSummary = `Puppies go home when they are at least ${minimumGoHomeWeeks} weeks old.`;

export const localBusinessDetails = {
  name: brand.name,
  url: brand.website,
  telephone: `+1${brand.phone.replace(/\D/g, "")}`,
  // TODO(Adam): Confirm hours. Include hours or a street address only after they're public on the site.
  address: {
    "@type": "PostalAddress",
    addressLocality: locality,
    addressRegion: brand.regionCode
  },
  // TODO(Adam): Confirm any delivery regions before adding them. The site names only pickup areas.
  areaServed: pickupAreas
};
