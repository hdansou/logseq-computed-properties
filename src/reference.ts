// The function reference: one entry per function, each with an example that the tests evaluate.
// docs/functions.md is generated from this file by `bun run docs`.
import { evaluate, parseExpression } from "./expr";
import { toText, type Value } from "./values";

export type Example = {
  formula: string;
  /** Property values the example reads, written as formulas: { Deadline: 'date("2026-12-24")' }. */
  inputs?: Record<string, string> | undefined;
  /** The result as text, the way a Text property would store it. Empty text means no result. */
  result: string;
  /** The title of the node the example is computed for, when the formula uses name(). */
  nodeName?: string | undefined;
};
export type Entry = { name: string; signature: string; summary: string; example: Example };
export type Group = { title: string; intro?: string; entries: Entry[] };

/** Examples are evaluated as if it were Tuesday 17 November 2026, 09:00. */
export const EXAMPLE_NOW = new Date(2026, 10, 17, 9, 0).getTime();

export function runExample(example: Example): { inputs: Record<string, string>; result: string } {
  const values: Record<string, Value> = Object.create(null);
  for (const [name, source] of Object.entries(example.inputs ?? {})) {
    values[name] = evaluate(parseExpression(source), { values: {}, now: EXAMPLE_NOW });
  }
  const result = evaluate(parseExpression(example.formula), {
    values,
    now: EXAMPLE_NOW,
    name: example.nodeName,
  });
  return {
    inputs: {
      ...(example.nodeName ? { "node name": example.nodeName } : {}),
      ...Object.fromEntries(Object.entries(values).map(([name, value]) => [name, toText(value)])),
    },
    result: toText(result),
  };
}

const e = (
  name: string,
  signature: string,
  summary: string,
  formula: string,
  result: string,
  inputs?: Record<string, string>,
): Entry => ({ name, signature, summary, example: { formula, inputs, result } });

export const OPERATORS: Entry[] = [
  e(
    "+ - * /",
    "a + b",
    "Arithmetic on numbers. Dividing by zero gives no result.",
    "Quantity * Unit price",
    "13.5",
    { Quantity: "3", "Unit price": "4.5" },
  ),
  e(
    "%",
    "a % b",
    "The remainder of a division. Works on decimals; the sign follows the left side (`-7 % 3` is `-1`).",
    "Minutes % 60",
    "35",
    { Minutes: "155" },
  ),
  e(
    "+ with text",
    "text + value",
    "Joins text. A number or date next to text is turned into text.",
    '"Q" + Quarter',
    "Q4",
    { Quarter: "4" },
  ),
  e(
    "date + number",
    "date + days",
    "Moves a date by a number of days. Use - to go back. Half a day adds 12 hours and gives a date with a time.",
    "Deadline + 7",
    "2026-12-31",
    { Deadline: 'date("2026-12-24")' },
  ),
  e(
    "date - date",
    "date - date",
    "The number of days between two dates: whole calendar days, unless both sides have a time, then elapsed time (1.5 for 36 hours; multiply by 24 for hours).",
    "Deadline - today()",
    "37",
    {
      Deadline: 'date("2026-12-24")',
    },
  ),
  e(
    "== !=",
    "a == b",
    "Equal, not equal. Both sides must be the same kind: numbers, text, dates or true/false. Text is case-sensitive.",
    'Status == "Done"',
    "false",
    { Status: '"Doing"' },
  ),
  e(
    "< <= > >=",
    "a < b",
    'Compares two numbers, two dates, or two texts in dictionary order (`item 9` before `item 10`). Different kinds give an error: write `date("2026-12-01")` to compare with a date.',
    "Deadline < today()",
    "false",
    { Deadline: 'date("2026-12-24")' },
  ),
  e(
    "&& || !",
    "a && b",
    "And, or, not. Each side must be true/false. A side that settles the answer wins even when the other is missing: `false && Missing` is false.",
    "!Done && Deadline < today()",
    "true",
    { Done: "false", Deadline: 'date("2026-11-01")' },
  ),
  e(
    "( )",
    "(a + b) * c",
    "Parentheses set the order. Without them * / % come before + -.",
    "(Price - Cost) / Price",
    "0.4",
    { Price: "10", Cost: "6" },
  ),
];

