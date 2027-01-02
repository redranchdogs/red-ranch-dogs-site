import { canonicalArchiveHref } from "./litter-archive-routes.mjs";
import { goldendoodleHistory, puppyPortraitAlt } from "../src/pastGoldendoodles.js";
import { homeHeroImage } from "../src/seoImages.js";
import { breedGuideFor } from "../src/breedGuides.js";
import { buildFAQPage } from "../src/faqSeo.js";
import {
  balance, companionTerms, deliveryFees, firstExam, guarantee, handoff, healthPackage,
  missedPickup, pickupWindow, quote, seller, takeHomeKit
} from "../src/data/puppyPolicy.js";
import { pickTiming, reservationRule, waitlistTerm } from "../src/data/waitlistPolicy.js";
import { buyerPageSeo, pastPuppiesSeo } from "../src/buyerSeo.js";
import { snapshotEnabled } from "../lib/website-snapshot.js";
import { breedListings, displayLitters, litterSection, sortedLitterEntries } from "../src/litterDisplay.js";
import { readFileSync } from "node:fs";
import { listsOnAvailablePuppyPages } from "../src/litterCardAvailability.js";
import { sortPuppiesByBirthOrder, sortPuppiesWithinLitters } from "../src/puppyBirthOrder.js";
import { publicPuppyLitterHref } from "../src/publicProfileLinks.js";
import { articleForPath, articlePath, guideArticles, guidePath } from "../src/data/puppyGuide.js";
import { brand, localBusinessDetails, pickupAreaSummary } from "../src/data/brand.js";
import { resolveImageUrl } from "../src/imageVersions.js";

const siteUrl = brand.website;
const siteOrigin = new globalThis.URL(siteUrl).origin;
const organizationId = `${siteUrl}#organization`;
const businessId = `${siteUrl}#local-business`;
const defaultDescription = "Country-raised Goldendoodle, Cavapoo, and Bernedoodle puppies from Red Ranch Dogs in Salado, Texas.";
const homeHeroPhoto = homeHeroImage.src;

const organization = {
  "@type": "Organization",
  "@id": organizationId,
  name: "Red Ranch Dogs LLC",
  url: siteUrl,
  logo: `${siteOrigin}${brand.logo}`,
  sameAs: [brand.instagram],
  telephone: localBusinessDetails.telephone,
  email: brand.email
};

const localBusiness = {
  "@type": "LocalBusiness",
  "@id": businessId,
  ...localBusinessDetails,
  logo: organization.logo,
  image: `${siteOrigin}${homeHeroPhoto}`,
  sameAs: organization.sameAs,
  email: organization.email
};

const publicVisibility = (record) => !["hidden", "private"].includes(String(record.visibility ?? "public").trim().toLowerCase());
const readPublicData = (name) => JSON.parse(readFileSync(new globalThis.URL(`../src/data/${name}.json`, import.meta.url), "utf8")).filter(publicVisibility);
const puppies = readPublicData("puppies");
const puppyFaqs = readPublicData("faqs");
const liveAvailability = snapshotEnabled();
const litters = displayLitters(readPublicData("litters"), puppies, liveAvailability);
const archives = readPublicData("previousLitters");
const parents = readPublicData("parents");
const breeds = readPublicData("breeds");
const puppyPath = (puppy) => `/puppies/${puppy.slug}`;
const litterPath = (litter) => `/litters/${litter.slug}`;
const parentPath = (parent) => `/parents/${parent.slug}`;
const puppyByPath = new Map(puppies.map((puppy) => [puppyPath(puppy), puppy]));
const litterByPath = new Map(litters.map((litter) => [litterPath(litter), litter]));
const archiveByPath = Object.fromEntries(archives.map((archive) => [archive.href, archive]));
const parentByPath = new Map(parents.map((parent) => [parentPath(parent), parent]));
const breedByPath = new Map(breeds.map((breed) => [breed.route, breed]));
const galleryByPath = new Map(litters.filter((litter) => litter.pastPuppyGallery?.images?.length)
  .map((litter) => [`${litterPath(litter)}/past-puppies`, litter]));

