import { describe, expect, it } from "vitest";
import { createUndoGuard } from "./compute";
import { cachedPort, cleanLeftovers, type GraphPort, runRules } from "./engine";
import { parseRules, propertyRules } from "./rules";
import { dateValue, type Value } from "./values";

type Node = { uuid: string; tags: string[]; props: Record<string, Value>; links?: Record<string, string> };

function fakeGraph(nodes: Node[], properties: Record<string, string>) {
  const writes: Array<[string, string, Value]> = [];
  const port: GraphPort = {
    async properties(title) {
      if (!(title in properties)) return [];
      const [type = "", many] = (properties[title] ?? "").split(" ");
      return [{ ident: `:p/${title}`, type, many: many === "many" }];
    },
    async tagCount(title) {
      return nodes.some((n) => n.tags.includes(title)) || title === "Empty" ? 1 : 0;
    },
    async nodes(tag) {
      return nodes.filter((n) => n.tags.includes(tag)).map((n) => n.uuid);
    },
    async values(tag, { ident }) {
      const name = ident.slice(3);
      return nodes
        .filter((n) => (tag === null || n.tags.includes(tag)) && name in n.props)
        .map((n) => [n.uuid, n.props[name] ?? null]);
    },
    async names(tag, property) {
      const has = (n: Node) =>
        tag !== null ? n.tags.includes(tag) : property !== null && property.ident.slice(3) in n.props;
      return nodes.filter(has).map((n) => [n.uuid, `Title ${n.uuid}`]);
    },
    async links(tag, { ident }) {
      const name = ident.slice(3);
      return nodes
        .filter((n) => (tag === null || n.tags.includes(tag)) && n.links?.[name])
        .map((n) => [n.uuid, n.links?.[name] as string]);
    },
    async write(uuid, { ident }, value) {
      writes.push([uuid, ident, value]);
      const node = nodes.find((n) => n.uuid === uuid) as Node;
      if (value === null) delete node.props[ident.slice(3)];
      else node.props[ident.slice(3)] = value;
    },
    async removeLeftovers() {
      return 0;
    },
  };
  return { port, writes, nodes };
}

const NOW = new Date(2026, 10, 17, 9, 0).getTime();
const run = (lines: string[], port: GraphPort) => runRules(parseRules(lines).rules, port, NOW);

describe("formula rules", () => {
  const properties = { Quantity: "number", "Unit price": "number", Total: "number", Note: "default" };
  const nodes = (): Node[] => [
    { uuid: "a", tags: ["Purchase"], props: { Quantity: 3, "Unit price": 4.5, Note: "n" } },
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
      expect.stringMatching(/Note.*Text.*number/),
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
    expect(result?.error).toMatch(/Amount.*Node/);
  });

  it("requires a Number target", async () => {
    const { port } = fakeGraph(nodes(), { ...properties, Label: "default" });
    const [result] = await run(["Account.Label = sum(Transaction.Amount via Account)"], port);
    expect(result?.error).toMatch(/Label.*Number/);
  });
});

describe("runRules", () => {
  it("keeps going after a rule fails", async () => {
    const { port, writes } = fakeGraph([{ uuid: "a", tags: ["Purchase"], props: { Quantity: 2 } }], {
      Quantity: "number",
      Double: "number",
    });
    const results = await run(["Purchase.Nope = Quantity", "Purchase.Double = Quantity * 2"], port);
    expect(results[0]?.error).not.toBeNull();
    expect(writes).toEqual([["a", ":p/Double", 4]]);
  });
});

