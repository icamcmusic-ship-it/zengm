# Game simulation audit 3 (after the audits, trades, free agency, draft, retirements, awards, All-Star and coaching merges)

A fresh audit of the basketball game sim on current master (`184bbe4`), after everything the earlier audits applied
(`docs/sim-audit.md`, `docs/audit-sim-offense.md`, `docs/audit-defense-tracking.md`, `docs/audit-coaching.md`,
`docs/ratings-audit-2.md`, all "Applied") and after the later merges that change rosters, minutes and ratings (progression, trades,
Realistic Free Agency with two-way contracts, retirements, awards, All-Star, coaching staff). **Audit only: no game code was changed.** The recommendations have since been applied: see [Applied (2026-12)](#applied-2026-12) and the [second pass](#applied-second-pass-2026-12).

**NBA reference values are approximate and from memory** (2023-24 and 2024-25 regular seasons: Basketball-Reference league
averages, NBA.com tracking and Synergy play types, Cleaning the Glass style zones). No web source was checked. Treat them as ranges
(about ±1 unit), not as decimals to hit. Where my memory is weak the table says "low confidence".

## How it was measured

All runs are new random leagues with the new-league defaults (every core sim feature, League Eras on, spectator), per-seed league salt
(`simAudit` sets `1000 + seed`). The machine was shared (load 5-8 on 4 cores, another agent running tests), so runs were kept to
single seeds where a bisect was enough, and every harness wrote one JSON line per season to a file.

| harness                                                    | what                                                                                        | size                                                                       |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `simAudit.script.test.ts`                                  | league, game flow, box score extremes, distributions, minutes, playoffs, play types, zones  | seeds 2, 3, 4 × 3 seasons; **seasons 2-3 = 6 league-seasons, 7,386 games** |
| `simAudit` at older commits (`git archive` into scratch)   | bisect of the regressions: `75a3681`, `a12214c`, `635d0a4`, `f97d856`, `325bfd3`            | seed 2 × 3 seasons each; seed 3 × 3 at `75a3681` / `a12214c`               |
| `shotDietAudit.script.test.ts`                             | per-player diets by position, invariants over every stored game, zone tendencies            | seed 2 × 3 seasons (~280 players with 300+ FGA a season)                   |
| `defenseTracking.script.test.ts`                           | DFG% vs expected by rating, rim protection, steals/blocks leaders, DRtg, stat tracking sums | seed 1 × 2 seasons                                                         |
| `simEdgeAudit.script.test.ts`                              | 17 edge cases × 8 games + determinism                                                       | all cases                                                                  |
| `gameNoise.script.test.ts`                                 | pure game-to-game margin noise (fixed pairs, neutral site)                                  | 15 pairs × 30 games × 3 configs                                            |
| `coachImpact.script.test.ts`                               | elite vs poor head coach on the same roster                                                 | 2 leagues, 60 rosters × 30 games each way                                  |
| `isoMeasure.script.test.ts`                                | isolation share (tracker and play-by-play), by creator level                                | 60 games                                                                   |
| `simBenchmark.test.ts` (`SIM_BENCH=on`, seed 1)            | CPU time per phase, HEAD vs `75a3681`, interleaved twice each on the same loaded machine    | 4 runs                                                                     |
| `simBounds`, `lineupInvariants`, `outcomeInvariance` tests | always-on invariants                                                                        | 33 tests                                                                   |

`lineupAB` was not re-run: its two rules (fit-scored closers and starters) were measured and not adopted by the coaching audit, and
nothing since touched them. Sampling error for a 6-season mean: about ±0.4 ORtg, ±0.5 pts of 20+ margin share, ±0.7 points of OT%.

## Top 10

| #   | Finding                                                                                                                                                                                                                                                                                                                                                                                                | Severity | Proposed fix                                                                                                                                                                                                                                                                                | Effort | Risk       |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ---------- |
| 1   | [**League efficiency ~2 points per 100 above the NBA**](#a1-efficiency-is-2-points-per-100-high-regression): ORtg 116.7 (NBA ~114.5-115.5), TS% 59.0 (57.5-58), 3P% 37.7 (36-36.6), corner 3P% 41.9 (~39), catch-and-shoot 3P% 39.4 (~37.5-38). **Regression**: the offense/defense audit merge added +2.0 ORtg on both bisected seeds; its Applied table reports −0.6                                 | High     | Re-center on whole seasons: 2026 preset `threePointAccuracyFactor` 1.055 → ~1.02 and `twoPointAccuracyFactor` 1.015 → ~1.00, `SZ.cornerMake` 0.04 → ~0.025; scale the other seasons' presets by the same ratio; fix the offense audit's Applied numbers                                     | S      | Low-Medium |
| 2   | [**Star box scores still too big**](#c1-star-production-ceiling-regression): 256 40-point games a season (NBA ~110-140), 31 50-point games (10-15), PER leader 36.7 (~31-32), 19 players at BPM 8+ (6-10), 186 triple-doubles (~120-150), 135 15-assist games (~35-60)                                                                                                                                 | High     | After #1, make Star & Clutch's attention grow faster above the gap (`STAR.gapK` 0.05 → ~0.08) and add a usage knee at the top; spread the assist credit of self-created shots back from the top creator (`SIM_FIX_CREATION_RANK` assist chance by rank)                                     | M      | Medium     |
| 3   | [**Blowouts up, playoffs lopsided**](#b1-blowouts-and-team-spread-regression): mean margin 13.4 (after: 12.7; NBA ~12-12.5), 20+ 23.1% (20.3%; 18-20%), 30+ 8.6% (6.4%; 5-6%), win% SD .175 (.151), playoff sweeps 44% of series (~25-30%), 7-game series 9% (~15-25%). Pure game noise is unchanged and NBA-like (11.64), so this is team spread                                                      | Medium   | `SIM_FIX_STRENGTH_GAP.k` 0.0015 → ~0.0019 (it was cut to 0.0015 before the coaching C1 change widened the net rating SD 5.06 → 5.95), re-measure win% SD and margins over 3 seeds                                                                                                           | S      | Low        |
| 4   | [**Minutes too flat (regression)**](#c2-minutes-and-rotations-regression): 2.7 players a season at 36+ mpg (after: 8.8; NBA ~8-12, lower in 2024-25), 17 at 34+ (36.5; ~30-40), starters 29.7 mpg (~31-32), bench 91.5 min a team game (86; ~80-85), **11.9 players used a game** (10.7-10.9 at every earlier commit): two-way players dress for every game until their limit and soak up garbage time | Medium   | Two-way players inactive unless the team has fewer than 10 healthy standard players (`twoWayCanPlay` in `loadTeams.ts:1055`), or give them the unplanned factor even in garbage time; then the minutes plan top 3 +1 min                                                                    | S      | Low        |
| 5   | [**Overtime still half the NBA's**](#b2-overtime): 3.4% of games (NBA ~6%), unchanged since the first audit; the final-margin distribution near zero is fine (≤3 pts 15.8%)                                                                                                                                                                                                                            | Medium   | End-game choices that produce ties: foul up 3 less (`ENDGAME.up3Prob` 0.5 → ~0.25, `up3ProbMgmt` 0.35 → 0.2), and widen the down-3 forced three from the last 10 s to ~20 s with the ball going to the best three-point shooter; measure with `endgame.script` and `simAudit` (target 5-6%) | S-M    | Low        |
| 6   | [**Play-type value still compressed and partly inverted**](#d1-play-types): putbacks 1.24 PPP (NBA ~1.05-1.12) are the best play; post-ups 0.87 (~0.95-1.0), cuts 1.19 (~1.25-1.32); spot-up share 26.8% (~20-23%)                                                                                                                                                                                     | Medium   | Per-context make deltas: putback −0.10 → ~−0.16, post +0.06 → ~+0.10, cut/lob +0.03 more; re-center so league FG% stays; classifier: catch-and-shoot after a drive-and-kick as "handoff/off screen" share                                                                                   | S      | Medium     |
| 7   | [**Shot diet extremes still missing**](#d2-shot-diets): 3PA-rate max ~0.72 (p95 .63; NBA specialists 0.75-0.85), mid-range floor p5 .12 (rim-runners 0.02-0.05), centers' dunks 18.5% of FGA (rim-runners 25-40%), centers' makes 74% assisted (80-90%); mid-range makes 60-68% assisted (NBA ~40-45%), threes 70.5% (~80-85%)                                                                         | Medium   | `threeExcessCS` 0.3 → ~0.5 for the five's lowest-usage spot-up shooter; mid-range weight × (select/0.5)^3 for low selects; lob share for big rollers; move assist mass from mid-range to threes (`PLAY_TYPES.astSelfTwo` down, catch-and-shoot three assist up)                             | M      | Medium     |
| 8   | [**Rim protection reads height, not `idef`**](#e1-defense): by `idef` quintile the rim FG% vs xFG spread is −2.6 / +2.1 points (inverted in one season), by height 7.5 points; every quintile allows 1-8 points above xFG at the rim (rim xFG biased low by ~3-4 points)                                                                                                                               | Medium   | Rim protector's make effect from `idef` (and `diq`) with height as a smaller term; re-center `rimXfg` on the league's rim FG% so the Tracking Defense numbers average zero                                                                                                                  | M      | Medium     |
| 9   | [**Sim CPU +16% since the offense audit**](#h1-performance): regular season 49.1-51.9 s CPU vs 43.4-43.6 s at `75a3681` (same loaded machine, interleaved); league creation +38%                                                                                                                                                                                                                       | Low-Med  | Profile with `SIM_BENCH_PROF`; suspects: per-shot play-by-play defender/help fields and story context, matchup logs and hustle tracking per possession, daily AI free agency/trade checks in the regular season; creation: `NUM_SIMULATIONS` 30 pot sims + top-tail calibration             | M      | Low        |
| 10  | [**Small box-score shapes**](#c3-other-box-score-shapes): technicals 0.40 a game (NBA ~0.8-1.0), timeouts 6.7 a game (~11-12), 20-rebound games 130 a season (~50-80), 5-steal games 109 (~50-70), 5-block games 70 (~100-150, low confidence), TOV% 12.2 (12.5-13), FTA/FGA .261 (.24-.25), PF 20.0 (18.5-19.5)                                                                                       | Low      | `techPerDeadBall` ×2; one media-style timeout per quarter per team (no effect on play beyond rest); rebound pick soft cap like steals'; block soft cap 3 → 4; `turnoverFactor` 0.90 → 0.93 and `foulRateFactor` 1.12 → 1.07 in the 2026 preset (with #1's re-fit)                           | S      | Low        |

What is healthy and should be kept (re-checked): pure game noise 11.64 (NBA ~11-12), home court 54.5% / +2.0, and-ones 1.81 a team
game, foul-outs 99 a season with 0.39 five-foul players a team game, 45+ minute games 56 a season, injuries (32.5 per team-season, 10
of 40+ games), coach impact 6.8 wins / 82 (SE 1.0), late-game fouling (1.22 per close game) and timeouts (2.07), isolation share 6-7.5%
with the right creator gradient, matchup defense (`pdef` quintile spread 4.1-4.9 points of DFG% vs expected), steals/blocks leaders,
every invariant and edge case, determinism.

## Regressions vs the earlier audits

"After" is the earlier audit's Applied measurement; "now" is this audit (seeds 2-4, seasons 2-3). The bisect ran the same
`simAudit` harness at older commits extracted with `git archive` (seasons 2-3, single seeds; ±1 ORtg and ±5 on the season counts per seed).

| stat                                     | after (source)                | now                 | NBA (approx.)             | verdict                                      |
| ---------------------------------------- | ----------------------------- | ------------------- | ------------------------- | -------------------------------------------- |
| ORtg / pts                               | 113.3 / 111.6 (offense audit) | 116.7 / 116.0       | 114.5-115.5 / ~114        | **regressed** (+3.4 ORtg), now above the NBA |
| TS% / 2P% / 3P%                          | 57.3 / 53.9 / 36.5            | 59.0 / 55.4 / 37.7  | 57.5-58 / 54-55 / 36-36.6 | **regressed**                                |
| 3PA rate                                 | 39.8                          | 42.0                | 40-42                     | ok (League Eras walk raises it each season)  |
| mean margin / 20+ / 30+                  | 12.7 / 20.3% / 6.4%           | 13.4 / 23.1% / 8.6% | ~12-12.5 / 18-20% / 5-6%  | **regressed**                                |
| win% SD / MOV SD                         | .151 / 5.7 (sim audit)        | .175 / 6.8          | .15-.17 / 6-7             | regressed (seed-dependent: .15-.20)          |
| players at 36+ / 34+ mpg                 | 8.8 / 36.5 (sim audit)        | 2.7 / 17.3          | ~8-12 / ~30-40            | **regressed**                                |
| starters' mpg / bench min / players used | ~31 / 86.1 / 10.7             | 29.7 / 91.5 / 11.9  | 31-32 / 80-85 / ~10-10.5  | **regressed**                                |
| 40-point games / PER leader              | 179 / 34.4 (offense audit)    | 256 / 36.7          | 110-140 / ~31-32          | **regressed**                                |
| triple-doubles / 15-assist games         | 102 / 56 (sim audit, before)  | 186 / 135           | ~120-150 / ~35-60         | regressed (very seed-dependent)              |
| playoff sweeps                           | 37% (sim audit, before)       | 44%                 | ~25-30%                   | worse                                        |
| playoff starters' mpg                    | 33.2-33.5 (coaching)          | 32.6                | ~34-35                    | slightly worse                               |
| foul-outs / five-foul a team game        | 95-128 / 0.36-0.42 (coaching) | 99 / 0.39           | 80-120 / ~0.35            | ok                                           |
| OT                                       | 3.8%                          | 3.4%                | ~6%                       | same (noise)                                 |
| game noise SD                            | 11.65                         | 11.64               | ~11-12                    | same                                         |
| home win% / margin                       | 55.3 / +1.8                   | 54.5 / +2.0         | 54-55 / +2-2.5            | ok                                           |
| coach impact (elite − poor)              | 7.31 (SE 0.75)                | 6.79 (SE 1.02)      | 5-8                       | same                                         |
| steals leader / blocks leader            | 2.38-2.57 / 2.9-3.3           | 2.27-2.48 / 2.9-3.1 | ~2.1-2.3 / ~3-3.9         | same                                         |
| `pdef` quintile DFG% spread              | 4.2-5.2                       | 4.1-4.9             | ~4-5                      | same                                         |
| shot diet / FGA, zone invariants         | 1.00, 0 mismatches            | 1.00, 0             | —                         | same                                         |

**Bisect** (`simAudit`, seasons 2-3):

| commit (what it added)                       | seed | ORtg  | 2P%  | 3P%  | 3PA rate | players used | starters mpg | bench min | 34+ mpg players |
| -------------------------------------------- | ---- | ----- | ---- | ---- | -------- | ------------ | ------------ | --------- | --------------- |
| `75a3681` (before offense/defense audits)    | 2    | 115.1 | 55.1 | 36.9 | 39.9     | 10.74        | 30.85        | 85.7      | 37.5            |
| `a12214c` (offense/defense audits merged)    | 2    | 117.1 | 55.5 | 37.9 | 41.9     | 10.81        | 30.41        | 88.0      | 18              |
| `635d0a4` (progression: top tail, aging)     | 2    | 119.6 | 57.2 | 38.7 | 42.7     | 10.79        | 30.54        | 87.3      | 31              |
| `f97d856` (coaching audit applied)           | 2    | 118.9 | 57.1 | 38.4 | 42.2     | 10.64        | 30.41        | 88.0      | 26              |
| `325bfd3` (trades, awards, retirements)      | 2    | 117.7 | 56.4 | 38.4 | 41.1     | 11.04        | 30.06        | 89.7      | 18              |
| `184bbe4` HEAD (+ free agency, two-way, pbp) | 2    | 116.9 | 55.8 | 37.6 | 41.6     | 11.82        | 29.79        | 91.1      | 17              |
| `75a3681`                                    | 3    | 114.5 | 54.7 | 37.1 | 40.5     | 10.84        | 30.83        | 85.9      | 36              |
| `a12214c`                                    | 3    | 116.5 | 56.1 | 37.8 | 43.0     | 10.75        | 30.65        | 86.8      | 30              |
| `184bbe4` HEAD                               | 3    | 116.5 | 55.6 | 38.2 | 43.6     | 11.93        | 29.64        | 91.8      | 15.5            |

Readings:

- **R1. Efficiency (+2.0 ORtg at the offense/defense merge, both seeds).** `75a3681` reproduces the offense audit's "before" (115.1 / 114.5
  vs its 113.9 for three seeds), but `a12214c` does not reproduce its "after" (113.3): with the same harness it plays 117.1 / 116.5. The
  catch-and-shoot knee, the mid-range select power, the big men's short twos and lob dunks all move shots toward the players who make
  them (selection), and nothing re-centered the make levels afterwards. 3PA rate +2, 3P% +0.8-1.0, 2P% +0.4-1.4. Progression then added
  another ~2.5 on seed 2 (top-tail calibration, realized aging) that the later roster merges took back. The Applied table of
  `docs/audit-sim-offense.md` should be corrected; the numbers it shows were probably taken on an intermediate state of that branch.
- **R2. Players used +1 at the free agency merge.** 10.6-10.8 at every commit through `325bfd3`, 11.8-11.9 at HEAD, already 11.1-11.3
  in season 1 (AI teams sign two-way players in the first season). The only sim-path change in between is
  `players = players.filter(twoWayCanPlay)` (`game/loadTeams.ts:1055`): two-way players are on the team (`checkRosterSizes` doesn't
  count them, `team/checkRosterSizes.ts`) and available in every regular-season game up to `faTwoWayGames`. With 16-18 dressed
  players, garbage time (`SIM_FIX_GARBAGE.bench` 1.6, `simSettings.ts:384`) spreads minutes over more of them.
- **R3. Fewer heavy-minute players.** Starters' mpg falls step by step (30.85 → 29.79 on seed 2), the 34+ mpg count from 36-37 to
  15-17. The coaching audit's minutes cap (`MINUTES_CAP`, `rotationPlanner.ts:364`) cut the 45+ minute games as intended (now 56 a
  season), the two-way players take the last minutes, and the wider team spread (#3) means more garbage time.
- **R4. Star production** follows R1 (more efficient league) and the wider top tail of ratings; 40-point games 179 → 256, PER leader 34.4
  → 36.7. Triple-doubles and 15-assist games are very seed-dependent (seed 2 at `75a3681` already had 200 triple-doubles), but every
  seed now has 165-208 and 115-169.
- **Not regressions:** game noise, home court, foul-outs, OT, coach impact, defense tracking spreads, invariants.

## Measured vs NBA (league, per team game, regular season)

Seeds 2-4, seasons 2-3 (6 league-seasons); season 1 of a new league in brackets where it differs.

| stat                                                                  | sim                                              | NBA (approx., 2023-25)                               | verdict                    |
| --------------------------------------------------------------------- | ------------------------------------------------ | ---------------------------------------------------- | -------------------------- |
| pace                                                                  | 99.0                                             | 98.5-99.5                                            | ok                         |
| ORtg / points                                                         | **116.7 / 116.0** (115.9 / 115.4)                | 114.5-115.5 / 113.5-114.5                            | **high**                   |
| FG% / eFG% / TS%                                                      | 47.9 / 55.8 / **59.0**                           | 46.5-47.5 / 54-55 / 57.5-58                          | **high**                   |
| 2P% / 3P%                                                             | 55.4 / **37.7**                                  | 54-55 / 36.0-36.6                                    | 3P% **high**               |
| 3PA / 3PA rate                                                        | 37.0 / 42.0% (40.7%)                             | 35-37.5 / 40-42%                                     | ok                         |
| FTA / FTA per FGA / FT%                                               | 23.0 / .261 / 76.5                               | 21.5-22 / .24-.25 / 78-78.5                          | FTA a bit high, FT% low    |
| TOV / TOV%                                                            | 12.1 / 12.2                                      | 13-14 / 12.5-13                                      | slightly low               |
| ORB / ORB%                                                            | 10.9 / 25.8                                      | 10.5-11.5 / 24-26                                    | ok                         |
| AST / AST per FGM                                                     | 28.0 / 66.2%                                     | 26.5-27.5 / 62-65%                                   | slightly high              |
| STL / BLK / PF                                                        | 7.3 / 4.9 / 20.0                                 | 7.5-8.2 / 4.9-5.1 / 18.5-19.5                        | PF a bit high              |
| and-ones                                                              | 1.81                                             | ~1.5-2 (low confidence)                              | ok                         |
| shot mix rim / post / short / long / corner 3 / above-break 3 (% FGA) | 29.0 / 3.1 / 12.0 / 13.9 / 10.3 / 31.7           | ~30-32 / ~3 / ~13-15 / ~11-13 / ~9.5 / ~30-32        | ok                         |
| rim (incl. putbacks) / dunk / layup / putback FG%                     | 68.8 / 86.3 / 62.6 / 58.9                        | ~65-67 / ~90 / ~57-60 / ~60-65                       | rim a bit high, dunks low  |
| post / short / long FG%                                               | 46.1 / 41.2 / 41.6                               | ~47-49 / ~43-44 / ~41-42                             | ok                         |
| corner 3P% / above-the-break 3P%                                      | **41.9** / 36.3                                  | ~38.5-39.5 / ~35-35.5                                | **high**                   |
| catch-and-shoot share / C&S 3P% / pull-up 3P%                         | 67.4% / **39.4** / 34.1                          | ~65-70% / ~37.5-38 / ~33-34                          | C&S high                   |
| assisted share of makes: rim / short / long / three                   | 66.0 / 67.8 / 60.0 / 70.5                        | ~60-65 / ~45-50 / ~40-45 / ~80-85                    | mid high, three low        |
| home win% / home margin                                               | 54.5 / +2.0                                      | 54-55 / +2-2.5                                       | ok                         |
| overtime games / 2+ OT                                                | **3.4%** / 0.34%                                 | ~6% / ~0.8%                                          | **low**                    |
| mean abs margin / margin SD                                           | **13.4** / 16.8                                  | ~12-12.5 / ~15                                       | **high**                   |
| games by ≤3 / ≤5 / 10+ / 20+ / 30+                                    | 15.8 / 24.1 / 55.8 / **23.1** / **8.6** %        | ~13-15 / 22-25 / ~50 / 18-20 / 5-6 %                 | blowouts high              |
| leader after 3Q wins / 15+ ahead wins                                 | **84.5% / 99.0%**                                | ~78-80% / ~96-97%                                    | too safe                   |
| winner trailed by 10 / 15 / 20+                                       | 23.7 / 8.5 / 2.1 %                               | ~25-28 / ~9-11 / ~3 %                                | comebacks a bit rare       |
| lead changes / biggest lead (mean)                                    | 6.2 / 21.8                                       | ~7-9 / ~16-18                                        | low / high                 |
| games within 6 in the last 60 s                                       | 38.9%                                            | ~40-45% (low confidence)                             | ok                         |
| trailing-team fouls / timeouts per close game (last 60 s / 2 min)     | 1.22 / 2.07                                      | ~0.8-1.2 / ~2-3                                      | ok                         |
| timeouts a game (both teams)                                          | 6.7                                              | ~11-12                                               | low (cosmetic)             |
| technicals / flagrants / ejections a game                             | 0.40-0.51 / 0.11 / 0.015                         | ~0.8-1.0 / ~0.1 / ~0.03-0.05                         | techs low                  |
| foul-outs a season / five-foul players a team game                    | 99 / 0.39                                        | 80-120 / ~0.35                                       | ok                         |
| 40 / 50 / 60-point games a season                                     | **256 / 31** / 2.2                               | ~110-140 / ~10-15 / ~1-2                             | **high**                   |
| triple-doubles / double-doubles a team game                           | **186** / 1.01                                   | ~120-150 / ~1.0                                      | high                       |
| 20-rebound / 15-assist / 5-steal / 5-block games                      | 130 / **135** / 109 / 70                         | ~50-80 / ~35-60 / ~50-70 / ~100-150 (low confidence) | reb, ast, stl high         |
| PER leader / median / p90 (500+ min)                                  | **36.7** / 13.8 / 21.2                           | ~31-32 / ~13-14 / ~20-21                             | top high                   |
| players at PER 25+ / 30+                                              | 15.7 / 4.7                                       | ~10-14 / 1-3                                         | high                       |
| BPM leader / players at BPM 8+                                        | **18.8 / 19**                                    | ~12-13.5 / 6-10                                      | **high**                   |
| PPG top 10 (mean of 6) / players at 30+ / 25+ / 20+                   | 34.3 … 26.8 / 2.8 / 17.5 / 41                    | ~33-34 … ~26-27 / 3-7 / 15-20 / 40-45                | ok                         |
| usage max / p90 / TS% SD; corr(usage, TS%)                            | 39.6 / 28.6 / 5.4; −0.05                         | ~36-38 / ~28 / ~5; ~+0.1-0.2                         | ok; corr a bit low         |
| minutes by rank, team game (1..10)                                    | 37.0 34.1 31.3 28.3 25.1 21.5 18.5 15.5 12.2 8.1 | ~36 34 32 30 27 22 18 14 10 6                        | 4th-5th low, 9th-10th high |
| starters' mpg / bench min / players used                              | **29.7 / 91.5 / 11.9**                           | ~31-32 / ~80-85 / ~10-10.5                           | **flat**                   |
| players at 36+ / 34+ mpg (40+ gp), mpg leader                         | **2.7 / 17.3**, 37.5                             | ~8-12 / ~30-40 (lower in 2024-25), ~37-38            | **low**                    |
| 40+ / 45+ minute games                                                | 0.36 a team game / 56 a season                   | ~0.3 / ~40-60                                        | ok                         |
| injuries per team-season / in-game per team game / mean games         | 32.5 / 0.38 / 7.6 (median 6)                     | by design (sim audit C6)                             | ok                         |
| games missed per team / 40+ game injuries a season                    | 142 / 10.3                                       | ~170-300 (all absences) / ~25-40 (low confidence)    | long ones rare?            |
| win% SD / MOV SD / 60-win / 20-win teams                              | .175 / 6.8 / 3.8 / 2.5                           | ~.15-.17 / ~6-7 / 1-2 / 1-3                          | a bit wide                 |
| back-to-back win% / vs a rested team                                  | 42.8% / 40.9%                                    | ~44-46% / ~41-44%                                    | slightly harsh             |
| playoff upsets / sweeps / 7-game series                               | 26.7% / **44%** / 9%                             | ~25-30% / ~25-30% / ~15-25%                          | **lopsided**               |
| playoff home win% / mean margin / starters' mpg                       | 56.8% / 13.6 / 32.6                              | ~57-60% / ~11-13 / ~34-35                            | starters low               |

Play types (Advanced Tracking classifier, share of play-type possessions / points per possession):

| play type        | sim share / PPP  | NBA share / PPP (approx.) |
| ---------------- | ---------------- | ------------------------- |
| P&R ball handler | 19.5% / 0.97     | 16-19% / 0.93-0.97        |
| P&R roll man     | 7.2% / 1.16      | 6-8% / 1.10-1.15          |
| isolation        | 7.5% / 0.97      | 6-8% / 0.93-0.98          |
| post-up          | 3.5% / **0.87**  | 4-5% / 0.95-1.00          |
| spot-up          | **26.8%** / 1.00 | 20-23% / 0.98-1.03        |
| cut              | 7.5% / **1.19**  | 6-8% / 1.25-1.32          |
| off screen       | 5.1% / 0.91      | 4-5% / 0.95-1.00          |
| handoff          | 5.0% / 0.93      | 4-5% / 0.92-0.97          |
| transition       | 13.1% / 1.14     | 15-17% / 1.10-1.15        |
| putback          | 4.8% / **1.24**  | 5-6% / 1.05-1.12          |

## A. League efficiency

### A1. Efficiency is 2 points per 100 high (regression)

- **Evidence:** table above; every season of every seed is 116.3-117.2 ORtg in seasons 2-3, 114.8-116.8 in season 1. The 3P% excess comes
  from the corner (41.9%, NBA ~39) and catch-and-shoot threes (39.4%, ~37.5-38); 2P% is at the top of the NBA band. Bisect (above,
  R1): +2.0 at the offense/defense merge on two seeds.
- **Why:** shot-selection changes (`SIM_FIX_SHOT_CHOICE.threeExcessCS` 0.3, `midPow`, `simSettings.ts:101-117`; `SZ.cornerRole`,
  `shortBig`, `dunkAssistedBig`, `shotZones.ts`) give more of each shot type to its better shooters; the corner role term sends
  low-usage spot-up shooters (the good catch-and-shoot ones) to the corner, where `SZ.cornerMake` 0.04 (`shotZones.ts:17`) adds 4
  points on top. The league make levels (`SIM_FIX_THREE.intercept` 0.352 at `simSettings.ts:81`, the 2026 preset's
  `threePointAccuracyFactor` 1.055 and `twoPointAccuracyFactor` 1.015 at `common/gameSimPresets.ts:19-31`) were fit before.
- **Fix:** re-fit the 2026 preset by hand on whole seasons as the sim audit did: `threePointAccuracyFactor` 1.055 → ~1.02 (3P% −1.3),
  `twoPointAccuracyFactor` 1.015 → ~1.00 (2P% −0.6), keeping `turnoverFactor`/`foulRateFactor` for #10; `SZ.cornerMake` 0.04 → ~0.025
  (corner ~40%, above the break ~36%, with `cornerRef` re-centered). Expected: ORtg ~114.8, pts ~114, TS% ~58. Scale the other
  seasons' presets by the same ratio, as the sim audit did.
- **Effort:** S (constants + 3 seeds × 3 seasons of `simAudit`). **Risk:** low-medium: everything stat-driven moves ~2 points down
  (records, awards formulas were re-tuned on the current level).

### A2. Free throws, fouls, turnovers (small)

- FTA 23.0 and .261 per FGA (NBA ~.24-.25), PF 20.0 (18.5-19.5), FT% 76.5 (78-78.5), TOV% 12.2 (12.5-13). The preset's `foulRateFactor`
  1.12 and League Eras' walk (style `foulRateFactor` 1.02-1.16 by season) keep the foul rate high; `turnoverFactor` 0.90 is a bit low.
  With A1, set `foulRateFactor` ~1.07, `turnoverFactor` ~0.93, `ftAccuracyFactor` 0.993 → ~1.01. Low.

## B. Game flow

### B1. Blowouts and team spread (regression)

- **Evidence:** mean margin 13.4 (12.4-14.2 by season), 20+ 23.1%, 30+ 8.6%, Q3 leader 84.5%, 15+ ahead 99.0%, biggest lead 21.8.
  Team spread: win% SD .175 (.15-.20 by seed), MOV SD 6.8, 3.8 60-win teams. Playoffs: 44% sweeps, 9% seven-game series, mean margin
  13.6. **Game noise is not the cause:** `gameNoise` (15 pairs × 30, neutral, no injuries) 11.64, identical to the sim audit's 11.65
  (End-of-game intelligence off 12.06).
- **Why:** the coaching audit's C1 raised the coaches' make effects (`STRENGTH_MAKE_FACTOR` 0.007, `common/coachSystems.ts:1034`;
  `MGMT_SPREAD` 1.4, `:592`), which widened the team net rating SD with systems on (`coachImpact` now 5.06 → 5.95; it was 4.84 → 5.38),
  and the top-tail calibration (`league/create/calibrateTopTail.ts`) gives new leagues 84/80/77 stars at the top. The parity
  compression `SIM_FIX_STRENGTH_GAP.k` (`simSettings.ts:142`) was lowered to 0.0015 before both.
- **Fix:** `SIM_FIX_STRENGTH_GAP.k` 0.0015 → ~0.0019 (it only shifts make probabilities between the two teams, so league totals and
  who scores within a team are unchanged), target win% SD ~.16, mean margin ~12.5, 20+ ~20%; check `coachImpact` stays 5-8 wins.
- **Effort:** S. **Risk:** low (parity scripts in `src/test/parity` sweep exactly this knob).

### B2. Overtime

- 3.4% of games (2.6-4.1 by season), 2+ OT 0.34%; the NBA's ~6% has stayed out of reach through three audits. Margins near zero are
  fine (15.8% by 3 or less), so it is the last possession: the defense fouls up 3 half the time (`ENDGAME.up3Prob` 0.5 + 0.35 × game
  management, `endgame.ts:36-37`), which removes most tying threes; and the down-3 forced three (`index.ts:6808-6815`) only applies in
  the last 10 s, with chance `(1 − t/60)` × the shooter's three-point factor, so a possession down 3 with 11-24 s left (or a closer
  with a weak three) often ends in a two (late-game isolations favor the mid-range, `ENDGAME.isoMid` 1.6, `endgame.ts:74`).
- **Fix:** `up3Prob` ~0.25 / `up3ProbMgmt` ~0.2 (NBA teams foul up 3 much less than half the time); down 3, the forced-three window
  20 s instead of 10 s and the late-game iso's shooter picked by three-point composite; measure OT with `simAudit` (target 5-6%) and `endgame.script`.
- **Effort:** S-M. **Risk:** low.

### B3. Home court, rest, clutch

- Home 54.5% / +2.0: right. Back-to-backs 42.8% (40.9% vs rested), a little below the NBA's ~44-46%: `SIM_FIX_FATIGUE.b2bEnergy` 0.08
  could go back to ~0.06. Games within 6 in the last minute 38.9%, late fouls and timeouts per close game in the NBA range. No change
  beyond the b2b nudge (low).

## C. Players

### C1. Star production ceiling (regression)

- **Evidence:** 40-point games 256 a season (235-295), 50-point 31, 60-point 2.2; PER leader 36.7 (34.5-37.7), 4.7 players at PER 30+,
  BPM leader 18.8 and 19 at BPM 8+; triple-doubles 186 (165-208), 15-assist games 135 (115-169); the team's top scorer averages 29.7 a
  game. Usage max 39.6, p90 28.6 (fine). corr(usage, TS%) −0.05.
- **Why:** A1 (efficiency), a wider top tail of ratings (progression's top-tail calibration), the attention penalty only
  growing 5% per ovr point above +5 (`STAR.gapK`, `GameSim.basketball/starClutch.ts:12-28`), and assists concentrated on the top creator
  (self-created and creation-rank assist chances, `SIM_FIX_CREATION_RANK`, `simSettings.ts:438`).
- **Fix:** A1 first (likely −40 to −60 40-point games); then `STAR.gapK` 0.05 → ~0.08 and a usage knee (shot-share weight above
  1.5× the five's mean keeps 50%); creation-rank assist chance for rank 1 × ~0.9 with ranks 2-3 × 1.1. Check `starCalibration` (PER
  leaders ~31-33).
- **Effort:** M. **Risk:** medium (MVP races, trade values of stars).

### C2. Minutes and rotations (regression)

- **Evidence:** minutes by rank 37.0 / 34.1 / 31.3 / 28.3 / 25.1 / 21.5 / 18.5 / 15.5 / 12.2 / 8.1; starters 29.7 mpg; bench 91.5;
  11.9 players a game; season level 2.7 players at 36+ and 17.3 at 34+ mpg (mpg leader 37.5). Playoffs 40.0 / 37.4 / 34.9 / 31.7 /
  27.7 (starters 32.6; coaching audit had 33.2-33.5).
- **Why:** R2/R3 above: two-way players dress for every regular-season game (`twoWayCanPlay`, `freeAgents/twoWay.ts:45`, applied in
  `game/loadTeams.ts:1055`) and take garbage-time and blowout minutes; the minutes cap (`MINUTES_CAP`, `rotationPlanner.ts:364`); more
  blowouts (B1).
- **Fix:** (1) two-way players are inactive while the team has 10+ healthy standard-contract players (the NBA's two-way players are
  mostly in the G League), so they play only when needed; (2) after B1, the minutes plan's top 3 +1 min each (`rotationPlanner.ts:13`)
  and 4th/5th +1 (starters ~31); (3) playoffs: `UNPLANNED_FACTOR_PLAYOFFS` already 0.08, leave.
- **Effort:** S. **Risk:** low (injury rates read minutes; re-check `injuriesPerTeamGame`).

### C3. Other box-score shapes

- 20-rebound games 130 (NBA ~50-80) and 5-steal games 109 (~50-70) remain concentrated; 5-block games 70 are now possibly low after the
  block cap (low-confidence NBA count ~100-150). Technicals 0.40-0.51 a game (`TECHNICAL_FOUL_RATES`, NBA ~0.8-1.0), timeouts 6.7 a
  game (NBA ~11-12; the sim has no mandatory or media timeouts).
- **Fix:** a soft cap on the defensive rebound pick like `DEFENSE_AUDIT.stealCap`; `DEFENSE_AUDIT.blockCap` 3 → ~4; `techPerDeadBall`
  ×2; optional one "media" timeout per team per quarter that only rests players. Low effort, low risk.

### C4. Injuries

- 32.5 injuries per team-season, 0.38 per team game, mean 7.6 games (median 6), 207 of 10+ games and 10.3 of 40+ a season, 142 games
  missed per team; types in NBA-like order (ankle sprain, sore knee, hamstring, back, calf). Unchanged; long injuries may be rare
  (low confidence, no change proposed).

## D. Play types and shot diets

### D1. Play types

- Shares are NBA-like except spot-up 26.8% (20-23%) and transition 13.1% (15-17%). Values: putback 1.24 is above roll man 1.16 and
  transition 1.14; post-up 0.87 is the worst play; cut 1.19 is short of the NBA's ~1.28. Unchanged since the sim audit's Applied.
- **Fix:** in `realisticPlayTypes.ts` per-context make deltas: putback −0.10 → −0.16, post +0.06 → +0.10, cut/lob +0.03 more, re-center
  with `PLAY_TYPES.make2`. Isolation is healthy (`isoMeasure`: 6.2% of shots, 15% for creators 0.9+, 1.7% for non-creators; 6.1% of
  made-FG text lines read as isolation).
- **Effort:** S. **Risk:** medium (offensive rebounders down, post scorers up).

### D2. Shot diets

`shotDietAudit`, seed 2, 3 seasons pooled (players with 300+ FGA):

| pos | n   | 3PA/FGA | rim | mid | post | corner of 3PA | dunk/FGA | assisted FGM | assisted 3PM | C&S of 3PA | self-created |
| --- | --- | ------- | --- | --- | ---- | ------------- | -------- | ------------ | ------------ | ---------- | ------------ |
| PG  | 127 | .47     | .25 | .25 | .02  | .18           | .03      | .42          | .42          | .41        | .78          |
| SG  | 123 | .51     | .19 | .28 | .02  | .31           | .03      | .78          | .84          | .82        | .30          |
| GF  | 133 | .45     | .24 | .29 | .03  | .28           | .05      | .68          | .74          | .72        | .42          |
| F   | 63  | .36     | .35 | .26 | .04  | .27           | .08      | .63          | .71          | .64        | .48          |
| FC  | 91  | .25     | .46 | .24 | .05  | .29           | .14      | .67          | .76          | .71        | .40          |
| C   | 65  | .17     | .54 | .24 | .06  | .36           | .19      | .74          | .83          | .79        | .25          |

- Distributions (p5 / p50 / p95): 3PA/FGA .05-.07 / .45 / .63; max .70-.72 (best: catch-and-shoot sharpshooters at tp 75-89). Mid-range
  .12 / .24 / .45. Corner of 3PA .09 / .27 / .45. Assisted of FGM .34 / .71 / .89. These are the offense audit's "after" values: no
  regression, but the partial items are still partial.
- **Gaps:** no movement shooter at 0.75-0.85 3PA rate; rim-runners keep 13-17% mid-range (NBA 2-5%); centers' dunks 18.5% (NBA
  rim-runners 25-40%); centers 74% assisted (NBA 80-90%); league mid-range makes 60-68% assisted (NBA ~40-45%), threes 70.5% (~80-85%).
- **Fix:** `threeExcessCS` 0.3 → ~0.5 only for the five's lowest-usage spot-up shooter (keeps the league rate); mid-range weight power
  2 → 3 below select 0.5 (`midPow`); lob/dunk share +0.1 for bigs on assisted rim finishes; assist mass from self-created twos
  (`PLAY_TYPES.astSelfTwo`) to catch-and-shoot threes. **Effort:** M. **Risk:** medium (re-center A1 afterwards).

## E. Defense

### E1. Defense

`defenseTracking`, seed 1, seasons 1-2 (279-282 players with 1000+ min):

| measure                                          | season 1                 | season 2       | NBA (approx.)   |
| ------------------------------------------------ | ------------------------ | -------------- | --------------- |
| `pdef` top / bottom quintile DFG% vs expected    | +0.99 / −3.06            | +1.76 / −3.09  | spread ~4-5     |
| r(pdef, DFG% vs expected) / r(pdef, on-off DRtg) | .33 / −.29               | .36 / −.32     | —               |
| `idef` top / bottom quintile rim FG% vs league   | −1.26 / +0.23 (inverted) | +1.46 / −1.69  | spread ~10+     |
| rim FG% vs xFG by `idef` quintile (top / bottom) | −6.2 / −3.6 (inverted)   | −2.8 / −4.9    | —               |
| rim FG% vs xFG by height quintile (top / bottom) | −1.0 / −8.4              | −0.7 / −8.1    | —               |
| steals leader / players ≥ 2.0 spg                | 2.48 / 2                 | 2.27 / 2       | ~2.1-2.3 / 1-3  |
| blocks leader / 2nd                              | 2.90 / 1.90              | 3.14 / 1.86    | ~3-3.9 / ~2.5-3 |
| help blocks share                                | 62%                      | 62%            | —               |
| player DRtg (min-weighted) vs pts per 100        | 115.4 vs 114.8           | 113.8 vs 113.2 | equal           |
| DFG% vs expected SD / binomial noise             | 4.61 / 2.12              | 4.60 / 2.14    | —               |

- Perimeter defense works as the defense audit left it. **Rim protection is height:** a tall defender allows 7.5 points less vs xFG
  than a short one, while the `idef` rating's quintile spread is ±2 and flips sign between seasons. And every quintile allows more than
  xFG at the rim (−1 to −8): the rim xFG is about 3-4 points below the league's rim FG% (68.8%), so the Tracking Defense "vs xFG"
  numbers are biased in every player's disfavor. Blocks follow height (r .73-.74), fouls too (r .70).
- **Fix:** the rim protector's effect (`rimProtectorOf`, `index.ts:4981`, and its make term at `index.ts:7248-7251`: interior composite − 0.553 × 1.5) reads `idef` and `diq` with a
  larger weight than size; re-center `rimXfg` on the league rim FG% (or subtract the league's mean `rimVsX` when shown). Also the 2nd
  blocks leader ~1.9 is below the NBA's ~2.5-3 (block cap, C3). **Effort:** M. **Risk:** medium (re-center rim FG%; DPOY mix).
- Tracking sums: FGA = play-type sum = sub-zone sum (0 differences), 4.4% of FGA without a contest level (labeled), no NaN, team rows
  = player sums. `defenseTracking`'s "noBox" counter flags 168-179 rows a season with `tid -7`: these are pre-draft college rows, not
  missing box scores; the script should skip them (test code only).

## F. Coaching

- **Coach impact:** elite − poor head coach on the same roster **6.79 wins per 82 (SE 1.02)**, 60 rosters × 1,800 games each way
  (coaching audit after: 7.31, SE 0.75). In range. Team net rating SD with systems off / on 5.06 / 5.95 (was 4.84 / 5.38; see B1).
- **Playoff rotations:** starters 32.6 mpg (coaching after: 33.2-33.5, NBA ~34-35), ranks 9-10 6.7 / 3.0 (NBA ~3 / 1).
- **Late game:** trailing-team fouls 1.22 per close game, 2.07 late timeouts per close game (both NBA-like); 6.7 timeouts a game.
- **Heavy minutes:** 45+ minute games 56 a season (target 40-60: done); max minutes in a game 50-57 (multi-OT).
- **Back-to-backs:** 14.2 per team; 42.8% win (B3).
- `gameNoise` runs its games without coaching systems (the "-coachSystems/Decisions" config gives identical numbers), so its noise
  number does not include coaching; `coachImpact` covers that.

## G. Robustness and determinism

- **Invariants:** 3 seasons × 1,231 stored games (`shotDietAudit`): 0 violations (player sums = team totals for 14 stats, points
  identity, quarter sums, team minutes, no negatives, made ≤ attempted, zone counts = FGA, assisted + unassisted = FG, C&S + pull-up =
  3PA); OT 2.7-4.1%, 4-7 multi-OT games a season. `simBounds`, `lineupInvariants`, `outcomeInvariance`: 33 tests pass.
- **Edge cases** (`simEdgeAudit`, 17 × 8 games): no violations except the known ones: threes off without Game Sim Fixes breaks the
  points identity (stock; with Game Sim Fixes it is fixed and tested in `simBounds`), Elam games log 252-291 team minutes (untimed final
  period, documented). Rosters of 5, 6 with foul-out at 2, 4 healthy, foul-out at 1 and 0, short clocks and quarters, 3-on-3, no OT,
  1-minute OT, All-Star: clean.
- **Determinism:** every edge case identical on rerun; `simBenchmark` hashes identical across two runs of HEAD (and of `75a3681`); the
  seed 3 `simAudit` rerun reproduced its first two seasons exactly.
- **Two-way players in games** (R2) are a design question rather than a bug, but they change rotations for every AI team.

## H. Performance

### H1. Performance

`simBenchmark` (`SIM_BENCH=on`, seed 1), HEAD and `75a3681` interleaved, each twice, on the same shared machine (load 5.5-8, so the
absolute times are ~1.5× the quiet-machine ~30 s the earlier audits quote; compare the columns, not with those):

| phase (CPU ms)                         | `75a3681` run 1 / 2 | HEAD run 1 / 2  | change   |
| -------------------------------------- | ------------------- | --------------- | -------- |
| create league                          | 18,088 / 16,878     | 24,164 / 24,025 | +38%     |
| regular season (day 1 + week 1 + rest) | 43,381 / 43,585     | 49,088 / 51,860 | **+16%** |
| playoffs                               | 4,035 / 3,957       | 4,084 / 3,790   | 0%       |
| free agency days                       | 9,076 / 8,055       | 9,595 / 10,063  | +15%     |

- The playoffs (pure game sim, no daily transactions) did not slow down, so the regular-season increase is probably outside the
  possession loop: daily AI free agency (offers, two-way and minimum upgrades), trade AI, hot-seat checks, plus per-game work in
  `loadTeams` (play-by-play career/return context) and `writePlayerStats`. League creation: 30 pot simulations instead of 20 and the
  top-tail calibration (progression audit, accepted there at +44%).
- **Fix:** profile one regular season with `SIM_BENCH_PROF` and the playoffs as the sim-only control; cache the day's free agency
  candidate list; skip the play-by-play context in `loadTeams` when no box score text is kept. **Effort:** M. **Risk:** low.

## Reproduce

```
S=<scratch dir>
# league seasons (one JSON line per season)
for seed in 2 3 4; do SIM_AUDIT=1 SIM_AUDIT_SEEDS=$seed SIM_AUDIT_SEASONS=3 SIM_AUDIT_OUT=$S/audit_s$seed.jsonl \
  npx vitest run --project basketball --maxWorkers=1 src/worker/core/GameSim.basketball/simAudit.script.test.ts; done
# bisect: git archive <commit> | tar -x -C $S/<commit>, symlink node_modules, copy build/files/league-schema.json, run the same command there
SDA=1 SDA_SEED=2 SDA_SEASONS=3 SDA_OUT=$S/sda.jsonl npx vitest run --project basketball --maxWorkers=1 src/worker/core/GameSim.basketball/shotDietAudit.script.test.ts
DT=1 DT_SEED=1 DT_SEASONS=2 DT_OUT=$S/dt.jsonl npx vitest run --project basketball --maxWorkers=1 src/worker/core/GameSim.basketball/defenseTracking.script.test.ts
SIM_EDGE=1 SIM_EDGE_OUT=$S/edge.jsonl npx vitest run --project basketball --maxWorkers=1 src/worker/core/GameSim.basketball/simEdgeAudit.script.test.ts
RUN_NOISE=1 NOISE_PAIRS=15 NOISE_REPS=30 NOISE_CONFIGS='[{"name":"defaults","set":{}},{"name":"-smartEndgame","set":{"smartEndgame":false}}]' \
  npx vitest run --project basketball --maxWorkers=1 --silent=false src/test/parity/gameNoise.script.test.ts
COACH_IMPACT=1 COACH_IMPACT_LEAGUES=2 COACH_IMPACT_GAMES=30 npx vitest run --project basketball --maxWorkers=1 --silent=false \
  -t "elite vs poor" src/worker/core/GameSim.basketball/coachImpact.script.test.ts
ISO_MEASURE=1 ISO_MEASURE_GAMES=60 ISO_MEASURE_OUT=$S/iso.txt npx vitest run --project basketball src/common/pbpFlavor/isoMeasure.script.test.ts
SIM_BENCH=on SIM_BENCH_SEED=1 SIM_BENCH_OUT=$S/bench.jsonl npx vitest run --project basketball --maxWorkers=1 src/worker/core/game/simBenchmark.test.ts
```

Note: with three `simAudit` processes plus a shotDiet run on a 15 GB machine that another agent also used, one process was killed
(SIGKILL); it was rerun alone. Keep at most three league-season harnesses running at once.

## Applied (2026-12)

Every recommendation was applied and calibrated jointly; several are partial (below). Code and constants: `docs/native-features.md`
"Sim audit 3 changes (2026-12)". Each change sits behind the toggle that already held its constant; `outcomeInvariance.test.ts` passes
with its fixtures unchanged (no fixture update was needed). The previous audits' Applied tables were not trusted: every number here
was re-measured with the harnesses named, and every constant below was checked in the code with grep after the last commit.

**How it was measured.** Before = current master `41b4dd8` (re-measured, not this audit's `184bbe4` numbers, which differ a little:
for example 20-rebound games 94 here vs 130 above, because of the roster and awards merges since); after = this branch's last commit.
`simAudit` seeds 2, 3, 4 × 3 seasons (per-seed salt), seasons 2-3 (6 league-seasons, ~7,400 games each side), one job at a time,
one JSON line per season to a file. `shotDietAudit` seed 2 × 3 seasons, `defenseTracking` seed 1 × 2 seasons, `gameNoise` 15 pairs ×
30, `isoMeasure` 60 games, each on both trees. Sampling error of a 6-season mean: about ±0.4 ORtg, ±0.5 points of 20+ share, ±0.7
points of OT%; the season-count stats (40-point games, triple-doubles, 5-steal games) move ±15-25% between seeds.

| #   | Item                     | Status      | What was done                                                                                                                                                                                                                                             |
| --- | ------------------------ | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C2  | Two-way players, minutes | **Partial** | Two-way players inactive while 10+ healthy standard players (`filterTwoWayForGame`); minutes plan top five +1.5 to +2, bench −8.5, unplanned factor 0.2 → 0.08. 34+ mpg reached; starters (30.7), bench minutes, players used and 36+ mpg moved but short |
| A1  | Efficiency               | Done        | 2026 preset 3P 1.055 → 1.05, 2P 1.015 → 1.0 (others scaled); `cornerMake` 0.04 → 0.025; `make2` −0.042 → −0.04 after the play-type deltas. Most of the 3P% drop came from the corner bonus and the stars' attention, not the preset                       |
| C1  | Star box scores          | **Partial** | `STAR.gapK` 0.05 → 0.14; attention knee 0.36 / 0.6 → 0.30 / 0.45; the lead creator keeps half of his assist credit (`leadPasserKeep` 0.5). PER, BPM, 15-assist games in range; 40-point games and triple-doubles still high, 30-ppg scorers now too few   |
| B1  | Blowouts / parity        | Done        | `SIM_FIX_STRENGTH_GAP.k` 0.0015 → 0.0016 (0.0019 as proposed, together with the star changes, gave win% SD .137)                                                                                                                                          |
| B2  | Overtime                 | **Partial** | `up3Prob/Mgmt` 0.5 / 0.35 → 0.15 / 0.15, down-3 forced-three window 10 → 24 s, late iso down 3 to a three-point shooter. 3.5% → 4.1% (target ~6%)                                                                                                         |
| D1  | Play types               | Done        | rim assisted (cut, lob, roll) +0.07 → +0.13, post +0.06 → +0.16, putback −0.10 → −0.22                                                                                                                                                                    |
| D2  | Shot diets               | **Partial** | `threeExcessSpot` 0.5, `midPowLow` 3, `dunkAssistedBig` 0.35, `astThree` 1.7 / `astMid` 0.55. Centers' dunks and long-two assists reached; the max 3PA rate (~.71) and short-mid assists did not move                                                     |
| E1  | Rim protection           | **Partial** | Protector picked and his rim make effect read from `simRimProt` (0.8 × idef-led composite); rim `xfgBase` +0.04. On-off DRtg now reads idef over height; the tracking rim FG% by idef quintile is still inverted (see below)                              |
| H1  | Sim CPU                  | **Partial** | Profiled (see below). Two same-results fixes (matchup log merged in place, Iron Man factor once per game; `simBenchmark` hashes identical): ~1%. The +16% regression is not removed                                                                       |
| C3  | Box-score shapes         | **Partial** | Technicals ×2, mandatory timeouts (7:00, 3:00, and 9:00 in the 1st/3rd), rebound soft cap 1.4 / 0.5, block cap 3 → 4, preset `turnoverFactor` 0.93 / `foulRateFactor` 1.07. Techs, timeouts, PF, TOV%, 20-rebound games reached; 5-steal games did not    |
| —   | Offense audit "Applied"  | Done        | `docs/audit-sim-offense.md` after column re-measured at `a12214c` (ORtg 116.5, not 113.3; 40-point games 246, not 179)                                                                                                                                    |
| —   | `defenseTracking` script | Done        | College rows (`tid` −7, `PLAYER.DOES_NOT_EXIST`) no longer counted as missing box scores: `noBox` 172-176 → 0 a season                                                                                                                                    |

**Measured before / after** (`simAudit`, seeds 2-4, seasons 2-3; bold = in the target range after):

| stat                                      | before                   | after                    | target                        |
| ----------------------------------------- | ------------------------ | ------------------------ | ----------------------------- |
| ORtg / pts / pace                         | 116.5 / 115.7 / 98.9     | **115.0** / 114.6 / 99.2 | 114.5-115.5 / ~114            |
| TS% / 2P% / 3P%                           | 59.0 / 55.5 / 37.4       | 58.4 / **55.4 / 36.6**   | 57.5-58 / 54-55 / ~36.3       |
| corner 3P% / above the break / C&S 3P%    | 41.7 / 36.0 / 39.1       | 40.3 / 35.3 / 38.3       | ~39 / ~35-35.5 / ~37.5-38     |
| FTA per FGA / PF / TOV%                   | .264 / 20.1 / 12.1       | .256 / **19.5 / 12.5**   | .24-.25 / 18.5-19.5 / 12.5-13 |
| 3PA rate / AST per FGM                    | 41.3 / 65.8              | **41.5** / 65.6          | 40-42 / 62-65                 |
| players at 36+ / 34+ mpg                  | 2.5 / 18.5               | 5.8 / **32.7**           | 8-12 / 30-40                  |
| starters' mpg / bench min / players used  | 29.8 / 90.9 / 11.8       | 30.7 / 86.7 / 11.0       | 31-32 / 80-85 / 10-10.5       |
| minutes by rank 1-5                       | 37.2 34.3 31.4 28.4 25.2 | 38.0 35.4 32.7 29.6 25.9 | ~36 34 32 30 27               |
| 45+ minute games a season                 | 60                       | 94                       | 40-60 (**regressed**)         |
| 40 / 50-point games a season              | 229 / 19.3               | 175 / 16.7               | 110-140 / 10-15               |
| PER leader / players at PER 30+           | 34.7 / 4.2               | **31.4 / 1.5**           | ~31-32 / 1-3                  |
| BPM leader / players at BPM 8+            | 15.9 / 20.5              | **12.2 / 9.0**           | ~12-13.5 / 6-10               |
| players at 30+ ppg                        | 1.7                      | 0.3                      | 3-7 (**worse**)               |
| triple-doubles / 15-assist games          | 190 / 101                | 164 / 66                 | 120-150 / 35-60               |
| 20-rebound / 5-steal / 5-block games      | 94 / 103 / 69            | **75** / 135 / 88        | 50-80 / 50-70 / 100-150       |
| technicals / timeouts a game              | 0.42 / 6.8               | **0.83 / 11.4**          | 0.8-1.0 / 11-12               |
| mean margin / 20+ / 30+                   | 13.2 / 22.6% / 8.1%      | **12.4 / 19.9% / 5.6%**  | 12-12.5 / 18-20% / 5-6%       |
| win% SD / MOV SD                          | .165 / 6.4               | **.148** / 5.4           | .15-.17 / 6-7                 |
| playoff sweeps / 7-game series            | 41% / 13%                | 33% / **19%**            | 25-30% / 15-25%               |
| overtime games / 2+ OT                    | 3.5% / 0.34%             | 4.1% / 0.49%             | ~6% / ~0.8%                   |
| home win% / foul-outs a season            | 55.2 / 101               | **54.9 / 102**           | 54-55 / 80-120                |
| playoff starters' mpg / injuries per team | 32.6 / 31.6              | 32.3 / 31.6              | ~34-35 / unchanged            |

Play types (share / PPP): putback 4.8% / 1.243 → 4.8% / **1.093** (1.05-1.12); post-up 3.7% / 0.876 → 3.8% / **0.967** (0.95-1.0); cut
7.7% / 1.185 → 7.9% / 1.230 (1.25-1.32, close); roll man 1.157 → 1.171; spot-up share 26.5% → 26.8% (20-23%: unchanged, the
classifier item was not done). Assisted share of makes rim / short mid / long two / three: 66.1 / 68.4 / 59.6 / 69.8 → 70.2 / 68.0 /
**44.0** / 73.3 (NBA ~60-65 / 45-50 / 40-45 / 80-85): the long twos moved, the short mid-range (floaters and bigs' short shots, which
are mostly drawn as rim-type creation) did not, and the rim share went up with the lob/roll make bonus.

**Shot diets** (`shotDietAudit`, seed 2 × 3 seasons, 280-285 players with 300+ FGA): invariants 0 violations, diet / zones / C&S /
assisted sums all 0 off. 3PA/FGA p95 .62 → .64, best .66-.75 → .69-.71 (target .75-.85: **not reached**; the spot-up knee for the five's
lowest-usage player rarely binds because the specialists are not the lowest-usage player when a non-shooting big is on the floor).
Mid-range p5 .108 → .091; the five most rim-heavy bigs' mid-range share .11-.26 → .05-.22 (target 2-8%: partial). Centers' dunks
16.7% → **23.0%** of FGA (rim-runners 25-40%), centers' assisted FGM 76.5% → 77.7% (80-90%: partial), assisted threes C 84.6 → 88.7%.

**Defense** (`defenseTracking`, seed 1 × 2 seasons, before / after): `noBox` 172 / 176 → 0 / 0 (script fix). `pdef` quintile DFG% vs
expected +2.1 / −2.5 and +2.1 / −3.2 → +3.0 / −3.1 and +3.4 / −3.1 (spread 4.6-5.3 → 6.1-6.5). Rim xFG − FG by height quintile
(top / bottom) −3.7 / −9.1 and −1.6 / −10.3 → +0.8 / −6.3 and +2.2 / −3.9: the xFG re-centering took ~4 points of bias out. r(idef,
on-off DRtg) −.30 / −.24 → −.32 / −.38 while r(height, on-off DRtg) −.19 / −.25 → −.11 / −.17: a player's measured defensive impact
now follows idef more than height. **But** the tracking rim FG% allowed by idef quintile (league − FG, + = better) is still inverted and
more so: +0.6 / −0.3 and +0.6 / +0.8 → −0.8 / +2.9 and −0.4 / +4.4. The best idef players now protect the rim on more help plays (a
driver who beat his man), so the quintile measure is dominated by which shots each player is credited with; not resolved.
Steals leader 1.9-2.2 → 2.2-2.6, blocks leader 2.35-2.6 → 2.7-2.8, 2nd 2.0-2.1 → 2.0-2.3.

**Game noise** (`gameNoise`, defaults, 15 pairs × 30, neutral): margin noise SD 12.32 → 12.27, team points 10.88 → 11.19: unchanged.
**Isolation** (`isoMeasure`, 60 games): 6.2% → 5.9% of shots; by creator level 1.7 / 4.3 / 7.2 / 7.4 / 15.2% → 1.2 / 4.3 / 8.9 / 11.9 /
13.7%: the gradient holds. Made-FG text lines reading as isolation 6.1% → 7.9%.

**Performance** (`simBenchmark`, `SIM_BENCH=on`, seed 1, regular season CPU = day 1 + week 1 + rest; the machine's load changed between
runs, so compare runs next to each other): `75a3681` 36.4 s; master 42.0 / 45.0 / 51.4 s; this branch 41.5 / 46.0 / 48.0 s. CPU profiles of
one regular season (`SIM_BENCH_PROF_FROM=toRegularSeason`, `SIM_BENCH_PROF_TO=restOfRegularSeason`) at master vs `75a3681`: +6.6 s, of
which the possession loop +1.9 s (`getPossessionOutcomeRealistic`, `doShot`, the substitution and injury checks: new per-shot features),
daily AI free-agent offers +1.0 s (`makeOffers` → `sortFreeAgentsForTeam`, the trait factor of every free agent for every team every
day; new with Realistic Free Agency), the per-game matchup log merge 0.5 s, `writePlayerStats` +0.7 s, garbage collection +0.8 s and
`structuredClone` +0.4 s (bigger stored rows). Fixed here with identical results (`simBenchmark` hashes equal before and after):
`mergeMatchupLogInto` (in place) and the Iron Man factor cached with the injury base rate, ~1% of the regular season. The free-agent
pass (cache the trait-adjusted ranking per team context and day) and the per-shot tracking are the remaining candidates; not done.

**Regressions to know about:** 45+ minute games 60 → 94 a season (the higher minutes plan; a lower in-game cap, `MINUTES_CAP` 41 / 39,
brought it to 83 but cut the 36+ mpg players to 4.0, so it was not kept); 30-ppg scorers 1.7 → 0.3 a season and 5-steal games 103 →
135 (the steal cap was tried at 1.25 and 1.1 with no measurable effect and left at 1.4). `gameNoise`'s margin SD (~12.3) is above the
earlier audits' 11.6 on both trees (different pair draw on current master), so it is not a change of this branch.

**Tests:** `npx tsc --build` clean. GameSim.basketball folder, `freeAgents`, `game`, awards (`awards`, `awardVote`, award views): pass.
Updated for the new rates (each says why): `technicalFouls.test.ts` (0.5-1.2 technicals a game; the ejection text check accepts every
ejection wording, one of which, "gone for the night", it missed), `endgame.test.ts` (up-3 foul rates), `spacingCreation.test.ts` (FG%
tolerance 0.02 → 0.03: assist mass moved from mid-range to threes), `shotShare.test.ts` (one unassisted kick-out allowed in a 4-kick
sample), `userRotation.test.ts` (the 10th man's "+" is +4, he is planned for 2.5), `gameFlow.test.ts` (the top two plans can both be at
the cap), `coachExecAwardsViews.test.ts` (the stored Coach of the Year may be within 0.01 of the top of the race re-read after the
playoffs: a 0.001 near tie flipped with the new sim outcomes; it re-reads end-of-season rosters and injuries). Built app (Playwright): a new random league plays the first week; box scores show the timeouts (8 in a sampled game) and
technicals, no page errors.

## Applied, second pass (2026-12)

Every item the first pass left partial was worked again and the whole set calibrated jointly. Code and constants: `docs/native-features.md`
"Sim audit 3, second pass (2026-12)". Sim changes sit behind the toggles that already held each constant (Game Sim Fixes, Realistic
Rotations, Star & Clutch Calibration, Shot Share Model, End-of-Game Intelligence, Shot Zones, Realistic Play Types, Spacing & Shot
Creation; the tracking fixes only change Advanced Tracking Stats' numbers); `outcomeInvariance.test.ts` passes with its fixtures unchanged.
Every constant below was checked in the code with grep after the last commit.

**How it was measured.** Before = this pass's starting commit `63e0fc0` (the first pass's final state; seed 2 run in place, seeds 3-4
from a `git worktree` of it; it matches the first pass's "after" column within noise). After = the final commit. `simAudit` seeds 2, 3, 4
× 3 seasons, per-seed salt, seasons 2-3 (6 league-seasons, ~7,400 games a side). Nine calibration rounds, one job at a time, one JSON
line per season to a file. `shotDietAudit` seed 2 × 3 seasons, `defenseTracking` seed 1 × 2 seasons, `gameNoise` 15 pairs × 30,
`isoMeasure` 60 games, `simBenchmark` seed 1, each on both trees.

| item                    | status                       | what was done                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ----------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Minutes                 | Done, except players used    | Plan 42 / 41 / 39 / 36.5 / 33 / 18 / 13.5 / 9.5 / 6 / 1.5; regulation cap `MINUTES_CAP.star/other` 42 / 40 → 43 / 41, and a close game late or the closers no longer lift it (it was uncapped): `closeStar/closeOther` 43 / 41.5; new overtime cap `otCap` 44 (× `otFactor` 0.05); `UNPLANNED_FACTOR` 0.08 → 0.03; garbage time `bench` 1.6 → 0.7, `rotation` 0.35 → 0.6. 45+ minute games were almost all overtime ones (about 3 a season in regulation), hence the overtime cap |
| Star volume             | **Partial** (30-ppg scorers) | `STAR.gapK` 0.14 → 0.09; new hot night: above `hotFrom` 28 points in the game each shot −`hotMake` 0.1 and his Shot Share draw weight × (1 − `hotUsage` 0.5), both ramped over `hotSpan` 12; `SHOT_SHARE.attnShare` 0.30 → 0.34; `STAR.threeCal/midCal` −0.0555 / −0.045 → −0.063 / −0.05 (re-centered)                                                                                                                                                                           |
| Triple-doubles          | Done                         | In-game fades (Game Sim Fixes): an assist goes to a passer with more than `astGameFrom` 8 assists only `astGameDecay` 0.85^excess as often (else a teammate by the flatter draw); his assist and rebound credit × `tdGameDecay` 0.85 per unit of min(rebounds, assists) above `tdGameFrom` 5; rebound credit × `rebGameDecay` 0.92 per rebound above `rebGameFrom` 13                                                                                                             |
| Overtime                | **Partial**                  | `ENDGAME.tieMake` −0.25 (a non-putback shot in the last `tieSeconds` 30 of the final period or overtime with the game tied), `leadMake` −0.1 (up 1 to `leadMargin` 3); `SIM_FIX_SHOT_CHOICE.trailBy2Three/Rim` 0.6 / 1.5 → 0.4 / 2. 4.1% → 5.1% (target ~6)                                                                                                                                                                                                                       |
| Shot diets              | Done, except cut PPP         | Spot-up knee `threeExcessSpot` 0.5 → 0.8, for the two lowest-usage players on the floor (was the lowest); `midPowLow` 3 → 4.5; Shot Zones split by the assist (`shortAssisted/shortSelf` ∓0.06); `cutMake` 0.06 → 0.13, `rimRef` 0.08 → 0.09. Tracking fix: the "short" assisted bucket was post-ups only; it is now post-ups plus the short mid-range sub-zone                                                                                                                   |
| Rim protection tracking | Done                         | Only the sim's rim protector is credited (a rim shot it played without one, transition or unguarded, is nobody's: it used to go to the best shot blocker), and his expected FG% is the shot's own make probability without his term, among attempts (a fouled miss is not an attempt)                                                                                                                                                                                             |
| FTA, steals, TS, corner | Done                         | 2026 preset `foulRateFactor` 1.07 → 1.03 (every season × 1.03 / 1.07); steal credit × `stlGameDecay` 0.6 per steal above `stlGameFrom` 2 in the game (the season-style soft cap applies, but nothing capped a hot night); `PLAY_TYPES.make2` −0.04 → −0.053; `SZ.cornerMake` 0.025 → 0.015                                                                                                                                                                                        |
| Parity                  | Re-fit                       | `SIM_FIX_STRENGTH_GAP.k` 0.0016 → 0.0021 (less attention on the stars widened the team spread)                                                                                                                                                                                                                                                                                                                                                                                    |
| Sim CPU                 | **Partial**                  | The AI trait-value cache behind the daily free-agent offers is kept across regular-season days (it was rebuilt every day); its stamp checks every value of the ratings row. `simBenchmark` hashes identical with and without it                                                                                                                                                                                                                                                   |

**Measured before / after** (`simAudit`, seeds 2-4, seasons 2-3; bold = in the target range after):

| stat                                     | before                        | after                              | target                                  |
| ---------------------------------------- | ----------------------------- | ---------------------------------- | --------------------------------------- |
| ORtg / TS% / 2P% / 3P%                   | 115.0 / 58.4 / 55.4 / 36.6    | **115.0** / 58.3 / **55.5** / 36.5 | 114.5-115.5 / 57.5-58 / 54-55.5 / ~36.3 |
| corner 3P% / above the break             | 40.3 / 35.3                   | **39.3 / 35.5**                    | ~39 / ~35-35.5                          |
| FTA per FGA / PF / TOV%                  | .256 / 19.5 / 12.5            | **.243 / 18.9** / 12.4             | .24-.25 / 18.5-19.5 / 12.5-13           |
| 3PA rate / AST per FGM                   | 41.5 / 65.6                   | 42.2 / 66.1                        | 40-42 / 62-65                           |
| players at 36+ / 34+ mpg                 | 5.8 / 32.7                    | **9.7** / 41.5                     | 8-12 / 30-40                            |
| starters' mpg / bench min / players used | 30.7 / 86.7 / 11.05           | **31.4 / 83.0** / 10.86            | 31-32 / 80-85 / 10-10.5                 |
| minutes by rank 1-5                      | 38.0 35.4 32.7 29.6 25.9      | 38.5 36.2 33.6 30.6 26.4           | ~36 34 32 30 27                         |
| 45+ minute games (in regulation)         | 94 (not measured)             | **52.5** (2.5)                     | 40-60                                   |
| 40 / 50-point games a season             | 175 / 16.7                    | **129** / 2.2                      | 110-140 / 10-15                         |
| players at 30+ ppg / top scorer's ppg    | 0.3 / 28.4                    | 0.5 / 29.8                         | 3-7                                     |
| triple-doubles / 15-assist games         | 164 / 66                      | **133 / 36**                       | 120-150 / 35-60                         |
| PER leader / players at PER 30+          | 31.4 / 1.5                    | **31.0** / 0.5                     | ~31-32 / 1-3                            |
| BPM leader / players at BPM 8+           | 12.2 / 9.0                    | **12.5** / 10.7                    | 12-13.5 / 6-10                          |
| 20-rebound / 5-steal / 5-block games     | 75 / 135 / 88                 | **54 / 64** / 94                   | 50-80 / 50-70 / 100-150                 |
| technicals / timeouts a game             | 0.83 / 11.4                   | **0.81 / 11.5**                    | 0.8-1.0 / 11-12                         |
| mean margin / 20+ / 30+                  | 12.4 / 19.9% / 5.6%           | **12.4 / 20.1%** / 6.5%            | 12-12.5 / 18-20% / 5-6%                 |
| win% SD / MOV SD                         | .148 / 5.4                    | .148 / 5.5                         | .15-.17 / 6-7                           |
| playoff sweeps / 7-game series           | 33% / 19%                     | 34% / 13%                          | 25-30% / 15-25%                         |
| overtime games / 2+ OT                   | 4.1% / 0.49%                  | 5.1% / **0.87%**                   | ~6% / ~0.8%                             |
| home win% / foul-outs a season           | 54.9 / 102                    | **55.1 / 103**                     | 54-55 / 80-120                          |
| assisted share: rim / short / long / 3   | 70.2 / 68.0\* / 44.0\* / 73.3 | 70.8 / **45.9** / 48.9 / 72.9      | 60-65 / 45-55 / 40-45 / 80-85           |
| play types PPP: cut / putback / post     | 1.230 / 1.093 / 0.967         | 1.235 / **1.081 / 0.959**          | 1.25-1.32 / 1.05-1.12 / 0.95-1.0        |

\* Before the tracking fix "short" was post-ups only and "long" every mid-range shot; after, short = post-ups plus the short mid-range
sub-zone, long = long twos.

**Shot diets** (`shotDietAudit`, seed 2 × 3 seasons, ~270 players with 300+ FGA a season): diet / zones / C&S / assisted sums 0 off.
Best 3PA/FGA .71 / .69 / .71 → .72 / .71 / .81 (p95 .63-.65 → .63-.66). The five most rim-heavy bigs' mid-range share .05-.22 → .02-.16
(12 of 15 at .09 or less); mid-range p5 .09 → .06. Centers' dunks 22-24% of FGA (unchanged). One invariant flag in ~3,700 games: a
player with 7 fouls (`pf>limit`); the sim lets a fouled-out player back when his team has fewer than five eligible, which is the likely
cause; not investigated further.

**Rim protection** (`defenseTracking`, seed 1 × 2 seasons): by idef quintile (top / bottom), rim FG% vs expected (+ = better) −3.9 / +0.9
and −3.2 / +2.8 → **+0.7 / −1.9 and +0.9 / −2.5**; raw (league − FG) −0.8 / +2.9 and −0.4 / +4.4 → +1.4 / −3.9 and +1.8 / −2.5;
r(idef, rim vs expected) −.21 / −.27 → +.40 / +.44. By height the spread is now small (−0.1 / −1.8 and −0.2 / −1.5). `pdef` quintile
DFG% vs expected about unchanged (+2.5 / −3.0, +3.1 / −3.6). Steals leader 2.2 → 2.3, blocks leader 2.7 → 2.7.

**Game noise** (`gameNoise`, defaults): margin noise SD 12.27 → 11.33, team points 11.19 → 10.58. **Isolation** (`isoMeasure`, 60
games): 5.9% → 6.0% of shots; by creator level 1.2 / 4.3 / 8.9 / 11.9 / 13.7% → 1.6 / 3.9 / 7.7 / 10.8 / 14.4%: the gradient holds.

**Performance** (`simBenchmark`, `SIM_BENCH=on`, seed 1, regular-season CPU = day 1 + week 1 + rest, base and new interleaved twice on an
idle machine): 47.1 / 48.1 s → 45.8 / 45.8 s (about −4%, sim changes included). The free-agent cache alone, on the same sim code:
44.6 → 43.6 s with identical hashes (−1699603673 / 1459182118 / −756352581). A CPU profile of one regular season is flat: the largest
self times are the test database's `structuredClone` on writes (2.0 s, fake-indexeddb only), garbage collection 1.5 s, `simPossession`
1.3 s and `getShotInfo` 1.3 s, nothing else above 0.9 s. The +16% since `75a3681` is not removed: it is spread over the per-shot features.

**Not reached, and why.** 30-ppg scorers (0.5 a season vs 3-7): the stars' scoring averages stay compressed (top ten 29.8 … 26.5); each
lever that raised them (`STAR.make` 0.55-0.62, `attnShare` 0.38) also pushed BPM 8+ to 12-13 and triple-doubles and 40-point nights back
above range, so they were not kept. Overtime 5.1% (~6%): the tied-shot and up-1-3 terms and the down-2 choice moved it a few tenths
each; more would make late-game shooting implausible. Players used 10.86 (10-10.5): the unplanned factor and the garbage-time weights
barely move it. Cut PPP 1.235: the cut sub-zone's +0.07 moved it +0.005. 50-point games 2.2 (10-15) fell with the hot-night term. Also
slightly out: 34+ mpg 41.5, 30+ margins 6.5%, playoff sweeps 34%, 7-game series 13%, TS 58.3, long-two assisted 48.9%.

**Tests:** `npx tsc --build` clean. GameSim.basketball folder (with `outcomeInvariance`), `freeAgents`, `game`, awards (`awards`,
`awardVote`, award views, `coachExecAwards`): pass. Updated: `advTracking.test.ts` (each rim attempt has at most one protector:
transition and unguarded rim shots are nobody's), `userRotation.test.ts` (the 10th man's "++" plans ~14.8 minutes with the smaller bench).
