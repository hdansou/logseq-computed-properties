import { aggregate, diffValues, type UndoGuard, type Write } from "./compute";
import { callsFunction, evaluate } from "./expr";
import type { FormulaRule, RollupRule, Rule } from "./rules";
import { isDate, startOfDay, toText, typeName, type Value } from "./values";

/** A Logseq property: its attribute ident, its type (number, default, checkbox, date, datetime, url, node) and whether it holds many values. */
export type PropertyInfo = { ident: string; type: string; many: boolean };

/** What the engine needs from the graph. Tags and properties are named by title; uuids identify nodes. */
export interface GraphPort {
  properties(title: string): Promise<PropertyInfo[]>;
  tagCount(title: string): Promise<number>;
  nodes(tag: string): Promise<string[]>;
  /** One entry per node that has the property. A many-valued property gives a list. A null tag means nodes of any tag. */
  values(tag: string | null, property: PropertyInfo): Promise<Array<[string, Value]>>;
  /** Node titles: of a tag's nodes, or (null tag) of the nodes that have the property. */
  names(tag: string | null, property: PropertyInfo | null): Promise<Array<[string, string]>>;
  links(tag: string, property: PropertyInfo): Promise<Array<[string, string]>>;
  write(uuid: string, property: PropertyInfo, value: Value): Promise<void>;
  /** Removes value blocks of the property that no node points to; gives how many. See graph.ts. */
  removeLeftovers(property: PropertyInfo): Promise<number>;
}

/** `held` counts values left as they are because the user undid the plugin's write; see UndoGuard. */
export type RuleResult = { text: string; written: number; held: number; error: string | null };

const TYPE_LABELS: Record<string, string> = {
  number: "Number",
  default: "Text",
  checkbox: "Checkbox",
  date: "Date",
  datetime: "DateTime",
  url: "URL",
  node: "Node",
};
const READABLE = Object.keys(TYPE_LABELS);
const WRITABLE = ["number", "default", "url", "checkbox", "date", "datetime"];
/** Types whose value is a block under the node. */
export const BLOCK_VALUED = ["default", "url"];

async function property(port: GraphPort, title: string, types: string[]): Promise<PropertyInfo> {
  const found = await port.properties(title);
  const [only] = found;
  if (!only) throw new Error(`Property "${title}" not found`);
  if (found.length > 1) throw new Error(`More than one property is named "${title}"`);
  if (!types.includes(only.type)) {
    throw new Error(`Property "${title}" must have type ${types.map((t) => TYPE_LABELS[t]).join(", ")}`);
  }
  return only;
}

async function tag(port: GraphPort, title: string): Promise<void> {
  const count = await port.tagCount(title);
  if (count === 0) throw new Error(`Tag "${title}" not found`);
  if (count > 1) throw new Error(`More than one tag is named "${title}"`);
}

/** Checks a formula result against the target property and shapes it for storing. */
export function fitTarget(value: Value, target: PropertyInfo, title: string): Value {
  if (value === null) return null;
  const mismatch = () =>
    new Error(
      `"${title}" is a ${TYPE_LABELS[target.type]}${target.many ? " list" : ""} property, but the formula gives ${typeName(value)}`,
    );
  if (target.many) {
    if (target.type !== "default")
      throw new Error(`"${title}" holds many values; only Text lists can be computed`);
    if (!Array.isArray(value)) throw mismatch();
    // Logseq keeps a list as a set of non-empty values; storing anything else would never read back equal.
    const items = [...new Set(value.map(toText).filter((item) => item !== ""))];
    return items.length === 0 ? null : items;
  }
  if (Array.isArray(value)) throw mismatch();
  if (target.type === "number" && typeof value === "number") {
    if (!Number.isFinite(value))
      throw new Error(`The formula for "${title}" gives a result that is not a usable number`);
    return value;
  }
  if ((target.type === "default" || target.type === "url") && typeof value === "string") return value || null;
  if (target.type === "checkbox" && typeof value === "boolean") return value;
  if (target.type === "datetime" && isDate(value)) return value;
  if (target.type === "date" && isDate(value)) return startOfDay(value);
  throw mismatch();
}

async function formulaWrites(
  rule: FormulaRule,
  port: GraphPort,
  target: PropertyInfo,
  now: number,
): Promise<Write[]> {
  const inputs = new Map<string, Map<string, Value>>();
  const read: PropertyInfo[] = [target];
  for (const name of rule.inputs) {
    const info = await property(port, name, READABLE);
    read.push(info);
    inputs.set(name, new Map(await port.values(rule.tag, info)));
  }
  const names = new Map<string, string>();
  if (callsFunction(rule.expr, "name")) {
    const scopes = rule.tag === null ? read : [null];
    for (const info of scopes)
      for (const [uuid, title] of await port.names(rule.tag, info)) names.set(uuid, title);
  }
  const current = new Map(await port.values(rule.tag, target));
  // A formula kept on the property has no tag: it covers every node that holds an input or a result.
  if (rule.tag === null && inputs.size === 0)
    throw new Error("A formula on a property needs at least one input property");
  const nodes =
    rule.tag === null
      ? new Set([...inputs.values()].flatMap((byNode) => [...byNode.keys()]).concat([...current.keys()]))
      : await port.nodes(rule.tag);
  const desired = new Map<string, Value>();
  for (const uuid of nodes) {
    // No prototype, so a property titled "__proto__" is an ordinary key.
    const values: Record<string, Value> = Object.create(null);
    for (const [name, byNode] of inputs) values[name] = byNode.get(uuid) ?? null;
    desired.set(
      uuid,
      fitTarget(evaluate(rule.expr, { values, now, name: names.get(uuid) ?? null }), target, rule.target),
    );
  }
  return diffValues(current, desired);
}

