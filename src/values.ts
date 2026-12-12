// The value types formulas work with. A date carries whether it has a time of day:
// a Logseq Date property has none, a DateTime property has one.

export type DateValue = { kind: "date"; ms: number; hasTime: boolean };
export type Value = number | string | boolean | DateValue | Value[] | null;

/** The longest text a formula may produce. Guards against formulas that grow text without end. */
export const MAX_TEXT = 100000;
export function sized<T extends Value>(value: T): T {
  if (typeof value === "string" && value.length > MAX_TEXT)
    throw new Error(`The formula gives text longer than ${MAX_TEXT} characters`);
  return value;
}

export const dateValue = (ms: number, hasTime: boolean): DateValue => ({ kind: "date", ms, hasTime });
export const isDate = (value: Value): value is DateValue =>
  typeof value === "object" && value !== null && !Array.isArray(value) && value.kind === "date";

export function typeName(value: Value): string {
  if (value === null) return "nothing";
  if (Array.isArray(value)) return "a list";
  if (isDate(value)) return "a date";
  return { number: "a number", string: "text", boolean: "true/false" }[
    typeof value as "number" | "string" | "boolean"
  ];
}

/** Fifteen significant digits: removes binary noise such as 0.30000000000000004 at any size of number. */
export function clean(value: number): number {
  return Number.isFinite(value) ? Number(value.toPrecision(15)) + 0 : value;
}

/** A number as plain decimal text, never in exponent form. */
export function plain(value: number): string {
  const text = String(value);
  if (!Number.isFinite(value) || !text.includes("e")) return text;
  return value.toLocaleString("en-US", { useGrouping: false, maximumSignificantDigits: 15 });
}

/** Rounds on the decimal digits a person sees, halves away from zero. Negative digits round to tens, hundreds. */
export function roundTo(value: number, digits: number): number {
  const size = plain(Math.abs(clean(value)));
  return Math.sign(value) * Number(`${Math.round(Number(`${size}e${digits}`))}e${-digits}`) + 0;
}

/** Numbers are equal when they agree to twelve significant digits. */
const sameNumber = (a: number, b: number) =>
  a === b || Math.abs(a - b) <= 1e-12 * Math.max(Math.abs(a), Math.abs(b));

export function valuesEqual(a: Value, b: Value): boolean {
  if (a === null || b === null) return a === b;
  if (typeof a === "number" && typeof b === "number") return sameNumber(a, b);
  if (isDate(a) && isDate(b)) return compareDates(a, b) === 0;
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((item, i) => valuesEqual(item, b[i] ?? null));
  return a === b;
}

export function toText(value: Value): string {
  if (value === null) return "";
  if (Array.isArray(value)) return value.map(toText).join(", ");
  if (isDate(value)) return formatDate(value, value.hasTime ? "YYYY-MM-DD HH:mm" : "YYYY-MM-DD");
  return typeof value === "number" ? plain(clean(value)) : String(value);
}

const MONTHS = [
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
  "December",
];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const pad = (n: number) => String(n).padStart(2, "0");

export function formatDate(value: DateValue, pattern: string): string {
  const d = new Date(value.ms);
  const month = MONTHS[d.getMonth()] ?? "";
  const weekday = DAYS[d.getDay()] ?? "";
  const parts: Record<string, string> = {
    YYYY: String(d.getFullYear()),
    YY: String(d.getFullYear()).slice(-2),
    MMMM: month,
    MMM: month.slice(0, 3),
    MM: pad(d.getMonth() + 1),
    M: String(d.getMonth() + 1),
    DD: pad(d.getDate()),
    D: String(d.getDate()),
    dddd: weekday,
    ddd: weekday.slice(0, 3),
    HH: pad(d.getHours()),
    H: String(d.getHours()),
    mm: pad(d.getMinutes()),
    ss: pad(d.getSeconds()),
  };
  // [text] is kept as written. A run of letters is replaced only when all of it is tokens, so "Due" stays.
  return pattern.replace(/\[([^\]]*)\]|[A-Za-z]+/g, (run, literal) => {
    if (literal !== undefined) return literal;
    const tokens = run.match(TOKENS) ?? [];
    return tokens.join("") === run ? tokens.map((token: string) => parts[token]).join("") : run;
  });
}
const TOKENS = /YYYY|YY|MMMM|MMM|MM|M|DD|D|dddd|ddd|HH|H|mm|ss/g;

