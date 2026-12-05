import { describe, expect, it } from "vitest";
import { evaluate, parseExpression, referencedNames } from "./expr";
import { dateValue, type Value } from "./values";

const NOW = new Date(2026, 10, 17, 14, 30, 0).getTime(); // 2026-11-17 14:30 local
const day = (y: number, m: number, d: number) => dateValue(new Date(y, m - 1, d).getTime(), false);
const run = (text: string, values: Record<string, Value> = {}) =>
  evaluate(parseExpression(text), { values, now: NOW });

describe("arithmetic", () => {
  it("multiplies two properties", () => {
    expect(run("Quantity * Unit price", { Quantity: 3, "Unit price": 4.5 })).toBe(13.5);
  });
  it("respects precedence and parentheses", () => {
    expect(run("1 + 2 * 3")).toBe(7);
    expect(run("(1 + 2) * 3")).toBe(9);
    expect(run("10 - 4 - 3")).toBe(3);
    expect(run("8 / 4 / 2")).toBe(1);
    expect(run("7 % 4")).toBe(3);
  });
  it("supports unary minus and decimals", () => {
    expect(run("-Amount * 0.5", { Amount: 10 })).toBe(-5);
    expect(run("2 - -3")).toBe(5);
  });
  it("reads bracketed names that contain operators", () => {
    expect(run("[Net-price] * 2", { "Net-price": 4 })).toBe(8);
  });
  it("gives null when an input is missing or the divisor is zero", () => {
    expect(run("Quantity * Unit price", { Quantity: 3 })).toBeNull();
    expect(run("A / B", { A: 1, B: 0 })).toBeNull();
  });
});

describe("comparison and boolean", () => {
  it("compares numbers, text and dates", () => {
    expect(run("Amount < 0", { Amount: -5 })).toBe(true);
    expect(run("Amount >= 0", { Amount: -5 })).toBe(false);
    expect(run('Status == "Done"', { Status: "Done" })).toBe(true);
    expect(run('Status != "Done"', { Status: "Done" })).toBe(false);
    expect(run("Due < today()", { Due: day(2026, 11, 1) })).toBe(true);
    expect(() => run('1 == "1"')).toThrow("Cannot compare a number with text");
  });
  it("combines conditions", () => {
    expect(run("A > 1 && B > 1", { A: 2, B: 0 })).toBe(false);
    expect(run("A > 1 || B > 1", { A: 2, B: 0 })).toBe(true);
    expect(run("!(A > 1)", { A: 2 })).toBe(false);
    expect(run("!Done", { Done: false })).toBe(true);
  });
  it("keeps words such as and/or inside property names", () => {
    expect(run("Pros and cons + 1", { "Pros and cons": 2 })).toBe(3);
  });
});

describe("global functions", () => {
  it("if picks a branch and only needs that branch", () => {
    expect(run('if(Amount < 0, "Expense", "Income")', { Amount: -5 })).toBe("Expense");
    expect(run("if(A > 0, A, Missing)", { A: 2 })).toBe(2);
    expect(run("if(Missing > 0, 1, 2)")).toBeNull();
  });
  it("empty and default handle missing values", () => {
    expect(run("empty(Missing)")).toBe(true);
    expect(run("empty(A)", { A: 0 })).toBe(false);
    expect(run("default(Missing, 0) + 1")).toBe(1);
  });
  it("min and max take arguments or a list", () => {
    expect(run("max(A, B, 3)", { A: 1, B: 7 })).toBe(7);
    expect(run("min(Scores)", { Scores: [4, 2, 9] })).toBe(2);
  });
  it("now and today use the injected clock", () => {
    expect(run('format(now(), "YYYY-MM-DD HH:mm")')).toBe("2026-11-17 14:30");
    expect(run('format(today(), "YYYY-MM-DD HH:mm")')).toBe("2026-11-17 00:00");
  });
});

describe("number functions", () => {
  it("rounds", () => {
    expect(run("round(2.567, 2)")).toBe(2.57);
    expect(run("round(2.5)")).toBe(3);
    expect(run("ceil(2.1)")).toBe(3);
    expect(run("floor(-2.1)")).toBe(-3);
    expect(run("abs(-4)")).toBe(4);
    expect(run("toFixed(2.5, 2)")).toBe("2.50");
  });
});

