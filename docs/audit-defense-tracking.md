# Audit: player defense and stat tracking

Scope: how individual defense works in the basketball sim (matchups, contests, help, steals, blocks, fouls, schemes) and whether the
defensive ratings (`pdef`, `idef`, `diq`, height) produce measurable effects; and the correctness of stat tracking (box score vs season
rows vs team rows, tracking arrays, advanced stats, careers, storage). Audit only: no game code was changed.

**Measurement:** `src/worker/core/GameSim.basketball/defenseTracking.script.test.ts` (new, observe-only):

```
DT=1 DT_SEED=1 DT_SEASONS=2 DT_OUT=/tmp/dt.jsonl npx vitest run --project basketball --maxWorkers=1 \
  src/worker/core/GameSim.basketball/defenseTracking.script.test.ts
```

Data: new random leagues with the new-league defaults, seed 1 × 2 seasons and seed 2 × 1 season (3 league-seasons, ~3,950 games including
playoffs). The correlations are over players with 1000+ regular-season minutes (n = 278-283 per season). NBA reference values are from
memory (2022-25 seasons) and are approximate.

## Top 10

| #   | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Severity | Proposal                                                                                                                                                                                                                                                                                                     | Effort | Risk                                                                                                                                                 |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Bug: "shooting fouls go to the shooter's defender" (sim audit rec 3) never runs.** `getShotInfo` sets `this.lastShotDefender = defender` one line _before_ `defender = this.defenderOf(p)` (`index.ts:6527-6528`), so it is always `undefined` and `shootingFouler()` (`index.ts:4309`) always falls back to the fouling-composite draw                                                                                                                                                                                       | High     | Swap the two lines. Re-check foul-outs (doc says 112/season, which came from `foulCareful` alone) and fouls per 36 by position                                                                                                                                                                               | XS     | Medium: adds one `Math.random()` per shooting foul, so every seeded game changes; foul-outs will move and may need `SIM_FIX_FOULS.defender` re-tuned |
| 2   | **Defended FG% credits blocks to the blocker, not the defender.** `shotDone` uses `blocker ?? cur.defender` (`advTracking.ts:710`). A block counts as a defended miss for whoever got it, and the blocker comes from a team-wide `pickPlayer("blocking", d, 10)` draw (`index.ts:7948`). Bigs get ~12% of their defended shots as guaranteed misses. Measured: DFG% vs expected is guards −1.8 to −2.1, wings −0.7 to −0.8, bigs +1.4 to +2.3 points. Height predicts it (r 0.33-0.40) much better than `pdef` does (0.11-0.20) | High     | Always credit the shot to the matchup defender (`cur.defender`). Store blocks on shots he defended and "help blocks" separately (a new `blkHelp` adv field), and show a DFG% that leaves out his own help blocks                                                                                             | S      | Low: presentation and awards only. The DPOY `trkDef` term shifts away from bigs a little, so re-check the DPOY position mix                          |
| 3   | **Individual defensive ratings barely show in the defensive stats.** 30 points of `pdef` (top vs bottom quintile, 63 vs 33) is worth only 1.4-2.1 points of DFG% vs expected, against 2.1 points of binomial noise for a season. Correlations: `pdef`~DFG 0.11-0.20, `pdef`~on/off DRtg −0.08 to −0.12. The cause is the `0.25 × 0.55 × matchupRel` scale (`index.ts:7015-7035`): a defender with a composite 0.15 above his teammates moves a make by ~2%                                                                      | Medium   | Raise `MATCHUP.share` (0.55 → ~0.7), or scale `matchupRel` by ~1.5 with `center*` re-fit so league FG% stays the same. Target: elite vs poor perimeter defender ≈ 4-5 pts DFG% (NBA tracking spreads, approx.)                                                                                               | S      | Medium: shifts the value of defense in ovr and trades. Re-run `simAudit`                                                                             |
| 4   | **Rim protection is a team stat with a name on it.** `rimDfga` goes to the defender with the highest `blocking` composite on the floor, whoever guarded the shot (`advTracking.ts:745-760`). Rim FG% in front of him comes from the team's interior composite. Measured: top vs bottom `idef` quintile rim FG% vs league is +1.2…+2.2 vs −1.1…−2.5, a 3-4.5 point spread (NBA elite vs poor rim protectors approx. 10+ pts, e.g. ~50% vs ~63%)                                                                                  | Medium   | Pick the rim protector by help position (nearest big: the drive's defender if he is a big, else the best-fitting interior defender), and let that player's `idef`/height enter the at-rim make directly (like `matchupRel` but for help). Count "rim contests" separately from "rim attempts while on floor" | M      | Medium: sim change, needs re-centering                                                                                                               |
| 5   | **Steals and blocks are still too concentrated at the top.** Steals leader 2.84-2.97 spg with 4-9 players at 2.0+ (NBA: leader ~2.0-2.3, 2024-25's Dyson Daniels 3.0 was an outlier; usually 1-3 at 2.0+). Blocks leader 2.95-4.67 bpg (NBA ~3-3.9). The blocker draw is `composite^10` over the five (`index.ts:7948`); steal credit has a soft cap, blocks have none                                                                                                                                                          | Medium   | Add a block soft cap like `STEAL_WEIGHT_SOFT_CAP` (or power 10 → ~7). Lower the steal cap a little (or add the ball handler's defender as a 40% "on-ball" share, which also ties steals to matchups, see #7)                                                                                                 | S      | Low: only who gets credited, no extra random numbers                                                                                                 |
| 6   | **Player DRtg reads ~4 points worse than the league.** Median Oliver DRtg among 500+ min players is 118.5-121.4 while league scoring is ~114 pts a game at ~99 possessions (so ~115). ORtg median 116.8-119.5. DWS (`1.08 × lg pts/poss − DRtg/100`) is too small as a result. The formula (`advStats.basketball.ts:614-660`) is stock, so the gap comes from the sim's shape: a high FTA share, blocks counted in FGA, and `stop%` built from box stops                                                                        | Medium   | Measure team-weighted player DRtg vs team DRtg in stock BBGM and here. If the gap is the sim's, re-center: subtract the minutes-weighted team mean of (player DRtg − team DRtg). Or show the tracking-based defensive on/off DRtg next to it                                                                 | S      | Low: presentation and awards (DWS feeds DPOY and All-Defensive)                                                                                      |
| 7   | **Steals, blocks and charges are not tied to the matchup.** A steal goes to a `stealing`-composite draw over the five (`index.ts:6385`), not to the ball handler's defender. Blocks are the team draw above. A charge is drawn by the matchup defender (`index.ts:8728`) but **recorded nowhere** (only play-by-play)                                                                                                                                                                                                           | Low      | Mix in the matchup: steal credit 40% the ball handler's defender, 60% the composite draw. Record charges drawn (a new adv field) and show them                                                                                                                                                               | S      | Low                                                                                                                                                  |
| 8   | **Season tracking leaderboards change after the season.** "Keep career tracking" folds a retired player's rows into `advCareer` and deletes the per-season `adv` (`advStatsStorage.ts:38-56`). Past seasons' Player Stats tracking tabs and season-scoped GOAT formulas then quietly lose every retired player (a 2025 DFG% leaderboard viewed in 2032 is missing its retirees)                                                                                                                                                 | Medium   | Keep a small per-season "headline" record when folding: about 12 ints per season (dfga, dfgm, rimDfga/m, con, onOff poss and points, clutch pts and sec), ~50 bytes a season. Or snapshot the season's tracking leaders at season end (as awards are)                                                        | M      | Low                                                                                                                                                  |
| 9   | **`rimDeter` is biased for old leagues' careers.** `sumAdv` always returns a full-length array (`advStats.ts:320`), so `rimDeter`'s `adv.length > ADV.oppRimExp` check (`advStats.ts:657`) is always true for summed careers. Rows from before `oppRimExp` existed add `oppRimOn` but no expectation, which makes the player look like he invites rim attempts                                                                                                                                                                  | Low      | Track "rows with oppRimExp" (count or possessions) and only compare those, or fall back to on−off for the old part                                                                                                                                                                                           | S      | Low                                                                                                                                                  |
| 10  | **4.2% of FGA have no contest level** (sum of `ctFga` = 95.8% of FGA; 425 of ~850 rows per season don't add up). The Contest table on the player page shows shares of a subset without saying so                                                                                                                                                                                                                                                                                                                                | Low      | Give putbacks/tip-ins (the likely gap) a level, or add an "untagged" column and label the denominators                                                                                                                                                                                                       | XS     | Low                                                                                                                                                  |

## What was verified to be correct

- **Box score vs season rows:** for every (player, team, regular season/playoffs) row, the sum of the stored box scores matches the
  stats row exactly for min, fg, fga, tp, tpa, ft, fta, orb, drb, ast, tov, stl, blk, ba, pf, pts, pm, gs and gp (seed 1 and seed 2,
  1,317 games a season, all box scores kept). One exception came from the check's assumption, not a bug: a player who left a team and came
  back the same season has **two rows with the same tid** (pid 141 in seed 2: 14 + 19 gp = 33 in box scores). Any view that keys rows by
  (season, tid) has to sum them (see Robustness).
- **Team rows vs player sums:** no mismatches on any counting stat once players are de-duplicated. (A first pass read retired players
  from both the cache and the DB and double-counted 36 of them. The script now de-duplicates.)
- **Tracking sums:** the play-type FGA sum and the shot-zone FGA sum equal the box FGA for every row (0 mismatches). Defended attempts sum to
  99.97% of FGA (59 of 215,839 shots had no defender: more offensive than defensive players, or no matchup in some edge path). Only
  contest levels have the gap in #10.
- **NaN/Infinity:** no stored numeric field on any stats row is NaN or Infinity. The derived tracking stats (`pct`, `per100`, `sub` in
  `common/advStats.ts:548-553`) return `undefined` on a zero denominator. 15 rows a season have gp = 0 and min = 0 (signed and never
  played). They are stored but give no NaN.
- **ADV layout:** every row's `adv` has length `ADV_LEN`.
- **Fouls:** 20.8 personal fouls a team game (NBA ~19-20, approx.). Perimeter defenders foul less (`pdef`~pf/36 r −0.39 to −0.42), bigs
  more (height r 0.60). Both look right.

## Player defense: how it works now

- **Team defense on a shot:** `probMake −= 0.25 × (teamDefense + matchupDelta)` (`index.ts:7029-7035`). `teamDefense` is the shot-type
  team composite (`shotDefenseExpanded`: interior for rim and post, perimeter for jumpers, mixed with overall defense).
- **Individual defense:** `matchupDelta = 0.55 × (defender's composite for this shot type − the five's mean) − center` (`matchupRel`,
  `index.ts:4791`). Fatigue scales it. A weak defender against a mismatch is scaled by `mismatchRelief`.
- **Assignment:** greedy threat × fit at each substitution (`matchupDefense.ts:108`). Switching defenses weight size less. Coach focus
  and forced stoppers can override. Assignments are not recomputed per possession, so switches within a possession only show through
  the `postMismatchFlow` tilt.
- **Help:** 45% of the shot defense is the team composite. "Defensive attention" pulls elite finishers down above a knee
  (`ATTENTION.makeKnee`) and gives the rest of the team `helpGive` back. Help is not tied to a person in the stats.
- **Steals:** team rate from the perimeter composite vs ball handling. Credit goes to `stealing^4 × pdef / stealing^1.5`, soft-capped
  (`index.ts:9168-9226`).
- **Blocks:** team rate from the blocking composite (expanded ratings: length vs the shooter). Credit goes to `blocking^10` over the five,
  with a 5% floor.
- **Fouls:** shooting fouls are meant to go 60% to the shooter's defender, but see #1: they all go to the `fouling` composite draw,
  scaled by `foulCareful`.
- **Measured effects** (1000+ min players; seed 1 s1 / seed 1 s2 / seed 2 s1):

  | rating ~ stat        | pdef                  | idef                  | diq                   | height                |
  | -------------------- | --------------------- | --------------------- | --------------------- | --------------------- |
  | DFG% vs expected     | 0.11 / 0.16 / 0.20    | 0.12 / 0.11 / 0.16    | 0.13 / 0.15 / 0.20    | 0.40 / 0.33 / 0.35    |
  | rim DFG% vs league   | 0.05 / 0.11 / 0.07    | 0.03 / 0.27 / 0.08    | 0.04 / 0.22 / 0.08    | 0.12 / 0.26 / 0.07    |
  | on/off DRtg (− good) | −0.12 / −0.09 / −0.08 | −0.18 / −0.20 / −0.12 | −0.17 / −0.16 / −0.12 | −0.25 / −0.26 / −0.17 |
  | stl/36               | 0.47 / 0.51 / 0.51    | −0.05 / 0.04 / −0.04  | 0.21 / 0.28 / 0.24    | −0.22 / −0.24 / −0.26 |
  | blk/36               | −0.01 / 0.00 / 0.01   | 0.33 / 0.30 / 0.38    | 0.19 / 0.19 / 0.25    | 0.72 / 0.73 / 0.72    |
  | box DRtg (− good)    | −0.31 / −0.40 / −0.30 | −0.41 / −0.47 / −0.45 | −0.41 / −0.49 / −0.44 | −0.49 / −0.46 / −0.53 |
  | DWS                  | 0.46 / 0.49 / 0.39    | 0.43 / 0.51 / 0.46    | 0.50 / 0.56 / 0.49    | 0.32 / 0.36 / 0.40    |

  Reading: steals follow `pdef` and blocks follow height (blocks barely follow `idef`, because the block draw reads the blocking composite,
  which is mostly height and wingspan). The box-score metrics (DRtg, DWS, DBPM) track the ratings better than the shot-defense tracking
  does, because they are built from steals, blocks and rebounds. On/off DRtg is weak, but so it is in the NBA, where one-season on/off is
  mostly noise. The DFG% spread across players (SD 3.8-4.3 pts) is about double the binomial noise (2.1). Most of that real part is
  position and the block credit (#2), not defensive skill.

- **Great defenders are distinguishable** in steals (top `pdef` quintile 1.37-1.52 stl/36 vs bottom 0.74-0.79) and blocks. They are
  **not** distinguishable in what they allow (DFG%), which is what tracking-era fans would look at.
- **Positional realism:** stl/36 G 1.19-1.23, W 1.01-1.12, B 0.90; blk/36 G 0.28, W 0.76-0.86, B 1.59-1.78; pf/36 G 2.6, W 3.3-3.6, B
  3.7-3.9; defended shots/36 G 12.5-12.8, W 12.7, B 13.7-14.0. The ordering is NBA-like. Bigs' blk/36 is a bit low and the top is too
  high, which points to too much concentration (#5).
- **Cross-reference:** `ratings-audit-2.md` found that `pdef` is worth twice as much (in +/-) for bigs as for guards. This agrees with
  #3: a guard's perimeter defense mostly reaches the game through steals and the team composite, not through the shots he defends.

## Defensive awards

- DPOY/All-Defensive with tracking on: the stock score plus `trkDef` (`awards/trackingAwards.ts:266-286`): 0.3 DFG% vs expected,
  0.25 rim DFG%, 0.1 deterrence, 0.1 contests/36, 0.2 defensive on/off.
- The DFG% term carries the big/blocker bias (#2) and the rim term the "highest blocking composite on the floor" attribution (#4).
  Contests/36 also favor bigs (+1.2 defended shots/36). Every tracking term pushes the same way as the stock score's `dws` and `2 × blk`,
  so guards' 17-20% of All-Defensive slots rest almost entirely on the `oneGuard` rule.
- The script's DPOY readout came back empty (`idb.cache.awards.get(season)` had no `dpoy` at that phase), so DPOY rank vs impact was
  not measured here. **Follow-up:** read awards from the DB after `newPhaseBeforeDraft` and report the DPOY's rank in DFG% vs expected,
  on/off DRtg and `pdef`/`idef`.
- **Proposal:** once #2-#4 are fixed, re-weight `trkDef` toward the quantities that carry skill. Then check that DPOY's top-3 average
  `max(pdef, idef)` rank is in the top 5% of rotation players (a cheap invariant for a test).

## Stat tracking: further items

| Item                                                                                  | Evidence                                                                                                                                     | Severity                            | Proposal                                                                                                                                                    | Effort |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Two rows with the same (season, tid) when a player leaves and comes back              | pid 141, seed 2                                                                                                                              | Low                                 | Audit views that `find` a row by (season, tid, playoffs), such as the box-score link, "stats with team X" and game logs, and make them sum. Add a unit test | S      |
| Retired players' tracking in a stale DB vs cache                                      | the script's retired check read 4 players with 2025 minutes and neither `adv` nor `advCareer` from the DB store mid-phase                    | Low (likely a read artifact)        | Re-check through `idb.getCopies.players` after a flush; `advCareer.test.ts` covers the logic                                                                | XS     |
| Advanced stats of a traded player's earlier row                                       | `advStatsSave` writes only `p.stats.at(-1)` (`advStatsCommon.ts:21`), so the old team's row keeps PER/DRtg/etc. from the trade day           | Low (stock)                         | Recompute all current-season rows (group by tid)                                                                                                            | S      |
| `advStatsSave` keeps the stale value when the new one is NaN (`advStatsCommon.ts:27`) | by design                                                                                                                                    | Low                                 | Write 0 or delete, so a player whose minutes became 0 doesn't keep an old PER                                                                               | XS     |
| PER/EWA/VORP tails                                                                    | PER max 37-39, VORP max 12.6-14.9, OBPM max 14-16 (NBA approx.: PER ~31, VORP ~9-10, OBPM ~10)                                               | Medium (sim, see the offense audit) | Same root cause as sim-audit rec 5 (star usage). Nothing to do in the formulas                                                                              | —      |
| Storage                                                                               | ~1.52 KB per stats row (mostly the 99-int `adv` and play-type layout). Players' stats 2.4 MB after 1 season, 3.8 MB after 2 (~1,100 players) | Low                                 | Encode `adv` sparsely (many zeros for bench players) or as a typed array/base64 in IndexedDB. Prune `adv` of 0-minute rows                                  | S      |
| Contest-level gap                                                                     | #10                                                                                                                                          | Low                                 | —                                                                                                                                                           | —      |

## Robustness

- Divisions by zero are handled in derived tracking (`undefined`) and in `processStats` (`ts.gp > 0` guard). Box DRtg/ORtg go to 0 on
  NaN (`advStats.basketball.ts:126`), which ranks a 0-minute player as the best defender (DRtg 0) in any "lowest DRtg" sort with no
  minimum. Prefer `undefined`.
- Old leagues: `sumAdv` pads to `ADV_LEN`, so new fields read 0 in old rows. That is fine for counts, wrong for "expected" fields (#9).
  Any future derived stat that compares two fields added at different times needs the same guard.
- `assignMatchups` sends extra offensive players to defender 0 (`matchupDefense.ts:168`). Only reachable with uneven lineups, but the
  59 shots without a defender suggest an edge path. Worth an assertion in `simBounds.test.ts`.
- Fixing #1 changes the random-number stream. `outcomeInvariance` runs with the setting off, so it stays green, but every seeded harness
  number (sim-audit tables) will move.

## New tracking features worth adding

1. **Defensive matchup log** (per player, per season): possessions guarded and points/FGA/FGM allowed per opponent (top 10 by
   possessions), plus "partial possessions" of time as primary defender. The sim already has `defenderOf` at every shot and turnover.
   Store `{oppPid: [poss, fga, fgm, pts]}` pruned to the top 15. About 300 bytes per player-season. Enables "Who guarded X" on the box score
   and "toughest assignments" on the player page.
2. **Opponent FG% at the rim as the help defender** (who was actually protecting the rim) and **rim contests**, see #4. Plus "rim
   deterrence" already exists (`rimDeter`).
3. **Hustle stats:** charges drawn (the sim already decides them, `index.ts:8728`), deflections (a team-rate event on non-steal
   turnovers and on passes, credited like steals, with no extra effect on outcomes), loose balls recovered (offensive rebounds after a
   block, steals out of bounds), and blocks split into on-ball and help blocks. A "hustle" leaderboard tab with per-36 and per-game.
4. **Defensive play types:** points per possession allowed by play type (iso, P&R ball handler, post-up, spot-up) when he was the
   defender. The play type is already classified at `advShot` and the defender is known.
5. **Shot-quality allowed:** the sum of xFG on shots he defended (`szXfg` exists for the shooter) gives "DFG% vs xFG", which corrects for
   shot mix and removes most of the positional bias in #2 and #3.
6. **Matchup difficulty:** the average usage/ovr of the players he guarded. Feeds All-Defensive and DPOY ("guards the best wing").
7. **Box score "Defense" tab:** each player's assignment, DFGA/DFGM, blocks, steals, charges and deflections.
8. **Records book / feats:** single-game records for blocks and steals already exist via box stats. Add season records for DFG% allowed
   (with a minimum of 500 DFGA) and charges drawn.

## Measured numbers (raw)

| stat (per season)                       | seed 1 s1          | seed 1 s2          | seed 2 s1          | NBA (approx.)                   |
| --------------------------------------- | ------------------ | ------------------ | ------------------ | ------------------------------- |
| league 2P DFG% / 3P DFG% / rim DFG%     | 56.2 / 37.3 / 69.8 | 56.1 / 37.5 / 69.1 | 54.7 / 36.6 / 68.2 | ~54-55 / ~36 / ~65-67 (rim FG%) |
| steals leader, 2nd-5th, players ≥2.0    | 2.88, 2.25, 7      | 2.97, 1.92, 4      | 2.84, 2.22, 9      | ~2.1-2.3, ~1.8, 1-3             |
| blocks leader, 5th, players ≥2.5        | 4.67, 2.54, 5      | 3.59, 2.37, 3      | 2.95, 2.20, 1      | ~3-3.9, ~2.2, 2-3               |
| team pf/g, blk/g, stl/g                 | —                  | —                  | 20.8, 5.17, 7.46   | ~19-20, ~5, ~7.5-8              |
| DFG% vs expected SD / noise             | 4.31 / 2.11        | 4.11 / 2.16        | 3.82 / 2.11        | —                               |
| top/bottom pdef quintile DFG% vs exp    | +0.13 / −1.35      | +0.75 / −1.36      | +0.49 / −0.93      | spread ~4-5 pts                 |
| top/bottom idef quintile rim DFG% vs lg | +1.24 / −1.81      | +2.18 / −2.53      | +2.02 / −1.08      | spread ~10+ pts                 |
| PER max / median (500+ min)             | 39.0 / 13.3        | —                  | 37.1 / 13.9        | ~31 / ~14                       |
| player DRtg median / ORtg median        | 121.4 / 119.5      | —                  | 118.5 / 116.8      | ≈ league (~115)                 |

## Applied (2026-11-30)

Applied together with the offense audit (`docs/audit-sim-offense.md`, Applied; league table there). Code: `GameSim.basketball/index.ts`,
`advTracking.ts`, `matchupDefense.ts` (`MATCHUP.share`, `centerThree`), `simSettings.ts` (`DEFENSE_AUDIT`), `common/advStats.ts` (new
append-only fields, `advHeadline`, `mergeMatchupLog`, `defenseOfGame`), `util/advStats.basketball.ts`, `player/format.ts`,
`awards/trackingAwards.ts`, `util/recordsBookData.ts`, UI (`BoxScore.basketball.tsx`, `Player/Matchups.tsx`, Player Stats tabs).
Measured with `defenseTracking.script.test.ts` (seed 1, 2 seasons; "before" = seed 1 season 1 at `75a3681`).

| #   | Status      | What was done                                                                                                                                                                                                               | Measured (target)                                                                                                                                                                                                                       |
| --- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Done        | `lastShotDefender` set after `defenderOf`; the rule runs (grep: `defender = this.defenderOf(p); this.lastShotDefender = defender`)                                                                                          | foul-outs 112 → 110 a season after re-calibration (80-120); pf/36 G 2.6-2.7, W 3.2-3.3, B 3.6-3.7                                                                                                                                       |
| 2   | Done        | Shots credited to the matchup defender (the blocker only without one); `blkOn` / `blkHelp`; xFG of shots guarded (`dXfg`)                                                                                                   | DFG% vs expected by position: G −2.1 → +0.2-0.4, B +2.3 → −2.1-2.2 (blocks no longer inflate bigs); 60% of blocks are help blocks                                                                                                       |
| 3   | Done        | `MATCHUP.share` 0.55 → 1.5 (`centerThree` 0.0085 → 0.019 so 3P% stays)                                                                                                                                                      | top vs bottom `pdef` quintile DFG% vs expected +0.13 / −1.35 → +1.4-1.7 / −2.8-3.5 (spread 4.2-5.2, target 4-5); r .11 → .33-.40                                                                                                        |
| 4   | **Partial** | Rim protector = the drive's defender if within 0.05 of the best interior composite on the floor, else the best (help); his interior composite − 0.553 × 1.5 moves rim makes; tracking credits him, `rimHelpFga/m`, `rimXfg` | by height quintile rim FG% vs xFG spread ~8-9 pts (target 10+); by the `idef` rating it is still flat or inverted (the composite is mostly size, and bigs face better finishers)                                                        |
| 5   | Done        | Block soft cap (3 × mean, 40% of excess), steal cap 1.6 → 1.4 (Game Sim Fixes)                                                                                                                                              | steals leader 2.88 → 2.38-2.57, players ≥ 2.0: 7 → 2 (2.1-2.3, 1-3: slightly high); blocks leader 4.67 → 2.9-3.3, 5th 2.54 → 1.9-2.1, ≥ 2.5: 5 → 1-2                                                                                    |
| 6   | **Partial** | Player DRtg re-centered on his team's DRtg (minutes-weighted), DWS recomputed (Game Sim Fixes)                                                                                                                              | minutes-weighted player DRtg 117.9 vs league pts per 100 real possessions 117.3. The 500+ min median stays ~121: the box-score possession estimate is ~2% low (pts/100 by estimate 120.0), which also moves team DRtg/ORtg; not changed |
| 7   | Done        | Steal credit 40% / block credit 25% of the weight to the player guarding the play (same random number); charges drawn recorded (`chg`)                                                                                      | pdef~stl36 r .46-.47 (unchanged); charges leader 0.28-0.38 a game                                                                                                                                                                       |
| 8   | Done        | A folded season keeps `advH` (36 headline fields, nonzero only); Player Stats, season GOAT formulas and the Records Book read it                                                                                            | storage per stats row 1.52 → 1.68-1.78 KB (more fields; the headline only on folded seasons)                                                                                                                                            |
| 9   | Done        | `addAdv` records the pre-`oppRimExp` part (`oldRimOn`, …); `rimDeter` compares only the newer part with its expectation                                                                                                     | unit test in `advStats.test.ts`                                                                                                                                                                                                         |
| 10  | Labeled     | Kept as is: the 4% without a contest level are putbacks/tips; the Contest table's denominators are shots with a level (documented)                                                                                          | `ctDiff` 415-423 rows a season, unchanged                                                                                                                                                                                               |

Further items: duplicate same-team rows are summed in a team's view (`mergeSameTeamRows`, unit test); DPOY/All-Defensive tracking term
now reads FG% allowed vs xFG and rim FG% vs xFG relative to the league and matchup difficulty, with contests/36 halved. **Not done:**
DPOY rank vs impact (the script's awards readout still comes back empty at that phase), box DRtg 0 on NaN, `advStatsSave` on the old
team's row, sparse `adv` storage.

New tracking features: 1 matchup log (`dm`, top 15 per season; player page "Defensive matchups"; box score Defense view), 2 help rim
protection (`rimHelpFga/Fgm`, Tracking Defense), 3 hustle (charges, deflections from steals plus hashed shares of other turnovers and
passes, loose balls = the blocking team's rebound of a block, on-ball/help blocks; Hustle tab), 4 PPP allowed by play type (Defensive
Play Types tab), 5 FG% allowed vs xFG (`dfgVsX`, `rimVsX`), 6 matchup difficulty (`dDiff`, usage composite of his assignments: top `pdef`
quintile 31.0 vs bottom 24.9), 7 box score Defense view, 8 Records Book "Defense tracking: single season" (lowest DFG% with 500+ DFGA,
charges, deflections). Deflections leaders 3.2-3.5 a game (NBA ~3-4).
