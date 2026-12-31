import { catalog, isAvailable, statusLabel } from "./accuracy/catalog.mjs";
import { parse } from "./accuracy/markup.mjs";
import { checkLitterPage, checkPuppyCards, litterLabel } from "./accuracy/pages.mjs";
import { listsOnAvailablePuppyPages, litterCardAvailability } from "../src/litterCardAvailability.js";
import { displayLitters } from "../src/litterDisplay.js";
import { compareUpcomingLitters } from "../src/upcomingLitterOrder.js";
import { guidePath, guideArticles, articlePath } from "../src/data/puppyGuide.js";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { URL } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright";
import { createServer, preview as startPreview } from "vite";

const preview = process.argv.includes("--preview");
const port = Number(process.env.PUBLIC_ROUTE_SMOKE_PORT || (preview ? 5215 : 5214));
const baseUrl = process.env.PUBLIC_ROUTE_SMOKE_BASE_URL || `http://127.0.0.1:${port}`;
const useExternalServer = Boolean(process.env.PUBLIC_ROUTE_SMOKE_BASE_URL);
if (preview && !["127.0.0.1", "localhost", "[::1]"].includes(new URL(baseUrl).hostname)) {
  throw new Error("Run --preview against a local build only.");
}
const viewports = [
  { name: "mobile", width: 390, height: 844, isMobile: true, hasTouch: true },
  { name: "desktop", width: 1440, height: 900, isMobile: false, hasTouch: false }
];

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function normalize(value = "") {
  return String(value || "").trim().toLowerCase();
}

function profileActionLabel(puppy) {
  const status = normalize(puppy.status);
  if (["reserved", "matched", "selected", "sold", "gone home"].includes(status)) return "photos and pickup help";
  return status === "available" ? `apply for ${puppy.name}` : "see available puppies";
}

function isPublicRecord(item = {}) {
  const visibility = normalize(item.visibility || "public");
  return visibility !== "hidden" && visibility !== "private";
}

