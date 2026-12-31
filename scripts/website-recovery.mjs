// Offline tabletop rehearsal only. No file, provider, form or transport APIs.
// Compare fictional inventories in memory. Return positions, never row contents.
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

const fakeId = id => typeof id === "string" && /^fake-[a-z0-9-]+$/.test(id);
const unique = ids => ids.every(fakeId) && new Set(ids).size === ids.length;

// Never guess the incident timezone or normalize an impossible local date.
function instant(value) {
  const match = typeof value === "string" && value.match(/^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{3})?(?:Z|[+-]\d\d:\d\d)$/);
  const time = Date.parse(value);
  if (!match || !Number.isFinite(time) || new Date(match[1]).toISOString().slice(0, 10) !== match[1]) return NaN;
  return time;
}

function workbookMatches(expected, snapshots, window) {
  const found = snapshots.filter(row => row.id === expected.id);
  if (found.length !== 1 || !fakeId(expected.id)) return false;
  const [snapshot] = found;
  const captured = instant(snapshot.capturedAt);
  return captured >= instant(window.from) && captured <= instant(window.through) &&
    fakeId(expected.revision) && expected.tabs.length > 0 &&
    snapshot.revision === expected.revision && snapshot.opened === true &&
    isDeepStrictEqual(snapshot.tabs, expected.tabs);
}

function originalsMatch(expected, originals) {
  if (!expected.length || !unique(expected.map(item => item.id)) || expected.length !== originals.length) return false;
  return expected.every((record, i) => {
    const file = originals[i];
    return record.id === file?.id && fakeId(record.litter) && record.litter === file.litter &&
      fakeId(record.puppy) && record.puppy === file.puppy && record.week === file.week &&
      Number.isSafeInteger(record.week) && record.week >= 0 &&
      file.kind === "original" && Buffer.isBuffer(file.bytes) && file.bytes.length > 0 && file.bytes.length === record.size &&
      record.digest === createHash("sha256").update(file.bytes).digest("hex");
  });
}

function acknowledgmentState(row, link, receipts) {
  const replies = receipts.filter(reply => reply.id === row.id);
  if (replies.length > 1) return "duplicate receipt";
  if (row.expectsCrm === false) return replies.length ? "unexpected receipt" : "archive only";
  if (row.expectsCrm !== true || !row.formType) return "uncertain acknowledgment";
  if (!replies.length) return "outstanding";
  const [{ http, ok, result, receiptId }] = replies;
  if (result?.status === "duplicate" || receipts.some(r => r !== replies[0] && r.receiptId === receiptId)) {
    return "duplicate receipt";
  }
  // A successful HTTP status or matching email alone cannot prove a CRM link.
  if (!fakeId(receiptId) || http !== 201 || ok !== true || !["imported", "retried"].includes(result?.status) ||
      result.eventId !== row.id || result.submissionId !== row.id || result.formType !== row.formType ||
      !fakeId(result.familyId) || !fakeId(result.leadId) ||
      result.familyId !== link?.familyId || result.leadId !== link?.leadId) return "uncertain acknowledgment";
  return "linked";
}

export function rehearseRecovery(expected, copy) {
  const code = /^[a-f0-9]{40}$/.test(expected.commit) && expected.commit === copy.commit;
  const snapshots = copy.workbooks || [];
  const hub = expected.hub.length > 0 && unique(expected.hub.map(book => book.id)) &&
    expected.hub.every(book => book.id !== expected.submissions.id && workbookMatches(book, snapshots, expected.window));
  const originals = originalsMatch(expected.media, copy.media || []);
  const ids = expected.archive.map(row => row.id);
  const submissions = workbookMatches(expected.submissions, snapshots, expected.window) &&
    unique(ids) && unique(expected.queue) && expected.queue.every(id => ids.includes(id)) &&
    expected.submissions.tabs.find(tab => tab.name === "Website Leads")?.rowCount === ids.length &&
    expected.submissions.tabs.find(tab => tab.name === "Lead Queue")?.rowCount === expected.queue.length &&
    isDeepStrictEqual(copy.archive, expected.archive) && isDeepStrictEqual(copy.queue, expected.queue);
  const replies = copy.receipts || [];
  const unexpected = replies.filter(reply => !ids.includes(reply.id)).length;
  // Keep archive order, irrespective of when or in what order responses arrived.
  const handoffs = expected.archive.map((row, i) => ({
    position: i + 1,
    state: submissions ? acknowledgmentState(row, expected.links?.[row.id], replies) : "verify archive first"
  }));
  const crm = submissions && !unexpected && handoffs.every(row => ["linked", "archive only"].includes(row.state));
  return { code, hub, originals, submissions, crm, handoffs, unexpected, complete: code && hub && originals && submissions && crm };
}
