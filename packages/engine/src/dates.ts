/**
 * Pure date helpers on YYYY-MM-DD strings, computed in UTC so the host time
 * zone never matters. Dates already are in the ad account time zone.
 */
const DAY_MS = 86_400_000;

export function parseDate(date: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`Ungültiges Datum "${date}", erwartet YYYY-MM-DD.`);
  const ms = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(ms) || formatDate(ms) !== date) throw new Error(`Ungültiges Datum "${date}".`);
  return ms;
}

export function formatDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return formatDate(parseDate(date) + days * DAY_MS);
}

/** Whole days from `from` to `to` (to - from). */
export function diffDays(from: string, to: string): number {
  return Math.round((parseDate(to) - parseDate(from)) / DAY_MS);
}

export interface IsoWeek {
  year: number;
  week: number;
  /** Canonical label, e.g. "2026-W50". */
  label: string;
  /** Monday. */
  start: string;
  /** Sunday. */
  end: string;
}

function mondayOfWeek1(year: number): number {
  const jan4 = Date.UTC(year, 0, 4);
  const weekday = (new Date(jan4).getUTCDay() + 6) % 7; // Monday = 0
  return jan4 - weekday * DAY_MS;
}

function makeWeek(year: number, week: number): IsoWeek {
  const start = mondayOfWeek1(year) + (week - 1) * 7 * DAY_MS;
  return {
    year,
    week,
    label: `${year}-W${String(week).padStart(2, '0')}`,
    start: formatDate(start),
    end: formatDate(start + 6 * DAY_MS),
  };
}

export function isoWeekOf(date: string): IsoWeek {
  const ms = parseDate(date);
  const weekday = (new Date(ms).getUTCDay() + 6) % 7;
  const thursday = ms + (3 - weekday) * DAY_MS;
  const year = new Date(thursday).getUTCFullYear();
  const week = 1 + Math.floor((thursday - mondayOfWeek1(year)) / (7 * DAY_MS));
  return makeWeek(year, week);
}

export function weeksInIsoYear(year: number): number {
  return isoWeekOf(`${year}-12-28`).week;
}

/** Accepts "2026-W50", "2026-50" and "2026W50". */
export function parseIsoWeek(input: string): IsoWeek {
  const match = input.trim().match(/^(\d{4})-?W?(\d{1,2})$/i);
  if (!match) throw new Error(`Ungültige Kalenderwoche "${input}", erwartet z. B. 2026-50 oder 2026-W50.`);
  const year = Number(match[1]);
  const week = Number(match[2]);
  if (week < 1 || week > weeksInIsoYear(year)) {
    throw new Error(`Kalenderwoche ${week} gibt es ${year} nicht (1 bis ${weeksInIsoYear(year)}).`);
  }
  return makeWeek(year, week);
}
