import { isCurrentPublicLitter, isPlannedPublicLitter, isPreviousPublicLitter, isUpcomingPublicLitter, listsAvailablePuppies, litterDetailStatus, publicPuppyStatus } from "./litterCardAvailability.js";
import { publicPuppyLitterHref } from "./publicProfileLinks.js";
import { articleForPath, articlePath, guideArticles, guideMeta, guidePath, guideSchema } from "./data/puppyGuide.js";
import { brand, localBusinessDetails, pickupAreaSummary } from "./data/brand.js";
import { resolveImageUrl } from "./imageVersions.js";
import { litterPuppyStatus } from "./litterPuppyStatus.js";
import { compareUpcomingLitters } from "./upcomingLitterOrder.js";
import { verifiedMerleResult } from "./embarkMerle.js";
import { cleanSeoCopy, hasPublicPrice, seoDescription, seoTitle, staticMetadataFor, staticSeoRoutes } from "./publicSeoMetadata.js";

const siteUrl = brand.website;
export const siteOrigin = new globalThis.URL(siteUrl).origin;
const organizationId = `${siteUrl}#organization`;
const businessId = `${siteUrl}#local-business`;
const homeHeroPhoto = "/images/home/red-ranch-dogs-goldendoodle-puppy-hero-1365.jpeg";

const organization = {
  "@type": "Organization",
  "@id": organizationId,
  name: "Red Ranch Dogs LLC",
  url: siteUrl,
  logo: `${siteOrigin}${brand.logo}`,
  sameAs: [brand.instagram, brand.googleReviews],
  telephone: localBusinessDetails.telephone,
  email: brand.email
};

const localBusiness = {
  "@type": "LocalBusiness",
  "@id": businessId,
  ...localBusinessDetails,
  additionalType: "Dog breeder",
  hasMap: brand.googleReviews,
  parentOrganization: { "@id": organizationId },
  logo: organization.logo,
  image: `${siteOrigin}${homeHeroPhoto}`,
  sameAs: organization.sameAs,
  email: organization.email
};

const website = {
  "@type": "WebSite",
  "@id": `${siteUrl}#website`,
  name: brand.name,
  url: siteUrl,
  publisher: { "@id": organizationId }
};

export const defaultSocialImage = `${siteOrigin}/images/seed/red-ranch-dogs-link-preview.png`;
export const defaultSocialAlt = "Red Ranch Dogs logo on a white background";
const puppyPath = (puppy) => `/puppies/${puppy.slug}`;
const litterPath = (litter) => `/litters/${litter.slug}`;
const parentPath = (parent) => `/parents/${parent.slug}`;

const displayedPageCopy = {
  "/": ["Goldendoodle, Cavapoo & Bernedoodle Puppies", "Lovingly raised in Central Texas."],
  "/contact": ["Contact Us", `${brand.name} in ${brand.location}. Call or text ${brand.phone}.`],
  "/process": ["From application to go-home day", "Follow the five parts of the Red Ranch Dogs puppy journey, with the details you need at each step."],
  "/process/pickup-and-delivery": ["Pickup & Delivery", pickupAreaSummary],
  "/process/pricing": ["Puppy Pricing", "Every puppy goes home with the essentials families need for a clear transition."],
  "/process/faq": ["Puppy FAQ", "Clear answers about the waitlist, puppy selection, pickup, coat traits, health, and transition home."]
};

const sectionLabels = {
  "/about": "About",
  "/guardian-program": "Guardian Program",
  "/parents": "Parent Dogs",
  "/process": "Getting Your Puppy",
  "/puppies": "Puppies",
  "/puppies/current-litters": "Current Litters",
  "/puppies/previous-litters": "Previous Litters",
  "/puppies/upcoming-litters": "Upcoming Litters",
  "/puppy-guide": "Puppy Guide",
  "/stud-services": "Stud Services"
};

const absoluteUrl = (route) => new globalThis.URL(route, siteUrl).href;
const entry = (href, label) => ({ href, label });

function cleanPublicText(value) {
  return cleanSeoCopy(value)
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => !hasPublicPrice(sentence))
    .join(" ");
}

