# Audit: player retirements (and unretirements, deaths, Hall of Fame timing)

Audit first (no game code changed then; see **Applied** at the end for what changed since). Measurement: `src/worker/core/player/retirements.script.test.ts` (skipped unless
`RET_RUN` is set). It plays a new default league in spectator mode, seed 1, 2025-2034. A planned 12-season run was
killed by the OOM killer after season 10 on the shared machine, so the numbers below come from **one seed and 10 seasons**.
Treat them as indicative. Per season the script snapshots every active player at the start of the playoffs, then after
`newPhaseBeforeDraft` records who retired, who died, invariants and the time of a retired-player scan.

NBA reference values are **approximate, from memory**: roughly 40-60 players leave the league each year; the mean
retirement age of players with real careers is about 30-32, and 35-36 for rotation veterans; the mean career is
about 4.5-5 seasons with a median of about 4; a 1-2 roster-player-per-season trickle retire with money left on their
contract (usually injury or medical retirement); a top-30 player retires about once every 2-3 seasons (Luck/Pierce
style farewells, injuries, Jordan/Barry-type early exits).

## Top 10

| #   | Item                                                                                                                                                                                        | Severity            | Effort | Risk |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | ------ | ---- |
| 1   | Unretirement has no upper bound on current age or years away; a 70-year-old can come back with his retirement ratings +3-6                                                                  | High (bug, once on) | S      | Low  |
| 2   | 95% of retirements are free agents; rostered players barely retire (2.5 a season)                                                                                                           | High (realism)      | M      | Med  |
| 3   | Junk free agents linger until 26 (`minRetireAge`), producing an age-26 retirement spike (37% of all retirements) and a growing FA pool                                                      | Med-High            | S      | Low  |
| 4   | Active-player pool grows 540 → 628 (+16%) in 10 seasons, all of it free agents (139 → 192)                                                                                                  | Med                 | S-M    | Low  |
| 5   | Retirement chance multiplied by two age scales (`OLD_RETIRE_SCALE` × `CAREER_RETIRE_AGE_SCALE`) and stacked factors, about 0.05× at 35                                                      | Med (design)        | M      | Med  |
| 6   | Retiring with real money left: a 34-year-old ovr 57 walked away from 2 × $34.6M; no reason recorded and no news                                                                             | Med                 | S      | Low  |
| 7   | Retirement news is silent (`showNotification: false`), with no pre-season announcements or farewell tours                                                                                   | Med (feature)       | M      | Low  |
| 8   | 40-year-old free agents who played 0 minutes sit out a whole year before retiring (13 of the 40+ FA retirements)                                                                            | Low-Med             | S      | Low  |
| 9   | Retired-player scans grow with history (`getKillCandidates` reads every retired player every season; unretire pool too)                                                                     | Low now, grows      | S      | Low  |
| 10  | Retirement decision happens before the draft and re-signing: players with expiring deals get no "test free agency then retire" step, and a rostered player can't retire during FA/preseason | Low-Med             | M      | Med  |

## Measurements (seed 1, 10 seasons, default new league)

| Season | Active | Signed | 34+ signed | 38+ signed | Max age | FA  | FA 1+ yr | Retired total | Retirees | Scan ms |
| ------ | ------ | ------ | ---------- | ---------- | ------- | --- | -------- | ------------- | -------- | ------- |
| 2025   | 540    | 401    | 31         | 6          | 39      | 139 | 73       | 47            | 47       | 8       |
| 2026   | 544    | 423    | 40         | 10         | 40      | 121 | 82       | 93            | 46       | 18      |
| 2027   | 546    | 428    | 43         | 12         | 41      | 118 | 68       | 114           | 21       | 13      |
| 2028   | 578    | 428    | 44         | 10         | 42      | 150 | 97       | 163           | 49       | 45      |
| 2029   | 580    | 427    | 46         | 10         | 41      | 153 | 98       | 209           | 46       | 117     |
| 2030   | 606    | 434    | 48         | 11         | 41      | 172 | 108      | 269           | 60       | 79      |
| 2031   | 626    | 428    | 39         | 5          | 41      | 198 | 111      | 331           | 62       | 312     |
| 2032   | 628    | 433    | 47         | 7          | 41      | 195 | 130      | 406           | 75       | 170     |
| 2033   | 613    | 424    | 46         | 7          | 41      | 189 | 120      | 473           | 67       | 764     |
| 2034   | 617    | 425    | 49         | 8          | 42      | 192 | 122      | 548           | 75       | 876     |

