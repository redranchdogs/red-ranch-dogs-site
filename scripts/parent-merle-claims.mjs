import { verifiedMerleResult } from "../src/embarkMerle.js";

const clearMerle = /\b(?:no[\s-]+merle|non[\s-]+merle|merle[\s-]+(?:free|clear|negative)|(?:clear|free|negative)\s+(?:of|for)\s+(?:the\s+)?merle|(?:does not|doesn't|do not|don't)\s+carry\s+(?:(?:a|any)\s+)?merle|without\s+(?:a\s+)?merle\s+alleles?)\b/i;

export function hasUnsupportedMerleClaim(parent, publicCopy) {
  if (!clearMerle.test(publicCopy)) return false;
  return parent?.embarkMerle?.genotype !== "N/N" || !verifiedMerleResult(parent);
}
