import { aggregate, diffValues, round, type Write } from "./compute";
import { evaluate } from "./expr";
import type { FormulaRule, RollupRule, Rule } from "./rules";

export type PropertyInfo = { ident: string; type: string };

/** What the engine needs from the graph. Tags and properties are named by title; uuids identify nodes. */
export interface GraphPort {
  properties(title: string): Promise<PropertyInfo[]>;
  tagCount(title: string): Promise<number>;
  nodes(tag: string): Promise<string[]>;
  values(tag: string, ident: string): Promise<Array<[string, number]>>;
  links(tag: string, ident: string): Promise<Array<[string, string]>>;
  write(uuid: string, ident: string, value: number | null): Promise<void>;
}

export type RuleResult = { text: string; written: number; error: string | null };

async function property(port: GraphPort, title: string, type: "number" | "node"): Promise<string> {
  const found = await port.properties(title);
  if (found.length === 0) throw new Error(`Property "${title}" not found`);
  if (found.length > 1) throw new Error(`More than one property is named "${title}"`);
  if (found[0].type !== type) {
    throw new Error(`Property "${title}" must have type ${type === "number" ? "Number" : "Node"}`);
  }
  return found[0].ident;
}

async function tag(port: GraphPort, title: string): Promise<void> {
  const count = await port.tagCount(title);
  if (count === 0) throw new Error(`Tag "${title}" not found`);
  if (count > 1) throw new Error(`More than one tag is named "${title}"`);
}

async function formulaWrites(rule: FormulaRule, port: GraphPort, target: string): Promise<Write[]> {
  const inputs = new Map<string, Map<string, number>>();
  for (const name of rule.inputs) {
    inputs.set(name, new Map(await port.values(rule.tag, await property(port, name, "number"))));
  }
  const desired = new Map<string, number | null>();
  for (const uuid of await port.nodes(rule.tag)) {
    const values: Record<string, number> = {};
    for (const [name, byNode] of inputs) {
      const value = byNode.get(uuid);
      if (value !== undefined) values[name] = value;
    }
    const result = evaluate(rule.expr, values);
    desired.set(uuid, result === null ? null : round(result));
  }
  return diffValues(new Map(await port.values(rule.tag, target)), desired);
}

async function rollupWrites(rule: RollupRule, port: GraphPort, target: string): Promise<Write[]> {
  await tag(port, rule.sourceTag);
  const link = await property(port, rule.link, "node");
  const amounts =
    rule.sourceProperty === null
      ? null
      : new Map(await port.values(rule.sourceTag, await property(port, rule.sourceProperty, "number")));

  const grouped = new Map<string, number[]>((await port.nodes(rule.tag)).map((uuid) => [uuid, []]));
  for (const [source, targetNode] of await port.links(rule.sourceTag, link)) {
    const bucket = grouped.get(targetNode);
    if (!bucket) continue;
    if (amounts === null) bucket.push(1);
    else if (amounts.has(source)) bucket.push(amounts.get(source) as number);
  }
  const desired = new Map<string, number | null>();
  for (const [uuid, values] of grouped) desired.set(uuid, aggregate(rule.fn, values));
  return diffValues(new Map(await port.values(rule.tag, target)), desired);
}

async function runRule(rule: Rule, port: GraphPort): Promise<number> {
  await tag(port, rule.tag);
  const target = await property(port, rule.target, "number");
  const writes =
    rule.kind === "formula"
      ? await formulaWrites(rule, port, target)
      : await rollupWrites(rule, port, target);
  for (const { uuid, value } of writes) await port.write(uuid, target, value);
  return writes.length;
}

/** Runs rules in order. A failing rule is reported and does not stop the others. */
export async function runRules(rules: Rule[], port: GraphPort): Promise<RuleResult[]> {
  const results: RuleResult[] = [];
  for (const rule of rules) {
    try {
      results.push({ text: rule.text, written: await runRule(rule, port), error: null });
    } catch (err) {
      results.push({ text: rule.text, written: 0, error: (err as Error).message });
    }
  }
  return results;
}