(Scan ms is noisy because other agents shared the machine. It reads only 47-548 records, so the growth is mostly load.)

- **Volume:** 54.8 retirements a season (NBA ~40-60, OK). But **only 25 of 548 (4.6%) were players on a roster** when the
  season ended; 523 were free agents.
- **Age:** mean 30.1. Distribution 26:204, 27:37, 28:37, 29:27, 30-33: ~27/yr, 34-40: 15-21/yr, 41:6, 42:2. Rostered
  retirees: mean 38.1 (34-42). 305 retirees were under 30, **all free agents**, mostly ovr 25-45 (never-made-it players).
- **By ovr:** <45: 510 (mean age 30.1); 45-50: 32 (29.3); 50-55: 5 (40.8); 55-60: 1 (34). **Nobody above ovr 60 retired.**
- **By value:** <40: 339 (29.8); 40-50: 208 (30.6); 50+: 1.
- **By position (30+ retirees):** guards 33.5-35.1, wings 34.9-35.4, bigs 33.4-35.6. No position effect (none is modelled).
  NBA bigs tend to leave a bit earlier, and skill guards and shooters later (approximate).
- **Career length** (pro seasons with games, retirees who played): mean 4.7, median 5 (NBA ~4.5-5 / ~4: OK); 115 retirees
  (21%) never played a game. The 10-season window truncates long careers.
- **Stars:** 0 top-30 and 0 top-60 (by ovr among rostered) retirements in 10 seasons. The NBA has a few a decade.
- **40+:** 25 retirements at 40-42; 18 of them played 0 minutes that season (free agents waiting out the year).
  About 8 rostered 38+ a season, max age 41-42 (NBA approx 8-12 38+; OK).
- **Contracts:** 7 retired with years left, including **age 34, ovr 57, $34.63M × 2 years left**. The rest were
  minimum-ish deals at 37-41.
- **Injured:** 4 retired while injured (one with 139 games left, age 40). Low; the NBA has a few medical retirements a year.
- **Free agents lingering:** at retirement `yearsFreeAgent` was 0:35, 1:323, 2:50, 3:48, 4:35, 5:24, 6:8. **115 players
  were free agents 3-6 years** before retiring (all under 26 until they could retire).
- **HoF:** 2 inductees by 2032 (ballot on, wait 3; the new league has no history, so this is expected).
- **Deaths:** 0 in 10 seasons (all retirees are young; the formula gives ~0.1%/yr at 35). Expected.
- **Unretirements:** 0 (feature off by default).
- **Invariants:** for every retired player, tid = RETIRED; no stats row after `retiredYear`; no contract past `retiredYear`
  that wasn't `endedEarly`. All 0 violations.

## Bugs

### B1. Unretirement can bring back anyone who ever retired, at any age (High when the feature is on)

`isUnretireEligible` (`src/worker/core/phase/unretire.ts:58-80`) checks only _age at retirement_ ≥ `unretireMinAge`. It
doesn't check current age or years since retirement. `rollUnretirement` (`:187-200`) picks uniformly from the whole
retired pool (`getUnretireEligible`, `:176-184`, a full scan of `activeAndRetired`). In a 50-year league most of the
pool is 50-90 years old. `unretirePlayer` (`:119-174`) copies his **last ratings from retirement** and adds 3-6 ovr with
`develop(p, 0)`, so there is no aging for the years away. A 72-year-old returns as a ~50-ovr free agent.
**Proposal:** require `season - retiredYear <= 2` (or 3) and current age ≤ 40; weight the pick by last ovr. Apply
`develop(p, yearsAway)` before the boost, or cap the boost at the years away. Effort S, risk low (feature off by default).

