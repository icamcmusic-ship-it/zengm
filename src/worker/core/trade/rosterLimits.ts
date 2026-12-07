import { PHASE, PLAYER } from "../../../common/constants.ts";
import { idb } from "../../db/index.ts";
import { g } from "../../util/index.ts";
import type { TradeTeams } from "../../../common/types.ts";

// Roster limits for AI trades. A trade that leaves a team over the maximum makes the next day's roster check release its
// lowest value players, whose contracts become dead money, so AI teams don't make such trades. During the season the
// maximum is strict and the minimum applies too. In the offseason rosters are often over the maximum after the draft, so
// there a trade only may not make an over-the-limit roster bigger.

export type RosterFlow = {
	tid: number;
	playersIn: number;
	playersOut: number;
};

export const rosterLimitsInSeason = (phase: number) =>
	phase >= PHASE.REGULAR_SEASON && phase <= PHASE.PLAYOFFS;

// Pure rule: the reason a team's roster change breaks the limits, or undefined if fine
export const rosterLimitProblem = ({
	before,
	playersIn,
	playersOut,
	maxRosterSize,
	minRosterSize,
	inSeason,
}: {
	before: number;
	playersIn: number;
	playersOut: number;
	maxRosterSize: number;
	minRosterSize: number;
	inSeason: boolean;
}) => {
	const after = before + playersIn - playersOut;
	if (after > maxRosterSize && (inSeason || after > before)) {
		return `would have ${after} players, more than the maximum of ${maxRosterSize}`;
	}
	if (inSeason && after < minRosterSize && after < before) {
		return `would have ${after} players, fewer than the minimum of ${minRosterSize}`;
	}
};

// Players on the active roster (rights to stashed players abroad are not on it, two-way players don't take a roster spot)
export const getRosterCount = async (tid: number) =>
	(await idb.cache.players.indexGetAll("playersByTid", tid)).filter(
		(p) => !p.twoWay,
	).length;

const countOnRoster = async (pids: number[]) => {
	let count = 0;
	for (const pid of pids) {
		const p = await idb.cache.players.get(pid);
		if (p && p.tid !== PLAYER.STASHED && !p.twoWay) {
			count += 1;
		}
	}
	return count;
};

// Undefined if every team stays within the roster limits after the trade, otherwise the first problem
export const getRosterLimitProblem = async (flows: RosterFlow[]) => {
	const inSeason = rosterLimitsInSeason(g.get("phase"));
	for (const flow of flows) {
		const problem = rosterLimitProblem({
			before: await getRosterCount(flow.tid),
			playersIn: flow.playersIn,
			playersOut: flow.playersOut,
			maxRosterSize: g.get("maxRosterSize"),
			minRosterSize: g.get("minRosterSize"),
			inSeason,
		});
		if (problem) {
			const t = g.get("teamInfoCache")[flow.tid];
			return `The ${t ? `${t.region} ${t.name}` : "team"} ${problem}.`;
		}
	}
};

export const tradeRosterFlows = async (
	teams: TradeTeams,
): Promise<[RosterFlow, RosterFlow]> => {
	const out0 = await countOnRoster(teams[0].pids);
	const out1 = await countOnRoster(teams[1].pids);
	return [
		{ tid: teams[0].tid, playersIn: out1, playersOut: out0 },
		{ tid: teams[1].tid, playersIn: out0, playersOut: out1 },
	];
};

// For a 2-team trade
export const tradeRosterProblem = async (teams: TradeTeams) =>
	getRosterLimitProblem(await tradeRosterFlows(teams));
