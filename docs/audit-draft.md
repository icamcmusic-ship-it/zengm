# Draft and draft lottery audit

Scope: the draft lottery (`draft/genOrder.ts`, `draft/draftLottery.ts`, `getTeamsByRound.ts`, `divideChancesOverTiedTeams.ts`),
pick protections and swaps (`draft/pickConditions.ts`), draft picks (`genPicks.ts`), the AI draft (`runPicks.ts`, `draftDecision*.ts`,
`draftNightTrades.ts`, `mockDraft.ts`), contracts at the draft (`selectPlayer.ts`, `getRookieSalaries.ts`), draft-and-stash
(`draftStash/index.ts`, `common/draftStash.ts`), and the draft UI (`ui/views/Draft/*`, `DraftLottery*.tsx`, `DraftHistory*.tsx`,
`MockDraft.tsx`). The audit itself changed no game code; its recommendations were applied afterwards, see [Applied](#applied-2026-11-30)
at the end (status per item, before/after numbers, partials).

NBA/NHL/MLB reference numbers are approximate, from memory.

Measurement scripts (skipped unless their env var is set):

- `src/worker/core/draft/lotteryOdds.script.test.ts` (`LOTTERY_ODDS=1`): 100,000 lotteries per type through the pure `simLottery`.
- `src/worker/core/draft/draftAudit.script.test.ts` (`DRAFT_AUDIT=1 DRAFT_AUDIT_SEEDS=3`): seeded new leagues (30 teams, defaults),
  combine + outlets, `genOrder`, a full AI draft (`runPicks untilEnd`, spectator so the user's team drafts as AI), invariants, class
  shape, contracts, timing.
- Existing: `draftDecision.league.test.ts` (`RUN_DRAFT_DECISION=1`) measures reaches/BPA share over seeds.

Run with `node_modules/.bin/vitest run --project basketball --disableConsoleIntercept <file>` (console output is swallowed without
the flag).

## Top 10

| #   | Item                                                                                                                                                                                                              | Severity                             | Effort | Risk |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | ------ | ---- |
| 1   | AI draft, mock draft and user auto-draft all rank prospects by **true** `p.value`: scouting fog only applies to the user's eyes, and the Mock Draft page leaks the true order                                     | High (design/fairness)               | M      | M    |
| 2   | Draft-and-stash AI stashes 20-29 of 60 picks per draft (33-48%); NBA ~3-6                                                                                                                                         | High (realism, roster flow)          | S      | L    |
| 3   | Swap resolves before protection: a swap right on a protected pick can hand the swapper a pick that is then pulled back, costing him his own pick                                                                  | Medium (rare, but user-visible loss) | S      | L    |
| 4   | NHL 2021 lottery lacks the "move up at most 10 spots" rule (and NHL 2022's two-wins-in-five-years cap)                                                                                                            | Medium (rule fidelity)               | S      | L    |
| 5   | AI draft follows value too closely: top-10 picks' value ranks are 1-12, no top-5 prospect ever slid past #10 in 3 drafts; real drafts have slides and surprise picks                                              | Medium                               | M      | M    |
| 6   | Rookie scale: late-1st salaries are near the minimum (#30 = 1.47M, 1.2x min) while the NBA's #30 is ~2x min; R1 is 3 years with no team options (NBA 2+2)                                                         | Medium                               | S      | M    |
| 7   | `selectPlayer` indexes `getRookieSalaries()[pick-1 + numActiveTeams*(round-1)]` without a bound: after `numActiveTeams`/`numDraftRounds` change mid-draft, or for an out-of-range slot, the salary is `undefined` | Medium (robustness)                  | S      | L    |
| 8   | Draft class is only 70 prospects for 60 picks (7/6): 10 undrafted, best undrafted ranks 58-61 by value; little UDFA market and no "steal" variety                                                                 | Low-Medium                           | S      | M    |
| 9   | Pick-condition rollover silently extinguishes when next year's pick carries any other condition; the news text says "no longer own the pick", which is wrong                                                      | Low                                  | S      | L    |
| 10  | Draft-night move state (`draftNightTrades.ts` `moves` Map) and the draft lock live in worker memory: a reload mid-draft loses "traded up for X" context                                                           | Low                                  | S      | L    |

## Key numbers

### Lottery odds (100k simulations each, `simLottery`)

| type                           | seed 1 P(#1) | seed 1 top-N | seed 1 worst pick | last seed P(#1) | official (approx.)                         |
| ------------------------------ | ------------ | ------------ | ----------------- | --------------- | ------------------------------------------ |
| nba2019 (top 4)                | 13.8%        | 52.3%        | 5                 | 0.45% (14th)    | 14.0%, 52.1%, 5th; 14th 0.5%               |
| nba1994 (top 3)                | 25.0%        | 64.4%        | 4                 | 0.51%           | 25.0%, 64.3%, 4th; 14th 0.5%               |
| nhl2017 (top 3)                | 18.4%        | 49.2%        | 4                 | 1.0% (15th)     | 18.5%, ~49%                                |
| mlb2022 (top 6)                | 16.6%        | 81.1%        | 7                 | 0.22% (18th)    | 16.5%, ~81%                                |
| nba1990 (weights 14..1, top 3) | 13.4%        | 37.8%        | 4                 | 0.94%           | 1990-93 used 11 teams 11..1 (seed 1 16.7%) |

The chance tables (`genOrder.ts:97-135`) match the official tables, and the draws match them within Monte Carlo noise (±0.3 pp).
Drop limits come out right (nba2019 seed 1 never below 5th, seed 2 6th, ...). Sim speed ~1.2 µs per lottery. Ties: chances are
split across tied teams (`divideChancesOverTiedTeams`, as the NBA does, with the odd ball by coin flip), except cola and nba2027 which
handle ties themselves. `nba2027` restrictions and the top-12 guarantee are covered by `draftLottery.test.ts`.

### Full AI draft (3 seeded 30-team leagues, defaults)

|                                                 | seed 1                          | seed 2                          | seed 3                    |
| ----------------------------------------------- | ------------------------------- | ------------------------------- | ------------------------- |
| pool (age ≤19 / 20-21 / 22+)                    | 70 (35/27/8)                    | 70 (35/27/8)                    | 70 (35/27/8)              |
| value #1 / #5 / #30 / #60                       | 61.6 / 57.0 / 44.9 / 33.2       | 68.7 / 58.1 / 48.5 / 37.7       | 68.1 / 58.3 / 44.8 / 33.9 |
| pot #1 / #10 / #30                              | 74 / 63 / 54                    | 77 / 64 / 56                    | 78 / 65 / 55              |
| top-10 picks' value ranks                       | 1,2,6,4,3,10,9,8,7,5            | 1,5,2,3,4,12,7,11,6,8           | 1,2,5,3,4,9,6,10,8,7      |
| max 1st-round reach (value rank − pick)         | 5                               | 11                              | 5                         |
| drafted / undrafted / best undrafted value rank | 60 / 10 / 58                    | 60 / 10 / 61                    | 60 / 10 / 60              |
| stashed right after the draft                   | ~20                             | ~22                             | ~29                       |
| leftover picks this season / future picks       | 0 / 240                         | 0 / 240                         | 0 / 240                   |
| salary #1 / #30 / #31 / #60 (k$)                | 12500 / 1470 / (stashed) / 1200 | 12500 / 1470 / 1200 / (stashed) | 12500 / 1470 / – / –      |
| runPicks total (per pick)                       | 1528 ms (25)                    | 983 ms (16)                     | 894 ms (15)               |
| genOrder / combine+outlets                      | 17 / 67 ms                      | 5 / 23 ms                       | 8 / 39 ms                 |

Invariants held in all three: every slot used once, no player drafted twice, `p.tid === p.draft.tid` for all non-stashed draftees,
every non-stashed draftee has a rookie contract (`getContractSummary`), no leftover current-season picks, 4 future seasons × 2 rounds ×
30 teams = 240 future picks. Stashed draftees have tid −9 and no contract by design. The class is the same size and age mix in every
seed (70 = 60 × 7/6; 50% teenagers, 11% 22+), the "class shapes" vary the top (value #1 61.6-68.7).

Draft outcomes after the draft are in `docs/audit-progression.md` (picks 1-5: ~70% ever starter / ~26% ever top-24; 6-14: 57% / 11-16%,
below the NBA's ~20% star rate for mid picks; 2nd round 12% / 0-1%). Not repeated here.

## Bugs

### B1. Swap resolved before protection (`pickConditions.ts:35-90` then `:92-160`) — Medium

`resolvePickConditionsPure` executes every swap first, comparing `dp.pick < own.pick`, then applies protections. If a pick carries
both a swap right (team C) and a protection (for the original team A), and it lands inside the protection: C swaps its own later pick
for it, then the protection loop sees holder C ≠ A and `pick ≤ top`, and sends the pick back to A. C has given its own pick to B and got
only the rollover obligation. Whether the trade UI can ever stack both on one stored pick depends on `getConditionVariants` and on
"existing conditions can't change" (the swap right is attached to the other team's pick, so stacking through two trades looks
possible). Proposal: resolve protections first (a protected pick that returns to its original team voids swap rights on it, with a
"lapsed" note), then swaps; or refuse to add a swap to a pick with a protection. Add a pure test with both. Effort S, risk L.

### B2. NHL 2021 lottery rules incomplete (`genOrder.ts:118-125`, `draftLottery.ts:108`) — Medium

Only the chance table and 2 draws are implemented. The NHL since 2021 also caps a winner's jump at 10 spots (a team outside the
bottom 11 that wins moves up 10, and the next pick goes to the worst team) and, since 2022, a team can win at most twice in five years.
Our sim lets the 16th seed jump to #1 (P = 0.5%). Proposal: a `maxJump` option in `getLotteryInfo` honored by `simLottery` (the winner
takes slot max(1, seed−10)); the two-in-five cap from `draftLotteryResults` history. Same hook would serve the custom lottery
("max jump" setting). Effort S, risk L.

### B3. Rookie salary lookup unbounded (`selectPlayer.ts:96-104`) — Medium (robustness)

`rookieSalaries[i]!` with `i = pick-1 + numActiveTeams*(round-1)`. The table is built from the _current_ `numActiveTeams` and
`numDraftRounds`. A team disabled or added during the draft phase, or a God-Mode change of rounds while picks for the old count exist,
can put `i` out of range: the contract amount is `undefined`, the payroll becomes NaN. Proposal: clamp to the last entry (or
`minContract`) and log. Also `pickNum` in the news (`selectPlayer.ts:138-144`) uses the same formula and goes wrong the same way.
Effort S, risk L.

### B4. Rollover silently dropped (`pickConditions.ts:124-157`) — Low

`findFuture` requires next year's pick to have no protection and no swap of its own. If it has either (e.g. its swap right was traded
separately), the obligation is extinguished with the text "because the X no longer own the pick it would roll over to" — untrue.
Proposal: roll over onto it anyway when only a swap is attached (swap applies to whoever holds it), and give an accurate message when a
protection blocks it. Effort S, risk L.

### B5. Disabled team's traded picks deleted (`genPicks.ts:39-46`, `:126-131`) — Low

`doSeason` skips disabled teams, so a future pick originally of a team that gets disabled is not `keep` and is deleted, even when
another team owns it via trade. The owner loses the asset with no news. Proposal: on contraction, convert such picks (e.g. to the
owner's pick of the team that takes the slot, or compensation 2nd), or at least a news item. Effort S, risk L.

### B6. Draft-night move memory (`draftNightTrades.ts:131-133`) — Low

The per-pick "moved up for him" context and the per-draft AI trade counters live in a module Map keyed by lid/season/dpid. A reload in
the middle of the draft resets them: the AI can exceed `MAX_AI_TRADES_PER_DRAFT` (6) across a reload, and the Why loses the trade-up
context. Proposal: store the counter on `gameAttributes` (draft phase only) or recount from today's trade events. Effort S, risk L.

## Improvements

### I1. Fog of war for the AI and the mock draft (Top 1) — High

`runPicks.ts:276-282` scores by `decisions[i].score` built from `buildClassFacts` (`draftDecisionData.ts:120,178`: `p.value`), and user
teams on auto draft without a board use `Math.max(0, p.value)`. `mockDraft.ts:21-23` says it outright ("The true value, which the AI
drafts by"). Consequences:

- The Mock Draft page shows the true value order (lightly shuffled by need), so the user can read through his own scouts' fog. The fog
  guard (`prospectFogGuard.test.ts`) allows these reads as "the AI's own read by design".
- User auto draft (no board) picks by true value, better than the user himself can.
- Every AI team has the same perfect read: slides and steals come only from the need/fit factors (see I2).

Proposal: give each AI team a scouted value (`p.value` + per-team noise seeded by `tid|pid`, sd scaled by the team's scouting
budget/Scouting Director level, e.g. 2-5 value points), use it in `buildClassFacts` per team (cache the noise, not the facts), feed the
mock draft the _consensus_ (outlets/scout room) rather than true value, and make user auto draft use `valueFuzz`. Effort M, risk M
(AI draft quality drops a little by design; re-run `draftDecision.league.test.ts` measurement).

### I2. More realistic draft variance (Top 5) — Medium

Measured: top-10 picks are value ranks 1-12, top-3 always top-5, no top-5 value prospect past #10, max first-round reach 5-11. Real
NBA drafts (approx.): the consensus #1-3 go top-3 ~85% of the time, but ~1 top-10 consensus prospect per draft falls past 12, and ~2
top-10 picks per draft are "reaches" of 8+ consensus spots. Most of this comes from I1 (shared truth); after it, check the `** 69`
temperature in `runPicks.ts:281` and the `adjustmentCap` in `draftDecision.ts`. Target: mean |pick − consensus rank| in round 1 of ~3-4.
Effort M (with I1), risk M.

### I3. Stash rate (Top 2) — High

AI rule (`docs/native-features.md` Draft-and-stash, AI teams): stash any eligible pick outside the top 10 when roster is full or he is
4+ ovr below the 10th man. Almost every 2nd-rounder and late 1st is 4+ below the 10th man, so eligibility alone decides: ~20-29 of 60
draftees per draft went to tid −9 in our runs. The NBA stashes a handful per year (mostly 2nd-rounders, nearly never first-rounders
outside the 20s). Effects: fewer rookies on rosters and in Summer League/two-way pathways, more rights to lapse, more cheap 2nd-round
contracts unused. Proposal: cap AI stashes at 1 per team per draft, require round 2 (or pick ≥ 25), and prefer stashing only when he is
also ≥ 2 years younger than 22 or plays in a strong league. Measure again with `draftAudit.script.test.ts` (count tid −9). Effort S, risk L.

### I4. Rookie scale shape (Top 6) — Medium

`getRookieSalaries.ts`: #1 = 25% of max (12.5M with max 50M; NBA 2024 #1 ≈ 12-13M of a ~49M max, good), linear to half the excess by
pick 10 (`numActiveTeams/3`), then linear to the minimum at the end of round 1: #30 = 1.47M, #31+ = 1.2M (minimum). NBA (approx.): #10
≈ 5.5M, #20 ≈ 3.3M, #30 ≈ 2.4M (~2x min). Also first-round contracts are 3 seasons with no team options; the NBA's 2 guaranteed + 2
team options give teams a decision point that the game lacks. Proposal: exponential decay fitted to the NBA scale (`salary =
min + excess * exp(-k*(pick-1))`, k ≈ 0.075), and (separately) rookie team options for round 1 if team options exist in the contracts
module. Effort S (scale), M (options), risk M (cap balance).

### I5. Class size and undrafted pool (Top 8) — Low-Medium

`genPlayersWithoutSaving.ts:142-145`: class = rounds × teams × 7/6 = 70. After 60 picks, 10 remain; the best undrafted is value rank
58-61, so undrafted free agency is mostly scrubs. NBA: ~60 drafted from ~100+ serious prospects, and several undrafted players a year
earn two-way deals. Proposal: 1.5× (90) with the extra 20 drawn from the lower tail (scrub tier) plus a few late bloomers (`lateBloomer`
hint from `audit-progression.md`). Cost: more players simulated in college stats (measure with `classBench.script.test.ts`). Effort S,
risk M.

### I6. Lottery-night and news consistency — Low

The lottery runs once and the reveal is presentational (`common/lotteryNight.ts`), the news is logged in `genOrder` →
`logLotteryNightNews` without a notification. If pick conditions are resolved in the same `genOrder` call, the `draftPickCondition`
news (with a notification for the user, `pickConditions.ts:212`) can spoil the reveal before it finishes. Proposal: defer those
notifications until the reveal is done (or `showNotification: false` and mention them in the recap). Effort S, risk L.

### I7. Performance of the draft phase — Low

Fresh league: ~1 s for 60 AI picks (15-25 ms/pick: `buildTeamDraftContext` per pick + `decideDraft` over the whole pool; class facts
cached). Combine + outlets 20-70 ms, genOrder < 20 ms. In long leagues the per-pick cost grows only with roster/pool size, so the draft
itself stays flat; what grows is the on-demand Hall of Fame by slot (`worker/util/draftSlotHof.ts:22`: one `idb.merged.players.getAll`
per mature class on every open, ~O(seasons)) and Draft History (one class, fine). Proposal: memoize `getDraftSlotHof` per season (it
only changes after the HoF induction). Not measured in a 100-season league here: worth one run with `popModel`. Effort S, risk L.

### I8. Lottery generality — Low

- `nba1990` uses weights n..1 for all non-playoff teams; the real 1990-93 lottery had 11 teams (11..1), so seed 1 is 13.4% instead of
  16.7% with 14 teams. Fine as a "family", but the description could say so.
- A `maxJump`/`maxDrop` option for the custom lottery (B2) would let users model NHL 2021 and the 2019 NBA "drop at most 4" explicitly.
- `monteCarloLotteryProbs` (100k sims) runs on the UI path when exact probabilities are too slow; at ~1.2 µs per sim this is ~0.15 s,
  fine.

## Robustness and edge cases (checked)

- Fewer teams than lottery slots: `getLotteryChances` truncates/extends the chance table (`genOrder.ts:343-348`) and throws
  `NotEnoughTeamsError` when the first round is too small; nba2027 enforces a minimum of 6 lottery teams. Covered by tests.
- Expansion teams: `genPicks` gives a new team picks for future seasons, not during an ongoing draft (`ongoingDraft` guard); the
  expansion draft uses its own picks (`season: "expansion"`), kept separately.
- More rounds mid-league: `topUpDraftClasses({undersized: true})` adds prospects; fewer rounds delete the extra-round picks, including
  traded ones, without a news item (same as B5).
- No prospects left: `runPicks.ts:200-206` deletes the remaining picks and ends the draft. Correct, but the teams get no news about the
  forfeited picks (Low).
- Double click / already drafted: `selectPlayer` returns false when `canBeDrafted` fails; the lock `drafting` prevents re-entry.
- Rigged lottery (God Mode) with nba2027 restrictions falls back to unrestricted to avoid deadlocks (`draftLottery.ts:200-209`).
- Invariant checks we ran found no duplicate slots, no double draft, no orphan current picks.

## UI/UX

- **Draft room:** has a pick value chart and draft-night offers (`ui/views/Draft/DraftNightTrades.tsx`), stash only from player/roster
  pages ("not done" in the feature doc). Proposal: a _Stash_ action in the drafted-players table, and a "Trade up for this player"
  button on a prospect row that opens the offer flow targeting picks above (uses `getPickValueChart`).
- **Live board:** show "best available on your board" and "projected to go at your pick" (from the mock draft with consensus values,
  after I1) next to the clock.
- **Mock draft accuracy:** after each draft, show how many of the mock's top-14 were right (exact slot / within 3), stored per season,
  so users learn how much to trust it. With I1 in place this becomes a meaningful number instead of a leak.
- **Lottery page:** add the "max drop"/"max jump" of each seed to the odds table (worst pick column above).

## New feature ideas

1. **Per-team scouting boards for the AI** (I1) with "big board leaks" in the outlets: a reporter's report that team X loves player Y,
   true 60% of the time.
2. **Draft-day promises and workouts:** a prospect can refuse to work out for a team / ask for a promise; promises shape AI picks and
   mood after the draft.
3. **Rookie team options** for first-rounders (years 3 and 4), with an option-decision event in the offseason.
4. **Two-way / exhibit-10 signings** for undrafted free agents right after the draft (needs I5).
5. **Lottery rule-change votes:** owners vote between nba2019, nba2027 and a flatter table after a tanking season (no vote mechanism for
   the draft type exists today; `draftType` changes only through settings/scheduled events).
6. **Pick protections on 2nd-rounders** ("protected 31-45") and "most favorable of" picks (best of two teams' picks), both common in
   real trades.
7. **Draft grades** the morning after (outlets grade each team's haul vs consensus), revisited 3 years later with a "re-draft" page.

## Applied (2026-11-30)

Everything below is in the code (branch `claude/affectionate-brown-brd8cd` worktree), checked with `npx tsc --build`, the draft, draft
stash, combine, outlets, pick conditions, trade, phase, league and contract tests, and the two measurement scripts (3 seeds, run with
`--disableConsoleIntercept`). "Before" is the audit commit (f117123) measured with the same extended `draftAudit.script.test.ts`
(it now also prints stashes, deviation from the consensus and from true value, the salary table and the undrafted pool). Seeded
leagues draw a different class after the change (the class is bigger, so the random stream moves), so class-level numbers like
value #1 are not comparable one to one; the rates are.

| #   | Item                                           | Status                             | Where                                                                                                            |
| --- | ---------------------------------------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| 1   | AI fog of war, consensus mock, user auto       | Done                               | `draft/aiScouting.ts`, `runPicks.ts`, `draftNightTrades.ts` boards, `mockDraftData.ts consensusValues`           |
| 2   | AI stash: ≤ 1 per team, round 2 only           | Done (5/6/4 a draft)               | `common/draftStash.ts aiShouldStash`, `draftStash/index.ts aiStashAfterDraft`, `draftDecision.ts` stash factor   |
| 3   | Protections before swaps                       | Done, with tests                   | `draft/pickConditions.ts`, `pickConditions.test.ts`                                                              |
| 4   | NHL 2021 max jump, two-in-five, custom jump    | Done                               | `draftLottery.ts simLotteryWithRules`, `genOrder.ts getTwoInFiveIneligible`, setting `draftLotteryCustomMaxJump` |
| 5   | More draft variance                            | Partial (see numbers)              | from item 1, plus a larger error at the top of a class (`aiScouting.ts topFactor`)                               |
| 6   | Rookie scale + team options                    | Done                               | `getRookieSalaries.ts`, `contract/rookieScale.ts`, `selectPlayer.ts`, `contract/options.ts`                      |
| 7   | Clamp rookie salary and pick number            | Done                               | `getRookieSalary`, `selectPlayer.ts` news pick number, `draftStash` bring-over, `createRandomPlayers`            |
| 8   | ~90 prospects per class                        | Done                               | `genPlayersWithoutSaving.ts CLASS_SIZE_PER_PICK` (linked college imports 7/6, topped up to 90)                   |
| 9   | Rollover not silently cancelled, true news     | Done, with tests                   | `pickConditions.ts findFuture`, `ValueChangeCalculator.getFallbackDeliveredProb`                                 |
| 10  | Draft-night state across reloads               | Done (moves); cap was already safe | trade events carry `draftNightMoves`, `getDraftNightMove` reads them back; test in `draftNightTrades.test.ts`    |
| B5  | Contraction / fewer rounds delete traded picks | News, no compensation              | `genPicks.ts logLostTradedPick`                                                                                  |
| I6  | Pick-condition news during the lottery reveal  | Done                               | `resolvePickConditions({ quiet })`, recap count in `logLotteryNightNews`                                         |
| I7  | HoF by slot re-reads every class               | Done                               | `util/draftSlotHof.ts` memo per league/season/phase                                                              |
| I8  | nba1990 as the real format                     | Done                               | `genOrder.ts getLotteryInfo` + `NBA1990_LOTTERY_TEAMS`                                                           |

### Measured

**Lottery** (`LOTTERY_ODDS=1`, 100,000 lotteries each):

| type    | before                                                                          | after                                                                                                          | official                         |
| ------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| nba1990 | seed 1 P(#1) 13.2%, top 3 37.8% (14 teams 14..1)                                | seed 1 16.75%, top 3 46.4% (11 teams 11..1)                                                                    | 1990-93: 11 teams, 11/66 = 16.7% |
| nhl2021 | seed 1 P(#1) 18.5%; seeds 12-16 can win No. 1 (seed 16 0.5%)                    | seed 1 25.3%, seed 1 never below 3rd; seeds 12-16 0% at No. 1, seeds 13-16 0% in the top 2, seed 12 2.7% top 2 | 25.5% for the last-place team    |
| others  | nba1994/nba2019/nhl2017/mlb2022 unchanged (within ±0.3 pp of the audit's table) |                                                                                                                |                                  |

The two-wins-in-five-years cap reads the last four lottery results (stored winners; older results: the picks drawn) and makes a team
with two wins ineligible to win a draw (it can still move down when others jump). Odds with either rule are by simulation
(`getDraftLotteryProbs` → `monteCarloLotteryProbs` with the rules; the exact method assumes every winner keeps the pick it drew).

**Full AI draft** (`DRAFT_AUDIT=1`, 3 seeded 30-team leagues):

|                                            | before (seeds 1/2/3)                | after (seeds 1/2/3)                                                | target / NBA (approx.)         |
| ------------------------------------------ | ----------------------------------- | ------------------------------------------------------------------ | ------------------------------ |
| R1 mean \|pick − true value rank\|         | 2.30 / 3.43 / 1.77                  | 5.53 / 4.67 / 6.13                                                 | (more variance, by design)     |
| R1 mean \|pick − consensus rank\|          | 5.77 / 5.53 / 3.93                  | 4.47 / 4.47 / 4.23                                                 | ~3-4                           |
| top-10 consensus sliding past 12           | 1 / 0 / 1                           | 0 / 0 / 0                                                          | ~1 a draft                     |
| top-10 picks reaching 8+ consensus spots   | 0 / 1 / 0                           | 1 / 0 / 0                                                          | ~2 a draft                     |
| top-10 true value sliding past 12          | 0 / 1 / 0                           | 1 / 0 / 1                                                          |                                |
| max R1 reach (true value rank − pick)      | 5 / 11 / 5                          | 20 / 19 / 24                                                       |                                |
| top-10 picks' true value ranks (seed 1)    | 1,2,6,4,3,10,9,8,7,5                | 1,3,5,7,4,2,11,10,14,16                                            |                                |
| stashed after the draft (first-rounders)   | 20 (8) / 22 (3) / 29 (10)           | 5 (0) / 6 (0) / 4 (0)                                              | 3-6, nearly never round 1      |
| salary #1/#5/#10/#14/#20/#30/#31 (k$)      | 12500/9990/6850/5770/4160/1470/1200 | 12500/9490/6830/5340/3800/2400/1200                                | #30 ≈ 2× min (2400 = 2 × 1200) |
| R1 contract                                | 3 seasons, no option                | 3 seasons with a team option on year 3, chained to a year 4 option | 2 + 2 team options             |
| class size / undrafted                     | 70 / 10                             | 90 / 30                                                            | ~100+ serious prospects        |
| best undrafted (true value rank)           | 58 / 61 / 60                        | 52 / 59 / 60                                                       |                                |
| runPicks per pick (ms, machine under load) | 29 / 36 / 17                        | 39 / 21 / 38                                                       | flat                           |

Invariants held in every run after the change (every slot used once, nobody drafted twice, every non-stashed draftee on his team with
a rookie contract, no leftover current picks, 240 future picks). The script's "problems" lines are only stashed draftees (tid −9, by
design).

### Honest partials and notes

- **Item 5 (variance):** deviation from the true order roughly doubled and the big reaches are real now (a value-rank 21 prospect at
  No. 10), and the picks track the consensus better than before (4.2-4.5 vs 3.9-5.8). But slides of a top-10 consensus prospect past
  No. 12 are still rare (0 in 3 drafts; the NBA has about 1 a draft) and 8+ consensus reaches in the top 10 are 0-1 (NBA ~2): the
  value gaps at the top of a class are wide, half of every team's error is the shared media perception, and the adjustment cap stays
  small at the top. The score temperature (`** 69`) and `adjustmentCap` are unchanged. `draftDecision.league.test.ts`
  (`RUN_DRAFT_DECISION=1`) was not re-run for its 8-seed measurement.
- **Item 1:** the fog is value and pot only (the error moves both); the AI's cone, combine, medicals and production inputs still read
  the prospect's true ratings and results, as the media's do. Fantasy and expansion drafts are not fogged (veterans, whose ratings
  everyone sees). The user's own auto draft reads `valueFuzz` (or the Draft Board). The Mock Draft maps the consensus big board onto
  the user's scouts' value scale; without the outlets (Scouting Reports off) it is the user's scouts' list alone.
- **Item 6:** the scale is flat across seasons (no year-2/3/4 raises), and the options follow the fork's one-option-per-contract
  system: the contract runs through year 3 with a team option on it; exercising it adds year 4 with a new team option (decided a year
  later). AI teams decide them like any team option (market value vs salary). Hard-cap leagues still sign rookies in the re-signing
  phase (no options there). Second-rounders get the minimum for 2 seasons with a team option on the second.
- **Item 8:** the extra 20 are random prospects nerfed halfway toward the worst of the class (the stock scrub rule; a stronger nerf
  distorted their college stat lines), so a few are second-round quality and the bottom of the drafted part is slightly stronger. Linked
  college leagues still import 7/6 per pick (their value matching is tuned on it) and the class is topped up to 90 with generated
  prospects; AI teams may draft a few of them. Per-class cost grows with the extra 20 (college stats, combine);
  the combine test now needs about 6 s for 8 classes (timeout raised to 60 s).
- **Item 10:** the AI trade cap was already counted from today's trade events (`countAiTradesThisDraft`), so it already survived a
  reload; what was lost was the "traded up for him" context, which now lives on the trade event (`draftNightMoves`).
- **B5:** news only; the owner gets no compensation pick.
- **Pick conditions:** stacking a protection and a swap right on one pick is still possible through two trades (it is now resolved
  correctly instead of being forbidden).

### UI/UX ideas

- **Draft room:** _Stash_ button next to the user's stash-eligible draftees in the draft results (`views/draft.ts` `stashable`), and a
  _Trade up_ button on every prospect row when another team is on the clock and the user picks later (opens a trade for the pick on
  the clock). Done.
- **Live board:** a line above the tables: picks until yours, the best player left on your Draft Board (else your scouts' list), and
  who the consensus big board has going at your pick (the k-th best left by consensus). Done; not the full mock draft at each pick
  (too slow to rerun on every pick).
- **Mock draft accuracy:** the consensus mock is run once when the draft starts and each prospect's slot is stored (`p.mockPick`); the
  Mock Draft page shows a track record table for up to 10 past drafts (exact / within 3 of the mock's top 14, average miss)
  (`draft/mockAccuracy.ts`). Done.
- **Lottery page:** each team's possible pick range (best-worst, from the odds) next to its chances, so the max jump / max drop of each
  seed is visible. Done.

### New feature ideas

1. **Per-team boards + big board leaks:** per-team boards are item 1; at the start of the draft up to 4 AI teams in the top 14 are
   reported to like a prospect, true 60% of the time (`draft/boardLeaks.ts`, news, seeded). Done.
2. **Promises and workouts:** partial. A top-14 prospect declines a private workout with a team whose best pick is 8+ spots later (75%,
   seeded per prospect and team; `draft/workouts.ts`, in the scouting system). Promises are not modeled.
3. **Rookie team options:** item 6. Done (the option decision uses the existing re-signing phase event, not a new one).
4. **Two-way / exhibit-10:** partial. Right after the draft, AI teams with an open roster spot sign one of the 15 best undrafted
   prospects (by their own read) to a one-season minimum deal, at most 8 a summer (`draft/udfa.ts`, _Undrafted Free Agent Signings_,
   core, basketball). Two-way contracts don't exist in the game, so there is no two-way deal.
5. **Lottery rule-change votes:** already existed before this audit (League Eras → Rule-Change Votes: heavy tanking puts a flatter
   lottery to a vote, nba1990 → nba1994 → nba2019 → nba2027); the audit's claim that no vote mechanism exists was wrong. Added the NHL
   step (nhl2017 → nhl2021). A separate module written first was removed as a duplicate.
6. **2nd-round protections / "most favorable of":** 2nd-round protections done (top N within the round, can't convert to a 2nd);
   "most favorable of two picks" not done.
7. **Draft grades + re-draft:** the morning after the draft, A-F grades on a curve for every team's haul against the consensus big
   board; three drafts later the class regraded by a redraft on current value, with the steal of the draft and a link to the existing
   Redraft page (`draft/draftGrades.ts`, news). Done (no new page: the Redraft page already exists).

### Verification

- `npx tsc --build`: clean.
- Tests: `pickConditions.test.ts` (protection + swap on the same pick, both outcomes; rollover onto a swap-carrying pick; blocked by a
  protection; no next pick; 2nd-round validation), `draftLotteryRules.test.ts` (max jump, the bubble winner placed 10 up with No. 1 to
  the last-place team, ineligible teams, simulated odds, nba1990), `rookieScale.test.ts`, `draftAuditApplied.test.ts` (fog, leaks,
  grades, workouts, mock accuracy), `draftNightTrades.test.ts` (moves read back after forgetting them), `common/draftStash.test.ts`
  (AI rules), and the existing draft, stash, combine, outlets, trade, phase, league and contract suites.
- Built app (Playwright): see the session report.
