import { describe, expect, it } from "vitest";
import { cachedPort, type GraphPort, type LinkMemory, type PropertyInfo, runRules } from "./engine";
import { parseRules, propertyRules, type Rule } from "./rules";
import type { Value } from "./values";

// A pass over changed nodes must leave the graph as a pass over everything does. The tests here run
// both on copies of one graph after each change and compare every stored value.

type Node = { uuid: string; title: string; tags: string[]; props: Record<string, Value> };

/** Property titles and types. A "node" property holds the uuid of the linked node. */
const TYPES: Record<string, string> = {
  Quantity: "number",
  Price: "number",
  Total: "number",
  Size: "default",
  Label: "default",
  Where: "default",
  Place: "node",
  Belongs: "node",
  Sum: "number",
  Count: "number",
  Status: "default",
  Double: "number",
  Linked: "number",
  Note: "default",
  Check: "default",
};

function graphOf(nodes: Node[]) {
  let queries = 0;
  const written = new Set<string>();
  const info = (title: string): PropertyInfo => ({
    ident: `:p/${title}`,
    type: TYPES[title] ?? "",
    many: false,
  });
  const titleOf = (ident: string) => ident.slice(3);
  const within = (only: string[] | undefined) => (n: Node) => only === undefined || only.includes(n.uuid);
  const tagged = (tag: string | null) => (n: Node) => tag === null || n.tags.includes(tag);
  const port: GraphPort = {
    async properties(title) {
      queries++;
      return title in TYPES ? [info(title)] : [];
    },
    async tagCount(title) {
      queries++;
      return ["Item", "Order", "Place"].includes(title) ? 1 : 0;
    },
    async nodes(tag, only) {
      queries++;
      return nodes
        .filter(tagged(tag))
        .filter(within(only))
        .map((n) => n.uuid);
    },
    async values(tag, { ident, type }, only) {
      queries++;
      const name = titleOf(ident);
      return nodes
        .filter(tagged(tag))
        .filter(within(only))
        .filter((n) => name in n.props)
        .flatMap((n): Array<[string, Value]> => {
          if (type !== "node") return [[n.uuid, n.props[name] ?? null]];
          // a Node property reads as the linked node's name; a link to a deleted node reads as nothing
          const linked = nodes.find((other) => other.uuid === n.props[name]);
          return linked ? [[n.uuid, linked.title]] : [];
        });
    },
    async names(tag, property, only) {
      queries++;
      const has = (n: Node) =>
        tag !== null ? n.tags.includes(tag) : property !== null && titleOf(property.ident) in n.props;
      return nodes
        .filter(has)
        .filter(within(only))
        .map((n) => [n.uuid, n.title]);
    },
    async links(tag, { ident }, only, side = "source") {
      queries++;
      const name = titleOf(ident);
      return nodes
        .filter(tagged(tag))
        .filter(
          (n) => typeof n.props[name] === "string" && nodes.some((other) => other.uuid === n.props[name]),
        )
        .map((n): [string, string] => [n.uuid, n.props[name] as string])
        .filter(
          ([source, linked]) => only === undefined || only.includes(side === "target" ? linked : source),
        );
    },
    async write(uuid, { ident }, value) {
      const node = nodes.find((n) => n.uuid === uuid);
      if (!node) throw new Error(`write to a missing node ${uuid}`);
      written.add(uuid);
      if (value === null) delete node.props[titleOf(ident)];
      else node.props[titleOf(ident)] = value;
    },
    async removeLeftovers() {
      return 0;
    },
  };
  return { port, nodes, written, queries: () => queries };
}

const RULES: Rule[] = [
  ...parseRules([
    // reads a result of a rule further down: settles through the pass that the write starts
    'Order.Status = if(Sum > 60, "Big", "Small")',
    "Item.Total = Quantity * Price",
    'Item.Size = if(Total > 30, "Large", "Small")',
    'Item.Label = name() + " x" + Quantity',
    'Item.Where = "at " + Place',
    "Order.Sum = sum(Item.Total via Belongs)",
    "Order.Count = count(Item via Belongs)",
    // fails as a whole while one node holds text in Note that is not a number
    'Item.Check = if(number(Note) > 3, "high", "low")',
  ]).rules,
  ...propertyRules([
    ["Double", "= Quantity * 2"],
    ["Linked", "= count(Item via Belongs)"],
  ]).rules,
];
const NOW = new Date(2026, 11, 17, 9, 0).getTime();

