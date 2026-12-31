// Pairing-specific notes from public litters and previousLitters. Keep these
// separate from predictions about future puppies or measured adult outcomes.
const pairingNotes = {
  "georgia-waylon-may-2026": "Georgia has a wavy apricot coat and Waylon has red abstract markings. For their puppies we expected straight to wavy coats, with apricot and red abstract among the possibilities.",
  "beatrix-enzo-planned-2026": "This was Beatrix and Enzo’s second litter together. Both parents are Goldendoodles. The F1B-style description refers to the projected breed mix. We expected wavy to curly coats in warm apricot and red.",
  "lulu-bram-fall-2026": "For Lulu’s first litter with Bram, we expected straight to wavy coats. The color possibilities included deep red, red abstract, caramel and red chocolate.",
  "evie-waylon-october-2026": "We expected straight coats and rich reds, including the possibility of red chocolate. Some puppies could also inherit white accents like Evie’s.",
  "daisy-waylon-october-2026": "Daisy and Waylon both have wavy coats. We expected apricot and red shades, with possible waves and longer hair around the muzzle.",
  "faye-sundance-may-2026": "Faye has a curly coat and Sundance has a straight coat. For this litter we expected straight to wavy coats, with chocolate, chocolate merle, red, apricot and abstract markings all possible.",
  "ginny-butch-spring-2026": "Ginny and Butch Cassidy both have apricot coats. We expected their puppies to have straight to wavy coats, with apricot and red abstract among the possibilities.",
  "whitley-waylon-april-2026": "Whitley and Waylon both have wavy coats with red abstract markings. We expected similar coloring in their puppies, with coats ranging from straight to wavy.",
  "honey-bram": "For Honey’s litter with Bram, we expected silky coats ranging from straight to slightly wavy. The color possibilities included apricot, red and red chocolate.",
  "june-waylon": "June has a wavy apricot coat and Waylon has a wavy red abstract coat. For their Bakeshop litter, the possibilities included straight or wavy coats and red abstract or parti markings.",
  "phoebe-waylon": "Phoebe and Waylon both have wavy coats. For their Musical Notes litter, we expected straight coats with red chocolate or red abstract coloring.",
  "beatrix-knox": "Both Beatrix and Knox have wavy apricot coats. Their Spring Fling litter had a wider range of coat possibilities, from straight through wavy to curly, in red or red abstract.",
  "honey-waylon": "Honey has chocolate points and Waylon has red abstract markings. For their Cafe Drinks litter we expected straight coats with red abstract coloring.",
  "phoebe-fynn": "For Phoebe and Fynn’s Easter Candy litter we expected red coats that could be straight or wavy. Phoebe herself has a wavy apricot coat.",
  "phoebe-fynn-2": "For Phoebe and Fynn’s Autumn Scents litter we expected straight or wavy coats, with red, apricot and parti among the possibilities."
};

export const goldendoodleHub = {
  href: "/puppies/goldendoodle-puppies",
  label: "Compare Goldendoodle sizes and coats"
};

export function goldendoodleHistory(litter, href, publicParents) {
  if (["hidden", "private"].includes(litter.visibility)) return null;
  const archive = litter.group === "Goldendoodles";
  if (!archive && (litter.status !== "Previous Litter" || litter.breedSlug !== "goldendoodle-puppies")) return null;
  const note = pairingNotes[archive ? href.slice(1) : litter.slug];
  // A newly completed litter has public portraits before it has archive notes.
  if (!note && (archive || !litter.archivePuppyProfiles || !litter.birthDate)) return null;

  const fact = (label) => litter.facts?.find(([key]) => key === label)?.[1];
  const date = litter.birthDate || fact("Born") || fact("Delivery");
  const size = (litter.expectedSize || fact("Size"))?.replace(/ full[- ]grown$/i, "").replace(/^~/, "Around ");
  const pair = litter.name.replace(/ (?:20\d{2}|2)$/, "");
  const breed = (litter.displayDescriptor || litter.breed).replace(/Goldendoodles?$/, "Goldendoodles");
  const descriptionBreed = ["/june-waylon", "/ginny-butch-spring-2026", "/faye-sundance-may-2026"].includes(href)
    ? breed.replace(/(Micro|Petite|Mini) /, "") : breed;
  const month = date?.replace(/ \d+,/, "");
  const names = archive ? litter.parents.split(" + ").map((part) => part.split(",")[0]) : [litter.mama, litter.stud];
  const parents = names.map((name) => {
    const fullName = name === "Waylon" ? "Waylon Jennings" : name;
    const parent = publicParents.find((item) => item.name === fullName);
    if (!parent) return { name };
    return {
      name: parent.name,
      href: `/parents/${parent.slug}`,
      details: [parent.breed, /\d/.test(parent.weight) && parent.weight].filter(Boolean).join(", ")
    };
  });

  // Use the original numeric estimate. Historical size labels don't always
  // match the current guide, and they aren't measured weights.
  const title = `${pair} | Goldendoodles, ${month} | Red Ranch Dogs`;
  const description = `Meet ${pair.replace(" + ", " and ")}’s ${descriptionBreed} from ${month} in Salado, Texas. ${size ? `We estimated an adult weight of ${size.toLowerCase()} for this litter.` : ""}`.trim();
  return { title, description, pair, date, parents, note, breed: descriptionBreed };
}

export function puppyPortraitAlt(name, pair, photo) {
  const week = photo?.match(/week[-_ ](\d+)/i)?.[1];
  return `${name}, a Goldendoodle puppy from ${pair}${week ? `, week ${week} portrait` : ""}`;
}
