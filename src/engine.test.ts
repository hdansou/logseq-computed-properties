import { describe, expect, it } from "vitest";
import { type GraphPort, runRules } from "./engine";
import { parseRules } from "./rules";

type Node = { uuid: string; tags: string[]; props: Record<string, number>; links?: Record<string, string> };

function fakeGraph(nodes: Node[], properties: Record<string, string>) {
  const writes: Array<[string, string, number | null]> = [];
  const port: GraphPort = {
    async properties(title) {
      return title in properties ? [{ ident: `:p/${title}`, type: properties[title] }] : [];
    },
    async tagCount(title) {
      return nodes.some((n) => n.tags.includes(title)) || title === "Empty" ? 1 : 0;
    },
    async nodes(tag) {
      return nodes.filter((n) => n.tags.includes(tag)).map((n) => n.uuid);
    },
    async values(tag, ident) {
      const name = ident.slice(3);
      return nodes.filter((n) => n.tags.includes(tag) && name in n.props).map((n) => [n.uuid, n.props[name]]);
    },
    async links(tag, ident) {
      const name = ident.slice(3);
      return nodes
        .filter((n) => n.tags.includes(tag) && n.links?.[name])
        .map((n) => [n.uuid, n.links?.[name] as string]);
    },
    async write(uuid, ident, value) {
      writes.push([uuid, ident, value]);
      const node = nodes.find((n) => n.uuid === uuid) as Node;
      if (value === null) delete node.props[ident.slice(3)];
      else node.props[ident.slice(3)] = value;
    },
  };
  return { port, writes };
}

const run = (lines: string[], port: GraphPort) => runRules(parseRules(lines).rules, port);

describe("formula rules", () => {
  const properties = { Quantity: "number", "Unit price": "number", Total: "number", Note: "default" };
  const nodes = (): Node[] => [
    { uuid: "a", tags: ["Purchase"], props: { Quantity: 3, "Unit price": 4.5 } },
    { uuid: "b", tags: ["Purchase"], props: { Quantity: 10, "Unit price": 1.2, Total: 12 } },
    { uuid: "c", tags: ["Purchase"], props: { Quantity: 2, Total: 99 } },
    { uuid: "d", tags: ["Other"], props: { Quantity: 1, "Unit price": 1 } },
  ];

  it("writes new values, leaves equal ones, removes values that lost an input", async () => {
    const { port, writes } = fakeGraph(nodes(), properties);
    const [result] = await run(["Purchase.Total = Quantity * Unit price"], port);
    expect(writes).toEqual([
      ["a", ":p/Total", 13.5],
      ["c", ":p/Total", null],
    ]);
    expect(result).toMatchObject({ written: 2, error: null });
  });

  it("writes nothing on a second run", async () => {
    const { port, writes } = fakeGraph(nodes(), properties);
    await run(["Purchase.Total = Quantity * Unit price"], port);
    writes.length = 0;
    await run(["Purchase.Total = Quantity * Unit price"], port);
    expect(writes).toEqual([]);
  });

  it("reports unknown names and wrong types without writing", async () => {
    const { port, writes } = fakeGraph(nodes(), properties);
    const results = await run(
      [
        "Purchase.Total = Quantity * Price",
        "Nothing.Total = Quantity",
        "Purchase.Note = Quantity",
        "Purchase.Missing = Quantity",
      ],
      port,
    );
    expect(results.map((r) => r.error)).toEqual([
      expect.stringMatching(/Price.*not found/),
      expect.stringMatching(/Nothing.*not found/),
      expect.stringMatching(/Note.*Number/),
      expect.stringMatching(/Missing.*not found/),
    ]);
    expect(writes).toEqual([]);
  });
});

describe("rollup rules", () => {
  const properties = {
    Amount: "number",
    Balance: "number",
    Count: "number",
    Largest: "number",
    Account: "node",
  };
  const nodes = (): Node[] => [
    { uuid: "checking", tags: ["Account"], props: {} },
    { uuid: "savings", tags: ["Account"], props: { Balance: 7, Largest: 3 } },
    { uuid: "t1", tags: ["Transaction"], props: { Amount: 84.37 }, links: { Account: "checking" } },
    { uuid: "t2", tags: ["Transaction"], props: { Amount: 84.37 }, links: { Account: "checking" } },
    { uuid: "t3", tags: ["Transaction"], props: { Amount: -10 }, links: { Account: "checking" } },
    { uuid: "t4", tags: ["Transaction"], props: {}, links: { Account: "checking" } },
    { uuid: "t5", tags: ["Transaction"], props: { Amount: 5 } },
    { uuid: "t6", tags: ["Transaction"], props: { Amount: 5 }, links: { Account: "elsewhere" } },
  ];

  it("sums equal amounts separately and zeroes targets without sources", async () => {
    const { port, writes } = fakeGraph(nodes(), properties);
    await run(["Account.Balance = sum(Transaction.Amount via Account)"], port);
    expect(writes).toEqual([
      ["checking", ":p/Balance", 158.74],
      ["savings", ":p/Balance", 0],
    ]);
  });

  it("counts linked nodes, with or without the amount", async () => {
    const { port, writes } = fakeGraph(nodes(), properties);
    await run(["Account.Count = count(Transaction via Account)"], port);
    expect(writes).toEqual([
      ["checking", ":p/Count", 4],
      ["savings", ":p/Count", 0],
    ]);
  });

  it("removes max when no source is left", async () => {
    const { port, writes } = fakeGraph(nodes(), properties);
    await run(["Account.Largest = max(Transaction.Amount via Account)"], port);
    expect(writes).toEqual([
      ["checking", ":p/Largest", 84.37],
      ["savings", ":p/Largest", null],
    ]);
  });

  it("requires the link to be a node property", async () => {
    const { port } = fakeGraph(nodes(), properties);
    const [result] = await run(["Account.Balance = sum(Transaction.Amount via Amount)"], port);
    expect(result.error).toMatch(/Amount.*Node/);
  });
});

describe("runRules", () => {
  it("keeps going after a rule fails", async () => {
    const { port, writes } = fakeGraph([{ uuid: "a", tags: ["Purchase"], props: { Quantity: 2 } }], {
      Quantity: "number",
      Double: "number",
    });
    const results = await run(["Purchase.Nope = Quantity", "Purchase.Double = Quantity * 2"], port);
    expect(results[0].error).not.toBeNull();
    expect(writes).toEqual([["a", ":p/Double", 4]]);
  });
});
