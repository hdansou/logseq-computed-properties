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
- [ ] T8 Load the built plugin in the desktop app (needs the owner: a plugin install touches the shared profile). Check: commands appear, a rule edit recalculates, a bad rule is reported once, values show in table views
- [x] T9 README and CHANGELOG

Later (not in 0.1.0): rollups inside formulas, node (link) results, node name and created/updated as formula inputs, grouped report block, tag inheritance, running balance.
