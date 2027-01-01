import { PLAYER } from "../../common/constants.ts";
import { idb } from "../db/index.ts";
import { g } from "../util/index.ts";
import type { PlayerAward } from "../../common/types.ts";
import { defineView } from "../util/defineView.ts";
import addFirstNameShort from "../util/addFirstNameShort.ts";
import { groupByUnique, last, maxBy } from "../../common/utils.ts";
import { bySport } from "../../common/sportFunctions.ts";
import type { RouteParams } from "../../ui/router/types.ts";
import { helpers } from "../util/index.ts";
import { getSeasonState, validateSeason } from "../util/processInputs.ts";
import { hasCurrentSeasonDraftHappened } from "../../common/seasons.ts";
import { player, team } from "../core/index.ts";
import { getPreDraftRanks } from "../core/draft/preDraftRanks.ts";

const processInputs = (params: RouteParams<"draftHistory">) => {
	let season: number;

	const draftAlreadyHappened = hasCurrentSeasonDraftHappened(getSeasonState());
	const currentSeason = g.get("season");

	if (
		(params.season === undefined || params.season === String(currentSeason)) &&
		!draftAlreadyHappened
	) {
		// View last season by default
		season = currentSeason - 1;
	} else {
		season = validateSeason(params.season);
	}

	if (
		season > currentSeason ||
		(season === currentSeason && !draftAlreadyHappened)
	) {
		// Future draft class
		return {
			redirectUrl: helpers.leagueUrl(["draft_scouting"]),
		};
	}

	return {
		season,
	};
};

export const getDraftTeamsByTid = async (season: number) => {
	const teamsByTid = groupByUnique(
		(
			await team.getFormattedAll({
				attrs: ["tid"],
				seasonAttrs: ["abbrev", "imgURL", "imgURLSmall"],
				season,
			})
		).map((t) => {
			return {
				...t.seasonAttrs,
				tid: t.tid,
			};
		}),
		"tid",
	);

	// Make sure we have all teams, even if missing teamSeason
	for (const [tid, t] of g.get("teamInfoCache").entries()) {
		if (!teamsByTid[tid]) {
			teamsByTid[tid] = {
				tid,
				abbrev: t.abbrev,
				imgURL: t.imgURL,
				imgURLSmall: t.imgURLSmall,
			};
		}
	}

	return teamsByTid;
};

export default defineView({
	id: "draftHistory",
	processInputs,
	load: async ({ inputs }) => {
		// Update every time because anything could change this (unless all players from class are retired)

		const stats = bySport({
			baseball: ["gp", "keyStats", "war"],
			basketball: ["gp", "min", "pts", "trb", "ast", "per", "ws"],
			football: ["gp", "keyStats", "av"],
			hockey: ["gp", "keyStats", "ops", "dps", "ps"],
		} as const);

		const summaryStat = bySport({
			baseball: "war",
			basketball: "ws",
			football: "av",
			hockey: "ps",
		} as const);

		const playersRaw = await idb.merged.players.getAll(
			{ draftYear: inputs.season },
			// This season's class: drafted players and free agents, including ones stashed overseas, but not prospects still in the draft
			// pool (ignoring God Mode, nobody in it has had a chance to die or retire)
			{
				filter: (p) =>
					p.draft.year === inputs.season &&
					(g.get("season") !== inputs.season ||
						p.tid >= PLAYER.FREE_AGENT ||
						p.tid === PLAYER.STASHED),
			},
		);
		// Frozen pre-draft ranks of the class (undefined when the setting is off, or for classes with no snapshot or scout grades)
		const preDraftRanks = await getPreDraftRanks(inputs.season, playersRaw);

		const playersAll = await player.formatAll(playersRaw, {
			attrs: [
				"tid",
				"abbrev",
				"draft",
				"pid",
				"firstName",
				"lastName",
				"age",
				"ageAtDeath",
				"hof",
				"watch",
				"awards",
				"born",
			],
			ratings: ["ovr", "pot", "skills", "pos", "season"],
			stats,
			showNoStats: true,
			showRookies: true,
			fuzz: true,
		});
		const players = playersAll
			.filter((p) => {
				return p.draft.round >= 1 || (p.careerStats.gp ?? 0) > 0;
			})
			.map((p) => {
				const currentPr = last(p.ratings);
				const peakPr = maxBy(p.ratings, "ovr")!;
				return {
					// Attributes
					pid: p.pid,
					firstName: p.firstName,
					lastName: p.lastName,
					draft: p.draft,
					preDraftRank: preDraftRanks?.get(p.pid)?.r,
					currentAge: p.age,
					ageAtDeath: p.ageAtDeath,
					currentAbbrev: p.abbrev,
					currentTid: p.tid,
					hof: p.hof,
					watch: p.watch,
					awards: p.awards,
					awardCounts: {
						allStar: p.awards.filter(
							(award: PlayerAward) => award.type === "All-Star",
						).length,
						mvp: p.awards.filter(
							(award: PlayerAward) =>
								award.type === undefined &&
								award.numTeams === undefined &&
								award.actAs === "mvp" &&
								award.rank === 1,
						).length,
						roy: p.awards.filter(
							(award: PlayerAward) =>
								award.type === undefined &&
								award.numTeams === undefined &&
								award.actAs === "roy" &&
								award.rank === 1,
						).length,
						champ: p.awards.filter(
							(award: PlayerAward) => award.type === "Won Championship",
						).length,
						hof: p.awards.filter(
							(award: PlayerAward) =>
								award.type === "Inducted into the Hall of Fame",
						).length,
					},

					// Ratings
					currentOvr: p.tid !== PLAYER.RETIRED ? currentPr.ovr : null,
					currentPot: p.tid !== PLAYER.RETIRED ? currentPr.pot : null,
					currentSkills: p.tid !== PLAYER.RETIRED ? currentPr.skills : [],
					currentBadges:
						p.tid !== PLAYER.RETIRED ? currentPr.badges : undefined,
					pos: currentPr.pos,

					peakAge: peakPr.season - p.born.year,
					peakOvr: peakPr.ovr,
					peakPot: peakPr.pot,
					peakSkills: peakPr.skills,
					peakBadges: peakPr.badges,
					// Extended skill badges from the ratings when he was drafted, shown with draft.skills
					draftBadges: p.ratings[0].badges,

					// Stats
					careerStats: p.careerStats,
				};
			});

		// Overall pick number, for comparing with the pre-draft rank
		const overallByPid = new Map<number, number>();
		if (preDraftRanks) {
			const drafted = players
				.filter((p) => p.draft.round >= 1 && p.draft.pick >= 1)
				.sort(
					(a, b) =>
						a.draft.round - b.draft.round || a.draft.pick - b.draft.pick,
				);
			drafted.forEach((p, i) => overallByPid.set(p.pid, i + 1));
		}

		const teamsByTid = await getDraftTeamsByTid(inputs.season);

		return {
			players: addFirstNameShort(
				players.map((p) => ({ ...p, overallPick: overallByPid.get(p.pid) })),
			),
			showPreDraftRanks: preDraftRanks !== undefined,
			season: inputs.season,
			stats,
			summaryStat,
			teamsByTid,
		};
	},
});
