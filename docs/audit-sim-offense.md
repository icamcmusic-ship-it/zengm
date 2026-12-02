# Game simulation audit: offense, engine robustness, shot diet and shot mix

Scope: the basketball game sim's offense side and engine robustness, each player's shot diet (zones, assisted rate, self-created share,
catch-and-shoot vs pull-up) and the team/league shot mix, measured after the sim audit and ratings audit 2 were applied
(`docs/sim-audit.md` "Applied", `docs/ratings-audit-2.md`). Defense/stat tracking and progression are audited separately. **Audit only: no
game code was changed.** Two measurement scripts were added (below).

**NBA reference values are approximate, from memory** (2022-25 Basketball-Reference shooting splits, NBA.com tracking for catch-and-shoot
/ pull-up and assisted shares, Cleaning the Glass style zones). No web source could be checked. Treat them as ranges, not targets to the
decimal. **The recommendations have since been applied: see Applied (2026-11-30).** League-level team numbers are already in `docs/sim-audit.md` (Measured vs NBA, after); this audit does not repeat them.

## How it was measured

- `src/worker/core/GameSim.basketball/shotDietAudit.script.test.ts` (new): a new random league with the new-league defaults (every core sim
  feature, League Eras on, spectator), seed 2, 4 seasons with playoffs and offseasons (4,924 regular-season games incl. All-Star). Per
  regular season: invariants over every stored game (player sums = team totals for 14 stats, points identity, quarter sums, team minutes,
  no negatives, made ≤ attempted, zone counts = FGA, fouls ≤ limit), per-player diets for players with 300+ FGA (~270 a season, pre-draft
  rows excluded) by position and archetype, data-source consistency, and the learned zone tendencies (`zt`).
  `SDA=1 SDA_SEED=2 SDA_SEASONS=4 SDA_OUT=/tmp/sda.jsonl npx vitest run --project basketball --maxWorkers=1 <file>`
- `src/worker/core/GameSim.basketball/simEdgeAudit.script.test.ts` (new): 17 edge cases × 8 seeded single games (generated teams, play-by-play
  on) plus a determinism check (same seed twice) per case. `SIM_EDGE=1 SIM_EDGE_OUT=/tmp/edge.jsonl npx vitest run ...`
- Note: vitest swallows `console.log` in this repo config; both scripts write their JSON lines to the `*_OUT` file.

## Top 10

