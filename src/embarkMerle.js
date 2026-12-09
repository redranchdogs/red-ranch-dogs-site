const resultCopy = Object.freeze({
  "N/N": "Tested clear of merle (Embark).",
  "M*m": "One merle allele (M*m). May express merle.",
  "M*M*": "Two merle alleles (M*M*). May express merle."
});

export function verifiedMerleResult(record) {
  const source = record?.embarkMerle;
  if (!source || !Object.hasOwn(resultCopy, source.genotype)) return null;

  const sourceUrl = source.sourceUrl;
  if (typeof sourceUrl !== "string" || !/^https:\/\/(?:app\.embarkvet\.com\/pet\/[a-f0-9-]{36}\/traits|my\.embarkvet\.com\/dog\/[a-z0-9-]+(?:\/traits|#traits))$/i.test(sourceUrl)) {
    return null;
  }

  return { sourceUrl, text: resultCopy[source.genotype] };
}
