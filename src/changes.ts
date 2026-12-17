// What a change reported by the app asks of the plugin: nothing, a pass over the changed nodes, or a
// pass over everything. Anything not understood asks for everything.

/** What the app reports with a change; only the parts read here (probed 2026-12-17 in app.logseq.com). */
export type ChangeEvent = {
  blocks?: Array<{ uuid?: unknown }> | null;
  deletedBlockUuids?: unknown;
  txMeta?: { outlinerOp?: unknown } | null;
} | null;

/**
 * Edits of blocks as text or as an outline. They can change a rule or a formula (a block on the rules
 * page or on a property's page), and most of them touch only ordinary blocks.
 */
const BLOCK_EDITS = [
  "save-block",
  "insert-blocks",
  "paste",
  "insert-template-blocks",
  "delete-blocks",
  "move-blocks",
  "indent-outdent-blocks",
  "collapse-expand-blocks",
];
/** Edits of property values on nodes. The property's own page comes along as a changed block. */
const VALUE_EDITS = [
  "set-block-property",
  "set-block-properties",
  "batch-set-property",
  "remove-block-property",
  "batch-remove-property",
  "delete-property-value",
  "batch-delete-property-value",
  "create-property-text-block",
  "cycle-todos",
];
const MAX_NODES = 200;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Plan = {
  /** The changed and the deleted nodes. */
  nodes: string[];
  /** The changed blocks of a block edit: to be checked for rule text before a pass over `nodes` alone. */
  blocks: string[];
  /** No pass at all when every one of `blocks` is ordinary; see Graph.plainBlocks. */
  mayIgnore: boolean;
};

function uuidsOf(items: unknown): string[] | null {
  if (!Array.isArray(items)) return null;
  return items.every((item): item is string => typeof item === "string" && UUID.test(item)) ? items : null;
}

/** Null asks for a pass over everything. */
export function planFor(event: ChangeEvent): Plan | null {
  const op = String(event?.txMeta?.outlinerOp);
  const blockEdit = BLOCK_EDITS.includes(op);
  if (!event || !(blockEdit || VALUE_EDITS.includes(op))) return null;
  const blocks = uuidsOf((event.blocks ?? []).map((block) => block?.uuid));
  // A host that does not say which blocks a delete removed cannot be followed.
  const deleted = uuidsOf(event.deletedBlockUuids ?? (op === "delete-blocks" ? null : []));
  if (!blocks || !deleted) return null;
  const nodes = [...new Set([...blocks, ...deleted])];
  if (blocks.length === 0 || nodes.length > MAX_NODES) return null;
  return {
    nodes,
    blocks: blockEdit ? [...new Set(blocks)] : [],
    mayIgnore: blockEdit && deleted.length === 0,
  };
}