### B2. Pile-up of young junk free agents (Med-High)

`shouldRetire` returns false for `age < minRetireAge` (26) **before** the free-agent rule (`shouldRetire.ts:146-148`
vs `:235-244`). A 21-year-old undrafted ovr-30 free agent can't retire, so he sits in FA for up to 5-6 years. Measured:
115 retirees spent 3-6 years as free agents, and 204 of 548 retirements (37%) happen exactly at age 26. The FA pool
grows 139 → 192 and FA 1+ years 73 → 122. This makes the FA list long, slows FA/autoSign scans, and inflates the age-26 bar.
**Proposal:** let the `yearsFreeAgent` rule (≥2 years unsigned, ovr below replacement) apply below `minRetireAge`
("left for overseas / quit basketball"). Or treat `minRetireAge` only as a floor for the probabilistic rule. Effort S, risk low.

### B3. Retirement with years left is silent and unexplained (Med)

`retire()` calls `endContractEarly(..., reason: "retired")` (`retire.ts:81-85`). The team is freed of the salary (no cap hit), and that's fine.
But a healthy 34-year-old ovr 57 forgoing $69M is unrealistic without a reason. The careerAging "money left" factor
(`careerAging.ts:742-745`) multiplies by 0.55, but `add` (title bonus +0.15, `:766-772`) and the second chance
(`shouldRetire.ts:199-207`, `ovr/maxOvr < 0.7`) bypass it. A former star at 70% of his peak still at ovr 57 hits prob2 ≈
`scale × (0.2 + …)`. **Proposal:** for players under contract next season with salary > 2× minimum, cap total prob (e.g.
≤ 5%) unless injured or at 38+; log the reason. Effort S.

### B4. 40+ free agents wait a year (Low-Med)

`freeAgentYearsBeforeRetiring` gives 1 year at 39+ (`careerAging.ts:796-797`), and the probabilistic rule at 40+ uses
`min` from stats, which is 0 for a free agent. In the run, 18 of the 25 retirements at 40+ were players who played 0
minutes that year. **Proposal:** retire unsigned 39+ free agents at the next check (`yearsFreeAgent >= 0`) unless
ovr is high enough to be signed. Effort S.

### B5. `getKillCandidates` loads every retired player every season (Low, grows)

`newPhaseDraft.ts:12-31` getAll's the whole `tid=RETIRED` index, then filters dead players in JS (`:52`). Dead players are
never removed, so a 200-season league reads tens of thousands of records each year, nearly all of them dead. **Proposal:** keep a
"living retired" set (index on `diedYear` absent, or a `retiredAlive` game attribute of pids). Unretire's
`getUnretireEligible` should use the same set. Effort S.

### B6. Edge: real-player unretire scheduling can duplicate (Low)

`checkForceRetireRealPlayers` (`shouldRetire.ts:99-115`) adds an `unretirePlayer` scheduled event every time it decides
"retire". `shouldRetire` runs once per season per player, so this is usually once. But God Mode retire/unretire
loops, or repeat seasons (`repeatSeason`), can schedule duplicates. `processUnretirePlayer` guards on `tid !== RETIRED`,
so the effect is harmless except for timeline noise. **Proposal:** skip the add if an identical event exists. Effort S.

### Checked, OK

- `retire()` sets tid, `retiredYear`, heals the injury, clears `contractDemand`, ends streaks, folds tracking
  (`advOnRetire`), checks jersey retirement, and writes the HoF story once (`retire.ts:80-112`).
- God Mode (`api/index.ts:6440-6465`) calls `retire()` only on a tid change into RETIRED, and clears the HoF ballot on unretire.
  The scheduled `retirePlayer` (`processScheduledEvents.ts:563-584`) skips deleted/already retired players.
- Deaths: only retired players, Gompertz-like `0.000117·e^{0.076·age}` (~0.1% at 35, 2.4% at 75, 8% at 90). It skips
  real players under 70.

## Realism and decision factors

