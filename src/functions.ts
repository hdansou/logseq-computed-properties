import {
  addMonths,
  clean,
  compareDates,
  type DateValue,
  dateValue,
  formatDate,
  isDate,
  isoWeek,
  monthsBetween,
  parseDate,
  relativeDate,
  roundTo,
  startOfDay,
  toText,
  typeName,
  type Value,
  valuesEqual,
} from "./values";

/** `name` is the title of the node the formula is computed for. */
export type Context = { now: number; name?: string | null | undefined };

/** A strict function gets evaluated arguments and is skipped (result: nothing) when any argument is missing. */
type Strict = {
  min: number;
  max: number;
  run(args: Exclude<Value, null>[], ctx: Context, name: string): Value;
};
/** A lazy function decides which arguments to evaluate: if, default, empty, filter, map. */
export type Lazy = { min: number; max: number; lazy: true };
export type FunctionSpec = Strict | Lazy;

/** An argument as a function receives it. The parser checks the count, so only an optional one is undefined. */
type Arg = Value | undefined;
function expect<T extends Value>(check: (v: Value) => v is T, wanted: string) {
  return (arg: Arg, fn: string): T => {
    const value = arg ?? null;
    if (!check(value)) throw new Error(`${fn} expects ${wanted}, got ${typeName(value)}`);
    return value;
  };
}
const isNumber = expect((v): v is number => typeof v === "number", "a number");
/** Functions see numbers without binary noise, so floor((0.1 + 0.7) * 10) is 8. */
const num = (value: Arg, fn: string) => clean(isNumber(value, fn));
const digitCount = (value: Arg, fn: string, min: number) => {
  const digits = num(value, fn);
  if (!Number.isInteger(digits) || digits < min || digits > 15)
    throw new Error(`${fn} digits must be a whole number from ${min} to 15`);
  return digits;
};
const whole = (value: Arg, fn: string, what: string) => {
  const n = num(value, fn);
  if (!Number.isInteger(n)) throw new Error(`${fn} ${what} must be a whole number`);
  return n;
};
/** A power or root without a real, finite answer is an error, not a stored NaN. */
const finite = (result: number, fn: string, args: Arg[]) => {
  if (!Number.isFinite(result))
    throw new Error(`${fn} has no result for ${args.map((arg) => toText(arg ?? null)).join(" and ")}`);
  return result;
};
const SEGMENTER = new Intl.Segmenter();
/** Visible characters: an emoji with a skin tone is one. */
const characters = (value: string) => [...SEGMENTER.segment(value)].map((part) => part.segment);
const text = expect((v): v is string => typeof v === "string", "text");
const date = expect(isDate, "a date");
const list = expect((v): v is Value[] => Array.isArray(v), "a list");
const numbers = (value: Arg, fn: string) =>
  list(value, fn)
    .filter((v) => v !== null)
    .map((v) => num(v, fn));

/** Throws unless both values are numbers, both dates, both text, or both true/false. */
export function sameKind(a: Value, b: Value): void {
  if (typeName(a) !== typeName(b)) throw new Error(`Cannot compare ${typeName(a)} with ${typeName(b)}`);
}

/** Order of two values of one kind. Text is ordered as a person would: case and accents close together, "item 9" before "item 10". */
export function compare(a: Value, b: Value): number {
  sameKind(a, b);
  if (typeof a === "number" && typeof b === "number") return valuesEqual(a, b) ? 0 : a - b;
  if (isDate(a) && isDate(b)) return compareDates(a, b);
  if (typeof a === "string" && typeof b === "string") return a.localeCompare(b, "en", { numeric: true });
  throw new Error(`Cannot put ${typeName(a)} in order`);
}

const fn = (min: number, max: number, run: Strict["run"]): Strict => ({ min, max, run });
/** A function over several numbers, written as f(a, b, …) or f(list). No numbers gives `none`. */
const over = (combine: (values: number[]) => number, none: number | null = null) =>
  fn(1, Number.POSITIVE_INFINITY, (args, _ctx, name) => {
    const values =
      args.length === 1 && Array.isArray(args[0]) ? numbers(args[0], name) : args.map((v) => num(v, name));
    return values.length === 0 ? none : combine(values);
  });
const total = (values: number[]) => values.reduce((sum, v) => sum + v, 0);
const datePart = (part: (d: Date) => number) =>
  fn(1, 1, ([d], _ctx, name) => part(new Date(date(d, name).ms)));

