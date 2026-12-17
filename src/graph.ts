import { BLOCK_VALUED, type GraphPort, type PropertyInfo } from "./engine";
import { dateValue, formatDate, isDate, type Value } from "./values";

export const RULES_PAGE = "Plugin settings: Computed properties";

/** The host calls the plugin makes. src/index.ts passes the SDK; tests pass fakes. */
export interface HostSdk {
  query(text: string): Promise<unknown[]>;
  setProperty(uuid: string, ident: string, value: unknown): Promise<unknown>;
  removeProperty(uuid: string, ident: string): Promise<unknown>;
  /** Replaces the text of a block. */
  updateBlock(uuid: string, text: string): Promise<unknown>;
  removeBlock(uuid: string): Promise<unknown>;
  /** Creates the journal page for a local date-time string such as 2026-12-25T12:00:00. */
  createJournal(localNoon: string): Promise<unknown>;
}

export type Graph = GraphPort & {
  /** Text and uuid of each block of the rules page, in page order. */
  ruleLines(): Promise<Array<[text: string, block: string]>>;
  /** Property title, block text and block uuid for every block on a property's page that starts with =. */
  propertyFormulas(): Promise<Array<[property: string, text: string, block: string]>>;
  /**
   * True when every block is ordinary, so that its text cannot matter to a rule: no tag other than
   * Page or Journal, none of the given properties, no rule's Node property pointing to it, not a
   * property value, not on the rules page or a property's page. `used` are the rules' properties.
   */
  plainBlocks(uuids: string[], used: PropertyInfo[]): Promise<boolean>;
  /**
   * True when one of the blocks can hold or name a part of a rule: a block on the rules page or on a
   * property's page, the rules page, a property or a tag.
   */
  holdsRuleText(uuids: string[]): Promise<boolean>;
  /** The nodes that hold the given blocks as Text or URL values. */
  owners(uuids: string[]): Promise<string[]>;
};

const str = (text: string) => JSON.stringify(text);
const keyword = (text: string) => (text.startsWith(":") ? text : `:${text}`);
const NOT_RECYCLED = (v: string) =>
  `(not [${v} :logseq.property/deleted-at _]) (not-join [${v}] [${v} :block/page ?pg] [?pg :logseq.property/deleted-at _])`;
const IS_TAG =
  "[?t :block/tags ?tt] [?tt :db/ident :logseq.class/Tag] (not [?t :logseq.property/deleted-at _])";
const tagged = (tag: string) =>
  `[?t :block/title ${str(tag)}] ${IS_TAG} [?b :block/tags ?t] ${NOT_RECYCLED("?b")}`;

/** Clauses about ?b, limited to a tag when one is given. Recycled nodes are left out either way. */
const scoped = (tag: string | null, clauses: string) =>
  tag === null ? `${clauses} ${NOT_RECYCLED("?b")}` : `${tagged(tag)} ${clauses}`;

