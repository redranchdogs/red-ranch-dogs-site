export const homeHeroImage = {
  src: "/images/home/red-ranch-dogs-goldendoodle-puppy-hero-1365.jpeg",
  mobileSrc: "/images/home/red-ranch-dogs-goldendoodle-puppy-hero-900.jpeg",
  avif: "/images/home/red-ranch-dogs-goldendoodle-puppy-hero-1365.avif",
  mobileAvif: "/images/home/red-ranch-dogs-goldendoodle-puppy-hero-900.avif",
  mobileMedia: "(max-width: 760px)",
  desktopMedia: "(width > 760px)",
  alt: "Red Goldendoodle puppy with white paws and a peach bow"
};

// These public archives already publish the same sire portraits used by the
// historical litter pages. Keep the photo and caption separate from any profile.
const archivedSirePortraits = new Map([
  ["lulu-bram-fall-2026", "/honey-bram"],
  ["kylie-ranger-late-summer-2026", "/kylie-ranger-late-summer-2026"]
]);

export function litterPairingMedia(litter, parents, archives = {}) {
  const mama = parents.find((parent) => parent.slug === litter.mamaSlug);
  const archive = archives[archivedSirePortraits.get(litter.slug)];
  const archivePhoto = archive?.parentPhotos?.find((photo) => photo.name === litter.stud && photo.image);
  const stud = parents.find((parent) => parent.slug === litter.studSlug)
    || (archivePhoto && { name: archivePhoto.name, mainPhoto: archivePhoto.image });
  const gallery = litter.weeklyUpdateGallery || [];
  const fallback = litter.parentPairingImage || litter.image || gallery[0];
  const hasParentPairing = Boolean(mama?.mainPhoto && stud?.mainPhoto);
  return { mama, stud, gallery, fallback, hasParentPairing };
}

// React 18 forwards the native attribute under its lowercase spelling.
export const highImagePriority = { fetchpriority: "high" };
