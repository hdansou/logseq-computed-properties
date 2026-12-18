# Computed Properties

A Logseq DB plugin that keeps properties up to date from formulas. Results are stored in ordinary properties, so table views can show, sort, filter and group them.

![A table of items: the Total column is computed by the rule Item.Total = Quantity * Unit price](docs/screenshot.png)

## Install

- **From the marketplace:** open *Plugins*, then *Marketplace*, and search for *Computed Properties*.
- **By hand:** download the zip from the [latest release](https://github.com/hdansou/logseq-computed-properties/releases/latest) and unpack it. In Logseq, turn on *Developer mode* in the settings, open *Plugins*, choose *Load unpacked plugin* and select the folder.

The plugin works in DB graphs, in the desktop app and in the web app. It was checked in Logseq-DB 2.0.2 and in app.logseq.com.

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

The full reference, with a tested example for every operator and function, is in [docs/functions.md](docs/functions.md). Worked examples that together use every function are in [docs/examples.md](docs/examples.md).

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
| General | `if`, `ifs`, `default`, `empty`, `now`, `today`, `name`, `min`, `max` |
| Number | `round`, `ceil`, `floor`, `abs`, `tofixed`, `pow`, `sqrt`, `number` |
| Text | `contains`, `replace`, `split`, `slice`, `startswith`, `endswith`, `lower`, `upper`, `title`, `trim`, `encode`, `length` |
| Date | `date`, `time`, `format`, `relative`, `year`, `month`, `day`, `hour`, `minute`, `weekday`, `week`, `addmonths`, `monthsbetween`, `yearsbetween` |
| List | `filter`, `map`, `sort`, `reverse`, `unique`, `join`, `first`, `last`, `sum`, `avg` |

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

- When you change a value, a tag or a name, or delete a node: only the changed nodes are computed, with the results that depend on them (a rollup over the nodes they link to, a formula that reads their name through a Node property). The time this takes grows slowly with the size of the graph: see [Performance](#performance).
- Everything is computed when the graph opens, when a rule, a formula, a property or a tag changes, once an hour, and when you run `Computed properties: recalculate`. Half a minute after your last change, everything is also computed once in the background as a check.
- Text typed in an ordinary block starts no recalculation. A block is ordinary when it has no tag, holds none of the properties your rules use, is not linked to by a Node property that a rule reads, and is not on the rules page or on a property's page.
- If a value looks out of date, run `Computed properties: recalculate`. Opening another page also computes everything when that was last done more than five minutes ago.
- Versions before 1.0.1 left a hidden block under the node each time a Text or URL result changed. Run `Computed properties: recalculate` once to remove them. It removes them only for properties that have a rule or a formula, and keeps a hidden block that has children.
- Only on devices where the plugin runs. A change made on mobile is picked up the next time the graph is open on desktop.

## Performance

Time from one edited number to the stored result, measured on 2026-12-17 in app.logseq.com with four rules (two formulas and two rollups):

| Items in the graph | Formula result | Rollup that reads it | Queries per edit |
| --- | --- | --- | --- |
| 200 | 0.12 s | 0.12 to 0.17 s | 23 |
| 1,000 | 0.10 to 0.14 s | 0.17 to 0.22 s | 23 |
| 3,000 | 0.22 to 0.28 s | 0.30 to 0.45 s | 22 |

- In the desktop app (2.0.4), on a small graph: 0.14 s for the formula result and 0.35 s for the rollup.
- Text typed in an ordinary block costs one query and no write.
- A recalculation of everything is slower and grows with the graph. The first one on a new graph of 3,000 items, with 6,600 values to store, took 159 seconds. Later ones store only the values that changed.
- A rule that has a problem is computed over all its nodes on each change until you fix it.
- On a large graph (130,000 blocks, 3,000 tagged items, desktop app 2.0.4): Enter after typing stores the new block in 0.05 s, also while results are being written; a formula result follows an edited number in 0.12 s; the database never waited longer than 0.3 s for the plugin. Versions before 1.1.1 froze editing on such a graph: update if you run one.
- Rollups on that graph (3,000 items linked to 300 orders): an order's sum follows an edited number in 0.23 s; an item moved to another order updates both orders in 0.45 s. While 3,600 results were first written, Enter took 0.3 s.

## Shared graphs

Rules are blocks in the graph. On a synced or shared graph, a rule that someone else wrote runs on your device too. A rule can only read properties and write its own target property: it cannot run code, reach the network or read files. The worst a bad rule does is store wrong values or show a problem message.

## Limits

- A formula can have at most 5000 characters, and a text result at most 100000.

- `now()` has minute precision. `relative()`, `today()` and `now()` are stored values: they are as fresh as the last recalculation.
- A list result can only be stored in a many-valued Text property. Node results (links) are not supported.
- `name()` gives the stored text of the node. A link inside the name appears as Logseq stores it (`[[` and an internal id `]]`), not as the linked page's title.
- A computed value that you change by hand is replaced at the next recalculation, without a message. Computed properties are not marked in the app.
- Undo takes one press for each computed value that followed your edit, then one for the edit itself. Press them without long pauses: after 5 seconds without an undo, the values are computed again.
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
