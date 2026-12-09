export const homeHeroImage = {
  src: "/images/home/red-ranch-dogs-goldendoodle-puppy-hero-1365.jpeg",
  mobileSrc: "/images/home/red-ranch-dogs-goldendoodle-puppy-hero-900.jpeg",
  avif: "/images/home/red-ranch-dogs-goldendoodle-puppy-hero-1365.avif",
  mobileAvif: "/images/home/red-ranch-dogs-goldendoodle-puppy-hero-900.avif",
  mobileMedia: "(max-width: 760px)",
  desktopMedia: "(width > 760px)",
  alt: "Red Goldendoodle puppy with white paws and a peach bow"
};

export function litterPairingMedia(litter, parents) {
  const mama = parents.find((parent) => parent.slug === litter.mamaSlug);
  const stud = parents.find((parent) => parent.slug === litter.studSlug);
  const gallery = litter.weeklyUpdateGallery || [];
  const fallback = litter.parentPairingImage || litter.image || gallery[0];
  const hasParentPairing = Boolean(mama?.mainPhoto && stud?.mainPhoto);
  return { mama, stud, gallery, fallback, hasParentPairing };
}

// React 18 forwards the native attribute under its lowercase spelling.
export const highImagePriority = { fetchpriority: "high" };
