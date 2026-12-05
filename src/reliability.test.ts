// Cases from the adversarial review of 2026-11-30. Each one gave a wrong or inconsistent result before.
import { describe, expect, it } from "vitest";
import { fitTarget } from "./engine";
import { evaluate, parseExpression } from "./expr";
import { dateValue, toText, type Value } from "./values";

const NOW = new Date(2026, 10, 17, 14, 30, 0).getTime();
const day = (y: number, m: number, d: number) => dateValue(new Date(y, m - 1, d).getTime(), false);
const at = (y: number, m: number, d: number, h: number, min = 0) =>
  dateValue(new Date(y, m - 1, d, h, min).getTime(), true);
const run = (text: string, values: Record<string, Value> = {}) =>
  evaluate(parseExpression(text), { values, now: NOW });
const NUMBER = { ident: "n", type: "number", many: false };
const TEXT = { ident: "t", type: "default", many: false };
const TEXTS = { ident: "l", type: "default", many: true };

describe("numbers", () => {
  it("keeps large amounts exact", () => {
    expect(run("A * 1", { A: 353178.59 })).toBe(353178.59);
    expect(run('"Total: " + A * 1', { A: 8264746796.23 })).toBe("Total: 8264746796.23");
    expect(run("A + B", { A: 4000000.1, B: 2000000.2 })).toBe(6000000.3);
  });
  it("removes binary noise from the result only", () => {
    expect(run("0.1 + 0.2")).toBe(0.3);
    expect(run("1 / 3 * 3")).toBe(1);
    expect(run("A / B * B", { A: 2, B: 3 })).toBe(2);
    expect(run("A / (B / C)", { A: 5, B: 1, C: 1e11 })).toBe(5e11);
    expect(run("0.1 + 0.2 == 0.3")).toBe(true);
    expect(run("map(L, value * 3)", { L: [0.1] })).toEqual([0.3]);
  });
  it("rounds halves away from zero", () => {
    expect(run("round(4.015, 2)")).toBe(4.02);
    expect(run("round(2.135, 2)")).toBe(2.14);
    expect(run("round(-2.5)")).toBe(-3);
    expect(run("round(-1.005, 2)")).toBe(-1.01);
    expect(run("round(1234, -2)")).toBe(1200);
    expect(run("tofixed(-2.5, 0)")).toBe("-3");
    expect(run("tofixed(2.5, 2)")).toBe("2.50");
  });
  it("rejects digits that are not a small whole number", () => {
    expect(() => run("round(1.5, 400)")).toThrow(/whole number/);
    expect(() => run("round(1.5, 0.5)")).toThrow(/whole number/);
    expect(() => run("tofixed(1.5, -1)")).toThrow(/whole number/);
  });
  it("gives the remainder of decimals", () => {
    expect(run("0.3 % 0.1")).toBe(0);
    expect(run("1.15 % 0.05")).toBe(0);
    expect(run("7.5 % 2")).toBe(1.5);
    expect(run("-7 % 3")).toBe(-1);
  });
  it("writes numbers as plain decimals in text", () => {
    expect(run('"" + 0.0000001')).toBe("0.0000001");
    expect(toText(1e21)).toBe("1000000000000000000000");
  });
  it("tells small numbers apart", () => {
    expect(run("A == B", { A: 1e-10, B: 9e-10 })).toBe(false);
    expect(run("A < B", { A: 1e-10, B: 9e-10 })).toBe(true);
    expect(run("A < B", { A: 0.3, B: 0.1 + 0.2 })).toBe(false);
  });
  it("reads .5 and 1e3 as numbers", () => {
    expect(run(".5 + 1.")).toBe(1.5);
    expect(run("1e3")).toBe(1000);
  });
  it("does not store a number that is not finite", () => {
    expect(() => fitTarget(Number.NaN, NUMBER, "Out")).toThrow(/not a usable number/);
    expect(() => fitTarget(Number.POSITIVE_INFINITY, NUMBER, "Out")).toThrow(/not a usable number/);
  });
});