Current basketball model (`shouldRetire.ts:155-209` plus `careerAging.ts:694-794`):

- Probabilistic rule only for **age > 33 or (FA with value·1.1 < 40)**. Logit in age² and max(WS, est from value).
- Second rule at 34+: ovr below 70% of career max.
- Multipliers: `OLD_RETIRE_SCALE` (34-39: 0.35-0.6) **and** `CAREER_RETIRE_AGE_SCALE` (34-40: 0.45-1.4), role
  (minutes), contract next season 0.55, point milestone 0.6, mentor trait 0.8, injury 1.3-1.4, title +0.15, 40+ boosts.
- Free agents retire after 1 year unsigned (2 for useful 33-38).

Assessment:

1. **Two age scales multiplied (item 5).** At 35 with 1,800+ minutes under contract: 0.35 × 0.45 × 0.55 × 0.55 ≈ 0.05 of
   the stock chance. They were calibrated one after the other (the realistic-aging section of native-features cites
   the population model before careerAging). The outcome is that **rostered players almost never retire**
   (25 in 10 years, ~5.7% a year of the 34+ rostered), and old players leave by being cut, then retire as FAs. The NBA
   ratio is closer to ~40-50% of notable retirements announced by players who finished the season on a roster or
   whose contract just expired (approximate). **Proposal:** merge the two tables into one calibrated scale. Add an
   "expiring contract, 35+, role shrinking" path, so an expiring vet retires at season end instead of entering FA.
   Recalibrate on `longRun.script.test.ts` (36-39 played per season). Effort M, risk med (career-length balance).
2. **Stars never retire early.** Nobody ovr 60+ retired in 10 seasons. That's fine on average. But the NBA has a few
   prime-age retirements a decade (injury, burnout, money already made). **Proposal:** a rare (~0.3%/yr) event for 28-33
   stars with chronic or multiple major injuries, or a "content" trait with high career earnings, announced as news. Low priority.
3. **Injuries barely matter:** 4 retired injured. Major-injury factors apply only at 32+ and multiply an already tiny
   base. **Proposal:** "medical retirement" for players 30+ with an injury out for the next season (> 82 games remaining)
   and ovr drop ≥ 8: probability 20-40%. Contract ends with a reason "medical" (the NBA's medical retirement lets the cap
   hit come off after a year; optional cap-hit-for-one-season setting).
4. **Mood and traits:** only veteranSavvy (mentor) is used. Competitiveness (ring-chasing vets stay), loyalty (retire
   with the hometown team rather than move), and money (career earnings vs current offer) are all available
   (`player/traits.ts`, mood). **Proposal:** loyalty → a rostered loyal vet whose team won't re-sign him gets +retire
   chance (a "one-team player"); competitive → -retire while a contender offers. Effort M.
5. **Position:** no effect. Optional: bigs +10% chance at 33+, shooters -10%. Low.
6. **Real-player leagues:** `checkForceRetireRealPlayers` forces real retirement years when the option is on, and
   passes through after `MAX_SEASON`. OK. It isn't measured here.

## Robustness

| Invariant                            | Status                         | Notes                                                                                                                                                                                                                 |
| ------------------------------------ | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| tid = RETIRED for retired            | OK (0 violations)              |                                                                                                                                                                                                                       |
| No stats after `retiredYear`         | OK                             | Unretire resets `retiredYear = Infinity`                                                                                                                                                                              |
| Contract ended                       | OK                             | `endedEarly` set; owed-by-team contracts of released players stay owed (correct)                                                                                                                                      |
| HoF ballot reset on unretire         | OK                             | `clearHofBallotOnUnretire`                                                                                                                                                                                            |
| Jersey retired then player unretires | Not handled                    | His number stays retired by the old team while he plays elsewhere or for them again. Proposal: skip jersey retirement for 2 seasons after retirement (NBA ceremonies come later), or un-retire the number on comeback |
| Retired players in trades/picks      | OK                             | trade views show "retired" (`views/tradeSummary.ts:186`); `processRetirePlayer` skips already retired                                                                                                                 |
| Duplicate "retired" events           | Possible via God Mode toggling | Each toggle logs again. Minor                                                                                                                                                                                         |
| Performance                          | Watch                          | `getKillCandidates` + `getUnretireEligible` are full scans of all-time retired; records/rankings already use watermarks (native-features)                                                                             |

