import { describe, expect, it } from "vitest";
import { planFor } from "./changes";

const A = "6b23c583-dbbe-49b9-98ba-0a2e23b24da8";
const B = "6b23c582-4f3e-41fa-9052-d02e19cf0dd2";
const C = "00000002-1038-7670-4800-000000000000";
const change = (outlinerOp: unknown, blocks: unknown[], extra = {}) => ({
  blocks: blocks.map((uuid) => ({ uuid })),
  deletedBlockUuids: [],
  txMeta: { outlinerOp },
  ...extra,
});

describe("planFor", () => {
  it("lets typed text and added blocks be ignored when the blocks are ordinary", () => {
    expect(planFor(change("save-block", [A]))).toEqual({ nodes: [A], blocks: [A], mayIgnore: true });
    expect(planFor(change("insert-blocks", [A, B, A]))).toEqual({
      nodes: [A, B],
      blocks: [A, B],
      mayIgnore: true,
    });
    expect(planFor(change("move-blocks", [A]))?.mayIgnore).toBe(true);
  });

  it("follows a delete through the deleted nodes and never ignores it", () => {
    expect(planFor(change("delete-blocks", [A], { deletedBlockUuids: [B] }))).toEqual({
      nodes: [A, B],
      blocks: [A],
      mayIgnore: false,
    });
  });

  it("follows a value edit without checking the blocks for rule text", () => {
    // the property's own page comes along with a value edit; it is no change to the rules
    for (const op of ["set-block-property", "set-block-properties", "delete-property-value", "cycle-todos"])
      expect(planFor(change(op, [A, C]))).toEqual({ nodes: [A, C], blocks: [], mayIgnore: false });
  });

  it("asks for everything on any other kind of change", () => {
    for (const op of [
      "upsert-property",
      "create-page",
      "delete-page",
      "rename-page",
      "batch-import-edn",
      undefined,
    ])
      expect(planFor(change(op, [A]))).toBeNull();
    expect(planFor(change("save-block", [A], { txMeta: null }))).toBeNull();
    expect(planFor({ blocks: [{ uuid: A }] })).toBeNull();
    expect(planFor(null)).toBeNull();
  });

  it("asks for everything when the nodes cannot be named or are too many", () => {
    expect(planFor(change("save-block", []))).toBeNull();
    expect(planFor(change("save-block", [A, undefined]))).toBeNull();
    expect(planFor(change("save-block", [A, 'x"] [?e :a']))).toBeNull();
    expect(planFor(change("save-block", [A], { deletedBlockUuids: "unknown shape" }))).toBeNull();
    expect(planFor(change("save-block", [A], { deletedBlockUuids: ['x"] [?e'] }))).toBeNull();
    const many = Array.from({ length: 201 }, (_, i) => `${A.slice(0, -3)}${100 + i}`);
    expect(planFor(change("set-block-property", many))).toBeNull();
  });

  it("accepts a host that does not report deleted blocks, except for a delete", () => {
    expect(planFor({ blocks: [{ uuid: A }], txMeta: { outlinerOp: "save-block" } })?.nodes).toEqual([A]);
    expect(planFor({ blocks: [{ uuid: A }], txMeta: { outlinerOp: "delete-blocks" } })).toBeNull();
  });
});
