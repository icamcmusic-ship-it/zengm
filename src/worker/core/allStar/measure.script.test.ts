// @ts-nocheck (diagnostic script)
// All-Star selection and contest measurement (docs/allstar-ideas.md, Applied): new leagues with the new-league defaults
// (30 teams, 82 games) played to the All-Star break, the selection, contests and game run, one JSON line per league with the
// quality numbers. Only reads fields that existed before the All-Star changes, so it runs on older commits too. Opt-in:
// ASG_MEASURE=1 [ASG_MEASURE_SEEDS=1,2,3,4] [ASG_MEASURE_OUT=/tmp/x.json]
//   node_modules/.bin/vitest run --maxWorkers=1 --project basketball src/worker/core/allStar/measure.script.test.ts
import "fake-indexeddb/auto";
// @ts-expect-error node types are not in the web tsconfig, but tests run in node
import { writeFileSync } from "node:fs";
import { test } from "vitest";
import { LEAGUE_DATABASE_VERSION, PHASE } from "../../../common/constants.ts";
import { defaultGameAttributes } from "../../../common/defaultGameAttributes.ts";
import { makeSeededRandom } from "../../../common/random.ts";
import { last, orderBy } from "../../../common/utils.ts";
import { allStar, game, league, phase } from "../index.ts";
import { g, helpers, lock } from "../../util/index.ts";
import { idb } from "../../db/index.ts";
import { getDefaultSettings } from "../../views/newLeague.ts";
import nextGameIsAllStar from "./nextGameIsAllStar.ts";

const env = (globalThis as any).process.env;

