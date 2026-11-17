// Coalesces change events into runs without timers: plugin iframes are throttled when hidden.
// The task returns how many values it wrote. Writes trigger new change events, so a healthy rule set
// settles at zero writes; one that never settles (rules feeding each other) is paused.

export type Runner = { trigger(): void; resume(): void };

export function createRunner(
  task: () => Promise<number>,
  options: { maxWritingRuns?: number; onPause?: () => void; onError?: (err: unknown) => void } = {},
): Runner {
  const maxWritingRuns = options.maxWritingRuns ?? 20;
  let running = false;
  let pending = false;
  let writingRuns = 0;
  let paused = false;

  async function loop() {
    running = true;
    try {
      do {
        pending = false;
        const written = await task();
        writingRuns = written > 0 ? writingRuns + 1 : 0;
        if (writingRuns >= maxWritingRuns) {
          paused = true;
          pending = false;
          options.onPause?.();
        }
      } while (pending && !paused);
    } catch (err) {
      options.onError?.(err);
    } finally {
      running = false;
    }
  }

  return {
    trigger() {
      if (paused) return;
      if (running) pending = true;
      else void loop();
    },
    resume() {
      paused = false;
      writingRuns = 0;
    },
  };
}
