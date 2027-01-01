import { isRepeaterTaxTeam } from "../core/contract/capExceptions.ts";
import { getRosterCount } from "../core/team/rosterCount.ts";
import { PHASE, POSITIONS } from "../../common/constants.ts";
import { finances, player, season, team } from "../core/index.ts";
import { idb } from "../db/index.ts";
import { g, helpers } from "../util/index.ts";
import type { Player, TeamSeasonAttr } from "../../common/types.ts";
import { faceAtSeason, playoffBeardState } from "../util/faceAging.ts";
import { playoffBeard } from "../../common/faceEvents.ts";
import { featureOption } from "../util/nativeFeatures.ts";
import { getTeamInfoBySeason } from "../util/getTeamInfoBySeason.ts";
import { defineView } from "../util/defineView.ts";
import { addMood } from "./freeAgents.ts";
import addFirstNameShort from "../util/addFirstNameShort.ts";
import { getActualPlayThroughInjuries } from "../core/game/loadTeams.ts";
import { bySport } from "../../common/sportFunctions.ts";
import { orderTeams } from "../util/orderTeams.ts";
import type { RouteParams } from "../../ui/router/types.ts";
import { validateTeam } from "../util/processInputs.ts";
import { validateSeason } from "../util/processInputs.ts";
import { validateSeasonType } from "../util/processInputs.ts";
import { getTeamGmInfo } from "./gmShared.ts";
import { getTeamCoachSystem } from "../core/staff/systems.ts";
import {
	DEFENSE_NAMES,
	OFFENSE_NAMES,
	fitLabel,
} from "../../common/coachSystems.ts";
import { isCollege } from "../core/college/isCollege.ts";
import { canRedshirt, isRedshirting } from "../core/college/redshirt.ts";
import { getTeamStashView } from "../core/draftStash/index.ts";
import { coachDecisionsOn } from "../core/staff/rolePromise.ts";
import { getCoachProfile } from "../core/staff/systems.ts";
import {
	delegationFor,
	STARTER_STYLE_NAMES,
	starterStyleOf,
	type CoachDelegation,
	type LineupPreset,
} from "../../common/coachDecisions.ts";

const getRosterCoachSystem = async (tid: number) => {
	const s = await getTeamCoachSystem(tid);
	if (!s) {
		return undefined;
	}
	// No Visible Ratings challenge: the fit number comes from the players' ratings, so it isn't sent (the word only for the user's own
	// roster)
	const noRatings = !!g.get("challengeNoRatings");
	return {
		cid: s.cid,
		coachName: s.name,
		offense: OFFENSE_NAMES[s.profile.off],
		defense: DEFENSE_NAMES[s.profile.def],
		fit: noRatings ? undefined : s.fit,
		fitText:
			noRatings && !g.get("userTids").includes(tid)
				? undefined
				: fitLabel(s.fit),
		install: Math.round(100 * s.install),
	};
};

const processInputs = (params: RouteParams<"roster">) => {
	// Fix broken links
	if (params.team === "FA" || params.team === "FA_-1") {
		// https://stackoverflow.com/a/59923262/786644
		const returnValue = {
			redirectUrl: helpers.leagueUrl(["free_agents"]),
		};
		return returnValue;
	}

	const season = validateSeason(params.season);

	if (params.team === "DP" || params.team === "DP_-2") {
		let redirectUrl;
		const draftAlreadyHappened =
			season < g.get("season") ||
			(season === g.get("season") && g.get("phase") > PHASE.DRAFT);
		if (draftAlreadyHappened) {
			redirectUrl = helpers.leagueUrl(["draft_history", season]);
		} else {
			redirectUrl = helpers.leagueUrl(["draft_scouting"]);
		}

		// https://stackoverflow.com/a/59923262/786644
		const returnValue = {
			redirectUrl,
		};
		return returnValue;
	}

	const tid = validateTeam(params.team);
	return { playoffs: validateSeasonType(params.playoffs), season, tid };
};

const sortByPos = (p: {
	ratings: {
		ovr: number;
		pos: string;
	};
}) => {
	const ind = POSITIONS.indexOf(p.ratings.pos);
	return (POSITIONS.length - ind) * 1000 + p.ratings.ovr;
};

