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
- [x] T12 Reliability fixes from the adversarial review of 2026-11-30 (`src/reliability.test.ts`, suite run in 5 time zones). Checked 2026-12-04 in the app on computed-ui with the plugin running: 1 × 353178.59 stored as 353178.59, `round(Total / 3, 2) % 0.01` stored 0, a text-with-number comparison reported in the message, nothing rewritten on navigation. Kept as is: a rollup on a property page clears unlinked nodes (documented); `date(text)` keeps a time. Open from the review: UI (errors only in a toast, computed properties not marked, hand edits overwritten silently, updated time bumped), completeness (date units, text to number, substring, weekday, ifs, pow, variadic sum/avg, filtered rollups)
- [x] T13 Problems shown under the rule or formula block (`src/marks.ts`, CSS in the host page, no graph writes). Checked 2026-12-05 in the app on computed-ui: message under a broken rule on the rules page, under a `=` block on a property page, under both blocks of a duplicate, gone after the fix. Not done: a mark on computed properties (pills carry no attribute CSS can match); undo after a recalculation is not checked (the test harness cannot trigger undo)
- [x] T14 Completeness functions from the review (`src/completeness.test.ts`, suite run in 5 time zones): `addmonths`, `monthsbetween`, `yearsbetween`, `weekday`, `week`, `hour`, `minute`, `number`, `slice`, `startswith`, `endswith`, `pow`, `sqrt`, `ifs`, and `sum`/`avg` over several values. Checked 2026-12-05 in the app on computed-ui with the plugin running: one rule per result type used all of them and stored Number 19.5 and 755.485281374239, Text "A W52 App", Checkbox, Date Feb 28th 2026, with no problem reported. Not built: filtered rollups (the reference shows the two-step way: a formula on the source, then a rollup of it). Open: undo after a recalculation (needs a real ⌘Z), docs/examples.md has no rows for the new functions
- [x] T15 Release preparation for 0.1.0 (2026-12-12): `bun audit` clean (overrides for `dompurify` 3.5.1 and `lodash-es` 4.18.1), LICENSE, CI and publish workflows, package metadata, stricter tsconfig flags, `src/__sdk_guard__.ts`, `ARCHITECTURE.md`, hooks released on unload, Install section, first-release changelog entry, screenshot, and a sixth worked example (subscriptions) computed in the app on computed-ui. Released 2026-12-12 as v0.1.0 on the private repo hdansou/logseq-computed-properties: CI and publish workflows passed, the release zip was downloaded and holds version 0.1.0, the new icon and the same bundle as the local build. Not done: making the repo public and the marketplace PR (need the owner's go-ahead)

- [x] T16 Open items closed and undo fixed, 0.1.1 (2026-12-12, in the app on the new graph computed-rel with the plugin running):
  - `encode()` and a URL result: `Project.Folder link = "http://mypc:8000/" + encode(name())` stored `http://mypc:8000/Website%20redesign`
  - Palette commands, typed into the command palette: `open rules` created the rules page with its four example lines and opened it; `recalculate` showed "0 value(s) updated"
  - Undo: with rules running, ⌘Z never reached the input edit (each press took back a computed value that the plugin rewrote; with rules off the same press reverted the edit). Fixed with the undo guard. Checked: edit 3 → 10, three presses gave 10/45/Small, 10/13.5/Small, 3/13.5/Small and stayed; redo restored 10/45/Large; one press alone was healed after the quiet time. ⌘Z was sent through the page's key handler; a control (undo of a text edit) proved that route works
  - Screenshot replaced by a table view of items with the computed Total column
- [x] T17 Security audit and fixes, 0.1.2 (2026-12-12, `src/security.test.ts`): quadratic number patterns made linear and formula length capped (a 200000-digit rule took 37 s to parse), text results capped at 100000 characters, name lookups ignore object members such as `constructor`, marks accept only block ids and cut messages at 300 characters, workflow actions pinned by commit. Found sound: CSS escaping (the host inserts styles as text), notifications (plain text unless they start with `[:`), no eval, no network, no secrets. Reasoned from the code, not run in the app: hostile titles in queries

Open:
- The plugin was not run in the web app (`web` is left out of the manifest) or from a marketplace install
- The teaser video (`docs/teaser.mp4`, not tracked) and the post drafts say 37 functions; it is 53
- Undo was not tried with a physical keyboard (the screen was locked during the check)
- Repo is private; making it public and the marketplace PR need the owner's go-ahead

Later (not in 0.1.0): rollups inside formulas, node (link) results, created/updated as formula inputs, linked page titles inside name(), grouped report block, tag inheritance, running balance.