async function waitForServer() {
  const signal = globalThis.AbortSignal.timeout(25000);
  let lastError;

  while (!signal.aborted) {
    try {
      const response = await fetch(baseUrl, { signal });
      await response.body?.cancel();
      if (response.ok) return;
      lastError = new Error(`HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }

    await delay(400);
  }

  throw new Error(`Public route smoke server did not respond at ${baseUrl}`, { cause: lastError });
}

async function launchBrowser() {
  try {
    return await chromium.launch({ channel: "chrome", headless: true });
  } catch {
    return chromium.launch({ headless: true });
  }
}

const puppies = readJson("src/data/puppies.json").filter(isPublicRecord);
const daisyPuppies = puppies.filter((puppy) => puppy.litterSlug === "daisy-waylon-october-2026");
const whitleyPuppies = puppies.filter((puppy) => puppy.litterSlug === "whitley-wyatt-november-2026");
const savedLitters = readJson("src/data/litters.json").filter(isPublicRecord);
const litters = displayLitters(savedLitters, puppies);
// Recheck the browser DOM against the saved roster after React has mounted.
const records = catalog({
  puppies, litters: savedLitters, previousLitters: readJson("src/data/previousLitters.json"),
  breeds: readJson("src/data/breeds.json")
}, (where, reason) => { throw new Error(where + " | " + reason); });
const firstUpcomingLitter = litters.filter((litter) => /planned|upcoming/.test(normalize(litter.status))).sort(compareUpcomingLitters)[0];
const publicParents = readJson("src/data/parents.json").filter(isPublicRecord);
const litterBySlug = new Map(litters.map((litter) => [litter.slug, litter]));
const currentLitters = litters.filter(litter => normalize(litter.status) === "current litter");
const currentGoldendoodles = currentLitters.filter(litter => litter.breedSlug === "goldendoodle-puppies");
const lunaArchived = litterBySlug.get("luna-rose-sundance-december-2026").status === "Previous Litter";
const mabelArchived = litterBySlug.get("mabel-bram-december-2026").status === "Previous Litter";
const archiveDetail = { expectedStatus: "Previous litter", archive: true, allowArchivedPuppies: true };
const noCurrent = ["no current litters are listed right now.", "view upcoming litters"];
const latestLitterWeek = (slug) => puppies.find((puppy) => puppy.litterSlug === slug)?.weeklyPhotos?.[0]?.week;
const galleryCount = (slug) => litterBySlug.get(slug).weeklyUpdateGallery.length;
const availablePuppies = puppies.filter((puppy) => normalize(puppy.status) === "available");
const featuredAvailablePuppies = availablePuppies.filter((puppy) => litterBySlug.get(puppy.litterSlug)?.featuredAvailable === true);
const litterCardLabel = (slug) => litterCardAvailability(litterBySlug.get(slug), puppies.filter((puppy) => puppy.litterSlug === slug)).label;
const listedAvailablePuppies = puppies.filter((puppy) => listsOnAvailablePuppyPages(puppy, litterBySlug.get(puppy.litterSlug)));
const hiddenAvailablePuppies = availablePuppies.filter((puppy) => !listsOnAvailablePuppyPages(puppy, litterBySlug.get(puppy.litterSlug)));
const lunaRosePuppies = puppies.filter((puppy) => puppy.litterSlug === "luna-rose-sundance-december-2026");
const mabelBramPuppies = puppies.filter((puppy) => puppy.litterSlug === "mabel-bram-december-2026");
const decemberPuppies = [...lunaRosePuppies, ...mabelBramPuppies];
const decemberNotListed = decemberPuppies.filter(p => !listedAvailablePuppies.includes(p)).map(p => p.name);
if (!mabelBramPuppies.some(isAvailable)) decemberNotListed.push("mabel + bram");
const luna = records.bySlug.get("luna-rose-sundance-december-2026");
const mabel = records.bySlug.get("mabel-bram-december-2026");
function detailText(litter) {
  if (litter.stage === "previous") return ["previous litter"];
  const expected = [litterLabel(litter, true), litter.priceRange];
  if (litter.roster.some(isAvailable)) expected.push("apply for a puppy");
  if (litter.roster.length && litter.roster.every(p => statusLabel(p) === "pending")) {
    expected.push("availability is pending", "join the waitlist");
  }
  return expected;
}
function profileText(puppy) {
  const label = statusLabel(puppy);
  if (records.bySlug.get(puppy.litterSlug).stage === "previous") return [label];
  return [label, puppy.price];
}
const defaultListedBreed = ["goldendoodle-puppies", "cavapoo-puppies", "bernedoodle-puppies"].find((slug) => listedAvailablePuppies.some((puppy) => puppy.breedSlug === slug));
const defaultListedPuppies = listedAvailablePuppies.filter((puppy) => puppy.breedSlug === defaultListedBreed);
const openGuardianNames = puppies
  .filter((puppy) => normalize(puppy.guardianOpportunity?.status) === "open")
  .map((puppy) => puppy.name);
const closedGuardianNames = puppies
  .filter((puppy) => puppy.guardianOpportunity && normalize(puppy.guardianOpportunity?.status) !== "open")
  .map((puppy) => puppy.name);

const routeExpectations = [
  { route: guidePath, requiredText: ["a good start", "choosing your puppy", "bringing puppy home", "care & training"], requiredSelectors: [".guide-card", ".guide-topics"] },
  ...guideArticles.map((article) => ({ route: articlePath(article), requiredText: [article.title, "sources & further reading", article.takeaway || article.intro], requiredSelectors: [".guide-contents", ".guide-article-body"] })),
  {
    route: "/",
    requiredText: ["red ranch dogs", "available puppies", ...listedAvailablePuppies.map((puppy) => puppy.name), "apply"],
    forbiddenText: ["country-raised doodles", "loved by families nationwide", "our doodles", "hugo poe", ...hiddenAvailablePuppies.map((puppy) => puppy.name), ...decemberNotListed],
    requiredSelectors: [".premium-header", "main", ".premium-footer"],
    homeLitterCheck: {
      label: litters.some((litter) => normalize(litter.status) === "current litter") ? "Current Litters" : "Upcoming Litters",
      href: litters.some((litter) => normalize(litter.status) === "current litter") ? "/puppies/current-litters" : "/puppies/upcoming-litters",
      showUpcoming: litters.some((litter) => normalize(litter.status) === "current litter") && litters.some((litter) => normalize(litter.status) === "planned litter")
    }
  },
  ...[
    { fixture: "home-current-only", label: "Current Litters", href: "/puppies/current-litters", showUpcoming: false },
    { fixture: "home-upcoming-only", label: "Upcoming Litters", href: "/puppies/upcoming-litters", showUpcoming: false },
    { fixture: "home-both", label: "Current Litters", href: "/puppies/current-litters", showUpcoming: true }
  ].map((state) => ({ route: `/?fixture=${state.fixture}`, requiredSelectors: ["main"], homeLitterCheck: state })),
  {
    route: "/puppies/available",
    requiredText: listedAvailablePuppies.length ? ["find your puppy", ...defaultListedPuppies.map((puppy) => puppy.name), "bernedoodles"] : ["find your puppy", "no puppies are listed as available right now", "view current litters", "view upcoming litters", "how our waitlist works"],
    forbiddenText: [...hiddenAvailablePuppies.map((puppy) => puppy.name), ...decemberNotListed],
    requiredSelectors: listedAvailablePuppies.length ? [".puppy-finder-route-nav", ".available-puppy-browser", ".available-puppy-card"] : [".puppy-finder-route-nav", ".available-empty-hub", ".available-empty-path-card"],
    finderNavCheck: { mode: "available", history: !listedAvailablePuppies.length },
    previewCaptionCheck: !listedAvailablePuppies.length
  },
  {
    route: "/puppies/available?breed=bernedoodle-puppies",
    requiredText: listedAvailablePuppies.length ? ["find your puppy", "no bernedoodle puppies are listed as available right now"] : ["find your puppy", "no puppies are listed as available right now", "view current litters", "view upcoming litters", "how our waitlist works"],
    forbiddenText: ["hugo poe", ...(listedAvailablePuppies.length ? ["bram"] : []), "salem"],
    requiredSelectors: [".puppy-finder-route-nav", ".available-puppy-browser", listedAvailablePuppies.length ? ".litter-browser-empty" : ".available-empty-hub"],
    finderNavCheck: { mode: "available", selectedBreed: "bernedoodle-puppies" }
  },
  {
    route: "/puppies/available?fixture=populated",
    requiredText: ["find your puppy", "layout fixture", "illustrative local fixture", "available"],
    requiredSelectors: [".puppy-finder-route-nav", ".available-puppy-browser", ".available-puppy-card"],
    finderNavCheck: { mode: "available" }
  },
  {
    route: "/puppies/current-litters?breed=cavapoo-puppies",
    requiredText: currentLitters.length ? ["current litters", "no current cavapoo litters are listed right now.", "browse bernedoodles"] : noCurrent,
    forbiddenText: ["winnie + wyatt"],
    requiredSelectors: [".litter-browser", ".litter-browser-empty"],
    litterBrowserCheck: { mode: "current", selectedBreed: "cavapoo-puppies" },
    finderNavCheck: { mode: "current", selectedBreed: "cavapoo-puppies" }
  },
  {
    route: "/puppies/current-litters?breed=goldendoodle-puppies",
    expectedLitterOrder: currentGoldendoodles.map(litter => litter.name),
    requiredText: ["current litters",
      ...(currentLitters.length ? [] : noCurrent),
      ...(lunaArchived ? [] : ["luna rose + sundance", "petite mini multigen goldendoodle", "15–20 pounds", "estimated january 23 - 24, 2027", litterCardLabel("luna-rose-sundance-december-2026")]),
      ...(mabelArchived ? [] : ["mabel + bram", "micro goldendoodle", "birth date", "december 16, 2026", "estimated february 10–14, 2027", litterCardLabel(mabel.slug)])],
    forbiddenText: ["whitley + wyatt", "winnie + wyatt", "lulu + bram", "evie + waylon", "beatrix + enzo", "daisy + waylon", "birdie + waylon", "december 12-14, 2026", "timing to be announced", ...lunaRosePuppies.map((puppy) => puppy.name), ...mabelBramPuppies.map((puppy) => puppy.name)],
    requiredSelectors: [".litter-browser", currentGoldendoodles.length ? ".litter-browser-card" : ".litter-browser-empty",
      ...currentGoldendoodles.map(litter => `.litter-browser-card a[href="/litters/${litter.slug}"]`)],
    litterBrowserCheck: { mode: "current", selectedBreed: "goldendoodle-puppies" },
    finderNavCheck: { mode: "current", selectedBreed: "goldendoodle-puppies" }
  },
  {
    route: "/puppies/current-litters?breed=bernedoodle-puppies",
    requiredText: currentLitters.length ? ["current litters", "no current bernedoodle litters are listed right now"] : noCurrent,
    forbiddenText: ["kylie + ranger", "pregnancy confirmed"],
    requiredSelectors: [".litter-browser-empty"],
    litterBrowserCheck: { mode: "current", selectedBreed: "bernedoodle-puppies" },
    finderNavCheck: { mode: "current", selectedBreed: "bernedoodle-puppies" }
  },
  {
    route: "/puppies/current-litters?breed=cavapoo-puppies&fixture=loading",
    requiredText: ["loading cavapoo litters"],
    forbiddenText: ["no current litters are listed right now."],
    requiredSelectors: [".litter-browser-load-state[role='status']"]
  },
  {
    route: "/puppies/current-litters?breed=cavapoo-puppies&fixture=error",
    requiredText: ["we could not load cavapoo litters right now."],
    forbiddenText: ["no current litters are listed right now."],
    requiredSelectors: [".litter-browser-load-state[role='alert']"]
  },
  {
    route: "/litters/tilly-cash",
    requiredText: ["Tilly + Cash", "Upcoming litters", "Micro Bernedoodle", "Late February 2027 (tentative)"],
    forbiddenText: ["Puppies born", "Pregnancy confirmed", "Birth date"],
    requiredSelectors: [".litter-detail-back[href*='upcoming-litters']"]
  },
  {
    route: "/puppies/upcoming-litters?breed=goldendoodle-puppies",
    expectedLitterOrder: [],
    requiredText: ["upcoming litters", "no upcoming goldendoodle litters are listed right now.",
      currentGoldendoodles.length ? "view current goldendoodle litters" : "see the goldendoodle waitlist process"],
    forbiddenText: ["mabel + bram", "estimated december 16–20", "lulu + bram", "evie + waylon", "birdie + waylon", "daisy + waylon", "whitley + waylon", "due any day", "expected early october", "october 11-16"],
    requiredSelectors: [".litter-browser", ".litter-browser-empty"],
    litterBrowserCheck: { mode: "upcoming", selectedBreed: "goldendoodle-puppies" },
    finderNavCheck: { mode: "upcoming", selectedBreed: "goldendoodle-puppies" }
  },
  {
    route: "/litters/mabel-bram-december-2026",
    requiredText: ["mabel + bram", "micro goldendoodle", "december 16, 2026", "week 2",
      ...detailText(mabel), ...mabelBramPuppies.map((puppy) => puppy.name)],
    forbiddenText: ["let's get you back on track", "pregnancy confirmed", "estimated december 16–20", "planned litter", ...(mabel.roster.some(isAvailable) ? [] : ["puppies are available"]), "this litter is currently reserved", "puppy photos and details will be shared", "individual puppy profiles are not posted yet", "puppy profiles are coming soon"],
    requiredSelectors: [".litter-detail-hero", ".litter-puppy-list", mabelArchived ? '.litter-detail-back[href="/puppies/previous-litters"]' : '.litter-detail-back[href="/puppies/current-litters?breed=goldendoodle-puppies"]'],
    litterDetailCheck: { ...(mabelArchived ? archiveDetail : { expectedStatus: litterLabel(mabel, true) }), expectedPuppies: mabelBramPuppies.length, expectedGalleryImages: galleryCount("mabel-bram-december-2026"), expectedDescriptor: "Micro Goldendoodles", expectedSize: "10–15 lbs", testParentBack: true }
  },
  {
    route: "/parents/mabel",
    requiredText: ["mabel", "16-pound", "silky-soft", "mabel + bram"],
    requiredSelectors: ["main", 'a[href="/litters/mabel-bram-december-2026"]']
  },
  {
    route: "/puppies/upcoming-litters?breed=cavapoo-puppies",
    expectedLitterOrder: ["Maisie + Wyatt"],
    requiredText: ["maisie + wyatt", "f1b micro cavapoo", "pregnancy confirmed", "$4,500", "december 31, 2026", "late february 2027", "8–10 lb"],
    forbiddenText: ["no upcoming cavapoo litters are listed right now.", "beatrix + enzo", "kylie + ranger", "awaiting pregnancy confirmation"],
    requiredSelectors: [".litter-browser", ".litter-browser-card"],
    litterBrowserCheck: { mode: "upcoming", selectedBreed: "cavapoo-puppies" },
    finderNavCheck: { mode: "upcoming", selectedBreed: "cavapoo-puppies" }
  },
  {
    route: "/litters/maisie-wyatt-2026",
    requiredText: ["maisie + wyatt", "f1b micro cavapoos", "pregnancy confirmed", "$4,500", "estimated birth", "december 31, 2026", "estimated go-home", "late february 2027", "join the waitlist"],
    forbiddenText: ["pregnancy is not yet confirmed", "puppies born", "6 available"],
    requiredSelectors: [".litter-detail-hero", ".litter-parent-portraits", ".litter-about-disclosure", ".litter-primary-cta-section"],
    litterDetailCheck: { expectedStatus: "Pregnancy confirmed", expectedPuppies: 0, expectedDescriptor: "F1B Micro Cavapoos", expectedSize: "8–10 lb", testParentBack: true, expectedAboutText: ["Maisie’s pregnancy is confirmed", "Go-home timing will depend on when the puppies arrive"] }
  },
  {
    route: "/parents/maisie",
    requiredText: ["maisie", "f1 cavapoo", "silky", "maisie + wyatt"],
    requiredSelectors: ["main"]
  },
  {
    route: "/litters/lulu-bram-fall-2026",
    requiredText: ["lulu + bram", "multigen micro goldendoodles", "Previous litter", latestLitterWeek("lulu-bram-fall-2026"), "penn", "dottie", "posy", "merryweather", "10-15 lbs", "birth date", "october 9, 2026", "apply for a future litter"],
    forbiddenText: ["pregnancy confirmed", "confirmed pregnant", "estimated birth", "expected early october"],
    requiredSelectors: [".litter-detail-hero", ".litter-primary-facts", ".litter-parent-portraits", ".litter-about-disclosure", ".litter-primary-cta-section"],
    litterDetailCheck: { expectedStatus: "Previous litter", expectedPuppies: 4, archive: true, allowArchivedPuppies: true, expectedDescriptor: "Multigen Micro Goldendoodles", expectedSize: "10-15 lbs", testParentBack: true }
  },
  {
    route: "/litters/evie-waylon-october-2026",
    requiredText: ["evie + waylon", "petite mini goldendoodles", "Previous litter", latestLitterWeek("evie-waylon-october-2026"), "moran", "nancy", "~20 lbs", "birth date", "october 11, 2026", "apply for a future litter"],
    forbiddenText: ["pregnancy confirmed", "estimated birth", "october 11-16", "due any day", "orange collar boy", "nancy drew"],
    requiredSelectors: [".litter-detail-hero", ".litter-primary-facts", ".litter-parent-portraits", ".litter-about-disclosure", ".litter-primary-cta-section"],
    litterDetailCheck: { expectedStatus: "Previous litter", expectedPuppies: 7, archive: true, allowArchivedPuppies: true, expectedDescriptor: "Petite Mini Goldendoodles", expectedSize: "~20 lbs", testParentBack: true }
  },
  {
    route: "/litters/whitley-wyatt-november-2026",
    requiredText: ["whitley + wyatt", "f1b petite mini goldendoodles", "previous litter", "birth date", "november 8, 2026", "new year's litter", "15-20 lbs", "apply for a future litter", "week 6", "ellis", "sutton", "mercer", "lennox", "liberty", "macy", "astoria", "crosby", "astor"],
    forbiddenText: ["waylon", "pregnancy confirmed", "estimated birth", "$3,200", "to be announced", "availability pending", "~25 lbs", "25-30 lbs", "57.6%", "poodle (small)"],
    requiredSelectors: [".litter-detail-hero", ".litter-parent-portraits", ".litter-about-disclosure", ".litter-primary-cta-section"],
    // Weeks 3 and 4 each have nine covers, Week 5 has three, and Week 6 adds nine.
    litterDetailCheck: { expectedStatus: "Previous litter", archive: true, allowArchivedPuppies: true, expectedPuppies: 9, expectedGalleryImages: 30, expectedDescriptor: "F1B Petite Mini Goldendoodles", expectedSize: "15-20 lbs", testParentBack: true, expectedAboutText: ["Wyatt Earp is the sire", "47.6% Small Poodle", "52.4% Golden Retriever", "100% Small Poodle", "73.8% Small Poodle", "26.2% Golden Retriever", "half of each parent's breed mix", "in essence F1B Goldendoodles", "F1 Goldendoodle bred to Wyatt Earp, a purebred Toy Poodle", "15-20 pounds full grown", "wavy to curly", "Individual puppies can inherit different proportions", "All puppies are reserved", "December 30, 2026 - January 1, 2027"] }
  },
  {
    route: "/litters/luna-rose-sundance-december-2026",
    requiredText: ["luna rose + sundance", "petite mini multigen goldendoodles", "birth date", "december 1, 2026", "week 4",
      ...detailText(luna), ...(lunaArchived ? [] : ["january 23 - 24, 2027"]), ...lunaRosePuppies.map((puppy) => puppy.name)],
    forbiddenText: ["timing to be announced", "this litter is currently reserved", ...(luna.roster.some(p => statusLabel(p) === "waitlist pending") ? [] : ["waitlist pending"])],
    requiredSelectors: [".litter-detail-hero", ".litter-parent-portraits", ".litter-about-disclosure", ".litter-primary-cta-section"],
    litterDetailCheck: { ...(lunaArchived ? archiveDetail : { expectedStatus: litterLabel(luna, true) }), expectedPuppies: lunaRosePuppies.length, expectedGalleryImages: galleryCount("luna-rose-sundance-december-2026"), expectedDescriptor: "Petite Mini Multigen Goldendoodles", expectedSize: "15–20 pounds", expectedAboutText: ["beautiful red chocolates", "B locus", "chocolate pigment", "straight coats", "TT shedding genotype"], testParentBack: true }
  },
  ...lunaRosePuppies.map((puppy) => ({
    route: `/puppies/${puppy.slug}`,
    requiredText: [puppy.name, "luna rose + sundance", "petite mini multigen goldendoodle", "15–20 pounds", "january 23 - 24, 2027",
      ...profileText(puppy), profileActionLabel(puppy), "week 4", "week 3", "week 2"],
    forbiddenText: ["timing to be announced", ...(statusLabel(puppy) === "waitlist pending" ? [] : ["waitlist pending"]), "this litter is currently reserved"],
    requiredSelectors: [".detail-puppy-card", ".puppy-weekly-photo-group", ".puppy-video-section"]
  })),
  ...mabelBramPuppies.map((puppy) => ({
    route: `/puppies/${puppy.slug}`,
    requiredText: [puppy.name, "mabel + bram", "micro goldendoodle", "10–15 lbs full grown", "february 10–14, 2027",
      ...profileText(puppy), profileActionLabel(puppy), "week 2"],
    forbiddenText: ["timing to be announced", ...(isAvailable(puppy) ? [] : ["available. contact", "apply for " + puppy.name]), "this litter is currently reserved", "watch video", "collar"],
    requiredSelectors: [".detail-puppy-card", ".puppy-weekly-photo-group"],
    forbiddenSelectors: [".puppy-video-section", ".puppy-video-link"]
  })),
  {
    route: "/previous-litters-goldendoodles",
    requiredText: ["whitley + wyatt", "daisy + waylon"],
    forbiddenText: ["birdie"],
    requiredSelectors: ['a[href="/litters/whitley-wyatt-november-2026"]', 'a[href="/litters/daisy-waylon-october-2026"]']
  },
  {
    route: "/litters/daisy-waylon-october-2026",
    requiredText: ["daisy + waylon", "previous litter", latestLitterWeek("daisy-waylon-october-2026"), "birth date", "october 24, 2026", "~25 lbs", "max", "cindy lou", "martha may", "donna lou", "betty lou", "grinch"],
    forbiddenText: ["to be announced", "available now", "pregnancy confirmed", "estimated birth", "apply for daisy"],
    requiredSelectors: [".litter-detail-hero", ".litter-parent-portraits", ".litter-about-disclosure", ".litter-image-gallery"],
    litterDetailCheck: { expectedStatus: "Previous litter", archive: true, allowArchivedPuppies: true, expectedPuppies: daisyPuppies.length, expectedDescriptor: "Goldendoodles", expectedSize: "~25 lbs", expectedGalleryImages: galleryCount("daisy-waylon-october-2026"), testParentBack: true, expectedAboutText: ["57.55% Poodle", "42.45% Golden Retriever", "Individual puppies can inherit different proportions"] }
  },
  {
    route: "/parents/evie-nicks",
    requiredText: ["evie nicks", "24 lbs", "evie + waylon"],
    requiredSelectors: ["main"]
  },
  {
    route: "/litters/beatrix-enzo-planned-2026",
    requiredText: ["beatrix + enzo", "f1b-style mini goldendoodles", "previous litter", "25-35 lbs", "birth date", "september 28, 2026", "about this litter", "week 5", "photo gallery"],
    forbiddenText: ["at a glance", "confirmed pregnant", "estimated birth", "september 29, 2026", "november 23-24, 2026", "ask about a beatrix puppy"],
    requiredSelectors: [".litter-detail-hero", ".litter-pairing-card .litter-parent-portraits", ".litter-primary-facts", ".litter-about-disclosure", ".litter-primary-cta-section"],
    forbiddenSelectors: [".beatrix-inquiry-section form"],
    litterDetailCheck: { expectedStatus: "Previous litter", expectedPuppies: 9, expectedGalleryImages: 9, archive: true, allowArchivedPuppies: true }
  },
  {
    route: "/litters/kylie-ranger-late-summer-2026",
    requiredText: ["kylie + ranger", "multigen micro bernedoodles", "reserved", "~25 lbs", "birth date", "september 22, 2026", "november 14-15, 2026", "week 6", "october", "bram", "hugo poe", "ophelia shadow", "salem", "raven"],
    forbiddenText: ["around 25 lbs", "confirmed pregnant", "estimated birth", "september 20-21, 2026", "november 15-16, 2026"],
    requiredSelectors: [".litter-detail-hero", ".litter-primary-facts", ".litter-parent-portraits", ".litter-about-disclosure", ".litter-primary-cta-section"],
    litterDetailCheck: {
      expectedStatus: "Previous litter",
      expectedPuppies: 6,
      archive: true,
      allowArchivedPuppies: true,
      expectedDescriptor: "Multigen Micro Bernedoodles",
      expectedSize: "~25 lbs",
      requireSingleLinePrimary: true
    }
  },
  ...["october", "bram", "hugo-poe", "ophelia-shadow", "salem", "raven"].map((slug) => ({
    route: `/puppies/${slug}`,
    requiredText: ["kylie + ranger", puppies.find((puppy) => puppy.slug === slug).status, "week 6", "week 5", "week 4", "september 22, 2026", "november 14-15, 2026"],
    requiredSelectors: [".detail-puppy-card", ".puppy-weekly-photo-group"]
  })),
  ...["atticus", "twain", "wells", "edith", "darcy", "dickens", "austen", "bronte", "louisa"].map((slug) => ({
    route: `/puppies/${slug}`,
    requiredText: ["beatrix + enzo", puppies.find((puppy) => puppy.slug === slug).status, "week 5", "week 4", "week 3", "september 28, 2026", "november 19-21, 2026"],
    forbiddenText: ["this litter is currently reserved"],
    requiredSelectors: [".detail-puppy-card", ".puppy-weekly-photo-group", ".puppy-video-section"]
  })),
  ...["penn", "dottie", "posy", "merryweather", "moriarty", "sherlock", "watson", "evie-orange-collar-boy", "nancy", "agatha", "columbo"].map((slug) => ({
    route: `/puppies/${slug}`,
    requiredText: [puppies.find((puppy) => puppy.slug === slug).name, puppies.find((puppy) => puppy.slug === slug).status, "week 2", profileActionLabel(puppies.find((puppy) => puppy.slug === slug))],
    forbiddenText: ["nancy drew", "reserve this puppy", ...(normalize(puppies.find((puppy) => puppy.slug === slug).status) !== "available" ? [`apply for ${puppies.find((puppy) => puppy.slug === slug).name}`] : []), ...(slug === "evie-orange-collar-boy" ? ["orange collar boy"] : ["moran"])],
    requiredSelectors: [".detail-puppy-card", ".puppy-weekly-photo-group", ".puppy-video-section"]
  })),
  ...whitleyPuppies.map((puppy) => {
    const available = normalize(puppy.status) === "available";
    const hasWeek5 = ["whitley-astor", "whitley-liberty", "whitley-sutton"].includes(puppy.slug);
    return {
      route: `/puppies/${puppy.slug}`,
      requiredText: [puppy.name, "whitley + wyatt", puppy.status, "week 6", ...(hasWeek5 ? ["week 5"] : []), "week 4", "week 3", "15-20 lbs", profileActionLabel(puppy)],
      forbiddenText: ["availability to be confirmed", "reserve this puppy", ...(!available ? [`apply for ${puppy.name}`] : [])],
      requiredSelectors: [".detail-puppy-card", ".puppy-weekly-photo-group", ".puppy-video-section"]
    };
  }),
  ...daisyPuppies.map((puppy) => {
    const available = normalize(puppy.status) === "available";
    return {
      route: `/puppies/${puppy.slug}`,
      requiredText: [puppy.name, "daisy + waylon", puppy.status, "week 2", profileActionLabel(puppy)],
      forbiddenText: ["availability to be confirmed", "reserve this puppy", ...(!available ? [`apply for ${puppy.name}`] : [])],
      requiredSelectors: [".detail-puppy-card", ".puppy-weekly-photo-group"]
    };
  }),
  {
    route: "/litters/georgia-waylon-may-2026",
    requiredText: ["georgia + waylon", "previous litter", "birth date"],
    requiredSelectors: [".litter-detail-hero", ".litter-primary-facts", ".litter-parent-portraits", ".litter-about-disclosure"],
    litterDetailCheck: { expectedStatus: "Previous litter", expectedPuppies: 5, archive: true, allowArchivedPuppies: true, retiredHref: "/georgia-waylon-may-2026" }
  },
  {
    route: "/litters/reece-wyatt-summer-2026",
    requiredText: ["reece + wyatt", "previous litter", "birth date"],
    requiredSelectors: [".litter-detail-hero", ".litter-primary-facts", ".litter-parent-portraits", ".litter-about-disclosure"],
    litterDetailCheck: { expectedStatus: "Previous litter", expectedPuppies: 6, archive: true, allowArchivedPuppies: true, retiredHref: "/reece-wyatt-summer-2026" }
  },
  ...litters
    .filter((litter) => litter.pastPuppyGallery?.images?.length)
    .map((litter) => ({
      route: `/litters/${litter.slug}/past-puppies`,
      requiredText: [
        litter.pastPuppyGallery.title,
        litter.pastPuppyGallery.ageLabel,
        "helpful visual reference"
      ],
      requiredSelectors: [".past-puppy-gallery-hero", ".past-puppy-photo-grid"]
    })),
  {
    route: "/puppies/goldendoodle-puppies",
    requiredText: ["goldendoodle", ...availablePuppies.filter((puppy) => puppy.breedSlug === "goldendoodle-puppies").slice(0, 1).map((puppy) => puppy.name), "how big will they get", "how to compare goldendoodle puppies", "most red ranch goldendoodles are multigen"],
    forbiddenText: decemberPuppies.filter(p => !isAvailable(p)).map(p => p.name),
    requiredSelectors: [".breed-program-card", ".breed-size-guide-asset", ".breed-priority-section"]
  },
  {
    route: "/puppies/cavapoo-puppies",
    requiredText: ["cavapoo", "how big will they get", "how to compare cavapoo puppies", "coat expectations still vary by pairing"],
    requiredSelectors: [".breed-program-card", ".breed-size-guide-asset", ".breed-priority-section"]
  },
  {
    route: "/puppies/bernedoodle-puppies",
    requiredText: ["bernedoodle", "we do not have available puppies for this breed right now", "how big will they get", "how to compare bernedoodle puppies"],
    forbiddenText: ["hugo poe"],
    requiredSelectors: [".breed-program-card", ".breed-size-guide-asset img[src*='bernedoodle-size-guide']", ".breed-priority-section"]
  },
  {
    route: "/stud-services",
    requiredText: ["stud services", "shipped semen", "bernedoodle studs", "goldendoodle studs", "poodle studs",
      "$1,500 stud fee is nonrefundable once paid", "one heat cycle with up to two sessions or shipments", "$350 per shipment", "$125 per session",
      "within 30 days before the first breeding session or shipment", "full credit within 14 days or rebreed",
      "we credit your stud fee toward a later cycle", "stud fee credits can never be converted to a refund",
      "same dam within 12 months of issue", "we refund unused shipment fees", "one repeat service", "one live puppy doesn’t qualify", "licensed reproductive veterinary clinic",
      "credit the stud as “Red Ranch Dogs”", "pet stores, research facilities or shelters"],
    forbiddenText: ["stud fee is refundable", "refund the stud fee", "full refund"],
    requiredSelectors: [".stud-breeds", ".stud-resources", ".stud-inquiry-shell", "a[href='#stud-inquiry']"]
  },
  {
    route: "/parents/garth-brooks",
    requiredText: ["Garth Brooks", "Stud fee", "$1,500"],
    forbiddenText: ["$2,000", "$2000"]
  },
  {
    route: "/stud-services/our-studs",
    requiredText: ["goldendoodle studs", "bernedoodle studs", "poodle studs", "cavalier king charles spaniel studs", "stud inquiry", "preferred stud", "brucellosis status",
      "for both side-by-side AI and shipped semen", "within 30 days before the first breeding session or shipment", "$1,500 stud fee is nonrefundable once paid"],
    requiredSelectors: [".stud-card-grid", ".stud-inquiry-shell", ".lead-form", "select[name='preferredStud']", "select[name='serviceType']"]
  },
  {
    route: "/apply",
    requiredText: ["puppy application", "you do not need to choose a puppy or litter before applying", "contact info", "puppy interest", "review and send"],
    requiredSelectors: [".application-page-hero", ".application-form-note", ".application-form-sections", ".lead-form",
      "#puppy-agreement-terms a[href='/agreements/red-ranch-dogs-puppy-purchase-agreement-2026-09-17.pdf'][target='_blank']",
      "input[name='processAgreement'][aria-describedby='puppy-agreement-terms']"]
  },
  ...listedAvailablePuppies.map((puppy) => ({
    route: `/apply?interest=${puppy.slug}`,
    requiredText: [`Apply for ${puppy.name}`, puppy.price, "View litter details", litterBySlug.get(puppy.litterSlug).name].filter(Boolean),
    requiredSelectors: [".application-reserve-hero", ".application-puppy-price", ".application-litter-link", ".lead-form"],
    applicationInterestCheck: puppy
  })),
  {
    route: "/apply?interest=not-a-public-puppy",
    requiredText: ["puppy application", "you do not need to choose a puppy or litter before applying"],
    requiredSelectors: [".application-page-hero", ".lead-form"]
  },
  {
    route: "/contact",
    requiredText: ["contact us", "send us a note", "preferred reply", "what can we help with"],
    requiredSelectors: [".contact-page-grid", ".lead-form", "select[name='preferredContactMethod']", "select[name='inquiryType']"]
  },
  { route: "/puppies", requiredSelectors: [".puppy-hub-path-section"] },
  { route: "/puppies/previous-litters", requiredSelectors: [".previous-litter-breed-groups"] },
  { route: "/puppies/coat-traits", requiredSelectors: [".coat-guide"] },
  { route: "/parents", requiredSelectors: [".parent-directory-nav", ".parent-directory-grid"] },
  { route: "/process", requiredSelectors: [".process-overview-path-section"] },
  { route: "/process/how-it-works", requiredText: ["weeks minimum at go-home", "at least 8 weeks old"], requiredSelectors: [".process-compact-section"] },
  { route: "/process/pricing", requiredSelectors: [".pricing-factor-grid"],
    requiredText: ["your written quote confirms your total", "separate signed payment plan", "14 days of that message", "returns and rehoming"] },
  { route: "/process/application-and-waitlist", requiredSelectors: [".streamlined-process-list"] },
  { route: "/process/pickup-and-delivery", requiredSelectors: ["#photos-and-pickup"],
    requiredText: ["within 7 days after the go-home date", "no holding fee", "cleared funds before pickup or delivery", "at handoff"] },
  { route: "/process/faq", requiredSelectors: [".faq-item summary"] },
  { route: "/guardian-program", requiredSelectors: [".guardian-process-card", ".guardian-faq-list .faq-item summary"] },
  { route: "/guardian-program/faq", requiredSelectors: [".faq-list .faq-item[open] summary"] },
  { route: "/stud-services/reproductive-services", requiredText: ["Reproductive Services", "within 30 days before the first breeding session or shipment", "we check viability before the first shipment", "$1,500 stud fee is nonrefundable once paid"] },
  { route: "/stud-services/reproductive-education", requiredText: ["Breeding Timing and Progesterone Testing"] },
  { route: "/stud-agreement", requiredSelectors: [".stud-agreement-form"] },
  { route: "/about", requiredSelectors: [".about-overview-hero"] },
  { route: "/about/our-family", requiredSelectors: [".family-page-hero"] },
  { route: "/about/meet-the-team", requiredSelectors: [".team-page-hero"] },
  { route: "/about/reviews", requiredSelectors: [".reviews-page-hero"] },
  { route: "/privacy", requiredText: ["Privacy"] },
  { route: "/accessibility", requiredText: ["Accessibility", "WCAG 2.1 AA", "support@redranchdogs.com"] },
  {
    route: "/guardian-program/application",
    requiredText: ["guardian application", "guardian interest", "distance from salado", "secure fenced yard"],
    requiredSelectors: [".guardian-before-apply", ".form-shell", ".lead-form", "select[name='guardianType']", "input[name='guardianAgreement']"]
  },
  {
    route: "/guardian-program/current-guardian-opportunities",
    requiredText: ["current guardian opportunities", ...openGuardianNames],
    forbiddenText: closedGuardianNames,
    requiredSelectors: ["main", ".process-status-strip"]
  },
  {
    route: "/puppies/what-comes-with-your-puppy",
    requiredText: ["what comes with your puppy", "two-year genetic health guarantee", "serious inherited or congenital conditions",
      "life-threatening or prevent your dog from functioning as a companion pet", "what does this cover?",
      "puppy pal comfort toy", "vet exam report", "including any repeat treatments", "skipping it doesn’t void genetic coverage",
      "your purchase agreement calls for an indoor home", "avoid strenuous or forced exercise", "we recommend obedience training in the first year"],
    forbiddenText: ["optional flight nanny service", "limited ground transportation", "training treats"],
    requiredSelectors: [".process-checklist-grid", ".check-list-detail", ".check-list-disclosure"],
    guaranteeCheck: true
  },
  {
    route: "/puppies/doodle-generations",
    requiredText: ["doodle generations explained", "multigen", "red ranch"],
    requiredSelectors: [".doodle-generation-hero", ".doodle-generation-grid"]
  }
];

function includesText(pageText, phrase) {
  return pageText.includes(normalize(phrase));
}

async function visibleCount(page, selector) {
  return page.locator(selector).evaluateAll((nodes) => {
    return nodes.filter((node) => {
      const rect = node.getBoundingClientRect();
      const style = window.getComputedStyle(node);
      return rect.width > 1 && rect.height > 1 && style.visibility !== "hidden" && style.display !== "none";
    }).length;
  });
}

async function pageHealth(page) {
  return page.evaluate(() => {
    const documentElement = document.documentElement;
    const body = document.body;
    const viewportWidth = window.innerWidth;
    const visibleElement = (node) => {
      if (!node || node.closest("[hidden], [aria-hidden='true']")) return false;

      const rect = node.getBoundingClientRect();
      const style = window.getComputedStyle(node);
      return rect.width > 1 && rect.height > 1 && style.visibility !== "hidden" && style.display !== "none";
    };
    const textForIdRefs = (idRefs = "") => {
      return idRefs
        .split(/\s+/)
        .map((id) => document.getElementById(id)?.textContent || "")
        .join(" ")
        .trim();
    };
    const accessibleName = (node) => {
      if (!node) return "";

      const labelledBy = node.getAttribute("aria-labelledby");
      const ariaName = node.getAttribute("aria-label") || "";
      const labelText = Array.from(node.labels || [])
        .map((label) => label.textContent || "")
        .join(" ");
      const closestLabelText = node.closest("label")?.textContent || "";
      const textName = node.textContent || "";
      const imageAltText = Array.from(node.querySelectorAll?.("img") || [])
        .map((image) => image.getAttribute("alt") || "")
        .join(" ");

      return [
        ariaName,
        textForIdRefs(labelledBy || ""),
        labelText,
        closestLabelText,
        node.getAttribute("title") || "",
        node.getAttribute("placeholder") || "",
        node.getAttribute("value") || "",
        textName,
        imageAltText
      ]
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
    };
    const describeElement = (node) => {
      const tag = node.tagName.toLowerCase();
      const name = node.getAttribute("name");
      const type = node.getAttribute("type");
      const href = node.getAttribute("href");
      const label = accessibleName(node).slice(0, 48);

      return [tag, name ? `[name="${name}"]` : "", type ? `[type="${type}"]` : "", href ? `[href="${href}"]` : "", label ? `"${label}"` : ""]
        .filter(Boolean)
        .join("");
    };
    const horizontalOverflow = Math.max(documentElement.scrollWidth, body.scrollWidth) - viewportWidth;
    const visibleBrokenImages = Array.from(document.images)
      .filter((image) => {
        return visibleElement(image) && image.getBoundingClientRect().width > 20 && image.getBoundingClientRect().height > 20 && image.complete && image.naturalWidth === 0;
      })
      .map((image) => image.currentSrc || image.src || image.alt || "unknown image")
      .slice(0, 8);
    const missingImageAlt = Array.from(document.images)
      .filter((image) => visibleElement(image) && !image.hasAttribute("alt"))
      .map((image) => image.currentSrc || image.src || "visible image without alt")
      .slice(0, 8);
    const unnamedControls = Array.from(document.querySelectorAll("input, select, textarea"))
      .filter((control) => {
        const type = String(control.getAttribute("type") || "").trim().toLowerCase();
        return !["hidden", "submit", "button", "reset"].includes(type) && visibleElement(control) && !accessibleName(control);
      })
      .map(describeElement)
      .slice(0, 8);
    const unnamedButtons = Array.from(document.querySelectorAll("button, input[type='button'], input[type='submit'], input[type='reset']"))
      .filter((button) => visibleElement(button) && !accessibleName(button))
      .map(describeElement)
      .slice(0, 8);
    const unnamedLinks = Array.from(document.querySelectorAll("a[href]"))
      .filter((link) => visibleElement(link) && !accessibleName(link))
      .map(describeElement)
      .slice(0, 8);
    const duplicateIds = Object.entries(
      Array.from(document.querySelectorAll("[id]")).reduce((counts, node) => {
        counts[node.id] = (counts[node.id] || 0) + 1;
        return counts;
      }, {})
    )
      .filter(([, count]) => count > 1)
      .map(([id, count]) => `${id} (${count})`)
      .slice(0, 8);
    const h1Count = Array.from(document.querySelectorAll("h1")).filter(visibleElement).length;
    const bodyHeight = Math.max(body.scrollHeight, documentElement.scrollHeight);
    const styleIssues = [];
    const background = window.getComputedStyle(body);
    if (background.backgroundImage !== "none" || background.backgroundColor !== "rgb(246, 239, 227)") {
      styleIssues.push("Use the plain cream site background.");
    }
    if (document.querySelector(".eyebrow, .card-kicker-row, .guide-kicker, .availability-dot, .parent-role-badge")) {
      styleIssues.push("Remove decorative labels, dots and badges.");
    }
    for (const summary of document.querySelectorAll("main summary")) {
      if (visibleElement(summary) && summary.getBoundingClientRect().height < 44) {
        styleIssues.push(`Disclosure target is too small: ${describeElement(summary)}`);
      }
    }
    for (const toggle of document.querySelectorAll("main .upcoming-breed-toggle")) {
      const panel = document.getElementById(toggle.getAttribute("aria-controls"));
      if (!panel || visibleElement(panel) !== (toggle.getAttribute("aria-expanded") === "true")) {
        styleIssues.push(`Disclosure state doesn't match its panel: ${describeElement(toggle)}`);
      }
    }
    const actions = Array.from(document.querySelectorAll("a, button"));
    if (actions.some((action) => /[←→↗]/.test(action.textContent) || action.querySelector('svg[class*="lucide-arrow-"], svg[class*="lucide-chevron-"]'))) {
      styleIssues.push("Decorative CTA arrows should be absent.");
    }
    const primaryRegions = new Set();
    for (const button of document.querySelectorAll("main .button.primary")) {
      const region = button.closest("section, form, aside, main");
      if (primaryRegions.has(region)) styleIssues.push(`Multiple primary buttons in ${describeElement(region)}`);
      primaryRegions.add(region);
    }

    return {
      bodyHeight,
      styleIssues,
      duplicateIds,
      horizontalOverflow,
      h1Count,
      missingImageAlt,
      unnamedButtons,
      unnamedControls,
      unnamedLinks,
      visibleBrokenImages
    };
  });
}

