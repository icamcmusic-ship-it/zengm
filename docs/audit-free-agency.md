# Free agency and contracts audit (2026-11)

Audit, then applied (see "Applied" below; the findings describe the game before the change). Measurement script: `src/test/freeAgency/faAudit.script.test.ts` (headless all-AI spectator
league, default new-league settings, so every League Extra that's on by default is on: options & guarantees, extensions,
holdouts, trade requests, cap exceptions, AI GM personalities, roster balance, career aging, traits).

```
FA_AUDIT=1 FA_AUDIT_SEASONS=6 FA_AUDIT_SEED=1 FA_AUDIT_OUT=/path/out.jsonl \
  node_modules/.bin/vitest run --project basketball src/test/freeAgency/faAudit.script.test.ts
```

Runs: seed 1 × 6 seasons (2025–2030), seed 2 × 4 seasons (re-sign rates; the seed 1 run snapshotted expiring
players too late, after the AI had already decided). Shared, memory-tight machine: a first 7-season run was OOM-killed, and
the timings below are noisy (load average ~9). NBA figures are approximate, from memory (2023–25 CBA era), and are only
there for direction.

League settings (defaults): cap $150M, tax line $168M, aprons 1st/2nd as factors of the tax line (`common/capExceptions.ts`),
min contract $1.2M, max $50M (33% of cap), roster 10–15, 30 teams.

## Top 10

