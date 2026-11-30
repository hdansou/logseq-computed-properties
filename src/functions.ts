import {
  type DateValue,
  dateValue,
  formatDate,
  isDate,
  parseDate,
  relativeDate,
  round,
  startOfDay,
  toText,
  typeName,
  type Value,
  valuesEqual,
} from "./values";

/** `name` is the title of the node the formula is computed for. */
export type Context = { now: number; name?: string | null };

/** A strict function gets evaluated arguments and is skipped (result: nothing) when any argument is missing. */
type Strict = {
  min: number;
  max: number;
  run(args: Exclude<Value, null>[], ctx: Context, name: string): Value;
};
/** A lazy function decides which arguments to evaluate: if, default, empty, filter, map. */
export type Lazy = { min: number; max: number; lazy: true };
export type FunctionSpec = Strict | Lazy;

function expect<T extends Value>(check: (v: Value) => v is T, wanted: string) {
  return (value: Value, fn: string): T => {
    if (!check(value)) throw new Error(`${fn} expects ${wanted}, got ${typeName(value)}`);
    return value;
  };
}
const num = expect((v): v is number => typeof v === "number", "a number");
const text = expect((v): v is string => typeof v === "string", "text");
const date = expect(isDate, "a date");
const list = expect((v): v is Value[] => Array.isArray(v), "a list");
const numbers = (value: Value, fn: string) =>
  list(value, fn)
    .filter((v) => v !== null)
    .map((v) => num(v, fn));

export function compare(a: Value, b: Value): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (isDate(a) && isDate(b)) return a.ms - b.ms;
  const [x, y] = [toText(a), toText(b)];
  return x < y ? -1 : x > y ? 1 : 0;
}

const fn = (min: number, max: number, run: Strict["run"]): Strict => ({ min, max, run });
const extreme = (pick: (...values: number[]) => number) =>
  fn(1, Number.POSITIVE_INFINITY, (args, _ctx, name) => {
    const values =
      args.length === 1 && Array.isArray(args[0]) ? numbers(args[0], name) : args.map((v) => num(v, name));
    return values.length === 0 ? null : pick(...values);
  });
const datePart = (part: (d: Date) => number) =>
  fn(1, 1, ([d], _ctx, name) => part(new Date(date(d, name).ms)));

export const FUNCTIONS: Record<string, FunctionSpec> = {
  // global
  if: { min: 3, max: 3, lazy: true },
  default: { min: 2, max: 2, lazy: true },
  empty: { min: 1, max: 1, lazy: true },
  now: fn(0, 0, (_args, ctx) => dateValue(ctx.now, true)),
  today: fn(0, 0, (_args, ctx) => startOfDay(dateValue(ctx.now, true))),
  name: fn(0, 0, (_args, ctx) => ctx.name ?? null),
  max: extreme(Math.max),
  min: extreme(Math.min),

  // number
  round: fn(1, 2, ([value, digits], _ctx, name) =>
    round(num(value, name), digits === undefined ? 0 : num(digits, name)),
  ),
  ceil: fn(1, 1, ([value], _ctx, name) => Math.ceil(num(value, name))),
  floor: fn(1, 1, ([value], _ctx, name) => Math.floor(num(value, name))),
  abs: fn(1, 1, ([value], _ctx, name) => Math.abs(num(value, name))),
  tofixed: fn(2, 2, ([value, digits], _ctx, name) =>
    round(num(value, name), num(digits, name)).toFixed(num(digits, name)),
  ),

  // text
  contains: fn(2, 2, ([haystack, needle], _ctx, name) =>
    Array.isArray(haystack)
      ? haystack.some((item) => valuesEqual(item, needle))
      : text(haystack, name).includes(toText(needle)),
  ),
  replace: fn(3, 3, ([value, from, to], _ctx, name) =>
    text(value, name).split(text(from, name)).join(text(to, name)),
  ),
  split: fn(2, 2, ([value, separator], _ctx, name) => text(value, name).split(text(separator, name))),
  lower: fn(1, 1, ([value], _ctx, name) => text(value, name).toLowerCase()),
  upper: fn(1, 1, ([value], _ctx, name) => text(value, name).toUpperCase()),
  title: fn(1, 1, ([value], _ctx, name) =>
    text(value, name).replace(/(^|\s)\S/g, (first) => first.toUpperCase()),
  ),
  encode: fn(1, 1, ([value], _ctx, name) => encodeURIComponent(text(value, name))),
  trim: fn(1, 1, ([value], _ctx, name) => text(value, name).trim()),
  length: fn(1, 1, ([value], _ctx, name) => (Array.isArray(value) ? value.length : text(value, name).length)),

  // date
  date: fn(1, 1, ([value], _ctx, name): DateValue => {
    if (isDate(value)) return startOfDay(value);
    const parsed = parseDate(text(value, name));
    if (!parsed) throw new Error(`date expects YYYY-MM-DD or YYYY-MM-DD HH:mm, got "${toText(value)}"`);
    return parsed;
  }),
  time: fn(1, 1, ([value], _ctx, name) => formatDate(date(value, name), "HH:mm")),
  format: fn(2, 2, ([value, pattern], _ctx, name) => formatDate(date(value, name), text(pattern, name))),
  relative: fn(1, 1, ([value], ctx, name) => relativeDate(date(value, name), ctx.now)),
  year: datePart((d) => d.getFullYear()),
  month: datePart((d) => d.getMonth() + 1),
  day: datePart((d) => d.getDate()),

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
  sum: fn(1, 1, ([value], _ctx, name) => round(numbers(value, name).reduce((total, v) => total + v, 0))),
  avg: fn(1, 1, ([value], _ctx, name) => {
    const values = numbers(value, name);
    return values.length === 0 ? null : round(values.reduce((total, v) => total + v, 0) / values.length);
  }),
};
