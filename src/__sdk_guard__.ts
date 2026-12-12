import "@logseq/libs";

// Compile-time guard, never imported: references an API that @logseq/libs has from 0.3.1.
// If this file fails typecheck, the SDK was downgraded. The runtime floor is 0.3.4 (package.json).
export const _sdkGuard: typeof logseq.App.getCurrentRoute = logseq.App.getCurrentRoute;
