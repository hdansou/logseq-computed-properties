import { describe, expect, it } from "vitest";
import { createRunner } from "./runner";

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("createRunner", () => {
  it("runs once per burst and once more for triggers that arrive while running", async () => {
    let runs = 0;
    let release: () => void = () => {};
    const runner = createRunner(async () => {
      runs++;
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return 0;
    });
    runner.trigger();
    runner.trigger();
    runner.trigger();
    await tick();
    expect(runs).toBe(1);
    release();
    await tick();
    expect(runs).toBe(2);
    release();
    await tick();
    expect(runs).toBe(2);
  });

  it("pauses after too many runs in a row that keep writing, until resumed", async () => {
    let runs = 0;
    let paused = 0;
    const runner = createRunner(
      async () => {
        runs++;
        return 1;
      },
      { maxWritingRuns: 3, onPause: () => paused++ },
    );
    for (let i = 0; i < 6; i++) {
      runner.trigger();
      await tick();
    }
    expect(runs).toBe(3);
    expect(paused).toBe(1);
    runner.resume();
    runner.trigger();
    await tick();
    expect(runs).toBe(4);
  });
});
