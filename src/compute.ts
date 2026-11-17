import type { RollupFn } from "./rules";
import { round, toText, type Value, valuesEqual } from "./values";

export type Write = { uuid: string; value: Value };

export function aggregate(fn: RollupFn, values: number[]): number | null {
  if (fn === "count") return values.length;
  if (fn === "sum") return round(values.reduce((total, v) => total + v, 0));
  if (values.length === 0) return null;
  if (fn === "avg") return round(values.reduce((total, v) => total + v, 0) / values.length);
  return fn === "min" ? Math.min(...values) : Math.max(...values);
}

/** Stored lists come back in no fixed order, so lists are compared without regard to order. */
function same(a: Value, b: Value): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return valuesEqual([...a].map(toText).sort(), [...b].map(toText).sort());
  }
  return valuesEqual(a, b);
}

/** Writes needed to move stored values to the desired ones. Null removes a stored value. */
export function diffValues(current: Map<string, Value>, desired: Map<string, Value>): Write[] {
  const writes: Write[] = [];
  for (const [uuid, value] of desired) {
    const stored = current.get(uuid) ?? null;
    if (!same(stored, value)) writes.push({ uuid, value });
  }
  return writes;
}
