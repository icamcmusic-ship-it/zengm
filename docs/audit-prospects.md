# Prospect generation audit (2026-12)

User report: "rookies also have skills that are 75+ way too often. Run an audit to determine the best way to go about prospect
generation." This audit measures how often draft prospects and rookies reach 60/70/75/80/85 in every base, expanded and sub-rating,
where those highs come from in the generator, and what the fix should be. The recommended change was then applied
([Applied](#applied-2026-12)).

## How it was measured

Two harnesses, both new league defaults (`nativeFeatureNewLeagueDefaults`: ovr v2, expanded ratings, sub-ratings, archetypes, prospect
variety, class shapes, ...), seeded random numbers, real generation code:

1. **League trajectories** (`src/test/prospectAudit/prospectAudit.script.test.ts`, on the rating-inflation population model
   `src/test/ratingInflation/popModel.ts`: league creation, every season's new class, preseason development, retirement; no games).
   3 seeds x 15 seasons. At each regular season it records that year's draft class (final pre-draft ratings, ranked by value as the
   pop model drafts them; "slot" below = that rank), every league player, and fuzz-0 archetype labels for the top 60 prospects and
   all rookies. 2,700 top-60 prospects, 3,944 rookie-seasons (after their first preseason), 6,600 player-seasons at 25-30.
   Classes made at league creation (season index 0-2) and classes made after simmed seasons (3-14) are reported separately.
   Analysis: `src/test/prospectAudit/analyze.py`.
2. **Paired classes** (`src/test/prospectAudit/prospectClasses.script.test.ts`): 30 classes (2,700 prospects), each from a fresh league
   with its own seed, generated twice (the knee off, then on). Analysis: `src/test/prospectAudit/pairedClasses.py`.

"Skills" below are the ten non-physical base ratings (ins, dnk, ft, fg, tp, oiq, diq, drb, pss, reb); "athletic" are hgt, stre, spd,
jmp, endu (and wng). "Skill sub-ratings" are the 21 sub-ratings whose base is a skill (not the speed and leaping subs).

```
RUN_PROSPECT_AUDIT=1 PRA_SEASONS=15 PRA_SEED=1 PRA_OUT=/tmp/s1.json node_modules/.bin/vitest run --project basketball \
  src/test/prospectAudit/prospectAudit.script.test.ts            # add PRA_NO_KNEE=1 for the before, PRA_NO_STEER=1 for no label steering
python3 src/test/prospectAudit/analyze.py /tmp/s1.json /tmp/s2.json /tmp/s3.json
RUN_PROSPECT_CLASSES=1 PRC_CLASSES=30 PRC_OUT=/tmp/c.json node_modules/.bin/vitest run --project basketball \
  src/test/prospectAudit/prospectClasses.script.test.ts
python3 src/test/prospectAudit/pairedClasses.py /tmp/c.json
```

## Findings (before)

### 1. Base skill ratings: 75+ is rare, and it is almost all passing and handle

Share at 75+ (league trajectories, 3 seeds; P = prospects by slot):

| rating                        | P 1-3 | P 4-10 | P 1-60 | rookies | 25-30   | 31+     |
| ----------------------------- | ----- | ------ | ------ | ------- | ------- | ------- |
| spd                           | 17.8  | 14.0   | 6.6    | 5.2     | 9.6     | 1.4     |
| jmp                           | 17.8  | 10.8   | 5.6    | 4.3     | 7.6     | 1.1     |
| wng                           | 10.4  | 7.0    | 5.4    | 5.1     | 6.0     | 5.9     |
| hgt                           | 0.7   | 1.6    | 1.1    | 0.9     | 1.4     | 1.0     |
| pss                           | 5.9   | 4.1    | 1.8    | 2.0     | 7.7     | 11.3    |
| drb                           | 2.2   | 2.9    | 1.2    | 1.1     | 8.1     | 12.0    |
| tp                            | 2.2   | 1.9    | 0.8    | 0.8     | 8.1     | 12.4    |
| fg                            | 2.2   | 1.0    | 0.6    | 0.6     | 6.8     | 9.0     |
| ft                            | 0     | 0      | 0      | 0.2     | 6.7     | 10.4    |
| reb                           | 0.7   | 0.3    | 0.5    | 0.7     | 4.3     | 6.5     |
| oiq / diq / ins / dnk         | 0     | <=0.3  | 0      | <=0.1   | 1.8-2.5 | 1.3-4.0 |
| dsh / csh / bsc / oreb / dreb | <=2.2 | <=1    | <=0.7  | <=0.9   | 4.6-9.0 | 4.4-14  |

- Skills at 75+ per player: top-3 picks 0.13, picks 4-10 0.10, top 60 0.05, rookies 0.06, 22-24 0.24, 25-30 0.50, 31+ 0.73.
  Share with **any** skill at 75+: top-3 12%, 4-10 9%, top 60 4.4%, rookies 5.0%, 25-30 29%. Nobody in the top 60 had two.
- Of all 75+ ratings a top-60 prospect has, 68% are athletic tools (spd 25%, jmp 22%, wng 21%), then pss 7%, drb 5%, hgt 4%, tp 3%.
  For 25-30 veterans the hits are spread over every skill.
- Mean best skill: top-3 62, top 60 56, rookies 55, veterans 69. Mean skill ratings of prospects sit 10-20 below veterans (oiq/diq
  27 vs 50).
- The 75+ skills that do happen are **a point guard's passing and handle**: the point type's factors (pss/drb 1.5x) times the soft group
  cap (up to 1.45x) on a raw 37 give 80+. In the paired classes, of the base skills at 75+ in the top 60: pss 49, drb 31, reb 13,
  fg 9, ft 7, tp 7.
- Classes made at league creation and after 3-14 simmed seasons look the same (top 60 with a skill 75+: 4.8% vs 4.4%), and
  prospects' skill highs don't drift over 15 seasons (no inflation from the class side).

Against real NBA rookies: elite athletic tools and size are normal at the top of a draft (several top-10 picks a year are elite
athletes); an elite polished skill is not (a few top picks a year have one standout: a shooter, a passer), and the IQ ratings never
are. By base ratings the game is already close to that: athletic highs dominate, IQ never reaches 75, and about 1 in 8 top-3 picks
has one skill at 75+. The visible excess is in the sub-ratings (2), and to a lesser degree the point-guard passing/handle tail.

### 2. Sub-ratings triple it

A prospect's sub-rating shape (`generateSubShape`) is drawn with a veteran's spread: the largest offset of a sub from its base averages
+13.3 for top-60 prospects and rookies, +14.4 at 25-30. On a passing base of 64, a Vision of 77 is ordinary. So:

| group       | any skill sub 75+ | skill subs 75+ / player | any base skill 75+ |
| ----------- | ----------------- | ----------------------- | ------------------ |
| picks 1-3   | 27.4%             | 0.50                    | 11.9%              |
| picks 4-10  | 20.0%             | 0.33                    | 8.9%               |
| picks 11-30 | 13.7%             | 0.20                    | 3.7%               |
| top 60      | 13.1%             | 0.20                    | 4.4%               |
| rookies     | 12.9%             | 0.20                    | 5.0%               |
| 22-24       | 34.5%             | 0.74                    | 16.7%              |
| 25-30       | 52.2%             | 1.39                    | 29.4%              |

Most common 75+ skill subs of prospects: Vision, Shot Creation, Handle, Pass Accuracy, Off-Dribble 3, Range, Pull-Up. The athletic subs
are higher still (top-3 picks: Max Vertical 27%, Lateral Quickness 22%, Straight-Line Speed 19% at 75+), which is fine. The UI shows
sub-ratings next to the bases, so "a rookie with a 75+ skill" is mostly a sub-rating, about 3x as often as his bases would say. The
shooting and rebounding subs are anchored to the expanded ratings (csh/dsh, oreb/dreb), so they follow those splits too.

### 3. What does not inflate prospect skills

- **Pre-draft development** (`developOneSeason` for players who stay in school, `applyPreDraftTrajectory`): it is what makes older
  prospects better, but it raises every rating; ages 19-22 skills stay in the 30s-50s on average. Not a source of 75+ skills.
- **Archetype label steering** (`steerArchetypeLabels`): bounded ovr-neutral 4-6 point nudges toward a second skill. A run with it off
  (seed 1, 4 seasons) gave the same 75+ rates within noise (top 60 with a skill 75+: 5.1% steered vs 6% unsteered, n=240).
- **Talent cycles / class talent draw** (`talentCycle` +-1.8, `classTalentShift` +-3.5 raw ovr on the top 15-30): spread over every
  rating, a point or two at most; no measurable effect on 75+ counts.
- **Special prospects** (`player.bonus`, about one per class, +0-10 to each rating): can make one 75+ skill on an already-high rating;
  rare by construction.
- **Generation presets**: tilts are a few points with ovr put back; balanced (default) measured here. Not separately measured; a
  "shooting" or "guard" era will have somewhat more shooting/handle highs by design.
- **Scouting fuzz** shifts every shown rating of a prospect by one draw (sd 1-3 by scouting level, bounded at 1-8); it can show a 72 as 75,
  so in the user's view the counts above are a little higher for prospects than their true ratings.

### 4. Labels, badges, the league

- **Archetype labels**: elite words (Sniper, Lockdown, Engine, ...) need ovr 58+ (`ELITE_OVR`, honest.ts), which prospects rarely have:
  elite-word labels on 2.2% of top-3 picks, 1.6% of 4-10, 0.7% of rookies. Common prospect labels: Shooter, Floor Spacer, Rebounder,
  Mid-Range Shooter, Ball Handler, Post Scorer. Labels do not oversell prospects much.
- **2K badges** are league-relative (cutoffs at the 85/93/97.5/99.3/99.9th percentile of rotation players, capped by ovr points), so a
  rookie only gets one if he is in a rotation and his badge score is high against veterans; not measured directly here. Their inputs
  (sub-ratings) were the inflated part.
- **League over time**: veterans' skills at 75+ per player (25-30) are flat over 15 seasons (0.38-0.54 per season, no trend); rookies'
  skill highs don't feed league inflation in any visible way (ratings inflation is a development matter, docs/rating-inflation.md).

## Options (ranked)

| #   | Option                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Effect                                                                                                    | Risks                                                                                                                                                                              |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Prospect skill knee, ovr-neutral** (chosen): a draft prospect's skill ratings softly compressed above a knee (62, slope 0.5), his single best skill above a higher knee (68) as his standout; the expanded csh/dsh and oreb/dreb splits narrowed the same way; ovr (before rounding) put back by shifting his other ratings; athletic tools and height untouched. Plus the same knee on his **skill sub-ratings** (64 / standout 72, slope 0.4) when his shape is drawn | Cuts base 75+ skills ~4x and skill subs 75+ by ~1/3, top picks keep one standout; ovr/pot/value unchanged | Small: a few points move from a skill to his other ratings (mostly athletic) for ~25% of prospects; development from there is unchanged                                            |
| 2   | Age-scaled sub-rating spread (narrow shapes for young players, widening with experience)                                                                                                                                                                                                                                                                                                                                                                                  | Fixes the main amplifier at its root                                                                      | Shapes are stored and persist (mean reversion only), so veterans' spread would shrink unless the growth model is re-fitted; archetype/badge calibration was done on today's spread |
| 3   | Hard cap by age on skills (e.g. 72 at 19-22)                                                                                                                                                                                                                                                                                                                                                                                                                              | Simple, exact target                                                                                      | Kills the rare true standout, ovr not preserved (draft value drops at the top), discontinuity in sim                                                                               |
| 4   | Standout budget per prospect by tier (top-5 may have 1 skill 75+, others 0)                                                                                                                                                                                                                                                                                                                                                                                               | Precise control                                                                                           | Ties generation to a draft rank that isn't known yet (value is computed from the ratings); complex                                                                                 |
| 5   | Lower the generator's type factors / soft cap (pss/drb 1.5x, softMax 1.45)                                                                                                                                                                                                                                                                                                                                                                                                | Removes the passing/handle tail at the source                                                             | Changes the whole distribution (means, positions, ovr), needs the position and ovr calibration re-done                                                                             |

Option 1 is the best trade: it targets exactly the high tail of skills (not means, not athletes), keeps every prospect's ovr (so pot,
draft value and the class's talent are where they were), is deterministic (no random numbers), and only touches newly generated
prospects. Option 2 is the right long-term direction for the sub-ratings if they are re-fitted; option 1's sub knee is the local
version of it.

Targets set before applying (top 60 / picks 1-3 / rookies): any base skill 75+ <= 2% / <= 6% / <= 3.5%; any skill sub 75+ <= 10% /
<= 30% / <= 11%; top-60 mean ovr, pot and value within 0.2; athletic 75+ unchanged; elite-word labels on prospects not higher; veterans
unchanged within seed noise.

## Applied (2026-12)

Status (grep-verified in this commit):

- **Done**: `PROSPECT_SKILL_KNEE` and `kneeProspectSkills` in `src/worker/core/player/prospectVariety.ts` (knee 62, standout 68,
  slope 0.5; csh/dsh and oreb/dreb splits narrowed; `shiftToRawOvr` puts his ovr back). Called at the end of
  `genPlayersWithoutSaving.ts` for every generated prospect (`genVar`), after the class steps (bonus, talent draw, steering, scrub
  nerf) and before `assignClassSubs`; and in `classShape.ts` `applyPendingShape` again for each prospect a class shape reshapes.
  `prospectSkillKneeOptions.enabled` turns it off (measurement only).
- **Done**: `PROSPECT_SUB_KNEE` and `applyProspectSubKnee` in `src/common/subRatingsGen.ts` (knee 64, standout 72, slope 0.4; skill subs
  only, speed and leaping subs untouched; refit to the bases with the knee'd subs moving least), applied in `subRatings.ts`
  `generateFor` for undrafted players. `prospectSubKneeOptions.enabled` turns it off.
- **Existing leagues**: nothing is rewritten. The knees run only where a new class is generated (or a pending class shape is applied,
  or an undrafted prospect's pending shape is drawn); prospects already in a league file keep their ratings.
- **Not done**: option 2 (age-scaled sub spread), badges not re-measured directly, generation presets and Re-randomize Ratings (the
  regenerator builds its own ratings; its classes are not knee'd) not separately measured.

### Measured before -> after

Paired classes (30 classes, 2,700 prospects):

| tier        | any base skill 75+ | any skill sub 75+ | skills 70+ / player | athletic 75+ / player | ovr            | pot            | value          |
| ----------- | ------------------ | ----------------- | ------------------- | --------------------- | -------------- | -------------- | -------------- |
| picks 1-3   | 21.1% -> 5.6%      | 36.7% -> 26.7%    | 0.39 -> 0.29        | 0.46 -> 0.40          | 45.07 -> 45.64 | 70.36 -> 70.29 | 62.58 -> 62.69 |
| picks 4-10  | 12.9% -> 0.5%      | 28.1% -> 19.0%    | 0.31 -> 0.18        | 0.26 -> 0.24          | 40.05 -> 39.70 | 64.92 -> 65.03 | 57.23 -> 57.19 |
| picks 11-30 | 5.2% -> 1.3%       | 16.3% -> 11.0%    | 0.14 -> 0.09        | 0.13 -> 0.15          | 35.33 -> 35.32 | 59.24 -> 59.25 | 51.64 -> 51.67 |
| top 60      | 5.7% -> 1.1%       | 15.4% -> 10.6%    | 0.14 -> 0.10        | 0.142 -> 0.142        | 33.75 -> 33.76 | 56.63 -> 56.65 | 49.35 -> 49.37 |

- Base skills at 75+ in the top 60: pss 49 -> 13, drb 31 -> 3, reb 13 -> 1, fg 9 -> 1, ft 7 -> 2, tp 7 -> 0.
- Prospects changed: 25%. Per prospect ovr is kept before rounding (mean change -0.003; a rounding step on 10%), pot mean +0.01
  (|change| 0.85, from the reshaped ratings in the pot estimate), value +0.01. Per-tier means move by the reshuffle of who ranks where
  (top 14 by value: 87% the same players; top 60: 98%).
- Mean change of a changed prospect's ratings: pss -1.1, drb -0.7, oreb -0.6, reb -0.4, dsh -0.4; stre +0.5, spd +0.4, jmp +0.3.
- Elite-word labels on the top 60: 0.6% -> 0.1%.

League trajectories (3 seeds x 15 seasons, `PRA_NO_KNEE` before):

| group      | any base skill 75+ | any skill sub 75+ | subs 75+ (all) / player | ovr          | pot          | elite-word labels |
| ---------- | ------------------ | ----------------- | ----------------------- | ------------ | ------------ | ----------------- |
| picks 1-3  | 11.9% -> 4.4%      | 27.4% -> 28.9%    | 1.30 -> 1.32            | 41.3 -> 42.0 | 68.7 -> 69.1 | 2.2% -> 0%        |
| picks 4-10 | 8.9% -> 1.9%       | 20.0% -> 11.4%    | 0.90 -> 0.65            | 37.0 -> 37.4 | 63.5 -> 63.7 | 1.6% -> 0%        |
| top 60     | 4.4% -> 1.7%       | 13.1% -> 9.9%     | 0.50 -> 0.43            | 32.5 -> 32.5 | 55.8 -> 56.0 |                   |
| rookies    | 5.0% -> 3.3%       | 12.9% -> 11.2%    | 0.44 -> 0.41            | 33.3 -> 33.5 | 48.9 -> 48.8 | 0.7% -> 0.4%      |
| 25-30      | 29.4% -> 28.9%     | 52.2% -> 52.0%    | 1.80 -> 1.82            | 55.0 -> 55.5 | 57.4 -> 58.0 |                   |

- Targets: top 60 base 1.7% (<= 2%, met), picks 1-3 base 4.4% (<= 6%, met), rookies base 3.3% (<= 3.5%, met); skill subs top 60 9.9%
  (<= 10%, met), rookies 11.2% (<= 11%, at the line), picks 1-3 28.9% (<= 30%, met: a top-3 pick's one standout sub is meant to stay);
  athletic unchanged; elite words lower.
- The league runs are not paired after the first seasons (a changed class changes who is drafted where and the random numbers that
  follow), so their differences carry seed noise: 25-30 ovr in seasons 10-14 per seed 53.8/55.8/54.3 -> 55.0/55.8/54.7 (+0.5 on
  average, 0.0 to +1.2). The knee keeps every prospect's ovr and development is level-independent, so no drift is expected; veterans'
  skills at 75+ per player went 0.53 -> 0.48. Re-check with more seeds (or `longRun.script.test.ts`) before reading anything into it.
- Rookies keep more 75+ than prospects because the first preseason's development (+4 ovr a year at 21) moves the knee'd ratings
  up like any other: by design the knee shapes who comes in, not how fast he grows.

### Tests

`npx tsc --build`: clean except the pre-existing `src/worker/api/leagueFileUpload.ts` errors (a build artifact,
`build/files/league-schema.json`, missing from the worktree). From a fresh `git worktree` with node_modules linked: draft, player,
collegeStats, archetypes, tieredBadges, league, prospectVariety and subRatings tests: 838 passed, 3 failed, all pre-existing:
`archetypes.test.ts` (prospects spread across builds) and `v2/reference.test.ts` fail on the parent commit too, and
`archetypeFeedback.test.ts` ("a pick becomes his label at once") fails on the parent commit as well when run after `archetype.test.ts`
in the same worker (`--maxWorkers=1 src/worker/core/player/archetype`): an order-dependent test (shared worker, native random), passes
alone. A first version that applied the knee in `processNewDraftClasses` broke `classShape.test.ts`, `newDraftClasses.test.ts` and
`linkedCollege.test.ts` (it reached prospects of existing classes); moving it into generation fixed all three.

### Validation plan (for later changes)

Re-run both harnesses (3+ seeds, 30+ classes) and check: top-60 any base skill 75+ <= 2%, picks 1-3 <= 6%; top-60 any skill sub 75+
<= 10%; rookies <= 3.5% / <= 11%; per-prospect ovr unchanged before rounding and top-60 mean pot/value within 0.2; athletic 75+
unchanged; elite-word labels on top-3 picks <= 2%; veterans 25-30 skills 75+ per player and ovr within seed noise over 15 seasons. If
the sub-ratings are re-fitted (option 2), re-measure the 22-24 and 25-30 rows too: those are the calibration of archetypes and badges.
