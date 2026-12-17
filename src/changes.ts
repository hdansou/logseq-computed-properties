// Which changes can be ignored. Typing in an ordinary block is most of what happens in a graph and
// cannot change a result; a pass for each such change kept the database busy for nothing.

/** What the app reports with a change; only the parts read here (probed 2026-12-17 in app.logseq.com). */
export type ChangeEvent = {
  blocks?: Array<{ uuid?: unknown }> | null;
  deletedBlockUuids?: unknown;
  txMeta?: { outlinerOp?: unknown } | null;
} | null;

/** Text typed in a block, and a block added. Every other kind of change starts a pass. */
const TEXT_EDITS = ["save-block", "insert-blocks"];
const MAX_CHECKED = 20;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The blocks to look at before a change is ignored; see Graph.plainBlocks. Null when the change
 * starts a pass whatever the blocks are: anything not understood counts as a change to the rules' data.
 */
export function blocksToCheck(event: ChangeEvent): string[] | null {
  if (!event || !TEXT_EDITS.includes(String(event.txMeta?.outlinerOp))) return null;
  const deleted = event.deletedBlockUuids ?? [];
  if (!Array.isArray(deleted) || deleted.length > 0) return null;
  const uuids = [...new Set((event.blocks ?? []).map((block) => block?.uuid))];
  if (uuids.length === 0 || uuids.length > MAX_CHECKED) return null;
  return uuids.every((uuid): uuid is string => typeof uuid === "string" && UUID.test(uuid)) ? uuids : null;
}
