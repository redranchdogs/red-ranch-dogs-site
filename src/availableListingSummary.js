const monthNames = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December"
];

function datePoint(month, day, year) {
  const index = monthNames.findIndex((name) => name.toLowerCase() === String(month).toLowerCase());
  if (index < 0) return null;
  const time = Date.UTC(year, index, day);
  if (Number.isNaN(time)) return null;
  return { time, label: `${monthNames[index]} ${day}, ${year}` };
}

export function goHomeDates(value = "") {
  const found = [];
  const pattern = /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})(?:\s*-\s*(\d{1,2}))?,\s*(\d{4})/gi;
  for (const match of String(value || "").matchAll(pattern)) {
    const start = datePoint(match[1], Number(match[2]), Number(match[4]));
    const end = match[3] ? datePoint(match[1], Number(match[3]), Number(match[4])) : start;
    if (start) found.push(start);
    if (end && end.time !== start?.time) found.push(end);
  }
  return found;
}

function litterGoHome(puppy, littersBySlug) {
  const litter = littersBySlug?.get?.(puppy?.litterSlug);
  return litter?.goHomeDate || litter?.goHome || puppy?.goHomeDate || puppy?.goHome || "";
}

export function availableListingSummary(puppies = [], littersBySlug = new Map()) {
  const listed = Array.isArray(puppies) ? puppies.filter(Boolean) : [];
  if (!listed.length) return "";

  const litterCount = new Set(listed.map((puppy) => puppy.litterSlug).filter(Boolean)).size || 1;
  const puppyWord = listed.length === 1 ? "puppy is" : "puppies are";
  const litterWord = litterCount === 1 ? "litter" : "litters";
  const dates = listed.flatMap((puppy) => goHomeDates(litterGoHome(puppy, littersBySlug)));
  let summary = `${listed.length} ${puppyWord} listed in ${litterCount} ${litterWord}.`;

  if (dates.length) {
    const earliest = dates.reduce((left, right) => (left.time <= right.time ? left : right));
    const latest = dates.reduce((left, right) => (left.time >= right.time ? left : right));
    summary += earliest.time === latest.time
      ? ` Go-home date: ${earliest.label}.`
      : ` Go-home dates run from ${earliest.label} to ${latest.label}.`;
  }

  return summary;
}