## Hall of Fame timing

With the ballot on (default) the wait is 3 seasons (`hallOfFame/index.ts:48-53`); NBA is 3 full seasons (approx since
2026, previously 4-5). OK. With the ballot off, induction happens at retirement (`retire.ts:52-78`), even for a player who may
unretire. The ballot path handles it, the stock path doesn't (an inducted player who unretires stays `hof`). Low.

## Coaches/staff

Ex-player coaches and GMs (`common/exPlayerCareer.ts`, measured by `staffDepth/exPlayers.script.test.ts`) draw on
retirees by `retiredYear` and `ageAtRetire`. With only ~2.5 rostered retirements a season, the pool of _notable_
ex-players (real careers) is thin; item 2 would also feed this. Staff retirement itself was not audited in depth.

## New feature ideas

1. **Pre-season retirement announcements / farewell tour.** In preseason, 36+ vets with ovr dropping and an expiring
   contract may announce "this is my last season" (news + player-page badge). Road games give a "farewell" ovation line in
   play-by-play; his last home game is flagged; he retires automatically at season end (skips the dice). Effort M.
2. **Retirement news with reason**, shown for notable players (all-stars, 10+ seasons, user team): "X retires after 15
   seasons (age 37): 3× All-Star, 1 title", with reason (age, injury, title, money left). Effort S.
3. **Jersey retirement ceremonies:** the jersey retirement scheduled 1-3 seasons later as an event on a home game, with news
   and a Ring of Honor update. Effort M.
4. **Post-career paths:** besides coaching and GM, add media/broadcaster (a box-score commentator name pool), team
   ambassador, and scout (feeds scouting quality). Uses `exPlayerCareer`. Effort M-L.
5. **Comeback storylines:** realistic unretirement (B1 fix) limited to 1-3 seasons away, a ring-chasing motive, a news thread
   and a timeline entry. Effort S after B1.
6. **Medical retirement** with optional one-season cap hit (see Realism 3). Effort M.
7. **"Last dance" mood:** a vet who has announced gets a mood boost for contenders and takes a discount. Effort S.

## Reproduce

```
RET_RUN=1 RET_SEASONS=10 RET_OUT=/path/ret.jsonl node_modules/.bin/vitest run --project basketball \
  src/worker/core/player/retirements.script.test.ts
```

One JSON line per season (counts, invariants, every retiree with age/ovr/value/pos/tid/contract/injury/minutes/rank).
Memory: ~10 seasons fit on a 15 GB machine shared with other jobs; run more seeds separately.

## Applied (2026-11)

All top-10 items, the smaller bugs and the new-feature ideas were implemented. Not done: realism items 2 (prime-age star
retirements), 4 (loyalty and competitiveness traits) and 5 (position).

