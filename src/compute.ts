import type { RollupFn } from "./rules";

export type Write = { uuid: string; value: number | null };

/** Ten decimals: enough for money and ratios, and it removes binary noise such as 0.30000000000000004. */
export function round(value: number): number {
  return Math.round(value * 1e10) / 1e10;
}

export function aggregate(fn: RollupFn, values: number[]): number | null {
  if (fn === "count") return values.length;
  if (fn === "sum") return round(values.reduce((total, v) => total + v, 0));
  if (values.length === 0) return null;
  if (fn === "avg") return round(values.reduce((total, v) => total + v, 0) / values.length);
  return fn === "min" ? Math.min(...values) : Math.max(...values);
}

/** Writes needed to move stored values to the desired ones. Null removes a stored value. */
export function diffValues(current: Map<string, number>, desired: Map<string, number | null>): Write[] {
  const writes: Write[] = [];
  for (const [uuid, value] of desired) {
    const stored = current.get(uuid);
    if (value === null) {
      if (stored !== undefined) writes.push({ uuid, value: null });
    } else if (stored === undefined || Math.abs(stored - value) > 1e-9) {
      writes.push({ uuid, value });
    }
  }
  return writes;
}