function realPhotoUrls(photos) {
  const urls = photos
    .filter((photo) => typeof photo === "string" && photo.startsWith("/images/")
      && !/collar[-_ ]*(?:id|reference)|placeholder|coming-soon/i.test(photo))
    .map((photo) => absoluteUrl(resolveImageUrl(photo)));
  return [...new Set(urls)];
}

function puppyPhotos(puppy) {
  return realPhotoUrls([puppy.mainPhoto, ...(puppy.weeklyPhotos || []).flatMap((week) => week.photos || [])]);
}

function puppyEntries(records) {
  return records.map((puppy) => entry(puppyPath(puppy), puppy.name));
}

function litterSection(litter) {
  if (isPreviousPublicLitter(litter)) return "/puppies/previous-litters";
  if (isPlannedPublicLitter(litter)) return "/puppies/upcoming-litters";
  return isCurrentPublicLitter(litter) ? "/puppies/current-litters" : "/puppies";
}

function videoForPuppy(puppy, canonical, description, thumbnailUrl) {
  if (!puppy.youtube_video_url || !thumbnailUrl) return null;

  let video;
  try {
    video = new globalThis.URL(puppy.youtube_video_url);
  } catch {
    return null;
  }
  const videoId = video.searchParams.get("v");
  if (video.protocol !== "https:" || !/^(?:www\.)?youtube\.com$/.test(video.hostname)
    || video.pathname !== "/watch" || !/^[\w-]{11}$/.test(videoId || "")) return null;

  const update = puppy.weeklyPhotos?.find((week) => week.youtube_video_url === puppy.youtube_video_url);
  const uploadDate = update?.uploadDate || update?.upload_date;
  if (typeof uploadDate !== "string" || !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2}))?$/.test(uploadDate)
    || !Number.isFinite(Date.parse(uploadDate))) return null;
  const day = uploadDate.slice(0, 10);
  if (new Date(day).toISOString().slice(0, 10) !== day) return null;

  return {
    "@type": "VideoObject",
    "@id": `${canonical}#video`,
    name: `${puppy.name} puppy video`,
    description,
    thumbnailUrl,
    embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}`,
    uploadDate
  };
}

const hubRoutes = {
  "/": [
    entry("/puppies", "Browse All Puppies and Litters"),
    entry("/puppies/available", "Available puppies"),
    entry("/parents", "Parent dogs"),
    entry("/process", "Getting your puppy"),
    entry("/puppy-guide", "Puppy Guide"),
    entry("/stud-services", "Stud services"),
    entry("/guardian-program", "Guardian program"),
    entry("/about", "About Red Ranch Dogs")
  ],
  "/puppies": [
    entry("/puppies/available", "Available puppies"),
    entry("/puppies/current-litters", "Current litters"),
    entry("/puppies/upcoming-litters", "Upcoming litters"),
    entry("/puppies/previous-litters", "Previous litters"),
    entry("/puppies/goldendoodle-puppies", "Goldendoodle puppies"),
    entry("/puppies/cavapoo-puppies", "Cavapoo puppies"),
    entry("/puppies/bernedoodle-puppies", "Bernedoodle puppies"),
    entry("/parents", "Meet the parent dogs"),
    entry("/apply", "Apply for a puppy")
  ],
  "/puppies/previous-litters": [
    entry("/puppies/available", "See available puppies"),
    entry("/previous-litters-goldendoodles", "Previous Goldendoodle litters"),
    entry("/previous-litters-cavapoos", "Previous Cavapoo litters"),
    entry("/previous-litters-bernedoodles", "Previous Bernedoodle litters")
  ],
  "/process": [
    entry("/process/how-it-works", "How the puppy process works"),
    entry("/process/application-and-waitlist", "Application and waitlist"),
    entry("/process/faq", "Puppy FAQ"),
    entry("/process/pickup-and-delivery", "Pickup and delivery")
  ],
  "/about": [
    entry("/about/our-family", "Our family"),
    entry("/about/meet-the-team", "Meet the team"),
    entry("/about/reviews", "Reviews"),
    entry("/contact", "Contact Red Ranch Dogs")
  ],
  "/stud-services": [
    entry("/stud-services/our-studs", "Our studs"),
    entry("/stud-services/reproductive-services", "Reproductive services"),
    entry("/stud-services/reproductive-education", "Reproductive education")
  ],
};

const emptyCollectionLinks = {
  "/puppies/available": [entry("/puppies/current-litters", "See current litters"), entry("/puppies/upcoming-litters", "See upcoming litters")],
  "/puppies/current-litters": [entry("/puppies/upcoming-litters", "See upcoming litters")],
  "/puppies/upcoming-litters": [entry("/process/application-and-waitlist", "See the waitlist process")]
};

export function createPublicSeo({ puppies, litters, archives, parents, breeds, faqs, guardianFaqs, generationFaqs }) {
  const pageCache = new Map();
  const galleryLitters = litters.filter((litter) => litter.pastPuppyGallery?.images?.length);
  const galleryPath = (litter) => `${litterPath(litter)}/past-puppies`;
  // Validate the inventory before building maps so duplicate records cannot
  // silently replace the metadata or prerendered body of another route.
  const canonicalRoutes = [
    ...staticSeoRoutes, guidePath, ...guideArticles.map(articlePath), ...breeds.map((breed) => breed.route),
    ...puppies.map(puppyPath), ...litters.map(litterPath), ...galleryLitters.map(galleryPath),
    ...parents.map(parentPath), ...Object.keys(archives)
  ];
  const uniqueRoutes = new Set();
  for (const route of canonicalRoutes) {
    if (uniqueRoutes.has(route)) throw new Error(`Duplicate canonical route: ${route}`);
    uniqueRoutes.add(route);
  }

  const puppyByPath = new Map(puppies.map((puppy) => [puppyPath(puppy), puppy]));
  const litterByPath = new Map(litters.map((litter) => [litterPath(litter), litter]));
  const archiveByPath = new Map(Object.entries(archives));
  const parentByPath = new Map(parents.map((parent) => [parentPath(parent), parent]));
  const breedByPath = new Map(breeds.map((breed) => [breed.route, breed]));
  const galleryByPath = new Map(galleryLitters.map((litter) => [galleryPath(litter), litter]));

  function metadataFor(route) {
    const stat = staticMetadataFor(route);
    if (stat) return { title: stat[0], description: stat[1] };

    const article = articleForPath(route);
    if (article) return { title: seoTitle(`${article.title} | Red Ranch Dogs`, article.title), description: seoDescription(article.description, article.subtitle) };
    if (route === guidePath) return guideMeta;

    const breed = breedByPath.get(route);
    if (breed) {
      return {
        title: `${breed.pluralName} in Texas | Red Ranch Dogs`,
        description: `Meet ${breed.pluralName} raised by Red Ranch Dogs in Salado, Texas. Browse current litters, meet the parent dogs, and learn how to apply.`
      };
    }

    const puppy = puppyByPath.get(route);
    if (puppy) {
      return {
        title: seoTitle(`${puppy.name} | ${puppy.breed} Puppy | Red Ranch Dogs`, `${puppy.name} | Puppy Profile | Red Ranch Dogs`),
        description: cleanSeoCopy(`Meet ${puppy.name}, a ${puppy.breed} puppy from the ${puppy.litter} litter at Red Ranch Dogs. Explore photos and litter details.`)
      };
    }

    const litter = litterByPath.get(route);
    if (litter) {
      const previous = litterSection(litter) === "/puppies/previous-litters";
      return {
        title: seoTitle(`${litter.name} | ${litter.breed} Litter | Red Ranch Dogs`, `${litter.name} | ${previous ? "Past" : "Puppy"} Litter | Red Ranch Dogs`),
        description: cleanSeoCopy(`Explore the ${litter.name} ${litter.breed} litter at Red Ranch Dogs. ${previous ? "See the parent pairing and past puppy photos." : "See the parent pairing and litter updates."}`)
      };
    }

    const galleryLitter = galleryByPath.get(route);
    if (galleryLitter) return {
      title: seoTitle(`Past Puppies From ${galleryLitter.name} | Red Ranch Dogs`, `Past Puppies From ${galleryLitter.name}`),
      description: cleanSeoCopy(`See past puppies from ${galleryLitter.name} at Red Ranch Dogs for a look at how puppies from the pairing grew.`)
    };

    const parent = parentByPath.get(route);
    if (parent) {
      return {
        title: seoTitle(`${parent.name} | ${parent.breed} ${parent.role} | Red Ranch Dogs`, `${parent.name} | Parent Dog | Red Ranch Dogs`),
        description: cleanSeoCopy(`Meet ${parent.name}, a ${parent.breed} ${parent.role || "parent dog"} at Red Ranch Dogs. See photos and profile details.`)
      };
    }

    const archive = archiveByPath.get(route);
    if (archive) return {
      title: seoTitle(`${archive.name} | Previous Litter | Red Ranch Dogs`, `${archive.name} | Previous Litter`),
      description: cleanSeoCopy(`See the ${archive.name} ${archive.breed} litter from Red Ranch Dogs, with pairing details and past puppy information.`)
    };

    return null;
  }

  function faqsFor(route, breed) {
    const rows = route === "/process/faq" ? faqs
      : route === "/process/application-and-waitlist" ? faqs.filter((faq) => ["Getting on the waitlist", "Puppy selection"].includes(faq.category))
      : route === "/guardian-program/faq" || route === "/guardian-program" ? guardianFaqs
        : route === "/puppies/doodle-generations" ? generationFaqs
          : breed?.faqCategory ? faqs.filter((faq) => faq.category === breed.faqCategory) : [];
    return rows.map((row) => Array.isArray(row) ? { question: row[0], answer: row[1] } : row)
      .filter(({ question, answer }) => question && answer && !hasPublicPrice(question) && !hasPublicPrice(answer))
      .map(({ question, answer }) => ({ question: cleanSeoCopy(question), answer: cleanSeoCopy(answer) }));
  }

  function puppiesFromLitter(litter) {
    return puppies.filter((puppy) => puppy.litterSlug === litter.slug);
  }

  function detailContent(route, metadata) {
    const puppy = puppyByPath.get(route);
    if (puppy) {
      const litterRoute = publicPuppyLitterHref(puppy, litters, archives);
      const status = publicPuppyStatus(puppy, litterByPath.get(litterRoute), archiveByPath.has(litterRoute) ? litterRoute : "");
      return {
        name: puppy.name,
        description: (status === puppy.status && cleanPublicText(puppy.description)) || metadata.description,
        images: puppyPhotos(puppy),
        status: litterPuppyStatus(status || "Status to be announced").label,
        parents: [entry("/puppies", "Puppies"), ...(litterRoute ? [entry(litterRoute, puppy.litter)] : [])],
        links: [
          ...(litterRoute ? [entry(litterRoute, "View litter")] : []),
          entry("/puppies/available", "See available puppies")
        ],
        puppy
      };
    }

    const litter = litterByPath.get(route);
    if (litter) {
      const section = litterSection(litter);
      const inactivePlan = isPlannedPublicLitter(litter) && !isUpcomingPublicLitter(litter, parents);
      const litterPuppies = puppiesFromLitter(litter);
      const puppyLinks = puppyEntries(litterPuppies);
      const pairing = [litter.mamaSlug, litter.studSlug]
        .map((slug) => parentByPath.get(`/parents/${slug}`))
        .filter(Boolean);
      const links = [
        ...pairing.map((parent) => entry(parentPath(parent), parent.name)),
        ...puppyLinks,
        ...(section === "/puppies/previous-litters" ? [entry("/puppies/available", "See available puppies")] : [])
      ];
      return {
        name: litter.name,
        status: inactivePlan ? "Timing not confirmed" : litterDetailStatus(litter, litterPuppies),
        description: inactivePlan ? metadata.description
          : cleanPublicText(litter.aboutThisLitter?.[0]) || cleanPublicText(litter.availabilitySummary),
        images: realPhotoUrls([
          ...(litter.weeklyUpdateGallery || []), litter.image, litter.parentPairingImage,
          parentByPath.get(`/parents/${litter.mamaSlug}`)?.mainPhoto,
          parentByPath.get(`/parents/${litter.studSlug}`)?.mainPhoto
        ]).slice(0, 1),
        parents: [entry(section, sectionLabels[section])],
        links,
        list: { name: `Puppies from ${litter.name}`, entries: puppyLinks }
      };
    }

    const galleryLitter = galleryByPath.get(route);
    if (galleryLitter) {
      const gallery = galleryLitter.pastPuppyGallery;
      const section = litterSection(galleryLitter);
      const name = gallery.title || `Past Puppies From ${galleryLitter.name}`;
      const litterEntry = entry(litterPath(galleryLitter), galleryLitter.name);
      return {
        name,
        description: cleanPublicText(gallery.summary),
        images: realPhotoUrls(gallery.images).slice(0, 1),
        parents: [entry(section, sectionLabels[section]), litterEntry],
        links: [litterEntry]
      };
    }

    const archive = archiveByPath.get(route);
    if (archive) {
      const linkedLitter = litters.find((item) => isPreviousPublicLitter(item)
        && (item.slug === route.slice(1) || item.previousLitterHref === route));
      const links = puppyEntries(puppies.filter((item) => (linkedLitter && item.litterSlug === linkedLitter.slug)
        || publicPuppyLitterHref(item, litters, archives) === route));
      return {
        name: archive.name,
        description: metadata.description,
        images: realPhotoUrls([archive.image]).slice(0, 1),
        parents: [entry("/puppies/previous-litters", "Previous Litters")],
        links: [...links, entry("/puppies/available", "See available puppies")],
        list: { name: `Puppies from ${archive.name}`, entries: links }
      };
    }

    return null;
  }

  const entriesForLitters = (records) => records.map((litter) => entry(litterPath(litter), litter.name));

  function collectionList(route) {
    let entries;
    if (route === "/puppies/available") {
      entries = puppyEntries(puppies.filter((puppy) => String(puppy.status).trim().toLowerCase() === "available"
        && listsAvailablePuppies(litterByPath.get(`/litters/${puppy.litterSlug}`))));
    } else if (route === "/puppies/current-litters") {
      entries = entriesForLitters(litters.filter(isCurrentPublicLitter));
    } else if (route === "/puppies/upcoming-litters") {
      entries = entriesForLitters(litters.filter((litter) => isUpcomingPublicLitter(litter, parents)).sort(compareUpcomingLitters));
    } else if (route === "/puppies/previous-litters") {
      entries = [
        ...[...archiveByPath].map(([href, litter]) => entry(href, litter.name)),
        ...entriesForLitters(litters.filter((litter) => isPreviousPublicLitter(litter) && litter.archivePuppyProfiles
          && !archiveByPath.has(litter.previousLitterHref)))
      ];
    } else if (route === guidePath) {
      entries = guideArticles.map((article) => entry(articlePath(article), article.title));
    } else if (route === "/parents" || route === "/parents/mamas" || route === "/parents/studs") {
      entries = parents.filter((parent) => route === "/parents" || route === `/parents/${parent.role}s`)
        .map((parent) => entry(parentPath(parent), parent.name));
    }
    return entries ? { name: sectionLabels[route] || "Available Puppies", entries } : null;
  }

  function genericContent(route, metadata) {
    const [heading, copy] = displayedPageCopy[route] || [];
    const article = articleForPath(route);
    const parent = parentByPath.get(route);
    const breed = breedByPath.get(route);
    const section = `/${route.split("/")[1]}`;
    const list = collectionList(route);
    const relatedLitters = parent && litters.filter((litter) => litter.mamaSlug === parent.slug
      || litter.studSlug === parent.slug || parent.relatedLitters?.includes(litter.slug));
    const hubLinks = hubRoutes[route] || (list?.entries.length === 0 && emptyCollectionLinks[route]) || [];
    const faqs = faqsFor(route, breed);
    const socialImageAlt = cleanSeoCopy(article?.imageAlt);
    const socialImage = socialImageAlt ? realPhotoUrls([article?.image])[0] : undefined;
    return {
      name: heading || article?.title || parent?.name || breed?.heroTitle || metadata.title.split(" | ")[0],
      description: cleanPublicText(article?.description || parent?.description || metadata.description) || copy,
      bodyDescription: copy,
      images: realPhotoUrls([article?.image, parent?.mainPhoto, route === "/" ? homeHeroPhoto : undefined]),
      parents: section !== route && sectionLabels[section] ? [entry(section, sectionLabels[section])] : [],
      links: [...hubLinks, ...(list?.entries || []), ...entriesForLitters(relatedLitters || [])],
      socialImage,
      socialImageAlt: socialImage ? socialImageAlt : undefined,
      merle: verifiedMerleResult(parent),
      faqs,
      list
    };
  }

  function getPageContent(route) {
    if (pageCache.has(route)) return pageCache.get(route);
    const metadata = metadataFor(route);
    if (!metadata) return null;
    const content = detailContent(route, metadata) || genericContent(route, metadata);
    const { name, images, parents, links, puppy, list, faqs = [] } = content;
    const describe = content.description || metadata.description;
    const status = content.status;
    const description = status ? `${describe} Status: ${status}.` : describe;
    const canonical = absoluteUrl(route);
    const home = entry("/", "Home");
    const crumbs = route === "/" ? [home] : [home, ...parents, entry(route, name)];
    const breadcrumb = crumbs.length > 1 && {
      "@type": "BreadcrumbList",
      "@id": `${canonical}#breadcrumb`,
      itemListElement: crumbs.map(({ href, label }, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: label,
        item: absoluteUrl(href)
      }))
    };
    const itemList = list?.entries.length > 0 && {
      "@type": "ItemList",
      "@id": `${canonical}#item-list`,
      name: list.name,
      itemListElement: list.entries.map(({ href }, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: absoluteUrl(href)
      }))
    };
    const video = puppy && videoForPuppy(puppy, canonical, description, images[0]);
    const business = ["/", "/contact", "/process", "/stud-services"].includes(route)
      || route.startsWith("/process/") || route.startsWith("/stud-services/");
    const faq = faqs.length && {
      "@type": "FAQPage",
      "@id": `${canonical}#faq`,
      mainEntity: faqs.map(({ question, answer }) => ({
        "@type": "Question",
        name: question,
        acceptedAnswer: { "@type": "Answer", text: answer }
      }))
    };
    const dog = puppy && {
      "@type": "Thing",
      "@id": `${canonical}#dog`,
      additionalType: "https://www.wikidata.org/entity/Q144",
      name,
      description,
      url: canonical,
      image: images.length ? images : undefined
    };
    const guide = route === guidePath || articleForPath(route)
      ? guideSchema(articleForPath(route), siteOrigin)
      : null;
    const webpage = {
      "@type": "WebPage",
      "@id": `${canonical}#webpage`,
      name,
      description,
      url: canonical,
      image: images.length ? (puppy ? images : images[0]) : undefined,
      author: { "@id": organizationId },
      publisher: { "@id": organizationId },
      isPartOf: { "@id": website["@id"] },
      breadcrumb: breadcrumb ? { "@id": breadcrumb["@id"] } : undefined,
      about: business ? { "@id": businessId } : undefined,
      mainEntity: dog || itemList || faq ? { "@id": (dog || itemList || faq)["@id"] } : undefined,
      video: video ? { "@id": video["@id"] } : undefined
    };

    const page = {
      name,
      title: metadata.title,
      description: metadata.description,
      bodyDescription: status ? description : content.bodyDescription || description,
      links,
      crumbs,
      faqs,
      merle: content.merle,
      socialImage: content.socialImage || defaultSocialImage,
      socialImageAlt: cleanSeoCopy(content.socialImageAlt || defaultSocialAlt),
      jsonLd: {
        "@context": "https://schema.org",
        "@graph": [organization, website, business && localBusiness, webpage, breadcrumb, itemList, dog, faq, guide, video].filter(Boolean)
      }
    };
    pageCache.set(route, page);
    return page;
  }

  return { canonicalRoutes, getPageContent };
}