describe("text functions", () => {
  it("transforms and tests text", () => {
    expect(run('contains(Name, "market")', { Name: "Supermarket" })).toBe(true);
    expect(run('replace(Name, "Super", "Mini")', { Name: "Supermarket" })).toBe("Minimarket");
    expect(run("lower(Name)", { Name: "ABC" })).toBe("abc");
    expect(run("upper(Name)", { Name: "abc" })).toBe("ABC");
    expect(run("title(Name)", { Name: "desk lamp" })).toBe("Desk Lamp");
    expect(run('trim("  a ")')).toBe("a");
    expect(run('length("abc")')).toBe(3);
    expect(run('split("a, b", ", ")')).toEqual(["a", "b"]);
  });
  it("joins text with +", () => {
    expect(run('Name + " x" + Quantity', { Name: "Pens", Quantity: 10 })).toBe("Pens x10");
  });
  it("supports escaped quotes", () => {
    expect(run('"say \\"hi\\""')).toBe('say "hi"');
  });
});

describe("date functions", () => {
  it("parses, formats and strips time", () => {
    expect(run('format(date("2026-03-09"), "D MMM YYYY")')).toBe("9 Mar 2026");
    expect(run('format(date("2026-03-09 08:05"), "HH:mm")')).toBe("08:05");
    expect(run('time(date("2026-03-09 08:05"))')).toBe("08:05");
    expect(run('format(date(now()), "HH:mm")')).toBe("00:00");
    expect(run('format(Due, "dddd, MMMM D")', { Due: day(2026, 11, 20) })).toBe("Friday, November 20");
  });
  it("does date arithmetic in days", () => {
    expect(run("Due - today()", { Due: day(2026, 11, 20) })).toBe(3);
    expect(run('format(Due + 14, "YYYY-MM-DD")', { Due: day(2026, 11, 20) })).toBe("2026-12-04");
    expect(run('format(Due - 20, "YYYY-MM-DD")', { Due: day(2026, 11, 20) })).toBe("2026-10-31");
    expect(run("year(Due) * 100 + month(Due)", { Due: day(2026, 11, 20) })).toBe(202611);
    expect(run("day(Due)", { Due: day(2026, 11, 20) })).toBe(20);
  });
  it("describes a date relative to today", () => {
    expect(run("relative(Due)", { Due: day(2026, 11, 17) })).toBe("today");
    expect(run("relative(Due)", { Due: day(2026, 11, 18) })).toBe("tomorrow");
    expect(run("relative(Due)", { Due: day(2026, 11, 14) })).toBe("3 days ago");
    expect(run("relative(Due)", { Due: day(2027, 1, 20) })).toBe("in 2 months");
    expect(run("relative(Due)", { Due: day(2024, 11, 1) })).toBe("2 years ago");
  });
});

describe("list functions", () => {
  const values = { Scores: [4, 2, 9, 2], Tags: ["b", "a", "b"] };
  it("filters and maps with value and index", () => {
    expect(run("filter(Scores, value > 2)", values)).toEqual([4, 9]);
    expect(run("map(Scores, value * 2 + index)", values)).toEqual([8, 5, 20, 7]);
  });
  it("sorts, reverses, deduplicates and joins", () => {
    expect(run("sort(Scores)", values)).toEqual([2, 2, 4, 9]);
    expect(run("reverse(sort(Tags))", values)).toEqual(["b", "b", "a"]);
    expect(run("unique(Tags)", values)).toEqual(["b", "a"]);
    expect(run('join(unique(Tags), ", ")', values)).toBe("b, a");
  });
  it("aggregates and inspects", () => {
    expect(run("sum(Scores)", values)).toBe(17);
    expect(run("avg(Scores)", values)).toBe(4.25);
    expect(run("length(Scores)", values)).toBe(4);
    expect(run("first(Scores) + last(Scores)", values)).toBe(6);
    expect(run('contains(Tags, "a")', values)).toBe(true);
    expect(run("sum(filter(Scores, value > 100))", values)).toBe(0);
  });
});

describe("parsing", () => {
  it("lists referenced names once, without function names or lambda variables", () => {
    expect(referencedNames(parseExpression("if(A > 0, sum(filter(Scores, value > A)), [C d])"))).toEqual([
      "A",
      "Scores",
      "C d",
    ]);
  });
  it("rejects malformed input and unknown functions", () => {
    for (const bad of [
      "",
      "A *",
      "(A + B",
      "A B )",
      "A + * B",
      "[A",
      '"open',
      "nope(1)",
      "round()",
      "if(1, 2)",
    ]) {
      expect(() => parseExpression(bad), bad).toThrow();
    }
  });
  it("reports a type error at evaluation", () => {
    expect(() => run('"a" * 2')).toThrow(/number/i);
    expect(() => run("lower(3)")).toThrow(/text/i);
  });
});