async function auditRoute(context, config, viewportName) {
  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];

  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));

  const failures = [];

  try {
    const response = await page.goto(`${baseUrl}${config.route}`, { waitUntil: "domcontentloaded", timeout: 20000 });
    // The static fallback and the route loading shell can both contain a main
    // before the page content and weekly photos are ready for assertions.
    await page.locator("main#main-content").waitFor({ state: "visible", timeout: 10000 });
    await page.locator('main#main-content [aria-busy="true"]').first().waitFor({ state: "hidden", timeout: 10000 });
    if (config.route === "/stud-agreement") await page.locator(".stud-agreement-form").waitFor();
    const status = response?.status() || 0;
    if (status >= 400 || status === 0) failures.push(`HTTP status ${status || "unknown"}`);

    const pageText = normalize(await page.locator("body").innerText());
    const missingText = (config.requiredText || []).filter((phrase) => !includesText(pageText, phrase));
    const forbiddenText = (config.forbiddenText || []).filter((phrase) => includesText(pageText, phrase));

    missingText.forEach((phrase) => failures.push(`Missing text: ${phrase}`));
    forbiddenText.forEach((phrase) => failures.push(`Unexpected text: ${phrase}`));

    const routePuppy = puppies.find((puppy) => config.route === `/puppies/${puppy.slug}`);
    const routeLitter = litterBySlug.get(config.route.startsWith("/litters/") ? config.route.slice("/litters/".length) : routePuppy?.litterSlug);
    if (routePuppy || routeLitter || config.route === "/") {
      const main = parse(await page.locator("main#main-content").innerHTML());
      const issue = reason => failures.push(reason);
      if (routePuppy) {
        checkPuppyCards(main, [routePuppy], records.bySlug, "profile", issue);
        if (decemberPuppies.includes(routePuppy) && !routeLitter?.archivedBySelection &&
            ["available", "pending"].includes(statusLabel(routePuppy)) && routePuppy.availabilityNote &&
            !includesText(pageText, routePuppy.availabilityNote)) failures.push("Puppy availability note is missing.");
      } else if (routeLitter) checkLitterPage(main, records.bySlug.get(routeLitter.slug), records.bySlug, issue);
      else checkPuppyCards(main, records.available, records.bySlug, "home", issue);
    }
    if (routeLitter && normalize(routeLitter.status) === "previous litter") {
      if (routeLitter.archivedBySelection && /waitlist pending|pending\. contact|availability is pending/i.test(pageText)) failures.push("Previous litter still presents a pending selection.");
      const description = await page.locator('meta[name="description"]').getAttribute("content") || "";
      const schema = await page.locator('script[type="application/ld+json"]').allTextContents();
      if (/\$\s*\d/.test(pageText)) failures.push("Previous litter page shows a dollar price.");
      if (/\$\s*\d/.test(description)) failures.push("Previous litter meta description shows a dollar price.");
      if (schema.some((block) => /\$\s*\d|\b(?:offers|priceCurrency|priceRange|aggregateOffer)\b/i.test(block))) {
        failures.push("Previous litter structured data shows a price or offer.");
      }
    }

    for (const selector of config.requiredSelectors || []) {
      const count = await visibleCount(page, selector);
      if (count < 1) failures.push(`Missing visible selector: ${selector}`);
    }
    for (const selector of config.forbiddenSelectors || []) {
      if (await page.locator(selector).count()) failures.push(`Unexpected selector: ${selector}`);
    }

    for (const form of await page.locator("main form.lead-form.compact").all()) {
      const name = await form.getAttribute("aria-label");
      if (await form.getByRole("heading", { level: 2, name, exact: true }).count() !== 1) {
        failures.push(`Missing accessible form heading: ${name}`);
      }
    }

    if (config.route === "/stud-services/our-studs") {
      const rows = page.locator(".stud-card");
      const preference = page.locator('select[name="preferredStud"]');
      const names = await rows.locator("h3").allTextContents();
      const options = await preference.locator("option:not([value=''])").allTextContents();
      if (!names.includes("Garth Brooks") || JSON.stringify(names) !== JSON.stringify(options)) failures.push("Stud inquiry choices differ from the catalog.");
      for (const row of await rows.all()) {
        const name = await row.locator("h3").textContent();
        if (name === "Garth Brooks" && (await row.innerText()).match(/\$[\d,]+/g)?.join() !== "$1,500") {
          failures.push("Garth Brooks must show the agreement fee exactly once.");
        }
        await row.locator('a[href="#stud-inquiry"]').click();
        if (await preference.inputValue() !== name) failures.push("Stud preference not carried into inquiry.");
      }
      await preference.selectOption("");
      if (await preference.inputValue()) failures.push("Cannot clear preferred stud.");
    }

    if (config.applicationInterestCheck) {
      const puppy = config.applicationInterestCheck;
      const hero = page.locator(".application-reserve-hero");
      const price = await hero.locator(".application-puppy-price strong").innerText();
      if (price !== puppy.price) failures.push(`Incorrect puppy price: ${price}`);
      const litterLink = hero.locator(".application-litter-link");
      if (await litterLink.getAttribute("href") !== `/litters/${puppy.litterSlug}`) failures.push("Application litter link has the wrong destination.");
      if (await litterLink.getAttribute("target") !== "_blank") failures.push("Litter details must open separately to preserve the application.");
      if (await page.locator("input[name='specificInterest']:not([type='checkbox'])").inputValue() !== [puppy.name, puppy.breed, puppy.litter].filter(Boolean).join(" - ")) failures.push("Selected puppy was not preserved in the application.");

      // Browsing litter details must not discard an application already in progress.
      await page.locator("input[name='name']").fill("Local QA draft");
      const [litterPage] = await Promise.all([page.waitForEvent("popup"), litterLink.click()]);
      try {
        await litterPage.waitForLoadState("domcontentloaded");
        await litterPage.locator(".litter-detail-hero").waitFor({ state: "visible" });
        if (new globalThis.URL(litterPage.url()).pathname !== `/litters/${puppy.litterSlug}`) failures.push("Litter link opened the wrong page.");
      } finally {
        await litterPage.close();
      }
      if (await page.locator("input[name='name']").inputValue() !== "Local QA draft") failures.push("Opening litter details discarded the application draft.");
    }

    if (config.expectedLitterOrder) {
      const names = await page.locator(".litter-browser-card h2").allTextContents();
      if (JSON.stringify(names) !== JSON.stringify(config.expectedLitterOrder)) {
        failures.push(`Unexpected litter order: ${names.join(", ")}`);
      }
    }

    if (["/apply", "/process/pricing", "/process/pickup-and-delivery", "/process/faq"].includes(config.route)) {
      const terms = normalize(await page.locator("main").textContent());
      for (const phrase of ["delivery and transport are arranged separately", "paid directly to nicole scott and geoff scott, not to red ranch dogs", "never count toward your puppy’s balance"]) {
        if (!terms.includes(phrase)) failures.push(`Missing transport term: ${phrase}`);
      }
    }
    if (config.route === "/guardian-program/faq") {
      const terms = normalize(await page.locator(".faq-list").textContent());
      for (const phrase of ["about 60 minutes", "about 30 minutes", "30 days’ notice", "stud back immediately",
        "within 7 days", "safely managed and spayed or neutered", "jarrell animal hospital", "nearest emergency clinic", "never delay emergency care"]) {
        if (!terms.includes(phrase)) failures.push(`Missing guardian term: ${phrase}`);
      }
    }

    if (config.guaranteeCheck) {
      const disclosure = page.locator(".check-list-disclosure");
      if (await disclosure.getAttribute("open") !== null) failures.push("Health guarantee disclosure should start closed.");

      await disclosure.locator("summary").click();
      if (await disclosure.getAttribute("open") === null) failures.push("Health guarantee disclosure did not open.");

      const expandedText = normalize(await disclosure.innerText());
      const expectedDetails = [
        "replacement puppy from a future litter",
        "equal or lesser value", "subject to availability", "can’t guarantee color or sex", "keep your original dog",
        "original shipping is nonrefundable", "you pay for replacement travel", "only the original buyer",
        "agreed cost of second opinions or additional tests we request", "doesn’t reimburse routine care or general vet bills",
        "hernias, hypoglycemia, parasites, cancer, endocrine disorders", "injury, toxins or foreign objects",
        "within seven calendar days of diagnosis", "while payments are current",
        "previously signed agreements retain their original terms"
      ];
      expectedDetails.filter((phrase) => !includesText(expandedText, phrase)).forEach((phrase) => failures.push(`Missing health guarantee detail: ${phrase}`));

      const agreementHref = await disclosure.locator("a").getAttribute("href");
      const expectedHref = "/agreements/red-ranch-dogs-puppy-purchase-agreement-2026-09-17.pdf";
      if (agreementHref !== expectedHref) failures.push(`Unexpected health guarantee PDF link: ${agreementHref || "missing"}`);

      const agreementResponse = await context.request.get(`${baseUrl}${expectedHref}`);
      if (!agreementResponse.ok()) failures.push(`Health guarantee PDF returned ${agreementResponse.status()}.`);
      if (!agreementResponse.headers()["content-type"]?.includes("application/pdf")) failures.push(`Health guarantee link did not return a PDF: ${agreementResponse.headers()["content-type"] || "missing content type"}`);
      const agreementHash = createHash("sha256").update(await agreementResponse.body()).digest("hex");
      if (agreementHash !== "32d3c2f9b28f4df5936d945100cba0c2a9dcb41132677637c661f9febcc7278a") failures.push(`Unexpected health guarantee PDF hash: ${agreementHash}`);
    }

    const puppyListingChecks = await page.locator(".puppy-listing-card,.home-ready-puppy-card,.puppy-profile-card").evaluateAll((cards) => cards.map((card) => {
      const banner = card.querySelector(".litter-puppy-status");
      const photo = card.querySelector(".litter-puppy-portrait,.home-ready-puppy-photo,.puppy-profile-photo");
      const b = banner?.getBoundingClientRect(), p = photo?.getBoundingClientRect();
      return {
        name: card.querySelector("h2,h3")?.textContent,
        status: banner?.textContent?.trim(),
        color: banner && window.getComputedStyle(banner).backgroundColor,
        overlay: b && p && photo.contains(banner) && Math.abs(b.top - p.top) < 1 && Math.abs(b.width - p.width) < 1 && b.height <= 38,
        overlayCount: card.querySelectorAll(".puppy-reserved-ribbon,.status-badge,figcaption").length
      };
    }));
    for (const check of puppyListingChecks) {
      if (!check.status || !check.overlay || check.overlayCount) failures.push(`Puppy status must be a slim full-width photo overlay: ${check.name}.`);
      if (check.status === "Available" && check.color !== "rgb(43, 86, 61)") failures.push(`Available status should be green: ${check.name}.`);
      if (check.status === "Reserved" && check.color !== "rgb(148, 31, 23)") failures.push(`Reserved status should be red: ${check.name}.`);
    }

    if (config.route === "/") {
      const homePrices = await page.locator(".home-ready-puppy-card").evaluateAll((cards) => cards.map((card) => ({
        name: card.querySelector("h3")?.textContent?.trim(),
        price: card.querySelector(".home-ready-puppy-price")?.textContent?.trim(),
        breed: card.querySelector(".home-ready-puppy-meta")?.textContent?.trim(),
        profileHref: card.querySelector(".home-ready-puppy-photo")?.getAttribute("href"),
        applyHref: card.querySelector(".home-ready-puppy-body a[href^='/apply']")?.getAttribute("href"),
        status: card.querySelector(".litter-puppy-status")?.textContent?.trim(),
        priceFollowsName: card.querySelector("h3")?.nextElementSibling?.classList.contains("home-ready-puppy-price")
      })));
      for (const puppy of listedAvailablePuppies) {
        const card = homePrices.find((item) => item.name === puppy.name);
        if (!card || card.price !== puppy.price || !card.priceFollowsName) failures.push(`Homepage price is missing, misplaced, or differs from the individual record for ${puppy.name}.`);
        const expectedBreed = puppy.slug === "bram" ? "Micro Chocolate Bernedoodle" : puppy.breed;
        if (!card || card.breed !== expectedBreed) failures.push(`Homepage breed is missing or incorrect for ${puppy.name}.`);
      }
      const expectedProfiles = listedAvailablePuppies.map((puppy) => `/puppies/${puppy.slug}`).sort();
      const actualProfiles = homePrices.map((card) => card.profileHref).sort();
      if (JSON.stringify(actualProfiles) !== JSON.stringify(expectedProfiles)) failures.push("Homepage carousel membership differs from Available Now.");
      for (const card of homePrices) {
        const puppy = listedAvailablePuppies.find((item) => `/puppies/${item.slug}` === card.profileHref);
        if (puppy && (card.applyHref !== `/apply?interest=${puppy.slug}` || card.status !== "Available")) {
          failures.push(`Homepage carousel status or application link differs for ${puppy.name}.`);
        }
      }
      if (homePrices.length) {
        const carousel = page.getByRole("region", { name: "Available puppies" });
        if (await carousel.count() !== 1) failures.push("Homepage carousel needs a labeled region.");
        else {
          const state = await carousel.evaluate((element) => ({
            tabIndex: element.tabIndex,
            overflowX: window.getComputedStyle(element).overflowX,
            width: element.clientWidth,
            contentWidth: element.scrollWidth
          }));
          if (state.tabIndex !== 0 || state.overflowX !== "auto") failures.push("Homepage carousel should support focus and horizontal scrolling.");
          if (state.contentWidth > state.width + 2) {
            await carousel.evaluate((element) => { element.scrollLeft = element.scrollWidth; });
            if (!await carousel.evaluate((element) => element.scrollLeft > 0)) failures.push("Homepage carousel could not reach later cards.");
          }
        }
      }
    }

    if (config.route === "/puppies/available") {
      const actual = await page.locator(".available-puppy-card h3 a").evaluateAll((links) => links.map((link) => link.getAttribute("href")).sort());
      const expected = defaultListedPuppies.map((puppy) => `/puppies/${puppy.slug}`).sort();
      if (JSON.stringify(actual) !== JSON.stringify(expected)) failures.push("Available cards must match the exact public, available profiles for the selected breed.");
    }

    if (config.homeLitterCheck) {
      const expected = config.homeLitterCheck;
      const expectedPuppyLabel = listedAvailablePuppies.length ? "See available puppies" : "Find your puppy";
      for (const container of [".hero-actions", ".sticky-mobile-cta"]) {
        const action = page.locator(`${container} .button.primary`);
        if (await action.count() !== 1 || (await action.textContent()).trim() !== expectedPuppyLabel || await action.getAttribute("href") !== "/puppies/available") {
          failures.push(`Homepage ${container} must link to /puppies/available with the label "${expectedPuppyLabel}".`);
        }
      }
      const main = page.locator("main");
      const litterLinks = main.locator('a[href="/puppies/current-litters"], a[href="/puppies/upcoming-litters"]');
      const destinations = [expected];
      if (expected.showUpcoming) destinations.push({ label: "Upcoming Litters", href: "/puppies/upcoming-litters" });
      if (await litterLinks.count() !== destinations.length) failures.push("Homepage must show each relevant litter destination once.");
      const browseSection = main.locator(listedAvailablePuppies.length ? ".premium-hero" : ".home-litter-options");
      for (const { label, href } of destinations) {
        const link = browseSection.getByRole("link", { name: label, exact: true });
        if (await link.count() !== 1 || !await link.isVisible() || await link.getAttribute("href") !== href) failures.push(`Homepage needs a visible ${label} link to ${href}.`);
      }
      if (await main.locator(".home-doodles-section .button").count()) failures.push("Breed cards should not repeat homepage buttons.");
      if (await main.locator('a[href="/apply"]').count() !== 1 || !await main.locator('.waitlist-actions a.primary[href="/apply"]').isVisible()) failures.push("Keep one general application button in the waitlist section.");
      if (await main.locator("section").evaluateAll((sections) => sections.some((section) => section.querySelectorAll(".button.primary").length > 1))) failures.push("Homepage sections should have at most one primary button.");
      const alerts = page.locator(".footer-alert").getByRole("button", { name: /^get puppy alerts$/i });
      if (!await alerts.isVisible() || await alerts.locator("svg").count()) failures.push("Puppy Alerts needs a text-only submit button.");
      if (!listedAvailablePuppies.length) {
        const options = page.locator(".home-litter-options");
        const title = await options.locator("h2").innerText();
        if (!includesText(normalize(title), `Explore our ${expected.label}`)) failures.push("Homepage lower heading promotes the wrong litter category.");
        const mamaLinks = options.locator(".home-mama-link");
        if (expected.label === "Current Litters") {
          const expectedMamas = litters.filter((litter) => normalize(litter.status) === "current litter").filter((litter, index, items) => items.findIndex((item) => item.mamaSlug === litter.mamaSlug) === index);
          if (await mamaLinks.count() !== expectedMamas.length) failures.push("Homepage mama preview is missing a current litter.");
          for (const litter of expectedMamas) {
            const link = options.locator(`.home-mama-link[href="/litters/${litter.slug}"]`);
            if (await link.count() !== 1) {
              failures.push(`Homepage mama link missing for ${litter.slug}.`);
              continue;
            }
            const photo = link.locator("img");
            await photo.scrollIntoViewIfNeeded();
            const loaded = await photo.evaluate(async (img) => {
              try {
                await img.decode();
                return img.complete && img.naturalWidth > 0;
              } catch {
                return false;
              }
            });
            if (!loaded) failures.push(`Homepage mama photo did not load for ${litter.slug}.`);
          }
          if (await options.locator(".group-panel > p").count()) failures.push("Homepage current-litter box still shows the removed descriptive sentence.");
        } else if (await mamaLinks.count()) failures.push("Upcoming-only homepage incorrectly shows current mamas.");
      }
    }

    if (config.availableAccordionCheck && listedAvailablePuppies.length) {
      const initiallyOpenPanels = await visibleCount(page, ".available-puppy-panel");
      const initiallyVisibleCards = await visibleCount(page, ".available-puppy-card");
      const toggles = page.locator(".available-puppy-breed-group .upcoming-breed-toggle");
      const toggleCount = await toggles.count();

      if (initiallyOpenPanels !== 0) failures.push(`Available puppy accordions should start closed, found ${initiallyOpenPanels} open panels.`);
      if (initiallyVisibleCards !== 0) failures.push(`Available puppy cards should be hidden until a breed group opens, found ${initiallyVisibleCards} visible cards.`);
      const summaryText = normalize(await page.locator(".available-puppy-summary").allTextContents().then((items) => items.join(" ")));
      const missingSummaryNames = listedAvailablePuppies
        .map((puppy) => puppy.name)
        .filter((name) => !includesText(summaryText, name));
      if (missingSummaryNames.length) failures.push(`Closed available-puppy summaries are missing: ${missingSummaryNames.join(", ")}`);
      if (toggleCount < 1) {
        failures.push("Available puppy breed toggles were not found.");
      } else {
        const firstToggle = toggles.first();
        const initialExpanded = await firstToggle.getAttribute("aria-expanded");
        if (initialExpanded !== "false") failures.push(`First available puppy breed toggle should start aria-expanded=false, got ${initialExpanded}`);

        await firstToggle.click();

        const openedExpanded = await firstToggle.getAttribute("aria-expanded");
        const openedPanels = await visibleCount(page, ".available-puppy-panel");
        const openedCards = await visibleCount(page, ".available-puppy-card");

        if (openedExpanded !== "true") failures.push(`First available puppy breed toggle should be aria-expanded=true after click, got ${openedExpanded}`);
        if (openedPanels < 1) failures.push("Opening an available puppy breed group did not reveal a panel.");
        if (openedCards < 1) failures.push("Opening an available puppy breed group did not reveal puppy cards.");
      }
    }

    if (config.litterBrowserCheck) {
      const tabs = page.locator('.litter-browser-tabs [role="tab"]');
      const labels = await tabs.allTextContents();
      const expectedLabels = ["Goldendoodles", "Cavapoos", "Bernedoodles"];
      if (JSON.stringify(labels.map((label) => label.trim())) !== JSON.stringify(expectedLabels)) {
        failures.push(`Litter browser tabs are out of order or incomplete: ${labels.join(", ")}`);
      }

      const selectedTab = page.locator('.litter-browser-tabs [role="tab"][aria-selected="true"]');
      if (await selectedTab.count() !== 1) failures.push("Litter browser should have exactly one selected breed tab.");
      const selectedId = await selectedTab.getAttribute("id");
      if (!selectedId?.endsWith(config.litterBrowserCheck.selectedBreed)) {
        failures.push(`Unexpected selected breed tab: ${selectedId || "none"}`);
      }

      const originalUrl = page.url();
      const nextTab = tabs.nth((expectedLabels.indexOf((await selectedTab.textContent())?.trim()) + 1) % expectedLabels.length);
      await selectedTab.focus();
      await page.keyboard.press("ArrowRight");
      if (await nextTab.getAttribute("aria-selected") !== "true") failures.push("ArrowRight did not select and focus the next breed tab.");
      if (!page.url().includes("breed=")) failures.push("Breed selection did not create a deep-link URL.");
      await page.goBack({ waitUntil: "domcontentloaded" });
      if (page.url() !== originalUrl) failures.push("Browser Back did not restore the prior breed selection URL.");
      const restoredId = await page.locator('.litter-browser-tabs [role="tab"][aria-selected="true"]').getAttribute("id");
      if (!restoredId?.endsWith(config.litterBrowserCheck.selectedBreed)) failures.push("Browser Back did not restore the prior selected breed.");

      const smallButtons = await tabs.evaluateAll((nodes) => nodes.filter((node) => {
        const rect = node.getBoundingClientRect();
        return rect.width < 76 || rect.height < 44;
      }).map((node) => `${node.textContent.trim()}:${Math.round(node.getBoundingClientRect().width)}x${Math.round(node.getBoundingClientRect().height)}`));
      if (smallButtons.length) failures.push(`Breed tabs are below touch/readability size: ${smallButtons.join(", ")}`);
    }

    if (config.finderNavCheck) {
      const breedTabs = page.getByRole("tablist", { name: "Choose a breed", exact: true });
      if (await breedTabs.count() !== 1 || !await breedTabs.isVisible()) failures.push("Breed tabs must retain their accessible name.");
      if (includesText(pageText, "choose a breed")) failures.push("The breed tab label should not repeat above the tabs.");
      const finderLinks = page.locator(".puppy-finder-route-nav a");
      const labels = (await finderLinks.allTextContents()).map((label) => label.trim());
      const expectedLabels = ["Available Now", "Current Litters", "Upcoming Litters"];
      if (JSON.stringify(labels) !== JSON.stringify(expectedLabels)) failures.push(`Find Your Puppy navigation is incomplete or out of order: ${labels.join(", ")}`);

      const activeLink = page.locator('.puppy-finder-route-nav a[aria-current="page"]');
      if (await activeLink.count() !== 1 || !(await activeLink.getAttribute("href"))?.includes(config.finderNavCheck.mode === "available" ? "/puppies/available" : `/${config.finderNavCheck.mode}-litters`)) {
        failures.push(`Find Your Puppy navigation did not mark ${config.finderNavCheck.mode} active.`);
      }

      const availableHref = await finderLinks.nth(0).getAttribute("href");
      const currentHref = await finderLinks.nth(1).getAttribute("href");
      const upcomingHref = await finderLinks.nth(2).getAttribute("href");
      const selectedBreedSlug = await page.locator('[role="tab"][aria-selected="true"]').getAttribute("id").then((id) => id.match(/([a-z]+-puppies)$/)?.[1]);
      if (availableHref !== `/puppies/available?breed=${selectedBreedSlug}`) failures.push(`Available Now does not preserve the selected breed: ${availableHref}`);
      if (!currentHref?.startsWith("/puppies/current-litters")) failures.push(`Current Litters link is not crawlable: ${currentHref}`);
      if (!upcomingHref?.startsWith("/puppies/upcoming-litters")) failures.push(`Upcoming Litters link is not crawlable: ${upcomingHref}`);
      if (config.finderNavCheck.selectedBreed && (!currentHref.includes(`breed=${config.finderNavCheck.selectedBreed}`) || !upcomingHref.includes(`breed=${config.finderNavCheck.selectedBreed}`))) {
        failures.push("Current/Upcoming links did not preserve the selected breed.");
      }

      const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
      const expectedPath = config.route.split("?")[0];
      if (canonical !== `https://www.redranchdogs.com${expectedPath}`) failures.push(`Unexpected canonical for ${expectedPath}: ${canonical}`);

      if (config.finderNavCheck.history) {
        const originalUrl = page.url();
        await finderLinks.nth(1).click();
        await page.waitForURL((url) => url.pathname === "/puppies/current-litters" && url.searchParams.get("breed") === selectedBreedSlug);
        if (!(await page.title()).toLowerCase().includes("current")) failures.push("Find Your Puppy route switch did not update the page title.");
        await page.goBack({ waitUntil: "domcontentloaded" });
        if (page.url() !== originalUrl) failures.push("Browser Back did not restore Available Now.");
        await page.goForward({ waitUntil: "domcontentloaded" });
        if (!page.url().includes("/puppies/current-litters")) failures.push("Browser Forward did not restore Current Litters.");
        await page.goBack({ waitUntil: "domcontentloaded" });
      }
    }

    if (config.previewCaptionCheck) {
      // Browser Back can remount the lazy pairing portraits after DOMContentLoaded.
      // Wait for loading to finish, then still reject broken or missing portraits.
      await page.waitForFunction(() => {
        const figures = document.querySelectorAll(".available-empty-path-card figure");
        return figures.length === 2 && [...figures].every(figure =>
          [...figure.querySelectorAll("img")].every(image => image.complete));
      }, null, { timeout: 5000 });
      const previewResults = await page.locator(".available-empty-path-card figure").evaluateAll((figures) => figures.map((figure) => {
        const images = [...figure.querySelectorAll("img")];
        const caption = figure.querySelector("figcaption");
        const imageBottom = Math.max(...images.map((image) => image.getBoundingClientRect().bottom));
        const captionBox = caption?.getBoundingClientRect();
        return {
          caption: caption?.textContent?.trim() || "",
          captionPosition: caption ? window.getComputedStyle(caption).position : "missing",
          captionTop: captionBox?.top ?? 0,
          imageBottom,
          imagesLoaded: images.length > 0 && images.every((image) => image.complete && image.naturalWidth > 0),
          imagePositions: images.map((image) => window.getComputedStyle(image).objectPosition)
        };
      }));

      if (previewResults.length !== 2) failures.push(`Expected two preview figures, found ${previewResults.length}.`);
      if (previewResults[0]?.caption) failures.push("Current Litters illustration should not show a historical puppy caption.");
      if (previewResults[0]?.imagePositions?.[0] !== "50% 30%") failures.push(`Unexpected Current Litters puppy focal point: ${previewResults[0]?.imagePositions?.[0] || "missing"}.`);
      if (previewResults[1]?.caption !== (firstUpcomingLitter?.name || "Upcoming pairing")) failures.push(`Unexpected upcoming pairing caption: ${previewResults[1]?.caption || "missing"}.`);

      for (const result of previewResults) {
        if (!result.imagesLoaded) failures.push(`Preview image did not load for ${result.caption || "Current Litters illustration"}.`);
      }

      const pairingPreview = previewResults[1];
      if (pairingPreview && (pairingPreview.captionPosition !== "static" || pairingPreview.captionTop < pairingPreview.imageBottom - 0.5)) {
        failures.push("Upcoming pairing caption overlaps its images.");
      }
    }

    if (config.litterDetailCheck) {
      const detailStatus = (await page.locator(".litter-detail-status").textContent())?.trim();
      if (detailStatus !== config.litterDetailCheck.expectedStatus) failures.push(`Unexpected litter detail status: ${detailStatus || "missing"}.`);

      if (config.litterDetailCheck.expectedDescriptor) {
        const descriptor = (await page.locator(".litter-detail-title-block > p").textContent())?.trim();
        if (descriptor !== config.litterDetailCheck.expectedDescriptor) failures.push(`Unexpected litter descriptor: ${descriptor || "missing"}.`);
      }

      if (config.litterDetailCheck.expectedSize) {
        const size = (await page.locator(".litter-primary-fact-emphasis dd").nth(config.litterDetailCheck.archive ? 0 : 1).textContent())?.trim();
        if (size !== config.litterDetailCheck.expectedSize) failures.push(`Unexpected litter size display: ${size || "missing"}.`);
      }

      if (config.litterDetailCheck.requireSingleLinePrimary && viewportName === "mobile") {
        const lineChecks = await page.locator(".litter-detail-title-block > p, .litter-primary-fact-emphasis dd").evaluateAll((elements) => elements.map((element) => {
          const style = window.getComputedStyle(element);
          const lineHeight = Number.parseFloat(style.lineHeight);
          return {
            text: element.textContent?.trim() || "",
            lines: lineHeight > 0 ? Math.round(element.getBoundingClientRect().height / lineHeight) : 0,
            overflow: style.overflow,
            textOverflow: style.textOverflow
          };
        }));
        for (const check of lineChecks) {
          if (check.lines !== 1) failures.push(`Expected one mobile line for ${check.text || "litter detail text"}, found ${check.lines}.`);
          if (check.overflow === "hidden" || check.textOverflow === "ellipsis") failures.push(`Litter detail text hides content: ${check.text || "unknown"}.`);
        }
      }

      if (config.litterDetailCheck.expectedGalleryImages !== undefined) {
        const galleryImages = await page.locator(".litter-image-gallery .litter-gallery-photo").count();
        if (galleryImages !== config.litterDetailCheck.expectedGalleryImages) failures.push(`Expected ${config.litterDetailCheck.expectedGalleryImages} gallery images, found ${galleryImages}.`);
      }

      const puppyCards = await page.locator(".litter-puppy-card").count();
      if (puppyCards !== config.litterDetailCheck.expectedPuppies) failures.push(`Expected ${config.litterDetailCheck.expectedPuppies} litter puppy cards, found ${puppyCards}.`);

      const cardPuppies = config.litterDetailCheck.expectedPuppies > 0
        ? puppies.filter((puppy) => config.route === `/litters/${puppy.litterSlug}`)
        : [];
      for (const puppy of cardPuppies.filter((item) => item.youtube_short_url)) {
        const card = page.locator(".litter-puppy-card").filter({ has: page.getByRole("heading", { name: puppy.name, exact: true }) });
        const video = card.locator(".puppy-video-link");
        const expectedUrl = new URL(puppy.youtube_video_url || puppy.youtubeVideoUrl || puppy.videoUrl || puppy.youtube_short_url).href;
        if (await video.count() !== 1 || await video.getAttribute("href") !== expectedUrl) failures.push(`Wrong or missing video link for ${puppy.name}.`);
      }

      const portraitChecks = await page.locator(".litter-parent-portrait").evaluateAll((links) => links.map((link) => {
        const image = link.querySelector("img");
        return {
          href: link.getAttribute("href") || "",
          imageLoaded: Boolean(image?.complete && image?.naturalWidth > 0),
          objectFit: image ? window.getComputedStyle(image).objectFit : "missing"
        };
      }));
      if (portraitChecks.length !== 2) failures.push(`Expected two parent portraits, found ${portraitChecks.length}.`);
      const sourceLitter = litters.find((litter) => config.route === `/litters/${litter.slug}`);
      const expectedParentLinks = sourceLitter ? [sourceLitter.mamaSlug, sourceLitter.studSlug].filter((slug) => publicParents.some((parent) => parent.slug === slug)).map((slug) => `/parents/${slug}`) : [];
      if (sourceLitter && JSON.stringify(portraitChecks.map((portrait) => portrait.href).filter(Boolean).sort()) !== JSON.stringify(expectedParentLinks.sort())) failures.push("Parent portraits must link only to public profiles.");
      for (const portrait of portraitChecks) {
        if (portrait.href && !publicParents.some((parent) => portrait.href === `/parents/${parent.slug}`)) failures.push(`Unexpected parent portrait link: ${portrait.href || "missing"}.`);
        if (!portrait.imageLoaded) failures.push(`Parent portrait did not load for ${portrait.href || "unknown parent"}.`);
        if (portrait.objectFit !== "contain") failures.push(`Parent portrait should preserve the full original image for ${portrait.href || "unknown parent"}.`);
      }

      const disclosure = page.locator(".litter-about-disclosure");
      if (await disclosure.count()) {
        await disclosure.locator("summary").click();
        if (!(await disclosure.getAttribute("open")) && !(await disclosure.evaluate((element) => element.open))) failures.push("About this litter accordion did not open.");
        for (const expectedText of config.litterDetailCheck.expectedAboutText || []) {
          if (!(await disclosure.innerText()).includes(expectedText)) failures.push(`Missing litter description text: ${expectedText}.`);
        }
      }

      if (config.litterDetailCheck.archive) {
        const factLabels = await page.locator(".litter-primary-facts dt").allTextContents();
        if (factLabels.some((label) => /price|go-home/i.test(label))) failures.push("Archive still shows current price or go-home facts.");
        if (!config.litterDetailCheck.allowArchivedPuppies && await page.locator(".litter-puppy-list").count()) failures.push("Archive still shows an active puppy list.");
        if (!(await disclosure.getByText("Historical pairing notes", { exact: true }).isVisible())) failures.push("Archive historical context is missing.");
        const archiveApply = page.locator(".litter-primary-cta-section").getByRole("link", { name: "Apply for a Future Litter", exact: true });
        if (!(await archiveApply.isVisible()) || await archiveApply.getAttribute("href") !== "/apply") failures.push("Archive must offer a general future-litter application.");
        if (config.litterDetailCheck.retiredHref && await page.locator(`a[href="${config.litterDetailCheck.retiredHref}"]`).count()) {
          failures.push("Archive links back to its retired duplicate.");
        }
      }

      if (config.litterDetailCheck.testParentBack) {
        const originalUrl = page.url();
        const firstParent = page.locator(".litter-parent-portrait-link").first();
        await firstParent.scrollIntoViewIfNeeded();
        const savedScrollY = await page.evaluate(() => window.scrollY);
        await firstParent.click();
        await page.waitForURL(/\/parents\//);
        await page.waitForTimeout(650);
        await page.goBack();
        await page.waitForURL(originalUrl);
        const expectedScrollY = await page.evaluate(() => Number(window.history.state?.scrollY) || 0);
        if (savedScrollY > 8 && expectedScrollY <= 0) failures.push("Browser Back history did not retain the litter scroll position.");
        if (Math.abs(expectedScrollY - savedScrollY) > 24) failures.push(`Browser navigation changed the saved litter position unexpectedly: before click ${Math.round(savedScrollY)}px, saved ${Math.round(expectedScrollY)}px.`);
        // Font/image layout rounding can shift the restored position by a few pixels.
        const scrollTolerance = 12;
        await page.waitForFunction(
          ({ expectedScrollY, scrollTolerance }) => Math.abs(window.scrollY - expectedScrollY) <= scrollTolerance,
          { expectedScrollY, scrollTolerance },
          { timeout: 1800 }
        ).catch(() => {});
        const restoredScrollY = await page.evaluate(() => window.scrollY);
        if (Math.abs(restoredScrollY - expectedScrollY) > scrollTolerance) failures.push(`Browser Back did not restore litter scroll position: expected ${Math.round(expectedScrollY)}px, got ${Math.round(restoredScrollY)}px.`);
      }
    }

    const health = await pageHealth(page);
    failures.push(...health.styleIssues);
    if (health.bodyHeight < 500) failures.push(`Body height looks too small: ${health.bodyHeight}px`);
    if (health.h1Count !== 1) failures.push(`Expected exactly one visible h1, found ${health.h1Count}`);
    if (health.horizontalOverflow > 6) failures.push(`Horizontal overflow: ${Math.round(health.horizontalOverflow)}px`);
    if (health.visibleBrokenImages.length) failures.push(`Broken visible images: ${health.visibleBrokenImages.join("; ")}`);
    if (health.missingImageAlt.length) failures.push(`Visible images missing alt attributes: ${health.missingImageAlt.join("; ")}`);
    if (health.unnamedControls.length) failures.push(`Visible form controls missing accessible names: ${health.unnamedControls.join("; ")}`);
    if (health.unnamedButtons.length) failures.push(`Visible buttons missing accessible names: ${health.unnamedButtons.join("; ")}`);
    if (health.unnamedLinks.length) failures.push(`Visible links missing accessible names: ${health.unnamedLinks.join("; ")}`);
    if (health.duplicateIds.length) failures.push(`Duplicate element IDs: ${health.duplicateIds.join("; ")}`);
    if (pageErrors.length) failures.push(`Page errors: ${pageErrors.slice(0, 3).join("; ")}`);
    if (consoleErrors.length) failures.push(`Console errors: ${consoleErrors.slice(0, 3).join("; ")}`);

    return {
      failures,
      route: config.route,
      title: await page.title(),
      viewportName
    };
  } catch (error) {
    failures.push(`Navigation failed: ${error.message}`);
    return {
      failures,
      route: config.route,
      title: "",
      viewportName
    };
  } finally {
    await page.close();
  }
}