| #   | Item                                    | Status                  | Where                                                                                                                                                                                                                                                                                                                             |
| --- | --------------------------------------- | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Unretirement eligibility                | Done                    | `phase/unretire.ts`: retired 1-3 seasons ago (`UNRETIRE_MAX_YEARS_AWAY`), 40 or younger now (`UNRETIRE_MAX_AGE`), not a Hall of Famer. His ratings develop one row per season away before the boost. The pick is weighted by last ovr above 30                                                                                    |
| 2+5 | One calibrated age table; rostered vets | Done                    | `careerAging.ts` `RETIRE_AGE_SCALE` (the product of the two old tables) is the only age scale with Career Aging (`OLD_RETIRE_SCALE` applies only without it). New `EXPIRING_RETIRE_MULT` 2.2 (×1.4 under 1,000 minutes) for a rostered 34+ player whose contract is up                                                            |
| 3   | Young free agents leave                 | Done                    | `shouldRetire.ts` `YOUNG_FA_EXIT`: under `minRetireAge`, an unsigned free agent leaves ("overseas") at his 2nd unsigned check with pot < 40, or his 3rd with pot < 48                                                                                                                                                             |
| 4   | Stable player pool                      | Done (measured)         | Follows from 2, 3, 8 and 10                                                                                                                                                                                                                                                                                                       |
| 6   | Money left                              | Done                    | `MONEY_LEFT_MAX_PROB`: at most 4% in total (both chances) for a player under contract next season at more than 2× the minimum, unless he's hurt (> 60 games) or 38+. The reason is stored as `p.retireReason`, and the news names the money left                                                                                  |
| 7   | Announcements and notifications         | Done (Career Endings)   | Retirement news with a reason and a career line. Big careers pop up. Farewell-season announcements in the preseason                                                                                                                                                                                                               |
| 8   | 40+ free agents                         | Done                    | `freeAgentYearsBeforeRetiring` is 0 at 39+ with ovr < 50, plus the after-free-agency check in item 10                                                                                                                                                                                                                             |
| 9   | Bounded scans                           | Done, small gain so far | Deaths: `player/livingRetired.ts` (one full read per session, then only the living retired, by key). The draw order is the same, because dead players were skipped before any draw. Unretire pool: the `retiredYear` index for the last 3 seasons. The death read only shrinks once dead retirees pile up (see the timings below) |
| 10  | Decision at end of season and before FA | Done                    | The expiring factor (end of season). Also `careerEndings.ts` `retireUnsignedVeterans`, called from `newPhasePreseason` after the last FA signings and before the season rolls over: an unsigned 35+ free agent who played this season retires with chance 25/35/45/60% at 35-38 and 85% at 39+ (half that at ovr 48+)             |
| B6  | Duplicate real-player unretire events   | Done                    | `checkForceRetireRealPlayers` skips an event that is already scheduled                                                                                                                                                                                                                                                            |
| —   | Retired jersey kept on comeback         | Done                    | `clearRetirementOnComeback` (for the feature, real-player and God Mode comebacks) removes his retired numbers and pending ceremonies                                                                                                                                                                                              |
| —   | HoF inductee unretiring (ballot off)    | Done                    | Inductees can't unretire                                                                                                                                                                                                                                                                                                          |
| N1  | Farewell seasons                        | Done, partial           | Preseason announcement, Final season badge, and he retires without the dice. No play-by-play ovation line (news only)                                                                                                                                                                                                             |
| N2  | Retirement news with reasons            | Done                    | `careerEndings.ts` `logRetirement`                                                                                                                                                                                                                                                                                                |
| N3  | Jersey ceremonies                       | Done                    | Pending for 1-3 seasons, then held at the regular-season phase change, with news                                                                                                                                                                                                                                                  |
| N4  | Post-career paths                       | Done, partial           | TV analyst, ambassador or scout, shown as a label on the player page and in the news. Scouts don't feed scouting quality, and there's no commentator name pool                                                                                                                                                                    |
| N5  | Comeback storylines                     | Done                    | News with the years away and a motive. The timeline picks it up as before                                                                                                                                                                                                                                                         |
| N6  | Medical retirement and optional cap hit | Done                    | `medicalRetireProb` (30+, still out at the start of next season, 8+ below his peak: 15% + 3% a year over 30, ×1.5 if out 1.5 seasons, max 45%). Option `careerEndingsMedicalCapHit` (off) keeps next season on his team's payroll as a released contract                                                                          |
| N7  | Last dance mood                         | Done                    | A FA vet 34+ (ovr 45+) may announce one more season. Mood custom item +1.5 with contenders, -1 with losing teams, and a 15% discount to contenders (minimal touch points in `moodComponents.ts` and `moodInfo.ts`). If he's unsigned at the end of FA, he retires                                                                 |

New League Extras switch: `featureCareerEndings` (on for new leagues, off for existing ones). The model changes (items 1-6 and 8-10)
apply to every basketball league, since Career Aging is core. The retirement reason is stored either way.

### Measured after

