# Trades and trade AI audit

Audit only. No game code was changed. Two measurement scripts were added (both skipped unless an env var is set):

- `src/worker/core/trade/tradeAudit.script.test.ts` (`TRADE_AUDIT=1`): a default spectator league (every core feature on, seed 1) played day by day for 5 seasons. It logs every trade event: phase, day, each side's strategy and win%, assets, player value, age, contract and injury. It also logs realized regular-season WS/VORP for the receiving team over the next 3 seasons, plus a roster-size invariant after each day.
- `src/worker/core/trade/tradeExploits.script.test.ts` (`TRADE_EXPLOITS=1`): a fresh default league with the user on tid 0, at the start of the regular season. It probes how the 29 AI teams value classic user exploits through `ValueChangeCalculator` and `makeItWork`.

Caveats: this is one seed, a single 5-season league with 91 trades, on a shared machine that is short on memory (the first 6-season run was OOM-killed). Treat the numbers as directional. NBA comparisons are approximate and from memory. Trades made in the last 1–2 seasons have truncated realized WS.

## Top 10

| #   | Item                                                                                                                                                                                  | Severity              | Effort |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | ------ |
| 1   | AI-to-AI trades leave rosters over the maximum during the season (15 of 91 trades, up to 18 players). The next day's auto-release creates dead money                                  | High                  | S      |
| 2   | Protections on the user's picks are priced at ~0: a top-3 or top-10 protected future 1st is worth the same to the AI as an unprotected one, so you can protect for free and then tank | High (exploit)        | M      |
| 3   | No deadline behaviour: in-season trades are spread evenly over the pre-deadline window, with no deadline-week spike                                                                   | Medium-High (realism) | S–M    |
| 4   | Stars are never traded: 0 trades in 5 seasons moved a player with value ≥ 65. The largest player value moved was 63.8 (median of per-trade max: 52.5)                                 | Medium-High (realism) | M      |
| 5   | Trading Block (stock `getOffers`) returns offers that break cap or roster rules (76% for a star-for-quantity request). They are shown flagged instead of repaired                     | Medium                | S      |
| 6   | 2-for-1 consolidation: 45% of AI teams give their best player (avg value 65.8) for two 63s. Roster spots cost nothing and the star premium is only ~10% of value (EXPONENT 7)         | Medium (exploit)      | M      |
| 7   | Injury discount is applied to value before the ^7. A 40-game injury cuts trade value by ~91% (9.45 → 0.81), with no regard to contract length or games left                           | Medium                | S      |
| 8   | 3-team AI trades (`processMultiAi`) run leg by leg with no atomicity, and skip the parity and realistic-salary checks that 2-team trades get                                          | Medium (robustness)   | S      |
| 9   | Trades are dominated by rebuilders (78% of trade sides) and volume falls 20 → 12 per season, because random trades fade (15 → 1). NBA is ~35–45 per season                            | Medium                | M      |
| 10  | Traded players can be flipped at once (7 re-trades within the same phase). Signed players are untradable for only 14 games (NBA: ~25–30 games, longer for re-signs with raises)       | Low-Medium            | S      |

## Key numbers (seed 1, 5 seasons, default settings, spectator)

- **Trades per season:** 20, 25, 18, 16, 12 (91 total, ~18/season). Phases: 47 regular season, 32 free agency, 12 draft. NBA reference (approx.): ~35–45 trades a season including the offseason, with a big concentration in deadline week and around the draft.
- **Assets moved:** 208 players and 118 picks (82 of them firsts). Firsts by years out: current 33, +1 15, +2 12, +3 17. Conditions on 12 picks (protections plus 2 swaps), about 10% of picks.
- **Kinds:** 50 need-driven (notes), 8 three-team (as 2-team legs), 41 random (`attempt`). Random trades fall from 15 to 1 over the run.
- **Buyers and sellers:** contenders were 40 of 182 trade sides. Net, they gave 29 picks, got older players (mean age 29.1 in vs 27.1 out) and gained +25.7 WS3. Rebuilders did the reverse. The direction is right, but contenders trade too rarely.
- **Timing:** regular-season trades by tenth of the pre-deadline window (deadline at 0.6 of the season): 5, 6, 2, 9, 6, 5, 3, 2, 3, 6. This is flat. `isDeadlineWindow` (aiNeeds.ts:53) only opens buyer/seller need trades from 0.35 of the season, and only half of the attempts are need attempts.
- **Value balance:** the sum of player value per side differs by 52 on average (mean absolute value), because picks carry the rest. Correlation of (value got − value given) with realized (WS3 got − WS3 given) is 0.28. Realized WS3 gap per trade: mean 3.8, median 1.75. Most AI-AI trades are small and roughly even, with few blowouts.
- **Salary:** of the 50 sides taking on more salary than they sent, the median ratio was 1.43, and 17 took more than 2x (under-cap absorptions). No cap-rule violation could be detected; `summary()` gates every path. Rosters are not gated (item 1).
- **Stars:** 0 trades moved a value ≥ 65 player. Value ≥ 65 is used as the "star" line; that it is roughly top-25 league-wide was not verified in this run.
- **Injured players moved:** 3 (more than 10 games out).
- **Re-acquisitions by a former team:** 0. Players traded more than once: 42 of 161. Re-traded in the same season and phase: 7.