describe("typed results", () => {
  const properties = {
    Amount: "number",
    Kind: "default",
    Big: "checkbox",
    Due: "date",
    Review: "date",
    Stamp: "datetime",
    Labels: "default many",
    Shout: "default many",
    Account: "node",
  };
  const nodes = (): Node[] => [
    {
      uuid: "a",
      tags: ["T"],
      props: {
        Amount: -5,
        Due: dateValue(new Date(2026, 10, 20).getTime(), false),
        Labels: ["b", "a"],
        Account: "Checking",
      },
    },
    { uuid: "b", tags: ["T"], props: { Amount: 500, Kind: "Income", Big: true, Shout: ["A", "B"] } },
  ];

  it("stores text, checkbox, date and list results", async () => {
    const { port, writes } = fakeGraph(nodes(), properties);
    const results = await run(
      [
        'T.Kind = if(Amount < 0, "Expense", "Income")',
        "T.Big = abs(Amount) >= 100",
        "T.Review = Due + 14",
        "T.Stamp = now()",
        "T.Shout = map(sort(Labels), upper(value))",
        'T.Kind = if(Account == "Checking", "From checking", "Other")',
      ],
      port,
    );
    expect(results.map((r) => r.error)).toEqual([null, null, null, null, null, null]);
    expect(writes).toEqual([
      ["a", ":p/Kind", "Expense"],
      ["a", ":p/Big", false],
      ["a", ":p/Review", dateValue(new Date(2026, 11, 4).getTime(), false)],
      ["a", ":p/Stamp", dateValue(NOW, true)],
      ["b", ":p/Stamp", dateValue(NOW, true)],
      ["a", ":p/Shout", ["A", "B"]],
      ["b", ":p/Shout", null],
      ["a", ":p/Kind", "From checking"],
      ["b", ":p/Kind", null],
    ]);
  });

  it("rejects a result that does not fit the target type", async () => {
    const { port, writes } = fakeGraph(nodes(), properties);
    const results = await run(
      ["T.Big = Amount", "T.Amount2 = 1", "T.Labels = Amount", "T.Account = Kind"],
      port,
    );
    expect(results.map((r) => r.error)).toEqual([
      expect.stringMatching(/Big.*Checkbox.*number/),
      expect.stringMatching(/not found/),
      expect.stringMatching(/Labels.*Text list.*number/),
      expect.stringMatching(/Account.*must have type/),
    ]);
    expect(writes).toEqual([]);
  });
});

describe("formulas kept on a property", () => {
  const properties = {
    Quantity: "number",
    "Unit price": "number",
    Total: "number",
    Amount: "number",
    Account: "node",
    Balance: "number",
  };
  const runOn = (entries: Array<[string, string]>, port: GraphPort) =>
    runRules(propertyRules(entries).rules, port, NOW);

  it("computes every node that has an input, whatever its tag, and clears the others", async () => {
    const { port, writes } = fakeGraph(
      [
        { uuid: "a", tags: ["Purchase"], props: { Quantity: 3, "Unit price": 4.5 } },
        { uuid: "b", tags: ["Other"], props: { Quantity: 2, "Unit price": 5, Total: 10 } },
        { uuid: "c", tags: [], props: { Quantity: 2 } },
        { uuid: "d", tags: [], props: { Total: 7 } },
      ],
      properties,
    );
    const [result] = await runOn([["Total", "= Quantity * Unit price"]], port);
    expect(writes).toEqual([
      ["a", ":p/Total", 13.5],
      ["d", ":p/Total", null],
    ]);
    expect(result).toMatchObject({ text: "Total = Quantity * Unit price", error: null });
  });

  it("rejects a formula without an input property", async () => {
    const { port } = fakeGraph([], properties);
    const [result] = await runOn([["Total", "= 1 + 1"]], port);
    expect(result?.error).toBe("A formula on a property needs at least one input property");
  });

  it("rolls up onto the linked nodes and clears nodes nothing links to", async () => {
    const { port, writes } = fakeGraph(
      [
        { uuid: "acc", tags: ["Account"], props: {} },
        { uuid: "old", tags: ["Account"], props: { Balance: 5 } },
        { uuid: "t1", tags: ["Transaction"], props: { Amount: 5 }, links: { Account: "acc" } },
        { uuid: "t2", tags: ["Transaction"], props: { Amount: 5 }, links: { Account: "acc" } },
      ],
      properties,
    );
    await runOn([["Balance", "= sum(Transaction.Amount via Account)"]], port);
    expect(writes).toEqual([
      ["acc", ":p/Balance", 10],
      ["old", ":p/Balance", null],
    ]);
  });
});