async function auditMobileMenu(context) {
  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];

  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));

  const failures = [];

  try {
    const response = await page.goto(`${baseUrl}/puppies/available`, { waitUntil: "domcontentloaded", timeout: 20000 });
    const status = response?.status() || 0;
    if (status >= 400 || status === 0) failures.push(`HTTP status ${status || "unknown"}`);

    await page.evaluate(() => window.scrollTo(0, Math.min(1200, document.body.scrollHeight / 3)));

    const menuButton = page.getByRole("button", { name: "Open menu" });
    const menuButtonCount = await menuButton.count();
    if (menuButtonCount !== 1) {
      failures.push(`Expected one Open menu button, found ${menuButtonCount}`);
    } else {
      const buttonBox = await menuButton.boundingBox();
      if (!buttonBox || buttonBox.y < -1 || buttonBox.y > 120) {
        failures.push("Open menu button is not reachable near the top of the mobile viewport after scrolling.");
      }

      await menuButton.click();

      const menu = page.locator("#mobile-primary-menu");
      const menuOpen = page.locator("#mobile-primary-menu.open");
      const expanded = await page.locator(".premium-menu-button").getAttribute("aria-expanded");
      const ariaHidden = await menu.getAttribute("aria-hidden");
      const inert = await menu.getAttribute("inert");
      const menuVisible = await menuOpen.isVisible();

      if (expanded !== "true") failures.push(`Mobile menu aria-expanded should be true after opening, got ${expanded}`);
      if (ariaHidden !== "false") failures.push(`Mobile menu aria-hidden should be false after opening, got ${ariaHidden}`);
      if (inert !== null) failures.push("Mobile menu should not keep inert after opening.");
      if (!menuVisible) failures.push("Mobile menu did not become visible after tap.");

      const menuText = normalize(await menu.innerText());
      for (const phrase of ["home", "puppies", "current litters", "apply", "text us now"]) {
        if (!includesText(menuText, phrase)) failures.push(`Mobile menu missing text: ${phrase}`);
      }

      const puppiesTrigger = page.locator(".mobile-menu-trigger", { hasText: "Puppies" });
      if ((await puppiesTrigger.count()) !== 1) {
        failures.push("Expected one mobile Puppies submenu trigger.");
      } else {
        await puppiesTrigger.click();
        const puppiesSubmenu = page.locator("#mobile-nav-puppies");
        const submenuText = normalize(await puppiesSubmenu.innerText());
        const expectedPuppyLinks = [
          ["Available Puppies", "/puppies/available"],
          ["Current Litters", "/puppies/current-litters"],
          ["Upcoming Litters", "/puppies/upcoming-litters"],
          ["Previous Litters", "/puppies/previous-litters"],
          ["Goldendoodle Puppies", "/puppies/goldendoodle-puppies"],
          ["Cavapoo Puppies", "/puppies/cavapoo-puppies"],
          ["Bernedoodle Puppies", "/puppies/bernedoodle-puppies"]
        ];
        const actualPuppyLinks = await puppiesSubmenu.locator("a").evaluateAll((links) => links.map((link) => [link.textContent.trim(), link.getAttribute("href")]));
        if (JSON.stringify(actualPuppyLinks) !== JSON.stringify(expectedPuppyLinks)) failures.push("Puppies submenu links are incomplete, out of order, or point to the wrong pages.");
        for (const [label] of expectedPuppyLinks) {
          if (!includesText(submenuText, label) || !await puppiesSubmenu.getByRole("link", { name: label, exact: true }).isVisible()) failures.push(`Puppies submenu missing visible ${label} link.`);
        }
      }

      const closeButton = page.getByRole("button", { name: "Close menu" });
      if ((await closeButton.count()) !== 1) {
        failures.push("Expected one Close menu button after opening.");
      } else {
        await closeButton.click();
        const collapsed = await page.locator(".premium-menu-button").getAttribute("aria-expanded");
        const closedAriaHidden = await menu.getAttribute("aria-hidden");
        const closedInert = await menu.getAttribute("inert");

        if (collapsed !== "false") failures.push(`Mobile menu aria-expanded should be false after closing, got ${collapsed}`);
        if (closedAriaHidden !== "true") failures.push(`Mobile menu aria-hidden should be true after closing, got ${closedAriaHidden}`);
        if (closedInert === null) failures.push("Mobile menu should restore inert after closing.");
      }
    }

    const health = await pageHealth(page);
    if (health.horizontalOverflow > 6) failures.push(`Horizontal overflow after menu interaction: ${Math.round(health.horizontalOverflow)}px`);
    if (pageErrors.length) failures.push(`Page errors: ${pageErrors.slice(0, 3).join("; ")}`);
    if (consoleErrors.length) failures.push(`Console errors: ${consoleErrors.slice(0, 3).join("; ")}`);

    return {
      failures,
      route: "/puppies/available mobile menu",
      title: await page.title(),
      viewportName: "mobile"
    };
  } catch (error) {
    failures.push(`Mobile menu check failed: ${error.message}`);
    return {
      failures,
      route: "/puppies/available mobile menu",
      title: "",
      viewportName: "mobile"
    };
  } finally {
    await page.close();
  }
}

