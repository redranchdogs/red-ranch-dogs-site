import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { rehearseRecovery } from "./website-recovery.mjs";

// No live identifiers or payloads. An independent manifest controls each copy.
function fixture() {
  const book = (id, ...names) => ({
    id: "fake-" + id, revision: "fake-revision",
    tabs: names.map(name => ({ name, rowCount: 3, formulas: 1 }))
  });
  const media = ["plum", "apple"].map((puppy, i) => ({
    id: "fake-media-" + i, litter: "fake-orchard", week: 2, puppy: "fake-" + puppy, kind: "original", bytes: Buffer.from("fictional-" + i)
  }));
  const expected = {
    commit: "a".repeat(40),
    window: { from: "2026-12-30T12:00:00-06:00", through: "2026-12-31T12:00:00-06:00" },
    hub: [
      book("puppies", "Puppy Tracker"), book("litters", "Litters", "Previous Litters"),
      book("parents", "Parent Dogs"), book("public-list", "Public Waitlist")
    ],
    submissions: book("submissions", "Website Leads", "Lead Queue"),
    media: media.map(({ id, litter, puppy, week, bytes }) => ({
      id, litter, puppy, week, size: bytes.length, digest: createHash("sha256").update(bytes).digest("hex")
    })),
    archive: [
      { id: "fake-z", formType: "application", expectsCrm: true },
      { id: "fake-a", formType: "contact", expectsCrm: false },
      { id: "fake-q", formType: "application", expectsCrm: true }
    ],
    queue: ["fake-a", "fake-q", "fake-z"],
    links: {
      "fake-z": { leadId: "fake-lead-fake-z", familyId: "fake-family-fake-z" },
      "fake-q": { leadId: "fake-lead-fake-q", familyId: "fake-family-fake-q" }
    }
  };
  const copy = {
    commit: expected.commit, media,
    workbooks: [...expected.hub, expected.submissions].map(item => ({
      ...globalThis.structuredClone(item), capturedAt: "2026-12-31T10:00:00-06:00", opened: true
    })),
    archive: globalThis.structuredClone(expected.archive),
    queue: [...expected.queue],
    receipts: expected.archive.filter(row => row.expectsCrm).reverse().map(({ id, formType }) => ({
      id, receiptId: "fake-receipt-" + id, http: 201, ok: true, result: { eventId: id, submissionId: id, formType, status: "imported",
        leadId: "fake-lead-" + id, familyId: "fake-family-" + id }
    }))
  };
  return { expected, copy };
}

function run(change) {
  const { expected, copy } = fixture();
  change?.(copy, expected);
  const original = JSON.stringify({ expected, copy });
  const result = rehearseRecovery(expected, copy);
  assert.equal(JSON.stringify({ expected, copy }), original);
  assert.doesNotMatch(JSON.stringify(result), /fake-|@/);
  return result;
}

test("a code rollback says nothing about data recovery", () => {
  const result = run();
  assert.equal(result.complete, true);
  assert.deepEqual(result.handoffs.map(item => item.state), ["linked", "archive only", "linked"]);
  const onlyCode = run(copy => { for (const key of ["media", "workbooks", "archive", "queue", "receipts"]) delete copy[key]; });
  assert.equal(onlyCode.code, true);
  for (const part of ["hub", "originals", "submissions", "crm", "complete"]) assert.equal(onlyCode[part], false);
  const wrong = run(copy => copy.commit = "b".repeat(40));
  assert.equal(wrong.code, false);
  assert.equal(wrong.crm, true);
  assert.equal(wrong.complete, false);
});

test("each Hub snapshot needs a valid interval, identity, revision, tab controls and open check", () => {
  for (const change of [
    books => books.shift(), books => books.push(books[0]), books => books[0].id = "fake-other",
    books => books[1].capturedAt = "2026-12-30T11:59:59-06:00",
    books => books[2].capturedAt = "2026-12-31T12:00:01-06:00", books => books[3].capturedAt = "",
    books => books[0].capturedAt = "2026-12-31T11:00:00",
    books => books[0].capturedAt = "2026-12-30", books => books[1].tabs.pop(), books => books[1].revision = "fake-wrong",
    books => books[0].tabs[0].formulas = 0, books => books[3].tabs[0].rowCount--, books => books[2].opened = false
  ]) {
    const result = run(copy => change(copy.workbooks));
    assert.equal(result.hub, false);
    assert.equal(result.submissions, true);
    assert.equal(result.complete, false);
  }
});