describe("the node name in a formula", () => {
  const properties = { Quantity: "number", Label: "default" };
  const nodes = (): Node[] => [
    { uuid: "a", tags: ["Purchase"], props: { Quantity: 3 } },
    { uuid: "b", tags: [], props: { Quantity: 1 } },
  ];
  it("is read with name() in a tag rule", async () => {
    const { port, writes } = fakeGraph(nodes(), properties);
    await run(['Purchase.Label = name() + " x" + Quantity'], port);
    expect(writes).toEqual([["a", ":p/Label", "Title a x3"]]);
  });
  it("is read with name() in a formula kept on the property", async () => {
    const { port, writes } = fakeGraph(nodes(), properties);
    await runRules(propertyRules([["Label", "= upper(name()) + Quantity"]]).rules, port, NOW);
    expect(writes).toEqual([
      ["a", ":p/Label", "TITLE A3"],
      ["b", ":p/Label", "TITLE B1"],
    ]);
  });
});

describe("URL results", () => {
  it("stores text in a URL property", async () => {
    const { port, writes } = fakeGraph([{ uuid: "a", tags: ["Project"], props: {} }], { Folder: "url" });
    const [result] = await run(['Project.Folder = "http://pc:8000/" + encode(name())'], port);
    expect(result?.error).toBeNull();
    expect(writes).toEqual([["a", ":p/Folder", "http://pc:8000/Title%20a"]]);
  });
});

describe("a write the user undid", () => {
  const setup = () =>
    fakeGraph([{ uuid: "a", tags: ["Purchase"], props: { Quantity: 2, Double: 4 } }], {
      Quantity: "number",
      Double: "number",
    });
  const rules = parseRules(["Purchase.Double = Quantity * 2"]).rules;

  it("is not written again until the guard is cleared", async () => {
    const { port, writes, nodes } = setup();
    const guard = createUndoGuard();
    (nodes[0] as Node).props["Quantity"] = 5;
    expect((await runRules(rules, port, NOW, guard))[0]).toMatchObject({ written: 1, held: 0 });
    expect(writes).toEqual([["a", ":p/Double", 10]]);

    (nodes[0] as Node).props["Double"] = 4; // undo puts the old result back; the input is still 5
    expect((await runRules(rules, port, NOW, guard))[0]).toMatchObject({ written: 0, held: 1 });
    expect(writes).toHaveLength(1);

    guard.clear();
    expect((await runRules(rules, port, NOW, guard))[0]).toMatchObject({ written: 1, held: 0 });
    expect((nodes[0] as Node).props["Double"]).toBe(10);
  });

  it("is written again as soon as an input changes", async () => {
    const { port, nodes } = setup();
    const guard = createUndoGuard();
    (nodes[0] as Node).props["Quantity"] = 5;
    await runRules(rules, port, NOW, guard);
    (nodes[0] as Node).props["Double"] = 4;
    (nodes[0] as Node).props["Quantity"] = 6;
    expect((await runRules(rules, port, NOW, guard))[0]).toMatchObject({ written: 1, held: 0 });
    expect((nodes[0] as Node).props["Double"]).toBe(12);
  });

  it("leaves the undo of the input alone: nothing to write, nothing held", async () => {
    const { port, nodes } = setup();
    const guard = createUndoGuard();
    (nodes[0] as Node).props["Quantity"] = 5;
    await runRules(rules, port, NOW, guard);
    (nodes[0] as Node).props["Double"] = 4;
    await runRules(rules, port, NOW, guard);
    (nodes[0] as Node).props["Quantity"] = 2;
    expect((await runRules(rules, port, NOW, guard))[0]).toMatchObject({ written: 0, held: 0 });
  });

  it("treats a removed result the same way", async () => {
    const { port, nodes } = fakeGraph([{ uuid: "a", tags: ["Purchase"], props: { Quantity: 2 } }], {
      Quantity: "number",
      Double: "number",
    });
    const guard = createUndoGuard();
    await runRules(rules, port, NOW, guard);
    delete (nodes[0] as Node).props["Double"];
    expect((await runRules(rules, port, NOW, guard))[0]).toMatchObject({ written: 0, held: 1 });
  });
});

