# All-Star improvements: audit and ideas

Audit and ideas (the code changes that followed are under "Applied" at the end). The measurements come from 4 new leagues (seeds 1-4; 30 teams, 82 games,
new-league defaults: the vote on, By Conference, Rising Stars and the skills challenge on). Each league was played to the
All-Star break (59 team games), then the selection, contests and game were run. The temporary harness, a copy of
`allStar/selection.script.test.ts` that also dumps every player's stats and ratings, was not committed.

"Value" below means BBGM's All-Star score (2.5 x EWA + WS), the same number the vote and the stats pick use. Ranks count only
players who had played at least 40% of the games.

## Top 15, in priority order

| #   | Idea                                                                                                                                                                                                                                                                                                              | Effort | Risk          | Data exists?                           |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------------- | -------------------------------------- |
| 1   | **Short injuries shouldn't cost a player the game.** Use "will he be healthy by the game date" (gamesRemaining minus the break days, or 0-2 games) instead of `gamesRemaining === 0`                                                                                                                              | S      | Low           | Yes                                    |
| 2   | **Snub list and snub news.** Players with the best value who weren't picked (healthy, not selected), shown on the All-Star page with a news item ("X snubbed despite 26.6 ppg")                                                                                                                                   | S      | Low           | Yes (votes, value)                     |
| 3   | **Ballot returns over the season.** Vote snapshots at 3 dates before the break (the same `castVotes` on partial stats), each with a news item and a running leaderboard                                                                                                                                           | M      | Low           | Mostly (needs storage per update)      |
| 4   | **Stop fans electing bad starters.** A starter needs at least player/media rank ≤ 2 x slots, or a cap on the fame/hype z-score. We measured starters at value rank 76, 43 and 31                                                                                                                                  | S      | Low           | Yes                                    |
| 5   | **Realistic fan vote totals.** The leader of each ballot always gets exactly 4,000,000 votes (`4_000_000 * exp(0)`), so the two leaders tie at a round number every year. Scale by league population or hype and add noise                                                                                        | S      | Low           | Yes                                    |
| 6   | **All-Star selections in mood, contracts and value.** Selections are used for HoF and GOAT stories but not by mood (a "snubbed" or "recognized" trait), contract asks or the AI's trade value. Add a small effect, e.g. the supermax eligibility rule and an All-Star incentive                                   | M      | Med (balance) | Yes (awards)                           |
| 7   | **Dunk contest invitations should favour the best dunkers.** In seed 4 the four dunkers had dnk 64, 58, 59 and 52 while the league's top 8 were 76-85. Raise the rating floor or the rating share, and let stars decline                                                                                          | S      | Low           | Yes                                    |
| 8   | **Three-point contest field.** Invitees with tp 53-67 got in on volume while shooters rated 85-95 stayed home. Raise the rating/percentage share and make the money-ball rack a choice (already partly there; expose it)                                                                                          | S      | Low           | Yes                                    |
| 9   | **Career All-Star counts everywhere.** "11x All-Star" on the player page header, roster tooltips, the HoF ballot, trade and free-agent cards, and a column in Player Ratings and Stats                                                                                                                            | S      | Low           | Yes                                    |
| 10  | **Positional starter rule audit.** Backcourt crowding: in seed 3 the value-7 PG (fan rank 28, player and media rank 9) was left out while lesser frontcourt reserves got in. Let wild cards go to the best remaining player by coach rank, whatever the court (check whether slot minimums are binding too often) | S      | Low           | Yes                                    |
| 11  | **Newspaper storylines.** First-time All-Star, the oldest or youngest All-Star, a team with 3 All-Stars, a team with none, a snub feud, an injury replacement's first selection                                                                                                                                   | M      | Low           | Mostly                                 |
| 12  | **Replacement news and a commissioner note.** Name who replaced whom and why. We measured 1-6 replacements a year. Include the replacements on the vote page with "(replacing X)"                                                                                                                                 | S      | Low           | Yes (`replacement` flag; link missing) |
| 13  | **Team-success weighting for reserves.** Coaches also reward winning. Reserves come from player+media rank, and only media sees the record (0.25). Add a winp term to the coach ballot. All-Stars' teams averaged .57-.64 and the worst was .28                                                                   | S      | Low           | Yes                                    |
| 14  | **Celebrity game / legends game.** Retired players (HoF, recent retirees) plus a few user-named celebrities, played with the All-Star sim, with box score and news                                                                                                                                                | M      | Low           | Yes (retired players)                  |
| 15  | **Dunk contest judging realism.** Five judges' scores of 6-10, a home-crowd bias, at least one 50 in most finals, and a "repeat dunk" penalty                                                                                                                                                                     | M      | Low           | Partly (dunk results exist)            |

