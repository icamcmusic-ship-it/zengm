# Audit: coaches and coaching / lineup decisions

Scope: the coaching staff (`src/worker/core/staff/**`, `common/coachSystems.ts`, `common/coachDecisions.ts`), rotations, closers, foul
trouble and the end of games in `GameSim.basketball` (`rotationPlanner.ts`, `endgame.ts`, `gameFlow.ts`, `scheduleLoad.ts`), roster auto
sort (`team/rosterAutoSort.basketball.ts`) and the user's playing time. Audit only: no game code changed. NBA reference values are from
memory (roughly 2018-2025 seasons) and are approximate.

## How it was measured

- **Whole league** (`simAudit.script.test.ts`, 1 seed × 2 seasons, regular season + playoffs, current master):
  `SIM_AUDIT=1 SIM_AUDIT_SEEDS=1 SIM_AUDIT_SEASONS=2 SIM_AUDIT_OUT=... npx vitest --run <file>` (~2 min).
- **Coach impact** (`coachImpact.script.test.ts`, 1 league, 30 rosters × 30 games per side × elite/poor head coach on the same roster):
  `COACH_IMPACT=1 COACH_IMPACT_LEAGUES=1 COACH_IMPACT_GAMES=30 npx vitest --run --silent=false <file>`.
- Code reading for everything else. Numbers below are season 1 / season 2 where both are given.

### Key numbers

| metric                                        | sim (2 seasons)                                  | NBA (approx., from memory)          | verdict                              |
| --------------------------------------------- | ------------------------------------------------ | ----------------------------------- | ------------------------------------ |
| minutes by rank, regular season (1..10)       | 38.1 35.3 32.3 29.2 25.9 22.1 18.8 15.6 12.0 7.0 | ~36 34 32 30 27 22 18 14 10 6       | good; #1-2 a bit high                |
| minutes by rank, playoffs (1..10)             | 40.6 37.8 35.1 31.1 27.1 22.6 17.2 12.2 7.1 4.2  | ~40 38 36 33 30 20 15 9 3 1         | 9th/10th men too high, #4/#5 too low |
| starter mpg (regular / playoffs)              | 31.0 / 32.8 (30.8 / 31.9)                        | ~31-32 / ~34-35                     | playoffs low                         |
| bench minutes per team game                   | 84.8 / 86.0                                      | ~78-82                              | slightly high                        |
| players used per team game                    | 10.7                                             | ~10-10.5                            | ok                                   |
| players at 34+ / 36+ mpg (40+ gp)             | 37 / 10 (35 / 7)                                 | ~35-40 / ~8-12                      | ok (fixed by rec 10)                 |
| mpg leader                                    | 39.1 / 37.9                                      | ~37.5-38                            | ok                                   |
| 45+ minute games per season                   | 92 / 78                                          | ~40-60 (mostly OT)                  | high                                 |
| max minutes in a game                         | 59 / 56.1                                        | ~55-58 (multi-OT)                   | ok                                   |
| foul-outs per season                          | 134 / 128                                        | ~90-110                             | slightly high                        |
| players with 5 fouls per team game            | 0.53 / 0.43                                      | ~0.35                               | slightly high                        |
| OT games                                      | 3.3% / 4.0%                                      | ~6%                                 | low (sim-audit B1)                   |
| timeouts per game / in last 2 min             | 6.5 / 1.2                                        | ~12-13 (incl. mandatory-era) / ~2-3 | low                                  |
| fouls by trailing team, last 60 s (down 1-6)  | 0.49 per game                                    | ~0.8-1.0                            | low                                  |
| back-to-back win% (vs rested)                 | 45.6% (44.6%) / 47.8% (47.1%)                    | ~43-45% (~40-42%)                   | slightly weak                        |
| elite − poor head coach, same roster          | **+2.9 wins per 82 (SE 1.8)**                    | ~5-8 (top vs bottom decile)         | weak, not significant                |
| team net rating SD, coaching systems off / on | 5.07 / 5.07                                      | n/a                                 | coaches add no spread                |