async function rollupWrites(rule: RollupRule, port: GraphPort, target: PropertyInfo): Promise<Write[]> {
  if (target.type !== "number" || target.many)
    throw new Error(`Property "${rule.target}" must have type Number`);
  await tag(port, rule.sourceTag);
  const link = await property(port, rule.link, ["node"]);
  const amounts =
    rule.sourceProperty === null
      ? null
      : new Map(await port.values(rule.sourceTag, await property(port, rule.sourceProperty, ["number"])));

  const current = new Map(await port.values(rule.tag, target));
  // With a tag, every node of the tag gets a result. Without one, only the nodes something links to.
  const grouped = new Map<string, number[]>(
    rule.tag === null ? [] : (await port.nodes(rule.tag)).map((uuid) => [uuid, []]),
  );
  for (const [source, targetNode] of await port.links(rule.sourceTag, link)) {
    if (rule.tag === null && !grouped.has(targetNode)) grouped.set(targetNode, []);
    const bucket = grouped.get(targetNode);
    if (!bucket) continue;
    const amount = amounts?.get(source);
    if (amounts === null) bucket.push(1);
    else if (typeof amount === "number") bucket.push(amount);
  }
  const desired = new Map<string, Value>();
  for (const [uuid, values] of grouped) desired.set(uuid, aggregate(rule.fn, values));
  for (const uuid of current.keys()) if (!desired.has(uuid)) desired.set(uuid, null);
  return diffValues(current, desired);
}

async function runRule(
  rule: Rule,
  port: GraphPort,
  now: number,
  guard: UndoGuard | undefined,
): Promise<{ written: number; held: number }> {
  if (rule.tag !== null) await tag(port, rule.tag);
  const target = await property(port, rule.target, WRITABLE);
  const writes =
    rule.kind === "formula"
      ? await formulaWrites(rule, port, target, now)
      : await rollupWrites(rule, port, target);
  let held = 0;
  for (const { uuid, value, before } of writes) {
    const key = `${uuid} ${target.ident}`;
    if (guard?.undone(key, before, value)) {
      held++;
      continue;
    }
    await port.write(uuid, target, value);
    guard?.wrote(key, before, value);
  }
  return { written: writes.length - held, held };
}

/**
 * A port that asks the graph once for each lookup: rules share tags and inputs. Made for one pass.
 * A write drops what was read of that property. `seen` lists the properties the rules asked for.
 */
export function cachedPort(port: GraphPort): GraphPort & { seen(): PropertyInfo[] } {
  const cache = new Map<string, Promise<unknown>>();
  const seen = new Map<string, PropertyInfo>();
  function once<T>(load: () => Promise<T>, name: string, ident = "", tag: string | null = null): Promise<T> {
    const key = JSON.stringify([ident, name, tag]);
    if (!cache.has(key)) cache.set(key, load());
    return cache.get(key) as Promise<T>;
  }
  return {
    async properties(title) {
      const found = await once(() => port.properties(title), "properties", "", title);
      for (const info of found) seen.set(info.ident, info);
      return found;
    },
    tagCount: (title) => once(() => port.tagCount(title), "tagCount", "", title),
    nodes: (tag) => once(() => port.nodes(tag), "nodes", "", tag),
    values: (tag, property) => once(() => port.values(tag, property), "values", property.ident, tag),
    names: (tag, property) => once(() => port.names(tag, property), "names", property?.ident, tag),
    links: (tag, property) => once(() => port.links(tag, property), "links", property.ident, tag),
    async write(uuid, property, value) {
      const prefix = `[${JSON.stringify(property.ident)},`;
      for (const key of cache.keys()) if (key.startsWith(prefix)) cache.delete(key);
      await port.write(uuid, property, value);
    },
    removeLeftovers: (property) => port.removeLeftovers(property),
    seen: () => [...seen.values()],
  };
}

/** now() has minute precision: a stored value that changed on every run would never settle. */
export const currentMinute = () => Math.floor(Date.now() / 60000) * 60000;

/** Runs rules in order. A failing rule is reported and does not stop the others. */
export async function runRules(
  rules: Rule[],
  port: GraphPort,
  now: number = currentMinute(),
  guard?: UndoGuard,
): Promise<RuleResult[]> {
  const results: RuleResult[] = [];
  for (const rule of rules) {
    try {
      results.push({ text: rule.text, ...(await runRule(rule, port, now, guard)), error: null });
    } catch (err) {
      results.push({ text: rule.text, written: 0, held: 0, error: (err as Error).message });
    }
  }
  return results;
}

/**
 * Versions before 1.0.1 left the old value block behind on every new Text or URL result.
 * Removes those for the targets of the given rules; gives how many were removed.
 */
export async function cleanLeftovers(rules: Rule[], port: GraphPort): Promise<number> {
  let removed = 0;
  for (const title of new Set(rules.map((rule) => rule.target))) {
    const [target, ...others] = await port.properties(title);
    if (!target || others.length > 0 || !BLOCK_VALUED.includes(target.type)) continue;
    removed += await port.removeLeftovers(target);
  }
  return removed;
}
