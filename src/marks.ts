// What the plugin shows in the app: a message under a rule or formula block that has a problem. It is
// CSS for the host page, so nothing is written to the graph and the marks disappear with the plugin.
// Computed properties are not marked: a property shown as a pill under a block carries no attribute
// that CSS could match (checked 2026-12-05 in Logseq-DB), so a mark would appear on some and not others.

export const NO_MARKS = "/* computed properties: no problems */";

export type Mark = { blocks: string[]; message: string };

const quoted = (text: string) => `"${text.replace(/\s+/g, " ").replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
const add = (map: Map<string, string[]>, key: string, block: string) =>
  map.set(key, [...(map.get(key) ?? []), block]);

/**
 * Block uuids by the text a problem is reported under: a rule line of the rules page, `Property = formula`
 * for a formula kept on a property, and the property title alone (all its formula blocks).
 */
export function blocksByText(
  lines: Array<[text: string, block: string]>,
  formulas: Array<[property: string, text: string, block: string]>,
): Map<string, string[]> {
  const found = new Map<string, string[]>();
  for (const [text, block] of lines) add(found, text.trim(), block);
  for (const [property, text, block] of formulas) {
    add(found, `${property} = ${text.trim().slice(1).trim()}`, block);
    add(found, property, block);
  }
  return found;
}

/** A block id goes into a CSS selector, so anything that is not an id is left out. */
const BLOCK_ID = /^[0-9a-f-]{36}$/i;
/** Messages can quote text from the graph; a mark stays readable and small. */
const MAX_MESSAGE = 300;

export function markStyle(marks: Mark[]): string {
  const messages = new Map<string, string[]>();
  for (const mark of marks)
    for (const block of mark.blocks)
      if (BLOCK_ID.test(block)) add(messages, block, mark.message.slice(0, MAX_MESSAGE));
  const rules = [...messages].map(
    ([block, texts]) =>
      `div.ls-block[blockid=${quoted(block)}]::after{content:${quoted(`⚠ ${texts.join(" · ")}`)};display:block;margin:0 0 6px 28px;font-size:12px;line-height:1.4;color:var(--rx-red-11,#c0392b)}`,
  );
  // Never empty: the host keeps the previous style when it is given an empty one (seen 2026-12-05).
  return rules.join("\n") || NO_MARKS;
}