| #   | Finding                                                                                                                                                                                                                                                 | Severity | Proposal (short)                                                                                                                                                                                    | Effort | Risk   |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------ |
| 1   | **Three-point rate ceiling ~0.6**: no player above ~0.68 3PA/FGA; p95 0.59 (NBA has ~30-40 rotation players at 0.60+, specialists 0.75-0.85). The draw's knee (`threeKnee` 0.4, `threeExcess` 0.12) squashes every high draw (S1)                       | High     | Apply the knee to his share of team shots (volume), not to his three-point rate; or raise `threeExcess` to ~0.3 for catch-and-shoot draws only, re-fit `threeScale`                                 | M      | Medium |
| 2   | **Assisted shares compressed by role**: lead guards (PG) 58-59% of makes assisted (NBA ~30-45%), centers 70-72% (NBA rim-runners ~80-90%); C/FC "self-created" 34-43% of shots (S2)                                                                     | High     | Make `maybeSelfCreate` and `astSelf` depend on the shooter's creation rank in the five (and the post-up), not only on his creation composite; re-center                                             | M      | Medium |
| 3   | **Mid-range floor and long twos for bigs**: p5 of mid share is 0.14-0.15 for everyone; bigs' mid-range is ~65% long twos because the short/floater split favours small players (`SZ.shortSmall`) (S3)                                                   | Medium   | Bigs' non-rim twos go short (hooks, push shots): add a size term with the opposite sign for the short share or route big mids to post/short; lower `baseFloor` for mid when select composite is low | S-M    | Low    |
| 4   | **Corner-three share compressed**: p5-p95 of corner share of 3PA 0.17-0.37 (NBA ~0.05 to 0.60); PG 0.21, SG 0.31, C 0.29 (S4)                                                                                                                           | Medium   | Corner share by role in the five (lowest-usage spot-up players) and assisted-ness, wider `cornerMax`; keep the league 24-26% by re-centering `cornerRef`                                            | S      | Low    |
| 5   | **Shot diet counts ≠ FGA**: the diet's "Shots" are 1.05-1.10 × FGA for every player (fouled misses counted, `ssRecordShot` runs before the outcome, index.ts:7416-7426); UI says "every shot counted once" (U1)                                         | Medium   | Record the source on the FGA paths (or keep a separate "fouled" bucket) so the diet sums to FGA; or relabel "shot attempts incl. fouled"                                                            | S      | Low    |
| 6   | **"Self-created" ≠ unassisted** on the player page: PG self-created 70% of shots but 41% of makes unassisted; bigs 34-43% self-created vs 28-30% unassisted; hot/late/hunt shots are never "self-created" (U2)                                          | Medium   | Split the diet into creation (self / assisted / putback) × trigger (normal / late / hot / hunt / kick-out), or show the assisted rate next to it                                                    | S-M    | Low    |
| 7   | **Zone tendencies learn position, not skill**: `rel` compares his FG% with the league's in each zone, so bigs ratchet the rim up and guards down; rim `zt` at the cap 0 → 1 → 5 → 15 players over 3 learning steps, mean drifts 1.00 → 0.986-0.989 (S5) | Medium   | Compare with his expected FG% in the zone (xFG from Shot Zones, or the position mean), and center on points per shot; clamp before normalizing                                                      | S      | Low    |
| 8   | **Dunks low for bigs**: dunks 10-11% of FGA for C/FC, 3% for guards (NBA rim-running centers ~25-40%, league ~6-8%, low confidence) (S6)                                                                                                                | Low-Med  | Raise `dunkSlope` / lob share for assisted rim finishes by big movers; re-center `rimRef`                                                                                                           | S      | Low    |
| 9   | **Invariant tests miss player sums and custom rules**: `simBounds.test.ts` checks minutes, points identity, +/-, NaN, but not player sums = team totals, quarter sums, zone counts, `threePointers: false`, Elam, foul limit 1-2, short rosters (R1)    | Low      | Fold `simEdgeAudit`'s checks and cases into `simBounds.test.ts` (fast: 2-10 ms a game)                                                                                                              | S      | None   |
| 10  | **Edge-rule semantics**: threes off still records `tp`/`tpa` (2·FG + 3P + FT ≠ PTS, eFG%/TS% built on `tp` are wrong there); Elam games log 251-298 team minutes (untimed end); a 7-foul player in a depleted game (R2-R4)                              | Low      | Threes off: record as long twos (`fgaMidRange`), not `tpa`; document Elam minutes; check the foul-out fallback                                                                                      | S      | Low    |

What is healthy (no action): every invariant held in 4 seasons × 1,231 stored games (player sums = team totals for 14 stats, points
identity, quarter sums, team minutes 240 / 265 / ..., no negatives, made ≤ attempted, zone counts = FGA, assisted + unassisted makes = FG,
catch-and-shoot + pull-up = 3PA, for every player); every edge case ran with no violations except the ones in #10; every case was
deterministic; zone tendencies are bounded and do not collapse; stretch bigs and rim-runners exist at NBA-like extremes (below).

## Measured shot diets (seed 2, seasons 2025-2028, players with 300+ FGA)

Per position, mean over players (season 2026; the other three seasons are within ±0.03 on every column):