export function parseDate(text: string): DateValue | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(text.trim());
  if (!match) return null;
  const [, y, m, d, h, min, s] = match;
  const wanted = [y, Number(m) - 1, d, h ?? 0, min ?? 0, s ?? 0].map(Number) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const date = new Date(2000, wanted[1], wanted[2], wanted[3], wanted[4], wanted[5]);
  date.setFullYear(wanted[0], wanted[1], wanted[2]); // the constructor reads years below 100 as 19xx
  const got = [
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    date.getHours(),
    date.getMinutes(),
    date.getSeconds(),
  ];
  // A date that does not exist (30 February) rolls over; refuse it instead. Without a time only the day
  // is checked: where the clock change removes midnight, the day starts at 01:00.
  if (got.slice(0, h === undefined ? 3 : 6).some((part, i) => part !== wanted[i])) return null;
  return dateValue(date.getTime(), h !== undefined);
}

export function startOfDay(value: DateValue): DateValue {
  const d = new Date(value.ms);
  return dateValue(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(), false);
}

export function addDays(value: DateValue, days: number): DateValue {
  const d = new Date(value.ms);
  const whole = Math.trunc(days);
  // A date without a time stays at the start of its day, even where the clock change removes midnight.
  const shifted = value.hasTime
    ? new Date(
        d.getFullYear(),
        d.getMonth(),
        d.getDate() + whole,
        d.getHours(),
        d.getMinutes(),
        d.getSeconds(),
      )
    : new Date(d.getFullYear(), d.getMonth(), d.getDate() + whole);
  return dateValue(shifted.getTime() + (days - whole) * 86400000, value.hasTime || days !== whole);
}

/** Moves a date by whole months. A day the new month lacks becomes its last day: 31 January + 1 is 28 February. */
export function addMonths(value: DateValue, months: number): DateValue {
  const d = new Date(value.ms);
  const first = new Date(d.getFullYear(), d.getMonth() + months, 1);
  const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const moved = new Date(
    first.getFullYear(),
    first.getMonth(),
    Math.min(d.getDate(), lastDay),
    ...(value.hasTime ? [d.getHours(), d.getMinutes(), d.getSeconds()] : []),
  );
  return dateValue(moved.getTime(), value.hasTime);
}

/** Completed months from one date to a later one; negative when the second date is earlier. */
export function monthsBetween(from: DateValue, to: DateValue): number {
  const [a, b] = [new Date(from.ms), new Date(to.ms)];
  const months = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
  const overshoot = Math.sign(compareDates(addMonths(from, months), to));
  return overshoot === Math.sign(months) ? months - overshoot : months;
}

/** ISO week number: weeks start on Monday and week 1 holds the first Thursday of the year. */
export function isoWeek(value: DateValue): number {
  const d = new Date(value.ms);
  const thursday = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const yearStart = Date.UTC(new Date(thursday).getUTCFullYear(), 0, 1);
  return Math.floor((thursday - yearStart) / 86400000 / 7) + 1;
}

const dayNumber = (value: DateValue) => {
  const d = new Date(value.ms);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;
};

/** Earlier first. Two dates without a time compare by calendar day. */
export function compareDates(a: DateValue, b: DateValue): number {
  return !a.hasTime && !b.hasTime ? dayNumber(a) - dayNumber(b) : a.ms - b.ms;
}

/** Days from b to a: whole calendar days unless both have a time of day, then elapsed time in days. */
export function daysBetween(a: DateValue, b: DateValue): number {
  if (!a.hasTime || !b.hasTime) return dayNumber(a) - dayNumber(b);
  return (a.ms - b.ms) / 86400000;
}

export function relativeDate(value: DateValue, now: number): string {
  const days = dayNumber(value) - dayNumber(dateValue(now, true));
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days === -1) return "yesterday";
  const size = Math.abs(days);
  const months = Math.round(size / 30.44);
  const amount =
    size < 31
      ? [size, "day"]
      : months < 12
        ? [months, "month"]
        : [Math.max(1, Math.round(size / 365.25)), "year"];
  const phrase = `${amount[0]} ${amount[1]}${amount[0] === 1 ? "" : "s"}`;
  return days > 0 ? `in ${phrase}` : `${phrase} ago`;
}
