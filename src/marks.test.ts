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

describe("markStyle", () => {
  it("gives a style without rules when there is nothing to show", () => {
    expect(markStyle([])).toBe(NO_MARKS);
    expect(NO_MARKS).not.toContain("{");
  });
  it("puts the message under each block of a problem", () => {
    const css = markStyle([{ blocks: ["u1", "u2"], message: 'Property "X" not found' }]);
    expect(css).toContain('div.ls-block[blockid="u1"]::after');
    expect(css).toContain('div.ls-block[blockid="u2"]::after');
    expect(css).toContain('content:"⚠ Property \\"X\\" not found"');
  });
  it("joins the messages of one block and keeps the text on one line", () => {
    const css = markStyle([
      { blocks: ["u1"], message: "first\nline" },
      { blocks: ["u1"], message: "second \\ one" },
    ]);
    expect(css.match(/blockid="u1"/g)).toHaveLength(1);
    expect(css).toContain('content:"⚠ first line · second \\\\ one"');
  });
});
