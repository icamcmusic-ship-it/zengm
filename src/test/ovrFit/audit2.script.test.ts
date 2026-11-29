// @ts-nocheck (node-only script, like marginal.script.test.ts)
/* eslint-disable */
// Ratings audit 2 (docs/ratings-audit-2.md): one data file per study league for the distribution, trait, badge, archetype-vs-play and
// positional checks. Each league is generated as a new league generates it (the same leagues and seeds as marginal.script.test.ts),
// players get trait seeds, 2K badges are assigned (player.updateTieredBadges) and archetype labels read with the league's own norms
// (player/archetype.ts, as the game does), then RA2_GAMES games are played in the whole current game sim (every new-league sim setting,
// player traits and 2K badge effects on, injuries off, no perturbation). Writes one JSON with a row per player: position, ovr, value,
// ratings, the merged composites the sim builds, trait scores and their rating parts, badge tiers, archetype label, and his box score.
//   RA2=1 RA2_LEAGUES=4 RA2_GAMES=400 RA2_OUT=file.json node_modules/.bin/vitest run --project basketball src/test/ovrFit/audit2.script.test.ts
import { test } from "vitest";
import { writeFileSync } from "node:fs";
import GameSim from "../../worker/core/GameSim.basketball/index.ts";
import loadTeams from "../../worker/core/game/loadTeams.ts";
import { g, helpers } from "../../worker/util/index.ts";
import { withSeededRandom } from "../../worker/core/GameSim.basketball/simLiveGameForTests.ts";
import { team } from "../../worker/core/index.ts";
import createRandomPlayers from "../../worker/core/league/create/createRandomPlayers.ts";
import { resetCache, resetG } from "../helpers.ts";
import { DEFAULT_LEVEL } from "../../common/budgetLevels.ts";
import { last, range } from "../../common/utils.ts";
import { idb } from "../../worker/db/index.ts";
import { nativeFeatureNewLeagueDefaults } from "../../common/nativeFeatures.ts";
import {
	TRAIT_KEYS,
	generateTraitSeeds,
} from "../../common/playerTraits/index.ts";
import { ratingPart } from "../../common/playerTraits/scores.ts";
import { updateTieredBadges } from "../../worker/core/player/tieredBadges.ts";
import { getPlayerTraitScores } from "../../worker/core/player/traits.ts";
import compositeRating from "../../worker/core/player/compositeRating.ts";
import { COMPOSITE_WEIGHTS } from "../../common/constants.basketball.ts";
import { compositeWeightsFor } from "../../common/expandedRatings.ts";
import { simFixCompositeWeights } from "../../worker/core/GameSim.basketball/simSettings.ts";
import { CREATION_WEIGHTS_EXPANDED } from "../../worker/core/GameSim.basketball/spacingCreation.ts";
import {
	classifyPlayer,
	getLeagueNorms,
	resetArchetypeNorms,
} from "../../worker/core/player/archetype.ts";

const env = (globalThis as any).process?.env ?? {};
const NUM_TEAMS = 30;
const NOT_SIM = new Set(["ovrV2", "storePlayByPlay"]);
const SETTINGS = Object.entries(
	nativeFeatureNewLeagueDefaults() as Record<string, unknown>,
)
	.filter(([key, value]) => value === true && !NOT_SIM.has(key))
	.map(([key]) => key);
const RATINGS = [
	"hgt",
	"stre",
	"spd",
	"jmp",
	"endu",
	"ins",
	"dnk",
	"ft",
	"fg",
	"tp",
	"oiq",
	"diq",
	"drb",
	"pss",
	"reb",
	"wng",
	"pdef",
	"idef",
	"oreb",
	"dreb",
	"csh",
	"dsh",
	"bsc",
];
const STATS = [
	"min",
	"pts",
	"fg",
	"fga",
	"tp",
	"tpa",
	"ft",
	"fta",
	"orb",
	"drb",
	"ast",
	"tov",
	"stl",
	"blk",
	"pf",
	"pm",
	"fgAtRim",
	"fgaAtRim",
	"fgLowPost",
	"fgaLowPost",
	"fgMidRange",
	"fgaMidRange",
];

