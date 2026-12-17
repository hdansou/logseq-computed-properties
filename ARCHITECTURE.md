# Architecture

The plugin reads rules from the graph, computes each rule's values, and writes only the values that changed. Results are stored in ordinary Logseq properties.

## Flow of one recalculation

1. `index.ts` is triggered by a graph change that can touch a rule (`changes.ts`), the hourly timer or the recalculate command; a navigation triggers only when problems wait to be reported or the last run is older than five minutes. `runner.ts` merges triggers into one run at a time.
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
| `changes.ts` | Tells which change events may be ignored | No |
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
- **Whole recalculation.** Every run recomputes all rules and writes only differences. A run that writes nothing ends the cycle. Within a run, `cachedPort` asks the graph once for each lookup.
- **Changes that start no run.** Typing in an ordinary block is most of what happens in a graph. `changes.ts` lets a change through to one query (`plainBlocks`) only when it is typed text or an added block; the run is skipped when every changed block is ordinary. Anything not understood starts a run.
- **Text and URL values.** Logseq stores such a value as a block under the node. `upsertBlockProperty` with a new text adds a block and keeps the old one as a hidden child, so `graph.ts` changes the node's own value block in place (never a shared choice) and sets the property only when the node has no value yet. `removeLeftovers` deletes hidden value blocks from earlier versions; only the recalculate command calls it.
- **Undo.** Logseq puts every plugin write on the undo stack, and plugins are not told that a change is an undo. `compute.ts` remembers each write (`createUndoGuard`); when a stored value is back to what it was before the write while the rule still gives the written value, the engine leaves it. `index.ts` clears the memory after 5 seconds without such a case, and everything is computed again.
- **Text from the graph is hostile.** Rules, titles and values can come from another person on a shared graph. Queries take titles through JSON escaping; marks escape their CSS string and accept only block ids; formulas and text results have size limits; name lookups ignore JavaScript's own object members. `src/security.test.ts` holds the cases.
- **Numbers.** Arithmetic keeps full precision; results are cut to 15 significant digits when they are finished, stored or shown.

## Stored value shapes

Each property type is stored differently (a Date is a link to a journal page, a Number is a value entity). The shapes are recorded in `src/sdk.ts` and decoded in `src/graph.ts`; `scripts/probe-entry.ts` re-checks them against a running app.