function sample(): Node[] {
  const nodes: Node[] = [];
  for (let i = 0; i < 3; i++) nodes.push({ uuid: `o${i}`, title: `Order ${i}`, tags: ["Order"], props: {} });
  for (let i = 0; i < 2; i++) nodes.push({ uuid: `p${i}`, title: `Shelf ${i}`, tags: [], props: {} });
  for (let i = 0; i < 8; i++)
    nodes.push({
      uuid: `i${i}`,
      title: `Item ${i}`,
      tags: ["Item"],
      props: {
        Quantity: 1 + (i % 4),
        Price: 2.5 + i * 3,
        Belongs: `o${i % 3}`,
        ...(i < 4 ? { Place: `p${i % 2}` } : {}),
      },
    });
  nodes.push({ uuid: "x0", title: "Loose", tags: [], props: { Quantity: 5 } });
  return nodes;
}

/** Passes over everything until one writes nothing, as the plugin does at start. */
async function settleFull(nodes: Node[], memory: LinkMemory = new Map()) {
  for (let pass = 0; pass < 10; pass++) {
    const results = await runRules(RULES, cachedPort(graphOf(nodes).port), NOW, undefined, memory);
    if (results.every((r) => r.written === 0)) return results;
  }
  throw new Error("did not settle");
}

/**
 * Passes over changed nodes, as the plugin does after a change: the first for the nodes the app
 * reports, each next one for the nodes the pass before wrote, until one writes nothing.
 */
async function settleTargeted(nodes: Node[], changed: string[], memory: LinkMemory, failed: Set<string>) {
  let dirty = new Set(changed);
  let queries = 0;
  for (let pass = 0; pass < 10; pass++) {
    const graph = graphOf(nodes);
    const results = await runRules(RULES, cachedPort(graph.port), NOW, undefined, memory, { dirty, failed });
    queries += graph.queries();
    failed.clear();
    for (const r of results) if (r.error !== null) failed.add(r.text);
    if (results.every((r) => r.written === 0)) return { results, queries };
    dirty = new Set(graph.written);
  }
  throw new Error("did not settle");
}

const copy = (nodes: Node[]): Node[] => structuredClone(nodes);
const errorsOf = (results: Array<{ text: string; error: string | null }>) =>
  results.filter((r) => r.error !== null).map((r) => `${r.text}: ${r.error}`);

/** One change to the graph, as a user makes it; gives the nodes the app would report. */
type Change = (nodes: Node[]) => string[];
const node = (nodes: Node[], uuid: string) => nodes.find((n) => n.uuid === uuid) as Node;
const set =
  (uuid: string, name: string, value: Value): Change =>
  (nodes) => {
    if (value === null) delete node(nodes, uuid).props[name];
    else node(nodes, uuid).props[name] = value;
    return [uuid];
  };
const rename =
  (uuid: string, title: string): Change =>
  (nodes) => {
    node(nodes, uuid).title = title;
    return [uuid];
  };
const remove =
  (uuid: string): Change =>
  (nodes) => {
    nodes.splice(
      nodes.findIndex((n) => n.uuid === uuid),
      1,
    );
    return [uuid];
  };
const retag =
  (uuid: string, tags: string[]): Change =>
  (nodes) => {
    node(nodes, uuid).tags = tags;
    return [uuid];
  };
const add =
  (fresh: Node): Change =>
  (nodes) => {
    nodes.push(structuredClone(fresh));
    return [fresh.uuid];
  };

/** Applies the changes one by one; after each, a targeted and a full recalculation must agree. */
async function follow(changes: Change[]) {
  const targeted = sample();
  const memory: LinkMemory = new Map();
  const failed = new Set<string>();
  await settleFull(targeted, memory);
  let queries = 0;
  for (const [index, change] of changes.entries()) {
    const full = copy(targeted);
    change(full);
    const fullResults = await settleFull(full);
    const ran = await settleTargeted(targeted, change(targeted), memory, failed);
    queries += ran.queries;
    expect(targeted, `after change ${index}`).toEqual(full);
    expect(errorsOf(ran.results), `problems after change ${index}`).toEqual(errorsOf(fullResults));
  }
  return { nodes: targeted, queries };
}