## 1. Current behavior (measured)

Already in place (`docs/native-features.md`, All-Star weekend): a fan/player/media vote at 50/25/25 for the starters. Starters
are 2 backcourt + 3 frontcourt per conference. Reserves are the coaches' picks, by player plus media rank, with slot minimums
and wild cards. Injured picks stay All-Stars, and the commissioner names a replacement at the same court. The stats-pick
fallback uses per-game value and a games minimum. There are Rising Stars (first-year vs second-year), a skills challenge, dunk
and three-point contests, a Tournament format (semis to 40, Elam-style target score), and the All-Star sim (`ALL_STAR_SIM`:
pace x1.3, few fouls, light defense). The newspaper Features story and news items are also in. There is no Elam ending in the
regular By Conference game; it exists only through `targetScore` in the Tournament format.

### Selection quality (4 leagues, 24 All-Stars each)

| Metric                                               | s1                 | s2         | s3                 | s4             |
| ---------------------------------------------------- | ------------------ | ---------- | ------------------ | -------------- |
| Share of the top 24 by value picked (playing roster) | .79                | .88        | .79                | .83            |
| Share of the top 24 by PER picked                    | .62                | .71        | .67                | .67            |
| Share of the top 24 by WS/48 picked                  | .54                | .67        | .71                | .58            |
| Value ranks of picks outside the top 24              | 26, 27, 32, 39, 42 | 25, 26, 32 | 25, 29, 31, 34, 43 | 25, 27, 28, 40 |
| Starters' value ranks (worst)                        | 76                 | 16         | 43                 | 19             |
| Injury replacements                                  | 6                  | 2          | 1                  | 3              |
| Conference split (top 24 by value)                   | 11/13              | 11/13      | 14/10              | 11/13          |
| Teams with no All-Star (of 30)                       | 13                 | 11         | 13                 | 14             |
| Max All-Stars on one team                            | 2                  | 2          | 3                  | 3              |
| Mean / min team win% of All-Stars                    | .57/.28            | .62/.36    | .64/.36            | .60/.36        |
| Rookies / sophomores picked                          | 0/0                | 0/0        | 0/0                | 0/1            |
| Mean age                                             | 29.0               | 28.5       | 28.3               | 27.0           |