let lid = 0;
const runLeague = async (seed: number) => {
	Math.random = makeSeededRandom(seed);
	await league.createStream(
		{},
		{
			confs: last(defaultGameAttributes.confs).value,
			divs: last(defaultGameAttributes.divs).value,
			fromFile: {
				gameAttributes: undefined,
				hasRookieContracts: true,
				maxGid: undefined,
				startingSeason: undefined,
				teams: undefined,
				version: LEAGUE_DATABASE_VERSION,
			},
			getLeagueOptions: undefined,
			keptKeys: new Set(),
			lid: lid++,
			name: `measure-${seed}`,
			setLeagueCreationStatus: () => {},
			settings: { ...getDefaultSettings() },
			shuffleRosters: false,
			startingSeasonFromInput: "2025",
			teamsFromInput: helpers.addPopRank(helpers.getTeamsDefault()),
			tid: 0,
		},
	);
	await league.loadGameAttributes();
	await phase.newPhase(PHASE.REGULAR_SEASON, {});
	await lock.set("gameSim", false);
	let guard = 0;
	while (!(await nextGameIsAllStar()) && guard < 300) {
		await game.play(1, {});
		guard += 1;
	}
	const season = g.get("season");

	// Everyone's season so far, before the pick
	const teamSeasons = await idb.cache.teamSeasons.indexGetAll(
		"teamSeasonsBySeasonTid",
		[[season], [season, "Z"]],
	);
	const teamGp = new Map(teamSeasons.map((ts) => [ts.tid, ts.won + ts.lost]));
	const winp = new Map(
		teamSeasons.map((ts) => [ts.tid, ts.won / Math.max(1, ts.won + ts.lost)]),
	);
	const rows = [];
	for (const p of await idb.cache.players.indexGetAll("playersByTid", [
		0,
		Infinity,
	])) {
		let gp = 0;
		let value = 0;
		let pts = 0;
		let min = 0;
		for (const r of p.stats) {
			if (r.season === season && !r.playoffs) {
				gp += r.gp ?? 0;
				pts += r.pts ?? 0;
				min += r.min ?? 0;
				value += 2.5 * (r.ewa ?? 0) + (r.ows ?? 0) + (r.dws ?? 0);
			}
		}
		const rt = p.ratings.at(-1);
		rows.push({
			pid: p.pid,
			tid: p.tid,
			gp,
			value,
			ppg: gp > 0 ? pts / gp : 0,
			mpg: gp > 0 ? min / gp : 0,
			out: p.injury.gamesRemaining,
			dnk: rt.dnk,
			tp: rt.tp,
			qualified: gp >= 0.4 * (teamGp.get(p.tid) ?? 0),
		});
	}
	const byValue = orderBy(
		rows.filter((r) => r.qualified),
		["value", "pid"],
		["desc", "asc"],
	);
	const rankOf = new Map(byValue.map((r, i) => [r.pid, i + 1]));
	const rowOf = new Map(rows.map((r) => [r.pid, r]));

	const allStars = await allStar.getOrCreate(season);
	const named = [
		...allStars.teams.flat(),
		...allStars.remaining,
		...(allStars.tournament?.teams.flat() ?? []),
	];
	const namedPids = new Set(named.map((p) => p.pid));
	const top24 = byValue.slice(0, 24);
	const starters = named.filter((p) => p.starter);
	const injured = named.filter((p) => p.injured);
	const replacements = named.filter((p) => p.replacement);
	const healthyMissing = top24.filter(
		(r) => !namedPids.has(r.pid) && r.out === 0,
	);
	const fanLeaders = [];
	for (const cid of new Set((allStars.votes ?? []).map((v) => v.cid))) {
		const ballot = orderBy(
			allStars.votes.filter((v) => v.cid === cid),
			"fanVotes",
			"desc",
		);
		fanLeaders.push(ballot.slice(0, 5).map((v) => v.fanVotes));
	}
	const dunkers = (allStars.dunk?.players ?? []).map(
		(p) => rowOf.get(p.pid)?.dnk,
	);
	const shooters = (allStars.three?.players ?? []).map(
		(p) => rowOf.get(p.pid)?.tp,
	);
	const top8 = (key) =>
		orderBy(
			rows.filter((r) => r.mpg >= 10),
			key,
			"desc",
		)
			.slice(0, 8)
			.map((r) => r[key]);

	await allStar.prepareGame({});
	guard = 0;
	while ((await nextGameIsAllStar()) && guard < 3) {
		await game.play(1, {});
		guard += 1;
	}
	const final = await idb.cache.allStars.get(season);
	const finalNamed = [
		...final.teams.flat(),
		...final.remaining,
		...(final.tournament?.teams.flat() ?? []),
	];
	const allStarTeamsWinp = finalNamed.map((p) => winp.get(p.tid) ?? 0.5);

	// Playing roster: who plays in the game, against the top 24 by value of the players able to play by game day (out 2
	// games or fewer at the pick)
	const playingPids = new Set(
		[...final.teams.flat(), ...final.remaining.filter((p) => !p.injured)].map(
			(p) => p.pid,
		),
	);
	const top24Able = byValue.filter((r) => r.out <= 2).slice(0, 24);
	const outGames = [];
	for (const p of finalNamed) {
		if (p.injured) {
			outGames.push(rowOf.get(p.pid)?.out);
		}
	}

	return {
		seed,
		top24PlayingShare:
			top24Able.filter((r) => playingPids.has(r.pid)).length / 24,
		numNamed: namedPids.size,
		ballotReturnsGp: (final.ballotReturns ?? []).map((r) => r.gp),
		injuredFinal: outGames,
		top24Share: top24.filter((r) => namedPids.has(r.pid)).length / 24,
		ranksOutsideTop24: named
			.map((p) => rankOf.get(p.pid))
			.filter((r) => r !== undefined && r > 24)
			.sort((a, b) => a - b),
		worstStarterRank: Math.max(
			0,
			...starters.map((p) => rankOf.get(p.pid) ?? 999),
		),
		starterRanks: starters
			.map((p) => rankOf.get(p.pid) ?? 999)
			.sort((a, b) => a - b),
		injuredAtPick: injured.map((p) => rowOf.get(p.pid)?.out),
		injuredBackByGame: injured.filter((p) => (rowOf.get(p.pid)?.out ?? 99) <= 2)
			.length,
		replacementsAtPick: replacements.length,
		replacementsFinal: finalNamed.filter((p) => p.replacement).length,
		healthyTop24Missing: healthyMissing.map((r) => rankOf.get(r.pid)),
		missingVotes: env.ASG_MEASURE_DEBUG
			? healthyMissing.map((r) => ({
					rank: rankOf.get(r.pid),
					vote: (allStars.votes ?? []).find((v) => v.pid === r.pid),
				}))
			: undefined,
		pickedVotes: env.ASG_MEASURE_DEBUG
			? named
					.filter((p) => (rankOf.get(p.pid) ?? 999) > 24)
					.map((p) => ({
						rank: rankOf.get(p.pid),
						entry: p,
						vote: (allStars.votes ?? []).find((v) => v.pid === p.pid),
					}))
			: undefined,
		snubsStored: (final.snubs ?? []).length,
		fanLeaders,
		dunkers,
		dunkTop8: top8("dnk"),
		dunkWinner:
			final.dunk?.winner !== undefined ? dunkers[final.dunk.winner] : undefined,
		shooters,
		threeTop8: top8("tp"),
		threeWinner:
			final.three?.winner !== undefined
				? shooters[final.three.winner]
				: undefined,
		meanTeamWinp:
			allStarTeamsWinp.reduce((a, b) => a + b, 0) /
			Math.max(1, allStarTeamsWinp.length),
		minTeamWinp: Math.min(...allStarTeamsWinp),
		score: final.score,
		dunkScores: final.dunk?.rounds.flatMap((r) => r.dunks.map((d) => d.score)),
	};
};

test.skipIf(!env.ASG_MEASURE)(
	"All-Star measurement",
	{ timeout: 60 * 60 * 1000 },
	async () => {
		const seeds = (env.ASG_MEASURE_SEEDS ?? "1,2,3,4").split(",").map(Number);
		const results = [];
		for (const seed of seeds) {
			const result = await runLeague(seed);
			results.push(result);
			console.log(JSON.stringify(result));
		}
		if (env.ASG_MEASURE_OUT) {
			writeFileSync(env.ASG_MEASURE_OUT, JSON.stringify(results, null, 1));
		}
	},
);
