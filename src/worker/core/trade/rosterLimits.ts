import { PHASE, PLAYER } from "../../../common/constants.ts";
import { idb } from "../../db/index.ts";
import { g } from "../../util/index.ts";
import type { TradeTeams } from "../../../common/types.ts";
import { countsTowardRoster } from "../team/rosterCount.ts";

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

// Players on the active roster (rights to stashed players abroad are not on it, two-way players and an AI team's hardship signings
// don't take a roster spot)
export const getRosterCount = async (tid: number) =>
	(await idb.cache.players.indexGetAll("playersByTid", tid)).filter((p) =>
		countsTowardRoster(p, tid),
	).length;

// How many of these players take (type "in") or free up (type "out") a roster spot on team tid. They differ for a hardship signing: he
// doesn't count against his own AI team, but does against the team that gets him
export const countRosterSpots = async (
	pids: number[],
	tid: number,
	type: "in" | "out",
) => {
	let count = 0;
	for (const pid of pids) {
		const p = await idb.cache.players.get(pid);
		if (
			p &&
			p.tid !== PLAYER.STASHED &&
			(type === "in" ? !p.twoWay : countsTowardRoster(p, tid))
		) {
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
	const getFlow = async (i: 0 | 1): Promise<RosterFlow> => {
		const { tid, pids } = teams[i];
		return {
			tid,
			playersIn: await countRosterSpots(teams[i === 0 ? 1 : 0].pids, tid, "in"),
			playersOut: await countRosterSpots(pids, tid, "out"),
		};
	};
	return [await getFlow(0), await getFlow(1)];
};

// For a 2-team trade
export const tradeRosterProblem = async (teams: TradeTeams) =>
	getRosterLimitProblem(await tradeRosterFlows(teams));
