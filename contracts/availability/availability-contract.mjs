import { createHash } from "node:crypto";

// Inventory contract v1.0.0, pinned to rrd-bot-specs commit 685e862edffa88eb651ad3313692a932a2bd8369.
export const AVAILABILITY_PATH = "/api/v1/inventory-projection";
export const AVAILABILITY_MAX_AGE_MS = 24 * 60 * 60 * 1000;

const owners = ["barn", "crm", "website"];
const litterPhases = ["planned", "pregnancy_confirmed", "born", "archive", "unknown"];
const idPattern = /^[a-z][a-z0-9_-]{2,63}$/u;
const nativeIdPattern = /^[a-z0-9_-]{1,59}$/u;
const listingUrlPattern = /^https:\/\/www\.redranchdogs\.com\/puppies\/[A-Za-z0-9/_-]+$/u;
const datePattern = /^\d{4}-\d{2}-\d{2}$/u;
const timestampPattern = /^(\d{4}-\d{2}-\d{2})t(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/iu;

function requireValid(condition, path, expected) {
  if (!condition) throw new Error(`Invalid availability contract at ${path}: expected ${expected}`);
}

function object(fields) {
  const entries = Object.entries(fields);
  return (value, path) => {
    requireValid(value !== null && typeof value === "object" && !Array.isArray(value), path, "an object");
    requireValid(Object.keys(value).length === entries.length, path, "exact contract fields");
    for (const [key, validate] of entries) {
      const fieldPath = `${path}.${key}`;
      requireValid(Object.hasOwn(value, key), fieldPath, "a required field");
      validate(value[key], fieldPath);
    }
  };
}

function arrayOf(validate) {
  return (value, path) => {
    requireValid(Array.isArray(value), path, "an array");
    for (const [index, item] of value.entries()) validate(item, `${path}[${index}]`);
  };
}

function oneOf(...accepted) {
  return (value, path) => requireValid(accepted.includes(value), path, accepted.join(" or "));
}

function nullable(validate) {
  return (value, path) => {
    if (value !== null) validate(value, path);
  };
}

function matches(value, pattern) {
  return typeof value === "string" && value.trim() === value && pattern.test(value);
}

function isDate(value) {
  if (!matches(value, datePattern)) return false;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) && new Date(parsed).toISOString().startsWith(`${value}T`);
}

function parseTimestamp(value) {
  if (typeof value !== "string" || value.trim() !== value) return NaN;
  const match = timestampPattern.exec(value);
  return match && isDate(match[1]) ? Date.parse(value) : NaN;
}

const validateId = (value, path) => requireValid(matches(value, idPattern), path, "a stable ID");
const validateDate = (value, path) => requireValid(isDate(value), path, "a calendar date");
const validateTimestamp = (value, path) => requireValid(Number.isFinite(parseTimestamp(value)), path, "an ISO timestamp with a timezone");
const validateWindowShape = object({ earliest: validateDate, latest: validateDate });
const validateWindow = (value, path) => {
  validateWindowShape(value, path);
  requireValid(value.earliest <= value.latest, path, "earliest on or before latest");
};
const validateEvidence = object({ revision: validateId, checked_at: validateTimestamp });
const validatePrice = nullable(object({
  amount_cents: (value, path) => requireValid(Number.isSafeInteger(value) && value > 0, path, "positive integer cents"),
  currency: oneOf("USD"),
}));
const validateListingShape = object({
  state: oneOf("unlisted", "listed", "archived"),
  label: nullable((value, path) => {
    requireValid(typeof value === "string" && value.length > 0 && [...value].length <= 100, path, "a label of 1 to 100 characters");
  }),
  url: nullable((value, path) => {
    requireValid(matches(value, listingUrlPattern) && value.length <= 250, path, "an approved website URL shape");
  }),
});

const ownerFields = {
  price: validatePrice,
  listing: (value, path) => {
    validateListingShape(value, path);
    if (value.state === "listed") {
      requireValid(value.label !== null && value.url !== null, path, "a label and URL for a listed record");
    } else {
      requireValid(value.label === null && value.url === null, path, "null label and URL for an unlisted or archived record");
    }
  },
  barn: validateEvidence,
  crm: validateEvidence,
  website: validateEvidence,
};

const validateLitterShape = object({
  litter_id: validateId,
  sire_id: nullable(validateId),
  dam_id: nullable(validateId),
  breed: oneOf("Goldendoodle", "Cavapoo", "Bernedoodle", "other", "unknown"),
  size_tier: oneOf("micro", "petite_mini", "mini", "standard", "other", "unknown"),
  phase: oneOf(...litterPhases),
  birth_date: nullable(validateDate),
  expected_birth: nullable(validateWindow),
  expected_go_home: nullable(validateWindow),
  ...ownerFields,
});

