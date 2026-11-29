# Ratings and traits audit (basketball)

An audit of how ratings, composites, ovr and player traits mix in this fork's game sim, with measurements and concrete
proposals. Written as recommendations only; **nine of the ten top recommendations have since been applied, and the tenth (4) only in
part** (see the correction in the Applied table; a second audit followed: `docs/ratings-audit-2.md`) (see
[Applied](#applied-the-top-10-recommendations): what was done, and the measured result of each). The findings below describe the
game before those changes. Companion to `docs/ratings-guide.md` (which explains the formulas, as they are now).

Contents: [Measurements](#measurements) · [Part 1: ratings](#part-1-how-ratings-mix) ·
[Part 2: traits](#part-2-how-traits-mix-with-traits-and-ratings) · [Top 10 recommendations](#top-10-recommendations) ·
[Applied](#applied-the-top-10-recommendations) · [How to reproduce](#how-to-reproduce)

Severity: **High** = changes who is good or how teams should be built in a way players notice; **Medium** = a real distortion
of one system; **Low** = cosmetic, clarity, or small.

---

## Measurements

### M1. Perturbation study, every new-league sim setting on (ratings)

Method: the repo's own marginal-value harness (`src/test/ovrFit/marginal.script.test.ts`), copied to a temporary file that turns
on **every** new-league default League Extra (the committed harness turns on only six sim settings: realistic possessions,
technical fouls, perimeter defense, sim fixes, positional composites, realistic rotations; it predates Spacing & Shot Creation,
Matchup Defense, Shot Share, Star & Clutch, Realistic Play Types/Turnovers, Offensive Emphasis, Load/Fatigue, Coaching Systems as
defaults). Player traits off, ovr v2 off (stock rotation), generated 30-team leagues with expanded ratings. Every game, every player
on both teams gets an independent ±10 in each of the 23 ratings (ovr not recomputed, so rotations don't react); OLS of the final
margin on minutes-weighted exposure. Result: points of margin per game for one 36-minute player +10 in a rating.

Two runs: **A** 6 rosters × 800 games (4,800 games, SE ±0.078), **B** 14 × 1,000 (14,000 games) split by height group
(guards hgt < 40, wings 40-54, bigs ≥ 55; SE ±0.08 per group). The committed study (`src/test/ovrFit/marginal-on.json`, 16,000
games, six settings) is the "old" column.

| Rating                  | Old study (6 settings) | **A: all settings** | B: guards | B: wings | B: bigs | ovr v2 weight share | sim share (A, diq folded into pdef/idef) |
| ----------------------- | ---------------------- | ------------------- | --------- | -------- | ------- | ------------------- | ---------------------------------------- |
| hgt                     | 1.01                   | **0.94**            | 0.74      | 0.88     | 0.90    | 17.4%               | 14.6%                                    |
| stre                    | 0.28                   | 0.28                | 0.35      | 0.37     | 0.22    | 4.9%                | 4.3%                                     |
| spd                     | 0.66                   | **0.79**            | 0.73      | 0.76     | 0.91    | 11.4%               | 12.3%                                    |
| jmp                     | 0.32                   | 0.36                | 0.43      | 0.41     | 0.35    | 5.5%                | 5.6%                                     |
| endu                    | 0.20                   | **0.10**            | 0.07      | 0.21     | 0.22    | 3.5%                | 1.6%                                     |
| ins                     | 0.05                   | 0.03                | 0.07      | 0.09     | 0.02    | 0.8%                | 0.4%                                     |
| dnk                     | 0.20                   | 0.15                | 0.20      | 0.22     | 0.16    | 3.5%                | 2.3%                                     |
| ft                      | 0.21                   | 0.09                | 0.19      | 0.17     | 0.20    | 3.6%                | 1.3%                                     |
| fg                      | 0.05                   | 0.15                | 0.12      | 0.03     | 0.07    | 0.9%                | 2.3%                                     |
| tp                      | 0.38                   | **0.90**            | 1.02      | 0.86     | 0.77    | 6.6%                | **14.0%**                                |
| oiq                     | 0.41                   | 0.41                | 0.44      | 0.44     | 0.53    | 7.0%                | 6.4%                                     |
| diq (direct reads only) | 0.01                   | **0.23**            | 0.13      | 0.25     | 0.18    | 0                   | (folded)                                 |
| drb                     | 0.44                   | 0.30                | 0.35      | 0.38     | 0.30    | 7.6%                | 4.7%                                     |
| pss                     | 0.21                   | 0.28                | 0.30      | 0.22     | 0.15    | 3.7%                | 4.3%                                     |
| reb                     | −0.01                  | −0.08               | −0.06     | −0.09    | 0.11    | 0                   | 0                                        |
| wng                     | 0.40                   | 0.25                | 0.42      | 0.39     | 0.31    | 6.9%                | 3.8%                                     |
| pdef                    | 0.28                   | 0.29                | 0.37      | 0.17     | 0.20    | 4.9%                | 6.2%                                     |
| idef                    | 0.36                   | 0.31                | 0.37      | 0.35     | 0.44    | 6.3%                | 6.5%                                     |
| oreb                    | 0.02                   | 0.02                | −0.08     | 0.01     | 0.01    | 0.4%                | 0.3%                                     |
| dreb                    | 0.08                   | 0.06                | 0.12      | 0.17     | 0.19    | 1.3%                | 0.9%                                     |
| csh                     | 0.03                   | **0.44**            | 0.49      | 0.50     | 0.51    | **0.5%**            | **6.8%**                                 |
| dsh                     | −0.02                  | −0.10               | −0.20     | −0.14    | −0.10   | 0                   | 0                                        |
| bsc                     | 0.20                   | 0.10                | 0.10      | 0.16     | 0.01    | 3.5%                | 1.5%                                     |

Other numbers from run A: R² of margin on exposures 0.106; corr(ovr, on-court +/- per 48) over 1,664 player records (one per player per
roster, 500+ minutes) = **0.385**; a score using run A's margins as weights (diq folded into pdef/idef, negatives 0) = **0.432**
(same games, not held out, so optimistic); corr(current ovr, that score) = 0.908.

Reading: the new sim features moved value toward **three-point shooting** (tp 0.38 → 0.90) and **catch-and-shoot** (0.03 → 0.44:
spacing reads half catch-and-shoot), and away from endurance, free throws, dribbling, ball security and wingspan. Height and speed
stay at the top. Rebounding ratings, inside scoring and dsh are worth about nothing.

### M2. Perturbation study of traits

Same harness, ratings fixed; each player's 23 trait seeds perturbed by ±10/12 (±10 score points, ±0.25 z) per game, player traits
on. 12 rosters × 1,000 games, SE ±0.052. Traits with no in-game effect (work ethic, loyalty, money vs winning) are the noise check:
they came out −0.10, −0.03, +0.05.

| Trait                                                  | Margin per +10 score | Note                                                               |
| ------------------------------------------------------ | -------------------- | ------------------------------------------------------------------ |
| screen                                                 | **+0.28**            | team offensive synergy (+0.06 z per player) and his assisted shots |
| offBall                                                | **+0.20**            | team offensive synergy                                             |
| foulDiscipline                                         | +0.17                | fewer fouls (and fewer steals)                                     |
| shotDiscipline                                         | +0.13                | fewer, better shots                                                |
| veteranSavvy                                           | +0.11                | six small hooks                                                    |
| motor                                                  | +0.10                | energy drain                                                       |
| leadership                                             | +0.07                | chemistry ±1.5% of team composites                                 |
| competitiveness, bigGame, defensiveVersatility, handle | +0.04 to +0.05       | within noise                                                       |
| clutch, consistency, recovery, ego, temper             | −0.02 to +0.02       | within noise (situational or mean-zero)                            |
| durability                                             | −0.04                | injuries were off in the harness (baseInjuryRate 0)                |

For scale: +10 score is 0.8 sd of a trait's seed; a +10 _rating_ in pss or drb is worth +0.28 / +0.30. So **screen and off-ball
movement are worth as much per point as passing or dribbling**, while clutch, consistency and big-game are not measurable on
the season margin (they matter for close-game outcomes and variance, by design).

### M3. Distributions (rotation players, top 300 by ovr × 4 new leagues)

Ratings, composites and skill shares are in `docs/ratings-guide.md` §1-2 and §8. Points used below:

- Composite correlations ≥ 0.93: rebounding/offRebounding/defRebounding (0.94-0.99), passing/creation 0.97,
  shootingAtRim/length 0.94, shootingAtRim/jumpBall 0.93, blocking/jumpBall 0.94, ballSecurity/creation 0.94,
  shootingLowPost/shootingLowPostSelect 0.98, shootingMidRange/shootingMidRangeSelect 0.98.
- Trait rating parts: share of a trait's variance that comes from ratings 22-45%; correlation with ovr 0.55-0.81; pairwise
  correlation of rating parts: lateGameIq/veteranSavvy 0.99, durability/recovery 0.98, hustle/motor 0.95, lateGameIq/leadership
  0.94, leadership/veteranSavvy 0.94, clutch/shotDiscipline 0.92, consistency/leadership 0.91.
- Trait rating part vs the composite it sits next to: handle vs ballSecurity 0.95, recovery vs endurance 0.98, durability vs
  endurance 0.94, screen vs shootingLowPost 0.96, motor vs endurance 0.83, clutch vs shootingThreePointer 0.82.

---

## Part 1: how ratings mix

### R1. Ovr no longer matches the sim: three-point and catch-and-shoot undervalued (High)

- **Evidence:** M1. The sim-calibrated ovr was fit on a study with six sim settings. With every current setting, tp's value is 2.4×
  the fit's and csh's 16×. Shares: tp 6.6% of ovr vs 14.0% of sim value; csh 0.5% vs 6.8%. Overweighted: endu (3.5% vs 1.6%),
  ft (3.6 vs 1.3), drb (7.6 vs 4.7), wng (6.9 vs 3.8), bsc (3.5 vs 1.5). `ovrWeights.basketball.ts` (`OVR_V2_WEIGHTS.expanded`),
  `src/test/ovrFit/marginal.script.test.ts` (`SIM_SETTINGS` lists six settings).
- **Proposal:** make the harness turn on every new-league default (as `nativeFeatureNewLeagueDefaults()` already provides, minus
  traits/ovrV2/play-by-play), re-run both modes at 16,000 games, fold `diq`'s slope into `pdef`/`idef` (½ each, since diq is their
  average in every league) and re-fit. Implied expanded weights from run A, before the fit's rescaling (`0.2076 × margin`):
  hgt .195, stre .058, spd .164, jmp .074, endu .021, ins .006, dnk .030, ft .018, fg .031, **tp .187**, oiq .085, drb .062, pss .058,
  wng .051, pdef .083, idef .087, oreb .004, dreb .012, **csh .091**, dsh 0, bsc .020.
- **Expected impact:** shooters (especially catch-and-shoot wings) +2 to +4 ovr, non-shooting athletes and low-shooting bigs −1 to
  −3; AI rosters, trades and draft follow ovr, so AI teams would value spacing like the sim does. corr(ovr, +/-) 0.385 → ~0.42
  (estimate, in-sample).
- **Risk:** medium. Every player's ovr moves; re-check `LONG_RUN` and the rating-inflation model as the fit script says. Do it after
  any other rebalance below, since each changes the marginal values.

### R2. Rebounding ratings don't win rebounds (High)

- **Evidence:** M1: reb, oreb, dreb ≈ 0 (bigs: dreb +0.19 ± 0.08, oreb 0.0). `doReb`: `P(DRB) = 0.75 (2 + DRB_def) / (2 + ORB_off)`;
  the "2 +" damps the five-man average composite, and oreb/dreb are 2 of 4.9 weight in their composite (height and wingspan are
  2.1). A +10 oreb moves his composite +0.041, the team's +0.008, the offensive rebound rate about +0.2 pp. "Who rebounds" is
  steep (power 3 / 5), so a rebounder piles up box-score rebounds that his team would mostly have gotten anyway. Players and the
  archetype/badge systems treat rebounding as a skill, but it doesn't change outcomes.
- **Proposal:** (a) Replace `2 +` with `1 +` (or 0.75 +) in `doReb` and recalibrate the 0.75 constant so the league ORB rate stays
  ~25%; (b) in `offRebounding`/`defRebounding` move weight from hgt (1.5 → 1.0) to oreb/dreb (2 → 2.5). Target: a +10 dreb worth
  ~0.15-0.25 for bigs.
- **Expected impact:** team rebound rates spread more (realistic NBA team ORB% spread is about ±4 pp); rebounding specialists gain
  real value. **Risk:** medium: height gains value through the same composites if (b) is skipped; re-check pace and points.

### R3. Height carries the at-rim make; dunks/layups barely matter (Medium)

- **Evidence:** `shootingAtRim` (expanded) = hgt 1.65, wng .4, stre .3, dnk .3, oiq .2: height is 58% of the composite that sets
  the make of every drive and putback; dnk is 10.5% (+10 dnk = +0.4 pp per drive, +10 hgt = +2.4 pp). Measured dnk 0.15 vs hgt 0.94.
  The same rating also drives blocks, rebounds, interior and team defense, jump balls, post-ups and usage: height appears in 14
  composites. (Per rating-sd, hgt, spd and tp are about equal, 1.3-1.35 points per sd, so height is not out of line overall; the
  problem is that the "finishing" rating doesn't finish.)
- **Proposal:** `shootingAtRim` → hgt 1.1, wng .4, stre .3, **dnk .8**, oiq .2 (same 2.8 denominator), re-fit the intercept 0.54
  so the league rim FG% stays; with sub-ratings the dnk part is already finesse/max vertical, so this also gives the finesse sub
  room to matter.
- **Expected impact:** athletic slashers and skilled small finishers finish better, short centers a bit worse; dnk's value rises
  to ~0.3. **Risk:** low-medium: shot blocking against small finishers is unchanged (length composite).

### R4. Inside scoring and mid-range shooting are near-worthless (Medium)

- **Evidence:** M1: ins 0.03, fg 0.15 (both ~0 in the old study). Post-ups are 0.34 × 0.4 (play types) of the two-point draw; a
  better mid-range shooter takes more mid-range shots (`shootingMidRangeSelect` fg 1) at a make that only reaches league-average
  efficiency (0.343 + 0.5 c is ~0.58 at fg 48, before defense) while threes and rim attempts are worth more. In the NBA post and
  mid-range scorers still have value as shot creators late in the clock.
- **Proposal:** let fg and ins matter where those shots are used: (a) in the late shot clock / self-created path (`lateIso`,
  `selfCreated`), weight the mid-range select by `fg − tp` instead of fg alone, so pull-up shooters take them when the clock is
  short, not on every possession; (b) raise the post-up make slope from 0.5 to 0.6 with a matching intercept cut (keeps the
  league post FG%), so elite post players are efficient enough to be worth feeding. (c) Lower ins in the stock `usage` used by the
  V label to 0.6 (sim usage already has 0.6) so labels match.
- **Expected impact:** ins/fg ~0.1-0.2 each. **Risk:** low; league shot mix needs re-calibration of the `SIM_FIX_SHOT_CHOICE`
  constants.

### R5. Endurance is overweighted in ovr and stacked in traits and badges (Medium)

- **Evidence:** M1: endu 0.10 (rotations keep players fresh; fatigue is recentred on the league mean, and late-game fatigue counts
  less). Ovr weight .042 (3.5%) vs measured share 1.6%. Meanwhile endu feeds the endurance composite (drain), the motor trait
  (endu .5: drain × 1 − 0.1 z), recovery (endu .75: bench recovery), durability (endu .55: injuries), hustle (endu .3), and the
  Iron Lungs badge (endu 2: −6% drain), Workhorse, Pick Dodger, Off-Ball Pest, Fearless Finisher (small). Correlation of the
  recovery and durability rating parts with the endurance composite: 0.98 and 0.94. So one rating reaches energy four ways and
  injuries two ways (see T3), yet the total is still small.
- **Proposal:** either make endurance matter (raise `fatigueFactor` 0.055 → 0.07 and let `planRotations` give high-endurance
  starters a few more minutes, so its value shows as minutes), or cut its ovr weight to the measured one (R1 re-fit). Remove
  `endu` from the recovery trait's rating part (make recovery mostly personal: `endu .3, stre .2`, the rest seed).
- **Risk:** low.

### R6. diq is read by the sim but weighted 0 in ovr (Medium)

- **Evidence:** with expanded ratings, help defense (`SIM_FIX_HELP.diq` 0.45 × diq) and `drawingCharges` (diq 2) still read diq
  directly; M1 diq 0.23 ± 0.08 independent of pdef/idef. The ovr fit gives `diq: 0` ("compat rating the sim no longer reads"), so
  ~0.11 of pdef's and idef's value per +10 each is missing from ovr.
- **Proposal:** in the fit, add half of diq's margin to pdef and half to idef (M1's last column does this). No sim change.
- **Risk:** none.

### R7. Composite weight oddities (Low)

- **Stock mid-range composite saturates and penalizes IQ.** `shootingMidRange` = oiq −0.5, fg 1, stre 0.2 over a 70 denominator:
  fg 100 with oiq 61 is 1.00 (clamped; rotation sd .188, the widest). The sim doesn't use it (sim fixes), but the archetype
  "mid" dimension does (`common/archetypes/composites.ts COMPOSITE_OF.mid`), so a smart shooter reads as a worse mid-range
  shooter in labels. Proposal: archetypes read `shootingMidRangeMake` (fg 1, stre 0.2). Risk: label churn (re-run archetype
  metrics).
- **Passers are blamed for turnovers.** `turnovers` composite has pss +1 (and ins +1); with Realistic Turnovers the blame also
  goes by usage^1.5 × creation^0.5 (creation is 1/3.2 passing). So a better passer protects the team (passing composite) but is
  personally charged more. Proposal: `turnovers` → const 50 .5, ins .5, pss .3, oiq −.5, bsc −1, const 55 .5 (re-centred).
  Risk: low (only who commits, not how many).
- **Usage is raised to a power twice.** `loadTeams` raises usage to 1.9, then the shot share draw to 1.6 (≈ 3.0), then the clutch
  multiplier 1.3 and coach systems; then a lineup knee, a 30% attention cap and a floor undo much of it. A +0.05 usage is +30%
  shot weight. Proposal (clarity, no outcome change): one power constant in the shot share model with the loadTeams power folded
  in, documented. Note also that the shot-discipline trait reads the powered usage (see T6).
- **V label vs sim usage.** The V skill uses stock usage weights (ins 1.5, fg 1) while the sim uses ins .6, fg .5. A post scorer
  can be labelled "volume scorer" without being one in games. Proposal: V reads the sim-fix usage with a re-fit cutoff (~0.60).
- **Drive selection hardly depends on ratings.** `shootingAtRimSelect` has a constant 35 × 0.5 and sd only .043 among rotation
  players, so spacing (`× 1 + 2.5 × spacing`), speed mismatches and help defense decide who drives. Proposal: drop the constant to
  0.25 weight (re-centre `SIM_FIX_SHOT_CHOICE.rim`). Risk: low.
- **Redundant composites.** offRebounding/defRebounding/rebounding (0.94-0.99), passing/creation (0.97) and the at-rim/length/
  jump-ball trio (0.93-0.94) are near-duplicates. Not wrong (different jobs), but they make "one rating, several jobs" the rule:
  pss and drb each feed passing, creation, ball security, dribbling and turnovers. Proposal: none needed in the sim; the re-fit
  (R1) prices it.

### R8. Speed is as valuable for bigs as for guards (Low, design)

- **Evidence:** M1 group run: spd bigs 0.91, guards 0.73; pdef for bigs 0.20, guards 0.37; idef for guards 0.37 (as much as for
  wings). Team defense and the defense composites are 5-man averages with positional shares, so a guard's interior defense still
  counts, and a big's speed feeds team defense (0.9 of 6.35), perimeter defense and drive mismatches.
- **Proposal:** if bigs' speed should matter less, lower `spd` in `defense` (0.9 → 0.6) and raise `pdef` (1 → 1.2). Risk: low.
  Otherwise leave it: switch-heavy modern basketball does reward mobile bigs.

---

## Part 2: how traits mix with traits and ratings

### T1. Synergy-route traits are outsized (High)

- **Evidence:** M2: screen +0.28 and off-ball +0.20 per +10 score, as much as a +10 passing or dribbling _rating_. Mechanism:
  `spacingContribution`/`screenContribution` add ±0.06 z per player to `synergy.off`, which (× `synergyFactor` 0.1) is added to the
  make probability of **every** team shot and to the team dribbling/passing composites. The other traits touch one player's shots
  or a few situations. Both traits' rating parts come from oiq, spd, tp, stre, hgt, ins, reb (screen vs shootingLowPost 0.96),
  so the best players already read high and get the bonus on top of their ratings.
- **Proposal:** halve `EFFECT_AMPLITUDES.spacing` and `screenSynergy` (0.06 → 0.03) **or** make them per-player instead of team-wide
  (off-ball: + make on his own assisted shots; screen: + make on the shots of the teammate he screens for, which `screenShotDelta`
  already models). And cut their rating parts (offBall: oiq .2, tp .1, rest seed; screen: stre .2, hgt .15).
- **Expected impact:** both traits down to ~0.1-0.15 per +10; trait value spread narrower and closer to the AI's weights
  (`AI_TRAIT_WEIGHTS` gives offBall .045 and screen .03, far below their measured value). **Risk:** low; re-check offensive
  calibration (FG% neutral at 50 is preserved either way since effects are linear in z).

### T2. Mental traits double-count IQ (Medium)

- **Evidence:** lateGameIq, veteranSavvy, leadership, consistency, shotDiscipline, clutch, foulDiscipline all read mostly oiq/diq
  (rating-part correlations 0.83-0.99). lateGameIq and veteranSavvy's rating parts correlate 0.99 and **both** add to
  `lateGameDecisionQuality` (+0.12 z and +0.04 z). Veteran savvy adds to six hooks (late game, clutch shot/FT/TOV, pressure TOV,
  fouls, chemistry); leadership and savvy both feed chemistry. A high-IQ veteran therefore gets: oiq in his composites + clutch +
  late-game IQ + savvy + leadership + discipline + Clutch Gene / Coach on the Floor / Floor General badges that read those traits
  again.
- **Proposal:** reduce the rating share of the derived traits (`RATING_SCALE` 0.9 → 0.5 for the Mental group) so traits carry
  more personality and less "good players are good at everything"; drop the veteran savvy terms that duplicate lateGameIq
  (`veteranLateGame` 0.04 → 0) and leadership (`veteranChemistry` 0.35 → 0.2).
- **Expected impact:** more independent trait profiles; small sim change (M2 shows these hooks are small). **Risk:** low; the
  calibration offsets must be re-run (`playerTraits.test.ts`).

### T3. Strength and endurance count twice in injuries (Medium)

- **Evidence:** `injuries()` multiplies `injuryRateMultiplier` (durability: endu .55, stre .3, −hgt .15, × 1 − 0.3 z) by
  `simFixInjuryFactor(stre, endu)` = `exp(−0.08 × ((stre + endu)/2 − 51.4)/10)`. A player +20 in both: sim fix × 0.852, durability
  rating part +15.3 → z +0.38 → × 0.885; together × 0.754, about twice what either was designed for.
- **Proposal:** remove stre/endu from durability's rating part (keep −hgt and age; let it be a "body" seed trait), or drop the sim-fix
  factor when traits are on. **Risk:** low; re-check injuries per game (calibrated neutral).

### T4. Badges stack on the traits they read (Medium)

- **Evidence:** Clutch Gene (clutch 1.5, late-game IQ .8, oiq .5) adds +0.02 × tier in clutch time **on top of** the clutch trait's
  +0.04 z, and is explicitly outside the ±0.045 badge cap. Iron Lungs / Workhorse (endu, durability, motor) cut energy drain on top
  of motor and the endurance composite. Whistle Proof (foul discipline 1.5) cuts his foul weight 30% on top of foulDiscipline's
  −25%. Charge Taker (hustle, foul discipline, diq) on top of hustle's loose-ball/charge weight. Unpluckable / Bail Out / Ankle
  Breaker (handle trait) on top of the handle trait's pressure-turnover effect. Steady Hand reads consistency (no sim effect:
  fine).
- **Proposal:** a badge that reads a trait should not repeat that trait's effect: put Clutch Gene inside the badge cap and halve it
  (0.01), make Whistle Proof and Iron Lungs/Workhorse read ratings only (lateral quickness, diq; endu) or halve them. Alternatively
  give these badges effects the trait doesn't have (e.g. Clutch Gene: + usage in clutch time instead of + make).
- **Worst case today** (a perfect-trait star in a playoff clutch possession): clutch .04 + savvy .012 + temper .015 + competitiveness
  .015 + big-game .025 + Clutch Gene (Legend) .023 + shot discipline .06 × usage(.4) .024 + good form (+2 sd, .03 × 1.4 × 2) .084 ≈
  **+0.24** make probability, with no overall clamp except 0-1. Proposal: cap the summed trait + badge make delta at ±0.08.
- **Risk:** low.

### T5. Traits with negligible effect vs their AI price (Medium)

- **Evidence:** M2: clutch, consistency, big-game, temper, ego ≈ 0 on margin (situational or mean-zero by design: consistency only
  widens variance). The AI weights clutch .055 and consistency .04 (and big-game ×1.5 for contenders), while screen (.03) and offBall
  (.045) measure 10-20× more. Foul discipline (.03 AI weight) measures +0.17.
- **Proposal:** re-weight `AI_TRAIT_WEIGHTS` in proportion to M2's sim value for the sim traits (screen, offBall, foulDiscipline,
  shotDiscipline, veteranSavvy, motor up; clutch, consistency, lateGameIq down), keeping durability and work ethic (off-court value,
  not in M2) where they are. Or, if clutch should matter, raise its amplitude (0.04 → 0.06) and widen the clutch window — the
  user-facing promise "rises in the final minutes" is currently +1.9 pp for the top third.
- **Risk:** low (AI factor is capped at ±7%).

### T6. Shot discipline's documented amplitude isn't the real one (Low)

- **Evidence:** `shotSelectionBias(usage)` scales by the usage composite, but the sim passes `p.compositeRating.usage`, which
  `loadTeams` has already raised to the 1.9 power (mean .265, star ~.4). So the effective weight change is ±11% (±15% for a star),
  quality ±1.6 pp (±2.4), not the documented "±40% / ±6% at usage 1" with usage ~0.5. M2 still measures +0.13.
- **Proposal:** document it, or pass the un-powered usage (`usage^(1/1.9)`) and halve the amplitudes to keep today's effect size.
  Risk: none.

### T7. Contradictory or one-sided combos (Low)

- **foulDiscipline cuts steals too** (`gambleStealMultiplier` 1 − 0.12 z): a disciplined defender fouls less but also steals less,
  while hustle raises his steal weight. A disciplined, hustling ball hawk gets opposite pulls on steals. Fine as a design choice; make
  the steal part depend on a separate "gambler" lean (e.g. foulDiscipline − hustle) if it should be readable.
- **Temper helps in the clutch.** `temperClutch*` have positive amplitudes for high temper (cool head) — consistent — but hotheads
  (low temper) get _both_ more technicals and worse clutch composure, and nothing in return; the trait is pure downside on the low
  end. A small upside (e.g. + competitiveness interaction, or + intimidation on and-ones) would make it a trade-off.
- **Ego / role acceptance**: low ego (diva) increases a scorer's shot weight (+12% × ability) and low role acceptance increases a role
  player's (+15%, −1.2 pp make): both push shots to the player, one benefits stars, the other hurts role players. Consistent with the
  intent; no change.

### T8. Traits mostly re-describe ratings (Medium, design)

- **Evidence:** M3: the rating part is 22-45% of each derived trait's variance and correlates 0.55-0.81 with ovr. The game already
  pays for the ratings through composites; the trait pays again (T1, T2, T3). The AI already removes the rating-explained part when
  valuing traits (`residualTraitZ`), but the sim doesn't.
- **Proposal:** use the residual (seed + age/experience) for in-game effects too — i.e. compute effects from `score − ratingPart`
  (as the AI does) and keep the full score for display; or lower `RATING_SCALE` to ~0.4 globally. Either keeps neutrality at 50.
- **Expected impact:** traits become a second, independent axis (what scouts and users expect from "personality"); ratings keep
  their full value. **Risk:** medium: shifts who is clutch/disciplined; re-run trait calibration and AI value tests.

---

## Top 10 recommendations

| #    | Change                                                                                                                                                                                       | Where                                                                                                    | Severity | Expected effect                                                                  | Risk                     |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------- | ------------------------ |
| 1 ✔  | Re-run the ovr marginal study with **all** new-league sim settings and re-fit ovr v2 (fold diq into pdef/idef)                                                                               | `src/test/ovrFit/marginal.script.test.ts SIM_SETTINGS`, `fit.script.test.ts`, `ovrWeights.basketball.ts` | High     | tp weight ×2.4, csh ×16, endu/ft/bsc/wng down; ovr↔+/- corr ~0.385 → ~0.42       | Medium (every ovr moves) |
| 2 ✔  | Make rebounding ratings matter: `doReb` `2 +` → `1 +` (recalibrate 0.75), oreb/dreb weight 2 → 2.5, hgt 1.5 → 1.0 in the rebounding composites                                               | `GameSim.basketball/index.ts doReb`, `common/expandedRatings.ts`                                         | High     | dreb/oreb from ~0 to ~0.2 per +10; team ORB% spread ±4 pp                        | Medium                   |
| 3 ✔  | Shrink team-wide synergy traits: `spacing`/`screenSynergy` 0.06 → 0.03 (or per-player) and cut their rating parts                                                                            | `common/playerTraits/effects.ts`, `scores.ts`                                                            | High     | screen/offBall from +0.28/+0.20 to ~+0.12 per +10                                | Low                      |
| 4 ✔  | Rebalance `shootingAtRim`: hgt 1.65 → 1.1, dnk 0.3 → 0.8 (re-fit intercept)                                                                                                                  | `common/expandedRatings.ts`                                                                              | Medium   | dnk worth ~2×; slashers finish better, short bigs a bit worse                    | Low-medium               |
| 5 ✔  | Remove stre/endu from the durability trait (or drop the sim-fix injury factor with traits on)                                                                                                | `scores.ts RATING_WEIGHTS.durability`, `simSettings.ts simFixInjuryFactor`                               | Medium   | Strength/endurance count once in injuries (today ×0.75 for +20/+20)              | Low                      |
| 6 ✔  | Badges that read a trait must not repeat its effect: Clutch Gene into the cap and halved; Whistle Proof, Iron Lungs/Workhorse read ratings only; cap total trait + badge make delta at ±0.08 | `tieredBadgesSim.ts`, `tieredBadges/definitions.ts`, `GameSim traitShotDelta`                            | Medium   | Worst-case clutch stack +0.24 → ≤ +0.08                                          | Low                      |
| 7 ✔  | In-game trait effects from the residual (score − rating part), or `RATING_SCALE` 0.9 → 0.4-0.5                                                                                               | `common/playerTraits/scores.ts`, `effects.ts`, `worker/core/player/traits.ts`                            | Medium   | Traits stop re-paying for ratings; mental-trait cluster (r 0.83-0.99) breaks up  | Medium                   |
| 8 ✔  | Re-weight `AI_TRAIT_WEIGHTS` toward measured sim value (screen, offBall, foul/shot discipline, savvy, motor up; clutch, consistency, lateGameIq down)                                        | `common/playerTraits/aiValue.ts`                                                                         | Medium   | AI pays for what wins games                                                      | Low                      |
| 9 ✔  | Give post and mid-range scoring a job: mid select by `fg − tp` in self-created/late-clock shots; post make slope 0.5 → 0.6                                                                   | `GameSim getShotInfo`, `simSettings.ts SIM_FIX_LOW_POST`                                                 | Medium   | ins/fg from ~0 to ~0.1-0.2                                                       | Low                      |
| 10 ✔ | Archetype "mid" dimension reads `shootingMidRangeMake` instead of the saturating stock composite with oiq −0.5; V label reads sim usage                                                      | `common/archetypes/composites.ts`, `player/skills.ts` / `skillCutoffs.ts`                                | Low      | Smart shooters no longer read as weaker mid-range shooters; labels match the sim | Low (label churn)        |

✔ = applied (see the next section). Order of work: 2-4-9 (sim changes) → 3-5-6-7 (traits) → 1 (re-fit ovr on the final sim) → 8 (AI
weights on the final M2) → 10, which is the order they were applied in.
After each sim change: `outcomeInvariance` is not expected to hold (these are intentional), so re-run the calibration scripts the
changed code names (`simCalibration`, `starCalibration`, `playerTraitsSim` metrics, the rating-inflation population model).

---

## Applied: the top 10 recommendations

All ten were applied in that order (commits "Ratings audit rec …" on the branch), then the league calibration was re-tuned.

**How it was measured.** League averages: `threeGradient.script.test.ts` (new-league defaults + the 2026 preset, every core feature,
traits and 2K badges on, injuries on), seeds 1-6 × 2 seasons each (12 league-seasons; seed 5's first baseline run was killed, so the
baseline has 11), summarised over seasons. Rating values: the committed harness `src/test/ovrFit/marginal.script.test.ts`, which
now runs every new-league sim setting (recommendation 1), generates players as a new league does (sub-ratings; the audit's
temporary copy did not, so its players had none) and moves sub-ratings with their base rating. "Before" and "after" were run with
this same harness on the same 32 leagues (32,000 games each, SE ±0.03): before on the pre-audit code, after on the final code.
Traits: `RA_TRAITS=1`, 12,000 games, SE ±0.05.

### What was done, and what it did

| #   | What was done                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Measured result                                                                                                                                                                                                                                                                                                                                                                                |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Harness: every new-league default that is on (was six settings), players generated as in a new league, subs move with their base, trait study and corr(ovr, +/-) built in. Fit: diq's direct value folded half into pdef, half into idef. Re-measured (expanded 32,000 games, stock 16,000) and re-fit ovr v2 on the final sim. Existing leagues: game attribute `ratingsModelVersion` (`player/ratingsModelVersion.ts`), an older league recomputes ovr, pot, skills and value once on load, like turning Sim-Calibrated Ovr on. | Expanded weights: tp .079 → .140, csh .006 → .087, hgt .209 → .146, spd .136 → .125, drb .091 → .067, ft .043 → .015, bsc .042 → .017, wng .083 → .068, ins .010 → .024, oreb .005 → .020. corr(ovr v2, +/- per 48) over 9,067 player records: 0.375 → **0.431** (on the same leagues played with the pre-audit sim: 0.361 → 0.422). `LONG_RUN` (rating-inflation correction) not re-measured. |
| 2   | `doReb` with expanded ratings: `0.748 (1 + DRB) / (1 + ORB)` (was `0.75 (2 + …) / (2 + …)`; `EXPANDED_REB`). offRebounding/defRebounding: hgt 1.5 → 1, oreb/dreb 2 → 2.5.                                                                                                                                                                                                                                                                                                                                                         | oreb +0.05 → **+0.12**, dreb +0.02 → **+0.08**, reb (avg, still weight 0 in the sim) +0.02 → +0.07 per +10. Short of the +0.15-0.25 target for dreb; league ORB 11.5 unchanged.                                                                                                                                                                                                                |
| 3   | Off-ball movement and screen synergy 0.06 → 0.03 per player; rating parts cut to offBall oiq .2, tp .1 and screen stre .2, hgt .15.                                                                                                                                                                                                                                                                                                                                                                                               | Same leagues, before → after: screen +0.33 → **+0.23**, offBall +0.19 → **+0.06** per +10 score (the audit's run: +0.28 / +0.20).                                                                                                                                                                                                                                                              |
| 4   | **Correction (second audit, `docs/ratings-audit-2.md`): only the intercept change reached the code.** The composite change below was never made: `EXPANDED_COMPOSITE_WEIGHTS.shootingAtRim` is still hgt 1.65, dnk 0.3, so the "+1.2 pp per drive" below was computed, not measured. As written: expanded `shootingAtRim`: hgt 1.65 → 1.1, dnk 0.3 → 0.8 (same denominator); rim/putback make intercept 0.54 → 0.539, then 0.531 in the re-tune.                                                                                  | dnk +0.23 → **+0.15** (not up: within about 2 SE, and dnk's other uses, usage and charges, moved too), hgt +0.81 → +0.86 (within noise). The make itself: +10 dnk is +1.2 pp per drive (was +0.4), +10 hgt +1.6 pp (was +2.4). Rim FG% .658 → .657.                                                                                                                                            |
| 5   | Durability's rating part is size only (hgt −0.15): strength and endurance count once, in `simFixInjuryFactor`.                                                                                                                                                                                                                                                                                                                                                                                                                    | A +20/+20 stre/endu player's injury rate × 0.852 (was × 0.754). League injuries 0.750 → 0.767 a team-game (SE ~0.008: +1.8 SE).                                                                                                                                                                                                                                                                |
| 6   | Clutch Gene 0.02 → 0.01 and inside the ±0.045 badge cap (`BADGE_CAL.clutch` halved; re-measured 0.00033 vs 0.00035); Whistle Proof reads diq 1.5, lateral quickness .8 (not the foul-discipline trait); Workhorse durability 1.5, endu .6, stre .5 (not motor, whose effect is the same drain). A shot's traits + badges make delta capped at ±0.08 (`BADGE_SIM.traitBadgeCap`). Iron Lungs reads no trait (endu 2, spd .2), so it was left.                                                                                      | Worst-case clutch stack +0.24 → at most **+0.08**.                                                                                                                                                                                                                                                                                                                                             |
| 7   | `RATING_SCALE` 0.9 → 0.45 (every derived trait); veteran savvy's late-game decision term 0.04 → 0 and chemistry 0.35 → 0.2. `CALIBRATION_OFFSETS` re-measured (paired minutes-weighted means, 1,000 games).                                                                                                                                                                                                                                                                                                                       | Rating share of a derived trait's variance 22-45% → 7-16%; corr(score, ovr) 0.29-0.46 → 0.06-0.30; trait score correlations: late-game IQ / veteran savvy 0.27 → 0.06, clutch / shot discipline 0.25 → 0.05, durability / recovery 0.34 → −0.07.                                                                                                                                               |
| 8   | `AI_TRAIT_WEIGHTS`: off-court or unmeasured traits keep theirs (durability, work ethic, ego, temper, loyalty, role acceptance, big game: 0.37); the other 0.63 in proportion to each trait's margin in the final trait study (+0.02 floor).                                                                                                                                                                                                                                                                                       | screen .03 → .10, shot discipline .055 → .072, recovery .03 → .057, competitiveness .02 → .047, foul discipline .03 → .045; clutch .055 → .021, consistency .04 → .025, late-game IQ .03 → .024, hustle .045 → .011, veteran savvy .07 → .043 (kept above its sim value for mentoring).                                                                                                        |
| 9   | Post-up make 0.253 + 0.5 c → 0.203 + 0.6 c (0.193 after the re-tune). Self-created, late-clock (≤ 6 s) and late-game isolation shots: mid-range weight × `1 + 2 (midMake − three composite)` within ±0.4 (`SIM_FIX_MID_SELF`).                                                                                                                                                                                                                                                                                                    | ins +0.02 → **+0.14**, fg +0.04 → +0.05 (fg did not move: more pull-ups for good mid-range shooters, at a make that is about break-even). Mid-range share .258 → .257, post .032 → .032, post FG% .404 → .406.                                                                                                                                                                                 |
| 10  | Archetype `mid` dimension reads the mid-range make (fg 1, stre .2); its quantile and height-beta tables rebuilt from the calibration samples (`midNorms.script.test.ts`). With Game Sim Fixes the V label reads the sim's usage composite (cutoff 0.61: the same 57 of 1,560 rostered players hold it in generated leagues).                                                                                                                                                                                                      | One pinned real player relabelled (Tony Allen 2018: ball-hawking-mid-paint-scorer → 2-way-post-bully; his 2K archetype is 2-Way Bulldozer). A smart shooter's mid reading no longer drops with oiq.                                                                                                                                                                                            |

### Rating values before / after (margin per game, one 36-minute player +10; same 32 leagues, 32,000 games each, SE ±0.03)

| Rating | hgt | stre | spd | jmp | endu | ins | dnk | ft  | fg  | tp  | oiq | diq | drb | pss | reb | wng | pdef | idef | oreb | dreb | csh | dsh  | bsc |
| ------ | --- | ---- | --- | --- | ---- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | ---- | ---- | ---- | ---- | --- | ---- | --- |
| Before | .81 | .33  | .78 | .30 | .24  | .02 | .23 | .12 | .04 | .84 | .41 | .17 | .40 | .18 | .02 | .31 | .20  | .34  | .05  | .02  | .55 | −.10 | .09 |
| After  | .86 | .34  | .73 | .31 | .21  | .14 | .15 | .09 | .05 | .82 | .42 | .16 | .39 | .24 | .07 | .40 | .23  | .37  | .12  | .08  | .51 | −.17 | .10 |

Against the goals: rebounding ratings (oreb, dreb, reb) and ins clearly matter more; tp and hgt are not more dominant (tp .84 → .82,
hgt within noise), and ovr follows the sim much better (corr 0.375 → 0.431). dnk and fg did not gain: dnk's drive make doubled per
point but its measured total fell by about 2 SE, and fg's extra pull-ups are worth about what they cost. (The audit's own run A, without
sub-ratings and 4,800 games, read dnk .15 and fg .15 ± .08; with this harness, same leagues, they were .23 and .04 before.)

### League averages before / after (12 league-seasons; SE in brackets)

| Stat                   | Before             | After recs 2/4/9/6 | After all (before re-tune) | **After, re-tuned**    |
| ---------------------- | ------------------ | ------------------ | -------------------------- | ---------------------- |
| Points                 | 113.2 (0.7)        | 112.8              | 115.5                      | **113.1 (0.9)**        |
| FG%                    | .468               | .468               | .478                       | **.468**               |
| 3P%                    | .354               | .353               | .362                       | **.354**               |
| 3PA / FGA              | .400               | .398               | .417                       | **.401**               |
| Rim / mid / post share | .310 / .258 / .032 | .312 / .258 / .032 | .310 / .243 / .030         | **.309 / .257 / .032** |
| Rim / mid / post FG%   | .658 / .426 / .404 | .656 / .425 / .404 | .666 / .443 / .414         | **.657 / .426 / .406** |
| TOV                    | 14.30              | 14.21              | 13.80                      | **14.37**              |
| AST                    | 27.03              | 26.94              | 27.73                      | **27.08**              |
| ORB / DRB              | 11.49 / 31.80      | 11.57 / 31.69      | 11.32 / 31.26              | **11.51 / 31.80**      |
| BLK                    | 5.17               | 5.11               | 4.72                       | **5.10**               |
| STL                    | 7.35               | 7.30               | 6.93                       | **7.40**               |
| FTA                    | 24.39 (0.42)       | 24.48              | 23.40                      | **23.70 (0.34)**       |
| PF                     | 21.44              | 21.41              | 20.95                      | **21.08**              |
| Possessions            | 101.3              | 100.9              | 100.9                      | **101.3**              |
| Injuries / team-game   | 0.750              | 0.760              | 0.759                      | **0.767 (0.005)**      |

The ovr re-fit is what moved the league (who plays and who teams keep follows ovr, and it now rates shooters higher), so the
calibration was re-tuned: `threeScale` 1.26 → 1.21, three intercept 0.36 → 0.352, mid-range 0.343 → 0.327, post 0.203 → 0.193, rim and
putbacks (expanded) 0.539 → 0.531, shot choice mid/rim/post 0.9/1.06/0.34 → 0.93/1.03/0.36, `EXPANDED_BLK_FACTOR` 1.07 → 1.17,
`EXPANDED_STL_FACTOR` 1.01 → 1.034, `EXPANDED_TOV_FACTOR` 1.012 → 1.048. FTA (−0.7) and injuries (+0.017) are the largest remaining
gaps, about 1.3 and 1.8 SE.

**Other tests and fixtures.** Toggles off: `outcomeInvariance` and `expandedRatingsOff` pass unchanged (every change is behind
Expanded Ratings, Game Sim Fixes, Player Traits, 2K Badges or ovr v2; the stock paths are untouched). `expandedRatingsOff.fixture.json`
was re-recorded first, separately: it was stale since the per-season development breakdown added a `devParts` field to rating rows
(with it stripped, the generated players match the fixture's commit, and every game's points were unchanged). `shotShare.test`'s
on/off totals check now uses 256 games: the model has a standing gap of about 2.5-3.4 points (on > off, before and after these changes, measured at 128-320 games), so at 32-64 games the 4-point tolerance failed by chance. Trait and badge tests follow the design (durability reads size
only, savvy no longer moves late-game calls, the sim hook tests run without badges or the shared cap).

---

## How to reproduce

Since the changes, the harness does all of this itself (`RA_MODE=on|off`, `RA_TRAITS=1`, `RA_GROUPS=1`; see its header). The
original two studies used temporary copies of the committed harness (not committed):

1. Copy `src/test/ovrFit/marginal.script.test.ts`; replace `SIM_SETTINGS` with every key of `nativeFeatureNewLeagueDefaults()`
   that is `true`, except `playerTraits`, `ovrV2`, `storePlayByPlay`. Run
   `RA_MODE=on RA_ROSTERS=6 RA_GAMES=800 vitest run --project basketball <copy>` (run A, ~4 min on 4 shared cores) and with
   `RA_GROUPS=1 RA_ROSTERS=14 RA_GAMES=1000` (run B, ~10 min).
2. For traits: set `playerTraits` true, give every player `p.traits = generateTraitSeeds(...)`, and perturb each trait seed by
   ±10/12 per game instead of the ratings (keys = `TRAIT_KEYS`); 12 rosters × 1,000 games (~9 min).
3. Distributions: `createRandomPlayers` for 4 leagues (expanded ratings on), top 300 by ovr each, composites with the merged
   weights (`compositeWeightsFor` + `SIM_FIX_COMPOSITE_WEIGHTS` + `CREATION_WEIGHTS_EXPANDED`), trait `ratingPart`, `skillsFromRow`.

Limits: generated leagues (not real players); traits off in the rating study and ratings fixed in the trait study, so trait ×
rating interactions are not measured; 2K badges were not computed for the generated players, so badge sim effects are absent from
both studies; injuries were off (`baseInjuryRate` 0), so durability's value isn't measured; one margin per game regressed on 23
exposures, R² ≈ 0.1, so each estimate has the stated SE (±0.05-0.08) and values within ±0.15 of zero are not distinguishable.
