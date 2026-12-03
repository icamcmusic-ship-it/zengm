# Bug sweep (2026-12-03)

A sweep over the branch after the big feature push (sim/defense/coaching audits, progression, archetypes reading 32, badges,
play-by-play rounds 4-7, draft and lottery, trades, Realistic Free Agency, retirements, All-Star, awards, faces, former players
as staff, lazy-loaded views, Fork Manual). What was run, what was found, what was fixed.

## What was run

1. **Static.** `npx tsc --build`: clean. `npx eslint src/`: 194 errors, all style (155 `curly`, 13 `prefer-number-properties`,
   8 `better-regex`, ...), 186 auto-fixable. The non-fixable ones are style too, or false positives: `react-hooks/rules-of-hooks`
   in `contract/capExceptions.ts` (a worker function named `useDisabledPlayerException`, not a React hook), one unnecessary
   `useMemo` dependency in `StaffFace.tsx`, three `require-await`. Not changed (style churn).
2. **Test suite**, by top-level folder (`src/common`, `src/ui`, the worker's non-core folders, then each `src/worker/core/*`
   folder), `--maxWorkers=2 --testTimeout 120000`, from a separate `git worktree` outside the repo with `node_modules`
   symlinked. Every failure rerun alone.
3. **Long-run robustness.** A headless league (`league.createStream`, spectator mode, seeded) for 7 seasons, twice: new-league
   defaults (every League Extra on by its new-league default) and existing-league defaults (every League Extra switch off, as in a
   league from before the switches existed). After every phase step (regular season start, each block of game days, playoffs,
   draft, draft picks, re-signing, free agency, free agency days) it checked: no NaN/non-finite number anywhere in stored
   players, teams, team seasons and team stats; ratings 0-100; roster sizes within the limits (two-way players not counted);
   no duplicate pids; every rostered player has a current contract with positive amounts and an expiration not in the past;
   cap holds and RFA state only during re-signing/free agency; retired players get no new stats rows; draft picks: no
   duplicates, valid owners, none from past seasons; no duplicate events in a season; award winners exist and played that
   season; at most `MAX_BADGES` (6) 2K badges per player. Any exception in any phase is logged. (The archetype lint is
   static, `common/archetypes/v2/lint.test.ts`, and passed in the suite.)
4. **Browser.** Production build (`node --run build`), `node --run preview`, Playwright (Chromium 1243): create a random
   league, then visit every league route of `src/ui/util/routeInfos.ts` that can be filled (lid, pid, team, season, gid, cid,
   gmid; college-only and destructive routes skipped; ~237 URLs) at the preseason, mid-season (after a reload), playoffs, draft
   lottery, draft, after the draft, re-signing, free agency and the next preseason, recording page errors, console errors,
   "Error" titles/headings and blank pages. Then a league export (Download) and re-import of that file, and a crawl of the
   imported league.

## Issues found

### 1. Football/hockey/baseball league creation crashed (fixed)

- **Symptom:** `exports.football.test.ts` failed to load: `Attempt to get g.technicalFouls while it is not already set`, from
  `getSuspensions` (`util/suspensionsToUI.ts`) during `setGameAttributes` in league creation. Every non-basketball league
  creation and load would hit it.
- **Cause:** the suspension markers read the basketball-only `technicalFouls` setting without a sport check (the key is
  removed from the other sports' game attributes).
- **Fix:** return no suspensions outside basketball. Commit `67e6449`.

### 2. Duplicate draft lottery news (fixed)

- **Symptom:** the long run's duplicate-event check: "The Unicorns have a 8.11% chance of getting the top overall pick of the
  2025 draft." logged twice in the same season.
- **Cause:** the lottery logs one line per lottery pick, worded for the pick's owner. A team that owns another team's lottery
  pick gets a line for each pick, and when the two picks' odds tie the lines are identical (the moved up/down lines read
  the same way, just with different pick numbers).
- **Fix:** when the owner is not the original team, the line ends "... with the {Region} {Name}' pick." (chances and lottery
  results). Text only, the lottery draws are unchanged. Regression test `draft/logLotteryTxt.test.ts`. Commit `e3dcb42`.

### 3. Stale test expectations (tests fixed, code correct)

- `common/archetypes/v2/reference.test.ts` (known pre-existing): the share of the hand-labelled reference set the engine
  names as the user does fell from 29% to 24% with reading 32 ("every player named by his best skill at its tier"), a
  deliberate rework whose commit regenerated the reference tables but kept the floor. Floor lowered to 0.22, still a guard
  against a change losing many at once. Commit `1777647`.
