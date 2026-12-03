const months = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const monthIndexes = new Map(months.flatMap((month, index) => [[month, index], [month.slice(0, 3), index]]));
monthIndexes.set("sept", 8);
const monthNames = [...monthIndexes.keys()].join("|");
const namedDay = new RegExp(`\\b(${monthNames})\\.?\\s+(\\d{1,2})(?:\\s*[-–]\\s*(?:(?:${monthNames})\\.?\\s+)?\\d{1,2})?,?\\s+([1-9]\\d{3})\\b`, "i");
const namedMonth = new RegExp(`\\b(${monthNames})\\.?\\s+([1-9]\\d{3})\\b`, "i");
const seasonStarts = { winter: 0, spring: 2, "early summer": 5, summer: 6, "late summer": 7, fall: 8, autumn: 8 };

function calendarTime(year, month, day) {
  const time = Date.UTC(year, month, day);
  const date = new Date(time);
  return date.getUTCFullYear() === year && date.getUTCMonth() === month && date.getUTCDate() === day ? time : Infinity;
}

function parseCalendarDate(value) {
  const text = String(value || "").trim();
  const iso = text.match(/^([1-9]\d{3})-(\d{2})-(\d{2})$/);
  if (iso) return calendarTime(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));

  const date = text.match(namedDay);
  if (date) return calendarTime(Number(date[3]), monthIndexes.get(date[1].toLowerCase()), Number(date[2]));

  const month = text.match(namedMonth);
  if (month) return Date.UTC(Number(month[2]), monthIndexes.get(month[1].toLowerCase()), 1);

  const season = text.match(/\b(early summer|late summer|spring|summer|fall|autumn|winter)\s+([1-9]\d{3})\b/i);
  if (season) return Date.UTC(Number(season[2]), seasonStarts[season[1].toLowerCase()], 1);
  return undefined;
}

// Litter dates are calendar labels. Use UTC sort keys so the build and the browser agree.
export function litterCalendarTime(value) {
  return parseCalendarDate(value) ?? Infinity;
}

export function upcomingBirthTime(litter) {
  for (const value of [litter.birthDate, litter.expectedTiming, litter.delivery]) {
    const date = parseCalendarDate(value);
    if (date !== undefined) return date;
  }
  return Number.POSITIVE_INFINITY;
}

export function compareUpcomingLitters(first, second) {
  const a = upcomingBirthTime(first);
  const b = upcomingBirthTime(second);
  // Equal/unknown dates retain the source's stable order. Go-home is not birth.
  return a === b ? 0 : a - b;
}
