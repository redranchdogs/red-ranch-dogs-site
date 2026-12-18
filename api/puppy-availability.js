import { readSnapshot } from "../lib/website-snapshot.js";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const puppies = require("../src/data/puppies.json");
const litters = require("../src/data/litters.json");

export default async function handler(request, response) {
  response.setHeader("Cache-Control", "private, no-store");
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return response.status(405).end();
  }
  const result = await readSnapshot(puppies, litters);
  if (result.state === "off") return response.status(404).end();
  const remaining = result.expires - Date.now();
  if (result.state !== "ready" || remaining <= 0) return response.status(503).json({ review: true });

  // No upstream records, keys, waitlist counts or reservation details leave the server.
  return response.status(200).json({
    available: result.available, review: result.review, validUntil: result.expires, remaining
  });
}
