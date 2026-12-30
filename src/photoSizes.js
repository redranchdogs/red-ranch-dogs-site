// Used by both the prerendered preload and the mounted image. Keep these in
// sync with the actual column widths, including mobile gutters and card padding.
export const photoSizes = {
  mobileHero: "(max-width: 640px) 100vw, 460px",
  hero: "(max-width: 899px) 460px, (max-width: 1199px) 39vw, min(42vw, 520px)",
  breed: "(max-width: 900px) min(100vw - 32px, 718px), min(50vw - 19px, 519px)",
  parent: "(max-width: 640px) calc(50vw - 17px), min(50vw - 22px, 466px)",
  puppy: "(max-width: 760px) min(100vw - 46px, 502px), min(49vw - 45px, 451px)",
  pairing: "min(100vw - 28px, 940px)",
  logo: "(max-width: 760px) 126px, 168px",
  card: "auto, (max-width: 760px) calc(100vw - 30px), 400px",
  finderPreview: "(max-width: 720px) max(118px, 39vw - 16px), min(39vw, 420px)",
  goldenPortrait: "(max-width: 660px) 36vw, min(33vw, 340px)",
  bernedoodlePortrait: "min(50vw - 22px, 272px)",
  studPortrait: "min(30vw - 10.8px, 132px)",
  thumbnail: "auto, 320px"
};

export function imageAttributes(src, variant, slot) {
  if (!variant) return {};
  const { width, height, key, widths, format = "webp" } = variant;
  if (!Array.isArray(widths) || !widths.length) return { width, height };
  const candidates = widths.map(pixels => `/assets/photos/${key}-${pixels}.${format} ${pixels}w`);
  if (widths.at(-1) < width) candidates.push(`${src} ${width}w`);
  // React 18 sets DOM attributes in order. Setting srcSet before sizes
  // starts a wasteful 100vw request for narrow columns.
  return { width, height, sizes: photoSizes[slot], srcSet: candidates.join(", ") };
}
