# Archetype formulas (basketball)

The complete, exact formulas of the archetype engine, read from the code: what it reads about a player, how each reading is
computed and normalised against the league, how candidate names are scored and chosen, how names and descriptions are composed,
how labels are stored and kept from season to season, and the 2K label source option. Worked examples at the end follow real
players of a generated league from their ratings to their label.

**Version.** Current as of **2026-11-29**, code at `ec6295b` (branch `claude/affectionate-brown-brd8cd`), **archetype reading 29**
(`common/archetypes/helpers.ts ARCHETYPE_READING_VERSION`). Companion documents: `docs/archetypes-list.md` (every name, generated
from the code by `v2/archetypeList.script.test.ts`), `docs/archetype-rulebook.md` (the judging rulebook for the answer keys and the
classic reading's promises), `docs/ratings-guide.md` §8 (summary), `docs/ratings-audit-2.md` (labels against what players do in
games).

> **Reading 31 (audit L1 2061, 2026-11-30).** Changes on top of the sections below (which describe reading 30 unless noted):
>
> - **Norms against rotation players** (`gateScale.ts rotationOnly`): `nq` and `ng` are built from the 10 best players by ovr on each
>   roster (free agents out); fewer than 120 such rows: every row. `gateScale.data.ts` / `nounGroups.data.ts` regenerated the same way.
> - **Elite by the skill** (`nouns.ts eliteSkillOk`, `ELITE_PCT` 0.95, `ELITE_VALUE` 85): an elite word needs the skill's value 85+ at
>   the 95th standing; `eliteOvr` now means "has an elite skill". Tiers for the gap names: Good 56+/0.70, Great 72+/0.85 (`GOOD_MIN`,
>   `GREAT_MIN`, `GREAT_PCT`). `kSharpshooter` is the Great shooter; Floor Spacer only the Good tier.
> - **Base-rating word tests** (`nouns.ts baseWordProblems`, run inside `coverPromises`, so for every candidate and for a kept label):
>   finishing words (`FINISH_WORDS_RE`) dnk ≥ 60 at the 65th league percentile; scorer/creation words (`CREATE_WORDS_RE`) handle and
>   shot creation ≥ 0.70; handle words (`HANDLE_WORDS_RE`) either ≥ 0.70; rim words max(idef, blocks) at the 70th; 2-Way (and a rim or
>   help/post-D word on a guard or wing, which the pair names show as "Two-Way …") by position (`TWO_WAY_POS_PCT` 0.75: perimD for
>   guards/wings plus pdef at the league's 60th, max(rimD, switchD) for bigs); athletic adjectives the rating ≥ 80 (`ATH_FLOOR`) and
>   `ATH_WORD_BAR` 0.92; position and trait gates (`wordsFit`). Trait words need 75 (`TRAIT_WORD_MIN`, `TRAIT_WORDS`, `WORD_REQ`).
>   `LONG_MIN` 10. The skill pick never names a family whose word fails its test (`cover.ts baseFamOk`).
> - **2-Way** in `cover.ts` also needs `twoWayPos`. **perimD** = mean(pdef, Perimeter D sub, Lateral sub or spd) (on-ball D, no diq).
> - **Production-checked values** (audit L1 production check): `pass` = mean(pss, pss, drb, oiq); `steal` = mean(Steals sub, spd);
>   `creator` = mean(Shot Creation sub, drb, oiq); `foulDraw` = mean(Contact sub, dnk, drb, mean(ft, dnk, drb)); `rimDValue` =
>   mean(Blocks sub, hgt, jmp) (idef only without the sub).
> - **Stickiness**: `STICK_COVER` 0.05; never a lower tier than the fresh pick (`tierOfId`: an elite word); a near tie that moves him off
>   the name his ratings alone give keeps that name when it is last season's.
> - **Honest low end**: a best family between `LEAN_MIN` 0.35 and the real-skill bar is named by its word and his position ("3PT Wing");
>   below, his position word. Labels under confidence 35 (`archetype.ts LOW_CONF`) show greyed as tentative.
> - **New catalog names** (`nouns.ts AUDIT_L1_SPECIALS`, registered in `grammar.ts`): Limitless / Pull-Up / Movement / Catch-and-Shoot
>   Sniper, Complete Shooter, 3-and-D Sniper, Shot-Making Guard / Wing, Stretch Anchor, Shooting Connector, Three-Level Scorer, Iso
>   Engine, Face-Up Driver, Board Eater, Two-Way Post Anchor, Table Setter.
> - **Evidence** (`v2/evidence.ts labelEvidence`, `archetype.ts evidenceFor`): the 2-3 ratings behind each word, from the fuzzed
>   ratings the user sees and visible traits; in the label popover, the ratings popover (hover) and saved with "Doesn't fit" picks.
> - **Contradiction lint** (`v2/lint.ts labelContradictions`): logged every preseason; `player/archetypeLint.script.test.ts` runs it on
>   generated leagues over several seasons.

Contents: [1. Pipeline](#1-the-pipeline-at-a-glance) · [2. Inputs](#2-inputs) · [3. Norms](#3-league-norms) ·
[4. Skill values](#4-the-skills-nouns-and-their-values) · [5. Standings](#5-standings-league-and-position-group) ·
[6. Families and bars](#6-families-bars-and-his-skill-list) · [7. Candidates and scores](#7-candidate-names-and-their-scores) ·
[8. Low-skill players](#8-players-with-no-real-skill-the-skill-pick) · [9. Promises and gates](#9-promises-gates-and-vetoes) ·
[10. Names and descriptions](#10-composing-the-name-and-the-description) · [11. Stability](#11-stickiness-storage-and-staleness) ·
[12. Confidence, tier, prospects](#12-confidence-tier-and-prospects) · [13. Classic reading](#13-the-classic-reading-and-the-v2-voters) ·
[14. 2K label source](#14-the-2k-label-source-option) · [15. Worked examples](#15-worked-examples) · [16. Notes](#16-observations)

---

## 1. The pipeline at a glance

Entry points: `src/worker/core/player/archetype.ts` (`classifyPlayer`, `archetypeFor`, `storeArchetype`, `getLeagueNorms`) and
`src/common/archetypes/v2/engine.ts` (`classifyV2`, `classifyV2Label`).

1. **Inputs** (§2): his ratings (true ratings, or scouted for a draft prospect), expanded ratings, sub-ratings, his traits as the
   user's scouts see them, his position, age, ovr and pot. Since reading 22 **no box score and no play types** are read
   (`V2_PARAMS.useStats = false`).
2. **Norms** (§3): the league's own tables of every skill value, overall and by position group, rebuilt each phase.
3. **The noun reading decides the label** (`v2/cover.ts pickCover`, re-exported as `pickNouns`): 27 skill values (§4) become
   standings against the league and his position group (§5), grouped into families with bars (§6); every candidate name is scored
   by how much of his best four families it covers (§7), or, with no real skill, he gets a skill name (§8). Names must keep their
   promises and pass position gates (§9). The winner is composed into a name and a description (§10).
4. **The v2 engine around it** (`classifyV2`) still runs the classic reading (§13: composites → z-scores → build profile matches),
   the family voters and the role/descriptor tests, but since reading 29 the noun reading always returns a name (a special, composed
   or trait pick), and that pick replaces whatever the rest chose. The rest only supplies the "why" rows, runners-up and the
   explanation of the classic build.
5. **Storage and stickiness** (§11): the label is stored each preseason; last season's label is re-checked and kept while it still
   qualifies and covers about as much.
6. **Display** (§12, §14): confidence, the ovr tier shown with the label, and optionally NBA 2K's own label for real players.

---

## 2. Inputs

`archetype.ts ratingsForArchetype(p, fuzzed = p.tid === UNDRAFTED)`:

- **Base ratings** (15) from his latest ratings row. A missing or non-numeric rating gives no label. With scouting fuzz (draft
  prospects only): every rating except height gets `round(bound(rating + fuzz, 0, 100))`, `fuzz = getFuzz(row.fuzz)` (one offset
  per player; generated with sd 1-3 and cutoff 1-8 by scouting level; 0 in God Mode or multi-team mode). Everyone else is read from
  his **true** ratings, whatever the user's scouting.
- **Expanded ratings** (`wng`, `pdef`, `idef`, `oreb`, `dreb`, `csh`, `dsh`, `bsc`) when the setting applies to the row; wingspan is
  never fuzzed.
- **Sub-ratings** (25, `common/subRatings.ts SUB_DEFS`) with Sub-Ratings on; a prospect's are fuzzed with
  `fuzz + 0.8 |fuzz| × shapeNoise` per sub (`subRatings.ts fuzzSubs`; combine-measured subs fuzz less). A sub of 0 is read as
  missing.
- **Traits** (`archetypeTraits`): with Player Traits on, every trait as the user's scouts see it (`getBadgeTraits` at the user's
  scouting level: visible traits exact, hidden traits with their scouting error until revealed). The skill values read only the
  visible ones (`nouns.ts SKILL_TRAITS`: offBall, handle, defensiveVersatility, screen, motor, hustle); trait words and trait gates
  (Clutch, Iron, Savvy, Ruthless, …) read any of them, as scouted.
- **Position** (`row.pos`, Improved Positions: PG, G, SG, GF, SF, F, PF, FC, C), **age** (`season − born.year`), **ovr** and **pot**
  (fuzzed like the ratings for a prospect).
- **Not read** since reading 22: box score, shot zones, Advanced Tracking play types (`readOptionsFor` returns only the age when
  `useStats` is false; a prospect gets `{ prospect: true }`). 2K badges are cited in the "why" text but never change the label.

**Position groups.** The noun reading uses three groups (`nouns.ts groupOfPos`, `grammar.ts GROUP_OF`): **guard** PG/G/SG, **wing**
GF/SF/F, **big** PF/FC/C. The classic reading uses five buckets (`norms.ts POS_BUCKET`): PG; SG (G, SG); W (GF, SF); F (F, PF); C
(FC, C). Note F is a wing in the noun reading but shares the F bucket with PF in the classic one.

---

## 3. League norms

`archetype.ts getLeagueNorms()` rebuilds the tables whenever the league, season, phase, Expanded Ratings, Sub-Ratings or Advanced
Tracking setting changes. Rows: every player on a roster or in free agency (not prospects, not retired), each read by
`ratingsForArchetype` (true ratings), with his ovr, position and age.

With **at least 120 rows** (`MIN_LEAGUE_FOR_NORMS`):

| Table                       | Built by                          | What it holds                                                                                                                                                                                                                                                             |
| --------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `nq` (rating quantiles)     | `v2/gateScale.ts ratingQuantiles` | 41-point quantiles (0%, 2.5%, … 100%) of tp, fg, ins, dnk, spd, jmp, stre, pss, drb, reb, oiq, diq, pdef, idef, hgt, `fin` = max(ins, dnk), `best` = max(tp, fg, ins, dnk), `ath` = max(spd, jmp), ovr, and `rimD` (the rim-protection value, §4); a key needs 50+ values |
| `ng` (noun group quantiles) | `v2/nouns.ts nounGroupQuantiles`  | 41-point quantiles of **every skill's value** (§4), for `all` players and for each group (guard, wing, big); a group needs 40+ players, a skill 40+ values (so length without wingspans, motor without traits get no table)                                               |
| `common`                    | label counts                      | each stored label's share of the league (only once 120+ players have a label)                                                                                                                                                                                             |
| `rq`                        | = `nq`                            | only in a league where at least half the players are real players (`srID`): the absolute gates re-scaled to the league                                                                                                                                                    |
| classic tables              | `match.ts buildNorms`             | §13: 101-point quantiles of every classic dimension, 21-point quantiles per position bucket, height correlations, ovr quantiles, a match table per build                                                                                                                  |
| `sub`                       | `subStyle.ts buildSubNorms`       | the league's spread of sub-ratings around their bases (Sub-Ratings on)                                                                                                                                                                                                    |

Below 120 rows the built-in reference league is used (`DEFAULT_NORMS_EXPANDED` / `DEFAULT_NORMS`; the noun standings then read
`nounGroups.data.ts NOUN_GROUP_REF` and `gateScale.data.ts GATE_REF`, tables from generated leagues).

Percentiles from a 41-point table (`gateScale.ts percentileIn`): 0 at or below the minimum, 1 at or above the maximum, else linear
between the two points around the value: `(i − 1 + (x − q[i−1]) / (q[i] − q[i−1])) / 40`.

---

## 4. The skills ("nouns") and their values

`v2/nouns.ts NOUN_VALUE`. Each skill has a **value** on the 0-100 rating scale and the league table key its percentile is read
against when no skill table exists (`table`). `sub(r, k)` is the sub-rating (undefined when missing or 0); `mean` ignores missing
terms; trait nudge = `0.15 × (trait − 50)` for a visible trait (0 without traits); `clamp100` bounds 0-100.

| Noun                      | Value                                                                                                                                                                                                            | Notes                                                                                                                                                                                                                                                                      |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `three` (3PT)             | `tp`                                                                                                                                                                                                             |                                                                                                                                                                                                                                                                            |
| `mid` (mid-range)         | `fg`                                                                                                                                                                                                             |                                                                                                                                                                                                                                                                            |
| `post` (inside)           | `ins`                                                                                                                                                                                                            |                                                                                                                                                                                                                                                                            |
| `finish` (finishing)      | `rimMakeValue`: the sim's at-rim make composite (1.1 hgt + .4 wng + .3 stre + .8 dnk' + .2 oiq) / 2.8, dnk' with the finesse / max-vertical subs folded in as the sim does; table `rimMake` (ratings audit 2 A2) |                                                                                                                                                                                                                                                                            |
| `rimD` (rim protection)   | `rimDValue`: with a blocks sub `blk`: mean(blk, idef or diq, hgt, jmp); without it, `idef` if expanded, else mean(diq, hgt, jmp)                                                                                 | size and leaping count whenever the block sub or diq is read; ratings audit 2 A2: below the 70th league percentile of the sim's blocking composite (`blockingValue`, table `blkC`) the league standing is held at 0.55 (`RIM_BLOCK_PCT`, `RIM_BLOCK_HOLD`), so no rim word |
| `perimD` (perimeter D)    | mean(pdef, sub pdf, diq)                                                                                                                                                                                         |                                                                                                                                                                                                                                                                            |
| `steal`                   | sub `stl`, else mean(diq, spd)                                                                                                                                                                                   |                                                                                                                                                                                                                                                                            |
| `handle`                  | `drb`                                                                                                                                                                                                            |                                                                                                                                                                                                                                                                            |
| `creator` (shot creation) | mean(sub crt or drb, drb)                                                                                                                                                                                        |                                                                                                                                                                                                                                                                            |
| `pass`                    | `pss`                                                                                                                                                                                                            |                                                                                                                                                                                                                                                                            |
| `reb`                     | `reb`                                                                                                                                                                                                            |                                                                                                                                                                                                                                                                            |
| `speed`                   | `spd`                                                                                                                                                                                                            | modifier                                                                                                                                                                                                                                                                   |
| `jump` (leaping)          | `jmp`                                                                                                                                                                                                            | modifier                                                                                                                                                                                                                                                                   |
| `strength`                | `stre`                                                                                                                                                                                                           | modifier                                                                                                                                                                                                                                                                   |
| `crafty` (offensive IQ)   | `oiq`                                                                                                                                                                                                            | a flavor word                                                                                                                                                                                                                                                              |
| `foulDraw`                | mean(ft, sub con or dnk, mean(dnk, drb, spd))                                                                                                                                                                    | reading 29                                                                                                                                                                                                                                                                 |
| `cut` (off-ball cutting)  | clamp100(mean(sub spu or fg, dnk, spd) + nudge(offBall))                                                                                                                                                         | reading 29                                                                                                                                                                                                                                                                 |
| `helpD`                   | mean(diq, diq, idef or hgt)                                                                                                                                                                                      | reading 29                                                                                                                                                                                                                                                                 |
| `postD`                   | mean(sub idf or idef or diq, stre, hgt)                                                                                                                                                                          | reading 29                                                                                                                                                                                                                                                                 |
| `oreb`                    | sub `orb`, else oreb, else reb                                                                                                                                                                                   | reading 29                                                                                                                                                                                                                                                                 |
| `length`                  | clamp100(mean(wng, 50 + 4 (wng − hgt))), only with a wingspan                                                                                                                                                    | modifier                                                                                                                                                                                                                                                                   |
| `secure` (ball security)  | clamp100((sub sec or drb) + nudge(handle))                                                                                                                                                                       | reading 29                                                                                                                                                                                                                                                                 |
| `switchD`                 | clamp100(mean(sub lat or spd, pdef or diq, idef or diq, 100 − 2 \|hgt − 48\|) + nudge(defensiveVersatility))                                                                                                     | reading 29                                                                                                                                                                                                                                                                 |
| `rimRun` (rim running)    | mean(sub mxv or jmp, hgt, dnk, dnk, spd)                                                                                                                                                                         | reading 29                                                                                                                                                                                                                                                                 |
| `roll` (screen and roll)  | clamp100(mean(stre, hgt, sub orb or oreb or reb, sub con or dnk) + nudge(screen))                                                                                                                                | reading 29                                                                                                                                                                                                                                                                 |
| `transition`              | mean(spd, dnk, sub flt or ins)                                                                                                                                                                                   | modifier                                                                                                                                                                                                                                                                   |
| `motor`                   | mean(endu, motor trait (or hustle), hustle (or motor)), only with traits                                                                                                                                         | modifier                                                                                                                                                                                                                                                                   |

**Modifiers** (`ATH_KEYS`): speed, jump, strength, length, transition, motor. They never count as skills; they lead a name only
when he has no real skill, and otherwise add at most one word next to a skill.

**Reading-29 skills** (`NEW_NOUNS`): foulDraw, cut, helpD, postD, oreb, length, secure, switchD, rimRun, roll, transition, motor.
Each reads ratings an older skill also reads, so they have higher bars (§6) and name a family only with a clear lead.

The noun reading reads **ratings at face value**, not the sim's composites: finishing is `dnk` alone, mid-range `fg`, post `ins`,
rebounding `reb`. (The classic reading of §13 reads the composites.)

---

## 5. Standings: league and position group

`nouns.ts coverScores(r, pos, rq, ng, shift, traits)` → for every noun:

```
value     = NOUN_VALUE[k](ratings, traits)                         (missing → standing 0)
league    = percentileIn(ng.all[k], value)                          (else the rating table rq[table(k)], else the reference)
group     = percentileIn(ng[group][k], value)                       (else NOUN_GROUP_REF[group][k], else = league)
league'   = clamp01(league + shift),  group' = clamp01(group + shift)   (shift = the slack of a re-check, §11; normally 0)
standing  = pct = min(league', group')
above     = (value − q90) / max(1, top − q90)                      (q90, top of the noun's own table: breaks ties at the very top)
```

So a skill counts only when it is good outright **and** good for his position: a big's rebounding at the league's 78th percentile
may be the 40th among bigs. Sort order (`byCover`): standing, then league + group, then `above`, then the fixed noun order.

---

## 6. Families, bars and his skill list

**Bars** (`nouns.ts coverBar`, `strongBar`):

|                                 | May be named from (`coverBar`)                                                            | Real skill from (`strongBar`) |
| ------------------------------- | ----------------------------------------------------------------------------------------- | ----------------------------- |
| basketball skills of reading 28 | 0.65 (`SKILL_BAR`)                                                                        | 0.70 (`STRONG_BAR`)           |
| offensive IQ (`crafty`)         | 0.75 (`CRAFTY_BAR`)                                                                       | 0.80                          |
| reading-29 skills               | 0.80 (`NEW_SKILL_BAR`)                                                                    | 0.85 (`NEW_STRONG_BAR`)       |
| modifiers                       | lead a name from 0.70 (`ATH_LEAD_BAR`), a word next to a skill from 0.85 (`ATH_WORD_BAR`) | —                             |

**Skill weight** (`cover.ts skillWeight`): `w(p) = clamp01((p − 0.60) / 0.20)`: nothing at the 60th percentile, full at the 80th.

**Families** (`FAMILY_HEAD`): skills that say the same thing count once.

| Family (head)     | Members                   |
| ----------------- | ------------------------- |
| three (shooting)  | three, mid                |
| handle (creation) | handle, creator, secure   |
| perimD            | perimD, steal, switchD    |
| rimD              | rimD, postD, helpD        |
| reb               | reb, oreb                 |
| finish            | finish, rimRun, cut, roll |
| every other skill | its own family            |

A family's standing is its **best member's**. The word that names it (`familyRep`): shooting by 3PT unless mid-range leads by
`MID_EDGE` 0.06 (or 3PT is under its bar); creation by the higher of handle and shot creation; perimeter D by the higher of perimeter D
and steals; then a reading-29 member takes over only if it clears its own bar and leads the word by `NEW_MEMBER_EDGE` 0.15 (or the
word is under its bar).

**His skill list** (`coverSkills`): every non-modifier noun at or above its `coverBar`, one per family (its naming word at the
family's standing), sorted by `standing − leadEdge + favored`:

- `leadEdge` = 0.03 for mid-range and offensive IQ (`LEAD_EDGE`), 0.08 for foul drawing (`NEW_EDGE`), else 0;
- `favored` = +0.02 (`STICK_TIE`) for a family last season's label named (§11).

`ctx.strong` = the skills of the list at or above their `strongBar`; `nStrong` = how many. His **best family** (`bestFam`) is the
first that isn't offensive IQ; his **top families** (`topFams`) the first `TOP_N` = 4.

**Elite** (`isElite(k)`): his ovr is elite (`eliteOvrOf`: ovr ≥ 55 and his ovr at the league's 90th percentile or more; without a
league table, ovr ≥ 58) **and** his standing at k ≥ 0.92 (`ELITE_PCT`), and for perimeter D also mobile (lateral quickness or speed
at the league median or better).

**2-Way** (`twoWay`): his best standing in the perimeter-D and rim-protection families only (perimD, steal, rimD; not helpD, postD or
switchD: ratings audit 2 A1) ≥ 0.80 **and** his best offensive standing (three, mid, post, finish, handle, creator, pass, foulDraw,
cut, secure, rimRun, roll) ≥ 0.80 **and** max(perimD, rimD) ≥ 0.90 (`TWO_WAY_BAR`, `TWO_WAY_CORE`; was 0.70; the audit proposed 0.80,
which left 2-Way on 20% of players, 0.90 puts it on 11.6%). **3-Level**: three, mid and finish all ≥ 0.78 (`THREE_LEVEL_BAR`).

---

## 7. Candidate names and their scores

`cover.ts pickCoverOnce`. When he has at least one real skill (or one at ovr 50+, or one with a modifier at the word bar), every
kind of name is generated and scored; the highest score wins (§7.4).

### 7.1 The candidates

1. **The user's own special names and gap names** (`nouns.ts CUSTOM_SPECIALS`, 116 names: "Relocation Sniper", "Hub Center",
   "Floor Spacer", "Spark Plug", …). Each has positions, the nouns it names and a hand-written test on standings, sub-ratings,
   traits, ovr and age (e.g. Relocation Sniper: elite ovr, 3PT ≥ 0.92, cutting ≥ 0.85; Rim-Reaping Post Pilot: elite ovr, rim D ≥
   0.92, post ≥ 0.85, passing ≥ 0.70). Also as **2-Way + name** when he is 2-Way, the name names an offensive skill and no defensive
   one, and doesn't already say defense (`SAYS_DEFENSE` regex). _Gap names_ (archaudit 2059) are looser: one of their skills among
   his best `TOP_N + 1` families is enough.
2. **Jack-Of-All-Trades**: 4+ broad real families (`JACK_CLEARED`), his 4th at 0.85 (`JACK_FLAT`), at most 3 elite skills (standing
   ≥ 0.90 among the reading-28 skills), ovr 45+.
3. **Catalog builds as special names** (`specialsAt(pos)`: every build allowed at his position whose name's every word is a noun,
   1-3 nouns, `specialNounsOf`; a build name with an elite word needs his elite ovr and his head noun and best skill elite).
4. **Noun names** (`pushFront`): front words from his best skill alone, his best with each other of his top 4, 3PT + finishing +
   one more when 3-Level, his best with a modifier at the word bar (one real skill), and with 2-Way any one or two of his offensive
   top-4 skills. Each front is ended by:
   - his **position word** (Guard, Wing, Forward, Big: `POS_WORD`),
   - **Bruiser** (a guard or wing whose name says post, rebounding or contact finishing, with strength at the word bar) or
     **Enigma** (consistency trait ≤ 30, ovr 45+, a scoring or creating skill named),
   - a **skill noun** (`SKILL_NOUNS`: the noun of one of the front skills, the others as its front words: "Glass-Cleaning Contact
     Finisher", "Spot-Up Shooter"; the variant follows his sub-ratings, e.g. Spot-Up vs Pull-Up Shooter by the catch-and-shoot vs
     off-the-dribble three subs leading by 10),
   - an **end word** (`END_WORDS`, 31: Walking-Bucket, Engine, Deadeye, Floor General, Architect, Wizard, Maestro, Technician,
     Artist, …, Four, Five). An end word that `covers` a noun replaces that noun's front word and needs its own test (e.g. Deadeye:
     ovr ≥ 55, ovr at the league's 85th percentile, 3PT ≥ 0.95); one that covers nothing must fit the front words (`END_FITS`: a
     Gunner names a jumper, a Connector passing, IQ or handle, …). An end word may add a third skill only from his top 4 and only in
     the front words' own domain (offense or defense).

A noun name says at most `MAX_PARTS` = 3 skills (each family once, 2-Way counts one, 3-Level counts as one), and two words never name
one family.

### 7.2 Which skills a name may name (`listOk`)

When he has a real skill: every named skill clears its bar and is among his best `TOP_N` = 4 families (with 2-Way his defensive
families count as one); a shooting word must be the family's own word (3PT unless mid-range leads by 0.06); his best family must be
covered (named, or by 2-Way); a modifier needs the word bar 0.85. With no real skill, only modifiers at the lead bar 0.70 may name him.

### 7.3 The coverage score (`coverOf`)

For a name with main skills M (their families F(M); 2-Way adds the perimD and rimD families):

```
cover = Σ over his top-4 families f:  (w(p_f) + p_f / 100) × c_f × (0.5 if f = crafty else 1)
        − Σ over his top-2 families f (crafty apart) with c_f = 0:   2 × w(p_f)                     (MISS_TOP2)
        − 0.3 × min(1, max(0, named − 1))                                                          (SECOND_COST)
        − 0.6 × max(0, named − 2)                                                                  (EXTRA_COST)
        + Σ over modifiers in M: 0.1 × w(p)
c_f   = 1 if the name covers f (else, for a many-skills name, GENERIC_COVER 0.52 or ELITE_COVER 0.90)
named = number of families named (offensive IQ counts 0, CRAFTY_NAMED) + 1 for 2-Way; a many-skills name counts as 2
score = cover + bonus − 3 × (share of the league holding this label)                               (SPREAD_PEN)
bonus = 0.15 special names and the user's names (SPECIAL_EDGE; +0.05 more for an elite-only one), 0.35 gap names (GAP_EDGE),
        0.05 an end word (FLAVOR) and 0.05 more for a 3-Level name, 0.01 a one-skill skill noun (SINGLE_NOUN_EDGE), 0 position words
```

`p_f` is the family's standing (0-1), so `p_f / 100` is a tie-breaker of at most 0.01.

### 7.4 The pick

`bestOf`: the highest score; a tie (within 1e-9) to the **less common** label, then to the earlier candidate. Then stickiness
(§11) may keep last season's label instead.

---

## 8. Players with no real skill: the skill pick

When `nStrong = 0`, or `nStrong = 1` at ovr < 50 (`ONE_NOUN_OVR`) with no modifier at the word bar, he gets a **skill name**
(`skillPick`; reading 29 removed the honest/development/depth names):

1. His families best first by standing (members chosen as in §6, steals and shot creation whenever higher; families his position
   rules out are skipped: rim protection on guards, post on PG/G, handle on FC/C below the 40th percentile).
2. If even his best family stands below **0.50** (`SKILL_NAME_MIN`): his **position word alone** ("Guard", "Wing", "Forward", "Big";
   description "A guard without a standout skill yet.").
3. Else the name tries, in order: the pair (his best as the noun, the second as its front word, then the other way round) when the
   second may be named (`coverBar`) and adds more than it costs (`w(p1) + w(p2) − 0.3 > w(p1) − 2 w(p2)`) or stands ≥ 0.65
   (`PAIR_PCT`); his best with a modifier at the word bar; his best alone; the first whose non-skill words keep their promises wins.
   Fallback: his best skill's plain noun.
4. Gap names that fit him compete with the skill name on score.

A skill pick is kept by the same stickiness as any name (`STICK_COVER`, ratings audit 2 A3; it used to never be kept), while every word of last season's name keeps its promise.

---

## 9. Promises, gates and vetoes

A candidate survives only if (`okName`):

- **Promises** (`coverPromises`): each named skill clears its bar and is among his best 4 families; each modifier at its bar (0.70
  with no real skill, else 0.85), and never a modifier alone next to a real skill; then every word that is no skill keeps its
  promise (`WORD_REQ`, listed in `docs/archetypes-list.md`): Gunner/Shotmaker a jumper among the name's skills, 3-Level all three at
  the 78th percentile, Artist finishing or mid-range among his top 3, Step-Back/Shot-Creator the shot-creation sub at the 70th
  percentile, Slash a handle at the 50th and speed at the 70th, trait words their trait (Motor/Relentless motor ≥ 50, Hustle/Pest
  hustle ≥ 55, Clutch/Closer clutch ≥ 55, Savvy/Veteran savvy, …), elite words an elite ovr, Jack 4 skills in the top 30%.
- **Name checks** (`nameProblem`): no repeated word (tokens over 2 letters), no "Scoring … Scorer", at most 4 concepts, no idea
  twice, no opposites (rim-protection words with Mid-Range/Sniper words; Lockdown/Defensive with Offensive-Minded; Earthbound with
  High-Flying/Speedy). Skill-noun names also may not repeat a 5-letter stem (`stemRepeat`: no "Rebounding Rebounder").
- **Position gates** (`wordsFit`, `nounFitsPos`): rim-protection words (Rim-Protect, Shot-Eras, Shot-Blocking, Paint Protector,
  Backline, …) never on PG/G/SG; post words never on PG/G; primary-handler words (Ball-Handling, Handler, Floor General, Point,
  Playmak, Dimer, Distributor) on FC/C only with handle at the 40th percentile or better; Stretch only on PF/FC/C; Four only on F/PF;
  Five only on FC/C; trait words in special names need the trait (Screen/Rolling screen ≥ 50, Hustle ≥ 55, Off-Ball ≥ 55, Motor ≥ 55,
  Clutch ≥ 55, Ruthless competitiveness ≥ 55, Savvy ≥ 55, Iron durability ≥ 55, Versatile/Switchable defensive versatility ≥ 55).
- **The user's vetoes**: a name he marked "Doesn't fit" for this player (own) or for a player within 0.08 mean league-standing
  distance over the reading-28 skills (`REJECT_NEAR`) is never proposed.

---

## 10. Composing the name and the description

### 10.1 Ids and words (`v2/grammar.ts`)

A composed label's id is `v2:<role>+<desc>+…:<group>[:<word>=<variant index>,…]`; a build's id is its own (`merges.data.ts` maps merged
builds). Roles are the head (position words, end words, skill nouns, the user's names); descriptors are front words with a slot
(0: 2-Way and trait words; 1: style; 2: skills), written in slot order then the fixed `DESCRIPTORS` order (`orderDescs`). The noun
words come from `NOUN_DESC` (front form, elite form, by-group form: 3PT is "Stretch" for bigs; the elite form, e.g. Sharpshooting,
Shot-Erasing, Lockdown, Shot-Creating, while `isElite`), or a sub-rating word when one sub leads another by 10 (`SUB_WORD`: Spot-Up /
Pull-Up threes for guards and wings, Power-Finishing / Finesse, Close-Range / Floater for small posts, Shifty / Steady handles,
Shot-Blocking rim protection, Twitchy speed). A front noun with one word gets a second (`frontWords`): his strongest trait keyword
(`TRAIT_KEYWORDS`: Clutch-Time at clutch ≥ 75 and ovr 50+, Savvy ≥ 75 at 30+, Iron at durability ≥ 75 with endu ≥ 70, Versatile,
Rolling, Pop, Demon, Off-Ball, Hustle at 70+), else Long when his wingspan is long for his height (`isLong`). Finishing + leaping
both at 0.85 become one word, Highlight-Reel.

`composeName` = the user's combo name if one exists (`COMBO_NAMES`, e.g. rimProtector + physical = "Rugged Rim Protector"), else the
descriptor words then the role word (the role's short form after a style or skill word: "Creator", "Bully").

### 10.2 What is shown: dedupe and compaction (`v2/naming.ts`, applied at render time from the id)

1. **Idea dedupe** (`dedupeDescs`): every word claims an idea (`IDEA`: defensive/lockdown → perD, rimProtecting/shotErasing/
   helpSide/postDefending → rimD, glass/boardHunting → reb, …; roles too: kPasser → pass, ePoint → handle+pass, …). A descriptor whose
   idea the role or an earlier descriptor already says is dropped (perD, rimD and switchD count as the same claim, except that one
   perimeter plus one rim word are a real pair and are kept, `defPair`). The same check (`ideaClash`) inside `compatible()` stops the
   reading from proposing such pairs.
2. **Pair names** (`compactName`): a name of 4+ words (`wordCount`, "3 & D" one unit), or a position role carrying two skill words,
   or a defensive pair, is replaced by the hand-written name of its two skill ideas (`PAIR_NAMES`, by group where it differs:
   finish+reb → Paint Enforcer (big) / Glass-Crashing Finisher; perD+three → 3 & D Guard/Wing/Big; handle+pass → Lead Guard / Point
   Forward / Point Center; perD+rimD → Switch Big / Switchable Defender; finish+foul → And-One Artist; …). The pair is looked up
   between the two skill words first when the role is a position word, then each skill word with the role's idea. 2-Way (or a trait
   word) stays in front while the name stays at 3 words.
3. **Trims**: with no pair name, a name past 3 words drops its style word, then its second skill word, then the 2-Way/trait word,
   until 3 words.

The id never changes; the stored label re-renders with these rules.

### 10.3 Descriptions

- A build or user's name: its own description (`defs.data.ts`, `customDefs.data.ts`; the name at his position via
  `posNames.ts nameAt`, e.g. "Five" only on a center).
- A composed name (`describeDynamic`): the role's head and own clause (`ROLE_PARTS`, `ROLE_HEAD`: "A center", "A power forward", "A
  guard", …; else split from the role's description at "who" or ":") plus one clause per descriptor (`DESC_PHRASE`, else the concept
  phrase); modifiers ride on the clause they qualify ("… sets up teammates without turning the ball over"), several "scores …"
  clauses merge ("scores from mid-range and in the post"), 2-Way adds "defends his position" last:
  `"<Head> who <clause>, <clause> and <clause>."` Every word of the full id is described, including words compaction dropped from
  the shown name.

### 10.4 Families of a label

A build's family is its name's head concept with the size of its positions (`families.ts familyRule`: pass → playmaker, rimD →
rimProtector, catch-and-shoot words → shooter (stretchBig for bigs-only), post/finish words → postBig for bigs-only, …, 10 families);
a composed name's from its role (`role.family`) or the head word of its full name (`grammar.ts familyOfName`).

---

## 11. Stickiness, storage and staleness

- **Stored** at the start of every preseason (`updateArchetypesForPreseason`, after development), for every player on a roster or in
  free agency, as `{ season, id, v: 29, tier, conf, also, why }` (`helpers.ts toStored`). A new league gets first entries at
  creation; a drafted prospect keeps his **scouted** label (`scouted: true`) until his first preseason; prospects and players with no
  valid entry are read live (`archetypeFor`), and page views never store anything.
- **Last season's label** is passed as `previousId` unless it is stale (`v` < 29) or scouted. In the noun reading (`pickCoverTies`,
  end of `pickCoverOnce`):
  1. near ties (within 0.02) in his skill order go to the families last season's label named (`favored`, +0.02);
  2. if the fresh pick is not last season's id, the reading is re-run with every standing **+0.02** and then **−0.02**
     (`STICK_BOOST` slack: a bar he must reach, or one he must stay under); if that yields last season's id and it still covers his
     top two families, it is kept ("kept from last season");
  3. else last season's main name is rebuilt (its special, user's name, Jack or composed words) and kept if it still passes every
     rule, covers his top two families and scores at least the fresh pick − 0.1 (`STICK_COVER`);
  4. a **skill pick** (§8) is never kept by stickiness, and a label from an older reading is re-read from scratch.
- **Staleness**: after a reading-version bump every stored entry is stale; `restoreStaleArchetypes` re-reads them in the background
  on league load (no stickiness for stale entries), and pages read stale players live until then.
- **Validity** (`viewOf`): an entry whose build no longer exists, whose positions exclude his current position, or that needs a
  setting now off (a trait label with traits off, an expanded label with Expanded Ratings off) is not shown; he is read live.
- **The user's pick** (Archetypes → "This fits better"/"Doesn't fit") overrides the label while his position allows it; the picks
  also feed the neighbour voters and the vetoes.

---

## 12. Confidence, tier and prospects

- **Confidence** (stored ×100): the noun reading's `confFor(main)`: with `low` the lowest standing among the named skills and `next`
  the standing of the best skill family not named (0.6 if none): `0.40 + 0.35 × min(1, (low − 0.70)/0.20) + 0.25 × clamp01((low −
  next)/0.10)`, rounded to 0.01 (the middle term is not floored, so a name under the 70th percentile scores below 0.40 + gap; 0.5
  for a name with no skill; Jack 0.6).
- **Tier** shown with the label (`archetype.ts shownTier`): his ovr as the user's scouts see it, as a percentile of the league's ovr
  table (`norms.ovr`): Franchise ≥ 99.3%, Star ≥ 96%, Starter ≥ 80%, Rotation ≥ 50%, Bench ≥ 20%, else Fringe
  (`classify.ts tierFromPercentile`); none under the No Visible Ratings challenge.
- **Elite words** need an elite ovr (§6), so a weak league has no elite labels at all; real-player leagues use their own ovr table.
- **Prospects**: read from the scouted ratings, ovr and pot (one fuzz offset on every rating but height and wingspan), against the
  **league's** tables (the noun reading has no prospect table; the classic reading reads `norms.prospect`). Because fuzz moves every
  standing the same way, a prospect's label can change with the scouting draw: in the worked examples below, ±4 points of fuzz
  changed 3 of 6 labels. The label is stored as scouted when he is drafted and replaced by his true reading at his first preseason.

---

## 13. The classic reading and the v2 voters

Still computed by `classifyV2` for the "why" rows, runners-up and explanations; it no longer picks the label (§1).

**Dimensions** (`composites.ts compositeValues`, 29): the BBGM composites (expanded weights where they exist) usg, drb, pss, rim,
post, three, ft, reb, dint, dper, blk, ath, end, stl, draw; `mid` = the mid-range make (fg 1, stre .2: since the first ratings audit,
not the stock composite with oiq −0.5); raw ratings spd, jmp, stre, oiq, diq, hgt, pdef, idef (diq without expanded ratings);
styles len = (50 + wng − hgt)/100, cs = (50 + csh − dsh)/100, orl = (50 + oreb − dreb)/100, sec = (50 + bsc − ballSecurityBase)/100;
fin = (0.6 dnk + 0.4 ins)/100.

**Z-scores** (`norms.ts zVector`): each dimension's percentile in the league's 101-point quantiles → probit, clamped ±2.65 (`rawZ`).
"For his size": `(z − β z_hgt) / max(√(1 − β²), 0.55)`, β the dimension's correlation with height. His **level** (the mean of 16
core dimensions, read at an ordinary wingspan) is subtracted from every dimension, so the reading is the **shape** of his game.
`pz`: z against his position bucket's 21-point table (absolute, not level-adjusted).

**Prepared reading** (`score.ts prepare`): spd, jmp, endu given back up to +2.5 a year after 30 (max +12, capped at 65:
`ageAdjusted`); size-driven skills partly absolute (`ABS_MIX`: blk, dint .4, reb .3, rim, post .25); blended reading
`b = 0.75 z + 0.25 pz` (`BLEND_W`); match reading `z + 0.2 (pz − pzLevel − z)` (`MATCH_ABS_W`); sub-rating leans and play types in
`style`.

**Skill classes** (`classValues`): shoot = three; mid; finish = max(fin, rim, draw); post; handle = drb; pass = pss; reb; rimD =
max(blk, dint) capped at idef + 1 (bigs: at least idef); perD = max(dper, stl) capped at pdef + 1 (expanded: at least pdef); ath =
max(ath, spd, jmp); plus sub-rating leans ×0.15 (rimD .7 blk + .3 idf, perD .6 pdf + .4 stl, post pst, shoot ½ rng, handle ½ (hnd +
crt)); stre; def = max(perD, rimD, diq); score = max(shoot, mid, post, finish − 0.3).

**Build match** (`rawMatch`): for every build profile (`defs.data.ts`, `customDefs.data.ts`): importance `0.3 + |w|` per dimension,
target `0.55 w`; `match = 1/(1 + Σ imp × (overshoot ? 0.3 : 1) × (z − target)² / Σ imp) × gate(hgt)` with
`gate = exp(−(d/5)²)` outside the build's height range, ×0.6 per missing required skill label, ×1.04 per bonus label. Read against
the build's league table of matches among its peers (`match.ts buildNorms`: players at allowed positions inside the height gate,
61-point table on a normal grid; fewer than 40 peers → the reference table) as a z (`matchZ`).

