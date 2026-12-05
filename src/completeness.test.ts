// Functions added after the completeness review of 2026-11-30.
import { describe, expect, it } from "vitest";
import { evaluate, parseExpression } from "./expr";
import { dateValue, type Value } from "./values";

const NOW = new Date(2026, 10, 17, 14, 30, 0).getTime();
const day = (y: number, m: number, d: number) => dateValue(new Date(y, m - 1, d).getTime(), false);
const at = (y: number, m: number, d: number, h: number, min = 0) =>
  dateValue(new Date(y, m - 1, d, h, min).getTime(), true);
const run = (text: string, values: Record<string, Value> = {}) =>
  evaluate(parseExpression(text), { values, now: NOW });

describe("months and years", () => {
  it("adds months and keeps the day when the month has it", () => {
    expect(run("addmonths(D, 1)", { D: day(2026, 11, 17) })).toEqual(day(2026, 12, 17));
    expect(run("addmonths(D, 14)", { D: day(2026, 11, 17) })).toEqual(day(2028, 1, 17));
    expect(run("addmonths(D, -11)", { D: day(2026, 11, 17) })).toEqual(day(2025, 12, 17));
  });
  it("stops at the last day of a shorter month", () => {
    expect(run("addmonths(D, 1)", { D: day(2026, 1, 31) })).toEqual(day(2026, 2, 28));
    expect(run("addmonths(D, 12)", { D: day(2024, 2, 29) })).toEqual(day(2025, 2, 28));
  });
  it("keeps the time of day", () => {
    expect(run("addmonths(D, 1)", { D: at(2026, 1, 31, 9, 15) })).toEqual(at(2026, 2, 28, 9, 15));
  });
  it("needs a whole number of months", () => {
    expect(() => run("addmonths(D, 1.5)", { D: day(2026, 1, 31) })).toThrow(/whole number/);
  });
  it("counts completed months from the first date to the second", () => {
    expect(run("monthsbetween(A, B)", { A: day(2026, 1, 15), B: day(2026, 3, 15) })).toBe(2);
    expect(run("monthsbetween(A, B)", { A: day(2026, 1, 15), B: day(2026, 3, 14) })).toBe(1);
    expect(run("monthsbetween(A, B)", { A: day(2026, 1, 31), B: day(2026, 2, 28) })).toBe(1);
    expect(run("monthsbetween(A, B)", { A: day(2026, 3, 15), B: day(2026, 1, 15) })).toBe(-2);
    expect(run("monthsbetween(A, B)", { A: day(2026, 3, 14), B: day(2026, 1, 15) })).toBe(-1);
    expect(run("monthsbetween(A, A)", { A: day(2026, 3, 14) })).toBe(0);
  });
  it("counts completed years, as for an age", () => {
    expect(run("yearsbetween(Born, today())", { Born: day(1990, 11, 17) })).toBe(36);
    expect(run("yearsbetween(Born, today())", { Born: day(1990, 11, 18) })).toBe(35);
    expect(run("yearsbetween(A, B)", { A: day(2026, 1, 1), B: day(2024, 6, 1) })).toBe(-1);
  });
});

describe("parts of a date", () => {
  it("numbers the days of the week from Monday", () => {
    expect(run("weekday(D)", { D: day(2026, 11, 16) })).toBe(1);
    expect(run("weekday(D)", { D: day(2026, 11, 22) })).toBe(7);
  });
  it("gives the ISO week number", () => {
    expect(run("week(D)", { D: day(2026, 11, 17) })).toBe(47);
    expect(run("week(D)", { D: day(2027, 1, 3) })).toBe(53); // Sunday of the week that starts in 2026
    expect(run("week(D)", { D: day(2024, 12, 30) })).toBe(1); // Monday of week 1 of 2025
    expect(run("week(D)", { D: day(2026, 1, 1) })).toBe(1);
  });
  it("gives the hour and the minute", () => {
    expect(run("hour(D)", { D: at(2026, 11, 17, 14, 5) })).toBe(14);
    expect(run("minute(D)", { D: at(2026, 11, 17, 14, 5) })).toBe(5);
    expect(run("hour(D)", { D: day(2026, 11, 17) })).toBe(0);
  });
});

