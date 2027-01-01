import { parseFragment } from "parse5";

export const parse = parseFragment;
export const attr = (node, name) => node?.attrs?.find(a => a.name === name)?.value || "";
export const classes = node => attr(node, "class").split(/\s+/);
export function all(root, selector) {
  const found = [];
  function visit(node) {
    if (!node?.tagName) return;
    if (selector.startsWith(".") ? classes(node).includes(selector.slice(1)) : node.tagName === selector) found.push(node);
    node.childNodes.forEach(visit);
  }
  root?.childNodes?.forEach(visit);
  return found;
}
export const first = (root, selector) => all(root, selector)[0];
export const href = node => attr(node, "href");

function content(node) {
  if (!node || ["script", "style", "svg"].includes(node.tagName)) return "";
  if (node.nodeName === "#text") return node.value;
  return (node.childNodes || []).map(content).join(" ");
}
export const text = node => content(node).replace(/\s+/g, " ").trim();
export const field = (node, selector) => text(first(node, selector));
export const fact = (node, label) => field(all(node, "dt").find(dt => label.test(text(dt)))?.parentNode, "dd");

// Keep separate headings, facts and paragraphs from turning into one claim.
export function prose(node) {
  if (!node || ["script", "style", "svg"].includes(node.tagName)) return "";
  if (node.nodeName === "#text") return node.value;
  const body = (node.childNodes || []).map(prose).join(" ");
  return /^(?:h[1-6]|p|li|dt|dd|article|section|div|label|summary)$/.test(node.tagName) ? "\n" + body + "\n" : body;
}
