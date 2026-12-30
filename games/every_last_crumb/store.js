// Saved progress for Every Last Crumb, shared by the front-page button and the game.
// Everything stays in this browser: { [day]: { path, secs, hints, won } }, with day 0 = 28 December 2026.
const KEY = 'every-last-crumb';

// Counts calendar days in the visitor's own time zone, so the level changes at their midnight.
export function today() {
  const now = new Date();
  const days = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(2026, 11, 28);
  return Math.max(0, Math.round(days / 864e5));
}

export function read() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return saved && typeof saved === 'object' ? saved : {};
  } catch { return {}; }
}

export function write(day, entry) {
  const saved = read();
  // Only today's trail and finished days are worth keeping.
  for (const key of Object.keys(saved)) if (!saved[key].won && Number(key) !== day) delete saved[key];
  saved[day] = entry;
  try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* private mode: play on without saving */ }
}

export function stats() {
  const saved = read();
  const days = Object.keys(saved).map(Number).filter(day => saved[day].won).sort((a, b) => a - b);
  let run = 0, best = 0, previous = null;
  for (const day of days) {
    run = previous !== null && day === previous + 1 ? run + 1 : 1;
    best = Math.max(best, run);
    previous = day;
  }
  return {
    days: new Set(days),
    solved: days.length,
    // A streak is still alive until today's level has been missed.
    streak: previous !== null && previous >= today() - 1 ? run : 0,
    best,
    average: days.length ? Math.round(days.reduce((sum, day) => sum + saved[day].secs, 0) / days.length) : 0,
    unaided: days.filter(day => !saved[day].hints).length,
  };
}