describe("text", () => {
  it("reads text as a number", () => {
    expect(run('number("12.5")')).toBe(12.5);
    expect(run('number(" -3 ")')).toBe(-3);
    expect(run("number(7)")).toBe(7);
    expect(run("number(Score) > 10", { Score: "12" })).toBe(true);
  });
  it("refuses text that is not a plain number", () => {
    for (const bad of ["abc", "", "1,234.5", "12 kg", "0x10", "1e3", "Infinity"])
      expect(() => run("number(T)", { T: bad })).toThrow(/number expects/);
  });
  it("takes part of a text by visible character", () => {
    expect(run('slice("Lovelace", 0, 4)')).toBe("Love");
    expect(run('slice("Lovelace", 4)')).toBe("lace");
    expect(run('slice("Lovelace", -4)')).toBe("lace");
    expect(run('slice("a😀b", 1, 2)')).toBe("😀");
    expect(run('slice("abc", 5)')).toBe("");
  });
  it("takes part of a list", () => {
    expect(run("slice(L, 0, 2)", { L: [3, 4, 5] })).toEqual([3, 4]);
    expect(run("slice(L, -1)", { L: [3, 4, 5] })).toEqual([5]);
  });
  it("needs whole positions", () => {
    expect(() => run('slice("abc", 0.5)')).toThrow(/whole number/);
    expect(() => run("slice(5, 1)")).toThrow(/slice expects text or a list/);
  });
  it("tests the start and the end of a text", () => {
    expect(run('startswith("INV-204", "INV")')).toBe(true);
    expect(run('startswith("INV-204", "inv")')).toBe(false);
    expect(run('endswith("report.pdf", ".pdf")')).toBe(true);
    expect(run('endswith("report.pdf", ".doc")')).toBe(false);
    expect(() => run("startswith(5, 1)")).toThrow(/expects text/);
  });
});

describe("numbers", () => {
  it("raises to a power", () => {
    expect(run("pow(2, 10)")).toBe(1024);
    expect(run("pow(1.05, 2)")).toBe(1.1025);
    expect(run("pow(8, 1 / 3)")).toBe(2);
    expect(run("pow(2, -1)")).toBe(0.5);
  });
  it("takes a square root", () => {
    expect(run("sqrt(144)")).toBe(12);
    expect(run("sqrt(2)")).toBe(1.4142135623731);
  });
  it("reports a power or root that has no result", () => {
    expect(() => run("sqrt(-1)")).toThrow(/sqrt has no result for -1/);
    expect(() => run("pow(-8, 0.5)")).toThrow(/pow has no result/);
    expect(() => run("pow(10, 400)")).toThrow(/pow has no result/);
    expect(() => run("pow(0, -1)")).toThrow(/pow has no result/);
  });
  it("adds and averages several values or one list", () => {
    expect(run("sum(A, B, 3)", { A: 1, B: 2 })).toBe(6);
    expect(run("avg(A, B, 3)", { A: 1, B: 2 })).toBe(2);
    expect(run("sum(L)", { L: [0.1, 0.2] })).toBe(0.3);
    expect(run("sum(A)", { A: 5 })).toBe(5);
    expect(run("sum(A, B)", { A: 1 })).toBeNull();
    expect(() => run('sum(A, "x")', { A: 1 })).toThrow(/sum expects a number/);
  });
});

describe("ifs", () => {
  it("gives the value after the first true condition", () => {
    const grade = 'ifs(Score >= 90, "A", Score >= 75, "B", "C")';
    expect(run(grade, { Score: 95 })).toBe("A");
    expect(run(grade, { Score: 80 })).toBe("B");
    expect(run(grade, { Score: 10 })).toBe("C");
  });
  it("evaluates only what it needs", () => {
    expect(run('ifs(true, "yes", length(5) > 0, "never", "no")')).toBe("yes");
    expect(run("ifs(false, length(5), 2)")).toBe(2);
  });
  it("gives nothing when a condition it reaches is missing", () => {
    expect(run('ifs(Missing > 1, "a", "b")')).toBeNull();
    expect(run('ifs(true, "a", Missing > 1, "b", "c")')).toBe("a");
  });
  it("needs pairs and a last value", () => {
    expect(() => run('ifs(true, "a")')).toThrow(/ifs expects/);
    expect(() => run('ifs(true, "a", false, "b")')).toThrow(/ifs expects/);
    expect(() => run('ifs(1, "a", "b")')).toThrow(/true\/false/);
  });
});
