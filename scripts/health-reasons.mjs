// Only fixed descriptions, known public paths and numeric exit/HTTP codes
// may cross from child processes into Actions logs or hosted evidence.
import { existsSync, readFileSync } from "node:fs";

const sitemap = new URL("../public/sitemap.xml", import.meta.url);
const publicPaths = new Set(Array.from(
  (existsSync(sitemap) ? readFileSync(sitemap, "utf8") : "")
    .matchAll(/<loc>https:\/\/www\.redranchdogs\.com(\/[a-z0-9/-]*)<\/loc>/g),
  match => match[1]
));
const reasons = [
  [/Missing text: puppies are available/i, "missing availability wording"],
  [/Browser Back|saved litter position/i, "history scroll restoration mismatch"],
  [/Missing text:/i, "required text missing"],
  [/Unexpected text:/i, "unexpected text displayed"],
  [/Missing visible selector/i, "required control or section missing"],
  [/HTTP status/i, "unexpected HTTP status"],
  [/Horizontal overflow/i, "page overflows viewport"],
  [/broken images/i, "broken image"],
  [/Timeout|timed out/i, "timeout"],
  [/Sitemap should not include private/i, "nonpublic route in sitemap"],
  [/Duplicate sitemap/i, "duplicate sitemap entry"],
  [/Sitemap URLs not found/i, "unknown sitemap route"],
  [/Internal links without/i, "unresolved internal link"],
  [/Redirect destinations without/i, "unresolved redirect"],
  [/transport charge|Zelle instructions/i, "transport payment policy mismatch"],
  [/Waitlist hold|held profiles|held media/i, "waitlist hold violated"],
  [/fully selected roster|archived page still offers|archive advertises/i, "archive still marketed as current"],
  [/birth date|confirms birth/i, "birth data mismatch"],
  [/status or color|status differs/i, "status label mismatch"],
  [/name (?:does not match|disagrees)/i, "profile name mismatch"],
  [/application (?:action|targets|destination)/i, "application target mismatch"],
  [/selection window|deposit order/i, "waitlist policy mismatch"],
  [/stud fee refund/i, "stud policy mismatch"],
  [/size chart|pricing labels|pricing chart/i, "pricing or size chart mismatch"],
  [/page did not render|accuracy check incomplete/i, "offline render or input failure"],
  [/redirected legacy URLs/i, "redirected page in sitemap"],
  [/SEO descriptions over/i, "SEO description length exceeded"],
  [/birth order/i, "birth order mismatch"],
  [/price differs|unexpected price/i, "price mismatch"],
  [/availability|available count/i, "availability mismatch"],
  [/AssertionError/i, "test assertion failed"],
  [/ERR_MODULE_NOT_FOUND|Cannot find module/i, "missing dependency"],
  [/Executable doesn't exist/i, "browser executable missing"],
  [/guardrails failed|blockers?$/i, "guardrail violation"],
  [/not ok |^✖ /i, "automated test failed"],
  [/SyntaxError/i, "invalid syntax"],
  [/ENOENT/i, "required file missing"]
];

export function commandFailure(result) {
  if (result.error) return result.error.code === "ENOBUFS" ? "output limit exceeded" : "could not run check";
  if (result.signal) return "check terminated by signal";
  const exit = Number.isInteger(result.status) ? "exit " + result.status : "no exit status";
  const messages = new Set();
  for (const line of [result.stderr, result.stdout].join("\n").split(/\r?\n/)) {
    const [, viewport, route] = line.match(/^- (?:(mobile|desktop) )?(\/[^?: ]*)/) || [];
    const reason = reasons.find(([pattern]) => pattern.test(line))?.[1];
    if (reason || viewport) {
      const location = [viewport, publicPaths.has(route) ? route : ""].filter(Boolean);
      messages.add([...location, reason || "route assertion failed"].join(" "));
    }
    if (messages.size >= 8) break;
  }
  return [exit, ...messages].join(", ");
}
