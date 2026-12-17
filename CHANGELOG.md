# Changelog

## 1.1.1 - 2026-12-17

### Fixed

- Editing no longer freezes on a large graph. The query that looks for `=` formulas on property pages paired every block with every property before it filtered. It ran at each recalculation of everything (when the graph opens, half a minute after an edit, hourly) and kept the database busy for a time that grew with blocks times properties. Typing, Enter and opening a page waited behind it. The query now starts from the properties.
- Queries that follow an edit no longer read every block. They start from the changed nodes and read each node's attributes one by one, so their time does not grow with the graph.

Measured on a throwaway graph of 130,000 blocks (3,000 tagged items), stable desktop app 2.0.4:

| What | 1.1.0 | 1.1.1 |
| --- | --- | --- |
| Formulas query, once per recalculation of everything | 58 s | 21 ms |
| Longest wait for the database after the plugin starts | 56 s | 23 ms |
| Enter after typing: time until the new block is stored | 37 s | 49 ms |
| Enter while 3,000 results are being written | not measured | 58 ms |
| Queries after an edit (each) | 20 to 205 ms | 2 to 8 ms |
| Formula result after one edited number | not measured | 116 ms |

- Queries that read every node of a tag take longer than before when the tag is large (3,000 nodes: 130 to 260 ms each, was 60 to 110 ms), because each node is now read on its own. They run only in a recalculation of everything, one at a time, and the editor is served between them.

## 1.1.0 - 2026-12-17

### Changed

- A change to a node is computed at once, and the time grows only slowly with the graph (0.12 s at 200 items, 0.22 to 0.28 s at 3,000). When you change a value, a tag or a name, or delete a node, the plugin computes only the changed nodes and the results that depend on them: the rollups over the nodes they link to, now and before the change, and the formulas that read their name through a Node property. Until now every change recalculated all rules over all nodes.
- Everything is still computed when the graph opens, when a rule, a formula, a property or a tag changes, once an hour, on `Computed properties: recalculate`, and once in the background 30 seconds after your last change, as a check.
- A rule with a problem is computed over all its nodes on each change until the problem is gone, as before: one node that fails stops the rule for every node.

Measured in app.logseq.com with two formulas and two rollups, after one number was edited:

| Items | Formula result, 1.0.0 | Formula result, 1.1.0 | Rollup, 1.0.0 | Rollup, 1.1.0 | Queries per edit |
| --- | --- | --- | --- | --- | --- |
| 200 | 0.2 s | 0.12 s | 0.3 s | 0.12 to 0.17 s | 60, now 23 |
| 1,000 | 0.6 s | 0.10 to 0.14 s | 0.75 s | 0.17 to 0.22 s | 60, now 23 |
| 3,000 | 1.85 s | 0.22 to 0.28 s | 2.3 s | 0.30 to 0.45 s | 60, now 22 |

## 1.0.2 - 2026-12-17

### Changed

- Typing no longer keeps the database busy. Until now every change in the graph, and every change of page, recalculated all rules. Text typed in an ordinary block now starts no recalculation: a block with no tag and none of the properties the rules use. Measured in app.logseq.com with 60 items and six rules: typing one sentence took 45 queries before and takes 1 now; going to another page and back took 90 and takes none.
- A change that a rule can depend on recalculates as before: a property value, a tag, a deleted block, the name of a tagged node or of a node that a rule reads through a Node property, a rule or a formula.
- Within one recalculation, each lookup is made once and shared by the rules.
- Changing page recalculates only when a problem waits to be shown or the last recalculation is more than five minutes old.

## 1.0.1 - 2026-12-15

### Fixed

- A new Text or URL result no longer leaves the old value behind as a hidden block under the node. Logseq adds a value block on each plugin write of a new text; the plugin now changes the existing value block in place, as a hand edit does.
- `Computed properties: recalculate` removes the hidden value blocks that earlier versions left behind, for the properties that have a rule or a formula, and reports how many. A hidden block that has children is kept.

## 1.0.0 - 2026-12-12

First release listed on the Logseq marketplace. From this version on, the rule syntax, the function names and the rules page title are stable: a change that breaks them needs a new major version.

### Added

- The plugin is marked as working in the web app. It was checked in app.logseq.com.

## 0.1.2 - 2026-12-12

### Security

- A rule or a value with a very long run of digits no longer freezes the plugin. A formula can have at most 5000 characters.
- A formula that makes text longer than 100000 characters is reported as a problem.
- A property titled `constructor`, `toString` or `__proto__` reads as an ordinary property.
- Problem marks accept only block ids and keep messages short.
- The release workflows use actions pinned by commit.

## 0.1.1 - 2026-12-12

### Fixed

- Undo works after a recalculation. Before, each undo took back a computed value and the plugin wrote it again at once, so the edit itself could never be undone. Now a value that undo took back is left alone until 5 seconds pass without another undo.

## 0.1.0 - 2026-12-12

First release.

### Added

- Formula rules on the page `Plugin settings: Computed properties`: `Tag.Property = formula`, computed for every node of the tag and stored in the property.
- Formulas kept on the property: a block that starts with `=` on a property's page computes that property for nodes of any tag.
- Formula language: arithmetic, comparison, `&& || !`, text, dates, lists and 53 functions. The reference in `docs/functions.md` has a tested example for each.
- Rollup rules: `sum`, `count`, `avg`, `min`, `max` over the nodes that link to a node.
- Results stored in Number, Text, URL, Checkbox, Date, DateTime and many-valued Text properties.
- Recalculation when the graph changes, on navigation, hourly, and on the command `Computed properties: recalculate`.
- A rule or formula with a problem shows the message under its block until it is fixed.

### Behaviour to know

- Numbers keep 15 significant digits; `round` and `tofixed` round halves away from zero.
- Comparing different kinds of value (text with a number, a date with text) is an error. Text is ordered as in a dictionary.
- `&&` and `||` let a known side decide when the other side is missing.
- Dates follow the time zone of the device; a date that does not exist is an error.
