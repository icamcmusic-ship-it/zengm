# Ratings guide (basketball)

**Current as of 2026-12-01, code `0200540`** (branch `claude/affectionate-brown-brd8cd`).

What every player rating does in this fork's game, which blends of ratings make which kinds of players, how ovr, pot and
development work, how ratings feed archetypes, 2K badges and skill labels, and how the player traits work on and off the court.
Everything here was read from the code (file paths in the [appendix](#appendix-where-to-verify-in-the-code)); where the code
does something surprising it is called out, and where a number is an estimate it says so.

**Version.** Everything below was re-read from this
code: both ratings audits applied (`docs/ratings-audit.md`, `docs/ratings-audit-2.md`: at-rim weights hgt 1.1 / dnk 0.8 with the
0.526 intercept, the mid-range select/make change, the catch-and-shoot lean centered on each player's own mix, screen synergy 0.015,
the badge and trait caps, skills developing to 28 and speed declining from 28, ovr re-fit with `ratingsModelVersion` 2), the sim
audit and the offense and defense/tracking audits (`docs/sim-audit.md`, `docs/audit-sim-offense.md`, `docs/audit-defense-tracking.md`:
the three-point dampener, self-creation by creation rank, zone tendencies against the position's FG%, matchup defense share 1.5,
shots credited to the matchup defender, the block soft cap, steals and blocks credited partly to the man guarding the play, charges
drawn recorded), the coaching audit (`docs/audit-coaching.md`: coach impact factors, rotations, back-to-backs, foul trouble), the
progression audit (`docs/audit-progression.md`: stochastic rounding, realized aging targets with the ovr peak at 26-27, pot from 30
seeded sims, new leagues' top tail calibrated), 2K badge sim effects for all 68 badges, the isolation classifier in Advanced Tracking,
the awards audits (briefly, §8) and archetype reading 31 (`docs/archetype-formulas.md`). The sim values (§1, §10) come from a new run
of the marginal study on this code (§1).

**Which model this describes.** The fork's "core" features are on in every league (`common/nativeFeatures.ts`, `core: true`;
`worker/core/league/forceCoreFeatures.ts` turns them on when an older league is loaded): Expanded Ratings, Sub-Ratings (and
Sub-Ratings in Sim), Sim-Calibrated Ovr, Realistic Aging, Career Aging, Player Traits, Improved Positions, Game Sim Fixes,
Position-aware composites, Spacing & Shot Creation, Matchup Defense, Realistic Turnovers, Realistic Play Types, Shot Share Model,
Star & Clutch calibration and the rest of the game-sim model. So this guide always describes the expanded, sim-fixed formulas.
The stock BBGM formulas are mentioned only where they still matter (the skill labels and synergy read some of them). Three
sim settings are not core but are on by default in new leagues: **2K Badge Effects in Sim** (`featureTwoKBadges`), **Shot
Profiles & Defensive Schemes** and **Shot Zones**.

Contents

1. [Every rating at a glance](#1-every-rating-at-a-glance)
2. [Composite ratings (the formulas the game sim reads)](#2-composite-ratings)
3. [How the sim turns composites into plays](#3-how-the-sim-turns-composites-into-plays)
4. [What blend does what: practical builds](#4-what-blend-does-what-practical-builds)
5. [Worked examples](#5-worked-examples)
6. [Ovr, pot and positions](#6-ovr-pot-and-positions)
7. [Development and aging](#7-development-and-aging)
8. [Archetypes, 2K badges and skill labels](#8-archetypes-2k-badges-and-skill-labels)
9. [Player traits](#9-player-traits)
10. [Tips: what wins games](#10-tips-what-wins-games)
11. [Appendix: where to verify in the code](#appendix-where-to-verify-in-the-code)

---

## 1. Every rating at a glance

Ratings are 0-100. "Rotation mean / sd" is measured over the top 300 players by ovr in four freshly generated 30-team leagues
(1,200 players, new-league defaults; `src/test/ovrFit/audit2.script.test.ts`, second audit). A rating's p10-p90 among rotation
players is roughly mean ± 1.3 sd. "Sim value" is the measured effect on the final score margin of one 36-minute player having
that rating 10 points higher, from the perturbation study `src/test/ovrFit/marginal.script.test.ts` **re-run on this code for this
guide**: `RA_MODE=on RA_FULL=1 RA_ROSTERS=32 RA_GAMES=1000`, i.e. **32,000 games** (32 generated rosters × 1,000 games), every
new-league sim setting on, player traits on (fixed seeds) and 2K badges assigned with their sim effects (the whole game, as the ovr fit
reads it), and fg/tp perturbed with csh/dsh moving with them plus a separate catch-and-shoot lean (`RA_TIED`, default). Standard error
±0.025 points per rating (R² of margin on the exposures 0.108). For fg and tp the first number is the rating as a league moves it
(csh and dsh move with it), "alone" the rating with csh/dsh held; csh/dsh are derived from the lean (csh + dsh = fg + tp). It is the best
single answer to "how much does this rating help win". Against the second audit's run (traits and badges off, 32,000 games) most
values are 10-25% lower (hgt 0.90 → 0.77, spd 0.73 → 0.62, drb 0.43 → 0.33, idef 0.42 → 0.32): the traits and badges, the sim audits'
damping (score effects, the smaller team-strength term, matchup defense) and the ratings audit 2 changes share the margin with them.
corr(ovr, on-court +/- per 48) in this run: 0.432 over 8,903 player records.

### Base ratings (15)

| Key    | Name           | What it is                                                                                                    | What it drives in games (main composites)                                                                                                                                                                                      | Rotation mean / sd | Sim value (pts / game per +10) |
| ------ | -------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------ | ------------------------------ |
| `hgt`  | Height         | Height; 0 = 5'6", 100 = 7'9" (`hgtToInches = 66 + 0.27 hgt`). Never fuzzed by scouting, almost fixed after 21 | At-rim finishing (largest weight), rebounding, blocking, interior and team defense, jump balls, post-ups, usage, drawing fouls, fouling (more), who plays "big" in position-aware team composites, post-up and size mismatches | 47.7 / 14.4        | +0.77                          |
| `stre` | Strength       | Strength                                                                                                      | Team defense, interior defense, post-ups, at-rim make (small), mid-range make (small), offensive fouls committed (more), charges drawn, athleticism; injury rate (strong, durable players get hurt less)                       | 51.9 / 10.9        | +0.27                          |
| `spd`  | Speed          | Quickness (straight-line and lateral, split in the sub-ratings)                                               | Dribbling, perimeter and team defense, steals, pace, drive selection, drawing fouls, fewer fouls committed, speed mismatches on drives, athleticism                                                                            | 53.6 / 16.0        | +0.62                          |
| `jmp`  | Jumping        | Leaping (standing reach and max vertical in the sub-ratings)                                                  | Blocking (heavy), rebounding (small), defense, pace, athleticism, jump balls                                                                                                                                                   | 52.0 / 16.3        | +0.29                          |
| `endu` | Endurance      | Stamina                                                                                                       | How fast energy drains on the court; energy multiplies every rating's effect                                                                                                                                                   | 49.6 / 13.8        | +0.24                          |
| `ins`  | Inside scoring | Post moves, close shots, floaters (sub-ratings)                                                               | Post-up make (heavy), post-up selection, usage, turnover blame (more), putbacks via sub-ratings                                                                                                                                | 44.3 / 14.0        | +0.08                          |
| `dnk`  | Dunks/layups   | Finishing at the rim (contact and finesse in the sub-ratings)                                                 | Drawing fouls, usage, drive selection, pace, at-rim make (small)                                                                                                                                                               | 46.5 / 11.7        | +0.16                          |
| `ft`   | Free throws    | FT shooting                                                                                                   | Free throw % (`0.45 + 0.6 × ft/100`, max 95%)                                                                                                                                                                                  | 50.6 / 14.8        | +0.09                          |
| `fg`   | Mid-range      | Two-point jump shooting (a range rating; see `csh`/`dsh`)                                                     | Mid-range make and how often he takes mid-range shots, usage                                                                                                                                                                   | 49.7 / 15.0        | +0.15 (alone +0.03)            |
| `tp`   | Three-point    | Three-point shooting (a range rating; see `csh`/`dsh`)                                                        | Three-point make and how often he shoots threes, floor spacing, usage, pace                                                                                                                                                    | 50.8 / 15.9        | +0.81 (alone +0.69)            |
| `oiq`  | Offensive IQ   | Basketball IQ on offense                                                                                      | Passing, at-rim/post make (small), three (small), steering away from mid-range, fewer turnovers, fewer charges, usage                                                                                                          | 50.1 / 9.7         | +0.41                          |
| `diq`  | Defensive IQ   | Kept as the average of `pdef` and `idef` (it can't be edited on its own)                                      | Help defense rotations and charges drawn read it directly; ovr, traits, AI value                                                                                                                                               | 49.3 / 10.1        | +0.13                          |
| `drb`  | Dribbling      | Ball handling (handle, ball security, shot creation in the sub-ratings)                                       | Team dribbling (turnovers and steals against), creation (who sets up shots), usage, pace, drive selection, drawing fouls                                                                                                       | 53.8 / 12.5        | +0.33                          |
| `pss`  | Passing        | Passing (vision and accuracy in the sub-ratings)                                                              | Team passing (assists, turnovers, steals against), creation, the assisted-shot bonus, pace; also turnover blame (more)                                                                                                         | 51.5 / 13.5        | +0.17                          |
| `reb`  | Rebounding     | Kept as the average of `oreb` and `dreb`                                                                      | The R skill (stock `rebounding` composite, reb 2 of 5.3) and so rebounding synergy; traits (hustle)                                                                                                                            | 51.5 / 13.0        | +0.03                          |

### Expanded ratings (8)

| Key    | Name              | What it is                                                                                          | What it drives                                                                                                                                                  | Rotation mean / sd | Sim value              |
| ------ | ----------------- | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | ---------------------- |
| `wng`  | Wingspan          | Length on the height scale (wng = hgt is an average ape index). Fixed except small growth before 21 | Blocking (1.25 of 5), rebounding, interior/perimeter/team defense, steals, at-rim make, **how hard he is to block at the rim** (`length` composite), jump balls | 48.4 / 18.2        | +0.29                  |
| `pdef` | Perimeter defense | Guarding ball handlers and shooters                                                                 | Perimeter defense composite (jumpers' contest, steal chance, who gets steals, pressure), team defense, fewer fouls                                              | 48.7 / 10.6        | +0.22                  |
| `idef` | Interior defense  | Post and rim defense                                                                                | Interior defense composite (rim/post contests), blocking, rebounding, team defense, fewer fouls                                                                 | 50.0 / 12.5        | +0.32                  |
| `oreb` | Off. rebounding   | Crashing the glass                                                                                  | Offensive rebounding composite                                                                                                                                  | 50.7 / 13.5        | +0.06                  |
| `dreb` | Def. rebounding   | Boxing out                                                                                          | Defensive rebounding composite                                                                                                                                  | 52.4 / 13.9        | +0.15                  |
| `csh`  | Catch-and-shoot   | Jumpers off a pass                                                                                  | Jumpers off a pass `+0.32 × gap × (1 − a)` (gap = csh − dsh as 0-1, a his share of jumpers off a pass), half of his spacing threat                              | 49.3 / 14.3        | +0.24 (lean +0.12)     |
| `dsh`  | Off-the-dribble   | Self-created jumpers                                                                                | Self-created jumpers `−0.32 × gap × a` (centered: his expected make over his own mix is unchanged by the lean)                                                  | 51.3 / 16.6        | 0.00 (by construction) |
| `bsc`  | Ball security     | Turnover risk apart from handle                                                                     | Team ball security (60% of the turnover denominator), creation, who commits turnovers (less)                                                                    | 55.3 / 11.2        | +0.08                  |

Invariants (`common/expandedRatings.ts`): `diq = round((pdef + idef)/2)`, `reb = round((oreb + dreb)/2)`, and
`csh + dsh = fg + tp` always (editing one moves the others). So `fg` and `tp` are the _range_ ratings (how good his jumper is from
mid-range and from three) and `csh − dsh` only says _how_ he gets his jumpers. With the invariant, raising csh by 10 while
keeping fg + tp means dsh drops by 10: the gap grows by 0.2, so with a = 0.75 his jumpers off a pass get +1.6 points of make probability
and his pull-ups −4.8 (ratings audit 2 R2: the lean pays only when it matches how he gets his jumpers). In this study a +10 in fg or tp
moves csh and dsh +5 each (the "tied" value, as development and editing move them): fg +0.15 (+0.03 with csh/dsh held), tp +0.81
(+0.69 held); a 10-point lean from off-the-dribble to catch-and-shoot (csh +5, dsh −5) is worth +0.12, almost all of it spacing (the
spacing threat reads csh).

### Sub-ratings (25, under 10 base ratings)

Each base below is the weighted average of its subs (`round(Σ w s / 100)`), so the base never disagrees with them. The sim folds
the subs into the composites at game load (`GameSim.basketball/subRatingsSim.ts`): a composite that reads a base reads
`base + w × (sub − base)` for the more specific sub, each bounded to ±15. With every sub equal to its base nothing changes; the
**shape** is what matters.

| Base                 | Subs (weight %)                                                                    | Where the shape shows in games                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Defense (`diq`)      | Shot Blocking `blk` 20, Steals `stl` 20, Interior D `idf` 30, Perimeter D `pdf` 30 | blocks (who and how many), steals (who), rim/post and perimeter defense · Clutch Stopper: clutch 1, perimeter D 1, diq .6, lateral .3 [diq ≥ median] · Chase-Down Artist: spd 1, blocks 1, endu .6 [jmp ≥ 50] · Menace: perimeter D 1.2, competitiveness .8, stre .8 · Verticality: reach 1, diq 1, hgt .8, interior D .5 [hgt ≥ 50] · Transition Stopper: diq 1, spd .8, leadership .6, oiq .4 |
| Three-point (`tp`)   | Range `rng` 40, Catch & Shoot 3 `tcs` 35, Off-Dribble 3 `tod` 25                   | Range: 3PA tendency and every three's make (w 0.5); C&S vs OTD: assisted vs unassisted threes (gap bound ±0.25)                                                                                                                                                                                                                                                                                 |
| Inside (`ins`)       | Post Moves `pst` 40, Close Shots `cls` 35, Touch/Floater `flt` 25                  | post-up make (post moves for bigs, floater for small players by height 35-60, + close shots); putbacks (close shots)                                                                                                                                                                                                                                                                            |
| Dunks/layups (`dnk`) | Contact `con` 50, Finesse `fns` 50                                                 | Finesse (and max vertical): drive make; Contact: shooting fouls drawn, and-ones                                                                                                                                                                                                                                                                                                                 |
| Mid-range (`fg`)     | Pull-Up `pul` 50, Spot-Up `spu` 50                                                 | assisted vs unassisted mid-range make                                                                                                                                                                                                                                                                                                                                                           |
| Rebounding (`reb`)   | Offensive `orb` 50, Defensive `drd` 50                                             | the same as `oreb`/`dreb` (anchored to them) · Loose Ball Hound: straight speed 1, reb .8, motor .6, diq .4 [reb ≥ 45]                                                                                                                                                                                                                                                                          |
| Dribbling (`drb`)    | Handle `hnd` 50, Ball Security `sec` 25, Shot Creation `crt` 25                    | Handle: pressure, steals/turnovers; Shot Creation: usage and who creates                                                                                                                                                                                                                                                                                                                        |
| Passing (`pss`)      | Vision `vis` 50, Accuracy `acc` 50                                                 | Vision: assists, who assists, pass bonus; Accuracy: bad-pass turnovers                                                                                                                                                                                                                                                                                                                          |
| Speed (`spd`)        | Straight-Line `sls` 50, Lateral Quickness `lat` 50                                 | Straight-line: pace and transition; Lateral: on-ball defense, steals, fewer fouls, defending drives                                                                                                                                                                                                                                                                                             |
| Jumping (`jmp`)      | Standing Reach `stj` 50, Max Vertical `mxv` 50                                     | Standing reach: blocks, rim defense, rebounds, jump balls; Max vertical: drive make                                                                                                                                                                                                                                                                                                             |

Hidden **growth profiles** (normal 44%, early peaker 11%, late bloomer 13%, one-skill grower 10%, athlete-learner 10%,
finished product 10%) and **role growth** (a spot-up shooter grows catch-and-shoot, a primary handler pull-ups and creation, a
rim protector blocks, about a point a season at most) move the shape over a career (`common/subRatingsGen.ts`).

---

## 2. Composite ratings

A composite is a weighted mean of ratings, scaled to 0-1 (`common/compositeMath.ts weightedComposite`):

```
composite = clamp(Σ weight_i × value_i / Σ (100 × weight_i), 0, 1)
```

A number in the ratings list is a constant (e.g. `50` in stealing); a negative weight means "higher is lower". Negative weights
also shrink the denominator, which is why a composite with one (e.g. the stock mid-range composite) can reach 1.0 and be cut off.
In the sim, every composite is then multiplied by the injury factor when a player plays through an injury, by his current fatigue
when it is used, and (for team composites) by the trailing team's comeback factor `1 − 0.1 × tanh(margin / 60)`.

The table lists every composite the sim builds for a player in an expanded, sim-fixed league (`loadTeams.ts`: `COMPOSITE_WEIGHTS`
merged with `EXPANDED_COMPOSITE_WEIGHTS`, then `SIM_FIX_COMPOSITE_WEIGHTS`, then `creation` from Spacing & Shot Creation).
"Rotation mean / sd" is the composite over the same 1,200 rotation players (second audit; with sub-ratings the sim
folds them in, which this column does not).

| Composite                   | Ratings × weights                                          | Source               | Rotation mean / sd       | Used for                                                                                                                             |
| --------------------------- | ---------------------------------------------------------- | -------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| `pace`                      | spd, jmp, dnk, tp, drb, pss (all 1)                        | stock                | .514 / .078              | Team pace: mean of the 7 top-of-roster healthy players, `×15 + 100`; possession speed `1 + 0.05 × (rating − 108)`, bounded 0.93-1.07 |
| `usage`                     | ins .6, dnk 1, fg .5, tp 1, spd .5, hgt .5, drb .5, oiq .5 | sim fixes            | .493 / .062              | Who shoots. Raised to the **1.9** power at load, then to the 1.6 power in the shot share draw (≈3.0 in all)                          |
| `dribbling`                 | drb 1, spd 1                                               | stock                | .537 / .107              | Team turnover and steal-against denominators (with passing); ball-handler-weighted team average; **B** skill (0.68)                  |
| `passing`                   | drb .4, pss 1, oiq .5                                      | stock                | .516 / .103              | Team assist chance, turnover/steal denominators, the assisted-make bonus of the passer; **Ps** skill (0.63)                          |
| `turnovers`                 | const 50 ×.5, ins 1, pss 1, oiq −.5, bsc −1, const 55 ×.5  | expanded             | .454 / .115              | Who commits a turnover (carelessness), times his usage^1.5 and creation^0.5                                                          |
| `ballSecurity`              | bsc 2, drb .5, pss .5, spd .5                              | expanded             | .543 / .099              | 60% of the team turnover denominator                                                                                                 |
| `creation`                  | drb 1, pss 1, oiq .6, bsc .6                               | spacing & creation   | .527 / .101              | Who creates the shot (power 4), self-creation chance, who gets the assist                                                            |
| `shootingAtRim`             | hgt 1.1, wng .4, stre .3, dnk .8, oiq .2                   | expanded             | .487 / —                 | **Make** of drives (`0.526 + 0.41 × c`, knee 0.63); putbacks                                                                         |
| `shootingAtRimSelect`       | const 35 ×.5, hgt .8, spd .4, drb .4, dnk .3, oiq .2       | sim fixes            | .471 / .043              | How often he drives                                                                                                                  |
| `shootingLowPost`           | hgt 1, stre .6, spd .2, ins 1, oiq .4                      | stock                | .481 / .081              | **Po** skill (0.61); fallback                                                                                                        |
| `shootingLowPostSelect`     | const 30 ×.2, hgt 1, stre .6, spd .2, ins .5, oiq .4       | sim fixes            | .475 / .070              | How often he posts up                                                                                                                |
| `shootingLowPostMake`       | hgt .8, stre .5, spd .2, ins 2, oiq .4                     | sim fixes            | .470 / .093              | Post-up make (`0.193 + 0.6 × c`, knee 0.62)                                                                                          |
| `shootingMidRange`          | oiq −.5, fg 1, stre .2                                     | stock                | .500 / .203              | Fallback and archetypes only (can saturate at 1.0)                                                                                   |
| `shootingMidRangeSelect`    | const 50.5 ×.2, fg .6, stre .2, oiq −.25                   | sim fixes            | .502 / .127              | How often he takes a mid-range jumper                                                                                                |
| `shootingMidRangeMake`      | fg 1, stre .2                                              | sim fixes            | .501 / .127              | Mid-range make (`0.343 + 0.5 × c`, knee 0.65)                                                                                        |
| `shootingThreePointer`      | oiq .1, tp 1                                               | stock                | .508 / .147              | 3PA tendency and three make (`0.36 + 0.3 × c`, knee 0.85); spacing; **3** skill (0.59)                                               |
| `catchShoot` / `offDribble` | csh / dsh                                                  | expanded             | .493/.513 (sd .143/.166) | Jumper style gap; catch-and-shoot is half of spacing threat                                                                          |
| `shootingFT`                | ft                                                         | stock                | .506 / .148              | FT% `0.45 + 0.6 × c` (max 0.95)                                                                                                      |
| `rebounding`                | hgt 1.5, wng .6, stre .1, jmp .1, reb 2, oiq .5, idef .5   | expanded             | .498 / .097              | **R** skill (0.62); rebounding synergy                                                                                               |
| `offRebounding`             | hgt 1, wng .6, stre .1, jmp .2, oreb 2.5, oiq .5, idef .4  | expanded             | .499 / .098              | Team ORB chance; who gets the offensive board (power 5)                                                                              |
| `defRebounding`             | hgt 1, wng .6, stre .2, jmp .1, dreb 2.5, oiq .4, idef .6  | expanded             | .506 / .099              | Team DRB chance; who gets the defensive board (power 3)                                                                              |
| `stealing`                  | const 50 ×1, spd 1, pdef 1.75, wng .5                      | expanded             | .501 / .051              | Who gets the steal (power 4, times perimeter defense, damped and soft-capped)                                                        |
| `blocking`                  | hgt 1.5, wng 1.25, jmp 1.5, idef .75                       | expanded             | .495 / .082              | Team block chance (`0.2 × team²`), who blocks (power 10)                                                                             |
| `length`                    | hgt .3, wng 1                                              | expanded             | .483 / .170              | Shooter's length: his shots at the rim are blocked less (`× 1 − 1.5 × (length − 0.5)`, 0.7-1.3)                                      |
| `fouling`                   | const 50 ×3, hgt 1, pdef −.5, idef −.5, spd −1             | sim fixes (expanded) | .474 / .125              | Who commits a defensive foul (also technicals with temper)                                                                           |
| `drawingFouls`              | hgt, spd, drb, dnk, oiq (all 1)                            | stock                | .503 / .050              | Shooting fouls: `0.65 × (c / 0.5)²` (knee 0.60)                                                                                      |
| `offFoulRisk`               | const 50, stre 1, dnk .5, spd .5, oiq −1                   | sim fixes            | .509 / .093              | Charges committed on drives/post-ups                                                                                                 |
| `drawingCharges`            | diq 2, spd .5, stre .5                                     | sim fixes            | .505 / .070              | Charges drawn by his man's defender                                                                                                  |
| `defense`                   | hgt .75, wng .4, stre .9, spd .9, jmp .5, pdef 1, idef 1   | expanded             | .504 / .054              | Team defense: half of every shot's defense, turnover numerator, assist denominator                                                   |
| `defenseInterior`           | hgt 1.75, wng 1, stre 1, spd .25, jmp .5, idef 2.25        | expanded             | .497 / .084              | Rim/post shot defense, matchup at the rim/post, help rim protection; **Di** skill (0.595)                                            |
| `defensePerimeter`          | hgt .25, wng .5, stre .25, spd 1.75, jmp .5, pdef 1.5      | expanded             | .509 / .069              | Jumpers' defense, steal chance, ball pressure, matchup on jumpers; **Dp** skill (0.607)                                              |
| `endurance`                 | const 50, endu (both 1)                                    | stock                | .498 / .069              | Energy drain per minute `0.055 × (1 − c)`                                                                                            |
| `athleticism`               | stre 1, spd 1, jmp 1, hgt .75                              | stock                | .515 / .078              | **A** skill (0.63) only (synergy)                                                                                                    |
| `jumpBall`                  | hgt .8, wng .25, jmp .25                                   | expanded             | .487 / .110              | Opening tip                                                                                                                          |

The **V** (volume scorer) skill reads the sim's usage above (cutoff 0.61; it read the stock `usage`, ins 1.5, fg 1, until the
ratings audit, so a post scorer could be labelled a volume scorer he wasn't in games). `shootingLowPost` (stock) is still the **Po**
skill and, via synergy, the post-up selection base when the sim-fix select composite is missing.

**Highly redundant composites** (correlation over rotation players ≥ 0.90, second audit): the mid-range trio (select / make / stock,
0.95-0.99), the low-post trio (0.91-0.98), passing / creation (0.975), rebounding / offRebounding / defRebounding (0.91-0.97),
shootingAtRim / jumpBall / length (0.94-0.95), blocking / jumpBall (0.94), ballSecurity / creation (0.945), shootingAtRim /
defenseInterior (0.91). Practically: the same handful of ratings (height, wingspan, passing, dribbling) carries several jobs at once.

---

## 3. How the sim turns composites into plays

Each possession (`GameSim.basketball/index.ts getPossessionOutcome`), in order. "c" is the player's composite times his fatigue.

**Turnover.** `P(tov) = 1.048 × 0.14 × D_def / (0.4 × ½(dribbling + passing) + 0.6 × ballSecurity) × 0.78`, team composites of
the five on the floor, `D_def` the opponent's team defense. Then coaching system, 2K badges (Handles, Ball Security,
Unpluckable, Bail Out) and traits (clutch, handle under pressure, big-game, competitiveness) multiply it. **Who** turns it over: the
turnovers composite (high ins and pss, low oiq and bsc = careless) times usage^1.5 × creation^0.5 (ball handlers commit them).
Note: `pss` raises the team's protection but also a player's own turnover blame.

**Steal.** A turnover is a steal with `0.45 × defensePerimeter_def / ½(dribbling + passing)_off` (× 1.034 × 1.155, × 0.99 with sub-ratings). 2K badges: the defense's best Glove (+6%) and
Interceptor (+5%), the offense's Needle Threaders (−5% at full tier, mean of the floor). Who: stealing composite⁴ × perimeter
composite / stealing^1.5, soft-capped at 1.4× the five's mean (1.6 without Game Sim Fixes); with Matchup Defense 40% of that credit
weight goes to the ball handler's own defender (`DEFENSE_AUDIT.stealOnBall`; same random number, only who is credited changes).

**Shooter.** Shot Share Model: weight = (usage composite × fatigue)^1.6 (the usage composite was already raised to 1.9), times
his role (1st option 1.72, 2nd 1.10, 3rd 1.00, 4th 0.92, 5th 0.88), trait shot discipline, ego, hot hand (+25% for 4 draws after 3
straight makes), mismatch hunting, a lineup knee (a weight above 1.3-1.75× the five's mean keeps 10% of the excess) and a floor.
Matchup Defense caps any player's share of the draw at 30% (half of the excess gets through) and doubles the star.

**Creator and assist.** With Spacing & Shot Creation a creator is drawn by creation composite⁴; a shooter who isn't the creator
creates for himself with chance `min(0.8, 1.7 × (creation − 0.25))`. Assist chance per shot type: `0.6 × (2 + passing_off) /
(2 + defense_def)` × 1.5 (three) / 1.1 (rim) / 0.79 (post, mid) × 0.35 if self-created; the passer is the creator. With Game Sim
Fixes both the self-creation chance (× 1.3 / 1.0 / 0.75 / 0.45 / 0.35) and the assist chance depend on his creation rank in the five
(`SIM_FIX_CREATION_RANK`).

**Shot type.** Three first: `P(three) ≈ 0.67 × f(shootingThreePointer) × ...` where f squashes the composite (0.35-0.45 → 0.1-0.45;
above 0.55 → two-thirds slope), then multipliers (coach, creation, play types, profiles, his learned zone tendency), a knee at 0.4
and capped at 0.85. Sim fixes add `× (1 + 1.5 × (three − midMake))` bounded ±0.25: a better three than mid-range shooter steps
out, the reverse pulls up inside the arc. Otherwise one of mid-range / rim / post by proportional weights
`0.93 × midSelect`, `1.03 × (atRimSelect + synergy)`, `0.36 × (postSelect + synergy)`, each times its situational multipliers (on a
self-created shot, a late-clock shot with 6 seconds or less, or a late-game isolation, the mid-range weight also × `1 + 2 × (midMake −
three composite)` within ±0.4: a pull-up shooter takes the mid-range jumper when he has to create)
(spacing boosts drives by `1 + 2.5 × spacing`; a speed gap over his defender of more than 14 boosts drives up to +40%; a height gap
over 12 boosts post-ups up to +60%; help defense deters drives). The three-point draw, after all its factors, keeps 12% of what is
above 0.4 (30% on a catch-and-shoot three, `threeExcessCS`, offense audit S1) and is × 1.18 (`SIM_FIX_SHOT_CHOICE.threeScale`). The
mid-range weight reads `0.5 × (midSelect / 0.5)²` (`midRef`, `midPow`, offense audit S3), so the best mid-range shooters take clearly
more of them. Each player's zone tendencies (`player/zoneTendencies.ts`, learned each preseason from his last season) multiply the
four weights, judged against his **position group's** FG% in each zone (offense audit S5), not the league's.

**Play types (recording only).** With Realistic Play Types, Advanced Tracking classifies every possession (pick-and-roll handler,
isolation, spot-up, post, roll man, cut, off-screen, handoff, putback, transition) from the shot and the shooter's role
(`advTracking.ts roleOf`: creator = ((drb + pss)/2 − 35)/35, big = (hgt − 35)/35, mover = (spd − 40)/40, iso tilt = 0.5 + (drb −
pss)/40). Since `078b769` a self-created shot's isolation weight is also × `0.24 + 1.55 × creator²`, so isolation is a star
handler's play (creators 0.9+: 16% of their shots; under 0.4: 2%; league 8.0% of possessions). It changes only the recorded play
types and the play-by-play wording, never a result; the archetype reading no longer reads play types (§8).

**Make probability before defense** (`getShotInfo`):

| Shot       | Formula                                                                                 | Elite knee (diminishing returns) |
| ---------- | --------------------------------------------------------------------------------------- | -------------------------------- |
| Three      | `0.352 + 0.30 × c3` (+ jumper style gap ±)                                              | above 0.85 keeps 25%             |
| Mid-range  | `0.272 + 0.60 × midMake` (+ style gap ±)                                                | above 0.65 keeps 25%             |
| At rim     | `0.526 + 0.41 × atRim` (with sub-ratings the dnk term reads finesse and ½ max vertical) | above 0.63 keeps 25%             |
| Post-up    | `0.193 + 0.60 × postMake`                                                               | above 0.62 keeps 25%             |
| Putback    | `0.526 + 0.41 × putback composite` (the dnk term reads close shots)                     |                                  |
| Free throw | `0.45 + 0.60 × ft/100`, max 0.95                                                        |                                  |

**Defense on the shot.** Then `− 0.25 × (shot defense + matchup)`, where shot defense = ½ team defense + ½ team interior
defense (rim, post, putbacks) or perimeter defense (jumpers), and matchup = 1.5 × (his defender's interior/perimeter composite −
the five's mean) (0.55 before the defense audit; centered per shot type), plus at the rim (Game Sim Fixes) 1.5 × (the rim
protector's interior composite − 0.553), the protector being the drive's own defender or the best interior defender helping. Plus `0.1 × (offensive synergy − defensive synergy)`, then **× the shooter's fatigue**. Then come the contest
level (open / contested / heavily contested from his defender, help, spacing, shot clock, catch-and-shoot or pull-up), spacing
(`+0.30 × spacing` at the rim, `+0.12 ×` in the post), the passer's bonus (`0.025 × passing / 0.525`), help on a high-volume
star (−0.8 × his share above 32%, 0.3× on jumpers), the team-strength-gap term (`− 0.0015 ×` the predicted margin gap, `SIM_FIX_STRENGTH_GAP`), score effects (a team leading by more
than 3 in the second half makes −0.035 × min(1, (lead − 3)/10), the trailer + the same, `SIM_FIX_SCORE`), the coaches (below), traits and 2K badges: a shot's badges together are capped at
±0.045, and its traits plus badges together at ±0.08 (`BADGE_SIM.cap`, `traitBadgeCap`).

**Blocks.** `0.2 × blocking_team²` × 1.17 × (at the rim/post: `1 − 1.5 × (shooter length − 0.5)`, bounded 0.7-1.3; jumpers × 0.9)
× contest level (0.4 open, 1.6 heavily contested) × Rim Protector badge. Who blocks: blocking composite¹⁰, soft-capped (a weight above
3× the five's mean keeps 40% of the excess, `DEFENSE_AUDIT.blockCap/blockExcess`), and 25% of the credit weight goes to the shot's
rim protector at the rim, else the shooter's defender (`blockOnBall`).

**Shooting fouls.** `0.65 × (drawingFouls / 0.5)²` times the miss-and-foul base (rim 0.37, post 0.33, mid 0.07, three 0.02), the
defense's foul proneness (traits) and the contest. Who fouls: fouling composite (tall, slow, poor defenders foul most), × 0.8 / 0.5
/ 0.25 near the foul limit. Charges: `0.025 × (1 + 1.5 (offFoulRisk − 0.5)) × (1 + 1.5 (drawingCharges − 0.5))` on drives and
post-ups; a charge is now recorded for the defender who drew it (`chg`, Hustle tab). Shooting fouls go to the shooter's own defender
60% of the time (`SIM_FIX_FOULS.defender`), and a player with 4 (5) fouls plays at × 0.3 (× 0.2) on any foul he could be charged with.

**Rebounds.** `P(def rebound) = 0.748 × (1 + defReb_def) / (1 + 1.004 × offReb_off)` (team composites; stock `0.75 (2 + …) / (2 + …)`,
whose "2 +" made them weak levers; ratings audit R2), less after a missed FT and a blocked ball. Who: defRebounding³ or offRebounding⁵.

**Fatigue.** Energy (0-1) drains `0.055 × (1 − endurance composite)` per minute on the court (× motor trait, × Iron Lungs /
Workhorse badges) and recovers 0.094 per bench minute (× recovery trait); 0.04 at quarter breaks, 0.12 at halftime. A player's
`fatigue = min(1, energy + 0.016)`; his defense feels 1.4× of it, his offense 0.7×, recentred on the league mean (Game Sim Fixes).
Late in close games fatigue counts much less.
The second night of a back-to-back starts everyone at 0.92 energy (`SIM_FIX_FATIGUE.b2bEnergy` 0.08, coaching audit L4).

**Coaches** (`common/coachSystems.ts`, coaching audit C1). The head coach and coordinators move every make probability: offense
`+0.007 × offStrength + 0.003 × motivation` for his team's shots, defense `−0.007 × defStrength − 0.003 × motivation` on the opponent's
(strengths and motivation are `(rating − 50)/15`, bounded ±2; `STRENGTH_MAKE_FACTOR`, `MOTIVATION_MAKE_FACTOR`), plus system fit
(0.004 per unit) and a 0.005 penalty while a new system installs. Late in close games (final period, last 5 minutes, within 8) his game
management adds `0.008 × z(mgmt) + 0.003 × z(mot)` to the make (`clutchMake`); game management is generated with 1.4× the spread
around 50 it had (`MGMT_SPREAD`). Measured: an elite head coach (league top 5%) is worth 7.3 wins a season (SE 0.75) more than a poor
one (bottom 5%) with the same roster.

**Defensive tracking** (Advanced Tracking, recording only). Every field goal attempt is credited to the shooter's matchup defender
(the blocker only when there is none), with its expected FG% (xFG), so a defender's DFG% allowed is compared with what his
assignments would shoot (`dfgVsX`, `rimVsX`, matchup difficulty `dDiff`); at the rim the help rim protector is credited
(`rimHelpFga/Fgm`). These feed the Tracking Defense pages, the DPOY/All-Defensive tracking term (§8) and nothing in the sim.

**Team synergy** (`updateSynergy`, `synergyFactor` 0.1). Each player counts as a fraction of a skill:
`sigmoid(composite, 15, cutoff)` with the skill-label cutoffs (§8). Offense: `5 σ(#3, 3, 2) + 3 σ(#B, 15, .75) + σ(#B, 5, 1.75)

- 3 σ(#Ps, 15, .75) + σ(#Ps, 5, 1.75) + σ(#Ps, 5, 2.75) + σ(#Po, 15, .75) + σ(#A, 15, 1.75) + σ(#A, 5, 2.75)`, ÷ 17, times
  `0.5 + 0.5 × (½ perimeter factor + ½ lineup spacing)`, plus traits (off-ball movement ±0.03, screens ±0.015 per player). Defense:
  `σ(#Dp) + 2 σ(#Di) + σ(#A, 5, 2) + σ(#A, 5, 3.25)`, ÷ 6. Rebounding: `σ(#R, 15, .75) + σ(#R, 5, 1.75)`, ÷ 4. Offensive minus
  defensive synergy (× 0.1) is added to **every make probability** and to the drive and post-up selection, and synergy is added to
  the team dribbling/passing/rebounding/defense composites. The first two shooters on the floor (the `3` term is centred on 2) and
  the first ball handler / first passer (centred on 0.75) are worth the most.

**Spacing** (Spacing & Shot Creation). A player's threat is `½ shootingThreePointer + ½ catchShoot`; below 0.40 he is a
non-shooter. The spacing around a shooter is the mean threat of his four teammates − 0.447, less 0.04 per non-shooter beyond the
first. It moves drive selection (`× 1 + 2.5 × spacing`), drive and post makes, and half of the synergy perimeter factor.

---

## 4. What blend does what: practical builds

Numbers below are per +10 rating points, for one player, from the formulas in §2-3 (before defense and fatigue; "pp" = percentage
points of make probability).

### Elite rim finisher / rim runner (hgt, wng, dnk, stre, spd, drb, jmp)

- **Make**: atRim = (1.1 hgt + .4 wng + .3 stre + .8 dnk + .2 oiq) / 280 (ratings audit 2 R1; it was 1.65 hgt / .3 dnk until then).
  +10 hgt = +1.6 pp per drive, +10 dnk +1.2 pp, +10 wng +0.6 pp, +10 stre +0.4 pp (with sub-ratings the dnk term reads finesse plus
  half the max-vertical lean, bounded ±15). Measured value per +10 (this guide's run, §1): hgt +0.77, dnk +0.16
  (0.90 and 0.17 before the change: the expected rise of dnk to ~0.3 did not show up; dnk also drives the dunk share and foul drawing).
- **Volume**: drive selection = (.8 hgt + .4 spd + .4 drb + .3 dnk + .2 oiq) on a 2.6 denominator; spacing around him matters more
  (2.5× per unit) than any rating, and a speed gap over his defender of 15-39 points adds up to +40%.
- **Fouls drawn**: drawingFouls = mean of hgt, spd, drb, dnk, oiq, **squared**: +10 in one of them is +0.02 composite → about
  +8% shooting fouls. Contact finishing (sub-rating) adds and-ones.
- **Not blocked**: length (.3 hgt + wng) above 0.5 cuts his chance of being blocked at the rim, up to −30%.
- Elite knee: above 0.63 atRim only 25% counts (help defense), so 95 height adds little over 85.
- **Blend**: height decides the make (finishing a distant second); spd + drb + dnk + oiq for volume and free throws; wng for not getting blocked.

### Post scorer (ins, hgt, stre, oiq)

- Make: 0.193 + 0.6 × (.8 hgt + .5 stre + .2 spd + 2 ins + .4 oiq)/390: +10 ins = +3.1 pp, +10 hgt +1.2 pp, +10 stre +0.8 pp.
- Volume: post-ups are rare (0.34 base weight × 0.4 play types), driven by hgt and stre, and by a height gap over his defender
  (12+ points: up to +60% post-ups; switches leave smalls on him).
- With sub-ratings: post moves (bigs) or the floater (small players) and close shots replace ins in the make.
- Measured sim value of ins: +0.08 ± 0.025 per +10 (this guide's run; +0.08 in the second audit, +0.14 in the first audit's after-run,
  +0.02 before its steeper post-up make): post-ups are still a small share of shots, and for guards ins was worth nothing in the
  second audit's by-group run (−0.03 ± 0.08).

### Three-point sniper / 3&D wing (tp, csh, oiq, pdef, spd, wng)

- Make: 0.352 + 0.30 × (tp + .1 oiq)/110: +10 tp = +2.7 pp on every three (knee at 0.85, i.e. tp ≈ 88-90).
- Volume: the three draw rises steeply from composite 0.35 to 0.45 (squash 0.1 → 0.45), so going from a 30 to a 45 three-point
  rating changes a player from "never shoots threes" to "shoots them"; the top end is squashed and kneed.
- Catch-and-shoot: centered on his own shot mix (ratings audit 2 R2): a jumper off a pass + 0.32 × gap × (1 − a), a self-created one
  − 0.32 × gap × a, with a his share of jumpers off a pass this game (from a 0.75 prior worth 6 jumpers). His expected make over his
  own mix is unchanged by the lean; it pays only when it matches how he gets his jumpers. Measured: +10 lean (csh +5, dsh −5) is worth
  +0.12 a game (this guide's run; +0.16 in the second audit; spacing reads csh), where it was about +0.6.
- Spacing: his threat (½ three + ½ catch-and-shoot) raises every teammate's drive selection and rim/post make; below 0.40 he is a
  non-shooter who cramps the floor. Two shooters on the floor is the centre of the `3` synergy sigmoid.
- Defense: perimeter composite (1.75 spd, 1.5 pdef, .5 wng, .5 jmp, .25 hgt, .25 stre) contests jumpers, forces steals and puts
  him on the opponent's best perimeter player (matchups).
- Measured (this guide's run, 32,000 games): tp +0.81 per +10 with csh/dsh moving with it (+0.69 alone), the largest single value in
  the game after height; derived csh +0.24, dsh 0 (it only counts through the gap, and the gap is centered).

### Stretch big (hgt, wng, idef + tp, csh)

- Gets the rim protection and rebounding of a big (height and length) and takes his defender away from the paint: spacing
  counts his threat like anyone's, and the `3` synergy counts him.
- Pick & Pop badge (needs hgt ≥ 50, tp ≥ 40) reads catch-and-shoot, spot-up, height and the screens trait.

### Floor general (pss, drb, oiq, bsc, spd)

- Team passing (drb .4, pss 1, oiq .5) raises the assist chance and the assisted-make bonus; dribbling (drb, spd) and ball security
  (bsc 2, drb/pss/spd .5) protect the ball: each is a 5-man average, weighted to the ball handlers (1.5/1.2/1.0/0.7/0.6).
- Creation (drb 1, pss 1, oiq .6, bsc .6) to the **4th** power decides who sets up shots; a better passer's assisted shots go in
  more (`+0.025 × passing / 0.525`: a 0.78 passer adds +3.7 pp instead of +2.5).
- B (dribbling ≥ 0.68) and Ps (passing ≥ 0.63) are the second- and third-biggest offensive synergy terms: one of each on the floor
  is worth a lot, a third adds little.
- Turnover blame follows the ball (usage and creation), so a floor general commits many turnovers; ball security and oiq lower his
  share.

### Rim protector (hgt, wng, jmp, idef, stre)

- Blocking = 1.5 hgt + 1.25 wng + 1.5 jmp + .75 idef; team block chance is `0.2 × (team blocking)²` and the best blocker on the floor
  gets nearly all of them (power 10).
- Interior defense (1.75 hgt, 1 wng, 1 stre, .25 spd, .5 jmp, 2.25 idef) contests every shot at the rim/post (half of its defense)
  and the five's best is the help's rim protection (contests and deters drives).
- The rim protector's own make effect on drives and putbacks (Game Sim Fixes) reads mostly **idef**, not size (sim audit 3): 0.8 ×
  (hgt .75, wng .75, jmp .5, idef 3) + 0.2 × interior defense; without expanded ratings hgt 1.25, jmp .5, diq 3. The same value
  picks who protects the rim (the drive's own defender if he is within 0.05 of the best on the floor).
- Blocks have a soft cap (a blocker above 4× the five's mean block weight keeps 40% of the excess), rebounds too (1.4×, 50%).
- The rim-protection positional share gives the biggest player 1.6× weight in the team's interior defense, blocking and rebounding.
- Di (≥ 0.595) is worth 2× Dp in defensive synergy.

### Rebounder (hgt, wng, oreb/dreb, oiq, idef)

- Defensive and offensive rebounding composites are 1 hgt + .6 wng + 2.5 oreb/dreb + .5 oiq + .4-.6 idef (+ a little stre/jmp).
- The team's chance is `0.748 (1 + DRB) / (1 + ORB)`; **who** gets the board is steep (power 3 defensive, 5 offensive). Measured sim
  value per +10 (this guide's run): oreb +0.06, dreb +0.15, reb +0.03 (second audit +0.14, +0.14, +0.06; first audit after-run +0.12, +0.08,
  +0.07; before it +0.05, +0.02, +0.02 with the "2 +" and height 1.5): defensive rebounding pays, offensive rebounding barely (Putback
  Boss / Hustle Rebounder badges and the hustle trait now share that job), and height and length still win most boards.
- R (≥ 0.62) feeds rebounding synergy (+0.1 × synergy to the team rebounding composites).

### Volume scorer / usage (dnk, tp, ins, fg, spd, hgt, drb, oiq)

- The sim usage composite (weights sum 5.1) is raised to 1.9 then to 1.6 in the draw (≈ power 3): a +10 in dnk or tp (or +20 in
  fg) is +0.02 usage, about +12% shot weight for a 0.5 player; +0.05 usage (a +10 in all of dnk, tp, drb and spd) is about +33%. Inside scoring (0.6) and mid-range (0.5) count less than dunks and threes (1).
- The V skill label reads this same sim usage (cutoff 0.61), so V means what the sim's shot share means.
- Shots go up but help defense follows: above 32% of his five's shot draw his makes drop (−0.8 × the excess, 30% of that on
  jumpers), and no one gets more than 30% of the draw at full weight.

### Clutch (traits + ratings)

- Ratings: in NBA clutch time (last 5 minutes of the final period or OT, within 5) the Star & Clutch calibration multiplies the
  shooter and creator draw powers by 1.3 (stars take over) and every shot's make by −0.035 (the defense tightens). So **usage** decides who takes clutch shots, and his shooting ratings decide if they go in.
- Traits add to the make in clutch time: clutch ±0.04, veteran savvy ±0.012, temper ±0.015 (at full clutch weight: last 2 minutes
  of the final period, within 3 points), and the Clutch Gene badge (reads the clutch and late-game IQ traits) up to +0.01 × tier,
  inside the ±0.045 badge cap; a shot's traits and badges together are capped at ±0.08.
  See §9 for the arithmetic.

### Perimeter stopper / ball hawk (spd, pdef, wng, lateral quickness, steals sub)

- Perimeter defense (1.75 spd, 1.5 pdef) is the steal chance numerator (team) and the jumpers' defense; matchups put the best
  perimeter defender on the best scorer, whose shot share then drops (an elite fit takes up to 8% of his man's weight).
- Who gets steals: stealing composite (spd 1, pdef 1.75, wng .5, constant 50) — the constant flattens it, but the power 4 and the
  perimeter factor concentrate steals on the quick, long perimeter defender.
- Lateral quickness (sub) replaces speed in on-ball defense and defending drives; straight-line speed doesn't help there.

---

## 5. Worked examples

Composites computed with the code's own weights (`compositeRating` with the expanded, sim-fixed set, run for this version); ovr with
the `ratingsModelVersion` 2 weights and fudge of §6 (the 3&D wing is 69, one lower than with the version-1 weights, the center 60,
one higher). "Base make" is before defense, fatigue, synergy and the rest.

| Rating                               | Avg rotation player              | 3&D wing                         | Rim-running center               | Floor general PG                                                                                                                                                                  |
| ------------------------------------ | -------------------------------- | -------------------------------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| hgt / wng                            | 48 / 49                          | 52 / 62                          | 72 / 78                          | 30 / 32                                                                                                                                                                           |
| stre / spd / jmp / endu              | 52 / 55 / 51 / 47                | 55 / 68 / 62 / 60                | 70 / 45 / 68 / 50                | 42 / 82 / 60 / 62                                                                                                                                                                 |
| ins / dnk / ft / fg / tp             | 44 / 50 / 48 / 48 / 49           | 40 / 55 / 75 / 60 / 72           | 55 / 80 / 55 / 35 / 25           | 38 / 50 / 82 / 65 / 70                                                                                                                                                            |
| oiq / pdef / idef                    | 50 / 49 / 51                     | 55 / 68 / 52                     | 50 / 45 / 79                     | 72 / 56 / 40                                                                                                                                                                      |
| drb / pss / bsc                      | 55 / 53 / 56                     | 52 / 48 / 58                     | 35 / 40 / 45                     | 82 / 80 / 76                                                                                                                                                                      |
| oreb / dreb / csh / dsh              | 51 / 52 / 48 / 49                | 40 / 50 / 80 / 52                | 78 / 66 / 32 / 28                | 30 / 46 / 62 / 73                                                                                                                                                                 |
| **ovr**                              | 55                               | 69                               | 60                               | 66                                                                                                                                                                                |
| usage (sim) / ^1.9                   | .497 / .265                      | .577 / .352                      | .503 / .271                      | .605 / .385                                                                                                                                                                       |
| three / FT composite                 | .491 / .48                       | .705 / .75                       | .273 / .55                       | .702 / .82                                                                                                                                                                        |
| atRim / postMake / midMake           | .493 / .470 / .487               | .548 / .474 / .592               | .734 / .594 / .408               | .403 / .426 / .612                                                                                                                                                                |
| dribbling / passing / creation       | .55 / .53 / .54                  | .60 / .51 / .52                  | .40 / .42 / .41                  | .82 / .78 / .78                                                                                                                                                                   |
| rebounding / blocking / length       | .50 / .50 / .49                  | .51 / .58 / .60                  | .71 / .73 / .77                  | .39 / .41 / .32                                                                                                                                                                   |
| defense / interior / perimeter       | .51 / .50 / .52                  | .60 / .55 / .65                  | .64 / .74 / .54                  | .50 / .40 / .61                                                                                                                                                                   |
| drawingFouls / fouling               | .516 / .465                      | .564 / .370                      | .564 / .575                      | .632 / .250                                                                                                                                                                       |
| Skill labels                         | —                                | 3, Dp                            | A, Di, Po, R                     | 3, B, Dp, Ps                                                                                                                                                                      |
| Base make 3P / rim / post / mid / FT | .499 / .728 / .475 / .564 / .738 | .564 / .751 / .477 / .627 / .900 | .434 / .795 / .549 / .517 / .780 | .563 / .691 / .449 / .639 / .942                                                                                                                                                  |
| Shooting foul factor                 | 0.69                             | 0.83                             | 0.83                             | 0.96 · Difficult Shots: pull-up 1, stre .8, close .6, hgt .3 [fg ≥ 50] · Trailer: C&S 3 1, spd 1, endu .5 [tp ≥ 50] · Rip Through: oiq 1, pull-up .6, OTD 3 .6, stre .4 [fg ≥ 50] |
| Energy drain per minute              | .0283                            | .0247                            | .0275                            | .0242                                                                                                                                                                             |

What they do in games:

- **3&D wing.** A three-point composite of 0.705 makes him a regular three-point shooter (the squash leaves 0.55 + 0.155 × 2/3 ≈ 0.65
  for the tendency), with a base make of .563: against an average defense (−0.25 × ~0.51 ≈ −0.13) and normal fatigue that is roughly
  41-43% from three, more on assisted ones (catch-and-shoot gap .80 − .52 = .28 → +4.5 pp assisted, −4.5 pp on pull-ups). His
  spacing threat ½(.705 + .80) = .75 is far above the 0.447 reference, so his teammates drive more and finish better. On defense his
  0.652 perimeter composite earns the Dp label (synergy) and the opponent's best perimeter scorer.
- **Rim-running center.** Rim make base .795 (atRim .734, past the 0.63 knee: only .63 + .25 × .104 counts) → roughly 65-67% at the
  rim after defense. Rebounding .71 and blocking .73 make him the team's rebounder and nearly its only shot blocker (blocking¹⁰ in
  "who blocks"). A three-point composite of .27 means essentially no threes (squashed to 0.08) and a threat of ~0.30: a
  non-shooter, so a second non-shooter next to him costs the lineup 0.04 spacing. He fouls a lot (fouling .575).
- **Floor general.** Creation .78 makes him the lineup's creator (power 4: (.78/.54)⁴ ≈ 4.4× an average player's weight). Usage
  .605 → .385 after the 1.9 power: the team's first option. He takes and makes threes (.563 base) and free throws (94% base, near the
  95% cap), draws fouls (0.96 factor vs 0.69 average), and his passes add +3.7 pp to teammates' assisted shots. His team's
  turnover rate falls through dribbling and ball security, but most of the turnovers that do happen are his.

---

## 6. Ovr, pot and positions

### Ovr (Sim-Calibrated Ovr, expanded — every league)

`player/ovr.basketball.ts`, weights in `player/ovrWeights.basketball.ts` (generated by `src/test/ovrFit/fit.script.test.ts` from the
whole-game perturbation study, traits and badges on, fg/tp moved with csh/dsh; `ratingsModelVersion` 2, ratings audit 2):

```
raw = −5.6855 + .1409 hgt + .0665 stre + .1182 spd + .0511 jmp + .0361 endu + .0081 ins + .0328 dnk + .0249 ft
      + .0045 fg + .1399 tp + .0767 oiq + .0570 drb + .0446 pss + .0615 wng + .0586 pdef + .0790 idef
      + .0107 oreb + .0224 dreb + .0644 csh + .0248 bsc            (diq, reb, dsh: 0; diq's direct sim value is in pdef/idef)
ovr = round(raw + fudge(raw)), clamped 0-100
fudge: +8 at raw ≥ 68; 4 + (raw − 50) × 4/18 for 50-68; −5 + (raw − 42) × 9/8 for 42-50; −5 − (42 − raw) × 5/11 for 31-42; −10 below
```

Height (.141), three-point shooting (.140) and speed (.118) are the biggest weights, then idef (.079), oiq (.077), catch-and-shoot
(.064), wng (.062), pdef (.059), drb (.057). Against version 1 (the ratings audit's fit): csh .087 → .064, stre .058 → .067, ins .024 →
.008, fg .009 → .005 (the jumper-style centering took most of the lean's value), dnk .026 → .033. corr(ovr, on-court +/- per 48) over
player records with 500+ minutes: 0.441 with these weights (0.433 with version 1; a score weighted by the measured sim values
themselves reaches about the same, so ovr is about as close to the sim as a linear formula gets). One point of raw is worth 1.22 ovr
between 50 and 68. The stock BBGM formula is kept in the code for leagues with the setting off but no league uses it now. Player value
(`player.value`) mixes in 10% PER-based value (20% in stock). An older league's ovr, pot, skills and value are recomputed once on load
after a re-fit (game attribute `ratingsModelVersion`, `player/ratingsModelVersion.ts`, now 2).

Rotation players: mean ovr 54.0, sd 6.9, p90 63, p99 73 (top 300 by ovr in a new league, second audit; a league settles about 2 lower).

### Pot

`player/develop.ts monteCarloPot`: under 29, his current ratings are developed season by season to 29 (`developSeason`, average
coaching, his scoutable development rates) many times; pot is the **75th percentile** of his peak ovr over those runs (never below
his ovr). At 29+ pot = ovr. The secret aging curve, work ethic and hidden growth profiles are never used (so pot can't leak them).
30 runs (`NUM_SIMULATIONS`) on a seeded stream of their own (seed from his ratings, age and development rates: same ratings → same
pot; the game's random numbers untouched). Players ≤22 also store and show the 25th-75th percentile range. Calibration (progression
audit): a young player's best ovr to 29 reaches his pot ~27-31% of the time.

**New random leagues** (`league/create/calibrateTopTail.ts`, progression audit item 1): after generation the top 30 players by ovr
are moved to a long-running league's steady state by rank (84, 80, 77, 75, 74, … 63; `STEADY_STATE_TOP_OVRS`), lowered all the way
or raised by at most 4 (`MAX_RAISE`), by moving every developed rating except height and wingspan a point at a time, so a new
league's stars neither fade nor rise over its first 10-15 seasons.

### Positions (Improved Positions)

`common/archetypes/position.ts`:

1. **Length** in inches = `66 + 0.27 × (hgt + 0.264 × (wng − hgt) + 0.834 × build)`, where build = .1 stre + .15 reb (0.7 dreb +
   0.3 oreb) + .1 idef + .05 ins − .05 spd − .05 pdef, each against his average rating.
2. **Ball skills** = (1.2 pss + drb + .6 tp + .5 spd + .4 oiq + .3 pdef)/4 − 0.464 × level; **playmaking** = (1.4 pss + .9 drb +
   .4 oiq + .3 bsc)/3 − 0.464 × level, replaced by his assist and usage rates once he has real minutes.
3. **Band**: length moved toward guards for playmakers (`length − 5.17 × (play − 0.5)`): guard below 77.3", wing below 82.3", else big;
   never a big under 6'4", never a guard at 7'0"+. Then the nearest position centroid within the band (PG, G, SG / SG, GF, SF, F / PF,
   FC, C), sticky to his current position.

Position matters in games through the positional team composites (it adds a bonus to "how big he plays" for interior and rebound
shares: C +4 … PG −3), archetype labels, All-Defensive team slots and AI roster balance. The sim itself never reads the position
label for shooting.

---

## 7. Development and aging

`player/developSeason.basketball.ts`, `player/realisticAging.basketball.ts`, `player/careerAging.ts`,
`common/playerTraits/development.ts`.

**One base change per season**, shared by every rating: by age +2 (≤21), +1 (22-25), 0 (26-27), −1 (28-29), −2 (30-31), −3 (32-34), −4
(35-40), plus noise (sd 5 bounded −4..+20 at ≤23, −4..+10 at 24-25, sd 3 bounded −2..+4 after), plus work ethic and the aging curve
(traits), scaled by coaching. Each rating then changes by `(base + its age modifier) × uniform(0.4, 1.4)` within its limits.

**Realistic Aging (from 23)**: each rating has its own target yearly change. Since 2026-11 (progression audit) a target is the
_realized_ mean change (the modifier allows for the noise mean and the 0.9 mean scale, and these ages round stochastically instead of
flooring, which used to cost ~0.5 a year). Current targets, 23 / 24 / 25 / 26 / 27 / 28 / 29:

| Rating group | 23     | 24     | 25     | 26   | 27    | 28   | 29    | 30-31       | 32-33 |
| ------------ | ------ | ------ | ------ | ---- | ----- | ---- | ----- | ----------- | ----- |
| ins, fg, tp  | +0.4   | +0.4   | +0.3   | +0.4 | +0.4  | +0.4 | −0.65 | −0.65       | −1.85 |
| drb, pss     | +0.4   | +0.4   | +0.3   | +0.4 | +0.4  | +0.4 | −1    | −1          | −1.85 |
| oiq, diq     | +1.3   | +0.7   | +0.4   | +0.3 | +0.15 | +0.1 | −0.15 | −1          | −1.85 |
| endu         | +2.3   | +1     | +0.3   | +0.2 | 0     | −0.2 | −0.45 | −1.1 / −2.7 | −2.7  |
| spd*         | (+0.6) | (+0.6) | (+0.6) | −0.2 | −0.5  | −1.3 | −2.25 | −3.45       | −4.5  |
| jmp*         | (+0.6) | (+0.6) | (+0.3) | −0.5 | −1    | −1.6 | −2.45 | −3.65       | −4.6  |

\* their +2 change limit clips young gains, so the 23-25 entries realize about 0. Full tables (stre, dnk, ft, reb, 34-40) in
`realisticAging.basketball.ts`. Measured aging curve: ovr peaks at 26-27 (skills grow +0.4 a year to 28, speed and
jumping fade from 26 and fall faster from 28: ratings audit 2 rec 8). The older table below is kept for reference
(targets before the floor):

| Rating group           | Up to 25                        | 26-28                              | 29-31        | 32-33        | 34-35 | 36-40 |
| ---------------------- | ------------------------------- | ---------------------------------- | ------------ | ------------ | ----- | ----- |
| spd                    | +1.3                            | −0.2 (26-27), −2 (28-29)           | −3.3 (30-31) | −4.5         | −5.5  | −5.5  |
| jmp                    | +1.3                            | −0.2 (26), −0.9 (27), −2.2 (28-29) | −3.5         | −4.7         | −5.8  | −5.8  |
| stre                   | +0.6                            | 0 (26-27), −0.6 (28-30)            | −2 (31-32)   | −3           | −4    | −4    |
| endu                   | +0.2                            | 0 (to 29), −0.7 (30)               | −2.5 (31-33) |              | −3.4  | −4.4  |
| dnk                    | +0.6                            | −0.1 / −0.8                        | −1.9         | −2.8         | −3.5  | −3.5  |
| ins, fg, tp (shooting) | +0.5                            | +0.1                               | −0.2         | −1.5         | −2    | −3    |
| ft                     | +0.4                            | +0.3 (to 29)                       | −0.4         | −1.2 (to 34) | −1.9  | −1.9  |
| oiq, diq               | +4 (≤22), +3 (23), +0.2 (24-25) | +0.35 (to 29)                      | −0.6         | −1.5         | −2    | −3    |
| drb, pss               | +0.5                            | 0                                  | −0.6         | −1.5 (to 34) | −2.4  | −2.4  |
| reb                    | +0.6                            | 0 (to 29)                          | −0.5         | −1.2 (to 34) | −1.9  | −1.9  |

Speed and jumping lose another 0.65 a year after 30 for a center's height (`bigExtra`, scaled from 0 at a wing's). From 35 to 38 every rating
declines 0.8/1/1/0.6 less (useful veterans). Peak ages measured: IQ and FT ~29, perimeter defense ~27, interior defense and
defensive rebounding ~31. Ovr vs peak at 31/33/35 (second audit, 2,000 generated 19-year-olds aged to 42, `aging.script.test.ts`): guards
−5.0 / −9.9 / −15.4, wings −5.3 / −10.8 / −16.2, bigs −6.2 / −11.7 / −17.0; that run, before the progression audit's realized targets, peaked at 25 on average; with them the
curve peaks at 26-27 (`realisticAging.basketball.ts`). Up to 22 the stock BBGM formulas apply (IQ +4/+3 a year,
big change limits for the young).

**Athletic vs skill ratings.** Athletic: spd, jmp, endu, dnk, stre (and the "fade" sub-ratings: blocks, steals, perimeter D, contact
finishing, offensive boards, straight-line speed, lateral quickness, max vertical — which decline 1.2× from 23, 1.6× from 28,
2× from 31). Skill: shooting, IQ, passing, rebounding (and the "hold" subs: interior D, range, catch-and-shoot, touch, finesse,
spot-up, defensive boards, ball security, vision, accuracy, post moves — 0.5-0.7× of a decline). Expanded ratings drift from perimeter
to interior defense and from offensive to defensive rebounding with age (stopping at 31).

**Career Aging.** Wear: career minutes (playoffs ×1.5) against 1,600 a season since 21, in units of 14,000 (−1..+1.5), take
−1 a year per unit off spd, jmp, endu, dnk (−0.25 off the rest), ramping in 27-31. Style: high flyers lose up to 1.1 a year more
athleticism from 29-32, shooters/passers/post players age gracefully. Reinvention: 28-36 year olds whose speed/jumping faded improve
their specialty up to +1 a year. Major injuries (ACL, Achilles…) take a seeded loss by severity and age (an ACL at 27: about 5-6 spd
and jmp, 4 endu); 7% are "never the same". From 39, spd/jmp/dnk lose another 1.5+ a year. Young players (≤23) who played more
last season develop a little more (±0.6 rating points a year at the extremes, centred).

**Traits in development.** Work ethic adds `z` (≤24) or `0.5 z` rating points to the base change and scales bad rolls by
`1 − 0.35 z`, centred over the league. The secret aging curve (early bloomer 20%, late bloomer 20%, graceful 15%, normal 45%) adds:
early +2 (≤21), +1 (22-23), −1 (26-30), −0.5 after; late −1.5 (≤21), −0.5, +0.5 (24-25), +1.5 (26-29), +0.5 (30-31); graceful
+1 (30-31), +1.75 (32-35), +0.75 (36), centred at every age. Veteran savvy mentors: young teammates get up to ±0.5 ovr (zero-sum).

Hover a season's ovr on the player page for the breakdown ("Age and development", "Coaching", "Work ethic and aging curve",
"Playing time", "Injuries").

---

## 8. Archetypes, 2K badges and skill labels

### Skill labels (stored, not shown in basketball)

Computed in `player/skills.ts` against `common/skillCutoffs.ts`; the game sim's synergy counts exactly the same composites and
cutoffs. With expanded ratings and sim fixes (every league; shares over the second audit's 1,200 rotation players, where the 3 label
is more common than before the ovr re-fit because the re-fit puts more shooters in the top 300):

| Label | Composite                                                      | Cutoff | Share of rotation players (measured) |
| ----- | -------------------------------------------------------------- | ------ | ------------------------------------ |
| 3     | shootingThreePointer (oiq .1, tp 1)                            | 0.59   | 28.8%                                |
| A     | athleticism (stre, spd, jmp 1; hgt .75)                        | 0.63   | 6.3%                                 |
| B     | dribbling (drb, spd)                                           | 0.68   | 10.3%                                |
| Di    | defenseInterior (expanded)                                     | 0.595  | 13.5%                                |
| Dp    | defensePerimeter (expanded)                                    | 0.607  | 8.6%                                 |
| Po    | shootingLowPost (stock: hgt 1, stre .6, spd .2, ins 1, oiq .4) | 0.61   | 6.8%                                 |
| Ps    | passing (drb .4, pss 1, oiq .5)                                | 0.63   | 12.8%                                |
| R     | rebounding (expanded)                                          | 0.62   | 12.7%                                |
| V     | usage (sim: ins .6, dnk 1, fg .5, tp 1, spd/hgt/drb/oiq .5)    | 0.61   | 4.1%                                 |

They are shown nowhere in basketball (the 2K badges replaced them), but they drive synergy, AI "looking for" in trades, draft
decisions and scouting notes. Rough rating equivalents for an otherwise average player: **3** ≈ tp 60 with oiq 50; **B** ≈ drb +
spd ≈ 136 (e.g. 68/68); **Ps** ≈ pss 68 with drb 60, oiq 55; **Di** ≈ a tall (hgt 65+) big with idef 65.

### 2K badges (86, always shown; sim effects on by default)

`common/tieredBadges/definitions.ts`. Each badge score is a weighted average of ratings, sub-ratings, expanded ratings, traits
(`tr_…`) and derived inputs (`ape = 50 + 2.5 × (wng − hgt)`, `small = 100 − hgt`, `tpBal` = weaker of C&S and OTD three, `swch` =
weaker of perimeter and interior D). Gates are minimums/maximums on base ratings. **Tiers are percentiles among rotation players
(top 10 by ovr per team) this season**: Bronze 85th, Silver 93rd, Gold 97.5th, Hall of Fame 99.3rd, Legend 99.9th (one Legend per
badge). Badge points (Bronze 1 … Legend 5) are capped by ovr (16 at 70+, 8-14 at 60-69, 3-7 at 50-59, 1-3 below) and a player keeps
at most 6. So a badge has no fixed rating threshold: it is "top 15% of the league's rotation in this blend".

| Category   | Badge: score inputs (weights) [gate]                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Finishing  | Acrobat: finesse 2, max vert .8, handle .4, straight speed .4 [dnk ≥ 50] · Posterizer: contact 1.4, max vert 1.2, stre .6, dnk .4 [dnk ≥ 55, jmp ≥ 45] · Post Control: post moves 2, stre .7, hgt .5, oiq .4 [ins ≥ 50] · Fearless Finisher: contact 2, stre .9, close .5, endu .2 [dnk ≥ 50] · Rise Up: standing reach 1.4, close 1, hgt .8, wng .5 [hgt ≥ 45] · Putback Boss: off. reb 1.5, close 1, reach .6, oiq .3 [reb ≥ 50] · Float Game: floater 2, close .5, oiq .4, handle .3 [ins ≥ 45] · Hook Specialist: floater 1.2, hgt 1.2, wng .6, post .5 [hgt ≥ 50] · Layup Mixmaster: finesse 1.2, floater 1, handle .6, oiq .4 [dnk ≥ 45] · Giant Slayer: finesse 1, floater .8, small 1.2, max vert .4 [hgt ≤ 45, dnk ≥ 45] · Slithery: finesse 1.2, lateral 1, floater .4 [dnk ≥ 45] · Masher: close 1.5, stre 1, hgt .6 [ins ≥ 50] · Transition Threat: straight speed 1.2, finesse .6, contact .6, endu .4, motor .4 [dnk ≥ 50] · Roll Finisher: contact 1, reach 1, hgt .8, handle .4 [hgt ≥ 50, dnk ≥ 50] · Backdoor Cutter: off-ball 1, finesse .8, spd .8, oiq .5 [dnk ≥ 45] · Post Spin Technician: post moves 1.5, lateral .8, handle .5, stre .4 [ins ≥ 50] · Mismatch Expert: creation 1, stre .8, post moves .6, straight speed .6 [oiq ≥ 50] · Body Control: oiq 1, finesse .8, lateral .6, stre .4 [drb ≥ 45] |
| Shooting   | Catch & Shoot: C&S 3 2, spot-up .6, range .5, ft .3 [tp ≥ 50] · Deadeye: OTD 3 2, pull-up .9, creation .4 [tp ≥ 50] · Limitless Range: range 2.5, tp .5 [range ≥ median] · Mid-Range Maestro: pull-up 1, spot-up 1, fg .4, oiq .3 [fg ≥ 50] · Free-Throw Ace: ft · Corner Specialist: C&S 3 1, off-ball 1, shot discipline .6, small .3 [tp ≥ 50] · Spot-Up Sniper: spot-up 2, off-ball .6, shot discipline .5 [fg ≥ 50] · Pick & Pop: C&S 3 1, spot-up 1, hgt 1, screens .6 [hgt ≥ 50, tp ≥ 40] · Space Creator: OTD 3 1, lateral 1, creation .6 [tp ≥ 45] · Agent 3: tpBal 2, creation .5, off-ball .5 [tp ≥ 55] · Set Shot Specialist: ft .8, spot-up .6, C&S .6, consistency 1 [ft ≥ 55]                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Playmaking | Dimer: vision 1.4, accuracy 1.2, oiq .4 [pss ≥ 50] · Handles: handle 2, straight speed .5, lateral .3 [drb ≥ 50] · Shot Creator: creation 2, OTD 3 .6, pull-up .6, handle .5 [drb ≥ 50] · Bail Out: accuracy 1, ball sec .8, hgt .6, handle-under-pressure .5 [pss ≥ 45] · Ball Security: ball sec 2, oiq .4, handle .3 [drb ≥ 45] · Ankle Breaker: handle 1, lateral 1, small .6, handle-under-pressure .4 [drb ≥ 55] · Needle Threader: accuracy 2, wng .6, shot discipline .3 [pss ≥ 50] · Floor General: oiq 1.2, vision .6, leadership .8, veteran savvy .6 [pss ≥ 50] · Lob City Passer: vision 1, straight speed .8, handle .5, accuracy .4 [pss ≥ 55] · Post Playmaker: vision 1, post .8, hgt 1, accuracy .5 [hgt ≥ 50, pss ≥ 45] · Quick First Step: straight speed 1.2, creation .8, stre .3, oiq .3 [drb ≥ 50] · Unpluckable: ball sec 1, stre 1, handle-under-pressure .8 [drb ≥ 45] · Handoff Hub: stre 1, accuracy .8, hgt .6, oiq .6 [pss ≥ 45] · Gravity: range 1.2, off-ball 1, spd .6 [tp ≥ 60]                                                                                                                                                                                                                                                                                                                |
| Defense    | Rim Protector: blocks 1.5, interior D 1, hgt .7, wng .6, reach .4 [hgt ≥ 45] · Glove: steals 2, wng .4, lateral .3 · Clamps: perimeter D 2, lateral 1, wng .4, steals .2 · Post Lockdown: interior D 1.5, stre 1, hgt .7 [hgt ≥ 40] · Interceptor: steals 1, diq 1, wng .8, straight speed .4 · Pick Dodger: perimeter D 1, lateral .6, motor .8, endu .5 · Challenger: perimeter D 1, wng 1, hgt .6, max vert .5 · Anchor: diq 1.2, blocks .6, interior D .6, leadership .6, hgt .4 [hgt ≥ 50] · Off-Ball Pest: motor 1, hustle 1, perimeter D .8, endu .4 · Paint Patroller: blocks 1, straight speed .8, max vert .8, diq .4 [hgt ≥ 45] · Charge Taker: hustle 1, diq 1, foul discipline .6, stre .4 · Switchblade: swch 2, lateral .5, defensive versatility .6                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Rebounding | Boxout Beast: def. reb 1.5, stre 1, hgt .6 [reb ≥ 50] · Rebound Chaser: off. reb 1, def. reb 1, max vert .5, straight speed .3 [reb ≥ 50] · Hustle Rebounder: off. reb 1, hustle 1, motor .6 [reb ≥ 45] · Tip-In Specialist: max vert 1, wng 1, off. reb .8, reach .4 [reb ≥ 50, hgt ≥ 45] · Worm: off. reb 1, lateral .8, straight speed .6, small .5 [reb ≥ 45] · Outlet Passer: def. reb 1, accuracy 1, vision .6 [reb ≥ 50]                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Physicals  | Pogo Stick: reach 1, max vert 1, endu .3 · Brick Wall: stre 2, hgt .4 · Fast Twitch: straight speed 1.2, reach .9, spd .4 · Lateral Quickness: lateral 2, spd .4 · Iron Lungs: endu 2, spd .2 · Bulldozer: stre 1.2, straight speed 1, contact .6 [spd ≥ 45] · Workhorse: durability 1.5, endu .6, stre .5 · Pterodactyl: ape 2, wng .5 [ape ≥ 56] · Iron Man: stre .8, endu .6, hgt .4, reb .4                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Mental     | Clutch Gene: clutch 1.5, late-game IQ .8, oiq .5 · Relentless: motor 1.2, competitiveness 1, endu .4 · Steady Hand: consistency 1.5, shot discipline .6, oiq .3 · Coach on the Floor: oiq 1, diq 1, veteran savvy .8 · Big Stage: big-game 1.5, competitiveness .6, oiq .3 · Whistle Proof: diq 1.5, lateral .8 · Ice Water: ft 1, late-game IQ .8, competitiveness .6 [ft ≥ 55]                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |

**Sim effects** (`GameSim.basketball/tieredBadgesSim.ts BADGE_SIM`; every one of the 86 badges has one: the first 68 since `6015370`, the fifth set's 18 from the start). Sizes are at
Hall of Fame tier; tiers scale them by 0.3 / 0.55 / 0.8 / 1 / 1.15 for Bronze … Legend (`TIER_SCALE`). Each effect is centred on the
league by a calibration constant (`common/tieredBadges/effects.ts BADGE_CAL`, re-measured over seeds 1-8), so league averages do not
move: a holder gains what the average shooter, defender or rebounder loses. A shot's badge make effects together are capped at
**±0.045**, and its player traits plus badges together at **±0.08** (`cap`, `traitBadgeCap`; Big Stage is outside the badge cap but
inside the shared one). "His man" means his defender with Matchup Defense on (else the defense's mean).

- **Shot make, the shooter's own badges:** Catch & Shoot +0.012 (assisted threes), Corner Specialist +0.006 and Pick & Pop +0.008
  (assisted threes; Pick & Pop assisted mid-range too), Spot-Up Sniper +0.012 (assisted mid-range), Deadeye +0.010 (self-created
  threes, half on self-created mid-range), Space Creator +0.008 (self-created threes, half on mid-range), Shot Creator +0.012
  (self-created mid-range), Limitless Range +0.003 and Agent 3 +0.004 (every three), Mid-Range Maestro +0.015, Acrobat +0.014,
  Posterizer +0.012, Float Game +0.008, Giant Slayer +0.010, Masher +0.008 (at the rim; Masher in the post too), Layup Mixmaster
  +0.010 (his unassisted self-created drives), Transition Threat +0.025 (at the rim in transition), Post Control +0.022 and Hook
  Specialist +0.012 (post-ups), Putback Boss +0.03, Rise Up +0.012, Fast Twitch +0.012, Tip-In Specialist +0.012 (putbacks), Ankle
  Breaker +0.006 (his unassisted self-created shots), Steady Hand +0.015 (6 seconds or less on the shot clock), Relentless +0.15 ×
  (1 − his fatigue factor) (gives back part of the fatigue penalty), Clutch Gene +0.01 × the clutch weight of the moment, Big Stage
  +0.012 (playoff games).
- **Shot make, his passer / his team:** Dimer +0.012 (any assisted shot), Lob City Passer +0.015 (assisted shots at the rim), Post
  Playmaker +0.008 (assisted jumpers), Floor General +0.004 (every shot of his team, the best on the floor).
- **Shot make, the defense:** Clamps −0.02 (his man's jumpers), Challenger −0.008 (the defense's mean, jumpers), Off-Ball Pest −0.012
  (his man's assisted jumpers), Pick Dodger −0.012 (his man's unassisted self-created jumpers), Lateral Quickness −0.012 (his man's
  self-created drives), Switchblade −0.005 (his man's every shot), Rim Protector −0.016 (best on the floor, at the rim and
  putbacks), Anchor −0.006 (best on the floor, at the rim), Post Lockdown −0.02 (post-ups), Coach on the Floor −0.004 (the
  opponents' every shot, the best on the floor).
- **Blocks:** Rim Protector +12% block chance inside (best on the floor), Pterodactyl +6% on every shot (best on the floor), Paint
  Patroller +25% weight in who blocks, Slithery −15% on his own shots inside.
- **Fouls and free throws:** Free-Throw Ace +0.025 and Set Shot Specialist +0.012 FT make, Fearless Finisher +20% and Bulldozer +12%
  and-ones at the rim, Quick First Step +15% shooting fouls drawn on missed drives, Charge Taker +25% charges drawn by the man he
  guards, Whistle Proof −30% of his weight in who commits a foul.
- **Turnovers and steals:** Ball Security −5%, Handles −2.5%, Unpluckable −3%, Bail Out −3% (turnovers, mean of the offense on the
  floor), Glove +6% and Interceptor +5% (steal chance, best on the defense's floor), Needle Threader −5% (the opponents' steal chance,
  mean of his floor).
- **Rebounds:** Boxout Beast +0.012 and Rebound Chaser +0.006 defensive-rebound chance (the defense's best), Putback Boss +0.012 and
  Hustle Rebounder +0.006 offensive-rebound chance (the offense's best), +25% weight in who rebounds for Boxout Beast / Rebound Chaser /
  Putback Boss, Worm +20% (offensive boards), Pogo Stick +15% (both ends).
- **Energy and pace:** Iron Lungs −6% and Workhorse −4% of his energy drain, Brick Wall +4% of the opponents' drain (best on the
  floor), Outlet Passer +20% transition chance after his team's defensive rebound (best on the floor).
- **The fifth set** (each in a situation no other badge read): Roll Finisher +0.012 (his assisted finishes at the rim that are not
  cuts: the roll, the lob), Backdoor Cutter +0.02 (his cuts; Shot Zones' cut sub-zone), Mismatch Expert +0.015 (his post-ups on a
  smaller man and drives past a slower one: Matchup Defense's size and speed mismatches), Difficult Shots +0.02 (his heavily
  contested shots: Game flow's contest level), Trailer +0.02 (his threes in transition), Handoff Hub +0.012 (the passer of a shot the
  shooter created himself: the handoff or re-screen), Gravity +0.006 (his teammates' drives and post-ups, the best of the other four
  on the floor), Clutch Stopper −0.015 × the clutch weight (his man in clutch time; Clutch Gene's calibration now nets the two),
  all inside the ±0.045 cap; Post Spin Technician +20% and Rip Through +20% shooting fouls drawn on his missed post-ups / jumpers,
  Body Control −30% charges on his drives and post-ups, Verticality −12% opponents' shooting fouls and and-ones at the rim (best on
  the floor), Chase-Down Artist +25% block chance in transition (best on the floor), Menace +4% opponents' turnovers (best on the
  floor; inside the turnover stack cap), Transition Stopper −15% opponents' fast breaks after they rebound his team's miss (best on
  the floor), Loose Ball Hound +0.04 his team's chance to recover a blocked ball still in play (best on the floor, either end),
  Iron Man −25% of his injury rate in games, Ice Water +0.03 × the clutch weight on his free throws.

Badges that read a trait (`tr_…` inputs) and have a sim effect next to that trait's own effect: Clutch Gene (clutch trait; halved
and put inside the cap by the first audit), Big Stage (big-game trait: +0.025 playoff make of its own), Relentless (motor,
competitiveness), Steady Hand (consistency, shot discipline), Bail Out / Ankle Breaker / Unpluckable (handle under pressure), Pick &
Pop (screen), Corner Specialist / Spot-Up Sniper / Agent 3 (off-ball movement, shot discipline), Off-Ball Pest / Pick Dodger /
Transition Threat / Hustle Rebounder (motor, hustle), Floor General / Coach on the Floor / Anchor (leadership, veteran savvy),
Switchblade (defensive versatility), Workhorse (durability), Charge Taker (hustle, foul discipline). The fifth set reads no trait
whose own effect is its channel: Clutch Stopper reads clutch (whose effects are his own clutch shots, free throws and turnovers),
Gravity / Backdoor Cutter off-ball movement (lineup spacing), Menace / Ice Water competitiveness (close-game shots and turnovers),
Ice Water late-game IQ (decisions), Transition Stopper leadership (chemistry), Loose Ball Hound motor (energy); Iron Man, Verticality,
Roll Finisher and Handoff Hub leave out durability, foul discipline and screens. The shared ±0.08 cap bounds the
make stacks; the turnover, steal and energy stacks are multiplicative and uncapped. Measured in the second audit.

### Archetypes (labels)

`common/archetypes/` (engine v2, reading 31); every formula is in `docs/archetype-formulas.md`, the full list of names in
`docs/archetypes-list.md` (generated from the code) and the judging rulebook in `docs/archetype-rulebook.md`. In short:

- **What decides the label is the noun reading** (`v2/nouns.ts`, `v2/cover.ts`). Each of 27 skills (3PT, mid-range, post, finishing,
  rim protection, perimeter D, steals, handle, shot creation, passing, rebounding, offensive IQ, twelve reading-29 skills such as
  foul drawing, cutting, help D, post D, offensive boards, ball security, switchability, rim running, screen and roll, and the
  modifiers speed, leaping, strength, length, transition, motor) has a value from **base ratings, sub-ratings and visible traits**:
  3PT is `tp`, mid-range `fg`, post `ins`, rebounding `reb`; **finishing is the sim's at-rim make composite** (1.1 hgt, .4 wng, .3
  stre, .8 dnk, .2 oiq); passing mean(pss, pss, drb, oiq); shot creation mean(creation sub, drb, oiq); steals mean(steals sub, spd);
  perimeter D mean(pdef, perimeter-D sub, lateral sub) with no diq; rim protection mean(blocks sub, hgt, jmp) (idef without the sub).
- Each value is read as a percentile against the league's **rotation players** (the 10 best by ovr per team) **and** against his
  position group (guards, wings, bigs); the lower of the two is his standing. A skill may be named from the 65th percentile (offensive
  IQ 75th, reading-29 skills 80th), is a real skill from the 70th (85th), and weighs from 0 at the 60th to full at the 80th. Rim
  protection is held at 0.55 unless he is in the league's top 30% of the sim's blocking composite. Tiers: Good (56+ at the 70th), Great
  (72+ at the 85th), **Elite (85+ at the 95th)**; elite words need an elite skill, not an elite ovr.
- Every candidate name is scored by how much of his best four skill families it covers (−2 × the weight of a top-two family it leaves
  out, −0.3 for a second skill named, −0.6 for each beyond two; +0.15 special names, +0.35 gap names, +0.05 end words). Every word
  also passes a test on the rating it names: finishing words dnk ≥ 60 at the 65th percentile, scorer/creation words handle and
  creation at the 70th, rim words interior D or blocks at the 70th, athletic words the rating ≥ 80 at the 92nd, trait words the
  trait ≥ 75 (some 50-55). **2-Way** needs his best perimeter-D/rim-D standing and best offensive standing at the 80th, perimeter or rim
  D itself at the 90th, and by position on-ball D (guards, wings; pdef above the league's 60th) or rim D / switchability (bigs) at the
  75th: about 3% of players. A player with no real skill gets his lean and position ("3PT Wing", from the 35th percentile), else his
  position word.
- Position gates: no rim-protection words on guards, no post words on PG/G, no primary-handler words on FC/C below the 40th percentile
  of handle; "Stretch" only on PF/FC/C, "Four" on F/PF, "Five" on FC/C.
- A label is stored each preseason and kept only between near-equals: last season's name stays if it still qualifies (±0.02 slack),
  covers his top two families, is not a lower tier than the fresh pick, keeps every word's promise, and scores within 0.05 of it.
  Labels under confidence 35 show greyed as tentative; hovering a label shows the 2-3 ratings behind each word (from the ratings the
  user sees). The label also appears in the player popup and in the game data download.
- The older "classic" reading (composites → z-scores → build profile matches) still runs for the "why" rows and runners-up only.

So, roughly: a **3&D** name wants tp in the top 15-30% for his position group plus on-ball perimeter D in the top 15-25%; a **Rim
Protector** wants blocks, height and leaping in the top 30% and the sim's blocking composite in the league's top 30%; a **Playmaker**
wants passing (with handle and IQ) top 30% at his position; a finishing word wants the at-rim make composite top 30% **and** dnk 60+.

### Ratings in awards (briefly)

The default award formulas (`docs/audit-awards.md`) read ratings only through the box score and tracking: **DPOY / All-Defensive**
are a capped z-score composite of DBPM, DWS/48 and stocks/36, plus (with Advanced Tracking) a capped tracking-defense term (FG% and rim
FG% allowed against xFG, matchup difficulty), scaled by minutes, minus a usage penalty above 28%; **MVP / All-League** read EWA, VORP, WS,
BPM and 0.4 × team win%; a 79% games-played minimum applies. So the defensive ratings (pdef, idef, spd, hgt, wng) count for DPOY through
the steals, blocks and DFG they produce in games.

---

## 9. Player traits

Twenty-three 0-100 traits (`common/playerTraits/types.ts TRAIT_KEYS`; the older docs say 22 — **competitiveness** was added later)
plus a secret aging curve. Code: `common/playerTraits/` and `worker/core/player/traits.ts`; details in `docs/player-traits.md`.

### How a score is computed

```
score = clamp(round(50 + offset + 0.45 × Σ w_r × (rating_r − ref_r) + age/experience part + 12 × seed), 0, 100)
z     = clamp((score − 50) / 40, −1, 1)        (every effect is linear in z; 50 is exactly neutral)
```

- `ref_r` = the rotation averages: hgt 47.2, stre 53.7, spd 55.6, jmp 53.6, endu 47.1, ins 45.2, dnk 52, ft 49, fg 49, tp 49.8,
  oiq 49, diq 49.2, drb 55.2, pss 52, reb 52.6.
- `seed`: stored per player (`p.traits`), drawn N(0,1) truncated to ±3 (God Mode can push ±8). It drifts each preseason:
  `seed' = 0.95 seed + 0.31 × N(0,1)` (about 4 score points a year, the population stays standard normal).
- The offset centres the minutes-weighted league average on 50.
- Scores are never stored: they are recomputed from ratings, age, experience and the seed, so ratings changes flow through.

| Trait                   | Category    | Visible? | Rating weights (sum to 1 unless noted)             | Age / experience part                                                                   | Offset |
| ----------------------- | ----------- | -------- | -------------------------------------------------- | --------------------------------------------------------------------------------------- | ------ |
| clutch                  | Mental      | hidden   | oiq .35, tp .2, ft .2, fg .15, pss .1              | +1.2 per season of experience above 4 (to 12)                                           | −4.5   |
| lateGameIq              | Mental      | hidden   | oiq .5, diq .3, pss .2                             | +1.0 per season above 4 (to 12)                                                         | −2.3   |
| bigGame                 | Mental      | hidden   | none                                               | —                                                                                       | 0      |
| consistency             | Mental      | hidden   | oiq .3, diq .2, ft .2, endu .15, drb .15           | +0.5 per year of age above 27 (20-36)                                                   | −0.1   |
| shotDiscipline          | Mental      | visible  | oiq .55, ft .15, fg .15, pss .15                   | +0.8 per season above 4 (to 10)                                                         | −2.9   |
| foulDiscipline          | Mental      | visible  | diq .5, oiq .2, stre .15, endu .15                 | +0.8 per season above 4 (to 10)                                                         | −2.8   |
| handle (under pressure) | Mental      | visible  | drb .45, pss .25, oiq .2, spd .1                   | —                                                                                       | −0.8   |
| leadership              | Personality | hidden   | oiq .3, diq .2, pss .2, endu .1, stre .1, drb .1   | +1.2 per season above 4 (to 12) + 0.3 per year above 27                                 | −3.8   |
| ego                     | Personality | hidden   | none                                               | —                                                                                       | 0      |
| temper                  | Personality | visible  | none                                               | +0.4 per year above 27 (calms)                                                          | 0      |
| workEthic               | Personality | hidden   | none                                               | —                                                                                       | 0      |
| veteranSavvy            | Personality | visible  | oiq .4, diq .4, pss .2                             | `30 (1 − (1 − min(n,9)/9)²) − curve(4)`, n = pro seasons (rookie −20, plateau +10 at 9) | −3.2   |
| loyalty                 | Personality | hidden   | none                                               | +0.4 per year above 27                                                                  | 0      |
| roleAcceptance          | Personality | hidden   | none                                               | +0.4 per year above 27                                                                  | 0      |
| moneyVsWinning          | Personality | hidden   | none                                               | +1.5 per year above 30 (to 38): ring chasing                                            | 0      |
| competitiveness         | Mental      | hidden   | none                                               | —                                                                                       | 0      |
| durability              | Physical    | hidden   | hgt −.15 (size only, sum .15)                      | −1.2 per year above 27 (to 40); +0.3 per year below 27                                  | +2.0   |
| recovery                | Physical    | hidden   | endu .75, stre .25                                 | −0.8 per year above 27                                                                  | +1.7   |
| motor                   | Physical    | visible  | endu .5, spd .2, stre .15, jmp .15                 | −0.6 per year above 30                                                                  | +1.1   |
| offBall                 | Playstyle   | visible  | oiq .2, tp .1 (sum .3)                             | —                                                                                       | −0.3   |
| screen                  | Playstyle   | visible  | stre .2, hgt .15 (sum .35)                         | —                                                                                       | −0.4   |
| hustle                  | Playstyle   | visible  | endu .3, spd .2, diq .15, stre .15, jmp .1, reb .1 | −0.6 per year above 31                                                                  | 0      |
| defensiveVersatility    | Playstyle   | visible  | spd .3, diq .35, stre .2, jmp .15                  | —                                                                                       | +0.2   |

How much of a trait comes from ratings (measured over rotation players: variance of the rating part vs the score's): since the ratings
audit (scale 0.45, was 0.9) about 5-16% (second audit: recovery 16%, motor 11%, handle 11%, clutch 10%, shot discipline 8% …
off-ball, screen 1-2%, durability under 1%; before 22-45%). Scores correlate −0.06 to +0.26 with ovr (before 0.29-0.46), and no two
trait scores correlate above 0.29 (leadership / veteran savvy; before the audit late-game IQ / veteran savvy read 0.99 through their
rating parts). Traits are mostly personality; the ratings tilt them.

**Worked example (score).** The 3&D wing of §5 at 28 with 6 seasons and a clutch seed of +1.0:
rating part = 0.45 × (.35 × (55 − 49) + .2 × (72 − 49.8) + .2 × (75 − 49) + .15 × (60 − 49) + .1 × (48 − 52)) = 0.45 × 12.99 = 5.8;
experience +1.2 × 2 = 2.4; offset −4.5; seed +12. Score = 50 − 4.5 + 5.8 + 2.4 + 12 = 65.7 → **66** (z = 0.40).

### Scouting and revealing

`common/playerTraits/scouting.ts`. A reading is `true score + unit × sd` with a fixed per-player unit (±2, never flickers), shown
as an 80% range (`48-69?`). Draft prospects: sd 16 (hidden traits) or 7 (visible), × 0.6 (best scouting budget) to 1.4 (worst).
Visible traits are exact from the rookie season. Hidden traits: sd 8 as a rookie, shrinking linearly to 0 after **3 pro seasons**.
God Mode sees everything. The aging curve is never shown until he retires. The AI knows pros' true traits and reads prospects
through the same scouting error (hidden traits count half).

### What traits do in games

All amplitudes at z = ±1 (`common/playerTraits/effects.ts EFFECT_AMPLITUDES`), applied in `GameSim.basketball/index.ts`.
"Clutch weight" = final period, ramping from 0 at 5:00 to 1 at 2:00 left, × (10 − |margin|)/7 (full within 3 points).

| Trait                              | In-game effect at z = +1 (negative z the opposite)                                                                                                                                                                                                               | Where                                                  |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| clutch                             | make +0.04, FT +0.05, turnovers −15% (× clutch weight)                                                                                                                                                                                                           | `traitShotDelta`, `freeThrowProb`, `traitTurnoverMult` |
| consistency                        | game-to-game form sd × (1 − 0.4 z): form = 0.03 × that × N(0,1) per game added to every shot; streakier players get the hot hand after 2 makes instead of 3                                                                                                      | `gameFormShotDelta`, shot share hot hand               |
| shotDiscipline                     | shot weight × (1 − 0.4 z × usage), make + 0.06 z × usage (gunners shoot more, worse); fewer shot-clock violations. `usage` is the sim's usage composite after its 1.9 power (mean .27, a star ~.4), so the real swing is about ±11-16% of weight and ±1.6-2.4 pp | shooter draw, `getShotInfo`, possession model          |
| offBall                            | team offensive synergy +0.03 per player                                                                                                                                                                                                                          | `updateSynergy`                                        |
| screen                             | team offensive synergy +0.015; his assisted jumpers and finishes +0.02                                                                                                                                                                                           | `updateSynergy`, `traitShotDelta`                      |
| hustle                             | weight ×1.2 in who gets rebounds and steals                                                                                                                                                                                                                      | `traitPickWeight`                                      |
| foulDiscipline                     | fouls × (1 − 0.25 z) (rate and who), steals × (1 − 0.12 z) (disciplined players gamble less)                                                                                                                                                                     | `probNonShootingFoul`, shooting fouls, `probStl`       |
| recovery                           | bench energy recovery × (1 + 0.15 z)                                                                                                                                                                                                                             | `updatePlayingTime`                                    |
| motor                              | court energy drain × (1 − 0.1 z); back-to-back endurance × (1 + 0.05 z)                                                                                                                                                                                          | `updatePlayingTime`, injury depth                      |
| handle                             | turnovers × (1 − 0.2 z × pressure), pressure = (opp. perimeter D − 0.3)/0.4                                                                                                                                                                                      | `traitTurnoverMult`                                    |
| lateGameIq                         | +0.12 to making the right end-game call (foul when behind, hold, 2-for-1); base error 6%                                                                                                                                                                         | `applyLateGameDecision`                                |
| leadership                         | chemistry contribution z → team bonus `0.015 × tanh(1.5 × mean)` on every team composite                                                                                                                                                                         | `updateTeamCompositeRatings`                           |
| veteranSavvy                       | clutch make +0.012, FT +0.015, clutch TOV −5%, pressure TOV −5%, fouls −6%, chemistry +0.2 z; mentoring (no late-game call: that is late-game IQ's)                                                                                                              | adds to the hooks above                                |
| bigGame                            | playoffs only: make +0.025, FT +0.025, turnovers −10%                                                                                                                                                                                                            | `bigGame`                                              |
| ego                                | chemistry +0.4 z; diva (low) shoots more as a scorer (× 1 + 0.12 × ability), Locker room mood                                                                                                                                                                    | shot share, mood                                       |
| temper                             | technicals × (1 − 0.6 z), flagrants × (1 − 0.5 z); clutch make +0.015, FT +0.02, TOV −6%; trash talk (text only)                                                                                                                                                 | technical fouls, clutch hooks                          |
| competitiveness                    | within 6 points at any time: make +0.015, turnovers −6%; shot weight × (1 + 0.06 z) in close games                                                                                                                                                               | `traitShotDelta`, shot share                           |
| roleAcceptance                     | low acceptance (z < 0) as a 4th/5th option: shot weight × (1 + 0.15 × −z), make − 0.012 × −z                                                                                                                                                                     | shot share                                             |
| defensiveVersatility               | team defense composites × (1 + 0.012 × mean z × lineup size mismatch); mismatch relief on switches                                                                                                                                                               | team composites, matchups                              |
| durability                         | injury rate × (1 − 0.3 z)                                                                                                                                                                                                                                        | `injuries()`                                           |
| loyalty, moneyVsWinning, workEthic | none in games (contracts, mood, development)                                                                                                                                                                                                                     |                                                        |

Team-level hooks average over the five on the floor (turnovers, fouls, steals, chemistry). Make deltas are added after the rating
formulas and clamped to 0-1. Measured (10,000 games, `docs/player-traits.md`): league averages move < 0.3%; the top third of clutch
players shoot +1.9 pp in clutch time, the bottom third −0.9 pp; gunners take 12.2 → 12.7 shots/36 at 44.5% → 43.8%.

**Worked example (in game).** A star with clutch 80 (z .75), veteran savvy 70 (z .5), temper 40 (z −.25), competitiveness 60
(z .25), Clutch Gene Gold (0.8 × 0.01), down 1 with 1:30 left (clutch weight 1):
make +0.04 × .75 + 0.012 × .5 + 0.015 × (−.25) = +0.032 (clutch hooks) + 0.015 × .25 = +0.004 (competitiveness) + 0.008 − calibration
(badge, inside the ±0.045 badge cap) ≈ **+0.044** (well inside the ±0.08 traits + badges cap), i.e. a 45% shot becomes ~49%. His free throws: +0.05 × .75 + 0.015 × .5 + 0.02 × (−.25) = +0.04. His turnovers:
× (1 − (0.15 × .75 + 0.05 × .5 − 0.06 × .25)) × (1 − 0.06 × .25) ≈ × 0.86. Usage decides whether he gets the ball: in clutch time the
Star & Clutch calibration raises the usage and creation powers, so a high-usage star takes a larger share of the clutch shots.

### Off the court

- **Mood / contracts** (`common/playerTraits/personality.ts`, `ego.ts`, `player/moodInfo.ts`): loyalty: re-sign price × (1 − 0.08 z),
  loyalty mood × (1 + 0.5 z), trade requests × (1 − 0.3 z). Role acceptance: playing-time mood penalty × (1 − 0.5 z), trade
  requests over minutes × (1 − 0.4 z). Money vs winning: team-performance mood × (1 + 0.5 z), a ring chaser takes up to 15% less from
  a winner. Ego: a **Locker room** mood component for teammates `Σ 0.6 × z × value weight` (−2.5..+1.5); divas ask for trades
  sooner. Mood traits F/L/$/W come from these personalities (loyalty ≥ 70 → L, money vs winning ≥ 70 → W, ≤ 30 → $, role acceptance
  ≤ 30 or ego ≤ 30 → F).
- **Development**: work ethic and the aging curve (§7); veteran savvy mentoring (team's best two veterans over 23 with z > 0.25,
  `0.5 × min(1, (s1 + 0.5 s2)/0.75)`, centred, so each young teammate gets ±0.5 ovr in expectation).
- **Retirement**: veteran savvy 65+ retires 0.8× as often (Career Aging).
- **AI valuation** (`common/playerTraits/aiValue.ts`): value × a factor within ±7% (typically ±3%), from only the part of each
  trait not explained by ratings, weighted durability .17, screen .10, shot discipline .072, work ethic .065, recovery .057, leadership
  .052, … clutch .021, money vs winning 0 (re-weighted toward measured game value by the ratings audit); team context (contenders want big-game and savvy, rebuilders work ethic; a second diva or hot
  head counts more). Contract demands use half of it.
- **Career change**: scores move with ratings (rating-derived traits follow development), age/experience parts (clutch, late-game
  IQ, leadership, discipline rise with experience; durability, recovery, motor, hustle fall with age; temper, loyalty, role acceptance
  settle; ring chasing grows after 30) and the yearly seed drift.

### Trait × rating blends

- **Clutch shooter** = clutch trait (oiq, tp, ft, fg already feed it) + usage (to get the clutch shots) + shooting ratings (the base
  make). The trait adds at most 4 pp; ratings decide the rest. Clutch Gene (badge) adds +0.01 × tier inside the badge cap, and traits plus badges are capped at ±0.08 a shot.
- **Iron man** = endurance (energy drain, via the endurance composite) + motor (drain × 0.9) + recovery (bench × 1.15) + Iron
  Lungs / Workhorse badges (−6% / −4% drain): multiplicative levers built mostly from the same `endu` rating (Workhorse reads durability, endurance and strength, not motor).
- **Disciplined defender** = low fouling composite (pdef, idef, spd high; hgt low) × foul discipline (−25%) × veteran savvy (−6%) ×
  Whistle Proof (−30% of his weight; it reads diq and lateral quickness, not the trait).
- **Ball-secure handler** = ball security composite (bsc) + handle-under-pressure trait (drb, pss, oiq feed it) + Ball Security /
  Unpluckable badges (read bsc and the handle trait again).

---

## 10. Tips: what wins games

From the perturbation studies (§1; `docs/ratings-audit-2.md`), the formulas and the measured distributions:

1. **Height, speed and three-point shooting are the big three.** Per +10: tp +0.81, hgt +0.77, spd +0.62 points of margin a game for a
   36-minute player (this guide's run, §1: 32,000 games, traits and badges on). By position group (second audit, not re-run): height
   is worth most to bigs and least to guards; three-point shooting most to guards and least to bigs; speed about the same everywhere.
   Height drives rim finishing, defense, blocks and rebounding at once; speed drives perimeter defense, steals, dribbling, pace
   and drives; tp drives makes, volume and spacing.
2. **Catch-and-shoot spaces the floor.** Since ratings audit 2 the jumper style term is centered on each player's own mix, so a lean
   is worth +0.12 per +10 (spacing reads csh), not the ~0.6 it was; fg with csh/dsh moving with it is +0.15 per +10, tp +0.81.
3. **Offensive IQ, dribbling, interior defense, wingspan, jumping, strength and perimeter defense are solid** (+0.22-0.41 each: oiq
   .41, drb .33, idef .32, wng .29, jmp .29, stre .27, pdef .22; pdef/idef also count through diq in help defense, +0.13).
4. **Overrated (by box score, by labels or by ovr):** mid-range (fg +0.03 on its own, +0.15 with the catch-and-shoot rating that
   rises with it), inside scoring (ins +0.08: post-ups are rare), rebounding ratings (oreb +0.06, dreb +0.15, reb +0.03: height and
   length still win most boards), free throws (+0.09), ball security (+0.08), dunks/layups (+0.16: the at-rim make is 39% height and
   29% dnk by weight, and height already decides who drives), passing (+0.17), endurance (+0.24). A big who gets 12 rebounds a game, or a "Post Scorer", may be adding less than his line or his label suggests.
5. **Don't stack non-shooters.** A three-point threat below 0.40 cramps the floor; two non-shooters with a third already on the court
   cost 0.04 spacing each (fewer and worse drives for everyone). Keep two shooters on the floor (the centre of the `3` synergy).
6. **One elite ball handler and one elite passer** capture most of their synergy (sigmoids centred at 0.75 of a skill); a third adds
   little. One Di big counts double in defensive synergy.
7. **Diminishing returns at the top**: at-rim make above composite 0.63, post 0.62, mid 0.65, three 0.85 and foul drawing above 0.60
   keep only 25% of the excess; shot share is kneed and capped. A 99 is not twice as good as an 80 in one skill — spread value across
   height, speed and shooting.
8. **Traits are small in games, big off the court**: per +10 score (trait study, `RA_TRAITS=1`, first ratings audit; screen setting
   since halved to 0.015 synergy) the largest in-game trait was screen setting (+0.20, about +10 passing), then recovery, shot discipline, motor, handle and off-ball movement (+0.06-0.09); clutch is ±4 pp at most in the
   clutch, durability ±30% of injuries. Their big effects are off the court: durability (AI weighs it most), work ethic and the aging
   curve (development), and ego / loyalty / role acceptance (mood).
9. **Age athletes carefully.** Speed and jumping start falling at 26-28 and drop 3-6 a year in the 30s (faster for bigs, high flyers
   and high-minute players); a shooter's or passer's skills hold to 31+. From 30 to 35 an average player loses about 5 points of
   margin a game in sim value, a third of it speed and another eighth jumping. Pay for athleticism young, for skill later.

---

## Appendix: where to verify in the code

| Topic                                | Files                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Base composites and skill cutoffs    | `src/common/constants.basketball.ts` (`COMPOSITE_WEIGHTS`), `src/common/compositeMath.ts`, `src/common/skillCutoffs.ts`, `src/worker/core/player/skills.ts`, `src/worker/core/player/compositeRating.ts`                                                                                                                                                                                           |
| Expanded ratings                     | `src/common/expandedRatings.ts` (`EXPANDED_COMPOSITE_WEIGHTS`, invariants, derivation)                                                                                                                                                                                                                                                                                                             |
| Sim-fix composites and make formulas | `src/worker/core/GameSim.basketball/simSettings.ts` (`SIM_FIX_*`)                                                                                                                                                                                                                                                                                                                                  |
| Composite assembly per game          | `src/worker/core/game/loadTeams.ts` (merge order, usage^1.9, creation, spacing threat, pace)                                                                                                                                                                                                                                                                                                       |
| Game sim                             | `src/worker/core/GameSim.basketball/index.ts`: `getShotInfo`, `doShot`, `probTov`, `doTov`, `probStl`, `probBlk(Expanded)`, `shotDefenseExpanded`, `doReb`, `probAst`, `drawAssist`, `freeThrowProb`, `ratingArray` / `pickPlayer` / `pickTurnoverPlayer`, `updateSynergy`, `updateTeamCompositeRatings`, `updatePlayingTime`, `fatigue`; constants at the top (`EXPANDED_*`, `PERIMETER_STEAL_*`) |
| Spacing and creation                 | `src/worker/core/GameSim.basketball/spacingCreation.ts`                                                                                                                                                                                                                                                                                                                                            |
| Matchups, help, knees                | `src/worker/core/GameSim.basketball/matchupDefense.ts` (`MATCHUP`, `ATTENTION`)                                                                                                                                                                                                                                                                                                                    |
| Shot share                           | `src/worker/core/GameSim.basketball/shotShare.ts` (`SHOT_SHARE`)                                                                                                                                                                                                                                                                                                                                   |
| Turnovers, play types                | `realisticTurnovers.ts`, `realisticPlayTypes.ts`, `positionalComposites.ts`, `possessionModel.ts` (`teamPaceFactor`)                                                                                                                                                                                                                                                                               |
| Sub-ratings                          | `src/common/subRatings.ts` (`SUB_DEFS`), `src/common/subRatingsGen.ts`, `src/worker/core/GameSim.basketball/subRatingsSim.ts`                                                                                                                                                                                                                                                                      |
| Ovr / pot                            | `src/worker/core/player/ovr.basketball.ts`, `ovrWeights.basketball.ts`, `develop.ts` (`monteCarloPot`), `potEstimator.ts`; fit: `src/test/ovrFit/`                                                                                                                                                                                                                                                 |
| Positions                            | `src/worker/core/player/pos.basketball.ts`, `src/common/archetypes/position.ts`                                                                                                                                                                                                                                                                                                                    |
| Development and aging                | `src/worker/core/player/developSeason.basketball.ts`, `realisticAging.basketball.ts`, `careerAging.ts`, `devParts.ts`; `src/common/prospectVariety.ts`                                                                                                                                                                                                                                             |
| 2K badges                            | `src/common/tieredBadges/definitions.ts`, `effects.ts` (`TIER_SCALE`, `BADGE_CAL`), `compute.ts`; sim `src/worker/core/GameSim.basketball/tieredBadgesSim.ts`                                                                                                                                                                                                                                      |
| Archetypes                           | `src/common/archetypes/` (`v2/nouns.ts`, `v2/cover.ts`, `v2/grammar.ts`, `v2/naming.ts`, `v2/engine.ts`, `composites.ts`, `rulebook.data.ts`), `src/worker/core/player/archetype.ts`; `docs/archetype-formulas.md`, `docs/archetype-rulebook.md`, `docs/archetypes-list.md`                                                                                                                        |
| Traits                               | `src/common/playerTraits/` (`scores.ts`, `effects.ts`, `scouting.ts`, `development.ts`, `personality.ts`, `ego.ts`, `veteran.ts`, `aiValue.ts`, `definitions.ts`, `categories.ts`), `src/worker/core/player/traits.ts`, `docs/player-traits.md`                                                                                                                                                    |
| Feature switches                     | `common/nativeFeatures.ts` (`core: true`), `src/worker/core/league/forceCoreFeatures.ts`, `docs/native-features.md`                                                                                                                                                                                                                                                                                |

Uncertain points (said plainly): the contest-level tables and the Star & Clutch attention terms were not traced number by number here
(see `gameFlow.ts`, `starClutch.ts`); "base make" percentages in §5 are before the dozen situational adjustments, so real box-score
percentages differ by a few points; the sim values in §1 come from one 32,000-game study (SE ±0.025) with player traits and 2K badges on
(`RA_FULL=1`, the default), run for this guide; the by-position-group values quoted in §4 and §10 are the second audit's (not re-run).
The ±0.025 SE is per rating; differences of less than about 0.07 between two ratings are not significant.
