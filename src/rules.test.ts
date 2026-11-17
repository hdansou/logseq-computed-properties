import { describe, expect, it } from "vitest";
import { parseRule, parseRules } from "./rules";

describe("parseRule", () => {
  it("reads a formula", () => {
    const rule = parseRule("Purchase.Total = Quantity * Unit price");
    expect(rule).toMatchObject({
      kind: "formula",
      tag: "Purchase",
      target: "Total",
      inputs: ["Quantity", "Unit price"],
    });
  });
  it("reads a rollup", () => {
    expect(parseRule("Account.Balance = sum(Transaction.Amount via Account)")).toEqual({
      kind: "rollup",
      text: "Account.Balance = sum(Transaction.Amount via Account)",
      tag: "Account",
      target: "Balance",
      fn: "sum",
      sourceTag: "Transaction",
      sourceProperty: "Amount",
      link: "Account",
    });
  });
  it("reads a count without a source property", () => {
    expect(parseRule("Account.Transaction count = COUNT( Transaction via Account )")).toMatchObject({
      kind: "rollup",
      target: "Transaction count",
      fn: "count",
      sourceTag: "Transaction",
      sourceProperty: null,
      link: "Account",
    });
  });
  it("rejects bad lines with a reason", () => {
    expect(() => parseRule("Total = A * B")).toThrow(/Tag\.Property/);
    expect(() => parseRule("Purchase.Total")).toThrow(/=/);
    expect(() => parseRule("Account.Balance = sum(Transaction via Account)")).toThrow(/property/i);
    expect(() => parseRule("Purchase.Total = Total + 1")).toThrow(/itself/);
  });
});

describe("parseRules", () => {
  it("skips comments and blanks, and keeps errors beside good rules", () => {
    const { rules, errors } = parseRules([
      "// ledger",
      "",
      "Purchase.Total = Quantity * Unit price",
      "nonsense",
    ]);
    expect(rules).toHaveLength(1);
    expect(errors).toEqual([{ text: "nonsense", message: expect.any(String) }]);
  });
});