const reservationAndWaitlist = `An application does not hold a puppy. ${reservationRule} ${pickTiming} ${waitlistTerm}`;
const displayedPageCopy = {
  "/": ["Goldendoodle, Cavapoo & Bernedoodle Puppies", "Lovingly raised in Central Texas."],
  "/contact": ["Contact Us", `${brand.name} in ${brand.location}. Call or text ${brand.phone}.`],
  "/process": ["From application to go-home day", "Follow the five parts of the Red Ranch Dogs puppy journey, with the details you need at each step."],
  "/process/pickup-and-delivery": ["Pickup & Delivery", `${pickupAreaSummary} ${pickupWindow} ${balance} ${deliveryFees} ${handoff} ${missedPickup}`],
  "/apply": ["Puppy Application", `${reservationAndWaitlist} ${seller} ${deliveryFees} ${companionTerms}`],
  "/puppies/what-comes-with-your-puppy": ["What Comes With Your Puppy", `${takeHomeKit} ${healthPackage} ${firstExam} ${guarantee}`],
  "/process/how-it-works": ["How It Works", `${reservationAndWaitlist} ${seller} ${pickupWindow}`],
  "/process/pricing": ["Puppy Pricing", `${reservationAndWaitlist} ${seller} ${quote} ${balance} ${deliveryFees}`],
  "/process/application-and-waitlist": ["How the Waitlist Works", reservationAndWaitlist],
  "/process/waitlist": ["Current Waitlist", `${pickTiming} ${waitlistTerm}`],
  "/process/faq": ["Puppy FAQ", "Clear answers about the waitlist, puppy selection, pickup, coat traits, health, and transition home."],
  "/accessibility": ["Accessibility", "Red Ranch Dogs aims to make this website accessible and uses WCAG 2.1 AA as its target."]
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
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => !/[$€£]\s*\d|\b(?:price(?:s|d|Currency|Range)?|pricing|offers?|AggregateOffer|USD)\b/i.test(sentence))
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

function puppiesFromLitter(litter) {
  return sortPuppiesByBirthOrder(puppies.filter((puppy) => puppy.litterSlug === litter.slug), puppies);
}

function puppyEntries(records) {
  return records.map((puppy) => entry(puppyPath(puppy), puppy.name));
}

export function videoForPuppy(puppy, canonical, description, thumbnailUrl) {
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

  // A gallery week or a photo date cannot establish when a video was published.
  const update = puppy.weeklyPhotos?.find((week) => week.youtube_video_url === puppy.youtube_video_url);
  const uploadDate = update?.uploadDate || update?.upload_date;
  if (typeof uploadDate !== "string"
    || !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2}))?$/.test(uploadDate)
    || !Number.isFinite(Date.parse(uploadDate))) return null;
  const calendarDay = uploadDate.slice(0, 10);
  if (new Date(calendarDay).toISOString().slice(0, 10) !== calendarDay) return null;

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

function pastGoldendoodleContent(litter, route, profiles) {
  const history = goldendoodleHistory(litter, route, parents);
  if (!history) return {};
  // Legacy rosters can have names and approved portraits without public profiles.
  const names = litter.puppies || profiles.map((profile) => profile.name);
  const roster = names.map((name) => {
    const profile = profiles.find((item) => item.name === name);
    const photo = litter.puppyPhotos?.find((item) => item.name === name)?.image || profile?.mainPhoto;
    return {
      name,
      href: profile && puppyPath(profile),
      image: realPhotoUrls([photo])[0],
      alt: puppyPortraitAlt(name, history.pair, photo),
      gender: profile?.gender || profile?.sex
    };
  });
  return {
    title: history.title,
    description: history.description,
    history: { ...history, roster, pairing: !roster.some((item) => item.image) && realPhotoUrls([litter.image])[0] }
  };
}

function detailContent(route, metadata) {
  const puppy = puppyByPath.get(route);
  if (puppy) {
    const litterRoute = publicPuppyLitterHref(puppy, litters, archiveByPath);
    return {
      name: puppy.name,
      description: cleanPublicText(metadata.description),
      images: puppyPhotos(puppy),
      parents: [entry("/puppies", "Puppies")],
      links: [...(litterRoute ? [entry(litterRoute, "View Litter")] : []), availableLink],
      puppy
    };
  }

  const litter = litterByPath.get(route);
  if (litter) {
    const section = litterSection(litter);
    const profiles = puppiesFromLitter(litter);
    const links = puppyEntries(profiles);
    return {
      name: litter.name,
      description: cleanPublicText(metadata.description),
      ...pastGoldendoodleContent(litter, route, profiles),
      images: realPhotoUrls([
        ...(litter.weeklyUpdateGallery || []), litter.image, litter.parentPairingImage,
        parentByPath.get(`/parents/${litter.mamaSlug}`)?.mainPhoto,
        parentByPath.get(`/parents/${litter.studSlug}`)?.mainPhoto
      ]).slice(0, 1),
      parents: [entry(section, sectionLabels[section])],
      links: [
        ...links,
        ...[litter.mamaSlug, litter.studSlug].map((slug) => parentByPath.get(`/parents/${slug}`))
          .filter(Boolean).map((parent) => entry(parentPath(parent), parent.name)),
        ...(galleryByPath.has(`${route}/past-puppies`) ? [entry(`${route}/past-puppies`, "Past puppy photos")] : []),
        entry(section, sectionLabels[section])
      ],
      list: { name: `Puppies from ${litter.name}`, entries: links }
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
      ...pastPuppiesSeo(galleryLitter),
      bodyDescription: cleanPublicText(gallery.summary),
      gallery: galleryLitter.breedSlug === "goldendoodle-puppies" && /previous/i.test(galleryLitter.status) && {
        pair: galleryLitter.name,
        images: realPhotoUrls(gallery.images),
        disclaimer: gallery.disclaimer
      },
      images: realPhotoUrls(gallery.images).slice(0, 1),
      parents: [entry(section, sectionLabels[section]), litterEntry],
      links: [litterEntry]
    };
  }

  const archive = Object.hasOwn(archiveByPath, route) ? archiveByPath[route] : undefined;
  if (archive) {
    const linkedLitter = litters.find((item) => /previous/i.test(item.status)
      && (item.slug === route.slice(1) || item.previousLitterHref === route));
    const profiles = sortPuppiesByBirthOrder(puppies.filter((item) => (linkedLitter && item.litterSlug === linkedLitter.slug)
      || publicPuppyLitterHref(item, litters, archiveByPath) === route), puppies);
    const links = puppyEntries(profiles);
    const details = pastGoldendoodleContent(archive, route, profiles);
    return {
      name: archive.name,
      description: cleanPublicText(metadata.description),
      ...details,
      images: realPhotoUrls([archive.image]).slice(0, 1),
      parents: [entry("/puppies/previous-litters", "Previous Litters")],
      links: details.history ? [...links, entry("/previous-litters-goldendoodles", "More past Goldendoodle litters")] : links,
      list: { name: `Puppies from ${archive.name}`, entries: links }
    };
  }

  return null;
}

