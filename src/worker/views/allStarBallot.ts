// All-Star ballot page (basketball, allStarVote): the ballot returns announced before the break (first, second, third) and the
// final vote, a leaderboard per conference. Fan votes and ranks only, no ratings.
import { idb } from "../db/index.ts";
import { defineView } from "../util/defineView.ts";
import { g, helpers } from "../util/index.ts";
import { validateSeasonOnly } from "../util/processInputs.ts";
import { getTeamInfoBySeason } from "../util/getTeamInfoBySeason.ts";
import type {
	AllStarBallotReturn,
	AllStarVoteRow,
} from "../../common/types.ts";

export default defineView({
	id: "allStarBallot",
	processInputs: validateSeasonOnly,
	load: async ({ inputs: { season }, updateEvents, prevInputs }) => {
		if (__SPORT !== "basketball") {
			throw new Error("Not implemented");
		}
		if (
			!updateEvents.has("firstRun") &&
			!updateEvents.has("gameSim") &&
			!updateEvents.has("gameAttributes") &&
			season === prevInputs?.season
		) {
			return;
		}

		const allStars = await idb.merged.allStars.get(season);
		let returns: AllStarBallotReturn[] = allStars?.ballotReturns ?? [];
		if (!allStars && season === g.get("season")) {
			returns = (g.get("allStarBallotReturns") ?? []).filter(
				(r) => r.season === season,
			);
		}
		const finalVotes: AllStarVoteRow[] | undefined = allStars?.votes;

		const tids = new Set<number>();
		for (const r of returns) {
			for (const row of r.rows) {
				tids.add(row.tid);
			}
		}
		for (const row of finalVotes ?? []) {
			tids.add(row.tid);
		}
		const abbrevs: Record<number, string> = {};
		for (const tid of tids) {
			abbrevs[tid] =
				(await getTeamInfoBySeason(tid, season))?.abbrev ??
				helpers.getAbbrev(tid);
		}
		const confNames: Record<number, string> = {};
		for (const conf of g.get("confs", season)) {
			confNames[conf.cid] = conf.name;
		}

		return {
			abbrevs,
			allStarVote: g.get("allStarVote"),
			confNames,
			finalVotes,
			returns,
			season,
		};
	},
});
