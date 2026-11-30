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