(BPM share came out at ~0, but BPM isn't stored per stats row in a form the harness read, so that number was dropped.)

Findings:

- **Most of the top-15 "misses" were injured players, who are correctly kept as All-Stars and replaced.** But several were out
  only **1-2 games** at selection, and the game came after the break, so they would have been healthy. Seed 1 had 6
  replacements, including a fan-vote leader (value rank 2, 4M votes) out 8 games and three players out 1-2 games. This is
  idea #1.
- **Real healthy snubs are rare but present.** In seed 3 the PGs at value rank 7 (26.6 ppg, team .67) and rank 14 (26.6 ppg)
  missed. The rank-7 PG had fan rank 28 and player/media rank 9 in a crowded backcourt.
- **Fan-elected starters can be poor.** Starters at value rank 76 (s1), 43 and 31 (s3) were elected on fame, hype and market.
  That's realistic in spirit, but rank 76 is beyond what the NBA's 50/25/25 lets through, because player/media ranks act as a
  check there.
- **Fan vote totals are synthetic.** Each ballot's leader is pinned at exactly 4,000,000, so both conference leaders tie every
  year.
- Positional balance is fine (backcourt and frontcourt minimums hold). Conference balance is enforced (12/12).
- Rookies are almost never All-Stars, which is realistic.

### Contests

|                            | s1                             | s2                             | s3                              | s4                              |
| -------------------------- | ------------------------------ | ------------------------------ | ------------------------------- | ------------------------------- |
| Dunk invitees' dnk         | 72, 72, 92, 83                 | 56, 82, 54, 67                 | 91, 74, 79, 64                  | 64, 58, 59, 52                  |
| League top-8 dnk (10+ mpg) | 92-72                          | 87-74                          | 91-74                           | 85-76                           |
| 3PT invitees' tp           | 84, 79, 77, 63, 84, 77, 82, 77 | 97, 84, 80, 87, 92, 73, 91, 83 | 67, 80, 95, 75, 100, 53, 79, 75 | 74, 100, 72, 83, 79, 75, 80, 78 |
| League top-8 tp            | 94-81                          | 97-84                          | 100-79                          | 100-80                          |

The dunk field in s2 and s4 is weak: half the invitees are below the league's 8th-best dunker. The three-point field usually
includes 1-2 shooters with tp 53-67. Winners were mostly the top-rated entrant (s1 dunk 92, s2 three 97, s3 three 100, s4
three 100). Skills and Rising Stars ran in every league.

### The All-Star Game

|                  | s1      | s2      | s3      | s4      |
| ---------------- | ------- | ------- | ------- | ------- |
| Score            | 183-177 | 198-222 | 202-192 | 191-176 |
| 3PA per team     | 57      | 67/61   | 65/56   | 59/55   |
| FTA per team     | 2       | 2/7     | 8/2     | 4/2     |
| Assists per team | 48/44   | 47/59   | 50/48   | 41/50   |
| Minutes range    | 12-27   | 10-25   | 13-27   | 13-24   |
| Top scorer       | 39      | 44      | 28      | 34      |

This is close to recent NBA games (2023: 184-175, 2024: 211-186): high scoring, almost no free throws, minutes spread. The MVP
went to the winning team in 3 of 4 games. In s1 it went to a player whose team won 183-177, which is fine. No bugs here; the
calibration in `allStarGame.script.test.ts` holds.

### Problems and bugs, summarised

1. Healthy-by-game-day players are replaced (`healthy: c.injury.gamesRemaining === 0`, `create.ts` around line 357 and 506).
2. Fan leaders' votes are always exactly 4,000,000 (`vote.ts`, `fanVotes`).
3. There's no floor on starters' quality from the player/media side (value-76 starter).
4. The dunk-contest invitation over-weights volume and youth against the dnk rating.
5. The vote is a single snapshot: no ballot returns, no ballot news before the break.
6. Selections aren't read by mood, contracts or trade value (only HoF, GOAT, the newspaper and the player page).
7. The vote page shows only the top 10 per court. There's no snub list, and replacements don't name who they replace.

## 2. Selection improvements

- **Healthy by game day** (S, low risk, data exists): use `gamesRemaining <= daysUntilGame` or a small threshold. Keep the
  "injured" listing for longer injuries. Fixes most of the measured replacements.
- **Starter quality floor** (S, low risk, exists): a starter must be in the top 2 x slots of player or media rank, otherwise
  he drops to the reserve pool. This mirrors how the NBA's player/media 50% blocks fan-only starters in practice.
- **Fan vote realism** (S, low, exists): `total = base * leaguePopFactor * (0.85..1.15 noise) * exp(...)`, so leaders differ
  and big markets inflate totals.
- **Coaches' ballot** (S, low, exists): add a team win% term (about 0.2) and a "two-way" term (DWS share) to the reserve
  ranking. Coaches reward winning teams and defense.
- **Wild cards by coach rank across courts** (S, low): check that slot minimums don't force a weaker frontcourt reserve over
  a clearly better guard (seed 3).
- **Commissioner replacements** (S, low): the replacement is the best healthy remaining player by coach rank, with a slight
  preference for the same conference's highest snub. Store `replacing: pid` for news and UI.
- **Narrative and popularity** (M, med): fan score adds a "hype" component for the player himself (season-over-season jump,
  highlight feats from `featLedger`, a big-market trade). Data partly exists (team hype, feats).
- **Team-success weighting knob** (S): a setting from 0 to 1 that scales the winp term in the media and coach ballots.
- **Snub tracking** (S, exists): after selection, compute the top 3 healthy unselected players per conference by value and
  store them on `allStars.snubs`.
- **Legacy / lifetime-achievement pick** (S, low): an optional commissioner's honorary spot for an aging star in his final
  season (an NBA 2019-style special roster spot). Read retirement odds if they exist.
- **Other formats for the vote** (S): a "media only" setting for leagues that want merit picks, alongside the current toggle.

## 3. All-Star weekend features

- **Three-point contest money-ball rack** (S): let the contestant choose the rack's position (the NBA's money-ball rack) and
  add the two "Starry" deep balls (NBA since 2020). Check `threeContest.ts`. Weight the invitation by tp rating at about
  60%.
