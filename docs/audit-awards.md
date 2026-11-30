# Audit: default awards formulas (basketball)

Scope: the default player awards (MVP, DPOY, ROY, Sixth Man, MIP, Finals/Semifinals MVP, All-League, All-Defensive, All-Rookie), Coach and
Executive of the Year, and the fork's additions around them (Award Settings, award key stats, Award Vote, Award Races and the newspaper
tracker, tracking-stat formulas in `trackingAwards.ts` / `perimeterDefense.ts`). Code read: `src/common/defaultGameAttributes.ts`
(`defaultAwards`, `defaultAwardsBasketball`), `src/worker/core/awards/{doAwards,processAwards,getPlayers,getAwardCandidates,
trackingAwards,perimeterDefense,awardRaceHistory,simVote,keyStats,coachExecAwards}.ts`, `src/common/coachExecAwards.ts`,
`docs/native-features.md` (Award vote, Award key stats and Award History, Coach & Executive of the Year, Award races, Award Settings,
Advanced tracking stats → Tracking awards).

Measurement: a headless league (fake-indexeddb, auto play, new-league defaults, so Advanced Tracking Stats on; seed 1, 4 seasons,
2025-2028; plus seed 2 used for the Clutch Player of the Year check) with every award's winner and top candidates, every player's
season line (G, GS, MPG, WS, WS/48, BPM, DBPM, VORP, EWA, last season's line and Ovr), the team records, the weekly award race snapshots
and the clutch tracking stats dumped after each season (temporary script, not committed). Four seasons are a small sample: the numbers
below are evidence of tendencies, not rates.

## Top 10

| #   | Finding                                                                                                                                                                                                                               | Severity    | Effort | Risk                               |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | ------ | ---------------------------------- |
| 1   | No games-played minimum anywhere (NBA 65-game rule): 9 of 60 All-League slots, 4 of 40 All-Defensive slots and one Clutch POY winner (62 G) would be ineligible in the NBA                                                            | Medium      | S–M    | Low                                |
| 2   | Most Improved Player rewards a minutes/role jump, not better play: the 2028 winner went from 16 to 34 MPG while his WS fell (1.7 → 1.5), WS/48 .026, BPM −1.8                                                                         | Medium-high | S      | Low                                |
| 3   | Rookie of the Year rewards volume on bad teams (EWA is PER-based, plus a points term): 2027 winner had VORP −0.8, BPM −3.4, 2.1 WS while another rookie had 5.6 WS; 2028 winner (18-64) had EWA 9.4 but VORP 1.6 vs a 2.6-VORP rookie | Medium      | S      | Low                                |
| 4   | DPOY / All-Defensive are dominated by DWS (a minutes and team-defense proxy) plus a win% term: winner was 1st in DWS 3 of 4 seasons but 5th, 14th, 17th in DBPM; the MVP point guard won DPOY in 2026                                 | Medium      | S–M    | Medium (recalibrate trkDef weight) |
| 5   | MVP team-success term (`seasonFraction * winp`) spans ~0.6 points, larger than the usual gap between the top candidates (0.05–0.3): 2028 MVP was a center ranked 8th in VORP and 18th in BPM on a 64-18 team                          | Low-medium  | S      | Low (it is the "narrative")        |
| 6   | Positionless All-League is guard-heavy: PG took 24 of 60 slots (40%) vs ~22% of 1500+ minute players; no SG/SF in 4 seasons; `teamSelection` ("gfc", "oneGuard") exists but the default is "none"                                     | Low-medium  | S      | Low                                |
| 7   | Clutch Player of the Year (fork default) ignored team success, games played and game-winning shots, and older leagues had no way to add it except by hand                                                                             | Medium      | M      | Low — **fixed in this change**     |
| 8   | Ties are broken by the stable order of the candidate list (in practice the lower pid); no record-based tiebreak; undocumented                                                                                                         | Low         | S      | Low                                |
| 9   | The last weekly race snapshot can name a leader who does not win (2027 MVP: snapshot at 82 G for the leading team, others still playing); Award Races at the end of the season always matched the winner (16/16)                      | Low         | S      | Low                                |
| 10  | Coach of the Year counts `playoffRoundsWon` (NBA ballots are cast before the playoffs); Executive of the Year likewise                                                                                                                | Low         | S      | Low                                |

## Findings

### 1. Games-played minimums (65-game rule)

- **Evidence.** `processAwards.filterPlayersForAward` filters only on bench (`gs`/`gp`), rookie and MIP eligibility; no formula has a
  hard GP gate. MVP, ROY, 6MOY use cumulative stats (EWA, VORP, WS), so missed games cost score but do not disqualify. Over 4 seasons:
  All-League slots with < 65 G: 9/60 (lowest 51 G); All-Defensive 4/40 (lowest 60 G); All-Rookie 7/40 (lowest 42 G). MVP winners all had
  ≥ 65 G (65, 71, 77, 81). Clutch POY 2028 (old formula) went to a 62-G player.
- **Proposal.** The NBA rule (65 games, 20+ minutes in 63 of them; covers MVP, DPOY, 6MOY, MIP, Clutch POY, All-NBA, All-Defensive)
  can already be written in a formula without code: `+ 0 / min(1, max(0, gp - 0.79 * teamGp + 0.001))` (0/0 = NaN leaves the player
  out; the bar scales with the team's games during the season). Either add it to the defaults of new leagues (MVP, DPOY, SMOY, MIP,
  ALL, DEF; done for CPOY) or add an explicit `minGpFrac` award setting with a UI field, which is clearer than the trick. Leave ROY and
  All-Rookie without it (NBA too).
- **Effort** S (defaults) / M (setting + editor + schema). **Risk** low; changes winners only in injury seasons.

### 2. Most Improved Player measures minutes, not improvement

- **Evidence.** Formula `pts + trb + ast + per`, scored as `2 × current − last season − best previous season` with a 20 MPG floor now
  and 10 MPG last season (`processAwards`, `ROUGH_MPG_NEEDED_FOR_MIP`). Per-game counting stats scale with minutes, so a bench player
  turned starter wins. 2028: winner 8.1 → 19.5 PPG, 16 → 34 MPG, 6 → 82 starts, Ovr 53 → 63, but WS 1.7 → 1.5, WS/48 .026, BPM −1.8,
  VORP 0.1; the 3rd-place candidate had VORP 8.4. 2027 was reasonable (Ovr 59 → 71, WS 6.5 → 13.4). 2026: Ovr +5 winner on a 26-56 team,
  WS gain +2.1 while two players gained 8 WS. In the first season of a random-players league there is no MIP at all (nobody has last
  season's stats); that is correct but silent.
- **Proposal.** Keep the role-change narrative but require better play: e.g. `pts + trb + ast + per + 2 * bpm + 0.5 * vorp`, or score
  per 36 minutes plus a smaller per-game term. Optionally show "first season: no Most Improved Player" on Award Races.
- **Effort** S. **Risk** low (formula only; existing leagues keep their stored formula unless migrated like CPOY below).

### 3. Rookie of the Year volume bias

- **Evidence.** `ewa / 2.1 + vorp + gp / 82 * pts / 2`. EWA comes from PER, which rewards usage; on bad teams rookies get usage. 2027:
  winner 14.0 PPG, VORP −0.8, BPM −3.4, WS 2.1 (32-50); a rookie with 5.6 WS finished 3rd. 2028: winner 20.1 PPG on an 18-64 team, EWA
  9.4, VORP 1.6, WS 4.1; runner-up VORP 2.6, WS 6.3. Seasons 2025/2026 matched the best rookie by VORP. The NBA vote does lean to scoring,
  so some bias is realistic, but negative-VORP winners are not.
- **Proposal.** `ewa / 3 + vorp + ws / 3 + gp / 82 * pts / 3`, or add `min(0, vorp)` as a penalty. **Effort** S. **Risk** low.

### 4. DPOY and All-Defensive: DWS and win% dominate

- **Evidence.** Stock `dws/3.1 + seasonFraction * winp + gp/82 * (blk/4.1 + stl/1.8)`, plus `1 * seasonFraction * trkDef` (−1..1;
  `trackingAwards.ts`; the shot-quality-adjusted defense and matchup difficulty from the recent change live inside `trkDef`). DWS is a
  share of team defensive rating by minutes, so it tracks minutes on good defensive teams. Winners: DWS rank 1, 3, 1, 1; DBPM rank 5,
  4, 14, 17. 2026's DPOY was the MVP point guard (33 PPG, 2.0 STL, DWS 3rd). The same FC won 2027 and 2028 at DBPM rank 14 and 17. The
  `winp` term (0.2–0.8) is on the scale of a 2-DWS gap. All-Defensive positions over 4 seasons: C 11, PG 9, FC 7, F 6 — plausible.
- **Proposal.** Drop or halve `seasonFraction * winp` in DPOY/DEF, and raise the `trkDef` weight (calibrated at 1; the calibration test
  `trackingAwards.calibration.test.ts` shows 19/24 same winners at weight 1, so 2 is a reasonable next trial), or add `dbpm / 3`.
  **Effort** S–M (re-run the calibration). **Risk** medium: changes many All-Defensive slots.

### 5. MVP and team success

- **Evidence.** `ewa/22 + vorp/32 + min(ws/max(teamWs,ws),0.8)/10 + seasonFraction*winp` (+ tracking `0.1*trkImpact + 0.05*trkClutch`).
  The win% term ranges ~0.25–0.78 among contenders; the top-4 scores were within 0.15–0.35. Winners' VORP rank: 1, 1, 1, 8. In 2028 a
  64-18 center (VORP 6.9, BPM 8.3) beat a 7.7-VORP forward on a 56-26 team. That is voter-like (MVPs come from top seeds) and the Award
  Vote adds its own record weighting on top. Traded players: `winp` and `teamWs` are the last team's, `ws` is the season total (capped at
  0.8 of team WS), so a deadline trade to a good team helps.
- **Proposal.** Keep the narrative but scale it: `0.6 * seasonFraction * winp`, or `seasonFraction * max(0, winp - 0.5)` so only
  winning teams get it. **Effort** S. **Risk** low.

### 6. Positional balance of All-League

- **Evidence.** All-League by position over 4 seasons: PG 24, G 11, F 7, C 6, FC 5, GF 5, PF 2, SG 0, SF 0 (60 slots). Among
  1500+-minute players in 2028: PG 43, GF 35, G 28, PF 18, SG 17, FC 16, C 15, F 14, SF 10. The default `teamSelection` is "none"
  (positionless, like the NBA since 2024). 2026 first team had 3 PGs.
- **Proposal.** Fine as is if positionless is intended; otherwise default new leagues to `"oneGuard"`/`"gfc"`. Partly a sim property
  (point guards carry high usage and assists). **Effort** S. **Risk** low.

### 7. Clutch Player of the Year (fixed here)

- **Evidence.** The fork already had `CPOY` as a default award of new leagues (advStats-only flag), scored
  `min(1, clMin / 40)^2 * (clPts / 15 + clPm / 25 + 6 * (clFg + 15) / (clFga + 30) + clUsgp / 8)`: no team-success term, no games
  threshold (the 40-minute gate is far below the league's 60th clutch-minutes player, ~85 min), no game-winning shots (only flavor text),
  older leagues could only add it by retyping it, and the newspaper tracker, final edition and GOAT formula did not know it. Old-formula
  winners (seed 1): 2025 F +90 clutch, 136 pts (good); 2026 F +85, 148 pts; 2027 PG +94 on 68-14; 2028 a 62-G PG with 54 clutch minutes
  (below every sensible threshold) on a 38-44 team.
- **Change.** See "Clutch Player of the Year" below.

### 8. Ties

- **Evidence.** `processAwards` sorts with `orderBy(players, getScore, "desc")`, which is stable, so equal scores keep the candidates'
  load order (pid order from the players store). Scores are continuous, so exact ties are practically limited to custom integer formulas
  (e.g. `numWon`, `gp`). Coach/Executive of the Year break ties by win% then id (documented). Award Vote has its own deterministic order.
- **Proposal.** Add a documented tiebreak (team win%, then games played, then pid) to `getScore` ordering. **Effort** S. **Risk** low.

### 9. Award races vs winners during the season

- **Evidence.** The Award Races page and `getAwardRaces` use the same `getAwardCandidates` scoring as `doAwards`; at the start of the
  playoffs the race leader matched the winner in all 16 award-seasons tracked. The newspaper tracker's last weekly snapshot (taken when the
  leading team reached 81–82 games) matched in 15/16 (2027 MVP flipped in the last games). Snapshots only run during the regular season and
  keep 6 checks. No issue except the tracker wording ("where the races stand") in the last week.
- **Proposal.** None needed; optionally take a final snapshot when the regular season ends. **Effort** S. **Risk** low.

### 10. Coach / Executive of the Year and the playoffs

- **Evidence.** Defaults (`src/common/coachExecAwards.ts`): Coach `... + 0.02 * playoffRoundsWon ...`, Executive `... + 0.03 *
  playoffRoundsWon`. They are given after the playoffs. The NBA votes before them. The weights are small next to the win%/expectation
  terms, so it rarely decides. Not measured in the dump (the views test `coachExecAwardsViews.test.ts` covers scoring and storage).
- **Proposal.** Drop the playoff term from the defaults or document it as a deliberate choice. **Effort** S. **Risk** low.

## Other checks (no action needed)

- **Sixth Man.** Eligibility `gs === 0 || gp / gs > 2` (more games off the bench than as a starter, same as the NBA). Winners started
  32/70, 23/82, 29/77, 36/78 games; all real bench scorers (VORP 2.9–4.9).
- **Traded players.** Stats are merged into a season total (`mergeStats: "totOnly"`), the award is shown with the last team; MIP's last
  season row is the total too (no partial-row bug). Semifinals MVP went to a traded player once (series stats only, correct).
- **Injured winners.** Finals MVP 2026 went to a 48-G player, correct for a playoff award. No regular-season winner was injured at
  award time.
- **Too few eligible.** An award with no eligible player stores no winner (`pruneEmptyWinners`) and the pages show nothing (MIP in
  a league's first season). With the new CPOY eligibility, a league with nobody at 20 clutch games / 79% of games has no Clutch POY.
- **Tracking terms.** With Advanced Tracking Stats (now core, always on) the stock formulas get small bounded terms; seasons without
  tracking data score exactly the stock formula. Edited formulas are left alone. Consistent with the docs.
- **Award Vote.** Votes on every league-wide individual award including CPOY (ballot 5-3-1), reads the same scores; with
  `featureAwardVoteDecides` off it never changes a winner.
- **Key stats.** Formula-driven columns work for the new `clGw`/`clTsp` variables (titles "GW" and "TS%").

## Clutch Player of the Year (implemented)

- **Definition.** NBA clutch time: last 5 minutes of the 4th quarter or overtime, margin within 5 (the sim's `advTracking` clutch
  fields).
- **Formula** (`CPOY_FORMULA` in `src/common/defaultGameAttributes.ts`):
  `min(1, clMin / 60) * (clPts / 12 + clPm / 20 + 3 * min(1, clFga / 50) * max(-1, min(1, (clTsp - 55) / 15)) + 0.75 * clGw + clUsgp / 10 - clTov / 6
  - 3 * winp) + 0 / min(1, max(0, clGp - 20 * seasonFraction + 0.001)) + 0 / min(1, max(0, gp - 0.79 * teamGp + 0.001))`
    — volume, clutch plus/minus, clutch TS% over 55 (shrunk below 50 attempts), game-winning/game-tying/OT-forcing shots, usage,
    turnovers, team win%; eligible with 20+ clutch games (scaled during the season) and 79% of the team's games (65 of 82).
- **New data.** `clTsp` (clutch TS%, also in the Player Stats Clutch tab) and `clGw` (award variable: the season's clutch-play events
  of kind winner/tying/forceOT; `writeGameStats` now tags those events with `gameType`, so older events and the All-Star Game count 0).
- **Existing leagues.** A league whose CPOY still has the first default formula is scored with the new one; a league created before
  CPOY existed gets Award Settings → Actions → _Add Clutch Player of the Year_. Old seasons simply have no winner.
- **Surfaces.** Award Races (with GW and TS% key stats), Award Vote, Award History, season History, player pages, the newspaper award
  tracker (clutch points, +/-, game-winners) and a final-edition story, the GOAT formula variable `cpoy`, the Fork Manual.
- **Results** (seed 2 league, 3 seasons, final formula; in brackets the winner under a draft of this formula without the TS cap):
  - 2025: G on a 56-26 team, 126 clutch points in 144 clutch minutes, FG 33/102 (TS 51%), +74, 5 game-winning/tying shots
    [draft: an FC with 84 points in 79 minutes at TS 75%, +55, no game-winners].
  - 2026: F on a 72-10 team, 101 points in 94 minutes, TS 62%, +91, 3 game-winners [a PG with 99 points at TS 92%, now 2nd: the TS term
    is capped at ±3].
  - 2027: PG on a 63-19 team, 91 points in 75 minutes, TS 78%, +42, 3 game-winners (same winner as the draft).
  - 130–150 players clear both eligibility bars each season; the 79%-of-games rule removed a 62-game winner of the first default (seed 1, 2028).

## Applied

All items below are basketball, core (no switch), and apply only to awards that keep a default formula; edited formulas are left
alone. Old leagues whose awards still store the previous default text are scored with the new one (`LEGACY_DEFAULT_AWARD_FORMULAS`
and `upgradedAwardFormula` in `trackingAwards.ts`, the same mechanism as Clutch POY's first formula). Details in
`docs/native-features.md` → "Default award formulas, games-played minimum and tie-breaks"; tests in `awardDefaults.test.ts`.

**Measurement.** `src/worker/core/awards/awardsAudit.script.test.ts` (skipped unless `AWARDS_AUDIT` is set): a headless spectator
league with new-league defaults, 4 seasons × 2 seeds (2025–2028; MIP has 3 seasons per seed since nobody qualifies in a new
league's first season). Every season is scored twice on the same simulated data: the
pre-audit defaults (old formulas incl. their tracking terms, no games rule, positionless All-League) and the new ones; award races at
60% and 85% of the schedule. 8 award-seasons per award (6 for MIP). Small sample: tendencies, not rates. Items 4-6 were redone in a
second pass (below the table), measured on 6 seasons x 3 seeds; the table keeps the first pass's numbers for the other items.

| #   | Item                              | Status                  | Measured (old → new)                                                                                                                                                      |
| --- | --------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Games-played minimum              | Done                    | Slots held by players under 79% of team games: All-League 28/120 → 0, All-Defensive 9/80 → 0; no MVP/DPOY winner was below it in either version                           |
| 2   | MIP measures improvement          | Done                    | Winner changed 4/6; mean ΔWS +4.9 → +6.4, ΔBPM +6.0 → +8.3, ΔMPG +5.3 → +2.5 (old winners included +12.4 and +8.9 MPG jumps)                                              |
| 3   | ROY less volume / bad-team biased | Done                    | Winner changed 2/8; mean VORP 1.58 → 1.87, rank by VORP among rookies 5 and 2 → 1 and 1 in those seasons; mean BPM 1.0 → 1.6                                              |
| 4   | DPOY / All-Defensive              | Done (second pass)      | 18 seasons, pre-audit → first pass → now: winner's DBPM rank worst 28 → 20 → 9, trkDef rank worst 44 → 44 → 6 (mean 5.7 → 5.1 → 2.2); DPOY = MVP 3 → 7 → 4 of 18          |
| 5   | MVP formula                       | Done (second pass)      | Winner in the top 3 by WS + BPM + VORP 17 → 16 → 18 of 18 (1st 12 → 11 → 13); never a sub-.500 team; winners' team win% .785 → .778 → .754                                |
| 6   | All-League positions              | Done (second pass)      | "Balanced" (1-3 guards, 1-3 bigs): slots' mean VORP rank 10.8 (positionless) → 15.2 (first pass "gfc") → 12.1; 4-guard teams 7 → 0 → 0, big-less 10 → 0 → 0 of 54         |
| 7   | Clutch POY                        | Done earlier            | Unchanged here                                                                                                                                                            |
| 8   | Tie-breaks                        | Done                    | Equal scores: better team win%, then more WS, then lower pid (was: load order); documented. No exact ties occurred in the sample                                          |
| 9   | Race snapshots                    | No change (as proposed) | Race leader = final winner (MVP, DPOY, ROY, 6MOY, MIP): 50/76 → 51/76 checks at 60%+85% of the season, 29/38 at 85% in both; the games rule scales with team games so far |
| 10  | Coach/Executive of the Year       | Done                    | Pro defaults without `playoffRoundsWon`; COY winner changed 2/8 (both times a 4-round playoff team lost to a better regular-season job), EOY 1/8                          |

**What changed, per item.**

1. New award setting `minGpFrac` (0–1, zod award schema; Award Settings → _Min games %_, blank = default, 0 = off). Default 0.79 (65 of 82) for MVP, DPOY, All-League and All-Defensive while they keep a default formula (also in old leagues, where the setting is not
   stored); none for ROY, All-Rookie, 6MOY, MIP (the NBA also covers 6MOY and MIP; left out to keep the change to the four awards
   asked for, a league can set it). During the season the bar is that share of the team's games so far, so Award Races and Award
   Vote (both use `processAwards`) follow it. A traded player's season games count against his current team's games. Not applied to
   playoff awards. Clutch POY keeps its formula-based rule.
2. MIP: `0.5 * (pts + trb + ast) + per + 1.5 * bpm + vorp + 25 * ws48` (was `pts + trb + ast + per`), same 2 × now − last − best
   scoring and minutes floors.
3. ROY / All-Rookie: `ewa / 3 + vorp + ws / 3 + min(1, gp * min / 2000) * bpm / 3 + gp / 82 * pts / 3` (was `ewa / 2.1 + vorp + gp / 82
   - pts / 2`). The 2027 seed-1 winner (FC on a 17-65 team, VORP 0.5) is unchanged: no rookie that season was clearly better.
4. (First pass, superseded by the second pass below.) DPOY / All-Defensive: `dws/3.1 + gp / 82 * (blk / 4.1 + stl / 1.8) + min(1, gp * min / 1500) * dbpm / 2.5` (win% term removed, DBPM
   added); Perimeter Defense's variant (on in new leagues) the same way; the tracking term `trkDef` weight 1 → 2. The DBPM weight was
   picked offline on the dumped seasons: /2 gave DBPM rank 1 in 6/8 seasons but handed DPOY to the MVP point guard twice; /2.5 keeps
   the tracked defenders (trkDef ranks of the winners 2, 4, 2, 1, 6, 12, 1, 2). Partial: in seed 2, 2025 the MVP point guard (DBPM 1st,
   trkDef 6th) still wins DPOY, and in seed 1, 2028 an FC ranked 31st in DBPM but 1st in tracking defense wins under both versions.
   `trackingAwards.calibration.test.ts` was not re-run at weight 2 (it was in the second pass).
5. (First pass, superseded below.) MVP / All-League: `... + 0.5 * seasonFraction * winp` (was `1 *`).
6. (First pass, superseded below.) All-League with the default formula and no team selection of its own is filled "Guards, forwards, center" (new leagues store
   `teamSelection: "gfc"`). Partial: guard slots still go to PG/G, so pure SGs got no slot in 8 seasons; a softer positionless rule was
   not tried. Positionless is one click in Award Settings.
7. `processAwards` sorts by score, then the player's team win%, then WS, then pid.
8. `DEFAULT_COY_FORMULA` / `DEFAULT_EOY_FORMULA` lose their `playoffRoundsWon` term (college Coach of the Year keeps its national
   tournament term on purpose); a league that saved the old default text is scored with the new one (`upgradeCoachExecFormula`).
   The variable stays for custom formulas, so "playoffs count" is a setting.

**Second pass (items 4-6).** The first pass left these partial (DPOY to an MVP point guard and to an FC 31st in DBPM; pure SGs never
on All-League and its slots' VORP rank 10.7 → 15.2; halving MVP's win% changed nothing). Measured with `awardsAudit.script.test.ts`
on 6 seasons × 3 seeds (2025-2030, 18 seasons), each season scored three times on the same data: pre-audit defaults ("old"), the
first pass ("v2": `MVP_FORMULA_V2`, `DEF_FORMULA_V2` or its Perimeter Defense twin with `2 * trkDef`, All-League "gfc") and the
current defaults ("now"). The dump now also has usage, charges, the tracking defense parts and each player's ratings, with a defense
composite `(hgt + stre + spd + jmp/2 + 2 diq) / 5.5` (the game's own `defense` composite weights) to check the defense metrics
against. The formulas were tuned offline on 27 other dumped seasons, then measured here. Old leagues: the V1 and V2 default texts
are scored with the current defaults (`LEGACY_DEFAULT_AWARD_FORMULAS`; the Perimeter Defense variant follows the stored stock formula
as before); edited formulas are untouched. Rank pools: 1000+ minutes (DBPM, trkDef, ratings), 1500+ minutes (z-sum of WS + BPM +
VORP), all players (VORP, All-League).

| 18 seasons                                 | old (pre-audit)           | v2 (first pass)           | now                       |
| ------------------------------------------ | ------------------------- | ------------------------- | ------------------------- |
| DPOY: DBPM rank, mean / median / worst     | 6.4 / 2 / 28              | 3.9 / 2 / 20              | 3.4 / 2.5 / 9             |
| DPOY: trkDef rank, mean / median / worst   | 5.7 / 1.5 / 44            | 5.1 / 2 / 44              | 2.2 / 2 / 6               |
| DPOY: defense-ratings rank, mean / median  | 2.6 / 1.5                 | 2.3 / 1.5                 | 4.4 / 2                   |
| DPOY is also the MVP                       | 3                         | 7                         | 4                         |
| DPOY in the top 3 by WS + BPM + VORP       | 10                        | 10                        | 6                         |
| DPOY usage %, mean                         | 34.8                      | 35.2                      | 33.4                      |
| All-Defensive slots: DBPM / trkDef rank    | 28.0 / 26.5               | 19.1 / 23.2               | 16.6 / 15.3               |
| MVP: rank by WS + BPM + VORP, mean         | 1.61                      | 1.83                      | 1.39                      |
| MVP in that top 3 / 1st                    | 17 / 12                   | 16 / 11                   | 18 / 13                   |
| MVP: WS / BPM / VORP rank, mean            | 1.5 / 1.9 / 1.7           | 1.8 / 2.4 / 2.2           | 1.6 / 1.9 / 1.7           |
| MVP's team win%, mean / lowest             | .785 / .610               | .778 / .610               | .754 / .610               |
| All-League slots' VORP rank, mean / median | 10.8 / 9                  | 15.2 / 10.5               | 12.1 / 10                 |
| All-League teams with 4+ true guards       | 7                         | 0                         | 0                         |
| ... with 3+ PG / no guard / no big         | 15 / 3 / 10               | 0 / 1 / 0                 | 12 / 0 / 0                |
| All-League slots PG/SG/G/GF/SF/F/PF/FC/C   | 103/6/20/33/15/14/8/43/28 | 75/6/15/36/15/17/14/59/33 | 97/6/20/31/15/18/11/47/25 |

4. **DPOY / All-Defensive.** `DEF_FORMULA` is a defense composite: each part about a z-score among rotation players, capped at 2.5 so
   no single stat decides it, scaled by defensive minutes (in full from 2000), minus a usage penalty:
   `min(1, gp * min / 2000) * (min(2.5, dbpm / 1.5) + 0.25 * min(2.5, (48 * dws / max(gp * min, 1) - 0.05) / 0.023) + 0.25 * min(2.5, (36 * (stl + blk) / max(min, 1) - 1.8) / 0.7)) - 0.08 * max(0, usgp - 28)`;
   with Advanced Tracking Stats `+ seasonFraction * min(2.5, trkDef / 0.27)` (`TRACKING_WEIGHTS.def` 2 → 1, now on the capped
   z-score). Perimeter Defense's variant: steals count 1.75× in the steals + blocks part, weighted 0.4. Charges and matchup difficulty
   are not separate terms: charges are a tracking stat (NaN without tracking data, which would drop the player), and matchup
   difficulty is part of trkDef.
   - **Tracking defense checked.** Against the ratings composite (13 seasons with ratings, 1500+ minutes): trkDef r = 0.51-0.56, DWS
     0.60, DBPM 0.47. Of its parts, matchup difficulty tracks the ratings best (r 0.69; coaches put their best defenders on the best
     scorers, so it partly echoes the ratings rather than measuring results), contests 0.69, FG% allowed vs expected 0.36, on-off 0.35,
     rim FG% allowed vs expected 0.11 (noise). The rim and difficulty weights were swapped (0.2 / 0.1 → 0.1 / 0.2, `trackingAwards.ts`):
     r 0.56 → 0.62 on a recomputation, the top 5 by trkDef rank 17 → 16 by ratings on average. The FC from the first pass (31st in
     DBPM, 1st in trkDef) is not reproducible (the sim has changed since), but the pattern is: the top of trkDef is driven by on-off and
     matchup difficulty, which favor starters who guard stars, so a 1st place there is real but not proof of the best defender. With the
     cap and DBPM at full weight, trkDef alone no longer wins it: worst trkDef rank of a winner 6, worst DBPM rank 9.
   - **Not fully solved: stars.** In this sim the high-usage stars also lead DBPM, DWS and the on-court tracking terms, and most are good
     defenders by their ratings. The usage penalty keeps them out unless they lead the defense measures too: the 4 MVPs who still won
     DPOY were 1st in DBPM, top 4 in trkDef and 1st by ratings that season. Stronger penalties (0.1-0.12 a point over 25%) made DPOY =
     MVP 0 of 27 offline, but the winners' DBPM rank fell to a median of 9-15, no longer clearly elite, so they were not used. The price
     of the chosen one: winners' ratings rank 2.3 → 4.4 on average (median 1.5 → 2); one winner (a C, 7th in DBPM, 6th in trkDef) was
     29th by ratings.
5. **MVP.** `ewa / 44 + vorp / 32 + ws / 60 + min(1, gp * min / 2000) * bpm / 50 + 0.4 * seasonFraction * winp`. Halving win% changed
   no winner because EWA (PER volume, / 22) and the share of team WS dominated the old formula. Now EWA counts half, WS and BPM enter
   directly, and win% is worth 0.4 (a .700 team over a .500 one ≈ 2.5 VORP or 5 WS): the winner was in the top 3 by WS + BPM + VORP
   18/18 (13 times 1st); the 5 others were 2nd or 3rd on a better team. No winner on a sub-.500 team in any version (lowest .610); the
   sample has no star on a losing team close enough to test that edge. All-League uses the same formula.
6. **All-League.** A new team selection `"balanced"` (Award Settings: _Balanced (1-3 guards, 1-3 bigs)_): by score, skipping a player
   who would be a team's 4th true guard (PG, SG, G) or 4th big (FC, C), or would leave too few slots for its first guard or big. It is
   the default for an All-League award with the default formula and no team selection of its own (old leagues) and is stored on new
   leagues. Leagues created after the first pass stored `"gfc"` and keep it (it is a setting there now). Compared offline (17 seasons,
   current MVP formula): positionless VORP rank 11.4 with 7 four-guard and 13 big-less teams; "gfc" 14.5; balanced 11.8; "at most 2
   guards" variants 14.2. The NBA's positionless rule was not made the default because of those teams. Balanced still allows 3 PGs on a
   team (12 of 54): the sim's most valuable players are PGs (44% of the top 30 by VORP). **Why no pure SGs:** not the selection. SG is
   the label of the low-assist guards (2.2 assists a game; PG 6.7, G 3.4), who are lower-value players: SGs are 9% of 1500-minute
   players but 3% of the top 30 by VORP, so they get 6 of 270 slots in every version. The good shooting guards are labeled G or PG
   (position labels are not part of this audit).

`trackingAwards.calibration.test.ts` was re-run (2 seeds × 3 seasons, Advanced Tracking Stats on vs off on the same data): same
winner MVP 6/6, DPOY 4/6 (both changes to a big with trkDef 0.56 / 0.74; the earlier calibration at weight 1 had 19/24), ROY 6/6,
Sixth Man 5/6, Finals MVP 6/6, MIP 4/4.

Not done: Sixth Man (no finding), Finals/Semifinals MVP (unchanged), a final race snapshot when the regular season ends (item 9's
optional idea).
