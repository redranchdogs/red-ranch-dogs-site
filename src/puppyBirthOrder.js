export function birthOrderRank(puppy) {
  const value = puppy?.birthOrder;
  return Number.isInteger(value) && value > 0 ? value : Number.POSITIVE_INFINITY;
}

export function comparePuppiesByBirthOrder(first, second, firstIndex = 0, secondIndex = 0) {
  const rankDelta = birthOrderRank(first) - birthOrderRank(second);
  if (rankDelta) return rankDelta;
  return firstIndex - secondIndex;
}

export function sortPuppiesByBirthOrder(puppies = [], source = puppies) {
  const indexByPuppy = new Map();
  source.forEach((puppy, index) => {
    if (!indexByPuppy.has(puppy)) indexByPuppy.set(puppy, index);
  });

  return puppies
    .map((puppy, index) => ({
      puppy,
      index: indexByPuppy.has(puppy) ? indexByPuppy.get(puppy) : index
    }))
    .sort((first, second) => comparePuppiesByBirthOrder(first.puppy, second.puppy, first.index, second.index))
    .map(({ puppy }) => puppy);
}

export function sortPuppiesWithinLitters(puppies = [], source = puppies, orderedLitters = []) {
  // Known litters follow their birth dates. Unknown groups retain source order.
  const groups = new Map(orderedLitters.map(litter => [litter.slug, []]));

  puppies.forEach((puppy) => {
    const key = puppy?.litterSlug || "";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(puppy);
  });

  return [...groups.values()].filter(group => group.length).flatMap((group) => sortPuppiesByBirthOrder(group, source));
}
