/**
 * Reads OpenStreetMap's opening_hours text and tells you if a place is open at a given time.
 *
 * Handles the common forms, for example:
 *   "24/7"
 *   "Mo-Fr 08:00-17:00; Sa 09:00-14:00"
 *   "Mo-Th,Su 11:00-22:00; Fr,Sa 11:00-23:00"
 *   "Tu-Su 11:30-14:30,17:00-21:30; Mo off"
 *   "18:00-02:00"            (no days = every day; past midnight is fine)
 * Anything fancier (holidays, months, sunrise...) returns null, meaning "we don't know",
 * and the app keeps the place rather than guessing it's closed.
 */

const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']; // index = Date.getDay()

type Interval = { start: number; end: number }; // minutes after midnight; end may pass 1440
type Week = Interval[][];                       // week[day] = that day's open intervals

export type OpenStatus =
  | { open: true; closesAt?: number }   // minutes after midnight (may be > 1440 if past midnight)
  | { open: false; opensAt?: number };  // later today, if it opens again today

function parseDays(text: string): number[] | null {
  const days = new Set<number>();
  for (const part of text.split(',')) {
    const [a, b] = part.split('-');
    const from = DAYS.indexOf(a);
    const to = b === undefined ? from : DAYS.indexOf(b);
    if (from < 0 || to < 0) return null;
    for (let d = from; ; d = (d + 1) % 7) {
      days.add(d);
      if (d === to) break;
    }
  }
  return [...days];
}

function parseTimes(text: string): Interval[] | null {
  const intervals: Interval[] = [];
  for (const part of text.split(',')) {
    const m = part.match(/^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/) ?? part.match(/^(\d{1,2}):(\d{2})(\+)$/);
    if (!m) return null;
    const start = Number(m[1]) * 60 + Number(m[2]);
    let end = m[3] === '+' ? 24 * 60 : Number(m[3]) * 60 + Number(m[4]);
    if (end <= start) end += 24 * 60; // e.g. 18:00-02:00 runs into the next day
    intervals.push({ start, end });
  }
  return intervals;
}

/** Turns the text into a weekly schedule, or null if it uses a format we don't handle. */
export function parseOpeningHours(raw: string): Week | null {
  const text = raw.trim();
  if (text === '24/7') return Array.from({ length: 7 }, () => [{ start: 0, end: 24 * 60 }]);

  const week: Week = Array.from({ length: 7 }, () => []);
  // Some mappers separate rules with ", " instead of ";" ("Mo-Th 11:30-22:00, Fr,Sa 11:30-23:00").
  // A comma followed by a space and a day name starts a new rule.
  const normalized = text.replace(/,\s+(?=(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b)/g, '; ');
  for (const rule of normalized.split(';').map(r => r.trim()).filter(Boolean)) {
    if (rule.startsWith('PH')) continue; // public holidays: ignore
    // "Mo-Fr 08:00-17:00" -> days part + times part. Either part may be missing.
    const m = rule.match(/^((?:(?:Mo|Tu|We|Th|Fr|Sa|Su)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?,?)+)?\s*(.*)$/);
    if (!m) return null;
    const days = m[1] ? parseDays(m[1].replace(/,$/, '')) : [0, 1, 2, 3, 4, 5, 6];
    const rest = m[2].replace(/\s+/g, '');
    if (!days) return null;
    if (rest === 'off' || rest === 'closed') {
      days.forEach(d => { week[d] = []; });
      continue;
    }
    const times = parseTimes(rest);
    if (!times) return null;
    days.forEach(d => { week[d] = times; }); // a later rule replaces an earlier one for its days
  }
  return week;
}

/** Is the place open at this moment? null = unknown (no hours, or a format we don't read). */
export function openStatus(raw: string | undefined, at: Date = new Date()): OpenStatus | null {
  if (!raw) return null;
  if (raw.trim() === '24/7') return { open: true };
  const week = parseOpeningHours(raw);
  if (!week) return null;

  const day = at.getDay();
  const now = at.getHours() * 60 + at.getMinutes();

  // Still open from yesterday's late shift (e.g. yesterday 18:00-02:00, now 01:00)?
  for (const iv of week[(day + 6) % 7]) {
    if (iv.end > 1440 && now < iv.end - 1440) return { open: true, closesAt: iv.end - 1440 };
  }
  for (const iv of week[day]) {
    if (now >= iv.start && now < iv.end) return { open: true, closesAt: iv.end };
  }
  const later = week[day].filter(iv => iv.start > now).sort((a, b) => a.start - b.start)[0];
  return { open: false, opensAt: later?.start };
}

/** 1290 -> "9:30 PM", 1260 -> "9 PM", 1500 -> "1 AM" */
export function clockTime(minutes: number): string {
  const m = ((minutes % 1440) + 1440) % 1440;
  const h24 = Math.floor(m / 60), min = m % 60;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const ampm = h24 < 12 ? 'AM' : 'PM';
  if (m === 0) return 'midnight';
  return min === 0 ? `${h12} ${ampm}` : `${h12}:${String(min).padStart(2, '0')} ${ampm}`;
}

/** Short label for the UI, like "Open until 9 PM", "Closed, opens 5 PM", or "Hours unknown". */
export function statusLabel(status: OpenStatus | null): string {
  if (!status) return 'Hours unknown';
  if (status.open) {
    if (status.closesAt === undefined || status.closesAt >= 1440 * 2) return 'Open now';
    return status.closesAt === 24 * 60 ? 'Open until midnight' : `Open until ${clockTime(status.closesAt)}`;
  }
  return status.opensAt !== undefined ? `Closed, opens ${clockTime(status.opensAt)}` : 'Closed now';
}

/** "open", "closed" or "unknown", used as a CSS class to color the hours text. */
export function hoursClass(raw: string | undefined): 'open' | 'closed' | 'unknown' {
  const status = openStatus(raw);
  return status === null ? 'unknown' : status.open ? 'open' : 'closed';
}
