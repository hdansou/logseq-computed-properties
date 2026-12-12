import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FUNCTIONS } from "./functions";
import { GROUPS, OPERATORS, runExample } from "./reference";
import { renderReference } from "./reference-doc";

const entries = GROUPS.flatMap((group) => group.entries);

describe("function reference", () => {
  it("documents every function exactly once", () => {
    expect(entries.map((entry) => entry.name).sort()).toEqual(Object.keys(FUNCTIONS).sort());
  });

  it.each([...OPERATORS, ...entries])("example for $name gives the stated result", ({ name, example }) => {
    expect(runExample(example).result).toBe(example.result);
    if (name in FUNCTIONS) expect(example.formula).toContain(`${name}(`);
  });

  it("README.md names every function", () => {
    const readme = readFileSync("README.md", "utf8");
    expect(Object.keys(FUNCTIONS).filter((name) => !readme.includes(`\`${name}\``))).toEqual([]);
  });

  it("docs/examples.md uses every function that was checked in the app", () => {
    const examples = readFileSync("docs/examples.md", "utf8");
    // encode() and URL results have unit tests only; add a row once they are checked in the app.
    expect(Object.keys(FUNCTIONS).filter((name) => !examples.includes(`${name}(`))).toEqual(["encode"]);
  });

  it("docs/functions.md is up to date (run `bun run docs`)", () => {
    expect(readFileSync("docs/functions.md", "utf8")).toBe(renderReference());
  });
});
