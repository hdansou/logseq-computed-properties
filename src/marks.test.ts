import { describe, expect, it } from "vitest";
import { blocksByText, markStyle, NO_MARKS } from "./marks";

describe("blocksByText", () => {
  it("finds the blocks behind a rule text and behind a property", () => {
    const found = blocksByText(
      [
        ["Item.Total = Quantity * Price", "u1"],
        ["  Item.Bad = (  ", "u2"],
      ],
      [
        ["Size", "= Total > 5", "u3"],
        ["Dup", "= 1 + A", "u4"],
        ["Dup", "=  2 + A", "u5"],
      ],
    );
    expect(found.get("Item.Bad = (")).toEqual(["u2"]);
    expect(found.get("Size = Total > 5")).toEqual(["u3"]);
    expect(found.get("Dup")).toEqual(["u4", "u5"]);
    expect(found.get("Dup = 2 + A")).toEqual(["u5"]);
  });
});

const U1 = "63211ada-94a4-4e3d-bc0c-78b33e1bc06e";
const U2 = "6b13aa09-251e-44f3-9627-18c3b73179bc";

describe("markStyle", () => {
  it("gives a style without rules when there is nothing to show", () => {
    expect(markStyle([])).toBe(NO_MARKS);
    expect(NO_MARKS).not.toContain("{");
  });
  it("puts the message under each block of a problem", () => {
    const css = markStyle([{ blocks: [U1, U2], message: 'Property "X" not found' }]);
    expect(css).toContain(`div.ls-block[blockid="${U1}"]::after`);
    expect(css).toContain(`div.ls-block[blockid="${U2}"]::after`);
    expect(css).toContain('content:"⚠ Property \\"X\\" not found"');
  });
  it("joins the messages of one block and keeps the text on one line", () => {
    const css = markStyle([
      { blocks: [U1], message: "first\nline" },
      { blocks: [U1], message: "second \\ one" },
    ]);
    expect(css.split(`blockid="${U1}"`)).toHaveLength(2);
    expect(css).toContain('content:"⚠ first line · second \\\\ one"');
  });
});