const validatePuppyShape = object({
  puppy_id: validateId,
  litter_id: validateId,
  sex: oneOf("female", "male", "unknown"),
  status: oneOf("available", "hold", "reserved", "placed", "unknown"),
  release_state: oneOf("not_evaluated", "pending", "cleared"),
  ...ownerFields,
});

const validateSnapshotShape = object({
  schema_version: oneOf("1.0.0"),
  snapshot_revision: validateId,
  generated_at: validateTimestamp,
  litters: arrayOf((litter, path) => {
    validateLitterShape(litter, path);
    if (litter.phase === "born") {
      requireValid(litter.birth_date !== null && litter.expected_birth === null, path, "only an actual birth date for a born litter");
    } else if (litter.phase !== "archive") {
      requireValid(litter.birth_date === null, `${path}.birth_date`, "null before birth is confirmed");
    }
  }),
  puppies: arrayOf(validatePuppyShape),
});

function rememberUnique(records, id, path) {
  requireValid(!records.has(id), path, "a unique ID");
  records.add(id);
}

function validateEvidenceTime(record, generatedAt, path) {
  for (const owner of owners) {
    requireValid(parseTimestamp(record[owner].checked_at) <= generatedAt, `${path}.${owner}.checked_at`, "evidence at or before snapshot generation");
  }
}

export function validateAvailabilitySnapshot(value, now = Date.now()) {
  validateSnapshotShape(value, "snapshot");
  const generatedAt = parseTimestamp(value.generated_at);
  requireValid(generatedAt <= now, "snapshot.generated_at", "a timestamp at or before the consumer clock");

  const litterIds = new Set();
  for (const [index, litter] of value.litters.entries()) {
    const path = `snapshot.litters[${index}]`;
    rememberUnique(litterIds, litter.litter_id, `${path}.litter_id`);
    validateEvidenceTime(litter, generatedAt, path);
  }
  const puppyIds = new Set();
  for (const [index, puppy] of value.puppies.entries()) {
    const path = `snapshot.puppies[${index}]`;
    rememberUnique(puppyIds, puppy.puppy_id, `${path}.puppy_id`);
    requireValid(litterIds.has(puppy.litter_id), `${path}.litter_id`, "an existing litter ID");
    validateEvidenceTime(puppy, generatedAt, path);
  }
  return value;
}

export function isFreshAvailabilitySnapshot(snapshot, now = Date.now()) {
  const age = now - parseTimestamp(snapshot?.generated_at);
  return age >= 0 && age <= AVAILABILITY_MAX_AGE_MS;
}

export function hasFreshEvidence(snapshot, record, requiredOwners = owners, now = Date.now()) {
  if (!isFreshAvailabilitySnapshot(snapshot, now)) return false;
  const generatedAt = parseTimestamp(snapshot.generated_at);
  return requiredOwners.every((owner) => {
    const evidence = record?.[owner];
    const checkedAt = parseTimestamp(evidence?.checked_at);
    return matches(evidence?.revision, idPattern) && evidence.revision !== "unverified"
      && checkedAt <= generatedAt && now - checkedAt <= AVAILABILITY_MAX_AGE_MS;
  });
}

export function toBarnAvailabilityId(nativeId) {
  if (typeof nativeId !== "string" || nativeId.length === 0) {
    throw new Error("Barn availability ID requires a nonempty native ID string");
  }
  if (matches(nativeId, nativeIdPattern)) return `barn-${nativeId}`;
  return `sha-${createHash("sha256").update(nativeId).digest("hex").slice(0, 60)}`;
}

function endpointUrl(url) {
  const endpoint = new URL(url);
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(endpoint.hostname);
  const permittedProtocol = endpoint.protocol === "https:" || (loopback && endpoint.protocol === "http:");
  if (!permittedProtocol || endpoint.pathname !== AVAILABILITY_PATH || endpoint.username
    || endpoint.password || endpoint.search || endpoint.hash) {
    throw new Error("Invalid Barn availability endpoint URL");
  }
  return endpoint.href;
}

export async function fetchAvailabilitySnapshot({
  url,
  token,
  fetchImpl = globalThis.fetch,
  timeoutMs = 5000,
  now = Date.now,
}) {
  if (!matches(token, /^[A-Za-z0-9._~+/-]+=*$/u)) {
    throw new Error("Invalid Barn availability bearer token");
  }
  const response = await fetchImpl(endpointUrl(url), {
    method: "GET",
    headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok || response.redirected) {
    throw new Error(`Barn availability request failed (HTTP ${response.status})`);
  }
  return validateAvailabilitySnapshot(await response.json(), now());
}
