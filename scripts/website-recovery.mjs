// Offline tabletop rehearsal only. No file, provider, form or transport APIs.
// Compare fictional inventories in memory. Return positions, never row contents.
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

const fakeId = id => typeof id === "string" && /^fake-[a-z0-9-]+$/.test(id);
const unique = ids => ids.every(fakeId) && new Set(ids).size === ids.length;
function workbookMatches(expected, snapshots, window) {
  const found = snapshots.filter(row => row.id === expected.id);
  if (found.length !== 1 || !fakeId(expected.id)) return false;
  const [snapshot] = found;
  const captured = Date.parse(snapshot.capturedAt);
  return captured >= Date.parse(window.from) && captured <= Date.parse(window.through) &&
    snapshot.revision === expected.revision && snapshot.opened === true &&
    isDeepStrictEqual(snapshot.tabs, expected.tabs);
}

function originalsMatch(expected, originals) {
  if (!expected.length || !unique(expected.map(item => item.id)) || expected.length !== originals.length) return false;
  return expected.every((record, i) => {
    const file = originals[i];
    return record.id === file.id && record.puppy === file.puppy && record.week === file.week &&
      file.kind === "original" && Buffer.isBuffer(file.bytes) && file.bytes.length > 0 &&
      record.digest === createHash("sha256").update(file.bytes).digest("hex");
  });
}

function acknowledgmentState(row, replies) {
  if (replies.length > 1) return "duplicate receipt";
  if (!row.expectsCrm) return replies.length ? "unexpected receipt" : "archive only";
  if (!replies.length) return "outstanding";
  const [{ http, ok, result }] = replies;
  if (result?.status === "duplicate") return "duplicate receipt";
  // A successful HTTP status or matching email alone cannot prove a CRM link.
  if (http !== 201 || ok !== true || !["imported", "retried"].includes(result?.status) ||
      result.eventId !== row.id || result.submissionId !== row.id || result.formType !== row.formType ||
      !fakeId(result.familyId) || !fakeId(result.leadId)) return "uncertain acknowledgment";
  return "linked";
}

export function rehearseRecovery(expected, copy) {
  const code = /^[a-f0-9]{40}$/.test(expected.commit) && expected.commit === copy.commit;
  const snapshots = copy.workbooks || [];
  const hub = expected.hub.length > 0 && unique(expected.hub.map(book => book.id)) &&
    expected.hub.every(book => workbookMatches(book, snapshots, expected.window));
  const originals = originalsMatch(expected.media, copy.media || []);
  const ids = expected.archive.map(row => row.id);
  const submissions = workbookMatches(expected.submissions, snapshots, expected.window) &&
    unique(ids) && isDeepStrictEqual(copy.archive, expected.archive) && isDeepStrictEqual(copy.queue, expected.queue);
  const replies = copy.receipts || [];
  const unexpected = replies.filter(reply => !ids.includes(reply.id)).length;
  // Keep archive order, irrespective of when or in what order responses arrived.
  const handoffs = expected.archive.map((row, i) => ({
    position: i + 1,
    state: submissions ? acknowledgmentState(row, replies.filter(reply => reply.id === row.id)) : "verify archive first"
  }));
  const crm = submissions && !unexpected && handoffs.every(row => ["linked", "archive only"].includes(row.state));
  return { code, hub, originals, submissions, crm, handoffs, unexpected, complete: code && hub && originals && submissions && crm };
}
