// Pairing estimates can be narrower than the general adult size chart.
function pairingExample(breed, litters, parents) {
  const litter = litters.find((item) => item.slug === breed.exampleLitter && item.breedSlug === breed.slug);
  if (!litter?.expectedSize) return null;
  const pair = [litter.mamaSlug, litter.studSlug].map((slug) => parents.find((item) => item.slug === slug));
  if (!pair.every((parent) => parent?.name && /\d/.test(parent.weight))) return null;
  const [mama, stud] = pair.map((parent) => `${parent.name} (${parent.weight})`);
  return {
    href: `/litters/${litter.slug}`,
    label: litter.name,
    text: breed.slug === "goldendoodle-puppies" && /previous/i.test(litter.status)
      ? `For a past litter from ${mama} and ${stud}, we estimated an adult weight of ${litter.expectedSize.toLowerCase()}.`
      : `We estimate the puppies from ${mama} and ${stud} will weigh ${litter.expectedSize.toLowerCase()} as adults.`
  };
}

export function breedGuideFor(breed, litters, parents) {
  if (!["goldendoodle-puppies", "bernedoodle-puppies"].includes(breed?.slug)) return null;
  const goldendoodle = breed.slug === "goldendoodle-puppies";
  const weight = (label) => breed.adultSizes.find((size) => size.label === label).range;
  const query = `?breed=${encodeURIComponent(breed.slug)}`;
  const health = `Red Ranch Dogs uses genetic health testing for ${breed.name} parents, with additional testing when needed. We also consider temperament, size and coat when choosing a pairing.`;
  const faqs = goldendoodle ? [
    {
      question: "How big do Petite Mini Goldendoodles get compared with Minis?",
      answer: `At Red Ranch Dogs, we estimate ${weight("Petite Mini")} for adult Petite Mini Goldendoodles and ${weight("Mini")} for Minis. Adult weight varies by pairing and puppy.`
    },
    {
      question: "What coats can Petite Mini Goldendoodles have?",
      answer: "Goldendoodle coats can be straight, wavy or curly. Most Red Ranch Goldendoodles are multigen. F1B and multigen pairings can be lower shedding, but no dog is fully hypoallergenic."
    },
    {
      question: "How do I join the Goldendoodle waitlist in Texas?",
      answer: "Start with a puppy application. We’ll talk through your preferred size and timing for a Goldendoodle, then explain the breed waitlist. When a litter is announced, you can choose that litter or pass and keep your spot."
    }
  ] : [
    {
      question: "How big does a Micro Bernedoodle get?",
      answer: `Red Ranch Dogs estimates ${weight("Micro")} fully grown for a Micro Bernedoodle and ${weight("Mini")} for a Mini Bernedoodle. Individual puppies can fall outside those ranges.`
    },
    {
      question: "What’s the difference between an F1 and an F1B Bernedoodle?",
      answer: "An F1 Bernedoodle has a Bernese Mountain Dog parent and a Poodle parent. Crossing an F1 Bernedoodle with a Poodle produces an F1B. These puppies may have curlier, lower-shedding coats. Generation alone can’t predict adult size or shedding."
    },
    {
      question: "Can I pick up my Micro Bernedoodle in Salado, TX, or arrange delivery?",
      answer: "Yes. Most families pick up in Salado or elsewhere in Central Texas. Ask about flight nanny service or limited ground delivery for your litter. Transportation costs are separate."
    }
  ];

  return {
    sizes: breed.adultSizes,
    caption: `${breed.name} adult weight estimates`,
    example: goldendoodle ? pairingExample(breed, litters, parents) : null,
    health,
    faqs: [...faqs, {
      question: `What health testing do you do for ${breed.name} parents?`,
      answer: `Our ${breed.name} parents are genetically health-tested. Ask us about a specific litter and we can share testing details for both parents.`
    }],
    links: [
      { href: `/puppies/available${query}`, label: `Available ${breed.name} puppies` },
      { href: `/puppies/current-litters${query}`, label: "Current litters" },
      { href: `/puppies/upcoming-litters${query}`, label: `Upcoming ${breed.name} litters` },
      { href: "/process/application-and-waitlist", label: "How the waitlist works" }
    ]
  };
}