describe("cleanLeftovers", () => {
  it("cleans each Text or URL target once and skips other types and unknown properties", async () => {
    const { port } = fakeGraph([], { Size: "default", Folder: "url", Total: "number" });
    const cleaned: string[] = [];
    port.removeLeftovers = async ({ ident }) => {
      cleaned.push(ident);
      return 2;
    };
    const { rules } = parseRules([
      'Item.Size = "a"',
      'Other.Size = "b"',
      'Item.Folder = "http://x"',
      "Item.Total = 1",
      'Item.Missing = "c"',
    ]);
    expect(await cleanLeftovers(rules, port)).toBe(4);
    expect(cleaned).toEqual([":p/Size", ":p/Folder"]);
  });
});

describe("cachedPort", () => {
  const properties = { Quantity: "number", Price: "number", Total: "number", Size: "default" };
  const lines = ["Item.Total = Quantity * Price", 'Item.Size = if(Total > 30, "Large", "Small")'];
  const nodes = (): Node[] => [{ uuid: "a", tags: ["Item"], props: { Quantity: 10, Price: 4.5 } }];

  function counted(port: GraphPort) {
    const calls: string[] = [];
    const wrapped = { ...port };
    for (const name of ["properties", "tagCount", "nodes", "values", "names", "links"] as const) {
      const inner = port[name] as (...args: unknown[]) => Promise<unknown>;
      (wrapped[name] as unknown) = (...args: unknown[]) => {
        calls.push(`${name} ${JSON.stringify(args)}`);
        return inner(...args);
      };
    }
    return { port: wrapped, calls };
  }

  it("asks the graph once for each lookup, and again for a property after a write to it", async () => {
    const graph = fakeGraph(nodes(), properties);
    const { port, calls } = counted(graph.port);
    await run(lines, cachedPort(port));
    expect(graph.nodes[0]?.props).toMatchObject({ Total: 45, Size: "Large" });
    const count = (start: string) => calls.filter((call) => call.startsWith(start)).length;
    expect(count("tagCount")).toBe(1);
    expect(count("nodes")).toBe(1);
    expect(count('properties ["Total"]')).toBe(1);
    // read before the first rule wrote it, and again by the second rule
    expect(count('values ["Item",{"ident":":p/Total"')).toBe(2);
    expect(count('values ["Item",{"ident":":p/Quantity"')).toBe(1);
  });

  it("gives the same results as the graph itself", async () => {
    const plain = fakeGraph(nodes(), properties);
    const cached = fakeGraph(nodes(), properties);
    await run(lines, plain.port);
    await run(lines, cachedPort(cached.port));
    expect(cached.writes).toEqual(plain.writes);
  });

  it("lists the properties the rules asked for", async () => {
    const port = cachedPort(fakeGraph(nodes(), properties).port);
    await run(lines, port);
    expect(
      port
        .seen()
        .map((info) => info.ident)
        .sort(),
    ).toEqual([":p/Price", ":p/Quantity", ":p/Size", ":p/Total"]);
  });

  it("keeps properties and tags by title from pass to pass when given a schema, and nothing else", async () => {
    const graph = fakeGraph(nodes(), properties);
    const { port, calls } = counted(graph.port);
    const schema = new Map();
    await run(lines, cachedPort(port, schema));
    const first = calls.length;
    await run(lines, cachedPort(port, schema));
    const second = calls.slice(first);
    expect(second.some((call) => call.startsWith("properties") || call.startsWith("tagCount"))).toBe(false);
    expect(second.some((call) => call.startsWith("values"))).toBe(true);
    // the properties are still listed for a pass that found them all in the schema
    const again = cachedPort(port, schema);
    await run(lines, again);
    expect(again.seen()).toHaveLength(4);
  });
});
