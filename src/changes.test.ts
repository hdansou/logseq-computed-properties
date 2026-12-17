import { describe, expect, it } from "vitest";
import { blocksToCheck } from "./changes";

const A = "6b23c583-dbbe-49b9-98ba-0a2e23b24da8";
const B = "6b23c582-4f3e-41fa-9052-d02e19cf0dd2";
const typed = (blocks: unknown[], extra = {}) => ({
  blocks: blocks.map((uuid) => ({ uuid })),
  deletedBlockUuids: [],
  txMeta: { outlinerOp: "save-block" },
  ...extra,
});

describe("blocksToCheck", () => {
  it("gives the changed blocks when text was typed or a block was added", () => {
    expect(blocksToCheck(typed([A]))).toEqual([A]);
    expect(blocksToCheck(typed([A, B, A], { txMeta: { outlinerOp: "insert-blocks" } }))).toEqual([A, B]);
  });

  it("gives null for every other kind of change", () => {
    for (const outlinerOp of ["set-block-property", "delete-blocks", "delete-page", "move-blocks", undefined])
      expect(blocksToCheck(typed([A], { txMeta: { outlinerOp } }))).toBeNull();
    expect(blocksToCheck(typed([A], { txMeta: null }))).toBeNull();
    expect(blocksToCheck({ blocks: [{ uuid: A }] })).toBeNull();
  });

  it("gives null when a block was deleted", () => {
    expect(blocksToCheck(typed([A], { deletedBlockUuids: [B] }))).toBeNull();
    expect(blocksToCheck(typed([A], { deletedBlockUuids: "unknown shape" }))).toBeNull();
  });

  it("gives null when the blocks cannot be named or are too many to check", () => {
    expect(blocksToCheck(typed([]))).toBeNull();
    expect(blocksToCheck(typed([A, undefined]))).toBeNull();
    expect(blocksToCheck(typed([A, 'x"] [?e :a']))).toBeNull();
    expect(
      blocksToCheck(typed(Array.from({ length: 21 }, (_, i) => `${A.slice(0, -2)}${10 + i}`))),
    ).toBeNull();
    expect(blocksToCheck(null)).toBeNull();
  });

  it("accepts a host that does not report deleted blocks", () => {
    expect(blocksToCheck({ blocks: [{ uuid: A }], txMeta: { outlinerOp: "save-block" } })).toEqual([A]);
  });
});
