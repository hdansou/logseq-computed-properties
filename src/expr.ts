// The formula language: numbers, "text", true/false, property names, operators and function calls.
// A property name is any run of characters without an operator character, so names may contain spaces;
// [brackets] allow operator characters inside a name. Boolean operators are symbols (&& || !) so that
// words such as "and" stay usable in names.

import { type Context, compare, FUNCTIONS, sameKind } from "./functions";
import {
  addDays,
  clean,
  daysBetween,
  isDate,
  plain,
  sized,
  toText,
  typeName,
  type Value,
  valuesEqual,
} from "./values";

type BinaryOp = "+" | "-" | "*" | "/" | "%" | "==" | "!=" | "<" | "<=" | ">" | ">=" | "&&" | "||";

export type Expr =
  | { type: "literal"; value: Value }
  | { type: "name"; name: string }
  | { type: "unary"; op: "-" | "!"; operand: Expr }
  | { type: "binary"; op: BinaryOp; left: Expr; right: Expr }
  | { type: "call"; fn: string; args: Expr[] };

type Token = { type: "literal"; value: Value } | { type: "name"; name: string } | { type: "op"; op: string };

const SYMBOLS = ["&&", "||", "==", "!=", "<=", ">=", "+", "-", "*", "/", "%", "(", ")", ",", "<", ">", "!"];
const SPECIAL = '+-*/%(),<>=!&|"[]';
// Written so that a long run of digits is read in one pass (no overlapping alternatives).
const NUMBER = /^(\d+(\.\d*)?|\.\d+)(e\d+)?$/i;
/** A longer formula is refused: every graph change parses every rule again. */
const MAX_FORMULA = 5000;
/** Names bound inside the second argument of filter and map. */
const LAMBDA_NAMES = ["value", "index"];

function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < text.length) {
    const ch = text.charAt(i);
    const symbol = SYMBOLS.find((s) => text.startsWith(s, i));
    if (/\s/.test(ch)) {
      i++;
    } else if (symbol) {
      tokens.push({ type: "op", op: symbol });
      i += symbol.length;
    } else if (ch === '"') {
      let value = "";
      i++;
      while (i < text.length && text[i] !== '"') {
        if (text[i] === "\\" && i + 1 < text.length) i++;
        value += text[i++];
      }
      if (i >= text.length) throw new Error('Missing closing " in formula');
      i++;
      tokens.push({ type: "literal", value });
    } else if (ch === "[") {
      const end = text.indexOf("]", i);
      if (end < 0) throw new Error("Missing ] in formula");
      tokens.push({ type: "name", name: text.slice(i + 1, end).trim() });
      i = end + 1;
    } else if (SPECIAL.includes(ch)) {
      throw new Error(`Unexpected ${ch} in formula`);
    } else {
      let end = i;
      while (end < text.length && !SPECIAL.includes(text.charAt(end))) end++;
      const word = text.slice(i, end).trim().replace(/\s+/g, " ");
      if (NUMBER.test(word)) tokens.push({ type: "literal", value: Number(word) });
      else if (word === "true" || word === "false") tokens.push({ type: "literal", value: word === "true" });
      else tokens.push({ type: "name", name: word });
      i = end;
    }
  }
  return tokens;
}

const LEVELS: BinaryOp[][] = [
  ["||"],
  ["&&"],
  ["==", "!=", "<", "<=", ">", ">="],
  ["+", "-"],
  ["*", "/", "%"],
];