- **Dunk contest judging** (M): five judges scoring 6-10 each (sum 30-50), with variance by dunk difficulty and props. Ties
  go to a dunk-off. Add a "creativity decay" for a repeated dunk type. A "50" should happen a few times per contest.
- **Dunk invitations** (S): the top dnk/jmp players, with stars declining at a probability (stars rarely enter). Add a
  "returning champion defends" flag already partly in place.
- **Skills challenge formats** (S-M): the NBA 2024 team format (3 teams of 3: passing, dribbling, shooting) as a setting.
  The data is the same as now.
- **Rising Stars format** (M): the NBA's current 4-team mini-tournament (rookies, sophomores, G League-style youngsters),
  played to target scores, which reuses `tournament.ts`.
- **Celebrity / legends game** (M): retired league legends, playing with ratings decayed by age, plus user-named
  celebrities. Uses the All-Star sim.
- **Captains draft broadcast** (M): the draft type exists. Add a reveal UI with pick order by fan votes (the top vote-getters
  are captains, as in the NBA 2018-2023).
- **Elam ending for the regular All-Star Game** (S): a target score after the 3rd quarter (leader + 24, as in the NBA
  2020-2023). Tournament already uses `targetScore`, so this is mostly a setting.
- **Format options**: East vs West (default), captains draft (exists), tournament (exists), USA vs World (needs
  country data, which exists), and "Mixed" (exists).
- **Shooting Stars / HORSE** (M): team shooting with a legend and a WNBA-style player, or a HORSE contest using shot ratings.

## 4. UI

- **Voting leaderboard over the season** (M): `/all_star/vote` with ballot returns at 3 dates (fan votes, player/media
  ranks), each with a news item ("X leads the West in first returns").
- **Snub list** on the All-Star page and in the Weekend summary (S).
- **Replacement links**: "Y (replacing injured X)" (S).
- **Career All-Star count**: a badge on the player page header ("7x All-Star"), the roster, trade and free-agent screens,
  the HoF ballot, plus a sortable column in Player Stats (S; awards already hold it).
- **All-Star history page polish**: per-season MVP, contest winners, score, and links to box scores (partly exists in
  `AllStarHistory.tsx`). Add "most selections" and "most consecutive selections" leaderboards (S).
- **Team All-Star history**: All-Stars per team per season on the team history page (S).
- **The vote page** shows only the top 10 per court; add "show all" (S).

## 5. Integration

- **Mood** (M, med balance risk): a snubbed star (top-10 value, not picked) takes a small temporary mood hit. A first
  selection gives a small boost for a player on his rookie contract.
- **Contracts** (M, med): All-Star counts feed contract asks and the AI's valuation a little. An optional supermax-style rule
  for players with All-NBA or All-Star selections (data exists in awards).
- **Legacy and HoF** (S): already used by `hofStory.ts`, `goatFormula.ts` and `draftSlotHof.ts`. Add "consecutive
  selections" and "first All-Star at age X" to the HoF story.
- **Newspaper storylines** (M): the first-time All-Star; the oldest selected; the snub; three All-Stars on one team; a team
  with none in years; a replacement's first selection; the vote leader. Facts come from `newspaperFacts.ts`.