describe("a pass over changed nodes", () => {
  it("computes a changed input, the results that read it and the rollup above", async () => {
    const { nodes } = await follow([set("i0", "Quantity", 50)]);
    expect(node(nodes, "i0").props).toMatchObject({
      Total: 125,
      Size: "Large",
      Label: "Item 0 x50",
      Double: 100,
    });
    expect(node(nodes, "o0").props).toMatchObject({ Sum: 125 + 46 + 61.5, Count: 3, Status: "Big" });
  });

  it("follows a source that moves to another node, for every rollup over that link", async () => {
    const { nodes } = await follow([set("i0", "Belongs", "o1")]);
    expect(node(nodes, "o0").props).toMatchObject({ Count: 2, Linked: 2 });
    expect(node(nodes, "o1").props).toMatchObject({ Count: 4, Linked: 4 });
    await follow([set("i0", "Belongs", "o1"), set("i0", "Belongs", "o2"), set("i0", "Belongs", null)]);
  });

  it("follows a deleted source, a source that loses its tag and one that gains it", async () => {
    await follow([remove("i3"), retag("i4", []), retag("i4", ["Item"])]);
    await follow([
      add({ uuid: "n1", title: "New", tags: ["Item"], props: { Quantity: 2, Price: 10, Belongs: "o2" } }),
    ]);
  });

  it("follows a renamed node: its own name and the nodes that read it through a Node property", async () => {
    const { nodes } = await follow([rename("i1", "Pen"), rename("p0", "Cellar")]);
    expect(node(nodes, "i1").props["Label"]).toBe("Pen x2");
    expect(node(nodes, "i0").props["Where"]).toBe("at Cellar");
    expect(node(nodes, "i2").props["Where"]).toBe("at Cellar");
  });

  it("puts back a result changed by hand, on a source and on a rollup target", async () => {
    await follow([
      set("i2", "Total", 1),
      set("o1", "Sum", 1),
      set("o1", "Sum", null),
      set("x0", "Double", null),
    ]);
  });

  it("covers nodes without a tag for a formula kept on a property", async () => {
    const { nodes } = await follow([
      set("x0", "Quantity", 9),
      add({ uuid: "x1", title: "t", tags: [], props: { Quantity: 1 } }),
    ]);
    expect(node(nodes, "x0").props["Double"]).toBe(18);
    expect(node(nodes, "x1").props["Double"]).toBe(2);
  });

  it("reports a rule that starts to fail, leaves its results alone, and computes it again once repaired", async () => {
    const { nodes } = await follow([
      set("i5", "Note", "5"),
      // one node fails: the rule writes nothing, here or on any other node
      set("i5", "Note", "abc"),
      set("i6", "Note", "9"),
      set("i5", "Note", "1"),
    ]);
    expect(node(nodes, "i5").props["Check"]).toBe("low");
    expect(node(nodes, "i6").props["Check"]).toBe("high");
  });

  it("asks far less of the graph than a pass over everything", async () => {
    const full = graphOf(sample());
    await runRules(RULES, full.port, NOW);
    const { queries } = await follow([set("x0", "Quantity", 6)]);
    expect(queries).toBeLessThan(full.queries());
  });

  it("agrees with a pass over everything through 400 random changes", async () => {
    let seed = 20261217;
    const random = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return Math.floor((seed / 2147483648) * n);
    };
    const pick = <T>(items: T[]): T => items[random(items.length)] as T;
    let fresh = 0;
    const live = sample();
    const changes: Change[] = [];
    for (let step = 0; step < 400; step++) {
      const items = live.filter((n) => n.uuid.startsWith("i") || n.uuid.startsWith("n"));
      const orders = live.filter((n) => n.uuid.startsWith("o"));
      const places = live.filter((n) => n.uuid.startsWith("p"));
      const options: Change[] = [
        set(pick(items).uuid, "Quantity", random(9)),
        set(pick(items).uuid, "Price", random(40) / 2),
        set(pick(items).uuid, "Belongs", pick(orders).uuid),
        set(pick(items).uuid, "Place", pick(places).uuid),
        set(pick(items).uuid, "Belongs", null),
        set(pick(items).uuid, "Quantity", null),
        set(pick(items).uuid, "Total", random(5)),
        set(pick(orders).uuid, "Sum", random(5)),
        set(pick(orders).uuid, "Count", null),
        set(pick(items).uuid, "Note", pick(["1", "7", "abc", null])),
        rename(pick(items).uuid, `Renamed ${step}`),
        rename(pick(places).uuid, `Place ${step}`),
        retag(pick(items).uuid, random(2) ? ["Item"] : []),
        retag(pick(orders).uuid, random(3) ? ["Order"] : []),
        add({
          uuid: `n${fresh++}`,
          title: `Fresh ${step}`,
          tags: ["Item"],
          props: { Quantity: random(5), Price: 3, Belongs: pick(orders).uuid },
        }),
        ...(items.length > 4 ? [remove(pick(items).uuid)] : []),
        ...(orders.length > 2 ? [remove(pick(orders).uuid)] : []),
      ];
      const change = pick(options);
      change(live);
      changes.push(change);
    }
    await follow(changes);
  });
});
