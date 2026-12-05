# Computed Properties

A Logseq DB plugin that keeps properties up to date from formulas. Results are stored in ordinary properties, so table views can show, sort, filter and group them.

Status: 0.1.0, not released. The engine is verified in Logseq-DB 2.0.2; see `tasks.md` for what is checked and how.

## Write a rule

1. Create the target property in Logseq with the type the result needs (Number, Text, URL, Checkbox, Date or DateTime).
2. Run the command `Computed properties: open rules`. It opens the page `Plugin settings: Computed properties`.
3. Add one rule per block.

```
Purchase.Total = Quantity * Unit price
Transaction.Kind = if(Amount < 0, "Expense", "Income")
Task.Days left = Deadline - today()
Account.Balance = sum(Transaction.Amount via Account)
Account.Transaction count = count(Transaction via Account)
```

The left side is `Tag.Property`: the rule applies to every node with that tag. Tags and properties are named by their titles. A block that starts with `//` is ignored.

## Keep the formula on the property

A formula can sit on the property it computes instead of on the rules page.

1. Click the property name on any node, then **Go to this property**.
2. On the property's page, add a block that starts with `=`.

```
= Quantity * Unit price
= count(Transaction via Account)
```

- The formula applies to every node that has one of its input properties, whatever the node's tag. A node that has a result but no input loses the result.
- A rollup written this way gives a result only to nodes that something links to. On the rules page, every node of the tag gets one (a sum of nothing is 0).
- A property takes one formula. A second `=` block is reported and nothing is computed for that property.
- Use the rules page when two tags need different formulas for the same property. Do not give one property both a rule and a formula on its page.

## Formulas

The full reference, with a tested example for every operator and function, is in [docs/functions.md](docs/functions.md). Worked examples are in [docs/examples.md](docs/examples.md).

A formula reads other properties of the same node.

| Element | Syntax |
|---|---|
| Property | Its title: `Unit price`. Use brackets when the title contains an operator character: `[Net-price]` |
| Number, text, boolean | `12.5`, `"text"`, `true`, `false` |
| Arithmetic | `+ - * / %`, parentheses. `+` also joins text |
| Comparison | `== != < <= > >=` |
| Boolean | `&&`, `\|\|`, `!` |

Functions:

| Group | Functions |
|---|---|
| Global | `if(condition, then, else)`, `default(value, fallback)`, `empty(value)`, `now()`, `today()`, `min(...)`, `max(...)` |
| Number | `round(n, digits)`, `ceil(n)`, `floor(n)`, `abs(n)`, `toFixed(n, digits)` |
| Text | `contains(text, part)`, `replace(text, from, to)`, `split(text, separator)`, `lower(text)`, `upper(text)`, `title(text)`, `trim(text)`, `length(text)` |
| Date | `date("2026-03-09")`, `date(dateTime)`, `time(date)`, `format(date, "YYYY-MM-DD")`, `relative(date)`, `year(date)`, `month(date)`, `day(date)` |
| List | `filter(list, condition)`, `map(list, formula)`, `sort(list)`, `reverse(list)`, `unique(list)`, `join(list, separator)`, `first(list)`, `last(list)`, `sum(list)`, `avg(list)`, `length(list)`, `contains(list, item)` |

Rules of the language:

- Inside `filter` and `map`, `value` is the current item and `index` its position.
- `date - date` gives days. `date + number` and `date - number` move a date by days.
- `format` tokens: `YYYY YY MMMM MMM MM M DD D dddd ddd HH H mm ss`.
- A missing input makes the result empty, and the stored value is removed. Use `default()` or `empty()` to handle missing inputs.
- Division by zero gives an empty result.
- A Node property reads as the title of the node it points to. A many-valued property reads as a list.

## Rollups

A rollup computes a value on a node from the nodes that link to it.

```
Tag.Property = fn(Source tag.Number property via Link property)
Tag.Property = count(Source tag via Link property)
```

`fn` is `sum`, `avg`, `min`, `max` or `count`. `Link property` is a Node property on the source nodes that points at the target node. The target property must be a Number.

To roll up only some of the nodes, compute the filtered value on the source first: give `Item` a property `Paid total` with the formula `= if(default(Paid, false), Total, 0)`, then roll up `Paid total`.

## When a rule has a problem

- The message appears in red under the rule block, or under the `=` block on the property's page, and stays until the rule is fixed.
- A notification also shows the problem once, wherever you are in the graph.
- The other rules keep running. The values of the broken rule stay as they were.

## When values are recalculated

- When the graph changes, when you navigate, once an hour, and when you run `Computed properties: recalculate`.
- Only on devices where the plugin runs. A change made on mobile is picked up the next time the graph is open on desktop.

## Limits

- `now()` has minute precision. `relative()`, `today()` and `now()` are stored values: they are as fresh as the last recalculation.
- A list result can only be stored in a many-valued Text property. Node results (links) are not supported.
- `name()` gives the stored text of the node. A link inside the name appears as Logseq stores it (`[[` and an internal id `]]`), not as the linked page's title.
- A computed value that you change by hand is replaced at the next recalculation, without a message. Computed properties are not marked in the app.
- Logseq records a new "updated" time on a node each time one of its computed values changes. A formula with `today()` therefore updates its nodes once a day.
- A tag that extends another tag does not inherit its rules.
- Every change recalculates all rules. This is sized for personal graphs.
- A rule cannot read its own target. Rules that feed each other in a loop are paused with a message.

## Develop

```
bun install
bun run validate   # typecheck, lint, test, build
bun run dev        # http://127.0.0.1:8297 for "Load plugin from web url"
```

`bun run probe:build` bundles the engine for a test instance of the desktop app; see `scripts/probe-entry.ts`.