| pos | n   | 3PA/FGA | rim/FGA | mid/FGA | corner of 3PA | dunk/FGA | assisted of FGM | assisted 3PM | assisted rim | C&S of 3PA | self-created of shots | diet / FGA |
| --- | --- | ------- | ------- | ------- | ------------- | -------- | --------------- | ------------ | ------------ | ---------- | --------------------- | ---------- |
| PG  | 40  | .49     | .23     | .26     | .21           | .03      | .59             | .59          | .65          | .58        | .70                   | 1.10       |
| SG  | 31  | .49     | .23     | .26     | .31           | .04      | .77             | .81          | .77          | .78        | .36                   | 1.05       |
| GF  | 47  | .39     | .29     | .28     | .27           | .06      | .71             | .75          | .70          | .72        | .48                   | 1.07       |
| FC  | 36  | .19     | .49     | .27     | .28           | .11      | .68             | .77          | .66          | .70        | .43                   | 1.10       |
| C   | 23  | .22     | .47     | .25     | .30           | .09      | .70             | .81          | .68          | .75        | .35                   | 1.09       |

Distributions over all players (p5 / p50 / p95, 2026): 3PA/FGA .06 / .42 / .60; rim .17 / .28 / .59; mid .14 / .25 / .44; post .015 /
.03 / .07; corner of 3PA .17 / .27 / .37; assisted of FGM .54 / .69 / .83; C&S of 3PA .52 / .72 / .86; self-created .24 / .47 / .74.

Archetype extremes (good):

- Stretch bigs: the top five 3PA rates among players with hgt ≥ 62 were .55 (`rim-rocking-stretch`, tp 63), .49, .49 (`stretch-five`),
  .48, .46; a `kShooter` center .56 with 91% catch-and-shoot. NBA stretch bigs ~.45-.70. **OK, slightly low at the top** (item 1).
- Rim-runners: the top five rim shares among bigs .66-.72 (`sSwissArmy`, `sOldSchoolPost`, `sGlueBig`, `eInterceptor`), 3PA ≤ .08.
  NBA ~.70-.85 of FGA within ~5 ft. **OK, a little low**, and their remaining 17-21% is mostly long twos (item 3).
- High-usage guards: the 8 heaviest-volume players are 42-63% catch-and-shoot on threes (pull-up 37-58%), 3PA rate up to .68, 74-88%
  self-created. NBA heliocentric guards ~55-75% of 3PA pull-up. **OK, slightly few pull-ups at the very top.**
- Floor-spacer guards/wings (`sFloorSpacer`): 3PA .53-.57, assisted 3PM 75-86%, C&S 73-81%. NBA movement shooters 3PA .60-.85, assisted
  3PM 90%+. **Low at the top** (items 1, 2).

## S. Shot diet and shot mix

### S1. Three-point rate ceiling (High)

Evidence: 3PA/FGA p95 .58-.60 in all four seasons, maximum ~.68 (two heliocentric guards); no movement shooter above .57.
`SIM_FIX_SHOT_CHOICE.threeKnee` 0.4, `threeExcess` 0.12, `threeScale` 1.21 (`simSettings.ts:113-115`, applied in `threeDrawKnee`,
`index.ts:292-313`): a draw of 1.0 becomes 1.21 × (0.4 + 0.12 × 0.6) = .57, a draw of 2.0 only .72, and the zone tendency `zt[0]` and
the shot profile "Hunt threes" sit inside the knee so they barely move a high-volume shooter. The knee was added because the best shooters
took ~20 threes a game; that was a **volume** problem (share of team shots), which the Shot Share Model now caps.
Proposal: knee on volume, not mix: raise `threeExcess` to ~0.3 (and re-fit `threeScale` so the league 3PA rate stays 39-41%), or apply
the knee only to self-created draws so catch-and-shoot specialists can reach .70-.80. Check that no player passes ~13 3PA a game.
Effort M (one constant pass plus a `simAudit` run), risk medium (3P% of the extra attempts, league 3PA rate).

### S2. Assisted and self-created shares compressed by role (High)