export const GROUPS: Group[] = [
  {
    title: "General",
    entries: [
      e(
        "if",
        "if(condition, then, else)",
        "Gives `then` when the condition is true, `else` when it is false. Only the chosen side is evaluated.",
        'if(Amount < 0, "Expense", "Income")',
        "Expense",
        { Amount: "-18.9" },
      ),
      e(
        "ifs",
        "ifs(condition, value, …, else)",
        "Gives the value after the first condition that is true, or the last value when none is. Any number of condition, value pairs.",
        'ifs(Score >= 90, "A", Score >= 75, "B", "C")',
        "B",
        { Score: "80" },
      ),
      e(
        "default",
        "default(value, fallback)",
        "Gives the value, or the fallback when the value is missing.",
        "Price * (1 - default(Discount, 0))",
        "20",
        { Price: "20" },
      ),
      e(
        "empty",
        "empty(value)",
        "True when the value is missing, empty text or an empty list.",
        "empty(Notes)",
        "true",
      ),
      e("now", "now()", "The current date and time, to the minute.", "now()", "2026-11-17 09:00"),
      e("today", "today()", "The current date without a time.", "today()", "2026-11-17"),
      {
        name: "name",
        signature: "name()",
        summary: "The name of the node: the text of a block or the title of a page.",
        example: {
          formula: 'name() + " (" + Quantity + ")"',
          inputs: { Quantity: "3" },
          result: "Notebook (3)",
          nodeName: "Notebook",
        },
      },
      e("max", "max(a, b, …) or max(list)", "The largest number.", "max(Estimate - Spent, 0)", "0", {
        Estimate: "5",
        Spent: "8",
      }),
      e("min", "min(a, b, …) or min(list)", "The smallest number.", "min(Stock, 10)", "10", { Stock: "25" }),
    ],
  },
  {
    title: "Number",
    entries: [
      e(
        "round",
        "round(number, digits)",
        "Rounds to the given number of decimals; halves go away from zero (`2.5` to `3`, `-2.5` to `-3`). Without `digits`, to a whole number; `-2` rounds to hundreds.",
        "round(Price * 1.2, 2)",
        "14.81",
        { Price: "12.345" },
      ),
      e("ceil", "ceil(number)", "Rounds up to a whole number.", "ceil(Hours / 8)", "3", { Hours: "20" }),
      e("floor", "floor(number)", "Rounds down to a whole number.", "floor(Points / 10)", "4", {
        Points: "47",
      }),
      e("abs", "abs(number)", "The number without its sign.", "abs(Amount)", "18.9", { Amount: "-18.9" }),
      e(
        "tofixed",
        "tofixed(number, digits)",
        "The number as text with a fixed number of decimals.",
        '"$" + tofixed(Price, 2)',
        "$4.50",
        { Price: "4.5" },
      ),
      e(
        "pow",
        "pow(number, power)",
        "The number raised to a power.",
        "round(Capital * pow(1 + Rate, Years), 2)",
        "1157.63",
        {
          Capital: "1000",
          Rate: "0.05",
          Years: "3",
        },
      ),
      e("sqrt", "sqrt(number)", "The square root. A negative number is an error.", "sqrt(Area)", "12", {
        Area: "144",
      }),
      e(
        "number",
        "number(text)",
        "Reads text such as `12.5` or `-3` as a number. Text that is not a plain number is an error.",
        "number(Code) + 1",
        "205",
        { Code: '"204"' },
      ),
    ],
  },
  {
    title: "Text",
    entries: [
      e(
        "contains",
        "contains(text, part) or contains(list, item)",
        "True when the text contains the part, or the list contains the item.",
        'contains(Email, "@example.org")',
        "true",
        { Email: '"ada@example.org"' },
      ),
      e(
        "slice",
        "slice(text, start, end) or slice(list, start, end)",
        "The part from position `start` up to, not including, `end`. Positions start at 0; a negative one counts from the end. Without `end`, to the end.",
        "upper(slice(Name, 0, 3))",
        "ADA",
        { Name: '"Ada Lovelace"' },
      ),
      e(
        "startswith",
        "startswith(text, part)",
        "True when the text starts with the part.",
        'startswith(Code, "INV")',
        "true",
        { Code: '"INV-204"' },
      ),
      e(
        "endswith",
        "endswith(text, part)",
        "True when the text ends with the part.",
        'endswith(File, ".pdf")',
        "true",
        {
          File: '"report.pdf"',
        },
      ),
      e(
        "replace",
        "replace(text, from, to)",
        "Replaces every occurrence of `from` with `to`.",
        'replace(Name, " ", "-")',
        "Ada-Lovelace",
        { Name: '"Ada Lovelace"' },
      ),
      e(
        "split",
        "split(text, separator)",
        "Cuts text into a list.",
        'split(Email, "@")',
        "ada, example.org",
        { Email: '"ada@example.org"' },
      ),
      e("lower", "lower(text)", "Lower case.", "lower(Name)", "ada lovelace", { Name: '"Ada Lovelace"' }),
      e("upper", "upper(text)", "Upper case.", "upper(Code)", "AB-12", { Code: '"ab-12"' }),
      e("title", "title(text)", "Capitalises the first letter of each word.", "title(Name)", "Ada Lovelace", {
        Name: '"ada lovelace"',
      }),
      e("trim", "trim(text)", "Removes spaces at both ends.", "trim(Name)", "Ada", { Name: '"  Ada "' }),
      {
        name: "encode",
        signature: "encode(text)",
        summary: "Makes text safe to put inside a web address: a space becomes `%20`.",
        example: {
          formula: '"http://mypc:8000/" + encode(name())',
          result: "http://mypc:8000/Website%20redesign",
          nodeName: "Website redesign",
        },
      },
      e(
        "length",
        "length(text) or length(list)",
        "The number of characters, or of items.",
        "length(Name)",
        "12",
        { Name: '"Ada Lovelace"' },
      ),
    ],
  },
  {
    title: "Date",
    intro:
      "A Date property gives a date; a DateTime property gives a date with a time. Dates and times are in the time zone of the device. Patterns for `format`: `YYYY YY MMMM MMM MM M DD D dddd ddd HH H mm ss`, in English and case-sensitive. Other words are kept as written (`Due: D MMM`); put text in brackets when it is itself a pattern letter (`[D] D`).",
    entries: [
      e(
        "date",
        "date(text) or date(date)",
        "Reads `YYYY-MM-DD` or `YYYY-MM-DD HH:mm` as a date (with the time when the text has one). A date that does not exist is an error. Given a date, removes its time.",
        'date(Year + "-12-31")',
        "2026-12-31",
        { Year: "2026" },
      ),
      e("time", "time(date)", "The time of day as text, `HH:mm`.", "time(Starts)", "14:30", {
        Starts: 'date("2026-11-20 14:30")',
      }),
      e(
        "format",
        "format(date, pattern)",
        "The date as text in the given pattern.",
        'format(Deadline, "ddd D MMM YYYY")',
        "Thu 24 Dec 2026",
        { Deadline: 'date("2026-12-24")' },
      ),
      e(
        "relative",
        "relative(date)",
        "The distance from today in words.",
        "relative(Deadline)",
        "in 1 month",
        { Deadline: 'date("2026-12-24")' },
      ),
      e("year", "year(date)", "The year as a number.", "year(Deadline)", "2026", {
        Deadline: 'date("2026-12-24")',
      }),
      e("month", "month(date)", "The month as a number, 1 to 12.", "ceil(month(Deadline) / 3)", "4", {
        Deadline: 'date("2026-12-24")',
      }),
      e("day", "day(date)", "The day of the month.", "day(Deadline)", "24", {
        Deadline: 'date("2026-12-24")',
      }),
      e("hour", "hour(date)", "The hour, 0 to 23.", "hour(Starts)", "14", {
        Starts: 'date("2026-11-20 14:30")',
      }),
      e("minute", "minute(date)", "The minute, 0 to 59.", "minute(Starts)", "30", {
        Starts: 'date("2026-11-20 14:30")',
      }),
      e(
        "weekday",
        "weekday(date)",
        "The day of the week as a number: 1 for Monday to 7 for Sunday.",
        "weekday(Deadline) > 5",
        "false",
        { Deadline: 'date("2026-12-24")' },
      ),
      e(
        "week",
        "week(date)",
        "The ISO week number, 1 to 53: weeks start on Monday and week 1 holds the first Thursday of the year.",
        '"W" + week(Deadline)',
        "W52",
        { Deadline: 'date("2026-12-24")' },
      ),
      e(
        "addmonths",
        "addmonths(date, months)",
        "Moves a date by whole months; a negative number goes back, 12 is a year. A day the new month lacks becomes its last day.",
        "addmonths(Started, 1)",
        "2026-02-28",
        { Started: 'date("2026-01-31")' },
      ),
      e(
        "monthsbetween",
        "monthsbetween(from, to)",
        "The completed months from the first date to the second; negative when the second is earlier.",
        "monthsbetween(Started, today())",
        "9",
        { Started: 'date("2026-01-31")' },
      ),
      e(
        "yearsbetween",
        "yearsbetween(from, to)",
        "The completed years from the first date to the second, as for an age.",
        "yearsbetween(Born, today())",
        "210",
        { Born: 'date("1815-12-10")' },
      ),
    ],
  },
  {
    title: "List",
    intro:
      "A property that holds many values gives a list, in no fixed order: sort it before you rely on the order. Inside `filter` and `map`, `value` is the current item and `index` its position, starting at 0. A list result can be stored only in a many-valued Text property; use `join` to store it as one text.",
    entries: [
      e(
        "filter",
        "filter(list, condition)",
        "Keeps the items for which the condition is true.",
        "filter(Keywords, length(value) > 3)",
        "paper",
        { Keywords: 'split("pen,paper,ink", ",")' },
      ),
      e(
        "map",
        "map(list, formula)",
        "Computes a new item from each item.",
        "map(Keywords, upper(value))",
        "INK, PAPER",
        { Keywords: 'split("ink,paper", ",")' },
      ),
      e(
        "sort",
        "sort(list)",
        "Smallest first: numbers by value, dates by time, text in dictionary order. All items must be the same kind.",
        "sort(Keywords)",
        "ink, paper, pen",
        { Keywords: 'split("pen,ink,paper", ",")' },
      ),
      e(
        "reverse",
        "reverse(list)",
        "The list in the opposite order.",
        "reverse(sort(Keywords))",
        "pen, paper, ink",
        { Keywords: 'split("pen,ink,paper", ",")' },
      ),
      e("unique", "unique(list)", "Removes repeated items.", "unique(Keywords)", "pen, ink", {
        Keywords: 'split("pen,ink,pen", ",")',
      }),
      e(
        "join",
        "join(list, separator)",
        "Joins the items into one text.",
        'join(sort(Keywords), " / ")',
        "ink / pen",
        { Keywords: 'split("pen,ink", ",")' },
      ),
      e("first", "first(list)", "The first item.", 'first(split(Name, " "))', "Ada", {
        Name: '"Ada Lovelace"',
      }),
      e("last", "last(list)", "The last item.", 'last(split(Email, "@"))', "example.org", {
        Email: '"ada@example.org"',
      }),
      e("sum", "sum(a, b, …) or sum(list)", "Adds the numbers.", "sum(map(Lines, length(value)))", "8", {
        Lines: 'split("ink,paper", ",")',
      }),
      e(
        "avg",
        "avg(a, b, …) or avg(list)",
        "The average of the numbers.",
        "avg(map(Lines, length(value)))",
        "4",
        {
          Lines: 'split("ink,paper", ",")',
        },
      ),
    ],
  },
];
