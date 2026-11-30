// Draft workouts (docs/audit-draft.md new feature 2, partial): a prospect projected near the top of the draft can decline a private
// workout with a team that has no pick near where he expects to go, as top prospects do. Whether he does is seeded per league, class,
// prospect and team, so asking again doesn't change the answer. Promises (a prospect asking a team to promise to draft him) are not
// modeled.
import { PLAYER } from "../../../common/constants.ts";
import { Rng } from "../../../common/ratingsBuilds/rng.ts";
import type { Player } from "../../../common/types.ts";
import { idb } from "../../db/index.ts";
import { g, helpers } from "../../util/index.ts";
import { getClassBoards } from "../draftOutlets/index.ts";
import { leagueSeed } from "../scoutingReports/input.ts";

// Only prospects projected in the top WORKOUT_STAR_TOP decline, and only teams whose best pick is WORKOUT_GAP or more spots later
export const WORKOUT_STAR_TOP = 14;
export const WORKOUT_GAP = 8;
export const WORKOUT_DECLINE_PROB = 0.75;

/**
 * Pure: does he decline? projected: his projected overall pick, bestPick: the team's best projected overall pick in his draft
 * (undefined: no pick in it).
 */
export const declinesWorkout = ({
	seed,
	draftYear,
	pid,
	tid,
	projected,
	bestPick,
}: {
	seed: string;
	draftYear: number;
	pid: number;
	tid: number;
	projected: number;
	bestPick: number | undefined;
}) => {
	if (projected > WORKOUT_STAR_TOP) {
		return false;
	}
	if (bestPick !== undefined && bestPick - projected < WORKOUT_GAP) {
		return false;
	}
	return new Rng(`workout|${seed}|${draftYear}|${pid}|${tid}`).chance(
		WORKOUT_DECLINE_PROB,
	);
};

// The team's best pick in a draft, overall: the real pick number once the order is set, else its place in the standings (worst first)
const bestPickOf = async (tid: number, draftYear: number) => {
	const numTeams = g.get("numActiveTeams");
	const picks = (
		await idb.cache.draftPicks.indexGetAll("draftPicksByTid", tid)
	).filter((dp) => dp.season === draftYear);
	if (picks.length === 0) {
		return undefined;
	}
	const teamSeasons = await idb.cache.teamSeasons.indexGetAll(
		"teamSeasonsBySeasonTid",
		[[g.get("season")], [g.get("season"), "Z"]],
	);
	const winp = new Map(
		teamSeasons.map((ts) => [
			ts.tid,
			helpers.calcWinp({
				won: ts.won,
				lost: ts.lost,
				tied: ts.tied,
				otl: ts.otl,
			}),
		]),
	);
	let best = Infinity;
	for (const dp of picks) {
		let pick = dp.pick;
		if (!(pick > 0)) {
			const w = winp.get(dp.originalTid) ?? 0.5;
			pick = 1 + [...winp.values()].filter((x) => x < w).length;
		}
		best = Math.min(best, (dp.round - 1) * numTeams + pick);
	}
	return best;
};

/**
 * Why this prospect won't work out for the user's team, or undefined when he will.
 */
export const getWorkoutDeclineReason = async (p: Player) => {
	if (__SPORT !== "basketball" || p.tid !== PLAYER.UNDRAFTED) {
		return undefined;
	}
	const tid = g.get("userTid");
	const draftYear = p.draft.year;
	const boards = await getClassBoards(draftYear).catch(() => undefined);
	let projected = boards?.consensus.get(p.pid)?.rank;
	if (projected === undefined) {
		const cls = (
			await idb.cache.players.indexGetAll("playersByTid", PLAYER.UNDRAFTED)
		).filter((p2) => p2.draft.year === draftYear);
		projected = 1 + cls.filter((p2) => p2.valueFuzz > p.valueFuzz).length;
	}
	const bestPick = await bestPickOf(tid, draftYear);
	if (
		!declinesWorkout({
			seed: leagueSeed(),
			draftYear,
			pid: p.pid,
			tid,
			projected,
			bestPick,
		})
	) {
		return undefined;
	}
	return `${p.firstName} ${p.lastName} declined to work out for you: he is projected to go around No. ${projected}, and ${bestPick === undefined ? "you don't have a pick in his draft" : `your first pick projects around No. ${bestPick}`}. A scout assignment still works.`;
};