test("media originals require correct bytes, identity, puppy, week and order", () => {
  for (const change of [
    media => media.pop(), media => media.reverse(), media => media[1].id = media[0].id,
    media => media[1].puppy = media[0].puppy, media => media[1].week++,
    media => media[1].litter = "fake-another", media => media[0].bytes = Buffer.alloc(0),
    media => media[1].kind = "thumbnail", media => media[0].bytes.fill(0)
  ]) assert.equal(run(copy => change(copy.media)).originals, false);
});

test("missing, stale, duplicated and reordered submissions block handoff conclusions", () => {
  for (const change of [
    copy => copy.archive.pop(), copy => copy.archive.reverse(), copy => copy.archive.push(copy.archive[0]),
    copy => copy.queue.pop(), copy => copy.queue[1] = copy.queue[0], copy => copy.workbooks.pop(),
    copy => copy.workbooks.at(-1).capturedAt = "2025-10-10T00:00:00Z"
  ]) {
    const result = run(change);
    assert.equal(result.submissions, false);
    assert.ok(result.handoffs.every(item => item.state === "verify archive first"));
    assert.equal(result.crm, false);
  }
});

test("missing, duplicate, unmatched and uncertain receipts stay in review in archive order", () => {
  const result = run(copy => { copy.receipts.pop(); copy.receipts.push(copy.receipts[0]); });
  assert.equal(result.complete, false);
  assert.deepEqual(result.handoffs.map(item => item.state), ["outstanding", "archive only", "duplicate receipt"]);
  for (const change of [
    row => delete row.receiptId, row => row.result.leadId = "fake-other", row => row.result.familyId = "fake-other",
    row => row.http = 200, row => row.ok = false, row => row.result.status = "unknown", row => delete row.result,
    row => row.result.submissionId = "fake-other", row => row.result.eventId = "fake-other",
    row => row.result.formType = "contact", row => row.result.familyId = "", row => delete row.result.leadId
  ]) {
    const uncertain = run(copy => change(copy.receipts[0]));
    assert.equal(uncertain.handoffs[2].state, "uncertain acknowledgment");
    assert.equal(uncertain.crm, false);
  }
  assert.equal(run(copy => copy.receipts[0].result.status = "duplicate").crm, false);
  assert.equal(run(copy => copy.receipts.push({ id: "fake-unknown" })).unexpected, 1);
  assert.equal(run(copy => copy.receipts.push({ id: "fake-a" })).crm, false);
});

test("correct-looking copies cannot rescue a conflicting manifest or an ambiguous receipt", () => {
  for (const change of [
    (copy, manifest) => { copy.queue[0] = manifest.queue[0] = "fake-unmatched"; },
    (copy, manifest) => { copy.archive.pop(); manifest.archive.pop(); },
    (copy, manifest) => { delete copy.archive[1].expectsCrm; delete manifest.archive[1].expectsCrm; },
    (copy, manifest) => { delete manifest.links; },
    (copy, manifest) => { manifest.window.from = "2026-12-30T12:00:00"; },
    (copy, manifest) => {
      manifest.window.from = "2026-12-01T00:00:00Z";
      copy.workbooks[0].capturedAt = "2026-11-31T10:00:00Z";
    }
  ]) assert.equal(run(change).complete, false);
  const result = run(copy => copy.receipts[1].receiptId = copy.receipts[0].receiptId);
  assert.deepEqual(result.handoffs.map(item => item.state), ["duplicate receipt", "archive only", "duplicate receipt"]);
  assert.equal(result.complete, false);
  for (const date of ["2026-12-30T18:00:00Z", "2026-12-31T12:00:00-06:00"]) {
    assert.equal(run(copy => copy.workbooks[0].capturedAt = date).complete, true);
  }
});