const entriesForLitters = (records) => records.map((litter) => entry(litterPath(litter), litter.name));

function collectionList(route, breed) {
  let entries;
  if (breed && !liveAvailability) {
    const { available, pairings } = breedListings(breed.slug, litters, puppies);
    entries = [...puppyEntries(available), ...entriesForLitters(pairings)];
    return entries.length ? { name: `${breed.pluralName} at Red Ranch Dogs`, entries } : null;
  } else if (route === "/puppies/available") {
    if (liveAvailability) return null;
    entries = puppyEntries(sortPuppiesWithinLitters(
      puppies.filter((puppy) => listsOnAvailablePuppyPages(puppy, litterByPath.get(`/litters/${puppy.litterSlug}`))),
      puppies,
      litters
    ));
  } else if (["/puppies/current-litters", "/puppies/upcoming-litters"].includes(route)) {
    entries = entriesForLitters(litters.filter((litter) => litterSection(litter) === route));
  } else if (route.startsWith("/previous-litters-")) {
    const historical = archives.filter((item) => groupPath(item.group) === route)
      .map(litter => ({ href: canonicalArchiveHref(litter.href), litter }));
    const profiles = litters.filter(litter => /previous/i.test(litter.status) && litter.archivePuppyProfiles &&
      groupPath(litter.breedSlug.replace(/-puppies$/, "s")) === route)
      .map(litter => ({ href: litterPath(litter), litter }));
    entries = sortedLitterEntries([...profiles, ...historical]).map(({ href, litter }) => entry(href, litter.name));
    return { name: buyerPageSeo[route].title.split(" | ")[0], entries };
  } else if (route === guidePath) {
    entries = guideArticles.map((article) => entry(articlePath(article), article.title));
  } else if (route === "/parents" || route === "/parents/mamas" || route === "/parents/studs") {
    entries = parents.filter((parent) => route === "/parents" || route === `/parents/${parent.role}s`)
      .map((parent) => entry(parentPath(parent), parent.name));
  }
  return entries ? { name: sectionLabels[route] || "Available Puppies", entries } : null;
}

// The fallback is a small, navigable public directory even before React starts.
// Navigation links are separate from the structured list of actual records.
const availableLink = entry("/puppies/available", "Available Puppies");
const litterLinks = ["/puppies/current-litters", "/puppies/upcoming-litters", "/puppies/previous-litters"]
  .map((href) => entry(href, sectionLabels[href]));
const breedLinks = breeds.map((breed) => entry(breed.route, breed.pluralName));
const groupPath = (group) => `/previous-litters-${group?.toLowerCase()}`;

