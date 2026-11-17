# Computed Properties

Logseq DB plugin: formula and rollup properties. Read `REQUIREMENTS.md`, `tasks.md`, `README.md` first.

- Package manager bun; lint and format with Biome. `bun run validate` before every commit.
- Dev port 8297, preview 8298.
- Layout: `values.ts`, `functions.ts`, `expr.ts`, `rules.ts`, `compute.ts`, `engine.ts`, `runner.ts` are pure (no DOM, no SDK). `graph.ts` builds datascript queries over an injected `HostSdk`. `sdk.ts` holds every SDK call. `index.ts` wires them.
- A new function is one entry in `FUNCTIONS` (`src/functions.ts`), one test in `src/expr.test.ts`, one cell in the README table.
- Stored shapes per property type are documented in `src/sdk.ts` and `decode` in `src/graph.ts`. Re-probe them with `scripts/probe-entry.ts` before changing either.
- Test graph: `computed-lab` (throwaway). Never test on a real graph.
- Semver, with a CHANGELOG line in the same commit as each change.