export function parseExpression(text: string): Expr {
  if (text.length > MAX_FORMULA) throw new Error(`A formula can have at most ${MAX_FORMULA} characters`);
  const tokens = tokenize(text);
  let pos = 0;
  const peekOp = () => {
    const token = tokens[pos];
    return token?.type === "op" ? token.op : null;
  };
  const take = (op: string) => {
    if (peekOp() !== op) throw new Error(`Missing ${op} in formula`);
    pos++;
  };

  function call(name: string): Expr {
    const fn = name.toLowerCase();
    // hasOwn: "constructor" and "__proto__" are not functions of the language.
    const spec = Object.hasOwn(FUNCTIONS, fn) ? FUNCTIONS[fn] : undefined;
    if (!spec)
      throw new Error(
        `Unknown function ${name}(). If "${name}" starts a property title that has parentheses, write the title in [brackets]`,
      );
    take("(");
    const args: Expr[] = [];
    if (peekOp() !== ")") {
      do args.push(level(0));
      while (peekOp() === "," && ++pos);
    }
    take(")");
    if (fn === "ifs" && (args.length < 3 || args.length % 2 === 0))
      throw new Error("ifs expects condition, value pairs and then a last value for every other case");
    if (args.length < spec.min || args.length > spec.max) {
      const wanted =
        spec.min === spec.max
          ? `${spec.min}`
          : `${spec.min} to ${spec.max === Infinity ? "any number of" : spec.max}`;
      throw new Error(`${name}() takes ${wanted} argument(s), got ${args.length}`);
    }
    return { type: "call", fn, args };
  }

  function primary(): Expr {
    const token = tokens[pos++];
    if (!token) throw new Error("Formula ends too early");
    if (token.type === "literal") return token;
    if (token.type === "name") {
      if (!token.name) throw new Error("Empty property name");
      return peekOp() === "(" ? call(token.name) : token;
    }
    if (token.op === "-" || token.op === "!") return { type: "unary", op: token.op, operand: primary() };
    if (token.op === "(") {
      const inner = level(0);
      take(")");
      return inner;
    }
    throw new Error(`Unexpected ${token.op} in formula`);
  }

  function level(depth: number): Expr {
    if (depth === LEVELS.length) return primary();
    let left = level(depth + 1);
    for (let op = peekOp(); op && (LEVELS[depth] as string[]).includes(op); op = peekOp()) {
      pos++;
      left = { type: "binary", op: op as BinaryOp, left, right: level(depth + 1) };
    }
    return left;
  }

  const expr = level(0);
  if (pos < tokens.length) throw new Error("Unexpected text after formula");
  return expr;
}

/** Property names a formula reads, in order of first use. */
export function referencedNames(expr: Expr): string[] {
  const names = new Set<string>();
  const walk = (node: Expr, bound: string[]) => {
    if (node.type === "name") {
      if (!bound.includes(node.name)) names.add(node.name);
    } else if (node.type === "unary") {
      walk(node.operand, bound);
    } else if (node.type === "binary") {
      walk(node.left, bound);
      walk(node.right, bound);
    } else if (node.type === "call") {
      const lambda = node.fn === "filter" || node.fn === "map";
      node.args.forEach((arg, i) => {
        walk(arg, lambda && i === 1 ? LAMBDA_NAMES : bound);
      });
    }
  };
  walk(expr, []);
  return [...names];
}

/** True when the formula calls the function anywhere. */
export function callsFunction(expr: Expr, fn: string): boolean {
  if (expr.type === "unary") return callsFunction(expr.operand, fn);
  if (expr.type === "binary") return callsFunction(expr.left, fn) || callsFunction(expr.right, fn);
  if (expr.type === "call") return expr.fn === fn || expr.args.some((arg) => callsFunction(arg, fn));
  return false;
}

export type Env = Context & { values: Record<string, Value> };

function arithmetic(op: BinaryOp, left: Exclude<Value, null>, right: Exclude<Value, null>): Value {
  if (op === "+" && (typeof left === "string" || typeof right === "string"))
    return sized(toText(left) + toText(right));
  if (isDate(left)) {
    if (op === "-" && isDate(right)) return daysBetween(left, right);
    if ((op === "+" || op === "-") && typeof right === "number")
      return addDays(left, op === "+" ? right : -right);
  }
  if (op === "+" && typeof left === "number" && isDate(right)) return addDays(right, left);
  if (typeof left !== "number" || typeof right !== "number") {
    throw new Error(`${op} needs numbers, got ${typeName(left)} and ${typeName(right)}`);
  }
  if (op === "+") return left + right;
  if (op === "-") return left - right;
  if (op === "*") return left * right;
  if (right === 0) return null;
  return op === "/" ? left / right : remainder(clean(left), clean(right));
}

/** Remainder on the decimal digits, so 0.3 % 0.1 is 0. The sign follows the left side. */
function remainder(left: number, right: number): number {
  const decimals = (n: number) => (plain(n).split(".")[1] ?? "").length;
  const factor = 10 ** Math.max(decimals(left), decimals(right));
  return (Math.round(left * factor) % Math.round(right * factor)) / factor;
}

