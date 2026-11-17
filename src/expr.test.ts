import { describe, expect, it } from "vitest";
import { evaluate, parseExpression, referencedNames } from "./expr";

const run = (text: string, values: Record<string, number> = {}) => evaluate(parseExpression(text), values);

describe("expression", () => {
  it("multiplies two properties", () => {
    expect(run("Quantity * Unit price", { Quantity: 3, "Unit price": 4.5 })).toBe(13.5);
  });
  it("respects precedence and parentheses", () => {
    expect(run("1 + 2 * 3")).toBe(7);
    expect(run("(1 + 2) * 3")).toBe(9);
    expect(run("10 - 4 - 3")).toBe(3);
    expect(run("8 / 4 / 2")).toBe(1);
  });
  it("supports unary minus and decimals", () => {
    expect(run("-Amount * 0.5", { Amount: 10 })).toBe(-5);
    expect(run("2 - -3")).toBe(5);
  });
  it("reads bracketed names that contain operators", () => {
    expect(run("[Net-price] * 2", { "Net-price": 4 })).toBe(8);
  });
  it("gives null when an input is missing", () => {
    expect(run("Quantity * Unit price", { Quantity: 3 })).toBeNull();
  });
  it("gives null on division by zero", () => {
    expect(run("A / B", { A: 1, B: 0 })).toBeNull();
  });
  it("lists referenced names once", () => {
    expect(referencedNames(parseExpression("A * B + A - [C d]"))).toEqual(["A", "B", "C d"]);
  });
  it("rejects malformed input", () => {
    for (const bad of ["", "A *", "(A + B", "A B )", "A + * B", "[A"]) {
      expect(() => parseExpression(bad), bad).toThrow();
    }
  });
});
