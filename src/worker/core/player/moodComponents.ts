import { allStarMood, careerEffectsOn } from "../allStar/careerEffects.ts";
import { featureOn } from "../../util/nativeFeatures.ts";
import { finances } from "../index.ts";
import { PHASE, PLAYER } from "../../../common/constants.ts";
import { facilitiesEffectMood } from "../../../common/budgetLevels.ts";
import type { MoodComponents, Player } from "../../../common/types.ts";
import { idb } from "../../db/index.ts";
import { g, helpers, local } from "../../util/index.ts";
import { getNegotiationPids } from "../../views/negotiationList.ts";
import { getNumPlayersTradedAwayNormalized } from "./getNumPlayersTradedAwayNormalized.ts";
import { defaultGameAttributes } from "../../../common/defaultGameAttributes.ts";
import { getContractExp } from "../../../common/contracts.ts";
import { getContractSummaryOrThrow } from "../contract/index.ts";
import { isPreDraftStatsRow } from "../../../common/preDraft.ts";
import {
	getEgoScore,
	getLockerRoomMood,
	getMoodTraits,
	traitsEnabled,
} from "./traits.ts";
import { coachMood, coachSystemsEnabled } from "../staff/systems.ts";
import { coachRelMood } from "../staff/relationships.ts";
import { coachDecisionsOn, rolePromiseMood } from "../staff/rolePromise.ts";
import { lastDanceMoodItem } from "./careerEndings.ts";

// A player whose rookie contract just expired, while his team can re-sign him. That's during the re-signing phase, or before then for a player still on his team, which includes when AI teams re-sign players in newPhaseResignPlayers before the phase is updated.
const isResigningAfterRookieContract = (p: Player) => {
	const season = g.get("season");
	const phase = g.get("phase");
	if (
		phase <= PHASE.PLAYOFFS ||
		phase > PHASE.RESIGN_PLAYERS ||
		(phase !== PHASE.RESIGN_PLAYERS && p.tid < 0) ||
		p.draft.year >= season
	) {
		return false;
	}

	const lastContract = p.contracts.at(-1);
	return (
		lastContract?.type === "rookie" &&
		!lastContract.endedEarly &&
		getContractExp(lastContract) === season
	);
};

const getMinFractionDiff = async (pid: number, tid: number) => {
	if (__SPORT !== "basketball") {
		return 0;
	}

	if (!local.minFractionDiffs) {
		const season = g.get("season");
		const playersAll = await idb.cache.players.getAll();

		const players = [];
		for (const p of playersAll) {
			let stats;
			for (let i = p.stats.length - 1; i >= 0; i--) {
				const row = p.stats[i]!;
				if (
					row.season === season &&
					!row.playoffs &&
					!isPreDraftStatsRow(row, p.draft.year)
				) {
					stats = row;
				} else if (row.season < season) {
					break;
				}
			}

			if (stats) {
				if (stats.minAvailable !== undefined && stats.minAvailable > 500) {
					players.push({
						pid: p.pid,
						tid: stats.tid,
						value: p.valueNoPot,

						// Fraction of available minutes that this player played
						fraction: (stats.min ?? 0) / stats.minAvailable,
					});
				}
			}
		}

		players.sort((a, b) => b.value - a.value);

		local.minFractionDiffs = {};

		if (players.length < 100) {
			return 0;
		}

		// Logistic regression would be better than binning to find expected value, but no good library
		const BIN_SIZE = 20;
		const numBins = Math.ceil(players.length / BIN_SIZE);
		for (let i = 0; i < numBins; i++) {
			const binPlayers = players.slice(i * BIN_SIZE, (i + 1) * BIN_SIZE);
			let average = 0;
			for (const p of binPlayers) {
				average += p.fraction;
			}
			average /= binPlayers.length;
			for (const p of binPlayers) {
				local.minFractionDiffs[p.pid] = {
					tid: p.tid,
					diff: p.fraction - average,
				};
			}
		}
	}

	const p = local.minFractionDiffs[pid];
	if (!p || p.tid !== tid) {
		return 0;
	}

	return p.diff;
};

let popRanksMemo: { key: string; ranks: number[] } | undefined;
const getPopRanksCached = (
	teams: { tid: number; pop?: number; disabled?: boolean }[],
) => {
	let key = "";
	for (const t of teams) {
		key += `${t.tid}:${t.pop}:${t.disabled ? 1 : 0},`;
	}
	if (popRanksMemo?.key !== key) {
		popRanksMemo = { key, ranks: helpers.getPopRanks(teams) };
	}
	return popRanksMemo.ranks;
};

