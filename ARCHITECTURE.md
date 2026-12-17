# Architecture

The plugin reads rules from the graph, computes each rule's values, and writes only the values that changed. Results are stored in ordinary Logseq properties.

## Flow of one recalculation

1. `index.ts` is triggered by a graph change, the hourly timer or the recalculate command; a navigation triggers only when problems wait to be reported or the last full run is older than five minutes. `changes.ts` turns each change into a plan: nothing, a run over the changed nodes, or a full run. `runner.ts` merges triggers into one run at a time.
2. `graph.ts` reads the rule blocks: the blocks of the page `Plugin settings: Computed properties`, and every block that starts with `=` on a property's page.
3. `rules.ts` parses each rule into a formula rule or a rollup rule. `expr.ts` parses the formula text into a tree.
4. `engine.ts` resolves tags and properties by title, reads the input values through the graph port, and computes the desired value of every node: `expr.ts` evaluates formulas, `compute.ts` aggregates rollups.
5. `compute.ts` compares desired values with stored ones. `engine.ts` writes the differences through the graph port.
6. `marks.ts` turns the problems into CSS that shows each message under its rule block. `index.ts` hands the CSS to the app and shows a notification when the problems change.

## Modules

| Module | Role | Touches the SDK |
|---|---|---|
| `values.ts` | Value types (number, text, true/false, date, list), number cleaning, date arithmetic and formatting | No |
| `functions.ts` | The function table: one entry per formula function | No |
| `expr.ts` | Tokenizer, parser and evaluator for formulas | No |
| `rules.ts` | Rule text to rule objects | No |
| `compute.ts` | Rollup aggregation and the diff between stored and desired values | No |
| `engine.ts` | Runs rules over a `GraphPort`; checks result types against target properties | No |
| `changes.ts` | Turns a change event into a plan: nothing, the changed nodes, or everything | No |
| `runner.ts` | Serializes runs and pauses rule sets that never settle | No |
| `marks.ts` | Problem messages as CSS for the rule blocks | No |
| `reference.ts`, `reference-doc.ts` | The function reference and its Markdown rendering (`docs/functions.md`) | No |
| `graph.ts` | Implements `GraphPort` with datascript queries over an injected `HostSdk` | Through `HostSdk` |
| `sdk.ts` | The `HostSdk` made of real SDK calls; the only casts around SDK typings | Yes |
| `index.ts` | Entry: commands, triggers, notifications, wiring | Yes |

## Rules that keep it simple

- **Pure core.** Every module except `sdk.ts` and `index.ts` runs in tests without Logseq. Tests pass a fake `HostSdk` or `GraphPort`.
- **One function, one entry.** A formula function is one entry in `FUNCTIONS`, one entry in `reference.ts` (its example is a test), and its name in the README table. Tests fail when any of the three is missing.
- **Stored results.** The plugin keeps no state of its own. Rules are blocks, results are property values, and problems are shown with CSS only.
- **Two kinds of run, one engine.** A full run recomputes all rules over all nodes and writes only differences. A run over changed nodes goes through the same code with every graph lookup limited to a set of nodes (`only` on `GraphPort`): the changed nodes for a formula, plus the nodes that read a changed node's name through a Node property; for a rollup, the changed nodes, the nodes they link to now and the nodes they linked to before (`LinkMemory`, kept from run to run). A node written in a run counts as changed for the rules that follow. `src/targeted.test.ts` applies changes, 400 random ones among them, to two copies of a graph and requires both kinds of run to leave the same values and the same problems.
- **A rule fails as a whole.** One node that makes a formula fail stops the rule for every node. A run over changed nodes therefore computes a rule in full when it failed at the last run or fails now.
- **When a full run is due.** At start, on a graph change, hourly, on the command, after an undo has settled, on any change whose kind `changes.ts` does not know, when a changed block can hold rule text (`holdsRuleText`: the rules page, a property's page, a property, a tag), and when more than 1000 nodes changed. Thirty seconds after the last run over changed nodes, one full run checks their work.
- **Changes that start no run.** Typing in an ordinary block is most of what happens in a graph. For a block edit without a delete, one query (`plainBlocks`) decides; the run is skipped when every changed block is ordinary.
- **Lookups.** Within a run, `cachedPort` asks the graph once for each lookup. Properties and tags by title are kept from run to run and dropped at each full run, which follows every change to them.
- **Queries start from a constant.** Plugin queries run in the one database worker that also serves the editor, so a slow query stops typing. Datascript looks a pattern up in an index only when the pattern holds a constant, or when the variable it shares with earlier clauses has exactly one value; otherwise it reads every datom of the attribute, and two unrelated clauses in a row make a cross product. So each query in `graph.ts` starts from a constant (a title, an ident, a uuid), and the attributes of a found node are read with `get-else` and `missing?`, which look at that node only. `plainBlocks` asks one block per query for the same reason. A test in `graph.test.ts` refuses any pattern that joins through an attribute every block has (uuid, title, page, parent, order), with three named exceptions. Measured on 130,000 blocks: the formulas query went from 58 s to 21 ms (T28).
- **Text and URL values.** Logseq stores such a value as a block under the node. `upsertBlockProperty` with a new text adds a block and keeps the old one as a hidden child, so `graph.ts` changes the node's own value block in place (never a shared choice) and sets the property only when the node has no value yet. `removeLeftovers` deletes hidden value blocks from earlier versions; only the recalculate command calls it.
- **Undo.** Logseq puts every plugin write on the undo stack, and plugins are not told that a change is an undo. `compute.ts` remembers each write (`createUndoGuard`); when a stored value is back to what it was before the write while the rule still gives the written value, the engine leaves it. `index.ts` clears the memory after 5 seconds without such a case, and everything is computed again.
- **Text from the graph is hostile.** Rules, titles and values can come from another person on a shared graph. Queries take titles through JSON escaping; marks escape their CSS string and accept only block ids; formulas and text results have size limits; name lookups ignore JavaScript's own object members. `src/security.test.ts` holds the cases.
- **Numbers.** Arithmetic keeps full precision; results are cut to 15 significant digits when they are finished, stored or shown.

## Stored value shapes

Each property type is stored differently (a Date is a link to a journal page, a Number is a value entity). The shapes are recorded in `src/sdk.ts` and decoded in `src/graph.ts`; `scripts/probe-entry.ts` re-checks them against a running app.
