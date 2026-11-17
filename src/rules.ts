import { type Expr, parseExpression, referencedNames } from "./expr";

export type RollupFn = "sum" | "count" | "avg" | "min" | "max";

export type FormulaRule = {
  kind: "formula";
  text: string;
  tag: string;
  target: string;
  expr: Expr;
  inputs: string[];
};
export type RollupRule = {
  kind: "rollup";
  text: string;
  tag: string;
  target: string;
  fn: RollupFn;
  sourceTag: string;
  sourceProperty: string | null;
  link: string;
};
export type Rule = FormulaRule | RollupRule;
export type RuleError = { text: string; message: string };

const ROLLUP = /^(sum|count|avg|min|max)\s*\((.+)\s+via\s+(.+)\)$/i;

function splitTagProperty(text: string): [string, string] | null {
  const dot = text.indexOf(".");
  if (dot <= 0 || dot === text.length - 1) return null;
  return [text.slice(0, dot).trim(), text.slice(dot + 1).trim()];
}

export function parseRule(line: string): Rule {
  const text = line.trim();
  const eq = text.indexOf("=");
  if (eq < 0) throw new Error("A rule needs an = sign: Tag.Property = expression");
  const left = splitTagProperty(text.slice(0, eq).trim());
  if (!left) throw new Error("The left side must be Tag.Property");
  const [tag, target] = left;
  const right = text.slice(eq + 1).trim();

  const rollup = ROLLUP.exec(right);
  if (rollup) {
    const fn = rollup[1].toLowerCase() as RollupFn;
    const source = rollup[2].trim();
    const link = rollup[3].trim();
    if (fn === "count") {
      return { kind: "rollup", text, tag, target, fn, sourceTag: source, sourceProperty: null, link };
    }
    const parts = splitTagProperty(source);
    if (!parts) throw new Error(`${fn} needs a source property: ${fn}(Tag.Property via Link)`);
    return { kind: "rollup", text, tag, target, fn, sourceTag: parts[0], sourceProperty: parts[1], link };
  }

  const expr = parseExpression(right);
  const inputs = referencedNames(expr);
  if (inputs.includes(target)) throw new Error(`${target} cannot be computed from itself`);
  return { kind: "formula", text, tag, target, expr, inputs };
}

export function parseRules(lines: string[]): { rules: Rule[]; errors: RuleError[] } {
  const rules: Rule[] = [];
  const errors: RuleError[] = [];
  for (const line of lines) {
    const text = line.trim();
    if (!text || text.startsWith("//")) continue;
    try {
      rules.push(parseRule(text));
    } catch (err) {
      errors.push({ text, message: (err as Error).message });
    }
  }
  return { rules, errors };
}
