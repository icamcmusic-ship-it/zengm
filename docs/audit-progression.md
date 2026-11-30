# Player progression audit (2026-11)

Scope: basketball player development — `src/worker/core/player/develop.ts`, `developSeason.basketball.ts`, `realisticAging.basketball.ts`,
`devParts.ts`, `careerAging.ts` (wear, style, reinvention, young players' minutes, injury losses), `common/playerTraits/development.ts`
(work ethic, secret aging curve), staff/philosophy/relationship effects (`newPhasePreseason.ts` 544-640, `staffDepth/coaching.ts`),
`monteCarloPot`, draft-and-stash development, college players, expanded ratings and sub-ratings development, rating inflation
(`docs/rating-inflation.md`) and the recent ratings-audit-2 D1 change (skills +0.4/yr at 26-28, speed decline from 28). Audit only: no
game code changed (see [Applied](#applied-2026-11) for what was done since).

NBA reference numbers below are approximate, from memory (aging-curve literature on BPM/RAPM, draft-outcome studies, career-length
summaries). Treat them as targets of the right order of magnitude, not as data.

## Measurements

Two harnesses, both with the real development code and a seeded `Math.random`:

1. **Aging curves, no attrition** (`src/test/ovrFit/aging.script.test.ts`, existing): 1,500 generated 19-year-olds developed to 42,
   realistic aging + ovr v2 + expanded ratings, no traits (half the sample) or one aging curve each (other half).
   `RA_AGING=1 RA_REALISTIC=1 RA_V2=1 RA_EXP=1 RA_N=1500`.
2. **League trajectories** (`src/test/ratingInflation/progressionAudit.script.test.ts`, new, measurement only): the rating-inflation
   population model (`popModel.ts`: real league creation, draft classes, `player.develop` with team coaching levels, staff market,
   retirement, injury rating loss; no games) for 15 seasons, `newDefaults` config, seed 1, recording every player's ratings at each
   regular season. ~20 s. Analysis script: per-age mean/SD of year-over-year ovr change, peak ages, draft outcomes, career lengths,
   top-player ovr, invariant checks.
   `RUN_PROG_AUDIT=1 PA_SEASONS=15 PA_CONFIG=newDefaults PA_OUT=... vitest run --project basketball src/test/ratingInflation/progressionAudit.script.test.ts`

Caveat: the population model does **not** run Career Aging (wear/style/reinvention, the minutes term), mentoring, Coaching Staff Depth
plans or the head coach's philosophy shift — it calls `player.develop` with only the trait development (`popModel.ts` ~290). Those
parts are only covered by the full `longRun.script.test.ts`, which was not re-run here (machine shared; minutes per season). See item 3.

### Key numbers

**Unselected aging curve (harness 1, mean ovr of the same 750 players):**

| age | 19 | 21 | 23 | 24 | 25 | 26 | 27 | 28 | 29 | 30 | 31 | 33 | 35 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ovr | 29.1 | 36.8 | 41.0 | 41.5 | 42.3 | 42.3 | 42.3 | 41.7 | 40.9 | 39.5 | 37.6 | 32.3 | 26.9 |

- Ovr peak **25** (25-27 a flat plateau at 42.3); guards/wings 25, bigs 26. Per-rating peaks: spd/jmp 21, stre/endu/reb 25,
  shooting/dnk/drb/pss 28, ft/oiq/diq 29. NBA: ovr-equivalent peak ~26-27 (BPM peaks ~27, a plateau 25-29); athleticism peaks
  early-mid 20s, shooting ~28-30, IQ/FT ~30. The **per-skill shape matches**; the **ovr peak is ~1-2 years early**.
- Decline from peak: guard -4.5/-9.6/-14.8 at 31/33/35, big -5.5/-11.1/-16.5. NBA stars lose roughly 1-1.5 BPM/yr from 30, steeper
  from 33 — shape plausible.
- Secret aging curves: early peaks 25 (47.9), late 29 (45.0), graceful 25 but -3 vs normal's -13 at 34.

**League trajectories (harness 2, 15 seasons, rostered + FA players):**

| age (new season) | 21 | 22 | 23 | 24 | 25 | 26 | 27 | 28 | 29 | 30 | 31 | 32 | 33 | 34 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| mean Δovr | +4.07 | +2.14 | +1.64 | **+0.28** | **+0.24** | -0.13 | -0.31 | -0.62 | -1.09 | -1.66 | -1.94 | -2.84 | -3.39 | -3.86 |
| SD Δovr | 5.24 | 5.05 | 4.53 | 3.51 | 3.49 | 2.99 | 2.89 | 2.94 | 3.01 | 2.89 | 2.97 | 2.85 | 2.72 | 2.78 |

- Per-rating mean change at 26-28 (target in `realisticAging.basketball.ts` → measured): fg/tp +0.4 → **+0.1**, drb/pss +0.4 → +0.1/+0.2,
  spd 0 (26-27) → -0.5/-0.6, jmp -0.2/-0.9 → -0.7/-1.4. Every rating realizes about **0.3-0.5 points/yr below its target** (item 2).
- Peak age, players observed every season from ≤21 to ≥31 (n=145): mean 26.2, median 26; 27% peak at ≤24, 14% at ≥29.
- Year-to-year ovr SD ~3.5 at 24-25, ~2.9 at 26-34. Ovr 1 SD ≈ 10 points league-wide, so ~0.3 SD/yr — NBA year-to-year BPM
  correlation for veterans is ~0.75-0.8 (≈0.6-0.7 SD of change); the game is a bit *less* noisy for veterans, fine for gameplay.
- Draft outcomes (classes 1-10, pot-ranked within the class; "starter" = top-150 ovr that season, "star" = top-24):

  | pick group | n | ever starter | ever star | <3 roster seasons |
  |---|---|---|---|---|
  | 1-5 | 50 | 82% | 32% | 0% |
  | 6-14 | 90 | 56% | 10% | 4% |
  | 15-30 | 160 | 44% | 8% | 18% |
  | 2nd round | 300 | **9%** | 1% | 70% |

  NBA (approx.): top-5 picks ~20-25% busts, ~40% become All-Stars; late 1st ~35-45% become starters; 2nd round ~10-15% become
  multi-year starters, roughly half never stick. Top-5 bust rate (18%) and 2nd-round outcomes are in range; top-5 star rate a bit low,
  6-14 star rate (10%) clearly low (NBA ~20%).
- Late bloomers: ovr gain from 23 to the best of 23-27 averages +4.1; 20% gain ≥8.
- Pot accuracy: for players seen at every age 20-27 (n=236), best ovr by 27 minus pot at 20 = **-7.8 (SD 9.0)**. A 75th-percentile
  estimate should sit ~4 above the median outcome, so pot overstates by ~4 extra points (item 4).
- Career length of in-model entrants who left (n=94): mean 3.9 roster seasons, median 4, 26% one season. NBA mean ~4.5-5, median ~4.
  In range (pop model's 13-man rosters and value-only roster logic are crude).
- League ovr over 15 seasons: **top-1 88 → 76, top-10 73.1 → 70.2, mean 51.4 → 49.2**; the top-150 cutoff steady at 53-54. The
  rating-inflation doc's 25-30 season steady state is top-10 ~70.5-71.5, mean ~50 — so a new random league starts out of
  equilibrium with ~3 extra top-10 points and a ~10-point higher best player, which bleed off over 10-15 seasons (item 1).
- Invariants: 0 ratings out of [0,100] or non-finite across ~9,000 player-seasons.

## Top 10

| # | Item | Severity | Effort | Risk |
|---|---|---|---|---|
| 1 | New random leagues' stars decay for 15 seasons (top-1 88→76, top-10 73→70) | High (visible, every new league) | M | M |
| 2 | Realized yearly change is ~0.4 below each realistic-aging target (floor in `limitRating`), so D1's +0.4 at 26-28 realizes as +0.1 | Med-High | S-M | M |
| 3 | Rating-inflation coverage gap: Career Aging, minutes term, mentoring, staff-depth plans, philosophy shift not in the population model; reinvention, past-39 decline and Career Aging injury loss are not centered | Med | M | L |
| 4 | Pot overstates young players by ~4 points beyond its 75th-percentile intent (-7.8 vs ~-4) | Med | S | L |
| 5 | Development cliff at 23→24: +1.64 → +0.28 ovr/yr; NBA 22-25 still grow ~1-1.5/yr | Med | S | M |
| 6 | `limitRating(NaN)` returns NaN; a missing rating key develops to NaN forever (imports, custom players) | Med (data corruption) | S | L |
| 7 | No unit tests for `developSeason`/`develop`/`monteCarloPot` invariants | Med | S | L |
| 8 | Ovr peak 25 (plateau 25-27) in the unselected population; NBA ~26-27 | Low-Med | S | M |
| 9 | Mid-1st-round picks rarely become stars (6-14: 10% vs NBA ~20%) | Low-Med | M | M |
| 10 | Stashed (overseas) players develop with no work ethic, default coaching and no minutes analogue | Low | S | L |

### 1. New random leagues start out of equilibrium (stars decay for ~15 seasons)

Evidence: harness 2 top-1 88, 89, 89, 87, 85, 82, 85, 82, 82, 79, 78, 80, 76, 77, 76; top-10 73.1 → 70.2; mean 51.4 → 49.2, while
the 150th player stays 53-54. `docs/rating-inflation.md` puts the long-run steady state at top-10 70.5-71.5, mean ~50. So this is not
inflation/deflation of development; it is the initial random-player generation producing a top tail the draft + development pipeline
does not regenerate. Users see "the league got worse" in their first decade (fewer 80+ players, MVP-level ovr dropping).

Proposal: calibrate random-player generation for a new league (`league/create` random players' age/ovr tail) against the steady state
from a 30-season pop run: match the top-10/top-30/top-1 ovr and the 70+/75+ counts of seasons 20-30. Simplest: a quantile mapping of the
initial league's ovr tail onto the steady-state tail (shift ratings of the top ~40 players down). Add the steady-state band to
`ratingInflation.test.ts` for season 0 vs late. Alternative if the designers like strong first seasons: make draft classes' top tail
match the initial league instead (bigger change).
Effort M, risk M (affects every new league's first seasons; real-player leagues unaffected).

### 2. Realized development sits ~0.4 points/yr below the targets

Evidence: `limitRating` (`limitRating.ts`) does `Math.floor` on `rating + change`, and `change` is fractional
(`developSeason.basketball.ts` ~460: `(baseChange + ageModifier) * uniform(0.4,1.4)` + rate + deltas). Flooring loses ~0.5 per rating
per year on average (partly offset by the positive mean of the 26+ noise, `realGauss(0,3)` bounded to [-2,4]). Measured at 26-28:
targets fg/tp/drb/pss +0.4 → realized +0.1 to +0.2; spd 0 → -0.5; jmp -0.2 → -0.7. The ratings-audit-2 D1 change was meant to move skill
peaks to 28 and ovr's peak off 25; the skills did move (peak 28), but ovr still plateaus 25-27 (harness 1) because the realized skill
growth is only ~+0.1/yr.

Proposal: replace the floor with stochastic rounding for development only (`floor(x + Math.random())`, or deterministic carry: keep
a fractional remainder per rating on the row) so expected realized change = target. That would shift the whole curve up ~0.4/yr/rating,
so re-centre: subtract the old floor bias from the targets (or from `baseChangeByAge`) and re-run the inflation pop model and the aging
script. Alternatively keep the floor and document that targets are "before ~-0.45 rounding" and raise the 26-28 skill targets to ~+0.8.
Effort S (code) + M (recalibration), risk M (league-wide levels; must re-run `ratingInflation.test.ts`).

### 3. Inflation coverage gap and uncentered parts

Evidence: `popModel.ts` (~290) calls `player.develop(p, 1, false, level, false, undefined, traitDevelopment.get(p.pid))` — no
`mergeCareerAging`, no mentor bonus, no `depthDev.devFor`, no `staff.philosophyLevelDelta` (compare `newPhasePreseason.ts` 610-640).
`docs/rating-inflation.md` line 134 acknowledges Career Aging was only checked with the full long run. Within Career Aging, wear/style
and the minutes term are centered (`careerAging.ts` ~370, `youngMinutesDelta`), but reinvention (`+reinventSpecialty`,
`+reinventIq`), the past-39 decline and `injuryAthleticLoss` are not; Career Aging's injury loss also fires for **every** 26+ game injury
(deterministic, `careerAging.ts` ~530) while the stock rule fired with probability games/82. Mentor bonuses add ovr points with no
centering. Each is small (docs report <0.1 ovr/player/season for injuries), but they are one-signed and there is no long-horizon check
with all of them on.

Proposal: export a `developPreseasonPlayers(players, season)` helper from `newPhasePreseason.ts` that builds mentor/trait/career/depth/
philosophy inputs exactly as the phase does, and call it from `popModel.ts` (needs synthetic `stats` minutes for the minutes term:
e.g. minutes from team rank of value). Then re-run `allOn` 30 seasons × 3 seeds. Add a mean-ovr drift assertion per decade.
Effort M, risk L (test-only plus a refactor of a phase function).

### 4. Pot overstates young players

Evidence: best ovr reached by 27 minus pot at 20 = -7.8 (SD 9.0, n=236). `monteCarloPot` (`develop.ts` 70-150) takes the
75th-percentile of 20 simulated max ovrs to age 29, with `DEFAULT_LEVEL` coaching and no traits. Contributors: (a) by construction P75
of max-ovr is ~+4 over median; (b) sims use `potRatesOf` (only the shared part of the rate) — symmetric, fine; (c) the floor bias of
item 2 is in the sim too, so not the cause; (d) survivorship in my sample (players still around at 27) should bias the *other* way.
So ~3-4 points of unexplained optimism remain; plausible culprit: the sim's max over ages 21-29 of a noisy path (max of a random walk
is biased up versus the realized path's max over the same ages only when the noise in the sim is larger than in-game). Worth
measuring directly: P(realized peak ≥ pot) should be ~25%.
Proposal: add a calibration script that records pot at each age and the realized peak, and report P(peak ≥ pot) by age; tune
the percentile (e.g. 0.65) or the sim count. Also: `NUM_SIMULATIONS = 20` gives a noisy percentile (±2 ovr between calls for the same
ratings), which makes pot jitter season to season; 40 sims with the age-row cache are affordable.
Effort S, risk L (pot is display + AI value; changes AI draft valuations slightly).

### 5. The 23→24 development cliff

Evidence: mean Δovr +1.64 at 23, +0.28 at 24, +0.24 at 25. Causes: `STOCK_UNTIL = 22` and endurance's `stockUntil: 23`
(`realisticAging.basketball.ts`), the IQ table `[23,3]` then `[25,0.2]`, `iqFormula` age modifier 3 at ≤23 (`developSeason.basketball.ts`),
and young noise bounds changing at 23/25 (`calcBaseChange`). Endurance +4.8/yr at 23, -0.1 at 24. NBA players 23-25 still improve
~1 BPM/yr on average.
Proposal: smooth IQ and endurance targets across 22-26 (e.g. iq 4,3,2,1,0.5; endu 4,3,1.5,0.5) keeping the 19-26 total; re-check
draft-class strength stays (STOCK_UNTIL was set so prospects don't change). Effort S, risk M.

### 6. NaN/undefined ratings are not guarded

Evidence: `limitRating` returns `Math.floor(NaN) = NaN` for NaN input; `developSeason` adds `change` to `ratings[key]` with no check
(`developSeason.basketball.ts` last loop). An imported/custom player missing any of the 14 keys (or with a string value from a
hand-edited file) gets NaN, which then sticks (NaN + x = NaN), and `ovr` becomes NaN — breaking sorting, value, trades.
`ensureExpandedRatings` fills expanded keys but not the base 14. Harness 2 found 0 violations for generated players.
Proposal: in `develop()` (before development) coerce non-finite base ratings to a sane default (e.g. 40, or derive from ovr) and log
once; make `limitRating` return 0 for NaN. Effort S, risk L.

### 7. Missing invariant tests

There is no `develop.test.ts`/`developSeason.test.ts` (only `devParts.test.ts`, `careerAging.test.ts`, and staff tests that call
develop). Proposed fast unit tests (seeded):
- every rating stays an integer in [0,100] after 1 and 25 developments for edge inputs (all 0, all 100, hgt 100);
- `devParts`: base + coach + traits + mentor + aging + minutes (+ injury) = ovr change within 0.05 × number of parts;
- locked rows never change; `years = 0` never changes ratings; retired players are never in the preseason list;
- same seed → identical ratings (determinism), and `ageRowsFor` cache gives identical results to `realisticAgeModifier`;
- `monteCarloPot(age ≥ 29) === ovr`, pot ≥ ovr always;
- Career Aging deltas centered: mean wear/style delta per age group ≈ 0; minutes delta mean ≈ 0.
Effort S, risk L.

### 8. Ovr peak still 25

Harness 1: 42.3 at 25, 26 and 27; 41.7 at 28. League sample median 26. NBA ~26-27. Follows mostly from item 2 (realized skill growth at
26-28 is +0.1 not +0.4) plus spd/jmp falling from 26 in realized terms. Fixing item 2 likely moves the peak to 26-27 by itself;
otherwise raise 26-28 skill targets. Effort S, risk M.

### 9. Mid-first-round stars too rare

6-14 picks: 10% ever top-24, 15-30: 8%, top-5: 32%. NBA: roughly 40% / 20% / 8-10%. The bust tail (`DEV_RATES.youngNoiseMin`) and
rates spread give variety, but upside for mid picks is limited because young noise is bounded at +20 and positive gains are scaled by
the (hidden) rate. Proposal: measure with 3 seeds × 25 seasons before tuning; if confirmed, widen the high tail of `devRatesOf` for
the "ath"/"skill" rates slightly. Effort M, risk M.

### 10. Overseas (stashed) development ignores traits

`developStashed` (`draftStash/index.ts` 338-345) calls `develop(p, 1, false)`: default coaching, no work ethic/aging curve, no
staff plan. Work ethic is "who develops", so a high-work-ethic stash should still benefit. Proposal: pass the same
`getTraitDevelopment` entry (centered over the league players already) and a fixed "overseas" coaching level; optionally a small
minutes analogue (stashed players play abroad). Effort S, risk L.

## Other findings

Bugs / edge cases
- **Two ratings rows in a season after an injury**: `addRatingsRow` mid-season (stock and Career Aging injury paths) — code that reads
  `ratings.find(r => r.season === s)` gets the pre-injury row. Upstream behaviour; worth a lint-like helper `ratingsAt(p, season)`
  that takes the last. Low.
- **Height**: young players gain height with no change to wingspan except via `developExpandedRatings` (`wng` grows with height there)
  — fine; `hgt` capped at 100 correctly (99 check). No issue.
- **Pot consumes the game RNG** (`monteCarloPot` → `developSeasonSync` → `Math.random`). Any change to pot calls (e.g. more sims, an
  extra pot refresh after an edit) shifts every later random draw; determinism tests catch it but cross-version replays diverge. Option:
  run pot sims on a seeded local RNG (`Rng` keyed by pid+season). Low, effort S.
- **Work-ethic centering by age**: `centerDevelopment` subtracts the league-mean z, but the amplitude is 1 for ≤24 and 0.5 above, and
  `dropScale` is clamped to [0.5,1.5] (`development.ts` ~250), so the league effect is only zero if z is uncorrelated with age. Small;
  center per age band. Low.
- **Career Aging injury loss is deterministic for any 26+ game injury** vs the stock games/82 chance: more ratings-loss events at the
  same injury counts (docs report ~20/season at the doubled injury rate). Intended per docs, but note it is uncentered (item 3).

Robustness
- `developSeason` mutates module-level `bustTail`, `baseNoTraits`, `baseNoCoach` (`developSeason.basketball.ts` ~330). Safe today
  because it is synchronous between set and use, but a future `await` in between would make concurrent developments read each other's
  values. Return them from `calcBaseChange` instead. Low, effort S.
- `ageRowsCache` is keyed by age and the realistic flag only; if a target table is changed at runtime (scripts do
  `Object.assign` on constants, e.g. `YOUNG_MINUTES`), stale rows persist. Expose a cache reset for scripts. Low.
- Real players: `getRealPlayerDeterminismInfo` drives real players' development; pot for real players uses it too. Not measured here;
  recommend a real-players league long run (`LONG_RUN_SETTINGS` with real rosters) checking ovr of stars at 30-34 against their
  real careers (the main user-visible check for real leagues).

Improvements / features
- **Development transparency**: devParts already splits coach/traits/mentor/aging/minutes/injury; add a league-level "development
  report" (by team: mean devParts per player, by coach) — uses existing stored data, no sim cost. Effort M.
- **Late-bloomer archetype**: 20% of players gain ≥8 ovr from 23 to their best by 27; surface "late bloomer" in scouting text when the
  hidden aging curve is `late` and the player is ≤24 (with scout noise), which makes the secret curve readable without leaking it. M.
- **Position-specific aging** beyond `bigExtra`: point guards' speed-dependence vs. shooters; Career Aging's style term covers part.
- **Injury recovery curve**: Career Aging losses are permanent; a partial recovery over the following 1-2 preseasons for non-"never
  the same" injuries would match NBA return-from-injury patterns (players often regain most athleticism in year 2). M.
- **Pot uncertainty display**: store the P25-P75 range from `monteCarloPot` (already computed) and show a range for players ≤22. S.

## Applied (2026-11)

Everything below is in the code (grep the names given). Existing leagues: no stored rating is rewritten on load; the changes act on
development from the next preseason (and on new leagues). Measurements: "before" = master before these changes, "after" = this branch;
progression audit (`progressionAudit.script.test.ts`, newDefaults, 15 seasons, **seeds 1-3 pooled**), aging curves
(`aging.script.test.ts`, 1,500 players, realistic + v2 + expanded) and the 30-season population model (`pop.script.test.ts`,
newDefaults and allOn, seeds 1-3, seasons 25-29). The population model itself changed (item 3), so for the inflation check there are
three columns: old development with the old model, **old development with the new full model** (the fair baseline), new development.

### Status per item

| # | Item | Status | Where |
|---|---|---|---|
| 1 | New leagues' top tail | **Done** (differently than proposed: see below) | `league/create/calibrateTopTail.ts` (`STEADY_STATE_TOP_OVRS`, `MAX_RAISE`), called from `createRandomPlayers.ts` |
| 2 | Floor bias, realized targets | **Done** | `developSeason.basketball.ts` (`limitRatingStochastic`, `realisticPre`, `baseNoiseMean`), `realisticAging.basketball.ts` (tables are realized changes) |
| 3 | Pop model runs the real preseason; one-signed parts balanced; games/82 for Career Aging losses | **Done** (mentoring was already zero-sum, verified) | `phase/preseasonDevelopment.ts` (used by `newPhasePreseason.ts` and `popModel.ts`), `careerAging.ts` (`getCareerAgingDevelopment`, `injuryAthleticLoss`) |
| 4 | Pot calibration and jitter | **Done, no percentile change needed**; jitter fixed; cost measured | `develop.ts` (`NUM_SIMULATIONS` 30, `POT_PERCENTILE`, `potSeed`, `withRandom`) |
| 5 | 23→24 cliff | **Partial**: smoothed (endurance/IQ taper over 23-26), but 23-25 grow +0.95/+0.60/+0.11, not ~1/yr (cut back to keep the league's top tail steady) | `realisticAging.basketball.ts` |
| 6 | NaN / missing ratings | **Done** | `limitRating.ts` (NaN → 0), `develop.ts` `fillMissingRatings` |
| 7 | Invariant tests | **Done** (11 tests) | `player/develop.test.ts` |
| 8 | Peak 26-27 | **Done** | aging curve peak 25 → 27 (plateau 26-27) |
| 9 | Mid-1st-round stars | **Not confirmed → not changed** | 3 seeds: 6-14 picks ever top-24 16% before, 11% after (NBA ~20%); seed noise and the crude "star" definition make it inconclusive, see below |
| 10 | Stashed players' development | **Done** (work ethic and aging curve, centered with the league; overseas coaching = average level; no minutes analogue) | `draftStash/index.ts` `developStashed` |

Smaller items: pot sims on their own seeded stream (**done**: `withRandom` + an `Rng` keyed by ratings/age/rates, so the same ratings
always give the same pot and asking for pot draws nothing from `Math.random`; tested); `developSeason` module-level state (**done**:
`calcBaseChange` returns `bustTail`, `baseNoTraits`, `baseNoCoach`); age-row cache staleness (**done**: `resetAgeRowsCache()`);
work-ethic balancing by age (**done**: z centered per age band ≤24 / 25+ in `centerDevelopment`; the `dropScale` clamp is still
not re-centered, it only bites at |z| > 1.4); two ratings rows per season (**partial**: `player/ratingsAt.ts` helper, used by the
new report; existing `ratings.find(r => r.season === s)` callers were not migrated); real-players league long run (**not done**: no
time on the shared machine; still recommended); ~10-season full-engine `longRun` (**not run**, same reason; the pop model now covers
Career Aging, minutes, mentoring, staff plans and philosophy instead).

Proposed features (all **done**): **Development Report** page (`/development_report`, `worker/views/developmentReport.ts`,
`ui/views/DevelopmentReport.tsx`; mean devParts per player by team and by age group, linked from Player Ratings' "More" and the command
palette; hidden with No Visible Ratings); **scouts' late-bloomer hunch** (`traits.ts` `lateBloomerHint`, shown under the player's
Traits summary for players ≤24: late bloomers get it 40-80% of the time by scouting level, others 2-8%, seeded per player, so it
informs without revealing the secret curve); **partial recovery after injuries** (Career Aging: 25% of a loss comes back the next
preseason and 15% the one after, not for "never the same"; `INJURY_RECOVERY`, losses stored on the injury record as `ratingsLoss`);
**pot range** for players ≤22 (25th-75th percentile of the simulated peaks, `ratings.potRange`, fuzzed like pot, under Potential on
the player page).

### How the main changes work

- **Item 2.** `Math.floor` cost ~0.5 a rating a year. Realistic-Aging ages (23+) now round stochastically (`floor(x + random)`), and a
  table entry is the *realized* mean yearly change: the age modifier is `target / 0.9 − noise mean(age) − base(age)` (0.9 = mean of
  each rating's `uniform(0.4, 1.4)` scale). The tables were re-centred on the old realized changes, so ages 29+ develop as before in
  expectation, and reshaped at 23-28. Stock ages (≤22) and leagues without Realistic Aging keep the floor and draw nothing extra
  (`ovrV2.test.ts` "young players develop exactly like before" still passes). Where a rating's change limits clip (speed/jumping's +2
  for young players, shooting/FT's −3 in the early 30s) the realized change differs from the table by up to ~0.3-0.8, as it always did;
  the comments say so.
- **Item 3.** `preparePreseasonDevelopment(players, season)` builds mentoring, work ethic/aging curve, Career Aging, staff plans and the
  head coach's philosophy exactly as the phase does; the pop model calls it, writes synthetic minutes (by rank of ovr on the team, less
  for games injured) so wear and the minutes term act, and takes Career Aging's injury loss when it's on. Reinvention and past-39
  deltas are now centered over the players 27+; last season's Career Aging injury losses minus this preseason's recoveries are given
  back evenly to everyone developing (zero-sum in rating points, tested). A long non-major injury now takes ratings with chance
  games/82 (seeded); major injuries always do.
- **Item 1.** Re-measured after the development changes, the picture flipped: an uncalibrated new league now starts with its best players
  *below* the long run (seeds 1-2, top 5 at season 0: 77.5 76 75.5 74.5 71.5; seasons 15-29: 84.6 80.1 77.3 75.4 74.6). The quantile map
  therefore moves the top 30 to the measured steady state both ways, raising by at most 4 ovr (no invented superstars).

### Measured before → after

Progression audit, ovr change by age (3 seeds pooled):

| age | 21 | 22 | 23 | 24 | 25 | 26 | 27 | 28 | 29 | 30 | 31 | 32 | 33 | 34 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| before | +4.41 | +2.35 | +1.59 | +0.37 | +0.37 | −0.10 | −0.20 | −0.59 | −1.02 | −1.65 | −2.02 | −3.07 | −3.42 | −3.64 |
| after | +4.37 | +2.42 | +0.95 | +0.60 | +0.11 | +0.32 | +0.16 | −0.09 | −1.22 | −1.90 | −2.13 | −3.20 | −3.32 | −3.51 |

Per-rating change at 26 / 27 / 28 (target +0.4 for shooting and handling): fg +0.13/+0.18/+0.12 → +0.43/+0.50/+0.42; tp
+0.10/+0.14/+0.12 → +0.43/+0.41/+0.40; drb +0.19/+0.14/+0.15 → +0.47/+0.53/+0.47; pss +0.20/+0.18/+0.16 → +0.43/+0.44/+0.40. Endurance
at 23/24/25: +5.00/−0.03/+0.02 → +2.29/+0.96/+0.06; oiq +2.56/+0.09/+0.09 → +1.28/+0.62/+0.21.

Aging curve (no attrition), mean ovr 23-30: before 41.0 41.5 42.3 42.3 42.3 41.7 40.9 39.5 (peak 25) → after 40.4 40.9 41.6 41.7 41.8
41.5 40.5 38.9 (**peak 27**); 33/35: 32.3/26.9 → 30.9/25.6. Peak age of players followed from ≤21 to ≥31: mean 26.3 / median 26 / 24% at
≤24 → 26.5 / **27** / 20%.

Draft outcomes (classes 1-10, 3 seeds; ever top-150 / ever top-24 / <3 roster seasons): 1-5 69% / 25% / 7% → 71% / 26% / 7%; 6-14
57% / 16% / 14% → 57% / 11% / 14%; 15-30 42% / 6% / 25% → 37% / 5% / 29%; 2nd round 12% / 1% / 62% → 12% / 0% / 64%. Item 9 (one seed
said 10% for 6-14) is 16% on three seeds before and 11% after: still below the NBA's ~20%, but within what three seeds and a top-24
"star" cut can resolve; widening the upside would also raise the top tail item 1 calibrates against, so it was left alone.

Pot: P(best ovr from that age to 29 ≥ pot at that age), ages 20/21/22/23/24: 26/26/26/28/26% → 31/29/30/30/27% (target ~25%, so the 75th
percentile stays; the audit's −7.8 "pot error" is a skewed-distribution artifact: the median outcome sits well below P75). Best ovr by 27
minus pot at 20: −6.6 → −5.1. Pot of the same ratings is now identical between calls (was ±2). Cost: league creation (newDefaults,
3 runs) 7.34 s → 10.60 s (30 sims instead of 20, plus the calibration); accepted for now, `NUM_SIMULATIONS` is the knob.

New league's top and league mean over 15 seasons (season 0 → 14, per seed): before top-1 88→76, 84→80, 85→79; top-10 73.1→70.2,
75.1→74.5, 77.5→72.5; mean 51.4→49.2, 51.3→50.1, 52.0→50.0. After: top-1 82→78, 81→77, 82→84; top-10 74.4→75.0, 74.4→72.8, 74.5→75.6
(no fade); mean 51.9→50.3, 51.4→50.0, 51.9→50.2 (the ~1.5 mean drop is the whole league, not the stars: new leagues start ~1.5 above the
long-run mean, as before, docs/rating-inflation.md).

30-season inflation check (seasons 25-29, 3 seeds; mean ovr / top-10 / players 75+):

| config | old dev, old model | old dev, full model | new dev, full model |
|---|---|---|---|
| newDefaults | 50.34 / 75.6 / 6.0 | 50.79 / 76.2 / 5.3 | 49.72 / 72.9 / 3.1 |
| allOn | 51.52 / 75.9 / 6.5 | 51.17 / 76.4 / 6.6 | 50.89 / 78.2 / 9.9 |

Mean ovr within ±1.1 of the fair baseline in both configs; top-10 −3.3 (newDefaults) and +1.8 (allOn), opposite signs, so mostly seed
noise (top-10 seed SD here is ~1.5-2), but the band is wider than before: worth more seeds before further tuning. No drift from
season 10-14 to 25-29 beyond noise in any column. Invariants: 0 ratings out of [0, 100] or non-finite in ~27,000 player-seasons.

Tests: `develop.test.ts` (new), `archetype.test.ts` (wiring check follows the helper), `expandedRatingsOff.fixture.json`
re-recorded (pot sims no longer consume the game RNG, so generated leagues differ). Two GameSim tests that look for a specific event in a
fixed-seed generated game (`endgame.test.ts` substitutions, `technicalFouls.test.ts` ejection) no longer find it, because generated
teams changed; they are outside this work's area and need new seeds.

## How to reproduce

```
# aging curves (~10 s)
RA_AGING=1 RA_REALISTIC=1 RA_V2=1 RA_EXP=1 RA_N=1500 node_modules/.bin/vitest run --project basketball src/test/ovrFit/aging.script.test.ts
# league trajectories (~20 s for 15 seasons) -> JSON with every player's ratings per season
RUN_PROG_AUDIT=1 PA_SEASONS=15 PA_CONFIG=newDefaults PA_SEED=1 PA_OUT=/tmp/pa.json \
  node_modules/.bin/vitest run --project basketball src/test/ratingInflation/progressionAudit.script.test.ts
```

Add `PA_NO_CALIBRATE=1` to see a new league's top tail as generated (item 1). Timing of league creation:
`RUN_DEV_TIMING=1 DT_REPS=3 DT_OUT=/tmp/t.txt vitest run --project basketball src/test/ratingInflation/devTiming.script.test.ts`.

The analysis (per-age Δovr, peaks, draft outcomes, pot error, career lengths) was a short Python script over that JSON; the numbers
above are from one seed — re-run with 3 seeds before tuning anything.
