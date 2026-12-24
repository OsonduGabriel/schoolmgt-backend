// Slows password guessing. Failed sign-ins are counted in memory for 15 minutes:
// per email from one address, and per email from anywhere (in case addresses are faked or rotated).
// Counts reset when the server restarts, which is enough for a single server.
const WINDOW_MS = 15 * 60 * 1000;
export const LIMITS = { fromOneAddress: 10, fromAnywhere: 30 };

const failures = new Map(); // key -> { count, until }

function current(key, now) {
  const entry = failures.get(key);
  if (entry && entry.until <= now) failures.delete(key);
  return failures.get(key);
}

export function loginLimiter(req, res, next) {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const keys = [[`${email}|${req.ip}`, LIMITS.fromOneAddress], [email, LIMITS.fromAnywhere]];
  const now = Date.now();

  if (keys.some(([key, limit]) => (current(key, now)?.count || 0) >= limit)) {
    return res.status(429).json({ success: false, message: "Too many failed sign-ins. Wait 15 minutes and try again." });
  }

  // Counted before the password is checked, so that many requests at once cannot slip through
  const counted = keys.map(([key]) => {
    const entry = current(key, now) || { count: 0, until: now + WINDOW_MS };
    entry.count += 1;
    failures.set(key, entry);
    return entry;
  });

  res.on("finish", () => {
    if (res.statusCode === 401) return; // a wrong password stays counted
    if (res.statusCode < 300) keys.forEach(([key]) => failures.delete(key));
    else counted.forEach((entry) => { entry.count -= 1; });
  });

  if (failures.size > 10000) for (const key of failures.keys()) current(key, now);
  next();
}
