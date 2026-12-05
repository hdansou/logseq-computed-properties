# Changelog

## 0.1.0 (unreleased)

- Formula rules: `Tag.Property = formula`, computed per node and stored in the property.
- Formula language: arithmetic, comparison, `&& || !`, text, dates, lists and 53 functions.
- Rollup rules: `sum`, `count`, `avg`, `min`, `max` over nodes that link to the target node.
- Results stored in Number, Text, Checkbox, Date, DateTime and many-valued Text properties.
- Recalculation on graph change, on navigation, hourly, and on command.
- Formulas kept on the property: a block that starts with `=` on a property's page computes that property for nodes of any tag.
- Fix: the plugin keeps working after the app switches to another graph.
- Formula reference in `docs/functions.md`, generated from examples that the tests run.
- `name()`: the node's name as text in a formula.
- `encode()` for web addresses, and results stored in URL properties.
- Fix (adversarial review, 2026-11-30): amounts above about 300,000 are no longer changed by rounding; `round` and `tofixed` round halves away from zero; `%` works on decimals; `1 / 3 * 3` is 1.
- Fix: comparing different kinds (text with a number, a date with text) is an error instead of a silent text comparison. Text is ordered as in a dictionary.
- Fix: `date()` rejects dates that do not exist; date arithmetic is right on days when the clock changes; a date minus a date with a time counts calendar days.
- Fix: `format()` keeps ordinary words (`Due: D MMM`) and accepts `[text]`.
- Fix: `&&` and `||` let a known side decide when the other is missing; `filter` drops items whose condition is empty.
- A rule or formula with a problem shows the message under its block until it is fixed.
- Fix: text length and splitting count visible characters; a result that is not a finite number is reported instead of stored; empty text and repeated list items are not stored.
- More functions: `addmonths`, `monthsbetween`, `yearsbetween`, `weekday`, `week`, `hour`, `minute`, `number`, `slice`, `startswith`, `endswith`, `pow`, `sqrt`, `ifs`; `sum` and `avg` also take several values.
- Fix: `date("2026-09-06")` is accepted in time zones where that day has no midnight.
