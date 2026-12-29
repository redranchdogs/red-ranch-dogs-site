import { brand } from "./data/brand.js";
import { articleForPath } from "./data/puppyGuideIndex.js";
import { resolveImageUrl } from "./imageVersions.js";

export const homeHeroImage = {
  src: "/images/home/red-ranch-dogs-goldendoodle-puppy-hero-1365.jpeg",
  mobileSrc: "/images/home/red-ranch-dogs-goldendoodle-puppy-hero-900.jpeg",
  mobileMedia: "(max-width: 760px)",
  alt: "Goldendoodle puppy from Red Ranch Dogs in Salado, Texas"
};

export const defaultSocialImage = new globalThis.URL("/images/seed/red-ranch-dogs-link-preview.png", brand.website).href;
const logo = { image: defaultSocialImage, imageAlt: "Red Ranch Dogs logo on a clean white background" };

// Keep the approved logo on profile previews. Individual portraits belong
// to the page schema. Guide articles already have dedicated cover photos.
export function shareImageFor(path) {
  const article = articleForPath(path);
  if (!article) return logo;
  return {
    image: new globalThis.URL(resolveImageUrl(article.image), brand.website).href,
    imageAlt: article.imageAlt
  };
}