// Make components -2 to 2, then scale with traits to -5 to 5
const moodComponents = async (
	p: Player,
	tid: number,
): Promise<MoodComponents> => {
	const season = g.get("season");
	const phase = g.get("phase");

	const teamSeasons = await idb.cache.teamSeasons.indexGetAll(
		"teamSeasonsByTidSeason",
		[
			[tid, season - 2],
			[tid, season],
		],
	);
	const currentTeamSeason = teamSeasons.findLast((ts) => ts.season === season);

	// perf: the same as helpers.addPopRank(teams).find(...), but the ranks (sorting every team) are only worked out again when
	// a team's population changes, since mood is computed for many players in a row
	const teams = await idb.cache.teams.getAll();
	const tIndex = teams.findIndex((t) => t.tid === tid);
	if (tIndex < 0) {
		throw new Error(`tid ${tid} not found`);
	}
	const t = { ...teams[tIndex]!, popRank: getPopRanksCached(teams)[tIndex]! };

	const components: MoodComponents = {
		marketSize: 0,
		facilities: 0,
		teamPerformance: 0,
		hype: 0,
		loyalty: 0,
		trades: 0,
		playingTime: 0,
		rookieContract: 0,
		difficulty: 0,
		relatives: 0,
		lockerRoom: 0,
		coachFit: 0,
		coachRel: 0,
		rolePromise: 0,
		allStar: 0,
	};

	if (p.customMoodItems) {
		for (const row of p.customMoodItems) {
			if (row.tid === undefined || row.tid === tid) {
				if (!components.custom) {
					components.custom = [];
				}

				components.custom.push({
					amount: row.amount,
					text: row.text,
				});
			}
		}
	}

	{
		// MARKET SIZE: -2 to 2, based on population rank
		const marketSize0to1 = (teams.length - t.popRank) / (teams.length - 1);
		components.marketSize = -2 + marketSize0to1 * 4;
	}

	{
		// FACILITIES: -2 to 2, based on facilities level
		const facilitiesLevel = await finances.getLevelLastThree("facilities", {
			t,
			teamSeasons,
		});
		components.facilities = facilitiesEffectMood(facilitiesLevel);
	}

	{
		// TEAM PERFORMANCE: -2 means no playoffs and 25% winning percentage. +2 means championship and 60% winning percentage, or 75% winning percentage
		if (currentTeamSeason) {
			const projectedRecord = {
				won: currentTeamSeason.won,
				lost: currentTeamSeason.lost,
				tied: currentTeamSeason.tied,
				otl: currentTeamSeason.otl,
			};

			// If a custom league file starts after the regular season, don't assume all teams have 0 winning percentage
			const leagueFileFromAfterSeason =
				g.get("phase") >= PHASE.PLAYOFFS &&
				projectedRecord.won === 0 &&
				projectedRecord.lost === 0 &&
				projectedRecord.tied === 0 &&
				projectedRecord.otl === 0;
			if (!leagueFileFromAfterSeason) {
				let wonTitle = false;

				// If season ongoing, project record and playoff success based on last year
				if (phase < PHASE.PLAYOFFS) {
					const previousSeason = teamSeasons.find(
						(ts) => ts.season === season - 1,
					);
					const previousRecord = {
						won: previousSeason ? previousSeason.won : 0,
						lost: previousSeason ? previousSeason.lost : 0,
						tied: previousSeason ? previousSeason.tied : 1,
						otl: previousSeason ? previousSeason.otl : 0,
					};

					const fractionComplete =
						(projectedRecord.won +
							projectedRecord.lost +
							projectedRecord.tied +
							projectedRecord.otl) /
						g.get("numGames");

					const currentGames =
						projectedRecord.won +
						projectedRecord.lost +
						projectedRecord.tied +
						projectedRecord.otl;
					const previousGames =
						previousRecord.won +
						previousRecord.lost +
						previousRecord.tied +
						previousRecord.otl;

					const remainingGames = helpers.bound(
						g.get("numGames") - currentGames,
						0,
						Infinity,
					);

					for (const key of ["won", "lost", "tied", "otl"] as const) {
						const currentFraction =
							currentGames > 0 ? projectedRecord[key] / currentGames : 0;
						const previousFraction =
							previousGames > 0 ? previousRecord[key] / previousGames : 0;

						projectedRecord[key] +=
							(currentFraction * fractionComplete +
								previousFraction * (1 - fractionComplete)) *
							remainingGames;
					}

					if (previousSeason) {
						wonTitle =
							previousSeason.playoffRoundsWon >=
							g.get("numGamesPlayoffSeries", season - 1).length;
					}
				} else {
					wonTitle =
						currentTeamSeason.playoffRoundsWon >=
						g.get("numGamesPlayoffSeries", "current").length;
				}

				let winp = helpers.calcWinp(projectedRecord);
				if (wonTitle) {
					// If won title, equivalent to extra 15%, so 60% winp and title maxes it out
					winp += 0.15;
				}

				if (__SPORT === "hockey") {
					// 40% to 60% -> -2 to 2
					components.teamPerformance = -2 + ((winp - 0.4) * 4) / 0.2;
				} else {
					// 25% to 75% -> -2 to 2
					components.teamPerformance = -2 + ((winp - 0.25) * 4) / 0.5;
				}

				// Negative matters more
				// League Parity (setting): only 1.25x, so a losing team's players don't all leave for winners
				if (__SPORT === "basketball" && components.teamPerformance < 0) {
					components.teamPerformance *= featureOn("parityBalance") ? 1.25 : 2;
				}

				// Set upper bound, in case went over due to playoff bonus
				components.teamPerformance = helpers.bound(
					components.teamPerformance,
					-Infinity,
					2,
				);
			}
		}
	}

	{
		// HYPE
		if (currentTeamSeason) {
			components.hype = -2 + 4 * currentTeamSeason.hype;
		}
	}

	{
		// LOYALTY
		const numSeasonsWithTeam = p.stats.filter((row) => row.tid === tid).length;
		components.loyalty = numSeasonsWithTeam / 8;

		let wantsToReSign = p.tid === tid;
		if (
			!wantsToReSign &&
			p.tid === PLAYER.FREE_AGENT &&
			phase === PHASE.RESIGN_PLAYERS
		) {
			// Is this a free agent that a user team can re-sign? If so, apply bonus only for that team.
			const negotiationPids = await getNegotiationPids(tid);
			wantsToReSign = negotiationPids.has(p.pid);
		}

		if (wantsToReSign) {
			components.loyalty += __SPORT === "football" ? 5 : 2;
		}
	}

	{
		// TRADES
		let numPlayersTradedAwayNormalized;
		if (p.tid === PLAYER.FREE_AGENT) {
			numPlayersTradedAwayNormalized = p.numPlayersTradedAwayNormalized?.[tid];
		}
		if (numPlayersTradedAwayNormalized === undefined) {
			numPlayersTradedAwayNormalized = getNumPlayersTradedAwayNormalized(
				teamSeasons,
				season,
			);
		}

		components.trades = helpers.bound(
			-(numPlayersTradedAwayNormalized - 5) / 4,
			-Infinity,
			0,
		);
	}

	{
		// PLAYING TIME
		const diff = await getMinFractionDiff(p.pid, tid);
		components.playingTime = diff * 10;
	}

	{
		// ROOKIE CONTRACT
		if (
			isResigningAfterRookieContract(p) ||
			getContractSummaryOrThrow(p).rookie ||
			p.tid === PLAYER.UNDRAFTED
		) {
			components.rookieContract = 8;
		}
	}

	// Teammates (only loaded when needed)
	let teamPlayers: Player[] | undefined;
	const getTeamPlayers = async () => {
		teamPlayers ??= await idb.cache.players.indexGetAll("playersByTid", tid);
		return teamPlayers;
	};

	{
		// Relatives
		if (p.relatives.length > 0) {
			const relativePids = new Set(p.relatives.map((relative) => relative.pid));
			const players = await getTeamPlayers();
			const teamPids = new Set(players.map((p) => p.pid));
			const relativesOnTeam = teamPids.intersection(relativePids);
			components.relatives = 2 * relativesOnTeam.size;
		}
	}

	{
		// LOCKER ROOM: player traits, his would-be teammates' egos
		if (traitsEnabled()) {
			components.lockerRoom = getLockerRoomMood(
				p,
				(await getTeamPlayers()) as any,
				tid,
			);
		}
	}

	{
		// COACH & SYSTEM: scheme fit, the head coach's personality and reputation (coaching systems)
		if (__SPORT === "basketball" && coachSystemsEnabled()) {
			components.coachFit = await coachMood(
				p,
				tid,
				traitsEnabled() ? getEgoScore(p as any) : undefined,
			);
		}
	}

	{
		// COACH RELATIONSHIP: his bond with this team's head coach (player–coach relationships)
		components.coachRel = await coachRelMood(p, tid);
	}

	{
		// PROMISED ROLE (Coach Decisions): a promise to him being kept or broken, or the role offered in his negotiation with this team
		if (__SPORT === "basketball" && coachDecisionsOn()) {
			let offered: "starter" | "rotation" | undefined;
			if (p.tid !== tid || p.rolePromise?.tid !== tid) {
				const negotiation = (await idb.cache.negotiations.getAll()).find(
					(n) => n.pid === p.pid && n.tid === tid,
				);
				offered = negotiation?.rolePromise;
			}
			components.rolePromise = rolePromiseMood(p.rolePromise, tid, offered);
		}
	}

	{
		// ALL-STAR: picked this season, or snubbed (allStarCareerEffects)
		if (careerEffectsOn()) {
			components.allStar = allStarMood(
				p,
				await idb.cache.allStars.get(season),
				season,
			);
		}
	}

	// Apply difficulty modulation
	const difficulty = g.get("spectator")
		? defaultGameAttributes.difficulty
		: g.get("difficulty");
	if (g.get("userTids").includes(tid) && !g.get("spectator")) {
		if (difficulty !== 0) {
			for (const key of helpers.keys(components)) {
				if (key === "custom") {
					continue;
				}

				// Higher difficulty should result in lower mood, but we don't want to swap signs because that'd make for weird output (like complaining about team success when you won the title... but it's okay to just have it at 0 and say nothing)
				if (difficulty > 0) {
					if (components[key] > 0) {
						components[key] /= 1 + difficulty;
					} else {
						components[key] *= 1 + difficulty;
					}
				} else {
					if (components[key] > 0) {
						components[key] *= 1 - difficulty;
					} else {
						components[key] /= 1 - difficulty;
					}
				}
			}
		}
	} else {
		// At default difficulty, make players more likely to refuse. Decrease this, and players will be more likely to enter free agency
		const amount = 0.5 - helpers.bound(difficulty / 2, -0.25, 0.25);
		for (const key of helpers.keys(components)) {
			if (key === "custom") {
				continue;
			}

			if (amount > 0) {
				if (components[key] > 0) {
					components[key] /= 1 + amount;
				} else {
					components[key] *= 1 + amount;
				}
			} else {
				if (components[key] > 0) {
					components[key] *= 1 - amount;
				} else {
					components[key] /= 1 - amount;
				}
			}
		}
	}

	// Bound all components - they don't all have the same bounds!
	components.marketSize = helpers.bound(components.marketSize, -2, 2);
	components.facilities = helpers.bound(components.facilities, -2, 2);
	components.teamPerformance = helpers.bound(
		components.teamPerformance,
		-Infinity,
		2,
	);
	components.hype = helpers.bound(components.hype, -2, 2);
	components.loyalty = helpers.bound(components.loyalty, 0, Infinity);
	components.trades = helpers.bound(components.trades, -Infinity, 0);
	components.playingTime = helpers.bound(components.playingTime, -Infinity, 2);
	components.rookieContract = helpers.bound(
		components.rookieContract,
		0,
		Infinity,
	);

	// Apply traits modulation
	if (g.get("playerMoodTraits")) {
		// Player Traits on: the mood traits come from his personality, and loyalty, playing time and team performance are already scaled
		// by that same personality in moodInfo (loyalty, role acceptance, money vs winning), so the mood traits leave those three alone
		// instead of multiplying them again (up to 2.5 x 1.5 = 3.75x before)
		const personality = traitsEnabled();
		const moodTraits = getMoodTraits(p as any);
		const mult = (key: keyof MoodComponents, x: number) => {
			if (
				personality &&
				(key === "loyalty" ||
					key === "playingTime" ||
					key === "teamPerformance")
			) {
				return;
			}
			(components as any)[key] *= x;
		};
		if (moodTraits.includes("F")) {
			mult("marketSize", 2.5);
			mult("hype", 2.5);
			mult("playingTime", 2.5);
		}
		if (moodTraits.includes("L")) {
			mult("marketSize", 0.5);
			mult("loyalty", 2.5);
			mult("trades", 2.5);
		}
		if (moodTraits.includes("$")) {
			mult("facilities", 1.5);
			mult("marketSize", 0.5);
			mult("teamPerformance", 0.5);
		}
		if (moodTraits.includes("W")) {
			mult("marketSize", 0.5);
			mult("playingTime", 0.5);
			mult("teamPerformance", 2.5);
		}
	}

	// Career Endings "last dance": in his announced final season, winning matters more than anything
	const lastDance = lastDanceMoodItem(p, components.teamPerformance);
	if (lastDance) {
		if (!components.custom) {
			components.custom = [];
		}
		components.custom.push(lastDance);
	}

	return components;
};

export default moodComponents;
