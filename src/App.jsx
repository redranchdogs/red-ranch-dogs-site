import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import FAQItem from "./FAQItem.jsx";
import PuppyDetailCard from "./PuppyDetailCard.jsx";
import PuppyListingCard from "./PuppyListingCard.jsx";
import PuppyStatusBar from "./PuppyStatusBar.jsx";
import { publicPuppyLitterHref, publicParentProfileHref } from "./publicProfileLinks.js";
import { PuppyGuideHome, PuppyGuideArticle } from "./PuppyGuide.jsx";
import { guidePath, guideMeta, articleForPath, guideSchema } from "./data/puppyGuide.js";
import { brand, localBusinessDetails, pickupAreaSummary } from "./data/brand.js";
import { hasActiveGallery } from "./gallerySession.js";
import { containTabFocus } from "./focus.js";
import { compareUpcomingLitters } from "./upcomingLitterOrder.js";
import { listWithoutDollarAmounts, listsOnAvailablePuppyPages, litterCardAvailability, litterCardPhoto, litterCardPrice, publicPuppyPrice, textWithoutDollarAmounts } from "./litterCardAvailability.js";
import { track } from "@vercel/analytics";
import { availableListingSummary } from "./availableListingSummary.js";
import { claimFormStart, resetFormStarts } from "./formStart.js";
import { trackGa4Event, trackGa4PageView } from "./ga4.js";
import { submitFormPayload } from "./formSubmission.js";
import {
  ArrowRight,
  ArrowUpRight,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Heart,
  Home as HomeIcon,
  Instagram,
  Mail,
  MessageCircle,
  PawPrint,
  Phone,
  Send,
  ShieldCheck,
  Sparkles,
  Star
} from "lucide-react";
import {
  breeds as homepageBreeds,
  damDetails,
  damGroups,
  faqs,
  familyStory,
  guardianProgram,
  images,
  litterDetails,
  navGroups,
  parentDogs,
  previousLitterArchiveGroups,
  previousLitterDetails as previousLitterData,
  priceGroups,
  puppyIncludedSections,
  reproductiveSections,
  reviews,
  stopMarkingGuide,
  studCatalog,
  studDetails as studDetailData,
  teamMembers
} from "./data/siteData.js";
import breedProfiles from "./data/breeds.json";
import { gatedProfile, needsReview, reviewMessage, useSnapshotPage } from "./puppyAvailability.js";
import { withoutStaticAvailability } from "./snapshotCopy.js";
import puppyProfiles from "./data/puppies.json";
import litterProfiles from "./data/litters.json";
import { resolveImageReferences, resolveImageUrl } from "./imageVersions.js";
import parentProfileData from "./data/parents.json";
import testimonialProfiles from "./data/testimonials.json";
import faqProfiles from "./data/faqs.json";
import pricingProfiles from "./data/pricing.json";
import teamProfiles from "./data/team.json";

import GalleryViewer from "./GalleryViewer.jsx";

const parentProfiles = resolveImageReferences(parentProfileData);
const studDetails = resolveImageReferences(studDetailData);
const previousLitterDetails = resolveImageReferences(previousLitterData);

function pathNow() {
  return window.location.pathname.replace(/\/$/, "") || "/";
}

function hashNow() {
  return window.location.hash.replace(/^#/, "");
}

function prefersReducedMotion() {
  if (typeof window === "undefined" || !window.matchMedia) return false;

  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

function scrollBehaviorForPreference(behavior = "auto") {
  return behavior === "smooth" && !prefersReducedMotion() ? "smooth" : "instant";
}

function scrollToRouteTarget(hash, behavior = "auto") {
  const scrollBehavior = scrollBehaviorForPreference(behavior);

  if (hash) {
    document.getElementById(hash)?.scrollIntoView({ behavior: scrollBehavior, block: "start" });
    return;
  }
  window.scrollTo({ top: 0, left: 0, behavior: scrollBehavior });
}

function scheduleRouteFrame(callback) {
  let secondFrame;
  const firstFrame = window.requestAnimationFrame(() => {
    secondFrame = window.requestAnimationFrame(callback);
  });
  return () => {
    window.cancelAnimationFrame(firstFrame);
    window.cancelAnimationFrame(secondFrame);
  };
}

function scheduleRouteScroll(hash, behavior = "auto") {
  return scheduleRouteFrame(() => scrollToRouteTarget(hash, behavior));
}

function scrollToRoutePosition(top = 0) {
  window.scrollTo({ top: Math.max(0, Number(top) || 0), left: 0, behavior: "instant" });
}

function scheduleRoutePosition(top = 0) {
  return scheduleRouteFrame(() => scrollToRoutePosition(top));
}

function compactPath(path = "") {
  if (!path) return "/";
  return path.replace(/\/$/, "") || "/";
}

function pastPuppyGalleryPath(litter) {
  return litter?.slug && litter?.pastPuppyGallery?.images?.length
    ? `/litters/${litter.slug}/past-puppies`
    : "";
}

function litterForPastPuppyGalleryPath(path) {
  const match = path.match(/^\/litters\/([^/]+)\/past-puppies$/);
  if (!match) return null;

  return publicLitterProfiles.find((litter) => (
    litter.slug === match[1] &&
    litter.pastPuppyGallery?.images?.length
  )) || null;
}

function cleanAnalyticsTarget(value = "") {
  return String(value || "")
    .replace(siteOrigin, "")
    .replace(/^https?:\/\/(www\.)?redranchdogs\.com/i, "")
    .slice(0, 96) || "/";
}

function trackSiteEvent(name, data = {}) {
  try {
    track(name, data);
  } catch {
    // Analytics should never interfere with puppy families using the site.
  }

  try {
    trackGa4Event(name, data);
  } catch {
    // Secondary analytics should never interfere with puppy families using the site.
  }
}

function analyticsEventForHref(href = "") {
  if (!href) return null;
  if (href.startsWith("sms:")) return "cta_text_click";
  if (href.startsWith("mailto:")) return "cta_email_click";
  if (href.startsWith("tel:")) return "cta_call_click";
  if (href.includes("instagram.com")) return "social_instagram_click";
  if (href.includes("google.com") || href.includes("g.page")) return "social_google_reviews_click";
  if (href.split(/[?#]/)[0] === "/apply" || href.split(/[?#]/)[0] === "/puppy-application") return "cta_apply_click";
  if (href.includes("/process/application-and-waitlist")) return "view_application_waitlist_click";
  if (href.includes("/process/how-it-works")) return "view_process_click";
  if (href.includes("/process/pickup-and-delivery")) return "view_pickup_delivery_click";
  if (href.includes("/litters/")) return "view_litter_click";
  if (href.includes("/puppies/available")) return "view_available_puppies_click";
  if (href.includes("/puppies/current-litters")) return "view_current_litters_click";
  if (href.includes("/puppies/upcoming-litters")) return "view_upcoming_litters_click";
  if (href.includes("/puppies/goldendoodle-puppies") || href.includes("/puppies/cavapoo-puppies") || href.includes("/puppies/bernedoodle-puppies")) return "view_breed_page_click";
  if (href.includes("/puppies/") && !href.includes("/puppies/current-litters") && !href.includes("/puppies/available")) return "view_puppy_or_breed_click";
  if (href.includes("/parents/")) return "view_parent_click";
  if (href.includes("/process/pricing")) return "view_pricing_click";
  if (href.includes("/guardian-program")) return "view_guardian_program_click";
  if (href.includes("/stud-services")) return "view_stud_services_click";
  return null;
}

function trackNavigationIntent(href) {
  const eventName = analyticsEventForHref(href);
  if (!eventName || typeof window === "undefined") return;
  trackSiteEvent(eventName, {
    from: compactPath(window.location.pathname),
    target: cleanAnalyticsTarget(href)
  });
}

function goTo(href) {
  const hash = href.includes("#") ? href.split("#")[1] : "";
  const previousPath = pathNow();
  const currentState = window.history.state || {};
  window.history.replaceState({ ...currentState, scrollY: window.scrollY }, "", window.location.href);
  window.history.pushState({ scrollY: 0 }, "", href);
  window.dispatchEvent(new PopStateEvent("popstate"));
  // New routes restore in the layout effect, which owns cancellation.
  if (pathNow() === previousPath) scheduleRouteScroll(hash, hash ? "smooth" : "auto");
}

function Link({ href, children, className, onClick, ...props }) {
  const handleClick = (event) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      href?.startsWith("http") ||
      href?.startsWith("sms:") ||
      href?.startsWith("mailto:") ||
      href?.startsWith("tel:")
    ) {
      return;
    }
    event.preventDefault();
    trackNavigationIntent(href);
    onClick?.();
    goTo(href);
  };

  return (
    <a href={href} className={className} onClick={handleClick} {...props}>
      {children}
    </a>
  );
}

const siteOrigin = "https://www.redranchdogs.com";
const notFoundSeo = {
  title: "Page Moved | Red Ranch Dogs",
  description: "Find the right Red Ranch Dogs page for current litters, upcoming litters, puppy applications, process details, and contact information."
};
const defaultSocialImage = `${siteOrigin}/images/seed/red-ranch-dogs-link-preview.png`;
const socialProfiles = [brand.instagram, brand.googleReviews].filter(Boolean);
const localGeo = {
  region: "US-TX",
  placeName: brand.location || "Salado, Texas"
};

const architectureSeo = {
  "/puppy-guide": guideMeta,
  "/puppies": {
    title: "Puppies | Red Ranch Dogs",
    description: "Browse Red Ranch Dogs puppy availability, upcoming litters, breed pages, and puppy care resources."
  },
  "/puppies/available": {
    title: "Available Puppies in Texas | Red Ranch Dogs",
    description: "See Red Ranch Dogs Goldendoodle, Cavapoo, and Bernedoodle puppies available in Texas, with current status, breed, and go-home timing."
  },
  "/puppies/current-litters": {
    title: "Current Doodle Litters in Texas | Red Ranch Dogs",
    description: "Follow current Red Ranch Dogs Goldendoodle, Cavapoo, and Bernedoodle litters in Central Texas with puppy photos and go-home timing."
  },
  "/puppies/upcoming-litters": {
    title: "Upcoming Doodle Litters in Texas | Red Ranch Dogs",
    description: "See planned Goldendoodle, Cavapoo, and Bernedoodle litters from Red Ranch Dogs for families across Austin and major Texas metros."
  },
  "/puppies/previous-litters": {
    title: "Previous Litters | Red Ranch Dogs",
    description: "Browse past Red Ranch Dogs litters by breed, pairing, puppy photo history, size, coat, and color."
  },
  "/puppies/what-comes-with-your-puppy": {
    title: "What Comes With Your Puppy | Red Ranch Dogs",
    description: "Review what Red Ranch Dogs puppies come home with, including care, socialization, records, and transition support."
  },
  "/puppies/coat-traits": {
    title: "Coat Traits | Red Ranch Dogs",
    description: "Learn about Red Ranch Dogs doodle coat colors, markings, textures, and lower-shedding trait planning."
  },
  "/puppies/doodle-generations": {
    title: "Doodle Generations Explained | Red Ranch Dogs",
    description: "Understand F1, F1B, F1BB, and multigen doodles, and how Red Ranch Dogs plans for coat, health, temperament, and family fit."
  },
  "/parents": {
    title: "Parent Dogs | Red Ranch Dogs",
    description: "Meet Red Ranch Dogs mamas and studs with structured profiles, photos, traits, and related litters."
  },
  "/parents/mamas": {
    title: "Mamas | Red Ranch Dogs",
    description: "Meet the Red Ranch Dogs mamas organized by breed, weight, coat, status, and related litters."
  },
  "/parents/studs": {
    title: "Studs | Red Ranch Dogs",
    description: "Meet Red Ranch Dogs studs organized for puppy families and breeder service inquiries."
  },
  "/parents/goldendoodle-parents": {
    title: "Goldendoodle Parents | Red Ranch Dogs",
    description: "Meet Red Ranch Dogs Goldendoodle program parents with structured photos, traits, testing links, and related litters."
  },
  "/parents/cavapoo-parents": {
    title: "Cavapoo Parents | Red Ranch Dogs",
    description: "Meet Red Ranch Dogs Cavapoo program parents with structured photos, traits, testing links, and related litters."
  },
  "/parents/bernedoodle-parents": {
    title: "Bernedoodle Parents | Red Ranch Dogs",
    description: "Meet Red Ranch Dogs Bernedoodle program parents with structured photos, traits, testing links, and related litters."
  },
  "/process": {
    title: "Getting Your Puppy | Red Ranch Dogs",
    description: "Follow the Red Ranch Dogs puppy journey from application and pricing through the waitlist, go-home preparation, pickup, and delivery."
  },
  "/process/how-it-works": {
    title: "How It Works | Red Ranch Dogs",
    description: "Review the Red Ranch Dogs process from application and deposit through puppy selection and go-home day."
  },
  "/process/pricing": {
    title: "Puppy Pricing in Texas | Red Ranch Dogs",
    description: "Review Red Ranch Dogs Goldendoodle, Cavapoo, and Bernedoodle pricing, deposits, and what is included with each puppy."
  },
  "/process/application-and-waitlist": {
    title: "How the Puppy Waitlist Works | Red Ranch Dogs",
    description: "Understand Red Ranch Dogs deposits, breed waitlist order, litter updates, puppy picks, passing, and current public positions."
  },
  "/process/waitlist": {
    title: "Current Waitlist | Red Ranch Dogs",
    description: "View current public Red Ranch Dogs waitlist positions for Goldendoodles, Cavapoos, and Bernedoodles."
  },
  "/process/faq": {
    title: "FAQ | Red Ranch Dogs",
    description: "Answers to common Red Ranch Dogs questions about process, pricing, waitlists, and breed fit."
  },
  "/process/pickup-and-delivery": {
    title: "Puppy Pickup & Delivery | Red Ranch Dogs",
    description: "Learn how Red Ranch Dogs pickup, delivery, and go-home preparation will be organized."
  },
  "/stud-services": {
    title: "Stud Services | Red Ranch Dogs",
    description: "Browse Red Ranch Dogs stud services, reproductive education, timing, and breeder inquiry information."
  },
  "/stud-services/our-studs": {
    title: "Our Studs | Red Ranch Dogs",
    description: "Review Red Ranch Dogs stud profiles and service information."
  },
  "/stud-services/reproductive-services": {
    title: "Reproductive Services | Red Ranch Dogs",
    description: "Review Red Ranch Dogs reproductive service information for stud service inquiries."
  },
  "/stud-services/reproductive-education": {
    title: "Reproductive Education | Red Ranch Dogs",
    description: "Educational breeding timing and progesterone resources from Red Ranch Dogs."
  },
  "/guardian-program": {
    title: "Guardian Program | Red Ranch Dogs",
    description: "Learn about the Red Ranch Dogs guardian family program, application, opportunities, and FAQs."
  },
  "/guardian-program/application": {
    title: "Guardian Application | Red Ranch Dogs",
    description: "Apply to become a Red Ranch Dogs guardian family near Salado, Texas."
  },
  "/guardian-program/current-guardian-opportunities": {
    title: "Guardian Opportunities | Red Ranch Dogs",
    description: "Review current Red Ranch Dogs guardian opportunities as they become available."
  },
  "/guardian-program/faq": {
    title: "Guardian FAQ | Red Ranch Dogs",
    description: "Frequently asked questions about the Red Ranch Dogs guardian family program."
  },
  "/about": {
    title: "About | Red Ranch Dogs",
    description: "Learn about the Red Ranch Dogs family, team, reviews, and contact information."
  },
  "/about/our-family": {
    title: "Our Family | Red Ranch Dogs",
    description: "Read the family story behind Red Ranch Dogs in Salado, Texas."
  },
  "/about/meet-the-team": {
    title: "Meet the Team | Red Ranch Dogs",
    description: "Meet the Red Ranch Dogs team behind daily puppy care and family communication."
  },
  "/about/reviews": {
    title: "Red Ranch Dogs Reviews | Texas Doodle Families",
    description: "Read Red Ranch Dogs reviews and family testimonials from Goldendoodle, Cavapoo, and Bernedoodle puppy families."
  },
  "/apply": {
    title: "Apply for a Puppy | Red Ranch Dogs",
    description: "Submit a Red Ranch Dogs puppy application for Goldendoodle, Cavapoo, and Bernedoodle availability in Texas."
  },
  "/privacy": {
    title: "Privacy Policy | Red Ranch Dogs",
    description: "Review how Red Ranch Dogs collects, uses, and protects information submitted through website forms and everyday communication."
  }
};

const staticSeo = {
  "/": {
    title: "Red Ranch Dogs | Goldendoodle, Cavapoo & Bernedoodle Puppies in Texas",
    description: "Country-raised Goldendoodle, Cavapoo, and Bernedoodle puppies from Red Ranch Dogs in Salado, Texas."
  },
  "/home-maple": {
    title: "Red Ranch Dogs | Goldendoodle, Cavapoo & Bernedoodle Puppies in Texas",
    description: "Country-raised Goldendoodle, Cavapoo, and Bernedoodle puppies from Red Ranch Dogs in Salado, Texas."
  },
  "/prices": {
    title: "Puppy Prices & Deposits | Red Ranch Dogs",
    description: "Review Red Ranch Dogs puppy prices, deposit details, and payment expectations for Goldendoodles, Cavapoos, and Bernedoodles."
  },
  "/faq": {
    title: "Puppy FAQ | Red Ranch Dogs",
    description: "Answers about Red Ranch Dogs pricing, waitlists, puppy visits, health testing, go-home supplies, and doodle generations."
  },
  "/contact": {
    title: "Contact Red Ranch Dogs | Salado, Texas",
    description: "Contact Red Ranch Dogs in Salado, Texas by phone, text, email, or online form."
  },
  "/meet-our-team": {
    title: "Meet Our Team | Red Ranch Dogs",
    description: "Meet the Red Ranch Dogs team caring for puppies, parent dogs, socialization, feeding, grooming, and family communication."
  },
  "/our-family": {
    title: "Our Family | Red Ranch Dogs",
    description: "Learn the family story behind Red Ranch Dogs and the Salado, Texas breeding program."
  },
  "/reviews-1": {
    title: "Reviews | Red Ranch Dogs",
    description: "Read testimonials and customer reviews from families who brought home Red Ranch Dogs puppies."
  },
  "/what-come-with-your-puppy": {
    title: "What Comes With Your Puppy | Red Ranch Dogs",
    description: "See the health care, microchip, genetic guarantee, socialization, starter supplies, and support included with each Red Ranch Dogs puppy."
  },
  "/available-puppies": {
    title: "Available Puppies | Red Ranch Dogs",
    description: "Check current available puppy information and contact Red Ranch Dogs about upcoming availability."
  },
  "/current-litters": {
    title: "Current Litters | Red Ranch Dogs",
    description: "View current Red Ranch Dogs litters, birth dates, go-home timing, sizes, coats, and pricing."
  },
  "/upcoming-litters": {
    title: "Upcoming Litters | Red Ranch Dogs",
    description: "See planned upcoming Goldendoodle, Bernedoodle, and Cavapoo litters from Red Ranch Dogs."
  },
  "/previous-litters": {
    title: "Previous Litters | Red Ranch Dogs",
    description: "Browse Red Ranch Dogs previous Goldendoodle, Bernedoodle, Cavapoo, and Poodle litters."
  },
  "/coat-traits": {
    title: "Coat Traits Guide | Red Ranch Dogs",
    description: "Learn about doodle coat traits including red abstract, parti, tri color, wavy, curly, and straight coats."
  },
  "/dams": {
    title: "Dams | Red Ranch Dogs",
    description: "Meet the Red Ranch Dogs dams and dam breed groups behind the Goldendoodle, Cavapoo, Bernedoodle, Poodle, and Retriever lines."
  },
  "/evie-nicks": {
    title: "Dams | Red Ranch Dogs",
    description: "Meet the Red Ranch Dogs dams and dam breed groups behind the Goldendoodle, Cavapoo, Bernedoodle, Poodle, and Retriever lines."
  },
  "/studs": {
    title: "Studs | Red Ranch Dogs",
    description: "Browse Red Ranch Dogs stud categories and health-tested stud service information."
  },
  "/our-studs": {
    title: "Our Studs | Red Ranch Dogs",
    description: "Review Red Ranch Dogs health-tested studs by breed, weight, genetics, and profile."
  },
  "/reproductive-education": {
    title: "Reproductive Education | Red Ranch Dogs",
    description: "Breeding timing and progesterone education for breeders using Red Ranch Dogs stud services."
  },
  "/guardianprogram": {
    title: "Guardian Family Program | Red Ranch Dogs",
    description: "Learn about the Red Ranch Dogs guardian family program, expectations, benefits, and ownership transfer."
  },
  "/guardian-application": {
    title: "Guardian Application | Red Ranch Dogs",
    description: "Apply to become a Red Ranch Dogs guardian family near Salado, Texas."
  },
  "/stop-the-marking": {
    title: "Stop Indoor Marking Guide | Red Ranch Dogs",
    description: "A practical Red Ranch Dogs marking reset guide for preventing indoor marks and rebuilding an outdoor potty routine."
  },
  "/join-our-waitlist": {
    title: "Join the Waitlist | Red Ranch Dogs",
    description: "Start the Red Ranch Dogs waitlist process for Goldendoodle, Cavapoo, and Bernedoodle puppies."
  },
  "/application-process": {
    title: "Puppy Application Process | Red Ranch Dogs",
    description: "Learn the Red Ranch Dogs application, waitlist, litter update, final payment, and go-home process."
  },
  "/waitlist": {
    title: "Waitlist | Red Ranch Dogs",
    description: "Review Red Ranch Dogs waitlist notes and current Goldendoodle, Cavapoo, and Bernedoodle waitlist groups."
  },
  "/puppy-application": {
    title: "Puppy Application | Red Ranch Dogs",
    description: "Submit a Red Ranch Dogs puppy application with your family details, timing, breed preference, and questions."
  }
};

const clientRedirects = Object.fromEntries([
  ["/available-puppies", "/puppies/available"],
  ["/current-litters", "/puppies/current-litters"],
  ["/upcoming-litters", "/puppies/upcoming-litters"],
  ["/litters/sylvee-rooster-2026", "/puppies/upcoming-litters"],
  ["/join-our-waitlist", "/process/application-and-waitlist"],
  ["/application-process", "/process/how-it-works"],
  ["/waitlist", "/process/waitlist"],
  ["/puppy-application", "/apply"],
  ["/prices", "/process/pricing"],
  ["/faq", "/process/faq"],
  ["/what-come-with-your-puppy", "/puppies/what-comes-with-your-puppy"],
  ["/coat-traits", "/puppies/coat-traits"],
  ["/dams", "/parents/mamas"],
  ["/studs", "/parents/studs"],
  ["/goldendoodle-dams", "/parents/goldendoodle-parents"],
  ["/cavapoo-dams", "/parents/cavapoo-parents"],
  ["/bernedoodle-dams", "/parents/bernedoodle-parents"],
  ["/poodle-dams", "/parents/mamas"],
  ["/golden-retriever-dams", "/parents/mamas"],
  ["/our-studs", "/stud-services/our-studs"],
  ["/reproductive-education", "/stud-services/reproductive-education"],
  ["/stud-services/shipping-and-collection-info", "/stud-services"],
  ["/guardianprogram", "/guardian-program"],
  ["/guardian-application", "/guardian-program/application"],
  ["/our-family", "/about/our-family"],
  ["/meet-our-team", "/about/meet-the-team"],
  ["/reviews-1", "/about/reviews"],
  ["/contact-1", "/contact"],
  ["/birdie-waylon-jennings-1", "/birdie-waylon-spring-2026"],
  ["/penny-wyatt", "/penny-wyatt-spring-2026"],
  ["/litters/whitley-waylon-november-2026", "/litters/whitley-wyatt-november-2026"],
  ["/whitley-waylon-november-2026", "/litters/whitley-wyatt-november-2026"],
  ["/whitley-wyatt", "/litters/whitley-wyatt-november-2026"],
  ["/ginnybutch", "/ginny-butch-spring-2026"],
  ["/kylie-ranger", "/litters/kylie-ranger-late-summer-2026"],
  ["/birdie", "/parents/birdie"],
  ["/honey", "/parents/honey"],
  ["/phoebe", "/parents/phoebe"],
  ["/daisy", "/parents/daisy"],
  ["/beatrix", "/parents/beatrix"],
  ["/june-2", "/parents/june"],
  ["/georgia", "/parents/georgia"],
  ["/evie-nicks", "/parents/evie-nicks"],
  ["/ginny", "/parents/ginny"],
  ["/faye", "/parents/faye"],
  ["/kylie", "/parents/kylie"],
  ["/tilly", "/parents/tilly"],
  ["/sylvee", "/parents/sylvee"],
  ["/penny-2", "/parents/penny"],
  ["/whitley", "/parents/whitley"],
  ["/winnie", "/parents/winnie"],
  ["/reece", "/parents/reece"],
  ["/garth-brooks", "/parents/garth-brooks"],
  ["/hank-williams", "/parents/hank-williams"],
  ["/beau", "/parents/beau"],
  ["/waylon-jennings", "/parents/waylon-jennings"],
  ["/sundance", "/parents/sundance"],
  ["/enzo", "/parents/enzo"],
  ["/butch-cassidy", "/parents/butch-cassidy"],
  ["/knox", "/parents/knox"],
  ["/robert-redford", "/parents/robert-redford"],
  ["/johnn-cash", "/parents/johnny-cash"],
  ["/johnny-cash", "/parents/johnny-cash"],
  ["/wyatt", "/parents/wyatt-earp"],
  ["/wyatt-earp", "/parents/wyatt-earp"],
  ["/bodhe", "/parents/bodhe"],
  ["/wayne", "/parents/studs"],
  ["/flora", "/parents/mamas"],
  ["/lady", "/parents/mamas"],
  ["/lady-redford", "/puppies/previous-litters"],
  ["/lady-enzo", "/puppies/previous-litters"],
  ["/lady-enzo-2", "/puppies/previous-litters"],
  ["/floraenzo", "/puppies/previous-litters"],
  ["/flora-enzo-2", "/puppies/previous-litters"],
  ["/ruby-bodhe", "/puppies/previous-litters"],
  ["/ruby-bodhe-2", "/puppies/previous-litters"],
  ["/new-page-2", "/previous-litters-bernedoodles"],
  ["/june-enzo-1", "/previous-litters-cavapoos"],
  ["/june-enzo-2", "/previous-litters-cavapoos"],
  ["/services-6", "/"]
]);

function isKnownPublicPath(path) {
  return Boolean(
    architectureSeo[path] ||
      articleForPath(path) ||
      staticSeo[path] ||
      breedProfiles.some((item) => item.route === path) ||
      publicPuppyProfiles.some((item) => `/puppies/${item.slug}` === path) ||
      publicLitterProfiles.some((item) => `/litters/${item.slug}` === path) ||
      litterForPastPuppyGalleryPath(path) ||
      publicParentProfiles.some((item) => `/parents/${item.slug}` === path) ||
      litterDetails[path] ||
      previousLitterArchiveGroups[path] ||
      previousLitterDetails[path] ||
      studDetails[path] ||
      damGroups[path] ||
      damDetails[path] ||
      categories[path]
  );
}

function seoFor(path) {
  const article = articleForPath(path);
  if (article) return { title: `${article.title} | Red Ranch Dogs`, description: article.description };
  if (architectureSeo[path]) return architectureSeo[path];
  const breed = breedProfiles.find((item) => item.route === path);
  if (breed) {
    return {
      title: `${breed.pluralName} in Texas | Red Ranch Dogs`,
      description: breedSeoDescription(breed)
    };
  }
  if (path.startsWith("/puppies/")) {
    const puppy = publicPuppyProfiles.find((item) => `/puppies/${item.slug}` === path);
    if (puppy) {
      return {
        title: `${puppy.name} | ${puppy.breed} Puppy | Red Ranch Dogs`,
        description: `${puppy.name} is a ${puppy.gender} ${puppy.breed} puppy from the ${puppy.litter} litter.`
      };
    }
  }
  if (path.startsWith("/litters/")) {
    const galleryLitter = litterForPastPuppyGalleryPath(path);
    if (galleryLitter) {
      return {
        title: `Past Puppies From ${galleryLitter.name} | Red Ranch Dogs`,
        description: `See recent photos of puppies from a previous ${galleryLitter.name} litter as they approach their adult look.`
      };
    }

    const litter = publicLitterProfiles.find((item) => `/litters/${item.slug}` === path);
    if (litter) {
      const summary = isPreviousLitter(litter) ? textWithoutDollarAmounts(litter.availabilitySummary) : litter.availabilitySummary;
      return {
        title: `${litter.name} | ${litter.breed} Litter | Red Ranch Dogs`,
        description: summary || `Archive details for the ${litter.name} ${litter.breed} litter from Red Ranch Dogs.`
      };
    }
  }
  if (path.startsWith("/parents/")) {
    const parent = publicParentProfiles.find((item) => `/parents/${item.slug}` === path);
    if (parent) {
      return {
        title: `${parent.name} | Parent Dog | Red Ranch Dogs`,
        description: parent.description
      };
    }
  }
  if (staticSeo[path]) return staticSeo[path];
  if (previousLitterArchiveGroups[path]) {
    const archive = previousLitterArchiveGroups[path];
    return {
      title: `${archive.title} | Red Ranch Dogs`,
      description: archive.copy
    };
  }
  if (previousLitterDetails[path]) {
    const litter = previousLitterDetails[path];
    return {
      title: `${litter.name} | Previous Litter | Red Ranch Dogs`,
      description: `Archive details for the ${litter.name} ${litter.breed} litter from Red Ranch Dogs.`
    };
  }
  if (litterDetails[path]) {
    const litter = litterDetails[path];
    return {
      title: `${litter.name} | ${litter.breed} | Red Ranch Dogs`,
      description: `Details for the ${litter.name} ${litter.breed} litter, including timing, size, coat, color, and puppy milestones.`
    };
  }
  if (studDetails[path]) {
    const stud = studDetails[path];
    return {
      title: `${stud.name} | Stud Profile | Red Ranch Dogs`,
      description: `${stud.name} is a ${stud.type} stud at Red Ranch Dogs with ${stud.weight} listed weight and health-testing notes.`
    };
  }
  if (damGroups[path]) {
    const group = damGroups[path];
    return {
      title: `${group.name} | Red Ranch Dogs`,
      description: group.copy
    };
  }
  if (damDetails[path]) {
    const dam = damDetails[path];
    return {
      title: `${dam.name} | Dam Profile | Red Ranch Dogs`,
      description: `${dam.name} is a ${dam.type} in the Red Ranch Dogs ${dam.group} program.`
    };
  }
  if (categories[path]) {
    const category = categories[path];
    return {
      title: `${category.title} | Red Ranch Dogs`,
      description: category.copy
    };
  }
  return notFoundSeo;
}

function breedSeoDescription(breed) {
  const descriptions = {
    "goldendoodle-puppies": "Goldendoodle puppies raised by Red Ranch Dogs for families in Austin, San Antonio, Dallas-Fort Worth, Houston, and Central Texas.",
    "cavapoo-puppies": "Cavapoo puppies raised by Red Ranch Dogs for families in Austin, San Antonio, Dallas-Fort Worth, Houston, and Central Texas.",
    "bernedoodle-puppies": "Bernedoodle puppies raised by Red Ranch Dogs for families in Austin, San Antonio, Dallas-Fort Worth, Houston, and Central Texas."
  };

  return descriptions[breed.slug] || `${breed.pluralName} raised by Red Ranch Dogs in Central Texas.`;
}

function upsertMeta(selector, createTag, attributes) {
  let element = document.head.querySelector(selector);
  if (!element) {
    element = document.createElement(createTag);
    document.head.appendChild(element);
  }
  Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, value));
}

const jsonLdSelector = 'script[data-schema="red-ranch-dogs-schema"]';
const initialJsonLd = typeof document === "undefined" ? null : document.head.querySelector(jsonLdSelector);
const prerenderedJsonLd = initialJsonLd?.dataset.canonical
  ? {
    canonical: initialJsonLd.dataset.canonical,
    text: initialJsonLd.textContent,
    description: document.head.querySelector('meta[name="description"]')?.content
  }
  : null;

function applyJsonLd(path, canonical, meta, socialImage) {
  let element = document.head.querySelector(jsonLdSelector);
  // Keep the richer build-time graph on a direct visit to its canonical route.
  if (element?.dataset.canonical === canonical) return;

  if (!element) {
    element = document.createElement("script");
    element.type = "application/ld+json";
    element.dataset.schema = "red-ranch-dogs-schema";
    document.head.appendChild(element);
  }
  if (prerenderedJsonLd?.canonical === canonical) {
    element.dataset.canonical = canonical;
    element.textContent = prerenderedJsonLd.text;
  } else {
    element.removeAttribute("data-canonical");
    element.textContent = JSON.stringify(structuredDataFor(path, canonical, meta, socialImage));
  }
}

const breadcrumbLabels = {
  "puppy-guide": "Puppy Guide",
  puppies: "Puppies",
  available: "Available Puppies",
  "current-litters": "Current Litters",
  "upcoming-litters": "Upcoming Litters",
  "previous-litters": "Previous Litters",
  "goldendoodle-puppies": "Goldendoodle Puppies",
  "cavapoo-puppies": "Cavapoo Puppies",
  "bernedoodle-puppies": "Bernedoodle Puppies",
  "what-comes-with-your-puppy": "What Comes With Your Puppy",
  "coat-traits": "Coat Traits",
  "doodle-generations": "Doodle Generations",
  litters: "Litters",
  parents: "Parents",
  mamas: "Mamas",
  studs: "Studs",
  "goldendoodle-parents": "Goldendoodle Parents",
  "cavapoo-parents": "Cavapoo Parents",
  "bernedoodle-parents": "Bernedoodle Parents",
  process: "Getting Your Puppy",
  "how-it-works": "How It Works",
  pricing: "Pricing",
  "application-and-waitlist": "Application & Waitlist",
  waitlist: "Current Waitlist",
  faq: "FAQ",
  "pickup-and-delivery": "Pickup & Delivery",
  "stud-services": "Stud Services",
  "our-studs": "Our Studs",
  "reproductive-services": "Reproductive Services",
  "reproductive-education": "Reproductive Education",
  "guardian-program": "Guardian Program",
  application: "Application",
  "current-guardian-opportunities": "Guardian Opportunities",
  about: "About",
  "our-family": "Our Family",
  "meet-the-team": "Meet the Team",
  reviews: "Reviews",
  contact: "Contact",
  apply: "Apply",
  privacy: "Privacy Policy"
};

function titleCaseSlug(slug) {
  return slug
    .split("-")
    .filter(Boolean)
    .map((word) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`)
    .join(" ");
}

function recordTitleForPath(path) {
  const article = articleForPath(path);
  if (article) return article.title;
  const puppy = publicPuppyProfiles.find((item) => `/puppies/${item.slug}` === path);
  if (puppy) return puppy.name;
  const galleryLitter = litterForPastPuppyGalleryPath(path);
  if (galleryLitter) return `Past Puppies From ${galleryLitter.name}`;
  const litter = publicLitterProfiles.find((item) => `/litters/${item.slug}` === path);
  if (litter) return litter.name;
  const parent = publicParentProfiles.find((item) => `/parents/${item.slug}` === path);
  if (parent) return parent.name;
  return null;
}

function breadcrumbDataFor(path) {
  if (path === "/") return null;
  const segments = path.split("/").filter(Boolean);
  const items = [
    {
      "@type": "ListItem",
      position: 1,
      name: "Home",
      item: `${siteOrigin}/`
    }
  ];

  segments.forEach((segment, index) => {
    const partialPath = `/${segments.slice(0, index + 1).join("/")}`;
    const isLast = index === segments.length - 1;
    const name = isLast ? recordTitleForPath(partialPath) || breadcrumbLabels[segment] || titleCaseSlug(segment) : breadcrumbLabels[segment] || titleCaseSlug(segment);
    items.push({
      "@type": "ListItem",
      position: items.length + 1,
      name,
      item: `${siteOrigin}${partialPath}`
    });
  });

  return {
    "@type": "BreadcrumbList",
    itemListElement: items
  };
}

function absoluteUrl(pathOrUrl) {
  if (!pathOrUrl) return defaultSocialImage;
  if (pathOrUrl.startsWith("http")) return pathOrUrl;
  if (pathOrUrl.startsWith("/")) return `${siteOrigin}${pathOrUrl}`;
  return `${siteOrigin}/${pathOrUrl}`;
}

function schemaIdSlug(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function teamPersonSchema(member) {
  const slug = schemaIdSlug(member.name);

  return {
    "@type": "Person",
    "@id": `${siteOrigin}/about/meet-the-team#${slug}`,
    name: member.name,
    jobTitle: member.role,
    description: member.bio,
    image: member.photo ? absoluteUrl(member.photo) : undefined,
    worksFor: {
      "@id": `${siteOrigin}/#organization`
    }
  };
}

function socialImageFor(path) {
  const article = articleForPath(path);
  if (article) return `${siteOrigin}${article.image}`;
  const puppy = publicPuppyProfiles.find((item) => `/puppies/${item.slug}` === path);
  if (puppy?.mainPhoto) return absoluteUrl(puppy.mainPhoto);

  const galleryLitter = litterForPastPuppyGalleryPath(path);
  if (galleryLitter?.pastPuppyGallery?.images?.[0]) {
    return absoluteUrl(galleryLitter.pastPuppyGallery.images[0]);
  }

  const litter = publicLitterProfiles.find((item) => `/litters/${item.slug}` === path);
  if (litter?.weeklyUpdateGallery?.[0]) return absoluteUrl(litter.weeklyUpdateGallery[0]);

  const parent = publicParentProfiles.find((item) => `/parents/${item.slug}` === path);
  if (parent?.mainPhoto) return absoluteUrl(parent.mainPhoto);

  return defaultSocialImage;
}

function socialImageAltFor(path, meta) {
  const article = articleForPath(path);
  if (article) return article.imageAlt;
  const puppy = publicPuppyProfiles.find((item) => `/puppies/${item.slug}` === path);
  if (puppy?.name) return `${puppy.name}, a ${puppy.breed} puppy at Red Ranch Dogs`;

  const galleryLitter = litterForPastPuppyGalleryPath(path);
  if (galleryLitter?.name) return `Past puppies from ${galleryLitter.name} at Red Ranch Dogs`;

  const litter = publicLitterProfiles.find((item) => `/litters/${item.slug}` === path);
  if (litter?.name) return `${litter.name} litter at Red Ranch Dogs`;

  const parent = publicParentProfiles.find((item) => `/parents/${item.slug}` === path);
  if (parent?.name) return `${parent.name}, a Red Ranch Dogs ${parent.role || "parent dog"}`;

  return `${meta?.title || "Red Ranch Dogs"} photo`;
}

function normalizeFaqRecord(record) {
  if (Array.isArray(record)) {
    return {
      question: record[0],
      answer: record[1]
    };
  }

  return {
    question: record?.question,
    answer: record?.answer
  };
}

function faqRecordsForPath(path) {
  if (path === "/guardian-program/faq") {
    return guardianProgram.faqs.map(normalizeFaqRecord);
  }

  if (path === "/puppies/doodle-generations" || path === "/doodle-generations") {
    return doodleGenerationFaqs.map(normalizeFaqRecord);
  }

  if (path === "/process/faq" || path === "/faq") {
    return (faqProfiles.length ? faqProfiles : faqs).map(normalizeFaqRecord);
  }

  const breed = breedProfiles.find((item) => item.route === path);
  if (breed?.faqCategory) {
    return faqProfiles
      .filter((item) => item.category === breed.faqCategory)
      .map(normalizeFaqRecord);
  }

  return [];
}

function containsPriceText(value) {
  return /\$\s*\d|\b(?:price[sd]?|pricing|priceCurrency|priceRange|offers|aggregateOffer)\b/i.test(value || "");
}

function faqSchemaForPath(path) {
  const records = faqRecordsForPath(path).filter(({ question, answer }) =>
    question && answer && !containsPriceText(question) && !containsPriceText(answer)
  );
  if (!records.length) return null;

  const canonical = `${siteOrigin}${path === "/" ? "/" : path}`;
  return {
    "@type": "FAQPage",
    "@id": `${canonical}#faq`,
    mainEntity: records.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer
      }
    }))
  };
}

function listItemForRecord(item, index, url, image) {
  const description = [item.description, item.availabilitySummary, item.availabilityNote, item.breed]
    .find((value) => value && !containsPriceText(value));
  return {
    "@type": "ListItem",
    position: index + 1,
    url,
    item: {
      "@type": "Thing",
      name: item.name,
      description,
      image: image ? absoluteUrl(image) : undefined,
      url
    }
  };
}

function itemListSchemaForPath(path) {
  if (import.meta.env.CRM_SNAPSHOT && (path === "/puppies/available" || breedProfiles.some(item => item.route === path))) return null;
  const canonical = `${siteOrigin}${path === "/" ? "/" : path}`;
  let name = "";
  let records = [];
  let getUrl = () => canonical;
  let getImage = () => "";

  if (path === "/puppies/available") {
    name = "Available Red Ranch Dogs puppies";
    records = listedAvailablePuppies();
    getUrl = (item) => `${siteOrigin}/puppies/${item.slug}`;
    getImage = (item) => item.mainPhoto;
  } else if (path === "/puppies/current-litters") {
    name = "Current Red Ranch Dogs litters";
    records = publicLitterProfiles.filter((item) => String(item.status || "").toLowerCase().includes("current"));
    getUrl = (item) => `${siteOrigin}/litters/${item.slug}`;
    getImage = (item) => item.weeklyUpdateGallery?.[0];
  } else if (path === "/puppies/upcoming-litters") {
    name = "Upcoming Red Ranch Dogs litters";
    records = publicLitterProfiles.filter((item) => {
      const status = String(item.status || "").toLowerCase();
      return status.includes("planned") || status.includes("upcoming");
    });
    getUrl = (item) => `${siteOrigin}/litters/${item.slug}`;
    getImage = (item) => item.weeklyUpdateGallery?.[0];
  } else if (path === "/parents" || path === "/parents/mamas" || path === "/parents/studs") {
    name = path === "/parents/studs" ? "Red Ranch Dogs studs" : path === "/parents/mamas" ? "Red Ranch Dogs mamas" : "Red Ranch Dogs parent dogs";
    records = publicParentProfiles.filter((item) => {
      if (path === "/parents/mamas") return item.role === "mama";
      if (path === "/parents/studs") return item.role === "stud";
      return true;
    });
    getUrl = (item) => `${siteOrigin}/parents/${item.slug}`;
    getImage = (item) => item.mainPhoto;
  } else if (path.endsWith("-parents")) {
    const breedSlug = path.replace("/parents/", "").replace("-parents", "-puppies");
    name = `${breadcrumbLabels[path.split("/").pop()] || "Red Ranch Dogs parents"}`;
    records = publicParentProfiles.filter((item) => item.breedSlug === breedSlug);
    getUrl = (item) => `${siteOrigin}/parents/${item.slug}`;
    getImage = (item) => item.mainPhoto;
  } else {
    const breed = breedProfiles.find((item) => item.route === path);
    if (breed) {
      name = `${breed.pluralName} at Red Ranch Dogs`;
      records = [
        ...publicPuppyProfiles.filter((item) => item.breedSlug === breed.slug && item.status === "Available"),
        ...publicLitterProfiles.filter((item) => item.breedSlug === breed.slug && String(item.status || "").toLowerCase().includes("current"))
      ];
      getUrl = (item) => item.litterNumber !== undefined ? `${siteOrigin}/litters/${item.slug}` : `${siteOrigin}/puppies/${item.slug}`;
      getImage = (item) => item.mainPhoto || item.weeklyUpdateGallery?.[0];
    }
  }

  if (!records.length) return null;

  return {
    "@type": "ItemList",
    "@id": `${canonical}#item-list`,
    name,
    itemListElement: records.map((item, index) => listItemForRecord(item, index, getUrl(item), getImage(item))).map((item) => JSON.parse(JSON.stringify(item)))
  };
}

function pageSpecificSchemaForPath(path) {
  if (path === guidePath || articleForPath(path)) return guideSchema(articleForPath(path));
  const canonical = `${siteOrigin}${path === "/" ? "/" : path}`;

  if (path.startsWith("/stud-services")) {
    return {
      "@type": "Service",
      "@id": `${canonical}#stud-service`,
      name: "Red Ranch Dogs stud services",
      serviceType: "Dog stud service and reproductive coordination",
      provider: {
        "@id": `${siteOrigin}/#local-business`
      },
      areaServed: "United States"
    };
  }

  if (path === "/contact" || path === "/contact-1") {
    return {
      "@type": "ContactPage",
      "@id": `${canonical}#contact-page`,
      name: "Contact Red Ranch Dogs",
      description: "Contact Red Ranch Dogs in Salado, Texas about puppies, waitlists, current litters, guardian families, or stud services.",
      mainEntity: {
        "@id": `${siteOrigin}/#local-business`
      }
    };
  }

  if (path === "/about" || path === "/about/our-family" || path === "/our-family") {
    return {
      "@type": "AboutPage",
      "@id": `${canonical}#about-page`,
      name: "About Red Ranch Dogs",
      description: "Learn about the family behind Red Ranch Dogs and the Salado, Texas breeding program.",
      mainEntity: {
        "@id": `${siteOrigin}/#organization`
      }
    };
  }

  if (path === "/apply" || path === "/puppy-application") {
    return {
      "@type": "Service",
      "@id": `${canonical}#puppy-application`,
      name: "Red Ranch Dogs puppy application",
      serviceType: "Puppy application and waitlist inquiry",
      provider: {
        "@id": `${siteOrigin}/#local-business`
      }
    };
  }

  if (path === "/puppies/doodle-generations" || path === "/doodle-generations") {
    return {
      "@type": "Article",
      "@id": `${canonical}#article`,
      headline: "Doodle Generations Explained",
      description: "A Red Ranch Dogs guide to F1, F1B, F1BB, and multigen doodles, including why generation labels are only one part of coat, health, temperament, and family-fit planning.",
      mainEntityOfPage: {
        "@id": `${canonical}#webpage`
      },
      author: {
        "@id": `${siteOrigin}/#organization`
      },
      publisher: {
        "@id": `${siteOrigin}/#organization`
      },
      about: ["F1 Goldendoodles", "F1B Goldendoodles", "F1BB Goldendoodles", "Multigen Goldendoodles", "Doodle coat genetics", "Doodle puppy family fit"],
      audience: {
        "@type": "Audience",
        audienceType: "Families comparing doodle puppy generations"
      }
    };
  }

  return null;
}

function structuredDataFor(path, canonical, meta, socialImage) {
  const graph = [
    {
      "@type": "Organization",
      "@id": `${siteOrigin}/#organization`,
      name: "Red Ranch Dogs LLC",
      url: `${siteOrigin}/`,
      description: "A family-run doodle breeding program in Salado, Texas specializing in Goldendoodles, Cavapoos, and Bernedoodles.",
      logo: `${siteOrigin}/images/seed/red-ranch-dogs-2026-logo-wide.png`,
      sameAs: socialProfiles,
      slogan: brand.tagline,
      founder: [
        {
          "@type": "Person",
          "@id": `${siteOrigin}/about/meet-the-team#adam`,
          name: "Adam Dietlein",
          url: `${siteOrigin}/about/meet-the-team`
        },
        {
          "@type": "Person",
          "@id": `${siteOrigin}/about/meet-the-team#callie`,
          name: "Callie Dietlein",
          url: `${siteOrigin}/about/meet-the-team`
        }
      ],
      employee: teamProfiles.map(teamPersonSchema),
      foundingLocation: {
        "@type": "Place",
        name: "Salado, Texas"
      },
      contactPoint: [
        {
          "@type": "ContactPoint",
          telephone: `+1${brand.phone.replace(/\D/g, "")}`,
          email: brand.email,
          contactType: "customer service",
          areaServed: "US"
        }
      ]
    },
    {
      "@type": "LocalBusiness",
      "@id": `${siteOrigin}/#local-business`,
      ...localBusinessDetails,
      email: brand.email,
      description: "Red Ranch Dogs is a family-run puppy program in Salado, Texas raising Goldendoodles, Cavapoos, and Bernedoodles.",
      image: socialImage,
      slogan: brand.tagline,
      sameAs: socialProfiles,
      hasMap: brand.googleReviews,
      address: {
        ...localBusinessDetails.address,
        addressCountry: "US"
      },
      knowsAbout: ["Goldendoodles", "Cavapoos", "Bernedoodles", "Poodle genetics", "Doodle generations", "Doodle puppy waitlists", "Doodle coat traits"],
      contactPoint: [
        {
          "@type": "ContactPoint",
          telephone: `+1${brand.phone.replace(/\D/g, "")}`,
          email: brand.email,
          contactType: "customer service",
          availableLanguage: "English"
        }
      ],
      parentOrganization: {
        "@id": `${siteOrigin}/#organization`
      }
    },
    {
      "@type": "WebSite",
      "@id": `${siteOrigin}/#website`,
      name: "Red Ranch Dogs",
      url: `${siteOrigin}/`,
      publisher: {
        "@id": `${siteOrigin}/#organization`
      },
      potentialAction: {
        "@type": "SearchAction",
        target: `${siteOrigin}/puppies/available?query={search_term_string}`,
        "query-input": "required name=search_term_string"
      }
    },
    {
      "@type": "WebPage",
      "@id": `${canonical}#webpage`,
      url: canonical,
      name: meta.title,
      description: meta.description,
      inLanguage: "en-US",
      isPartOf: {
        "@id": `${siteOrigin}/#website`
      },
      author: {
        "@id": `${siteOrigin}/#organization`
      },
      publisher: {
        "@id": `${siteOrigin}/#organization`
      },
      primaryImageOfPage: {
        "@type": "ImageObject",
        url: socialImage
      },
      about: {
        "@id": `${siteOrigin}/#organization`
      }
    },
    breadcrumbDataFor(path),
    faqSchemaForPath(path),
    itemListSchemaForPath(path),
    pageSpecificSchemaForPath(path)
  ].filter(Boolean);

  return {
    "@context": "https://schema.org",
    "@graph": graph
  };
}

function applySeo(path) {
  const canonical = `${siteOrigin}${path === "/" ? "/" : path}`;
  const routeMeta = seoFor(path);
  const prerenderedDescription = prerenderedJsonLd?.canonical === canonical ? prerenderedJsonLd.description : null;
  const meta = {
    title: routeMeta.title,
    description: containsPriceText(routeMeta.description)
      ? prerenderedDescription || staticSeo["/"].description
      : routeMeta.description
  };
  const socialImage = socialImageFor(path);
  const socialImageAlt = socialImageAltFor(path, meta);
  const robots = isKnownPublicPath(path) ? "index, follow" : "noindex, follow";
  document.title = meta.title;
  upsertMeta('meta[name="description"]', "meta", { name: "description", content: meta.description });
  upsertMeta('meta[name="author"]', "meta", { name: "author", content: "Red Ranch Dogs" });
  upsertMeta('meta[name="creator"]', "meta", { name: "creator", content: "Red Ranch Dogs" });
  upsertMeta('meta[name="robots"]', "meta", { name: "robots", content: robots });
  upsertMeta('meta[name="geo.region"]', "meta", { name: "geo.region", content: localGeo.region });
  upsertMeta('meta[name="geo.placename"]', "meta", { name: "geo.placename", content: localGeo.placeName });
  upsertMeta('link[rel="canonical"]', "link", { rel: "canonical", href: canonical });
  upsertMeta('meta[property="og:title"]', "meta", { property: "og:title", content: meta.title });
  upsertMeta('meta[property="og:description"]', "meta", { property: "og:description", content: meta.description });
  upsertMeta('meta[property="og:url"]', "meta", { property: "og:url", content: canonical });
  upsertMeta('meta[property="og:type"]', "meta", { property: "og:type", content: articleForPath(path) ? "article" : "website" });
  upsertMeta('meta[property="og:site_name"]', "meta", { property: "og:site_name", content: "Red Ranch Dogs" });
  upsertMeta('meta[property="og:locale"]', "meta", { property: "og:locale", content: "en_US" });
  upsertMeta('meta[property="og:image"]', "meta", { property: "og:image", content: socialImage });
  upsertMeta('meta[property="og:image:secure_url"]', "meta", { property: "og:image:secure_url", content: socialImage });
  upsertMeta('meta[property="og:image:alt"]', "meta", { property: "og:image:alt", content: socialImageAlt });
  upsertMeta('meta[name="twitter:card"]', "meta", { name: "twitter:card", content: "summary_large_image" });
  upsertMeta('meta[name="twitter:title"]', "meta", { name: "twitter:title", content: meta.title });
  upsertMeta('meta[name="twitter:description"]', "meta", { name: "twitter:description", content: meta.description });
  upsertMeta('meta[name="twitter:image"]', "meta", { name: "twitter:image", content: socialImage });
  upsertMeta('meta[name="twitter:image:alt"]', "meta", { name: "twitter:image:alt", content: socialImageAlt });
  applyJsonLd(path, canonical, meta, socialImage);
}

const primaryNav = [
  { label: "Home", href: "/" },
  {
    label: "Puppies",
    href: "/puppies",
    links: [
      { label: "Available Puppies", href: "/puppies/available" },
      { label: "Current Litters", href: "/puppies/current-litters" },
      { label: "Upcoming Litters", href: "/puppies/upcoming-litters" },
      { label: "Previous Litters", href: "/puppies/previous-litters" },
      { label: "Goldendoodle Puppies", href: "/puppies/goldendoodle-puppies" },
      { label: "Cavapoo Puppies", href: "/puppies/cavapoo-puppies" },
      { label: "Bernedoodle Puppies", href: "/puppies/bernedoodle-puppies" }
    ]
  },
  {
    label: "Parents",
    href: "/parents",
    links: [
      { label: "Mamas", href: "/parents/mamas" },
      { label: "Studs", href: "/parents/studs" },
      { label: "Goldendoodle Parents", href: "/parents/goldendoodle-parents" },
      { label: "Cavapoo Parents", href: "/parents/cavapoo-parents" },
      { label: "Bernedoodle Parents", href: "/parents/bernedoodle-parents" }
    ]
  },
  {
    label: "Getting Your Puppy",
    href: "/process",
    links: navGroups.find((group) => group.label === "Getting Your Puppy").links
  },
  {
    label: "Resources",
    href: "/puppy-guide",
    links: [
      { label: "Puppy Guide / Blog", href: "/puppy-guide" },
      { label: "Guardian Family Program", href: "/guardian-program" },
      { label: "Guardian Application", href: "/guardian-program/application" },
      { label: "Frequently Asked Questions", href: "/process/faq" },
      { label: "Coat Traits", href: "/puppies/coat-traits" },
      { label: "Doodle Generations", href: "/puppies/doodle-generations" },
      { label: "Contact Us", href: "/contact" }
    ]
  },
  {
    label: "Stud Services",
    href: "/stud-services",
    links: [
      { label: "Our Studs", href: "/stud-services/our-studs" },
      { label: "Reproductive Services", href: "/stud-services/reproductive-services" },
      { label: "Reproductive Education", href: "/stud-services/reproductive-education" }
    ]
  },
  {
    label: "About",
    href: "/about",
    links: [
      { label: "Our Family", href: "/about/our-family" },
      { label: "Meet the Team", href: "/about/meet-the-team" },
      { label: "Reviews", href: "/about/reviews" },
      { label: "Contact", href: "/contact" }
    ]
  },
  { label: "Apply for a Puppy", href: "/apply", cta: true }
];

const mobilePrimaryNav = primaryNav.filter((item) => !item.cta);

function AccordionNav({ item, currentPath, onNavigate, index, openGroup, onToggle }) {
  const panelId = `mobile-nav-${item.label.toLowerCase().replace(/\W+/g, "-")}`;
  const expanded = openGroup === item.label;
  const panelRef = useRef(null);

  useEffect(() => {
    if (!expanded) return undefined;

    const frame = window.requestAnimationFrame(() => {
      const firstLink = panelRef.current?.querySelector("a");
      const firstLinkRect = firstLink?.getBoundingClientRect();
      const menuRect = panelRef.current?.closest(".premium-mobile-menu")?.getBoundingClientRect();
      const fold = Math.min(window.innerHeight, menuRect?.bottom ?? window.innerHeight) - 20;

      if (firstLinkRect && firstLinkRect.bottom > fold) {
        firstLink.scrollIntoView({
          block: "nearest",
          behavior: scrollBehaviorForPreference("smooth")
        });
      }
    });

    return () => window.cancelAnimationFrame(frame);
  }, [expanded]);

  if (!item.links) {
    return (
      <Link
        href={item.href}
        className={`mobile-menu-link ${currentPath === item.href ? "active" : ""}`}
        aria-current={currentPath === item.href ? "page" : undefined}
        onClick={onNavigate}
        style={{ "--item-index": index }}
      >
        {item.label}
      </Link>
    );
  }

  return (
    <div className="mobile-menu-group" style={{ "--item-index": index }}>
      <button
        type="button"
        className="mobile-menu-trigger"
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={() => onToggle(item.label)}
      >
        {item.label}
        <ChevronDown size={18} />
      </button>
      <div className="mobile-submenu" id={panelId} data-open={expanded} ref={panelRef} aria-hidden={!expanded} inert={expanded ? undefined : ""}>
        {item.links.map((link) => (
          <Link
            href={link.href}
            className={currentPath === link.href ? "active" : undefined}
            aria-current={currentPath === link.href ? "page" : undefined}
            key={`${item.label}-${link.label}-${link.href}`}
            onClick={onNavigate}
          >
            {link.label}
          </Link>
        ))}
      </div>
    </div>
  );
}

function Header({ open, setOpen }) {
  const [openGroup, setOpenGroup] = useState(null);
  const [scrolled, setScrolled] = useState(false);
  const menuButtonRef = useRef(null);
  const mobileMenuRef = useRef(null);
  const wasOpenRef = useRef(false);
  const currentPath = pathNow();

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 18);
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.body.classList.toggle("menu-locked", open);
    return () => document.body.classList.remove("menu-locked");
  }, [open]);

  useEffect(() => {
    if (!open) {
      setOpenGroup(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;

    const focusTarget = mobileMenuRef.current?.querySelector("a[href], button:not([disabled])");
    const focusFrame = window.requestAnimationFrame(() => focusTarget?.focus());

    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
      const controls = [menuButtonRef.current, ...mobileMenuRef.current.querySelectorAll("a[href], button:not([disabled])")]
        .filter((element) => element && !element.closest("[inert]") && element.getClientRects().length);
      containTabFocus(event, controls);
    };

    const onResize = () => { if (window.innerWidth >= 1024) setOpen(false); };
    const onNavigate = () => setOpen(false);
    window.addEventListener("resize", onResize);
    window.addEventListener("popstate", onNavigate);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("popstate", onNavigate);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, setOpen]);

  useEffect(() => {
    if (!open && wasOpenRef.current) {
      menuButtonRef.current?.focus();
    }
    wasOpenRef.current = open;
  }, [open]);

  const closeMenu = () => setOpen(false);
  const toggleMenuGroup = (label) => {
    setOpenGroup((value) => (value === label ? null : label));
  };
  const isActive = (item) => currentPath === item.href || (item.href !== "/" && currentPath.startsWith(`${item.href}/`)) || item.links?.some((link) => currentPath === link.href);

  return (
    <header className={`premium-header ${scrolled ? "scrolled" : ""}`}>
      <button
        ref={menuButtonRef}
        className={`premium-menu-button ${open ? "open" : ""}`}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-controls="mobile-primary-menu"
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
      >
        <span />
        <span />
      </button>
      <Link href="/" className="premium-logo-link" onClick={closeMenu}>
        <img src={brand.logo} alt="Red Ranch Dogs" />
      </Link>
      <nav className="premium-desktop-nav" aria-label="Primary navigation">
        {primaryNav.map((item) => (
          <div className={`premium-nav-item ${item.links ? "has-menu" : ""} ${item.cta ? "nav-cta" : ""}`} key={item.href}>
            <Link
              href={item.href}
              className={isActive(item) ? "active" : undefined}
              aria-current={currentPath === item.href ? "page" : undefined}
            >
              {item.label}
            </Link>
            {item.links && (
              <div className="premium-desktop-menu">
                {item.links.map((link) => (
                  <Link href={link.href} aria-current={currentPath === link.href ? "page" : undefined} key={link.href}>
                    {link.label}
                  </Link>
                ))}
              </div>
            )}
          </div>
        ))}
      </nav>
      <a className="premium-icon-link" href={brand.instagram} aria-label="Instagram" target="_blank" rel="noreferrer">
        <Instagram size={18} />
      </a>
      <div
        id="mobile-primary-menu"
        ref={mobileMenuRef}
        className={`premium-mobile-menu ${open ? "open" : ""}`}
        aria-hidden={!open}
        inert={open ? undefined : ""}
      >
        <nav aria-label="Mobile navigation">
          {mobilePrimaryNav.map((item, index) => (
            <AccordionNav
              item={item}
              currentPath={currentPath}
              key={item.label}
              index={index}
              onNavigate={closeMenu}
              openGroup={openGroup}
              onToggle={toggleMenuGroup}
            />
          ))}
        </nav>
        <div className="mobile-menu-ctas">
          <Link href="/apply" className="button primary" aria-current={currentPath === "/apply" ? "page" : undefined} onClick={closeMenu}>Apply for a Puppy</Link>
          <Link href="/puppies/available" className="button secondary" onClick={closeMenu}>Available Puppies</Link>
          <a href={brand.sms} className="button text-button" onClick={closeMenu}>Text Us Now</a>
        </div>
      </div>
    </header>
  );
}

function Layout({ children }) {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <Header open={menuOpen} setOpen={setMenuOpen} />
      <main className="site-main" id="main-content" tabIndex="-1" inert={menuOpen ? "" : undefined}>{children}</main>
      <Footer />
    </>
  );
}

function PageHero({ eyebrow, title, copy, note, image = null, imageAlt, actions, children, className = "" }) {
  return (
    <section className={`page-hero ${image ? "with-image" : "text-only"} ${className}`.trim()}>
      <div className="hero-copy">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {copy && <p className="lead">{copy}</p>}
        {children}
        {note && <p className="lead">{note}</p>}
        {actions && <div className="actions">{actions}</div>}
      </div>
      {image && (
        <div className="hero-image" style={image === mabelPortrait ? mabelBackdrop : undefined}>
          <img src={image} alt={imageAlt || `${title} - Red Ranch Dogs`} style={portraitStyleFor(image)} />
        </div>
      )}
    </section>
  );
}

function FadeInSection({ as: Element = "section", className = "", children, ...props }) {
  const [visible, setVisible] = useState(false);
  const [node, setNode] = useState(null);

  useEffect(() => {
    if (!node) return undefined;
    const fallback = window.setTimeout(() => setVisible(true), 900);
    const observer = new window.IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          window.clearTimeout(fallback);
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -12% 0px" }
    );
    observer.observe(node);
    return () => {
      window.clearTimeout(fallback);
      observer.disconnect();
    };
  }, [node]);

  return (
    <Element ref={setNode} className={`${className} reveal-section ${visible ? "visible" : ""}`} {...props}>
      {children}
    </Element>
  );
}

function ImagePlaceholder({ label, tall = false }) {
  return (
    <div className={`image-placeholder ${tall ? "tall" : ""}`} role="img" aria-label={label}>
      <span>{label}</span>
    </div>
  );
}

const homeHeroImage = {
  src: "/images/home/red-ranch-dogs-goldendoodle-puppy-hero-1365.jpeg",
  mobileSrc: "/images/home/red-ranch-dogs-goldendoodle-puppy-hero-900.jpeg",
  alt: "Goldendoodle puppy from Red Ranch Dogs in Salado, Texas"
};

const aboutStoryImage = "/images/about/red-ranch-dogs-our-story-family.jpg";
const contactPuppyImage = "/images/puppies/honey-bram-2026/bumble-micro-goldendoodle-puppy-honey-bram-week-6-red-ranch-dogs.jpg";
const guardianApplicationImage = "/images/guardian/red-ranch-dogs-guardian-application-family.jpg";
const reviewHeroStats = [
  { value: "100+", label: "Google reviews" },
  { value: "Family", label: "communication focused" },
  { value: "Texas", label: "raised in Salado" }
];

const reviewThemes = [
  {
    title: "Clear communication",
    copy: "Families know what is happening, what comes next, and how to prepare before go-home.",
    icon: MessageCircle
  },
  {
    title: "Thoughtful puppy matches",
    copy: "We help families think through breed fit, timing, temperament, and the puppy that fits their home.",
    icon: Heart
  },
  {
    title: "Confidence at go-home",
    copy: "Puppies are raised with hands-on care, early routines, and support that continues after pickup.",
    icon: ShieldCheck
  }
];

const homeReviewProofStats = [
  ["100+", "Google reviews"],
  ["5.0", "Google rating"],
  ["Salado", "Texas raised"],
  ["Ongoing", "puppy family support"]
];

const socialProofItems = [
  ["100+ Google reviews", Star],
  ["Nearly 10,000 Instagram followers", Instagram],
  ["Health-tested parent dogs", PawPrint],
  ["Texas-based, family-owned program", HomeIcon]
];

function homepageLitterBrowseAction() {
  const fixture = import.meta.env.DEV ? new window.URLSearchParams(window.location.search).get("fixture") : "";
  const hasCurrent = fixture === "home-current-only" || fixture === "home-both"
    ? true : fixture === "home-upcoming-only" ? false : currentLitterProfiles.length > 0;
  const hasUpcoming = fixture === "home-upcoming-only" || fixture === "home-both"
    ? true : fixture === "home-current-only" ? false : plannedLitterProfiles.length > 0;

  return {
    href: hasCurrent ? "/puppies/current-litters" : "/puppies/upcoming-litters",
    label: hasCurrent ? "Current Litters" : "Upcoming Litters",
    title: hasCurrent ? "Explore our current litters" : "Explore our upcoming litters",
    copy: hasCurrent ? "" : "Explore planned pairings and expected timing, or join the waitlist.",
    showUpcoming: hasCurrent && hasUpcoming
  };
}

function HomeHero({ browseAction }) {
  return (
    <section className="premium-hero" id="home-hero">
      <div className="premium-hero-copy">
        <p className="premium-kicker">Country-raised doodles</p>
        <h1>
          <span className="hero-title-line">Goldendoodle, Cavapoo</span>
          <span className="hero-title-line">&amp; Bernedoodle Puppies</span>
        </h1>
        <p>Lovingly raised in Central Texas.</p>
        <div className="actions hero-actions">
          <Link href="/puppies/available" className="button primary">
            See available puppies
          </Link>
          <Link href={browseAction.href} className="button secondary">
            {browseAction.label}
          </Link>
        </div>
        {browseAction.showUpcoming && <Link href="/puppies/upcoming-litters" className="home-upcoming-link">Upcoming Litters <ArrowRight size={15} aria-hidden="true" /></Link>}
      </div>
      <div className="hero-image-frame">
        <picture>
          <source srcSet={homeHeroImage.mobileSrc} media="(max-width: 760px)" />
          <img
            src={homeHeroImage.src}
            alt={homeHeroImage.alt}
            width="1365"
            height="2048"
            decoding="async"
          />
        </picture>
        <div className="home-holiday-greeting">
          <span className="home-holiday-first">Happy{" "}
            <Sparkles aria-hidden="true" className="home-holiday-sparkles" />
            <PawPrint aria-hidden="true" className="home-holiday-paw" />
          </span>
          <span>Holidays</span>
        </div>
      </div>
    </section>
  );
}

function SocialProofStrip({
  heading = "Loved by families nationwide",
  items = socialProofItems,
  className = ""
}) {
  return (
    <section className={`social-proof-strip ${className}`.trim()} aria-labelledby="social-proof-heading">
      <div className="social-proof-inner">
        <h2 id="social-proof-heading" className="social-proof-heading">
          <span>{heading}</span>
        </h2>
        <div className="social-proof-grid">
          {items.map(([label, Icon]) => (
            <TrustItem label={label} Icon={Icon} key={label} className="social-proof-card" />
          ))}
        </div>
      </div>
    </section>
  );
}

function PageSection({ children, className = "", variant = "default", reveal = true, ...props }) {
  const sectionClass = `page-section ${variant !== "default" ? `page-section-${variant}` : ""} ${className}`.trim();

  if (reveal) {
    return (
      <FadeInSection className={sectionClass} {...props}>
        {children}
      </FadeInSection>
    );
  }

  return <section className={sectionClass} {...props}>{children}</section>;
}

function ContentContainer({ children, className = "", size = "standard" }) {
  return (
    <div className={`content-container content-container-${size} ${className}`.trim()}>
      {children}
    </div>
  );
}

function SectionHeader({ eyebrow, title, copy, align = "left" }) {
  return (
    <div className={`section-header section-header-${align}`}>
      {eyebrow && <p className="premium-kicker">{eyebrow}</p>}
      <h2>{title}</h2>
      {copy && <p>{copy}</p>}
    </div>
  );
}

function CardGrid({ children, className = "", columns = 3 }) {
  return (
    <div className={`card-grid card-grid-${columns} ${className}`.trim()}>
      {children}
    </div>
  );
}

function CTAButton({ href, children, variant = "primary", className = "", ...props }) {
  const buttonClass = `button ${variant} ${className}`.trim();

  if (href?.startsWith("http") || href?.startsWith("sms:") || href?.startsWith("mailto:")) {
    return (
      <a href={href} className={buttonClass} {...props}>
        {children}
      </a>
    );
  }

  return (
    <Link href={href} className={buttonClass} {...props}>
      {children}
    </Link>
  );
}

function TrustItem({ label, Icon, className = "" }) {
  return (
    <article className={`trust-item ${className}`.trim()}>
      <Icon size={22} strokeWidth={1.8} aria-hidden="true" />
      <p>{label}</p>
    </article>
  );
}

function ImageCard({
  title,
  copy,
  image,
  imageLabel,
  imagePosition,
  href,
  ctaLabel = "Learn More",
  className = "",
  variant = "standard"
}) {
  const content = (
    <>
      {image ? (
        <img
          className="image-card-media"
          src={image}
          alt={imageLabel || title}
          loading="lazy"
          style={imagePosition ? { objectPosition: imagePosition } : undefined}
        />
      ) : (
        <ImagePlaceholder label={imageLabel || `${title} photo`} />
      )}
      <div className="image-card-body">
        <h3>{title}</h3>
        <p>{copy}</p>
        {href && (
          <span>
            {ctaLabel} <ArrowRight size={16} />
          </span>
        )}
      </div>
    </>
  );

  const cardClass = `image-card image-card-${variant} ${className}`.trim();

  if (href) {
    return (
      <Link href={href} className={cardClass}>
        {content}
      </Link>
    );
  }

  return <article className={cardClass}>{content}</article>;
}

const breedPlaceholders = {
  Goldendoodles: "Goldendoodle photo",
  Cavapoos: "Cavapoo photo",
  Bernedoodles: "Bernedoodle photo"
};

function SectionIntro({ eyebrow, title, copy }) {
  return (
    <div className="premium-section-intro">
      <p className="premium-kicker">{eyebrow}</p>
      <h2>{title}</h2>
      {copy && <p>{copy}</p>}
    </div>
  );
}

function BreedCard({ breed }) {
  return (
    <ImageCard
      title={breed.name}
      copy={breed.copy}
      image={breed.image}
      imageLabel={breed.imageAlt || breedPlaceholders[breed.name] || `${breed.name} photo`}
      imagePosition={breed.imagePosition}
      href={breed.route || "/puppies/available"}
      ctaLabel={`Explore ${breed.name}`}
      variant="compact"
    />
  );
}

function HomeDoodles({ browseAction }) {

  return (
    <PageSection id="our-doodles" className="home-doodles-section" variant="compact">
      <ContentContainer>
        <SectionHeader
          eyebrow="Our Doodles"
          title="Find the right fit for your family"
        />
        <CardGrid className="breed-card-grid" columns={3}>
          {homepageBreeds.map((breed) => <BreedCard breed={breed} key={breed.name} />)}
        </CardGrid>
        <div className="section-cta-row">
          <CTAButton href={browseAction.href} variant="primary">
            {browseAction.label}
          </CTAButton>
          <CTAButton href="/apply" variant="secondary">Apply for a Puppy</CTAButton>
        </div>
      </ContentContainer>
    </PageSection>
  );
}

function HomeReadySoonStrip({ readyPuppies, browseAction }) {
  const currentMamas = browseAction.href === "/puppies/current-litters"
    ? currentLitterProfiles.flatMap((litter) => {
      const mama = publicParentProfiles.find((parent) => parent.slug === litter.mamaSlug);
      const breed = plannedLitterBreedGroups.find((group) => group.slug === litter.breedSlug);
      return mama?.mainPhoto ? [{ litter, mama, breedLabel: breed?.eyebrow || litter.breed }] : [];
    }).filter(({ mama }, index, items) => items.findIndex((item) => item.mama.slug === mama.slug) === index)
    : [];

  if (!readyPuppies.length) {
    return (
      <CTASection
        title={browseAction.title}
        copy={import.meta.env.CRM_SNAPSHOT && needsReview() ? reviewMessage : browseAction.copy}
        primaryHref={browseAction.href}
        primaryLabel={browseAction.label}
        secondaryHref="/apply"
        secondaryLabel="Apply for a Puppy"
        additionalHref={browseAction.showUpcoming ? "/puppies/upcoming-litters" : ""}
        additionalLabel="Upcoming Litters"
        className="home-litter-options"
      >
        {currentMamas.length > 0 && (
          <div className="home-mama-preview" aria-label="Mamas with current litters">
            {currentMamas.map(({ litter, mama, breedLabel }) => (
              <Link href={`/litters/${litter.slug}`} className="home-mama-link" key={mama.slug}>
                <img src={mama.mainPhoto} alt={mama.name} width="130" height="110" loading="lazy" decoding="async" />
                <span className="home-mama-name">{mama.name}</span>
                <span className="home-mama-breed">{breedLabel}</span>
              </Link>
            ))}
          </div>
        )}
      </CTASection>
    );
  }

  return (
    <FadeInSection className="home-ready-strip-section">
      <ContentContainer>
        <div className="home-ready-strip-header">
          <p className="premium-kicker">Meet the puppies</p>
          <h2>Available puppies</h2>
        </div>
        <div className="home-ready-puppy-row" role="region" aria-label="Available puppies" tabIndex={0}>
          {readyPuppies.map((puppy) => {
            const photo = puppy.mainPhoto || puppy.image;
            const gender = puppy.gender || puppy.sex || "Gender to be announced";
            const breedLabel = puppy.slug === "bram" ? "Micro Chocolate Bernedoodle" : puppy.breed;
            const litterName = litterProfileBySlug.get(puppy.litterSlug)?.name;

            return (
              <article className="home-ready-puppy-card" key={puppy.slug || puppy.name}>
                <Link href={puppy.slug ? `/puppies/${puppy.slug}` : "/puppies/available"} className="home-ready-puppy-photo">
                  <PuppyStatusBar status={puppy.status} />
                  {photo ? (
                    <img src={photo} alt={`${puppy.name} - ${puppy.breed}`} loading="lazy" decoding="async" />
                  ) : (
                    <ImagePlaceholder label={`${puppy.name} photo`} />
                  )}
                </Link>
                <div className="home-ready-puppy-body">
                  <h3>{puppy.name}</h3>
                  {puppy.price && <p className="home-ready-puppy-price">{puppy.price}</p>}
                  <p className="home-ready-puppy-meta">{breedLabel}</p>
                  <p>{[litterName, puppy.estimatedAdultWeight || puppy.size, gender].filter(Boolean).join(" • ")}</p>
                  <Link
                    href={puppyApplyHref(puppy)}
                    className="button small"
                    onClick={() => {
                      trackSiteEvent("cta_reserve_click", {
                        source: "home_ready_strip",
                        puppy: puppy.slug || puppy.name,
                        from: "/"
                      });
                    }}
                  >
                    {`Apply for ${puppy.name}`}
                  </Link>
                  {puppyVideoUrl(puppy) && <a href={puppyVideoUrl(puppy)} className="button small secondary puppy-video-link" target="_blank" rel="noreferrer">Watch video</a>}
                </div>
              </article>
            );
          })}
        </div>
      </ContentContainer>
    </FadeInSection>
  );
}

function TrustCard({ title, copy, Icon }) {
  return (
    <article className="premium-trust-card">
      <span className="premium-trust-icon">
        <Icon size={22} />
      </span>
      <h3>{title}</h3>
      <p>{copy}</p>
    </article>
  );
}

function WhyRedRanch() {
  const items = [
    ["Health-Tested Parents", "Pairings are planned around health, temperament, structure, and the traits families care about most.", ShieldCheck],
    ["Hands-On Puppy Raising", "Puppies are raised with daily handling, early socialization, and age-appropriate exposure inside a family-run program.", Heart],
    ["Clear Family Support", "We help families understand timing, puppy fit, go-home preparation, and the transition after pickup.", MessageCircle]
  ];

  return (
    <FadeInSection id="why-red-ranch" className="premium-section trust-section">
      <SectionIntro
        eyebrow="Why Red Ranch Dogs"
        title="Raised with intention, matched with care."
      />
      <div className="premium-card-grid trust-grid">
        {items.map(([title, copy, Icon]) => <TrustCard title={title} copy={copy} Icon={Icon} key={title} />)}
      </div>
    </FadeInSection>
  );
}

function WaitlistSteps() {
  const steps = [
    ["01", "Apply or Ask", "Start with an application, or reach out if you see an available puppy you love."],
    ["02", "Join the Right Waitlist", "A $500 non-refundable deposit reserves your spot on a breed-specific waitlist and applies toward your puppy."],
    ["03", "Pick or Pass", "When a litter is born, families are contacted in deposit order. Choose a puppy or pass and keep your spot."],
    ["04", "Choose Your Puppy", "Puppy picks are guided with photos, videos, personality notes, and video chats so you can feel confident."]
  ];

  return (
    <FadeInSection className="premium-section waitlist-section">
      <SectionIntro
        eyebrow="See How It Works"
        title="A simple, fair waitlist process."
      />
      <div className="waitlist-steps">
        {steps.map(([number, title, copy]) => (
          <article key={title}>
            <span>{number}</span>
            <h3>{title}</h3>
            <p>{copy}</p>
          </article>
        ))}
      </div>
      <div className="waitlist-actions actions">
        <Link href="/apply" className="button primary">Apply for a Puppy</Link>
        <Link href="/process/application-and-waitlist" className="button secondary">View Full Process</Link>
      </div>
    </FadeInSection>
  );
}

function HomeTestimonials() {
  return (
    <FadeInSection className="premium-section testimonials-section">
      <div className="testimonial-feature">
        <div className="testimonial-content">
          <SectionIntro
            eyebrow="Google Reviews"
            title="Kind words from puppy families."
          />
          <div className="testimonial-card-list">
            {reviews.slice(0, 3).map((review) => (
              <article className="premium-testimonial-card" key={review.name}>
                <div className="testimonial-stars" aria-label="Five-star Google review">
                  {[1, 2, 3, 4, 5].map((star) => <Star size={14} fill="currentColor" key={star} />)}
                </div>
                <p>&quot;{review.quote}&quot;</p>
                <div className="testimonial-source">
                  <strong>{review.name}</strong>
                  <span>Google Review</span>
                </div>
              </article>
            ))}
          </div>
          <div className="testimonial-proof-panel" aria-label="Red Ranch Dogs review highlights">
            <div className="testimonial-proof-stats">
              {homeReviewProofStats.map(([value, label]) => (
                <div key={label}>
                  <strong>{value}</strong>
                  <span>{label}</span>
                </div>
              ))}
            </div>
            <div className="testimonial-proof-themes">
              {reviewThemes.map(({ title, copy, icon: Icon }) => (
                <article key={title}>
                  <Icon size={18} aria-hidden="true" />
                  <div>
                    <h3>{title}</h3>
                    <p>{copy}</p>
                  </div>
                </article>
              ))}
            </div>
            <div className="testimonial-proof-actions">
              <a className="button secondary testimonial-review-link" href={brand.googleReviews} target="_blank" rel="noreferrer">
                Read Our Google Reviews
              </a>
              <Link className="button primary" href="/about/reviews">
                Family Stories
              </Link>
            </div>
          </div>
        </div>
      </div>
    </FadeInSection>
  );
}

function FinalCta() {
  return (
    <FadeInSection className="premium-section final-cta-section">
      <div className="final-cta-panel">
        <img
          className="final-cta-image"
          src="/images/home/red-ranch-dogs-home-lifestyle-puppies.jpg"
          alt="Red Ranch Dogs puppies being held"
          loading="eager"
          decoding="async"
        />
        <div>
          <p className="premium-kicker">Ready when you are</p>
          <h2>Let&apos;s help you find the right puppy.</h2>
          <p>Ready to apply or still choosing? We&apos;ll help with breed fit, timing, and availability.</p>
          <div className="actions">
            <Link href="/apply" className="button primary">Apply for a Puppy</Link>
            <a href={brand.sms} className="button secondary">Text Us Now</a>
          </div>
        </div>
      </div>
    </FadeInSection>
  );
}

function StickyMobileCtaLink({ href, className, children }) {
  if (href?.startsWith("/")) {
    return <Link href={href} className={className}>{children}</Link>;
  }

  return <a href={href} className={className}>{children}</a>;
}

function useMobileBarVisibility(applyOnly) {
  const [visible, setVisible] = useState(false);
  const barRef = useRef(null);

  useEffect(() => {
    const updateVisibility = () => {
      const bar = barRef.current;
      if (!bar?.offsetHeight) return setVisible(false);
      const hero = applyOnly && document.querySelector(".page-hero");
      const pastIntro = hero ? hero.getBoundingClientRect().bottom < 8 : window.scrollY > (applyOnly ? 320 : 420);
      const footer = document.querySelector(".premium-footer");
      const nearFooter = footer && footer.getBoundingClientRect().top < window.innerHeight + (applyOnly ? -4 : 80);
      const jumps = document.querySelector(".available-litter-jumps");
      const inlineApplyVisible = jumps && jumps.getBoundingClientRect().bottom > (document.querySelector(".premium-header")?.getBoundingClientRect().bottom ?? 0);
      if (!pastIntro || nearFooter || inlineApplyVisible) {
        setVisible(false);
        return;
      }

      // Measure the resting position, including the phone's safe area, even while hidden.
      const zoneTop = window.innerHeight - bar.offsetHeight - parseFloat(window.getComputedStyle(bar).bottom) - 8;
      const controls = document.querySelectorAll(
        "form, .image-gallery, .litter-gallery-section, .puppy-weekly-photo-section, .video-facade, .litter-puppy-actions, .puppy-profile-actions, .home-ready-puppy-body .button, .cookie-banner, [data-cookie-consent], .consent-banner"
      );
      const blocked = Array.from(controls).some((node) => {
        if (footer?.contains(node)) return false;
        const rect = node.getBoundingClientRect();
        return rect.right > 0 && rect.left < window.innerWidth && rect.bottom > zoneTop && rect.top < window.innerHeight;
      });
      setVisible(!blocked);
    };

    updateVisibility();
    window.addEventListener("scroll", updateVisibility, { passive: true });
    window.addEventListener("resize", updateVisibility);
    window.addEventListener("pageshow", updateVisibility);
    return () => {
      window.removeEventListener("scroll", updateVisibility);
      window.removeEventListener("resize", updateVisibility);
      window.removeEventListener("pageshow", updateVisibility);
    };
  }, [applyOnly]);

  return { barRef, visible };
}

function StickyMobileCta({
  primaryHref,
  primaryLabel,
  secondaryHref = brand.sms,
  secondaryLabel = "Text Us"
}) {
  const { barRef, visible } = useMobileBarVisibility(false);
  return (
    <div ref={barRef} className={`sticky-mobile-cta ${visible ? "visible" : ""}`} inert={visible ? undefined : ""}>
      <StickyMobileCtaLink href={primaryHref} className="button primary">{primaryLabel}</StickyMobileCtaLink>
      <StickyMobileCtaLink href={secondaryHref} className="button secondary">{secondaryLabel}</StickyMobileCtaLink>
    </div>
  );
}

function StickyApplyBar({ href = "/apply", label = "Apply" }) {
  const { barRef, visible } = useMobileBarVisibility(true);
  return (
    <div ref={barRef} className={`sticky-mobile-cta ${visible ? "visible" : ""}`} inert={visible ? undefined : ""}>
      <Link href={href} className="button primary">{label}</Link>
    </div>
  );
}

function HomePage() {
  const readyPuppies = listedAvailablePuppies();
  const browseAction = homepageLitterBrowseAction();

  return (
    <Layout>
      <HomeHero browseAction={browseAction} />
      <SocialProofStrip className="hero-adjacent" />
      <HomeReadySoonStrip readyPuppies={readyPuppies} browseAction={browseAction} />
      <HomeDoodles browseAction={browseAction} />
      <WhyRedRanch />
      <WaitlistSteps />
      <HomeTestimonials />
      <FinalCta />
      <StickyMobileCta primaryHref="/puppies/available" primaryLabel="See available puppies" />
    </Layout>
  );
}

function youtubeEmbedFromUrl(value = "") {
  if (!value) return null;

  try {
    const url = new globalThis.URL(value);
    const host = url.hostname.replace(/^www\./, "");
    const list = url.searchParams.get("list");
    let videoId = url.searchParams.get("v") || "";

    if (host === "youtu.be") {
      videoId = url.pathname.replace(/^\//, "").split("/")[0];
    }

    if (!videoId && /^\/shorts\//.test(url.pathname)) {
      videoId = url.pathname.split("/")[2] || "";
    }

    if (!videoId && /^\/embed\//.test(url.pathname)) {
      videoId = url.pathname.split("/")[2] || "";
    }

    if (videoId) {
      return {
        src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?autoplay=1&rel=0`,
        thumbnail: `https://img.youtube.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`
      };
    }

    if (list) {
      return {
        src: `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(list)}&autoplay=1&rel=0`,
        thumbnail: ""
      };
    }
  } catch {
    return null;
  }

  return null;
}

function YouTubeFacade({ title, url, image }) {
  const [isPlaying, setIsPlaying] = useState(false);
  const embed = useMemo(() => youtubeEmbedFromUrl(url), [url]);

  if (!embed) return null;

  return (
    <div className="video-facade">
      {isPlaying ? (
        <iframe
          src={embed.src}
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
        />
      ) : (
        <button className="video-facade-button" type="button" onClick={() => setIsPlaying(true)}>
          {(image || embed.thumbnail) ? (
            <img src={image || embed.thumbnail} alt="" loading="lazy" />
          ) : (
            <ImagePlaceholder label="Video preview" />
          )}
          <span className="video-play-badge">Play Video</span>
        </button>
      )}
    </div>
  );
}

function ImageGallery({ images: gallery = [], label = "Gallery image", className = "" }) {
  const [activeIndex, setActiveIndex] = useState(null);
  const openerRef = useRef(null);
  const items = useMemo(
    () => gallery.map((image, index) => ({
      src: image,
      alt: `${label} ${index + 1}`,
      caption: `${label} ${index + 1}`
    })),
    [gallery, label]
  );

  const closeLightbox = ({ restoreFocus = true } = {}) => {
    setActiveIndex(null);
    if (restoreFocus) window.requestAnimationFrame(() => {
      if (!hasActiveGallery()) openerRef.current?.focus();
    });
  };

  if (!gallery.length) {
    return <ImagePlaceholder label={label} tall />;
  }

  return (
    <>
      <div className={`image-gallery ${className}`.trim()}>
        {items.map((image, index) => (
          <button
            className="gallery-photo-button"
            type="button"
            key={`${image.src}-${index}`}
            onClick={(event) => {
              openerRef.current = event.currentTarget;
              setActiveIndex(index);
            }}
          >
            <img src={image.src} alt={image.alt} loading="lazy" style={portraitStyleFor(image.src)} />
          </button>
        ))}
      </div>
      {activeIndex !== null && (
        <GalleryViewer
          items={items}
          activeIndex={activeIndex}
          onClose={closeLightbox}
          onIndexChange={setActiveIndex}
          title={label}
        />
      )}
    </>
  );
}

function puppyNameForGalleryImage(image = "", puppies = []) {
  const fileName = image.split("/").pop()?.toLowerCase() || "";

  const matchedPuppy = puppies.find((puppy) => {
    const slug = puppy.slug?.toLowerCase();

    if (!slug) return false;
    if (puppy.mainPhoto === image || puppy.image === image) return true;
    if (puppy.photos?.includes(image)) return true;
    if (puppy.weeklyPhotos?.some((update) => update.photos?.includes(image) || update.images?.includes(image))) return true;

    return fileName.startsWith(`${slug}-`) || fileName === `${slug}.jpg`;
  });

  return matchedPuppy?.name || "";
}

function LitterImageGallery({ images: gallery = [], puppies = [], photoNames, label = "Litter photo" }) {
  const [activeIndex, setActiveIndex] = useState(null);
  const openerRef = useRef(null);
  const items = useMemo(
    () => gallery.map((image, index) => {
      const puppyName = photoNames?.[index] || puppyNameForGalleryImage(image, puppies);
      return {
        src: image,
        alt: puppyName ? `${puppyName} - ${label}` : `${label} ${index + 1}`,
        caption: puppyName || `${label} ${index + 1}`,
        puppyName
      };
    }),
    [gallery, label, puppies, photoNames]
  );

  const closeLightbox = ({ restoreFocus = true } = {}) => {
    setActiveIndex(null);
    if (restoreFocus) window.requestAnimationFrame(() => {
      if (!hasActiveGallery()) openerRef.current?.focus();
    });
  };

  if (!gallery.length) {
    return <ImagePlaceholder label={label} tall />;
  }

  return (
    <>
      <div className="image-gallery litter-image-gallery">
        {items.map((image, index) => (
          <figure className="litter-gallery-photo" key={`${image.src}-${index}`}>
            <button
              className="gallery-photo-button"
              type="button"
              onClick={(event) => {
                openerRef.current = event.currentTarget;
                setActiveIndex(index);
              }}
            >
              <img src={image.src} alt={image.alt} loading="lazy" />
            </button>
            {image.puppyName && <figcaption>{image.puppyName}</figcaption>}
          </figure>
        ))}
      </div>
      {activeIndex !== null && (
        <GalleryViewer
          items={items}
          activeIndex={activeIndex}
          onClose={closeLightbox}
          onIndexChange={setActiveIndex}
          title={label}
        />
      )}
    </>
  );
}

function LitterGalleryStatus({ hasGallery, puppyCount }) {
  if (hasGallery) return null;

  return (
    <article className="note-panel litter-gallery-status">
      <Camera size={22} aria-hidden="true" />
      <div>
        <p className="eyebrow">Photos Coming Soon</p>
        <h2>Weekly photos will appear here after photo day.</h2>
        <p>
          {puppyCount
            ? "Puppy profiles are live now, and the photo gallery will fill in as newborn and weekly photos are added."
            : "This litter page is ready for puppy profiles and weekly photos as soon as they are ready to share."}
        </p>
      </div>
    </article>
  );
}

function puppyApplyHref(puppy) {
  return puppy?.slug ? `/apply?interest=${encodeURIComponent(puppy.slug)}` : "/apply";
}

function puppyVideoUrl(puppy = {}) {
  const value = [
    puppy.youtube_video_url,
    puppy.youtubeVideoUrl,
    puppy.videoUrl,
    puppy.youtube_short_url,
    puppy.youtubeShortUrl,
    puppy.youtube_playlist_url,
    puppy.youtubePlaylistUrl
  ].find(Boolean);

  if (!value) return "";

  try {
    const url = new globalThis.URL(value);
    const host = url.hostname.replace(/^www\./, "");
    return ["youtube.com", "youtube-nocookie.com", "youtu.be"].includes(host) ? url.href : "";
  } catch {
    return "";
  }
}

function puppyVideoLabel(puppy = {}) {
  return puppy.featured_video_label || puppy.featuredVideoLabel || "Watch Video";
}

function puppyProfileAction(puppy) {
  if (isReservedPuppy(puppy)) {
    return { primaryHref: "/process/pickup-and-delivery#photos-and-pickup", primaryLabel: "Photos and pickup help" };
  }
  if (isAvailablePuppy(puppy)) {
    return { primaryHref: puppyApplyHref(puppy), primaryLabel: `Apply for ${puppy.name}` };
  }
  return { primaryHref: "/apply", primaryLabel: "Join Waitlist" };
}

function PuppyCard({ puppy, variant = "default", photoLoading }) {
  const breed = puppy.breed || "Breed to be announced";
  const gender = puppy.gender || puppy.sex || "To be announced";
  const status = puppy.status || "Status to be announced";
  const isAvailable = isAvailablePuppy(puppy);
  const route = puppy.slug ? `/puppies/${puppy.slug}` : puppy.litterHref;
  const litterRoute = publicPuppyLitterHref(puppy, publicLitterProfiles, previousLitterDetails);
  const photo = puppy.mainPhoto || puppy.image;
  const litterName = puppy.litter || puppy.litterName || "Litter to be announced";
  const goHome = puppy.goHomeDate || puppy.goHome || "Go-home timing to be announced";
  const weight = puppy.estimatedAdultWeight || puppy.size || "Estimate to be announced";
  const birthDate = puppy.birthDate || puppy.born;
  const litterRecord = litterProfileBySlug.get(puppy.litterSlug);
  const hideLitterPrice = isPreviousLitter(litterRecord);
  const price = publicPuppyPrice(puppy, litterRecord);
  const isLitterVariant = variant === "litter";
  const isAvailableVariant = variant === "available";
  const isDetailVariant = variant === "detail";
  const puppyNote = hideLitterPrice
    ? textWithoutDollarAmounts(puppy.personalityNote || puppy.description || "")
    : (puppy.personalityNote || puppy.description || "");
  const availabilityNote = hideLitterPrice ? textWithoutDollarAmounts(puppy.availabilityNote) : puppy.availabilityNote;
  const isPlaceholderPuppyNote = /personality notes (will|are)/i.test(puppyNote);
  const showPuppyNote = puppyNote && !isPlaceholderPuppyNote && !isLitterVariant;
  const showAvailabilityNote = availabilityNote && !isLitterVariant && !isWaitlistMatchingPuppy(puppy);
  const videoHref = puppyVideoUrl(puppy);
  const videoLabel = puppyVideoLabel(puppy);
  if (isDetailVariant) {
    return <PuppyDetailCard
      puppy={puppy} breed={breed} gender={gender} status={status}
      photo={photo} litterName={litterName}
      goHome={goHome} weight={weight} birthDate={birthDate} price={price}
      puppyNote={showPuppyNote ? puppyNote : ""}
      availabilityNote={showAvailabilityNote ? availabilityNote : ""}
      {...puppyProfileAction(puppy)} showAvailableLink={isReservedPuppy(puppy)}
      inquiryHref={isAvailable && puppy.litterSlug === "beatrix-enzo-planned-2026" ? `/litters/${puppy.litterSlug}?interest=${encodeURIComponent(puppy.slug)}#beatrix-inquiry` : ""}
      litterRoute={litterRoute} videoHref={videoHref} videoLabel={videoLabel} Link={Link}
    />;
  }
  return <PuppyListingCard
    puppy={puppy} breed={breed} gender={gender} photo={photo}
    photoLoading={photoLoading}
    goHome={goHome} weight={weight} price={price} variant={variant}
    birthDate={variant === "default" ? birthDate : ""}
    primaryHref={isAvailableVariant ? (isAvailable ? puppyApplyHref(puppy) : "/apply") : route}
    primaryLabel={isAvailableVariant ? (isAvailable ? `Apply for ${puppy.name}` : "Join Waitlist") : isLitterVariant ? `View ${puppy.name}` : "View Puppy"}
    profileHref={isAvailableVariant && puppy.slug ? route : ""}
    litterName={litterName} litterRoute={isAvailableVariant ? litterRoute : ""}
    puppyNote={showPuppyNote ? puppyNote : ""}
    availabilityNote={showAvailabilityNote ? availabilityNote : ""}
    inquiryHref={isAvailable && puppy.litterSlug === "beatrix-enzo-planned-2026" ? `/litters/${puppy.litterSlug}?interest=${encodeURIComponent(puppy.slug)}#beatrix-inquiry` : ""}
    videoHref={videoHref} videoLabel={videoLabel} Link={Link}
  />;
}

function ProcessStepCards({ steps, className = "" }) {
  return (
    <div className={`process-step-cards ${className}`.trim()}>
      {steps.map(([title, copy], index) => (
        <article className="process-step-card" key={title}>
          <span className="step-number">{index + 1}</span>
          <div>
            <h2>{title}</h2>
            <p>{copy}</p>
          </div>
        </article>
      ))}
    </div>
  );
}

function StreamlinedProcessList({ items = [], numbered = false, className = "", label }) {
  return (
    <section className={`content-section streamlined-process-list ${numbered ? "is-numbered" : ""} ${className}`.trim()} aria-label={label}>
      {items.map(([title, copy], index) => (
        <article key={title}>
          {numbered ? <span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span> : null}
          <div>
            <h2>{title}</h2>
            <p>{copy}</p>
          </div>
        </article>
      ))}
    </section>
  );
}

function CompactTextCardGrid({ items = [], columns = "three", className = "" }) {
  if (!items.length) {
    return null;
  }

  return (
    <section className={`tile-grid ${columns} process-card-grid process-compact-grid process-row-list ${className}`.trim()}>
      {items.map((item) => {
        const title = Array.isArray(item) ? item[0] : item.title;
        const copy = Array.isArray(item) ? item[1] : item.copy;
        const Icon = Array.isArray(item) ? item[2] : item.icon;

        return (
          <article className={`text-card compact-card${Icon ? " icon-card" : ""}`} key={title}>
            {Icon ? (
              <>
                <Icon size={24} />
                <div>
                  <h2>{title}</h2>
                  <p>{copy}</p>
                </div>
              </>
            ) : (
              <>
                <h2>{title}</h2>
                <p>{copy}</p>
              </>
            )}
          </article>
        );
      })}
    </section>
  );
}

function ChecklistCardGrid({ items = [], columns = "three", className = "" }) {
  if (!items.length) {
    return null;
  }

  return (
    <section className={`tile-grid ${columns} process-card-grid process-checklist-grid ${className}`.trim()}>
      {items.map((item) => {
        const title = Array.isArray(item) ? item[0] : item.title;
        const points = Array.isArray(item) ? item[1] : item.items;
        const copy = Array.isArray(item) ? item[2] : item.copy;
        const Icon = Array.isArray(item) ? item[3] : item.icon;

        return (
          <article className="text-card compact-card checklist-card" key={title}>
            {Icon ? <Icon size={24} aria-hidden="true" /> : <CheckCircle2 size={24} aria-hidden="true" />}
            <div>
              <h2>{title}</h2>
              {copy && <p>{copy}</p>}
              {points?.length ? (
                <ul className="check-list">
                  {points.map((point) => {
                    if (typeof point === "string") {
                      return <li key={point}>{point}</li>;
                    }

                    return (
                      <li className="check-list-detail" key={point.title}>
                        <strong>{point.title}</strong>
                        {point.description && <p>{point.description}</p>}
                        {point.disclosure?.length ? (
                          <details className="check-list-disclosure">
                            <summary>{point.disclosureLabel || "Learn more"}</summary>
                            <div>
                              {point.disclosure.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                              {point.href ? <a href={point.href} target="_blank" rel="noreferrer">Read the full guarantee</a> : null}
                            </div>
                          </details>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </div>
          </article>
        );
      })}
    </section>
  );
}

function pastLitterHrefsFor(litter) {
  const hrefs = [
    litter.previousLitterHref,
    litter.pastLitterHref,
    ...(litter.previousLitterHrefs || []),
    ...(litter.pastLitterHrefs || [])
  ].filter(Boolean);

  return [...new Set(hrefs)].filter((href) => previousLitterDetails[href]);
}

function currentLitterHrefForPastLitter(href) {
  const litter = publicLitterProfiles.find(
    (item) => isCurrentLitter(item) && pastLitterHrefsFor(item).includes(href)
  );

  return litter?.slug ? `/litters/${litter.slug}` : "";
}

function LitterAvailabilityBanner({ availability }) {
  return (
    <div className={`litter-availability-banner is-${availability.tone}`}>
      {availability.tone === "reserved" && <CheckCircle2 aria-hidden="true" size={21} />}
      {availability.tone === "available" && <span className="availability-dot" aria-hidden="true" />}
      <span>{availability.label}</span>
    </div>
  );
}

function LitterCardPrice({ price }) {
  if (!price) return null;
  return (
    <div className={`litter-card-price${price.isRange ? " is-range" : ""}`}>
      <span>{price.label}</span>
      <strong>{price.value}</strong>
    </div>
  );
}

const mabelPortrait = resolveImageUrl("/images/dams/mabel-red-ranch-dogs.webp");
const mabelBackdrop = { background: "#fff" };
const mabelPortraitStyle = { ...mabelBackdrop, objectFit: "contain", objectPosition: "center" };
const mabelCaptionStyle = { top: 7, bottom: "auto", right: "auto", left: 7 };
const portraitStyleFor = (src) => src === mabelPortrait ? mabelPortraitStyle : undefined;

function LitterCard({ litter, showAvailabilityNote = true }) {
  const route = litter.slug ? `/litters/${litter.slug}` : litter.href;
  const pastLitterHrefs = pastLitterHrefsFor(litter);
  const pastLitterHref = pastLitterHrefs[0] || "";
  const pastLitterLabel = pastLitterHrefs.length > 1 ? "View Past Litters" : "View Past Litter";
  const delivery = litter.birthDate || litter.delivery || "Timing to be announced";
  const goHome = litter.goHomeDate || litter.goHome || "Go-home timing to be announced";
  const size = litter.expectedSize || litter.size || "Estimate to be announced";
  const image = litter.parentPairingImage || litter.image || litter.weeklyUpdateGallery?.[0];
  const mama = parentProfiles.find((parent) => parent.slug === litter.mamaSlug);
  const stud = parentProfiles.find((parent) => parent.slug === litter.studSlug);
  const hasPairingPhotos = mama?.mainPhoto && stud?.mainPhoto;
  const litterPuppies = puppiesForLitter(litter);
  const availability = litterCardAvailability(litter, litterPuppies, litterAvailabilityLabel(litter, litterPuppies));
  const price = litterCardPrice(litter, litterPuppies);
  const cardAvailabilityNote = showAvailabilityNote && !isCurrentLitter(litter)
    ? (isPreviousLitter(litter) ? textWithoutDollarAmounts(litter.availabilityNote) : litter.availabilityNote)
    : "";
  const actionLabel = isCurrentLitter(litter) && availability.tone === "reserved" ? "View Litter Updates" : isCurrentLitter(litter) ? "View Litter" : "View Pairing";
  const plannedLitter = isPlannedLitter(litter);

  return (
    <article className={`litter-card animal-card has-availability-banner is-${availability.tone}`}>
      <LitterAvailabilityBanner availability={availability} />
      {hasPairingPhotos ? (
        <figure className="pairing-photo-grid" aria-label={`${litter.name} parent pairing`}>
          <div>
            <img src={mama.mainPhoto} alt={`${mama.name} - mama for ${litter.name}`} loading="lazy" style={mama.slug === "mabel" ? mabelPortraitStyle : undefined} />
            <figcaption style={mama.slug === "mabel" ? mabelCaptionStyle : undefined}>{mama.name}</figcaption>
          </div>
          <div>
            <img src={stud.mainPhoto} alt={`${stud.name} - stud for ${litter.name}`} loading="lazy" />
            <figcaption>{stud.name}</figcaption>
          </div>
        </figure>
      ) : image ? (
        <img src={image} alt={litter.imageAlt || litter.name} loading="lazy" />
      ) : (
        <ImagePlaceholder label="Litter photo" />
      )}
      <div className="litter-card-body">
        <div className="litter-card-heading">
          {!isCurrentLitter(litter) && <div className="card-kicker-row">
            <p className="eyebrow">{litter.birthConfirmed && plannedLitter ? "Upcoming Litter" : litter.status || "Litter"}</p>
          </div>}
          <div className={`litter-price-heading${price ? " has-price" : ""}`}>
            <div className="litter-price-heading-text">
              <h2>{litter.name}</h2>
              <h3>{litter.breed}</h3>
              <LitterTheme theme={litter.theme} />
            </div>
            <LitterCardPrice price={price} />
          </div>
        </div>
        <dl className="details compact-details litter-card-facts">
          <div><dt>Mama</dt><dd>{litter.mama || "Mama to be announced"}</dd></div>
          <div><dt>Stud</dt><dd>{litter.stud || "Stud to be announced"}</dd></div>
          <div><dt>{litter.birthConfirmed ? "Birth Date" : plannedLitter ? "Expected Birth" : "Timing"}</dt><dd>{litter.birthConfirmed || plannedLitter ? delivery : litter.expectedTiming || delivery}</dd></div>
          <div><dt>{plannedLitter ? "Estimated Go Home" : "Go Home"}</dt><dd>{goHome}</dd></div>
          <div><dt>Size</dt><dd>{size}</dd></div>
        </dl>
        {(litter.expectedColors || litter.expectedCoatTraits || litter.coloring || litter.coat) && (
          <div className="litter-preview-notes">
            {(litter.expectedColors || litter.coloring) && <p><strong>Colors:</strong> {litter.expectedColors || litter.coloring}</p>}
            {(litter.expectedCoatTraits || litter.coat) && <p><strong>Coat:</strong> {litter.expectedCoatTraits || litter.coat}</p>}
          </div>
        )}
        {cardAvailabilityNote && <p className="small-note">{cardAvailabilityNote}</p>}
        {(route || pastLitterHref) && (
          <div className="litter-card-actions">
            {route && <Link href={route} className="button small">{actionLabel}</Link>}
            {pastLitterHref && <Link href={pastLitterHref} className="button small secondary">{pastLitterLabel}</Link>}
          </div>
        )}
      </div>
    </article>
  );
}

const publicPreviousLitterArchivePaths = [
  "/previous-litters-goldendoodles",
  "/previous-litters-cavapoos",
  "/previous-litters-bernedoodles"
];

function previousLitterDate(litter) {
  return litter.facts.find(([label]) => ["Born", "Delivery", "Expected"].includes(label))?.[1] || "Previous litter";
}

function previousLitterFact(litter, labels) {
  return litter.facts.find(([label]) => labels.includes(label))?.[1] || "See litter notes";
}

function publicPreviousLitterFacts(litter) {
  return litter.facts.filter(([label]) => !["Price", "Pricing"].includes(label));
}

function archiveHrefForPreviousLitter(href) {
  return publicPreviousLitterArchivePaths.find((archiveHref) => {
    const archive = previousLitterArchiveGroups[archiveHref];
    return archive?.litters?.includes(href);
  }) || "/puppies/previous-litters";
}

function normalizedParentLookupName(value = "") {
  return String(value)
    .replace(/\boutside stud\b/gi, "")
    .replace(/jennings/gi, "")
    .replace(/robert/gi, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function previousLitterParentNames(litter) {
  return String(litter.parents || litter.name || "")
    .split("+")
    .map((name) => name.split(",")[0].trim())
    .filter(Boolean)
    .slice(0, 2);
}

function previousLitterParentProfile(name) {
  const normalizedName = normalizedParentLookupName(name);

  return publicParentProfiles.find((parent) => {
    const parentName = normalizedParentLookupName(parent.name);
    const parentSlug = normalizedParentLookupName(parent.slug);

    return (
      parentName === normalizedName ||
      parentSlug === normalizedName ||
      parentName.startsWith(normalizedName) ||
      normalizedName.startsWith(parentName)
    );
  });
}

function previousLitterMatchesParent(parent, litter) {
  const parentHref = `/parents/${parent.slug}`;
  const normalizedParentName = normalizedParentLookupName(parent.name);
  const normalizedParentSlug = normalizedParentLookupName(parent.slug);
  const linkedParentMatch = (litter.parentPhotos || []).some((photo) => photo.href === parentHref);
  const namedParentMatch = previousLitterParentNames(litter).some((name) => {
    const normalizedName = normalizedParentLookupName(name);

    return (
      normalizedName === normalizedParentName ||
      normalizedName === normalizedParentSlug ||
      normalizedParentName.startsWith(normalizedName) ||
      normalizedName.startsWith(normalizedParentName)
    );
  });

  return linkedParentMatch || namedParentMatch;
}

function relatedLittersForParent(parent) {
  const manualRelatedSlugs = new Set(parent.relatedLitters || []);
  const currentLitters = publicLitterProfiles.filter((litter) => (
    litter.mamaSlug === parent.slug ||
    litter.studSlug === parent.slug ||
    manualRelatedSlugs.has(litter.slug)
  ));
  const seenPreviousHrefs = new Set();
  const previousLitters = Object.entries(previousLitterDetails)
    .filter(([, litter]) => previousLitterMatchesParent(parent, litter))
    .map(([href, litter]) => ({ href, litter }))
    .filter(({ href }) => {
      if (seenPreviousHrefs.has(href)) return false;
      seenPreviousHrefs.add(href);
      return true;
    });

  return { currentLitters, previousLitters };
}

function previousLitterParentPhoto(litter, name) {
  const normalizedName = normalizedParentLookupName(name);

  return (litter.parentPhotos || []).find((photo) => {
    const photoName = normalizedParentLookupName(photo.name);
    return photoName === normalizedName || photoName.startsWith(normalizedName) || normalizedName.startsWith(photoName);
  });
}

function PreviousLitterPairingMedia({ litter, large = false }) {
  const parentNames = previousLitterParentNames(litter);

  if (parentNames.length >= 2) {
    return (
      <figure
        className={`pairing-photo-grid previous-pairing-photo-grid ${large ? "large" : ""}`.trim()}
        aria-label={`${litter.name} parent pairing`}
      >
        {parentNames.map((name) => {
          const parent = previousLitterParentProfile(name);
          const photo = previousLitterParentPhoto(litter, name);
          const image = photo?.image || parent?.mainPhoto;
          const displayName = photo?.name || parent?.name || name;
          const profileHref = photo?.href || (parent?.slug ? `/parents/${parent.slug}` : "");
          const parentWindow = (
            <>
              {image ? (
                <img src={image} alt={`${displayName} - parent for ${litter.name}`} loading="lazy" />
              ) : (
                <div className="image-placeholder" aria-hidden="true" />
              )}
              <figcaption>{displayName}</figcaption>
            </>
          );

          return (
            <div key={`${litter.name}-${displayName}`}>
              {profileHref ? (
                <Link
                  href={profileHref}
                  className="previous-pairing-parent-link"
                  aria-label={`View ${displayName} profile`}
                >
                  {parentWindow}
                </Link>
              ) : (
                parentWindow
              )}
            </div>
          );
        })}
      </figure>
    );
  }

  return litter.image ? (
    <img src={litter.image} alt={`${litter.name} previous litter`} loading="lazy" />
  ) : (
    <ImagePlaceholder label="Previous litter photo" />
  );
}

function PreviousLitterCard({ litter, href }) {
  const weeklyPhotoCount = (litter.weeklyPuppyPhotos || [])
    .reduce((total, group) => total + (group.photos?.length || 0), 0);
  const puppyCount = litter.puppyPhotos?.length || litter.puppies?.length || 0;
  const photoLabel = weeklyPhotoCount ? `${weeklyPhotoCount} photos` : litter.puppyPhotos?.length ? "Puppy photos" : "Names listed";
  const date = previousLitterDate(litter);

  return (
    <article className="litter-card animal-card previous-litter-card">
      <PreviousLitterPairingMedia litter={litter} />
      <div className="litter-card-body">
        <div className="litter-card-heading">
          <div className="card-kicker-row">
            <p className="eyebrow">{litter.group}</p>
            <span className="status-badge">Past litter</span>
          </div>
          <h2>{litter.name}</h2>
          <h3>{litter.breed}</h3>
        </div>
        <div className="previous-litter-card-summary" aria-label={`${litter.name} archive summary`}>
          <span>{date}</span>
          {puppyCount > 0 && <span>{puppyCount} puppies</span>}
          <span>{photoLabel}</span>
        </div>
        <dl className="details compact-details litter-card-facts">
          <div><dt>Date</dt><dd>{date}</dd></div>
          <div><dt>Size</dt><dd>{previousLitterFact(litter, ["Size"])}</dd></div>
          <div><dt>Coat</dt><dd>{previousLitterFact(litter, ["Coat"])}</dd></div>
          <div><dt>Parents</dt><dd>{litter.parents}</dd></div>
        </dl>
        <div className="litter-preview-notes">
          <p><strong>Pairing reference:</strong> Past litters show families the puppy style a pairing has produced before.</p>
        </div>
        <div className="litter-card-actions">
          <Link href={href} className="button small">View Past Litter</Link>
        </div>
      </div>
    </article>
  );
}

function FAQSection({ items = faqProfiles, category, grouped = false }) {
  const normalizedItems = items.map((item) => Array.isArray(item) ? { category: "General", question: item[0], answer: item[1] } : item);
  const scopedItems = category
    ? normalizedItems.filter((item) => item.category === category || item.category === "Getting on the waitlist")
    : normalizedItems;

  if (grouped) {
    const categories = [...new Set(scopedItems.map((item) => item.category || "General"))];
    return (
      <section className="faq-list grouped-faq">
        {categories.map((group) => (
          <div className="faq-category" key={group}>
            <h2>{group}</h2>
            {scopedItems.filter((item) => (item.category || "General") === group).map((item, index) => (
              <FAQItem key={item.question} question={item.question} answer={item.answer} initiallyOpen={index === 0} />
            ))}
          </div>
        ))}
      </section>
    );
  }

  return (
    <section className="faq-list">
      {scopedItems.map((item, index) => (
        <FAQItem key={item.question} question={item.question} answer={item.answer} initiallyOpen={index === 0} />
      ))}
    </section>
  );
}

function PricingSection({ items = pricingProfiles }) {
  return (
    <section className="tile-grid three pricing-profile-grid">
      {items.map((group) => {
        const title = group.breed || group[0];
        const summary = group.summary;
        const details = group.items || group[1] || [];

        return (
          <article className="text-card pricing-profile-card" key={title}>
            <div className="pricing-profile-heading">
              <p className="eyebrow">Breed pricing</p>
              <h2>{title}</h2>
            </div>
            {summary && <p>{summary}</p>}
            <dl className="pricing-profile-list">
              {details.map((item) => {
                const [label, value] = String(item).split(":").map((part) => part.trim());

                return (
                  <div key={item}>
                    <dt>{label || item}</dt>
                    <dd>{value || "Confirmed by litter"}</dd>
                  </div>
                );
              })}
            </dl>
          </article>
        );
      })}
    </section>
  );
}

function StarRating() {
  return (
    <div className="star-rating" aria-label="Five-star review">
      {Array.from({ length: 5 }).map((_, index) => (
        <Star key={index} size={18} fill="currentColor" />
      ))}
    </div>
  );
}

function TestimonialSection({ items = testimonialProfiles }) {
  return (
    <section className="reviews-row">
      {items.map((review) => (
        <article className="review-card" key={`${review.name}-${review.quote}`}>
          <StarRating />
          {review.photo && <img src={review.photo} alt={review.name} />}
          <p>&quot;{review.quote}&quot;</p>
          <footer>
            <strong>{review.name}</strong>
            <span>Google review</span>
          </footer>
        </article>
      ))}
    </section>
  );
}

function CTASection({ title = "Ready to take the next step?", copy = "Apply now or view current puppy availability.", primaryHref = "/apply", primaryLabel = "Apply", secondaryHref = "/puppies/available", secondaryLabel = "Available Puppies", className = "", additionalHref = "", additionalLabel = "", children }) {
  return (
    <section className={`content-section narrow ${className}`.trim()}>
      <article className="group-panel">
        <h2>{title}</h2>
        {copy && <p>{copy}</p>}
        {children}
        <div className="actions">
          <Link href={primaryHref} className="button primary">{primaryLabel}</Link>
          {secondaryHref && secondaryLabel && <Link href={secondaryHref} className="button secondary">{secondaryLabel}</Link>}
        </div>
        {additionalHref && additionalLabel && <Link href={additionalHref} className="home-upcoming-link">{additionalLabel} <ArrowRight size={15} aria-hidden="true" /></Link>}
      </article>
    </section>
  );
}

function ListingStatusStrip({ items = [], className = "" }) {
  if (!items.length) {
    return null;
  }

  return (
    <section className={`availability-summary-band listing-status-strip ${className}`} aria-label="Page snapshot">
      {items.map((item) => (
        <article key={`${item.value}-${item.label}`}>
          <span>{item.value}</span>
          <p>{item.label}</p>
        </article>
      ))}
    </section>
  );
}

function SmartEmptyState({ eyebrow = "Update", title, copy, steps = [], primaryHref = "/apply", primaryLabel = "Apply for a Puppy", secondaryHref, secondaryLabel, className = "" }) {
  const hasPrimaryAction = Boolean(primaryHref && primaryLabel);
  const hasSecondaryAction = Boolean(secondaryHref && secondaryLabel);

  return (
    <section className={`content-section narrow availability-empty-panel smart-empty-state ${className}`.trim()}>
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h2>{title}</h2>
      {copy && <p>{copy}</p>}
      {steps.length > 0 && (
        <div className="availability-empty-steps" aria-label="Best next steps">
          {steps.map((step, index) => (
            <article key={step}>
              <span>{String(index + 1).padStart(2, "0")}</span>
              <p>{step}</p>
            </article>
          ))}
        </div>
      )}
      {(hasPrimaryAction || hasSecondaryAction) && (
        <div className="actions">
          {hasPrimaryAction && <Link href={primaryHref} className="button primary">{primaryLabel}</Link>}
          {hasSecondaryAction && <Link href={secondaryHref} className="button secondary">{secondaryLabel}</Link>}
        </div>
      )}
    </section>
  );
}

function BuyerPageTemplate({ eyebrow, title, copy, note, actions, image, children, cta, heroClassName = "compact-page-hero buyer-page-hero", showMobileApply = false }) {
  return (
    <Layout>
      <PageHero eyebrow={eyebrow} title={title} copy={copy} note={note} image={image} actions={actions} className={heroClassName} />
      {children}
      {cta && <CTASection {...cta} />}
      {showMobileApply && <StickyApplyBar />}
    </Layout>
  );
}

function ProcessPageTemplate({ eyebrow = "Getting Your Puppy", title, copy, stats = [], children, cta, heroClassName = "" }) {
  return (
    <Layout>
      <PageHero eyebrow={eyebrow} title={title} copy={copy} className={`compact-page-hero ${heroClassName}`.trim()} />
      {stats.length ? <ListingStatusStrip items={stats} className="process-status-strip" /> : null}
      {children}
      {cta && <CTASection {...cta} />}
    </Layout>
  );
}

function ParentCard({ parent }) {
  const profileHref = publicParentProfileHref(parent, publicParentProfiles);
  const roleLabel = parent.role === "stud" ? "Stud" : "Mama";
  const publicRelatedCount = (parent.relatedLitters || []).filter((slug) => publicLitterProfiles.some((litter) => litter.slug === slug)).length;
  const program = breedProfiles.find((breed) => breed.slug === parent.breedSlug);
  const previewFacts = [
    ["Breed", parent.breed],
    ["Weight", parent.weight],
    ["Coat", parent.coat],
    ["Color", parent.color]
  ].filter(([, value]) => Boolean(value));

  return (
    <article className="text-card parent-card parent-profile-card">
      <figure className={`parent-card-media ${parent.mainPhoto ? "" : "is-placeholder"}`.trim()}>
        {parent.mainPhoto ? <img src={parent.mainPhoto} alt={parent.name} loading="lazy" style={portraitStyleFor(parent.mainPhoto)} /> : <ImagePlaceholder label="Parent dog photo" />}
        <span className="parent-role-badge">{roleLabel}</span>
      </figure>
      <div className="parent-card-body">
        <div className="parent-card-heading">
          <p className="eyebrow">{program?.name || parent.breed}</p>
          <h2>{parent.name}</h2>
          <p>{parent.description}</p>
        </div>
        <dl className="parent-card-facts" aria-label={`${parent.name} quick profile details`}>
          {previewFacts.map(([label, value]) => (
            <div key={`${parent.slug}-${label}`}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <div className="parent-card-meta" aria-label={`${parent.name} status details`}>
          {parent.status && <span>{parent.status}</span>}
          {publicRelatedCount ? <span>{publicRelatedCount} related litter{publicRelatedCount === 1 ? "" : "s"}</span> : null}
        </div>
        {profileHref ? (
          <Link href={profileHref} className="button small secondary parent-profile-link">View profile</Link>
        ) : (
          <p className="small-note">Profile details are shared for this pairing only.</p>
        )}
      </div>
    </article>
  );
}

function StudCard({ stud }) {
  const testingStatus = stud.testing?.length ? "Testing noted" : "Records by request";
  const facts = [
    stud.group,
    stud.weight,
    stud.fee || "$1,500",
    testingStatus
  ].filter(Boolean);

  return (
    <article className="text-card parent-card parent-profile-card stud-card">
      <figure className={`parent-card-media stud-card-media ${stud.image ? "" : "is-placeholder"}`.trim()}>
        {stud.image ? <img src={stud.image} alt={`${stud.name} stud at Red Ranch Dogs`} loading="lazy" /> : <ImagePlaceholder label="Stud photo" />}
        <span className="parent-role-badge stud-role-badge">Stud</span>
      </figure>
      <div className="parent-card-body stud-card-body">
        <div className="parent-card-heading stud-card-heading">
          <p className="eyebrow">{stud.group}</p>
          <h2>{stud.name}</h2>
          <p>{stud.type}</p>
        </div>
        <div className="parent-card-meta stud-card-facts" aria-label={`${stud.name} quick stud details`}>
          {facts.map((fact, index) => <span key={`${fact}-${index}`}>{fact}</span>)}
        </div>
        {stud.genetics && <p className="stud-card-genetics">{stud.genetics}</p>}
        <Link href={stud.href} className="button small secondary parent-profile-link">View profile</Link>
      </div>
    </article>
  );
}

function StudCatalogSection() {
  return (
    <section className="content-section stud-catalog-section">
      <SectionHeader
        eyebrow="Our Studs"
        title="Available stud profiles"
        copy="Browse current Red Ranch Dogs studs by breed, size, fee, and profile details. Breeders can inquire about a specific stud or ask which fit makes sense for their program."
      />
      <CompactTextCardGrid items={studFitGuideCards} className="stud-fit-guide-grid" />
      {studCatalog.map((group) => {
        const groupLabel = group.breed.endsWith("s") ? group.breed.slice(0, -1) : group.breed;
        return (
          <article className="stud-group-panel" key={group.breed}>
            <div className="stud-group-heading">
              <div>
                <h2>{groupLabel} Studs</h2>
                <p>{group.breed === "Poodles" ? "Health-tested poodle studs used across select doodle pairings." : `Health-tested ${groupLabel.toLowerCase()} studs for approved breeding programs.`}</p>
              </div>
              <span>{group.dogs.length} {group.dogs.length === 1 ? "stud" : "studs"}</span>
            </div>
            <div className="stud-card-grid">
              {group.dogs.map(([name, type, weight, genetics, href]) => {
                const stud = studDetails[href] || {};
                return (
                  <StudCard
                    key={`${group.breed}-${name}`}
                    stud={{
                      href,
                      name,
                      type,
                      weight,
                      genetics,
                      group: groupLabel,
                      image: stud.image,
                      fee: stud.fee,
                      testing: stud.testing
                    }}
                  />
                );
              })}
            </div>
          </article>
        );
      })}
    </section>
  );
}

function ParentDirectoryNav() {
  const links = [
    ["All Parents", "/parents"],
    ["Mamas", "/parents/mamas"],
    ["Studs", "/parents/studs"],
    ["Goldendoodles", "/parents/goldendoodle-parents"],
    ["Cavapoos", "/parents/cavapoo-parents"],
    ["Bernedoodles", "/parents/bernedoodle-parents"]
  ];
  const currentPath = pathNow();

  return (
    <nav className="parent-directory-nav" aria-label="Parent dog categories">
      {links.map(([label, href]) => (
        <Link href={href} className={currentPath === href ? "active" : undefined} aria-current={currentPath === href ? "page" : undefined} key={href}>
          {label}
        </Link>
      ))}
    </nav>
  );
}

function BreedParentsCTA({ breed, parents = [] }) {
  const parentPath = `/parents/${breed.slug.replace("-puppies", "-parents")}`;
  const parentPhotos = parents.filter((parent) => parent.mainPhoto).slice(0, 3);

  return (
    <section className="content-section breed-parent-preview">
      <article className="group-panel">
        <div>
          <p className="eyebrow">Parent Dogs</p>
          <h2>Meet our {breed.name} parents</h2>
          <p>Our {breed.name} mamas and studs are selected for health, temperament, size, coat quality, and family-friendly personalities.</p>
        </div>
        <div className="breed-parent-preview-actions">
          {parentPhotos.length > 0 && (
            <div className="parent-preview-photos" aria-label={`${breed.name} parent photo preview`}>
              {parentPhotos.map((parent) => (
                <img src={parent.mainPhoto} alt={parent.name} key={parent.slug} loading="lazy" style={portraitStyleFor(parent.mainPhoto)} />
              ))}
            </div>
          )}
          <div className="actions">
            <Link href={parentPath} className="button primary">View {breed.name} Parents</Link>
            <Link href="/parents" className="button secondary">View All Parents</Link>
          </div>
        </div>
      </article>
    </section>
  );
}

function ParentRecordsCard({ parent }) {
  const recordLinks = Array.from(new Set([
    ...(parent.healthTestingLinks || []),
    ...(parent.geneticTestingLinks || [])
  ].filter(Boolean)));
  const primaryRecordLink = recordLinks[0];

  return (
    <article className="text-card parent-records-card">
      <p className="eyebrow">Health, genetics & coat traits</p>
      <h3>{parent.name}&rsquo;s records</h3>
      {parent.geneticsSummary && <p>{parent.geneticsSummary}</p>}
      {primaryRecordLink ? (
        <>
          <p>
            Embark keeps {parent.name}&rsquo;s genetic health screening, breed makeup, and coat trait results together in one profile.
          </p>
          <a className="button primary parent-records-button" href={primaryRecordLink} target="_blank" rel="noreferrer">
            View Embark Records
          </a>
          <p className="parent-records-note">Includes health screening, genetic makeup, and coat traits.</p>
        </>
      ) : (
        <>
          <p>
            We keep {parent.name}&rsquo;s health, genetic, and coat-trait records organized together and can share the latest details by request.
          </p>
          <p className="parent-records-note">Ask us for the latest health, genetics, and coat-trait notes for this parent dog.</p>
        </>
      )}
    </article>
  );
}

const normalizedStatus = (value = "") => String(value).trim().toLowerCase();

function publicRecords(records = []) {
  return records.filter((record) => !["hidden", "private"].includes(normalizedStatus(record?.visibility || "public")));
}

const publicPuppyProfiles = import.meta.env.CRM_SNAPSHOT
  ? resolveImageReferences(publicRecords(puppyProfiles)).map(gatedProfile)
  : resolveImageReferences(publicRecords(puppyProfiles));
const publicLitterProfiles = import.meta.env.CRM_SNAPSHOT
  ? resolveImageReferences(publicRecords(litterProfiles)).map(withoutStaticAvailability)
  : resolveImageReferences(publicRecords(litterProfiles));
const publicParentProfiles = publicRecords(parentProfiles);
const puppyData = publicPuppyProfiles;
const litterProfileBySlug = new Map(publicLitterProfiles.map((litter) => [litter.slug, litter]));
const isCurrentLitter = (litter) => normalizedStatus(litter?.status).includes("current");
const isPreviousLitter = (litter) => normalizedStatus(litter?.status).includes("previous");
const isPlannedLitter = (litter) => {
  const status = normalizedStatus(litter?.status);
  return status.includes("planned") || status.includes("upcoming");
};

function sortableLitterDate(value = "") {
  const text = String(value).trim();
  const rangeMatch = text.match(/^([A-Za-z]+)\s+(\d{1,2})(?:-\d{1,2})?,\s*(\d{4})$/);
  const monthMatch = text.match(/^([A-Za-z]+)\s+(\d{4})$/);
  const monthInTextMatch = text.match(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})\b/i);
  const seasonMatch = text.match(/\b(early summer|late summer|spring|summer|fall|autumn|winter)\s+(\d{4})\b/i);

  if (rangeMatch) {
    return Date.parse(`${rangeMatch[1]} ${rangeMatch[2]}, ${rangeMatch[3]}`);
  }

  if (monthMatch) {
    return Date.parse(`${monthMatch[1]} 1, ${monthMatch[2]}`);
  }

  if (monthInTextMatch) {
    return Date.parse(`${monthInTextMatch[1]} 1, ${monthInTextMatch[2]}`);
  }

  if (seasonMatch) {
    const seasonStartMonth = {
      winter: "January",
      spring: "March",
      "early summer": "June",
      summer: "July",
      "late summer": "August",
      fall: "September",
      autumn: "September"
    };
    return Date.parse(`${seasonStartMonth[seasonMatch[1].toLowerCase()]} 1, ${seasonMatch[2]}`);
  }

  const parsed = Date.parse(text);
  return Number.isNaN(parsed) ? Number.POSITIVE_INFINITY : parsed;
}

const currentLitterProfiles = publicLitterProfiles
  .filter(isCurrentLitter)
  .sort((first, second) => sortableLitterDate(first.goHomeDate || first.goHome) - sortableLitterDate(second.goHomeDate || second.goHome));
const plannedLitterProfiles = publicLitterProfiles
  .filter(isPlannedLitter)
  .sort(compareUpcomingLitters);
const plannedLitterBreedGroups = [
  {
    slug: "goldendoodle-puppies",
    eyebrow: "Goldendoodles",
    title: "Planned Goldendoodle litters",
    copy: "Classic family doodles with mini and petite pairings planned around temperament, coat, and size."
  },
  {
    slug: "cavapoo-puppies",
    eyebrow: "Cavapoos",
    title: "Planned Cavapoo litters",
    copy: "Smaller companion-focused puppies with sweet temperaments and soft coat possibilities."
  },
  {
    slug: "bernedoodle-puppies",
    eyebrow: "Bernedoodles",
    title: "Planned Bernedoodle litters",
    copy: "People-focused Bernedoodles with compact size, beautiful color, and steady family temperament."
  }
];
const litterBrowserBreeds = [
  { slug: "goldendoodle-puppies", label: "Goldendoodles", breedName: "Goldendoodle" },
  { slug: "cavapoo-puppies", label: "Cavapoos", breedName: "Cavapoo" },
  { slug: "bernedoodle-puppies", label: "Bernedoodles", breedName: "Bernedoodle" }
];
const litterBrowserParentFocalPoints = {
  beatrix: "50% 27%",
  bram: "50% 30%",
  enzo: "50% 39%",
  kylie: "50% 31%",
  lulu: "50% 34%",
  "ranger-outside-stud": "50% 35%",
  winnie: "50% 34%",
  "wyatt-earp": "50% 38%"
};
const availableEmptyPuppyFocalPoints = {
  ridge: "50% 30%"
};
const puppiesForLitter = (litter) => puppyData.filter((puppy) => puppy.litterSlug === litter.slug);
const statusMatches = (puppy, status) => normalizedStatus(puppy?.status) === normalizedStatus(status);
const isAvailablePuppy = (puppy) => statusMatches(puppy, "available");
const isReservedPuppy = (puppy) => ["reserved", "matched"].includes(normalizedStatus(puppy?.status));
const isWaitlistMatchingPuppy = (puppy) => statusMatches(puppy, "waitlist matching");
const isWaitlistPendingPuppy = (puppy) => statusMatches(puppy, "waitlist pending");
const litterDateSortValue = (litter) => sortableLitterDate(litter?.goHomeDate || litter?.goHome || litter?.birthDate || "");
const noAvailabilityTitle = "Explore our upcoming litters";
const listedAvailablePuppies = () => puppyData
  .filter((puppy) => listsOnAvailablePuppyPages(puppy, litterProfileBySlug.get(puppy.litterSlug)))
  .sort((first, second) => {
    const firstLitter = litterProfileBySlug.get(first.litterSlug);
    const secondLitter = litterProfileBySlug.get(second.litterSlug);
    const litterDateDelta = litterDateSortValue(firstLitter) - litterDateSortValue(secondLitter);
    if (litterDateDelta) return litterDateDelta;
    const firstLitterIndex = currentLitterProfiles.findIndex((litter) => litter.slug === first.litterSlug);
    const secondLitterIndex = currentLitterProfiles.findIndex((litter) => litter.slug === second.litterSlug);
    if (firstLitterIndex !== secondLitterIndex) return firstLitterIndex - secondLitterIndex;
    return (first.name || "").localeCompare(second.name || "");
  });
const pluralizeLitterBreed = (breed = "puppies") => {
  if (!breed || /s$/i.test(breed)) return breed || "puppies";
  if (/poo$/i.test(breed)) return `${breed}s`;
  if (/doodle$/i.test(breed)) return `${breed}s`;
  if (/poodle$/i.test(breed)) return `${breed}s`;
  return `${breed} puppies`;
};
const litterAvailabilityLabel = (litter, litterPuppies = puppiesForLitter(litter)) => {
  const availableCount = litterPuppies.filter(isAvailablePuppy).length;
  const waitlistCount = litterPuppies.filter(isWaitlistMatchingPuppy).length;
  const waitlistPendingCount = litterPuppies.filter(isWaitlistPendingPuppy).length;
  const reservedCount = litterPuppies.filter(isReservedPuppy).length;

  if (isPreviousLitter(litter)) return "Previous litter";
  if (availableCount) return `${availableCount} available`;
  if (waitlistCount) return "Waitlist matching";
  if (litterPuppies.length && reservedCount === litterPuppies.length) return "Reserved";
  if (litterPuppies.length && waitlistPendingCount === litterPuppies.length) return "Waitlist Pending";
  if (isCurrentLitter(litter) && litter?.litterAvailabilityConfirmed) return "Puppies available";
  if (litter?.birthConfirmed) return "Puppies born";
  if (litter?.pregnancyConfirmed && isPlannedLitter(litter)) return "Pregnancy confirmed";
  if (!isCurrentLitter(litter)) return "Planning";
  if (litterPuppies.length) return `${litterPuppies.length} puppy profiles`;
  return "Updates soon";
};

const processOverviewStats = [
  { value: "$500", label: "deposit applies toward final puppy price" },
  { value: "3", label: "separate breed waitlists" },
  { value: "7-8", label: "weeks old at go-home" }
];

const streamlinedWaitlistSteps = [
  ["Deposit", "A $500 non-refundable deposit reserves your place on that breed's waitlist and applies toward your puppy. Goldendoodles, Cavapoos, and Bernedoodles each have a separate waitlist."],
  ["Updates", "When a litter is born or planned, waitlist families are contacted in order of deposit placed."],
  ["Pick or pass", "You can move forward with a litter or pass and remain on your breed waitlist for a future opportunity. Puppy picks follow waitlist order using photos, videos, personality notes, and video calls."]
];

const pricingStats = [
  { value: "$500", label: "non-refundable deposit" },
  { value: "Zelle", label: "preferred payment method" },
  { value: "Before", label: "final payment due before pickup" },
  { value: "Separate", label: "travel costs if needed" }
];

const faqStats = [
  { value: "Waitlist", label: "deposit, order, and pick-or-pass questions" },
  { value: "Pricing", label: "payments, deposits, and timing" },
  { value: "Pickup", label: "go-home and transportation details" },
  { value: "Coats", label: "traits, shedding, and care" }
];

const pricingTimingCards = [
  ["Deposit", "A $500 non-refundable deposit joins the selected breed waitlist or reserves an available puppy. It applies toward the final puppy price. For a $3,200 puppy, a $500 deposit leaves $2,700 to pay before any optional travel costs."],
  ["Final Payment", "We confirm your final balance and due date in writing before pickup. Zelle is currently preferred."],
  ["Transportation", "Pickup, delivery, or flight nanny plans are coordinated by litter and family. Travel costs are separate from puppy pricing."]
];

const pickupDeliveryCards = [
  ["Local pickup", `${pickupAreaSummary} We confirm timing, records, and what to bring before go-home.`],
  ["Travel options", "When travel is needed, we can help coordinate options. Flight nanny or delivery costs are separate from puppy pricing."],
  ["Preparation", "Families receive timing, records, supply notes, and transition guidance before pickup so go-home feels clear."]
];

const goHomeDayGuidanceCards = [
  {
    title: "Ride home",
    copy: "For the ride home, use a secured travel carrier or a properly fitted car harness made for dogs. Set it up in your vehicle before pickup.",
    icon: HomeIcon
  },
  {
    title: "Potty before leaving",
    copy: "Puppies usually get a quick front yard potty break before leaving Red Ranch so the first drive starts as calmly as possible.",
    icon: PawPrint
  },
  {
    title: "Public-ground safety",
    copy: "Until vaccine protection is complete, keep all four paws off the ground in public places during travel stops.",
    icon: ShieldCheck
  },
  {
    title: "Payment and records",
    copy: "Final payment timing, records, pickup time, and any travel details are confirmed before go-home so each family knows what is due.",
    icon: CheckCircle2
  }
];

const studServiceStats = [
  { value: "$1,500", label: "most Red Ranch Dogs stud fees" },
  { value: "$2,000", label: "Garth Brooks stud fee" },
  { value: "AI", label: "side-by-side included in Salado" },
  { value: "Test", label: "negative brucellosis required" }
];

const studServiceStepCards = [
  ["Start With an Inquiry", "Send the basics about your program, female, timing, and which Red Ranch Dogs stud you are considering.", MessageCircle],
  ["Text When She Is in Heat", "When your girl comes in, we usually start a group text to coordinate cycle timing, progesterone updates, AI, or shipping.", Heart],
  ["Confirm Records and Timing", "Before service, we confirm negative brucellosis, timing, payment, and whether you are coming to Salado or using shipped semen.", ShieldCheck]
];

const reproductiveServiceCards = [
  ["Stud inquiries", "Share your program, female, timing, and which Red Ranch Dogs stud you are considering.", Sparkles],
  ["Timing support", "We help coordinate heat-cycle timing, progesterone updates, side-by-side AI, or shipping details.", Heart],
  ["Breeder communication", "Once timing is close, we keep records, payment, collection, and delivery details clear.", MessageCircle]
];

const studFitGuideCards = [
  ["Coat goals", "Start with the coat traits you are trying to protect or improve, especially furnishing and shedding expectations.", Sparkles],
  ["Size planning", "Compare the female, the stud, and past pairing history so the expected adult range stays honest for future families.", PawPrint],
  ["Timing and records", "Negative brucellosis, cycle timing, payment, and AI or shipping plans are confirmed before service.", ShieldCheck]
];

const guardianOpportunityStats = [
  { value: "Local", label: "guardian homes near Salado" },
  { value: "Females", label: "most common placements" },
  { value: "Fit", label: "conversation before placement" }
];

const guardianOpportunityCards = [
  ["Local guardian fit", "Guardian homes should be close enough to Salado for breeding-related visits and clear communication."],
  ["Apply early", "Submit the guardian application so we know your location, home setup, and interest."],
  ["Fit comes first", "We look for great care, clear communication, a fenced yard, and reasonable distance from Salado."]
];

function isOpenGuardianOpportunity(puppy) {
  return normalizedStatus(puppy?.guardianOpportunity?.status) === "open";
}

function sortGuardianOpportunities(first, second) {
  const firstOrder = Number(first.guardianOpportunity?.sortOrder) || 999;
  const secondOrder = Number(second.guardianOpportunity?.sortOrder) || 999;

  return firstOrder - secondOrder || first.name.localeCompare(second.name);
}

const pricingFactors = [
  ["Breed and pairing", "Each pairing has different size, coat, color, and generation considerations."],
  ["Size range", "Micro, petite mini, and mini ranges can affect availability and pricing."],
  ["Coat and color traits", "Harder-to-produce traits may carry different pricing once confirmed."],
  ["Timing and availability", "Current puppy availability and waitlist demand can affect final placement details."]
];

const includedWithPuppy = [
  "Vet records and age-appropriate care notes",
  "Early handling and socialization foundations",
  "Go-home and transition guidance",
  "Communication as your puppy grows",
  "Support after pickup"
];

const waitlistPolicies = [
  ["One row equals one spot", "Each public position represents one waitlist deposit. If a family has two spots, they appear twice."],
  ["Breed-specific lists", "Goldendoodles, Cavapoos, and Bernedoodles each have their own waitlist."],
  ["Pick or pass", "Families can pass on a litter and remain on their breed waitlist for a future opportunity."],
  ["Privacy first", "The public list uses first name and last initial only."]
];

const waitlistBreedOrder = ["Goldendoodle", "Cavapoo", "Bernedoodle"];

function usePublicWaitlistData() {
  const [result, setResult] = useState({ status: "loading", data: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timeout = window.setTimeout(() => controller.abort(), 15000);

    fetch("/api/waitlist", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Public waitlist feed unavailable.");
        return response.json();
      })
      .then((data) => {
        if (data?.source?.mode !== "public-safe" || !Array.isArray(data.publicRows) ||
          data.publicRows.some((row) => !row ||
            typeof row.breed !== "string" || !row.breed.trim() ||
            typeof row.display_name !== "string" || !row.display_name.trim() ||
            typeof row.status !== "string" || typeof row.show_publicly !== "string" ||
            Object.prototype.hasOwnProperty.call(row, "position"))) {
          throw new Error("Public waitlist feed unreadable.");
        }
        if (active) setResult({ status: "ready", data });
      })
      .catch(() => {
        if (active) setResult({ status: "error", data: null });
      })
      .finally(() => window.clearTimeout(timeout));

    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [attempt]);

  const retry = () => {
    setResult({ status: "loading", data: null });
    setAttempt((value) => value + 1);
  };
  return { ...result, retry };
}

function isPublicWaitlistRow(row) {
  return (
    row?.display_name &&
    String(row.status || "").toLowerCase() === "active" &&
    String(row.show_publicly || "").toLowerCase() === "yes"
  );
}

function groupPublicWaitlistRows(rows = []) {
  const grouped = rows.filter(isPublicWaitlistRow).reduce((accumulator, row) => {
    const breed = row.breed || "Other";
    if (!accumulator[breed]) {
      accumulator[breed] = [];
    }

    accumulator[breed].push(row);
    return accumulator;
  }, {});

  return Object.entries(grouped)
    .map(([breed, breedRows]) => ({
      breed,
      rows: breedRows
    }))
    .sort((first, second) => {
      const firstIndex = waitlistBreedOrder.indexOf(first.breed);
      const secondIndex = waitlistBreedOrder.indexOf(second.breed);

      if (firstIndex === -1 && secondIndex === -1) {
        return first.breed.localeCompare(second.breed);
      }

      if (firstIndex === -1) return 1;
      if (secondIndex === -1) return -1;
      return firstIndex - secondIndex;
    });
}

function formatWaitlistDate(dateString) {
  const [year, month, day] = String(dateString || "").split("-").map(Number);

  if (!year || !month || !day) {
    return "";
  }

  return new Date(year, month - 1, day).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric"
  });
}

const standardDoodleSizeGuide = [
  {
    label: "Micro",
    range: "10-15 lbs",
    scale: 0.64,
    note: "Our smallest Goldendoodle and Cavapoo range."
  },
  {
    label: "Petite Mini",
    range: "15-20 lbs",
    scale: 0.78,
    note: "Small, sturdy, and easy for families to manage."
  },
  {
    label: "Mini",
    range: "20-40 lbs",
    scale: 0.96,
    note: "The classic Red Ranch family mini range."
  }
];

const bernedoodleSizeGuide = [
  {
    label: "Micro",
    range: "15-25 lbs",
    scale: 0.78,
    note: "Our smaller Bernedoodle range, planned by pairing."
  },
  {
    label: "Mini",
    range: "25-40 lbs",
    scale: 0.98,
    note: "A sturdy mini Bernedoodle range for family life."
  }
];

const breedProgramTraits = {
  "goldendoodle-puppies": ["Friendly", "Low-shedding options", "Family-focused"],
  "cavapoo-puppies": ["Cuddly", "Smaller companion", "People-loving"],
  "bernedoodle-puppies": ["Loyal", "Steady", "Affectionate"]
};

function breedProgramImageFor(breed) {
  const homeBreed = homepageBreeds.find((item) => {
    const singularName = item.name.replace(/s$/, "");
    return singularName === breed.name || item.route === breed.route;
  });

  return homeBreed || {};
}

function breedProgramSizeGuideFor(breed) {
  return breed.slug === "bernedoodle-puppies" ? bernedoodleSizeGuide : standardDoodleSizeGuide;
}

function breedProgramSizeGuideImageFor(breed) {
  if (breed.slug === "bernedoodle-puppies") {
    return {
      avif: "/images/breed-guides/red-ranch-dogs-bernedoodle-size-guide-v2.avif",
      src: "/images/breed-guides/red-ranch-dogs-bernedoodle-size-guide-v2.webp",
      alt: "Size comparison chart showing a 6 ft adult beside Micro Bernedoodle and Mini Bernedoodle size ranges for Red Ranch Dogs."
    };
  }

  return {
    avif: "/images/breed-guides/red-ranch-dogs-doodle-size-guide-standard.avif",
    src: "/images/breed-guides/red-ranch-dogs-doodle-size-guide-standard.webp",
    alt: "Size comparison chart showing a 6 ft adult beside Micro, Petite Mini, and Mini doodle size ranges for Red Ranch Dogs."
  };
}

function breedPriorityGuideFor(breed) {
  const isGoldendoodle = breed.slug === "goldendoodle-puppies";

  return [
    ["Size range", `Use the size guide as a starting point, then ask about the specific parents behind each ${breed.shortName || breed.name} pairing.`],
    ["Coat and shedding", isGoldendoodle
      ? "Most Red Ranch Goldendoodles are multigen so we can keep selecting for the coat and health traits families ask about most."
      : `Coat expectations still vary by pairing, so we talk through furnishings, texture, grooming, and realistic shedding notes for each ${breed.shortName || breed.name}.`],
    ["Timing fit", "Current puppies, upcoming litters, and waitlist spots each serve a different family timeline. We help you choose the path that makes the most sense."]
  ];
}

function BreedPageTemplate({ breed }) {
  const puppies = puppyData.filter((puppy) => puppy.breedSlug === breed.slug);
  const availableBreedPuppies = puppies.filter(isAvailablePuppy);
  const litters = publicLitterProfiles.filter((litter) => litter.breedSlug === breed.slug);
  const parents = publicParentProfiles.filter((parent) => parent.breedSlug === breed.slug);
  const breedImage = breedProgramImageFor(breed);
  const traitChips = breedProgramTraits[breed.slug] || ["Family-ready", "Thoughtfully paired", "Raised with care"];
  const sizeGuide = breedProgramSizeGuideFor(breed);
  const sizeGuideImage = breedProgramSizeGuideImageFor(breed);
  const fitSignals = [
    breed.bestFit || breed.idealFamilyFit,
    breed.temperament,
    breed.expectedSizeRange
  ].filter(Boolean);
  const decisionQuestions = [
    `How much size flexibility is comfortable for your family? ${breed.expectedSizeRange}`,
    `How important is lower shedding? ${breed.sheddingAllergyNotes}`,
    `What coat look do you like most? ${breed.coatExpectations}`
  ].filter(Boolean);

  return (
    <BuyerPageTemplate
      eyebrow="Breed Program"
      title={breed.heroTitle}
      copy={breed.intro}
      cta={{
        title: `Interested in a ${breed.name}?`,
        copy: "Apply now and we will help you understand current availability, upcoming litters, and the best next step for your family.",
        primaryLabel: "Apply for a Puppy",
        primaryHref: `/apply?breed=${encodeURIComponent(breed.slug)}`,
        secondaryHref: "/puppies/current-litters",
        secondaryLabel: "View Current Litters"
      }}
    >
      <section className="breed-program-snapshot">
        <article className="breed-program-card">
          <figure className="breed-program-media">
            {breedImage.image ? (
              <img
                src={breedImage.image}
                alt={breedImage.imageAlt || `${breed.name} puppy from Red Ranch Dogs`}
                loading="eager"
                style={breedImage.imagePosition ? { objectPosition: breedImage.imagePosition } : undefined}
              />
            ) : (
              <ImagePlaceholder label={`${breed.name} puppy photo`} />
            )}
          </figure>
          <div className="breed-program-body">
            <p className="eyebrow">Breed Snapshot</p>
            <h2>{breed.name} puppies at a glance</h2>
            <p>{breed.positioning || breed.intro}</p>
            <div className="breed-trait-chips" aria-label={`${breed.name} traits`}>
              {traitChips.map((trait) => <span key={trait}>{trait}</span>)}
            </div>
            <dl className="breed-quick-facts">
              <div>
                <dt>Best fit</dt>
                <dd>{breed.idealFamilyFit}</dd>
              </div>
              <div>
                <dt>Coat</dt>
                <dd>{breed.coatExpectations}</dd>
              </div>
              <div>
                <dt>Shedding</dt>
                <dd>{breed.sheddingAllergyNotes}</dd>
              </div>
            </dl>
            <Link href="/puppies/coat-traits" className="button secondary breed-coat-traits-link">
              View coat traits <ArrowRight size={18} />
            </Link>
          </div>
        </article>
      </section>
      {breed.slug === "goldendoodle-puppies" && <DoodleGenerationBreedCallout />}
      <section className="breed-size-guide-section">
        <div className="breed-size-guide-intro">
          <p className="eyebrow">Size Guide</p>
          <h2>How big will they get?</h2>
          <p>Families ask this all the time, so we keep our public size ranges simple and pairing-based.</p>
        </div>
        <article className={`breed-size-visual-card size-count-${sizeGuide.length}${sizeGuideImage ? " has-size-guide-image" : ""}`}>
          {sizeGuideImage ? (
            <figure className="breed-size-guide-asset">
              <picture>
                <source srcSet={sizeGuideImage.avif} type="image/avif" />
                <img src={sizeGuideImage.src} alt={sizeGuideImage.alt} width="1536" height="1024" loading="lazy" />
              </picture>
            </figure>
          ) : (
            <>
              <div className="breed-size-visual-stage" aria-hidden="true">
                <div className="breed-size-person">
                  <span className="person-head" />
                  <span className="person-body" />
                  <span className="person-leg person-leg-left" />
                  <span className="person-leg person-leg-right" />
                  <span className="person-label">6 ft adult</span>
                </div>
                <div className="breed-size-dog-lineup">
                  {sizeGuide.map((item) => (
                    <div className="breed-size-dog-wrap" key={`visual-${item.label}`}>
                      <div className="breed-size-dog" style={{ "--dog-scale": item.scale }}>
                        <span className="dog-tail" />
                        <span className="dog-body" />
                        <span className="dog-head" />
                        <span className="dog-ear" />
                        <span className="dog-leg dog-leg-front" />
                        <span className="dog-leg dog-leg-back" />
                      </div>
                      <span>{item.label}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="breed-size-guide" aria-label={`Red Ranch Dogs ${breed.name} size ranges`}>
                {sizeGuide.map((item) => (
                  <article className="breed-size-card" key={item.label}>
                    <div>
                      <h3>{item.label}</h3>
                      <p className="breed-size-range">{item.range}</p>
                      <p>{item.note}</p>
                    </div>
                  </article>
                ))}
              </div>
              <p className="breed-size-note">
                Size varies by pairing and individual puppy. We use parent size, past litters, and growth patterns to guide expectations.
              </p>
            </>
          )}
        </article>
      </section>
      <section className="content-section breed-priority-section">
        <SectionHeader
          eyebrow="Choosing Well"
          title={`How to compare ${breed.name} puppies`}
          copy="Families usually make the best decision when size, coat, and timing are considered together instead of as separate questions."
        />
        <CompactTextCardGrid items={breedPriorityGuideFor(breed)} className="breed-priority-grid" />
      </section>
      <section className="content-section breed-decision-section">
        <article className="group-panel breed-decision-card">
          <p className="eyebrow">Breed Fit</p>
          <h2>Who tends to love {breed.shortName || breed.pluralName}</h2>
          <ul className="check-list">
            {fitSignals.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </article>
        <article className="group-panel breed-decision-card">
          <p className="eyebrow">Good Questions</p>
          <h2>Questions to ask before choosing this breed</h2>
          <ul className="check-list">
            {decisionQuestions.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </article>
      </section>
      <section className="card-list breed-puppy-card-list">
        <SectionHeader eyebrow="Available Puppies" title={`Available ${breed.name} puppies`} copy="Only puppies truly open for an approved family appear here. Reserved puppies stay on their litter pages." />
        {availableBreedPuppies.length ? availableBreedPuppies.map((puppy) => <PuppyCard puppy={puppy} key={puppy.slug || puppy.name} />) : import.meta.env.CRM_SNAPSHOT && needsReview() ? <p className="small-note">{reviewMessage}</p> : <p className="small-note">We do not have available puppies for this breed right now. <Link href="/process/application-and-waitlist">See how the waitlist works</Link> or follow current litters for the newest updates.</p>}
      </section>
      <section className="card-list">
        <SectionHeader eyebrow="Litters" title={`${breed.name} litters`} copy="Current and planned pairings live here so families can follow timing, parent dogs, and weekly updates without crowding the Available Puppies page." />
        {litters.length ? litters.map((litter) => <LitterCard litter={litter} key={litter.slug || litter.name} />) : <p className="small-note">Litter plans for this breed will be shared as pairings and timing are confirmed.</p>}
      </section>
      <BreedParentsCTA breed={breed} parents={parents} />
      <FAQSection category={breed.faqCategory} />
    </BuyerPageTemplate>
  );
}

function PuppyDetailPage({ puppy }) {
  const reserved = isReservedPuppy(puppy);
  const litterHref = publicPuppyLitterHref(puppy, publicLitterProfiles, previousLitterDetails);
  const weeklyPhotoGroups = puppy.weeklyPhotos || [];
  const weeklyPhotoSet = new Set(weeklyPhotoGroups.flatMap((group) => group.photos || []));
  const extraPhotos = (puppy.photos || []).filter((photo) => photo && !weeklyPhotoSet.has(photo));
  const videoHref = puppyVideoUrl(puppy);
  const videoLabel = puppyVideoLabel(puppy);
  const videoCopy = videoLabel === "Watch Video"
    ? "Tap to play the latest video update for this puppy."
    : `Tap to play ${videoLabel} for this puppy.`;

  return (
    <Layout>
      <section className="card-list puppy-detail-section">
        <PuppyCard puppy={puppy} variant="detail" />
        {reserved && (
          <p className="small-note">
            Already reserved?{" "}
            <Link href={weeklyPhotoGroups.length ? "#weekly-photos" : litterHref || "/puppies/previous-litters"}>Photos</Link>
            {" and "}<Link href="/process/pickup-and-delivery">pickup help</Link>
          </p>
        )}
      </section>
      {videoHref && (
        <section className="content-section puppy-video-section">
          <SectionHeader eyebrow="Video Update" title={`${puppy.name} video`} copy={videoCopy} />
          <YouTubeFacade title={`${puppy.name} puppy video`} url={videoHref} image={puppy.mainPhoto || puppy.image} />
        </section>
      )}
      {weeklyPhotoGroups.length > 0 && (
        <section className="content-section puppy-weekly-photo-section" id="weekly-photos">
          <SectionHeader
            eyebrow="Photo Updates"
            title={`${puppy.name}'s weekly photos`}
            copy="Follow this puppy's growth with the newest photos first, then scroll back through earlier updates."
          />
          <div className="puppy-weekly-photo-list">
            {weeklyPhotoGroups.map((group) => (
              <article className="group-panel puppy-weekly-photo-group" key={group.week}>
                <div className="puppy-weekly-photo-heading">
                  <p className="eyebrow">{group.week}</p>
                  <h2>{group.week} photos</h2>
                </div>
                <ImageGallery
                  images={group.photos || []}
                  label={`${puppy.name} ${group.week} puppy photo`}
                  className="puppy-weekly-swipe-gallery"
                />
              </article>
            ))}
          </div>
        </section>
      )}
      {extraPhotos.length > 0 && (
        <section className="content-section litter-gallery-section puppy-detail-gallery">
          <SectionHeader eyebrow="More Photos" title={`${puppy.name} additional photos`} copy="Additional puppy photos can be added here as this profile grows." />
          <ImageGallery images={extraPhotos} label={`${puppy.name} puppy photo`} />
        </section>
      )}
      <StickyMobileCta
        {...puppyProfileAction(puppy)}
        secondaryHref={reserved ? "/puppies/available" : litterHref || "/puppies/current-litters"}
        secondaryLabel={reserved ? "Available puppies" : litterHref ? "View Litter" : "Browse Litters"}
      />
    </Layout>
  );
}

function LitterParentPortrait({ parent, role, litterName, cropPortrait = false }) {
  const href = publicParentProfileHref(parent, publicParentProfiles);
  const Wrapper = href ? Link : "div";
  const photo = <img src={parent.mainPhoto} alt={`${parent.name} - ${role.toLowerCase()} for ${litterName}`} loading="eager" style={portraitStyleFor(parent.mainPhoto)} />;
  return (
    <Wrapper {...(href ? { href, "aria-label": `View ${parent.name}, ${role.toLowerCase()} profile` } : {})} className={`litter-parent-portrait${href ? " litter-parent-portrait-link" : ""}`}>
      {cropPortrait ? <span className="maisie-litter-portrait-crop maisie-litter-detail-crop">{photo}</span> : photo}
      <span className="litter-parent-caption"><strong>{parent.name}</strong><span>· {role}</span></span>
    </Wrapper>
  );
}

function LitterTheme({ theme }) {
  if (!theme?.trim()) return null;

  return <div className="litter-theme"><span>Our litter theme:</span> <strong>{theme}</strong></div>;
}

function latestLitterWeekLabel(puppies, litter) {
  const weekNumbers = puppies.flatMap((puppy) =>
    (puppy.weeklyPhotos || []).map((update) => {
      const match = String(update.week || "").match(/week\s+(\d+)/i);
      return match ? Number(match[1]) : 0;
    })
  );
  const latestWeek = Math.max(0, ...weekNumbers);
  if (latestWeek) return `Week ${latestWeek}`;
  return litter.weeklyUpdateStatus?.match(/Week\s+\d+/i)?.[0];
}

function LitterPage({ litter }) {
  const isArchived = isPreviousLitter(litter);
  const isBeatrixOffer = !isArchived && litter.slug === "beatrix-enzo-planned-2026";
  const puppies = puppyData.filter((puppy) => puppy.litterSlug === litter.slug);
  const mama = parentProfiles.find((parent) => parent.slug === litter.mamaSlug);
  const stud = parentProfiles.find((parent) => parent.slug === litter.studSlug);
  const availablePuppies = puppies.filter(isAvailablePuppy);
  const reservedPuppies = puppies.filter(isReservedPuppy);
  const waitlistMatchingPuppies = puppies.filter(isWaitlistMatchingPuppy);
  const waitlistPendingPuppies = puppies.filter(isWaitlistPendingPuppy);
  const isFullyReservedLitter = puppies.length > 0 && reservedPuppies.length === puppies.length;
  const gallery = litter.weeklyUpdateGallery || [];
  const fallbackLitterImage = litter.parentPairingImage || litter.image || gallery[0];
  const hasParentPairing = mama?.mainPhoto && stud?.mainPhoto;
  const aboutParagraphs = isArchived ? listWithoutDollarAmounts(litter.aboutThisLitter) : (litter.aboutThisLitter || []);
  const geneticMakeup = isArchived ? listWithoutDollarAmounts(litter.geneticMakeup) : (litter.geneticMakeup || []);
  const aboutHighlights = isArchived ? listWithoutDollarAmounts(litter.aboutHighlights) : (litter.aboutHighlights || []);
  const hasAboutSection = aboutParagraphs.length || geneticMakeup.length || aboutHighlights.length;
  const currentWeek = isCurrentLitter(litter)
    ? latestLitterWeekLabel(puppies, litter)
    : puppies.flatMap((puppy) => puppy.weeklyPhotos?.map((update) => update.week) || [])[0] ||
      litter.weeklyUpdateStatus?.match(/Week\s+\d+/i)?.[0];
  const statusLabel = litterAvailabilityLabel(litter, puppies);
  const pastLitterHrefs = pastLitterHrefsFor(litter);
  const pastLitterHref = pastLitterHrefs[0] || "";
  const pastLitterLabel = pastLitterHrefs.length > 1 ? "View Past Litters" : "View Past Litter";
  const pastPuppyGalleryHref = pastPuppyGalleryPath(litter);
  const breedProgram = breedProfiles.find((breed) => breed.slug === litter.breedSlug);
  const waitlistName = breedProgram?.name || "breed";
  const isLongLitterName = litter.name.length > 18;
  const isLitterWaitlistFull = /waitlist is full/i.test(litter.availabilityNote || "");
  const litterDescriptor = litter.displayDescriptor || pluralizeLitterBreed(litter.breed);
  const litterStatusLabel = isPlannedLitter(litter) && litter.birthConfirmed ? "Puppies born" : isPlannedLitter(litter) && litter.pregnancyConfirmed ? "Pregnancy confirmed" : statusLabel;
  const statusBadge = <span className="status-badge litter-detail-status">{litterStatusLabel}</span>;
  const birthIsEstimated = (isPlannedLitter(litter) && !litter.birthConfirmed) || /^estimated\b/i.test(litter.birthDate || "");
  const goHomeIsEstimated = isPlannedLitter(litter) || /^estimated\b/i.test(litter.goHomeDate || "");
  const birthLabel = birthIsEstimated ? "Estimated Birth" : "Birth Date";
  const goHomeLabel = goHomeIsEstimated ? "Estimated Go-Home" : "Go-Home";
  const displayBirthDate = (litter.birthDate || "Timing to be announced").replace(/^(Estimated|Expected)\s+/i, "");
  const displayGoHomeDate = (litter.goHomeDate || "Timing to be announced").replace(/^(Estimated|Expected)\s+/i, "");
  const displaySize = (litter.expectedSize || "Size estimate to be announced")
    .replace(/\s+full[- ]grown$/i, "")
    .replace(/^(?:around|approximately|approx\.?)\s+/i, "~");
  const detailBackHref = isPlannedLitter(litter)
    ? litterBrowserHref("upcoming", litter.breedSlug)
    : isCurrentLitter(litter)
      ? litterBrowserHref("current", litter.breedSlug)
      : "/puppies/previous-litters";
  const detailBackLabel = isPlannedLitter(litter) ? "Upcoming litters" : isCurrentLitter(litter) ? "Current litters" : "Previous litters";
  const aboutPreview = isArchived ? `Pairing details for ${litter.name}.` : litter.litterNumber
    ? `${litter.litterNumber} of ${litter.mama} and ${litter.stud}.`
    : (litter.aboutTitle === litter.theme && litter.theme ? "" : litter.aboutTitle || litter.availabilitySummary) || `Pairing details for ${litter.name}.`;
  const litterCta = isArchived
    ? { copy: "This is a previous litter. Explore upcoming litters or apply for a future pairing.", primaryLabel: "Apply for a Future Litter" }
    : availablePuppies.length
    ? {
        copy: "Apply now or ask about availability, timing, and whether this puppy is the right fit for your family.",
        primaryLabel: "Apply for a Puppy"
      }
      : waitlistMatchingPuppies.length
      ? {
          copy: `Family selections proceed through the ${waitlistName} waitlist. Individual availability is confirmed after matching. Apply to join the waitlist or ask about this litter.`,
          primaryLabel: "Join the Waitlist"
        }
      : waitlistPendingPuppies.length
      ? {
          copy: `Family selections proceed through the ${waitlistName} waitlist. Apply to join the waitlist or ask about this litter.`,
          primaryLabel: "Join the Waitlist"
        }
      : isPlannedLitter(litter) && isLitterWaitlistFull
        ? {
            copy: `Apply for the ${waitlistName} waitlist to hear about future options and similar pairings.`,
            primaryLabel: "Apply for a Future Litter"
          }
      : isPlannedLitter(litter)
        ? {
            copy: litter.birthConfirmed || litter.pregnancyConfirmed
              ? "Picking opportunities depend on availability."
              : "Join the waitlist and we will share timing, pregnancy confirmation, and availability updates as this pairing progresses.",
            primaryLabel: "Join the Waitlist"
          }
      : isCurrentLitter(litter) && puppies.length === 0 && litter.litterAvailabilityConfirmed
        ? {
            copy: "Puppies are available. Individual profiles are being prepared; apply or ask us about this litter.",
            primaryLabel: "Apply for a Puppy"
          }
      : isCurrentLitter(litter) && puppies.length === 0
        ? {
            copy: "Puppy profiles are being prepared. Apply for the waitlist or ask about current timing and future availability.",
            primaryLabel: "Join the Waitlist"
          }
      : puppies.some((puppy) => statusMatches(puppy, "availability to be confirmed"))
        ? {
            copy: "Contact us for current puppy availability, matching details, and the next step for your family.",
            primaryLabel: "Join the Waitlist"
          }
      : isFullyReservedLitter
        ? {
            copy: `${litter.name} is fully reserved. Apply for the ${waitlistName} waitlist and we will help you understand future timing, similar pairings, and the best next step for your family.`,
            primaryLabel: "Apply for a Future Litter"
          }
      : {
          copy: "This litter is currently reserved, but you can apply for a future pairing or ask about upcoming availability.",
          primaryLabel: "Apply for a Puppy"
        };
  const goHomeNote = isFullyReservedLitter
    ? {
        eyebrow: "Reserved Litter",
        title: "Go-home week is handled directly",
        copy: "Matched families receive exact pickup timing, final payment confirmation, records, and ride-home reminders directly before go-home day.",
        items: [
          "Watch for direct pickup timing and final balance notes.",
          "Health records and transition notes are shared before pickup.",
          "Apply for a future litter if you are not already matched with this one."
        ]
      }
    : {
        eyebrow: "Go-Home Planning",
        title: "Approved families receive full go-home guidance",
        copy: "Pickup timing, final records, ride-home tips, and puppy prep details are shared directly before go-home day.",
        items: []
      };
  const primaryAction = (
    <section className="content-section litter-primary-cta-section">
      <Link href={isArchived ? "/apply" : `/apply?litter=${encodeURIComponent(litter.slug)}`} className="button primary">{litterCta.primaryLabel}</Link>
      <p>{litterCta.copy}</p>
      <Link href="/contact" className="litter-question-link">Ask a question</Link>
    </section>
  );

  return (
    <Layout>
      <section className={`litter-detail-hero ${isLongLitterName ? "litter-detail-hero-long" : ""}`.trim()}>
        <Link className="litter-detail-back" href={detailBackHref}>
          <ChevronLeft aria-hidden="true" size={22} /> {detailBackLabel}
        </Link>
        <div className="litter-detail-title-block">
          <h1>{litter.name}</h1>
          <p>{litterDescriptor}</p>
          <LitterTheme theme={litter.theme} />
          {statusBadge}
        </div>
      </section>
      <section className="litter-detail-overview">
        <dl className="litter-primary-facts">
          {!isArchived && <div className="litter-primary-fact litter-primary-fact-emphasis"><dt>Price</dt><dd>{litter.priceRange}</dd></div>}
          <div className="litter-primary-fact litter-primary-fact-emphasis"><dt>Expected Adult Size</dt><dd>{displaySize}</dd></div>
          <div className="litter-primary-fact"><dt>{birthLabel}</dt><dd>{displayBirthDate}</dd></div>
          {!isArchived && <div className="litter-primary-fact"><dt>{goHomeLabel}</dt><dd>{displayGoHomeDate}</dd></div>}
        </dl>
        <article className="litter-pairing-card">
          {hasParentPairing ? (
            <div className="litter-parent-portraits" role="group" aria-label={`${litter.name} parent pairing`}>
              <LitterParentPortrait parent={mama} role="Mama" litterName={litter.name} cropPortrait={litter.slug === "maisie-wyatt-2026" && mama.slug === "maisie"} />
              <LitterParentPortrait parent={stud} role="Sire" litterName={litter.name} />
            </div>
          ) : fallbackLitterImage ? (
            <img className="litter-feature-photo" src={fallbackLitterImage} alt={litter.imageAlt || `${litter.name} parent pairing`} loading="eager" />
          ) : (
            <ImagePlaceholder label="Litter pairing photo" tall />
          )}
        </article>
      </section>
      {hasAboutSection && (
        <section className="content-section litter-about-section">
          <details className="group-panel litter-about-disclosure">
            <summary>
              <span>
                <strong>About This Litter</strong>
                <span className="litter-about-preview">{aboutPreview}</span>
              </span>
              <span className="litter-about-toggle-label" aria-hidden="true"><ChevronDown size={24} /></span>
            </summary>
            <div className="litter-about-panel">
              <div className="litter-about-copy">
                <h2>{litter.aboutTitle !== litter.theme && litter.aboutTitle ? litter.aboutTitle : `${litter.name} details`}</h2>
                {isArchived && <p className="eyebrow">Historical pairing notes</p>}
                {aboutParagraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                {isArchived && litter.previousLitterHref && previousLitterDetails[litter.previousLitterHref] && (
                  <Link href={litter.previousLitterHref} className="button secondary">View Litter History</Link>
                )}
                {pastLitterHref && (
                  <Link href={pastLitterHref} className="button secondary litter-past-litter-link">{pastLitterLabel}</Link>
                )}
                {pastPuppyGalleryHref && (
                  <div className="litter-past-puppy-prompt">
                    <div>
                      <p className="eyebrow">Previous Litter</p>
                      <h3>{litter.pastPuppyGallery.promptTitle || "Want to see puppies from this pairing nearly full grown?"}</h3>
                    </div>
                    <Link href={pastPuppyGalleryHref} className="button secondary">
                      See the Photos <ArrowRight size={17} aria-hidden="true" />
                    </Link>
                  </div>
                )}
              </div>
              {(geneticMakeup.length > 0 || aboutHighlights.length > 0) && (
                <aside className="litter-about-aside">
                  {geneticMakeup.length > 0 && (
                    <div>
                      <h3>Genetic makeup</h3>
                      <ul className="clean-list">
                        {geneticMakeup.map((item) => <li key={item}>{item}</li>)}
                      </ul>
                    </div>
                  )}
                  {aboutHighlights.length > 0 && (
                    <div>
                      <h3>What to expect</h3>
                      <ul className="clean-list">
                        {aboutHighlights.map((item) => <li key={item}>{item}</li>)}
                      </ul>
                    </div>
                  )}
                </aside>
              )}
            </div>
          </details>
        </section>
      )}
      {isPlannedLitter(litter) && primaryAction}
      {(isPlannedLitter(litter) || (isCurrentLitter(litter) && litter.publicListingStage === "awaiting-puppy-profiles")) && litter.birthConfirmed && litter.weeklyUpdateStatus?.startsWith("Named puppies:") && (
        <section className="content-section narrow">
          <SectionHeader eyebrow="Puppies" title="Meet the puppies" />
          <p>{litter.weeklyUpdateStatus}</p>
        </section>
      )}
      {isPlannedLitter(litter) && litter.birthConfirmed && gallery.length > 0 && (
        <section className="content-section litter-gallery-section">
          <SectionHeader eyebrow="Updates" title="Weekly photo gallery" copy="Follow this litter as the puppies grow, with new photos added along the way." />
          <LitterImageGallery images={gallery} puppies={puppies} label={`${litter.name} weekly update`} />
        </section>
      )}
      {!isPlannedLitter(litter) && (
        <>
          {(!isArchived || puppies.length > 0) && <section className="card-list litter-puppy-list" id={isBeatrixOffer ? "beatrix-puppies" : undefined}>
            <SectionHeader eyebrow={currentWeek || "Puppies"} title="Puppies from this litter" copy={isArchived ? "Meet the puppies from this litter and explore their photos." : "Weekly photos and compact puppy details are updated here as the litter grows."} />
            {puppies.length ? puppies.map((puppy) => <PuppyCard puppy={puppy} variant="litter" key={puppy.slug || puppy.name} />) : <p className="small-note">Puppy profiles for this litter will appear here when they are ready to share.</p>}
          </section>}
          {isBeatrixOffer && availablePuppies.length > 0 && (
            <section className="content-section beatrix-inquiry-section" id="beatrix-inquiry">
              <p className="eyebrow">Start with a question</p>
              <h2>Ask about a Beatrix puppy</h2>
              <p>Mini Goldendoodles · 25–35 lbs expected adult weight · $2,800 · Planned go-home November 19–21, 2026 · Salado, Texas</p>
              <LeadForm key={litter.slug} formType="contact" title="Quick puppy inquiry" buyerInquiry={{ litter, puppies: availablePuppies.slice() }} />
              <Link href={`/apply?litter=${encodeURIComponent(litter.slug)}`} className="inline-link">Ready for the full application? Apply for this litter</Link>
            </section>
          )}
          {(!isArchived || gallery.length > 0) && <section className="content-section litter-gallery-section">
            <SectionHeader eyebrow={isArchived ? "Archive" : "Updates"} title={isArchived ? "Photo gallery" : "Weekly photo gallery"} copy={isArchived ? "Photos preserved with this pairing's archive." : "Follow this litter as the puppies grow, with new photos added along the way."} />
            {!isArchived && <LitterGalleryStatus hasGallery={gallery.length > 0} puppyCount={puppies.length} />}
            {gallery.length > 0 && <LitterImageGallery images={gallery} puppies={puppies} label={`${litter.name} ${isArchived ? "archive photo" : "weekly update"}`} />}
          </section>}
        </>
      )}
      {litter.videoPlaylistUrl && (
        <section className="content-section litter-video-section">
          <SectionHeader eyebrow="Videos" title={`${litter.name} videos`} copy="Tap to play the video playlist for this litter." />
          <YouTubeFacade title={`${litter.name} video playlist`} url={litter.videoPlaylistUrl} image={fallbackLitterImage} />
        </section>
      )}
      {isCurrentLitter(litter) && (
        <section className="content-section narrow litter-go-home-note-section">
          <article className={`note-panel litter-go-home-note${isFullyReservedLitter ? " reserved-litter-go-home-note" : ""}`}>
            <CheckCircle2 size={24} />
            <div>
              <p className="eyebrow">{goHomeNote.eyebrow}</p>
              <h2>{goHomeNote.title}</h2>
              <p>{goHomeNote.copy}</p>
              {goHomeNote.items.length > 0 && (
                <ul className="check-list compact-check-list">
                  {goHomeNote.items.map((item) => <li key={item}>{item}</li>)}
                </ul>
              )}
            </div>
          </article>
        </section>
      )}
      {!isPlannedLitter(litter) && primaryAction}
      <StickyMobileCta
        primaryHref={isArchived ? "/apply" : `/apply?litter=${encodeURIComponent(litter.slug)}`}
        primaryLabel="Apply for a Puppy"
        secondaryHref={availablePuppies.length ? "/puppies/available" : brand.sms}
        secondaryLabel={availablePuppies.length ? "Available" : "Text Us"}
      />
    </Layout>
  );
}
function PastPuppyGalleryPage({ litter }) {
  const gallery = litter.pastPuppyGallery;
  const currentLitterHref = `/litters/${litter.slug}`;
  const breedProgram = breedProfiles.find((breed) => breed.slug === litter.breedSlug);
  const waitlistName = breedProgram?.name || "breed";

  return (
    <Layout>
      <PageHero
        eyebrow={gallery.eyebrow || "Past Puppies"}
        title={gallery.title || `Past Puppies From ${litter.name}`}
        copy={gallery.summary}
        className="compact-page-hero past-puppy-gallery-hero"
      />
      <section className="content-section past-puppy-gallery-section">
        <ImageGallery
          images={gallery.images}
          label={`${litter.name} past puppy, ${gallery.ageLabel.toLowerCase()}`}
          className="past-puppy-photo-grid"
        />
        <p className="past-puppy-gallery-note">{gallery.disclaimer}</p>
      </section>
      <CTASection
        title={`Interested in a ${litter.name} puppy?`}
        copy={`Return to the current litter for puppy updates, or apply to join the ${waitlistName} waitlist.`}
        primaryHref={currentLitterHref}
        primaryLabel="View Current Litter"
        secondaryHref="/apply"
        secondaryLabel="Apply for a Puppy"
      />
      <StickyMobileCta
        primaryHref={currentLitterHref}
        primaryLabel="Current Litter"
        secondaryHref="/apply"
        secondaryLabel="Apply for a Puppy"
      />
    </Layout>
  );
}

function ParentDetailPage({ parent }) {
  const { currentLitters: relatedCurrentLitters, previousLitters: relatedPreviousLitters } = relatedLittersForParent(parent);
  const hasRelatedLitters = relatedCurrentLitters.length || relatedPreviousLitters.length;
  const breed = breedProfiles.find((item) => item.slug === parent.breedSlug);
  const roleLabel = parent.role === "stud" ? "Stud" : "Mama";
  const familyRole = parent.role === "stud" ? "stud" : "mama";
  const parentGallery = parent.photos?.length ? parent.photos : parent.mainPhoto ? [parent.mainPhoto] : [];
  const gallery = parent.slug === "waylon-jennings" ? [...new Set(parentGallery)] : parentGallery;

  return (
    <Layout>
      <PageHero
        eyebrow={`${roleLabel} Profile`}
        title={parent.name}
        copy={parent.description}
        image={parent.mainPhoto || images.doodles}
        className="parent-profile-hero"
      />
      <section className="content-section parent-profile-template">
        <article className="group-panel parent-snapshot-panel">
          <p className="eyebrow">Quick Snapshot</p>
          <h2>{parent.name} at a glance</h2>
          <p>{parent.description}</p>
          <dl className="details facts-wide parent-facts">
            <div><dt>Role</dt><dd>{roleLabel}</dd></div>
            <div><dt>Breed</dt><dd>{parent.breed}</dd></div>
            <div><dt>Weight</dt><dd>{parent.weight}</dd></div>
            <div><dt>Color</dt><dd>{parent.color}</dd></div>
            <div><dt>Coat</dt><dd>{parent.coat}</dd></div>
            <div><dt>Status</dt><dd>{parent.status}</dd></div>
          </dl>
        </article>
        <article className="group-panel parent-role-panel">
          <p className="eyebrow">Program Role</p>
          <h2>How {parent.name} fits the program</h2>
          <p>
            {parent.name} is part of the Red Ranch Dogs {breed?.name || parent.breed} program. This profile collects the details families ask about most: size, coat, color, personality notes, health testing, photos, and related litters.
          </p>
          <ul className="clean-list parent-profile-list">
            <li>{parent.name} is one of the {familyRole}s connected to our current and planned puppy program.</li>
            <li>Related litters are listed below when this parent dog has a current or planned pairing.</li>
            <li>Health and genetic testing details are shared when families or breeders need a closer look.</li>
          </ul>
        </article>
      </section>
      <section className="content-section parent-testing-section">
        <ParentRecordsCard parent={parent} />
      </section>
      <section className="content-section parent-gallery-section">
        <SectionHeader eyebrow="Photos" title={`${parent.name} photos`} copy={`A closer look at ${parent.name} from the Red Ranch Dogs program.`} />
        <ImageGallery images={gallery} label={`${parent.name} photo`} />
      </section>
      <section className="card-list parent-related-list">
        <SectionHeader eyebrow="Related Litters" title={`${parent.name}'s related litters`} />
        {hasRelatedLitters ? (
          <>
            {relatedCurrentLitters.map((litter) => <LitterCard litter={litter} key={litter.slug} />)}
            {relatedPreviousLitters.map(({ href, litter }) => (
              <PreviousLitterCard litter={litter} href={href} key={href} />
            ))}
          </>
        ) : (
          <p className="small-note">Ask us about current, planned, or previous pairings connected to this parent dog.</p>
        )}
      </section>
      <CTASection
        title={`Interested in ${parent.name}'s puppies?`}
        copy="Apply now or ask about current and upcoming litter timing, availability, and whether this program is the right fit for your family."
        primaryLabel="Apply for a Puppy"
        secondaryHref="/contact"
        secondaryLabel="Ask a Question"
      />
    </Layout>
  );
}

function PuppiesOverviewPage() {
  const [openBreedSlug, setOpenBreedSlug] = useState("");
  const availableNow = listedAvailablePuppies();
  const currentBreedGroups = plannedLitterBreedGroups
    .map((group) => ({
      ...group,
      copy: "",
      litters: currentLitterProfiles.filter((litter) => litter.breedSlug === group.slug)
    }))
    .filter((group) => group.litters.length);
  const ungroupedCurrentLitters = currentLitterProfiles.filter((litter) => !plannedLitterBreedGroups.some((group) => group.slug === litter.breedSlug));
  const puppyPathLinks = [
    {
      label: "Available Puppies",
      href: "/puppies/available",
      copy: "Puppies open to reserve right now."
    },
    {
      label: "Current Litters",
      href: "/puppies/current-litters",
      copy: "Litters growing now, grouped by breed."
    },
    {
      label: "Upcoming Litters",
      href: "/puppies/upcoming-litters",
      copy: "Planned pairings and expected timing."
    },
    {
      label: "Previous Litters",
      href: "/puppies/previous-litters",
      copy: "Past puppy pairings by breed and mama."
    },
    {
      label: "Goldendoodle Puppies",
      href: "/puppies/goldendoodle-puppies",
      copy: "Mini and petite family doodles."
    },
    {
      label: "Cavapoo Puppies",
      href: "/puppies/cavapoo-puppies",
      copy: "Small companion-focused puppies."
    },
    {
      label: "Bernedoodle Puppies",
      href: "/puppies/bernedoodle-puppies",
      copy: "Steady, people-focused family puppies."
    }
  ];
  const handleCurrentBreedToggle = (slug) => {
    const nextOpenBreedSlug = openBreedSlug === slug ? "" : slug;
    setOpenBreedSlug(nextOpenBreedSlug);
    scrollLitterBreedGroupIntoView(nextOpenBreedSlug, "puppies-overview");
  };

  return (
    <Layout>
      <PageHero
        eyebrow="Puppies"
        title="Puppies"
        copy="Start with available puppies, current litters, upcoming pairings, previous litters, or the breed page that fits your family."
      />
      <ListingStatusStrip
        items={[
          import.meta.env.CRM_SNAPSHOT && needsReview() ? { value: "Availability", label: "Being confirmed" } : { value: availableNow.length, label: `${availableNow.length === 1 ? "puppy" : "puppies"} available now` },
          { value: currentLitterProfiles.length, label: `${currentLitterProfiles.length === 1 ? "current litter" : "current litters"} growing now` },
          { value: "Waitlist", label: "families contacted first" }
        ]}
      />
      <section className="content-section puppy-hub-path-section">
        <SectionHeader
          eyebrow="Choose Your Path"
          title="Where do you want to look?"
          copy="Use these quick paths when you already know whether you want puppies available now, litters growing now, future timing, or breed details."
        />
        <OverviewPathGrid links={puppyPathLinks} />
      </section>
      <section className="content-section narrow puppy-overview-availability-section">
        <article className="group-panel puppy-overview-availability-card">
          <p className="eyebrow">Current Availability</p>
          <h2>{availableNow.length ? "Puppies are available now" : noAvailabilityTitle}</h2>
          <p>
            {availableNow.length
              ? "See each available puppy’s photos, litter, and go-home timing."
              : "When puppies are ready to reserve publicly, they will appear on the Available Puppies page."}
          </p>
          <div className="actions">
            <Link href="/puppies/available" className="button secondary">Check Availability</Link>
            <Link href="/apply" className="button primary">Apply for a Puppy</Link>
          </div>
        </article>
      </section>
      {currentLitterProfiles.length ? (
        <section className="upcoming-litter-groups listing-content-section puppy-overview-current-groups">
          <SectionHeader eyebrow="Growing Now" title="Current litters by breed" />
          {currentBreedGroups.map((group) => (
            <LitterBreedAccordionGroup
              countLabel={`${group.litters.length} ${group.litters.length === 1 ? "current litter" : "current litters"}`}
              detailLabel="Next go-home"
              detailValue={group.litters[0]?.goHomeDate || group.litters[0]?.goHome || "By litter"}
              group={group}
              isOpen={openBreedSlug === group.slug}
              key={group.slug}
              onToggle={() => handleCurrentBreedToggle(group.slug)}
              panelIdSuffix="puppies-overview"
            />
          ))}
          {ungroupedCurrentLitters.length > 0 && (
            <LitterBreedAccordionGroup
              countLabel={`${ungroupedCurrentLitters.length} ${ungroupedCurrentLitters.length === 1 ? "current litter" : "current litters"}`}
              detailLabel="Next go-home"
              detailValue={ungroupedCurrentLitters[0]?.goHomeDate || ungroupedCurrentLitters[0]?.goHome || "By litter"}
              group={{
                slug: "additional-puppies-overview-litters",
                eyebrow: "More Litters",
                copy: "",
                litters: ungroupedCurrentLitters
              }}
              isOpen={openBreedSlug === "additional-puppies-overview-litters"}
              onToggle={() => handleCurrentBreedToggle("additional-puppies-overview-litters")}
              panelIdSuffix="puppies-overview"
            />
          )}
        </section>
      ) : (
        <SmartEmptyState
          eyebrow="Current Litter Update"
          title="No current litters posted"
          copy="When puppies are growing now, this page will point families toward the right current litter page."
          primaryLabel="Apply for a Puppy"
          secondaryHref="/puppies/upcoming-litters"
          secondaryLabel="View Upcoming Litters"
        />
      )}
    </Layout>
  );
}

function OverviewPathGrid({ links }) {
  return (
    <div className="page-hub-path-grid">
      {links.map((link) => (
        <Link href={link.href} className="page-hub-path-card" key={link.href}>
          <span>
            <strong>{link.label}</strong>
            {link.copy && <small>{link.copy}</small>}
          </span>
          <ArrowRight aria-hidden="true" size={22} />
        </Link>
      ))}
    </div>
  );
}

function ParentsDirectoryPage({ role }) {
  const filteredParents = publicParentProfiles.filter((parent) => {
    const roleMatch = role ? parent.role === role : true;
    return roleMatch;
  });
  const title = role === "mama" ? "Mamas" : role === "stud" ? "Studs" : "Parent Dogs";
  const heroCopy = role === "mama"
    ? "Meet the mamas behind the Red Ranch Dogs program, organized by breed, size, coat, photos, and related litters."
    : role === "stud"
      ? "Meet the studs behind the Red Ranch Dogs program, organized by breed, size, coat, photos, and related litters."
      : "Meet the mamas and studs behind the Red Ranch Dogs program, including breed, size, traits, photos, and related litters.";

  return (
    <Layout>
      <PageHero eyebrow="Parents" title={title} copy={heroCopy} />
      <ParentDirectoryNav />
      <section className="tile-grid three parent-directory-grid">
        {filteredParents.length ? filteredParents.map((parent) => <ParentCard parent={parent} key={parent.slug} />) : <p className="small-note">Ask us which parent dogs are connected to current and planned Red Ranch Dogs litters.</p>}
      </section>
    </Layout>
  );
}

function BreedParentDirectoryPage({ breedSlug }) {
  const breed = breedProfiles.find((item) => item.slug === breedSlug);
  const filteredParents = publicParentProfiles.filter((parent) => parent.breedSlug === breedSlug);

  return (
    <Layout>
      <PageHero eyebrow="Parents" title={`${breed?.name || "Breed"} Parents`} copy="Meet the parent dogs in this part of the Red Ranch Dogs program, with profile details, traits, photos, and related litters." />
      <ParentDirectoryNav />
      <section className="tile-grid three parent-directory-grid">
        {filteredParents.length ? filteredParents.map((parent) => <ParentCard parent={parent} key={parent.slug} />) : <p className="small-note">Ask us which parent dogs are connected to this breed program.</p>}
      </section>
    </Layout>
  );
}

function ProcessOverviewPage() {
  const processLinks = primaryNav.find((item) => item.label === "Getting Your Puppy").links;
  const processPathLinks = processLinks.map((link) => {
    const copyByHref = {
      "/process/how-it-works": "Application, deposit, updates, picks, and go-home timing.",
      "/process/pricing": "Deposits, puppy pricing, payment timing, and what is included.",
      "/process/application-and-waitlist": "Understand deposits, breed order, picks, passing, and current positions.",
      "/puppies/what-comes-with-your-puppy": "A clear look at starter guidance, records, and go-home support.",
      "/process/pickup-and-delivery": "Pickup day, ride-home guidance, and travel coordination."
    };

    return {
      ...link,
      copy: copyByHref[link.href] || "Open this process guide."
    };
  });

  return (
    <ProcessPageTemplate
      eyebrow="Getting Your Puppy"
      title="From application to go-home day"
      copy="Follow the five parts of the Red Ranch Dogs puppy journey, with the details you need at each step."
      stats={processOverviewStats}
    >
      <section className="content-section page-hub-path-section process-overview-path-section">
        <SectionHeader
          eyebrow="Your Puppy Journey"
          title="Start where you are"
          copy="Each guide gives you the essentials and points clearly to what comes next."
        />
        <OverviewPathGrid links={processPathLinks} />
      </section>
      <CTASection
        title="Ready to take the next step?"
        copy="The application goes directly to our team so we can help with breed fit, availability, and timing."
        primaryHref="/apply"
        primaryLabel="Apply for a Puppy"
        secondaryHref="/puppies/current-litters"
        secondaryLabel="View Current Litters"
        className="process-overview-cta"
      />
    </ProcessPageTemplate>
  );
}

function PickupDeliveryPage() {
  return (
    <ProcessPageTemplate
      title="Puppy Pickup and Delivery"
      heroClassName="streamlined-process-hero"
    >
      <StreamlinedProcessList items={pickupDeliveryCards} label="Pickup and delivery overview" />
      <section className="content-section pickup-day-basics-section" id="photos-and-pickup">
        <SectionHeader eyebrow="Pickup Day" title="Go-home basics" copy="The exact appointment details are confirmed by litter, but families can expect these same practical pickup reminders." />
        <p>Looking for your puppy’s photos? Choose your litter from <Link href="/puppies/current-litters">current litters</Link> or the <Link href="/puppies/previous-litters">previous litter photo archives</Link>.</p>
        <CompactTextCardGrid columns="four" className="go-home-guidance-grid" items={goHomeDayGuidanceCards} />
      </section>
      <CTASection
        title="Ready to start the puppy journey?"
        copy="Apply now and we will help you understand breed fit, timing, and availability."
        primaryHref="/apply"
        primaryLabel="Apply for a Puppy"
        secondaryHref="/process/how-it-works"
        secondaryLabel="Review How It Works"
      />
    </ProcessPageTemplate>
  );
}

function GuardianOpportunitiesPage() {
  const currentGuardianOpportunities = publicPuppyProfiles
    .filter(isOpenGuardianOpportunity)
    .sort(sortGuardianOpportunities);

  return (
    <Layout>
      <PageHero eyebrow="Guardian Program" title="Current Guardian Opportunities" copy="Openings are shared when Red Ranch Dogs is looking for the right local guardian family fit." />
      <ListingStatusStrip items={guardianOpportunityStats} className="process-status-strip" />
      {currentGuardianOpportunities.length > 0 && (
        <section className="guardian-opportunity-list" aria-label="Current guardian opportunities">
          {currentGuardianOpportunities.map((puppy) => {
            const opportunity = puppy.guardianOpportunity || {};
            const details = [
              ["Litter", puppy.litter],
              ["Breed", puppy.breed],
              ["Gender", puppy.gender],
              ["Expected Size", puppy.estimatedAdultWeight],
              ["Program Role", opportunity.programRole],
              ["Placement", opportunity.placementStatus]
            ].filter(([, value]) => Boolean(value));

            return (
              <article className="guardian-opportunity-card" key={puppy.slug}>
                <figure className="guardian-opportunity-photo">
                  {puppy.mainPhoto ? (
                    <img src={puppy.mainPhoto} alt={`${puppy.name} from ${puppy.litter}`} loading="lazy" />
                  ) : (
                    <ImagePlaceholder label={`${puppy.name} photo`} />
                  )}
                  <figcaption>{puppy.name}</figcaption>
                </figure>
                <div className="guardian-opportunity-body">
                  <div className="card-kicker-row">
                    <p className="eyebrow">Guardian Opportunity</p>
                    <span className="status-badge status-guardian-candidate">{opportunity.badge || "Local Fit"}</span>
                  </div>
                  <h2>{puppy.name}</h2>
                  <p>
                    {opportunity.summary || `${puppy.name} is a female from the ${puppy.litter} litter being considered for a local guardian family.`}
                  </p>
                  <dl className="details compact-details">
                    {details.map(([label, value]) => (
                      <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
                    ))}
                  </dl>
                  <p className="small-note">{opportunity.bestFit || "Best fit: a loving home near Salado with a fenced yard, clear communication, and comfort staying connected with Red Ranch Dogs."}</p>
                  <div className="puppy-card-actions">
                    <Link href="/guardian-program/application" className="button primary">Guardian Application</Link>
                    <Link href={`/puppies/${puppy.slug}`} className="button secondary">Meet {puppy.name}</Link>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}
      {currentGuardianOpportunities.length === 0 && (
        <SmartEmptyState
          eyebrow="Guardian Update"
          title="No current guardian openings are posted."
          copy="Guardian opportunities are only shown when a specific future mama or stud is actively looking for the right local family fit."
          steps={[
            "Read the guardian program expectations.",
            "Apply early if you are local and interested.",
            "We will follow up when timing, dog, distance, and family fit line up."
          ]}
          primaryHref="/guardian-program/application"
          primaryLabel="Guardian Application"
          secondaryHref="/guardian-program/faq"
          secondaryLabel="Guardian FAQ"
        />
      )}
      <CompactTextCardGrid items={guardianOpportunityCards} />
      <CTASection
        title="Interested in future guardian opportunities?"
        copy="Submit the guardian application now so we can learn about your family and follow up when the right fit opens."
        primaryHref="/guardian-program/application"
        primaryLabel="Guardian Application"
        secondaryHref="/guardian-program/faq"
        secondaryLabel="Guardian FAQ"
      />
    </Layout>
  );
}

function ReproductiveServicesPage() {
  return (
    <Layout>
      <PageHero eyebrow="Stud Services" title="Reproductive Services" copy="Stud service timing, records, and coordination for breeder inquiries." />
      <CompactTextCardGrid items={reproductiveServiceCards} className="stud-service-steps" />
      <CTASection
        title="Ready to ask about stud services?"
        copy="Send a short inquiry about stud fit, timing, AI, or shipping."
        primaryHref="/stud-services#stud-inquiry"
        primaryLabel="Start Stud Inquiry"
        secondaryHref="/stud-services/our-studs"
        secondaryLabel="View Studs"
      />
    </Layout>
  );
}

function GuardianFaqPage() {
  return (
    <Layout>
      <PageHero eyebrow="Guardian Program" title="Guardian Program FAQ" copy="Common questions about guardian families, distance from Salado, timing, communication, and ownership transfer." />
      <section className="faq-list">
        {guardianProgram.faqs.map(([question, answer], index) => (
          <details key={question} open={index === 0}>
            <summary>{question}</summary>
            <p>{answer}</p>
          </details>
        ))}
      </section>
    </Layout>
  );
}

function AboutOverviewPage() {
  const aboutLinks = [
    {
      label: "Our Family",
      href: "/about/our-family",
      copy: "Meet Cal, Adam, and the family story behind Red Ranch Dogs."
    },
    {
      label: "Meet the Team",
      href: "/about/meet-the-team",
      copy: "The people helping with puppy care, photos, updates, and daily details."
    },
    {
      label: "Reviews",
      href: "/about/reviews",
      copy: "Read what Red Ranch families have shared after bringing puppies home."
    },
    {
      label: "Contact",
      href: "/contact",
      copy: "Ask about puppies, timing, applications, or which path fits your family."
    }
  ];

  return (
    <Layout>
      <PageHero
        eyebrow="About"
        title="About Red Ranch Dogs"
        copy="Meet the family and team behind Red Ranch Dogs."
        className="compact-page-hero about-overview-hero"
      />
      <section className="content-section page-hub-path-section about-overview-path-section">
        <SectionHeader
          eyebrow="Start Here"
          title="Get to know Red Ranch"
        />
        <OverviewPathGrid links={aboutLinks} />
      </section>
      <section className="content-section narrow about-overview-note-section">
        <article className="group-panel about-overview-note">
          <p className="eyebrow">Family-Run in Salado</p>
          <h2>Family-raised puppies and clear communication.</h2>
          <p>We focus on thoughtful matching and practical support before and after go-home day.</p>
          <div className="actions">
            <Link href="/about/reviews" className="button secondary">Read Reviews</Link>
            <Link href="/contact" className="button primary">Contact Us</Link>
          </div>
        </article>
      </section>
    </Layout>
  );
}

function PuppyFinderRouteNav({ mode, breedSlug = litterBrowserBreeds[0].slug }) {
  const links = [
    { mode: "available", label: "Available Now", href: `/puppies/available?breed=${encodeURIComponent(breedSlug)}` },
    { mode: "current", label: "Current Litters", href: litterBrowserHref("current", breedSlug) },
    { mode: "upcoming", label: "Upcoming Litters", href: litterBrowserHref("upcoming", breedSlug) }
  ];

  return (
    <nav className="puppy-finder-route-nav" aria-label="Find your puppy">
      {links.map((link) => (
        <Link
          aria-current={mode === link.mode ? "page" : undefined}
          className={mode === link.mode ? "is-active" : ""}
          href={link.href}
          key={link.mode}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}

function PuppyBreedSelector({ selectedBreed, selectBreed, handleKeyDown, tabRefs, idPrefix, panelId }) {
  return (
    <div className="puppy-breed-selector">
      <h2 id={`${idPrefix}-heading`}>Choose a breed</h2>
      <div className="litter-browser-tabs" role="tablist" aria-labelledby={`${idPrefix}-heading`}>
        {litterBrowserBreeds.map((breed, index) => {
          const selected = breed.slug === selectedBreed.slug;
          return (
            <button
              aria-controls={panelId}
              aria-selected={selected}
              className={selected ? "is-active" : ""}
              id={`${idPrefix}-${breed.slug}`}
              key={breed.slug}
              onClick={() => selectBreed(breed.slug)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              ref={(node) => { tabRefs.current[index] = node; }}
              role="tab"
              tabIndex={selected ? 0 : -1}
              type="button"
            >
              {breed.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function OtherBreedActions({ mode, selectedBreed }) {
  return (
    <div className="litter-browser-other-breeds" aria-label="Explore other breeds">
      {litterBrowserBreeds.filter((breed) => breed.slug !== selectedBreed.slug).map((breed) => (
        <Link
          className="button secondary litter-browser-breed-action"
          href={mode === "available" ? `/puppies/available?breed=${encodeURIComponent(breed.slug)}` : litterBrowserHref(mode, breed.slug)}
          key={breed.slug}
        >
          Browse {breed.label} <ChevronRight aria-hidden="true" size={20} />
        </Link>
      ))}
    </div>
  );
}

function AvailablePuppyBrowser({ puppies }) {
  const [selectedBreedSlug, setSelectedBreedSlug] = useState(() => litterBrowserSlugFromUrl());
  const tabRefs = useRef([]);
  const selectedBreed = litterBrowserBreeds.find((breed) => breed.slug === selectedBreedSlug) || litterBrowserBreeds[0];
  const selectedPuppies = puppies.filter((puppy) => puppy.breedSlug === selectedBreed.slug);
  const litterGroups = [...new Set(selectedPuppies.map((puppy) => puppy.litterSlug))].map((slug) => {
    const litter = litterProfileBySlug.get(slug);
    const puppies = selectedPuppies.filter((puppy) => puppy.litterSlug === slug);
    return {
      id: `available-${slug}`,
      slug,
      name: litter?.name || puppies[0].litter || "Puppies",
      goHome: litter?.goHomeDate || litter?.goHome,
      puppies
    };
  });
  const firstPuppyWithPhoto = litterGroups.flatMap((group) => group.puppies).find((puppy) => puppy.mainPhoto || puppy.image);

  useEffect(() => {
    const syncSelection = () => setSelectedBreedSlug(litterBrowserSlugFromUrl());
    window.addEventListener("popstate", syncSelection);
    return () => window.removeEventListener("popstate", syncSelection);
  }, []);

  const selectBreed = (slug, focus = false) => {
    if (slug === selectedBreedSlug) return;
    window.history.pushState({}, "", `/puppies/available?breed=${encodeURIComponent(slug)}`);
    setSelectedBreedSlug(slug);
    if (focus) window.requestAnimationFrame(() => tabRefs.current[litterBrowserBreeds.findIndex((breed) => breed.slug === slug)]?.focus());
  };

  const handleKeyDown = (event, index) => {
    let nextIndex = index;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % litterBrowserBreeds.length;
    else if (event.key === "ArrowLeft") nextIndex = (index - 1 + litterBrowserBreeds.length) % litterBrowserBreeds.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = litterBrowserBreeds.length - 1;
    else return;
    event.preventDefault();
    selectBreed(litterBrowserBreeds[nextIndex].slug, true);
  };

  const listing = (
    <section className="available-puppy-browser" aria-label="Available puppies by breed">
      <PuppyFinderRouteNav mode="available" breedSlug={selectedBreed.slug} />
      <PuppyBreedSelector
        selectedBreed={selectedBreed}
        selectBreed={selectBreed}
        handleKeyDown={handleKeyDown}
        tabRefs={tabRefs}
        idPrefix="available-puppy-tab"
        panelId="available-puppy-panel"
      />
      <div aria-labelledby={`available-puppy-tab-${selectedBreed.slug}`} className="litter-browser-panel" id="available-puppy-panel" key={selectedBreed.slug} role="tabpanel">
        {!puppies.length ? <AvailablePuppyEmptyHub /> : selectedPuppies.length ? (
          <>
            <nav className="available-litter-jumps" aria-labelledby="available-litter-jump-title">
              <h2 id="available-litter-jump-title">Jump to a litter</h2>
              {litterGroups.map(({ id, slug, name, goHome, puppies: groupPuppies }) => (
                <div key={id}>
                  <a href={`#${id}`}>
                    <strong>{name}</strong>
                    <span>{groupPuppies.length} available</span>
                    {goHome && <small>Go home {goHome}</small>}
                  </a>
                  <Link href={`/apply?litter=${encodeURIComponent(slug)}`} className="button primary">Apply for this litter</Link>
                </div>
              ))}
            </nav>
            {litterGroups.map(({ id, name, puppies: groupPuppies }) => (
              <section aria-labelledby={id} className="available-litter-group" key={id}>
                <h2 id={id} tabIndex={-1}>{name}</h2>
                <div className="available-puppy-card-list">
                  {groupPuppies.map((puppy) => (
                    <PuppyCard
                      key={puppy.slug || puppy.name}
                      puppy={puppy}
                      variant="available"
                      photoLoading={puppy === firstPuppyWithPhoto ? "eager" : "lazy"}
                    />
                  ))}
                </div>
              </section>
            ))}
          </>
        ) : (
          <div className="litter-browser-empty">
            {import.meta.env.CRM_SNAPSHOT && needsReview()
              ? <h2>{reviewMessage}</h2>
              : <h2>No {selectedBreed.breedName} puppies are listed as available right now.</h2>}
            <p>You’re viewing {selectedBreed.label}. Explore another breed below.</p>
            <OtherBreedActions mode="available" selectedBreed={selectedBreed} />
            <Link className="litter-browser-next-link" href={litterBrowserHref("upcoming", selectedBreed.slug)}>View upcoming {selectedBreed.breedName} litters <ChevronRight aria-hidden="true" size={18} /></Link>
          </div>
        )}
      </div>
    </section>
  );

  return (
    <>
      {listing}
      {puppies.length > 0 && (
        litterGroups.length === 1
          ? <StickyApplyBar href={`/apply?litter=${encodeURIComponent(litterGroups[0].slug)}`} label="Apply for this litter" />
          : <StickyApplyBar label="General application" />
      )}
    </>
  );
}

function AvailablePuppyEmptyHub() {
  const historicalPuppy = publicPuppyProfiles.find((puppy) => puppy.slug === "ridge") || publicPuppyProfiles.find((puppy) => puppy.name === "Ridge");
  const upcomingPairing = plannedLitterProfiles[0];
  const mama = parentProfiles.find((parent) => parent.slug === upcomingPairing?.mamaSlug);
  const stud = parentProfiles.find((parent) => parent.slug === upcomingPairing?.studSlug);
  const hasCurrentLitters = currentLitterProfiles.length > 0;

  return (
    <section className="available-empty-hub">
      <p className="available-empty-statement">{import.meta.env.CRM_SNAPSHOT && needsReview() ? reviewMessage : "No puppies are listed as available right now."}</p>
      <div className="available-empty-heading">
        <p className="eyebrow">Keep exploring</p>
        <h2>Two ways to explore</h2>
      </div>
      <div className="available-empty-paths">
        <article className="available-empty-path-card">
          <figure>
            {historicalPuppy?.mainPhoto ? <img src={historicalPuppy.mainPhoto} alt="Red Ranch Goldendoodle puppy" {...historicalPuppy.listingPhotoSize} loading="eager" style={{ "--preview-position": availableEmptyPuppyFocalPoints[historicalPuppy.slug] }} /> : <ImagePlaceholder label="Red Ranch puppy" />}
          </figure>
          <div>
            <h3>Current Litters</h3>
            <p>{hasCurrentLitters ? "Meet the litters growing up here." : "No current litters are posted at the moment."}</p>
            <Link href={litterBrowserHref("current", currentLitterProfiles[0]?.breedSlug || "cavapoo-puppies")} className="button primary available-empty-path-action">View current litters <ChevronRight aria-hidden="true" size={20} /></Link>
          </div>
        </article>
        <article className="available-empty-path-card">
          <figure className="available-empty-pairing">
            {mama?.mainPhoto && <img src={mama.mainPhoto} alt={`${mama.name}, mama for ${upcomingPairing.name}`} {...mama.listingPhotoSize} loading={historicalPuppy?.mainPhoto ? "lazy" : "eager"} style={{ "--preview-position": litterBrowserParentFocalPoints[mama.slug], ...(mama.slug === "mabel" ? mabelPortraitStyle : {}) }} />}
            {stud?.mainPhoto && <img src={stud.mainPhoto} alt={`${stud.name}, stud for ${upcomingPairing.name}`} {...stud.listingPhotoSize} loading={historicalPuppy?.mainPhoto || mama?.mainPhoto ? "lazy" : "eager"} style={{ "--preview-position": litterBrowserParentFocalPoints[stud.slug] }} />}
            <figcaption>{upcomingPairing?.name || "Upcoming pairing"}</figcaption>
          </figure>
          <div>
            <h3>Upcoming Litters</h3>
            <p>Explore verified pairings and estimated timing.</p>
            <Link href={litterBrowserHref("upcoming", upcomingPairing?.breedSlug || "goldendoodle-puppies")} className="button primary available-empty-path-action">View upcoming litters <ChevronRight aria-hidden="true" size={20} /></Link>
          </div>
        </article>
      </div>
      <div className="available-empty-note">
        <p>{hasCurrentLitters ? "A current litter may already have families waiting." : "Planning ahead for a future puppy?"}</p>
        <Link href="/process/application-and-waitlist">How our waitlist works <ChevronRight aria-hidden="true" size={18} /></Link>
      </div>
    </section>
  );
}

const listingApplyAction = <Link href="/apply" className="button primary">Apply</Link>;

function AvailablePuppiesPage() {
  const fixturePuppy = import.meta.env.DEV && !import.meta.env.CRM_SNAPSHOT && new window.URLSearchParams(window.location.search).get("fixture") === "populated"
    ? publicPuppyProfiles.find((puppy) => puppy.name === "Ridge")
    : null;
  const availableNow = fixturePuppy ? [{
    ...fixturePuppy,
    name: "Layout fixture",
    description: "Illustrative local fixture for layout verification only.",
    availabilityNote: "Illustrative local fixture for layout verification only.",
    personalityNote: "Illustrative local fixture for layout verification only.",
    status: "Available"
  }] : listedAvailablePuppies();
  const listingSummary = fixturePuppy ? "" : availableListingSummary(availableNow, litterProfileBySlug);

  return (
    <BuyerPageTemplate
      eyebrow="Available Puppies"
      title="Find Your Puppy"
      copy={availableNow.length ? "These puppies are looking for their families now. Browse puppies currently open for reservation." : "Start with current availability, growing litters, or upcoming pairings."}
      note={listingSummary}
      actions={availableNow.length ? listingApplyAction : null}
      heroClassName="compact-page-hero buyer-page-hero litter-browser-hero puppy-finder-hero"
    >
      <AvailablePuppyBrowser puppies={availableNow} />
      {availableNow.length > 0 && (
          <CTASection
            title="Ready to ask about a puppy?"
            copy="Apply and tell us which puppy caught your eye."
            primaryLabel="Apply for a Puppy"
            secondaryHref={brand.sms}
            secondaryLabel="Text Us"
            className="available-puppy-path-cta"
          />
      )}
    </BuyerPageTemplate>
  );
}

function firstLitterBrowserBreedSlug(litters) {
  return litterBrowserBreeds.find((breed) => litters.some((litter) => litter.breedSlug === breed.slug))?.slug
    || litterBrowserBreeds[0].slug;
}

function litterBrowserSlugFromUrl(defaultSlug = litterBrowserBreeds[0].slug) {
  const requested = new window.URLSearchParams(window.location.search).get("breed");
  return litterBrowserBreeds.some((breed) => breed.slug === requested)
    ? requested
    : defaultSlug;
}

function litterBrowserHref(mode, breedSlug) {
  return `/puppies/${mode === "current" ? "current-litters" : "upcoming-litters"}?breed=${encodeURIComponent(breedSlug)}`;
}

function LitterBrowseCard({ availabilityOverride = "", litter, mama, stud, image, photoLoading }) {
  const route = `/litters/${litter.slug}`;
  const isMaisieWyatt = litter.slug === "maisie-wyatt-2026";
  const litterPuppies = puppiesForLitter(litter);
  const availability = availabilityOverride === "Reserved"
    ? { label: "Fully reserved", tone: "reserved" }
    : litterCardAvailability(litter, litterPuppies, litterAvailabilityLabel(litter, litterPuppies));
  const timing = litter.birthConfirmed ? litter.birthDate : isPlannedLitter(litter)
    ? litter.expectedTiming || litter.delivery || litter.birthDate
    : litter.expectedTiming || litter.birthDate;
  const goHome = litter.goHomeDate || litter.goHome;
  const price = availability.tone === "reserved" ? null : litterCardPrice(litter, litterPuppies);

  return (
    <article className={`litter-browser-card has-availability-banner is-${availability.tone}`}>
      <LitterAvailabilityBanner availability={availability} />
      {mama?.mainPhoto && stud?.mainPhoto ? (
        <figure className="litter-browser-pairing" aria-label={`${litter.name} parent pairing`}>
          <div className={isMaisieWyatt && mama.slug === "maisie" ? "maisie-litter-portrait-crop" : undefined}><img src={mama.mainPhoto} alt={`${mama.name}, mama for ${litter.name}`} {...mama.listingPhotoSize} loading={photoLoading} style={{ "--litter-image-position": litterBrowserParentFocalPoints[mama.slug] || "50% 35%", ...(mama.slug === "mabel" ? mabelPortraitStyle : {}) }} /><figcaption style={mama.slug === "mabel" ? mabelCaptionStyle : undefined}>{mama.name}</figcaption></div>
          <div><img src={stud.mainPhoto} alt={`${stud.name}, stud for ${litter.name}`} {...stud.listingPhotoSize} loading="lazy" style={{ "--litter-image-position": litterBrowserParentFocalPoints[stud.slug] || "50% 35%" }} /><figcaption>{stud.name}</figcaption></div>
        </figure>
      ) : image ? (
        <img className="litter-browser-image" src={image} alt={litter.imageAlt || `${litter.name} parent pairing`} {...litter.listingPhotoSize} loading={photoLoading} />
      ) : (
        <ImagePlaceholder label="Litter photo" />
      )}
      <div className="litter-browser-card-body">
        {!isCurrentLitter(litter) && <div className="litter-browser-card-status">
          <span>{litter.birthConfirmed && isPlannedLitter(litter) ? "Upcoming Litter" : litter.status || "Litter"}</span>
        </div>}
        <div className={`litter-price-heading${price ? " has-price" : ""}`}>
          <div className="litter-price-heading-text">
            <h2>{litter.name}</h2>
            <p className="litter-browser-breed">{litter.breed}</p>
            <LitterTheme theme={litter.theme} />
          </div>
          <LitterCardPrice price={price} />
        </div>
        <dl className="litter-browser-facts">
          {timing && <div><dt>{litter.birthConfirmed ? "Birth Date" : isPlannedLitter(litter) ? "Expected" : "Timing"}</dt><dd>{timing}</dd></div>}
          {goHome && <div><dt>Go home</dt><dd>{goHome}</dd></div>}
          {(isMaisieWyatt || litter.slug === "luna-rose-sundance-december-2026") && litter.expectedSize && <div><dt>Expected adult size</dt><dd>{litter.expectedSize}</dd></div>}
        </dl>
        <Link href={route} className="button primary litter-browser-card-action">{availability.tone === "reserved" ? "View litter updates" : "View litter"}</Link>
      </div>
    </article>
  );
}

function LitterBrowserEmptyState({ mode, breed, allCurrentEmpty = false }) {
  const hasUpcoming = plannedLitterProfiles.some((litter) => litter.breedSlug === breed.slug);
  const currentCanShowUpcoming = mode === "current" && hasUpcoming;
  const upcomingCanShowCurrent = mode === "upcoming" && currentLitterProfiles.some((litter) => litter.breedSlug === breed.slug);
  const firstUpcomingBreedSlug = plannedLitterProfiles[0]?.breedSlug || breed.slug;
  const actionHref = allCurrentEmpty
    ? litterBrowserHref("upcoming", firstUpcomingBreedSlug)
    : currentCanShowUpcoming
    ? litterBrowserHref("upcoming", breed.slug)
    : "/process/application-and-waitlist";

  return (
    <div className="litter-browser-empty">
      <h2>{allCurrentEmpty ? "No current litters are listed right now." : `No ${mode} ${breed.breedName} litters are listed right now.`}</h2>
      {allCurrentEmpty ? <p>Explore upcoming pairings and estimated timing.</p> : (
        <>
          <p>You’re viewing {breed.label}. Explore another breed below.</p>
          <OtherBreedActions mode={mode} selectedBreed={breed} />
        </>
      )}
      <Link href={actionHref} className={allCurrentEmpty ? "button primary litter-browser-empty-link" : "litter-browser-next-link"}>
        {allCurrentEmpty ? "View upcoming litters" : currentCanShowUpcoming ? `View upcoming ${breed.breedName} litters` : `See the ${breed.breedName} waitlist process`}
        {!allCurrentEmpty && <ChevronRight aria-hidden="true" size={18} />}
      </Link>
      {upcomingCanShowCurrent && (
        <Link href={litterBrowserHref("current", breed.slug)} className="litter-browser-next-link">
          View current {breed.breedName} litters <ChevronRight aria-hidden="true" size={18} />
        </Link>
      )}
    </div>
  );
}

function LitterBrowser({ mode }) {
  const litters = mode === "current" ? currentLitterProfiles : plannedLitterProfiles;
  // No breed query: upcoming opens on the first tab that has litters. Query params still win.
  const defaultBreedSlug = mode === "upcoming" ? firstLitterBrowserBreedSlug(litters) : litterBrowserBreeds[0].slug;
  const [selectedBreedSlug, setSelectedBreedSlug] = useState(() => litterBrowserSlugFromUrl(defaultBreedSlug));
  const tabRefs = useRef([]);
  const selectedBreed = litterBrowserBreeds.find((breed) => breed.slug === selectedBreedSlug) || litterBrowserBreeds[0];
  const selectedLitters = litters.filter((litter) => litter.breedSlug === selectedBreed.slug).map((litter) => ({
    litter,
    mama: parentProfiles.find((parent) => parent.slug === litter.mamaSlug),
    stud: parentProfiles.find((parent) => parent.slug === litter.studSlug),
    image: litterCardPhoto(litter)
  }));
  const firstLitterWithPhoto = mode === "current" && selectedLitters.find(({ mama, stud, image }) => (mama?.mainPhoto && stud?.mainPhoto) || image);
  const allCurrentEmpty = mode === "current" && currentLitterProfiles.length === 0;
  const developmentFixture = import.meta.env.DEV
    ? new window.URLSearchParams(window.location.search).get("fixture")
    : "";

  useEffect(() => {
    const syncSelection = () => setSelectedBreedSlug(litterBrowserSlugFromUrl(defaultBreedSlug));
    window.addEventListener("popstate", syncSelection);
    return () => window.removeEventListener("popstate", syncSelection);
  }, [defaultBreedSlug]);

  const selectBreed = (slug, { focus = false } = {}) => {
    if (slug === selectedBreedSlug) return;
    window.history.pushState({}, "", litterBrowserHref(mode, slug));
    setSelectedBreedSlug(slug);
    if (focus) {
      window.requestAnimationFrame(() => tabRefs.current[litterBrowserBreeds.findIndex((breed) => breed.slug === slug)]?.focus());
    }
  };

  const handleTabKeyDown = (event, index) => {
    let nextIndex = index;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % litterBrowserBreeds.length;
    else if (event.key === "ArrowLeft") nextIndex = (index - 1 + litterBrowserBreeds.length) % litterBrowserBreeds.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = litterBrowserBreeds.length - 1;
    else return;
    event.preventDefault();
    selectBreed(litterBrowserBreeds[nextIndex].slug, { focus: true });
  };

  return (
    <section className="litter-browser" aria-label={`${mode === "current" ? "Current" : "Upcoming"} litters by breed`}>
      <PuppyFinderRouteNav mode={mode} breedSlug={selectedBreed.slug} />
      <PuppyBreedSelector
        selectedBreed={selectedBreed}
        selectBreed={selectBreed}
        handleKeyDown={handleTabKeyDown}
        tabRefs={tabRefs}
        idPrefix={`litter-tab-${mode}`}
        panelId={`litter-panel-${mode}`}
      />
      <div
        aria-labelledby={`litter-tab-${mode}-${selectedBreed.slug}`}
        className="litter-browser-panel"
        id={`litter-panel-${mode}`}
        key={`${mode}-${selectedBreed.slug}`}
        role="tabpanel"
      >
        {developmentFixture === "loading" ? (
          <div className="litter-browser-load-state" role="status">Loading {selectedBreed.breedName} litters…</div>
        ) : developmentFixture === "error" ? (
          <div className="litter-browser-load-state is-error" role="alert">We could not load {selectedBreed.breedName} litters right now.</div>
        ) : selectedLitters.length ? (
          <div className="litter-browser-list">
            {selectedLitters.map((card) => (
              <LitterBrowseCard
                availabilityOverride={developmentFixture === "all-matched" ? "Reserved" : ""}
                key={card.litter.slug}
                {...card}
                photoLoading={card === firstLitterWithPhoto ? "eager" : "lazy"}
              />
            ))}
          </div>
        ) : (
          <LitterBrowserEmptyState allCurrentEmpty={allCurrentEmpty} breed={selectedBreed} mode={mode} />
        )}
      </div>
    </section>
  );
}

function CurrentLittersPage() {
  return (
    <BuyerPageTemplate eyebrow="Puppies" title="Current Litters" copy={currentLitterProfiles.length ? "See current litters by breed, including timing and availability." : "No current litters are posted at the moment. Explore upcoming pairings by breed."} actions={listingApplyAction} heroClassName="compact-page-hero buyer-page-hero litter-browser-hero" showMobileApply>
      <LitterBrowser mode="current" />
    </BuyerPageTemplate>
  );
}

function UpcomingLittersPage() {
  return (
    <BuyerPageTemplate eyebrow="Puppies" title="Upcoming Litters" copy="See planned pairings and timing by breed." actions={listingApplyAction} heroClassName="compact-page-hero buyer-page-hero litter-browser-hero" showMobileApply>
      <LitterBrowser mode="upcoming" />
    </BuyerPageTemplate>
  );
}

function scrollLitterBreedGroupIntoView(slug, panelIdSuffix) {
  if (!slug) return;

  window.setTimeout(() => {
    document.getElementById(`${slug}-${panelIdSuffix}-heading`)
      ?.closest(".upcoming-litter-group")
      ?.scrollIntoView({ behavior: scrollBehaviorForPreference("smooth"), block: "start" });
  }, 80);
}

function idSafe(value = "section") {
  return String(value)
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "section";
}

function LitterBreedAccordionGroup({ countLabel, detailLabel, detailValue, group, isOpen, onToggle, panelIdSuffix, showAvailabilityNote = true }) {
  const panelId = `${group.slug}-${panelIdSuffix}-panel`;
  const headingId = `${group.slug}-${panelIdSuffix}-heading`;

  return (
    <section className={`upcoming-litter-group${isOpen ? " is-open" : ""}`} aria-labelledby={headingId}>
      <button
        aria-controls={panelId}
        aria-expanded={isOpen}
        className="upcoming-breed-toggle"
        onClick={onToggle}
        type="button"
      >
        <span className="upcoming-breed-toggle-copy">
          <span className="eyebrow">{countLabel}</span>
          <strong id={headingId}>{group.eyebrow}</strong>
          <span>{detailLabel}: {detailValue}</span>
        </span>
        <ChevronDown aria-hidden="true" className="upcoming-breed-toggle-icon" size={24} />
      </button>
      {isOpen && (
        <div className="upcoming-litter-panel" id={panelId}>
          {group.copy && <p>{group.copy}</p>}
          <div className="upcoming-litter-card-list">
            {group.litters.map((litter) => <LitterCard litter={litter} key={litter.slug || litter.name} showAvailabilityNote={showAvailabilityNote} />)}
          </div>
        </div>
      )}
    </section>
  );
}

function previousLitterMamaName(litter) {
  const sourceName = litter.parentPhotos?.[0]?.name || litter.parents || litter.name || "Mama";
  return sourceName
    .split("+")[0]
    .split(",")[0]
    .replace(/\s+\d+$/g, "")
    .trim() || "Mama";
}

function groupPreviousLittersByMama(litters) {
  return litters.reduce((groups, item) => {
    const mamaName = previousLitterMamaName(item.litter);
    const existingGroup = groups.find((group) => group.mamaName === mamaName);

    if (existingGroup) {
      existingGroup.litters.push(item);
      return groups;
    }

    groups.push({
      id: idSafe(mamaName),
      mamaName,
      litters: [item]
    });

    return groups;
  }, []);
}

function PreviousLitterBreedAccordionGroup({ archive, isOpen, litters, onToggle }) {
  const archiveBreed = archive.title.replace("Previous Litters ", "");
  const panelId = `${idSafe(archiveBreed)}-previous-panel`;
  const headingId = `${idSafe(archiveBreed)}-previous-heading`;
  const mamaGroups = groupPreviousLittersByMama(litters);

  return (
    <section className={`upcoming-litter-group previous-litter-group${isOpen ? " is-open" : ""}`} aria-labelledby={headingId}>
      <button
        aria-controls={panelId}
        aria-expanded={isOpen}
        className="upcoming-breed-toggle"
        onClick={onToggle}
        type="button"
      >
        <span className="upcoming-breed-toggle-copy">
          <strong id={headingId}>{archiveBreed}</strong>
        </span>
        <ChevronDown aria-hidden="true" className="upcoming-breed-toggle-icon" size={24} />
      </button>
      {isOpen && (
        <div className="upcoming-litter-panel previous-litter-panel" id={panelId}>
          <div className="previous-litter-mama-groups">
            {mamaGroups.map((mamaGroup) => (
              <section className="previous-litter-mama-group" key={`${archive.href}-${mamaGroup.id}`}>
                <div className="previous-litter-mama-heading">
                  <h2>{mamaGroup.mamaName}</h2>
                </div>
                <div className="upcoming-litter-card-list">
                  {mamaGroup.litters.map(({ href, litter }) => <PreviousLitterCard litter={litter} href={href} key={href} />)}
                </div>
              </section>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function previousLitterCards(archive) {
  const group = archive.title.replace("Previous Litters ", "");
  const activeArchives = publicLitterProfiles
    .filter((litter) => isPreviousLitter(litter) && litter.archivePuppyProfiles &&
      litter.breedSlug === `${idSafe(group).replace(/s$/, "")}-puppies`)
    .sort((first, second) => sortableLitterDate(second.birthDate) - sortableLitterDate(first.birthDate))
    .map((litter) => {
      const puppies = puppiesForLitter(litter);
      return {
        href: `/litters/${litter.slug}`,
        litter: {
          name: litter.name,
          group,
          breed: litter.breed,
          parents: `${litter.mama} + ${litter.stud}`,
          image: litter.parentPairingImage || litter.image,
          facts: [["Born", litter.birthDate], ["Size", litter.expectedSize], ["Coat", litter.expectedCoatTraits]].filter(([, value]) => value),
          parentPhotos: [litter.mamaSlug, litter.studSlug]
            .map((slug) => publicParentProfiles.find((parent) => parent.slug === slug))
            .filter(Boolean)
            .map((parent) => ({ name: parent.name, image: parent.mainPhoto, href: publicParentProfileHref(parent, publicParentProfiles) })),
          puppies: puppies.map((puppy) => puppy.name),
          puppyPhotos: puppies.filter((puppy) => puppy.mainPhoto).map((puppy) => ({ name: puppy.name, image: puppy.mainPhoto }))
        }
      };
    });
  const historicalArchives = archive.litters
    .map((href) => ({ href, litter: previousLitterDetails[href] }))
    .filter(({ litter }) => Boolean(litter));
  return [...activeArchives, ...historicalArchives];
}

function PreviousLittersPage() {
  const [openBreedSlug, setOpenBreedSlug] = useState("");
  const publicArchives = publicPreviousLitterArchivePaths
    .map((href) => ({ href, ...previousLitterArchiveGroups[href] }))
    .filter((archive) => archive.title);
  const handlePreviousBreedToggle = (slug) => {
    const nextOpenBreedSlug = openBreedSlug === slug ? "" : slug;
    setOpenBreedSlug(nextOpenBreedSlug);
    scrollLitterBreedGroupIntoView(nextOpenBreedSlug, "previous");
  };

  return (
    <Layout>
      <PageHero
        title="Previous Litters"
        copy="Browse previous Goldendoodle, Cavapoo, and Bernedoodle litters by breed and pairing."
        className="previous-litters-hero"
      />
      <section className="previous-litter-breed-groups listing-content-section">
        {publicArchives.map((archive) => {
          const litters = previousLitterCards(archive);
          const slug = idSafe(archive.title.replace("Previous Litters ", ""));

          return (
            <PreviousLitterBreedAccordionGroup
              archive={archive}
              isOpen={openBreedSlug === slug}
              key={archive.href}
              litters={litters}
              onToggle={() => handlePreviousBreedToggle(slug)}
            />
          );
        })}
      </section>
      <CTASection
        title="Interested in a similar future litter?"
        copy="If you like a previous pairing, apply for the breed waitlist and we can help you understand current timing, parent dogs, and upcoming options."
        primaryLabel="Apply for a Puppy"
        secondaryHref="/puppies/upcoming-litters"
        secondaryLabel="View Upcoming Litters"
      />
    </Layout>
  );
}

function PreviousLitterArchivePage({ archive }) {
  const litters = previousLitterCards(archive);
  const archiveBreed = archive.title.replace("Previous Litters ", "");
  const pairingBreed = archiveBreed.replace(/s$/, "");

  return (
    <Layout>
      <PageHero
        eyebrow="Previous Litters"
        title={`${pairingBreed} pairings`}
        copy={archive.copy}
        className="previous-litters-hero"
      />
      <section className="card-list listing-content-section previous-litter-archive-list">
        <SectionHeader
          eyebrow="Pairings"
          title={`Past ${pairingBreed.toLowerCase()} litters`}
          copy="Each card opens a past litter page with the parent pairing and puppy names from that litter."
        />
        {litters.map(({ href, litter }) => <PreviousLitterCard litter={litter} href={href} key={href} />)}
      </section>
      <CTASection
        title="Want a puppy from a similar pairing?"
        copy="Past litters are a helpful reference, but current and upcoming timing changes by season. Apply and we can help you find the closest fit."
        primaryLabel="Apply for a Puppy"
        secondaryHref="/puppies/upcoming-litters"
        secondaryLabel="View Upcoming Litters"
      />
    </Layout>
  );
}

function PreviousLitterDetailPage({ litter, href }) {
  const currentLitterHref = currentLitterHrefForPastLitter(href);
  const archiveHref = archiveHrefForPreviousLitter(href);
  const puppyPhotos = litter.puppyPhotos || [];
  const weeklyPuppyPhotos = litter.weeklyPuppyPhotos || [];
  const legacySlug = href === "/honey-bram" ? "honey-bram-spring-2026" : href.slice(1);
  const linkedLitter = publicLitterProfiles.find((item) => isPreviousLitter(item) &&
    (item.slug === legacySlug || item.previousLitterHref === href));
  const profiles = publicPuppyProfiles.filter((puppy) =>
    (linkedLitter && puppy.litterSlug === linkedLitter.slug) ||
    publicPuppyLitterHref(puppy, publicLitterProfiles, previousLitterDetails) === href);
  const historicalPhotos = weeklyPuppyPhotos.flatMap((week) => week.photos || []);
  const roster = new Map();
  for (const name of [
    ...(litter.puppies || []),
    ...puppyPhotos.map((photo) => photo.name),
    ...historicalPhotos.map((photo) => photo.name),
    ...profiles.map((puppy) => puppy.name)
  ]) {
    if (name && !roster.has(normalizedStatus(name))) roster.set(normalizedStatus(name), name);
  }
  const hasWeeklyPuppyPhotos = historicalPhotos.length > 0;

  return (
    <Layout>
      <PageHero eyebrow="Previous Litter" title={litter.name} copy={litter.breed}>
        <LitterTheme theme={litter.theme} />
      </PageHero>
      <section className="previous-litter-detail-shell">
        <article className="previous-litter-feature-card group-panel">
          <PreviousLitterPairingMedia litter={litter} large />
          <div className="previous-litter-feature-caption">
            <span className="status-badge">Past litter</span>
            <strong>{litter.parents}</strong>
          </div>
        </article>
        <article className="group-panel previous-litter-overview-panel">
          <p className="eyebrow">Pairing Reference</p>
          <h2>{litter.name} at a glance</h2>
          <p>
            This past litter shows the parent pairing and puppies from a previous Red Ranch Dogs litter.
            It is meant as a visual reference for families, not a current availability or pricing page.
          </p>
          <dl className="details facts-wide">
            {publicPreviousLitterFacts(litter).map(([label, value]) => (
              <div key={`${label}-${value}`}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
            <div>
              <dt>Pairing</dt>
              <dd>{litter.parents}</dd>
            </div>
          </dl>
        </article>
      </section>
      <section className="content-section previous-puppy-section">
        <SectionHeader eyebrow="Puppies" title="Puppies from this litter" />
        {roster.size ? (
          <div className="previous-puppy-photo-grid">
            {[...roster].map(([key, name]) => {
              const profile = profiles.find((puppy) => normalizedStatus(puppy.name) === key);
              const archivedPhoto = puppyPhotos.find((photo) => normalizedStatus(photo.name) === key);
              const photo = archivedPhoto?.image || profile?.mainPhoto || profile?.image ||
                historicalPhotos.find((item) => normalizedStatus(item.name) === key)?.image;

              return (
                <article className="previous-puppy-photo-card" key={key}>
                  {photo && <img src={photo} alt={`${name} from ${litter.name}`} loading="lazy" />}
                  <div>
                    <h3>{name}</h3>
                    {profile && <p>{[profile.gender || profile.sex, profile.breed, profile.collarColor && `${profile.collarColor} collar`].filter(Boolean).join(" · ")}</p>}
                    {archivedPhoto?.note && <p>{archivedPhoto.note}</p>}
                    {profile?.slug && <Link href={`/puppies/${profile.slug}`} className="inline-link">View {name}</Link>}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <p className="small-note">Individual puppy names are not shown for this past litter.</p>
        )}
        {hasWeeklyPuppyPhotos && (
          <div className="previous-weekly-photo-list">
            {weeklyPuppyPhotos.filter((group) => group.photos?.length).map((group) => (
              <article className="previous-weekly-photo-group group-panel" key={group.week}>
                <div className="previous-weekly-photo-heading">
                  <h3>{group.week} gallery</h3>
                </div>
                <LitterImageGallery images={group.photos.map((photo) => photo.image)} photoNames={group.photos.map((photo) => photo.name)} label={`${litter.name} ${group.week} photo`} />
              </article>
            ))}
          </div>
        )}
      </section>
      <CTASection
        title="Looking for this kind of puppy?"
        copy="Use this past litter as a reference point, then apply or review upcoming litters to see what is currently planned."
        primaryLabel="Apply for a Puppy"
        secondaryHref={currentLitterHref || archiveHref}
        secondaryLabel={currentLitterHref ? "View Current Pairing" : "Back to Previous Litters"}
      />
    </Layout>
  );
}

function LitterDetailPage({ litter }) {
  return (
    <Layout>
      <PageHero eyebrow="Litter Detail" title={litter.name} copy={litter.breed} image={litter.image}>
        <LitterTheme theme={litter.theme} />
      </PageHero>
      <section className="content-section">
        <article className="group-panel">
          <h2>Overview</h2>
          <dl className="details facts-wide">
            {litter.facts.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <p><strong>Parents:</strong> {litter.parents}</p>
          {litter.genetics.length > 0 && (
            <ul className="check-list">
              {litter.genetics.map((item) => <li key={item}>{item}</li>)}
            </ul>
          )}
        </article>
      </section>
      <section className="content-section narrow">
        <h2>About This Litter</h2>
        {litter.copy.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
      </section>
      {litter.puppies.length > 0 && (
        <section className="content-section">
          <h2>Puppies</h2>
          <div className="tile-grid">
            {litter.puppies.map(([name, sex, collar]) => (
              <article className="text-card" key={name}>
                <h3>{name}</h3>
                <p>{sex}</p>
                <p>{collar}</p>
              </article>
            ))}
          </div>
        </section>
      )}
      {litter.milestones.length > 0 && (
        <section className="content-section narrow">
          <h2>Photo Milestones</h2>
          <ul className="check-list">
            {litter.milestones.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </section>
      )}
    </Layout>
  );
}

function StudDetailPage({ stud }) {
  const facts = [
    ["Breed group", stud.group],
    ["Type", stud.type],
    ["Weight", stud.weight],
    ["Stud fee", stud.fee]
  ];

  return (
    <Layout>
      <PageHero eyebrow="Stud Profile" title={stud.name} copy={stud.type} image={stud.image} className="animal-profile-hero" />
      <section className="content-section stud-profile">
        <article className="group-panel">
          <h2>Profile</h2>
          <dl className="details facts-wide">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <p><strong>Genetics:</strong> {stud.genetics}</p>
          <div className="actions">
            <Link href="/stud-services/our-studs" className="button secondary">All Studs</Link>
            <Link href="/stud-services#stud-inquiry" className="button primary">Stud Inquiry</Link>
          </div>
        </article>
        <article className="flyer-panel">
          <img src={stud.image} alt={`${stud.name} stud flyer`} />
        </article>
      </section>
      <section className="tile-grid three">
        <article className="text-card">
          <ShieldCheck size={24} />
          <h2>Health Testing</h2>
          <ul className="check-list">
            {stud.testing.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </article>
        <article className="text-card">
          <Sparkles size={24} />
          <h2>Semen Evals</h2>
          {stud.semenEvals.length > 0 ? (
            <ul className="check-list">
              {stud.semenEvals.map((item) => <li key={item}>{item}</li>)}
            </ul>
          ) : (
            <p>Semen evaluation details are shared with approved breeder inquiries when available.</p>
          )}
        </article>
        <article className="text-card">
          <Heart size={24} />
          <h2>Notes</h2>
          {stud.notes.length > 0 ? (
            <ul className="check-list">
              {stud.notes.map((item) => <li key={item}>{item}</li>)}
            </ul>
          ) : (
            <p>Additional litter history, gallery notes, and breeder details are shared as records are updated.</p>
          )}
        </article>
      </section>
    </Layout>
  );
}

function PricingPage() {
  return (
    <ProcessPageTemplate
      eyebrow="Pricing"
      title="Puppy Prices & Deposits"
      copy="Clear pricing helps families understand what affects cost, what is included, and when payments are due."
      stats={pricingStats}
      cta={{
        title: "Next: understand the waitlist",
        copy: "See how the deposit, breed order, puppy picks, and passing work before you apply.",
        primaryHref: "/process/application-and-waitlist",
        primaryLabel: "How the Waitlist Works",
        secondaryHref: "/apply",
        secondaryLabel: "Apply for a Puppy"
      }}
    >
      <PricingSection items={pricingProfiles.length ? pricingProfiles : priceGroups} />
      <CompactTextCardGrid
        columns="four"
        className="pricing-factor-grid"
        items={pricingFactors.map(([title, copy]) => ({ title, copy, icon: Sparkles }))}
      />
      <ChecklistCardGrid
        columns="one"
        className="pricing-included-grid"
        items={[{
          title: "What is included with each puppy?",
          copy: "Every puppy goes home with the essentials families need for a clear transition.",
          items: includedWithPuppy,
          icon: ShieldCheck
        }]}
      />
      <CompactTextCardGrid
        className="pricing-timing-grid"
        items={pricingTimingCards.map(([title, copy]) => ({
          title,
          copy: title === "Final Payment" ? `${copy} Zelle recipient: Red Ranch Dogs, ${brand.paymentEmail}.` : copy,
          icon: title === "Deposit" ? CheckCircle2 : MessageCircle
        }))}
      />
    </ProcessPageTemplate>
  );
}

function FaqPage() {
  return (
    <ProcessPageTemplate
      eyebrow="FAQ"
      title="Puppy FAQ"
      copy="Clear answers about the waitlist, puppy selection, pricing, pickup, coat traits, health, and transition home."
      stats={faqStats}
      cta={{
        title: "Still have questions?",
        copy: "Send an application or contact us and we will help you understand the next best step.",
        primaryLabel: "Apply for a Puppy",
        secondaryHref: "/contact",
        secondaryLabel: "Contact Us"
      }}
    >
      <FAQSection items={faqProfiles.length ? faqProfiles : faqs} grouped />
    </ProcessPageTemplate>
  );
}

function ContactPage() {
  return (
    <Layout>
      <PageHero
        eyebrow="Contact"
        title="Contact Us"
        copy="Questions are always welcome. Call, text, email, or send a quick message and we will point you toward the right next step."
        image={contactPuppyImage}
        className="contact-page-hero"
      />
      <section className="contact-grid contact-page-grid">
        <article className="text-card contact-method-card">
          <Phone size={24} />
          <h2>Call or text</h2>
          <p>{brand.phone}</p>
          <div className="contact-method-actions">
            <a className="button primary small" href={brand.sms}>Text Us</a>
            <a className="button secondary small" href={`tel:+1${brand.phone.replace(/\D/g, "")}`}>Call</a>
          </div>
        </article>
        <article className="text-card contact-method-card">
          <Mail size={24} />
          <h2>Email</h2>
          <p>{brand.email}</p>
          <a className="button small" href={`mailto:${brand.email}`}>Email</a>
        </article>
        <LeadForm formType="contact" title="Send a Message" compact />
      </section>
    </Layout>
  );
}

function PrivacyPage() {
  const privacySections = [
    {
      title: "What we collect",
      copy: "When you submit a puppy application, guardian application, stud inquiry, puppy alert signup, or contact form, we collect the details you choose to share, such as your name, email, phone number, location, household notes, puppy preferences, timing, and questions."
    },
    {
      title: "How we use it",
      copy: "We use this information to respond to your inquiry, understand fit and timing, manage puppy waitlist conversations, coordinate guardian or stud-service requests, and keep our internal lead workflow organized."
    },
    {
      title: "Where it goes",
      copy: "Website form submissions may be sent to Red Ranch Dogs email notifications and stored in internal Google Sheets used by the Red Ranch Dogs team for follow-up and recordkeeping."
    },
    {
      title: "What we do not do",
      copy: "We do not sell personal information. We do not publish private application details, phone numbers, email addresses, or internal waitlist notes on the public website."
    }
  ];

  return (
    <Layout>
      <PageHero
        eyebrow="Privacy"
        title="Privacy Policy"
        copy="This page explains how Red Ranch Dogs handles information submitted through our website forms and everyday communication."
        className="compact-page-hero"
      />
      <section className="content-section narrow privacy-intro-panel">
        <p>Last updated: May 16, 2026</p>
        <p>
          Red Ranch Dogs is a family-run puppy program in Salado, Texas. We collect only the information needed to respond thoughtfully,
          manage our puppy and program workflows, and keep communication clear with families and approved breeder inquiries.
        </p>
      </section>
      <section className="tile-grid two privacy-policy-grid">
        {privacySections.map((section) => (
          <article className="text-card compact-card" key={section.title}>
            <h2>{section.title}</h2>
            <p>{section.copy}</p>
          </article>
        ))}
      </section>
      <section className="content-section narrow privacy-detail-panel">
        <h2>Website analytics</h2>
        <p>
          We use Vercel Web Analytics and, when enabled, Google Analytics 4 to understand general website traffic, such as page visits,
          device trends, and broad button interactions. Website analytics do not replace our internal lead records, and we do not send
          names, emails, phone numbers, addresses, message text, or private application details to analytics tools.
        </p>
        <h2>Updates or deletion requests</h2>
        <p>
          If you want to update information you submitted, ask a question about this policy, or request that we remove your information from
          our active follow-up workflow, contact us at <a href={`mailto:${brand.email}`}>{brand.email}</a>.
        </p>
      </section>
      <CTASection
        title="Questions about your information?"
        copy="Send us a note and we will help update, correct, or clarify the information connected to your inquiry."
        primaryHref="/contact"
        primaryLabel="Contact Red Ranch Dogs"
        secondaryHref="/apply"
        secondaryLabel="Apply for a Puppy"
      />
    </Layout>
  );
}

function TeamPage() {
  const cards = teamProfiles.length ? teamProfiles : teamMembers;
  const featuredTeam = ["Callie", "Nicole", "Adam"]
    .map((name) => cards.find((member) => member.name === name))
    .filter(Boolean);
  const supportTeam = cards.filter((member) => ["Rylee Young", "The Barn Team"].includes(member.name));
  const teamSummary = "Red Ranch Dogs is family-run in Salado, Texas, with Callie leading the hands-on puppy raising program, Nicole helping the daily puppy rhythm stay steady, and Adam keeping applications, website updates, family communication, availability, timing, and next steps clear. Rylee Young supports the barn care rhythm as Assistant Barn Manager. Trained barn team members are with the puppies morning, afternoon, and evening so feeding, cleaning, comfort checks, and simple routines stay consistent.";

  return (
    <Layout>
      <PageHero
        title="Meet the Team"
        copy="Meet the people helping keep puppy care, parent dog care, communication, and weekly updates moving at Red Ranch Dogs."
        className="team-page-hero"
      />
      <section className="content-section team-compact-section">
        <article className="team-compact-panel">
          <img
            src="/images/team/red-ranch-dogs-team-collage-banner.jpg"
            alt="Callie, Nicole, and Adam from the Red Ranch Dogs team"
            className="team-collage-banner"
          />
          <div className="team-collage-labels" aria-label="Team members shown in the banner">
            {featuredTeam.map((member) => (
              <div className="team-collage-label" key={member.name}>
                <strong>{member.name}</strong>
                <span>{member.role}</span>
              </div>
            ))}
          </div>
          <p className="team-collective-copy">{teamSummary}</p>
          <div className="team-support-rows" aria-label="Additional puppy care support">
            {supportTeam.map((member) => (
              <div className="team-support-row" key={member.name}>
                <div>
                  <strong>{member.name}</strong>
                  <span>{member.role}</span>
                </div>
                <p>{member.bio}</p>
              </div>
            ))}
          </div>
        </article>
      </section>
      <CTASection
        title="Come meet the puppies they raise"
        copy="See who is looking for a family now, or text us if you want help choosing the right path."
        primaryHref="/puppies/available"
        primaryLabel="Available Puppies"
        secondaryHref={brand.sms}
        secondaryLabel="Text us"
        className="team-closing-cta"
      />
    </Layout>
  );
}

function FamilyPage() {
  return (
    <Layout>
      <PageHero
        eyebrow="Our Story"
        title="Callie & Adam"
        copy="Our family, our mentors, and our love of dogs shaped Red Ranch Dogs into a responsible breeding program focused on health, temperament, and a smooth transition into family life."
        className="family-page-hero"
      />
      <section className="content-section family-story-photo-section">
        <figure className="family-story-photo-card">
          <img src={aboutStoryImage} alt="Callie and Adam with their family at Red Ranch Dogs" />
        </figure>
      </section>
      <section className="content-section family-story-section">
        <article className="story-panel">
          <div>
            <p className="eyebrow">Red Ranch Dogs</p>
            <h2>A family-run program in Salado, Texas</h2>
            {familyStory.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
          </div>
          <div className="story-actions">
            <Link href="/puppies/current-litters" className="button primary">View Current Litters</Link>
            <Link href="/apply" className="button secondary">Apply for a Puppy</Link>
          </div>
        </article>
      </section>
    </Layout>
  );
}

function ReviewsPage() {
  const reviewItems = reviews.map((review) => ({ ...review, name: review.name || "Red Ranch family" }));

  return (
    <Layout>
      <PageHero
        eyebrow="Google Reviews"
        title="Kind Words from Puppy Families"
        copy="Families often mention the communication, care, and confidence they felt throughout the Red Ranch Dogs process."
        image="/images/home/red-ranch-dogs-mobile-testimony-banner.jpg"
        className="reviews-page-hero"
      />
      <ListingStatusStrip items={reviewHeroStats} className="reviews-status-strip" />
      <section className="content-section reviews-intro-panel">
        <article className="group-panel">
          <p className="eyebrow">Google feedback</p>
          <h2>Trusted by puppy families</h2>
          <p>We are grateful to have more than 100 Google reviews and a 5.0-star rating from puppy families who trusted Red Ranch Dogs with one of the sweetest decisions they will make.</p>
          <div className="actions">
            <a className="button primary" href={brand.googleReviews} target="_blank" rel="noreferrer">Read Google Reviews</a>
            <Link className="button secondary" href="/apply">Apply for a Puppy</Link>
          </div>
        </article>
      </section>
      <section className="feature-grid review-theme-grid" aria-label="Common review themes">
        {reviewThemes.map(({ title, copy, icon: Icon }) => (
          <article className="feature-card review-theme-card" key={title}>
            <Icon size={22} aria-hidden="true" />
            <h2>{title}</h2>
            <p>{copy}</p>
          </article>
        ))}
      </section>
      <TestimonialSection items={reviewItems} />
      <CTASection
        title="Ready to talk through your puppy fit?"
        copy="Start with the application and we will help you understand timing, availability, and the best next step."
        primaryHref="/apply"
        primaryLabel="Apply for a Puppy"
        secondaryHref="/puppies/current-litters"
        secondaryLabel="Current Litters"
      />
    </Layout>
  );
}

function WhatsIncludedPage() {
  return (
    <Layout>
      <PageHero eyebrow="Puppy Care" title="What Comes With Your Puppy?" copy="Every puppy is prepared for home with health care, early socialization, confidence-building, and transition support." />
      <ChecklistCardGrid items={puppyIncludedSections} />
      <CTASection
        title="Next: plan go-home day"
        copy="See how pickup, travel coordination, records, and ride-home details are handled."
        primaryHref="/process/pickup-and-delivery"
        primaryLabel="Pickup & Delivery"
        secondaryHref="/apply"
        secondaryLabel="Apply for a Puppy"
      />
    </Layout>
  );
}

function ParentsPage({ type = "all" }) {
  const cards = type === "studs" ? parentDogs.studs : type === "dams" ? parentDogs.dams : [...parentDogs.dams, ...parentDogs.studs];
  return (
    <Layout>
      <PageHero eyebrow="Parents" title={type === "studs" ? "Studs" : type === "dams" ? "Dams" : "Parent Dogs"} copy="Meet the parent dogs behind the program, including health testing, photos, traits, and litter history." />
      <section className="tile-grid">
        {cards.map((dog) => (
          <article className="text-card parent-card" key={dog.name}>
            <img src={dog.image} alt={dog.name} />
            <h2>{dog.name}</h2>
            <p>{dog.type}</p>
            <Link href={dog.href} className="button small secondary parent-profile-link">View profile</Link>
          </article>
        ))}
      </section>
    </Layout>
  );
}

function DamGroupPage({ group }) {
  const profiles = group.profiles.map((href) => damDetails[href]).filter(Boolean);

  return (
    <Layout>
      <PageHero eyebrow="Dams" title={group.name} copy={group.copy} image={group.image} />
      <section className="tile-grid">
        {profiles.map((profile) => (
          <article className="text-card parent-card" key={profile.href}>
            <img src={profile.image} alt={profile.name} />
            <h2>{profile.name}</h2>
            <p>{profile.type}</p>
            <p>{profile.weight}</p>
            <Link href={profile.href} className="button small secondary parent-profile-link">View profile</Link>
          </article>
        ))}
      </section>
    </Layout>
  );
}

function DamDetailPage({ dam }) {
  const facts = [
    ["Breed group", dam.group],
    ["Type", dam.type],
    ["Weight", dam.weight]
  ];

  return (
    <Layout>
      <PageHero eyebrow="Dam Profile" title={dam.name} copy={dam.type} image={dam.image} className="animal-profile-hero" />
      <section className="content-section stud-profile">
        <article className="group-panel">
          <h2>Profile</h2>
          <dl className="details facts-wide">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {dam.genetics && <p><strong>Genetics:</strong> {dam.genetics}</p>}
          <p>{dam.copy}</p>
          <div className="actions">
            <Link href="/parents/mamas" className="button secondary">All Dams</Link>
            <Link href={Object.keys(damGroups).find((href) => damGroups[href].name === dam.group) || "/dams"} className="button secondary">Breed Group</Link>
          </div>
        </article>
        <article className="flyer-panel">
          <img src={dam.image} alt={dam.name} />
        </article>
      </section>
      <section className="tile-grid three">
        <article className="text-card">
          <ShieldCheck size={24} />
          <h2>Health Testing</h2>
          <ul className="check-list">
            {dam.testing.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </article>
        <article className="text-card">
          <Heart size={24} />
          <h2>Previous Litters</h2>
          {dam.previousLitters.length > 0 ? (
            <ul className="check-list">
              {dam.previousLitters.map((item) => <li key={item}>{item}</li>)}
            </ul>
          ) : (
            <p>Ask us about current or planned pairings connected to this parent dog.</p>
          )}
        </article>
        <article className="text-card">
          <Sparkles size={24} />
          <h2>Photos</h2>
          <p>See more of this parent dog in the profile photos above.</p>
        </article>
      </section>
    </Layout>
  );
}

function ApplicationProcessPage() {
  const steps = [
    ["Apply", "Tell us which breed you are interested in, your size range, gender preference, and timing."],
    ["Join the right list", "A $500 non-refundable deposit secures your place on that breed's waitlist and applies toward your puppy."],
    ["Get updates", "We notify the matching breed waitlist when litters are planned or born and share updates as puppies grow."],
    ["Pick or pass", "You can move forward with a litter or pass and remain on that breed's waitlist for a future opportunity."],
    ["Go home", "Puppies go home at 7-8 weeks old with vet records, vaccines, and starter guidance."]
  ];

  return (
    <ProcessPageTemplate
      eyebrow={brand.location}
      title="How It Works"
      copy="Five clear steps from your first application to bringing your puppy home."
      stats={processOverviewStats}
    >
      <section className="content-section process-compact-section">
        <SectionHeader eyebrow="How It Works" title="The path families follow" />
        <ProcessStepCards steps={steps} />
      </section>
      <CTASection
        title="Ready for the first step?"
        copy="Go directly to the puppy application, or review pricing before you begin."
        primaryHref="/apply"
        primaryLabel="Apply for a Puppy"
        secondaryHref="/process/pricing"
        secondaryLabel="Review Pricing"
      />
    </ProcessPageTemplate>
  );
}

function applicationQueryValue(key) {
  if (typeof window === "undefined") return null;

  return cleanTrackingValue(new window.URLSearchParams(window.location.search).get(key));
}

function applicationPuppyFromUrl() {
  const interest = applicationQueryValue("interest");
  if (!interest) return null;

  return publicPuppyProfiles.find((item) => item.slug === interest && isAvailablePuppy(item)) || null;
}

function applicationLitterFromUrl() {
  const litterSlug = applicationQueryValue("litter");
  if (!litterSlug) return null;

  return publicLitterProfiles.find((item) => item.slug === litterSlug) || null;
}

function puppyApplicationInterest(puppy) {
  const litter = publicLitterProfiles.find((item) => item.slug === puppy.litterSlug);
  return {
    breed: applicationBreedInterest(puppy.breedSlug, puppy.breed),
    breedSlug: puppy.breedSlug,
    litterSlug: puppy.litterSlug,
    puppySlug: puppy.slug,
    price: publicPuppyPrice(puppy, litter),
    litterName: litter?.name,
    litterHref: litter ? `/litters/${litter.slug}` : "",
    detail: [puppy.breed, puppy.litter].filter(Boolean).join(" - "),
    label: [puppy.name, puppy.breed, puppy.litter].filter(Boolean).join(" - "),
    name: puppy.name,
    photo: puppy.mainPhoto || puppy.image,
    title: `Apply for ${puppy.name}`,
    type: "puppy"
  };
}

function applicationInterestContext() {
  const puppy = applicationPuppyFromUrl();
  if (puppy) return puppyApplicationInterest(puppy);

  const litter = applicationLitterFromUrl();
  if (!litter) {
    const breed = breedProfiles.find((item) => item.slug === applicationQueryValue("breed"));
    if (!breed) return null;
    return {
      breed: applicationBreedInterest(breed.slug, breed.name),
      breedSlug: breed.slug,
      detail: "Your breed interest is selected below. You can change it or choose more than one.",
      label: "",
      name: breed.name,
      title: `Apply for a ${breed.name}`,
      type: "breed"
    };
  }

  return {
    breed: applicationBreedInterest(litter.breedSlug, litter.breed),
    breedSlug: litter.breedSlug,
    litterSlug: litter.slug,
    detail: [litter.displayDescriptor || litter.breed, litter.expectedTiming].filter(Boolean).join(" - "),
    label: [litter.name, litter.displayDescriptor || litter.breed].filter(Boolean).join(" - "),
    name: litter.name,
    photo: litter.weeklyUpdateGallery?.[0] || "",
    title: isPreviousLitter(litter) ? "Apply for a Similar Litter" : `Apply for ${litter.name}`,
    type: "litter"
  };
}

function ApplicationInterestHero({ interest }) {
  const eyebrow = interest.type === "puppy" ? "Puppy interest" : interest.type === "breed" ? "Breed interest" : "Litter interest";

  return (
    <section className={`application-reserve-hero${interest.photo ? "" : " without-photo"}`} aria-labelledby="application-reserve-title">
      {interest.photo && <img src={interest.photo} alt="" loading="eager" />}
      <div className="application-interest-summary">
        <div className="application-interest-heading">
          <p className="eyebrow">{eyebrow}</p>
          <h1 id="application-reserve-title">{interest.title}</h1>
        </div>
        <div className="application-interest-details">
          {interest.detail && <p>{interest.detail}</p>}
          {interest.price && <p className="application-puppy-price"><span>Puppy price</span><strong>{interest.price}</strong></p>}
        </div>
      </div>
      <nav className="application-interest-links" aria-label="Before you apply">
        {interest.litterHref && (
          <a href={interest.litterHref} className="application-litter-link" target="_blank" rel="noreferrer" aria-label={`View litter details ${interest.litterName} (opens in a new tab)`}>
            <span><span className="application-link-label">View litter details</span><span className="application-link-detail">{interest.litterName}</span></span>
            <ArrowUpRight size={20} aria-hidden="true" />
          </a>
        )}
        <a href="/process/how-it-works" className="application-inline-link" target="_blank" rel="noreferrer" aria-label="How our application process works (opens in a new tab)">
          <span>How our application process works</span>
          <ArrowUpRight size={18} aria-hidden="true" />
        </a>
      </nav>
    </section>
  );
}

function editedApplicationInterest(original, text) {
  if (text === null || text.trim() === original?.label) return original;

  // Only an exact, unambiguous public name can replace the original selection.
  // Free-form notes still reach the team without a stale puppy or litter ID.
  const name = text.trim().toLowerCase();
  if (!name) return null;
  const matches = publicPuppyProfiles.filter((puppy) => puppy.name.toLowerCase() === name);
  if (matches.length !== 1 || !isAvailablePuppy(matches[0])) return null;
  return puppyApplicationInterest(matches[0]);
}

function ApplicationPage() {
  const initialInterest = applicationInterestContext();
  const [editedText, setEditedText] = useState(null);
  const interest = editedApplicationInterest(initialInterest, editedText);

  return (
    <Layout>
      {interest ? (
        <ApplicationInterestHero interest={interest} />
      ) : (
        <PageHero
          eyebrow="Application & Waitlist"
          title="Puppy Application"
          className="application-page-hero"
        />
      )}
      <section className="form-shell application-form-shell" id="application-form">
        <p>An application does not hold a puppy. We’ll confirm availability and go over the next steps with you before requesting a non-refundable $500 deposit.</p>
        <LeadForm
          compact
          formType="application"
          title="Application details"
          applicationInterest={interest}
          initialInterest={initialInterest}
          onInterestChange={initialInterest?.litterSlug ? (event) => setEditedText(event.target.value) : undefined}
        />
      </section>
    </Layout>
  );
}

function WaitlistPage() {
  const { data: liveWaitlistData, status, retry } = usePublicWaitlistData();
  const publicWaitlists = groupPublicWaitlistRows(liveWaitlistData?.publicRows);
  const lastUpdated = formatWaitlistDate(liveWaitlistData?.updatedAt);
  const waitlistStats = waitlistBreedOrder.map((breed) => {
    const list = publicWaitlists.find((item) => item.breed === breed);
    return { value: list?.rows.length || 0, label: `${breed} active spots` };
  });

  return (
    <ProcessPageTemplate
      eyebrow="Current Waitlist"
      title="Public Waitlist"
      copy="A transparent look at current Red Ranch Dogs waitlist positions for Goldendoodles, Cavapoos, and Bernedoodles."
      stats={status === "ready" ? waitlistStats : []}
      cta={{
        title: "Ready to join a waitlist?",
        copy: "Apply and we will help with breed fit and timing.",
        primaryLabel: "Apply for a Puppy",
        secondaryHref: "/puppies/current-litters",
        secondaryLabel: "View Current Litters"
      }}
    >
      <section className="waitlist-board">
        <SectionHeader eyebrow="Current Positions" title="Breed waitlists" copy="Families are contacted in order of deposit placed. When a family chooses a puppy, their public waitlist spot is removed." />
        {status === "loading" && <p role="status">Loading current waitlist…</p>}
        {status === "error" && (
          <div className="note-panel">
            <p role="alert">We couldn’t load the current waitlist. Please try again or contact us to confirm your position.</p>
            <div className="actions">
              <button type="button" className="button primary" onClick={retry}>Retry</button>
              <Link href="/contact" className="button secondary">Contact Us</Link>
            </div>
          </div>
        )}
        {status === "ready" && publicWaitlists.length === 0 && <p role="status">No public waitlist positions are listed right now.</p>}
        <div className="waitlist-board-grid">
          {publicWaitlists.map((list) => (
            <article className="text-card waitlist-card public-waitlist-card" key={list.breed}>
              <div className="waitlist-card-header">
                <p className="eyebrow">{list.breed}</p>
                <span>{list.rows.length} spots</span>
              </div>
              <ul>
                {list.rows.map((row, index) => (
                  <li key={`${list.breed}-${row.display_name}-${index}`}>
                    <strong>{row.display_name}</strong>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
        {lastUpdated && <p className="waitlist-updated small-note">Feed retrieved {lastUpdated}.</p>}
      </section>
      <section className="tile-grid four priority-grid waitlist-policy-grid process-card-grid process-note-grid">
        {waitlistPolicies.map(([title, copy]) => (
          <article className="text-card icon-card compact-card" key={title}>
            <CheckCircle2 size={24} />
            <h2>{title}</h2>
            <p>{copy}</p>
          </article>
        ))}
      </section>
    </ProcessPageTemplate>
  );
}

function JoinWaitlistPage() {
  return (
    <ProcessPageTemplate
      eyebrow="Getting Your Puppy"
      title="How the Waitlist Works"
      heroClassName="streamlined-process-hero"
    >
      <StreamlinedProcessList items={streamlinedWaitlistSteps} numbered label="How the waitlist works" />
      <CTASection
        title="New family or already waiting?"
        copy="New families can apply directly. Existing families can open the live public positions without repeating the application."
        primaryHref="/apply"
        primaryLabel="Apply for a Puppy"
        secondaryHref="/process/waitlist"
        secondaryLabel="View Current Positions"
      />
      <section className="content-section narrow process-faq-preview">
        <SectionHeader eyebrow="FAQ Preview" title="Common questions" />
        <FAQSection items={(faqProfiles.length ? faqProfiles : faqs).filter((item) => Array.isArray(item) || item.category === "Getting on the waitlist" || item.category === "Puppy selection")} />
      </section>
    </ProcessPageTemplate>
  );
}

function StudServicesPage() {
  return (
    <Layout>
      <PageHero eyebrow="Stud Services" title="Health-Tested Stud Services" copy="Health-tested studs and inquiry details for approved breeding programs." image={images.studGoldendoodle} />
      <ListingStatusStrip items={studServiceStats} className="process-status-strip" />
      <section className="content-section process-compact-section">
        <SectionHeader
          eyebrow="Breeder Inquiry"
          title="Tell us about your program"
          copy="Share your female, timing, and preferred stud. If you are still comparing traits, tell us your goals."
        />
      </section>
      <CompactTextCardGrid items={studServiceStepCards} className="stud-service-steps" />
      <StudCatalogSection />
      <section className="form-shell stud-inquiry-shell" id="stud-inquiry">
        <LeadForm formType="stud" title="Stud Inquiry" />
      </section>
    </Layout>
  );
}

function ReproEducationPage() {
  return (
    <Layout>
      <PageHero eyebrow="Education" title="Breeding Timing and Progesterone Testing" copy="Educational guidance for breeders who want clearer timing, fewer missed windows, and better conversations around stud availability." />
      <ChecklistCardGrid items={reproductiveSections} className="repro-education-grid" />
      <CTASection
        title="Interested in using one of our studs?"
        copy="Reach out early in the heat cycle. If you have progesterone results, include dates, values, and the machine used."
        primaryHref="/stud-services#stud-inquiry"
        primaryLabel="Start Stud Inquiry"
        secondaryHref="/contact"
        secondaryLabel="Contact Us"
      />
    </Layout>
  );
}

function GuardianProgramPage() {
  return (
    <Layout>
      <PageHero
        eyebrow="Guardian Program"
        title="Guardian Family Program"
        copy="A guardian family welcomes a future Red Ranch mama at no puppy purchase cost. She lives with you while Red Ranch Dogs retains breeding rights."
        image={guardianApplicationImage}
        imageAlt="Red Ranch Dogs guardian family with a puppy"
        actions={(
          <>
            <Link href="/guardian-program/application" className="button primary">Guardian Application</Link>
            <Link href="/guardian-program/faq" className="button secondary">Guardian FAQ</Link>
          </>
        )}
        className="guardian-program-hero"
      />
      <section className="guardian-fit-strip" aria-label="Guardian family fit snapshot">
        {guardianProgram.fitHighlights.map(([title, copy]) => (
          <article className="guardian-fit-item" key={title}>
            <CheckCircle2 size={22} />
            <div>
              <h2>{title}</h2>
              <p>{copy}</p>
            </div>
          </article>
        ))}
      </section>
      <section className="content-section narrow">
        <article className="group-panel guardian-process-card">
          <p className="eyebrow">How It Works</p>
          <h2>Your family dog. A future Red Ranch mama.</h2>
          <ProcessStepCards steps={guardianProgram.process} className="guardian-process-steps" />
        </article>
      </section>
      <section className="content-section guardian-benefits-section">
        <SectionHeader
          eyebrow="The Practical Side"
          title="The financial and ownership pieces."
        />
      </section>
      <CompactTextCardGrid items={guardianProgram.benefits} className="guardian-benefit-grid" />
      <section className="content-section guardian-expectations-section">
        <SectionHeader
          eyebrow="Your Part"
          title="The everyday guardian commitment."
        />
      </section>
      <CompactTextCardGrid items={guardianProgram.expectations} className="guardian-expectation-grid" />
      <section className="faq-list guardian-faq-list">
        {guardianProgram.faqs.map(([question, answer]) => (
          <details key={question}>
            <summary>{question}</summary>
            <p>{answer}</p>
          </details>
        ))}
      </section>
      <CTASection
        title="Could this be a fit?"
        copy="Apply to talk through location, home setup, timing, and the guardian agreement."
        primaryHref="/guardian-program/application"
        primaryLabel="Guardian Application"
        secondaryHref="/contact"
        secondaryLabel="Contact Us"
      />
    </Layout>
  );
}

function GuardianApplicationPage() {
  return (
    <Layout>
      <PageHero
        eyebrow="Guardian Program"
        title="Guardian Application"
        copy="Apply if you live near Salado and want to become a guardian family."
        image={guardianApplicationImage}
        className="guardian-application-hero"
      />
      <section className="content-section narrow">
        <article className="group-panel guardian-before-apply">
          <p className="eyebrow">Before You Apply</p>
          <h2>Guardian family fit</h2>
          <p>Guardian families should be close enough to Salado for breeding-related visits, comfortable with clear communication, and ready to keep the dog as a loved indoor family pet.</p>
          <dl className="compact-details">
            <div>
              <dt>Female Guardians</dt>
              <dd>Usually 30-60 minutes from Salado</dd>
            </div>
            <div>
              <dt>Stud Guardians</dt>
              <dd>Salado or very close by</dd>
            </div>
            <div>
              <dt>Home Setup</dt>
              <dd>Secure fenced yard required</dd>
            </div>
            <div>
              <dt>Next Step</dt>
              <dd>30-45 minute phone call</dd>
            </div>
          </dl>
        </article>
      </section>
      <section className="form-shell">
        <LeadForm formType="guardian" title="Guardian Application" guardianFields />
      </section>
    </Layout>
  );
}

function StopMarkingPage() {
  return (
    <Layout>
      <PageHero eyebrow="Marking Reset Guide" title="Stop Indoor Marking" copy="A practical 2 to 4 week reset for preventing indoor marks and rebuilding a strong outside routine." image={images.doodles} />
      <ChecklistCardGrid
        items={stopMarkingGuide.map((section) => ({
          ...section,
          icon: CheckCircle2
        }))}
        className="stop-marking-grid"
      />
      <ChecklistCardGrid
        columns="two"
        className="stop-marking-quick-grid"
        items={[
          {
            title: "Quick Checklist",
            copy: "Keep the reset simple and consistent for the first clean stretch.",
            items: [
              "No free roaming for 10 to 14 days.",
              "Potty breaks every 1 to 2 hours at first.",
              "Reward outdoor pees immediately.",
              "Interrupt leg-lift behavior and go outside.",
              "Use enzymatic cleaner for any accident spots.",
              "Expand to new rooms only after 3 to 5 clean days."
            ]
          }
        ]}
      />
    </Layout>
  );
}

const coatColorTraits = [
  {
    name: "Red Abstract",
    image: "/images/coat-traits/red-abstract-doodle.jpg",
    alt: "Red abstract doodle puppy with white markings",
    copy: "A red coat with small white accents."
  },
  {
    name: "Chocolate",
    image: "/images/coat-traits/chocolate-doodle.jpg",
    alt: "Chocolate doodle puppy",
    copy: "A brown coat with brown pigment."
  },
  {
    name: "Red Chocolate",
    image: "/images/coat-traits/red-chocolate-doodle.jpg",
    alt: "Red chocolate doodle puppy with copper red coat and chocolate pigment",
    copy: "Warm red coat with brown nose and eye-rim pigment."
  },
  {
    name: "Red Parti",
    image: "/images/coat-traits/parti-doodle.jpg",
    alt: "Red and white parti doodle puppy",
    copy: "Mostly white, with distinct red patches."
  },
  {
    name: "Tricolor",
    image: "/images/coat-traits/tricolor-bernedoodle.jpg",
    alt: "Tricolor Bernedoodle puppy",
    copy: "Dark coat, tan points, and white markings."
  },
  {
    name: "Tricolor Merle",
    image: "/images/coat-traits/tricolor-merle-bernedoodle.jpg",
    alt: "Tricolor merle Bernedoodle puppy",
    copy: "Mottled dark patches with tan and white markings."
  }
];

const coatTextureTraits = [
  {
    name: "Curly Coat",
    image: "/images/coat-traits/curly-coat-doodle.jpg",
    alt: "Curly coat doodle puppy",
    copy: "Tight, springy curls."
  },
  {
    name: "Wavy Coat",
    image: "/images/coat-traits/wavy-coat-doodle.jpg",
    alt: "Wavy coat doodle puppy",
    copy: "Loose waves with a soft, tousled look."
  },
  {
    name: "Straight Teddy Coat",
    image: "/images/coat-traits/straight-teddy-doodle.jpg",
    alt: "Straight teddy coat doodle puppy",
    copy: "A flatter coat with little visible curl."
  }
];

const coatMarkings = [
  { name: "Angel Kiss", image: "/images/coat-traits/angel-kiss-marking.jpg", alt: "Small white spot on a puppy's forehead", copy: "A small white forehead spot." },
  { name: "Blaze", image: "/images/coat-traits/blaze-marking.jpg", alt: "White stripe running down a puppy's face", copy: "A white stripe down the face." },
  { name: "Boots", image: "/images/coat-traits/boots-marking.jpg", alt: "White fur on a puppy's feet", copy: "White fur on the feet or lower legs." },
  { name: "Tuxedo", image: "/images/coat-traits/tuxedo-marking.jpg", alt: "White marking across a puppy's chest", copy: "A larger white chest marking." }
];

const doodleGenerationCards = [
  {
    label: "F1",
    title: "First generation",
    formula: "Retriever or companion breed + Poodle",
    copy: "An F1 doodle has one purebred non-Poodle parent and one Poodle parent. These puppies can have wonderful personalities, but coats may vary more from puppy to puppy.",
    signals: ["Most genetic variety", "More coat variation", "Often a classic doodle starting point"]
  },
  {
    label: "F1B",
    title: "Backcross generation",
    formula: "F1 doodle + Poodle",
    copy: "F1B pairings add more Poodle influence and are often chosen when a family is prioritizing lower shedding. They can also trend curlier depending on the parents.",
    signals: ["Often lower-shedding", "More Poodle influence", "Can be curlier"]
  },
  {
    label: "F1BB",
    title: "Second backcross",
    formula: "F1B doodle + Poodle",
    copy: "F1BB pairings add even more Poodle influence. They may be helpful for some coat goals, but generation alone still does not guarantee a perfect allergy or shedding outcome.",
    signals: ["Strong Poodle influence", "Often very low-shed focused", "May feel less retriever-like"]
  },
  {
    label: "Multigen",
    title: "Planned beyond early generations",
    formula: "Doodle + Doodle, selected over time",
    copy: "Multigen pairings let a breeder select from known traits over multiple generations, which can support more intentional coat, size, temperament, and health planning.",
    signals: ["Our primary Goldendoodle focus", "Selected traits over time", "More intentional program consistency"]
  }
];

const doodleGenerationQuestions = [
  "What are the parent dogs' coat traits and shedding genetics?",
  "What size range has this pairing produced or been planned for?",
  "Which temperament, health, structure, and family traits are being preserved?",
  "How consistent have related litters or program lines been over time?"
];

const doodleGenerationAnswerCards = [
  {
    title: "What families usually ask",
    copy: "Families often ask whether F1B is automatically the best doodle generation. The better question is what the specific parent dogs and pairing are likely to produce."
  },
  {
    title: "What the label can tell you",
    copy: "F1, F1B, F1BB, and multigen labels describe ancestry. They do not guarantee adult size, shedding level, allergy response, coat texture, or temperament."
  },
  {
    title: "What matters at Red Ranch",
    copy: "Our Goldendoodle program primarily leans multigen so we can keep selecting for desirable coat traits, health traits, size, temperament, and family consistency over time."
  }
];

const doodleGenerationFaqs = [
  {
    question: "Is F1B always better?",
    answer: "No. F1B can be a good fit for lower-shedding goals, but it is not automatically better for every family. Parent traits and the actual pairing matter."
  },
  {
    question: "Are multigen doodles hypoallergenic?",
    answer: "No dog is fully hypoallergenic. Multigen planning can support lower-shedding goals, but allergies are personal and results can vary by family and puppy."
  },
  {
    question: "Why not only breed early generations?",
    answer: "Early generations can be wonderful, but they can also carry more variation. Our multigen focus lets us preserve the traits we want Red Ranch families to experience."
  }
];

function CoatTraitCard({ trait, kind = "color" }) {
  return (
    <article className={`coat-guide-card coat-guide-card--${kind}`}>
      <img src={trait.image} alt={trait.alt} loading="lazy" />
      <div>
        <h3>{trait.name}</h3>
        <p>{trait.copy}</p>
      </div>
    </article>
  );
}

function DoodleGenerationBreedCallout() {
  return (
    <section className="content-section goldendoodle-generation-callout">
      <article className="group-panel generation-callout-panel">
        <div>
          <p className="eyebrow">Goldendoodle Generations</p>
          <h2>Why our Goldendoodle program leans multigen</h2>
          <p>Families often ask if F1B is automatically the best choice. It can be a helpful label, but Red Ranch primarily works with multigen Goldendoodles because it allows us to keep selecting for the coat, temperament, size, health, and family traits we want to preserve.</p>
        </div>
        <Link href="/puppies/doodle-generations" className="button secondary">
          Doodle generations explained <ArrowRight size={18} />
        </Link>
      </article>
    </section>
  );
}

function DoodleGenerationsPage() {
  return (
    <Layout>
      <PageHero
        eyebrow="Doodle Education"
        title="Doodle Generations Explained"
        copy="F1, F1B, F1BB, and multigen labels can be helpful, but they are only one part of choosing the right puppy. The pairing, parent dogs, coat genetics, temperament, health, and long-term program choices matter too."
      />
      <section className="content-section doodle-generation-answer-section">
        <article className="doodle-generation-answer-panel">
          <div className="doodle-generation-answer-copy">
            <p className="eyebrow">Short Answer</p>
            <h2>Generation labels help, but they are not the whole decision.</h2>
            <p>For Red Ranch Dogs, F1, F1B, F1BB, and multigen labels are a starting point. The more useful family-fit question is how the exact pairing is planned: parent dogs, coat genetics, health traits, size, temperament, and what the program has selected for over time.</p>
          </div>
          <div className="doodle-generation-answer-grid">
            {doodleGenerationAnswerCards.map(({ title, copy }) => (
              <article key={title}>
                <h3>{title}</h3>
                <p>{copy}</p>
              </article>
            ))}
          </div>
        </article>
      </section>
      <section className="content-section doodle-generation-hero">
        <article className="doodle-generation-principle">
          <p className="eyebrow">The Red Ranch View</p>
          <h2>Generation is a starting clue, not a guarantee.</h2>
          <p>Families sometimes hear that one generation is always better than another. In real life, a good breeder looks deeper. A generation label tells you the type of pairing, but it does not promise a specific coat, allergy result, temperament, or adult size.</p>
          <p>Red Ranch Dogs primarily works with multigenerational Goldendoodles because multigen planning lets us keep back dogs with desirable coat traits, desirable health traits, steady family temperaments, and size ranges that fit our program.</p>
          <div className="doodle-generation-actions">
            <Link href="/puppies/goldendoodle-puppies" className="button primary">Goldendoodle Puppies</Link>
            <Link href="/puppies/coat-traits" className="button secondary">Coat Traits</Link>
          </div>
        </article>
        <article className="doodle-generation-map" aria-label="Doodle generation planning path">
          {doodleGenerationCards.map((generation, index) => (
            <div className={`generation-map-step ${generation.label === "Multigen" ? "featured" : ""}`} key={generation.label}>
              <span className="generation-map-number">{index + 1}</span>
              <div>
                <strong>{generation.label}</strong>
                <p>{generation.title}</p>
              </div>
            </div>
          ))}
        </article>
      </section>
      <section className="content-section doodle-generation-grid-section">
        <SectionHeader
          eyebrow="Quick Comparison"
          title="What the generation labels mean"
          copy="These definitions are intentionally simple. The label matters, but parent selection and trait testing are what make the label useful."
        />
        <div className="doodle-generation-grid">
          {doodleGenerationCards.map((generation) => (
            <article className={`doodle-generation-card ${generation.label === "Multigen" ? "featured" : ""}`} key={generation.label}>
              <div className="generation-card-topline">
                <span>{generation.label}</span>
                <p>{generation.title}</p>
              </div>
              <h3>{generation.formula}</h3>
              <p>{generation.copy}</p>
              <ul>
                {generation.signals.map((signal) => <li key={signal}>{signal}</li>)}
              </ul>
            </article>
          ))}
        </div>
      </section>
      <section className="content-section doodle-generation-ranch-section">
        <article className="doodle-generation-ranch-card">
          <div className="doodle-generation-ranch-copy">
            <p className="eyebrow">Why Multigen Matters Here</p>
            <h2>Red Ranch selection happens over time.</h2>
            <p>Multigen breeding gives us room to make more intentional decisions instead of chasing a label. We can evaluate the dogs in front of us, keep back the traits we want to preserve, and continue refining for family life.</p>
            <p>That does not mean every multigen puppy is identical. It means the pairing is planned with more information: parent dogs, coat genetics, health traits, structure, size, temperament, and what previous generations have shown us.</p>
          </div>
          <div className="doodle-generation-question-panel">
            <h3>Better questions than &ldquo;what generation?&rdquo;</h3>
            <ul className="check-list">
              {doodleGenerationQuestions.map((question) => <li key={question}>{question}</li>)}
            </ul>
          </div>
        </article>
      </section>
      <section className="content-section doodle-generation-faq">
        <div className="section-heading">
          <p className="eyebrow">Family Questions</p>
          <h2>What this means when choosing a puppy</h2>
        </div>
        <div className="doodle-generation-faq-grid">
          {doodleGenerationFaqs.map(({ question, answer }) => (
            <article key={question}>
              <h3>{question}</h3>
              <p>{answer}</p>
            </article>
          ))}
        </div>
      </section>
      <CTASection
        title="Want help choosing the right fit?"
        copy="Tell us what matters most: size, coat, temperament, timing, and family rhythm. We will help point you toward the right Red Ranch path."
        primaryHref="/apply"
        primaryLabel="Apply for a Puppy"
        secondaryHref="/puppies/current-litters"
        secondaryLabel="View Current Litters"
      />
    </Layout>
  );
}

function CoatTraitsPage() {
  return (
    <Layout>
      <PageHero
        className="coat-guide-hero"
        eyebrow="Coat Traits"
        title="Coat traits, at a glance"
        copy="See the colors, textures, and white markings families ask us about most."
      />
      <div className="coat-guide">
        <p className="coat-guide-image-note">These are illustrative images, not photos of Red Ranch puppies or currently available puppies.</p>
        <section className="coat-guide-section" aria-labelledby="coat-texture-title">
          <div className="coat-guide-heading">
            <h2 id="coat-texture-title">Coat texture</h2>
            <p>Look at the shape of the hair. Texture alone does not tell you how much a dog will shed.</p>
          </div>
          <div className="coat-guide-textures">
            {coatTextureTraits.map((trait) => <CoatTraitCard trait={trait} kind="texture" key={trait.name} />)}
          </div>
          <details className="coat-guide-genetics">
            <summary>What about low-shedding genetics?</summary>
            <p>Shedding is separate from curl. A “TT” shedding result can point toward lighter shedding, but furnishings and other genes matter too. No coat is guaranteed non-shedding or hypoallergenic.</p>
          </details>
        </section>
        <section className="coat-guide-section" aria-labelledby="coat-color-title">
          <div className="coat-guide-heading">
            <h2 id="coat-color-title">Color & pattern</h2>
            <p>Color names describe a look; a photo alone cannot confirm a dog’s genetics.</p>
          </div>
          <div className="coat-guide-colors">
            {coatColorTraits.map((trait) => <CoatTraitCard trait={trait} key={trait.name} />)}
          </div>
        </section>
        <section className="coat-guide-section" aria-labelledby="coat-marking-title">
          <div className="coat-guide-heading">
            <h2 id="coat-marking-title">White markings</h2>
            <p>These names tell you where the white appears.</p>
          </div>
          <div className="coat-guide-markings">
            {coatMarkings.map((trait) => <CoatTraitCard trait={trait} kind="marking" key={trait.name} />)}
          </div>
        </section>
        <div className="coat-guide-next">
          <div>
            <h2>Have a coat preference?</h2>
            <p>Use these examples when telling us what you hope to find. Every puppy’s coat is individual.</p>
            <p className="coat-guide-related">Curious about F1, F1B, or multigen? <Link href="/puppies/doodle-generations" className="inline-link">Read the generations guide</Link>.</p>
          </div>
          <Link href="/puppies/available" className="button primary">Find Your Puppy <ArrowRight size={18} aria-hidden="true" /></Link>
        </div>
      </div>
    </Layout>
  );
}

function CategoryPage({ title, copy, links }) {
  return (
    <Layout>
      <PageHero eyebrow="Red Ranch Dogs" title={title} copy={copy} />
      <section className="tile-grid">
        {links.map((link) => (
          <article className="text-card" key={link.href}>
            <h2>{link.label}</h2>
            <Link href={link.href} className="inline-link">View page</Link>
          </article>
        ))}
      </section>
    </Layout>
  );
}

function PuppyAlertSignup() {
  return (
    <section className="footer-alert" aria-labelledby="puppy-alert-title">
      <div>
        <p className="premium-kicker">Puppy Alerts</p>
        <h2 id="puppy-alert-title">Get Red Ranch puppy updates.</h2>
        <p>Be first to know about available puppies, upcoming litters, and Red Ranch Dogs news.</p>
      </div>
      <LeadForm formType="newsletter" title="Puppy Alert Email" compact newsletterOnly />
    </section>
  );
}

function collectFormPayload(formData) {
  const payload = {};

  for (const [key, value] of formData.entries()) {
    const cleanValue = typeof value === "string" ? value.trim() : value;
    if (!cleanValue) continue;
    payload[key] = payload[key] ? `${payload[key]}, ${cleanValue}` : cleanValue;
  }

  return payload;
}

const formSuccessMessages = {
  application: "Application received. Submitting an application does not reserve a puppy or waitlist position.",
  contact: "Thank you. Your message was received, and we will follow up soon.",
  guardian: "Thank you. Your guardian application was received, and we will follow up soon.",
  newsletter: "You are on the Puppy Alerts list. We will keep you posted on litters and availability.",
  stud: "Thank you. Your stud inquiry was received, and we will follow up about timing and next steps.",
  waitlist: "Thank you. Your waitlist note was received, and we will follow up soon."
};

const formSubmitLabels = {
  application: "Submit Application",
  contact: "Send Message",
  guardian: "Submit Guardian Application",
  newsletter: "Submit",
  stud: "Send Stud Inquiry",
  waitlist: "Send Waitlist Note"
};

const formNextStepNotes = {
  application: "We review each application before discussing availability, waitlist timing, or a reservation.",
  contact: "Your note will be routed to the right follow-up, whether it is puppy availability, waitlist timing, guardians, or stud services.",
  guardian: "We will review location, home setup, fenced yard, and timing before scheduling a fit conversation.",
  stud: "We will review stud fit, cycle timing, service type, and brucellosis status before coordinating the next step.",
  waitlist: "We will reply with breed-specific waitlist guidance, deposit details, and current litter timing."
};

const applicationSuccessSteps = [
  ["We review the fit", "We compare your preferences with current availability, waitlist timing, and any puppy or litter you mentioned."],
  ["We contact you", "We use the contact details in your application to share the relevant options and answer questions."],
  ["A reservation is separate", "An application alone does not reserve a puppy or create a waitlist position. We will explain the applicable next step after review."]
];

const requiredFieldsByForm = {
  application: [
    ["name", "full name"],
    ["email", "email"],
    ["phone", "phone"],
    ["preferredBreed", "breed interest"],
    ["processAgreement", "process agreement"],
    ["signature", "electronic signature"]
  ],
  contact: [
    ["name", "name"],
    ["email", "email"],
    ["message", "message"]
  ],
  guardian: [
    ["name", "full name"],
    ["email", "email"],
    ["phone", "phone"],
    ["location", "city or area"],
    ["guardianType", "guardian interest"],
    ["guardianDistance", "distance from Salado"],
    ["housing", "housing"],
    ["fencedYard", "secure fenced yard"],
    ["guardianAgreement", "guardian agreement"]
  ],
  newsletter: [["email", "email"]],
  stud: [
    ["name", "full name"],
    ["email", "email"],
    ["phone", "phone"],
    ["femaleDogName", "female dog name"],
    ["femaleDogBreed", "female dog breed"],
    ["brucellosisStatus", "brucellosis status"],
    ["studGoals", "stud goals"],
    ["studPolicyAgreement", "stud policy agreement"]
  ],
  waitlist: [
    ["name", "name"],
    ["email", "email"],
    ["preferredBreed", "preferred breed"]
  ]
};

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value || "");
}

function validateLeadPayload(formType, payload) {
  const requiredFields = requiredFieldsByForm[formType] || [];
  const missingFields = requiredFields.filter(([key]) => !payload[key]);

  if (missingFields.length) {
    const missingLabels = missingFields.map(([, label]) => label);
    return {
      fieldName: missingFields[0][0],
      message: `Please add ${formatList(missingLabels)} before submitting.`,
      missingLabels
    };
  }

  if (payload.email && !isValidEmail(payload.email)) {
    return {
      fieldName: "email",
      message: "Please enter a valid email address before submitting.",
      missingLabels: ["a valid email address"]
    };
  }

  return null;
}

function FormSuccessPanel({ formType }) {
  if (formType !== "application") return null;

  return (
    <div className="form-success-panel">
      <div className="form-success-heading">
        <p className="eyebrow">Receipt confirmed</p>
        <h3>What happens next</h3>
      </div>
      <div className="form-success-steps">
        {applicationSuccessSteps.map(([title, copy]) => (
          <article key={title}>
            <CheckCircle2 size={18} aria-hidden="true" />
            <div>
              <strong>{title}</strong>
              <p>{copy}</p>
            </div>
          </article>
        ))}
      </div>
      <div className="form-success-actions">
        <Link href="/puppies/current-litters" className="button secondary">Current Litters</Link>
        <Link href="/process/how-it-works" className="button primary">How It Works</Link>
      </div>
    </div>
  );
}

function formatList(items) {
  if (items.length <= 1) return items[0] || "";
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

const trackingParamKeys = {
  utm_source: "utmSource",
  utm_medium: "utmMedium",
  utm_campaign: "utmCampaign",
  utm_content: "utmContent",
  utm_term: "utmTerm",
  gclid: "gclid",
  gbraid: "gbraid",
  wbraid: "wbraid"
};

const attributionStorageKey = "rrdAttribution";
const attributionMaxLength = 512;
const trackingPayloadKeys = Object.values(trackingParamKeys);

function cleanTrackingValue(value = "") {
  return String(value || "").trim().slice(0, attributionMaxLength);
}

function readStoredAttribution() {
  if (typeof window === "undefined") return {};

  const stores = [];
  try {
    if (window.localStorage) stores.push(window.localStorage);
  } catch {
    // Storage access can throw before reads in restricted browsing modes.
  }
  try {
    if (window.sessionStorage) stores.push(window.sessionStorage);
  } catch {
    // Storage access can throw before reads in restricted browsing modes.
  }

  for (const store of stores) {
    try {
      const parsed = JSON.parse(store.getItem(attributionStorageKey) || "{}");
      if (parsed && typeof parsed === "object") return parsed;
    } catch {
      // Attribution should never block the public form flow.
    }
  }

  return {};
}

function writeStoredAttribution(attribution) {
  if (typeof window === "undefined") return;

  const stores = [];
  try {
    if (window.localStorage) stores.push(window.localStorage);
  } catch {
    // Storage handles can throw before writes in restricted browsing modes.
  }
  try {
    if (window.sessionStorage) stores.push(window.sessionStorage);
  } catch {
    // Storage handles can throw before writes in restricted browsing modes.
  }

  stores.forEach((store) => {
    try {
      store?.setItem(attributionStorageKey, JSON.stringify(attribution));
    } catch {
      // Storage can fail in private or restricted browsing modes.
    }
  });
}

function currentTrackingParams() {
  if (typeof window === "undefined") return {};

  const search = new window.URLSearchParams(window.location.search);
  const tracking = {};

  Object.entries(trackingParamKeys).forEach(([queryKey, payloadKey]) => {
    const value = cleanTrackingValue(search.get(queryKey));
    if (value) tracking[payloadKey] = value;
  });

  return tracking;
}

function hasTrackingParams(tracking) {
  return Object.values(tracking).some(Boolean);
}

function captureCurrentAttribution() {
  if (typeof window === "undefined") return {};

  const existing = readStoredAttribution();
  const params = currentTrackingParams();
  const now = new Date().toISOString();
  const currentUrl = cleanTrackingValue(window.location.href);
  const referrer = cleanTrackingValue(document.referrer);
  const nextAttribution = { ...existing };

  if (!nextAttribution.firstLandingPage) {
    nextAttribution.firstCapturedAt = now;
    nextAttribution.firstLandingPage = currentUrl;
    nextAttribution.firstReferrer = referrer;

    Object.entries(params).forEach(([key, value]) => {
      nextAttribution[`first${key[0].toUpperCase()}${key.slice(1)}`] = value;
    });
  }

  if (hasTrackingParams(params) || !nextAttribution.lastLandingPage) {
    nextAttribution.lastCapturedAt = now;
    nextAttribution.lastLandingPage = currentUrl;
    nextAttribution.lastReferrer = referrer;

    trackingPayloadKeys.forEach((key) => {
      delete nextAttribution[`last${key[0].toUpperCase()}${key.slice(1)}`];
    });

    Object.entries(params).forEach(([key, value]) => {
      nextAttribution[`last${key[0].toUpperCase()}${key.slice(1)}`] = value;
    });
  }

  writeStoredAttribution(nextAttribution);
  return nextAttribution;
}

function collectTrackingPayload() {
  if (typeof window === "undefined") return {};

  const currentParams = currentTrackingParams();
  const attribution = captureCurrentAttribution();

  return {
    landingPage: cleanTrackingValue(window.location.href),
    referrer: cleanTrackingValue(document.referrer),
    utmSource: currentParams.utmSource || attribution.lastUtmSource || attribution.firstUtmSource || "",
    utmMedium: currentParams.utmMedium || attribution.lastUtmMedium || attribution.firstUtmMedium || "",
    utmCampaign: currentParams.utmCampaign || attribution.lastUtmCampaign || attribution.firstUtmCampaign || "",
    utmContent: currentParams.utmContent || attribution.lastUtmContent || attribution.firstUtmContent || "",
    utmTerm: currentParams.utmTerm || attribution.lastUtmTerm || attribution.firstUtmTerm || "",
    gclid: currentParams.gclid || attribution.lastGclid || attribution.firstGclid || "",
    gbraid: currentParams.gbraid || attribution.lastGbraid || attribution.firstGbraid || "",
    wbraid: currentParams.wbraid || attribution.lastWbraid || attribution.firstWbraid || "",
    firstLandingPage: attribution.firstLandingPage || "",
    firstReferrer: attribution.firstReferrer || "",
    firstUtmSource: attribution.firstUtmSource || "",
    firstUtmMedium: attribution.firstUtmMedium || "",
    firstUtmCampaign: attribution.firstUtmCampaign || "",
    firstUtmContent: attribution.firstUtmContent || "",
    firstUtmTerm: attribution.firstUtmTerm || "",
    firstGclid: attribution.firstGclid || "",
    firstGbraid: attribution.firstGbraid || "",
    firstWbraid: attribution.firstWbraid || "",
    lastLandingPage: attribution.lastLandingPage || "",
    lastReferrer: attribution.lastReferrer || "",
    lastUtmSource: attribution.lastUtmSource || "",
    lastUtmMedium: attribution.lastUtmMedium || "",
    lastUtmCampaign: attribution.lastUtmCampaign || "",
    lastUtmContent: attribution.lastUtmContent || "",
    lastUtmTerm: attribution.lastUtmTerm || "",
    lastGclid: attribution.lastGclid || "",
    lastGbraid: attribution.lastGbraid || "",
    lastWbraid: attribution.lastWbraid || ""
  };
}

const studInquiryOptions = Array.from(
  new Set(Object.values(studDetails).map((stud) => stud.name).filter(Boolean))
);

function ChoiceGroup({ legend, name, options, required = false, optional = false, defaultValues = [] }) {
  const selectedValues = new Set(defaultValues.filter(Boolean));

  return (
    <fieldset className="choice-group" aria-required={required ? "true" : undefined}>
      <legend>
        {legend}
        {required && <span className="required-mark">Required</span>}
        {optional && <OptionalMark />}
      </legend>
      <div className="option-grid">
        {options.map((option) => (
          <label className="checkbox-line" key={option}>
            <input name={name} type="checkbox" value={option} defaultChecked={selectedValues.has(option)} />
            <span>{option}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function applicationBreedInterest(...values) {
  const text = values.filter(Boolean).join(" ").toLowerCase();
  if (text.includes("goldendoodle")) return "Goldendoodle";
  if (text.includes("cavapoo")) return "Cavapoo";
  if (text.includes("bernedoodle")) return "Bernedoodle";
  return "";
}

function OptionalMark() {
  return <span className="optional-mark">Optional</span>;
}

function applicationOptionalStartsOpen(applicationInterest) {
  if (!applicationInterest || applicationInterest.type === "breed") return false;
  return Boolean(String(applicationInterest.label || "").trim());
}

function optionalFieldHasValue(field) {
  if (!field?.name) return false;
  if (field.type === "checkbox" || field.type === "radio") return field.checked;
  return Boolean(String(field.value || "").trim());
}

function ApplicationOptionalDetails({ startOpen = false, children }) {
  const [open, setOpen] = useState(startOpen);
  const detailsRef = useRef(null);

  useLayoutEffect(() => {
    const details = detailsRef.current;
    if (!details) return;
    const hasValue = [...details.querySelectorAll("input, select, textarea")].some(optionalFieldHasValue);
    if (hasValue) setOpen(true);
  }, []);

  return (
    <details
      className="application-optional-details"
      ref={detailsRef}
      open={open}
      onToggle={(event) => {
        const nextOpen = event.currentTarget.open;
        setOpen((current) => (current === nextOpen ? current : nextOpen));
      }}
    >
      <summary>Add more details (optional)</summary>
      <div
        className="application-optional-fields"
        onChange={(event) => {
          if (optionalFieldHasValue(event.target)) setOpen(true);
        }}
      >
        {children}
      </div>
    </details>
  );
}

function ApplicationFields({ initialInterest, applicationInterest, onInterestChange }) {
  const specificInterestDefault = initialInterest?.label || "";
  const breedInterestDefault = [initialInterest?.breed].filter(Boolean);

  return (
    <div className="application-form-sections">
      <section className="form-section">
        <div className="form-section-heading">
          <p className="eyebrow">Step 1</p>
          <h3>Contact Info</h3>
          <p>Required contact details are marked by the browser. Location is optional.</p>
        </div>
        <div className="field-grid">
          <label>
            Full name
            <input name="name" required autoComplete="name" />
          </label>
          <label>
            Email
            <input name="email" type="email" required autoComplete="email" />
          </label>
          <label>
            Phone
            <input name="phone" required autoComplete="tel" inputMode="tel" />
          </label>
          <label>
            <span className="field-label">City / state <OptionalMark /></span>
            <input name="location" autoComplete="address-level2" placeholder="Austin, Texas" />
          </label>
        </div>
      </section>

      <div className="application-form-note">
        {applicationInterest ? (
          <p className="application-interest-confirmation">
            Starting with: <strong>{applicationInterest.type === "breed" ? applicationInterest.breed : applicationInterest.label}</strong>. You can edit this below.
          </p>
        ) : (
          <>
            <p>You do not need to choose a puppy or litter before applying.</p>
            <div className="application-form-links" aria-label="Helpful application links">
              <a href="/process/pricing" target="_blank" rel="noreferrer" aria-label="Pricing (opens in a new tab)" onClick={() => trackNavigationIntent("/process/pricing")}>Pricing</a>
              <a href="/process/how-it-works" target="_blank" rel="noreferrer" aria-label="How it works (opens in a new tab)">How it works</a>
              <a href="/puppy-guide" target="_blank" rel="noreferrer" aria-label="Puppy Guide (opens in a new tab)">Puppy Guide</a>
              <a href="/process/faq" target="_blank" rel="noreferrer" aria-label="FAQ (opens in a new tab)">FAQ</a>
            </div>
          </>
        )}
      </div>

      <section className="form-section">
        <div className="form-section-heading">
          <p className="eyebrow">Step 2</p>
          <h3>Puppy Interest</h3>
          <p>Choose a breed, then add as much or as little detail as you have.</p>
        </div>
        <div className="field-grid">
          <ChoiceGroup
            legend="Breed interest"
            name="preferredBreed"
            options={["Goldendoodle", "Cavapoo", "Bernedoodle", "Not sure yet"]}
            required
            defaultValues={breedInterestDefault}
          />
        </div>
        <ApplicationOptionalDetails startOpen={applicationOptionalStartsOpen(initialInterest)}>
          <div className="field-grid">
          <label>
            <span className="field-label">Gender preference <OptionalMark /></span>
            <select name="genderPreference" defaultValue="" aria-label="Gender preference">
              <option value="">No preference yet</option>
              <option>Male</option>
              <option>Female</option>
              <option>No preference</option>
            </select>
          </label>
          <ChoiceGroup
            legend="Size preference"
            name="sizePreference"
            options={["Micro mini (10-15 lbs)", "Mini (15-35 lbs)", "Not sure yet"]}
            optional
          />
          <label>
            <span className="field-label">Timing <OptionalMark /></span>
            <select name="timing" defaultValue="" aria-label="Timing">
              <option value="">Not sure yet</option>
              <option>Ready now</option>
              <option>Within 1-3 months</option>
              <option>Within 3-6 months</option>
              <option>6+ months from now</option>
              <option>Flexible</option>
            </select>
          </label>
          <label className="full">
            <span className="field-label">Specific puppy, litter, or parent pairing <OptionalMark /></span>
            <input
              name="specificInterest"
              defaultValue={specificInterestDefault}
              onChange={onInterestChange}
              placeholder="Example: Ranger, Birdie + Waylon, Honey + Bram, or not sure yet"
            />
          </label>
          {initialInterest && initialInterest.type !== "breed" && (
            <label className="checkbox-line full application-openness-option">
              <input
                name="specificInterest"
                type="checkbox"
                value="Also open to similar or future litters"
              />
              <span>I am also open to a similar puppy or future litter.</span>
            </label>
          )}
          </div>
          <div className="form-section-heading">
            <p className="eyebrow">Optional</p>
            <h3>Fit and Logistics</h3>
            <p>These optional details help us recommend the clearest next step.</p>
          </div>
          <div className="field-grid">
          <label>
            <span className="field-label">What best describes your home? <OptionalMark /></span>
            <select name="homeDescription" defaultValue="" aria-label="What best describes your home?">
              <option value="">Choose if helpful</option>
              <option>Family with children</option>
              <option>Adult household</option>
              <option>Single adult</option>
              <option>Couple</option>
              <option>Other</option>
            </select>
          </label>
          <label className="full">
            <span className="field-label">What are you looking for in a puppy? <OptionalMark /></span>
            <textarea name="puppyFitNotes" rows="3" placeholder="Personality, energy level, timing, family needs, or anything that would help us guide you." />
          </label>
          <label>
            <span className="field-label">Pickup or delivery needs <OptionalMark /></span>
            <select name="pickupOrDelivery" defaultValue="" aria-label="Pickup or delivery needs">
              <option value="">Not sure yet</option>
              <option>We can pick up in Salado, Texas</option>
              <option>We may need delivery help</option>
              <option>Not sure yet</option>
            </select>
          </label>
          <label className="full">
            <span className="field-label">Anything else you want us to know? <OptionalMark /></span>
            <textarea name="message" rows="3" placeholder="Questions, personality preferences, timing notes, or anything helpful." />
          </label>
          <label>
            <span className="field-label">How did you hear about Red Ranch Dogs? <OptionalMark /></span>
            <select name="hearAbout" defaultValue="" aria-label="How did you hear about Red Ranch Dogs?">
              <option value="">Optional</option>
              <option>Google search</option>
              <option>Instagram</option>
              <option>Facebook</option>
              <option>Referral / friend</option>
              <option>Previous Red Ranch Dogs family</option>
              <option>Website / online search</option>
              <option>Other</option>
            </select>
          </label>
          </div>
        </ApplicationOptionalDetails>
      </section>

      <section className="form-section">
        <div className="form-section-heading">
          <p className="eyebrow">Step 4</p>
          <h3>Review and Send</h3>
          <p>Confirm the required agreement and signature.</p>
        </div>
        <div className="field-grid">
          <label className="checkbox-line full">
            <input name="processAgreement" type="checkbox" value="Understands process, pricing, deposit policy, and spay/neuter agreement" required />
            <span>I understand the Red Ranch Dogs process, pricing, deposit policy, and spay/neuter agreement.</span>
          </label>
          <label className="full">
            Electronic signature
            <input name="signature" required placeholder="Type your full name" />
          </label>
        </div>
      </section>
    </div>
  );
}

function ContactFields({ buyerInquiry = null }) {
  const [requestedPuppy, setRequestedPuppy] = useState(() => applicationQueryValue("interest"));
  const isBuyerInquiry = Boolean(buyerInquiry);
  useEffect(() => {
    if (!isBuyerInquiry) return undefined;
    // Puppy links on this page only change the query. Keep the selected puppy
    // in step with navigation while preserving the family's other answers.
    const onInterestChange = () => setRequestedPuppy(applicationQueryValue("interest"));
    window.addEventListener("popstate", onInterestChange);
    return () => window.removeEventListener("popstate", onInterestChange);
  }, [isBuyerInquiry]);
  const selectedPuppy = buyerInquiry?.puppies.some((puppy) => puppy.slug === requestedPuppy) ? requestedPuppy : "";
  if (buyerInquiry) return (
    <div className="field-grid">
      <input type="hidden" name="inquiryType" value="Available puppy" />
      <input type="hidden" name="preferredBreed" value="Goldendoodle" />
      <input type="hidden" name="breedSlug" value={buyerInquiry.litter.breedSlug} />
      <input type="hidden" name="litterSlug" value={buyerInquiry.litter.slug} />
      <label>Name<input name="name" required autoComplete="name" /></label>
      <label>Email<input name="email" type="email" required autoComplete="email" /></label>
      <label>Phone<input name="phone" required autoComplete="tel" inputMode="tel" /></label>
      <label>Which puppy interests you?
        <select key={requestedPuppy} name="puppySlug" defaultValue={selectedPuppy} aria-label="Puppy of interest">
          <option value="">The litter in general</option>
          {buyerInquiry.puppies.map((puppy) => <option value={puppy.slug} key={puppy.slug}>{puppy.name}</option>)}
        </select>
      </label>
      <label>Does November 19–21 go-home timing work?
        <select name="timing" required defaultValue="" aria-label="Go-home timing fit">
          <option value="" disabled>Choose one</option>
          <option value="Yes, November 19-21 works">Yes</option>
          <option value="I need to discuss timing">I need to discuss timing</option>
        </select>
      </label>
      <label className="full">What would you like to know?<textarea name="message" rows="3" required placeholder="A short question is fine." /></label>
    </div>
  );
  return (
    <div className="application-form-sections">
      <section className="form-section">
        <div className="form-section-heading">
          <p className="eyebrow">Contact</p>
          <h3>Send Us a Note</h3>
          <p>Ask about puppy availability, upcoming litters, waitlist timing, or anything else you need help with.</p>
        </div>
        <div className="field-grid">
          <label>
            Name
            <input name="name" required autoComplete="name" />
          </label>
          <label>
            Email
            <input name="email" type="email" required autoComplete="email" />
          </label>
          <label>
            Phone
            <input name="phone" autoComplete="tel" inputMode="tel" />
          </label>
          <label>
            Preferred reply
            <select name="preferredContactMethod" defaultValue="" aria-label="Preferred reply">
              <option value="">Optional</option>
              <option>Text</option>
              <option>Call</option>
              <option>Email</option>
              <option>No preference</option>
            </select>
          </label>
          <label>
            What can we help with?
            <select name="inquiryType" defaultValue="" aria-label="What can we help with?">
              <option value="" disabled>Select one</option>
              <option>Available puppy</option>
              <option>Upcoming litter</option>
              <option>Application or waitlist</option>
              <option>Guardian program</option>
              <option>Stud services</option>
              <option>General question</option>
            </select>
          </label>
          <label>
            Preferred breed
            <select name="preferredBreed" defaultValue="" aria-label="Preferred breed">
              <option value="">Optional</option>
              <option>Goldendoodle</option>
              <option>Cavapoo</option>
              <option>Bernedoodle</option>
              <option>Not sure yet</option>
            </select>
          </label>
          <label className="full">
            Message
            <textarea name="message" rows="4" required placeholder="A short note is perfect. Tell us what you are wondering about." />
          </label>
        </div>
      </section>
    </div>
  );
}

function StudInquiryFields() {
  return (
    <div className="application-form-sections">
      <div className="application-form-note">
        <p>Stud inquiries are for breeding programs. A short note is enough to start the conversation.</p>
        <div className="application-form-links" aria-label="Helpful stud service links">
          <Link href="/stud-services/our-studs">View studs</Link>
          <Link href="/stud-services/reproductive-services">Service details</Link>
        </div>
      </div>

      <section className="form-section">
        <div className="form-section-heading">
          <p className="eyebrow">Step 1</p>
          <h3>Breeder Contact</h3>
          <p>Tell us who to follow up with and the best way to coordinate timing.</p>
        </div>
        <div className="field-grid">
          <label>
            Full name
            <input name="name" required autoComplete="name" />
          </label>
          <label>
            Program / kennel name
            <input name="programName" placeholder="Optional" />
          </label>
          <label>
            Email
            <input name="email" type="email" required autoComplete="email" />
          </label>
          <label>
            Phone
            <input name="phone" required autoComplete="tel" inputMode="tel" />
          </label>
        </div>
      </section>

      <section className="form-section">
        <div className="form-section-heading">
          <p className="eyebrow">Step 2</p>
          <h3>Stud Interest</h3>
          <p>Let us know if you already have a stud in mind or what traits you are hoping to pair for.</p>
        </div>
        <div className="field-grid">
          <label>
            Preferred stud
            <select name="preferredStud" defaultValue="" aria-label="Preferred stud">
              <option value="">Not sure yet</option>
              {studInquiryOptions.map((studName) => <option key={studName}>{studName}</option>)}
            </select>
          </label>
          <label>
            Service type
            <select name="serviceType" defaultValue="" aria-label="Service type">
              <option value="" disabled>Select one</option>
              <option>Artificial insemination at Red Ranch Dogs</option>
              <option>Shipped semen</option>
              <option>Not sure yet</option>
            </select>
          </label>
          <label>
            Cycle timing
            <select name="cycleTiming" defaultValue="" aria-label="Cycle timing">
              <option value="" disabled>Select one</option>
              <option>Planning ahead</option>
              <option>Currently in heat</option>
              <option>Next cycle soon</option>
              <option>Progesterone testing has started</option>
              <option>Not sure yet</option>
            </select>
          </label>
          <label className="full">
            What are you looking for?
            <textarea name="studGoals" rows="3" required placeholder="Stud preference, size, coat, color, structure, temperament, timing, or questions." />
          </label>
        </div>
      </section>

      <section className="form-section">
        <div className="form-section-heading">
          <p className="eyebrow">Step 3</p>
          <h3>Your Female</h3>
          <p>Just the basics are enough for the first inquiry. We can request records once timing is closer.</p>
        </div>
        <div className="field-grid">
          <label>
            Female dog name
            <input name="femaleDogName" required placeholder="Dam name" />
          </label>
          <label>
            Female dog breed
            <input name="femaleDogBreed" required placeholder="Goldendoodle, Cavapoo, Bernedoodle..." />
          </label>
          <label className="full">
            Brucellosis status
            <select name="brucellosisStatus" required defaultValue="" aria-label="Brucellosis status">
              <option value="" disabled>Select one</option>
              <option>Negative test completed</option>
              <option>Test is scheduled</option>
              <option>Will complete before service</option>
              <option>I have questions about the requirement</option>
            </select>
          </label>
          <label className="checkbox-line full">
            <input name="studPolicyAgreement" type="checkbox" value="Understands negative brucellosis and payment timing requirements" required />
            <span>I understand a current negative brucellosis test is required before service, and payment is due before breeding or shipment.</span>
          </label>
          <label className="full">
            Anything else we should know?
            <textarea name="message" rows="3" placeholder="Progesterone notes, vet clinic details, shipping questions, or anything helpful." />
          </label>
        </div>
      </section>
    </div>
  );
}

function GuardianFields() {
  return (
    <div className="application-form-sections">
      <section className="form-section">
        <div className="form-section-heading">
          <p className="eyebrow">Step 1</p>
          <h3>Contact Info</h3>
          <p>Tell us who to follow up with and where your family is located.</p>
        </div>
        <div className="field-grid">
          <label>
            Full name
            <input name="name" required autoComplete="name" />
          </label>
          <label>
            Email
            <input name="email" type="email" required autoComplete="email" />
          </label>
          <label>
            Phone
            <input name="phone" required autoComplete="tel" inputMode="tel" />
          </label>
          <label>
            City / area
            <input name="location" required autoComplete="address-level2" placeholder="Salado, Belton, Georgetown..." />
          </label>
        </div>
      </section>

      <section className="form-section">
        <div className="form-section-heading">
          <p className="eyebrow">Step 2</p>
          <h3>Home Fit</h3>
          <p>Guardian families need a stable home setup and clear communication with Red Ranch Dogs.</p>
        </div>
        <div className="field-grid">
          <label>
            Guardian interest
            <select name="guardianType" defaultValue="" required aria-label="Guardian interest">
              <option value="" disabled>Select one</option>
              <option>Female guardian</option>
              <option>Stud guardian</option>
              <option>Either / not sure yet</option>
            </select>
          </label>
          <label>
            Distance from Salado
            <select name="guardianDistance" defaultValue="" required aria-label="Distance from Salado">
              <option value="" disabled>Select one</option>
              <option>In Salado or very close</option>
              <option>Within 30 minutes</option>
              <option>30-60 minutes away</option>
              <option>More than 1 hour away</option>
            </select>
          </label>
          <label>
            Housing
            <select name="housing" defaultValue="" required aria-label="Housing">
              <option value="" disabled>Select one</option>
              <option>Own home</option>
              <option>Long-term renter</option>
              <option>Other</option>
            </select>
          </label>
          <label>
            Secure fenced yard
            <select name="fencedYard" defaultValue="" required aria-label="Secure fenced yard">
              <option value="" disabled>Select one</option>
              <option>Yes</option>
              <option>No</option>
              <option>Planning to add one</option>
            </select>
          </label>
          <label>
            Children in the home
            <select name="childrenInHome" defaultValue="" aria-label="Children in the home">
              <option value="">Optional</option>
              <option>Yes</option>
              <option>No</option>
            </select>
          </label>
          <label>
            Other pets
            <select name="otherPets" defaultValue="" aria-label="Other pets">
              <option value="">Optional</option>
              <option>No other pets</option>
              <option>Yes - all spayed/neutered</option>
              <option>Yes - one or more intact pets</option>
              <option>Other / needs explanation</option>
            </select>
          </label>
          <label>
            Preferred breed
            <select name="preferredBreed" defaultValue="" aria-label="Preferred breed">
              <option value="">Optional</option>
              <option>Goldendoodle</option>
              <option>Cavapoo</option>
              <option>Bernedoodle</option>
              <option>Not sure yet</option>
            </select>
          </label>
        </div>
      </section>

      <section className="form-section">
        <div className="form-section-heading">
          <p className="eyebrow">Step 3</p>
          <h3>Guardian Interest</h3>
          <p>A short note helps us understand whether the program may be a good fit.</p>
        </div>
        <div className="field-grid">
          <label className="full">
            Schedule and dog experience
            <textarea name="dogExperience" rows="3" placeholder="Tell us about your daily schedule, dog experience, and household rhythm." />
          </label>
          <label className="full">
            Why are you interested in the guardian program?
            <textarea name="guardianReason" rows="3" placeholder="What interests you about being a guardian family?" />
          </label>
          <label>
            Best time for a phone call
            <select name="phoneCallTiming" defaultValue="" aria-label="Best time for a phone call">
              <option value="">Optional</option>
              <option>Weekdays</option>
              <option>Evenings</option>
              <option>Weekends</option>
              <option>Flexible</option>
            </select>
          </label>
          <label className="checkbox-line full">
            <input name="guardianAgreement" type="checkbox" value="Understands guardian requirements and phone conversation before placement" required />
            <span>I understand guardian families need a secure fenced yard, clear communication, local availability for breeding-related visits, and a phone conversation before moving forward.</span>
          </label>
        </div>
      </section>
    </div>
  );
}

function LeadForm({ formType, title, compact = false, newsletterOnly = false, guardianFields = false, applicationInterest = null, initialInterest = applicationInterest, onInterestChange, buyerInquiry = null }) {
  const { location, navigator, crypto } = globalThis;
  const [status, setStatus] = useState("");
  const [statusType, setStatusType] = useState("");
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const pendingSubmissionId = useRef("");
  const submissionInFlight = useRef(false);
  const statusRef = useRef(null);
  const focusStatus = useRef(false);
  const statusId = useId();
  const formRef = useRef(null);
  const [invalidField, setInvalidField] = useState("");
  const [missingSummary, setMissingSummary] = useState([]);

  useLayoutEffect(() => {
    if (status && focusStatus.current) {
      statusRef.current?.focus();
      focusStatus.current = false;
    }
  }, [status, busy]);

  useEffect(() => {
    if (!invalidField) return undefined;
    const fields = [...formRef.current.elements].filter((field) => field.name === invalidField);
    const previous = fields.map((field) => field.getAttribute("aria-describedby"));
    fields.forEach((field) => {
      field.setAttribute("aria-invalid", "true");
      field.setAttribute("aria-describedby", [field.getAttribute("aria-describedby"), statusId].filter(Boolean).join(" "));
    });
    return () => fields.forEach((field, index) => {
      field.removeAttribute("aria-invalid");
      if (previous[index]) field.setAttribute("aria-describedby", previous[index]);
      else field.removeAttribute("aria-describedby");
    });
  }, [invalidField, statusId]);
  const applicationFields = formType === "application" && !newsletterOnly;
  const contactFields = formType === "contact" && !newsletterOnly;
  const guardianApplicationFields = formType === "guardian" && guardianFields && !newsletterOnly;
  const studInquiryFields = formType === "stud" && !newsletterOnly;
  const submitLabel = buyerInquiry ? "Send Puppy Inquiry" : formSubmitLabels[formType] || "Submit";
  const nextStepNote = buyerInquiry
    ? "We will follow up about your selected puppy or this litter. Sending an inquiry does not reserve a puppy."
    : newsletterOnly ? "" : formNextStepNotes[formType];

  function updateStatus(message, type) {
    setStatus(message);
    setStatusType(type);
  }

  function onFormFocusCapture() {
    const pagePath = compactPath(location.pathname);
    if (!claimFormStart(formType, pagePath)) return;
    trackSiteEvent("form_start", {
      formType,
      path: pagePath
    });
  }

  async function onSubmit(event) {
    event.preventDefault();
    if (submissionInFlight.current || submitted) return;
    const formElement = event.currentTarget;
    setInvalidField("");
    setMissingSummary([]);
    const successMessage = formSuccessMessages[formType];
    updateStatus("", "");
    const form = new FormData(formElement);
    if (form.get("companyWebsite")?.trim()) {
      formElement.reset();
      updateStatus(successMessage, "success");
      return;
    }

    const payload = collectFormPayload(form);
    if (buyerInquiry) {
      const selectedPuppy = buyerInquiry.puppies.find((puppy) => puppy.slug === payload.puppySlug);
      payload.specificInterest = selectedPuppy ? `${selectedPuppy.name} - ${buyerInquiry.litter.name}` : buyerInquiry.litter.name;
    }
    const eventContext = {
      formType,
      path: compactPath(location.pathname),
      ...(buyerInquiry || applicationInterest ? {
        breedSlug: buyerInquiry?.litter.breedSlug || applicationInterest?.breedSlug || "",
        litterSlug: buyerInquiry?.litter.slug || applicationInterest?.litterSlug || "",
        puppySlug: payload.puppySlug || applicationInterest?.puppySlug || ""
      } : {})
    };
    trackSiteEvent("form_submit_attempt", eventContext);
    const validationError = validateLeadPayload(formType, payload);
    if (validationError) {
      trackSiteEvent("form_validation_error", eventContext);
      setMissingSummary(validationError.missingLabels || []);
      setInvalidField(validationError.fieldName);
      const field = formElement.elements[validationError.fieldName];
      (field?.length ? field[0] : field)?.focus?.();
      updateStatus(validationError.message, "error");
      return;
    }

    submissionInFlight.current = true;
    setBusy(true);
    payload.formType = formType;
    payload.formTitle = title;
    payload.page = location.pathname;
    payload.currentUrl = location.href;
    payload.referrer = document.referrer;
    payload.userAgent = navigator.userAgent;
    payload.submittedAt = new Date().toISOString();
    try {
      Object.assign(payload, collectTrackingPayload());
    } catch {
      // Tracking should never block a family from sending a form.
    }

    payload.submissionId = pendingSubmissionId.current ||= crypto.randomUUID();
    try {
      const serverMessage = await submitFormPayload(payload);
      eventContext.submissionId = payload.submissionId;
      trackSiteEvent("form_submit_success", eventContext);
      if (buyerInquiry) trackSiteEvent("puppy_buyer_inquiry_success", eventContext);
      if (formType === "application") {
        trackSiteEvent("puppy_buyer_application_success", eventContext);
      }
      formElement.reset();
      focusStatus.current = true;
      updateStatus(
        serverMessage && serverMessage[0] !== "T"
          ? serverMessage
          : successMessage,
        "success"
      );
      setSubmitted(true);
    } catch (error) {
      trackSiteEvent("form_submit_error", eventContext);
      focusStatus.current = true;
      updateStatus(error.message || "Unable to submit right now. Please call or text us.", "error");
    } finally {
      submissionInFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <form
      className={`lead-form ${compact ? "compact" : ""}`}
      data-form-type={formType}
      ref={formRef}
      noValidate={applicationFields || undefined}
      onChange={(event) => {
        if (event.target.name === invalidField) {
          setInvalidField("");
          setMissingSummary([]);
          updateStatus("", "");
        }
      }}
      aria-busy={busy}
      onFocusCapture={onFormFocusCapture}
      onReset={() => (pendingSubmissionId.current = "")}
      onSubmit={onSubmit}
    >
      <h2>{title}</h2>
      <input type="hidden" name="source" value="red-ranch-dogs-site" />
      {applicationInterest?.breedSlug && <input type="hidden" name="breedSlug" value={applicationInterest.breedSlug} />}
      {applicationInterest?.litterSlug && <input type="hidden" name="litterSlug" value={applicationInterest.litterSlug} />}
      {applicationInterest?.puppySlug && <input type="hidden" name="puppySlug" value={applicationInterest.puppySlug} />}
      <label className="form-honeypot" aria-hidden="true">
        Company website
        <input name="companyWebsite" tabIndex="-1" autoComplete="off" />
      </label>
      {!submitted && !newsletterOnly && applicationFields && <ApplicationFields initialInterest={initialInterest} applicationInterest={applicationInterest} onInterestChange={onInterestChange} />}
      {!submitted && !newsletterOnly && contactFields && <ContactFields buyerInquiry={buyerInquiry} />}
      {!submitted && !newsletterOnly && studInquiryFields && <StudInquiryFields />}
      {!submitted && !newsletterOnly && guardianApplicationFields && <GuardianFields />}
      {!submitted && !newsletterOnly && !applicationFields && !contactFields && !studInquiryFields && !guardianApplicationFields && (
        <div className="field-grid">
          <label>
            Name
            <input name="name" required autoComplete="name" />
          </label>
          <label>
            Email
            <input name="email" type="email" required autoComplete="email" />
          </label>
          <label>
            Phone
            <input name="phone" autoComplete="tel" inputMode="tel" />
          </label>
          <label>
            Preferred breed
            <select name="preferredBreed" defaultValue="" required aria-label="Preferred breed">
              <option value="" disabled>Select one</option>
              <option>Goldendoodle</option>
              <option>Cavapoo</option>
              <option>Bernedoodle</option>
              <option>Not sure yet</option>
            </select>
          </label>
          <label className="full">
            Message
            <textarea name="message" rows="4" placeholder="Tell us about your timing, size preference, and questions." />
          </label>
        </div>
      )}
      {!submitted && newsletterOnly && (
        <label className="newsletter-email-field">
          <span>Email Address</span>
          <input name="email" type="email" required autoComplete="email" placeholder="Email Address" />
        </label>
      )}
      {!submitted && nextStepNote && (
        <p className="form-next-step">
          <CheckCircle2 size={18} aria-hidden="true" />
          <span>{nextStepNote}</span>
        </p>
      )}
      {!submitted && missingSummary.length > 0 && (
        <div className="form-status error form-error-summary" role="alert">
          <p>Please add:</p>
          <ul>
            {missingSummary.map((label) => <li key={label}>{label}</li>)}
          </ul>
        </div>
      )}
      {!submitted && <button className="button primary" disabled={busy} type="submit">
        {busy ? "Sending..." : submitLabel} <Send size={16} />
      </button>}
      {status && (
        <div ref={statusRef} id={statusId} tabIndex={-1} className={`form-status ${statusType}`} role={statusType === "error" ? "alert" : "status"} aria-live="polite">
          <p>{status}</p>
          {statusType === "error" && !invalidField && <p>Your answers are still here. Please try again, or call or text us for help.</p>}
        </div>
      )}
      {statusType === "success" && <FormSuccessPanel formType={formType} />}
    </form>
  );
}

function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="premium-footer">
      <PuppyAlertSignup />
      <div className="footer-main">
        <div className="footer-brand">
          <img src={brand.logo} alt={brand.name} />
        </div>
        <nav className="footer-links" aria-label="Footer navigation">
          <div className="footer-link-row">
            <Link href="/puppies/available">Available Puppies</Link>
            <Link href="/puppies/current-litters">Current Litters</Link>
            <Link href="/puppies/upcoming-litters">Upcoming Litters</Link>
            <Link href="/process/pickup-and-delivery#photos-and-pickup">Already reserved? Photos and pickup help</Link>
          </div>
          <div className="footer-link-row">
            <Link href="/apply">Apply</Link>
            <Link href="/process/pricing">Pricing</Link>
            <Link href="/puppy-guide">Puppy Guide</Link>
            <Link href="/process/faq">FAQ</Link>
            <Link href="/contact">Contact</Link>
            <Link href="/privacy">Privacy</Link>
          </div>
          <div className="footer-link-row">
            <a href={brand.sms}>Text Us</a>
            <a href={`mailto:${brand.email}`}>Email</a>
            <a href={brand.instagram} target="_blank" rel="noreferrer">Instagram</a>
            <a href={brand.googleReviews} target="_blank" rel="noreferrer">Google Reviews</a>
          </div>
        </nav>
      </div>
      <div className="footer-bottom">
        <span>© {year} {brand.name}.</span>
        <span>Family-run in {brand.location}.</span>
      </div>
    </footer>
  );
}

function NotFoundPage() {
  const recoveryLinks = [
    { href: "/puppies/current-litters", label: "Current Litters", copy: "See the litters growing now, weekly photos, and availability notes." },
    { href: "/puppies/upcoming-litters", label: "Upcoming Litters", copy: "Preview planned pairings and expected timing for future Red Ranch Dogs litters." },
    { href: "/apply", label: "Apply", copy: "Start the puppy application when you are ready to talk through fit and timing." },
    { href: "/contact", label: "Contact", copy: "Send us a quick note if you are looking for a specific puppy, litter, or parent dog." }
  ];

  return (
    <Layout>
      <PageHero
        eyebrow="Page moved"
        title="Let's get you back on track"
        copy="This page may have moved during the Red Ranch Dogs site update. Use one of these quick paths to get back to puppies, litters, or the application."
        className="compact-page-hero"
      />
      <section className="tile-grid four page-directory-grid not-found-link-grid">
        {recoveryLinks.map((link) => (
          <article className="text-card compact-card" key={link.href}>
            <h2>{link.label}</h2>
            <p>{link.copy}</p>
            <Link href={link.href} className="inline-link">View page</Link>
          </article>
        ))}
      </section>
      <CTASection
        title="Still looking for something?"
        copy="Tell us what you were trying to find and we will point you toward the right puppy, litter, process, or parent dog page."
        primaryHref="/contact"
        primaryLabel="Contact Us"
        secondaryHref="/"
        secondaryLabel="Back to Home"
      />
    </Layout>
  );
}

const categories = {
  "/about": {
    title: "About Red Ranch Dogs",
    copy: "Learn about pricing, FAQs, contact information, our team, our story, and reviews.",
    links: navGroups.find((group) => group.label === "About").links
  },
  "/puppies-1": {
    title: "Puppies",
    copy: "Browse available puppies, current litters, upcoming litters, breed pages, and puppy care information.",
    links: navGroups.find((group) => group.label === "Puppies").links
  },
  "/parents-1": {
    title: "Parents",
    copy: "Meet the mamas and studs behind the Red Ranch Dogs program.",
    links: navGroups.find((group) => group.label === "Parents").links
  },
  "/application-1": {
    title: "Getting Your Puppy",
    copy: "Review how it works, pricing, the waitlist, what comes home, pickup, and delivery.",
    links: navGroups.find((group) => group.label === "Getting Your Puppy").links
  },
  "/studservices": {
    title: "Stud Services",
    copy: "Review stud services and reproductive education resources.",
    links: navGroups.find((group) => group.label === "Stud Services").links
  }
};

export default function App() {
  const [path, setPath] = useState(pathNow());

  useEffect(() => {
    if ("scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }
  }, []);

  useEffect(() => {
    captureCurrentAttribution();
  }, [path]);

  useEffect(() => {
    const onTrackedClick = (event) => {
      const anchor = event.target?.closest?.("a[href]");
      if (!anchor) return;
      const href = anchor.getAttribute("href") || "";
      const isExternalAction =
        href.startsWith("sms:") ||
        href.startsWith("mailto:") ||
        href.startsWith("tel:") ||
        href.startsWith("http");

      if (isExternalAction) {
        trackNavigationIntent(href);
      }
    };

    document.addEventListener("click", onTrackedClick, true);
    return () => document.removeEventListener("click", onTrackedClick, true);
  }, []);

  useEffect(() => {
    const onRoute = () => setPath(pathNow());
    window.addEventListener("popstate", onRoute);
    return () => window.removeEventListener("popstate", onRoute);
  }, []);

  useEffect(() => {
    const destination = clientRedirects[path];
    if (!destination) return;
    window.history.replaceState({}, "", destination);
    setPath(pathNow());
  }, [path]);

  useLayoutEffect(() => {
    if (clientRedirects[path]) return undefined;
    const hash = hashNow();
    const savedScrollY = Number(window.history.state?.scrollY) || 0;
    const cancelInitialScroll = hash
      ? scheduleRouteScroll(hash, "smooth")
      : scheduleRoutePosition(savedScrollY);
    const routeScrollTimers = [100, 250, 500, 900].map((delay) => window.setTimeout(() => {
      if (hash) scrollToRouteTarget(hash, "auto");
      else scrollToRoutePosition(savedScrollY);
    }, delay));
    // Late image/layout retries must never override someone already reading,
    // focusing a field, or activating a link on the newly rendered route.
    const stopRestoring = () => {
      cancelInitialScroll();
      routeScrollTimers.forEach((timer) => window.clearTimeout(timer));
    };
    const interactionEvents = ["pointerdown", "wheel", "touchstart", "keydown"];
    interactionEvents.forEach((name) => window.addEventListener(name, stopRestoring, { capture: true, passive: true }));
    return () => {
      stopRestoring();
      interactionEvents.forEach((name) => window.removeEventListener(name, stopRestoring, true));
    };
  }, [path]);

  useEffect(() => {
    if (clientRedirects[path]) return;
    applySeo(path);
    resetFormStarts();
    trackGa4PageView(path);
  }, [path]);

  // Vite selects one hook at build time. The static build retains its original memoized pages.
  const page = (import.meta.env.CRM_SNAPSHOT ? useSnapshotPage : useMemo)(() => {
    const routes = {
      "/": <HomePage />,
      "/home-maple": <HomePage />,
      "/puppy-guide": <Layout><PuppyGuideHome Link={Link} /></Layout>,
      "/puppies": <PuppiesOverviewPage />,
      "/puppies/available": <AvailablePuppiesPage />,
      "/puppies/current-litters": <CurrentLittersPage />,
      "/puppies/upcoming-litters": <UpcomingLittersPage />,
      "/puppies/previous-litters": <PreviousLittersPage />,
      "/puppies/goldendoodle-puppies": <BreedPageTemplate breed={breedProfiles.find((breed) => breed.slug === "goldendoodle-puppies")} />,
      "/puppies/cavapoo-puppies": <BreedPageTemplate breed={breedProfiles.find((breed) => breed.slug === "cavapoo-puppies")} />,
      "/puppies/bernedoodle-puppies": <BreedPageTemplate breed={breedProfiles.find((breed) => breed.slug === "bernedoodle-puppies")} />,
      "/puppies/what-comes-with-your-puppy": <WhatsIncludedPage />,
      "/puppies/coat-traits": <CoatTraitsPage />,
      "/puppies/doodle-generations": <DoodleGenerationsPage />,
      "/parents": <ParentsDirectoryPage />,
      "/parents/mamas": <ParentsDirectoryPage role="mama" />,
      "/parents/studs": <ParentsDirectoryPage role="stud" />,
      "/parents/goldendoodle-parents": <BreedParentDirectoryPage breedSlug="goldendoodle-puppies" />,
      "/parents/cavapoo-parents": <BreedParentDirectoryPage breedSlug="cavapoo-puppies" />,
      "/parents/bernedoodle-parents": <BreedParentDirectoryPage breedSlug="bernedoodle-puppies" />,
      "/process": <ProcessOverviewPage />,
      "/process/how-it-works": <ApplicationProcessPage />,
      "/process/pricing": <PricingPage />,
      "/process/application-and-waitlist": <JoinWaitlistPage />,
      "/process/waitlist": <WaitlistPage />,
      "/process/faq": <FaqPage />,
      "/process/pickup-and-delivery": <PickupDeliveryPage />,
      "/stud-services": <StudServicesPage />,
      "/stud-services/our-studs": <StudServicesPage />,
      "/stud-services/reproductive-services": <ReproductiveServicesPage />,
      "/stud-services/reproductive-education": <ReproEducationPage />,
      "/stud-services/shipping-and-collection-info": <StudServicesPage />,
      "/guardian-program": <GuardianProgramPage />,
      "/guardian-program/application": <GuardianApplicationPage />,
      "/guardian-program/current-guardian-opportunities": <GuardianOpportunitiesPage />,
      "/guardian-program/faq": <GuardianFaqPage />,
      "/about": <AboutOverviewPage />,
      "/about/our-family": <FamilyPage />,
      "/about/meet-the-team": <TeamPage />,
      "/about/reviews": <ReviewsPage />,
      "/apply": <ApplicationPage />,
      "/prices": <PricingPage />,
      "/faq": <FaqPage />,
      "/contact": <ContactPage />,
      "/privacy": <PrivacyPage />,
      "/contact-1": <ContactPage />,
      "/meet-our-team": <TeamPage />,
      "/our-family": <FamilyPage />,
      "/reviews-1": <ReviewsPage />,
      "/what-come-with-your-puppy": <WhatsIncludedPage />,
      "/available-puppies": <AvailablePuppiesPage />,
      "/current-litters": <CurrentLittersPage />,
      "/upcoming-litters": <UpcomingLittersPage />,
      "/previous-litters": <PreviousLittersPage />,
      "/coat-traits": <CoatTraitsPage />,
      "/doodle-generations": <DoodleGenerationsPage />,
      "/dams": <ParentsPage type="dams" />,
      "/evie-nicks": <ParentsPage type="dams" />,
      "/studs": <ParentsPage type="studs" />,
      "/our-studs": <StudServicesPage />,
      "/reproductive-education": <ReproEducationPage />,
      "/guardianprogram": <GuardianProgramPage />,
      "/guardian-application": <GuardianApplicationPage />,
      "/stop-the-marking": <StopMarkingPage />,
      "/join-our-waitlist": <JoinWaitlistPage />,
      "/application-process": <ApplicationProcessPage />,
      "/waitlist": <WaitlistPage />,
      "/puppy-application": <ApplicationPage />
    };

    if (routes[path]) return routes[path];
    const guideArticle = articleForPath(path);
    if (guideArticle) return <Layout><PuppyGuideArticle article={guideArticle} Link={Link} /></Layout>;
    const puppy = publicPuppyProfiles.find((item) => `/puppies/${item.slug}` === path);
    if (puppy) return <PuppyDetailPage puppy={puppy} />;
    const galleryLitter = litterForPastPuppyGalleryPath(path);
    if (galleryLitter) return <PastPuppyGalleryPage litter={galleryLitter} />;
    const litter = publicLitterProfiles.find((item) => `/litters/${item.slug}` === path);
    if (litter) return <LitterPage litter={litter} />;
    const parent = publicParentProfiles.find((item) => `/parents/${item.slug}` === path);
    if (parent) return <ParentDetailPage parent={parent} />;
    if (previousLitterArchiveGroups[path]) return <PreviousLitterArchivePage archive={previousLitterArchiveGroups[path]} />;
    if (previousLitterDetails[path]) return <PreviousLitterDetailPage litter={previousLitterDetails[path]} href={path} />;
    if (litterDetails[path]) return <LitterDetailPage litter={litterDetails[path]} />;
    if (studDetails[path]) return <StudDetailPage stud={studDetails[path]} />;
    if (damGroups[path]) return <DamGroupPage group={damGroups[path]} />;
    if (damDetails[path]) return <DamDetailPage dam={damDetails[path]} />;
    if (categories[path]) return <CategoryPage {...categories[path]} />;
    return <NotFoundPage />;
  }, [path]);

  return page;
}
