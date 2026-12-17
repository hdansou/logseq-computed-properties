import "@logseq/libs";
import { type ChangeEvent, planFor } from "./changes";
import { createUndoGuard } from "./compute";
import {
  cachedPort,
  cleanLeftovers,
  type LinkMemory,
  type PropertyInfo,
  type RuleResult,
  runRules,
  type Schema,
} from "./engine";
import { createGraph, RULES_PAGE } from "./graph";
import { blocksByText, type Mark, markStyle, NO_MARKS } from "./marks";
import { parseRules, propertyRules, type Rule, type RuleError } from "./rules";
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
/** A page change starts a pass over everything when the last one is older than this: it catches a change the app did not report. */
const STALE_MS = 5 * 60 * 1000;
/** After passes over changed nodes, and this long without a new one, a pass over everything checks their work. */
const VERIFY_MS = 30 * 1000;
/** More changed nodes than this are not followed one by one. */
const MAX_CHANGED = 1000;

/** The rules as read at the last pass over everything, with what is needed to mark their problems. */
type RuleSet = {
  rules: Rule[];
  errors: RuleError[];
  lines: Array<[string, string]>;
  formulas: Array<[string, string, string]>;
};

async function main() {
  const graph = createGraph(hostSdk);
  let lastProblems = "";
  const undoGuard = createUndoGuard();
  let resumeAfterUndo: ReturnType<typeof setTimeout> | undefined;
  /** The properties the rules asked for in the last pass over everything; null until one has run on this graph. */
  let used: PropertyInfo[] | null = null;
  let lastFullAt = 0;
  let ruleSet: RuleSet | null = null;
  /** Rules that gave an error at the last pass; see runRules. */
  let failed = new Set<string>();
  const memory: LinkMemory = new Map();
  /** Properties and tags by title. A pass over everything starts it anew; such a pass follows every change to them. */
  let schema: Schema = new Map();
  /** The next pass covers everything. Otherwise it covers `changed`, after `edited` is checked for rule text. */
  let fullDue = true;
  let changed = new Set<string>();
  let edited = new Set<string>();
  let verify: ReturnType<typeof setTimeout> | undefined;
  /** Problems found while a block was being typed wait for the next page change. */
  let unreported = false;

  async function readRules(): Promise<RuleSet> {
    const lines = await graph.ruleLines();
    const formulas = await graph.propertyFormulas();
    const page = parseRules(lines.map(([text]) => text));
    const onProperties = propertyRules(formulas.map(([property, text]) => [property, text]));
    return {
      rules: [...page.rules, ...onProperties.rules],
      errors: [...page.errors, ...onProperties.errors],
      lines,
      formulas,
    };
  }

  /**
   * One pass: over the nodes changed since the last one, or over everything when that is due, when a
   * rule or formula may have changed, or when `everything` asks for it. `clean` also removes value
   * blocks left behind by versions before 1.0.1; only the command asks for it.
   */
  async function recalculate(everything = false, clean = false): Promise<Outcome> {
    // Checked on every run: the app can switch between file and DB graphs after the plugin starts.
    if (!(await logseq.App.checkCurrentIsDbGraph()))
      return { written: 0, held: 0, cleaned: 0, problems: [], style: NO_MARKS };
    const nodes = changed;
    const blocks = [...edited];
    let full = everything || fullDue || ruleSet === null || nodes.size > MAX_CHANGED;
    changed = new Set();
    edited = new Set();
    fullDue = false;
    try {
      if (!full) full = await graph.holdsRuleText(blocks);
      if (full || ruleSet === null) {
        ruleSet = await readRules();
        memory.clear();
        schema = new Map();
      } else {
        // A Text value edited by hand is a change to the node that holds it.
        for (const owner of await graph.owners([...nodes])) nodes.add(owner);
      }
      const { rules, errors, lines, formulas } = ruleSet;
      const port = cachedPort(graph, schema);
      const results = await runRules(
        rules,
        port,
        undefined,
        undoGuard,
        memory,
        full ? undefined : { dirty: nodes, failed },
      );
      failed = new Set(results.filter((r) => r.error !== null).map((r) => r.text));
      clearTimeout(verify);
      if (full) {
        used = port.seen();
        lastFullAt = Date.now();
      } else {
        verify = setTimeout(() => {
          fullDue = true;
          runner.trigger();
        }, VERIFY_MS);
      }
      const cleaned = clean ? await cleanLeftovers(rules, graph) : 0;
      const problemsFound = [...errors, ...results.filter((r) => r.error !== null)] as Array<
        RuleError | RuleResult
      >;
      const blocksOf = blocksByText(lines, formulas);
      const marks: Mark[] = problemsFound.map((f) => ({
        blocks: blocksOf.get(f.text) ?? [],
        message: ("message" in f ? f.message : f.error) ?? "",
      }));
      return {
        written: results.reduce((total, r) => total + r.written, 0),
        held: results.reduce((total, r) => total + r.held, 0),
        cleaned,
        problems: problemsFound.map((f) => `${f.text}: ${"message" in f ? f.message : f.error}`),
        style: markStyle(marks),
      };
    } catch (err) {
      // What this pass was to cover is lost: the next one covers everything.
      fullDue = true;
      throw err;
    }
  }

  /** Shows each problem under its rule or formula block; see marks.ts. */
  let lastStyle = "";
  function showMarks(style: string) {
    if (style !== lastStyle) logseq.provideStyle({ key: "computed-properties-marks", style });
    lastStyle = style;
  }

  /** Background runs speak up only when the problems change, and never while a block is being typed. */
  async function reportProblems(problems: string[]) {
    unreported = Boolean(await logseq.Editor.checkEditing());
    if (unreported) return;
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
      fullDue = true;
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
      const { written, cleaned, problems, style } = await recalculate(true, true);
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

  /**
   * Text typed in ordinary blocks cannot change a result and starts no pass. Other edits of nodes start a
   * pass over those nodes. Everything else, and anything not understood, starts a pass over everything.
   */
  async function onChange(event: ChangeEvent) {
    // When everything is due anyway, there is nothing to follow.
    const plan = fullDue || changed.size > MAX_CHANGED ? null : planFor(event);
    if (!plan) fullDue = true;
    else {
      if (plan.mayIgnore && used && (await graph.plainBlocks(plan.blocks, used).catch(() => false))) return;
      for (const uuid of plan.nodes) changed.add(uuid);
      for (const uuid of plan.blocks) edited.add(uuid);
    }
    runner.trigger();
  }

  function forgetGraph() {
    used = null;
    ruleSet = null;
    failed = new Set();
    changed = new Set();
    edited = new Set();
    fullDue = true;
  }

  const offHooks: unknown[] = [
    logseq.DB.onChanged((event) => {
      onChange(event as ChangeEvent).catch(() => {
        fullDue = true;
        runner.trigger();
      });
    }),
    // Leaving the rules page is when a half-typed rule is finished: run again so its problems are reported.
    logseq.App.onRouteChanged(() => {
      if (!unreported && Date.now() - lastFullAt <= STALE_MS) return;
      fullDue = true;
      runner.trigger();
    }),
    logseq.App.onCurrentGraphChanged(() => {
      forgetGraph();
      lastProblems = "";
      undoGuard.clear();
      runner.resume();
      runner.trigger();
    }),
  ];
  // Time-based formulas (today(), now(), relative()) need a run even when nothing was edited.
  const hourly = setInterval(
    () => {
      fullDue = true;
      runner.trigger();
    },
    60 * 60 * 1000,
  );
  logseq.beforeunload(async () => {
    for (const off of offHooks) if (typeof off === "function") off();
    clearInterval(hourly);
    clearTimeout(resumeAfterUndo);
    clearTimeout(verify);
  });

  runner.trigger();
}

logseq.ready(main).catch(console.error);
