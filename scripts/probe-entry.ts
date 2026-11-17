// Dev probe: runs the engine in the host page of a Logseq test instance through logseq.api,
// the functions behind the SDK calls. Built by `bun run probe:build`, evaluated over CDP.
import { runRules } from "../src/engine";
import { createGraph } from "../src/graph";
import { parseRules } from "../src/rules";

type HostApi = {
  datascript_query(text: string): Promise<unknown[]>;
  upsert_block_property(uuid: string, key: string, value: unknown): Promise<unknown>;
  create_journal_page(date: string): Promise<unknown>;
  remove_block_property(uuid: string, key: string): Promise<unknown>;
};

const api = (globalThis as unknown as { logseq: { api: HostApi } }).logseq.api;
const graph = createGraph({
  query: (text) => api.datascript_query(text),
  setProperty: (uuid, ident, value) => api.upsert_block_property(uuid, ident, value),
  removeProperty: (uuid, ident) => api.remove_block_property(uuid, ident),
  createJournal: (localNoon) => api.create_journal_page(localNoon),
});

(globalThis as Record<string, unknown>).__computed = {
  graph,
  async run() {
    const { rules, errors } = parseRules(await graph.ruleLines());
    return { errors, results: await runRules(rules, graph) };
  },
};