/** Limits a variable to the given nodes. Goes first in a query. */
const among = (uuids: string[] | undefined, v = "?b") =>
  uuids ? `(or ${uuids.map((uuid) => `[${v} :block/uuid #uuid ${str(uuid)}]`).join(" ")}) ` : "";

/**
 * A Text or URL value is a block under its node (?v under ?n). A choice of a property with fixed
 * choices is shared between nodes and is not such a block.
 */
const OWN_VALUE =
  "[?v :block/parent ?n] [?v :logseq.property/created-from-property _] (not [?v :block/closed-value-property _])";

/** Checkbox and DateTime values sit on the node itself. Every other type points at an entity. */
const SCALAR_TYPES = ["checkbox", "datetime"];

function journalDay(day: number): Value {
  return dateValue(
    new Date(Math.floor(day / 10000), (Math.floor(day / 100) % 100) - 1, day % 100).getTime(),
    false,
  );
}

/** Turns one stored value into a formula value. Evidence for each shape: tasks.md T6. */
function decode(type: string, raw: unknown, number: unknown, title: unknown, day: unknown): Value {
  if (type === "checkbox") return typeof raw === "boolean" ? raw : null;
  if (type === "datetime") return typeof raw === "number" ? dateValue(raw, true) : null;
  if (type === "number") return typeof number === "number" ? number : null;
  if (type === "date") return typeof day === "number" && day > 0 ? journalDay(day) : null;
  return typeof title === "string" ? title : null;
}

export function createGraph(sdk: HostSdk): Graph {
  const rows = async (text: string) => ((await sdk.query(text)) ?? []) as unknown[][];

  async function journalId(value: Value): Promise<number> {
    if (!isDate(value)) throw new Error("A Date property needs a date");
    const find = async () =>
      (await rows(`[:find ?e :where [?e :block/journal-day ${formatDate(value, "YYYYMMDD")}]]`))[0]?.[0];
    let id = await find();
    if (id === undefined) {
      await sdk.createJournal(`${formatDate(value, "YYYY-MM-DD")}T12:00:00`);
      id = await find();
    }
    if (typeof id !== "number") throw new Error(`No journal page for ${formatDate(value, "YYYY-MM-DD")}`);
    return id;
  }

  return {
    async properties(title) {
      const found = await rows(
        `[:find ?i ?ty ?card :where [?p :block/title ${str(title)}] [?p :db/ident ?i] [?p :logseq.property/type ?ty] [(get-else $ ?p :db/cardinality :db.cardinality/one) ?card] (not [?p :logseq.property/deleted-at _])]`,
      );
      return found.map(
        ([ident, type, cardinality]): PropertyInfo => ({
          ident: keyword(String(ident)),
          type: String(type).replace(/^:/, ""),
          many: String(cardinality).endsWith("many"),
        }),
      );
    },
    async tagCount(title) {
      const found = await rows(`[:find (count ?t) :where [?t :block/title ${str(title)}] ${IS_TAG}]`);
      return Number(found[0]?.[0] ?? 0);
    },
    async nodes(tag, only) {
      if (only?.length === 0) return [];
      return (await rows(`[:find ?u :where ${among(only)}${tagged(tag)} [?b :block/uuid ?u]]`)).map(
        ([uuid]) => String(uuid),
      );
    },
    async values(tag, property, only) {
      if (only?.length === 0) return [];
      const base = among(only) + scoped(tag, `[?b ${keyword(property.ident)} ?raw] [?b :block/uuid ?u]`);
      const found = SCALAR_TYPES.includes(property.type)
        ? await rows(`[:find ?u ?raw :where ${base}]`)
        : await rows(
            `[:find ?u ?raw ?number ?title ?day :where ${base} [(get-else $ ?raw :logseq.property/value "") ?number] [(get-else $ ?raw :block/title "") ?title] [(get-else $ ?raw :block/journal-day 0) ?day]]`,
          );
      const byNode = new Map<string, Value[]>();
      for (const [uuid, raw, number, title, day] of found) {
        const value = decode(property.type, raw, number, title, day);
        if (value === null) continue;
        byNode.set(String(uuid), [...(byNode.get(String(uuid)) ?? []), value]);
      }
      return [...byNode].map(([uuid, values]): [string, Value] => [
        uuid,
        property.many ? values : (values[0] ?? null),
      ]);
    },
    async names(tag, property, only) {
      if (only?.length === 0) return [];
      const found = await rows(
        `[:find ?u ?name :where ${among(only)}${scoped(tag, `${property ? `[?b ${keyword(property.ident)} _] ` : ""}[?b :block/uuid ?u] [?b :block/title ?name]`)}]`,
      );
      return found.map(([uuid, name]): [string, string] => [String(uuid), String(name)]);
    },
    async links(tag, property, only, side = "source") {
      if (only?.length === 0) return [];
      const found = await rows(
        `[:find ?u ?lu :where ${among(only, side === "target" ? "?l" : "?b")}${scoped(tag, `[?b :block/uuid ?u] [?b ${keyword(property.ident)} ?l] [?l :block/uuid ?lu]`)}]`,
      );
      return found.map(([source, target]): [string, string] => [String(source), String(target)]);
    },
    async write(uuid, property, value) {
      // Writing a list adds to the stored values, so a many-valued property is cleared first.
      if (value === null || property.many) await sdk.removeProperty(uuid, property.ident);
      if (value === null || (Array.isArray(value) && value.length === 0)) return;
      // Setting a new Text or URL value makes Logseq add a value block and keep the old one as a hidden
      // child of the node (checked 2026-12-15). A hand edit changes the block in place; so does this.
      if (typeof value === "string" && !property.many && BLOCK_VALUED.includes(property.type)) {
        const [own] = await rows(
          `[:find ?vu :where [?n :block/uuid #uuid ${str(uuid)}] [?n ${keyword(property.ident)} ?v] ${OWN_VALUE} [?v :block/uuid ?vu]]`,
        );
        if (own) {
          await sdk.updateBlock(String(own[0]), value);
          return;
        }
      }
      const stored = property.type === "date" ? await journalId(value) : isDate(value) ? value.ms : value;
      await sdk.setProperty(uuid, property.ident, stored);
    },
    async removeLeftovers(property) {
      const ident = keyword(property.ident);
      const found = await rows(
        `[:find ?vu :where [?p :db/ident ${ident}] [?v :logseq.property/created-from-property ?p] ${OWN_VALUE} (not [?n ${ident} ?v]) (not [_ :block/parent ?v]) [?v :block/uuid ?vu]]`,
      );
      for (const [uuid] of found) await sdk.removeBlock(String(uuid));
      return found.length;
    },
    async plainBlocks(uuids, used) {
      const own = used.map((info) => `(not [?b ${keyword(info.ident)} _])`);
      const linked = used
        .filter((info) => info.type === "node")
        .map((info) => `(not [_ ${keyword(info.ident)} ?b])`);
      const found = await rows(
        `[:find ?u :where (or ${uuids.map((uuid) => `[?b :block/uuid #uuid ${str(uuid)}]`).join(" ")}) [?b :block/uuid ?u] (not-join [?b] [?b :block/tags ?t] (not [?t :db/ident :logseq.class/Page]) (not [?t :db/ident :logseq.class/Journal])) (not [?b :logseq.property/created-from-property _]) (not-join [?b] [?b :block/page ?pg] [?pg :logseq.property/type _]) (not-join [?b] [?b :block/page ?pg] [?pg :block/title ${str(RULES_PAGE)}]) ${[...own, ...linked].join(" ")}]`,
      );
      return found.length === uuids.length;
    },
    async holdsRuleText(uuids) {
      if (uuids.length === 0) return false;
      const rulesPage = `:block/title ${str(RULES_PAGE)}`;
      const found = await rows(
        `[:find ?u :where ${among(uuids)}[?b :block/uuid ?u] (or-join [?b] [?b :logseq.property/type _] [?b ${rulesPage}] (and [?b :block/tags ?c] [?c :db/ident :logseq.class/Tag]) (and [?b :block/page ?pg] [?pg :logseq.property/type _]) (and [?b :block/page ?pg] [?pg ${rulesPage}]))]`,
      );
      return found.length > 0;
    },
    async owners(uuids) {
      if (uuids.length === 0) return [];
      const found = await rows(`[:find ?nu :where ${among(uuids, "?v")}${OWN_VALUE} [?n :block/uuid ?nu]]`);
      return found.map(([uuid]) => String(uuid));
    },
    async propertyFormulas() {
      const found = await rows(
        `[:find ?name ?title ?order ?uuid :where [?b :block/uuid ?uuid] [?p :logseq.property/type _] [?p :block/title ?name] (not [?p :logseq.property/deleted-at _]) [?b :block/page ?p] [?b :block/title ?title] [?b :block/order ?order] (not [?b :logseq.property/deleted-at _]) (not [?b :block/closed-value-property _])]`,
      );
      return found
        .map(([name, title, order, uuid]): [string, string, string, string] => [
          String(name),
          String(title).trim(),
          String(order),
          String(uuid),
        ])
        .filter(([, title]) => title.startsWith("="))
        .sort((a, b) => (a[0] + a[2] < b[0] + b[2] ? -1 : 1))
        .map(([name, title, , uuid]): [string, string, string] => [name, title, uuid]);
    },
    async ruleLines() {
      const found = await rows(
        `[:find ?title ?order ?uuid :where [?b :block/uuid ?uuid] [?p :block/title ${str(RULES_PAGE)}] (not [?p :logseq.property/deleted-at _]) [?b :block/parent ?p] [?b :block/title ?title] [?b :block/order ?order]]`,
      );
      return found
        .map(([title, order, uuid]): [string, string, string] => [String(title), String(order), String(uuid)])
        .sort((a, b) => (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0))
        .map(([title, , uuid]): [string, string] => [title, uuid]);
    },
  };
}
