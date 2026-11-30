import { mkdirSync, writeFileSync } from "node:fs";
import { renderReference } from "../src/reference-doc";

mkdirSync("docs", { recursive: true });
writeFileSync("docs/functions.md", renderReference());
