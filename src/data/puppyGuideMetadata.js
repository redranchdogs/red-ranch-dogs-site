// Editorial content is owned by the website. Puppy availability and business policies
// remain in their existing source-backed records, not in these evergreen articles.
export const guidePath = "/puppy-guide";
export const guideMeta = {
  title: "Puppy Guide | Red Ranch Dogs",
  description: "Practical guides to choosing a doodle, understanding puppy size estimates, and getting ready for life together from Red Ranch Dogs in Salado, Texas."
};
export const guideArticleMetadata = [
  {
    slug: "goldendoodle-cavapoo-or-bernedoodle",
    category: "Choosing Your Puppy",
    title: "Goldendoodle, Cavapoo or Bernedoodle?",
    subtitle: "Finding the right fit for your family",
    description: "Compare doodle ancestry, everyday care, coat needs and health-screening questions so you can choose an individual puppy with confidence.",
    image: "/images/home/red-ranch-dogs-goldendoodle-home-card.jpg",
    imageAlt: "A Goldendoodle puppy from Red Ranch Dogs",
    readTime: "5 min read",
    sources: [
      { label: "VCA Animal Hospitals: Designer Dog Breeds", href: "https://vcahospitals.com/know-your-pet/designer-dog-breeds" },
      { label: "American Kennel Club: Do Hypoallergenic Dogs Exist?", href: "https://www.akc.org/expert-advice/dog-breeds/do-hypoallergenic-dog-exist/" },
      { label: "PetMD: Goldendoodle care", href: "https://www.petmd.com/dog/breeds/goldendoodle" },
      { label: "PetMD: Cavapoo care", href: "https://www.petmd.com/dog/breeds/cavapoo" },
      { label: "PetMD: Bernedoodle care", href: "https://www.petmd.com/dog/breeds/bernedoodle" }
    ]
  },
  {
    slug: "micro-and-mini-doodle-size-estimates",
    category: "Choosing Your Puppy",
    title: "Micro & mini: a guide to size estimates",
    subtitle: "A useful range, not a promise",
    description: "Learn what to ask about micro and mini doodle size estimates, why adult weight can vary, and how to plan for your puppy’s healthy growth.",
    image: "/images/home/red-ranch-dogs-cavapoo-home-card.jpg",
    imageAlt: "A Cavapoo puppy from Red Ranch Dogs",
    readTime: "4 min read",
    sources: [{ label: "American Kennel Club: When Does My Puppy Finish Growing?", href: "https://www.akc.org/expert-advice/health/when-does-my-puppy-finish-growing/" }]
  },
  {
    slug: "new-puppy-checklist",
    category: "Bringing Puppy Home",
    title: "Your new-puppy checklist",
    subtitle: "Before pickup and the first week home",
    description: "Get ready for your puppy with a practical pickup checklist, home essentials, first-week routines, and safe socialization and training guidance.",
    image: "/images/home/red-ranch-dogs-bernedoodle-home-card.jpg",
    imageAlt: "A Bernedoodle puppy from Red Ranch Dogs",
    readTime: "5 min read",
    sources: [
      { label: "VCA Animal Hospitals: New Puppy Checklist", href: "https://vcahospitals.com/pediatric/puppy/prep-supplies/new-puppy-checklist" },
      { label: "American Kennel Club: New Puppy Checklist", href: "https://www.akc.org/expert-advice/new-dog-owner/new-puppy-checklist/" },
      { label: "AVSAB: Puppy Socialization Position Statement", href: "https://avsab.org/wp-content/uploads/2019/01/Puppy-Socialization-Position-Statement-FINAL.pdf" },
      { label: "AVSAB: Humane Training Position Statements", href: "https://avsab.org/resources/position-statements/" }
    ]
  },
  {
    slug: "what-to-ask-on-a-puppy-video-call",
    category: "Choosing Your Puppy",
    title: "What to ask on a puppy video call",
    subtitle: "A few questions to keep beside your phone",
    description: "See a puppy in a familiar setting, ask about everyday behavior and health records, and plan your follow-up with the breeder.",
    image: "/images/home/red-ranch-dogs-home-lifestyle-puppies.jpg",
    imageAlt: "Four curly-coated puppies held side by side at Red Ranch Dogs",
    readTime: "3 min read",
    sources: [
      { label: "American Veterinary Medical Association · Selecting a pet dog", href: "https://www.avma.org/resources/pet-owners/petcare/selecting-pet-dog" },
      { label: "American Kennel Club · Tips for Finding and Working With a Responsible Breeder", href: "https://www.akc.org/expert-advice/lifestyle/9-tips-finding-working-responsible-breeder/" }
    ]
  },
  {
    slug: "what-happens-after-you-apply-for-a-puppy",
    category: "Choosing Your Puppy",
    title: "What happens after you apply for a puppy?",
    subtitle: "You found a puppy you love. You sent in an application. What happens next?",
    description: "What to expect when you apply for an available puppy or ask about an upcoming litter, from the first conversation to the deposit and pickup.",
    image: "/images/home/red-ranch-dogs-goldendoodle-puppy-hero-900.jpeg",
    imageAlt: "A brown puppy with white paws and a striped bow held in someone’s hands",
    readTime: "2 min read",
    sources: [
      { label: "Red Ranch Dogs · Application and waitlist", href: "https://www.redranchdogs.com/process/application-and-waitlist" },
      { label: "Red Ranch Dogs · Pricing and deposits", href: "https://www.redranchdogs.com/process/pricing" }
    ]
  },
  {
    slug: "first-ride-home",
    category: "Bringing Puppy Home",
    title: "Your puppy’s first ride home: a pickup-day plan",
    subtitle: "Set up the car, plan the handoff and leave room for breaks",
    description: "A practical plan for bringing a puppy home by car, from fitting the travel carrier and packing a small bag to planning stops and arriving calmly.",
    image: "/images/home/red-ranch-dogs-mobile-testimony-banner.jpg",
    imageAlt: "A person holding a black-and-white puppy indoors",
    readTime: "3 min read",
    sources: [
      { label: "VCA Animal Hospitals · Tips for traveling with your young dog", href: "https://vcahospitals.com/pediatric/puppy/prep-supplies/how-to-travel-with-a-puppy" },
      { label: "VCA Animal Hospitals · Road trips and car travel with your dog", href: "https://vcahospitals.com/know-your-pet/road-trips-and-car-travel-with-your-dog" }
    ]
  }
];
export const articlePath = (article) => `${guidePath}/${article.slug}`;
export const articleForPath = (path) => guideArticleMetadata.find((article) => articlePath(article) === path);
export const guideSchema = (article, origin = "https://www.redranchdogs.com") => ({
  "@type": article ? "Article" : "CollectionPage",
  "@id": `${origin}${article ? articlePath(article) : guidePath}#${article ? "article" : "guide"}`,
  ...(article ? { headline: article.title, image: `${origin}${article.image}`, articleSection: article.category, citation: article.sources.map((source) => source.href), author: { "@type": "Organization", name: "Red Ranch Dogs", url: `${origin}/` } } : { name: "Puppy Guide", hasPart: guideArticleMetadata.map((item) => ({ "@type": "Article", headline: item.title, url: `${origin}${articlePath(item)}` })) }),
  description: article?.description || guideMeta.description,
  mainEntityOfPage: `${origin}${article ? articlePath(article) : guidePath}`,
  publisher: { "@type": "Organization", name: "Red Ranch Dogs", url: `${origin}/` }
});
