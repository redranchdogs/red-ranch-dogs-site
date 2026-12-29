import variants from "virtual:photo-variants";
import { imageAttributes } from "./photoSizes.js";

export function photoProps(src, slot, gallery) {
  return imageAttributes(src, variants[src] || gallery?.[src], slot);
}
