// Every SDK call the plugin makes, and the only casts around the SDK typings.
// Shapes were checked on 2026-11-17 in Logseq-DB 2.0.2 through logseq.api (scripts/probe-entry.ts):
// - upsertBlockProperty accepts the property ident with its leading colon, and takes a number, text,
//   boolean, epoch milliseconds (DateTime), a journal page db id (Date) or an array of text (many values).
// - createJournalPage with a local noon timestamp creates the page for that day.
// - updateBlock on the value block of a Text or URL property changes the value in place, as a hand edit
//   does (checked 2026-12-15 in app.logseq.com); upsertBlockProperty adds a block and keeps the old one.
import type { HostSdk } from "./graph";

export const hostSdk: HostSdk = {
  query: async (text) => ((await logseq.DB.datascriptQuery(text)) ?? []) as unknown[],
  setProperty: (uuid, ident, value) => logseq.Editor.upsertBlockProperty(uuid, ident, value),
  removeProperty: (uuid, ident) => logseq.Editor.removeBlockProperty(uuid, ident),
  updateBlock: (uuid, text) => logseq.Editor.updateBlock(uuid, text),
  removeBlock: (uuid) => logseq.Editor.removeBlock(uuid),
  createJournal: (localNoon) => logseq.Editor.createJournalPage(localNoon),
};