Same script and new league defaults (Career Endings on). The shared machine OOM-killed several runs, so the main comparison is
**seed 1, 2025-2032 (8 seasons)** before and after. Seed 2 before covers 6 seasons.

| Metric (seed 1, 8 seasons)                  | Before                                                     | After                                                                                                         |
| ------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Active players at the playoffs, 2025 → 2032 | 540 → 628 (+16%)                                           | 540 → 557 (+3%; low point 510 in 2027)                                                                        |
| Free agents at the playoffs, 2025 → 2032    | 139 → 195                                                  | 139 → 124                                                                                                     |
| Free agents unsigned 1+ year, 2032          | 130                                                        | 68                                                                                                            |
| FA under 26 after FA, 2031                  | 122                                                        | 84                                                                                                            |
| Retirements a season                        | 50.8                                                       | 58.5                                                                                                          |
| Mean retirement age                         | 30.3                                                       | 29.0                                                                                                          |
| 35+ retirements rostered at season end      | 17% (12 of 71)                                             | 61% (59 of 97)                                                                                                |
| Retirements exactly at 26                   | 116 (36%)                                                  | 49 (10%)                                                                                                      |
| FA retirees unsigned 3+ years               | 62                                                         | 3                                                                                                             |
| 40+ retirements / with 0 minutes            | 18 / 11                                                    | 8 / 2                                                                                                         |
| Retired with years left                     | 6, incl. a 34-year-old ovr 57 walking away from 2 × $34.6M | 8: 6 near-minimum 36-41 (farewell, age), 1 injured 34-year-old ($1.2M), 1 medical (out 181 games, $10.7M × 1) |
| Top-60 (ovr) players retiring               | 0                                                          | 4 (3 farewell, 1 title)                                                                                       |
| Rostered 34+ / 38+ at the playoffs, 2032    | 47 / 7                                                     | 48 / 5                                                                                                        |
| Invariant violations                        | 0                                                          | 0                                                                                                             |

Seed 2 before (6 seasons) shows the same picture: active 540 → 616, FA 132 → 186, 20% of 35+ retirements rostered, 83 retirements at 26.

Reasons (seed 1 after, 468 retirements): unsigned 248, overseas 148, age 32, farewell 31, decline 4, injury 3, title 1, medical 1.
About 18.5 players under 26 leave each season (the young-FA exits), which brings the mean age down to 29.0. NBA "leave the league" counts
include these players. Rostered 38+ dipped a little (5-8 a season against 5-12), because expiring 38+ veterans now retire more often
instead of hanging on. The pool dips in the first seasons (the backlog of long-unsigned young FAs leaves at once), then holds at 550-560.

Scan timings (fake-indexeddb, shared machine, noisy): in 2032 the death read took 742 ms for 406 candidates before and 1,023 ms for
462 after. Nobody had died yet, so both runs read the same records; the living set reads them by key one at a time, which is no
faster in fake-indexeddb. The bound only helps once dead retirees accumulate in long leagues, and these runs don't get that far.
The unretire pool is now read by `retiredYear` for the last 3 seasons: about 60 eligible at a minimum age of 30, against all 181
retirees since 2025 before.

**Seed 2 after, full 10 seasons, with Unretirements on at a 100% chance** (so one comeback a season). Active players 540 → 532
(low point 519, high point 560), free agents 132 → 121, 64.1 retirements a season, mean age 29.3, 59% of 35+ retirements rostered at
season end, 19.3 a season under 26 (overseas), 15 retirements at 40+ (6 with 0 minutes), 5 top-60 players retired (all farewell
seasons), 0 invariant violations. Nine comebacks, ages 37-40, ovr 28-66 (a 37-year-old at 66 was signed); before the fix, the pool was
everyone who ever retired. Two signed a team. 4 Hall of Famers by 2034.

This run also turned up a bug: a 41-year-old ovr 70 announced a farewell season, then signed a $40.4M × 4 extension and retired on it.
Fixed: the farewell retirement applies only if his contract ends that season. If he signs on for more, the announcement is dropped
(`retireDecision`). Not re-measured.
