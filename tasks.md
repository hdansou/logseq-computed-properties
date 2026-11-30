# Tasks

Scope: REQUIREMENTS.md. Each task is done when its test passes and, for T6 onward, when it is checked in the app.

- [x] T1 Scaffold (package, Vite, Vitest, Biome)
- [x] T2 Expression parser and evaluator (`+ - * /`, parentheses, property names)
- [x] T3 Rule parser (formula and rollup lines)
- [x] T4 Pure computation (formula per node, rollup per target, diff against stored values)
- [x] T5 Engine over a graph port (resolve names, compute, write only changes, report errors)
- [x] T6 Graph adapter (datascript queries, property writes), checked 2026-11-17 in Logseq-DB 2.0.2 on graph computed-lab through logseq.api (scripts/probe-entry.ts)
- [x] T6b Typed language: comparison, boolean, text, date and list functions; results in Number, Text, Checkbox, Date, DateTime and many-valued Text. Checked 2026-11-17 in Logseq-DB 2.0.2 on computed-lab through logseq.api: every result type stored and read back, second run wrote nothing
- [x] T7 Plugin wiring (rules page, recalculate on change, commands). Built and typechecked; NOT yet loaded as a plugin in the app
- [x] T8 Plugin loaded in the desktop app by the owner (dev install from this folder). Checked 2026-11-28 in a second instance of Logseq-DB on computed-lab with the plugin running: a rule edit recalculates within a second, problems are reported in one message. Not checked: the two commands from the palette
- [x] T10 Formulas kept on the property (a block starting with `=` on the property's page). Checked 2026-11-28 in the app on computed-lab: typed on the Total page, totals followed; formula edit, input change, second `=` block reported, rollup on Transaction count restored a hand-changed value
- [x] T9 README and CHANGELOG
- [x] T11 `name()` in formulas. Checked 2026-11-29 in the app on computed-demo: `= name() + " (" + Quantity + ")"` on the Label property gave "Notebook (10)"; a name with a link keeps the stored `[[uuid]]` form

Later (not in 0.1.0): rollups inside formulas, node (link) results, created/updated as formula inputs, linked page titles inside name(), grouped report block, tag inheritance, running balance.
