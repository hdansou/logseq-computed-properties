import type { GraphPort, PropertyInfo } from "./engine";

export const RULES_PAGE = "Plugin settings: Computed properties";

/** The three host calls the plugin makes. src/index.ts passes the SDK; tests pass fakes. */
export interface HostSdk {
  query(text: string): Promise<unknown[]>;
  setProperty(uuid: string, ident: string, value: number): Promise<unknown>;
  removeProperty(uuid: string, ident: string): Promise<unknown>;
}

export type Graph = GraphPort & { ruleLines(): Promise<string[]> };

const str = (text: string) => JSON.stringify(text);
const keyword = (text: string) => (text.startsWith(":") ? text : `:${text}`);
const NOT_RECYCLED = (v: string) =>
  `(not [${v} :logseq.property/deleted-at _]) (not-join [${v}] [${v} :block/page ?pg] [?pg :logseq.property/deleted-at _])`;
const IS_TAG =
  "[?t :block/tags ?tt] [?tt :db/ident :logseq.class/Tag] (not [?t :logseq.property/deleted-at _])";
const tagged = (tag: string) =>
  `[?t :block/title ${str(tag)}] ${IS_TAG} [?b :block/tags ?t] ${NOT_RECYCLED("?b")}`;

export function createGraph(sdk: HostSdk): Graph {
  const rows = async (text: string) => ((await sdk.query(text)) ?? []) as unknown[][];
  return {
    async properties(title) {
      const found = await rows(
        `[:find ?i ?ty :where [?p :block/title ${str(title)}] [?p :db/ident ?i] [?p :logseq.property/type ?ty] (not [?p :logseq.property/deleted-at _])]`,
      );
      return found.map(
        ([ident, type]): PropertyInfo => ({
          ident: keyword(String(ident)),
          type: String(type).replace(/^:/, ""),
        }),
      );
    },
    async tagCount(title) {
      const found = await rows(`[:find (count ?t) :where [?t :block/title ${str(title)}] ${IS_TAG}]`);
      return Number(found[0]?.[0] ?? 0);
    },
    async nodes(tag) {
      return (await rows(`[:find ?u :where ${tagged(tag)} [?b :block/uuid ?u]]`)).map(([uuid]) =>
        String(uuid),
      );
    },
    async values(tag, ident) {
      const found = await rows(
        `[:find ?u ?v :where ${tagged(tag)} [?b :block/uuid ?u] [?b ${keyword(ident)} ?pv] [?pv :logseq.property/value ?v]]`,
      );
      return found
        .filter(([, value]) => typeof value === "number")
        .map(([uuid, value]): [string, number] => [String(uuid), value as number]);
    },
    async links(tag, ident) {
      const found = await rows(
        `[:find ?u ?lu :where ${tagged(tag)} [?b :block/uuid ?u] [?b ${keyword(ident)} ?l] [?l :block/uuid ?lu]]`,
      );
      return found.map(([source, target]): [string, string] => [String(source), String(target)]);
    },
    async write(uuid, ident, value) {
      if (value === null) await sdk.removeProperty(uuid, ident);
      else await sdk.setProperty(uuid, ident, value);
    },
    async ruleLines() {
      const found = await rows(
        `[:find ?title ?order :where [?p :block/title ${str(RULES_PAGE)}] (not [?p :logseq.property/deleted-at _]) [?b :block/parent ?p] [?b :block/title ?title] [?b :block/order ?order]]`,
      );
      return found
        .map(([title, order]) => [String(title), String(order)])
        .sort((a, b) => (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0))
        .map(([title]) => title);
    },
  };
}
