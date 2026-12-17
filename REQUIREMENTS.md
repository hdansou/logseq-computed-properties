# Computed Properties: requirements

## Goal

Keep number properties up to date from rules, so totals need no query code.

## Rules

Rules live on the page `Plugin settings: Computed properties`, one rule per top-level block. Blocks that start with `//` and empty blocks are ignored. Tags and properties are named by their titles.

| Kind | Form | Example |
|---|---|---|
| Formula | `Tag.Target = expression` | `Purchase.Total = Quantity * Unit price` |
| Rollup | `Tag.Target = fn(Source tag.Property via Link property)` | `Account.Balance = sum(Transaction.Amount via Account)` |
| Count | `Tag.Target = count(Source tag via Link property)` | `Account.Transaction count = count(Transaction via Account)` |

- Formulas: numbers, text, booleans, property names, arithmetic, comparison, `&& || !`, and the functions listed in README.md. A name with an operator character goes in square brackets: `[Net-price]`.
- Rollup functions: `sum`, `count`, `avg`, `min`, `max`.
- `via` names a node property on the source nodes that points at the target node.

## Behaviour

1. Results are stored in the target property, which must already exist. Formula targets: Number, Text, Checkbox, Date, DateTime, or many-valued Text. Rollup targets: Number. A result that does not match the target type is an error for that rule.
2. A formula result is removed when it is empty (a missing input that the formula does not handle, or a zero divisor).
3. A rollup target with no source nodes gets 0 for `sum` and `count`, and no value for `avg`, `min`, `max`.
4. Only changed values are written.
5. Rules are recalculated when the graph changes in a way a rule can depend on, hourly, when the graph opens, and on the command `Computed properties: recalculate`. Text typed in an ordinary block (no tag, none of the rules' properties, not linked to by a rule's Node property) starts no recalculation. A navigation recalculates when the last recalculation is older than five minutes.
6. A rule that cannot be resolved (unknown tag or property, wrong type, self reference) is skipped and reported; other rules still run.
7. Nodes in the recycle bin are not counted.

## Non-goals for 0.1.0

Grouped reports, tag inheritance, running balance, node (link) results, file graphs.
