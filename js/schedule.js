// Timezone-safe date and recurring schedule helpers.

export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

export const DAY_NAMES_SHORT = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
export const DAY_NAMES_TITLE = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const NTH_LABELS = ["1st", "2nd", "3rd", "4th", "Last"];

export function startOfLocalDay(date = new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function toLocalDateKey(date = new Date()) {
  const d = new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parseLocalDateKey(key) {
  if (!key || typeof key !== "string") return startOfLocalDay();
  const parts = key.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return startOfLocalDay(key);
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

export function addDays(date, n) {
  const d = startOfLocalDay(date);
  d.setDate(d.getDate() + n);
  return d;
}

export function isSameLocalDay(a, b) {
  return toLocalDateKey(a) === toLocalDateKey(b);
}

export function formatTime12h(timeStr) {
  if (!timeStr) return "";
  const parts = String(timeStr).split(":");
  if (parts.length < 2) return String(timeStr);
  const h = parseInt(parts[0], 10);
  const m = parts[1].padStart(2, "0");
  if (Number.isNaN(h)) return String(timeStr);
  const ampm = h >= 12 ? "PM" : "AM";
  const hr = h % 12 || 12;
  return `${hr}:${m} ${ampm}`;
}

export function formatSchedule(rawSched) {
  if (!rawSched || rawSched === "none") return "";
  const sched = String(rawSched);

  if (!Number.isNaN(Number(sched)) && !sched.includes(":")) {
    return `Every ${sched} day${Number(sched) === 1 ? "" : "s"}`;
  }
  if (sched.startsWith("interval:")) {
    const n = parseInt(sched.split(":")[1], 10) || 1;
    return `Every ${n} day${n === 1 ? "" : "s"}`;
  }
  if (sched.startsWith("weekly:")) {
    const days = sched.split(":")[1]
      .split(",")
      .map((d) => DAY_NAMES_TITLE[parseInt(d, 10)])
      .filter(Boolean);
    return days.length ? `Weekly on ${days.join(", ")}` : "";
  }
  if (sched.startsWith("monthly:")) {
    const parts = sched.split(":");
    const nth = NTH_LABELS[parseInt(parts[1], 10) - 1] || "1st";
    const day = DAY_NAMES_TITLE[parseInt(parts[2], 10)] || "Sun";
    return `Monthly on ${nth} ${day}`;
  }
  return sched;
}

function getMonthlyDayNumber(month, year, targetNth, targetWeekday) {
  const matched = [];
  const d = new Date(year, month, 1);
  while (d.getMonth() === month) {
    if (d.getDay() === targetWeekday) matched.push(d.getDate());
    d.setDate(d.getDate() + 1);
  }
  if (targetNth >= 1 && targetNth <= 4) return matched[targetNth - 1] || matched[matched.length - 1];
  return matched[matched.length - 1];
}

export function isTaskDue(rawSched, lastCompletedIso, dateToCheck) {
  if (!rawSched || rawSched === "none") return false;
  const sched = String(rawSched);
  const targetDate = startOfLocalDay(dateToCheck);
  const targetTime = targetDate.getTime();

  let lastTime = 0;
  if (lastCompletedIso) {
    const last = startOfLocalDay(lastCompletedIso);
    lastTime = last.getTime();
    if (lastTime === targetTime) return false;
  }

  // Interval schedule: every N days
  if ((!Number.isNaN(Number(sched)) && !sched.includes(":")) || sched.startsWith("interval:")) {
    const days = sched.startsWith("interval:")
      ? parseInt(sched.split(":")[1], 10)
      : parseInt(sched, 10);
    if (!days || days < 1) return false;
    if (lastTime === 0) {
      return targetTime <= startOfLocalDay().getTime();
    }
    const diffDays = Math.floor((targetTime - lastTime) / (1000 * 60 * 60 * 24));
    return diffDays >= days;
  }

  // Weekly schedule: specific days of week
  if (sched.startsWith("weekly:")) {
    const targetDays = sched.split(":")[1].split(",").map(Number).filter((n) => !Number.isNaN(n));
    if (!targetDays.length) return false;
    if (targetDays.includes(targetDate.getDay())) return true;
    if (lastTime === 0) return false;

    const mostRecent = addDays(targetDate, -1);
    for (let guard = 0; guard < 7 && !targetDays.includes(mostRecent.getDay()); guard++) {
      mostRecent.setDate(mostRecent.getDate() - 1);
    }
    return lastTime < mostRecent.getTime();
  }

  // Monthly schedule: Nth weekday of month
  if (sched.startsWith("monthly:")) {
    const parts = sched.split(":");
    const nth = parseInt(parts[1], 10);
    const weekday = parseInt(parts[2], 10);
    const m = targetDate.getMonth();
    const y = targetDate.getFullYear();

    const dueDayThisMonth = getMonthlyDayNumber(m, y, nth, weekday);
    const dueThisMonthTime = new Date(y, m, dueDayThisMonth).getTime();

    if (targetDate.getDate() === dueDayThisMonth) return true;
    if (lastTime === 0) return false;

    let mostRecentTime;
    if (targetTime > dueThisMonthTime) {
      mostRecentTime = dueThisMonthTime;
    } else {
      let pm = m - 1;
      let py = y;
      if (pm < 0) {
        pm = 11;
        py -= 1;
      }
      mostRecentTime = new Date(py, pm, getMonthlyDayNumber(pm, py, nth, weekday)).getTime();
    }
    return lastTime < mostRecentTime;
  }

  return false;
}

export function parseIngredientName(text) {
  const BLOCKLIST = [
    "water", "ice", "tap water", "boiling water",
    "salt", "pepper", "black pepper", "kosher salt", "sea salt"
  ];
  let clean = String(text || "").toLowerCase().replace(/^[-*•]\s*/, "").trim();
  clean = clean.replace(/\(.*?\)/g, "");
  clean = clean.replace(/^[\d/.\-\s]+/, "");
  const units = [
    "cup", "cups", "tbsp", "tsp", "oz", "lb", "lbs", "g", "kg", "ml", "l",
    "pinch", "dash", "slice", "clove", "can", "bottle", "pkg", "bunch",
    "stick", "large", "medium", "small", "handful", "of"
  ];
  const unitRegex = new RegExp(`\\b(${units.join("|")})s?\\b`, "gi");
  clean = clean.replace(unitRegex, "");
  clean = clean.split(",")[0].trim().replace(/\s+/g, " ").trim();
  if (!clean || BLOCKLIST.includes(clean)) return null;
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

