import type { RollupFn } from "./rules";
import { clean, toText, type Value, valuesEqual } from "./values";

/** `before` is the stored value the write replaces. */
export type Write = { uuid: string; value: Value; before: Value };

export function aggregate(fn: RollupFn, values: number[]): number | null {
  if (fn === "count") return values.length;
  if (fn === "sum") return clean(values.reduce((total, v) => total + v, 0));
  if (values.length === 0) return null;
  if (fn === "avg") return clean(values.reduce((total, v) => total + v, 0) / values.length);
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
    if (!same(stored, value)) writes.push({ uuid, value, before: stored });
  }
  return writes;
}

/**
 * Remembers the plugin's recent writes. Logseq puts each of them on the undo stack, so the first undo
 * after a recalculation takes back a computed value, not the user's edit. Writing that value again at
 * once would trap the user: every undo would be answered with a new write.
 */
export type UndoGuard = {
  /** True when the stored value is back to what it was before our write, and the rule still gives what we wrote. */
  undone(key: string, stored: Value, desired: Value): boolean;
  wrote(key: string, before: Value, after: Value): void;
  clear(): void;
};

export function createUndoGuard(limit = 5000): UndoGuard {
  const writes = new Map<string, { before: Value; after: Value }>();
  return {
    undone(key, stored, desired) {
      const last = writes.get(key);
      return last !== undefined && same(last.before, stored) && same(last.after, desired);
    },
    wrote(key, before, after) {
      if (writes.size >= limit) writes.clear();
      writes.set(key, { before, after });
    },
    clear: () => writes.clear(),
  };
}
