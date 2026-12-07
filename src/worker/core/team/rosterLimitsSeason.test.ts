// Roster limits through a headless league (new-league defaults, a short schedule): every AI team stays within maxRosterSize for
// standard contracts on every regular season and playoff day, two-way players stay within their own limit and don't count, and the
// Roster page's "open roster spots" matches. The bug: with two-way contracts, the Roster page counted the three two-way players
// against the 15 (so full teams showed "-3 open roster spots"), and the day's AI signings left teams at 16 until the next game day.
import "fake-indexeddb/auto";
import { assert, test } from "vitest";
import { LEAGUE_DATABASE_VERSION, PHASE } from "../../../common/constants.ts";
import { defaultGameAttributes } from "../../../common/defaultGameAttributes.ts";
import { makeSeededRandom } from "../../../common/random.ts";
import { last } from "../../../common/utils.ts";
import { draft, freeAgents, game, league, phase } from "../index.ts";
import { idb } from "../../db/index.ts";
import { getDefaultSettings } from "../../views/newLeague.ts";
import rosterView from "../../views/roster.ts";
import { g, helpers } from "../../util/index.ts";
import { getTwoWaySlots } from "../freeAgents/faRealism.ts";
import { getRosterCount } from "./rosterCount.ts";

const checkRosters = async (label: string, checkView: boolean) => {
	const maxRosterSize = g.get("maxRosterSize");
	const players = await idb.cache.players.indexGetAll("playersByTid", [
		0,
		Infinity,
	]);
	for (const t of await idb.cache.teams.getAll()) {
		const count = getRosterCount(players, t.tid);
		assert.isAtMost(
			count,
			maxRosterSize,
			`${label}: tid ${t.tid} has ${count} standard contracts`,
		);
		const twoWay = players.filter((p) => p.tid === t.tid && p.twoWay).length;
		assert.isAtMost(
			twoWay,
			getTwoWaySlots(),
			`${label}: tid ${t.tid} ${JSON.stringify(players.filter((p) => p.tid === t.tid && p.twoWay).map((p) => [p.pid, p.twoWay, p.transactions?.slice(-2)]))}`,
		);

		if (checkView) {
			const data: any = await rosterView.load({
				inputs: {
					tid: t.tid,
					season: g.get("season"),
					playoffs: "regularSeason",
				} as any,
				updateEvents: new Set(["firstRun"]),
				prevInputs: undefined,
				prevOutput: {},
				conditions: {} as any,
			});
			assert.strictEqual(
				data.openRosterSpots,
				maxRosterSize - count,
				`${label}: tid ${t.tid} roster page`,
			);
			assert.isAtLeast(data.openRosterSpots, 0, `${label}: tid ${t.tid}`);
		}
	}
};

const runSeason = async (season: number) => {
	await phase.newPhase(PHASE.REGULAR_SEASON, {});
	await checkRosters(`season ${season} opening day`, true);
	let day = 0;
	while (
		g.get("phase") === PHASE.REGULAR_SEASON ||
		g.get("phase") === PHASE.AFTER_TRADE_DEADLINE ||
		g.get("phase") === PHASE.PLAYOFFS
	) {
		await game.play(1, {});
		day += 1;
		await checkRosters(`season ${season} day ${day}`, day % 10 === 0);
		assert.isBelow(day, 200, "stuck in season");
	}
	await phase.newPhase(PHASE.DRAFT, {});
	await draft.runPicks({ type: "untilEnd" }, {});
	await phase.newPhase(PHASE.RESIGN_PLAYERS, {});
	await phase.newPhase(PHASE.FREE_AGENCY, {});
	let guard = 0;
	while (g.get("phase") === PHASE.FREE_AGENCY) {
		await freeAgents.play(30, {});
		assert.isBelow(++guard, 10, "stuck in free agency");
	}
	// Offseason overage (draft picks, signings) is resolved by the preseason
	await checkRosters(`season ${season} preseason`, false);
};

test(
	"AI rosters stay within the limits every game day, two-way players aside",
	{ timeout: 10 * 60 * 1000 },
	async () => {
		Math.random = makeSeededRandom(5);
		await league.createStream({}, {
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
			lid: 0,
			name: "rosterLimits",
			setLeagueCreationStatus: () => {},
			settings: {
				...getDefaultSettings(),
				spectator: true,
				numGames: 30,
			} as any,
			shuffleRosters: false,
			startingSeasonFromInput: "2025",
			teamsFromInput: helpers.addPopRank(helpers.getTeamsDefault()),
			tid: 0,
		} as any);
		await league.loadGameAttributes();

		// Two seasons: the second starts from rosters built by the draft, re-signings and free agency (two-way spots filled)
		await runSeason(1);
		await runSeason(2);
		// Two-way players were signed, so the check above covered them
		const twoWay = (
			await idb.cache.players.indexGetAll("playersByTid", [0, Infinity])
		).filter((p) => p.twoWay);
		assert.isAbove(twoWay.length, 0);
	},
);