Evidence: assisted share of makes PG .58-.59 (NBA lead guards ~.30-.45; Brunson/Young/Doncic types ~.20-.35), C .70-.72 (NBA
rim-runners ~.80-.90), whole league p5 .53 (NBA has dozens of creators under .45). Centers' and FCs' shots are 34-43% "self-created"
(shooter = creator). Code: `maybeSelfCreate` (`index.ts:8207-8224`) gives any shooter a self-creation chance from his own creation
composite only, and `drawAssist` (`index.ts:8240-8276`) assists a self-created two at probAst × typeFactor × `CREATION.astSelf` 0.35 ×
`PLAY_TYPES.astSelfTwo` 1.55 (≈ 0.25-0.35), a non-self-created shot at × 1.12, independent of who he is. The creator draw is per
possession by creation^power, so a big is the creator of a meaningful share of possessions he finishes.
Proposal: scale the self-creation chance by the shooter's creation rank among the five (1st ×1.3, 4th-5th ×0.4) and by the play type (a
roll/cut finish is never self-created); lower `astSelf` for the top creator and raise `astOther` for bigs' rim finishes; re-center league
assists (AST/FGM is already a little high, 65.9% vs 61-64%). Measure with this script: target PG assisted ≤ .45, C ≥ .78.
Effort M, risk medium (league AST, play-type mix).

### S3. Mid-range floor and long twos for bigs (Medium)

Evidence: mid share p5 .14-.15 every season: no rotation player takes fewer than ~14% of his shots from mid-range (NBA: many 3&D wings and
rim-runners under 8%). The short/long split (`shotZones.ts:60-95`): short share = 0.38 + 0.18 × small × speed + 0.22 × (floater − 0.5),
so a center (small = 0) with ordinary touch gets ~0.35-0.40 short and **~60-65% of his mid-range are long twos** (≈ 15% of his FGA). NBA
bigs' non-rim twos are mostly 3-10 ft (hooks, push shots); long twos are a guard pull-up shot. The floor comes from `baseFloor` 0.02 and
`multMin` 0.4 on the weights (`simSettings.ts:105-107`) with mid's constant 0.93 vs rim 1.03 — a player with a poor mid-range select
composite still gets about a quarter of his twos from mid.
Proposal: short share for bigs: add `+0.25 × (hgt − 55)/30` (bounded) so a 7-footer's mid is ~60% short; give mid's weight a steeper
select exponent (e.g. composite^1.5) so the floor falls to ~5-8% for poor mid shooters; re-fit `mid` to keep the league mid share 28-30%.
Effort S-M, risk low.

### S4. Corner threes compressed (Medium)

Evidence: corner share of 3PA p5 .17, p95 .37 (NBA ~.05 to ~.60). By position PG .21, SG .31, GF .27, C .29 (NBA PG ~.10-.15, 3&D wings
.35-.50, stretch C .20-.30). Code: `shotZoneProfile` (`shotZones.ts:68-70`): corner = 0.08 + 0.14 × (1 − drbN), + 0.17 if assisted; the
only role signal is dribbling, so all low-dribble players look alike and a pull-up guard still gets 8%+.
Proposal: corner share from role in the five (usage rank 4-5 and catch-and-shoot share), plus the defense's scheme (zone → more corner);
`cornerMin` 0.02, `cornerMax` 0.65; re-center `cornerRef` so the league stays 24-26% of 3PA. Effort S, risk low.

### S5. Zone tendencies (`zt`) learn position, not skill (Medium)

