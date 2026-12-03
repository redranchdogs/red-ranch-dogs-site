export const publicPreviousLitterGroups = [
  {
    group: "Goldendoodles",
    name: "Previous Litters Goldendoodles",
    href: "/previous-litters-goldendoodles",
    copy: "Mini, petite mini, and micro Goldendoodle litter history."
  },
  {
    group: "Bernedoodles",
    name: "Previous Litters Bernedoodles",
    href: "/previous-litters-bernedoodles",
    copy: "Browse previous Red Ranch Dogs Bernedoodle pairings with parent dogs, puppy photo examples, coat notes, and size history."
  },
  {
    group: "Cavapoos",
    name: "Previous Litters Cavapoos",
    href: "/previous-litters-cavapoos",
    copy: "Browse previous Red Ranch Dogs Cavapoo pairings with parent dogs, puppy photo examples, coat notes, and size history."
  }
];

export function isPublicPreviousLitter(litter) {
  return litter?.visibility === "public" && publicPreviousLitterGroups.some((group) => group.group === litter.group);
}