**Build score** (`classify.ts scoreTerms`, `weighTerms`): the fitted model (`fittedExpanded.data.ts`) weighs ~30 terms per build:
match z, rarity, calibration bias, star weight, standout bonus (classes above 0.9 that the profile features), two-way and passing-big
bonuses, signature, need and promise shortfalls (`PROMISE_K` 2.5, floor 0 z, Sniper 0.8 z), absolute floors, no-shot and touch
penalties, sub-rating and play-type terms, class features, plus the family classifier's log-probability (`familyTerms`). `classify`
takes the best with its own hysteresis.

**v2 voters** (`engine.ts`): the classic label's family, the family classifier, and the 15 nearest labeled players (`knn.ts`: the
user's 2K list, the judged answer key, the user's picks) vote a family; roles and descriptors are tested within it (`tests.ts`), with
composed names, presets and hysteresis 1.2. With the noun reading on (the shipped setting) all of this is overridden by the noun pick.

---

## 14. The 2K label source option

League Extras → Archetypes → **Archetype Label Source** (`archetypeLabelSource`, default "game"):

- **Game archetypes**: the label above for everyone.
- **2K labels when known**: a real player in the user's NBA 2K list (`archetypes/user2k.data.ts`) shows 2K's archetype; the game's
  label is kept as `gameLabel` in the player info.