- **Hype** (S): a team's hype gets a small bump per All-Star (and the user's team gets a news item).
- **Achievements** (S): "Have 3 All-Stars on your team" and "Win the dunk contest with a player you drafted".

## Applied

Everything below is in the code now (details and constants: `docs/native-features.md`, All-Star weekend, "Selection and
extras"; player-facing: Fork Manual, "All-Star selection and extras"). New options are settings under Settings → All-Star;
balance-sensitive ones (career effects) and contest-format changes are on for new leagues and off for existing ones, so old
leagues keep behaving as before until switched on. All new stored fields are optional (old seasons render as before).

### Measured before → after

Harness: `ASG_MEASURE=1 ASG_MEASURE_SEEDS=1,...,8 allStar/measure.script.test.ts` (new-league defaults, 30 teams, 82
games, played to the break, the pick, contests and game), run on the commit before these changes and after. Seeds 1-4 are
the same leagues as the audit above (same dunk/three fields and injuries before the pick); seeds 5-8 were added because a
single league moves a lot. Means over 8 leagues unless shown per league.

| Metric                                                                  | Before                         | After                                                             |
| ----------------------------------------------------------------------- | ------------------------------ | ----------------------------------------------------------------- |
| Top 24 by value (able to play by game day) on the playing rosters       | .818                           | .823                                                              |
| Top 24 by value named All-Star (incl. injured)                          | .901                           | .865                                                              |
| Healthy top-24 players left off (per league)                            | 1.75                           | 2.6                                                               |
| Worst starter's value rank (per league)                                 | 14, 21, 16, 14, 13, 27, 31, 25 | 14, 23, 16, 14, 13, 22, 21, 25                                    |
| Injury replacements per year                                            | 4.5 (8, 6, 3, 2, 7, 4, 3, 3)   | 3.0 (4, 5, 2, 0, 5, 2, 3, 3)                                      |
| Of the injured picks, out 2 games or fewer (would be back by game day)  | 12 of 36                       | 0 (they now play)                                                 |
| Snubs stored / listed                                                   | none                           | 4-5 a year                                                        |
| Fan leaders at exactly 4,000,000                                        | 16 of 16 (every year a tie)    | 0; 4.5-7.1M, no ties                                              |
| Dunk invitees' mean dnk; share at or above the league's 8th-best dunker | 70.6; .47                      | 78.0; .75                                                         |
| 3PT invitees' mean tp; share at or above the 8th-best shooter           | 82.1; .50                      | 82.6; .53                                                         |
| Dunk scores (made dunks): mean; perfect 50s                             | 34.9; 10 of 83                 | 37.0; 4 of 85 (5 judges)                                          |
| All-Stars' mean / min team win%                                         | .602 / .337                    | .613 / .339                                                       |
| All-Star Game score (sim unchanged)                                     | 165-201 a side                 | 163-211 a side                                                    |
| Ballot returns before the break                                         | none                           | 3 (36, 45 and 54 games of 59; the third only after a fix, see #3) |

Honest reading: the selection fixes did what they were for (no tie, no fan-only starters past the floor, no replacements for
players back by game day, ranks 27/31 starters gone), but the "named" share and the count of healthy top-24 players left off
got slightly worse. Most of that is mechanical: the old code replaced players out 1-2 games, and those 1.5 extra replacements
a year were extra slots that usually went to the next-best healthy players. The coaches' team-record weight also costs value
rank by design; at 0.2 (the doc's suggestion) the playing share fell to .792, so the default is 0.1. The snub list shows
exactly those players now. The three-point field moved only a little: the stats spots still let in one volume shooter rated
57-62 in some leagues.

### Status per idea

Top 15:

1. **Healthy by game day: done.** Out 2 games or fewer keeps the spot (vote, stats pick, pre-game replacements) and plays
   (the All-Star teams play through 2 games). Measured: no such player replaced; replacements 4.5 → 3.0 a year.
2. **Snub list and snub news: done.** Top 3 per conference stored, Weekend page section, news for top-15 snubs, the paper's
   "snub of the year", and a mood hit with career effects on.
3. **Ballot returns, leaderboard page, news: done.** Three returns (60/75/90% of the games before the break), page All-Star
   Ballot (`/all_star/ballot`, command palette), a news item per conference leader. Fixed during measuring: the third
   return was skipped after the trade deadline (phase check).
4. **Quality floor for fan-elected starters: done.** Top 2 x starters (10) of the players' or media's rank. Worst starter
   rank 31 → 25 at most, mean of the worst 20.1 → 18.5.
5. **Realistic fan vote totals: done.** Market- and buzz-scaled with noise; the 4,000,000 tie is gone (0 of 8 leagues).
6. **Mood, contract asks, AI trade value: done (bounded, `allStarCareerEffects`).** +3%/selection (max 8%) asks, +2% (max
   5%) trade value, mood +1 / -1.5, team hype +0.01 per All-Star. Not measured over seasons (balance effect is small by
   construction); off for existing leagues. The supermax-style rule was not added (partial).
7. **Dunk invitations to the best dunkers, stars decline: done.** dnk of invitees 70.6 → 78.0; three-quarters are at or
   above the league's 8th-best dunker (was under half).
8. **3PT field by rating, money-ball rack: done.** 60% by shooting, stats spots need 36%; money-ball rack (picked by the AI,
   corner 70%) and two starry balls, 40 max. The field improved only slightly (82.1 → 82.6 mean tp). The user can't choose
   the rack for his own shooter (partial: AI choice only).
9. **Career All-Star counts everywhere: mostly.** Already on the player header badges ("Nx All-Star") and All-Star Teams;
   added to the Hall of Fame ballot (AS column) and team history (All-Stars per season). Not added: roster/trade/free-agent
   cards and a sortable column in Player Stats/Ratings (partial).
10. **Wild cards over court minimums: done.** A court minimum gives way, once a court, to a player more than 10 coaches'
    ranks better at the other court. How often it fires was not counted; healthy top-24 omissions did not go down overall (see above).
11. **Newspaper storylines: done.** First-timers, oldest/youngest, three from one team, teams with none (and the best of them
    in the news), a first-time injury replacement, the snub; news items at the pick, a "The selections" block in the paper.
    Not done: a "snub feud" story.
12. **Replacement news with "replacing X": done.** In the news, on the vote table and stored (`replacing`).
13. **Team-success weighting on the coaches' ballot: done** (setting, default 0.1 after measuring 0.2).
14. **Celebrity/legends game: done (legends only, text-only box score).** Retired greats, 55 or younger; no user-named
    celebrities and no game sim (partial). New leagues have no qualified retirees, so it starts after some seasons.
15. **Dunk judging realism: done.** Five judges 6-10, repeat penalty, ties to the existing dunk-off rounds. Not done: a
    home-crowd bias (there's no host team). Perfect 50s fell from 10 of 83 to 4 of 85 made dunks.

The rest:

- Elam ending for the regular game: **already existed** (`elamASG`, Settings → Game Simulation); the audit missed it.
- USA vs World format: **done** (Team Assignment "USA vs World", by birth country, two ballots).
- Captains draft: **done** (captains = top fan vote-getters, draft order listed); the pick-by-pick reveal UI already existed.
- Media-only / merit vote: **done** (`allStarVoteFormat`).
- Commissioner replacements prefer the same court and the ballot's coaches' order: **done**; legacy/honorary pick: **done**
  (`allStarHonorary`, off by default; 35+, 5+ selections).
- Rising Stars 4-team tournament: **done** (`allStarRisingStarsFormat`); skills challenge team format: **done**
  (`allStarSkillsFormat`).
- Vote page "show all": **done** (Weekend page and Ballot page; the final vote stores the top 25 per court, was 10).
- All-Star History: most selections and most consecutive leaderboards **done**; team All-Star history **done**.
- Hall of Fame story: consecutive selections and first-selection age **done** (new stories only).
- Achievements: All-Star Trio and Homegrown Highlight **done** (basketball).
- Two-way (DWS) term on the coaches' ballot, narrative/player-hype fan term, Shooting Stars/HORSE: **not done**.
- Watching the skills challenge, Rising Stars and legends step by step: **not done** (they still run at once).
