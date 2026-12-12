import { type Entry, GROUPS, OPERATORS, runExample } from "./reference";

const cell = (text: string) => text.replaceAll("|", "\\|");
const code = (text: string) => `\`${cell(text)}\``;

function row(entry: Entry, label: string): string {
  const { inputs, result } = runExample(entry.example);
  const given = Object.entries(inputs)
    .map(([name, value]) => `${name} = ${value}`)
    .join(", ");
  return `| ${label} | ${cell(entry.summary)} | ${code(entry.example.formula)} | ${given ? cell(given) : "-"} | ${result === "" ? "(none)" : code(result)} |`;
}

const HEADER = "| Description | Example | With | Result |\n|---|---|---|---|---|";

export function renderReference(): string {
  const count = GROUPS.reduce((total, group) => total + group.entries.length, 0);
  const lines = [
    "# Formula reference",
    "",
    "<!-- Generated from src/reference.ts by `bun run docs`. Do not edit by hand. -->",
    "",
    `A formula reads properties of the same node by their titles and combines them with operators and ${count} functions. Every example on this page is run by the test suite. The examples assume the current time is Tuesday 17 November 2026, 09:00.`,
    "",
    "## Rules that apply everywhere",
    "",
    "- **Property names.** Write the title as it is: `Unit price`. Put it in brackets when it contains an operator character or parentheses: `[Net-price]`, `[Total (EUR)]`.",
    '- **Literals.** Numbers `12.5`, text `"in quotes"`, `true` and `false`.',
    "- **Numbers.** Results keep 15 significant digits, so `0.1 + 0.2` is `0.3` and large amounts stay exact. Dividing by zero gives no result.",
    "- **Text.** Length and splitting count visible characters, so an emoji is one. `contains` and `==` are case-sensitive.",
    "- **Size.** A formula can have at most 5000 characters, and a text result at most 100000.",
    "- **Missing values.** When an input is missing, the result is empty and the stored value is removed. `default()`, `empty()` and `if()` let you handle a missing input.",
    "- **Types.** A function given the wrong type of value reports an error for that formula; the other formulas still run.",
    "- **Result type.** The result must fit the property that stores it: Number, Text, URL, Checkbox (true/false), Date, DateTime, or a many-valued Text property for a list.",
    "",
    "## Operators",
    "",
    `| Operator ${HEADER}`,
    ...OPERATORS.map((entry) => row(entry, code(entry.name))),
    "",
  ];
  for (const group of GROUPS) {
    lines.push(`## ${group.title} functions`, "");
    if (group.intro) lines.push(group.intro, "");
    lines.push(
      `| Function ${HEADER}`,
      ...group.entries.map((entry) => row(entry, code(entry.signature))),
      "",
    );
  }
  lines.push(
    "## Rollups",
    "",
    "A rollup computes a value from the nodes that link to a node. It is the whole formula, not part of one.",
    "",
    "| Rollup | Result |",
    "|---|---|",
    "| `sum(Item.Total via Order)` | The sum of `Total` over the `Item` nodes whose `Order` property points at the node |",
    "| `avg(Item.Total via Order)` | Their average |",
    "| `min(Item.Total via Order)`, `max(Item.Total via Order)` | The smallest and the largest |",
    "| `count(Item via Order)` | How many `Item` nodes point at the node |",
    "",
    "`Order` must be a Node property on the source nodes, and the result property must be a Number.",
    "",
    "To roll up only some of the nodes, compute the filtered value on the source first: give `Item` a property `Paid total` with the formula `= if(default(Paid, false), Total, 0)`, then use `sum(Item.Paid total via Order)`.",
    "",
  );
  return lines.join("\n");
}