| #   | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Severity                 | Effort |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | ------ |
| 1   | **Superstar salary compression and demand deflation.** Over-the-cap teams place no bids in `normalizeContractDemands` (no Bird rights, no exceptions), and median payroll settles _above_ the cap, so top free agents' asks fall year over year: the #1 FA asked $50.0M in 2025 and $23.8M in 2030 (ovr 73); an **ovr 88, 32-year-old asked $32.6M** (65% of max) in 2029. Max contracts league-wide: 0–2 a season (NBA: ~25–35 at or near the max tier).                                                  | High                     | M      |
| 2   | **Stars left unsigned into the regular season, then collapse to the minimum.** 2028 FA: 3 of the top 20 FAs never signed; at the 2029 opener the best unsigned FA was **ovr 73, age 23, asking $31.2M** (league's 150th-best player is ovr 55). In season, priced-out FAs drop 35% of their excess per day (`decreaseDemands.ts:111`), and one top-20 FA signed on day 17 for **10% of his opening ask**. Coordination failure + user exploit.                                                             | High                     | M      |
| 3   | **AI teams let their own stars walk.** Seed 2, 4 offseasons: expiring players ranked top 30 league-wide re-signed **25% of the time (4/16)**, ranks 31–100 39%, 101–250 45%; expiring rookie contracts 36% (33/91). Drivers: `sumAndStuff -= 3` for every AI team (`moodInfo.ts:153`, "more AI players testing free agency"), the willingness roll, and the market problem in #1 (no Bird budget). NBA: most stars re-sign or extend; second contracts after the rookie scale stay ~70% of the time (RFA). | High                     | S–M    |
| 4   | **Player choice doesn't exist for AI signings.** `autoSign` lets a random-order AI team take the best FA whose demand fits; mood, market size, team quality and the money-vs-winning trait never decide _where_ he goes (no `moodInfo` call anywhere in `freeAgents/`). `docs/player-traits.md:89` says "where free agents sign follows mood", which is only true for the user.                                                                                                                            | High (realism) / doc bug | L      |
| 5   | **User exploit: wait out free agency.** Willingness adds `numDaysFreeAgent/3` (up to +10, `moodInfo.ts:125`) while demands decay; AI teams sign at most one FA per team per day with a 75% skip chance (`autoSign.ts:154`). Late in FA / early season, the user gets good players at the minimum with near-certain willingness.                                                                                                                                                                            | High (balance)           | S      |
| 6   | **No cap holds.** Expiring contracts stop counting in payroll when the re-signing phase starts (`util/getPayrollSeason.ts`), and any re-sign in a soft cap is a "Bird" signing (`contractNegotiation/accept.ts:145`). The user can spend the space on leftover FAs and then re-sign his own players over the cap.                                                                                                                                                                                          | Medium                   | M      |
| 7   | **AI pays sticker price, user pays mood price; AI gets contract terms free.** AI signs at `contractDemand` (no mood multiplier, up to ×1.5 for the user, `moodInfo.ts:162`), and AI contracts get random team options/partial guarantees (`contract/options.ts:269`, `player/sign.ts:65`) without the +10% premium the user pays.                                                                                                                                                                          | Medium                   | S      |
| 8   | **Contract length ignores age risk.** `getExpiration` (`normalizeContractDemands.ts:20`) gives longer deals to better players at any age: age 33 / ovr 70 → 5 years (through age 37); top-20 FA deals are mostly 4–5 years, including 34–38-year-olds asking 4–5 years; seed 2: **ovr 75 / age 40 asking $43.7M × 5**, ovr 71 / 41 at $41.1M × 4, ovr 80 / 37 at $46.0M × 5. NBA: 35+ "over-38 rule", most big vet deals 2–3 years.                                                                        | Medium                   | S      |
| 9   | **Pay barely tracks production at the bottom and inverts at the top.** Salary per win share: ovr 65+ $2.9–3.5M/WS, ovr <46 $3.6–5.3M/WS (worsening over time); vet salary–WS correlation 0.49–0.57. Minimum contracts on rosters rose 31 → 88 (≈20% of players).                                                                                                                                                                                                                                           | Medium                   | M      |
| 10  | **Free agency performance is fine per day, the end of FA is not.** Median FA day 27–66 ms; the last "day" (which runs `newPhase(PRESEASON)`) took 9–55 s, and starting the re-signing phase grew 2.1 → 5.8 s over 6 seasons.                                                                                                                                                                                                                                                                               | Low–Medium               | M      |

## Applied (2026-11)

Everything below is behind _League Extras → Contracts → Realistic Free Agency_ (`featureFaRealism`, basketball, on for new leagues,
off for existing ones so their behavior doesn't change until turned on), with its options on by default, plus the always-available
_Cap Sheet_ page (`featureCapSheet`). Code: `worker/core/freeAgents/{faRealism,offers,rfa,capHolds,twoWay,buyouts,faInfo}.ts`,
`common/faRealism.ts`; details in `docs/native-features.md` ("Realistic Free Agency", "Cap Sheet"). Sign-and-trade and trade
exceptions are **not** here: the trades work (`core/trade/**`) owns them. Hooks for it: `rfa.ts` `aiMatches`/`rfaOfferAccepted`
(offer sheets), `p.capHold` (the Bird rights a sign-and-trade would use), `offers.ts` `offerStillFits`. The rookie scale is left to
the draft work.

### Measured (same script, extended; 2 seeds × 6 seasons, 2025–2030)

The script now also logs: share of salary to the top 10% of players, roster sizes and two-way counts at the opener, contracts at
the player's own (tiered) max, new deals by age, the last FA day separately, why AI teams let expiring players go (`resignDiag`),
and who is still with his team on the next opening day (`RETAINED_AT_OPENING`, counts restricted free agents who were matched or
took the qualifying offer). Before = this branch without the change (same seeds); ranges are over the 6 seasons, both seeds.

| Metric                                         | Before                         | After                                                                                                | Target (NBA, approx.) |
| ---------------------------------------------- | ------------------------------ | ---------------------------------------------------------------------------------------------------- | --------------------- |
| Players at their own max (opener)              | 0–6 at the single max          | 14–27 (rising: 21–27 in seasons 5–6)                                                                 | 25–35                 |
| Players at ≥ 25% of the cap (opener)           | 11–20                          | 11–29 (26–29 by 2029–30)                                                                             | 50–60                 |
| Top-10% share of salary                        | 0.32–0.35                      | 0.31 (new league) → 0.36–0.39                                                                        | 0.35–0.40             |
| #1 FA ask, seasons 5–6                         | $23.8M–$49.8M (s2: age 38 × 5) | $33.5M–$37.5M (tier max), the 37+ ones on 1 year                                                     | max tier              |
| Top-20 FAs unsigned at end of FA               | 0–3 a season                   | seed 2: 0–1; seed 1: 0, 0, 0, 0, 4, 5                                                                | 0                     |
| Best unsigned FA at opener                     | ovr 73 / 23 / $31.2M (once)    | seed 1 2030: ovr 87 / 32 / $25M (see partials)                                                       | none                  |
| Days-6+ signings at ≤ 15% of the opening ask   | 2 in 12 FA periods             | 7 in 12 (all ranks 100+ league-wide, see below)                                                      | rare                  |
| Re-sign at FA start, ranks 31–100              | 0–0.50                         | 0.25–1.0 (median ≈ 0.5)                                                                              | most                  |
| Still with his team on opening day, top 30     | not measured                   | 0.33–1.0 (n 1–8 a season; ≥ 0.67 in 7 of 10)                                                         | high                  |
| Still with his team on opening day, ranks 101+ | not measured                   | 0.25–0.71                                                                                            | ~0.6                  |
| Longest new deal, age 36+                      | 2–5 years                      | 2 (1 for 37+, by design)                                                                             | 1–2                   |
| Avg new deal length, 30–32 / 33–35             | 2.6–3.5 / 1.7–2.4              | 2.6–3.4 / 1.9–2.5 (5-year deals at 30–32: by age at signing; the script counts age the season after) | 2–3                   |
| Minimum contracts (not two-way)                | 53–96                          | 66–134                                                                                               | 80–100                |
| Rosters over 15 at the opener                  | 1–9 teams                      | 0                                                                                                    | 0                     |
| Two-way players                                | –                              | 53–90 (3 spots × 30)                                                                                 | ~90                   |
| Tax teams at the opener                        | 4–9                            | 4–13                                                                                                 | 6–10                  |
| Payroll p10 / p50 / p90 (seasons 3–6)          | 131–143 / 150–158 / 168–188    | 141–148 / 159–166 / 175–210                                                                          | wider than before     |
| FA day, median                                 | 26–84 ms                       | 17–36 ms                                                                                             |                       |
| Last FA day (`newPhase(PRESEASON)`)            | 7.7–122 s                      | 5.8–9.3 s                                                                                            |                       |
| Re-signing phase start                         | 1.8–23.3 s                     | 1.6–2.5 s                                                                                            |                       |
| Salary per WS, ovr 65+ / ovr < 46              | $2.9–3.5M / $3.6–5.3M          | $3.2–3.4M / $4.0–6.1M                                                                                | stars cheapest per WS |
| Rookie vs vet $/WS                             | rookies dearer from 2028       | rookies dearer in 2028–30 too (4.0–4.2 vs 3.8–4.1)                                                   | rookies cheapest      |

Timings are on the same shared, loaded machine (load average 20–40); the "before" maxima include swapping, so treat them as
direction only. The two-way seasons below 90 are seasons when AI teams converted two-way players to fill roster spots.

### Status per item

| #   | Item                                  | Status              | What was done / what's left                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| --- | ------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Star salaries / deflation             | Done, partial count | `normalizeContractDemands`: over-cap teams bid with their biggest exception, incumbents bid with Bird rights for their 5 best expiring players, a rank-based demand floor (top 10 ask their max, 11–30 85%), capped at the tiered max. Top asks no longer fall (max tier every year). Max-tier count is 14–27, below the 25–35 target in the first seasons: the tiered max makes young stars' max 25% of the cap, and AI payrolls near the tax line limit Bird re-signings.                                                     |
| 2   | Stars unsigned into the season        | Partial             | Floor holds (MLE in FA for the top 60, room exception in season for the top 100, in-season decay ≤ 10%/day), everyone acts in the last 3 days and takes 50% of his ask then, over-cap teams offer exceptions. Seed 1 still left 4–5 top-20 FAs unsigned in seasons 5–6, including an ovr 87 32-year-old asking $25M at the opener: contenders near the apron can't fit even the MLE. AI teams don't "make room" (waive/trade to clear space) — not done.                                                                        |
| 3   | AI re-sign rates                      | Partial             | The flat −3 is gone (0 for a team's 3 best, −1 otherwise), a team keeps one of its 5 best if he's willing regardless of the trade calculator, one more rank into the tax, cheap players always, RFA keeps rookie-deal players. Stars: retention on opening day is mostly ≥ 0.67, but the 60–80% overall target isn't met (0.25–0.7 by rank group); `resignDiag` shows the remaining reasons: the tax/cap rules (12–31 a season), the trade calculator (12–35), the "skip bad player" coin flip (9–26) and unwillingness (8–23). |
| 4   | Player choice                         | Done                | `offers.ts`: AI teams make offers, he takes the best by money over mood (mood price = the user's), the user must beat the best competing offer. `player-traits.md` corrected.                                                                                                                                                                                                                                                                                                                                                   |
| 5   | Waiting-out exploit                   | Done                | Days bonus capped at +4 (12 days), floors above, multiple AI signings a day (up to 3 with need). Late cheap signings left are rank 100+ players, as intended for depth players.                                                                                                                                                                                                                                                                                                                                                 |
| 6   | Cap holds / Bird tiers                | Done                | Full/Early/Non-Bird from seasons with the team (trades keep them), holds in the user's payroll in re-signing and FA, renounce (Cap Sheet, Free Agent Offers), Bird limits for the user (`accept.ts`) and the AI.                                                                                                                                                                                                                                                                                                                |
| 7   | Parity                                | Done                | AI offers and AI re-signings use `moodInfo`'s price; AI-picked options and guarantees are priced in (offers) or added (`sign.ts` for re-signings); no terms on minimum deals.                                                                                                                                                                                                                                                                                                                                                   |
| 8   | Length by age                         | Done                | `maxYearsForAge` in demands and every AI contract: 36+ at most 2 years in the data (1 for 37+).                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 9   | Pay vs production                     | Partial             | Value-per-dollar choice in offers (gain over the 10th man vs price), min-contract signings only to fill out or to upgrade under the max. Star $/WS didn't improve and minimum deals went **up** (66–134): more players priced out of the floor hit the minimum, and two-way conversions add minimum deals. The rookie-vs-vet inversion is still there (rookie scale is the draft work's).                                                                                                                                       |
| 10  | Performance                           | Done                | `evaluate` skipped when forced (keepers, coin flips); re-signing start 1.6–2.5 s; last FA day 6–9 s (most of it is progression, outside this audit).                                                                                                                                                                                                                                                                                                                                                                            |
| –   | Rosters over 15                       | Done                | AI `checkRosterSizes` at the start of the preseason and the regular season: 0 teams over.                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| –   | Negative contract hack                | Done                | The source can only be a file (rookie scale, demands and mood prices are bounded; test with odd rookie settings): `fillContractDefaults` reads a negative salary as the minimum, `sign.ts` warns instead of silently fixing.                                                                                                                                                                                                                                                                                                    |
| –   | `getBest` value per price             | Done                | In `offers.ts` (stock `getBest` unchanged with the setting off).                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| –   | Minimum FAs only with 3 open spots    | Done                | Also when he beats the team's worst player by 3+ (roster not full).                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| –   | New-league payrolls                   | Done                | `fitInitialPayrollsToApron`: opener p90 $185.6M (was $197–199M), max $185.6M (was $217M); tax teams at the first opener unchanged (7/9).                                                                                                                                                                                                                                                                                                                                                                                        |
| –   | AI re-sign tax rule rank-only         | Done                | +1 rank and cheap players exempt (a value-per-dollar comparison was not done).                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| –   | Tiered max                            | Done                | 75/90/100% of the league max by 0–6/7–9/10+ seasons, supermax / Rose rule tier-up with All-League, MVP or DPOY.                                                                                                                                                                                                                                                                                                                                                                                                                 |
| UI  | Negotiation market info               | Done                | Market value, days on the market, agent, his max, Bird rights and hold, RFA, competing offers. Not done: "days until his ask drops".                                                                                                                                                                                                                                                                                                                                                                                            |
| UI  | Fair salary column, days-in-FA column | Not done            | The Free Agents page's Market column now shows real offers; no separate fair-salary or days column.                                                                                                                                                                                                                                                                                                                                                                                                                             |
| UI  | Contract Value $/VORP reference row   | Not done            |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| New | Cap sheet                             | Done                | `/l/:lid/cap_sheet/:team` with what-ifs (release, stretch, decline option).                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| New | Cap holds + Bird + renounce           | Done                | See #6.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| New | RFA / qualifying offers               | Done                | AI tenders for its top 10, user auto-tendered; offer sheets matched by AI rule or by the user within 2 days; QO signed at the end of FA.                                                                                                                                                                                                                                                                                                                                                                                        |
| New | Tiered max / supermax                 | Done                |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| New | Two-way contracts                     | Done                | 3 spots, half the minimum, off cap and roster, 50 games (scaled), no playoffs, convert. Trade roster checks count them like any player (trade code untouched).                                                                                                                                                                                                                                                                                                                                                                  |
| New | Buyout market                         | Done                | Rebuilders buy out one vet a season after the deadline (15% give-back), contenders only bid. Not measured by the script (no deadline counts logged).                                                                                                                                                                                                                                                                                                                                                                            |
| New | Agent personalities                   | Done                | From the pid, no stored field.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| New | Competing-offers inbox                | Done                | Free Agent Offers page and the negotiation window.                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| New | Sign-and-trade, trade exceptions      | Not here            | The trades work owns them (hooks listed above).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

## Measurements (seed 1, 6 seasons; seed 2 in the re-sign section)

### Payroll vs cap and tax (regular-season opening)

| Season            | p10   | median | p90   | max   | over cap | over tax ($168M) | under min payroll |
| ----------------- | ----- | ------ | ----- | ----- | -------- | ---------------- | ----------------- |
| 2025 (new league) | 103.2 | 141.7  | 197.3 | 217.2 | 11       | 7                | 2                 |
| 2026              | 128.3 | 151.7  | 188.6 | 207.8 | 15       | 7                | 0                 |
| 2027              | 132.7 | 152.5  | 168.7 | 200.4 | 19       | 4                | 0                 |
| 2028              | 138.7 | 158.3  | 183.5 | 200.8 | 20       | 4                | 0                 |
| 2029              | 130.3 | 155.5  | 182.7 | 204.5 | 18       | 8                | 0                 |
| 2030              | 142.8 | 155.5  | 179.5 | 211.8 | 17       | 6                | 0                 |

($M.) Tax teams 4–8 a season is close to the NBA (~6–10 recently). The distribution narrows over time (p10 103 → 143): most of
the league sits just over the cap, which is what starves the bidding model (Top 10 #1). NBA: payrolls are spread wider, with
many teams between the cap and the tax and a few far over the 2nd apron.

### Cap space at the start of free agency

| Season | teams under cap | with ≥10% space | total space ($M) | tax teams |
| ------ | --------------- | --------------- | ---------------- | --------- |
| 2025   | 20              | 15              | 620              | 5         |
| 2026   | 17              | 10              | 385              | 4         |
| 2027   | 11              | 7               | 283              | 5         |
| 2028   | 15              | 10              | 337              | 8         |
| 2029   | 17              | 11              | 397              | 6         |
| 2030   | 15              | 7               | 298              | 7         |

The new league starts with too much space (the random initial contracts); it halves within two seasons. NBA: ~8–12 teams with
meaningful space in a typical summer, so the steady state is plausible.

### Top free agents: asks, timing, length

Top 5 asks at FA start (ovr, age, ask $K, years):

- 2025: (80, 28, 50000, 5) (74, 34, 48360, 5) (63, 24, 35780, 5) (60, 23, 32150, 5) (65, 28, 26780, 5)
- 2027: (64, 23, 31780, 5) (68, 36, 32690, 4) (64, 25, 24570, 5) (64, 26, 21280, 5) (59, 37, 17810, 3)
- 2029: **(88, 32, 32610, 5)** (73, 24, 33680, 5) (78, 30, 28350, 5) (70, 38, 25450, 4) (72, 32, 23330, 5)
- 2030: (73, 27, 23760, 5) (73, 33, 25010, 5) (67, 23, 19180, 5) (66, 23, 18970, 5) (74, 28, 22230, 5)

Top 20 FAs by value: signed on day 1: 2–8 (median 3); by day 5: 13–19; never signed: 0, 0, 0, **3**, 0, 0; median paid
vs opening ask 0.92–0.99. Late signings are cheap: day 24 at 0.63, **day 17 at 0.10**, day 8 at 0.76, day 6 at 0.66. Top-20
contract lengths: mostly 4–5 years (2030: 8 of 20 at 5 years). NBA: the top ~10 FAs mostly agree in the first 48 hours, and
none of a summer's top 20 goes unsigned into the season.

Years left on all rostered contracts at preseason: 1y ~140–156, 2y ~126–158, 3y ~83–107, 4y 23–41, 5y 2–12. Overall shape is
fine; it's the old stars on 4–5 year deals that stand out (#7).

### Contract tiers (regular-season opening)

| Season | max (≥ $49.5M) | ≥25% of cap | min contracts | rookie contracts | options | partial guarantees | extended | holdouts | trade requests |
| ------ | -------------- | ----------- | ------------- | ---------------- | ------- | ------------------ | -------- | -------- | -------------- |
| 2025   | 0              | 13          | 31            | 115              | 0       | 0                  | 0        | 1        | 0              |
| 2026   | 1              | 15          | 53            | 119              | 17      | 6                  | 26       | 2        | 3              |
| 2027   | 1              | 15          | 81            | 133              | 30      | 16                 | 51       | 3        | 3              |
| 2028   | 1              | 17          | 78            | 152              | 42      | 26                 | 75       | 2        | 4              |
| 2029   | 1              | 19          | 88            | 159              | 43      | 31                 | 95       | 2        | 4              |
| 2030   | 2              | 17          | 84            | 160              | 50      | 26                 | 98       | 2        | 0              |

NBA (approx.): ~50–60 players at ≥25% of the cap, ~10 on 35% supermax deals, ~80–100 on minimum deals over 450 roster
spots, ~120 on rookie scale. Max tier here is nearly empty; minimums and rookie counts are in range.

### Salary vs production (regular season, players on teams)

Salary per win share ($K/WS) by ovr:

| Season | ovr <46 | 46–51 | 52–57 | 58–64 | 65+ (n)   | vet corr(salary, WS) | rookie / vet $/WS |
| ------ | ------- | ----- | ----- | ----- | --------- | -------------------- | ----------------- |
| 2025   | 3649    | 2627  | 2970  | 4544  | 3435 (23) | 0.57                 | 2534 / 3747       |
| 2027   | 4918    | 3598  | 3485  | 3943  | 3528 (29) | 0.49                 | 3676 / 3813       |
| 2029   | 4294    | 3359  | 4105  | 4295  | 3262 (38) | 0.53                 | 4390 / 3593       |
| 2030   | 5032    | 4952  | 4519  | 3724  | 2915 (45) | 0.52                 | 4099 / 3665       |

Average salary of ovr 65+ fell $31.9M → $26.5M while their number doubled (23 → 45; ratings drift upward over a long league,
see `docs/rating-inflation.md`). Rookie contracts ended up _more_ expensive per WS than veterans by 2028 (4128 vs 3734),
which is backwards (NBA: rookie scale is the best value in the league). By age, $/WS is flat-ish (2.9–4.5K); 32+ are not
overpaid in aggregate. "Bad big contracts" (≥20% of cap, <2 WS, >500 min): 2–12 of 33–41 a season. Bargains (≤5% of cap, ≥6
WS): 6–10.

### Robustness invariants (checked at every opening and preseason)

- Negative / zero salaries: 0. Contracts with exp before the current season on a team: 0.
- Players with more than one live contract: 0 (proxy for "on two teams").
- Released players' money still owed (`getOwedContracts`): 1–7 contracts, $4.8M–$95.8M, none negative; it drains as expected.
- Rosters under the minimum at opening: 0.
- Rosters **over the maximum at opening/preseason: 1–7 teams** (up to 7 in 2030). Not a violation as such: AI rosters are
  only trimmed in `checkRosterSizes` before the first game day (`team/checkRosterSizes.ts:167`), and hardship players are
  excluded. But roster pages, team ovr and payroll previews show 16–17-man rosters through the preseason. Low.

### Performance

FA day (decreaseDemands + autoSign + AI trades + rumors): median 27–66 ms. The final day includes `newPhase(PRESEASON)`
(progression etc.): 9.4–54.7 s, ~95% of free agency's wall time. Starting the re-signing phase (AI re-sign decisions with a
`valueChangeCalculator.evaluate` per expiring player plus `moodInfo`): 2.1 s → 5.8 s by 2030 (more expiring players, larger
history). Earlier perf work already caches trait factors per FA day (`autoSign.ts` `getDailyTraitFactorCache`).

## Findings in detail

### 1. Superstar salary compression and demand deflation (High)

Evidence: table above; asks of #1 FA 50.0M (2025) → 23.8M (2030); ovr 88 at $32.6M; 0–2 max contracts.
Mechanism: `normalizeContractDemands.ts:206` — each team bids only with `salaryCap - payroll`. With median payroll ~$155M
(above the $150M cap), about half the league bids nothing, and the stars' demands converge to what the few teams with space
can pay. `decreaseDemands.getDemandMarket` (`decreaseDemands.ts:40`) _does_ count cap exceptions, so the two models disagree.
Re-signing demands (`includeExpiringContracts`) have the same problem: an over-the-cap incumbent, which in the NBA holds Bird
rights and is the main bidder for its own star, is invisible to the market. Feedback loop: cheap stars → teams keep more
players → payrolls pile up just over the cap → less space → cheaper stars.

Proposal:

1. In the bidding loop, give each over-cap team a budget of `max(capSpace, biggest available exception)` (reuse
   `getAiCapExceptionCapacity`), and give the incumbent of an expiring player a Bird budget up to `luxuryPayroll - payroll +
   his old salary` (or the first apron).
2. A **value floor**: a demand never goes below `genContract(p, false).amount × 0.6` (the old formula) for players in the top
   ~30 by value; supermax-eligible players (see new features) ask the max.
3. Add a long-run check in the script: share of payroll going to the top 10% of players (NBA ≈ 35–40%).

Effort M; risk: inflating payrolls → more tax teams; re-tune with the parity script (`src/test/parity`).

### 2. Stars unsigned into the season, then near-free (High)

Evidence: 2028 FA 3/20 top FAs unsigned; 2029 opener ovr 73 / 23 years / $31.2M unsigned; day-17 signing at 0.10 of ask.
Mechanism: `decreaseDemands.ts:180` floors a priced-out player at what "his" team could pay (`marketByPid`, the i-th biggest
space for the i-th best FA), but autoSign doesn't coordinate with that ranking: teams skip 75% of days, sign the first FA
that fits, and the space assigned to a star is spent on someone else. Once that market is < 1.1× the minimum, the floor goes
away and he decays to the minimum (8%/day in FA, 35%/day in season, `UNWANTED_DECAY`).
Proposal: (a) on the last 3 days of FA, any FA in the top 50 by value ignores `probSkip` for teams that can fit him (incl.
exceptions); (b) recompute the market floor after each day's signings and floor at the best _remaining_ exception
(non-taxpayer MLE) rather than dropping to the minimum; (c) cap in-season decay for good players at, say, 10%/day and never
below the room-exception amount for a top-100 player. Effort M; risk low.

### 3. AI teams let their own stars walk (High)

Mechanism: in `newPhaseResignPlayers` the AI re-signs only if `mood.willing` (`newPhaseResignPlayers.ts:281`), and `moodInfo`
subtracts 3 from `sumAndStuff` for every non-user team (`moodInfo.ts:153`), which moves a neutral player's willingness from
~41% to ~8% (`1/(1+e^{-0.7x})`). The loyalty cap on valueDiff (`MAX_RESIGNING_VALUE_DIFF`) only helps the very best. Then
the `dv < 0` value check and the tax-rank rule apply. Result: talent leaves good teams (League Parity's diagnosis in
`native-features.md` found the opposite problem, good teams keeping their good players — worth re-checking with that script
after any change here).
Proposal: drop the −3 to about −1 for players in the team's top 3 by value (or scale it by `1 − loyalty`), and model RFA
(new features) so rookie-scale players stay at ~70%. Measure with this script (`resign` block). Effort S; risk: parity
(`src/test/parity`), FA pool quality drops.

### 4. No player choice in AI signings; doc claims otherwise (High for realism)

Evidence: `freeAgents/autoSign.ts` / `getBest.ts` never call `moodInfo`; `docs/player-traits.md:89`.
Proposal: a daily "offers" pass: each interested AI team (the same selection `market.ts` already computes for the Free
Agents page _Market_ column) makes an offer; the FA picks the best by `amount × moodFactor(team)` (mood components: facilities,
team performance with money-vs-winning, hype, market size), with the user's offer competing on the same scale. A simpler
first step: when 2+ teams pick the same FA on the same day, he chooses by mood instead of shuffled team order. Fix the doc
line now. Effort L (S for the doc); risk: more uncertainty for user signings — keep the user's "willing" logic as-is.

### 5. Wait-out-free-agency exploit (High for balance)

Evidence: `moodInfo.ts:125` (+1/3 per day, capped +10 at 30 days ≈ probWilling from ~5% to >95%), decay above, AI signing
rate ≤ 1 per team per day at 25% (`autoSign.ts:154`). Measured: day 6–24 signings at 0.10–0.76 of the opening ask.
Proposal: cap the days bonus at +4 and make it apply to _willingness_ only for asks ≥ his market value; stop the
regular-season 35%/day decay for top-100 players (see #2); optionally, "player is waiting for a better offer" text on the
negotiation screen. Effort S; risk: fewer late bargains for the user (intended).

### 6. No cap holds (Medium)

Evidence: `getPayrollSeason.ts` (phase ≥ RESIGN_PLAYERS → next season's payroll, expiring deals excluded);
`accept.ts:145` (`birdException = negotiation.resigning && soft cap`, no Bird-years check).
Proposal: during RESIGN_PLAYERS and FA, count a cap hold for each of the team's own unsigned expiring players (NBA: 120–300%
of prior salary, simplified to `max(prior salary × 1.5, his demand)` until renounced or signed elsewhere), with a "renounce"
button in the re-signing list; Bird rights only after 2+ seasons with the team (Early Bird 175%, Non-Bird 120% of prior
salary). AI: renounce anyone it doesn't intend to re-sign. Effort M; risk: AI cap space at FA start drops — re-run this script.

### 7. AI pays sticker price; AI terms are free (Medium)

Evidence: user's price `contractAmount *= bound(1 + 0.5·(−sum)/10, 1, 1.5)` (`moodInfo.ts:162`); AI signs at
`getContractDemand(p)` (`autoSign.ts`). AI terms from `pickAiContractTerms` (`options.ts:269`) applied in `sign.ts:65` with
no price change; the user pays +10% for a team option and the per-season premium for partial guarantees.
Proposal: price AI terms with the same `applyTermsToAmount` (`extension.ts:181`); apply the mood multiplier (team-specific)
to AI offers once #3 exists. Effort S; risk low.

### 8. Contract length ignores age (Medium)

Evidence: `getExpiration` (`normalizeContractDemands.ts:20`): `1 + 0.001629a² − 0.003661a·ovr + 0.002178ovr²` →
age 33/ovr 70: 5 yrs; age 30/ovr 60: 4; age 24/ovr 50: 3. Measured asks: 34-year-old 5 yrs (2025), 38-year-old 4 yrs (2029).
Proposal: cap years at `max(1, 36 − age)` for AI-signed deals (and in demands), plus career-aging awareness (`careerAging.ts`
already knows decline ages). Effort S; risk low.

### 9. Pay vs production (Medium)

Evidence: $/WS table; rookie $/WS > vet $/WS from 2028; 84–88 minimum deals.
Notes: rookie scale is set by `rookieSalaries` and doesn't follow the deflating vet market (#1), so rookies look expensive
because vets got cheap. Fixing #1 mostly fixes this. Add `$/VORP` by contract type to the Contract Value page (`ContractValue.tsx`)
as a league-wide reference row.

### 10. Performance (Low–Medium)

Re-signing phase start grows with league age (2.1 → 5.8 s): profile `newPhaseResignPlayers` — `valueChangeCalculator.evaluate`
runs once per expiring AI player even when the decision is already forced (draft picks, `mood.willing === false`, luxury-tax
rank rule). Order the cheap checks first (it already does for tax), and skip `evaluate` for players whose `skipBadPlayer` draw
would reject them anyway. The preseason phase cost is outside this audit (progression).

### Unrest volume (Low)

Holdouts need mood ≤ −3, paid < 1/1.5 of market, 2+ seasons left, 20% roll (`unrest.ts:30–32`); with deflated market values
(#1) almost nobody is "underpaid". Trade requests: top-15% stars at mood ≤ −5, 25% weekly. NBA: 2–5 public trade requests a
season, holdouts ~1. Volumes are realistic-ish but will rise when #1 is fixed — re-measure before tuning.

## Other items

| Item                                                                                   | Evidence                                                          | Severity | Proposal                                                                                                                                                                       | Effort | Risk                      |
| -------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ | ------------------------- |
| AI only signs one FA per team per day, 75% skip                                        | `autoSign.ts:154–166`                                             | Low      | Fine for pacing; keep but see #2 for the last days                                                                                                                             | –      | –                         |
| `getBest` takes the first FA that fits, no price check                                 | `getBest.ts:132–162`                                              | Medium   | Compare `value` gained vs `amount` (value per dollar vs the team's current marginal player); stops a contender spending its whole space on a slightly-better-than-bench player | M      | AI behaviour change, tune |
| Minimum-contract FAs signed only with ≥3 open spots                                    | `getBest.ts:145`                                                  | Low      | Allow when the FA beats the team's worst player by value (then release the worst)                                                                                              | S      | roster churn              |
| Negative contract hack                                                                 | `player/sign.ts:71` ("#1 pick has a massively negative contract") | Low      | Find the source (rookie scale with odd settings) and assert in tests                                                                                                           | S      | –                         |
| `genContract` is still the base for new-league contracts with `×1.7` basketball factor | `genContract.ts:27,51`                                            | Low      | New leagues start with 7 tax teams and a $217M payroll; trim initial payrolls to ≤ 2nd apron                                                                                   | S      | –                         |
| Rosters over 15 until the first game                                                   | invariants                                                        | Low      | Run AI `checkRosterSizes("other")` at `newPhase(REGULAR_SEASON)` and end of FA                                                                                                 | S      | –                         |
| AI re-sign tax rule is rank-based only                                                 | `newPhaseResignPlayers.ts:68,140`                                 | Low      | Also allow when the player's value per dollar is better than what the space buys in FA                                                                                         | M      | more tax teams            |
| Max contract is one tier (33% of cap)                                                  | `defaultGameAttributes.ts` `maxContract`                          | Medium   | Tiered max by service years (25/30/35%) — see new features                                                                                                                     | M      | –                         |

## UI / UX

- **Negotiation screen**: shows the mood-adjusted ask and (with exceptions) which exception a row uses — good. Missing: the
  player's _market value_ ("AI teams would pay ~$X", already computed by `options.estimateMarketValue` and the FA _Market_
  column) and the number of days until his ask drops / the willingness trend. Show "Asks $X (market $Y, mood +Z%)".
- **Contract value hints**: the Contract Value page exists (`ContractValue.tsx`); add a "fair salary" column (value-based,
  league-calibrated) on Free Agents and Upcoming Free Agents so overpay/underpay is visible before signing.
- **No cap sheet page**: payroll by season, options, guarantees, dead money (owed released contracts), exceptions left,
  apron distances, cap holds (after #5). Today this is spread across Team Finances, Roster and the negotiation window.
  See new features.
- Free Agents page: a "days in free agency" column would explain why asks are dropping.

## New feature ideas

- **Cap sheet page** (`/l/:lid/cap_sheet/:abbrev`): 5-season grid of every contract with option/guarantee/extension markers,
  dead money rows from `getOwedContracts`, exceptions (`getAvailableCapExceptions`), cap/tax/apron lines, and what-if (decline
  option, release with stretch). Effort M, all data exists.
- **Cap holds + Bird rights tiers + renounce** (#5). Effort M.
- **Restricted free agency / qualifying offers**: rookie-scale players finishing year 4 can get a QO (team keeps the right to
  match for N days in FA). AI matching rule: match if `value per dollar ≥ threshold`. Big realism gain for rookie second
  contracts. Effort L.
- **Rookie-scale extensions with the "Rose rule"/supermax**: tiered max by years of service (25/30/35% of cap), 35% for
  All-NBA/MVP-eligible veterans re-signing with their team. Partly fixes #1 for the very top. Effort M.
- **Sign-and-trade**: a re-signing negotiation whose contract is immediately part of a trade (receiving team must be under the
  1st apron, hard-capped after). Effort L.
- **Two-way contracts**: 2–3 extra slots, minimum-scale pay, limited games; pairs well with draft-and-stash and hardship.
  Effort L.
- **Buyout market**: after the trade deadline, AI rebuilders buy out veterans (partial guarantee settled), who then sign for
  the minimum with contenders (career-aging ring chasers already exist). Effort M.
- **Agent personalities**: a hidden per-player agent trait (hard-liner vs quick-close) that sets how fast demands drop and
  how many days he waits for offers; addresses #4 without global tuning. Effort M.
- **Offer sheets / competing offers inbox** for the user (#3): see AI offers on a FA and choose to beat them. Effort L.
- **Trade exceptions (TPE)** from uneven trades, used by AI contenders. Effort M.

## Re-sign rates by player quality (seed 2, 4 offseasons, 2025–2028)

Expiring contracts snapshotted after the draft, before `newPhase(RESIGN_PLAYERS)` (where AI teams decide); "re-signed" = same
team at the start of free agency. Rank = league-wide value rank among rostered players.

| Rank                             | expiring | re-signed | rate | median raise (new/old) | median years |
| -------------------------------- | -------- | --------- | ---- | ---------------------- | ------------ |
| top 30                           | 16       | 4         | 0.25 | 1.4–13.8× (rookies)    | 5            |
| 31–100                           | 41       | 16        | 0.39 | 1.2–3.0×               | 3–4          |
| 101–250                          | 114      | 51        | 0.45 | 0.9–1.5×               | 2–3          |
| 251+                             | 335      | 125       | 0.37 | 0.5–1.0×               | 2            |
| expiring rookie deals (any rank) | 91       | 33        | 0.36 |                        |              |

Small samples for the top 30 (3–6 a season), but every season is ≤ 0.67 and three of four are ≤ 0.17. Seed 2 also had more
max-tier deals (3–5 at ≥ $49.5M, 18–20 at ≥ 25% of the cap) than seed 1, but the same aged top-FA pattern.
