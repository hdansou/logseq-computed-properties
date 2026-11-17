// The value types formulas work with. A date carries whether it has a time of day:
// a Logseq Date property has none, a DateTime property has one.

export type DateValue = { kind: "date"; ms: number; hasTime: boolean };
export type Value = number | string | boolean | DateValue | Value[] | null;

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

/** Ten decimals: enough for money and ratios, and it removes binary noise such as 0.30000000000000004. */
export function round(value: number, digits = 10): number {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function valuesEqual(a: Value, b: Value): boolean {
  if (a === null || b === null) return a === b;
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) <= 1e-9;
  if (isDate(a) && isDate(b)) return a.ms === b.ms;
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((item, i) => valuesEqual(item, b[i]));
  return a === b;
}

export function toText(value: Value): string {
  if (value === null) return "";
  if (Array.isArray(value)) return value.map(toText).join(", ");
  if (isDate(value)) return formatDate(value, value.hasTime ? "YYYY-MM-DD HH:mm" : "YYYY-MM-DD");
  return String(value);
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
  const parts: Record<string, string> = {
    YYYY: String(d.getFullYear()),
    YY: String(d.getFullYear()).slice(-2),
    MMMM: MONTHS[d.getMonth()],
    MMM: MONTHS[d.getMonth()].slice(0, 3),
    MM: pad(d.getMonth() + 1),
    M: String(d.getMonth() + 1),
    DD: pad(d.getDate()),
    D: String(d.getDate()),
    dddd: DAYS[d.getDay()],
    ddd: DAYS[d.getDay()].slice(0, 3),
    HH: pad(d.getHours()),
    H: String(d.getHours()),
    mm: pad(d.getMinutes()),
    ss: pad(d.getSeconds()),
  };
  return pattern.replace(/YYYY|YY|MMMM|MMM|MM|M|DD|D|dddd|ddd|HH|H|mm|ss/g, (token) => parts[token]);
}

export function parseDate(text: string): DateValue | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(text.trim());
  if (!match) return null;
  const [, y, m, d, h, min, s] = match;
  const date = new Date(
    Number(y),
    Number(m) - 1,
    Number(d),
    Number(h ?? 0),
    Number(min ?? 0),
    Number(s ?? 0),
  );
  return dateValue(date.getTime(), h !== undefined);
}

export function startOfDay(value: DateValue): DateValue {
  const d = new Date(value.ms);
  return dateValue(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(), false);
}

export function addDays(value: DateValue, days: number): DateValue {
  const d = new Date(value.ms);
  const whole = Math.trunc(days);
  const shifted = new Date(
    d.getFullYear(),
    d.getMonth(),
    d.getDate() + whole,
    d.getHours(),
    d.getMinutes(),
    d.getSeconds(),
  );
  return dateValue(shifted.getTime() + (days - whole) * 86400000, value.hasTime || days !== whole);
}

const dayNumber = (value: DateValue) => {
  const d = new Date(value.ms);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;
};

/** Days from b to a. Whole calendar days when neither has a time of day. */
export function daysBetween(a: DateValue, b: DateValue): number {
  if (!a.hasTime && !b.hasTime) return dayNumber(a) - dayNumber(b);
  return round((a.ms - b.ms) / 86400000);
}

export function relativeDate(value: DateValue, now: number): string {
  const days = dayNumber(value) - dayNumber(dateValue(now, true));
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days === -1) return "yesterday";
  const size = Math.abs(days);
  const amount =
    size < 31
      ? [size, "day"]
      : size < 365
        ? [Math.round(size / 30.44), "month"]
        : [Math.round(size / 365.25), "year"];
  const phrase = `${amount[0]} ${amount[1]}${amount[0] === 1 ? "" : "s"}`;
  return days > 0 ? `in ${phrase}` : `${phrase} ago`;
}