const getStandingsInfo = async (info: { season: number; tid: number }) => {
	const teams = await team.getFormattedAll({
		attrs: ["tid"],
		seasonAttrs: [
			"won",
			"lost",
			"tied",
			"otl",
			"wonDiv",
			"lostDiv",
			"tiedDiv",
			"otlDiv",
			"wonConf",
			"lostConf",
			"tiedConf",
			"otlConf",
			"winp",
			"pts",
			"cid",
			"did",
		],
		stats: ["pts", "oppPts", "gp"],
		season: info.season,
		showNoStats: true,
	});

	const cid = teams.find((t) => t.tid === info.tid)?.seasonAttrs.cid;

	const playoffsByConf = await season.getPlayoffsByConf(info.season);

	const confOrAllTeams = await orderTeams(
		teams.filter((t) => !playoffsByConf || t.seasonAttrs.cid === cid),
		teams,
	);

	const pointsFormula = g.get("pointsFormula", info.season);
	const usePts = pointsFormula !== "";

	const firstPlaceTeam = confOrAllTeams[0];

	if (firstPlaceTeam) {
		let rank = 1;
		for (const t of confOrAllTeams) {
			if (!playoffsByConf || t.seasonAttrs.cid === cid) {
				if (t.tid === info.tid) {
					let gbOtherTeam;
					if (t.tid === firstPlaceTeam.tid) {
						// This team is in first place, so actually show how far ahead they are
						gbOtherTeam = confOrAllTeams[1];
					} else {
						// Games back from first place
						gbOtherTeam = firstPlaceTeam;
					}
					let gb;
					if (gbOtherTeam) {
						gb = usePts
							? gbOtherTeam.seasonAttrs.pts - t.seasonAttrs.pts
							: helpers.gb(gbOtherTeam.seasonAttrs, t.seasonAttrs);
					} else {
						gb = 0;
					}

					return {
						gb,
						playoffsByConf,
						rank,
						usePts,
					};
				}

				rank += 1;
			}
		}
	}

	return {
		gb: 0,
		playoffsByConf,
		rank: undefined,
		usePts,
	};
};

