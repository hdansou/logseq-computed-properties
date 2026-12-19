// Emits the tested examples of src/reference.ts as JSON for the formulas animation.
import { GROUPS, OPERATORS, runExample } from "../../src/reference";

const items: Array<{ group: string; name: string; formula: string; inputs: string[]; result: string }> = [];
for (const group of [{ title: "Operators", entries: OPERATORS }, ...GROUPS]) {
  for (const entry of group.entries) {
    try {
      const run = runExample(entry.example);
      items.push({
        group: group.title,
        name: entry.name,
        formula: entry.example.formula,
        inputs: Object.entries(run.inputs).map(([k, v]) => `${k} = ${v}`),
        result: run.result,
      });
    } catch {
      items.push({ group: group.title, name: entry.name, formula: entry.example.formula, inputs: [], result: entry.example.result });
    }
  }
}
// Rollups read other nodes, so the reference cannot run them. These results were computed by the
// plugin (1.1.1) on the walkthrough graph on 2026-12-18: three items linked to one order.
const linked = ["Item.Total = 45, 39, 25"];
for (const [name, formula, inputs, result] of [
  ["sum", "sum(Item.Total via Order)", linked, "109"],
  ["avg", "avg(Item.Total via Order)", linked, "36.3333333333333"],
  ["min", "min(Item.Total via Order)", linked, "25"],
  ["max", "max(Item.Total via Order)", linked, "45"],
  ["count", "count(Item via Order)", ["3 items link to the order"], "3"],
] as const) {
  items.push({ group: "Rollups", name: `rollup ${name}`, formula, inputs: [...inputs], result });
}
process.stdout.write(JSON.stringify(items));