test.skipIf(!env.RA2)(
	"ratings audit 2 data",
	async () => {
		const leagues = Number(env.RA2_LEAGUES ?? 4);
		const games = Number(env.RA2_GAMES ?? 400);
		const out: any[] = [];
		for (let lg = 0; lg < leagues; lg++) {
			await withSeededRandom(9001 + lg * 7919 + 1, async () => {
				resetG();
				for (const key of SETTINGS) {
					g.setWithoutSavingToDB(key as any, true);
				}
				g.setWithoutSavingToDB("expandedRatings", true);
				await resetCache({});
				const players: any[] = await createRandomPlayers({
					activeTids: range(NUM_TEAMS),
					onlyFreeAgents: false,
					scoutingLevel: DEFAULT_LEVEL,
					teams: range(NUM_TEAMS).map((tid) => ({ tid })),
				});
				for (const p of players) {
					const r = last(p.ratings) as { ovr: number };
					p.valueNoPot = r.ovr;
					p.valueNoPotFuzz = r.ovr;
					p.value = r.ovr;
					p.valueFuzz = r.ovr;
					if (
						p.tid >= 0 &&
						p.contractDemand &&
						!Number.isFinite(p.contractDemand.exp)
					) {
						p.contractDemand = {
							...p.contractDemand,
							exp: g.get("season") + 1,
							temp: undefined,
						};
					}
				}
				for (const tid of range(NUM_TEAMS)) {
					const roster = players
						.filter((p) => p.tid === tid)
						.sort((a, b) => b.valueNoPot - a.valueNoPot);
					for (const [i, p] of roster.entries()) {
						p.rosterOrder = i;
					}
				}
				const teamsDefault = helpers.getTeamsDefault().slice(0, NUM_TEAMS);
				await resetCache({
					players,
					teams: teamsDefault.map(team.generate),
					teamSeasons: teamsDefault.map((t) => team.genSeasonRow(t)),
					teamStats: teamsDefault.map((t) => team.genStatsRow(t.tid)),
				});
				g.setWithoutSavingToDB("playerTraits", true);
				g.setWithoutSavingToDB("playerTraitsSeed", 12345);
				g.setWithoutSavingToDB("ovrV2", false);
				g.setWithoutSavingToDB("storePlayByPlay", false);
				g.setWithoutSavingToDB("featureTwoKBadges" as any, true);
				g.setWithoutSavingToDB("featureArchetypes" as any, true);
				const cached = await idb.cache.players.getAll();
				// (trait seeds once the players have their pids: the cache assigns them)
				for (const p of cached) {
					p.traits = generateTraitSeeds(12345, p.pid);
				}
				await updateTieredBadges();
				resetArchetypeNorms();
				const norms = await getLeagueNorms(true);
				const weights = {
					...simFixCompositeWeights(
						compositeWeightsFor(COMPOSITE_WEIGHTS, true),
						true,
					),
					creation: CREATION_WEIGHTS_EXPANDED,
				};
				const rows = new Map<number, any>();
				for (const p of cached) {
					const r = last(p.ratings) as any;
					const comps: Record<string, number> = {};
					for (const [k, w] of Object.entries(weights) as any) {
						comps[k] = compositeRating(r, w.ratings, w.weights, false);
					}
					const scores = getPlayerTraitScores(p);
					const rp: Record<string, number> = {};
					for (const k of TRAIT_KEYS) {
						rp[k] = ratingPart(k, r);
					}
					const c = classifyPlayer(p, norms);
					const e = (p.badges2k ?? []).at(-1);
					rows.set(p.pid, {
						lg,
						pid: p.pid,
						tid: p.tid,
						pos: r.pos,
						age: g.get("season") - p.born.year,
						ovr: r.ovr,
						pot: r.pot,
						r: Object.fromEntries(RATINGS.map((k) => [k, r[k]])),
						sub: r.sub,
						comps,
						traits: scores,
						rp,
						badges: e?.t ?? {},
						label: c?.label ?? c?.name,
						labelId: c?.id,
						st: Object.fromEntries(STATS.map((k) => [k, 0])),
						gp: 0,
					});
				}
				for (let i = 0; i < games; i++) {
					const a = i % NUM_TEAMS;
					const b =
						(a + 1 + (Math.floor(i / NUM_TEAMS) % (NUM_TEAMS - 1))) % NUM_TEAMS;
					const teams = await loadTeams([a, b], {});
					const pair: [any, any] =
						i % 2 === 0 ? [teams[a]!, teams[b]!] : [teams[b]!, teams[a]!];
					const sim = new GameSim({
						gid: lg * 100000 + i,
						teams: pair,
						baseInjuryRate: 0,
						doPlayByPlay: false,
						homeCourtFactor: 1,
						allStarGame: false,
						neutralSite: false,
					});
					const res = sim.run();
					for (const ti of [0, 1]) {
						for (const pl of res.team[ti].player) {
							const row = rows.get(pl.id);
							if (!row) continue;
							for (const k of STATS) {
								row.st[k] += pl.stat[k] ?? 0;
							}
							if (pl.stat.min > 0) row.gp += 1;
						}
					}
				}
				for (const row of rows.values()) {
					if (row.tid >= 0) out.push(row);
				}
				(globalThis as any).process.stdout.write(`league ${lg} done\n`);
			});
		}
		writeFileSync(env.RA2_OUT ?? "audit2.json", JSON.stringify(out));
	},
	24 * 3600 * 1000,
);