export default defineView({
	id: "roster",
	processInputs,
	load: async ({ inputs, updateEvents, prevInputs }) => {
		if (
			updateEvents.has("firstRun") ||
			updateEvents.has("gameAttributes") ||
			updateEvents.has("playerMovement") ||
			updateEvents.has("team") ||
			(inputs.season === g.get("season") &&
				(updateEvents.has("gameSim") || updateEvents.has("newPhase"))) ||
			(updateEvents.has("newPhase") && g.get("phase") === PHASE.PRESEASON) ||
			inputs.tid !== prevInputs?.tid ||
			inputs.playoffs !== prevInputs?.playoffs ||
			inputs.season !== prevInputs?.season
		) {
			const stats = bySport({
				baseball: ["gp", "keyStats", "war"],
				basketball: ["gp", "min", "pts", "trb", "ast", "per"],
				football: ["gp", "keyStats", "av"],
				hockey: ["gp", "amin", "keyStats", "ops", "dps", "ps"],
			} as const);

			const editable =
				inputs.season === g.get("season") &&
				inputs.tid === g.get("userTid") &&
				!g.get("spectator") &&
				__SPORT === "basketball";

			// College mode: scholarships are not released or traded
			const collegeLeague = isCollege();
			const showRelease =
				inputs.season === g.get("season") &&
				inputs.tid === g.get("userTid") &&
				!g.get("spectator") &&
				!collegeLeague;

			const seasonAttrs: TeamSeasonAttr[] = [
				"profit",
				"won",
				"lost",
				"tied",
				"otl",
				"playoffRoundsWon",
				"imgURL",
				"region",
				"name",
				"avgAge",
				"note",
			];
			const t = await team.getFormatted({
				season: inputs.season,
				tid: inputs.tid,
				attrs: [
					"tid",
					"strategy",
					"region",
					"name",
					"keepRosterSorted",
					"playThroughInjuries",
					"loadManagement",
				],
				seasonAttrs,
				stats: ["pts", "oppPts", "gp"],
				addDummySeason: true,
			});

			if (!t) {
				const returnValue = {
					errorMessage: "Invalid team ID.",
				};
				return returnValue;
			}

			// tid and draft are used for checking if a player can be released without paying his salary
			const attrs = [
				"pid",
				"name",
				"tid",
				"draft",
				"firstName",
				"lastName",
				"age",
				"born",
				"contract",
				"rosterOrder",
				"injury",
				"ptModifier",
				"shotPlan",
				"shotProfile",
				"watch",
				"untradable",
				"hof",
				"latestTransaction",
				"value",
				"awards",
				"classYear",
			] as const;

			const ratings = [
				"ovr",
				"pot",
				"dovr",
				"dpot",
				"skills",
				"badges",
				"pos",
				"ovrs",
			] as const;
			const stats2 = [
				...stats,
				"yearsWithTeam",
				"jerseyNumber",
				"min",
				"gp",
			] as const;

			let players: any[];
			let payroll: number | undefined;
			let luxuryTaxAmount: number | undefined;
			let minPayrollAmount: number | undefined;
			let rawPlayers: Player[] = [];

			if (inputs.season === g.get("season")) {
				// Show players currently on the roster
				const playersAll = await idb.cache.players.indexGetAll(
					"playersByTid",
					inputs.tid,
				);
				rawPlayers = playersAll;
				payroll = await team.getPayroll(inputs.tid);
				luxuryTaxAmount = finances.getLuxuryTaxAmount(
					payroll,
					await isRepeaterTaxTeam(inputs.tid),
				);
				minPayrollAmount = finances.getMinPayrollAmount(payroll);

				players = await player.formatAll(playersAll, {
					attrs,
					ratings,
					seasonType: inputs.playoffs,
					stats: stats2,
					season: inputs.season,
					tid: inputs.tid,
					showNoStats: true,
					showRookies: true,
					fuzz: true,
				});
				players = await addMood(players, playersAll);
				// College mode: redshirts (redshirting now, and whether the user can change it)
				if (collegeLeague) {
					const byPid = new Map(playersAll.map((p) => [p.pid, p]));
					for (const p of players) {
						const p2 = byPid.get(p.pid);
						if (p2) {
							p.redshirting = isRedshirting(p2);
							p.canRedshirt =
								inputs.tid === g.get("userTid") && canRedshirt(p2);
						}
					}
				}

				if (__SPORT === "basketball") {
					players.sort((a, b) => a.rosterOrder - b.rosterOrder);
				} else {
					players.sort((a, b) => sortByPos(b) - sortByPos(a));
				}

				for (const p of players) {
					// Can alway release player, even if below the minimum roster limit, cause why not. Except in the playoffs.
					if (
						inputs.tid === g.get("userTid") &&
						(g.get("phase") !== PHASE.PLAYOFFS ||
							(g.get("phase") === PHASE.PLAYOFFS &&
								getRosterCount(playersAll, inputs.tid) >
									g.get("minRosterSize"))) &&
						!g.get("gameOver") &&
						!g.get("otherTeamsWantToHire") &&
						g.get("phase") !== PHASE.FANTASY_DRAFT &&
						g.get("phase") !== PHASE.EXPANSION_DRAFT
					) {
						p.canRelease = true;
					} else {
						p.canRelease = false;
					}

					// Convert ptModifier to string so it doesn't cause unneeded knockout re-rendering
					p.ptModifier = String(p.ptModifier);
				}
			} else {
				// Show all players with stats for the given team and year
				const playersAll = await idb.merged.players.getAll({
					activeSeason: inputs.season,
					statsTid: inputs.tid,
				});
				rawPlayers = playersAll;
				players = await player.formatAll(playersAll, {
					attrs,
					ratings,
					seasonType: inputs.playoffs,
					stats: stats2,
					season: inputs.season,
					tid: inputs.tid,
					fuzz: true,
				});

				if (__SPORT === "basketball") {
					players.sort(
						(a, b) => b.stats.gp * b.stats.min - a.stats.gp * a.stats.min,
					);
				} else {
					players.sort((a, b) => sortByPos(b) - sortByPos(a));
				}

				for (const p of players) {
					p.canRelease = false;
				}

				const teamSeason = await idb.merged.teamSeasons.getByTidSeason(
					inputs.tid,
					inputs.season,
				);

				// >0 check handles old leagues that might have it undefined, and real players leagues that have a dummy negative value
				if (teamSeason && teamSeason.payrollEndOfSeason > 0) {
					payroll = teamSeason.payrollEndOfSeason;
					luxuryTaxAmount = teamSeason.expenses.luxuryTax;
					minPayrollAmount = teamSeason.expenses.minTax;
				}
			}

			const playoffsOvr =
				(g.get("phase") === PHASE.PLAYOFFS &&
					g.get("season") === inputs.season) ||
				inputs.playoffs === "playoffs";

			const { gb, playoffsByConf, rank, usePts } =
				await getStandingsInfo(inputs);

			const t2 = {
				...t,
				ovr: team.ovr(players, {
					playoffs: playoffsOvr,
				}),
				ovrCurrent: team.ovr(players, {
					accountForInjuredPlayers: {
						numDaysInFuture: 0,
						playThroughInjuries: getActualPlayThroughInjuries(t),
					},
					playoffs: playoffsOvr,
				}),
				roundsWonText: helpers.roundsWonText({
					playoffRoundsWon: t.seasonAttrs.playoffRoundsWon,
					numPlayoffRounds: g.get("numGamesPlayoffSeries", inputs.season)
						.length,
					playoffsByConf: await season.getPlayoffsByConf(inputs.season),
				}),
				gb,
				rank,
				// injuryDepth setting, for the load management toggle
				injuryDepth: __SPORT === "basketball" && !!g.get("injuryDepth"),
				// Coaching systems: the head coach's systems and the roster's fit (current season only)
				coachSystem:
					__SPORT === "basketball" && inputs.season === g.get("season")
						? await getRosterCoachSystem(inputs.tid)
						: undefined,
			};
			t2.seasonAttrs.avgAge = t2.seasonAttrs.avgAge ?? team.avgAge(players);

			for (const p of players) {
				p.awards = p.awards.filter(
					(award: Player["awards"][number]) => award.season === inputs.season,
				);
			}

			// AI GM personalities (setting): the team's general manager, this season only
			const gmInfo =
				inputs.season === g.get("season")
					? await getTeamGmInfo(await idb.cache.teams.get(inputs.tid))
					: ({ type: "off" } as const);

			// Draft-and-stash: the team's players abroad, and the user's picks that can be stashed
			const stash =
				__SPORT === "basketball" &&
				!collegeLeague &&
				inputs.season === g.get("season")
					? await getTeamStashView(inputs.tid)
					: undefined;

			// Coach Decisions: what the head coach decides on the user's team, the lineup for the next game, how often he was overruled
			let coachDecisions:
				| {
						delegation: CoachDelegation;
						preset: LineupPreset | "coach";
						overrides: number;
						games: number;
						coachName: string | undefined;
						style: string | undefined;
				  }
				| undefined;
			if (editable && coachDecisionsOn()) {
				const tRaw = await idb.cache.teams.get(inputs.tid);
				const head = (
					await idb.cache.coaches.indexGetAll("coachesByTid", inputs.tid)
				).find((c) => c.role === "head");
				if (tRaw) {
					const pb =
						tRaw.coachPushback?.season === g.get("season")
							? tRaw.coachPushback
							: undefined;
					coachDecisions = {
						delegation: delegationFor(tRaw),
						preset: tRaw.lineupPreset ?? "coach",
						overrides: pb?.overrides ?? 0,
						games: pb?.games ?? 0,
						coachName: head ? `${head.firstName} ${head.lastName}` : undefined,
						style: head
							? STARTER_STYLE_NAMES[starterStyleOf(getCoachProfile(head))]
							: undefined,
					};
				}
			}

			// Face strip: the roster's faces in the order of the table, as they looked that season (Face Aging snapshots) in that
			// season's jersey
			const rawByPid = new Map(rawPlayers.map((p) => [p.pid, p]));
			const stripTeam = await getTeamInfoBySeason(inputs.tid, inputs.season);
			const current = inputs.season === g.get("season");
			// Playoff beards (drawn only, common/faceEvents.ts) on this season's strip
			const beardState =
				current && featureOption<boolean>("faceAgingStyleEvents")
					? await playoffBeardState(inputs.tid)
					: undefined;
			const faceStrip = {
				colors: stripTeam?.colors,
				jersey: stripTeam?.jersey,
				players: players.flatMap((p) => {
					const raw = rawByPid.get(p.pid);
					if (!raw) {
						return [];
					}
					return [
						{
							pid: raw.pid,
							name: p.name as string,
							imgURL: raw.imgURL,
							face:
								raw.imgURL || current || !raw.faceAging
									? beardState && raw.face?.facialHair
										? {
												...raw.face,
												facialHair: {
													...raw.face.facialHair,
													id: playoffBeard(
														raw.face.facialHair.id,
														raw.pid,
														beardState,
													),
												},
											}
										: raw.face
									: faceAtSeason(raw, inputs.season),
						},
					];
				}),
			};

			return {
				coachDecisions,
				editable,
				faceStrip,
				gmInfo,
				stash,
				maxRosterSize: g.get("maxRosterSize"),
				// Open spots against the maximum, as checkRosterSizes counts them (two-way players and an AI team's hardship signings
				// don't take one). Past seasons: the season's roster size
				openRosterSpots:
					g.get("maxRosterSize") -
					(rawPlayers.length > 0
						? getRosterCount(rawPlayers, inputs.tid)
						: players.length),
				numPlayersOnCourt: g.get("numPlayersOnCourt"),
				luxuryTaxAmount,
				minPayrollAmount,
				payroll: collegeLeague ? undefined : payroll,
				playoffs: inputs.playoffs,
				playoffsByConf,
				players: addFirstNameShort(players),
				season: inputs.season,
				showSpectatorWarning:
					inputs.season === g.get("season") &&
					inputs.tid === g.get("userTid") &&
					g.get("spectator"),
				showRelease,
				showTradeFor:
					inputs.season === g.get("season") &&
					inputs.tid !== g.get("userTid") &&
					!g.get("spectator") &&
					!collegeLeague,
				showTradingBlock:
					inputs.season === g.get("season") &&
					inputs.tid === g.get("userTid") &&
					!g.get("spectator") &&
					!collegeLeague,
				stats,
				t: t2,
				tid: inputs.tid,
				usePts,
			};
		}
	},
});
