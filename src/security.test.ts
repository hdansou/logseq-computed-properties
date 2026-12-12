// Cases from the security audit of 2026-12-12: hostile text in rules, titles and values.
import { describe, expect, it } from "vitest";
import { evaluate, parseExpression } from "./expr";
import { markStyle } from "./marks";
import type { Value } from "./values";

const run = (text: string, values: Record<string, Value> = {}) =>
  evaluate(parseExpression(text), { values, now: 0 });
const timed = (work: () => unknown) => {
  const start = performance.now();
  try {
    work();
  } catch {
    // only the time matters here
  }
  return performance.now() - start;
};

describe("time and size limits", () => {
  it("reads a long run of digits in linear time", () => {
    expect(timed(() => parseExpression(`${"1".repeat(4000)}x`))).toBeLessThan(200);
    expect(timed(() => run("number(T)", { T: `${"1".repeat(100000)}x` }))).toBeLessThan(200);
  });
  it("refuses a formula that is too long", () => {
    expect(() => parseExpression(`${"1".repeat(200000)}x`)).toThrow(/at most 5000 characters/);
    expect(timed(() => parseExpression(`${"1".repeat(200000)}x`))).toBeLessThan(200);
  });
  it("refuses text that grows too large", () => {
    const grow = 'replace(replace(replace(T, "a", T), "a", T), "a", T)';
    expect(() => run(grow, { T: "a".repeat(300) })).toThrow(/longer than 100000 characters/);
    expect(() => run("T + T", { T: "a".repeat(60000) })).toThrow(/longer than 100000 characters/);
    expect(run("length(T + T)", { T: "a".repeat(40000) })).toBe(80000);
  });
  it("reports nesting that is too deep as a problem", () => {
    expect(() => run(`${"(".repeat(4000)}1${")".repeat(4000)}`)).toThrow();
  });
});

describe("names that JavaScript objects already have", () => {
  it("are missing unless the node has such a property", () => {
    for (const name of ["constructor", "[toString]", "__proto__", "hasOwnProperty"])
      expect(run(name)).toBeNull();
    expect(run("map(L, __proto__)", { L: [1] })).toEqual([null]);
  });
  it("read the property when the node has one", () => {
    const values: Record<string, Value> = Object.create(null);
    values["__proto__"] = 5;
    values["constructor"] = "c";
    expect(run("__proto__ + 1", values)).toBe(6);
    expect(run("constructor", values)).toBe("c");
    expect(run("map(L, __proto__ + value)", { ...values, L: [1] })).toEqual([6]);
  });
});

describe("marks", () => {
  const ID = "63211ada-94a4-4e3d-bc0c-78b33e1bc06e";
  it("keeps hostile text inside the CSS string", () => {
    const css = markStyle([{ blocks: [ID], message: 'a"}body{display:none}/* \\ </style> \n }' }]);
    expect(css).toContain('content:"⚠ a\\"}body{display:none}/* \\\\ </style> }"');
    expect(css.split("\n")).toHaveLength(1);
  });
  it("ignores a block id that is not an id", () => {
    const css = markStyle([{ blocks: ['x"]{} body{display:none} a[b="', ID], message: "m" }]);
    expect(css).not.toContain("body{display:none}");
    expect(css).toContain(`[blockid="${ID}"]`);
  });
});
