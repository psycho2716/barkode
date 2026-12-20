/**
 * Pull the holder's name and birth date out of the text ML Kit reads off a Philippine ID photo.
 * Best effort: when either is missing the app asks for a retake, and after two tries the ID goes to
 * the staff review list, so a miss here never blocks a passenger.
 */

const MONTHS: Record<string, number> = {
  JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, SEPT: 9, OCT: 10, NOV: 11, DEC: 12,
  JANUARY: 1, FEBRUARY: 2, MARCH: 3, APRIL: 4, JUNE: 6, JULY: 7, AUGUST: 8, SEPTEMBER: 9, OCTOBER: 10,
  NOVEMBER: 11, DECEMBER: 12,
};

const LABEL = /\b(NAME|NAMES|SURNAME|APELYIDO|PANGALAN|GITNANG|BIRTH|KAPANGANAKAN|DATE|SEX|KASARIAN|ADDRESS|TIRAHAN|NATIONALITY|NO\.?|NUMBER|EXPIR|ISSUE|BLOOD|HEIGHT|WEIGHT|CIVIL|SIGNATURE|REPUBLIC|PILIPINAS|PHILIPPINES|LICENSE|PASSPORT|CARD|IDENTIFICATION|AGENCY|DEPARTMENT|OFFICE)\b/;
const NAME_VALUE = /^[A-ZÑ][A-ZÑ .,'-]{1,79}$/;

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function validDate(y: number, m: number, d: number): string | null {
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** Every date found in a line, as YYYY-MM-DD. */
export function findDates(line: string): string[] {
  const s = line.toUpperCase();
  const out: string[] = [];
  const push = (v: string | null) => {
    if (v) out.push(v);
  };
  for (const m of s.matchAll(/\b(\d{4})[-/. ](\d{1,2})[-/. ](\d{1,2})\b/g)) push(validDate(+m[1]!, +m[2]!, +m[3]!));
  for (const m of s.matchAll(/\b(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4})\b/g)) {
    const a = +m[1]!;
    const b = +m[2]!;
    // Philippine IDs write MM/DD/YYYY; a first part over 12 must be the day.
    push(a > 12 ? validDate(+m[3]!, b, a) : validDate(+m[3]!, a, b));
  }
  for (const m of s.matchAll(/\b([A-Z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})\b/g)) {
    const mon = MONTHS[m[1]!];
    if (mon) push(validDate(+m[3]!, mon, +m[2]!));
  }
  for (const m of s.matchAll(/\b(\d{1,2})\s+([A-Z]{3,9})\.?,?\s+(\d{4})\b/g)) {
    const mon = MONTHS[m[2]!];
    if (mon) push(validDate(+m[3]!, mon, +m[1]!));
  }
  return out;
}

function cleanLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.normalize("NFC").toUpperCase().replace(/\s+/g, " ").trim())
    .filter((l) => l.length > 0);
}

function valueAfter(lines: string[], index: number): string | null {
  for (let i = index + 1; i < Math.min(lines.length, index + 3); i++) {
    const l = lines[i]!;
    if (LABEL.test(l)) continue;
    if (NAME_VALUE.test(l)) return l.replace(/\s*,\s*/g, ", ").trim();
  }
  return null;
}

/** The birth date: next to a birth-date label if there is one, else the earliest plausible date. */
export function findBirthDate(text: string, today = new Date()): string | null {
  const lines = cleanLines(text);
  const thisYear = today.getUTCFullYear();
  for (let i = 0; i < lines.length; i++) {
    if (/BIRTH|KAPANGANAKAN|\bDOB\b|\bB-?DAY\b/.test(lines[i]!)) {
      const here = findDates(lines[i]!).concat(lines[i + 1] ? findDates(lines[i + 1]!) : []);
      if (here.length > 0) return here[0]!;
    }
  }
  const all = lines.flatMap(findDates).filter((d) => +d.slice(0, 4) <= thisYear && +d.slice(0, 4) >= thisYear - 120);
  all.sort();
  return all[0] ?? null;
}

/** The holder's name, as printed (e.g. "DELA CRUZ, JUAN PEREZ" or "JUAN PEREZ DELA CRUZ"). */
export function findName(text: string): string | null {
  const lines = cleanLines(text);
  // Driver's license style: one label for the whole name, value on the next line.
  for (let i = 0; i < lines.length; i++) {
    if (/LAST\s*NAME.*FIRST\s*NAME/.test(lines[i]!)) {
      const v = valueAfter(lines, i);
      if (v) return v;
    }
  }
  // PhilSys / passport style: separate labels for last, given and middle names.
  const find = (re: RegExp) => {
    const i = lines.findIndex((l) => re.test(l));
    return i >= 0 ? valueAfter(lines, i) : null;
  };
  const last = find(/(LAST\s*NAME|SURNAME|^APELYIDO|\/\s*APELYIDO|APELYIDO\s*\/)/);
  const given = find(/(GIVEN\s*NAMES?|FIRST\s*NAME|MGA\s*PANGALAN)/);
  const middle = find(/(MIDDLE\s*NAME|GITNANG\s*APELYIDO)/);
  if (last && given) return [given, middle, last].filter(Boolean).join(" ");
  // Any other "NAME" label.
  for (let i = 0; i < lines.length; i++) {
    if (/\bNAME\b/.test(lines[i]!)) {
      const v = valueAfter(lines, i);
      if (v) return v;
    }
  }
  return null;
}

export interface IdTextReading {
  name: string | null;
  birthDate: string | null;
}

export function readIdText(text: string, today = new Date()): IdTextReading {
  return { name: findName(text), birthDate: findBirthDate(text, today) };
}
