// The trade summary's roster limits: each team is checked with its own roster (they used to be swapped, so an AI team with a full roster
// could take on a 16th standard contract, and the user was warned about the AI team's roster size), and two-way players don't take a
// roster spot, before or after the trade
import { assert, beforeEach, test } from "vitest";
import { PHASE } from "../../../common/constants.ts";
import { resetCache, resetG } from "../../../test/helpers.ts";
import { idb } from "../../db/index.ts";
import { g, helpers } from "../../util/index.ts";
import { player, team } from "../index.ts";
import { tradeRosterProblem } from "./rosterLimits.ts";
import summary from "./summary.ts";
import { summaryMulti } from "./multiTeam.ts";

const genPlayers = (tid: number, count: number) =>
	Array.from({ length: count }, () => player.generate(tid, 25, 2016, true, 1));

// pids: user team 0 gets 0-12, AI team 1 gets 13-27 (15 standard contracts), then 28-30 (two-way)
beforeEach(async () => {
	resetG();
	g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
	g.setWithoutSavingToDB("salaryCapType", "none");
	g.setWithoutSavingToDB("maxRosterSize", 15);
	g.setWithoutSavingToDB("minRosterSize", 10);
	await resetCache({
		players: [
			...genPlayers(0, 13),
			...genPlayers(1, 15),
			...genPlayers(1, 3).map((p) => ({
				...p,
				twoWay: { tid: 1, season: g.get("season"), games: 0 },
			})),
		],
		teams: helpers
			.getTeamsDefault()
			.slice(0, 2)
			.map((t) => team.generate(t)),
	});
	const pids = (await idb.cache.players.getAll()).map((p) => p.pid);
	assert.deepEqual(pids.slice(0, 2), [0, 1]);
});

const teams = (userPids: number[], aiPids: number[]) =>
	[
		{
			tid: 0,
			pids: userPids,
			pidsExcluded: [],
			dpids: [],
			dpidsExcluded: [],
		},
		{ tid: 1, pids: aiPids, pidsExcluded: [], dpids: [], dpidsExcluded: [] },
	] as any;

test("an AI team with 15 standard contracts and 3 two-way players can't add a 16th", async () => {
	const s = await summary(teams([0, 1], [13]));
	assert.include(s.warning ?? "", "would have 16 players");
	// The user is down to 12 players: nothing to warn about
	assert.isUndefined(s.teams[0].notes);
	assert.include(
		(await tradeRosterProblem(teams([0, 1], [13]))) ?? "",
		"16 players",
	);
});

test("one for one is fine, two-way players aside", async () => {
	const s = await summary(teams([0], [13]));
	assert.notInclude(s.warning ?? "", "players, more than");
	assert.isUndefined(await tradeRosterProblem(teams([0], [13])));
	const multi = await summaryMulti({
		tids: [0, 1],
		assets: [
			{ type: "player", id: 0, fromTid: 0, toTid: 1 },
			{ type: "player", id: 13, fromTid: 1, toTid: 0 },
		],
	});
	assert.strictEqual(multi.teams[1]!.rosterAfter, 15);
	assert.isEmpty(multi.warnings);
});

test("the user is warned about his own roster going over the maximum", async () => {
	for (const pid of [13, 14, 15]) {
		const p = (await idb.cache.players.get(pid))!;
		p.tid = 0;
		await idb.cache.players.put(p);
	}
	// 16 players, 1 out and 2 in: 17 (the AI team goes from 12 to 11)
	const s = await summary(teams([0], [16, 17]));
	assert.include(s.teams[0].notes?.[0] ?? "", "You'd have 17 players");
	assert.notInclude(s.warning ?? "", "players, more than");
});
