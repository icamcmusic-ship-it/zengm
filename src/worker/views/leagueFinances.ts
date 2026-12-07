import { idb } from "../db/index.ts";
import { g } from "../util/index.ts";
import { defineView } from "../util/defineView.ts";
import { validateSeasonOnly } from "../util/processInputs.ts";
import { team } from "../core/index.ts";
import { getRosterCount } from "../core/team/rosterCount.ts";

export default defineView({
	id: "leagueFinances",
	processInputs: validateSeasonOnly,
	load: async ({ inputs, updateEvents, prevInputs }) => {
		if (
			updateEvents.has("firstRun") ||
			(inputs.season === g.get("season") &&
				(updateEvents.has("gameSim") || updateEvents.has("newPhase"))) ||
			prevInputs?.season !== inputs.season
		) {
			const players = await idb.cache.players.indexGetAll("playersByTid", [
				0,
				Infinity,
			]);

			const teams = (
				await team.getFormattedAll({
					attrs: ["tid", "budget", "strategy"],
					seasonAttrs: [
						"att",
						"revenue",
						"profit",
						"cash",
						"payrollOrSalaryPaid",
						"pop",
						"abbrev",
						"tid",
						"region",
						"name",
						"imgURL",
						"imgURLSmall",
						"expenseLevels",
					],
					season: inputs.season,
				})
			).map((t) => {
				// (two-way players and an AI team's hardship signings don't take a roster spot)
				const rosterSpots =
					g.get("maxRosterSize") - getRosterCount(players, t.tid);

				return {
					...t,
					rosterSpots,
				};
			});
			return {
				season: inputs.season,
				teams,
			};
		}
	},
});
