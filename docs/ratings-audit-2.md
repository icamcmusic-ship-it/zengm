# Ratings and traits audit 2 (basketball)

The second audit of how ratings, composites, ovr, player traits, 2K badges and archetype labels mix in this fork's game, after the
first audit's ten recommendations (`docs/ratings-audit.md`), the 2K badge sim effects for all 68 badges and the calibration re-tune.
Same method as the first: the measurement studies re-run on the current code, compared with the first audit's before/after numbers,
then the remaining and new issues, each with evidence, severity, a concrete change, its expected impact and risk. **Recommendations
only: no game code was changed.** (Since applied: see Applied below.) Code at `ec6295b` (2026-11-29). Formulas: `docs/ratings-guide.md`; archetypes:
`docs/archetype-formulas.md`.

Severity: **High** = changes who is good or how teams should be built in a way players notice; **Medium** = a real distortion of one
system; **Low** = cosmetic, clarity, small, or process.

## Top 10 recommendations

| #   | Change                                                                                                                                                                                                                                                                                                               | Where                                                                                                                 | Severity      | Expected effect                                                                                                                                                                                                             | Risk                                                                |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| 1   | **Apply the at-rim rebalance the first audit reported as applied but never made**: expanded `shootingAtRim` hgt 1.65 → 1.1, dnk 0.3 → 0.8 (re-tune the 0.531 intercept), correct the stale code comment and re-fit ovr                                                                                               | `common/expandedRatings.ts EXPANDED_COMPOSITE_WEIGHTS.shootingAtRim`, `GameSim EXPANDED_RIM_MAKE`, `src/test/ovrFit/` | High          | +10 dnk = +1.2 pp per drive (now +0.4), +10 hgt +1.6 pp (now +2.4); dnk's value ~0.17 → ~0.3 (guards' from 0.00); finishing labels and dnk mean something in games                                                          | Medium (rim FG% calibration; every ovr moves a little)              |
| 2   | **Make the catch-and-shoot / off-the-dribble split zero-sum for each player**: centre the jumper style term on his own assisted share instead of the league's                                                                                                                                                        | `GameSim jumpShotStyleDelta`, `EXPANDED_JUMPER_STYLE/OFFSET`                                                          | Medium-High   | A 10-point lean toward catch-and-shoot stops being worth +0.6 pts/game by itself; dsh (−0.10 alone) and pull-up creators (Deadeye, Shot Creator, role growth to pull-ups) stop being penalised; csh keeps its spacing value | Medium (jumper FG% by player; re-fit ovr: csh weight down, tp up)   |
| 3   | **Give mid-range shooting a value**: `shootingMidRangeSelect` fg 1 → 0.6 (re-centre the 51 constant), mid-range make slope 0.5 → 0.6 with the intercept cut 0.327 → ~0.277 (as the post-up change)                                                                                                                   | `GameSim.basketball/simSettings.ts`                                                                                   | Medium        | fg's own value 0.00 → ~+0.1 (total with csh/dsh ~+0.3); a good mid-range shooter is efficient rather than just busier                                                                                                       | Low (re-tune `SIM_FIX_SHOT_CHOICE.mid` to keep the mid-range share) |
| 4   | **Rein in 2-Way**: read its defensive side from the perimeter-D and rim-protection family heads only (not post D, help D, switchability, steals) and raise `TWO_WAY_CORE` 0.70 → 0.80                                                                                                                                | `v2/cover.ts` (`bestD`, `TWO_WAY_CORE`), regenerate `docs/archetypes-list.md`                                         | Medium        | 2-Way on ~10-12% of players (now 26%); every 2-Way holder a real perimeter or interior defender                                                                                                                             | Low (label churn: bump the reading version)                         |
| 5   | **Apply the first audit's badge/trait rule to the badges that got sim effects since**: a badge whose effect is a trait's own channel stops reading that trait (Big Stage: bigGame; Bail Out / Unpluckable / Ankle Breaker: handle; Relentless: motor) or halves; cap the traits × badges turnover multiplier at ±15% | `common/tieredBadges/definitions.ts`, `GameSim probTov`                                                               | Medium        | Holders' trait z drops from +0.4-0.6 to ~0 on the same channel; no stacked playoff make (bigGame + Big Stage) or stacked turnover cut                                                                                       | Low (re-measure `BADGE_CAL`)                                        |
| 6   | **Screen setting is still the most valuable trait** (+0.20 per +10, as much as +10 passing): halve its team-wide synergy (`screenSynergy` 0.03 → 0.015) and keep its own assisted-shot bonus                                                                                                                         | `common/playerTraits/effects.ts`                                                                                      | Low-Medium    | ~+0.12 per +10, closer to off-ball (+0.06) and recovery (+0.09); AI weight (0.10) then re-fit                                                                                                                               | Low                                                                 |
| 7   | **Labels that read face-value ratings the sim barely uses**: rim-protection words need a league-level blocking standing (wings now get them without blocking more than an average wing); finishing words read the at-rim make composite after rec 1, not dnk alone                                                   | `v2/nouns.ts NOUN_VALUE.rimD/finish`, `nounFitsPos`                                                                   | Low-Medium    | Rim words only on players who block (now 8 wings at 0.73 BLK/36 vs a 0.76 wing mean); finishing words predict at-rim volume better (holders now +0.4 sd)                                                                    | Low (label churn)                                                   |
| 8   | **Skills stop improving at 25 while speed falls from 26**, so ovr peaks at 25 (plateau 24-27): skill ratings +0.4 a year at 26-28 (now +0.1), speed's decline from 28 (now −0.2 at 26-27)                                                                                                                            | `player/realisticAging.basketball.ts`                                                                                 | Low-Medium    | Ovr peak 26-27 (NBA ~27), late bloomers and shooters more valuable at 27-29                                                                                                                                                 | Medium (rating-inflation model and pot need re-checking)            |
| 9   | **Archetype stability and wording fixes**: let skill picks (low-ovr names) use the same 0.1 stickiness; write the reason line's runner-up with `displayName`; keep a role word that the description cites (Workhorse) or drop it from the description                                                                | `v2/cover.ts` (`skillPicked` branch, `pickName`), `v2/naming.ts compactName`                                          | Low           | Fewer season-to-season flips for low-ovr players; no runner-up that reads the same as the label                                                                                                                             | Low                                                                 |
| 10  | **Measurement fixes before the next re-fit**: perturb fg/tp with csh/dsh moving with them (the invariant) plus a separate style perturbation; make `RA_FULL=1` (traits and badges) the standard study; run one study with injuries on to price durability                                                            | `src/test/ovrFit/marginal.script.test.ts`                                                                             | Low (process) | Rating values that match how ratings move in a league (fg ~+0.2, tp ~+1.0 in total); trait and badge interactions in the ovr fit                                                                                            | None (test code)                                                    |