describe("comparison", () => {
  it("refuses to compare different kinds", () => {
    expect(() => run("Score > 10", { Score: "9" })).toThrow(/compare text with a number/);
    expect(() => run("1 < 2 < 3")).toThrow(/compare/);
    expect(() => run("D < 5", { D: day(2026, 1, 1) })).toThrow(/compare/);
    expect(() => run('D == "2026-12-24"', { D: day(2026, 12, 24) })).toThrow(/compare/);
    expect(() => run("sort(L)", { L: [9, 10, "5"] })).toThrow(/compare/);
  });
  it("orders text the way a person does", () => {
    expect(run('"apple" < "Banana"')).toBe(true);
    expect(run("sort(L)", { L: ["item 10", "item 9", "item 1"] })).toEqual(["item 1", "item 9", "item 10"]);
    expect(run("sort(L)", { L: ["banana", "Éclair", "cherry", "Apple"] })).toEqual([
      "Apple",
      "banana",
      "cherry",
      "Éclair",
    ]);
  });
});

describe("missing inputs", () => {
  it("lets a known side decide && and ||", () => {
    expect(run("false && Missing")).toBe(false);
    expect(run("Missing && false")).toBe(false);
    expect(run("true || Missing")).toBe(true);
    expect(run("Missing || true")).toBe(true);
    expect(run("true && Missing")).toBeNull();
    expect(run("false || Missing")).toBeNull();
  });
  it("does not evaluate the side that cannot matter", () => {
    expect(run("false && length(5) > 0")).toBe(false);
    expect(run("true || length(5) > 0")).toBe(true);
  });
  it("drops list items whose filter condition is empty", () => {
    expect(run("filter(L, value > T)", { L: [1, 2] })).toEqual([]);
    expect(run("filter(L, value > 1)", { L: [1, null, 2] })).toEqual([2]);
  });
});

describe("dates", () => {
  it("rejects dates that do not exist", () => {
    for (const bad of ["2026-02-30", "2026-13-45", "2026-03-09 25:99"])
      expect(() => run(`date("${bad}")`)).toThrow(/date expects/);
    expect(run('year(date("0050-06-01"))')).toBe(50);
  });
  it("adds a day where the clock change removes midnight (run with TZ=America/Santiago)", () => {
    expect(run('date("2026-09-06") + 1 == date("2026-09-07")')).toBe(true);
    expect(run('date("2026-09-07") - date("2026-09-05")')).toBe(2);
  });
  it("adds days in either order", () => {
    expect(run("7 + D", { D: day(2026, 12, 24) })).toEqual(day(2026, 12, 31));
  });
  it("counts calendar days when one side has no time", () => {
    expect(run("B - A", { A: at(2026, 3, 28, 15), B: day(2026, 3, 30) })).toBe(2);
    expect(run("D - now()", { D: day(2026, 11, 20) })).toBe(3);
  });
  it("formats only letters that are whole tokens", () => {
    const D = day(2026, 12, 24);
    expect(run('format(D, "Due: D MMM")', { D })).toBe("Due: 24 Dec");
    expect(run('format(D, "Month of MMMM")', { D })).toBe("Month of December");
    expect(run('format(D, "DDMMYYYY")', { D })).toBe("24122026");
    expect(run('format(D, "[D] D")', { D })).toBe("D 24");
  });
  it("says 11 months, then 1 year", () => {
    expect(run("relative(D)", { D: dateValue(NOW + 364 * 86400000, false) })).toBe("in 1 year");
    expect(run("relative(D)", { D: dateValue(NOW + 340 * 86400000, false) })).toBe("in 11 months");
  });
});

describe("text", () => {
  it("counts and splits by visible character", () => {
    expect(run('length("😀")')).toBe(1);
    expect(run('length("👍🏽a")')).toBe(2);
    expect(run('split("😀x", "")')).toEqual(["😀", "x"]);
    expect(run('replace("abc", "", "-")')).toBe("abc");
  });
});

describe("parser", () => {
  it("reports odd function names as unknown", () => {
    expect(() => run("constructor(1)")).toThrow(/Unknown function constructor\(\)/);
    expect(() => run("__proto__(1)")).toThrow(/Unknown function/);
  });
  it("points to brackets for a title with parentheses", () => {
    expect(() => run("Total (EUR) * 2")).toThrow(/brackets/);
  });
  it("ignores extra spaces inside a name", () => {
    expect(run("Unit  price * 2", { "Unit price": 3 })).toBe(6);
  });
});

describe("results that Logseq would change", () => {
  it("treats empty text as no result", () => {
    expect(fitTarget("", TEXT, "Out")).toBeNull();
  });
  it("drops empty and repeated list items", () => {
    expect(fitTarget(["a", "", "a", "b"], TEXTS, "Out")).toEqual(["a", "b"]);
    expect(fitTarget([""], TEXTS, "Out")).toBeNull();
  });
});