// The fixture switches are guarded by import.meta.env.DEV in the app.
const routes = preview
  ? routeExpectations.filter(({ route }) => !new URL(route, baseUrl).searchParams.has("fixture"))
  : routeExpectations;
const results = [];
let server;
let browser;

try {
  if (!useExternalServer) {
    // Await our own bind before probing. Vite's CLI banner varies with CI colors.
    const options = { host: "127.0.0.1", port, strictPort: true };
    const logLevel = process.env.PUBLIC_ROUTE_SMOKE_DEBUG ? "info" : "error";
    if (preview) {
      if (!fs.existsSync("dist/index.html")) throw new Error("Run npm run build before --preview.");
      server = await startPreview({ preview: options, logLevel });
    } else {
      server = await createServer({ server: options, logLevel });
      await server.listen();
    }
  }
  await waitForServer();
  browser = await launchBrowser();

  for (const viewport of viewports) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      isMobile: viewport.isMobile,
      hasTouch: viewport.hasTouch
    });

    if (preview) {
      // Only Vercel supplies this script. Keep all site asset failures visible.
      await context.route(new URL("/_vercel/insights/script.js", baseUrl).href, route =>
        route.fulfill({ contentType: "application/javascript", body: "" }));
    }
    for (const route of routes) {
      results.push(await auditRoute(context, route, viewport.name));
    }

    if (viewport.isMobile) {
      results.push(await auditMobileMenu(context));
    }

    await context.close();
  }
} finally {
  try {
    await browser?.close();
  } finally {
    await server?.close();
  }
}

const failed = results.filter((result) => result.failures.length);

console.log(`Public route smoke checked ${routes.length} routes across ${viewports.length} viewports plus mobile menu interaction.`);
console.log(`Featured available puppies: ${featuredAvailablePuppies.map((puppy) => puppy.name).join(", ") || "none"}`);
console.log(`Listed available puppies: ${listedAvailablePuppies.map((puppy) => puppy.name).join(", ") || "none"}`);
console.log(`Open guardian opportunities: ${openGuardianNames.join(", ") || "none"}`);

if (failed.length) {
  failed.forEach((result) => {
    console.error(`- ${result.viewportName} ${result.route}: ${result.failures.join(" | ")}`);
  });
  process.exit(1);
}

console.log("Public route smoke passed.");