function nextLinks(route, breed, guide) {
  if (route === "/" || route === "/puppies") {
    return [availableLink, ...litterLinks, ...breedLinks, entry("/parents", "Parent Dogs"),
      entry(guidePath, "Puppy Guide"), entry("/process", "Getting Your Puppy"),
      entry("/apply", "Apply for a Puppy"), entry("/contact", "Contact Us"),
      ...(route === "/" ? ["/puppies", "/about", "/guardian-program", "/stud-services"].map((href) => entry(href, sectionLabels[href])) : [])];
  }
  if (breed) {
    // Snapshot builds omit availability lists but retain public pairing links.
    const links = liveAvailability ? entriesForLitters(breedListings(breed.slug, litters, []).pairings) : [];
    if (guide) return [...links, ...guide.links];
    return [...links, availableLink, entry("/process/application-and-waitlist", "How the waitlist works"),
      entry(`/apply?breed=${encodeURIComponent(breed.slug)}`, `Apply for a ${breed.name}`)];
  }
  if (route === "/puppies/previous-litters") {
    const groups = [...new Set(archives.map((item) => item.group))]
      .filter((group) => Object.hasOwn(buyerPageSeo, groupPath(group)));
    return [...groups.map((group) => entry(groupPath(group), group)), ...entriesForLitters(litters.filter((l) => /previous/i.test(l.status)))];
  }
  if (route === "/parents") return [entry("/parents/mamas", "Mamas"), entry("/parents/studs", "Studs"),
    ...breeds.map((item) => entry(`/parents/${item.name.toLowerCase()}-parents`, `${item.name} Parents`))];
  if (route === "/process") return [entry("/process/how-it-works", "How It Works"),
    entry("/process/application-and-waitlist", "How the waitlist works"), entry("/process/waitlist", "Current Waitlist"),
    entry("/process/pickup-and-delivery", "Pickup and delivery")];
  if (route === "/about") return [entry("/about/our-family", "Our Family"),
    entry("/about/meet-the-team", "Meet the Team"), entry("/about/reviews", "Reviews")];
  if (route === "/stud-services") return [entry("/stud-services/our-studs", "Our Studs"),
    entry("/stud-services/reproductive-services", "Reproductive Services"), entry("/stud-services/reproductive-education", "Reproductive Education")];
  if (route === "/guardian-program") return [entry("/guardian-program/application", "Guardian Application"), entry("/guardian-program/faq", "Guardian FAQ")];
  if (route === "/contact" || route === "/apply") return [entry("/privacy", "Privacy Policy")];
  if (route === "/puppies/available") return [...litterLinks.slice(0, 2), entry("/apply", "Apply for a Puppy")];
  return [];
}

function genericContent(route, metadata) {
  const [heading, copy] = displayedPageCopy[route] || [];
  const article = articleForPath(route);
  const parent = parentByPath.get(route);
  const breed = breedByPath.get(route);
  const guide = breedGuideFor(breed, litters, parents);
  const section = `/${route.split("/")[1]}`;
  const list = collectionList(route, breed);
  return {
    name: heading || article?.title || parent?.name || breed?.heroTitle || metadata.title.split(" | ")[0],
    description: cleanPublicText(article?.description || metadata.description) || copy,
    bodyDescription: guide ? breed.intro : copy,
    guide,
    images: realPhotoUrls([article?.image, parent?.mainPhoto, route === "/" ? homeHeroPhoto : undefined]),
    parents: section !== route && sectionLabels[section] ? [entry(section, sectionLabels[section])] : [],
    links: [...(list?.entries || []), ...nextLinks(route, breed, guide)],
    list
  };
}

export function getPageContent(route, metadata) {
  const content = detailContent(route, metadata) || genericContent(route, metadata);
  const { name, images, parents, links, puppy, list } = content;
  const description = content.description || cleanPublicText(metadata.description) || defaultDescription;
  const canonical = absoluteUrl(route);
  const home = entry("/", "Home");
  const crumbs = route === "/" ? [home] : [home, ...parents, entry(route, name)];
  const breadcrumb = {
    "@type": "BreadcrumbList",
    "@id": `${canonical}#breadcrumb`,
    itemListElement: crumbs.map(({ href, label }, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: label,
      item: absoluteUrl(href)
    }))
  };
  const itemList = list && {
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
  const faq = buildFAQPage(route, canonical, puppyFaqs, content.guide);
  const business = route === "/" || route === "/contact" || route === "/process" || route.startsWith("/process/");
  const webpage = {
    "@type": "WebPage",
    "@id": `${canonical}#webpage`,
    name,
    description,
    url: canonical,
    image: images.length ? (puppy ? images : images[0]) : undefined,
    publisher: { "@id": organizationId },
    breadcrumb: { "@id": breadcrumb["@id"] },
    about: business ? { "@id": businessId } : undefined,
    mainEntity: faq || itemList ? { "@id": (faq || itemList)["@id"] } : undefined,
    video: video ? { "@id": video["@id"] } : undefined
  };

  return {
    name,
    title: content.title || metadata.title,
    questions: faq?.mainEntity || [],
    breedGuide: content.guide,
    history: content.history,
    gallery: content.gallery,
    description,
    bodyDescription: content.bodyDescription || description,
    links: links.length ? links : [home],
    jsonLd: {
      "@context": "https://schema.org",
      "@graph": [organization, business && localBusiness, webpage, breadcrumb, itemList, faq, video].filter(Boolean)
    }
  };
}
