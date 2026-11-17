import { describe, expect, it } from "vitest";
import { createGraph, RULES_PAGE } from "./graph";

function sdk(answers: Array<[RegExp, unknown[]]>) {
  const queries: string[] = [];
  const calls: unknown[][] = [];
  return {
    queries,
    calls,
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
    }),
  };
}

describe("createGraph", () => {
  it("normalises property idents and types whatever form the host returns", async () => {
    const { port } = sdk([
      [
        /:logseq.property\/type/,
        [
          ["user.property/Amount-x", "number"],
          [":user.property/Amount-y", ":node"],
        ],
      ],
    ]);
    expect(await port.properties("Amount")).toEqual([
      { ident: ":user.property/Amount-x", type: "number" },
      { ident: ":user.property/Amount-y", type: "node" },
    ]);
  });

  it("escapes titles and leaves recycled nodes out", async () => {
    const { port, queries } = sdk([]);
    await port.nodes('Say "hi"');
    expect(queries[0]).toContain('"Say \\"hi\\""');
    expect(queries[0]).toContain(":logseq.property/deleted-at");
  });

  it("reads number values through the value entity", async () => {
    const { port, queries } = sdk([
      [
        /:logseq.property\/value/,
        [
          ["u1", 2.5],
          ["u2", "x"],
        ],
      ],
    ]);
    expect(await port.values("Purchase", ":user.property/Total-x")).toEqual([["u1", 2.5]]);
    expect(queries[0]).toContain("[?b :user.property/Total-x ?pv] [?pv :logseq.property/value ?v]");
  });

  it("counts a missing tag as zero", async () => {
    expect(await sdk([]).port.tagCount("Nope")).toBe(0);
    expect(await sdk([[/count/, [[2]]]]).port.tagCount("Twice")).toBe(2);
  });

  it("writes and removes by ident", async () => {
    const { port, calls } = sdk([]);
    await port.write("u1", ":user.property/Total-x", 4);
    await port.write("u1", ":user.property/Total-x", null);
    expect(calls).toEqual([
      ["set", "u1", ":user.property/Total-x", 4],
      ["remove", "u1", ":user.property/Total-x"],
    ]);
  });

  it("returns rule lines in page order", async () => {
    const { port, queries } = sdk([
      [
        /:block\/order/,
        [
          ["second", "a1"],
          ["first", "a0"],
        ],
      ],
    ]);
    expect(await port.ruleLines()).toEqual(["first", "second"]);
    expect(queries[0]).toContain(JSON.stringify(RULES_PAGE));
  });
});
