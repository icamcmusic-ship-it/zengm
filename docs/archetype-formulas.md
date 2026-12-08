# Archetype formulas (basketball)

**Current as of 2026-12-08, archetype reading 33** (`src/common/archetypes/helpers.ts ARCHETYPE_READING_VERSION`), branch
`claude/affectionate-brown-brd8cd`. Reading 33 applies the archetype and position review of ExportPlayers2, 2050 (§0); reading 32
the archetype review of League 1, 2082 (§0b). Where a later section still describes an older reading, §0 and §0b say what replaced
it.

The complete, exact formulas of the archetype engine, read from the code: what it reads about a player, how each reading is
computed and normalised against the league, how candidate names are scored and chosen, how names, descriptions and evidence lines
are composed, how labels are stored and kept from season to season, where the label is shown, and the 2K label source option.
The worked examples at the end were produced by running the engine on a generated league (§15), not computed by hand.

What this version covers that the previous one (reading 29/30, with a reading-31 addendum) did not have in its sections: the
user's naming patch (`v2/naming.ts`: idea dedupe, pair names, dynamic descriptions that drop a role word the shown name dropped);
ratings audit 2 (the 2-Way core bar, rim words need a blocking standing, finishing reads the sim's at-rim make); reading 31 from
the 2061 audit (elite by the skill, Good/Great/Elite tiers, base-rating word tests, 2-Way by position, stickiness within 0.05 and
never a lower tier, the sub-ratings choosing the kind of shooter, trait words at 75, the honest low end, tentative labels under
confidence 35, 16 new catalog names, norms against rotation players, the contradiction lint, the production re-weighted skill
values, evidence on hover); the kept-label promise re-check (`v2/cover.ts keepsPromises`); the label in the player popup and the
game data download.

Companion documents: `docs/archetypes-list.md` (every name, generated from the code by `v2/archetypeList.script.test.ts`; re-run on
this code, it is unchanged), `docs/archetype-rulebook.md` (the judging rulebook), `docs/ratings-guide.md` §8 (summary),
`docs/ratings-audit-2.md` (labels against what players do in games).

Contents: [0. Reading 33](#0-reading-33-the-archetype-and-position-review-of-exportplayers2-2050) · [0b. Reading 32](#0b-reading-32-the-archetype-review-of-league-1-2082) · [1. Pipeline](#1-the-pipeline-at-a-glance) · [2. Inputs](#2-inputs) · [3. Norms](#3-league-norms) ·
[4. Skill values](#4-the-skills-nouns-and-their-values) · [5. Standings](#5-standings-league-and-position-group) ·
[6. Families, bars, tiers](#6-families-bars-tiers-and-his-skill-list) · [7. Candidates and scores](#7-candidate-names-and-their-scores) ·
[8. Low-skill players](#8-players-with-no-real-skill-the-skill-pick) · [9. Promises and word tests](#9-promises-word-tests-gates-and-vetoes) ·
[10. Names, descriptions, evidence](#10-composing-the-name-the-description-and-the-evidence) · [11. Stability](#11-stickiness-storage-and-staleness) ·
[12. Confidence, tier, prospects, display](#12-confidence-tier-prospects-and-where-the-label-is-shown) · [13. Classic reading](#13-the-classic-reading-and-the-v2-voters) ·
[14. 2K label source](#14-the-2k-label-source-option) · [15. Worked examples](#15-worked-examples) · [16. Observations](#16-observations)

---

## 0. Reading 33: the archetype and position review of ExportPlayers2, 2050

The review (903 players of a 2050 export, 145 disagreements, 92 partial; 26 top players by hand) found the names better than in 2082
but the best players named by a lesser skill, defensive words carried by speed, "Ball Handler" and "Rebounder" as catch-alls, generic
names on players with a clear lead skill, and too many tall non-handling guards. Its CSV gives no ratings (only the excerpts quoted in
its "Why" column), so its players could not be re-read and no match rate against its verdicts can be computed; generated leagues stand
in, as for the 2082 review. Every finding and what was done:

| Finding (review)                                                                                                                                | Change (code)                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Named skill weaker than his best (75); leads with a lesser skill (44); skips his best (28)                                                      | `cover.ts listOk`: a name says his best families in order: no family it names may have an unnamed family `SKIP_EDGE` 0.10 above it, and none under `MOD_MIN` 0.70 while any better one goes unnamed (with 2-Way, his defense counts as named). The review's stricter "second word only from a family at the 80th within 0.15" was not applied: it removed most two-skill names                                                            |
| Defensive words ride on speed (Ball Hawk on Steals 46-66; stopper words on pdef < 60)                                                           | `nouns.ts baseWordProblems`: steals words (Ball Hawk, Interceptor, Pick-Pocket, Pest, Havoc, Defensive Playmaker) need the Steals rating (sub, or diq) 65+ (`STEAL_WORD_MIN`); perimeter-defense words on a guard or wing (Stopper, Lockdown, Perimeter / Positional Defender, 3 & D, Point-of-Attack, Defensive, Switchable, 1-through-4, ...) pdef 60+ (`DEF_WORD_PDEF`). The skill values already read no speed since reading 32 (§0b) |
| Mobility words on Lateral 1-31 (Veteran Stopper, Switch Big, Switch-Defending, Roaming, Cutter)                                                 | `TOOL_PREMISES`: Switch, Roaming, Stopper, Attacker, Ball Hawk, Cutter, Rim Runner need mobility, the better of lateral quickness and straight-line speed, at the league's 40th (`MOBILITY_PCT`), re-tested every season (kept labels too). Slow defenders get Positional Defender / Post Defender, with Veteran at savvy 65+ and oiq 70+ ("Veteran Positional Defender", "Veteran Post Defender": composed, not new ids)                 |
| The shown name escapes the tests ("Switch Big" is a pair display of perimeter D + rim D; "Pressure Cooker" is stored as "Point-of-Attack Pest") | `cover.ts shownOk`: a composed name's shown form (`displayName`) passes `wordsFit` and `baseWordProblems` too; a catalog name's own name as well as its position name (`specialOk`)                                                                                                                                                                                                                                                       |
| 2-Way on pdef 66-68                                                                                                                             | `nouns.ts twoWayBy`: and the rating, pdef 70+ on a guard or wing, idef 70+ on a big (`TWO_WAY_RATING`)                                                                                                                                                                                                                                                                                                                                    |
| Catalog names that qualify never win (Limitless Sniper, Complete Shooter, Board Eater, Two-Way Post Anchor, Table Setter)                       | `cover.ts CATALOG_FIRST`: when one qualifies it is his name unless a 2-Way name wins, and a kept label never displaces it                                                                                                                                                                                                                                                                                                                 |
| Generic names on players with a lead skill (Swiss-Army-Knife, Glue Forward, Glue Big, Jack)                                                     | `GENERIC_KEYS`: only for a generalist, 4+ families at the 85th with no family leading the next by 0.10 (`GENERIC_FAMS`, `GENERIC_FAM_PCT`, `GENERIC_LEAD`). Raw Athlete was left (it names a young athlete with no skill on purpose)                                                                                                                                                                                                      |
| "Ball Handler" unchecked (17 of 18 under the 70th in handle and creation)                                                                       | `SKILL_NOUNS` kBallHandler: handle or shot creation at the Good tier (`BALL_HANDLER_PCT` 0.70); the skill pick's plain noun keeps its own test                                                                                                                                                                                                                                                                                            |
| "Rebounder" the catch-all (55 players; 12 with another best skill)                                                                              | `skillPick`: rebounding is named only when it is his best family (else it is tried last). The review's "relative best against his own profile" was not added: with rebounding moved last the catch-all went                                                                                                                                                                                                                               |
| Finishing bigs got another name (24)                                                                                                            | finishing words read the finishing skill, max(dnk, mean(dnk, Contact, Finesse)), 60+ at the 65th; only the dunk and above-the-rim words (`DUNK_WORDS_RE`) still read dnk. The lint's dnk check is unchanged and stays at 0                                                                                                                                                                                                                |
| A family whose words he can't have counts against his confidence                                                                                | `confFor`: the "next family" is the best one he could be named by (`baseFamOk`, now probing perimeter D with "Perimeter Defender" and "Ball Hawk")                                                                                                                                                                                                                                                                                        |
| Bare "Point"                                                                                                                                    | `BARE_POSITION_RE`: no shown name that is only a position word                                                                                                                                                                                                                                                                                                                                                                            |
| Position words disagree with the position (Do-It-All Wing on a PF, 3 & D Two Guard on a PG)                                                     | `wordsFit`: no "Wing" on PF/FC/C, no "Two Guard" on a PG; Do-It-All Wing is GF/SF/F and a big star is a **Do-It-All Big**. Positions themselves: the position audit below                                                                                                                                                                                                                                                                 |
| New hardcoded names                                                                                                                             | `REVIEW_2050_SPECIALS`: Do-It-All Big, Jet Shot Creator, Jumbo Playmaker (6'6"+ guard), Two-Way Post Playmaker, Power Stretch Four, Two-Way Stretch Anchor, Glass-Cleaning Rim Anchor. The review's other 11 names already existed (reading 32) or are composed (Veteran Post / Positional Defender, Bruising / Crafty Finisher, Lob Threat)                                                                                              |
| New nouns (selfJ, onBall/helpD split, sizeForPos, mobility, relativeBest)                                                                       | mobility applied as a word test (above); selfJ is `pullUpJ` (reading 32); onBall = perimD and help = helpD already exist; sizeForPos and relativeBest not added                                                                                                                                                                                                                                                                           |
| Lint                                                                                                                                            | `v2/lint.ts` adds: steals word on Steals < 60; perimeter-D word on a guard or wing with pdef < 55; 2-Way with pdef (idef on a big) < 65; mobility word on lateral and straight-line both under the 30th; "Wing" on a big; "Two Guard" on a PG; a bare position word                                                                                                                                                                       |

**Positions** (the review's §5, `src/common/archetypes/position.ts`, docs/native-features.md "Improved positions", posaudit): wingspan
capped at ±0.5" of length (`WINGSPAN_CAP_INCHES`); speed and perimeter D out of the build; the guard ceiling 0.8" lower for a
non-playmaker (`GUARD_NONPLAY_DROP`); height gates on his listed height (p.hgt): a 6'6"-6'7" guard needs playmaking at 0.75, a 6'8"+
guard at 0.9, never a big under 6'7", a 7'0"+ wing without playmaking at 0.65 is a big, and a gated player is never an SG through the
wing band; stickiness only within his band; SG centroid 76.98 → 76.4", SG bias 0 → 0.6, GF 1.02 → 0.7. The review's "measure build
against the league" was not applied (it makes better players read bigger) and the "0.75-inch margin" was replaced by band-bound
stickiness. Existing players move the next time they develop (preseason), as before; no recompute on load. The position groups'
noun tables (`nounGroups.data.ts`) were regenerated with `RUN_GATE_SCALE` for the new positions; the league-wide `GATE_REF` was
left as it was (it does not read positions, and its regeneration moved fixture tests for reasons outside this review). Labels
stored by reading 32 are re-read (version 33). **sgpos** (after reading 33): within the guard band PG / G / SG read lead playmaking
(assist% − 0.75 × usage%) instead of playmaking, so the scoring guards are SGs and Gs and the lead playmakers PGs (guards in
generated leagues PG / G / SG 43.5 / 33.7 / 22.9% → 35.2 / 29.3 / 35.6%). The bands and the guard / wing / big groups are
unchanged, so the noun tables and gates are not touched; "Two Guard" and "Point" names follow the new positions through
`wordsFit` and `nameContradictsPosition`, and the classic reading's PG / SG buckets move with them. Three pinned classic builds
follow (Curry, Westbrook, Dončić: now G).

**Measured** (`archetypeAudit.script.test.ts`, 9 generated leagues × 4 seasons, 19,440 labels; the production check on 450 games of
the last season, players with 300+ minutes; reading 32 / reading 33):

| 19,440 labels                                                                                            | Reading 32  | Reading 33  |
| -------------------------------------------------------------------------------------------------------- | ----------- | ----------- |
| Distinct labels per league-season                                                                        | 256         | 243         |
| Lint (each reading's own lint; reading 33's is stricter)                                                 | 1           | 0           |
| Tentative (stored confidence < 35)                                                                       | 22.2%       | 19.0%       |
| 2-Way                                                                                                    | 2.0%        | 1.1%        |
| "Ball Handler" / "Rebounder"                                                                             | 1.7% / 4.0% | 0.8% / 2.3% |
| Generic names (Swiss-Army, Glue, Jack, Raw Athlete)                                                      | 4.5%        | 2.6%        |
| Bare "Point"                                                                                             | 96          | 0           |
| Ball Hawk words / on Steals < 65                                                                         | 701 / 620   | 49 / 0      |
| Defensive words on a guard or wing with pdef < 60                                                        | 1,700       | 1           |
| Stopper words on pdef < 60                                                                               | 86          | 0           |
| Mobility words on lateral and straight-line both < 40                                                    | 177         | 0           |
| 2-Way on pdef (bigs idef) < 70                                                                           | 141         | 0           |
| "Two Guard" on a PG                                                                                      | 10          | 0           |
| Catalog-first names (Limitless Sniper, Complete Shooter, Table Setter, Two-Way Post Anchor, Board Eater) | 54          | 212         |
| Veteran Stopper                                                                                          | 96          | 31          |
| Kept from last season, 31+ / younger                                                                     | 44% / 34%   | 40% / 30%   |

| Words (stat per 36, z in his position group) | R32 holders, mean z | R33 holders, mean z |
| -------------------------------------------- | ------------------- | ------------------- |
| 3PT (3PA)                                    | 447, +0.60          | 464, +0.61          |
| rebounding                                   | 324, +0.90          | 283, +0.98          |
| passing (assists)                            | 402, +0.82          | 402, +0.73          |
| post (post-up FGA)                           | 207, +0.48          | 235, +0.44          |
| mid-range                                    | 221, +0.71          | 220, +0.66          |
| finishing (at-rim FGA)                       | 139, +0.72          | 166, +0.55          |
| steals                                       | 96, +0.34           | 12, +1.10           |
| rim protection (blocks)                      | 62, +0.59           | 73, +0.25           |
| foul drawing                                 | 108, +0.23          | 135, +0.31          |
| 2-Way (steals + blocks)                      | 108, +1.16          | 55, +1.21           |
| creation (FGA + assists)                     | 300, +0.20          | 291, +0.09          |

Most of the finishing and rim-protection fall comes from the positions, not the names: the z is within guards, wings and bigs, and
the position change takes the 6'6"-6'7" bigs and short-armed tall guards out of those groups. With the reading-33 names on the old
positions (3 leagues): finishing +0.67 (R32 +0.77), rim protection +0.46 (+0.80, 15 → 24 holders), creation +0.25 (+0.18); with the new
positions +0.35 / +0.19 / +0.14. Groups of 15-60 holders move ±0.3 from one run to the next.

## 0b. Reading 32: the archetype review of League 1, 2082

The review (752 labelled players, 262 disagreements) named five root causes and a list of fixes; the §16 problems of reading 31
are covered by it. Every finding and the change that applies it:

| Finding (review)                                                                     | Change (code)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Skill values blend in athletic tools (perimeter D reads lateral, rim D jumping, ...) | `v2/nouns.ts NOUN_VALUE`: perimD = mean(pdef, Perimeter D sub); rimD = mean(Blocks, Interior D, idef) (`gateScale.ts rimDValue`); steal = Steals sub (diq without subs); finish = mean(dnk, Contact, Finesse). The ratings-audit-2 rim hold is gone                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Tools table                                                                          | new tool keys `burst` (Straight-Line), `lateral`, `leap` (max jmp, Max Vertical), `reach` (Standing Reach / wng), `size`, with speed, strength, length, motor (`TOOL_KEYS`, in `ATH_KEYS`): never a skill, a word at most                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| The bar is too strict (lower of league and position)                                 | `coverScoresOf`: standing = **average** of league and group percentiles                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Position-only names, "Ball Handler" unchecked fallback                               | `cover.ts skillPick` rewritten: every player is named by his best family at its tier, each word checked; no position-only name, no honest lean name, no unchecked step; `pushComposed` gives a position word only when the shown name is a pair name (`grammar.ts isPairDisplay`)                                                                                                                                                                                                                                                                                                                                                                                               |
| Tier the named skill, never gate it                                                  | `nouns.ts skillTier`: Elite (85+ at the 95th), Great (72+ at the 85th), Good (70th), Role (45th, `ROLE_PCT`), Raw. The tier picks the noun (`SKILL_NOUNS`) and the confidence; "Raw" (`rawD`) for a Raw-tier player 23 and under                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Sub-ratings set the flavor at every tier                                             | `SUB_LEAN` 10 → **6**; `SKILL_NOUNS` rewritten from the review's flavor table (Spot-Up / Pull-Up / Deep-Range / Movement Shooter, Pull-Up and Spot-Up Sharpshooter, Sniper; Pick-and-Pop / Shooting / Stretch Big, Stretch Five Sniper; Pull-Up Artist, Elbow Shooter; Post Bully, Old-School Post Scorer, Back-to-Basket Scorer, Hook-Shot Specialist; Floater Specialist, Close-Range Scorer; Lob Threat, Crafty / Bruising / Power / Finesse Finisher; Shot Blocker, Post Defender, Interior Helper; Positional Defender, Point-of-Attack Stopper, Wing Stopper; Shifty / Steady Ball Handler; Visionary Playmaker, Precision Passer; Glass Crasher, Boxout Big / Rebounder) |
| New skills                                                                           | `touch` (mean Floater, Close Shots: a family of its own, so a small finisher is no longer a vetoed "post"); sub-skills `pullUpJ`, `spotUpJ`, `range`, `vision`, `accuracy`, `dreb`, `blocks`, `interiorD`, `freeThrow`, `veteran` (`SUB_SKILLS`: they choose nouns and test catalog names, never a family)                                                                                                                                                                                                                                                                                                                                                                      |
| Pair names for two strong skills; stars get compound names                           | `cover.ts push`: `PAIR_EDGE` 0.1 for a name naming his two best when the second is at the 80th within 0.15; `TOP_PAIR_EDGE` 0.15 for a name of 2+ skills on a top-15% ovr player; `STAR_ONE_PEN` 0.4 against a one-skill name on a top-5% player with 3+ families at the 90th; star names `Offensive Engine`, `Do-It-All Wing` (`star: true`, 4+ offensive families at the 90th)                                                                                                                                                                                                                                                                                                |
| 2-Way by the numbers, by position                                                    | `nouns.ts twoWayBy`: guards and wings perimD ≥ **0.88** with value 65+, bigs rimD the same; a core offensive family (3PT, mid, post, touch, finishing, handle, creation, passing) ≥ 0.88; ovr above the league's 60th. Its word test adds the tool premise (lateral at the 50th on a guard or wing; a big's blocking composite at the 60th)                                                                                                                                                                                                                                                                                                                                     |
| Every word carries its premise, re-checked each season                               | `baseWordProblems` `TOOL_PREMISES`: Point-of-Attack / Wing Stopper lateral at the 60th; Downhill, Cutter, Roll, Lob, Rim Runner, Rim Rocker, Vertical, Relocation, Movement, Transition speed or leaping at the 50th; Pogo leaping at the 85th; Ball Hawk words quickness at the 40th; rim words the blocking composite at the 60th; stopper words the pdef rating at the 55th; Point-of-Attack perimD at the 70th. A kept label is re-checked with the same tests (`keepsPromises`)                                                                                                                                                                                            |
| Age words                                                                            | `slowVet` (31+, speed and leaping under the 35th): post → Old-School Post Scorer, finishing → Crafty Finisher, stopper → Positional Defender; `veteranD` "Veteran" on a shooting, passing, creation or defense noun at veteran savvy 65+ and oiq 70+ (30+)                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Stickiness on the family                                                             | `pickCoverTies`: last season's label is kept only while the family it led with (`prevLeadFamily`) is still among his two best families; otherwise it is rebuilt, near ties still going to its families                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Confidence from tier and gap                                                         | `cover.ts confFor`: `TIER_CONF` (elite .85, great .70, good .55, role .40, raw .15) + 0.15 × its lead over the next family / 0.15; tentative (≤ 0.30) for a Raw tier, or a one-skill name with the next family within 0.03                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Elite words read any elite skill                                                     | `WORD_REQ` elite check per word (`ELITE_WORD_NOUNS`: Sniper → 3PT, Lockdown → perimeter D, Shot-Erasing → rim D, ...); custom names' `eliteOvr` is the elite tier of a skill they name (`ctxFor`); Sharpshooter and Deep-Range are Great-tier words                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Floor Spacer / Point-of-Attack Stopper win on their bonus                            | Floor Spacer needs 3PT among his two best families; the Point-of-Attack gap name is retired (the perimeter-D noun says it, with its test); a gap name needs one of its skills among his best two (was five); a one-skill gap name never on a top player with two families at the 85th                                                                                                                                                                                                                                                                                                                                                                                           |
| Three catalog names should win more                                                  | `edge` bonus: Complete Shooter +0.15, Two-Way Post Anchor +0.15, Table Setter +0.1 (and its test: Great passing, accuracy 80+ or leading, ball security 80+)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 24 new hardcoded archetypes                                                          | `REVIEW_2082_SPECIALS` (grammar.ts registers them): Jet Slasher, Jet Pull-Up Scorer, High-Flying Finisher, Raw Athlete, Pogo Rim Protector, Pull-Up Playmaker, 2-Way Lead Guard, Shifty Lead Guard, Two-Way Athletic Point Guard, Stretch Help Defender, Stretch Glass Cleaner, Switchable Shot Blocker, Elbow Big, Spot-Up Mid-Range Shooter, Board-Crashing Guard/Wing, Grab-and-Go Handler, Old-School Stretch Big, Old-School Post Scorer, Veteran Paint Anchor, Veteran Floor General, Veteran Point Forward, Professional Shooter; Positional Defender and Crafty Finisher are nouns                                                                                      |
| Foul drawing never leads; the sim's tie-break                                        | `coverSkills` / `familyOrder`: foul drawing never first; `SIM_TIE` 0.01 for 3PT, finishing, perimeter D, rim D                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Steals over perimeter D                                                              | Ball Hawk only when steals lead perimeter D by `STEAL_LEAD` 0.10                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Evidence gaps (pair names, a big's 2-Way)                                            | `v2/evidence.ts`: lines from the shown name, then the full composed name behind it, then the label's own skills (`nounsOfName`); 2-Way cites Blocks, Interior D and idef on a big, Per. D, Perimeter D and Steals on a guard or wing; new words (Boxout, Elbow, Floater, Hook-Shot, Post Defender, Pogo, Jet, Lob)                                                                                                                                                                                                                                                                                                                                                              |
| Lint                                                                                 | `v2/lint.ts` adds: a handle word on drb (or the handle sub) below the league's 35th; a stopper word on pdef below the 40th; a speed or leaping word with both below the 40th; Sniper on tp under 85. Wing rim pair names no longer say "Two-Way" (`naming.ts PAIR_NAMES`)                                                                                                                                                                                                                                                                                                                                                                                                       |

**Measured** (`src/worker/core/player/archetypeAudit.script.test.ts`: 3 generated leagues × 4 seasons, new-league defaults, labels
stored with stickiness, players developed between seasons; then 450 games of the last season in the game sim, players with 300+
minutes; the CSV of the review has no ratings, so its players could not be re-read and generated leagues stand in):

| 6,480 labels                                          | Reading 31                                                                                                                                    | Reading 32                                                                                                                 |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Distinct labels per league-season                     | 226                                                                                                                                           | 254                                                                                                                        |
| Lint contradictions (own lint of each reading)        | 0                                                                                                                                             | 0                                                                                                                          |
| Tentative (stored confidence < 35)                    | 29.3%                                                                                                                                         | 21.5%                                                                                                                      |
| 2-Way                                                 | 3.4%                                                                                                                                          | 1.9%                                                                                                                       |
| Bare position word ("Guard", "Forward")               | 5.0%                                                                                                                                          | 0%                                                                                                                         |
| Ending on a position word (lean names and pair names) | 34.8%                                                                                                                                         | 8.2% (pair and skill nouns only)                                                                                           |
| "Ball Handler"                                        | 3.7% (the most common after POA Stopper; unchecked)                                                                                           | 1.8% (checked)                                                                                                             |
| Stopper words on pdef < 60                            | 180 of 304                                                                                                                                    | 29 of 79                                                                                                                   |
| "Sniper" on tp < 85                                   | 5                                                                                                                                             | 0                                                                                                                          |
| Speed/leaping words on spd and jmp both < 50          | 42                                                                                                                                            | 0                                                                                                                          |
| 2-Way on a guard or wing with pdef < 65               | 59                                                                                                                                            | 5                                                                                                                          |
| Kept from last season, 31+ / younger                  | 45% / 35%                                                                                                                                     | 44% / 35%                                                                                                                  |
| Most common labels                                    | Point-of-Attack Stopper 4.2%, Ball Handler 3.7%, Floor Spacer 3.5%, Ball-Hawking Guard 2.3%, Post-Up Glass Cleaner 1.8%, Mid-Range Guard 1.8% | Rebounder 4.0%, Floor Spacer 3.3%, Mid-Range Shooter 2.5%, Elbow Shooter 1.9%, Ball Handler 1.8%, Shifty Ball Handler 1.7% |

Skill → production (each word's holders, the stat per 36 minutes as a z within his position group; the target is +0.5):

| Words          | Stat            | R31 holders, mean z | R32 holders, mean z | R32 not tentative |
| -------------- | --------------- | ------------------- | ------------------- | ----------------- |
| 3PT            | 3PA             | 145, +0.78          | 138, +0.55          | 111, +0.61        |
| rebounding     | rebounds        | 105, +0.83          | 123, +0.83          | 111, +0.94        |
| passing        | assists         | 183, +0.66          | 137, +0.84          | 132, +0.86        |
| post           | post-up FGA     | 82, +0.54           | 89, +0.56           | 74, +0.64         |
| mid-range      | mid-range FGA   | 61, +0.83           | 78, +0.51           | 59, +0.57         |
| finishing      | at-rim FGA      | 44, +0.64           | 46, +0.83           | 46, +0.83         |
| steals         | steals          | 73, +0.37           | 33, +0.53           | 31, +0.57         |
| rim protection | blocks          | 25, +0.49           | 19, +0.43           | 17, +0.42         |
| foul drawing   | FTA             | 41, +0.34           | 41, +0.27           | 35, +0.34         |
| 2-Way          | steals + blocks | 52, +1.40           | 32, +0.83           | 28, +0.80         |
| creation       | FGA + assists   | 74, +0.48           | 100, +0.32          | 94, +0.36         |

Every player now has a skill name, so Role-tier holders (bench players named by a modest best skill) pull the means down for
3PT, mid-range and creation; passing, finishing and steals rose; 2-Way holders still lead every word. Rim protection without
height and leaping in the value would have fallen to +0.1, so its words carry the blocking composite as their tool premise.

What was not applied as written: the review's 2-Way prototype gave 3.9%; with the tool premise the measured share is 1.9% (at
a 0.85 bar 2.3%, with production +0.73: the 0.88 bar was kept). The veteran keep share did not fall (44% vs 35%): the stale
words it complained of are gone (42 → 0), but a veteran whose lead family is unchanged still keeps his family's name. "Pick-and-Pop
Big" needs the screen trait (a trait word), so without it a Role-tier shooting big is a "Shooting Big".

---

## 1. The pipeline at a glance

Entry points: `src/worker/core/player/archetype.ts` (`classifyPlayer`, `archetypeFor`, `storeArchetype`, `getLeagueNorms`,
`evidenceFor`, `archetypeLabelAt`) and `src/common/archetypes/v2/engine.ts` (`classifyV2`, `classifyV2Label`).

1. **Inputs** (§2): his ratings (true ratings, or scouted for a draft prospect), expanded ratings, sub-ratings, his traits as the
   user's scouts see them, his position, age, ovr and pot. No box score and no play types (`V2_PARAMS.useStats = false`).
2. **Norms** (§3): the league's tables of every skill value, overall and by position group, **built from rotation players** (the
   10 best by ovr on each roster), rebuilt each phase.
3. **The noun reading decides the label** (`v2/cover.ts pickCover`, re-exported as `pickNouns`): 27 skill values (§4) become
   standings against the league and his position group (§5), grouped into families with bars and tiers (§6); every candidate name
   is scored by how much of his best four families it covers (§7), or, with no real skill, he gets a skill or lean name (§8). Every
   word must keep its promise and pass its base-rating test (§9). The winner is composed into a name, a description and evidence
   lines (§10).
4. **The v2 engine around it** (`classifyV2`) still runs the classic reading (§13), the family voters and the role/descriptor tests,
   but the noun reading always returns a name, and that pick replaces whatever the rest chose. The rest only supplies the "why"
   rows, runners-up and the classic build's explanation.
5. **Storage and stickiness** (§11): stored each preseason; last season's label is re-checked and kept only between near-equals
   (within 0.05), never at a lower tier, and only while every word still keeps its promise.
6. **Display** (§12, §14): confidence (greyed as tentative under 35), the ovr tier, evidence on hover, and optionally NBA 2K's own
   label for real players. A contradiction lint (§12) logs labels that contradict their ratings every preseason.

---

## 2. Inputs

`archetype.ts ratingsForArchetype(p, fuzzed = p.tid === UNDRAFTED)`:

- **Base ratings** (15) from his latest ratings row. A missing or non-numeric rating gives no label. With scouting fuzz (draft
  prospects only, and the evidence lines of §10.4 for everyone): every rating except height gets `round(bound(rating + fuzz, 0, 100))`,
  `fuzz = getFuzz(row.fuzz)` (one offset per player; 0 in God Mode or multi-team mode). Everyone else is read from his **true**
  ratings, whatever the user's scouting.
- **Expanded ratings** (`wng`, `pdef`, `idef`, `oreb`, `dreb`, `csh`, `dsh`, `bsc`) when the setting applies to the row; wingspan is
  never fuzzed.
- **Sub-ratings** (25, `common/subRatings.ts SUB_DEFS`); a prospect's are fuzzed with `fuzz + 0.8 |fuzz| × shapeNoise` per sub
  (`subRatings.ts fuzzSubs`). A sub of 0 is read as missing (`nouns.ts sub`).
- **Traits** (`archetypeTraits`): with Player Traits on, every trait as the user's scouts see it (visible traits exact, hidden traits
  with their scouting error until revealed). The skill values read only the visible ones (`nouns.ts SKILL_TRAITS`: offBall, handle,
  defensiveVersatility, screen, motor, hustle); trait words and trait gates read any of them as scouted.
- **Position** (`row.pos`: PG, G, SG, GF, SF, F, PF, FC, C), **age** (`season − born.year`), **ovr** and **pot** (fuzzed like the
  ratings for a prospect). Since sgpos the guards' PG / G / SG split reads **lead playmaking** (assist% − 0.75 × usage%; from
  ratings, passing and handle against the scoring tools), so a high-usage scoring guard is an SG or G and a PG is a lead
  playmaker (docs/native-features.md "Improved positions"). The guard group and the bands are unchanged; which guards sit in the
  classic reading's PG and SG buckets moves (the league's own stat norms follow; `DEFAULT_STAT_NORMS` was not regenerated).
- **Not read**: box score, shot zones, Advanced Tracking play types. 2K badges are cited in the "why" text but never change the label.

**Position groups.** The noun reading uses three (`nouns.ts groupOfPos`, `grammar.ts GROUP_OF`): **guard** PG/G/SG, **wing**
GF/SF/F, **big** PF/FC/C. The classic reading uses five buckets (`norms.ts POS_BUCKET`): PG; SG (G, SG); W (GF, SF); F (F, PF); C
(FC, C).

---

## 3. League norms

`archetype.ts getLeagueNorms()` rebuilds the tables whenever the league, season, phase, Expanded Ratings, Sub-Ratings or Advanced
Tracking setting changes. Rows: every player on a roster or in free agency (not prospects, not retired), read by
`ratingsForArchetype` (true ratings), with his ovr, position, age and team.

With **at least 120 rows** (`MIN_LEAGUE_FOR_NORMS`):

| Table                       | Built by                                        | What it holds                                                                                                                                                                                                                                               |
| --------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| rotation rows               | `v2/gateScale.ts rotationOnly(rows, 120)`       | the `ROTATION_SIZE` = 10 best players by ovr on each team's roster (tid ≥ 0; free agents out). Fewer than 120 such rows: every row                                                                                                                          |
| `nq` (rating quantiles)     | `gateScale.ts ratingQuantiles(rotation rows)`   | 41-point quantiles (0%, 2.5%, … 100%, `RQ_POINTS`) of tp, fg, ins, dnk, spd, jmp, stre, pss, drb, reb, oiq, diq, pdef, idef, hgt, `fin` = max(ins, dnk), `best`, `ath` = max(spd, jmp), ovr, `rimD` (§4), `blkC` and `rimMake` (§4); a key needs 50+ values |
| `ng` (noun group quantiles) | `v2/nouns.ts nounGroupQuantiles(rotation rows)` | 41-point quantiles of **every skill's value**, for `all` and each group (guard, wing, big); a group needs 40+ players, a skill 40+ values                                                                                                                   |
| `common`                    | label counts (all rows)                         | each stored label's share of the league (once 120+ players have a label)                                                                                                                                                                                    |
| `rq`                        | = `nq`                                          | only when at least half the players are real players (`srID`): the absolute gates re-scaled to the league                                                                                                                                                   |
| classic tables              | `match.ts buildNorms` (all rows)                | §13; also `norms.ovr`, the ovr table the shown tier reads                                                                                                                                                                                                   |
| `sub`                       | `subStyle.ts buildSubNorms`                     | the league's spread of sub-ratings around their bases                                                                                                                                                                                                       |

Reading 31 moved `nq` and `ng` to rotation players (free agents, about a quarter of the pool, flattered every standing); the
reference tables used below 120 rows (`gateScale.data.ts GATE_REF`, `nounGroups.data.ts NOUN_GROUP_REF`) were regenerated the same
way (`gateScale.script.test.ts`).

Percentiles from a 41-point table (`gateScale.ts percentileIn`): 0 at or below the minimum, 1 at or above the maximum, else linear
between the two points around the value: `(i − 1 + (x − q[i−1]) / (q[i] − q[i−1])) / 40`.

---

## 4. The skills ("nouns") and their values

`v2/nouns.ts NOUN_VALUE` (and `v2/gateScale.ts` for the three composite values). Each skill has a **value** on the 0-100 scale and
the rating table its percentile is read against when no skill table exists. `sub(r, k)` is the sub-rating (undefined when missing
or 0); `mean` ignores missing terms; nudge(t) = `0.15 × (trait − 50)` for a visible trait (`TRAIT_NUDGE`; 0 without traits);
`clamp100` bounds 0-100.

| Noun                          | Value                                                                                                        | Since / notes                                                                                                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `three` (3PT)                 | `tp`                                                                                                         |                                                                                                                                                                   |
| `mid` (mid-range)             | `fg`                                                                                                         |                                                                                                                                                                   |
| `post` (inside)               | `ins`                                                                                                        |                                                                                                                                                                   |
| `finish` (finishing)          | mean(dnk, sub con or dnk, sub fns or dnk)                                                                    | reading 32: skill ratings only (was the at-rim make composite with height). Reading 33: the finishing **words** read this value too; dunk words read `dnk` (§9.2) |
| `rimD` (rim protection)       | `rimDValue`: mean(blk sub, idf sub, idef (diq without expanded)), the subs when present                      | reading 32: skill ratings only (was mean(blk, hgt, jmp)); rim **words** carry the blocking composite as a tool premise (§0)                                       |
| `perimD` (perimeter D)        | mean(pdef (diq without expanded), sub pdf)                                                                   | reading 32: lateral quickness is a tool (`lateral`)                                                                                                               |
| `steal`                       | sub stl (diq without it)                                                                                     | reading 32: speed is a tool                                                                                                                                       |
| `handle`                      | `drb`                                                                                                        |                                                                                                                                                                   |
| `creator` (shot creation)     | mean(sub crt or drb, drb, oiq)                                                                               | reading 31: oiq added                                                                                                                                             |
| `pass`                        | mean(pss, pss, drb, oiq)                                                                                     | reading 31 (assists/36 r .87 for guards)                                                                                                                          |
| `reb`                         | `reb`                                                                                                        |                                                                                                                                                                   |
| `speed` / `jump` / `strength` | `spd` / `jmp` / `stre`                                                                                       | modifiers                                                                                                                                                         |
| `crafty` (offensive IQ)       | `oiq`                                                                                                        | a flavor word                                                                                                                                                     |
| `foulDraw`                    | mean(sub con or dnk, dnk, drb, mean(ft, dnk, drb))                                                           | reading 31 (free throws drawn follow contact, dunking and the handle; ft a third as much)                                                                         |
| `cut` (off-ball cutting)      | clamp100(mean(sub spu or fg, dnk, spd) + nudge(offBall))                                                     | reading 29                                                                                                                                                        |
| `helpD`                       | mean(diq, diq, idef or hgt)                                                                                  | reading 29                                                                                                                                                        |
| `postD`                       | mean(sub idf or idef or diq, stre, hgt)                                                                      | reading 29                                                                                                                                                        |
| `oreb`                        | sub orb, else oreb, else reb                                                                                 | reading 29                                                                                                                                                        |
| `length`                      | clamp100(mean(wng, 50 + 4 (wng − hgt))), only with a wingspan                                                | modifier                                                                                                                                                          |
| `secure` (ball security)      | clamp100((sub sec or drb) + nudge(handle))                                                                   | reading 29                                                                                                                                                        |
| `switchD`                     | clamp100(mean(sub lat or spd, pdef or diq, idef or diq, 100 − 2 \|hgt − 48\|) + nudge(defensiveVersatility)) | reading 29                                                                                                                                                        |
| `rimRun` (rim running)        | mean(sub mxv or jmp, hgt, dnk, dnk, spd)                                                                     | reading 29                                                                                                                                                        |
| `roll` (screen and roll)      | clamp100(mean(stre, hgt, sub orb or oreb or reb, sub con or dnk) + nudge(screen))                            | reading 29                                                                                                                                                        |
| `transition`                  | mean(spd, dnk, sub flt or ins)                                                                               | modifier                                                                                                                                                          |
| `motor`                       | mean(endu, motor trait (or hustle), hustle (or motor)), only with traits                                     | modifier                                                                                                                                                          |

Two more composite values are read only as gates, never as skills (`gateScale.ts`):

- `blockingValue` (table `blkC`), the sim's blocking composite: expanded `(1.5 hgt + 1.25 wng + 1.5 jmp' + 0.75 idef') / 5`, with
  jmp' the standing-reach sub (`stj`) and idef' the blocks sub when present; stock `(2.5 hgt + 1.5 jmp' + 0.5 diq') / 4.5`.
- `rimMakeValue` (table `rimMake`) is the finishing value above.

**Modifiers** (`ATH_KEYS`): speed, jump, strength, length, transition, motor. They never count as skills; they lead a name only when
he has no real skill, and otherwise add at most one word next to a skill.

**Reading-29 skills** (`NEW_NOUNS`): foulDraw, cut, helpD, postD, oreb, length, secure, switchD, rimRun, roll, transition, motor.
Each reads ratings an older skill also reads, so they have higher bars (§6). The **reading-28 skills** (`OLD_NOUNS`, the other 15)
are what "elite skill" and the many-skills names count.

---

## 5. Standings: league and position group

`nouns.ts coverScores(r, pos, rq, ng, shift, traits)` → for every noun (memoized per ratings object):

```
value     = NOUN_VALUE[k](ratings, traits)                       (missing → standing 0)
league    = percentileIn(ng.all[k], value)                        (else the rating table rq[table(k)] / GATE_REF, else NOUN_GROUP_REF)
group     = percentileIn(ng[group][k], value)                     (else NOUN_GROUP_REF[group][k], else = league)
league'   = clamp01(league + shift),  group' = clamp01(group + shift)     (shift: the slack of a re-check, §11; normally 0)
rimD only: if percentile(blkC, blockingValue) + shift < 0.70 (RIM_BLOCK_PCT):  league' = min(league', 0.55)  (RIM_BLOCK_HOLD)
standing  = pct = (league' + group') / 2          (reading 32; reading 31 took the lower, and held rimD at 0.55 without a blocking standing)
above     = (value − q90) / max(1, top − q90)                    (q90 and top of the noun's table: breaks ties at the very top)
```

Reading 32: the average of the two (a skill no longer has to beat both tables); the rim hold is gone with the tools out of the rim
value. Sort order
(`byCover`): standing, then league + group, then `above`, then the fixed noun order.

---

## 6. Families, bars, tiers and his skill list

> **Reading 32**: tiers are `skillTier` (Role at the 45th added, Raw below); 2-Way is `nouns.ts twoWayBy` (perimeter D for guards and wings, rim protection for bigs, at the 88th with 65+; a core offensive family at the 88th; ovr above the league's 60th) plus the tool premise in its word test; the four-part test below is reading 31's. Steals name the perimeter-D family only with a 0.10 lead; foul drawing never leads.

**Bars** (`nouns.ts coverBar`, `strongBar`):

|                         | May be named from (`coverBar`)                                                                                      | Real skill from (`strongBar`) |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| reading-28 skills       | 0.65 (`SKILL_BAR`)                                                                                                  | 0.70 (`STRONG_BAR`)           |
| offensive IQ (`crafty`) | 0.75 (`CRAFTY_BAR`)                                                                                                 | 0.80 (`CRAFTY_STRONG`)        |
| reading-29 skills       | 0.80 (`NEW_SKILL_BAR`)                                                                                              | 0.85 (`NEW_STRONG_BAR`)       |
| modifiers               | lead a name from 0.70 (`ATH_LEAD_BAR`); a word next to a skill from **0.92** (`ATH_WORD_BAR`, reading 31; was 0.85) | —                             |

**Skill weight** (`cover.ts skillWeight`): `w(p) = clamp01((p − 0.60) / 0.20)` (`RAMP_LO`, `RAMP_HI`).

**Families** (`FAMILY_HEAD`): three (three, mid) · handle (handle, creator, secure) · perimD (perimD, steal, switchD) · rimD (rimD,
postD, helpD) · reb (reb, oreb) · finish (finish, rimRun, cut, roll) · every other skill its own family.

A family's standing is its **best member's** (members that clear their own bar). The word that names it (`familyRep`): shooting by
3PT unless mid-range leads by `MID_EDGE` 0.06 (or 3PT is under its bar); creation by the higher of handle and shot creation; perimeter
D by the higher of perimeter D and steals; then a reading-29 member takes over only if it clears its own bar and leads the word by
`NEW_MEMBER_EDGE` 0.15 (or the word is under its bar).

**His skill list** (`coverSkills`): every non-modifier noun at or above its `coverBar`, one per family (its naming word, at the family's
standing), sorted by `standing − leadEdge + favored`: `leadEdge` = 0.03 for mid-range and offensive IQ (`LEAD_EDGE`), 0.08 for foul
drawing (`NEW_EDGE`); `favored` = +0.02 (`STICK_TIE`) for a family last season's label named. `ctx.strong` = the listed skills at or
above their `strongBar`, `nStrong` their number. His **best family** (`bestFam`) is the first that isn't offensive IQ; his **top
families** (`topFams`) the first `TOP_N` = 4.

**Tiers of a skill** (reading 31, `nouns.ts`; standings are the lower of league and group):

| Tier  | Test                                            | Constants                  | Used by                                                                          |
| ----- | ----------------------------------------------- | -------------------------- | -------------------------------------------------------------------------------- |
| Good  | value ≥ 56 at the 70th                          | `GOOD_MIN`, `STRONG_BAR`   | the honest low end (§8), some catalog tests                                      |
| Great | value ≥ 72 at the 85th                          | `GREAT_MIN`, `GREAT_PCT`   | the reading-31 catalog names, `kSharpshooter` (the Great shooter's noun)         |
| Elite | value ≥ **85** at the **95th** (`eliteSkillOk`) | `ELITE_VALUE`, `ELITE_PCT` | the elite front words (`isElite`: also mobile for perimeter D), elite-only names |

`isElite(k)` = `eliteSkillOk(k)` and, for perimeter D, mobile (`mobile`: max of the lateral sub's and speed's league percentile on
the speed table ≥ 0.5). **`eliteOvr` no longer means an elite ovr**: it is `hasEliteSkill`, "at least one reading-28 skill (not
offensive IQ, not a modifier) passes `eliteSkillOk`". Ovr plays no part in the skill tiers (some end words still read ovr, §9.3).

**2-Way** (`cover.ts`): all four of

- `twoWayPos` (reading 31, `TWO_WAY_POS_PCT` 0.75): guards and wings perimD ≥ 0.75; bigs max(rimD, switchD) ≥ 0.75;
- best of the perimeter-D and rim-protection families only (`TWO_WAY_DEF`: perimD, steal, rimD) ≥ 0.80 (`TWO_WAY_BAR`);
- best offensive standing (three, mid, post, finish, handle, creator, pass, foulDraw, cut, secure, rimRun, roll) ≥ 0.80;
- max(perimD, rimD) ≥ **0.90** (`TWO_WAY_CORE`, ratings audit 2 A1; was 0.70).

The 2-Way word also has a base test (§9.2: a guard or wing needs the pdef rating at the league's 60th). **3-Level**: three, mid and
finish all ≥ 0.78 (`THREE_LEVEL_BAR`).

---

## 7. Candidate names and their scores

`cover.ts pickCoverOnce`. When he has at least one real skill (and not just one at ovr < 50 without a modifier at the word bar),
every kind of name is generated and scored; the highest score wins (§7.4).

### 7.1 The candidates

1. **The user's own names, gap names and the catalog's skill names** (`nouns.ts CUSTOM_SPECIALS`, **131** names, 15 of them gap
   names). Each has positions, the nouns it names and a test on standings, sub-ratings, traits, `eliteOvr` and age. The 16
   reading-31 names (`AUDIT_L1_SPECIALS`) read the skill tiers directly:

   | Name                     | Positions      | Test                                                            |
   | ------------------------ | -------------- | --------------------------------------------------------------- |
   | Limitless Sniper         | all            | Elite three; range, C&S 3 and OTD 3 subs all ≥ 88               |
   | Pull-Up Sniper           | all            | Elite three; OTD 3 − C&S 3 ≥ 8                                  |
   | Movement Sniper          | all            | Elite three; C&S 3 ≥ OTD 3; off-ball trait ≥ 60 or speed ≥ 0.70 |
   | Catch-and-Shoot Sniper   | all            | Elite three; C&S 3 ≥ OTD 3                                      |
   | Complete Shooter         | all            | tp ≥ 85, fg ≥ 85, three ≥ 0.85                                  |
   | 3-and-D Sniper           | guards, wings  | Elite three, Great perimeter D                                  |
   | Shot-Making Guard / Wing | guards / wings | Great three, Great shot creation                                |
   | Stretch Anchor           | bigs           | Great three, Great rim protection                               |
   | Shooting Connector       | guards, wings  | Great three; pass ≥ 0.70 and pss ≥ 56                           |
   | Three-Level Scorer       | guards, wings  | Great three; dnk ≥ 60, finish ≥ 0.85; Great creation or fg ≥ 75 |
   | Iso Engine               | guards, wings  | Elite shot creation and handle                                  |
   | Face-Up Driver           | bigs           | dnk ≥ 60 and finish ≥ 0.70; handle ≥ 0.80 and drb ≥ 56          |
   | Board Eater              | all            | Elite rebounding                                                |
   | Two-Way Post Anchor      | bigs           | Great post, Great rim protection                                |
   | Table Setter             | all            | Great passing; accuracy and ball-security subs ≥ 80             |

   A non-gap name's skills must pass `listOk` (§7.2); a one-noun name needs ovr ≥ 50 or two real skills. With 2-Way, a name that
   names an offensive skill, no defensive one and doesn't already say defense (`SAYS_DEFENSE`) is also offered as **2-Way + name**.
   _Gap names_ are looser: one of their skills (by family) among his best `TOP_N + 1`, and they cover his other families a little
   (`GENERIC_COVER`); _many-skills names_ (`anyBest`) need 3+ broad real families and at most 3 elite skills (standing ≥ 0.90,
   `ELITE_SKILL`, `FLAT_ELITE`; an elite-only one 9+, `MANY_ELITE`).

2. **Jack-Of-All-Trades**: 4+ broad real families (`JACK_CLEARED`), his 4th at 0.85 (`JACK_FLAT`), at most 3 elite skills, ovr 45+.
3. **Catalog builds as special names** (`specialsAt(pos)`: builds allowed at his position whose every word is a noun, 1-3 nouns); a
   build with an elite word (`honest.ts ELITE_RE`) needs `eliteOvr`, his head noun elite and his best skill elite.
4. **Noun names** (`pushFront`): front words from his best skill alone, his best with each other of his top 4, 3PT + finishing + one
   more when 3-Level, his best with a modifier at the word bar (one real skill), and with 2-Way any one or two of his offensive top-4
   skills. Each front is ended by his **position word** (Guard, Wing, Forward, Big), **Bruiser** (a guard or wing whose name says
   post, rebounding or contact finishing, strength at the word bar) or **Enigma** (consistency ≤ 30, ovr 45+, a scoring or creating
   skill), a **skill noun** (`SKILL_NOUNS`: one front skill as the noun, the others as its front words; the noun follows his
   sub-ratings, §10.1), or an **end word** (`END_WORDS`, 31). An end word that covers a noun replaces that noun's front word and
   needs its own test; one that covers nothing must fit the front words (`END_FITS`). An end word adds a third skill only from his
   top 4 and only in the front words' domain (offense or defense).

A noun name says at most `MAX_PARTS` = 3 skills (each family once, 2-Way one, 3-Level one), and two words never name one family.

### 7.2 Which skills a name may name (`listOk`)

When he has a real skill: every named skill clears its bar and is among his best `TOP_N` = 4 families (with 2-Way his defensive
families count as one); a lone shooting word must be the family's own word (3PT unless mid-range leads by 0.06); his best family must
be covered (named, or by 2-Way); a modifier needs the word bar 0.92 (by his true standing, never with slack). With no real skill, only
modifiers at the lead bar 0.70 may name him (no 2-Way).

### 7.3 The coverage score (`coverOf`)

For a name with main skills M (families F(M); 2-Way adds the perimD and rimD families):

```
cover = Σ over his top-4 families f:  (w(p_f) + p_f / 100) × c_f × (0.5 if f = crafty else 1)        (CRAFTY_COVER)
        − Σ over his top-2 families f (crafty apart) with c_f = 0:   2 × w(p_f)                        (MISS_TOP2)
        − 0.3 × min(1, max(0, named − 1))                                                             (SECOND_COST)
        − 0.6 × max(0, named − 2)                                                                     (EXTRA_COST)
        + Σ over modifiers in M: 0.1 × w(p)
c_f   = 1 if the name covers f; else, for a gap or many-skills name, GENERIC_COVER 0.52 (ELITE_COVER 0.90 for an elite-only one)
named = families named (offensive IQ counts 0, CRAFTY_NAMED) + 1 for 2-Way; a gap or many-skills name counts as 2
score = cover + bonus − 3 × (share of the league holding this label)                                  (SPREAD_PEN)
bonus = 0.15 special names and the user's names (SPECIAL_EDGE; +0.05 for an elite-only one), 0.35 gap names (GAP_EDGE),
        0.05 an end word (FLAVOR) and 0.05 more for a 3-Level name, 0.01 a one-skill skill noun (SINGLE_NOUN_EDGE), 0 position words
```

### 7.4 The pick

`bestOf`: the highest score; a tie (within 1e-9) to the **less common** label, then to the earlier candidate. Then stickiness (§11)
may keep last season's label.

---

## 8. Players with no real skill: the skill pick

> **Reading 32** replaces steps 2, 3 and 5 below: no honest lean name, no position-only name, no unchecked fallback. Every family
> his position allows (and whose word passes its base test) is tried best first (`familyOrder`: lead edges, the sim's tie-break,
> foul drawing never first), each with the noun its tier, sub-ratings, tools and age choose, then its plain noun, with "Veteran" or
> "Raw" in front where they apply; the first whose words all pass wins. The §15.1 and §15.2 examples are reading 31's.

When `nStrong = 0`, or `nStrong = 1` at ovr < 50 (`ONE_NOUN_OVR`) with no modifier at the word bar, he gets a **skill name**
(`cover.ts skillPick`). Gap names that fit him compete with it on score.

1. **His families**, best first by standing − lead edge. Families his position rules out are skipped (`nounFitsPos`: rim protection
   on PG/G/SG, post on PG/G, handle on FC/C below the 40th percentile), and since reading 31 so is a family whose word fails its base
   test (`baseFamOk`: finishing probed as "Finisher", rim protection as "Rim Protector"). A family's naming member is chosen as in §6
   (steals and shot creation whenever higher); its standing `p` is the best of all its members, including reading-29 members under
   their own bar.
2. **Honest low end** (reading 31): if his best family stands at **0.35 ≤ p < 0.70** (`LEAN_MIN`, `STRONG_BAR`): his lean and his
   position, `<family word> <position word>` ("Mid-Range Guard", "Glass-Cleaning Big"), if every non-skill word keeps its promise and
   passes its base test (`coverPromises(…, wordsOnly)`).
3. If his best family stands below **0.50** (`SKILL_NAME_MIN`): his **position word alone** ("Guard", "Wing", "Forward", "Big").
4. Else the name tries, in order, the pair (his best as the noun, the second as its front word, then the other way round) when the
   second may be named and adds more than it costs (`w(p1) + w(p2) − 0.3 > w(p1) − 2 w(p2)`) or stands ≥ 0.65 (`PAIR_PCT`); his best
   with a modifier at the word bar; his best alone. Each with the noun his skill takes, then its plain noun; the first whose words keep
   their promises wins.
5. **Fallback**: his best family's plain noun, **unchecked** (pid 63 in §15.2).

A skill pick counts as covering his top two (`skillCand`), so it can be kept by stickiness like any name (ratings audit 2 A3).

---

## 9. Promises, word tests, gates and vetoes

A candidate survives only if `okName`: not vetoed, no `nameProblem`, and `coverPromises(name, main, ctx)` empty. `coverPromises` runs
three checks, for every candidate, for the honest and skill names (words only) and for a kept label (§11).

### 9.1 The name's skills

Each named skill clears its bar and is among his best 4 families (`skillRank`); each modifier at its bar (0.70 with no real skill,
else 0.92), and never a modifier alone next to a real skill.

### 9.2 Base-rating word tests (reading 31, `nouns.ts baseWordProblems`)

| Words                                                                                                                                                       | Test                                                                                                                                                                               |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| finishing (`FINISH_WORDS_RE`: Finish, Finesse, Acrobatic, Dunk, Slash, Rim Runner, Lob, Roll, Backdoor, Cutter, Highlight, And-One, Downhill, Bulldozer, …) | (reading 33: max(dnk, the finishing value); dnk for the dunk words, `DUNK_WORDS_RE`) ≥ 60 (`FINISH_BASE_MIN`) **and** at the league's 65th (`FINISH_BASE_PCT`, on the `dnk` table) |
| scorer / creation (`CREATE_WORDS_RE`: Walking-Bucket, Bucket Getter, Iso, Triple-Threat, Shot Creator, Shot-Creating, Shot Hunter, Off-Bounce)              | handle **and** shot creation standings ≥ 0.70 (`CREATE_PCT`)                                                                                                                       |
| handle (`HANDLE_WORDS_RE`: Ball-Handling, Ball Handler, Handler, Shifty, Step-Back, Slash, Engine, Dribble)                                                 | max(handle, creator) ≥ 0.70                                                                                                                                                        |
| rim (`RIM_WORDS_RE`: Rim-Protect, Rim Protector, Paint Protector, Shot-Eras, Shot-Blocking, Shot Blocker, Backline)                                         | max(idef (diq), blocks sub) at the league's 70th on the idef (diq) table (`RIM_BASE_PCT`)                                                                                          |
| 2-Way / Two-Way, and on a guard or wing any rim word or Help-Side / Post-Defend / Post Defender / Post Stopper / Interior                                   | bigs: max(rimD, switchD) ≥ 0.75; guards and wings: perimD ≥ 0.75 **and** the pdef rating (diq) at the league's 60th                                                                |
| athletic (Blur, Speedy, Twitchy, Jet, Burner · High-Flying, High Flyer, Highlight, Aerial, Above-the-Rim · Bruising, Bruiser)                               | the rating (spd; max(jmp, max-vertical sub); stre) ≥ 80 (`ATH_FLOOR`) **and** the standing ≥ 0.92                                                                                  |
| any word                                                                                                                                                    | `wordsFit` (§9.4)                                                                                                                                                                  |

Reading 33 (§0) adds: steals words need Steals 65+; perimeter-defense words on a guard or wing pdef 60+; mobility words (Switch,
Roaming, Stopper, Attacker, Ball Hawk, Cutter, Rim Runner) lateral or straight-line speed at the 40th; 2-Way pdef (idef on a big)
70+; no "Wing" on a big or "Two Guard" on a PG; and the shown name passes the same tests as the full one.

### 9.3 Every other word's promise (`WORD_REQ`, listed per word in `docs/archetypes-list.md`)

Skill words need their noun (e.g. Gunner/Shot Hunter/Shotmaker a jumper among the name's skills; Artist finishing or mid-range among
his top 3; Step-Back/Shot-Creator the shot-creation sub at the 70th; Slash a handle at the 50th and speed at the 70th; High-Flying
finishing at the 60th or leaping at the 95th; Lockdown mobility; 3-Level all three at the 78th; Jack 4 skills cleared). **Trait words**:
Motor/Relentless/Workhorse/Rim-Running motor ≥ **75**, Hustle/Pest/Junkyard hustle ≥ **75**, Clutch/Closer/Ice-Cold clutch ≥ **75**
(`TRAIT_WORD_MIN` and the reading-31 raises), Energy hustle or motor ≥ 55, Switch versatility ≥ 55, Off-Ball/Cutter/Mover off-ball
≥ 55, Roll Man/Rolling/Screen screen ≥ 50, Savvy/Veteran savvy ≥ 55 (age 28+ without traits), Ruthless competitiveness ≥ 55, Iron
durability ≥ 55; without traits the skill read from ratings. **Elite words** (`ELITE_RE`, except the Great tier's plain
"Sharpshooter"): `eliteOvr`, i.e. **any** elite skill (§6). End words carry their own tests in `END_WORDS` (e.g. Deadeye: ovr ≥ 55,
ovr at the league's 85th, three ≥ 0.95; Workhorse: endu ≥ 75 and durability or motor ≥ 70; Technician: offensive IQ ≥ 0.85, athletic
< 0.5 and a post-moves or pull-up lean).

### 9.4 Name checks and position gates

- `nameProblem`: no repeated word (tokens over 2 letters), no "Scoring … Scorer", at most 4 concepts, no idea twice, no opposites (rim
  words with Mid-Range/Sniper words; Lockdown/Defensive with Offensive-Minded; Earthbound with High-Flying/Speedy). Skill-noun names
  may not repeat a 5-letter stem (`stemRepeat`).
- `wordsFit`: rim words never on PG/G/SG; post words never on PG/G; primary-handler words (`HANDLER_WORDS_RE`) on FC/C only with
  handle at the 40th (`BIG_HANDLE_PCT`); Stretch only on PF/FC/C; Four only on F/PF; Five only on FC/C; trait words in a name need the
  trait (`TRAIT_WORDS`: Hustle/Energy/Junkyard/Gritty/Spark Plug hustle ≥ **75**, Motor/Demon/Relentless motor ≥ **75**,
  Clutch/Ice-Cold/Closer clutch ≥ **75**, Screen/Rolling/Roll Man/Pop screen ≥ 50, Off-Ball/Cutting off-ball ≥ 55, Ruthless,
  Savvy/Veteran, Iron/Durable, Versatile/Switchable ≥ 55).
- **The user's vetoes**: a name he marked "Doesn't fit" for this player, or for a player within 0.08 mean league-standing distance over
  the reading-28 skills (`REJECT_NEAR`), is never proposed.

---

## 10. Composing the name, the description and the evidence

### 10.1 Ids and words (`v2/grammar.ts`)

A composed label's id is `v2:<role>+<desc>+…:<group>[:<word>=<variant index>,…]`; a build's id is its own. Roles are the head
(position words, end words, skill nouns, the user's names); descriptors are front words with a slot (0: 2-Way and trait words; 1:
style; 2: skills), written in slot order then the `DESCRIPTORS` order. Noun words come from `NOUN_DESC` (front, elite and by-group
forms: 3PT is "Stretch" for bigs; Sharpshooting, Shot-Erasing, Lockdown, Shot-Creating while `isElite`), or a sub-rating word when
one sub leads another by 10 (`SUB_WORD`, `SUB_LEAN`): Spot-Up / Pull-Up threes (C&S 3 vs OTD 3, guards and wings), Power-Finishing /
Finesse, Close-Range / Floater (small posts), Shifty / Steady handles, Shot-Blocking, Twitchy speed.

**The kind of shooter** (reading 31) is chosen by the sub-ratings: the 3PT skill noun is `kSharpshooter` at the Great tier (three ≥
0.85 and tp ≥ 72), else Spot-Up Shooter or Pull-Up Shooter when C&S 3 or OTD 3 leads by 10, else Shooter; the elite shooters have
the reading-31 Sniper names (§7.1), split by range, C&S 3 and OTD 3. Other nouns follow the same pattern (`SKILL_NOUNS`: Bulldozer /
Contact / Acrobatic / Touch Finisher by the contact, finesse and floater subs; Pull-Up Artist; Lob Threat vs Rim Runner; And-One vs
FT Merchant; Shot Blocker vs Rim Protector; …).

A one-word front noun gets a second word (`frontWords`): his strongest trait keyword (`TRAIT_KEYWORDS`: Clutch-Time at clutch ≥ 75
and ovr 50+, Savvy ≥ 75 at 30+, Iron at durability ≥ 75 with endu ≥ 70, Versatile, Rolling, Off-Ball, Hustle at **75** (`TRAIT_WORD_MIN`),
Pop at screen 60, Demon at motor or hustle 80), else Long when wingspan − height ≥ **10** (`LONG_MIN`). Finishing + leaping both at
0.85 become one word, Highlight-Reel.

`composeName` = the user's combo name if one exists (`COMBO_NAMES`), else the descriptor words then the role word.

### 10.2 What is shown: dedupe and compaction (`v2/naming.ts`, at render time from the id)

1. **Idea dedupe** (`dedupeDescs`): every word claims an idea (`IDEA`); a descriptor whose idea the role or an earlier descriptor
   already says is dropped. perD, rimD and switchD count as one claim (`SAME_CLAIM`), except that one perimeter plus one rim word are
   a real pair and are kept (`defPair`). The same check (`ideaClash`) inside `compatible()` stops the reading proposing such pairs.
2. **Pair names** (`compactName`): a name of 4+ words (`wordCount`, "3 & D" one unit), or a position-like role (`POSITION_ROLES`:
   the position words, Five, Four, Swingman, Bruiser, Workhorse, Gunner, Scorer, Technician, Ace, Connector) carrying two skill words,
   or a defensive pair, is replaced by the hand-written name of its two skill ideas (`PAIR_NAMES`, by group where it differs:
   finish+reb → Paint Enforcer (big); perD+three → 3 & D Guard/Wing/Big; handle+pass → Lead Guard / Point Forward / Point Center;
   finish+foul → And-One Artist; …). 2-Way (or a trait word) stays in front while the name stays at 3 words.
3. **Trims**: with no pair name, a name past 3 words drops its style word, then its second skill word, then the 2-Way/trait word.

The id never changes; a stored label re-renders with these rules.

### 10.3 Descriptions

- A build or user's name: its own description (`defs.data.ts`, `customDefs.data.ts`, `posNames.ts nameAt`).
- A composed name (`naming.ts describeDynamic`): the role's head and own clause (`ROLE_PARTS`, `ROLE_HEAD`) plus one clause per
  descriptor (`DESC_PHRASE`, else the concept phrase); modifiers ride on the clause they qualify, several "scores …" clauses merge,
  2-Way adds "defends his position" last: `"<Head> who <clause>, <clause> and <clause>."` **When the shown name dropped the role
  word** (a pair name, `roleDropped`, ratings audit 2 A3), the role's own clause is left out and the head is "A <group>", so the
  description no longer explains a word the name doesn't show (§15.3). Every descriptor of the full id is still described.

### 10.4 Evidence (reading 31, `v2/evidence.ts labelEvidence`, `archetype.ts evidenceFor`)

> **Reading 32**: `evidenceFor(p, label, id)` passes the full composed name behind a pair name and the label's own skills (`nounsOfName`), so "Paint Enforcer" shows its rebounding and finishing lines; the 2-Way line is by position group (a big: Blocks, Interior D, Int. D).

For each word of the shown label (by pattern; one line per idea, first match wins), the 2-3 ratings it reads, with the league
percentile where `nq` has a table for that rating: Pull-Up (OTD 3, Pull-Up, 3PT), Catch-and-Shoot / Spot-Up / Movement / Relocation
(C&S 3, Spot-Up, 3PT), Limitless/Deep/Logo (Range, 3PT), shooting words (3PT, Range, Mid), mid-range (Mid, Pull-Up), finishing words
(Dunk, Contact, Finesse), Post (Inside, Post Moves), creation words incl. Shot Hunter / Shotmaker (Dribble, Shot Creation, Handle),
passing words (Passing, Vision, Accuracy), rebounding (Rebounding, Off./Def. Reb), rim words (Int. D, Blocks, Height), steals words
(Steals, Per. D), 2-Way / defense words (Per. D, Perimeter D, Lateral), speed, leaping, strength, length; trait words cite the trait
when it is visible. Read from the ratings **as the user sees them** (scouting fuzz for everyone) and visible traits only; none under
the No Visible Ratings challenge. Shown in the label popover and the ratings popover (hover over the label,
`ui/components/RatingsStatsPopover`), and saved with a "Doesn't fit" pick.

### 10.5 Families of a label

A build's family is its name's head concept with the size of its positions (`families.ts familyRule`, 10 families); a composed
name's from its role or the head word of its full name (`grammar.ts familyOfName`).

---

## 11. Stickiness, storage and staleness

> **Reading 32**: before any of the steps below, last season's label is dropped (its families still win near ties) unless the family it led with (`prevLeadFamily`) is still among his two best families; every kept label re-passes every word test, the tool premises included. Entries stored at reading 31 are stale and re-read.

- **Stored** at the start of every preseason (`updateArchetypesForPreseason`, after development), for every player on a roster or in
  free agency, as `{ season, id, v: 31, tier, conf, also, why }` (`helpers.ts toStored`). A new league gets first entries at creation; a
  drafted prospect keeps his **scouted** label (`scouted: true`) until his first preseason; prospects and players with no valid entry
  are read live (`archetypeFor`), and page views never store anything.
- **Last season's label** is passed as `previousId` unless it is stale (`v` < 31) or scouted. In the noun reading (`pickCoverTies`):
  1. near ties (within 0.02, `STICK_TIE`) in his skill order go to the families last season's label named;
  2. if that tie-favoured pick is not last season's id but the plain pick (no favour) **is**, the plain pick is taken (reading 31);
  3. if the tie-favoured pick is last season's id, it is kept only while every word of it still keeps its promise
     (`keepsPromises` = `coverPromises` on the name as shown, with no slack); else the plain pick;
  4. else the reading is re-run with every standing **+0.02**, then **−0.02** (`STICK_BOOST`); last season's id from that is kept if it
     still covers his top two families, is **not a lower tier** than the fresh pick (`tierOfId`: a name with an elite word is tier 1),
     and keeps every promise without the slack (`keepsPromises`);
  5. else the plain re-run: kept if it is last season's id, covers his top two and is not a lower tier;
  6. inside `pickCoverOnce`, last season's main name is rebuilt (its special, user's name, Jack or composed words) and kept if it passes
     every rule, covers his top two (or the fresh pick is a skill pick), scores at least the fresh pick − **0.05** (`STICK_COVER`,
     reading 31; was 0.1), and keeps every promise this season.
- **Staleness**: after a reading-version bump every stored entry is stale; `restoreStaleArchetypes` re-reads them in the background on
  league load (no stickiness for stale entries), and pages read stale players live until then.
- **Validity** (`viewOf`): an entry whose build no longer exists, whose positions exclude his current position, or that needs a setting
  now off is not shown; he is read live.
- **The user's pick** ("This fits better" / "Doesn't fit") overrides the label while his position allows it; the picks also feed the
  neighbour voters and the vetoes.

---

## 12. Confidence, tier, prospects and where the label is shown

> **Reading 32**: confidence is `TIER_CONF[tier of the lowest named skill] + 0.15 × min(1, lead over the next family / 0.15)`, capped at 0.30 (tentative) for a Raw tier or a one-skill name whose next family is within 0.03. The lint adds handle, stopper, athletic-premise and Sniper checks (§0).

- **Confidence** (stored ×100): `confFor(main)`: `low` = the lowest standing among the named skills, `next` = the standing of the best
  family not named (0.6 if none): `0.40 + 0.35 × min(1, (low − 0.70)/0.20) + 0.25 × clamp01((low − next)/0.10)`, rounded to 0.01. The
  middle term is not floored, so a name read at a low standing can go below 0 (−0.17 in §15.2). 0.5 for a name with no skill; Jack 0.6.
- **Tentative** (reading 31): a label with stored confidence under **35** (`archetype.ts LOW_CONF`) is shown greyed and marked
  tentative (`lowConf` in the player info). In the §15 league, 163 of 540 labels (30%) are tentative.
- **Tier** shown with the label (`archetype.ts shownTier`): his ovr as the user's scouts see it, as a percentile of `norms.ovr`
  (every rostered and free-agent player): Franchise ≥ 99.3%, Star ≥ 96%, Starter ≥ 80%, Rotation ≥ 50%, Bench ≥ 20%, else Fringe
  (`classify.ts tierFromPercentile`); none under the No Visible Ratings challenge.
- **Prospects**: read from the scouted ratings, ovr and pot against the league's tables. Fuzz moves every standing the same way, so a
  prospect's label can change with the scouting draw (§15.6). Stored as scouted when drafted, replaced at his first preseason.
- **Where it is shown**: the player page and roster panels, League → Archetypes, Draft Scouting, the **player popup** (the ratings
  popover, desktop and mobile, with evidence on hover), and the **game data download** (`util/gameExport/index.ts`:
  `archetypeLabel` per player per game, via `archetypeLabelAt`, as the Archetype Label Source setting shows it).
- **Contradiction lint** (reading 31, `v2/lint.ts labelContradictions`, independent of the engine's own tests): a finishing word on dnk
  below the league's 55th (`LINT_FINISH_PCT`); 2-Way on a guard or wing with pdef below his group's median; a rim word on a guard; Four
  on someone not F/PF; a trait word on a trait the user can't see. Run on every stored label each preseason (logged with
  `console.warn`, never thrown) and by `player/archetypeLint.script.test.ts` over several seasons. The §15 league: 0 contradictions.

---

## 13. The classic reading and the v2 voters

Unchanged by reading 31. Still computed by `classifyV2` for the "why" rows, runners-up and explanations; it does not pick the label.

**Dimensions** (`composites.ts compositeValues`, 29): the BBGM composites (expanded weights where they exist) usg, drb, pss, rim, post,
three, ft, reb, dint, dper, blk, ath, end, stl, draw; `mid` = the mid-range make (fg 1, stre .2); raw spd, jmp, stre, oiq, diq, hgt,
pdef, idef; styles len = (50 + wng − hgt)/100, cs = (50 + csh − dsh)/100, orl = (50 + oreb − dreb)/100, sec = (50 + bsc −
ballSecurityBase)/100; fin = (0.6 dnk + 0.4 ins)/100.

**Z-scores** (`norms.ts zVector`): percentile in the league's 101-point quantiles → probit, clamped ±2.65. "For his size":
`(z − β z_hgt) / max(√(1 − β²), 0.55)`. His **level** (mean of 16 core dimensions) is subtracted from every dimension. `pz`: z against
his position bucket's 21-point table.

**Prepared reading** (`score.ts prepare`): spd, jmp, endu given back up to +2.5 a year after 30 (max +12, capped at 65); size-driven
skills partly absolute (`ABS_MIX`); blended `b = 0.75 z + 0.25 pz`; match reading `z + 0.2 (pz − pzLevel − z)`.

**Build match** (`rawMatch`): importance `0.3 + |w|`, target `0.55 w`; `match = 1/(1 + Σ imp × (overshoot ? 0.3 : 1) × (z − target)² /
Σ imp) × gate(hgt)`, `gate = exp(−(d/5)²)` outside the height range, ×0.6 per missing required skill label, ×1.04 per bonus label; read as
a z against the build's peers (`match.ts buildNorms`).

**Build score** (`classify.ts scoreTerms`, `weighTerms`): the fitted model (`fittedExpanded.data.ts`) weighs ~30 terms per build plus the
family classifier's log-probability.

**v2 voters** (`engine.ts`): the classic label's family, the family classifier and the 15 nearest labeled players (`knn.ts`) vote a
family; roles and descriptors are tested within it (`tests.ts`). All of it is overridden by the noun pick.

---

## 14. The 2K label source option

League Extras → Archetypes → **Archetype Label Source** (`archetypeLabelSource`, default "game"): **Game archetypes** (everyone);
**2K labels when known** (a real player in the user's NBA 2K list, `archetypes/user2k.data.ts`, shows 2K's archetype; the game's label
is kept as `gameLabel`); **Show both** (2K's as a small second line). Matching (`twoK/user2kLookup.ts user2kLabel`): by `srID` and season
(an all-time entry only in its matched season; a 2K26 entry in its season and the one before), the stored last name must still match.
2K labels never feed back into the reading (except as neighbour votes for the classic voters). The popup and the game data download
show the label as this setting shows it.

---

## 15. Worked examples

Produced by running the engine (not by hand): a generated 30-team league built as `src/test/ovrFit/audit2.script.test.ts` builds its
first league (seed `withSeededRandom(9002)`, every new-league setting on, expanded ratings and sub-ratings, player traits with seeds
from league seed 12345, 2K badges assigned), norms from its 540 players (rotation rows for `nq`/`ng`), `classifyPlayer` with no previous
label, `v2/cover.ts setCoverDebug` for the candidates, `fuzzedArchetypeLabel` for §15.6. The script was temporary; to reproduce, build
that league and call the same functions. (The league generator has changed since the previous version of this document, so the pids
are different players from the old examples.) Standings are 0-1: `lg` league, `gp` his group, `pct` the lower.

### 15.1 Honest low end: "Mid-Range Guard" (pid 35, G, ovr 38, pot 66, age 20)

Ratings: hgt 29, stre 37, spd 48, jmp 48, endu 28, ins 41, dnk 30, ft 68, fg 58, tp 54, oiq 47, drb 55, pss 43, reb 40, wng 35, pdef 47,
idef 35; subs pul 71, spu 45, tcs 55, tod 44.

| Skill (value) | lg   | gp   | pct             |
| ------------- | ---- | ---- | --------------- |
| length (54.5) | .615 | .783 | .615 (modifier) |
| mid (58)      | .668 | .536 | **.536**        |
| post (41)     | .457 | .538 | .457            |
| three (54)    | .575 | .404 | .404            |
| handle (55)   | .525 | .404 | .404            |

No skill reaches its bar (mid .536 < .65): `nStrong` = 0 → skill pick (§8). Post is ruled out on a G. His best family is shooting,
named by mid-range (.536 ≥ .404 + 0.06), p = .536 — between `LEAN_MIN` 0.35 and 0.70 → the honest lean name **"Mid-Range Guard"**
(`v2:posGuard+midRange:guard`), score 0.000 (no top families to cover). Description: "A guard who scores from mid-range." Confidence
`0.40 + 0.35 × (.536 − .70)/.20 + 0 = 0.11` → **tentative** (11 < 35). Tier Fringe. Evidence (fuzzed ratings as the user sees them):
"Mid-Range: Mid 56 (65th pct), Pull-Up 67".

### 15.2 The unchecked fallback: "Ball Handler" (pid 63, G, ovr 42, age 21)

Ratings: hgt 30, spd 64, jmp 72, ins 61, dnk 26, fg 35, tp 42, oiq 50, drb 54, pss 53, pdef 41; subs sec 64, flt 78, crt 48, hnd 52.

Standings: **post .898**, jump .825 (modifier), transition .783 (modifier), secure .620, speed .525, pass .475, handle .375, creator .299.

Post (.898) is a real skill, so `nStrong` = 1, but at ovr 42 with no modifier at 0.92 → skill pick. Post is ruled out on a G, so the
best family left is creation: named by handle (secure, a reading-29 member, is under its own 0.80 bar), but standing p = .620 from
secure. The lean name "Ball-Handling Guard" fails its handle test (max(handle .375, creator .299) < 0.70); so do the skill noun and
plain noun "Ball Handler". The final fallback (§8 step 5) is not checked: **"Ball Handler"** (`v2:kBallHandler:guard`), score
−2.000 (his top family, post, is not covered: −2 × w(.898)). Confidence `0.40 + 0.35 × (.375 − .70)/.20 = −0.17` → tentative. Evidence:
"Handler: Dribble 54 (50th pct), Shot Creation 47, Handle 52". Ball Handler is the league's most common label (28 of 540, §16).

### 15.3 A pair name: "Paint Enforcer" (pid 346, FC, ovr 46, age 38)

Ratings: hgt 64, wng 56, stre 63, spd 17, jmp 0, ins 50, dnk 64, fg 39, tp 29, oiq 60, drb 61, pss 44, reb 68 (oreb 74, dreb 62),
idef 62, pdef 36; subs fns 75, con 53, crt 66, idf 73.

| Skill         | lg   | gp   | pct  | family (rep, standing − edge)    |
| ------------- | ---- | ---- | ---- | -------------------------------- |
| foulDraw      | .908 | .915 | .908 | own family, .908 − .08 = .828    |
| finish (65.6) | .975 | .885 | .885 | finish .885                      |
| crafty        | .866 | .912 | .866 | .866 − .03 = .836                |
| oreb          | .950 | .850 | .850 | reb family .850 (word: reb .733) |
| creator       | .833 | .977 | .833 | handle family .833               |
| postD         | .954 | .813 | .813 | rimD family .813                 |

Top 4 families: finish, reb, crafty, handle. Candidates (scores as run):

| Candidate (main skills)                                                                          | score         |
| ------------------------------------------------------------------------------------------------ | ------------- |
| Glass-Cleaning Finesse **Technician** (finish, reb, crafty)                                      | **2.272**     |
| the same two words on Five (end word, +0.05) / Big (position word), both shown as Paint Enforcer | 1.767 / 1.717 |
| Glass-Cleaning Acrobatic Finisher (reb, finish)                                                  | 1.717         |
| Face-Up Driver (finish, creator, crafty)                                                         | 0.272         |

Technician (end word, covers offensive IQ: crafty ≥ 0.85, athletic < 0.5, post-moves lead) scores (1 + .00885) + (1 + .0085) + 0.5 ×
(1 + .00866) = 2.522, named = 2 (crafty counts 0) → − 0.3 = 2.222, + 0.05 end word = **2.272**. Finesse: fns 75 leads con 53 by 10+;
dnk 64 passes the finishing test. Full name "Glass-Cleaning Finesse Technician"; Technician is a position-like role with two skill
ideas (reb, finish) → pair name **"Paint Enforcer"**. Description: "A big who cleans the glass and finishes with finesse around the
rim." — the Technician clause is dropped with the role word (§10.3). Confidence 0.46 (low = reb .733). Tier Rotation. **No evidence
line**: no evidence pattern matches "Paint Enforcer" (§16). Runner-up in the reason: "Glass-Cleaning Acrobatic Finisher", 1.72.

### 15.4 A star guard: "2-Way Relocation Sniper" (pid 1, G, ovr 74, age 26)

Ratings: hgt 38, stre 67, spd 100, jmp 74, dnk 61, fg 73, tp 81, oiq 55, diq 66, drb 76, pss 65, pdef 75, idef 57; subs stl 71, pdf 78,
lat 100, rng 86, tcs 69, tod 90, spu 64, crt 84.

Standings (top): perimD 1.000, steal 1.000 (value 85.5), speed 1.000, switchD .988, rimRun .975, transition .970, three .969 (value 81),
foulDraw .969, cut .960, handle .950, rimD .949, creator .940, mid .894. Top 4 families: perimD 1.0, finish .975 (rimRun), three
.969, handle .950.

**2-Way**: perimD 1.0 ≥ .75 (guard), pdef 75 above the league's 60th, best D 1.0, best O .975, max(perimD, rimD) 1.0 ≥ .90 → yes.
**Elite**: three is not elite (81 < 85) but steals are (85.5 at 1.00), so `eliteOvr` holds.

| Candidate                                                                                        | score     |
| ------------------------------------------------------------------------------------------------ | --------- |
| **2-Way Relocation Sniper** (user's name: `eliteOvr`, three ≥ .95, cut ≥ .85; covers cut, three) | **2.279** |
| 2-Way Lob-Catching Deadeye, 2-Way Pull-Up Gunner, 2-Way Lob-Catching Driver, 2-Way Shifty Ace    | 2.179     |
| 2-Way Pull-Up Guard, Pull-Up Rim Runner, 2-Way Lob-Catching Sharpshooter                         | 2.129     |

Relocation Sniper: (1 + .010) perimD (2-Way) + (1 + .00975) finish (cut) + (1 + .00969) three = 3.029; handle uncovered but 4th (no
penalty); named = 2 + 2-Way = 3 → − 0.3 − 0.6 = 2.129; + 0.15 special = **2.279**. Description: "An elite shooter who relocates without
the ball for open threes and defends his position." Confidence 0.75. Tier Star. Evidence: "Relocation: C&S 3 69, Spot-Up 64, 3PT 81
(98th pct)", "Sniper: 3PT 81 (98th pct), Range 86, Mid 73 (94th pct)", "2-Way: Per. D 75 (98th pct), Perimeter D 78, Lateral 100".

### 15.5 A gap name for a big: "2-Way Hub Center" (pid 123, C, ovr 75, age 35)

Ratings: hgt 68, wng 82, stre 69, spd 27, jmp 32, ins 70, dnk 65, fg 66, tp 58, oiq 77, diq 82, drb 75, pss 76, reb 99, pdef 67, idef
97; subs blk 92, idf 100, lat 29, vis 72, acc 80.

Standings (top): helpD, reb, oreb, postD 1.000; crafty .988, creator .985, pass .972, roll .971, handle .964, finish .956, rimD .950,
post .950. Top 4 families: rimD, reb, handle (creator), pass. **2-Way** (big): max(rimD .95, switchD .829) ≥ .75, best D .95, best O
.985, max(perimD, rimD) .95 ≥ .90 → yes.

| Candidate                                                                                          | score     |
| -------------------------------------------------------------------------------------------------- | --------- |
| **2-Way Hub Center** (gap name; main skills none)                                                  | **2.635** |
| 2-Way Face-Up Big (gap name)                                                                       | 2.635     |
| 2-Way Grab-and-Go Creator, 2-Way Glass-Cleaning Engine, 2-Way Glass Visionary (two skills + 2-Way) | 2.180     |
| Hub Center, Face-Up Big (no 2-Way)                                                                 | 2.151     |

Hub Center (C/FC, pass ≥ .70, max(post, reb) ≥ .50) is a gap name: none of its skills passes `listOk` alone (passing is not his best),
so it names none and covers the rest at 0.52: 2-Way covers rimD (1.01); reb, handle, pass 0.52 × 1.01 each (1.575); named counts 2 →
− 0.3 → 2.285; + 0.35 gap edge = **2.635**, tied with Face-Up Big; the tie goes to the less common label, then the earlier candidate.
Description: "A center the offense runs through at the elbow and the block who defends his position." Confidence 0.50 (no named
skill). Tier Star. Evidence: "Hub: Passing 75 (91st pct), Vision 71, Accuracy 80" and "2-Way: Per. D 66 (94th pct), Perimeter D 64,
Lateral 28" — the 2-Way line cites perimeter defense, though a big's 2-Way reads rim protection (§16).

### 15.6 Prospect fuzz

The same players read as prospects with a scouting fuzz of −8 / −4 / +4 / +8 (`fuzzedArchetypeLabel`):

| Player   | −8                      | −4                      | true                    | +4                                  | +8                         |
| -------- | ----------------------- | ----------------------- | ----------------------- | ----------------------------------- | -------------------------- |
| 35 (G)   | Guard                   | Mid-Range Guard         | Mid-Range Guard         | Mid-Range Guard                     | Pull-Up Shot Hunter        |
| 63 (G)   | Ball Handler            | Guard                   | Ball Handler            | Ball Handler                        | Crafty Touch Scorer        |
| 346 (FC) | Foul Magnet             | Foul-Drawing Artist     | Paint Enforcer          | Glass-Cleaning Short-Roll Playmaker | Face-Up Driver             |
| 1 (G)    | Point-of-Attack Stopper | Point-of-Attack Stopper | 2-Way Relocation Sniper | 2-Way Inside-Out Creator            | 2-Way 3-Level Shot Creator |
| 123 (C)  | 2-Way Face-Up Big       | 2-Way Face-Up Big       | 2-Way Hub Center        | 2-Way Hub Center                    | 2-Way Hub Center           |

Fuzz sd is 1-3 points by scouting level (cutoff 1-8), so ±4 is a large but possible draw; every standing moves together. A fuzz of −4
already takes away pid 1's 2-Way (and with it the elite steals that made "Sniper" possible).

---

## 16. Observations

> **Reading 32**: the observations below are reading 31's, kept for the record. All are addressed (§0): the unchecked "Ball
> Handler" fallback is gone (1.8%, checked, from 3.7%); elite words read their own skill; pair names and a big's 2-Way have
> evidence; 2-Way is 1.9%; tentative labels are 21.5%; Ovr still appears in some end words (Deadeye, Ace, Spark), unchanged.

Measured on the §15 league (540 players, one league) unless noted; `docs/ratings-audit-2.md` has the multi-league audit numbers.

- **2-Way is now rare**: 18 of 540 players (3.3%: 9 of 249 guards, 6 of 155 wings, 3 of 136 bigs), against about a quarter before
  ratings audit 2 and 11.6% after its core bar alone; the position test and the perimD rework (no diq) did the rest.
- **Many names, many tentative**: 217 distinct labels among 540 players; 138 players hold a label no one else does. 163 labels (30%)
  are tentative (confidence < 35), mostly honest lean names and low-ovr skill picks.
- **The fallback skips the word tests**: the skill pick's last resort (§8 step 5) names the best family's plain noun unchecked, so a
  "Ball Handler" can have handle and shot creation far below the 70th that the handle word otherwise requires (§15.2); it is the most
  common label (28 players), ahead of Point-of-Attack Stopper (27) and Floor Spacer (25). The lint (§12) has no handle check, so it
  does not flag them.
- **An elite word reads any elite skill**: `eliteOvr` is "has an elite skill", so a name with an elite word (Sniper) passes on an elite
  skill the name does not name: pid 1 is a "Sniper" with tp 81 (< 85) because his steals are elite (§15.4). Only the catalog builds
  (`specialOk`) and the elite front words (`isElite`) check the named skill itself.
- **Ovr still in some end words**: Deadeye, Ace and Spark read ovr or its league percentile (§9.3), although the skill tiers no longer do.
- **Evidence gaps**: pair names with no pattern word (Paint Enforcer, Lead Guard) get no evidence line; the 2-Way line always cites perimeter defense (pdef, Perimeter D, Lateral), even for a big whose 2-Way came from rim
  protection (§15.5).
- **Prospect labels move a lot with fuzz** (§15.6): 4 of 5 example players change label at ±8, 3 at ±4.
- **The runner-up in the reason line** is written as shown (`pickName` uses `displayName`), so it never reads the same as the label after
  compaction (ratings audit 2 A3).
