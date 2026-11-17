import { describe, expect, it } from "vitest";
import { aggregate, diffValues, round } from "./compute";

describe("aggregate", () => {
  it("sums, counts, averages and finds bounds", () => {
    const values = [84.37, 84.37, -10];
    expect(aggregate("sum", values)).toBe(158.74);
    expect(aggregate("count", values)).toBe(3);
    expect(aggregate("avg", [1, 2, 6])).toBe(3);
    expect(aggregate("min", values)).toBe(-10);
    expect(aggregate("max", values)).toBe(84.37);
  });
  it("handles no values", () => {
    expect(aggregate("sum", [])).toBe(0);
    expect(aggregate("count", [])).toBe(0);
    expect(aggregate("avg", [])).toBeNull();
    expect(aggregate("min", [])).toBeNull();
    expect(aggregate("max", [])).toBeNull();
  });
});

describe("round", () => {
  it("removes floating point noise", () => {
    expect(round(0.1 + 0.2)).toBe(0.3);
    expect(round(13736.080000000002)).toBe(13736.08);
  });
});

describe("diffValues", () => {
  it("returns only the changes", () => {
    const current = new Map([
      ["a", 1],
      ["b", 2],
      ["c", 3],
    ]);
    const desired = new Map<string, number | null>([
      ["a", 1],
      ["b", 5],
      ["c", null],
      ["d", 4],
      ["e", null],
    ]);
    expect(diffValues(current, desired)).toEqual([
      { uuid: "b", value: 5 },
      { uuid: "c", value: null },
      { uuid: "d", value: 4 },
    ]);
  });
});
