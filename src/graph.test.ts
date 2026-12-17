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
      async updateBlock(...args) {
        calls.push(["update", ...args]);
      },
      async removeBlock(...args) {
        calls.push(["removeBlock", ...args]);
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
    expect(scalar.queries[0]).not.toContain(":logseq.property/value");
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
    const { port, queries } = sdk([[/:block\/title ""\) \?name/, [["u1", "Notebook"]]]]);
    expect(await port.names("Item", null)).toEqual([["u1", "Notebook"]]);
    expect(await port.names(null, prop("number"))).toEqual([["u1", "Notebook"]]);
    expect(queries[0]).toContain('"Item"');
    expect(queries[1]).toContain(":user.property/P-x");
  });

  describe("a Text or URL result", () => {
    const U = "63211ada-94a4-4e3d-bc0c-78b33e1bc06e";
    it("is written into the node's own value block, as a hand edit does", async () => {
      for (const type of ["default", "url"]) {
        const { port, calls, queries } = sdk([[/:block\/parent \?v-self\) \?n/, [["value-1"]]]]);
        await port.write(U, prop(type), "new text");
        expect(calls).toEqual([["update", "value-1", "new text"]]);
        // Only a value block that belongs to this node: a shared choice must not be renamed.
        expect(queries[0]).toContain(":logseq.property/created-from-property");
        expect(queries[0]).toContain("[(missing? $ ?v :block/closed-value-property)]");
        // ?n is the parent of the value block: it must be this node.
        expect(queries[0]).toContain("[(= ?n ?node)]");
      }
    });

    it("is set as a property when the node has no value block yet", async () => {
      const { port, calls } = sdk([]);
      await port.write(U, prop("default"), "first");
      expect(calls).toEqual([["set", U, ":user.property/P-x", "first"]]);
    });

    it("does not look for a value block for other types or for lists", async () => {
      const { port, calls, queries } = sdk([[/:block\/parent \?n/, [["value-1"]]]]);
      await port.write(U, prop("number"), 3);
      await port.write(U, prop("default", true), ["a"]);
      expect(queries).toEqual([]);
      expect(calls.map(([kind]) => kind)).toEqual(["set", "remove", "set"]);
    });
  });

  describe("removeLeftovers", () => {
    it("removes value blocks of the property that no node points to, and counts them", async () => {
      const { port, calls, queries } = sdk([[/created-from-property/, [["old-1"], ["old-2"]]]]);
      expect(await port.removeLeftovers(prop("default"))).toBe(2);
      expect(calls).toEqual([
        ["removeBlock", "old-1"],
        ["removeBlock", "old-2"],
      ]);
      expect(queries[0]).toContain("(not [?n :user.property/P-x ?v])");
      // A block with children may hold something the user put there.
      expect(queries[0]).toContain("(not [_ :block/parent ?v])");
      expect(queries[0]).toContain("[(missing? $ ?v :block/closed-value-property)]");
    });
  });
});

describe("plainBlocks", () => {
  const A = "6b23c583-dbbe-49b9-98ba-0a2e23b24da8";
  const B = "6b23c582-4f3e-41fa-9052-d02e19cf0dd2";
  const used: PropertyInfo[] = [
    { ident: ":user.property/Quantity-a", type: "number", many: false },
    { ident: ":user.property/Belongs-b", type: "node", many: false },
  ];

  it("is true when every block is ordinary", async () => {
    const { port, queries } = sdk([[/:block\/uuid/, [[A]]]]);
    expect(await port.plainBlocks([A, B], used)).toBe(true);
    const [query = "", second = ""] = queries;
    expect(query).toContain(`[?b :block/uuid #uuid "${A}"]`);
    expect(second).toContain(`[?b :block/uuid #uuid "${B}"]`);
    // tags other than Page and Journal, property values, the rules page and property pages
    expect(query).toContain(":logseq.class/Page");
    expect(query).toContain(":logseq.class/Journal");
    expect(query).toContain("[(missing? $ ?b :logseq.property/created-from-property)]");
    expect(query).toContain(JSON.stringify(RULES_PAGE));
    expect(query).toContain("(not [?pg :logseq.property/type _])");
    // the rules' properties, and a node that a rule's Node property points to
    expect(query).toContain("[(missing? $ ?b :user.property/Quantity-a)]");
    expect(query).toContain("[(missing? $ ?b :user.property/Belongs-b)]");
    expect(query).toContain("(not [_ :user.property/Belongs-b ?b])");
    expect(query).not.toContain("(not [_ :user.property/Quantity-a ?b])");
  });

  it("is false when a block is not ordinary or is gone", async () => {
    const { port } = sdk([[new RegExp(A), [[A]]]]);
    expect(await port.plainBlocks([A, B], used)).toBe(false);
  });
});

