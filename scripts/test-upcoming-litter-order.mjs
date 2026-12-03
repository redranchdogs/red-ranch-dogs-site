import assert from "node:assert/strict";
import { upcomingBirthTime, compareUpcomingLitters, litterCalendarTime } from "../src/upcomingLitterOrder.js";

assert.equal(litterCalendarTime("Estimated December 30, 2026 - January 1, 2027"), Date.UTC(2026, 11, 30));
assert.equal(litterCalendarTime("Estimated October 30-November 1, 2026"), Date.UTC(2026, 9, 30));
assert.equal(litterCalendarTime("Late February 2027 (tentative)"), Date.UTC(2027, 1, 1));
assert.equal(litterCalendarTime("November 1-2, 2026"), litterCalendarTime("2026-11-01"));
assert.equal(litterCalendarTime("March 8, 2026"), litterCalendarTime("2026-03-08"));
assert.equal(litterCalendarTime("Mar. 8, 2026"), litterCalendarTime("2026-03-08"));
assert.equal(litterCalendarTime("Sept 2026"), Date.UTC(2026, 8, 1));
assert.equal(litterCalendarTime("February 29, 2026"), Infinity);
assert.equal(litterCalendarTime("Timing to be announced"), Infinity);

assert.equal(upcomingBirthTime({ birthDate: "October 9, 2026", birthConfirmed: true }), Date.UTC(2026, 9, 9));
assert.equal(upcomingBirthTime({ birthDate: "Estimated October 11-16, 2026" }), Date.UTC(2026, 9, 11));
assert.equal(upcomingBirthTime({ expectedTiming: "Due any day; estimated October 11–16, 2026" }), Date.UTC(2026, 9, 11));
assert.equal(upcomingBirthTime({ birthDate: "Expected early October 2026" }), Date.UTC(2026, 9, 1));
assert.equal(upcomingBirthTime({ birthDate: "2026-10-20" }), Date.UTC(2026, 9, 20));
assert.equal(upcomingBirthTime({ birthDate: "2026-13-01" }), Infinity);
assert.equal(upcomingBirthTime({ birthDate: "April 31, 2026" }), Infinity);
assert.equal(upcomingBirthTime({ birthDate: "Date to be confirmed", goHomeDate: "January 1, 2026" }), Infinity);
assert.equal(upcomingBirthTime({ birthDate: "October 20, 2026", expectedTiming: "October 19, 2026", birthConfirmed: true }), Date.UTC(2026, 9, 20));
const records = [
  { slug: "birdie", birthDate: "Date to be confirmed", birthConfirmed: true },
  { slug: "late", birthDate: "Expected November 2026" },
  { slug: "evie", birthDate: "Estimated October 11-16, 2026" },
  { slug: "lulu", birthDate: "October 9, 2026" },
  { slug: "tie", birthDate: "October 11, 2026" },
  { slug: "unknown", birthDate: "Timing to be announced" }
];
assert.deepEqual(records.slice().sort(compareUpcomingLitters).map((r) => r.slug), ["lulu", "evie", "tie", "late", "birdie", "unknown"]);
assert.equal(compareUpcomingLitters(records[0], records[5]), 0);
console.log("Upcoming order passed: actual births, prefixed ranges, month estimates, stable ties, unknowns last, later Birdie after Evie, and no go-home fallback.");