/** Removes binary noise from a finished result. Steps in between keep full precision, so 1 / 3 * 3 is 1. */
function tidy(value: Value): Value {
  if (typeof value === "number") return clean(value);
  return Array.isArray(value) ? value.map(tidy) : value;
}

const truthy = (value: Value, what: string): boolean => {
  if (typeof value !== "boolean") throw new Error(`${what} needs true/false, got ${typeName(value)}`);
  return value;
};

/** The result is null ("nothing") when an input is missing or a divisor is zero. Type mismatches throw. */
export function evaluate(expr: Expr, env: Env): Value {
  return tidy(compute(expr, env));
}

/** && and ||: a side that settles the answer wins, even when the other side is missing or not evaluated. */
function logic(op: "&&" | "||", expr: { left: Expr; right: Expr }, env: Env): Value {
  const settles = op === "||";
  const left = compute(expr.left, env);
  if (left !== null && truthy(left, op) === settles) return settles;
  const right = compute(expr.right, env);
  if (right !== null && truthy(right, op) === settles) return settles;
  return left === null || right === null ? null : !settles;
}

function compute(expr: Expr, env: Env): Value {
  switch (expr.type) {
    case "literal":
      return expr.value;
    case "name":
      // hasOwn: a node without a property called "constructor" must not read JavaScript's own.
      return Object.hasOwn(env.values, expr.name) ? (env.values[expr.name] ?? null) : null;
    case "unary": {
      const operand = compute(expr.operand, env);
      if (operand === null) return null;
      if (expr.op === "!") return !truthy(operand, "!");
      if (typeof operand !== "number") throw new Error(`- needs a number, got ${typeName(operand)}`);
      return -operand;
    }
    case "binary": {
      if (expr.op === "&&" || expr.op === "||") return logic(expr.op, expr, env);
      const left = compute(expr.left, env);
      const right = compute(expr.right, env);
      if (left === null || right === null) return null;
      switch (expr.op) {
        case "==":
          sameKind(left, right);
          return valuesEqual(left, right);
        case "!=":
          sameKind(left, right);
          return !valuesEqual(left, right);
        case "<":
          return compare(left, right) < 0;
        case "<=":
          return compare(left, right) <= 0;
        case ">":
          return compare(left, right) > 0;
        case ">=":
          return compare(left, right) >= 0;
        default:
          return arithmetic(expr.op, left, right);
      }
    }
    case "call":
      return callFunction(expr.fn, expr.args, env);
  }
}

function callFunction(fn: string, args: Expr[], env: Env): Value {
  const spec = FUNCTIONS[fn];
  if (!spec) throw new Error(`Unknown function ${fn}()`);
  // The parser checked the number of arguments, so a missing one is a bug in the function table.
  const arg = (i: number): Expr => {
    const expr = args[i];
    if (!expr) throw new Error(`${fn}() is missing argument ${i + 1}`);
    return expr;
  };
  if (!("lazy" in spec)) {
    const values = args.map((arg) => compute(arg, env));
    return values.some((v) => v === null) ? null : sized(spec.run(values as Exclude<Value, null>[], env, fn));
  }
  if (fn === "if") {
    const condition = compute(arg(0), env);
    return condition === null ? null : compute(arg(truthy(condition, "if") ? 1 : 2), env);
  }
  if (fn === "ifs") {
    for (let i = 0; i + 1 < args.length; i += 2) {
      const condition = compute(arg(i), env);
      if (condition === null) return null;
      if (truthy(condition, "ifs")) return compute(arg(i + 1), env);
    }
    return compute(arg(args.length - 1), env);
  }
  if (fn === "empty") {
    const value = compute(arg(0), env);
    return value === null || value === "" || (Array.isArray(value) && value.length === 0);
  }
  if (fn === "default") return compute(arg(0), env) ?? compute(arg(1), env);

  const items = compute(arg(0), env);
  if (items === null) return null;
  if (!Array.isArray(items)) throw new Error(`${fn} expects a list, got ${typeName(items)}`);
  const each = (value: Value, index: number) =>
    compute(arg(1), { ...env, values: { ...env.values, value, index } });
  return fn === "map"
    ? items.map(each)
    : items.filter((value, index) => {
        const keep = each(value, index);
        return keep !== null && truthy(keep, "filter");
      });
}