Evidence: `player/zoneTendencies.ts:52-83`. One season moves log `zt` by `learn` 0.6 × rel, with rel = his shrunk FG% in the zone ÷ the
**league's** FG% there − 1, keeping `keep` 0.7 of the old log; steady state log zt* = 0.6 × rel / 0.3 = 2 × rel, clamped to 0.85-1.18.
Measured (seed 2): after 1 / 2 / 3 learning steps, players at a cap: three 0 / 2 / 6, mid 0 / 1 / 4, rim 1 / 5 / 15, post 0 / 4 / 8 (of
~265); mean zt .993 → .988 → .986 (three) and .994 → .993 → .989 (rim): bounded, no collapse, **slow growth at the caps**. Because rel is
against the league's zone FG%, a big who shoots 68% at the rim (league ~66% incl. guards' 55%) is "good at the rim" by position, and a
guard is "bad at the rim" by position, so diets drift further toward the position stereotype each season (rim cap mostly bigs). The
centering uses this season's FGA shares, but `zt[0]` multiplies the three-point probability (inside the knee, S1) while `zt[1..3]` are
relative weights among twos, so the centering is approximate; clamping after normalizing is why the mean drifts below 1.
Proposal: rel against his own expected FG% in the zone (Shot Zones' xFG already exists per shot, `szXfg`), or the league FG% of his
position; compare points per shot across zones (a three at 36% = a two at 54%); clamp the log before normalizing. Effort S, risk low.

### S6. Dunks (Low-Medium)

Evidence: dunks .09-.11 of FGA for C/FC, .03 for guards. NBA rim-running centers dunk ~25-40% of their attempts (low confidence on the
league rate, ~6-8%). `SZ.dunkBase` −0.05, `dunkSlope` 0.6, `dunkMax` 0.6 (`shotZones.ts:31-33`); cut/lob share of assisted rim shots
0.22 + 0.18 × speed, independent of size. Proposal: give assisted rim finishes by big movers (roll/cut play types) a lob/dunk share
(`dunk += 0.25` when assisted and hgt ≥ 60); re-center `rimRef` so rim FG% stays. Effort S, risk low (rim FG% via `dunkMake`).

### S7. Coaching / emphasis / profiles drive diets: OK

Not re-measured here: `offEmphasis.script.test.ts` (Five-out 3PA rate 31.6 vs 28.1, Post-centric post 5.1% vs 4.0%), the shot profiles &
schemes table (zone 3PA 35.5% vs standard 30.4%), and `coachSystems.script.test.ts` all show the expected direction within the ±30%
`SIM_BOUND`. Note that all those multipliers on the three-point draw also sit inside the knee (S1), so on high-volume shooters they move
the diet less than the docs' league tables suggest.

## U. Player page data vs sim

- **U1. Shot diet totals ≠ FGA (Medium).** Diet total / FGA = 1.05 (SG) to 1.10 (PG, FC) for every player in every season (max excess
  475 shots in a season). `ssRecordShot` is called with `advShot` before the outcome (`index.ts:7416-7426`), so a missed shot that draws a
  shooting foul (no FGA) is counted; the box score's FG-cell hover (`sd`, `writeGameStats.ts:397-401`) sums to more than FGA too. The UI
  says "every shot counted once" (`ui/views/Player/ShotDiet.tsx:41`). Proposal: count the source where FGA is recorded (or add a "fouled
  on the shot" row). Effort S.
- **U2. "Self-created" is not "unassisted" (Medium).** PG 70% self-created vs 41% of makes unassisted; a self-created two is still
  assisted ~30% of the time (S2), and shots tagged late clock / hot hand / mismatch hunting are never self-created
  (`ssRecordShot`, `index.ts:3767-3771`). Users read the Shot diet next to Shot zones and see contradictory numbers. Proposal: show the
  assisted share in the Shot diet card and rename "Self-created" to "Created for himself (P&R / iso)". Effort S.
- **U3. Shot zones data is consistent.** Sub-zone FGA = FGA, assisted + unassisted makes = FG, C&S + pull-up = 3PA, for every player
  (0 mismatches over ~1,090 player-seasons). Position references (`worker/views/player.ts:706-776`) sum every row with `adv`; pre-draft
  rows have none, so they don't pollute the league reference. OK.
- **U4. Default season pick.** `ShotDiet.tsx:30` defaults to `length - 2` (the last real season before "career"); for a retired player
  whose rows were folded into `advCareer` only "career" exists and index 0 is right. OK. Minor: the season list is in stats-row order;
  sort it numerically in case rows are out of order after a midseason trade back to an old team. Effort XS.

## R. Engine robustness

Measured (`simEdgeAudit`, 8 games each + determinism): default; roster of 5; roster of 6 with foul-out at 2; 4 healthy (11 injured); foul
out at 1; no foul-outs (0); threes off; Elam (4 min, +24); Elam in OT; shot clock 10 and 35; 3-minute quarters; 2 × 20 with 5 fouls;
3-on-3; `maxOvertimes` 0; 1-minute OT; All-Star. All deterministic, no NaN, no negatives, sums and quarter totals exact, 1-10 ms a game.

- **R1. Test coverage (Low).** `simBounds.test.ts` `checkInvariants` (lines 95-128) has no player-sum = team-total, quarter-sum or zone
  check and no threes-off / Elam / small foul limit / short roster case. Fold the edge script's `check` and CASES into it (adds < 1 s).
- **R2. Threes off (Low).** With `threePointers: false` the sim still records `tpa`/`tp` (`index.ts:8062-8066`, the extra point is
  skipped), so 2·FG + 3P + FT ≠ PTS and any stat built on `tp` (eFG%, TS% helpers, shot zone "three" group, `zt[0]` learning) treats long
  twos as threes. Stock BBGM behaviour, but the fork's learning (zt, archetypes) reads it. Proposal: record them as `fgaMidRange` when the
  setting is off. Effort S.
- **R3. Elam minutes (Low).** Team minutes 251-298 in Elam games (untimed final period). Expected, but `elapsedRegulationSeconds` treats the
  Elam period as "all of regulation" for rotations; make sure per-36 and minutes-based stats are documented. No change needed.
- **R4. Foul limit exceeded once (Low).** One player with 7 PF (limit 6) in 4,924 regular-season games (gid 1114, season 2025): the
  "play fouled-out players when nobody else can" fallback (`index.ts:4068`). NBA rule keeps him in with a technical; fine, but the
  technical isn't charged. Low priority.
- **R5. Overtime and ties.** OT 2.8-4.1% of games (NBA ~6%, known, `docs/sim-audit.md` B2); multi-OT games 2-8 a season (NBA ~5-8). No
  ties with the defaults; `maxOvertimes: 0` produced none in 8 games (shootout/tie path covered by `simBounds` "shootouts").
- **R6. Determinism.** Same seed → identical team stats in all 17 cases; `game/simDeterminism.script.test.ts` covers whole days.
- **R7. Performance.** Regular season of 1,231 games incl. writes 31-34 s on a shared 4-core machine (~26 ms a game); sim alone 2-10 ms.
  `g.get` is still read per call in the Elam check (`index.ts:1832-1844`), negligible. No hotspot worth changing; `advTrackingCost` and
  `pbpCost` scripts cover the tracking overhead.

## New feature ideas

1. **Shot diet card v2**: a 3 × 4 grid (creation: self / assisted / putback × zone: rim / short / long / three) with FG% and league
   reference, replacing the source list; makes U1/U2 disappear and shows the archetype at a glance. Effort M.
2. **Role-aware corner and lob logic** (S4, S6) as one "off-ball role" profile computed per game from usage rank and ratings. Effort M.
3. **Diet drift view**: a player's zone mix and `zt` by season on the player page (the data is already stored), so users see learning.
   Effort S.
4. **Regression test on diets**: a fast seeded test (two teams, 30 games) asserting a rim-runner ≥ .60 rim, a movement shooter ≥ .65
   3PA (after S1), a lead guard ≤ .50 assisted (after S2). Effort S.

## Reproduce

```
SDA=1 SDA_SEED=2 SDA_SEASONS=4 SDA_OUT=/tmp/sda.jsonl npx vitest run --project basketball --maxWorkers=1 src/worker/core/GameSim.basketball/shotDietAudit.script.test.ts
SIM_EDGE=1 SIM_EDGE_OUT=/tmp/edge.jsonl npx vitest run --project basketball --maxWorkers=1 src/worker/core/GameSim.basketball/simEdgeAudit.script.test.ts
```

One seed only for the diets (memory and time); per-position means moved ≤ .03 between seasons, but archetype groups are small (3-12
players) and were read only for direction.

## Applied (2026-11-30)

Applied together with the defense/tracking audit (`docs/audit-defense-tracking.md`, Applied) and calibrated jointly. Code:
`GameSim.basketball/index.ts`, `simSettings.ts` (`SIM_FIX_SHOT_CHOICE.threeExcessCS/midRef/midPow`, `SIM_FIX_CREATION_RANK`),
`shotZones.ts` (`SZ.cornerRole/shortBig/dunkAssistedBig`), `player/zoneTendencies.ts`, `simBounds.test.ts`, `ui/views/Player/ShotDiet.tsx`,
`common/advStats.ts`. All sim changes are behind Game Sim Fixes (Shot Zones for the zone ones); `outcomeInvariance.test.ts` passes.

| #   | Status      | What was done                                                                                                                                                                                                                                                                       | Measured (seed 2, 4 seasons, `shotDietAudit`; target)                                                                                                                 |
| --- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Partial** | Catch-and-shoot draws keep 0.30 above the knee (self-created 0.12), `threeScale` 1.21 → 1.18                                                                                                                                                                                        | 3PA/FGA p95 .60 → .63-.64, max ~.70; league 3PA rate 39.8% (39.5-42). No movement shooter at .75-.85 yet                                                              |
| 2   | **Partial** | Self-creation × 1.3 / 1.0 / 0.75 / 0.45 / 0.35 by creation rank in the five; assist chance of self-created and others' shots by rank (`SIM_FIX_CREATION_RANK`). No play-type rule (the rank is drawn before the shot type)                                                          | PG assisted .58 → .43-.46 (≤ .45), C .70 → .73-.77 (≥ .78: missed), league AST/FGM 68.5 → 66.2 (61-64: high)                                                          |
| 3   | **Partial** | Mid-range weight × (select composite / 0.5)²; bigs' mid-range short share + 0.3 × size                                                                                                                                                                                              | mid share p5 .14 → .11-.13 (5-8%: missed); league mid share 27.2% (unchanged)                                                                                         |
| 4   | Done        | Corner share + 0.26 × (usage rank − 0.5) in the five, `cornerMin/Max` 0.02 / 0.65, `cornerBase` 0.08 → 0.11                                                                                                                                                                         | corner of 3PA p5-p95 .17-.37 → .09-.47; PG .16-.19, SG .31-.33, C .35; league 25.0% (24-26)                                                                           |
| 5   | Done        | `ssUndoShot`: a missed shot that drew a foul leaves the diet; the card's text says so                                                                                                                                                                                               | diet / FGA 1.05-1.10 → **1.00** for every position and season                                                                                                         |
| 6   | Done        | "Self-created" renamed "Created for himself (P&R / iso)"; the card shows the assisted share of his makes; seasons sorted (U4)                                                                                                                                                       | UI only                                                                                                                                                               |
| 7   | Done        | Zone tendencies learn against the position group's FG% in the zone (shrunk 500 FGA to the league's), logs clamped before centering                                                                                                                                                  | players at a cap after 3 steps: rim 15 → 10, three 6 → 7, post 8 → 4; mean zt .986-.995                                                                               |
| 8   | **Partial** | Assisted rim finishes by bigs + 0.25 × size as dunks                                                                                                                                                                                                                                | dunks C/FC .09-.11 → .13-.17 of FGA (NBA rim-runners .25-.40: low); league dunk share 5.6 → 6.2%, FG% 85.7                                                            |
| 9   | Done        | `simBounds.test.ts` `checkInvariants`: player sums = team totals (14 stats), quarter sums, no negatives, made ≤ attempted, zone counts = FGA; 11 edge cases (short rosters, foul-out 1/2/0, threes off, Elam, short clock and quarters, 2 halves, 1-min OT)                         | passes                                                                                                                                                                |
| 10  | Done / doc  | Threes off (Game Sim Fixes): recorded as mid-range attempts, not `tpa`/`tp`, and in the long-two sub-zone. Elam: minutes are untimed (251-298 team minutes), documented; the invariant test skips minutes there. 7-foul fallback: kept (NBA rule, no technical charged), documented | `simBounds` threes-off case: tpa 0 and the points identity holds. (`simEdgeAudit` runs without Game Sim Fixes, so it still shows the stock threes-off identity break) |

**League before / after** (`simAudit.script.test.ts`, seeds 2-4 × 3 seasons, seasons 2-3, per-seed salt; before = `75a3681`).
**Corrected 2026-12 (sim audit 3):** the "after" column first published here (ORtg 113.3, TS% 57.3, 40-point games 179, ...) did not
reproduce; it was probably measured on an intermediate state of the branch. The column below is the merged commit `a12214c` re-run
with the same harness (its own `simAudit` at that commit, `git archive` into a scratch folder), seeds 2-4 × 3 seasons, seasons 2-3.
"Originally reported" keeps the old numbers for reference.

| stat                            | before               | after (`a12214c`, re-measured) | originally reported  | target                        |
| ------------------------------- | -------------------- | ------------------------------ | -------------------- | ----------------------------- |
| pace / ORtg / pts               | 98.3 / 113.9 / 112.5 | 98.5 / **116.5 / 115.2**       | 98.1 / 113.3 / 111.6 | 98.5-99.5 / 114-115 / 113-114 |
| FG% / eFG% / TS%                | 47.2 / 54.3 / 57.6   | 48.0 / 55.9 / **58.9**         | 47.0 / 54.2 / 57.3   | 46.5-47.5 / 54-55 / 57.5-58   |
| 2P% / 3P% / 3PA rate            | 54.1 / 36.5 / 39.3   | 55.4 / **37.7** / 41.9         | 53.9 / 36.5 / 39.8   | 54-55 / ~36.3 / 39.5-42       |
| FTA / TOV% / ORB%               | 23.0 / 12.3 / 25.9   | 22.2 / 12.2 / 25.9             | 22.1 / 12.5 / 25.9   | 21.5-22 / 12.5-13 / 24-26     |
| AST/FGM                         | 68.5                 | 65.9                           | 66.2                 | 61-64                         |
| rim / mid share, rim FG%        | 30.4 / 27.0, 67.4    | 29.5 / 25.4, 68.6              | 29.7 / 27.2, 67.5    | 65-66 (rim FG%)               |
| dunk share / FG%, corner of 3PA | 5.6 / 85.5, 26.5     | 6.3 / 86.2, 24.5               | 6.2 / 85.7, 25.0     | ~90 FG%, 24-26                |
| foul-outs per season            | 112                  | 117                            | 110                  | 80-120                        |
| OT / mean margin / home win%    | 3.7 / 12.6 / 54.5    | 3.6 / 12.9 / 55.0              | 3.8 / 12.7 / 55.3    | ~6 / ~12 / 54-55              |
| PER leader / 40-pt games        | 34.9 / 244           | 32.7 / 246                     | 34.4 / 179           | ~31 / 110-140                 |

The merge raised league efficiency ~2.5 points per 100 (ORtg 116.5, TS% 58.9, 3P% 37.7: above the NBA), mostly through shot selection
(the shots moved to the players who make them) with no re-centering of the make levels; `docs/sim-audit-3.md` (A1, Applied) re-fit it.
`simBenchmark` (stock new-league settings, seed 1, two runs): regular season 28.7 s → 29.9 s (+4%).