export const FUNCTIONS: Record<string, FunctionSpec> = {
  // global
  if: { min: 3, max: 3, lazy: true },
  ifs: { min: 3, max: Number.POSITIVE_INFINITY, lazy: true },
  default: { min: 2, max: 2, lazy: true },
  empty: { min: 1, max: 1, lazy: true },
  now: fn(0, 0, (_args, ctx) => dateValue(ctx.now, true)),
  today: fn(0, 0, (_args, ctx) => startOfDay(dateValue(ctx.now, true))),
  name: fn(0, 0, (_args, ctx) => ctx.name ?? null),
  max: over((values) => Math.max(...values)),
  min: over((values) => Math.min(...values)),

  // number
  round: fn(1, 2, ([value, digits], _ctx, name) =>
    roundTo(num(value, name), digits === undefined ? 0 : digitCount(digits, name, -15)),
  ),
  ceil: fn(1, 1, ([value], _ctx, name) => Math.ceil(num(value, name))),
  floor: fn(1, 1, ([value], _ctx, name) => Math.floor(num(value, name))),
  abs: fn(1, 1, ([value], _ctx, name) => Math.abs(num(value, name))),
  tofixed: fn(2, 2, ([value, digits], _ctx, name) =>
    roundTo(num(value, name), digitCount(digits, name, 0)).toFixed(digitCount(digits, name, 0)),
  ),
  pow: fn(2, 2, ([base, exponent], _ctx, name) =>
    finite(num(base, name) ** num(exponent, name), name, [base, exponent]),
  ),
  sqrt: fn(1, 1, ([value], _ctx, name) => finite(Math.sqrt(num(value, name)), name, [value])),
  number: fn(1, 1, ([value], _ctx, name) => {
    if (typeof value === "number") return value;
    const source = text(value, name).trim();
    if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(source))
      throw new Error(`${name} expects text like 12.5, got "${source.slice(0, 40)}"`);
    return Number(source);
  }),

  // text
  contains: fn(2, 2, ([haystack, needle], _ctx, name) =>
    Array.isArray(haystack)
      ? haystack.some((item) => valuesEqual(item, needle ?? null))
      : text(haystack, name).includes(toText(needle ?? null)),
  ),
  replace: fn(3, 3, ([value, from, to], _ctx, name) =>
    from === "" ? text(value, name) : text(value, name).split(text(from, name)).join(text(to, name)),
  ),
  split: fn(2, 2, ([value, separator], _ctx, name) =>
    separator === "" ? characters(text(value, name)) : text(value, name).split(text(separator, name)),
  ),
  slice: fn(2, 3, ([value, start, end], _ctx, name) => {
    const range = [
      whole(start, name, "position"),
      end === undefined ? undefined : whole(end, name, "position"),
    ];
    if (Array.isArray(value)) return value.slice(...range);
    if (typeof value !== "string")
      throw new Error(`${name} expects text or a list, got ${typeName(value ?? null)}`);
    return characters(value)
      .slice(...range)
      .join("");
  }),
  startswith: fn(2, 2, ([value, part], _ctx, name) => text(value, name).startsWith(text(part, name))),
  endswith: fn(2, 2, ([value, part], _ctx, name) => text(value, name).endsWith(text(part, name))),
  lower: fn(1, 1, ([value], _ctx, name) => text(value, name).toLowerCase()),
  upper: fn(1, 1, ([value], _ctx, name) => text(value, name).toUpperCase()),
  title: fn(1, 1, ([value], _ctx, name) =>
    text(value, name).replace(/(^|\s)\S/g, (first) => first.toUpperCase()),
  ),
  encode: fn(1, 1, ([value], _ctx, name) => encodeURIComponent(text(value, name))),
  trim: fn(1, 1, ([value], _ctx, name) => text(value, name).trim()),
  length: fn(1, 1, ([value], _ctx, name) =>
    Array.isArray(value) ? value.length : characters(text(value, name)).length,
  ),

  // date
  date: fn(1, 1, ([value], _ctx, name): DateValue => {
    if (value !== undefined && isDate(value)) return startOfDay(value);
    const parsed = parseDate(text(value, name));
    if (!parsed)
      throw new Error(
        `date expects YYYY-MM-DD or YYYY-MM-DD HH:mm, got "${toText(value ?? null).slice(0, 40)}"`,
      );
    return parsed;
  }),
  time: fn(1, 1, ([value], _ctx, name) => formatDate(date(value, name), "HH:mm")),
  format: fn(2, 2, ([value, pattern], _ctx, name) => formatDate(date(value, name), text(pattern, name))),
  relative: fn(1, 1, ([value], ctx, name) => relativeDate(date(value, name), ctx.now)),
  year: datePart((d) => d.getFullYear()),
  month: datePart((d) => d.getMonth() + 1),
  day: datePart((d) => d.getDate()),
  hour: datePart((d) => d.getHours()),
  minute: datePart((d) => d.getMinutes()),
  weekday: datePart((d) => ((d.getDay() + 6) % 7) + 1),
  week: fn(1, 1, ([value], _ctx, name) => isoWeek(date(value, name))),
  addmonths: fn(2, 2, ([value, months], _ctx, name) =>
    addMonths(date(value, name), whole(months, name, "months")),
  ),
  monthsbetween: fn(2, 2, ([from, to], _ctx, name) => monthsBetween(date(from, name), date(to, name))),
  yearsbetween: fn(2, 2, ([from, to], _ctx, name) =>
    Math.trunc(monthsBetween(date(from, name), date(to, name)) / 12),
  ),

  // list
  filter: { min: 2, max: 2, lazy: true },
  map: { min: 2, max: 2, lazy: true },
  sort: fn(1, 1, ([value], _ctx, name) => [...list(value, name)].sort(compare)),
  reverse: fn(1, 1, ([value], _ctx, name) => [...list(value, name)].reverse()),
  unique: fn(1, 1, ([value], _ctx, name) =>
    list(value, name).filter((item, i, all) => all.findIndex((other) => valuesEqual(other, item)) === i),
  ),
  join: fn(2, 2, ([value, separator], _ctx, name) =>
    list(value, name).map(toText).join(text(separator, name)),
  ),
  first: fn(1, 1, ([value], _ctx, name) => list(value, name)[0] ?? null),
  last: fn(1, 1, ([value], _ctx, name) => list(value, name).at(-1) ?? null),
  sum: over(total, 0),
  avg: over((values) => total(values) / values.length),
};
