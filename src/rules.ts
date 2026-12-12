import { type Expr, parseExpression, referencedNames } from "./expr";

export type RollupFn = "sum" | "count" | "avg" | "min" | "max";

export type FormulaRule = {
  kind: "formula";
  text: string;
  /** Null for a formula kept on the property: it applies to nodes of any tag. */
  tag: string | null;
  target: string;
  expr: Expr;
  inputs: string[];
};
export type RollupRule = {
  kind: "rollup";
  text: string;
  tag: string | null;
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
  return parseRight(text, left[0], left[1], text.slice(eq + 1).trim());
}

function parseRight(text: string, tag: string | null, target: string, right: string): Rule {
  const rollup = ROLLUP.exec(right);
  if (rollup) {
    const [, name = "", from = "", via = ""] = rollup;
    const fn = name.toLowerCase() as RollupFn;
    const source = from.trim();
    const link = via.trim();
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

/**
 * Formulas kept on properties. Each entry is a property title and the text of a block on that
 * property's page; the block that starts with = is the formula.
 */
export function propertyRules(entries: Array<[string, string]>): { rules: Rule[]; errors: RuleError[] } {
  const byProperty = new Map<string, string[]>();
  for (const [property, block] of entries) {
    const text = block.trim();
    if (!text.startsWith("=")) continue;
    byProperty.set(property, [...(byProperty.get(property) ?? []), text.slice(1).trim()]);
  }
  const rules: Rule[] = [];
  const errors: RuleError[] = [];
  for (const [property, formulas] of byProperty) {
    if (formulas.length > 1) {
      errors.push({ text: property, message: "More than one block starts with = on this property's page" });
      continue;
    }
    const formula = formulas[0] ?? "";
    const text = `${property} = ${formula}`;
    try {
      rules.push(parseRight(text, null, property, formula));
    } catch (err) {
      errors.push({ text, message: (err as Error).message });
    }
  }
  return { rules, errors };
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
