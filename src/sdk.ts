// Every SDK call the plugin makes, and the only casts around the SDK typings.
// Shapes were checked on 2026-11-17 in Logseq-DB 2.0.2 through logseq.api (scripts/probe-entry.ts):
// - upsertBlockProperty accepts the property ident with its leading colon, and takes a number, text,
//   boolean, epoch milliseconds (DateTime), a journal page db id (Date) or an array of text (many values).
// - createJournalPage with a local noon timestamp creates the page for that day.
import type { HostSdk } from "./graph";

export const hostSdk: HostSdk = {
  query: async (text) => ((await logseq.DB.datascriptQuery(text)) ?? []) as unknown[],
  setProperty: (uuid, ident, value) => logseq.Editor.upsertBlockProperty(uuid, ident, value),
  removeProperty: (uuid, ident) => logseq.Editor.removeBlockProperty(uuid, ident),
  createJournal: (localNoon) => logseq.Editor.createJournalPage(localNoon),
};