Exploit probe (fresh league, user tid 0, start of regular season, averaged over 29 AI teams):

- Unprotected, top-10 and top-3 protected values of the user's 1sts (dv units): 2025 0.12 / 0.12 / 0.12, 2026 0.10 / 0.10 / 0.10, 2027 0.16 / 0.15 / 0.16, 2028 0.09 / 0.09 / 0.09. Swap rights: 0. For reference, the user's #5 player (value 56, 26 years old, $12.7M) is worth 0.75 and the #8 (54, $27.9M) is worth 0.42. An unprotected user 1st is therefore worth less than a 54-value rotation player.
- Star for quantity (user's best, value 63.8, age 34, through `makeItWork` with the user side held constant): the AI adds on average 6 assets (2.7 picks). 76% of the resulting packages carry a `summary` warning (cap or roster). The user's own dv is −3.7 on average, so this is not an exploit, but the offers are mostly unusable.
- Consolidation: the user's #2 and #3 (63.5 and 63.4) for each AI team's best player: 13 of 29 teams accept. Targets accepted go up to 66.2.
- Injury: the AI receiving the user's #2 player for nothing gives dv 9.45 healthy, 0.81 with 40 games out and 0.37 with 70 games out. For contenders: 7.1 → 0.77.

## Bugs

### B1. AI-to-AI trades exceed the maximum roster size in season (High, S)

- Evidence: 15 of 91 trades left a team at 16–18 players at the end of the day (tradeAudit invariant), e.g. "Trade request granted … Boston" sent 5 players for 1. `summary.ts` has no roster check for 2-team trades, and `betweenAiTeams.attempt` / `needAttempt` only check `tradeSummary.warning`. `checkRosterSizes.ts:167` then auto-drops the lowest-value players. Those released contracts become dead money and players are waived for no reason. The 3-team path (`summaryMulti`) already enforces roster size in season.
- Proposal: in the AI paths, reject (or let `makeItWork` stop adding players) when either roster would exceed `maxRosterSize` during REGULAR_SEASON, or fall below `minRosterSize`. Reuse the 3-team check. For need trades the seller could add a pick instead of a third or fourth filler player.
- Risk: low. Trade volume drops slightly, which is offset by item 9.

### B2. `processMultiAi` is not atomic and skips the 2-team gates (Medium, S)

- Evidence: betweenAiTeams.ts:840–844 calls `processTrade` per leg. `runAiTradesSafely` swallows errors, so an exception in leg 2 leaves leg 1 executed: a half trade, with a seller who gave a player for nothing. The multi branch (betweenAiTeams.ts:874–877) also skips `realisticSalaryMatchOk` and `parityTradeOk`, which both gate the 2-team branch.
- Proposal: validate every leg before executing (assets still owned, summaryMulti), run the parity and salary checks on the team flows, and on error undo the earlier legs (processTrade already builds undo info) or process all legs in one cache transaction.
- Risk: low.

### B3. `makeItWork` recursion drops `lookingFor` (Low, S)

- Evidence: makeItWork.ts, in the `initialSign === -1 && dv > 0` branch, the recursive `makeItWork(newTeams, {...})` omits `lookingFor`. The balancing pass of a Trading Block search therefore ignores the "positions/skills/picks" filter the user asked for.
- Proposal: pass `lookingFor` through, or deliberately pass `undefined` with a comment explaining why.

### B4. `processTrade` trusts its caller on ownership (Low, S)

- Evidence: processTrade.ts:155–170 moves any listed pid to `tids[k]` without checking `p.tid === tids[j]`. Pick ownership is only checked in undo (line 434). User paths go through `updatePlayers` and offers are pruned (`pruneAiOffers`), so the gap is defensive only. A stale or mis-built AI trade could still move a third team's player or pick.
- Proposal: assert ownership (or stash ownership) at the top of `processTrade`, and throw. That gives "no asset traded twice" an invariant at the single choke point.

### B5. The random-trade initiator may lose up to 15 value units (Medium with realisticEconomy off, S)

- Evidence: betweenAiTeams.ts:259–268. Only `|dv2| > 15` is rejected, while the partner just needs dv > 0. With `realisticEconomy` off, the initiating AI team can make clearly bad trades. With it on, `FAIR_TRADE_MIN_DV = -2` applies.
- Proposal: use the −2 floor everywhere (keep 15 only as a "weird trade" guard), or scale it by GM `risk`.

## AI decision quality and realism

### R1. Pick protections are free for user picks (High exploit, M)

- Evidence: probe E. Top-3 and top-10 protections on all four user 1sts change AI value by at most 0.01. User picks are projected toward the 75th percentile slot, plus a further penalty of `numPicksPerRound / 3.5 × difficulty` (ValueChangeCalculator.ts:629–676). The slot distribution therefore puts ~0 mass in the top 10, and a protection costs nothing. A user can protect every outgoing 1st and then tank.
- Proposal: price protections from a team-quality distribution that the user controls: a wide, roughly uniform prior for user picks 2+ years out, rather than the shifted point estimate. Alternatively, add a floor so that a top-N protection costs at least N/numPicks × the pick's lottery value.
- Risk: user picks get slightly more valuable when unprotected. Keep the pessimistic projection for the unprotected value only.

### R2. No trade-deadline surge (Medium-High realism, S–M)

- Evidence: the flat decile histogram above. `NEED_ATTEMPT_SHARE = 0.5` and `aiTradesFactor` are constant per day. In the NBA, roughly half of in-season trades happen in the final ~week before the deadline (approx.).
- Proposal: multiply the number of attempts by a ramp, for example 1x until 2 weeks out, then 2–4x, with buyer/seller kinds weighted up. Add a "deadline day" news digest (see F2). Cheap, and `aiTradesFactor` stays the global knob.

### R3. Stars never move (Medium-High realism, M)

- Evidence: 0 trades with value ≥ 65 in 5 seasons (the threshold's league rank was not verified). `attempt` picks the asset `choice(players, p => p.value)` (linear weight). With EXPONENT 7, star value dwarfs most packages, and `|dv2| > 15` rejects the big ones. Trade-request trades are the only star path, and requesters are rare.
- Proposal: add a "star available" need kind. A rebuilding or unhappy team with a top-30 player shops him to contenders, which package 2–3 good players plus firsts, run with `holdUserConstant` and a larger `maxAssetsToAdd`. Target ~1–3 all-star-level trades a season.

### R4. 2-for-1 consolidation has no roster-spot cost (Medium exploit, M)

- Evidence: probe B, 13 of 29 teams accept. `sumValues` only adds per-asset trade values (ValueChangeCalculator.ts:1513). Taking two players for one costs nothing for the open roster spot or for the replacement-level player who gets cut.
- Proposal: in `evaluateInternal`, when the receiving team's roster would exceed its target, subtract the trade value of the players it would have to release (lowest values). Optionally add a small consolidation premium for the side that gets the single best player.

### R5. Injury discount too harsh and unaware of context (Medium, S)

- Evidence: probe D. The discount is applied to value (ValueChangeCalculator.ts:1597–1610) and then raised to the 7th power, so 40% off value means about 97% off trade value. It ignores contract years left and whether the injury ends this season or eats into the next. An AI team will also never take an injured player as salary filler, which NBA teams do constantly.
- Proposal: discount trade value (after the exponent), not value. Use the share of the remaining contract that is lost, `gamesRemaining / (gamesLeftThisSeason + numGames × yearsLeft)`. Contenders weight this season more.

### R6. Rebuilders dominate, contenders are passive, and volume decays (Medium, M)

- Evidence: contenders were 22% of trade sides. Trades fell 20 → 12 a season while random trades fell 15 → 1. The decline was not root-caused; likely causes are fewer viable `makeItWork` matches as rosters age into strategy extremes, and more trades being rejected by parity/salary gates.
- Proposal: log `needAttempt` failure reasons (the `failures` array already exists) in a long run and tune. Weight buyer selection by strategy as well as winp. Consider letting `attempt` choose a partner with the complementary strategy 50% of the time.

### R7. Gaps in trade restrictions (Low-Medium, S)

- Evidence: signed players are untradable for `0.17 × numGames` = 14 games (player/sign.ts:39); the NBA equivalent is ~Dec 15, or ~25–30 games for offseason signings. Traded players have no restriction (processTrade.ts:181, commented out), so the AI flipped 7 players within the same phase. Re-acquiring a traded player has no cooldown (none was observed in the AI run, but users can do it freely).
- Proposal: base signing untradability on the calendar (until a date or N% of the season) and make it longer for re-signs with big raises. Add a 2-month aggregation rule for just-traded players, or simply forbid re-trading within N days. Add a 1-year "can't re-acquire" rule for players a team traded away (setting, default on).

### R8. Salary filler and dumps

- No measured issues with cap compliance. Dumps where the receiving team "gives nothing back" depend on `capSpace`. The dump probe was inconclusive: it picked a cheap low-value player who was positive value, so bad-contract dumps were not measured. A follow-up should pick the worst contract by contract value. That belongs with the FA/contracts audit for contract valuation itself.

## Explanations, UI and UX

- **U1. Trading Block offers with warnings** (Medium, S). Stock `getOffers` (api/index.ts:2698) does not filter or repair offers. The UI marks them red (TradingBlock/index.tsx:446–452). Reuse `makeAiOfferWork` (aiOffers.ts:251), which already retries with salary filler, then drop offers that remain invalid.
- **U2. Show why a protection is free or expensive.** The _Why?_ explanation lists terms per asset. Add the AI's projected slot range for each pick ("we expect this pick around #18–24") so R1 becomes visible, and fair.
- **U3. Trade Grader vs expectation.** Grades use realized WS only. The correlation of value at trade with realized WS was 0.28, so luck dominates. Add an "expected at the time" grade from the value change, and show "won vs expected" so a grade doesn't simply reward luck.
- **U4. Roster-overflow warning for the user** belongs on the Trade page before accepting, not after the next sim day blocks play.
- **U5. 3-team trades appear as 2 or 3 unrelated rows** in Transactions and the Trade Grader, because each leg is its own event. Link legs with a shared `multiId` so the summary shows the whole deal.

## Robustness invariants (status)

| Invariant                                             | Status                                                                                                                                                                                                                                                                                                                           |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No asset traded twice / ownership                     | Enforced by callers (`updatePlayers`, `pruneAiOffers`, fresh AI builds), not by `processTrade` (B4)                                                                                                                                                                                                                              |
| Roster limits after trade                             | **Violated** in 16% of AI-AI trades in season (B1)                                                                                                                                                                                                                                                                               |
| Cap rules                                             | `summary()` / `summaryMulti()` on every path. No violation observed                                                                                                                                                                                                                                                              |
| Picks with the right team after protections and swaps | `resolvePickConditionsPure` (draft/pickConditions.ts) resolves swaps before protections, and lapses swaps when the swapper no longer owns its own pick. In the run, all traded picks resolved to valid teams. Edge case not covered by tests: a swap right on a pick whose counterpart carries a protection owed to a third team |
| 3-team trades balanced                                | Each team's flow is checked (`dv ≥ 0`, seller ≥ −1), but legs are not atomic (B2)                                                                                                                                                                                                                                                |
| Trades in forbidden phases                            | AI trades only run from `play.ts` regular-season day ticks (AFTER_TRADE_DEADLINE is a separate phase) and from free agency days. User and offer paths gate on `tradingAllowedNow` / propose.ts:25. OK                                                                                                                            |

## Performance

- `ValueChangeCalculator` memoizes per-player and per-pick assets with identity stamps (`playerStamp`, ValueChangeCalculator.ts:482). That was the earlier perf work; the stamps cover value, injury, contract, ratings and stats rows. The AI loop uses `{ quick: true }` and invalidates by team after each trade.
- The `makeItWork` cost is O(assets × iterations) full evaluations, ~60 evaluations per added asset. A 5-season day-by-day spectator run took 695 s in total, sim included. Trade time was not isolated. If a deadline surge (R2) multiplies attempts, profile again: the cheapest win is pre-filtering assets by an upper bound on |dv| before full evaluation.

## New feature ideas

- **F1. Counter-offers with negotiation:** when the AI says no, it proposes one or two concrete counters (the existing `makeItWork` from both directions) and remembers the user's last offer. A small "patience" meter, driven by GM personality, ends talks after repeated lowballs.
- **F2. Trade deadline day event:** a live ticker on the last day ("Woj-style" news feed), with the R2 surge, rumor resolution and a dashboard recap of deadline winners and losers.
- **F3. Sign-and-trade** in RESIGN_PLAYERS/FREE_AGENCY: re-sign your own free agent at a contract he accepts and trade him immediately, under base-year compensation style salary rules. (The contract side is coordinated with the FA audit.)
- **F4. Pick-swap and protection builder:** a UI to compose protections and rollovers, with the AI's valuation shown live (with U2). This also makes R1 transparent.
- **F5. Trade value chart:** a league page that ranks every player and pick by the AI's trade value for a chosen team. It reuses `explain()` and makes the AI's math learnable.
- **F6. AI-initiated calls with reasons:** this exists as Trade Offers. Extend it with "we need a C because X is injured", using `aiNeeds` plus injury and depth context.
- **F7. Trade exceptions (TPE):** a team sending out more salary than it takes back keeps a 1-year exception it can use to absorb a player later. This would make dumps and 3-team trades more natural.
- **F8. Untouchables and asking prices:** the AI marks 1–2 franchise players as untouchable (with a reason) unless overwhelmed, and the Trade Market shows an "asking price" band per player.

## How to reproduce

```
TRADE_AUDIT=1 TRADE_AUDIT_SEASONS=5 TRADE_AUDIT_OUT=/path/trades.json NODE_OPTIONS=--max-old-space-size=2200 \
  node_modules/.bin/vitest run --project basketball src/worker/core/trade/tradeAudit.script.test.ts
TRADE_EXPLOITS=1 TRADE_EXPLOITS_OUT=/path/ex.json \
  node_modules/.bin/vitest run --project basketball src/worker/core/trade/tradeExploits.script.test.ts
```

The trade audit writes the JSON after every season, so a run that is cut short still leaves data.

## Applied (2026-11)

All items above were implemented; see docs/native-features.md, _Trades audit changes (2026-11)_, for the mechanics and code paths. Measured with the same two scripts (now also recording the deadline day, the top-25 value line and AI trade attempt outcomes), default spectator leagues, 2 seeds × 4 seasons each, before = the commit before these changes. Two after-runs of seed 1 were OOM-killed by other processes on the machine (their partial seasons are not used). Treat these as directional: 2 seeds, 8 league-seasons per side.

| Metric (seeds 1 and 2, 4 seasons each)      | Before                        | After                                          |
| ------------------------------------------- | ----------------------------- | ---------------------------------------------- |
| Trades per season                           | 20, 25, 18, 16 / 9, 7, 14, 14 | 30, 27, 23, 25 / 30, 14, 28, 25                |
| Regular-season trades in deadline week      | 7% / 11%                      | 40% / 38%                                      |
| Last tenth of the pre-deadline window       | 6 of 43 / 4 of 28             | 41 of 81 / 30 of 71                            |
| Trades moving a value ≥ 65 player (top ~25) | 0 / 0                         | 4 / 3 (incl. 3 "Blockbuster" star-shop trades) |
| Rosters over the maximum after an AI trade  | 12 / 9                        | 0 / 0                                          |
| Same-phase re-trades of a player            | 7 / 4                         | 0 / 0                                          |
| Contender share of trade sides              | 0.20 / 0.31                   | 0.36 / 0.40                                    |
| corr(value got − given, realized WS3 diff)  | 0.42 / 0.44                   | 0.36 / 0.05                                    |

Exploit probes (fresh league, user tid 0, 29 AI teams):

| Probe                                                                               | Before                                                         | After                                                          |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------- | -------------------------------------------------------------- |
| User 1sts, unprotected / top-10 / top-3 protected (2025, 2026, 2027, 2028)          | 0.12/0.12/0.12, 0.10/0.10/0.10, 0.16/0.15/0.16, 0.09/0.09/0.09 | 0.12/0.06/0.08, 0.10/0.04/0.07, 0.16/0.04/0.06, 0.09/0.02/0.03 |
| Trading Block offers for the user's best player: offers / with a rule warning       | 29 / 76%                                                       | 6–9 / 0%                                                       |
| Consolidation (2 × 63.5 for each team's best): accept, all / clearly better targets | 45% / 20%                                                      | 34% / 10%                                                      |
| Injured #2 player (value 63.5), dv healthy / 40 games / 70 games                    | 9.45 / 0.81 / 0.37                                             | 9.45 / 7.22 / 5.55 (contenders, 40 games: 0.77 → 4.75)         |
| Bad contract (league's worst: value 59, $50M through 2027) taken for free           | 100%                                                           | 100% (unchanged, see below)                                    |
| Synthetic bad contract (value 49, 60% of max × 3 seasons): alone / with a 1st       | 0% / 59%                                                       | 0% / 59%                                                       |

Status per item, honestly:

- **1 Roster limits — done.** 0 violations in 8 league-seasons (21 before). Also on AI offers, the Trading Block and AI-AI 3-team trades; the Trade page blocks AI teams going over in season and notes it for the user (U4).
- **2 Protections priced — done.** A top-10 protection now costs 50–80% of a user pick's value, top-3 33–67%, growing with years out. Partial: the unprotected user pick is still worth very little (0.1 dv, the stock pessimistic projection was kept on purpose), so the absolute cost of a protection is small; the exploit is closed in relative terms.
- **3 Deadline surge — done, slightly short of target.** ~39% of regular-season trades in deadline week (target ~50%); attempts there are 8–20× but success drops as the market thins.
- **4 Stars move — done.** 7 trades of value ≥ 65 players in 8 league-seasons (0 before), about 1 a season. The largest moved is still ~67 (no top-10 players moved).
- **5 Trading Block — done.** No offer with a warning; fewer offers (only valid ones). The probe's raw `makeItWork` path (no repair) still shows warnings, as expected.
- **6 Consolidation — done (moderate).** Clearly-better targets accepted 10% (20% before). Roster-spot cost only bites when the roster would overflow.
- **7 Injury — done.**
- **8 Atomic 3-team trades — done.** Validation, roster limits, parity, rollback with undo; no rollback happened in the runs (multi.done 6).
- **9 Volume and contenders — mostly done.** 23–30 trades a season except one season at 14 (seed 2, 2026); contenders 36–40% of sides. The fade's main cause was salary-cap failures of random trades (about half of random attempts); they now get one salary-repair retry. Buyers also lack salary filler less (veterans out of the rotation can be filler), but `noSalaryFiller` is still the most common need-trade failure.
- **10 Trade restrictions — done** (Trade Restrictions setting, on for new leagues). 0 same-phase re-trades.
- **B2–B5 — done** (`processMultiAi`, `lookingFor` passed through, `assertOwnership`, −2 floor everywhere with a relative "weird trade" guard).
- **Realized fairness:** the correlation of value balance with realized WS fell on seed 2 (0.05). With more and bigger trades (stars, picks) and only 1–3 seasons of outcomes it is noisy; not a regression we could pin down. The Trade Grader's new _Expected_ grade (U3) makes this visible per trade.
- **R8 bad contracts:** the AI still takes the league's worst real contract (a 59-value player at the max) for free in every probe: its trade value outweighs the contract under the current contract weights (0.5 for contenders). Left to the FA/contracts audit (contract valuation); a truly bad contract (value 49 at 60% of the max) is refused unless a 1st comes with it (59%).
- **UI/UX:** U1 done (via #5), U2 done (pick range and tank-aware note in _Why?_, live price next to protections), U3 done (Expected / vs Exp columns; only trades made from now on), U4 done, U5 done (`multiId`, _multi_ badge, legs linked on Trade Summary; Transactions rows are still one per leg).
- **New features:** F1 counter-offers and patience, F2 deadline recap, F3 sign-and-trade (re-signing phase only, not free agency), F4 live protection price on the Trade page (the existing protection editor; no separate builder page), F5 Trade Value Chart, F6 offer reasons (injury / depth / race), F7 trade exceptions, F8 untouchables (Trade page, chart, valuation; the Trade Market's asking-price band was left as the existing tiers). All behind League Extras toggles.

Raw outputs: per-season JSON from `tradeAudit.script.test.ts` (rewritten after every season) and the probe JSON, regenerated with the commands above.
