import "@logseq/libs";
import { createUndoGuard } from "./compute";
import { cleanLeftovers, type RuleResult, runRules } from "./engine";
import { createGraph, RULES_PAGE } from "./graph";
import { blocksByText, type Mark, markStyle, NO_MARKS } from "./marks";
import { parseRules, propertyRules, type RuleError } from "./rules";
import { createRunner } from "./runner";
import { hostSdk } from "./sdk";

const EXAMPLE_RULES = [
  "// One rule per block: Tag.Property = formula. Lines that start with // are ignored.",
  "// Purchase.Total = Quantity * Unit price",
  "// Account.Balance = sum(Transaction.Amount via Account)",
  "// A formula can also sit on the property itself: open the property's page and add a block such as = Quantity * Unit price",
];

type Outcome = { written: number; held: number; cleaned: number; problems: string[]; style: string };

/** After an undo of a computed value, wait this long for further undos before computing it again. */
const UNDO_QUIET_MS = 5000;

async function main() {
  const graph = createGraph(hostSdk);
  let lastProblems = "";
  const undoGuard = createUndoGuard();
  let resumeAfterUndo: ReturnType<typeof setTimeout> | undefined;

  /** `clean` also removes value blocks left behind by versions before 1.0.1; only the command asks for it. */
  async function recalculate(clean = false): Promise<Outcome> {
    // Checked on every run: the app can switch between file and DB graphs after the plugin starts.
    if (!(await logseq.App.checkCurrentIsDbGraph()))
      return { written: 0, held: 0, cleaned: 0, problems: [], style: NO_MARKS };
    const lines = await graph.ruleLines();
    const formulas = await graph.propertyFormulas();
    const page = parseRules(lines.map(([text]) => text));
    const onProperties = propertyRules(formulas.map(([property, text]) => [property, text]));
    const rules = [...page.rules, ...onProperties.rules];
    const results = await runRules(rules, graph, undefined, undoGuard);
    const cleaned = clean ? await cleanLeftovers(rules, graph) : 0;
    const failed = [
      ...page.errors,
      ...onProperties.errors,
      ...results.filter((r) => r.error !== null),
    ] as Array<RuleError | RuleResult>;
    const blocks = blocksByText(lines, formulas);
    const marks: Mark[] = failed.map((f) => ({
      blocks: blocks.get(f.text) ?? [],
      message: ("message" in f ? f.message : f.error) ?? "",
    }));
    return {
      written: results.reduce((total, r) => total + r.written, 0),
      held: results.reduce((total, r) => total + r.held, 0),
      cleaned,
      problems: failed.map((f) => `${f.text}: ${"message" in f ? f.message : f.error}`),
      style: markStyle(marks),
    };
  }

  /** Shows each problem under its rule or formula block; see marks.ts. */
  let lastStyle = "";
  function showMarks(style: string) {
    if (style !== lastStyle) logseq.provideStyle({ key: "computed-properties-marks", style });
    lastStyle = style;
  }

  /** Background runs speak up only when the problems change, and never while a block is being typed. */
  async function reportProblems(problems: string[]) {
    if (await logseq.Editor.checkEditing()) return;
    const text = problems.join("\n");
    if (text && text !== lastProblems)
      logseq.UI.showMsg(`Computed properties\n${text}`, "warning", { timeout: 10000 });
    lastProblems = text;
  }

  /**
   * The user is undoing: each undo takes back one computed value, then the edit itself. Values stay as
   * undo left them until no undo has come for a while; then everything is computed again.
   */
  function waitForMoreUndos() {
    clearTimeout(resumeAfterUndo);
    resumeAfterUndo = setTimeout(() => {
      undoGuard.clear();
      runner.trigger();
    }, UNDO_QUIET_MS);
  }

  const runner = createRunner(
    async () => {
      const { written, held, problems, style } = await recalculate();
      showMarks(style);
      await reportProblems(problems);
      if (held > 0) waitForMoreUndos();
      return written;
    },
    {
      onPause: () =>
        logseq.UI.showMsg(
          "Computed properties paused: the rules keep changing each other's inputs. Fix the rules, then run “Computed properties: recalculate”.",
          "error",
          { timeout: 0 },
        ),
      onError: (err) => console.error("Computed properties", err),
    },
  );

  logseq.App.registerCommandPalette(
    { key: "computed-properties-recalculate", label: "Computed properties: recalculate" },
    async () => {
      runner.resume();
      undoGuard.clear();
      const { written, cleaned, problems, style } = await recalculate(true);
      showMarks(style);
      lastProblems = problems.join("\n");
      const summary =
        `Computed properties: ${written} value(s) updated` +
        (cleaned > 0 ? `, ${cleaned} leftover value block(s) removed` : "");
      if (problems.length === 0) logseq.UI.showMsg(summary, "success");
      else logseq.UI.showMsg(`${summary}\n${problems.join("\n")}`, "warning", { timeout: 15000 });
    },
  );

  logseq.App.registerCommandPalette(
    { key: "computed-properties-open-rules", label: "Computed properties: open rules" },
    async () => {
      const exists = (
        await hostSdk.query(
          `[:find ?p :where [?p :block/title ${JSON.stringify(RULES_PAGE)}] (not [?p :logseq.property/deleted-at _])]`,
        )
      ).length;
      if (!exists) {
        const page = await logseq.Editor.createPage(RULES_PAGE, {}, { redirect: false });
        if (page) for (const line of EXAMPLE_RULES) await logseq.Editor.appendBlockInPage(page.uuid, line);
      }
      logseq.App.pushState("page", { name: RULES_PAGE });
    },
  );

  const offHooks: unknown[] = [
    logseq.DB.onChanged(() => runner.trigger()),
    // Leaving the rules page is when a half-typed rule is finished: run again so its problems are reported.
    logseq.App.onRouteChanged(() => runner.trigger()),
    logseq.App.onCurrentGraphChanged(() => {
      lastProblems = "";
      undoGuard.clear();
      runner.resume();
      runner.trigger();
    }),
  ];
  // Time-based formulas (today(), now(), relative()) need a run even when nothing was edited.
  const hourly = setInterval(() => runner.trigger(), 60 * 60 * 1000);
  logseq.beforeunload(async () => {
    for (const off of offHooks) if (typeof off === "function") off();
    clearInterval(hourly);
    clearTimeout(resumeAfterUndo);
  });

  runner.trigger();
}

logseq.ready(main).catch(console.error);
