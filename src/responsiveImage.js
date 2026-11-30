import manifest from "virtual:responsive-images";

export const puppyCardSizes = "(max-width: 760px) calc(100vw - 30px), (max-width: 1200px) 47vw, 560px";
// React 18 forwards the native attribute when it is spelled in lowercase.
export const highImagePriority = { fetchpriority: "high" };

export function responsiveImage(src, sizes, { dimensions = true } = {}) {
  const photo = Object.hasOwn(manifest, src) ? manifest[src] : null;
  if (!photo) return { src };

  return {
    src,
    ...(dimensions ? { width: photo.width, height: photo.height } : {}),
    ...(photo.srcSet ? { srcSet: photo.srcSet, sizes } : {})
  };
}
