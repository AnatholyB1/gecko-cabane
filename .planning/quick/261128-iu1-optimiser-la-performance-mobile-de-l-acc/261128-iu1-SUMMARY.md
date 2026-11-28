---
phase: quick-261128-iu1
plan: 01
subsystem: performance
tags: [perf, sentry, lighthouse, PERF-07]
requirements: [PERF-07]
key-files:
  created: [tests/sentry-client-deferred.test.ts]
  modified: [src/instrumentation-client.ts, src/app/global-error.tsx, "src/app/[locale]/page.tsx", src/components/LanguageSwitcher.tsx]
commits: [4ba8bde, 933195f]
---

# Quick 261128-iu1: Mobile performance of /fr (Sentry deferred)

The Sentry browser SDK is now loaded after the page `load` event instead of in the critical bundle. Two small audited fixes were added (gecko mark via next/image, no locale prefetch). On the local harness the gain is modest and mixed: devtools-throttled TBT and LCP improved slightly, simulated TBT did not improve. The >= 90 target on the deployed URL is not proven.

## Commits
- `4ba8bde` perf: load Sentry client after page load (instrumentation-client.ts, global-error.tsx, new guard test). Revert this commit alone to restore the old behaviour.
- `933195f` perf: gecko-mark-sm.png through next/image (45x72 hero, 23x36 footer); `prefetch={false}` on the LanguageSwitcher links.

## Lighthouse mobile, /fr, local build (stub data, no Sentry upload), 5 simulated + 3 devtools runs
Production baseline for reference: 67 (LCP 4.3 s, TBT 600 ms). The local harness does not reproduce that: local simulated is already near ceiling before any change.

| Series | Metric | Before median (min-max) | After median (min-max) |
|---|---|---|---|
| simulated | score | 100 (98-100) | 99 (94-99) |
| simulated | LCP ms | 1108 (1019-1110) | 998 (990-1061) |
| simulated | TBT ms | 83 (77-138) | 121 (116-299) |
| simulated | FCP ms | 1108 | 998 |
| simulated | CLS | 0 | 0 |
| devtools | score | 80 (80-83) | 82 (80-83) |
| devtools | LCP ms | 2857 (2778-2919) | 2746 (2739-2791) |
| devtools | TBT ms | 408 (335-423) | 378 (361-461) |
| devtools | CLS | 0 | 0 |
| both | total bytes | 653011 | 679319 |

Honest reading:
- Simulated TBT median went UP (83 to 121 ms) and score is 99 vs 100: the success criterion "lower median TBT in both series" is NOT met for the simulated series. Likely cause: the baseline is at ceiling, and the deferred Sentry evaluation now lands inside the measured window shortly after load. Differences at this level are within run-to-run noise.
- Devtools series (the stabler signal): TBT -30 ms, LCP -111 ms, score +2. Small, within the observed spread.
- Total bytes measured rose (+26 KB) because the lazy Sentry chunk is now fetched within the trace; it is off the critical path.
- No local result supports a claim of reaching 90 on the deployed site. This must be confirmed with PageSpeed Insights on the deployed URL (local runs are bimodal).

## Sentry out of the critical path
Before: Sentry sat in initial chunks `1686eea4ec47c1fd.js` (401 KB raw, 125 KB gzip) and `5c942117c56ec666.js` (54 KB raw, 18 KB gzip), both referenced by the /fr HTML. After: none of the 13 initial scripts of /fr contains `__SENTRY__` / `sentry.javascript`; the SDK lives in a separate lazy chunk (`c4aa0396ddea48c8.js`, 171 KB gzip; in the network-requests audit it is requested at about 5.0 s, after LCP at 2.7 s).

## SEO / content non-regression
Compared before/after /fr HTML: title, meta description, canonical, 5 alternate/hreflang links, JSON-LD (1 block), h1, and full visible text (8017 chars): all IDENTICAL.

## Investigated and deliberately not changed
- Fonts: render delay is not font swap (refuted in W2-FIX-LCP); fonts finish by 0.61 s in production.
- legacy-javascript: Next.js built-in polyfills, no supported config removes them.
- `experimental.inlineCss`, `preload: false` on fonts, `content-visibility: auto`: already tried and rejected in W2-FIX-LCP.

## Sentry trade-off for the owner
Sentry is kept with identical options and scrub filters (token masking). Errors that occur before the page has loaded are buffered (10 max) and sent once Sentry starts; breadcrumbs recorded before init are lost. Traces and logs are unchanged otherwise. Fully revertible via commit `4ba8bde`.

## Deviations
- Rule 3: the first rebuild after the Sentry change failed with a transient next/font/google resolution error; a retry succeeded with no change.
- Pre-existing lint warnings (an unrelated `<img>` at page.tsx ~576, scripts/generate-review-print.mjs) left untouched.

## Verification
vitest 152 files / 2509 tests green, tsc clean, lint 0 errors. Nothing pushed or deployed.
