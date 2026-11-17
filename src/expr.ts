// Arithmetic over property names: numbers, names, + - * /, parentheses, unary minus.
// A name is any run of characters without an operator; [brackets] allow operators inside a name.

export type Expr =
  | { type: "number"; value: number }
  | { type: "name"; name: string }
  | { type: "negate"; operand: Expr }
  | { type: "binary"; op: "+" | "-" | "*" | "/"; left: Expr; right: Expr };

type Token = { type: "number"; value: number } | { type: "name"; name: string } | { type: "op"; op: string };

const OPERATORS = "+-*/()";
const NUMBER = /^\d+(\.\d+)?$/;

function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (/\s/.test(ch)) {
      i++;
    } else if (OPERATORS.includes(ch)) {
      tokens.push({ type: "op", op: ch });
      i++;
    } else if (ch === "[") {
      const end = text.indexOf("]", i);
      if (end < 0) throw new Error("Missing ] in expression");
      tokens.push({ type: "name", name: text.slice(i + 1, end).trim() });
      i = end + 1;
    } else {
      let end = i;
      while (end < text.length && !OPERATORS.includes(text[end]) && text[end] !== "[") end++;
      const word = text.slice(i, end).trim();
      tokens.push(NUMBER.test(word) ? { type: "number", value: Number(word) } : { type: "name", name: word });
      i = end;
    }
  }
  return tokens;
}

export function parseExpression(text: string): Expr {
  const tokens = tokenize(text);
  let pos = 0;
  const isOp = (op: string) => {
    const token = tokens[pos];
    return token?.type === "op" && token.op === op;
  };

  function primary(): Expr {
    const token = tokens[pos++];
    if (!token) throw new Error("Expression ends too early");
    if (token.type === "number") return token;
    if (token.type === "name") {
      if (!token.name) throw new Error("Empty property name");
      return token;
    }
    if (token.op === "-") return { type: "negate", operand: primary() };
    if (token.op === "(") {
      const inner = sum();
      if (!isOp(")")) throw new Error("Missing ) in expression");
      pos++;
      return inner;
    }
    throw new Error(`Unexpected ${token.op} in expression`);
  }

  function product(): Expr {
    let left = primary();
    while (isOp("*") || isOp("/")) {
      const op = (tokens[pos++] as { op: "*" | "/" }).op;
      left = { type: "binary", op, left, right: primary() };
    }
    return left;
  }

  function sum(): Expr {
    let left = product();
    while (isOp("+") || isOp("-")) {
      const op = (tokens[pos++] as { op: "+" | "-" }).op;
      left = { type: "binary", op, left, right: product() };
    }
    return left;
  }

  const expr = sum();
  if (pos < tokens.length) throw new Error("Unexpected text after expression");
  return expr;
}

export function referencedNames(expr: Expr): string[] {
  const names = new Set<string>();
  const walk = (node: Expr) => {
    if (node.type === "name") names.add(node.name);
    else if (node.type === "negate") walk(node.operand);
    else if (node.type === "binary") {
      walk(node.left);
      walk(node.right);
    }
  };
  walk(expr);
  return [...names];
}

/** Null when an input is missing or a divisor is zero. */
export function evaluate(expr: Expr, values: Record<string, number>): number | null {
  switch (expr.type) {
    case "number":
      return expr.value;
    case "name":
      return values[expr.name] ?? null;
    case "negate": {
      const operand = evaluate(expr.operand, values);
      return operand === null ? null : -operand;
    }
    case "binary": {
      const left = evaluate(expr.left, values);
      const right = evaluate(expr.right, values);
      if (left === null || right === null) return null;
      if (expr.op === "+") return left + right;
      if (expr.op === "-") return left - right;
      if (expr.op === "*") return left * right;
      return right === 0 ? null : left / right;
    }
  }
}
