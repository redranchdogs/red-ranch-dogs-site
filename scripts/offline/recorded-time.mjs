const central = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Chicago", dateStyle: "short", timeStyle: "medium", hourCycle: "h23"
});
const clock = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.(\d{1,3}))?)?$/;

export function calendarDate(value) {
  if (typeof value !== "string" || !/^20\d\d-\d\d-\d\d$/.test(value)) return false;
  const day = Date.parse(value);
  return Number.isFinite(day) && new Date(day).toISOString().slice(0, 10) === value;
}

function precision(time) {
  const match = typeof time === "string" && time.match(clock);
  if (!match) throw Error();
  return !match[3] ? 60000 : 1000 / 10 ** (match[4]?.length || 0);
}

// An explicit offset identifies one instant, including during the fall fold.
export function recordedInstant(value) {
  const parts = typeof value === "string" &&
    value.match(/^(\d{4}-\d\d-\d\d)[T ]([\d:.]+)(Z|[+-](?:0\d|1[0-3]):[0-5]\d|[+-]14:00)$/);
  if (!parts || !calendarDate(parts[1]) || parts[3] === "-00:00") throw Error();
  const span = precision(parts[2]);
  const start = Date.parse(parts[1] + "T" + parts[2] + parts[3]);
  if (!Number.isFinite(start)) throw Error();
  return { start, end: start + span, date: central.format(start).slice(0, 10) };
}

// Keep the full precision interval. A birth recorded at 09:01 cannot be
// placed before or after another at 09:01:35 without more evidence.
export function centralTime(date, time, instant) {
  if (!calendarDate(date)) throw Error();
  const span = precision(time);
  const wall = Date.parse(date + "T" + time + "Z");
  const label = new Date(wall).toISOString().slice(0, 19).replace("T", " ");
  const starts = [5, 6].map(offset => wall + offset * 3600000)
    .filter(start => central.format(start) === label)
    .filter(start => !instant || (instant.start < start + span && start < instant.end));
  if (starts.length !== 1) throw Error();
  return { start: starts[0], end: starts[0] + span, date };
}
