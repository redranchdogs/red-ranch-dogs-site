import { Buffer } from "node:buffer";
import { readFileSync, realpathSync, statSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import { sep } from "node:path";

const maxAge = 24 * 60 * 60 * 1000;
const maxBytes = 256 * 1024;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const labelPattern = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} '’-]*$/u;
const photoPathPattern = /^\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(?:avif|jpe?g|png|webp)$/i;
const videoIdPattern = /^[a-zA-Z0-9_-]{11}$/;
const playlistIdPattern = /^[a-zA-Z0-9_-]{10,80}$/;
const siteData = (file) => JSON.parse(readFileSync(new URL(`../src/data/${file}.json`, import.meta.url), "utf8"));
const isPublic = (record) => !["hidden", "private"].includes(String(record.visibility || "").trim().toLowerCase());

class BarnContentError extends Error {}

function requireValue(condition, message) {
  if (!condition) throw new BarnContentError(message);
}

function checkFields(record, keys, message) {
  requireValue(record && typeof record === "object" && !Array.isArray(record) &&
    Object.keys(record).every((key) => keys.includes(key)), message);
}

function approvedLabel(value) {
  return typeof value === "string" && value.length <= 60 && value === value.trim() && labelPattern.test(value);
}

function approvedPhoto(value, imageOrigins) {
  if (typeof value !== "string" || value.length > 250) return false;
  if (value.startsWith("/")) {
    if (!/^\/images\/(?:litters|puppies)\//.test(value) || !photoPathPattern.test(value)) return false;
    const publicDirectory = realpathSync(fileURLToPath(new URL("../public/", import.meta.url)));
    const file = fileURLToPath(new URL(`../public${value}`, import.meta.url));
    return Boolean(statSync(file, { throwIfNoEntry: false })?.isFile() &&
      realpathSync(file).startsWith(`${publicDirectory}${sep}`));
  }

  const url = URL.parse(value);
  return Boolean(url && url.href === value && imageOrigins.has(url.origin) && url.protocol === "https:" &&
    !url.username && !url.password && !url.search && !url.hash && photoPathPattern.test(url.pathname));
}

function projectPuppy(puppy, imageOrigins) {
  checkFields(puppy, ["slug", "approvedForWebsite", "name", "collar", "sex", "weeks", "youtubeVideoId"],
    "A puppy record contains fields outside the website contract.");
  requireValue(typeof puppy.slug === "string" && slugPattern.test(puppy.slug) && puppy.approvedForWebsite === true &&
    approvedLabel(puppy.name) && approvedLabel(puppy.collar) && ["female", "male"].includes(puppy.sex),
  "A puppy is missing an approved name, collar, or sex.");
  requireValue(Array.isArray(puppy.weeks) && puppy.weeks.length <= 20,
    "A puppy has an invalid weekly photo list.");

  const weeks = new Set();
  const weeklyPhotos = puppy.weeks.map((group) => {
    checkFields(group, ["week", "photos"], "A photo week contains fields outside the website contract.");
    requireValue(Number.isInteger(group.week) && group.week >= 1 && group.week <= 52 && !weeks.has(group.week),
      "A puppy has an invalid or repeated photo week.");
    weeks.add(group.week);
    requireValue(Array.isArray(group.photos) && group.photos.length > 0 && group.photos.length <= 16 &&
      new Set(group.photos).size === group.photos.length && group.photos.every((photo) => approvedPhoto(photo, imageOrigins)),
    "A photo is missing, repeated, or outside the approved public image locations.");
    return { week: group.week, photos: group.photos };
  }).sort((left, right) => right.week - left.week);

  requireValue(puppy.youtubeVideoId === undefined ||
    (typeof puppy.youtubeVideoId === "string" && videoIdPattern.test(puppy.youtubeVideoId)), "A puppy video ID is invalid.");

  return {
    slug: puppy.slug,
    name: puppy.name,
    collarColor: puppy.collar,
    gender: puppy.sex === "female" ? "Female" : "Male",
    weeklyPhotos,
    videoUrl: puppy.youtubeVideoId ? `https://www.youtube.com/watch?v=${puppy.youtubeVideoId}` : "",
  };
}

export function projectBarnLitterContent(snapshot, { litterSlugs, websiteLitters, websitePuppies, imageOrigins = new Set(), now }) {
  checkFields(snapshot, ["version", "generatedAt", "litters"], "The Barn response contains fields outside the website contract.");
  const generatedAt = Date.parse(snapshot.generatedAt);
  requireValue(snapshot.version === 1 && typeof snapshot.generatedAt === "string" && Number.isFinite(generatedAt) &&
    new Date(generatedAt).toISOString() === snapshot.generatedAt &&
    generatedAt <= now && now - generatedAt <= maxAge, "The Barn response version or timestamp is invalid or stale.");
  requireValue(Array.isArray(snapshot.litters) && snapshot.litters.length === litterSlugs.size,
    "The Barn response does not cover the approved litter list.");

  const seenLitters = new Set();
  return snapshot.litters.map((litter) => {
    checkFields(litter, ["slug", "approvedForWebsite", "puppies", "youtubePlaylistId"],
      "A litter record contains fields outside the website contract.");
    const websiteLitter = websiteLitters.find((record) => record.slug === litter.slug);
    requireValue(litterSlugs.has(litter.slug) && !seenLitters.has(litter.slug) && litter.approvedForWebsite === true &&
      websiteLitter && isPublic(websiteLitter) && websiteLitter.status === "Current Litter" && websiteLitter.birthConfirmed === true,
    "A litter is repeated, outside the approved scope, or missing a public website route.");
    seenLitters.add(litter.slug);

    const websiteRoster = new Set(websitePuppies.filter((puppy) => puppy.litterSlug === litter.slug && isPublic(puppy)).map((puppy) => puppy.slug));
    requireValue(Array.isArray(litter.puppies) && litter.puppies.length > 0 && litter.puppies.length === websiteRoster.size,
      "The Barn puppy roster does not match the public website routes.");
    const puppies = litter.puppies.map((puppy) => projectPuppy(puppy, imageOrigins));
    requireValue(puppies.every((puppy) => websiteRoster.delete(puppy.slug)),
      "A puppy is repeated or lacks an approved website route for this litter.");
    requireValue(litter.youtubePlaylistId === undefined ||
      (typeof litter.youtubePlaylistId === "string" && playlistIdPattern.test(litter.youtubePlaylistId)), "A litter playlist ID is invalid.");

    return {
      slug: litter.slug,
      videoPlaylistUrl: litter.youtubePlaylistId ? `https://www.youtube.com/playlist?list=${litter.youtubePlaylistId}` : "",
      puppies,
    };
  });
}

export function applyBarnLitterContent(litters, puppies, publication) {
  if (!publication) return { litters, puppies };

  const updates = new Map(publication.flatMap((litter) => litter.puppies).map((puppy) => [puppy.slug, puppy]));
  const updatedPuppies = puppies.map((puppy) => {
    const update = updates.get(puppy.slug);
    if (!update) return puppy;
    return {
      ...puppy,
      name: update.name,
      gender: update.gender,
      collarColor: update.collarColor,
      description: puppy.name === update.name && puppy.gender === update.gender
        ? puppy.description
        : `${update.name} is a ${update.gender.toLowerCase()} ${puppy.breed} puppy from ${puppy.litter}.`,
      mainPhoto: update.weeklyPhotos[0]?.photos[0] || "",
      image: "",
      photos: update.weeklyPhotos[0]?.photos || [],
      weeklyPhotos: update.weeklyPhotos.map(({ week, photos }) => ({ week: `Week ${week}`, photos })),
      youtube_video_url: update.videoUrl,
      youtubeVideoUrl: "",
      videoUrl: "",
      youtube_short_url: "",
      youtubeShortUrl: "",
      youtube_playlist_url: "",
      youtubePlaylistUrl: "",
    };
  });

  const litterUpdates = new Map(publication.map((litter) => [litter.slug, litter]));
  const updatedLitters = litters.map((litter) => {
    const update = litterUpdates.get(litter.slug);
    if (!update) return litter;
    const roster = update.puppies;
    const latestWeek = Math.max(0, ...roster.map((puppy) => puppy.weeklyPhotos[0]?.week || 0));
    const photoWeek = latestWeek ? `Week ${latestWeek}` : "";
    const names = new Intl.ListFormat("en-US").format(roster.map((puppy) => puppy.name));
    return {
      ...litter,
      currentPhotoWeek: photoWeek,
      puppySlugs: roster.map((puppy) => puppy.slug),
      weeklyUpdateGallery: roster.flatMap((puppy) => {
        const latest = puppy.weeklyPhotos[0];
        return latest?.week === latestWeek ? [latest.photos[0]] : [];
      }),
      weeklyUpdateStatus: `Meet ${names}.${photoWeek ? ` ${photoWeek} photos are here.` : ""}`,
      videoPlaylistUrl: update.videoPlaylistUrl,
    };
  });
  return { litters: updatedLitters, puppies: updatedPuppies };
}

export function publicWebsitePuppy(puppy) {
  const record = { ...puppy };
  delete record.sourcePuppyId;
  delete record.matchedFamilyDisplay;
  return record;
}

async function getSnapshot(endpoint, token, fetchImpl) {
  let response;
  try {
    response = await fetchImpl(endpoint, {
      method: "GET",
      headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
      redirect: "error",
      signal: globalThis.AbortSignal.timeout(5000),
    });
  } catch {
    throw new BarnContentError("The Barn feed could not be reached.");
  }
  requireValue(response.ok && response.body && /^application\/json(?:;|$)/i.test(response.headers.get("content-type") || ""),
    "The Barn feed did not return a successful JSON response.");

  let bytes = 0;
  const chunks = [];
  try {
    for await (const chunk of response.body) {
      bytes += chunk.byteLength;
      requireValue(bytes <= maxBytes, "The Barn response exceeds the publication size limit.");
      chunks.push(chunk);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch (error) {
    if (error instanceof BarnContentError) throw error;
    throw new BarnContentError("The Barn feed did not return readable JSON.");
  }
}

export async function loadBarnLitterContent({ env = process.env, now = Date.now, fetchImpl = fetch } = {}) {
  if (env.BARN_LITTER_CONTENT_ENABLED !== "true") return null;
  const endpoint = URL.parse(env.BARN_LITTER_CONTENT_URL || "");
  const localEndpoint = endpoint?.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(endpoint.hostname);
  requireValue(endpoint && (endpoint.protocol === "https:" || (localEndpoint && env.VERCEL !== "1")) &&
    !endpoint.username && !endpoint.password && !endpoint.search && !endpoint.hash,
  "The Barn feed URL must be HTTPS and have no credentials, query, or fragment.");
  const token = env.BARN_LITTER_CONTENT_TOKEN;
  requireValue(typeof token === "string" && /^[a-zA-Z0-9._~+/=-]{1,1024}$/.test(token),
    "The Barn feed token is missing or invalid.");
  const litterSlugs = new Set((env.BARN_LITTER_CONTENT_LITTERS || "").split(",").map((slug) => slug.trim()));
  requireValue(litterSlugs.size <= 10 && [...litterSlugs].every((slug) => slug.length <= 100 && slugPattern.test(slug)),
    "Set the exact public litter slugs approved for the Barn feed.");
  const imageOrigins = new Set((env.BARN_LITTER_CONTENT_IMAGE_ORIGINS || "").split(",").map((origin) => origin.trim()).filter(Boolean));
  requireValue([...imageOrigins].every((origin) => {
    const url = URL.parse(origin);
    return url?.protocol === "https:" && url.origin === origin;
  }), "Approved image locations must be exact HTTPS origins.");

  for (const slug of litterSlugs) endpoint.searchParams.append("litter", slug);
  const snapshot = await getSnapshot(endpoint, token, fetchImpl);
  return projectBarnLitterContent(snapshot, {
    litterSlugs,
    websiteLitters: siteData("litters"),
    websitePuppies: siteData("puppies"),
    imageOrigins,
    now: now(),
  });
}

export function readBuildBarnLitterContent() {
  const file = process.env.RRD_BARN_LITTER_CONTENT_PATH;
  return file ? JSON.parse(readFileSync(file, "utf8")) : null;
}

export function barnLitterBuildFailure(error) {
  return error instanceof BarnContentError ? error.message : "The Barn litter data could not be prepared.";
}