Order of work: 1, 2, 3 (sim changes) → 5, 6 (traits and badges) → 10 then re-fit ovr on the final sim (as the first audit did) →
4, 7, 9 (labels; one reading-version bump) → 8 (aging, with the rating-inflation check).

## Applied (2026-11-30)

All ten were applied (verified in the code), then ovr was re-fit on the final sim (after the sim audit's changes, `docs/sim-audit.md`)
and `ratingsModelVersion` bumped to 2, and the archetype reading to 30.

| #   | Status            | What was done                                                                                                                                                                                                                                                                                              | Measured result                                                                                                                             |
| --- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Done              | `EXPANDED_COMPOSITE_WEIGHTS.shootingAtRim` hgt 1.65 → 1.1, dnk 0.3 → 0.8 (grep: `weights: [1.1, 0.4, 0.3, 0.8, 0.2]`); `EXPANDED_RIM_MAKE` 0.531 → 0.526 and its comment corrected; ovr re-fit, `RATINGS_MODEL_VERSION` 2                                                                                  | hgt 0.90 → 0.71 per +10; **dnk 0.17 → 0.16: the expected rise to ~0.3 did not happen**                                                      |
| 2   | Done              | `jumpShotStyleDelta`: off a pass + 0.32 × gap × (1 − a), self-created − 0.32 × gap × a, a his in-game share of jumpers off a pass (prior 0.75 worth 6 jumpers)                                                                                                                                             | a +10 catch-and-shoot lean (csh +5, dsh −5): +0.16 a game (was ≈ +0.6)                                                                      |
| 3   | Done              | `shootingMidRangeSelect` fg 1 → 0.6 (constant 51 → 50.5); `SIM_FIX_MID_RANGE` slope 0.5 → 0.6, intercept 0.327 → 0.272                                                                                                                                                                                     | fg with csh/dsh moving with it +0.18 per +10 (fg alone was 0.00); league mid-range FG% held                                                 |
| 4   | Done, bar changed | 2-Way's defensive side from perimD / steal / rimD only; `TWO_WAY_CORE` 0.70 → **0.90** (at the proposed 0.80, 2-Way was still on 20%)                                                                                                                                                                      | 2-Way 25.4% → 11.6% (guards 9%, wings 11%, bigs 15%); holders' steals + blocks z +0.33 → +0.54                                              |
| 5   | Done              | Big Stage: competitiveness + leadership + oiq; Bail Out: + pss; Unpluckable: + hnd; Ankle Breaker: + spd; Relentless: competitiveness + hustle + endu (the handle / big game / motor traits dropped, ratings in their place to keep the tiers stationary); traits × badges turnover multiplier capped ±15% | holders' trait z not re-measured                                                                                                            |
| 6   | Done              | `screenSynergy` 0.03 → 0.015                                                                                                                                                                                                                                                                               | screen +0.20 → +0.10 per +10 (12 × 1,000 games, ±0.04)                                                                                      |
| 7   | Done              | Rim-protection standing held at 0.55 below the 70th league percentile of the sim's blocking composite (`blockingValue`, table `blkC`); the finishing noun reads the at-rim make composite (`rimMakeValue`, table `rimMake`)                                                                                | wings with rim words block 1.2-1.3 per 36 (wing mean 0.58; were 0.71 vs 0.52); finishing words' rim FGA z +0.39 → +0.31 (**no gain**)       |
| 8   | Done              | Realistic Aging: shooting, handle, passing and finishing +0.4 a year at 26-28; speed 0 at 26-27                                                                                                                                                                                                            | skills peak at 28; ovr flat 25-27 (normal curve peak 25 → 27); long run mean ovr 49.5-51.1, top-10 76.5-79.5 over 10 seasons (no inflation) |
| 9   | Done              | Skill picks kept by `STICK_COVER`; runner-up via `displayName`; a role word dropped by the shown pair name loses its clause in the description                                                                                                                                                             | see the test note below                                                                                                                     |
| 10  | Done              | `RA_FULL` the default; fg/tp perturbed with csh/dsh plus a lean perturbation (`RA_TIED`); `RA_INJURIES=1`                                                                                                                                                                                                  | durability +0.07 ± 0.04 per +10 with in-game injuries (12 × 1,000 games)                                                                    |

**Rating values after** (whole game, `RA_MODE=on`, 24 × 1,000 games, ±0.029; fg and tp with csh/dsh moving with them, lean = csh +5 / dsh
−5): hgt .71, stre .33, spd .59, jmp .26, endu .18, ins .04, dnk .16, ft .13, fg .18, tp .86, oiq .38, diq .15, drb .29, pss .22, reb .04,
wng .31, pdef .22, idef .32, oreb .05, dreb .11, bsc .12, lean .16. corr(ovr v2, +/- per 48) **0.441** (was 0.433).

Test note: after the label tables were regenerated (`gateScale.data.ts`, `nounGroups.data.ts`, for the new `blkC` / `rimMake` keys and the
new ovr), `stick.test.ts` fails for one generated player (a "2-Way Slasher" kept by stickiness whose slasher promise fails); it passes on
the old tables. Not resolved. The grammar and reference-set archetype test failures were already failing before these changes.

---

## Measurements

All on the current code. Generated 30-team leagues as a new league makes them (expanded ratings, sub-ratings), every new-league sim
setting on, injuries off. Scripts are in [How to reproduce](#how-to-reproduce).

### M1. Rating values (perturbation study, margin per game for one 36-minute player +10)

Run **A**: `RA_MODE=on`, 32 leagues × 1,000 games (the same 32 league seeds as the first audit), traits and badges off, SE ±0.030.
Run **F** (new): the same with player traits on (fixed seeds) and 2K badges assigned and active (`RA_FULL=1`), 24 × 1,000, SE ±0.035.
Run **B**: by height group (guards hgt < 40, wings 40-54, bigs 55+), 16 × 1,000, SE ±0.07-0.08.

| Rating | First audit before | First audit after (`marginal-on.json`) | **A: now** | F: traits + badges | B guards | B wings | B bigs | ovr weight       |
| ------ | ------------------ | -------------------------------------- | ---------- | ------------------ | -------- | ------- | ------ | ---------------- |
| hgt    | .81                | .86                                    | **.90**    | .92                | .67      | .88     | 1.08   | .146             |
| stre   | .33                | .34                                    | .30        | .34                | .27      | .38     | .41    | .058             |
| spd    | .78                | .73                                    | **.73**    | .81                | .68      | .71     | .76    | .125             |
| jmp    | .30                | .31                                    | .27        | .30                | .29      | .33     | .32    | .053             |
| endu   | .24                | .21                                    | .20        | .26                | .13      | .27     | .23    | .036             |
| ins    | .02                | .14                                    | **.08**    | .08                | −.03     | .15     | .04    | .024             |
| dnk    | .23                | .15                                    | **.17**    | .16                | **.00**  | .18     | .20    | .026             |
| ft     | .12                | .09                                    | .13        | .11                | .07      | .18     | .21    | .015             |
| fg     | .04                | .05                                    | **.00**    | .05                | .02      | .01     | .02    | .009             |
| tp     | .84                | .82                                    | **.82**    | .78                | .94      | .84     | .74    | .140             |
| oiq    | .41                | .42                                    | .47        | .55                | .46      | .64     | .28    | .071             |
| diq    | .17                | .16                                    | .19        | .19                | .24      | .14     | .18    | 0 (in pdef/idef) |
| drb    | .40                | .39                                    | .43        | .40                | .51      | .44     | .32    | .067             |
| pss    | .18                | .24                                    | .22        | .29                | .20      | .16     | .25    | .041             |
| reb    | .02                | .07                                    | .06        | .08                | .06      | −.03    | .14    | 0                |
| wng    | .31                | .40                                    | .38        | .39                | .32      | .39     | .36    | .068             |
| pdef   | .20                | .23                                    | .26        | .20                | .19      | .30     | .39    | .053             |
| idef   | .34                | .37                                    | .42        | .42                | .26      | .55     | .43    | .076             |
| oreb   | .05                | .12                                    | **.14**    | .12                | .19      | .06     | .08    | .020             |
| dreb   | .02                | .08                                    | **.14**    | .07                | .08      | .21     | .19    | .014             |
| csh    | .55                | .51                                    | **.51**    | .58                | .37      | .47     | .49    | .087             |
| dsh    | −.10               | −.17                                   | **−.10**   | −.15               | −.14     | −.12    | −.14   | 0                |
| bsc    | .09                | .10                                    | .16        | .17                | .09      | .19     | .19    | .017             |

Other numbers. R² of margin on exposures 0.105 (A). **corr(ovr v2 formula, on-court +/- per 48)** over 9,093 player records (500+
minutes): **0.433** (first audit after: 0.431; F: 0.434). A score weighted by A's own margins (diq folded into pdef/idef) reaches only
**0.436**, and correlates 0.995 with ovr: ovr is now at the ceiling of what a linear rating formula can explain. By group, ovr's
correlation is 0.39 (guards), 0.46 (wings), 0.44 (bigs); weights fitted per group (from B) do no better (0.396 / 0.463 / 0.443).
Mean residual +/- per 48 given ovr, in ovr points: PG +0.7, G +0.1, SG −0.5, GF −0.5, SF −0.2, F 0.0, PF +0.4, FC −0.5, C +1.0
(SE ±0.3-0.5): no position is mis-rated by more than about one ovr point.

Reading. The first audit's goals mostly held: tp and hgt stay the largest values but are not more dominant; rebounding ratings now
matter (oreb .14, dreb .14: the dreb target was 0.15-0.25); ins kept part of its gain (.08, between the before and after runs).
**dnk and fg still did not move** (.17 and .00), and dnk is worth nothing for guards: issue R1 explains dnk (the at-rim change was
never made); fg is R3. With traits and badges on (F) no rating moves by more than 0.09 (spd +0.08, oiq +0.09, dreb −0.08, all within
about 2 SE): badges and traits don't distort the rating values.

The perturbation moves each rating alone. fg and tp are tied to csh and dsh by `csh + dsh = fg + tp`, so a real +10 in fg or tp also
moves csh and dsh +5 each: tp's total value is about +1.0, fg's about +0.2 (none from the mid-range shot itself).

### M2. Trait values (perturbation study of the 23 trait seeds, margin per +10 score)

New run 12 × 1,000 games (SE ±0.05), pooled with the first audit's after-run (`marginal-traits.json`, 12,000 games, same seeds) for a
24,000-game estimate (SE ±0.035). The traits with no in-game effect are the noise check: work ethic −0.03, loyalty −0.02, money vs
winning +0.06 (1.8 SE: chance).

| Trait                                                                 | First audit before (its M2) | After (file) | New run | **Pooled**   | AI weight |
| --------------------------------------------------------------------- | --------------------------- | ------------ | ------- | ------------ | --------- |
| screen                                                                | .28                         | .23          | .17     | **+.20**     | .100      |
| recovery                                                              | ≈0                          | .09          | .09     | +.09         | .057      |
| shotDiscipline                                                        | .13                         | .07          | .10     | +.08         | .072      |
| motor                                                                 | .10                         | .09          | .05     | +.07         | .028      |
| offBall                                                               | .20                         | .06          | .07     | +.06         | .043      |
| handle                                                                | .05                         | .03          | .10     | +.06         | .040      |
| clutch                                                                | ≈0                          | .05          | .06     | +.05         | .021      |
| leadership                                                            | .07                         | .06          | .04     | +.05         | .052      |
| foulDiscipline                                                        | .17                         | −.01         | .10     | +.05         | .045      |
| competitiveness                                                       | .05                         | .04          | .05     | +.04         | .047      |
| defensiveVersatility                                                  | .05                         | .06          | .02     | +.04         | .022      |
| veteranSavvy                                                          | .11                         | .04          | .03     | +.03         | .043      |
| lateGameIq                                                            | —                           | .02          | .03     | +.02         | .024      |
| consistency, durability, temper, ego, roleAcceptance, bigGame, hustle | ≈0                          |              |         | −.04 to +.02 |           |

(First audit "before": its M2 run, pre-audit sim, other leagues; on the same leagues its Applied section read screen +0.33 and
off-ball +0.19 before.) Screen stays the largest trait by a factor of two (issue T1). Durability
is still unmeasured (injuries off), big game has no playoffs in the study.

### M3. Distributions (top 300 by ovr × 4 leagues, 1,200 rotation players)

Ratings, composites and skill-label shares are in `docs/ratings-guide.md` §1, §2 and §8 (updated from this run). Mean ovr 54.0, sd 6.9,
p90 63, p99 73. Points used below:

- **Composite redundancy** (correlation ≥ 0.90): mid-range select / make / stock 0.95-0.99, low-post trio 0.91-0.98, passing /
  creation 0.975, rebounding / off / def rebounding 0.91-0.97, at-rim / jump ball / length 0.94-0.95, blocking / jump ball 0.94, ball
  security / creation 0.945, at-rim / interior defense 0.91. Unchanged from the first audit (redundant by construction, priced by the
  ovr fit).
- **Traits** (first audit recommendation 7 held): the rating part is 0.6-15.6% of a trait's variance (recovery 15.6%, motor 11.3%,
  handle 10.9%, clutch 9.7% … screen 1.5%, off-ball 1.2%, durability 0.6%); scores correlate −0.06 to +0.26 with ovr; no two trait
  scores correlate above 0.29 (leadership / veteran savvy; clutch / leadership 0.29). The rating parts still correlate with the
  composite next to them (handle / ball security 0.95, recovery / endurance 0.97), but the scores only 0.06-0.36.
- **2K badges**: 2.28 a rotation player (guards 2.31, wings 2.34, bigs 2.16); 69 of 1,200 have none; all 68 badges are held. The most
  common are Pterodactyl (76 holders), Big Stage (74), Workhorse (72), Relentless (65), Pogo Stick (62): three of the top four read a
  personality trait.

### M4. Badges that read traits: holders' trait scores

All 1,560 rostered players (scouted traits as the badge rows read them), mean score of the trait the badge reads among its holders:

| Badge (sim effect)                           | Trait it reads               | Holders      | Holders' mean score (z)              | The trait's own effect on the same channel? |
| -------------------------------------------- | ---------------------------- | ------------ | ------------------------------------ | ------------------------------------------- |
| Clutch Gene (clutch make)                    | clutch, late-game IQ         | 57           | 73 (+0.58), 63 (+0.33)               | yes (halved and capped by the first audit)  |
| Big Stage (playoff make +0.012)              | big game, competitiveness    | 85           | 70 (+0.50), 59                       | **yes**: big game = playoff make +0.025     |
| Relentless (make under fatigue)              | motor, competitiveness       | 68           | 67 (+0.42), 67                       | partly: motor = less fatigue                |
| Steady Hand (late-clock make)                | consistency, shot discipline | 58           | 73 (+0.57), 57                       | no (variance; shot quality)                 |
| Coach on the Floor (opponents' make)         | veteran savvy                | 29           | 75 (+0.63)                           | no                                          |
| Floor General (team make)                    | leadership, savvy            | 34           | 68, 65                               | partly: leadership = team composites        |
| Bail Out / Unpluckable / Ankle Breaker       | handle under pressure        | 31 / 29 / 41 | 67 / 69 / 62 (+0.42 / +0.49 / +0.30) | **yes**: handle = turnovers under pressure  |
| Off-Ball Pest / Pick Dodger                  | motor, hustle                | 41 / 36      | 66-69 (+0.4)                         | no                                          |
| Workhorse (energy drain)                     | durability                   | 80           | 73 (+0.57)                           | no (durability = injuries)                  |
| Corner Specialist / Spot-Up Sniper / Agent 3 | off-ball, shot discipline    | 49 / 51 / 39 | 54-64 (+0.1-0.35)                    | partly (off-ball = team synergy)            |

### M5. Archetype labels against what players do

The same four leagues, each played for 900 games in the whole current sim (traits and badges on), labels read as the game reads them
(league norms, `classifyPlayer`); players with 500+ minutes (1,095). For each kind of word, the holders' stat per 36 minutes as a z
within their position group (guards / wings / bigs), and the share above their group's median:

| Words in the label                                   | Stat            | Holders | Mean z | Above median |
| ---------------------------------------------------- | --------------- | ------- | ------ | ------------ |
| 3PT, Sniper, Shooter, Spacer, Stretch, …             | 3PA             | 150     | +0.88  | 92%          |
| Glass, Rebound, Board, Paint Enforcer, Crasher       | rebounds        | 107     | +1.04  | 90%          |
| Playmaking, Passer, Point, Hub, Connector, Engine, … | assists         | 203     | +0.73  | 82%          |
| Post                                                 | post-up FGA     | 107     | +0.54  | 74%          |
| Mid-Range, Pull-Up, Shotmaker, Maestro               | mid-range FGA   | 76      | +0.54  | 70%          |
| Finishing, Slasher, Paint, Lob, And-One, Driver      | at-rim FGA      | 257     | +0.42  | 65%          |
| Ball Hawk, Interceptor, Pest, Havoc                  | steals          | 35      | +0.40  | 71%          |
| Rim Protector, Shot-Blocking, Anchor, Protector      | blocks          | 32      | +0.33  | 72%          |
| Foul-Drawing, And-One                                | FTA             | 66      | +0.33  | 74%          |
| 2-Way                                                | steals + blocks | 386     | +0.35  | 63%          |

2-Way is on 406 of 1,560 players (26%: guards 24%, wings 30%, bigs 24%). Rim-protection words: 24 bigs average 2.27 blocks per 36
(big mean 1.85), but 8 wings average 0.73 (wing mean 0.76). Label variety: 622 distinct labels among 1,560 players; a quarter of the
players hold a label nobody else in the four leagues holds.

### M6. Development and aging

`aging.script.test.ts` (2,000 generated 19-year-olds developed to 42, Realistic Aging, expanded ratings), valued with A's margins:

| Ages    | Ovr (mean)  | Sim value change (pts/game) | Largest parts                               |
| ------- | ----------- | --------------------------- | ------------------------------------------- |
| 19 → 25 | 29.5 → 42.4 | +4.8                        | oiq +0.85, idef +0.76, tp +0.52, pdef +0.47 |
| 25 → 30 | 42.4 → 38.9 | −1.3                        | spd −0.60, jmp −0.25, tp −0.08, pdef −0.08  |
| 30 → 35 | 38.9 → 26.2 | −5.0                        | spd −1.55, jmp −0.59, tp −0.46, stre −0.39  |

Peak ages: ovr 25 (the stock ovr formula also peaks at 25: the re-fit didn't move it), speed and jumping 21, shooting, handle, passing,
finishing 25 (then flat: +0.1 a year at 26-28), IQ and FT 29, perimeter D 27, interior D and defensive rebounding 31. Ovr below peak at
31/33/35: guards −5.0/−9.9/−15.4, wings −5.3/−10.8/−16.2, bigs −6.2/−11.7/−17.0.

---

## Part 1: ratings

### R1. The at-rim rebalance (first audit rec 4) was never applied (High)

- **Evidence:** `common/expandedRatings.ts` still has `shootingAtRim: hgt 1.65, wng .4, stre .3, dnk .3, oiq .2`; `git log -S` finds no
  commit that ever had the proposed weights. Commit `71c7ef1` changed the rebounding composites in that file and the rim intercept
  (`EXPANDED_RIM_MAKE` 0.54 → 0.539, later 0.531), and its message, the comment on `EXPANDED_RIM_MAKE` ("reads finishing (dnk) more and
  height less"), `docs/ratings-audit.md` (Applied, row 4: "+10 dnk is +1.2 pp per drive (was +0.4)") and the previous guide all
  describe the change as made. The measurements agree with the code, not the write-up: dnk .23 → .15 → .17 (never rose), guards' dnk
  .00 ± .08, hgt .81 → .86 → .90 (rose). Height is 58% of the composite that sets every drive's and putback's make; +10 hgt = +2.4 pp
  per drive, +10 dnk +0.4 pp. (Corrected in `docs/ratings-audit.md` and `docs/ratings-guide.md`.)
- **Proposal:** make the change as specified (hgt 1.1, wng .4, stre .3, dnk .8, oiq .2, same 280 denominator; the rotation mean of the
  composite moves .483 → .481), re-tune the rim/putback intercept with `threeGradient.script.test.ts` to keep rim FG% (.657), fix the
  comment, then re-fit ovr (rec 10).
- **Expected impact:** +10 dnk = +1.2 pp per drive, +10 hgt +1.6 pp; dnk ~0.3 per +10 (guards' above 0), hgt ~0.8; athletic finishers
  and small slashers finish better, short centres a bit worse; the finishing labels (which read dnk) line up with finishing in games.
- **Risk:** medium: rim FG% calibration (one constant), every ovr moves a little after the re-fit, shot blocking against small
  finishers unchanged (the `length` composite).

### R2. The jumper style term rewards a catch-and-shoot lean for everyone (Medium-High)

- **Evidence:** `jumpShotStyleDelta`: an assisted jumper gets `+0.16 × gap`, an unassisted one `−0.16 × gap` (gap = csh − dsh as
  0-1), the same for every player. About three quarters of jumpers are assisted, so a player's expected make moves by about
  `0.16 × gap × (2a − 1)` ≈ +0.08 × gap with a = 0.75: a catch-and-shoot lean pays whatever his role. Measured: dsh alone −0.10 (A),
  −0.15 (F), −0.12 to −0.14 in every height group; csh alone +0.51. With `csh + dsh = fg + tp` a 10-point lean from off-the-dribble to
  catch-and-shoot is worth about **+0.6 points a game** — three quarters of tp's whole value — while the game presents off-the-dribble
  shooting as a premium skill: the Deadeye, Space Creator and Shot Creator badges, pull-up archetype words (Pull-Up Shooter, Shot
  Hunter), and role growth (`subRatingsGen.ts`: a primary handler grows pull-ups), which therefore costs a creator value. The ovr fit
  gives dsh 0 (negative clipped) and csh .087.
- **Proposal:** centre the term on the player's own shot mix: assisted `+0.32 × gap × (1 − a_p)`, unassisted `−0.32 × gap × a_p`,
  with `a_p` his share of assisted jumpers (tracked in game, starting from the league's 0.75), so his expected make is unchanged by his
  lean and the lean only helps when it matches how he gets his jumpers. Re-measure `EXPANDED_JUMPER_OFFSET`.
- **Expected impact:** csh's value falls to its spacing part (estimate ~0.2-0.3), dsh to ~0 alone; creators with pull-up leans gain
  ovr, spot-up wings lose some; the ovr re-fit moves weight from csh to tp.
- **Risk:** medium: jumper FG% by player changes; spacing still reads csh, so 3&D wings keep a real edge.

### R3. Mid-range shooting is still worth nothing on its own (Medium)

- **Evidence:** fg 0.00 ± 0.03 (A), 0.05 (F), 0.01-0.02 in every height group (first audit 0.04 before, 0.05 after its rec 9).
  `shootingMidRangeSelect` reads fg at weight 1 (of 1.15 with the constant), so a +10 fg raises how often he takes mid-range shots
  about as much as their make (`0.327 + 0.5 × midMake`, +4.2 pp), and the extra mid-range shots replace better ones; rec 9's late-clock
  tilt (`SIM_FIX_MID_SELF`) only acts on self-created and late-clock shots. Labels read fg at face value (Mid-Range, Pull-Up, Maestro
  words: 76 holders take +0.54 sd more mid-range shots, but the shots are worth about what they replace).
- **Proposal:** `shootingMidRangeSelect` fg 1 → 0.6 (constant 51 re-centred so the league mid-range share stays .257), and mid-range
  make slope 0.5 → 0.6 with intercept 0.327 → ~0.277 (keeps the make at the mean composite .50; re-tune with
  `threeGradient`).
- **Expected impact:** fg's own value ~+0.1 (total with the csh/dsh that move with it ~+0.3); a mid-range specialist is efficient,
  not just busier. **Risk:** low (two constants, shot mix re-tune).

### R4. Positional value: small, but two oddities (Low)

- **Evidence:** M1 B. Height is worth 0.67 to guards and 1.08 to bigs, three-point shooting 0.94 vs 0.74, dribbling 0.51 vs 0.32
  (sensible). But **perimeter defense is worth twice as much for bigs (0.39) as for guards (0.19)** and interior defense more for wings
  (0.55) than for bigs (0.43); dnk and ins are worth nothing for guards. Ovr is one formula for everyone and fits each group about as well
  as group-specific weights would (M1), with residuals of at most ±1 ovr point by position.
- **Proposal:** no ovr change. For the defense oddity, check how team defense composites weight each player (`positionalComposites.ts`
  shares; a big's pdef enters team defense and switches at a full share while guards' pdef is spread over more perimeter
  possessions); if guards' perimeter defense should matter more, raise the perimeter share of guards in `defensePerimeter`'s team
  average. **Risk:** low.

### R5. Composite double counting (Low, unchanged)

- **Evidence:** M3: the same redundancy as the first audit (mid-range and low-post trios 0.91-0.99 by construction, passing /
  creation 0.975, rebounding family 0.91-0.97, at-rim / jump ball / length 0.94-0.95). The ovr fit prices it (ovr at the 0.436 ceiling).
- **Proposal:** none for the sim. For readers: the guide lists them (§2).

---

## Part 2: traits and badges

### T1. Screen setting is twice any other trait (Low-Medium)

- **Evidence:** M2 pooled: screen +0.20 per +10 score (first audit before +0.33, after +0.23), as much as +10 passing (.22). Its
  team-wide part (`screenContribution` 0.03 per z per player into `synergy.off`, which goes into every team shot's make) is what makes it
  large; its own part (`screenShot` +0.02 on his assisted shots) is small. Off-ball movement, the other synergy trait, is +0.06 at the
  same 0.03. The AI weight already follows (0.10, the largest after durability).
- **Proposal:** `screenSynergy` 0.03 → 0.015 (or make the synergy per screened teammate through `screenShotDelta`). Re-fit the AI weights
  on the next trait study. **Expected:** ~+0.12 per +10. **Risk:** low.

### T2. Badges that read a trait still stack on it in the badges added since the first audit (Medium)

- **Evidence:** M4. The first audit's rule ("a badge that reads a trait must not repeat that trait's effect") was applied to the
  badges that had sim effects then (Clutch Gene, Whistle Proof, Workhorse). Commit `6015370` then gave effects to 28 more, several on
  their trait's own channel: **Big Stage** (+0.012 playoff make at HoF, holders' big-game z +0.50, on top of big game's own +0.025 × z
  playoff make: about +2.2 pp for a typical holder in every playoff shot, and Big Stage is outside the ±0.045 badge cap); **Bail Out /
  Unpluckable / Ankle Breaker** (−3% / −3% turnovers, +0.006 make on his unassisted shots; holders' handle-under-pressure z +0.3-0.5, on
  top of handle's −20% × z turnovers under pressure; turnover multipliers are multiplicative and not capped); **Relentless** (make under
  fatigue; holders' motor z +0.42, motor already cuts fatigue). Badges whose trait acts on another channel (Steady Hand, Coach on the
  Floor, Workhorse, Off-Ball Pest) are fine. The shared ±0.08 traits + badges make cap bounds the worst cases; typical stacks stay well
  inside it.
- **Proposal:** Big Stage reads competitiveness 1.5, oiq .3 (drop big game) or halves (0.006); Bail Out and Unpluckable drop the handle
  trait (read ball security and pass accuracy); Ankle Breaker reads handle and lateral quickness only; Relentless reads competitiveness and
  endurance; cap the product of trait and badge turnover multipliers at 0.85-1.15. Re-measure `BADGE_CAL`.
- **Expected impact:** no channel paid twice; the most common badges stop being personality badges. **Risk:** low.

### T3. Trait-trait and trait-rating overlaps: resolved (no change)

- **Evidence:** M3: rating parts 0.6-16% of trait variance (first audit before 22-45%), corr with ovr ≤ 0.26, trait pairs ≤ 0.29. The
  first audit's recommendations 3, 5 and 7 did what they promised.

### T4. Documented amplitudes (Low, fixed in the guide)

- **Evidence:** shot discipline reads the sim's powered usage (`usage^1.9`, mean .27), so its real swing is about ±11-16% of shot
  weight, not ±40% (first audit T6). The guide now says so; durability's value is still unmeasured (injuries off in every study).

---

## Part 3: archetype labels

### A1. 2-Way is on a quarter of the league (Medium)

- **Evidence:** M5: 406 of 1,560 players (26%), with holders only +0.35 sd in steals + blocks per 36 and 37% of them below their
  group's median. `cover.ts`: `bestD` is the best standing among six defensive skills (rim D, perimeter D, steals, help D, post D,
  switchability) at 0.80, the best of twelve offensive skills at 0.80, and perimeter or rim D at 0.70 (`TWO_WAY_CORE`). Post D is
  mean(interior-D sub, strength, height) and help D mean(diq, diq, idef), so strong or tall players pass the defensive side without
  being defenders (worked example: a 6'7" guard with perimeter defense 51 is "2-Way" through post defense 97th percentile, strength 87).
  The max of many standings at the 80th percentile is reached often.
- **Proposal:** `bestD` = max(perimD family, rimD family) heads only (perimeter D / steals; rim D) and `TWO_WAY_CORE` 0.80; or require
  the 2-Way defensive family among his top 4 (`TOP_N`).
- **Expected impact:** ~10-12% 2-Way; each holder a real perimeter or interior defender. **Risk:** low (label churn; bump the reading
  version, regenerate `docs/archetypes-list.md`).

### A2. Labels read face-value ratings (Low-Medium)

- **Evidence:** the noun reading reads `dnk` for finishing, `ins` for post, `fg` for mid-range, `idef` (or the blocks sub with size)
  for rim protection (`NOUN_VALUE`). M5: shooting, rebounding and passing words predict play well (+0.9, +1.0, +0.7 sd), finishing
  words weakly (+0.42 sd at-rim attempts: drives are chosen by height, speed and handle, `shootingAtRimSelect`), rim words on wings not
  at all (8 wings: 0.73 blocks per 36 against a 0.76 wing mean; blocks go to the floor's best `blocking` composite to the 10th power).
- **Proposal:** rim-protection words need a league-level (not group-level) standing at the 70th percentile in the blocking composite
  or the block sub; after R1, the finishing value is the at-rim make composite rather than dnk alone. **Risk:** low.

### A3. Stability and wording (Low)

- **Evidence:** `cover.ts`: `if (!prevMain || skillPicked) return settle(fresh)`: a skill pick (no real skill, or one at ovr < 50) is
  never kept by stickiness, so low-ovr labels can flip every season. The reason line's runner-up is written with `composeName` (the
  id's full words: "2-Way Glass-Cleaning Paint-Finishing Big"), which may display identically to the label after compaction ("2-Way
  Paint Enforcer"). Compaction can drop a role whose clause the description keeps ("2-Way Paint Enforcer": "A workhorse who logs heavy
  minutes, …"). Label variety: 622 distinct labels in four leagues, a quarter of players unique.
- **Proposal:** apply `STICK_COVER` to skill picks; runner-up via `displayName`; skip a pair name when it would drop a role with its own
  clause (or drop the clause). **Risk:** low.

### A4. Prospect labels move with the scouting draw (Low, by design)

- **Evidence:** one fuzz offset moves every standing together; in the worked examples (`docs/archetype-formulas.md` §15.5) ±4 points
  of fuzz changed 3 of 6 labels ("Passer" → "Playmaking Rim-Protecting Five" at +4).
- **Proposal:** none (scouting is meant to mislead); the Draft Scouting page could say the label is as scouted. **Risk:** none.

---

## Part 4: development and aging

### D1. Skills stop at 25, so ovr peaks at 25 (Low-Medium)

- **Evidence:** M6: every skill rating peaks at 25 and stays flat (+0.1 a year at 26-28 in `realisticAging.basketball.ts`), speed and
  jumping peak at 21 and start falling at 26 (−0.2) and 28 (−2): ovr peaks at 25 with a plateau 24-27, with either ovr formula. NBA
  value peaks around 26-28; shooters keep improving to their late 20s. From 30 to 35 an average player loses 5.0 points a game of sim
  value, a third of it speed — realistic in shape.
- **Proposal:** skill ratings (shooting, handle, passing, finishing) +0.4 a year at 26-28; speed's decline from 28 (26-27: 0). Re-check
  the rating-inflation model (`docs/rating-inflation.md`) and pot (`monteCarloPot`).
- **Expected impact:** ovr peak 26-27; late-20s players a little more valuable; pot unchanged in shape. **Risk:** medium (league talent
  level drifts unless the inflation correction is re-measured).

### D2. Development value comes from IQ and defense (no change)

- **Evidence:** M6: 19 → 25 gains +4.8 points of sim value, led by oiq (+18 rating points, +0.85), idef and pdef (+18 each, +1.2 together)
  and tp (+0.5); athleticism barely grows. Consistent with the ratings' values and with the stock IQ growth.

---

## Process

### P1. Measurement (Low, test code)

- The perturbation moves fg, tp, csh and dsh independently, which no real player can do (`csh + dsh = fg + tp`). Report fg and tp with
  csh/dsh moving with them (and the csh − dsh lean separately) so the values match how ratings move in a league.
- Make the whole-game study (`RA_FULL=1`: traits and badges on) the standard input of the ovr fit, and run one with injuries on to price
  durability, strength and endurance's injury effect.
- The harness's "stored ovr" correlation (0.385) is the generation's stock ovr in the harness (ovr v2 off there), not the game's ovr; the
  ovr v2 formula's 0.433 is the relevant number.

---

## How to reproduce

From the repository root (4 shared cores; times measured):

1. Rating values A (~9 min): `RA_MODE=on RA_ROSTERS=32 RA_GAMES=1000 RA_OUT=a.json RA_FIT_OUT=a-trim.json node_modules/.bin/vitest run
   --project basketball src/test/ovrFit/marginal.script.test.ts` (set `RA_FIT_OUT` so `marginal-on.json`, the fit's input, isn't
   overwritten). By height group B (~6 min): add `RA_GROUPS=1`, `RA_ROSTERS=16`. Traits and badges F (~7 min): add `RA_FULL=1`,
   `RA_ROSTERS=24` (new in this audit: `RA_FULL` turns on player traits with fixed seeds and assigns 2K badges with
   `player.updateTieredBadges`; `RA_BADGES=1` badges only).
2. Trait values (~4 min): `RA_MODE=on RA_TRAITS=1 RA_ROSTERS=12 RA_GAMES=1000 RA_FIT_OUT=t.json …marginal.script.test.ts`.
3. Distributions, badges, labels against play (~2 min): `RA2=1 RA2_LEAGUES=4 RA2_GAMES=900 RA2_OUT=audit2.json node_modules/.bin/vitest
   run --project basketball src/test/ovrFit/audit2.script.test.ts` (new: one row per player with ratings, merged composites, trait scores
   and rating parts, badge tiers, archetype label and box score), then the analysis in the audit's notes (top 300 by ovr per league for
   distributions; 500+ minutes for labels against play).
4. Aging (~10 s): `RA_AGING=1 RA_REALISTIC=1 RA_V2=1 RA_EXP=1 RA_N=2000 RA_OUT=aging.json …src/test/ovrFit/aging.script.test.ts`.

Limits: generated leagues (not real players); injuries off in every study (durability unmeasured); playoffs not played (big game
unmeasured); 2-Way and label checks use box-score proxies (steals and blocks), not defensive ratings on the floor; one margin per game
regressed on 23 exposures (R² ≈ 0.1), so each value has the stated SE and differences under about 2 SE are not distinguishable.