describe("queries limited to changed nodes", () => {
  const A = "6b23c583-dbbe-49b9-98ba-0a2e23b24da8";
  const B = "6b23c582-4f3e-41fa-9052-d02e19cf0dd2";
  const among = (v: string) => `(or [${v} :block/uuid #uuid "${A}"] [${v} :block/uuid #uuid "${B}"]) `;

  it("limit nodes, values, names and links to the given nodes, before anything is read from them", async () => {
    const { port, queries } = sdk([]);
    await port.nodes("Item", [A, B]);
    await port.values("Item", prop("number"), [A, B]);
    await port.values(null, prop("checkbox"), [A, B]);
    await port.names("Item", null, [A, B]);
    await port.links("Item", prop("node"), [A, B]);
    for (const query of queries) expect(query).toContain(among("?b"));
    // Without a tag the nodes come first; with one, right after the tag is found.
    expect(queries[2]).toContain(`:where ${among("?b")}`);
    expect(queries[0]).toContain(`[?t :block/title "Item"] ${among("?b")}[?b :block/tags ?t]`);
    expect(queries).toHaveLength(5);
  });

  it("limit links by the linked node when asked", async () => {
    const { port, queries } = sdk([]);
    await port.links(null, prop("node"), [A, B], "target");
    expect(queries[0]).toContain(`:where ${among("?l")}`);
    expect(queries[0]).toContain(":logseq.property/deleted-at");
  });

  it("ask nothing for no nodes", async () => {
    const { port, queries } = sdk([]);
    expect(await port.nodes("Item", [])).toEqual([]);
    expect(await port.values("Item", prop("number"), [])).toEqual([]);
    expect(await port.names("Item", null, [])).toEqual([]);
    expect(await port.links("Item", prop("node"), [], "target")).toEqual([]);
    expect(await port.holdsRuleText([])).toBe(false);
    expect(await port.owners([])).toEqual([]);
    expect(queries).toEqual([]);
  });

  it("leave the queries of a pass over everything as they were", async () => {
    const { port, queries } = sdk([]);
    await port.nodes("Item");
    await port.links("Item", prop("node"));
    expect(queries.join(" ")).not.toContain("(or [");
  });

  it("holdsRuleText looks for the rules page, a property's page, a property and a tag", async () => {
    const { port, queries, answers } = sdk([]);
    expect(await port.holdsRuleText([A, B])).toBe(false);
    answers.push([/or-join/, [[A]]]);
    expect(await port.holdsRuleText([A, B])).toBe(true);
    const [query = ""] = queries;
    expect(query).toContain(among("?b"));
    expect(query).toContain(`[?b :block/title ${JSON.stringify(RULES_PAGE)}]`);
    expect(query).toContain("[?b :logseq.property/type _]");
    expect(query).toContain(":logseq.class/Tag");
    expect(query).toContain("[?pg :logseq.property/type _]");
  });

  it("owners gives the nodes that hold the blocks as values", async () => {
    const { port, queries } = sdk([[/created-from-property/, [[B]]]]);
    expect(await port.owners([A])).toEqual([B]);
    expect(queries[0]).toContain(`[?v :block/uuid #uuid "${A}"]`);
    expect(queries[0]).toContain("[(get-else $ ?v :block/parent ?v-self) ?n]");
  });
});

describe("queries on a large graph", () => {
  const A = "6b23c583-dbbe-49b9-98ba-0a2e23b24da8";
  const B = "6b23c582-4f3e-41fa-9052-d02e19cf0dd2";
  const used: PropertyInfo[] = [{ ident: ":user.property/Belongs-b", type: "node", many: false }];

  async function everyQuery() {
    const { port, queries } = sdk([]);
    for (const only of [undefined, [A, B]]) {
      await port.nodes("Item", only);
      await port.values("Item", prop("number"), only);
      await port.values(null, prop("checkbox"), only);
      await port.names("Item", null, only);
      await port.names(null, prop("node"), only);
      await port.links("Item", prop("node"), only);
      await port.links(null, prop("node"), only, "target");
    }
    await port.properties("Total");
    await port.tagCount("Item");
    await port.plainBlocks([A, B], used);
    await port.holdsRuleText([A, B]);
    await port.owners([A, B]);
    await port.write(A, prop("default"), "text");
    await port.removeLeftovers(prop("default"));
    await port.ruleLines();
    await port.propertyFormulas();
    return queries;
  }

  // Datascript looks a pattern up in an index only when it holds a constant, or when the variable it
  // shares with earlier clauses has exactly one value. Otherwise it reads every datom of the attribute.
  // These attributes are on every block, so such a pattern costs time in proportion to the graph, in the
  // one database worker that also serves the editor (T28). Attributes of a found node are read with
  // get-else and missing? instead.
  it("never join through an attribute that every block has", async () => {
    const allowed = [
      // one rules page, found by its title
      "[?b :block/parent ?p]",
      // read once per pass over everything, after the properties are found
      "[?b :block/page ?p]",
      // only on the command, for the leftovers of versions before 1.0.1
      "[_ :block/parent ?v]",
    ];
    const everyBlock = /\[(\?\w+|_) :block\/(uuid|title|page|parent|order) (\?\w+|_)\]/g;
    for (const query of await everyQuery())
      expect((query.match(everyBlock) ?? []).filter((pattern) => !allowed.includes(pattern))).toEqual([]);
  });

  it("find the properties before the blocks on their pages", async () => {
    const { port, queries } = sdk([]);
    await port.propertyFormulas();
    expect(queries[0]).toMatch(/:where \[\?p :logseq\.property\/type _\]/);
  });

  it("check each block on its own, so that every lookup goes through the index", async () => {
    const { port, queries } = sdk([[/:block\/uuid/, [[A]]]]);
    expect(await port.plainBlocks([A, B], used)).toBe(true);
    expect(queries).toHaveLength(2);
    expect(queries[0]).toContain(`[?b :block/uuid #uuid "${A}"]`);
    expect(queries[0]).not.toContain(B);
  });

  it("stop at the first block that is not ordinary, and do not check long lists", async () => {
    const { port, queries } = sdk([]);
    expect(await port.plainBlocks([A, B], used)).toBe(false);
    expect(queries).toHaveLength(1);
    const many = Array.from({ length: 11 }, (_, n) => `6b23c583-dbbe-49b9-98ba-0000000000${10 + n}`);
    expect(await port.plainBlocks(many, used)).toBe(false);
    expect(queries).toHaveLength(1);
  });
});
