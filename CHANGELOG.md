# Changelog

## 0.1.0 (unreleased)

- Formula rules: `Tag.Property = formula`, computed per node and stored in the property.
- Formula language: arithmetic, comparison, `&& || !`, text, dates, lists and 39 functions.
- Rollup rules: `sum`, `count`, `avg`, `min`, `max` over nodes that link to the target node.
- Results stored in Number, Text, Checkbox, Date, DateTime and many-valued Text properties.
- Recalculation on graph change, on navigation, hourly, and on command.
- Formulas kept on the property: a block that starts with `=` on a property's page computes that property for nodes of any tag.
- Fix: the plugin keeps working after the app switches to another graph.
- Formula reference in `docs/functions.md`, generated from examples that the tests run.
- `name()`: the node's name as text in a formula.
- `encode()` for web addresses, and results stored in URL properties.