- `common/archetypes/archetypes.test.ts` "prospects read against prospect tables spread across builds" (known
  pre-existing): `3pt-shot-hunter` holds 73 of 800 generated prospects (9.1%, limit 9%), the next build 34, over 111 builds.
  Readings 31-32 name everyone by his best skill; one build at 9% of a class is no collapse. Limit 0.1. Commit `4ee3ad5`.
- `worker/workerImportOrder.test.ts`: `draft/workouts.ts` reaches `draftOutlets/index.ts` while `draftCombine/index.ts` and
  `scoutingReports/input.ts` are still evaluating. `draftOutlets/index.ts` has no namespace object (no `export default`) and
  uses both only inside functions, so nothing reads them at evaluation time (the built worker starts, see the browser
  crawl). Added to the test's known-harmless list as its comment asks. Commit `1777647`.
- `draft/draftDecision.league.test.ts` (deterministic failure): "the best player by value goes first" (top 3). Since the AI
  draft fog of war (`ed011e3`, each team drafts on its own scouted read, largest error at the top of the class) seed 1's
  first pick is the 4th best by true value, 1.6 value points below the best, who goes 6th. Intended behavior; bound
  loosened to the top 6. Commit `4ee3ad5`.

### 4. Not bugs (checked)

- Existing-league long run: AI rosters of 16-17 right after the regular season starts. Stock behavior: AI teams are trimmed
  to the maximum by `team.checkRosterSizes` before the first game day, and every later check was within limits.
- New-league long run: a Hall of Fame ballot player without games that season is a retired player (the ballot is in the
  awards row). Harness false positive.
- The play menu stops at the All-Star break and at owner messages: stock behavior.

## Long runs

| Config                                | Seasons       | Exceptions | Invariant problems                      |
| ------------------------------------- | ------------- | ---------- | --------------------------------------- |
| New-league defaults (all extras on)   | 7 (2025-2031) | none       | duplicate lottery news (fixed, #2)      |
| Existing-league defaults (extras off) | 7 (2025-2031) | none       | none (pre-game-day roster sizes, stock) |

## Browser

No page errors, console errors (ad/tunnel/account noise filtered), worker errors (in the last runs the page was forced onto a
dedicated worker so the worker's console could be read), "Error" titles or headings, or blank pages, in any crawl:

| Phase                                                                          | URLs    |
| ------------------------------------------------------------------------------ | ------- |
| Preseason                                                                      | 237     |
| Mid-season, after a reload (reload itself: no errors)                          | 238-239 |
| Playoffs                                                                       | 229-237 |
| Draft lottery                                                                  | 238     |
| Draft                                                                          | 237     |
| After the draft                                                                | 146-228 |
| Re-signing                                                                     | 146-172 |
| Free agency                                                                    | 229     |
| Next preseason                                                                 | 237     |
| Imported copy of the exported league (export 3.2 MB, re-import without errors) | 237     |

The play flow went preseason, regular season, one week, playoffs (through the All-Star break), draft lottery (owner messages
read), draft (the user's picks made on the Draft page), re-signing (the "players remain unsigned" confirm accepted), free
agency, next preseason. The lower counts after the draft are routes the crawler skipped because the roster page had not shown
a player link yet when it collected route parameters (pid/season), not failures.

## Flaky tests

Every failure of the full run rerun alone (one worker):

| Test                                                                                                             | Full run | Alone      | Verdict                  |
| ---------------------------------------------------------------------------------------------------------------- | -------- | ---------- | ------------------------ |
| `worker/core/player/archetypeFeedback.test.ts` "a pick becomes his label at once, and undo restores the reading" | failed   | 5/5 passed | flaky under load (known) |
| `worker/core/draft/draftDecision.league.test.ts`                                                                 | failed   | 0/3        | stale expectation, #3    |
| `common/archetypes/archetypes.test.ts` prospects spread                                                          | failed   | 0/1        | stale expectation, #3    |

After the fixes, the full suite passes except the known flaky `archetypeFeedback.test.ts` under load.

## Note for later sweeps

The shared scratchpad holds a stale `wt/` tree from an older session (not a git worktree). Running the suite there gave
failures already fixed on the branch (`subRatingsLeague.test.ts` round trip, fixed by `a2fbdb9`); always make a fresh
`git worktree add` for a sweep.