- **Show both**: the game's label with 2K's as a small second line.

Matching (`twoK/user2kLookup.ts user2kLabel`): by real-player id (`srID`, the list's slug) and season: an all-time entry only in the
season it was matched to; a current (2K26) entry in its season and the one before (`CURRENT_SEASONS_BEFORE` 1); the stored last name
must still match (suffixes ignored), so a renamed player keeps the game's label. Random and fictional players never match. 2K labels
never feed back into the reading (except as neighbour votes for the classic voters, §13).

---

## 15. Worked examples

A generated 30-team league (expanded ratings and sub-ratings on, player traits on with seeds from league seed 12345, the same
league as the second ratings audit's first), read as the game reads it: league norms from its 540 players, `classifyPlayer`. Standings are 0-1 (`lg` league, `gp` his
group, `pct` the lower). Scores are `coverOf` + bonuses (§7.3). Reproduce on a league built as in
`src/test/ovrFit/audit2.script.test.ts`, with `v2/cover.ts setCoverDebug` to print the candidates and their scores and
`archetype.ts fuzzedArchetypeLabel` for §15.5.

### 15.1 A low-ovr big: "Passer" (pid 63, FC, ovr 40, age 20)

Ratings: hgt 64, wng 62, stre 42, spd 27, jmp 45, ins 32, dnk 33, fg 35, tp 45, oiq 29, diq 40, drb 47, pss 51, reb 46, idef 48.

| Skill  | value | league | group (bigs) | standing |
| ------ | ----- | ------ | ------------ | -------- |
| pass   | 51    | .675   | .825         | **.675** |
| rimD   | 51.5  | .763   | .600         | .600     |
| three  | 45    | .475   | .750         | .475     |
| handle | 47    | .450   | .750         | .450     |
| reb    | 46    | .475   | .275         | .275     |

Only passing clears its bar (.675 ≥ .65), and it is not a real skill (< .70): `nStrong` = 0 → **skill pick** (§8). Best family
passing (.675 ≥ .50); the second, rim protection (.60), neither clears its bar nor reaches 0.65 → no pair; no modifier at 0.85. The
passing noun: vision and accuracy within 10 of each other → plain **Passer** (`kPasser`). Score `w(.675) + .00675 = 0.375 +
0.007 = 0.38`. Name "Passer"; description: the role's "Moves the ball and finds teammates." at his group → "A big who moves the ball
and finds teammates." Confidence `0.40 + 0.35 × (.675 − .70)/.20 + 0.25 × (.675 − .60)/.10 = 0.40 − 0.044 + 0.188 = 0.54` (no other skill clears a bar, so
`next` = 0.6). Tier: Bench (his ovr at the league's 20-50th percentile).

### 15.2 A power forward: "Paint Enforcer" (pid 327, PF, ovr 41, age 21)

Ratings: hgt 58, stre 53, jmp 51, dnk 60, ins 46, reb 66 (oreb 57, dreb 75), wng 62, idef 44, pdef 26.

| Skill               | league | group | standing                 |
| ------------------- | ------ | ----- | ------------------------ |
| finish              | .900   | .850  | **.850**                 |
| reb                 | .913   | .825  | **.825**                 |
| roll (new)          | .873   | .697  | .697 (under its .80 bar) |
| rimRun (new)        | .761   | .798  | .761 (under .80)         |
| strength (modifier) | .725   | .650  | .650                     |

Skills: finishing (.85), rebounding (.825), both real (≥ .70), `nStrong` = 2. Top families [finish, reb]. Candidates:

| Candidate                                                             | cover                                    | bonus          | score                            |
| --------------------------------------------------------------------- | ---------------------------------------- | -------------- | -------------------------------- |
| Four + Glass-Cleaning + Paint-Finishing (`eFour`)                     | (1 + .0085) + (1 + .00825) − 0.3 = 1.717 | +0.05 end word | **1.767**                        |
| Forward + the same words (`posForward`)                               | 1.717                                    | 0              | 1.717                            |
| Finisher + Glass-Cleaning / Rebounder + Paint-Finishing (skill nouns) | 1.717                                    | 0              | 1.717                            |
| Glue Big (user's gap name)                                            |                                          |                | 1.099                            |
| Four + Paint-Finishing alone                                          | 1.009 − 2 × w(.825) = −0.99              | +0.05          | −0.94 (leaves out a top-2 skill) |

Winner: `v2:eFour+glass+rimFinishing:big`. Full name "Glass-Cleaning Paint-Finishing Four" is 4 words → compaction: Four is a
position role with two skill ideas (reb, finish) → pair name **"Paint Enforcer"** (big). Description: "A power forward who cleans
the glass and finishes in the paint." Runner-up (stored with the reason): "Glass-Cleaning Paint-Finishing Forward" at 1.72.

### 15.3 A starting center: "2-Way Paint Enforcer" (pid 126, C, ovr 68, age 24)

Ratings: hgt 70, wng 86, stre 80, spd 59, jmp 35, dnk 71, reb 69 (oreb 71, dreb 67), idef 70, pdef 60, diq 65.

Traits as scouted (visible): motor 75, defensive versatility 66, screen 37, handle 51.

Standings (top): length 1.00 (modifier), postD .993, strength .982 (modifier), roll .972, rimRun .94, **finish .94**, helpD .93,
**perimD .925**, transition .92 (modifier), cut .914, steal .909, **oreb .90**, foulDraw .891, **reb .883**, rimD .871.

Families (best member): rimD .993 (post D), finish .972 (roll), perimD .925, reb .90 (oreb), foulDraw .891 (sorted at .811 by its
0.08 edge). Top 4: rimD, finish, perimD, reb. **2-Way**: best defensive .993, best offensive .972, max(perimD, rimD) .925 → yes.

Best candidate: end word **Workhorse** (`eWorkhorse`: endurance ≥ 75 and motor or durability ≥ 70; his are 80 and 75) + 2-Way + Glass-Cleaning + Paint-Finishing: it
covers finish and reb, and 2-Way covers perimD and rimD → `Σ (1 + p/100)` over all four = 4.038; named = 2 families + 2-Way = 3 →
−0.3 − 0.6 → 3.138; +0.05 end word → **3.188**. Big / skill-noun variants 3.138; without rebounding 2.779. Full name "2-Way
Glass-Cleaning Paint-Finishing Workhorse" (5 words) → Workhorse is a position-like role, so its two skill ideas take their pair name
(finish+reb at big), 2-Way kept in front → shown **"2-Way Paint Enforcer"**. Description, from every word of the id: "A workhorse who
logs heavy minutes, cleans the glass, finishes in the paint and defends his position." (the shown name has lost the Workhorse word
the description still explains). Tier: Star.

### 15.4 A star shooting guard: "2-Way Relocation Sniper" (pid 123, SG, ovr 81, age 33)

Ratings: tp 96 (csh 97, dsh 83), fg 84, ft 95, stre 87, endu 91, oiq 78, dnk 63, ins 67, drb 66, pss 71, hgt 49, spd 62, pdef 51,
idef 63, bsc 79. Traits as scouted: off-ball 65, motor 79, clutch 79.

Standings: three 1.00, strength .989, crafty .989, cut .989, foulDraw .985, transition .978, postD .975, switchD .961, mid .958, roll
.955, post .95, secure .948, finish .933, helpD .883. Elite ovr (top 10% of the league, ≥ 55); 3PT ≥ .92 → elite.

Top families: three (1.00), finish (.989 via cutting), rimD (.975 via post D), perimD (.961 via switchability). 2-Way: best D .975,
best O .989, max(perimD, rimD) ≥ .70 → yes.

| Candidate                                                                                                                                    | score                          |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| **2-Way + Relocation Sniper** (user's name `s4RelocationSniper`: elite ovr, 3PT ≥ .92, cutting ≥ .85; covers cut + three, 2-Way the defense) | 4.039 − 0.9 + 0.15 = **3.289** |
| 2-Way 3-Level Scorer (`eScorer`: three, mid, finish)                                                                                         | 3.139 + 0.05 + 0.05 = 3.239    |
| 2-Way Crafty 3-Level Scorer (the same with offensive IQ, a free flavor word)                                                                 | 3.239                          |
| 2-Way Sharpshooting Artist, 2-Way 3-Level Guard, 2-Way … Walking-Bucket, 2-Way … Deadeye                                                     | 3.189                          |

Label: **"2-Way Relocation Sniper"** — "An elite shooter who relocates without the ball for open threes and defends his position."
Tier: Franchise. Note what the reading reads here: his "cutting" is mean(spot-up sub 75, dnk 63, spd 62) plus the off-ball nudge,
and his 2-Way comes from **post defense** (strength 87, his interior-D sub) although his perimeter defense rating is 51 (§16).

### 15.5 Prospect fuzz

The same players read as prospects with a scouting fuzz of −8 / −4 / +4 / +8 (`fuzzedArchetypeLabel`):

| Player   | −8                         | −4                          | true                    | +4                             | +8                          |
| -------- | -------------------------- | --------------------------- | ----------------------- | ------------------------------ | --------------------------- |
| 63 (FC)  | Big                        | Passer                      | Passer                  | Playmaking Rim-Protecting Five | 2-Way Hub Center            |
| 327 (PF) | Contact Finisher           | Paint Enforcer              | Paint Enforcer          | Paint Enforcer                 | Rim-Wrecking Glass Guardian |
| 126 (C)  | 2-Way Paint-Finishing Five | 2-Way Glass-Cleaning Artist | 2-Way Paint Enforcer    | 2-Way Paint Enforcer           | 2-Way Paint Enforcer        |
| 123 (SG) | Crafty 3-Level Scorer      | 2-Way 3-Level Scorer        | 2-Way Relocation Sniper | 2-Way 3-Level Shot Creator     | Unicorn Two-Way Swingman    |

Fuzz sd is 1-3 points by scouting level (cutoff 1-8), so ±4 is a large but possible draw; every standing moves together, which is
what moves a prospect across the bars.

---

## 16. Observations

Read from the formulas and measured on generated leagues (`docs/ratings-audit-2.md` has the numbers and proposals):

- **2-Way is common**: about a quarter of all players (24% of guards, 30% of wings, 24% of bigs) carry it, because the defensive side
  is the best of six defensive skills (post D and help D read strength, size and defensive IQ) at the 80th percentile; one guard or
  wing in twelve with 2-Way has a perimeter-defense rating below his group's median.
- **Rim-protection words on wings** (allowed: only guards are gated) go to wings who block no more than an average wing in games.
- **Face-value ratings**: finishing words read `dnk`, post words `ins`, mid-range words `fg`, while the sim values those ratings
  least (finishing is 58% height in the at-rim make). Labels still predict play well for shooting, rebounding and passing words
  (holders +0.9, +1.0, +0.7 sd above their group in 3PA, rebounds, assists per 36) and less for finishing (+0.4 sd at-rim attempts).
- **Many names**: about 600 distinct labels among 1,560 players of four leagues; a quarter of players hold a label no one else does.
- **Skill picks are never sticky** (§11), so low-ovr players' labels can change every season with small rating moves.
- **The runner-up in the reason line** is written with `composeName` (the full id words), so it can differ from how that name would be
  shown (e.g. "2-Way Glass-Cleaning Paint-Finishing Big" would display as "2-Way Paint Enforcer").
