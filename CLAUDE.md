# Computed Properties

Logseq DB plugin: formula and rollup properties. Read `REQUIREMENTS.md`, `tasks.md`, `README.md` first.

- Package manager bun; lint and format with Biome. `bun run validate` before every commit.
- Dev port 8297, preview 8298.
- Layout: `values.ts`, `functions.ts`, `expr.ts`, `rules.ts`, `compute.ts`, `engine.ts`, `changes.ts`, `runner.ts` are pure (no DOM, no SDK). `graph.ts` builds datascript queries over an injected `HostSdk`. `sdk.ts` holds every SDK call. `index.ts` wires them.
- A new function is one entry in `FUNCTIONS` (`src/functions.ts`), one entry with a tested example in `src/reference.ts` (then `bun run docs`), and its name in the README table. Tests fail when one is missing.
- Stored shapes per property type are documented in `src/sdk.ts` and `decode` in `src/graph.ts`. Re-probe them with `scripts/probe-entry.ts` before changing either.
- Test graphs: `computed-lab`, `computed-ui` (throwaway). Never test on a real graph.
- Run the suite under `TZ=America/Santiago` as well: it has a day without midnight.
- Release: push a `v*` tag; `.github/workflows/publish.yml` validates, zips and publishes. See `ARCHITECTURE.md` for the module map.
- Semver, with a CHANGELOG line in the same commit as each change.
