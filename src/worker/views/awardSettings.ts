import { g } from "../util/index.ts";
import {
	awardCandidateStats,
	getAwardCandidates,
} from "../core/awards/getAwardCandidates.ts";
import { getAwardKeyStats } from "../core/awards/keyStats.ts";
import { groupByUnique } from "../../common/utils.ts";
import { actualPhase } from "../util/actualPhase.ts";
import { PHASE } from "../../common/constants.ts";
import getPlayoffsByConf from "../core/season/getPlayoffsByConf.ts";
import {
	defaultAwards,
	defaultAwardsBasketball,
} from "../../common/defaultGameAttributes.ts";
import * as college from "../core/college/index.ts";
import { defineView } from "../util/defineView.ts";
import { team } from "../core/index.ts";
import { legacyAllDefensiveSelection } from "../core/awards/perimeterDefense.ts";

const getTeams = async (season: number) => {
	const teams = await team.getFormattedAll({
		attrs: ["tid"],
		seasonAttrs: ["won", "lost", "tied", "otl"],
		season,
	});

	return teams;
};

export default defineView({
	id: "awardSettings",
	load: async ({ updateEvents }) => {
		if (
			// In theory could update on gameSim and playerMovement, but it's actually tricky to keep editing state in sync so save it for later
			updateEvents.has("firstRun")
		) {
			let season;
			let teams;
			const phase = actualPhase();
			if (phase === PHASE.PRESEASON) {
				season = g.get("season") - 1;
			} else if (phase === PHASE.REGULAR_SEASON) {
				// See if we have 0 GP in the regular season so far
				const teamsTemp = await getTeams(g.get("season"));
				if (
					teamsTemp.every(
						(t) =>
							t.seasonAttrs.won === 0 &&
							t.seasonAttrs.lost === 0 &&
							t.seasonAttrs.tied === 0 &&
							t.seasonAttrs.otl === 0,
					)
				) {
					season = g.get("season") - 1;
				} else {
					season = g.get("season");
					teams = teamsTemp;
				}
			} else {
				season = g.get("season");
			}
			const { awardCandidates, errorMessages } = await getAwardCandidates(
				season,
				g.get("awards"),
				{ pickerStats: true },
			);

			teams ??= await getTeams(season);

			const mvp = defaultAwards.mvp;
			const baseNewAward: (typeof awardCandidates)[number][number] = {
				shortName: "NEW",
				name: "New Award",
				formula: mvp.formula,
				showStats: mvp.showStats,
				numTeams: undefined,
				players: [],
				stats: [],
				winner: [],
				keyStats: getAwardKeyStats({
					award: mvp,
					fallback: awardCandidateStats[mvp.showStats] ?? [],
					rows: [],
				}),
			};

			// Clutch Player of the Year (basketball, pro leagues): the default award, for the Add Clutch Player of the Year action of a
			// league created before it was a default
			const cpoy = defaultAwardsBasketball.cpoy;
			const cpoyAward: typeof baseNewAward | undefined =
				__SPORT === "basketball" && !college.isCollege()
					? {
							shortName: cpoy.shortName,
							name: cpoy.name,
							formula: cpoy.formula,
							showStats: cpoy.showStats,
							advStats: cpoy.advStats,
							numTeams: undefined,
							players: [],
							stats: [],
							winner: [],
							keyStats: getAwardKeyStats({
								award: cpoy,
								fallback: awardCandidateStats[cpoy.showStats] ?? [],
								rows: [],
							}),
						}
					: undefined;

			return {
				awardCandidates,
				baseNewAward,
				cpoyAward,
				confs: g.get("confs", season),
				divs: g.get("divs", season),
				errorMessages,
				// The league-wide All-Defensive rule, written into exported All-Defensive awards without their own team selection
				legacyAllDefensive: legacyAllDefensiveSelection(),
				numGamesPlayoffSeries: g.get("numGamesPlayoffSeries", season),
				playoffsByConf: await getPlayoffsByConf(season),
				season,
				teams: groupByUnique(teams, "tid"),
			};
		}
	},
});
