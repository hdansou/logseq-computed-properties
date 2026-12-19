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
process.stdout.write(JSON.stringify(items));
