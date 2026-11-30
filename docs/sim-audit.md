# Game simulation realism audit

How close is the basketball game sim (new-league defaults, every core sim feature on) to the modern NBA? This audit measures whole
seasons of new random-player leagues with the repo's harnesses and two new measurement scripts, and compares them with NBA reference
values. It does not change any game code. Ratings and traits are audited separately (`docs/ratings-audit-2.md`); where a sim problem is
driven by ratings (extreme superstars), this audit covers only how the sim turns those ratings into box scores.

**NBA reference values are approximate.** They are typical league values for the 2023-24 and 2024-25 regular seasons from memory of
Basketball-Reference, NBA.com stats, Synergy play types and Cleaning the Glass style zone splits, rounded and given as ranges where
seasons or sources differ. Treat them as targets to within about ±1 unit, not as exact values. No web source could be checked from the
audit machine. **The recommendations have since been applied: see Applied (2026-11-30).**

## Top 10 recommendations

| #   | Issue                                                                                                                                                                                         | Severity | Fix (short)                                                                                                                                                                                                  | Expected impact                                                                              | Risk   |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- | ------ |
| 1   | League efficiency is a 2010-era league: ORtg 105.9 vs NBA ~114.5-115.5, 103.7 pts vs ~114 ([A1](#a1-league-efficiency-is-about-9-points-per-100-low))                                         | High     | Re-fit the 2026/2025 Game Simulation presets on the current sim (`ERA_CAL=1`) and start new random-player leagues on the latest preset; stop re-centering features to the old totals                         | +8-9 pts and ORtg per team game; eFG%, 2P%, 3P%, TOV% into the NBA range                     | Medium |
| 2   | Too many blowouts, too few close games: mean margin 15.1 vs ~12, 20+ point games 30% vs ~18-20%, OT 2.8% vs ~6%, clutch games 22-28 per team vs ~35-45 ([B1](#b1-too-many-blowouts))          | High     | Cut per-game noise (14.5 pts within a fixed matchup vs ~12) where the Game Sim Fixes path adds it; add a modest score effect (leader letdown / trailer urgency); keep the stars of a trailing team in longer | Mean margin ~12-13, close games and clutch minutes up ~50%, Q3 leader wins ~80%              | Medium |
| 3   | Foul-outs ~3x the NBA: 290 a season (360 with League Eras off, 518 with the 2026 preset) vs ~100 ([C1](#c1-foul-outs-about-three-times-the-nba))                                              | High     | Give shooting fouls to the shooter's defender (matchup) instead of a fouling-composite draw, and make players in foul trouble foul less (stronger than the 0.8/0.5 multipliers)                              | ~100 foul-outs a season; star minutes steadier in close games                                | Low    |
| 4   | Play-type efficiency is flattened and partly inverted: cut 1.03 PPP vs ~1.28, post-up 0.72 vs ~0.97, putback 1.34 vs ~1.08 ([D1](#d1-play-type-points-per-possession))                        | Medium   | Replace the flat two-point make penalty (`PLAY_TYPES.make2` −0.042) with per-context make deltas (cuts/lobs and dunks up, putbacks down, post-ups up) and re-center                                          | Shot value hierarchy like the NBA's; offensive emphasis dials and coaching become meaningful | Medium |
| 5   | Superstar box scores have no ceiling: league-leading PER ~40 (NBA ~31), 8 players at PER 30+ (NBA 1-3); in a 10-season long run PER 52-68 and 44-46 ppg seasons ([E1](#e1-superstar-ceiling)) | High     | Make Star & Clutch's attention-by-load grow with the shooter's edge over the league (diminishing returns above ~0.75 composite), cap usage near 38%; coordinate with the ratings audit on ovr 95+ players    | PER/BPM leaders in the NBA range even with an ovr 95+ player                                 | Medium |
| 6   | Turnovers high: TOV% 15.2 vs ~12.5-13 ([A2](#a2-turnovers))                                                                                                                                   | Medium   | `REALISTIC_TOV` scale 0.875 → ~0.78 (keep the steal share), or the re-fitted preset's `turnoverFactor`                                                                                                       | +2 possessions with a shot, ~+2.5 pts                                                        | Low    |
| 7   | And-ones ~3.4 per team game vs ~1.5-2 ([A3](#a3-and-ones-and-free-throw-mix))                                                                                                                 | Medium   | At-rim `probAndOne` 0.25 → ~0.13, give the free throws back as two-shot fouls on misses                                                                                                                      | FTA mix NBA-like; at-rim shot value right                                                    | Low    |
| 8   | Multi-season harness results all share one League Eras path (test leagues have salt 0), and Eras' bounds allow non-modern box scores (ORB 7.3/g) ([F1](#f1-league-eras-and-harness-salt))     | Medium   | Harnesses: per-seed `leagueSalt` or Eras off; Eras: narrow `orbFactor` to ±10% and pace to ±5%                                                                                                               | Trustworthy long-run measurements; no 7-ORB seasons                                          | Low    |
| 9   | Home court a little strong: 56.5% home wins, +3.3 margin (58-59% / +3.6-4.1 with Eras off or the preset) vs NBA ~54-55% / +2-2.5 ([B3](#b3-home-court))                                       | Low      | `homeCourtAdvantage` default 1 → ~0.7 (or shrink the crowd part)                                                                                                                                             | ~55% home wins                                                                               | Low    |
| 10  | Minutes too flat at the top: 2.7 players a season at 36+ mpg (NBA ~8-12), 23 at 34+ (NBA ~35-40), bench 89 min a team game (37%, NBA ~33-35%) ([C2](#c2-minutes-and-rotations))               | Low      | Raise the top-3 tip-off plan ~1.5 min each, and let fewer games reach garbage time (follows from #2)                                                                                                         | NBA-like minutes leaders; stars' totals up a little                                          | Low    |

## Applied (2026-11-30)

All ten recommendations were applied, then calibrated together with ratings audit 2's sim changes (`docs/ratings-audit-2.md`, Applied).
Code: `simSettings.ts` (`SIM_FIX_SCORE`, `SIM_FIX_FOULS`, `SIM_FIX_AND_ONE`, `SIM_FIX_STRENGTH_GAP`), `realisticPlayTypes.ts`, `shotZones.ts`,
`starClutch.ts`, `realisticTurnovers.ts`, `rotationPlanner.ts`, `leagueEras/index.ts`, `common/gameSimPresets.ts`, `worker/views/newLeague.ts`
and `defaultGameAttributes.ts` (`NEW_LEAGUE_HOME_COURT`). Summary in `docs/native-features.md` ("Sim audit and ratings audit 2 changes").

| #   | Status      | What was done                                                                                                                                                                                                                                                                                                      | Measured result (target)                                                                                             |
| --- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| 1   | **Partial** | New basketball leagues start on the latest preset. `ERA_CAL` was re-run but its preview-game fit is biased against whole seasons (its 2026 fit played ORtg 102 in `simAudit`), so the 2026 preset was fit by hand on whole seasons and every other season scaled by 2026's per-knob ratio: not a per-season re-fit | ORtg 113.9 (114-115), pts 112.4 (113-114), TS% 57.6 (57.5-58), 2P% 54.1 (54-55), 3P% 36.5 (~36.3), dunks 85.5% (~90) |
| 2   | Done        | Leader letdown / trailer press on the make (2nd half, from 3, span 10, 0.035); only the leader rests its stars; `SIM_FIX_STRENGTH_GAP.k` 0.0023 → 0.0015                                                                                                                                                           | mean margin 12.6 (~12), 20+ 20.3% (18-20), 30+ 6.4% (5-6), Q3 leader 84.5% (78-80: missed), OT 3.7% (~6: missed)     |
| 3   | Done        | Shooting fouls to the shooter's assignment (p 0.6); 2 / 1 fouls from fouling out × 0.4 / × 0.2 on every foul he can be charged with                                                                                                                                                                                | foul-outs 112 a season (80-120)                                                                                      |
| 4   | Done        | Per-context make deltas on top of `make2` (off a pass +0.07, transition +0.05, post +0.06, putback −0.10); dunk make shift 0.30                                                                                                                                                                                    | PPP cut 1.16 (~1.25), post 0.87 (~0.95), putback 1.21 (~1.1), roll 1.10, transition 1.11                             |
| 5   | **Partial** | Attention × 1 + 0.05 × (ovr − defense mean ovr − 5) (the help defense's knees on rim/mid/post makes already existed); no separate usage cap (a tighter `SHOT_SHARE.attnShare` was tried and raised league scoring)                                                                                                 | PER leader 34.9 (~31: missed), players at PER 30+ 4.2 (1-3: missed); long run's best PER 33-45 (was 48-68)           |
| 6   | Done        | `tovMult` 0.875 → 0.78, steal share × 1.36, preset `turnoverFactor` 0.9                                                                                                                                                                                                                                            | TOV% 12.3 (12.5-13)                                                                                                  |
| 7   | Done        | And-one chance × 0.38 rim / × 0.40 post, misses fouled × 1.2                                                                                                                                                                                                                                                       | 1.78 and-ones a team game (1.5-2); FTA/FGA .263                                                                      |
| 8   | Done        | Per-seed league salt in six harnesses; Eras pace ±5%, ORB ±10%                                                                                                                                                                                                                                                     | long run pace 95.2-100.3, ORB 10.3-12.1 a game                                                                       |
| 9   | Done        | New basketball leagues `homeCourtAdvantage` 0.7 (stock default stays 1)                                                                                                                                                                                                                                            | home win% 54.5, margin +1.8 (54-55, +2-2.5)                                                                          |
| 10  | Done        | Minutes plan 40.5 / 38.5 / 35.5 / 32 / 29 / 21 / 17.5 / 13.5 / 9.5 / 3                                                                                                                                                                                                                                             | 8.8 players at 36+ mpg (8-12), 36.5 at 34+ (35-40), bench 86.1 min (~80: missed)                                     |

**Before / after** (`simAudit.script.test.ts`, seeds 2, 3, 4 × 3 seasons, seasons 2-3 of each (6 league-seasons), each seed with its own
league salt; "before" is the code at `7befcb9` with the same harness, so it differs a little from the table above, which had salt 0):

| stat                                | before               | after                | NBA target                       |
| ----------------------------------- | -------------------- | -------------------- | -------------------------------- |
| pace / ORtg / pts                   | 99.3 / 104.4 / 104.0 | 98.3 / 113.9 / 112.4 | 98.5-99.5 / 114-115 / 113-114    |
| FG% / eFG% / TS%                    | 44.5 / 51.3 / 54.4   | 47.2 / 54.3 / 57.6   | 46.5-47.5 / 54-55 / 57.5-58      |
| 2P% / 3P% / 3PA rate                | 51.2 / 34.2 / 39.5   | 54.1 / 36.5 / 39.3   | 54-55 / ~36.3 / 39.5-42          |
| FTA / FTA per FGA                   | 19.6 / .226          | 23.0 / .263          | 21.5-22 / .24-.26                |
| TOV / TOV%                          | 15.3 / 15.4          | 12.1 / 12.3          | 13-14 / 12.5-13                  |
| ORB / ORB%                          | 11.2 / 25.3          | 11.0 / 25.9          | 10.5-11.5 / 24-26                |
| rim / dunk / post FG%               | 62.4 / 71.1 / 37.1   | 67.4 / 85.5 / 45.8   | 65-66 / ~90 / 47-49              |
| and-ones per team game              | 3.3                  | 1.8                  | 1.5-2                            |
| home win% / margin                  | 56.6 / +3.2          | 54.5 / +1.8          | 54-55 / +2-2.5                   |
| OT games                            | 3.0%                 | 3.7%                 | ~6%                              |
| mean margin / margin SD             | 15.0 / 18.4          | 12.6 / 15.7          | ~12 / ~15                        |
| games by 20+ / 30+                  | 29.0% / 11.2%        | 20.3% / 6.4%         | 18-20% / 5-6%                    |
| leader after 3Q wins                | 86.5%                | 84.5%                | 78-80%                           |
| foul-outs per season                | 295                  | 112                  | 80-120                           |
| 40 / 50-point games per season      | 133 / 11             | 244 / 29             | 110-140 / 10-15                  |
| PER leader / players at PER 30+     | 38.0 / 5.5           | 34.9 / 4.2           | ~31 / 1-3                        |
| BPM leader / players at BPM 8+      | 18.7 / 15            | 18.4 / 17            | 12-13.5 / 6-10                   |
| players at 36+ / 34+ mpg, bench min | 3.0 / 22.5 / 88.8    | 8.8 / 36.5 / 86.1    | 8-12 / 35-40 / ~80               |
| win% SD / MOV SD                    | .159 / 7.0           | .151 / 5.7           | .15-.16 / 6.5-7                  |
| play-type PPP cut / post / putback  | 1.02 / 0.70 / 1.32   | 1.16 / 0.87 / 1.21   | 1.25-1.32 / 0.95-1.0 / 1.05-1.12 |

Other final checks: **gameNoise** (15 pairs × 30 neutral games) margin noise SD 14.45 → **11.65** (NBA ~11-12), OT 5.3% at a neutral site;
**longRun** (seed 1, 10 seasons, League Eras on): points 113.4-118.3 every season, pace 95.2-100.3, ORB 10.3-12.1, home win% 52.8-58.1%,
mean ovr 49.5-51.1 and top-10 ovr 76.5-79.5 (no drift; the best player 83-88 every season, was 97-100), BEST lines PER 32.9-45.0;
**starCalibration** (2 leagues, season 1): PER leaders 38.2 / 36.5, typical top-3-10 scorer PER 30.7; **threeGradient** (seed 1, 2 seasons):
corr(tp, 3P%) .40, corr(fg, mid FG%) .63.

Not reached and why: OT (3.7%, the extra noise is gone, so the remaining gap is late-game decisions, B2), the Q3 leader (84.5%: a stronger
score effect flattened the team spread below the NBA's), the superstar ceiling (PER 35, the best seasons 40-45) and 40-point games (the
league scores ~8 points more than before). The 2-point and 3-point levels come from the preset, which was fit by hand on 8 league-seasons:
re-check with `simAudit` after further sim changes; `eraPresetCalibration.script.test.ts` needs to play whole seasons before its fits can
be trusted again.

## Measured vs NBA

"Defaults" is the steady state of new random-player leagues with the new-league defaults (every core sim feature, League Eras on):
seeds 2, 3, 4, seasons 2 and 3 of each (6 league-seasons, 7,380 regular season games; the first season of a new league scores 3-5
points more, before injuries pile up and the first era step). "Eras off" is seed 5, 2 seasons, `featureLeagueEras: false`. "+2026
preset" is the same seed with Eras off and the Settings preset for 2026 (`gameSimPresets[2026]`). All per team game, regular season.

| stat                                                                    | defaults                     | Eras off                       | +2026 preset             | NBA (approx., 2023-25)                            | verdict                |
| ----------------------------------------------------------------------- | ---------------------------- | ------------------------------ | ------------------------ | ------------------------------------------------- | ---------------------- |
| pace (poss / 48)                                                        | 97.6                         | 100.4                          | 101.9                    | 98.5-99.5                                         | ok                     |
| ORtg (pts / 100 poss)                                                   | **105.9**                    | 105.2                          | 109.8                    | 114.5-115.5                                       | **low**                |
| points                                                                  | **103.7**                    | 106.0                          | 112.3                    | 113.5-114.5                                       | **low**                |
| FG% / eFG% / TS%                                                        | 45.3 / 52.2 / 55.5           | 44.9 / 51.5 / 55.0             | 46.2 / 53.1 / 56.7       | 46.5-47.5 / 54-55 / 57.5-58                       | **low**                |
| 2P%                                                                     | **52.0**                     | 51.7                           | 53.9                     | 54-55                                             | **low**                |
| 3PA / 3PA rate                                                          | 33.4 / 39.4%                 | 33.9 / 38.9%                   | 35.3 / 39.8%             | 35-37.5 / 39.5-42%                                | ok (slightly low)      |
| 3P%                                                                     | **35.0**                     | 34.1                           | 34.5                     | 36.0-36.6                                         | **low**                |
| FTA / FTA per FGA / FT%                                                 | 19.8 / .233 / 77.3           | 21.2 / .244 / 77.2             | 23.9 / .271 / 76.6       | 21.5-22 / .24-.25 / 78-78.5                       | ok                     |
| TOV / TOV%                                                              | 14.9 / **15.2**              | 15.2 / 15.1                    | 14.8 / 14.5              | 13-14 / 12.5-13                                   | **high**               |
| ORB / ORB%                                                              | 10.4 / 24.6                  | 10.8 / 24.5                    | 11.6 / 26.3              | 10.5-11.5 / 24-25.5                               | ok                     |
| AST / AST per FGM                                                       | 25.3 / 65.9%                 | 25.7 / 65.8%                   | 27.1 / 66.1%             | 26.5-27 / 61-64%                                  | ok (share a bit high)  |
| STL / BLK / PF                                                          | 6.9 / 5.0 / 18.3             | 7.3 / 5.0 / 19.3               | 7.7 / 5.0 / 21.3         | 7.5-8.2 / 5.0 / 18.5-19.5                         | ok                     |
| and-ones                                                                | **3.4**                      | 3.6                            | 4.1                      | ~1.5-2 (low confidence)                           | **high**               |
| shot mix: rim / paint-mid / long 2 / 3 (% FGA)                          | 31.4 / 14.5 / 14.7 / 39.4    | ~same                          | ~same                    | ~31-33 / ~14-16 / ~12-13 / 39.5-42                | ok                     |
| rim FG% (with putbacks) / dunk / layup                                  | 62.8 / **71.3** / 58.3       | 62.9 / 71.5 / 58.4             | 65.4 / 74.2 / 61.2       | ~65-66 / ~90 / ~57-60                             | dunks **low**          |
| post-up FG% / short mid & floater / long 2                              | **37.4** / 40.8 / 40.6       | 38.1 / 40.9 / 40.7             | 40.1 / 42.2 / 42.4       | ~47-49 / ~43-44 / ~41-42                          | post **low**           |
| corner 3: share of FGA / 3P% (of 3PA: 26%)                              | 10.1 / 37.9                  | 10.3 / 37.3                    | 10.5 / 37.7              | ~9-10 / ~38.5-39 (~25%)                           | ok                     |
| above-the-break 3: share / 3P%                                          | 29.3 / 34.0                  | 28.8 / 33.0                    | 29.3 / 33.4              | ~30-32 / ~35-35.5                                 | 3P% low                |
| catch-and-shoot share of 3PA / C&S 3P% / pull-up                        | 67.9 / 36.3 / 32.4           | 68.9 / 35.0 / 32.3             | 69.3 / 35.6 / 32.2       | ~65-70 / ~37-38 / ~33-34                          | ok                     |
| assisted share of makes: rim / mid / three                              | 64.5 / 62-68 / 70.3          | ~same                          | ~same                    | ~55-60 / ~40-45 / ~80                             | mid high, three low    |
| home win% / home margin                                                 | 56.5 / +3.3                  | 58.6 / +4.1                    | 58.0 / +3.6              | 54-55 / +2-2.5                                    | a bit high             |
| overtime games                                                          | **2.8%**                     | 3.0%                           | 3.4%                     | ~6%                                               | **low**                |
| mean abs margin / margin SD                                             | **15.1** / 18.4              | 15.5 / 18.6                    | 14.9 / 18.2              | ~12-12.5 / ~15                                    | **high**               |
| games by 3 or less / 5 or less                                          | 14.2% / 20.8%                | 12.4 / 19.0                    | 14.9 / 21.6              | ~13-15% / ~22-25%                                 | slightly low           |
| games by 20+ / 30+                                                      | **29.8% / 11.2%**            | 30.5 / 12.9                    | 28.8 / 10.4              | ~18-20% / ~5-6%                                   | **high**               |
| team points SD within a season                                          | 15.1                         | 14.3                           | 14.3                     | ~12.5-13.5                                        | high                   |
| leader after 3 quarters wins / 15+ ahead wins                           | **87.0% / 99.0%**            | 86.7 / 98.7                    | 84.7 / 98.9              | ~78-80% / ~96-97%                                 | **too safe**           |
| winner trailed by 15+ / 20+ at some point                               | 7.1% / 1.8%                  | 6.8 / 2.2                      | 8.8 / 2.2                | ~9-11% / ~3%                                      | comebacks rare         |
| lead changes per game / biggest lead (mean)                             | 5.8 / 22.6                   | 5.6 / 23.1                     | 6.3 / ~22                | ~7-9 / ~16-18                                     | low / high             |
| clutch games per team (last 5 min within 5)                             | 22-28 (long run)             |                                |                          | ~35-45                                            | **low**                |
| timeouts per team game                                                  | 3.2                          | 3.1                            |                          | most of 7 (~5-6)                                  | low                    |
| technicals / flagrants / ejections per game                             | 0.46 / 0.09 / 0.011          | 0.45 / 0.11 / 0.011            |                          | ~0.8-1.0 / ~0.1 / ~0.03-0.05                      | techs low              |
| foul-outs per season (30 teams)                                         | **290**                      | 357                            | 518                      | ~80-120                                           | **high**               |
| 40 / 50 / 60-point games per season                                     | 161 / 18 / 1.0               | 166 / 13 / 0                   | 227 / 23 / 2             | ~110-140 / ~10-15 / ~1-2                          | 40s and 50s a bit high |
| triple-doubles per season                                               | 102                          | 104                            | 105                      | ~120-150                                          | slightly low           |
| 20-rebound / 15-assist / 5-steal / 5-block games                        | 114 / 56 / 116 / 158         | 104 / 23 / 119 / 157           |                          | ~50-80 / ~35-60 / ~50-70 / ~120-150               | reb and steals high    |
| PER leader / players at PER 30+ / 25+ (500+ min)                        | **39.7 / 8.0** / 19          | 36.6 / 6.5 / 14.5              | 34.6 / 7 / 12            | ~31-32 / 1-3 / ~10-14                             | **high**               |
| BPM leader / players at BPM 8+                                          | **18.3 / 18**                | 16.6 / 14.5                    | 16.0 / 13.5              | ~12-13.5 / ~6-10                                  | **high**               |
| PPG leader / 10th / players at 30+ / 25+ / 20+                          | 32.7 / 25.4 / 1.2 / 9.8 / 30 | 32.2 / – / 2 / 9 / 30.5        | 32.8 / – / 2.5 / 11 / 32 | ~33-34 / ~26 / 2-4 / 15-20 / 40-45                | top ok, middle thin    |
| usage max / p90 (500+ min) / TS% SD                                     | 39.9 / 28.3 / 5.5            | 38.0 / 28.6 / 4.5              | 37.5 / – / –             | ~36-38 / ~28 / ~5                                 | ok                     |
| starters' mpg / bench min per team game                                 | 30.2 / 89                    | 30.1 / 90                      | 30.1 / –                 | ~31-32 / ~78-82                                   | slightly flat          |
| players at 36+ / 34+ mpg (40+ gp)                                       | 2.7 / 23                     | 3.5 / 20.5                     |                          | ~8-12 / ~35-40                                    | low                    |
| in-game injuries per team game / injuries per team-season / mean length | 0.38 / 32.7 / –              | 0.38 / 32.7 / 7.9 g (median 6) | 0.39 / 34.4 / 7.9        | (by design, see Injury rate)                      | ok                     |
| games missed per team / injuries of 40+ games per season                | 146 / –                      | 142 / 12                       | 153 / 13.5               | ~170 (late 2010s) to 300+ (2024-25, all absences) | ok (long ones rare?)   |
| win% SD / 60-win / 20-win teams per season                              | .162 / 2.8 / 1.5             | .162 / 2.0 / 2.5               | .144                     | ~.15-.16 / 1-2 / 1-3                              | ok                     |
| playoff series won by the worse seed / sweeps                           | 31% / 37%                    | 37% / 20%                      |                          | ~25-30% / ~20-25%                                 | ok / sweeps high       |
| playoff mean margin / playoff home win%                                 | 17.5 / 61.6%                 | –                              | 18.4 / 60.2%             | ~11-13 / ~57-60%                                  | margins high           |
| back-to-back win% (2nd night) / vs a rested team                        | 44.7% / 43.5%                | 45.3 / 44.3                    | 45.3 / 44.2              | ~44-46% / ~41-44%                                 | ok                     |

Play types (Advanced Tracking Stats classifier, defaults, share of play-type possessions / points per possession):

| play type        | sim share | sim PPP  | NBA share (approx.) | NBA PPP (approx.) |
| ---------------- | --------- | -------- | ------------------- | ----------------- |
| P&R ball handler | 19.6%     | 0.90     | 16-19%              | 0.92-0.96         |
| P&R roll man     | 6.8%      | 1.04     | 6-8%                | 1.10-1.15         |
| isolation        | 7.5%      | 0.91     | 6-8%                | 0.92-0.98         |
| post-up          | 3.7%      | **0.72** | 4-5%                | 0.95-1.00         |
| spot-up          | **26.3%** | 0.91     | 20-23%              | 0.98-1.03         |
| cut              | 7.9%      | **1.03** | 6-8%                | 1.25-1.32         |
| off screen       | 5.1%      | 0.83     | 4-5%                | 0.95-1.00         |
| handoff          | 4.8%      | 0.84     | 4-5%                | 0.92-0.98         |
| transition       | 13.7%     | 1.05     | 15-17%              | 1.10-1.15         |
| putback          | 4.7%      | **1.34** | 5-6%                | 1.05-1.12         |

## How it was measured

- **`simAudit.script.test.ts`** (new, `src/worker/core/GameSim.basketball/`): whole seasons (regular season, playoffs, offseason) of new
  random leagues with `getDefaultSettings()` (spectator). It only observes: it wraps `GameSim.run`, `recordStat`, `doFg` and
  `PlayByPlayLogger.logEvent` (counting every event type, played or not) and draws no random numbers. One JSON line per season: league
  team stats and zones, sub-zones, play types and assisted shares (the `adv` arrays), margins, biggest leads, comebacks, quarter
  scoring, late fouling and timeouts, and-ones, box score extremes, minutes by rank, the player distributions (usage computed from the
  rows, TS%, PER, BPM), injuries, team spread, playoff series and back-to-backs, plus the season's tendency settings. Runs: seeds 2-4 ×
  3 seasons (defaults), seed 5 × 2 (Eras off), seed 5 × 2 (Eras off + 2026 preset), seed 6 × 2 (Eras on, to read the era steps).
  `SIM_AUDIT=1 SIM_AUDIT_SEEDS=2,3,4 SIM_AUDIT_SEASONS=3 SIM_AUDIT_OUT=/tmp/audit.jsonl npx vitest run --project basketball --maxWorkers=1 <file>`
- **`gameNoise.script.test.ts`** (new, `src/test/parity/`): 15 fixed pairs of teams × 30 neutral-site games each (no injuries), so the
  within-pair margin SD is the sim's pure game noise; configs switch settings or `simSettings.ts` constants in-process.
  `RUN_NOISE=1 npx vitest run --project basketball --maxWorkers=1 --silent=false <file>` (`NOISE_CONFIGS`, `NOISE_PAIRS`, `NOISE_REPS`).
- **Existing harnesses:** `longRun.script.test.ts` (`LONG_RUN_CONFIG=defaults`, seed 1, 10 seasons: league averages, `ADV`
  play-type lines, `BALANCE` PER/BPM leaders and clutch games, `BEST` lines), `coachImpact.script.test.ts` (60 rosters × 2,400 games),
  `marginSlope.script.test.ts` (2 seeds × 500 games), `endgame.script.test.ts` (1 league, 150 games per config; too small to quote
  beyond direction). Calibration tables already in `docs/native-features.md` (threeGradient, starCalibration, simCalibration, the play
  type and turnover tables) were read for context and are cited where used.
- The machine was shared and busy, so runs were kept to about 30 league-seasons in total. Season-level sampling error: about ±0.5
  points per team game, ±1.5 points of home win%, ±1 point of OT%, ±0.5 margin noise SD.

## A. League team stats

### A1. League efficiency is about 9 points per 100 low

- **Evidence:** ORtg 105.9, points 103.7, eFG% 52.2, 2P% 52.0, 3P% 35.0, TOV% 15.2 in the steady state (table). The first season of a
  new league is a little better (ORtg 105.5-108.6, 106-110 pts). With League Eras off ORtg is 105.2. Even with the Settings preset for
  2026 (which `docs/native-features.md` reports at 114.4 pts in `threeGradient`) it is 109.8 ORtg / 112.3 pts in this run: the preset
  was fit on an earlier sim and is now stale (its header says to re-run it after sim changes).
- **Why:** new random-player leagues start on the stock tendency factors (`pace` 100, every `*Factor` 1; `views/newLeague.ts` reads
  `defaultGameAttributes`), and the fork's features were calibrated to keep league totals where they were ("re-centering"): e.g.
  `PLAY_TYPES.make2 = -0.042` on every two (`realisticPlayTypes.ts`), `SIM_FIX_MID_RANGE.intercept` 0.327, `PROFILE_LEAGUE_MAKE`
  −0.7 points on every shot (Shot Profiles), `momOffset`, contest `makeOffset`. Each step held the stock BBGM level (ORtg ~106, a
  2010-11 NBA), so the shot volumes are modern (39% threes) while the efficiency is not.
- **Fix:** (1) re-run `ERA_CAL=1 eraPresetCalibration.script.test.ts` for 2024-2026 on the current sim; (2) start new random-player
  leagues on the latest season's preset (the New League page's defaults, `getDefaultSettings`), or move the fitted factors into the
  sim's constants so the factors stay 1; (3) in future calibrations, center to the NBA target instead of "where it was".
- **Impact:** +8-9 points per team game (2P% +2.5, 3P% +1.3, TOV% −2.3). Everything downstream (PER, records, milestones, contracts by
  stats) moves up with it.
- **Risk:** medium. Every calibration table in `docs/native-features.md` was made at the old level; the stat-based features (awards
  formulas, records book, Hall of Fame thresholds, newspaper "career high" lines) assume ~105-110 pts. Existing leagues keep their stored
  factors, so only new leagues change.

### A2. Turnovers

- **Evidence:** 14.9 TOV and 15.2 TOV% (NBA ~13-14 and ~12.5-13). Realistic Turnovers already cut the chance × 0.875 from 16.7; the 2026
  preset's `turnoverFactor` 0.945 gets to 14.5%. Steals 6.9 a game are a little low (NBA 7.5-8.2), so the live-ball share is fine.
- **Fix:** `realisticTurnovers.ts` scale 0.875 → ~0.78 with the steal share × ~1.2 (steals per game stay), or rely on #1's re-fit.
- **Impact:** ~+2 shots a game, +2.5 points. **Risk:** low (one constant, existing calibration script `RT_CAL=1`).

### A3. And-ones and free throw mix

- **Evidence:** 3.4 and-ones per team game (counted at `doFg(…, andOne = true)`); 3.6 with Eras off, 4.1 with the preset's foul rate.
  NBA counts are roughly 1.5-2 (low confidence: no source checked). FTA in total is right (19.8-21.2), so the two-shot fouls on misses
  are correspondingly rare.
- **Why:** `getShotInfo` sets `probAndOne = 0.25` on every made drive (× the foul factors), 0.15 on post-ups.
- **Fix:** at-rim `probAndOne` ~0.13, post ~0.08, and raise `probMissAndFoul` so FTA per FGA stays put.
- **Impact:** fewer 3-point plays at the rim, more 2-shot trips; rim shot value a little lower, matching the NBA. **Risk:** low.

### A4. Shot zones

- **Mix** is NBA-like (rim 31%, paint mid 14.5%, long two 14.7%, threes 39.4%, corner threes 26% of threes).
- **Efficiency by zone is low except the corner:** dunks 71% (NBA ~90%), post-ups 37% (NBA post-up FG% ~47-49%), floaters/short 41%
  (~43-44%), above-the-break threes 34.0% (~35-35.5%). Dunks: the sub-zone is drawn after the make (`shotZones.ts` `pickShotZone`) with a
  +0.14 make shift vs a layup (`SZ.dunkMake`), so a "dunk" is mostly a relabeled layup. Post-ups: `SIM_FIX_LOW_POST` 0.193 + 0.6 ×
  composite minus `make2`.
- **Fix:** `SZ.dunkMake` ~0.30 (re-center with `rimRef`) and draw the dunk share before the make so a dunk is a better shot, not a
  label; post-ups see D1. **Risk:** low (dunk share 5.7% of FGA is NBA-like, so the league rim FG% barely moves).

### A5. Assisted shares

- **Evidence:** 64.5% of rim makes, 62-68% of mid-range makes and 70.3% of made threes are assisted (NBA roughly 55-60%, 40-45% and 80%).
  AST per FGM 65.9% (NBA 61-64%).
- **Why:** Realistic Play Types multiplies the assisted chance × 1.6 and self-created twos × 1.55 to keep league assists where they
  were after self-creation was added (`PLAY_TYPES.ast`, `astSelfTwo`), which lands on twos, while self-created threes are × 0.92.
- **Fix:** move assist mass from self-created twos (`astSelfTwo` 1.55 → ~1.1) to threes (`astSelfThree` 0.92 → 1, catch-and-shoot
  threes' assisted chance up), keeping total assists. **Risk:** low; touches the play-type classifier's reading (self-created twos with
  an assist are P&R).

## B. Game flow and outcomes

### B1. Too many blowouts

- **Evidence:** mean absolute margin 15.1 (NBA ~12-12.5), margin SD 18.4 (~15), 20+ point games 29.8% (~18-20%), 30+ 11.2% (~5-6%),
  team points SD 15.1 (~13), biggest lead per game 22.6, the team leading after three quarters wins 87% (~78-80%) and 99% when 15+ up.
  Clutch games per team 22-28 a season (long run `BALANCE` lines; Star & Clutch Calibration's own table has 28.7 vs NBA ~35-45), clutch
  minutes 2.0-2.7% of all minutes. Playoff games: mean margin 17.5, 37% of series are sweeps.
- **Team spread is not the cause:** win% SD .162, MOV SD 6.95 (NBA ~.15-.16 and ~6.5-7). Pure game noise is: in `gameNoise` the same two
  teams at a neutral site, no injuries, have a margin SD of **14.45** (NBA: the SD of a game's margin around what the two teams' strength
  predicts is about 11-12). In-season (injuries, rest, back-to-backs) it is ~15.6.
- **Which part adds noise** (`gameNoise`, 450 games per config, SE about ±0.5):

  | config                                              | margin noise SD       | OT%             | 20+ margin |
  | --------------------------------------------------- | --------------------- | --------------- | ---------- |
  | defaults                                            | 14.45                 | 2.7             | 18.7%      |
  | Game Sim Fixes off (`simFixes: false`)              | **12.71**             | 2.4             | 17.6%      |
  | every sim extra off (stock BBGM)                    | 13.14                 | 6.4             | 15.8%      |
  | End-of-game intelligence off                        | 14.72                 | 4.0             | 22.0%      |
  | Shot Share Model off / Star & Clutch off            | 15.11 / 14.98         | 2.7 / 2.4       | 24% / 24%  |
  | realistic possessions / rotations / traits off      | 15.14 / 13.89 / 14.11 | 2.9 / 3.8 / 3.1 |            |
  | momentum off (`momBump` 0) / contest make shifts 0  | 14.77 / 14.87         |                 |            |
  | garbage time off / score-based minutes off          | 14.96 / **13.66**     |                 |            |
  | stock fatigue split (`def`/`off` 1) / no break rest | **13.82** / 14.06     |                 |            |

  Only the Game Sim Fixes path moves it clearly (−1.7, about 7 points in quadrature). Inside it, momentum, contest levels and garbage
  time are not the source; the second-half minutes-by-score rule (`SIM_FIX_FATIGUE.close/blowout`) and the defense-first fatigue split
  each take off ~0.6-0.8, the rest is spread thin. (Coaching adjustments could not be tested this way: the harness doesn't apply coaching
  systems, so those configs matched the defaults exactly.)

- **Missing score effects:** the trailing team's boost is `perfFactor = 1 − 0.1 tanh(diff / 60)` (`SIM_FIX_PERF_FACTOR`, stock 0.2): 3%
  at a 20-point deficit. In the NBA leads shrink measurably (leaders ease up and run clock, trailing teams press and shoot more threes),
  which is why 87% → ~79% for the Q3 leader. The minutes-by-score rule cuts both teams' stars from a 14-point margin, so the trailing
  team gives up before garbage time.
- **Fix:** (1) trailing team's stars stay on plan until garbage time (apply `blowout` only to the leader); (2) a leader letdown /
  trailer urgency term on make probability and pace, e.g. `SIM_FIX_PERF_FACTOR` 0.2 with `tanh(diff / 30)`, or explicitly: the leader by
  12+ slows down and loses ~1-2 points per 100, the trailer takes more threes; (3) re-measure with `gameNoise` and trim whichever Game Sim
  Fixes pieces still add noise; (4) re-tune `SIM_FIX_STRENGTH_GAP.k` so win% SD stays ~.15-.16.
- **Impact:** mean margin ~12-13, 20+ games ~20%, ~35+ clutch games per team, more comebacks; awards that read clutch stats get more
  data. **Risk:** medium: parity, clutch and star calibrations were all fit with the current flow.

### B2. Overtime and end of game

- **Evidence:** OT in 2.8% of games (NBA ~6%). Stock BBGM in the same harness makes 6.4%, End-of-game intelligence off 4.0%. The NBA's
  tie spike comes from end-game play (holding for the last shot when tied, playing for the tie when down 2-3, fouling up 3, which
  the sim does: "up 3 on defense, 7 s or less" wins 100% in `endgame.script`). Late fouling by trailing teams is 0.35-0.38 fouls per
  game in the last minute (both teams); late timeouts 0.9-1.0 per game; game-winning or tying shots in 8% of games.
- **Likely cause:** the extra noise (B1) spreads final margins, and the late-game isolation (62% clear-outs for the closer, FG% .362) makes
  a trailing team's last shot less likely to tie. **Fix:** after B1, check `lateIso` with `LATE_ISO=1` and make the tie-or-win decision
  when down 2 (two vs three) depend on time and the shooters; target OT ~5-6%. **Risk:** low.

### B3. Home court

- **Evidence:** 56.5% home wins and +3.3 points (Eras off 58.6% / +4.1, preset 58.0% / +3.6), playoffs 60-62%. NBA ~54-55% and +2-2.5
  in recent seasons (playoffs a bit more).
- **Fix:** `homeCourtAdvantage` default 1 → ~0.7 for new leagues (Load, fatigue & venue splits it into base, crowd and referees; the
  crowd's playoff × 1.5 can stay). **Impact:** ~55%. **Risk:** low.

### B4. Rest, fatigue and travel

- Back-to-back teams win 44.7% (43.5% against a rested team), with 14 back-to-backs per team on the realistic schedule: NBA-like
  (~44-46%, ~41-44%). No change needed. (The first season of each league showed 50% in one seed: noise.)

### B5. Coaching and matchups

- An elite head coach is worth **+4.1 wins per 82 (SE 0.9)** over a poor one on the same roster (`coachImpact`, 60 rosters); team net
  rating SD 5.8 without systems, 6.7 with them. Within the usual estimates of coaching value (a few wins). Systems change the style
  spread realistically (`docs/native-features.md`). No change needed; keep the sanity check when B1 changes the flow.
- Margin per team ovr point: 0.38 a season (0.41 in single neutral games, `marginSlope`); win% SD .162. Fine.

## C. Box score distributions

### C1. Foul-outs about three times the NBA

- **Evidence:** 290 a season (0.24 a game) in the steady state, 357 with Eras off, 518 with the 2026 preset (its `foulRateFactor` 1.1);
  a player with 5+ fouls in 0.5-0.6 of team games. NBA: roughly 80-120 disqualifications a season. Team fouls (18.3-19.3) are right, so
  it's who commits them. The long run also logs 6 players with 7-8 fouls on teams that had 2-3 players foul out (allowed by the no-eligible-substitute rule).
- **Why:** `doPf` picks the fouler with `pickPlayer("fouling", t, 1)`: the fouling composite (`[50, hgt, diq, spd]` × `[3, 1, −1, −1]`)
  of the five, regardless of whom the play is on, so slow, tall players foul on every kind of play. Foul trouble only multiplies the
  weight by 0.8 at the period's limit − 1 and 0.5 at the limit (`ratingArray`), and Realistic Rotations brings a 5-foul player back for
  the last 5 minutes.
- **Fix:** shooting fouls go to the shooter's defender (Matchup Defense's `defenderOf`) with probability ~0.6, else the composite draw;
  a player at 4 fouls × 0.6 and at 5 fouls × 0.35 on any foul (playing careful), stacked with the existing period factor.
- **Impact:** ~100-130 foul-outs; bigs' fouls per 36 a little lower, perimeter defenders' higher. **Risk:** low (who fouls, not how
  often; FTA unchanged).

### C2. Minutes and rotations

- **Evidence:** per team game by rank 37.1 / 34.3 / 31.6 / 28.7 / 25.6 / 22.3 / 19.4 / 16.3 / 12.5 / 7.2; starters 30.2 mpg; bench 89
  minutes; 10.9 players used. Season level: 2.7 players at 36+ mpg and 23 at 34+ (NBA ~8-12 and ~35-40), mpg leader 36.9 (NBA ~37.5-38).
  Playoffs: 38.1 / 35.9 / 33.7 for the top 3 (NBA stars ~38-41 in the playoffs). 40+ minute games 0.37 per team game, fine.
- **Why:** the tip-off plan (40 / 38 / 35 / 31.5 / 28.5 …) is cut by blowouts (B1: garbage time in about half of the games) and the
  second-half minutes-by-score rule.
- **Fix:** mostly B1; then raise the top-3 plan by ~1.5 minutes. **Risk:** low (injury rate reads minutes: re-check injuries per team
  game).

### C3. Big individual games

- 40-point games 161 a season (NBA ~110-140), 50-point games 18 (~10-15), 60-point 1.0 (~1-2): a bit high, from the star ceiling (E1)
  (star efficiency; blowouts cut stars' minutes, so they are not the cause). Triple-doubles 102 (NBA
  ~120-150): slightly low. 20-rebound games 104-114 (NBA ~50-80) and 5-steal games ~116 (~50-70) are high: rebounds and steals are
  concentrated on a few players (the rebounding pick and the perimeter steal pick, both already softened once). 15-assist games 23-56,
  OK.
- **Fix:** soften the defensive rebounding pick's power (or a soft cap like `STEAL_WEIGHT_SOFT_CAP` for rebounds); lower the steal soft
  cap 1.6 → ~1.45. **Risk:** low (who, not how many).

### C4. Scoring distribution

- PPG leader 32.7 and 10th 25.4 (NBA ~33-34 and ~26) are fine, but only 9.8 players at 25+ and 30 at 20+ (NBA ~15-20 and ~40-45):
  the middle class of scorers is thin, because league scoring is ~10 points low (A1). Should follow A1. Usage p90 28.3, max 38-40 (NBA
  max ~36-38), TS% SD 5.5 (NBA ~5): fine.

### C5. Technicals, flagrants, ejections

- 0.46 technicals, 0.09 flagrants, 0.011 ejections a game (13 a season). The rates were tuned to 0.4 / 0.08 / 0.005 per game
  (`TECHNICAL_FOUL_RATES`); NBA is about 0.8-1.0 technicals and 0.1 flagrants a game and a few dozen ejections a season. Raise
  `techPerDeadBall` ~2× (bench share stays) and two-technical ejections follow. **Risk:** low (cosmetic; 16th-technical suspensions
  become possible for hotheads, which the NBA has).

### C6. Injuries

- 32.7 injuries per team-season, 0.38 in-game injuries per team game, mean 7.9 games (median 6), 194 of 10+ games and ~12 of 40+ games a
  season, 140-153 games missed per team. Types by frequency: sprained ankle, sore knee, sore back, hamstring, calf, groin: NBA-like
  order. The rate was deliberately doubled (Injury rate section) and matches the late-2010s counts. Season-ending injuries (40+ games,
  12 a season) may be on the low side of the NBA (several ACL/Achilles/fracture cases a year among ~25-40 long absences), low
  confidence; no change proposed without a source.

## D. Play types and shot creation

### D1. Play-type points per possession

- **Evidence** (play-type table above, stable over 10 long-run seasons): the mix is close (spot-up 26% vs ~20-23% is the largest gap),
  but efficiency is compressed into 0.83-1.05 except putbacks: cuts 1.03 (NBA ~1.28), post-ups 0.72 (~0.97), roll man 1.04 (~1.12),
  transition 1.05 (~1.12), spot-ups 0.91 (~1.0), handoffs/off screens 0.83 (~0.95), and putbacks 1.34 (~1.08) above everything.
- **Why:** every two gets the same −0.042 (`PLAY_TYPES.make2`), cuts are at-rim shots with a +0.06 sub-zone shift only, post-ups were
  made worse on purpose (Game Sim Fixes found inside scoring was worth too little and steered the volume away instead), and putbacks
  use the at-rim make with no contest (85% of quick shots after an offensive rebound are the rebounder's own, `orbQuick` 0.62).
- **Fix:** replace `make2` with per-context deltas centered on the league: cut/lob +0.08, roll-man finishes +0.05, transition rim +0.05,
  post-up +0.06 (and keep the post draw × 0.4 so volume stays low), putbacks −0.10 (they are contested tips in traffic), spot-up threes
  +0.01 (via A1). Check with the `ADV` lines (`LONG_RUN=1`) and `starCalibration`.
- **Impact:** NBA-like value order (cut > roll ≈ transition ≈ putback > spot-up ≈ post ≈ handoff > PnR ≈ iso), which makes Offensive
  Emphasis dials, coaching systems and the play-type pages tell users true things. **Risk:** medium (shifts who scores: bigs who cut and
  roll up, offensive rebounders down).

### D2. Self-creation

- Catch-and-shoot share of threes 68% (NBA ~65-70%), pull-up 3P% 32.4% vs C&S 36.3% (NBA ~33-34 / ~37-38), isolations 7.5% at 0.91.
  Late-game clear-outs exist (End-of-game intelligence). Fine; see A5 for assisted twos.

## E. Stars

### E1. Superstar ceiling

- **Evidence:** steady state, 500+ minutes: PER leader 39.7 (35.7-42.1), 8 players at 30+, 19 at 25+; BPM leader 18.3 and 18 players
  at 8+ (NBA: ~31-32, 1-3, ~10-14; ~12-13.5, ~6-10). Star & Clutch Calibration brought the mean leader to ~31 on its 16-league test, but
  leagues keep producing players far above it. The 10-season long run (seed 1) shows what happens as a few players reach ovr 97-100:
  PER leaders 48.5, 52.3, 53.3, 51.7, 63.5, **67.6**; BPM 21.9-36.8; lines like 45.7 ppg / 12.7 apg on 2,192 FGA (pid 0, 2030), 38.4 / 16.9 /
  11.0 (pid 612, ovr 100, 2032) 42.6 ppg at PER 63.5 (2033) and 44.5 / 15.8 / 11.1 at PER 67.6 (2034). NBA records: PER 31.9 season, 50.4 ppg (1962).
- **Why:** the make probability is linear in the composites with no diminishing returns at the top, the attention-by-load penalty
  (`STAR` in `starClutch.ts`) depends on shot share, not on how much better the shooter is, and usage power has no cap. A 100-ovr
  player's composites are far outside what the calibration saw.
- **Fix:** (1) a soft knee on make probability above a composite of ~0.75 (like `SIM_FIX_THREE.knee` already does for threes), applied
  to rim, mid and post makes; (2) attention scales with the shooter's ovr gap over the defense (doubles at +20 ovr); (3) a usage soft
  cap (~38% of the five's draw); (4) with the ratings audit, find why ovr 95-100 players appear (long run: top-10 ovr 76.9 → 79.0,
  `ratings.ovrTop1` 82 → 97-100).
- **Impact:** PER leader ~31-34 and no 50+ PER seasons even with an outlier player. **Risk:** medium: the best players' value in trades,
  MVP races and dynasty play.

## F. Long-run stability and eras

### F1. League Eras and harness salt

- **Long run** (seed 1, defaults, League Eras on, seasons 2025-2034): points 110.3 → 105 → 104 → 100.7 → 103 → 102.7 → 100.5 → 101.2 →
  102.8 → 104.3; pace 100.5 → 95.1-97.5; ORB 10.6 → 7.3-9.4; FTA 21.4 → 18.8-20; 3PA rate 38.4-41.1 (stable); mean ovr 52.5 → 50.4 (stable),
  top-10 ovr 76.9 → 79.2, best player 82 → 97-100; home win% 55.6-59.1%; OT 2.1-3.3%. Play-type shares and PPP stable within ±0.03.
- **What moves it is League Eras:** with Eras off, pace stays 100.5 → 100.3 and FTA 21.1 → 21.4 from season 1 to 2; with Eras on (seed
  6, reading the settings) the first step took pace 100 → 97.1 and `foulRateFactor` 1 → 0.961, and every test league (seeds 1-6) took
  the same step, because **test leagues are created with league salt 0** (`src/test/setup.ts` `setNewLeagueSaltOverride(() => 0)`) and the
  Eras stream is `Rng("leagueEras-<season>")` salted by the league salt. So every multi-season harness run with Eras on (long run,
  `SCAL`, `SC_CAL`, the play-type and turnover calibrations) measures one and the same era path, a ~3% slower, less physical league
  after season 1. In real leagues the salt is random, so each league gets its own path.
- **Range:** the walk allows pace ±8%, `orbFactor` and `foulRateFactor` ±20%; the long run's 7.3 ORB (2028) and 95 pace are outside any
  modern NBA season (ORB ~10-11.5, pace 96-100 since 2015).
- **Fix:** (1) harnesses set a per-seed salt (or `featureLeagueEras: false` unless Eras is the subject), and calibration docs say which;
  (2) narrow `WALK.orbFactor.bound` to ~0.10 and `pace` to ~0.05 for a modern-anchored baseline (the era label thresholds of 3% still
  work); (3) the scoring drift fix (talent centering) is in place; this audit saw no rating-driven drift in league averages, only the
  extreme top (E1).
- **Risk:** low.

### F2. Era presets

- The 2026 preset is stale (A1: 109.8 ORtg instead of ~115). The older presets were fit the same way and likely moved by the same few
  points. Re-run `eraPresetCalibration` (it already plays a steady-state league) after the A1/B1/D1 changes, then re-check one old season
  (e.g. 1990s: pace ~92, 3PA rate ~10-15%) and one early season with `threeGradient`-style output.

## G. Other observations

- **Quarter scoring:** 26.0 / 26.1 / 26.0 / 25.3 per team: the 4th quarter is a little lower (garbage time and late-clock), the NBA's is
  about equal. Fine.
- **Timeouts:** 3.2 per team game (run-stopping and late-game; docs list no media timeouts). NBA teams use most of their 7. Cosmetic,
  except that more timeouts would stop more runs (B1). Low priority.
- **Garbage time:** fires in about half of the games (Game flow docs: 50% of games, 6.1% of possessions); NBA garbage time is common
  but rarer than that (it follows the blowout rate, B1).
- **Box score integrity:** the long run's checks (team totals = sum of players, minutes = 5 × game length, points by quarter, plus/minus)
  found no problems in 10 seasons except 6 players with 7-8 fouls (teams down to 7-9 players with 2-3 fouled out, allowed by the
  no-eligible-substitute rule; C1) and the PER/BPM/WS range warnings (E1: 40 of them).
- **Play-type classifier:** spot-up 26% is still above the NBA's 20-23% (the classifier reads catch-and-shoot jumpers as spot-ups when
  the sim has no screens); recording only.

## Reproduce

```
# league-season audit (one JSON line per season; ~2-4 minutes per season on a quiet machine)
SIM_AUDIT=1 SIM_AUDIT_SEEDS=2,3,4 SIM_AUDIT_SEASONS=3 SIM_AUDIT_OUT=/tmp/audit.jsonl \
  npx vitest run --project basketball --maxWorkers=1 src/worker/core/GameSim.basketball/simAudit.script.test.ts
# with settings on top, e.g. Eras off and a preset
SIM_AUDIT=1 SIM_AUDIT_SETTINGS='{"featureLeagueEras":false}' ...
# pure game noise by config
RUN_NOISE=1 NOISE_PAIRS=15 NOISE_REPS=30 npx vitest run --project basketball --maxWorkers=1 --silent=false src/test/parity/gameNoise.script.test.ts
RUN_NOISE=1 NOISE_CONFIGS='[{"name":"x","set":{"simFixes":false}},{"name":"y","const":{"SIM_FIX_RUNS":{"momBump":0}}}]' ...
# long run
LONG_RUN=1 LONG_RUN_CONFIG=defaults LONG_RUN_SEASONS=10 LONG_RUN_OUT=/tmp/run.jsonl \
  npx vitest run --project basketball src/worker/core/league/longRun.script.test.ts
```