## Top 10

| #   | Item                                                                                                                                                                                                                | Severity | Effort | Risk   |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------ | ------ |
| 1   | [C1](#c1-coaches-barely-move-the-needle-in-games) Coaches barely matter in games: elite vs poor head coach +2.9 wins/82 (SE 1.8), and coaching systems leave the league's net rating spread unchanged (5.07 → 5.07) | High     | Medium | Medium |
| 2   | [L1](#l1-closers-and-rotation-are-picked-by-a-single-value-number) Closers, starters and the minutes plan rank players by one scalar (`valueNoPot`): no spacing, rim protection, fit, matchup or two-big penalty    | High     | Medium | Medium |
| 3   | [L2](#l2-playoff-rotations-are-not-tight-enough) Playoff rotations: 9th/10th men still 7.1/4.2 mpg, #4/#5 only 31/27, starters 32.8 (NBA ~34-35)                                                                    | Medium   | Low    | Low    |
| 4   | [E1](#e1-trailing-teams-foul-too-little-and-timeouts-are-sparse) Late-game strategy under-used: 0.49 intentional-foul sequences per game, 1.2 late timeouts, 6.5 timeouts a game                                    | Medium   | Low    | Low    |
| 5   | [S1](#s1-no-in-season-coach-firings-for-ai-teams) No in-season firings for AI teams (only the user's firing creates an interim)                                                                                     | Medium   | Medium | Low    |
| 6   | [A1](#a1-auto-sort-starters-ignore-fit-and-the-test-alternatives-question) Auto sort = value order + "2 G / 2 F-C" rule (`findStarters`); never checked against what wins                                           | Medium   | Medium | Low    |
| 7   | [L3](#l3-foul-outs-and-5-foul-players) Foul-outs 128-134 a season (NBA ~100), 0.5 five-foul players per team game                                                                                                   | Medium   | Low    | Low    |
| 8   | [L4](#l4-45-minute-games-and-back-to-back-handling) 78-92 45+ minute games a season, b2b penalty too small; no planned rest games for stars                                                                         | Medium   | Low    | Low    |
| 9   | [S2](#s2-coach-retirement-and-re-signing-are-coin-flips-not-records) Expiring head coach re-sign is a coin flip (80% / 25%) off one season's win% or ovr; retirement age curve flat                                 | Low      | Low    | Low    |
| 10  | [R1](#r1-robustness-invariants-should-run-in-ci) Lineup invariants (5 on court, no fouled-out player back, minutes = 5 × length) only in opt-in scripts; make a cheap always-on test                                | Medium   | Low    | Low    |

---

## Coaches

### C1. Coaches barely move the needle in games

- **Evidence:** `coachImpact.script.test.ts` (same roster, elite head coach off 65 / def 63 / mot 62 / mgmt 63 vs poor 46 / 44 / 44 / 53,
  the league's top/bottom 5% by ovr): **+2.92 wins per 82 (SE 1.82)**, 30 rosters × 900 games each. Same run: team net rating SD 5.07
  with coaching systems off and 5.07 with them on, i.e. the league's real coaches add no measurable spread. NBA estimates (RAPM-style coach
  studies, from memory) put a top-vs-bottom-decile coach at ~5-8 wins, and coaches do widen the spread a little.
- **Why:** each rating's effect is normalized away (`normalizeCoachSims`, `common/coachSystems.ts`) so the league's average is neutral, and
  the per-rating multipliers are small; mgmt differs by only 10 points between elite and poor (63 vs 53).
- **Proposal:** raise the in-game weights of off/def (the possession-level efficiency multipliers) ~1.6× so elite-vs-poor lands at ~5 wins;
  widen the generated spread of `mgmt` (profile) so game management actually separates coaches. Re-run with `COACH_IMPACT_LEAGUES=4`
  (the SE at 1 league is too large to tune on). Keep the league mean neutral (normalization already does this).
- **Effort:** medium (one constant set + calibration). **Risk:** medium (the coach market's salaries are priced on ovr; check
  `coachDrift.script.test.ts` and Coach of the Year still look sane).

### C2. Development effect of coaching is small and hidden

- **Evidence:** the budget coaching level scales the season's rating change by ±9% (`common/budgetLevels.ts:81-84`, `coachingEffect`);
  `STAFF_DEV_CARRY = 0.65` smooths a team's staff dev score across seasons (`staff/index.ts:237-253`). For a +3 ovr young player that
  is ±0.27 ovr a season. The staff depth jobs add fixed shifts per rating (`developSeason.basketball.ts:453-471`).
- **Assessment:** realistic in size (player development coaching is real but small), but the user can't see it except through
  devParts. **Proposal:** show the season's "coach" part of devParts on the Staff Report (already computed: `parts.coach`). Effort low,
  risk none.

### C3. Coach of the Year vs actual impact

- **Evidence:** the award is a formula of win% vs preseason expectation and improvement (`awards/coachExecAwards.ts:249-390`); it never
  reads coach ratings. Same as the NBA (voters reward over-performance), so it is realistic, but because in-game coach effects are small
  (C1) the winner is mostly roster luck/health.
- **Proposal:** add a diagnostic to `coachImpact` that prints the correlation of COY share with the coach's off+def+mgmt; after C1 it
  should be positive (~0.2-0.3). Effort low.

### S1. No in-season coach firings for AI teams

- **Evidence:** AI firings happen only in `runOffseason` (`staff/index.ts:1018-1066`). `afterHeadFired` (`market.ts:610`) installs an
  interim only when called in season, which only the user's `userFire` does (`staff/index.ts:1225`). NBA: ~1-3 in-season head coach
  firings most seasons.
- **Proposal:** at the All-Star break (or after game ~30 and ~55), run the hot seat (`systems.ts:759 hotSeatFireProb`) at ~0.25× its
  offseason probability, only for teams ≥ 0.15 below expectation; reuse `afterHeadFired` for the interim and the existing interim
  offseason decision. **Effort:** medium. **Risk:** low (uses existing paths; must stay off for the user's team and in spectator mode only
  per existing rules).

### S2. Coach retirement and re-signing are coin flips, not records

- **Evidence:** `staff/index.ts:952-965`: retirement probability `(age-61)×0.07` from 62, certain past 75, +0.35 if unemployed 2+ seasons.
  `:972-987`: an expiring head coach re-signs with 80% if win% ≥ .45 **or** ovr ≥ 62, else 25% — one season's record, no playoffs, no
  hot-seat heat, no expectation. So a coach who just beat expectations by 15 wins at .44 is at 25%, and a coach with a .700 record still
  leaves 20% of the time.
- **Proposal:** with coaching systems on, use the hot seat heat (as for non-expiring contracts) for expiring ones too: re-sign prob
  ≈ 0.9 − heat, and a successful coach's departure becomes "left for a bigger job" (feeds the market). Make retirement probability
  depend on recent success too (winners retire later; Popovich, Carlisle). **Effort:** low. **Risk:** low (market turnover rates change: check
  coachDrift).

### S3. Market, trees, depth, budget (assessment)

- Coaching trees, heirs, interims and the market are thorough (`market.ts`, `coachingTree.test.ts`). Gaps worth noting:
  - Assistant firing for AI is `ovr < 40 → 30%` (`staff/index.ts:1058`), unrelated to the head coach changing; in the NBA a new head coach
    usually brings his staff. Proposal: when a head coach is hired, AI teams replace 1-2 assistants with his tree members (familiarity
    already exists, so the effect is real). Effort medium, risk low.
  - Budget and staff ratings are linked through `syncAllBudgets` (`:1092`); a cheap team can still hold an elite coach until his contract
    ends. Fine; but surface "can't afford to keep him" in the Staff Report when the demand exceeds the coaching budget.

## Lineup decisions

### L1. Closers and rotation are picked by a single value number

- **Evidence:** `rotationPlanner.ts:484-516 pickClosers` maximizes the sum of `valueNoPot` over the best 9 subject only to
  `validLineup` (2 G or a PG, 2 F or a C, `:466-479`). The candidates are sorted by `valueNoPot × ptModifier`
  (`GameSim.basketball/index.ts:2476-2490`). The minutes plan ranks by the same number (`planMinutes`). Coach Decisions adds tonight's
  game score (`pickFormClosers`, `index.ts:2504-2565`) and free throws when ahead late. Nothing checks: shooters (a 5 non-shooter closing
  lineup is allowed), rim protection/rebounding, two non-creators, or the opponent's lineup (matchups).
- **Proposal:** score candidate lineups with the sim's own positional composites: `sum(value) + w1×min(0, spacing − ref) + w2×(has a
  rim protector) + w3×(ball handlers ≥ 1)`; the search is already exhaustive over C(9,5)=126 lineups, so cost is nil. Validate by A/B:
  same rosters, closer rule A vs B, compare clutch net rating (the closers only play ~3-5 minutes, so needs ~5k games). Later, the same
  score for the start of games (L1b) and a "small-ball when trailing" option tied to the coach's style dials. **Effort:** medium.
  **Risk:** medium (changes the outcome-invariance fixture; deterministic, no new random numbers).

### L2. Playoff rotations are not tight enough

- **Evidence:** playoff minutes by rank 40.6 / 37.8 / 35.1 / 31.1 / 27.1 / 22.6 / 17.2 / 12.2 / **7.1 / 4.2**; starter mpg 32.8/31.9
  (NBA ~34-35, 8-man rotation with the 9th/10th mostly DNP). The plan (`PLAYOFF_TARGETS`, `rotationPlanner.ts:17`) is 8 deep, but blowouts
  (playoff margin 13.2, NBA ~11-12) and garbage time hand the 9th-10th men minutes, and the 4th/5th lose minutes to fouls.
- **Proposal:** playoffs only: raise the garbage-time threshold (later and larger margin) and lower `UNPLANNED_FACTOR` (0.2,
  `:358`) to ~0.08 so unplanned players appear only in garbage time or foul/injury emergencies. **Effort:** low. **Risk:** low (injury
  rates read minutes; check playoff injuries).

### L3. Foul-outs and 5-foul players

- **Evidence:** 134 / 128 foul-outs a season (NBA ~90-110), 0.53 / 0.43 five-foul players per team game. The foul-trouble rules
  (`foulTroubleSitUntil`, `rotationPlanner.ts:366`) sit 5-foul players until the last 5 minutes, then the closer rule brings them back,
  and nothing makes a 5-foul player foul less on defense beyond the composite weights (sim-audit C1).
- **Proposal:** (sim side, coordinate with the defense audit owner) a 5-foul player on court in the 4th has his foul-committing
  probability × 0.6; on the coaching side, let a coach with high `ride` keep a 5-foul star in earlier but swap him out on defense-only
  possessions in the last 2 minutes (End-of-Game od subs already exist). **Effort:** low. **Risk:** low.

### L4. 45-minute games and back-to-back handling

- **Evidence:** 92 / 78 games of 45+ minutes a season (NBA ~40-60, mostly OT); `min40PerTeamGame` 0.45. b2b win% 45.6-47.8 (vs rested
  44.6-47.1); NBA ~43-44 (vs rested ~40-42). `BACK_TO_BACK_STARTER_CUT = 2` (`rotationPlanner.ts:20`) is the only b2b lever in the plan.
  No AI team ever rests a healthy star for a whole game (load management is ~5-10 games a season per star in the NBA).
- **Proposal:** (1) regulation cap: in regulation, cap a non-star at 42, a star at 44, unless the margin ≤ 5 in the last 6 minutes;
  (2) planned rest: AI coaches with the rest dial (`coachSystems.ts` "rest") sit stars 30+ years old or 34+ mpg on ~1 of every 3 b2b second
  nights against weak opponents (never in the last 10 games if in a race; respect the 65-game award rule). Show it in the box score as
  "DNP - Rest". **Effort:** medium. **Risk:** low-medium (affects awards eligibility and injuries; the injury model reads minutes).

### L5. Regular-season minutes (assessment)

- Top-5 planned 40.5/38.5/35.5/32/29 produce 38.1/35.3/32.3/29.2/25.9 by minutes rank (rank by minutes inflates #1 by ~1-2), bench 85
  (NBA ~80), 10.7 players used. Close to NBA. Remaining small gap is bench minutes from blowouts (sim-audit B1); no change needed here
  until B1 lands.

### A1. Auto sort starters ignore fit, and the "test alternatives" question

- **Evidence:** `rosterAutoSort.basketball.ts:13-58 findStarters`: value order, then enough G and F/C (2 G, 2 F/C, at most one pure C).
  For AI teams the starters barely matter for minutes (the plan ranks by value, not roster order), but they do decide who plays the first
  ~6 minutes of each half and the PBP "starters". For the user (`userControlled`) the starters get a 24-minute floor (`USER_STARTER_FLOOR`,
  `rotationPlanner.ts:75`), so auto sort's choice is load-bearing. Nobody has measured whether "value + positions" beats "pure top 5" or a
  fit-scored lineup.
- **Proposal:** a script (`autoSortAB.script.test.ts`) that sims the same rosters with three starter rules (pure top 5 by value, the
  current rule, the L1 lineup score) for ~2k games each and reports margin; switch the default only if one wins by ≥ 0.5 pts/game. I did not
  run this A/B in this audit (time/memory); it's the next measurement to do. **Effort:** low for the script. **Risk:** none.

### A2. "-" on the playing time cuts a star's closing value

- **Evidence:** closer candidates are sorted by `valueNoPot × ptModifier` (`index.ts:2484-2489`). A user who sets a star to "-" to save
  his legs during the game also removes him from the closing lineup (×0.75) in close games; a returning player on an Injury Depth
  restriction (ptModifier 0.55) won't close even in a 1-point game.
- **Proposal:** closers use `valueNoPot` (playing time only via "0" = never); restriction players can close if they still have planned
  minutes left. **Effort:** low. **Risk:** low.

### A3. Rookies and young players

- The coach's youth dial (`coachSystems.ts:644`, `coachMinutesMult`) and traits' `minutesDelta` in development
  (`developSeason.basketball.ts:466`) exist. Missing: tanking/rebuilding AI teams don't give young players extra minutes (NBA lottery teams
  play rookies ~25 mpg). **Proposal:** for AI teams whose GM strategy is "rebuilding" (and after the deadline when out of the race),
  multiply under-23 players' plan key by ~1.15. Effort low, risk low (development gains via minutes, check progression owner's numbers).

### E1. Trailing teams foul too little and timeouts are sparse

- **Evidence:** 0.49 late-foul sequences by a team trailing by 1-6 in the last 60 s per game, 1.2 timeouts per game in the last 2 minutes,
  6.5 timeouts a game (NBA teams use ~5-6 each, ~12 a game; ~2-3 in the last 2 minutes of close games). Fewer close games (OT 3.3-4.0% vs
  ~6%) explain part of it (sim-audit B1).
- **Proposal:** after B1 is in, re-measure per close game (margin ≤ 6 with 60 s left) rather than per game; if still low, extend the
  End-of-Game foul window to "down 4-8 with ≤ 45 s" and add mid-game momentum timeouts (opponent 8-0 run) scaled by the coach's timeout
  dial. 2-for-1 and last-shot logic exist in `endgame.ts`; add the per-close-game rates to `endgame.script.test.ts`. **Effort:** low.
  **Risk:** low (more FTs late; check game length).

## Robustness

### R1. Robustness invariants should run in CI

- `simEdgeAudit.script.test.ts` checks short rosters, foul-out limits, Elam, All-Star, sums, minutes and determinism, but only with
  `SIM_EDGE=1`. The cheap ones (5 on court at every substitution, no fouled-out or ejected player re-enters, minutes = 5 × game length,
  same seed → same box) should run in the normal suite on ~20 games. **Effort:** low. **Risk:** none.
- Cases to add: a roster where all bench players are injured and two starters foul out (the engine must play a fouled-out player rather
  than 4 on court; stock BBGM does this with `foulsNeededToFoulOut` relaxed); 15+ players with two-way players (rotation plan only ranks
  the healthy, but check `numPlayersOnCourt` variants with 8 on court for `pickClosers` cost: C(9,8) fine, C(12,8)=495 fine);
  exhibition games against a different league's roster (`api/exhibitionGame.ts` calls auto sort; coach sims undefined → neutral,
  verify no crash).
- **Determinism:** the rotation, closers and coach decisions use no `Math.random` (per their docs); the staff offseason does
  (`staff/index.ts:964, 980-987, 1062`), which is fine (seeded by the league's random) but means any reordering of the coach loop changes
  outcomes. Keep the loop order stable (by cid).

## New feature ideas

1. **Lineup lab for the user:** the game plan page shows the 10 most-used 5-man units with minutes and net rating (data already exists
   per possession in the PBP), and lets the user pin a closing lineup and a "small-ball" unit. Effort medium.
2. **Matchup substitutions:** when the opponent goes small (no C on court), AI coaches with high game prep swap their slow C for a
   switchable forward (`matchupDefense.ts` scores already exist). Effort medium.
3. **Load management calendar:** see L4; exposed as a toggle per player on the roster page for the user ("rest on 2nd night of b2b").
4. **Mid-season coaching change narrative:** see S1, with an inbox message, interim win% tracked, and "new coach bounce" from motivation.
5. **Coach scouting report:** the Coaches page shows each coach's measured impact (team net rating over expectation, on/off with his
   systems) alongside ratings, so the market can be judged by results.
6. **Assistant-to-head pipeline stats:** coaching tree page shows tree win% and how many head coaches each tree produced.

## Not covered / caveats

- One league seed, two seasons: league-level numbers have ~±5% noise. Coach impact SE 1.8 wins: 1 league is not enough for tuning.
- Starters vs alternatives (A1) and closer scoring (L1) were not A/B tested here.
- Changes to the sim proper (foul rates, close-game frequency) overlap with docs/audit-sim-offense.md and docs/audit-defense-tracking.md;
  the coaching items above are written to sit on top of whatever those change.

## Applied

Re-measured on current master first (`simAudit.script.test.ts` seeds 1 and 2 × 2 seasons with per-seed salt, new per-close-game rates;
`coachImpact.script.test.ts --silent=false` over **4 leagues**, 120 rosters × 30 games each way). "Before" = master at 9821ab3 in a separate
worktree with the same audit script; "after" = this branch. Season values are listed seed1-s1 / seed1-s2 / seed2-s1 / seed2-s2.

| item                          | status                    | before                                                                                                            | after                                                                                                                                                         | target                |
| ----------------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| 1 C1 coach impact             | done                      | elite − poor **5.01 wins/82 (SE 0.88)**; net rating SD off/on 4.95 / 5.43 (the audit's 2.9 at 1 league was noise) | **7.31 (SE 0.75)**; SD 4.84 / 5.38                                                                                                                            | 5-8, significant      |
| 2 L1 lineup fit scoring       | measured, **not adopted** | —                                                                                                                 | closers by fit vs value only: −0.02 pts/game (SE 0.06); with 3× weights −0.05 (SE 0.08)                                                                       | keep only if it wins  |
| 3 L2 playoff rotations        | done                      | starters 32.6/31.5/32.4/33.7; 9th/10th 7.0-8.2 / 4.5-4.8                                                          | starters 33.5/33.2/33.4/32.8; 9th/10th 5.3-5.9 / 2.6-3.0                                                                                                      | ~34-35; 9th/10th rare |
| 4 E1 late game                | measured, no change kept  | per close game (within 6, ≤60 s): 1.20-1.26 trailing-team fouls, 2.0-2.16 late timeouts; 6.4-7.1 timeouts a game  | unchanged (1.12-1.31, 2.0-2.15)                                                                                                                               | ~0.8-1.0 / ~2-3       |
| 5 S1 in-season firings        | done                      | none for AI                                                                                                       | hot seat at the All-Star checkpoint, ¼ offseason prob., ≥ .150 under expectation, interim/heir via `afterHeadFired`                                           | 1-3 a season          |
| 6 A1 starter rule             | measured, current kept    | —                                                                                                                 | top 5 vs auto sort −0.23 pts/game (SE 0.12); fit vs auto sort −0.18 (SE 0.08); fit vs top 5 +0.07 (SE 0.12)                                                   | adopt best            |
| 7 L3 foul trouble             | done                      | foul-outs 115/105/131/110; 5-foul 0.48/0.45/0.52/0.46                                                             | 105/95/128/103; 0.40/0.36/0.42/0.38                                                                                                                           | ~80-120; fewer 5-foul |
| 8 L4 heavy minutes, b2b, rest | partial                   | 45+ min games 92/65/99/98; b2b win% 46.2/45.8/44.2/42.5                                                           | 86/69/81/80; 43.4/44.2/42.6/45.2                                                                                                                              | ~40-60; ~43-44%       |
| 9 S2 re-sign / retirement     | done                      | 80%/25% coin flip; retirement from 62                                                                             | re-sign prob `max(0.05, 0.9 − heat)` with coaching systems; retirement curve starts up to 4 years later (hard stop up to 79) for coaches with a cool hot seat | —                     |
| 10 R1 invariants              | done                      | opt-in only                                                                                                       | `lineupInvariants.test.ts` in the normal suite; it found and fixed a real bug                                                                                 | —                     |

League averages unchanged within noise (seed 1: ORtg 116.85/116.29 → 116.48/116.76, TS 59.34/59.14 → 59.05/59.36, TOV% 12.1/12.3 →
12.0/12.3, 3PA rate 41.6/41.0 → 41.3/40.7; seed 2 similar). These are this audit config's values, above the ~113-114 quoted for the
league defaults, and moved by < 0.5 either way. simBenchmark (`SIM_BENCH=on`, seed 1): regular season 30.17 s → 30.49 s (+1.1%).
`outcomeInvariance.test.ts` passes (toggles off unchanged).

Details:

1. `STRENGTH_MAKE_FACTOR` 0.0055 → 0.007 (~1.3×, not 1.6×: 5.0 wins were already in range at 4 leagues), `MOTIVATION_MAKE_FACTOR` 0.0025 →
   0.003, `clutchMake` mgmt weight 0.006 → 0.008, and new `MGMT_SPREAD = 1.4` widens generated game management around 50 (elite/poor
   63/53 → 68/54; `coachImpact` constants updated). Existing coaches keep stored profiles. Not re-checked: `coachDrift`, COY correlation
   (C3 diagnostic not added).
2. Code kept but off: `LineupFit`, `LINEUP_FIT`, `lineupFitBonus`, `pickClosers(…, fitContext)` (rotationPlanner.ts) and
   `closerFitContext` / `pickFitClosers` (index.ts) only run for a team object with `lineupFit === true`. A/B script:
   `LINEUP_AB=closers|starters lineupAB.script.test.ts` (rosters swap sides, 60 pairs × 80 games). Fit attributes are cached per player per
   game, so it is cheap. The fit score changes the closing five in only ~15% of lineups, and that did not show up in the results.
3. Playoffs only: `UNPLANNED_FACTOR_PLAYOFFS = 0.08`; garbage time needs +4 points (`SIM_FIX_GARBAGE.playoffExtra`) and only in the last 8 minutes
   (`playoffWindow`). Starters land at ~33.2-33.5, a bit short of 34-35, because #1-#3 are capped by the plan.
4. Per close game the trailing team already fouls ~1.2 times and coaches take ~2.1 late timeouts, both in the NBA's range. So the foul window
   was not widened. Lowering the run-stopping timeout trigger to 8-0/10-0 added only ~0.15 timeouts a game and broke the documented 10-0/12-0
   behavior in `endgame.test.ts`, so it was reverted. Total timeouts stay at ~6.5-7 (low; most of the NBA gap is the timeouts it requires).
5. `staff.midseasonHotSeat` (called from `game/play.ts` after each day's results): each AI team once a season, when its games played
   reach `allStarGame × numGames` (55% without an All-Star Game). It needs coaching systems and the coach market (which provides the
   interim). Skips the user's team, interims and first-season coaches. It wasn't run in a long league here, so the firing count per season is unmeasured.
6. The auto sort's 2 G / 2 F-C rule beats both alternatives (by 0.18-0.23 pts/game, ~2 SE). It stays the default.
7. `SIM_FIX_FOULS.at4` 0.4 → 0.3 (4-foul players play more carefully; the 5-foul one was already 0.2). End-of-game defense-only
   substitutions count a player one foul from fouling out at `ENDGAME.fiveFoulDefense` 0.8 of his value.
8. `MINUTES_CAP` (regular season, regulation): the top 2 by value stop at 42, others at 40 (× 0.05 substitution value), unless the final
   period is within 5 with ≤ 6 minutes left. 45+ minute games fell ~10% only (avg 88.5 → 79); most of the remainder are overtime games
   and close-late exceptions, so this is **partial**. `SIM_FIX_FATIGUE.b2bEnergy` 0.04 → 0.08: b2b win% 44.7 → 43.9 (4 seasons, ~±1.3
   SE each), now in the NBA band. Planned rest nights already existed (Coach Decisions `restNights`, driven by the coach's `rest` dial
   and age); new: the box score says **DNP - Rest** for them (`p.ctx.rest`).
9. Not done: a winning coach's departure isn't relabeled "left for a bigger job".
10. Every substitution: 5 distinct on court, no fouled-out/ejected player on court while an eligible one sits, minutes = 5 × length,
    determinism, and 6 healthy players with fouling out at 2. **Bug found:** with too few eligible players the engine let fouled-out
    players stay on while an eligible one sat on the bench (the stock "whatever" in `getOvrs(true)`). Fixed under Realistic Rotations:
    fouled-out players are ranked below everyone (`FOULED_OUT_OVR`), so they fill only the spots left over.

Smaller items:

- A2 done: closers rank by `valueNoPot × max(1, ptModifier)` under Realistic Rotations (`closerPt`). "-" and Injury Depth restrictions no
  longer keep a player out of the closing lineup; "0" still does.
- A3 done: `applyRebuildYouth` (staff/coachDecisions.ts): AI "rebuilding" teams get × 1.15 on the minutes-plan key for players ≤ 22
  (regular season, Realistic Rotations). Its minutes and progression effect is not measured here.
- C3 (COY vs impact diagnostic) and the S3 assistant turnover on a new head coach: **not done**.

New features:

- Lineup lab: **largely already existed** (Lineups page from Advanced Tracking: most-used units with net rating; Coach Decisions'
  "closing" lineup preset). Nothing new added.
- Matchup substitutions: **not done** (the closer fit code has the hook: `oppSmall`; it lost the A/B).
- Load management calendar: per-player toggle **not done**. AI rest nights already existed; "DNP - Rest" in the box score is new.
- Coach scouting report: **done**. The Coaches page has an **Impact** column (with coaching systems): career wins per 82 above preseason
  expectation (`coachImpact` in worker/views/coaches.ts, 41+ games).
