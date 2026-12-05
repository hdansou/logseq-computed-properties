import { describe, expect, it } from "vitest";
import type { PropertyInfo } from "./engine";
import { createGraph, RULES_PAGE } from "./graph";
import { dateValue } from "./values";

function sdk(answers: Array<[RegExp, unknown[]]>) {
  const queries: string[] = [];
  const calls: unknown[][] = [];
  return {
    queries,
    calls,
    answers,
    port: createGraph({
      async query(text) {
        queries.push(text);
        return answers.find(([pattern]) => pattern.test(text))?.[1] ?? [];
      },
      async setProperty(...args) {
        calls.push(["set", ...args]);
      },
      async removeProperty(...args) {
        calls.push(["remove", ...args]);
      },
      async createJournal(day) {
        calls.push(["journal", day]);
        answers.push([/:block\/journal-day 20261225/, [[77]]]);
      },
    }),
  };
}
const prop = (type: string, many = false): PropertyInfo => ({ ident: ":user.property/P-x", type, many });

describe("createGraph", () => {
  it("normalises idents, types and cardinality whatever form the host returns", async () => {
    const { port } = sdk([
      [
        /:logseq.property\/type/,
        [
          ["user.property/A-x", "number", "db.cardinality/one"],
          [":user.property/A-y", ":default", ":db.cardinality/many"],
        ],
      ],
    ]);
    expect(await port.properties("A")).toEqual([
      { ident: ":user.property/A-x", type: "number", many: false },
      { ident: ":user.property/A-y", type: "default", many: true },
    ]);
  });

  it("escapes titles and leaves recycled nodes out", async () => {
    const { port, queries } = sdk([]);
    await port.nodes('Say "hi"');
    expect(queries[0]).toContain('"Say \\"hi\\""');
    expect(queries[0]).toContain(":logseq.property/deleted-at");
  });

  it("decodes each property type", async () => {
    const entity = (rowsFor: unknown[]) => sdk([[/get-else/, rowsFor]]).port;
    expect(await entity([["u1", 9, 2.5, "", 0]]).values("T", prop("number"))).toEqual([["u1", 2.5]]);
    expect(await entity([["u1", 9, "", "hello", 0]]).values("T", prop("default"))).toEqual([["u1", "hello"]]);
    expect(await entity([["u1", 9, "", "Checking", 0]]).values("T", prop("node"))).toEqual([
      ["u1", "Checking"],
    ]);
    expect(await entity([["u1", 9, "", "Nov 20th, 2026", 20261120]]).values("T", prop("date"))).toEqual([
      ["u1", dateValue(new Date(2026, 10, 20).getTime(), false)],
    ]);
    expect(
      await entity([
        ["u1", 9, "", "a", 0],
        ["u1", 8, "", "b", 0],
        ["u2", 7, "", "c", 0],
      ]).values("T", prop("default", true)),
    ).toEqual([
      ["u1", ["a", "b"]],
      ["u2", ["c"]],
    ]);
    const scalar = sdk([
      [
        /\?raw/,
        [
          ["u1", true],
          ["u2", 1794900000000],
        ],
      ],
    ]);
    expect(await scalar.port.values("T", prop("checkbox"))).toEqual([["u1", true]]);
    expect(await scalar.port.values("T", prop("datetime"))).toEqual([["u2", dateValue(1794900000000, true)]]);
    expect(scalar.queries[0]).not.toContain("get-else");
  });

  it("counts a missing tag as zero", async () => {
    expect(await sdk([]).port.tagCount("Nope")).toBe(0);
    expect(await sdk([[/count/, [[2]]]]).port.tagCount("Twice")).toBe(2);
  });

  it("writes each type in the form the host accepts", async () => {
    const { port, calls } = sdk([[/:block\/journal-day 20261120/, [[55]]]]);
    await port.write("u", prop("number"), 4);
    await port.write("u", prop("default"), "hi");
    await port.write("u", prop("checkbox"), false);
    await port.write("u", prop("datetime"), dateValue(123, true));
    await port.write("u", prop("date"), dateValue(new Date(2026, 10, 20).getTime(), false));
    await port.write("u", prop("number"), null);
    expect(calls).toEqual([
      ["set", "u", ":user.property/P-x", 4],
      ["set", "u", ":user.property/P-x", "hi"],
      ["set", "u", ":user.property/P-x", false],
      ["set", "u", ":user.property/P-x", 123],
      ["set", "u", ":user.property/P-x", 55],
      ["remove", "u", ":user.property/P-x"],
    ]);
  });

  it("creates a missing journal page before writing a date", async () => {
    const { port, calls } = sdk([]);
    await port.write("u", prop("date"), dateValue(new Date(2026, 11, 25).getTime(), false));
    expect(calls).toEqual([
      ["journal", "2026-12-25T12:00:00"],
      ["set", "u", ":user.property/P-x", 77],
    ]);
  });

  it("replaces a list by clearing it first", async () => {
    const { port, calls } = sdk([]);
    await port.write("u", prop("default", true), ["a", "b"]);
    await port.write("u", prop("default", true), []);
    expect(calls).toEqual([
      ["remove", "u", ":user.property/P-x"],
      ["set", "u", ":user.property/P-x", ["a", "b"]],
      ["remove", "u", ":user.property/P-x"],
    ]);
  });

  it("returns rule lines in page order", async () => {
    const { port, queries } = sdk([
      [
        /:block\/order/,
        [
          ["second", "a1", "u2"],
          ["first", "a0", "u1"],
        ],
      ],
    ]);
    expect(await port.ruleLines()).toEqual([
      ["first", "u1"],
      ["second", "u2"],
    ]);
    expect(queries[0]).toContain(JSON.stringify(RULES_PAGE));
  });

  it("reads values of every node when no tag is given", async () => {
    const { port, queries } = sdk([[/get-else/, [["u1", 9, 2.5, "", 0]]]]);
    expect(await port.values(null, prop("number"))).toEqual([["u1", 2.5]]);
    expect(queries[0]).not.toContain(":block/tags");
    expect(queries[0]).toContain(":logseq.property/deleted-at");
  });

  it("lists the = blocks on property pages in page order", async () => {
    const { port, queries } = sdk([
      [
        /:block\/page \?p/,
        [
          ["Total", "a note", "a0", "u1"],
          ["Total", " = Quantity * Unit price", "a1", "u2"],
          ["Balance", "=sum(T.Amount via Account)", "a0", "u3"],
        ],
      ],
    ]);
    expect(await port.propertyFormulas()).toEqual([
      ["Balance", "=sum(T.Amount via Account)", "u3"],
      ["Total", "= Quantity * Unit price", "u2"],
    ]);
    expect(queries[0]).toContain(":block/closed-value-property");
  });

  it("reads node names by tag or by property", async () => {
    const { port, queries } = sdk([[/:block\/title \?name/, [["u1", "Notebook"]]]]);
    expect(await port.names("Item", null)).toEqual([["u1", "Notebook"]]);
    expect(await port.names(null, prop("number"))).toEqual([["u1", "Notebook"]]);
    expect(queries[0]).toContain('"Item"');
    expect(queries[1]).toContain(":user.property/P-x");
  });
});
