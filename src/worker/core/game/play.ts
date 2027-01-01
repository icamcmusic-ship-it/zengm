import { applyOffEmphasis } from "../offEmphasis/index.ts";
import { getPlayoffSeriesStateFn } from "../playoffExtras/seriesState.ts";
import { playoffExtrasAfterDay } from "../playoffExtras/index.ts";
import { snapshotPowerRankings } from "../../views/powerRankings.ts";
import { marqueeCrowdBoost } from "../../../common/marquee.ts";
import { ALL_STAR_GAME_ONLY, PHASE } from "../../../common/constants.ts";
import * as contractHooks from "../contract/hooks.ts";
import {
	GameSim,
	allStar,
	freeAgents,
	phase,
	player,
	season,
	team,
	trade,
} from "../index.ts";
import * as staff from "../staff/index.ts";
import {
	applyCoachDecisions,
	applyRebuildYouth,
} from "../staff/coachDecisions.ts";
import * as college from "../college/index.ts";
import loadTeams from "./loadTeams.ts";
import { getPbpRivalryLevels, pbpRivalryLevel } from "../../util/pbpRivalry.ts";
import { setPbpGameContext } from "../../util/pbpGameContext.ts";
import {
	getPbpStoreScope,
	shouldStorePbp,
} from "../../../common/pbpSettings.ts";
import {
	dailyTick as injuryDepthDailyTick,
	isInjuryDepthEnabled,
	onHealed as injuryDepthOnHealed,
	setSimDay as injuryDepthSetSimDay,
} from "../player/injuryDepth.ts";
import {
	applyInjuryCourse,
	applyTreatmentReturnWindow,
	finishInjuryRecord,
	settleTreatment,
	TREATMENT_CHOICE_GAMES,
	userDecidesTreatment,
} from "../player/injuryRecovery.ts";
import { careerAgingOn } from "../player/careerAging.ts";
import {
	formatInjuryRange,
	injuryEstimateRange,
} from "../../../common/injuryOutlook.ts";
import updatePlayoffSeries from "./updatePlayoffSeries.ts";
import writeGameStats from "./writeGameStats.ts";
import { recordRivalryGames } from "../../util/rivalryStories.ts";
import { suspensionsToUI } from "../../util/suspensionsToUI.ts";
import writePlayerStats, {
	P_FATIGUE_DAILY_REDUCTION,
} from "./writePlayerStats.ts";
import writeTeamStats from "./writeTeamStats.ts";
import { scheduleLeagueAchievementsCheck } from "../../util/leagueAchievements.ts";
import { schedulePageWarm } from "../../util/pageWarm.ts";
import { scheduleRecordsCheck } from "../../util/recordsBookData.ts";
import { idb } from "../../db/index.ts";
import {
	g,
	helpers,
	lock,
	logEvent,
	toUI,
	updatePlayMenu,
	updateStatus,
	local,
} from "../../util/index.ts";
import type {
	Conditions,
	GameResults,
	LocalStateUI,
	ScheduleGame,
	UpdateEvents,
} from "../../../common/types.ts";
import allowForceTie from "../../../common/allowForceTie.ts";
import getWinner from "../../../common/getWinner.ts";
import { setLiveSimRatingsStatsPopoverPlayers } from "./setLiveSimRatingsStatsPopoverPlayers.ts";
import {
	getOneUpcomingGame,
	recomputeLocalUITeamOvrs,
} from "../../util/recomputeLocalUITeamOvrs.ts";
import { last } from "../../../common/utils.ts";
import { nativeFeatureEnabled } from "../../../common/nativeFeatures.ts";
import { advStats } from "../../util/advStats.ts";
import { afterDay as rumorsAfterDay } from "../rumors/index.ts";
import { hotSeatNewsMidSeason } from "../gm/index.ts";
import { pruneOldPbp } from "./pruneOldPbp.ts";
import { afterDay as staffDepthAfterDay } from "../staffDepth/index.ts";
import { getDayTicks, scheduleDaysSpread } from "../season/scheduleDayScale.ts";
import { grantDisabledPlayerExceptions } from "../contract/capExceptions.ts";
import { trimAiRosters } from "../team/checkRosterSizes.ts";

const FLUSH_COALESCE_MS = 5000;

// Long multi-day sims (a month, the rest of the season, Auto Play) hold the gameSim lock the whole time, so the automatic
// flush never runs and every change waits in memory until the sim stops. Between two days, when everything a day writes is
// done, they are saved every FLUSH_EVERY_DAYS days: a crash or a closed tab loses at most that many days, and the pending
// write sets don't grow for the whole sim.
export const FLUSH_EVERY_DAYS = 14;
let daysSinceFlush = 0;
export const flushBetweenDays = async () => {
	daysSinceFlush += 1;
	if (daysSinceFlush >= FLUSH_EVERY_DAYS) {
		daysSinceFlush = 0;
		await idb.cache.flush();
		return true;
	}
	return false;
};

// Speed: during a multi-day sim, the open page used to be loaded again after every day, and the sim waited for it (the worker
// working out the page's data, the UI drawing it) before the next day. Now it is refreshed at most every UI_REFRESH_MS: the
// update events of the days in between are kept and sent together with the next refresh, and always after the last day, when
// the sim stops, or fails. Game results are the same; the page just skips some in-between days.
const UI_REFRESH_MS = 1000;
let pendingUiEvents: UpdateEvents | undefined;
let lastUiRefresh = 0;
const mergeUiEvents = (updateEvents: UpdateEvents): UpdateEvents => {
	if (!pendingUiEvents) {
		return updateEvents;
	}
	const merged = [...pendingUiEvents];
	for (const event of updateEvents) {
		if (!merged.includes(event)) {
			merged.push(event);
		}
	}
	return merged;
};
const sendPendingUiUpdate = async () => {
	if (pendingUiEvents) {
		const updateEvents = pendingUiEvents;
		pendingUiEvents = undefined;
		lastUiRefresh = performance.now();
		await toUI("realtimeUpdate", [updateEvents]);
	}
};

/**
 * Play one or more days of games.
 *
 * This also handles the case where there are no more games to be played by switching the phase to either the playoffs or before the draft, as appropriate.
 *
 * @memberOf core.game
 * @param {number} numDays An integer representing the number of days to be simulated. If numDays is larger than the number of days remaining, then all games will be simulated up until either the end of the regular season or the end of the playoffs, whichever happens first.
 * @param {boolean} start Is this a new request from the user to play games (true) or a recursive callback to simulate another day (false)? If true, then there is a check to make sure simulating games is allowed. Default true.
 * @param {number?} gidOneGame Game ID number if we just want to sim one game rather than the whole day. Must be defined if playByPlay is true.
 * @param {boolean?} playByPlay When true, an array of strings representing the play-by-play game simulation are included in the api.realtimeUpdate raw call.
 */
const play = async (
	numDays: number,
	conditions: Conditions,
	start: boolean = true,
	gidOneGame?: number,
	playByPlay?: boolean,
) => {
	// This is called when there are no more games to play, either due to the user's request (e.g. 1 week) elapsing or at the end of the regular season
	const cbNoGames = async (playoffsOver: boolean = false) => {
		await sendPendingUiUpdate();
		await lock.set("gameSim", false);

		// Check to see if the season is over
		const schedule = await season.getSchedule();
		let newPhaseCalled = false;
		if (g.get("phase") < PHASE.PLAYOFFS) {
			if (schedule.length === 0) {
				// College mode: the conference tournaments come between the regular season and the national tournament
				if (college.isCollege() && g.get("phase") === PHASE.REGULAR_SEASON) {
					await phase.newPhase(PHASE.AFTER_TRADE_DEADLINE, conditions);
					// The phase change skips the play menu for this phase while a sim is running
					await updatePlayMenu();
				} else {
					await phase.newPhase(
						PHASE.PLAYOFFS,
						conditions,
						gidOneGame !== undefined,
					);
				}
				newPhaseCalled = true;
			}
		} else if (playoffsOver) {
			await phase.newPhase(
				PHASE.DRAFT_LOTTERY,
				conditions,
				gidOneGame !== undefined,
			);
			newPhaseCalled = true;
		}

		if (!local.autoPlayUntil && !newPhaseCalled) {
			await updateStatus("Saving...");
			// Playing a day at a time, this would otherwise write every player who played after every day. Unless the
			// saveEveryDay setting is on, a few seconds of those are saved together (the auto flush saves the rest once the
			// sim stops)
			if (g.get("saveEveryDay")) {
				await idb.cache.flush();
				daysSinceFlush = 0;
			} else {
				await idb.cache.flushUnlessRecent(FLUSH_COALESCE_MS);
			}
		}
		await updateStatus();

		if (schedule.length > 0 && !playoffsOver) {
			const allStarNext = await allStar.nextGameIsAllStar(schedule);

			if (allStarNext && gidOneGame === undefined) {
				toUI(
					"realtimeUpdate",
					[
						[],
						helpers.leagueUrl(
							ALL_STAR_GAME_ONLY ? ["all_star", "teams"] : ["all_star"],
						),
					],
					conditions,
				);
			}
		}

		await updatePlayMenu();

		// League achievements unlocked by these games
		scheduleLeagueAchievementsCheck();
		// Best Games of the season so far and League Achievements, warmed once games stop (pageWarm.ts)
		schedulePageWarm();
		// Records Book and Milestones: records broken, milestones reached
		scheduleRecordsCheck();
	};

	// Saves a vector of results objects for a day, as is output from cbSimGames
	const cbSaveResults = async (results: GameResults[], dayOver: boolean) => {
		// Before writeGameStats, so LeagueTopBar can not update with game result
		if (gidOneGame !== undefined && playByPlay) {
			await toUI("updateLocal", [{ liveGameInProgress: true }]);

			// Run this before writing player stats
			await setLiveSimRatingsStatsPopoverPlayers(results);
		} else {
			// In case a live sim is still open in another tab
			local.liveSimRatingsStatsPopoverPlayers = undefined;
		}

		// Before writeGameStats, so injury is set correctly
		const { injuryTexts, pidsInjuredOneGameOrLess, stopPlay } =
			await writePlayerStats(results, conditions);

		let gameToUi: LocalStateUI["games"][number] | undefined;

		for (const result of results) {
			const att = await writeTeamStats(result);

			const maybeGameToUi = await writeGameStats(result, att, conditions);
			if (maybeGameToUi) {
				gameToUi = maybeGameToUi;
			}
		}

		// Rivalry Stories: log the day's games for the rivalry pages (one write for the day)
		await recordRivalryGames(results);

		// injuryDepth setting (and realistic schedule length, for the back-to-back markers): remember each team's last game
		// day, for back-to-backs (scheduleLoad: and the one before, for 3 games in 4 nights)
		const scheduleLoad =
			__SPORT === "basketball" &&
			nativeFeatureEnabled("scheduleLoad", (key) => g.get(key as any));
		if (isInjuryDepthEnabled() || scheduleDaysSpread() || scheduleLoad) {
			for (const result of results) {
				if (typeof result.day !== "number") {
					continue;
				}
				for (const t of result.team) {
					const teamSeason = await idb.cache.teamSeasons.indexGet(
						"teamSeasonsByTidSeason",
						[t.id, g.get("season")],
					);
					if (teamSeason && teamSeason.lastGameDay !== result.day) {
						if (scheduleLoad) {
							teamSeason.prevGameDay = teamSeason.lastGameDay;
							// (the host's city, for the next trip)
							const site = g.get("teamInfoCache")[result.team[0].id]?.region;
							if (site !== undefined) {
								teamSeason.lastGameSite = site;
							}
						}
						teamSeason.lastGameDay = result.day;
						await idb.cache.teamSeasons.put(teamSeason);
					}
				}
			}
		}

		// Delete finished games from schedule
		for (const { gid } of results) {
			await idb.cache.schedule.delete(gid);
		}

		// Save Play-By-Play "recent": older games of the other teams lose their play-by-play (pruneOldPbp.ts)
		if (dayOver) {
			let today: number | undefined;
			for (const result of results) {
				if (
					typeof result.day === "number" &&
					(today === undefined || result.day > today)
				) {
					today = result.day;
				}
			}
			await pruneOldPbp(today);
		}

		// Invalidate leaders cache, if it exists
		local.seasonLeaders = undefined;

		// College mode: results log, weekly poll, conference tournament brackets
		if (college.isCollege()) {
			await college.afterGames(results, dayOver);
		}

		// Coaching audit S1: AI in-season head coach firings at the All-Star break checkpoint (staff/index.ts midseasonHotSeat). The
		// default All-Star break is after the trade deadline
		if (
			__SPORT === "basketball" &&
			(g.get("phase") === PHASE.REGULAR_SEASON ||
				g.get("phase") === PHASE.AFTER_TRADE_DEADLINE)
		) {
			await staff.midseasonHotSeat();
		}

		if (g.get("phase") === PHASE.PLAYOFFS) {
			// Update playoff series W/L
			await updatePlayoffSeries(results, conditions);
		} else {
			// Update clinchedPlayoffs, only if there are games left in the schedule. Otherwise, this would be inaccruate (not correctly accounting for tiebreakers) and redundant (going to be called again on phase change)
			const schedule = await season.getSchedule();
			if (schedule.length > 0) {
				await team.updateClinchedPlayoffs(false, conditions);
			}
		}

		if (injuryTexts.length > 0) {
			logEvent(
				{
					type: "injuredList",
					text: injuryTexts.join("<br>"),
					showNotification: true,
					persistent: stopPlay,
					saveToDb: false,
				},
				conditions,
			);
		}

		const updateEvents: UpdateEvents = ["gameSim"];

		if (dayOver) {
			// All-Star ballot returns before the break (basketball, allStarVote)
			await allStar.updateBallotReturns(conditions);

			local.minFractionDiffs = undefined;

			const healedTexts: string[] = [];

			// Injury countdown - This must be after games are saved, of there is a race condition involving new injury assignment in writeStats. Free agents are handled in decreaseDemands.
			const players = await idb.cache.players.indexGetAll("playersByTid", [
				0,
				Infinity,
			]);

			// Realistic schedule length: the daily processes run on only some days, as many as the old compact schedule
			// had (see season/scheduleDayScale.ts). Always 1 otherwise.
			const dayTick = (await getDayTicks()) > 0;

			const playersToSave = [];
			const injuryDepthEnabled = isInjuryDepthEnabled();
			for (const p of players) {
				let changed = false;

				if (dayTick && p.injury.gamesRemaining > 0) {
					p.injury.gamesRemaining -= 1;
					changed = true;

					// Injury outlook: now and then a setback or an early return (seeded, the same size either way)
					if (p.injury.gamesRemaining > 0) {
						const delta = applyInjuryCourse(p, g.get("season"));
						if (delta > 0) {
							const range = injuryEstimateRange(p.injury);
							logEvent(
								{
									type: "injured",
									text: `${last(p.ratings).pos} <a href="${helpers.leagueUrl(["player", p.pid])}">${p.firstName} ${p.lastName}</a> suffered a setback in ${helpers.pronoun(g.get("gender"), "his")} recovery (${p.injury.type}${range ? `, now out an estimated ${formatInjuryRange(range.lo, range.hi)}` : ""}).`,
									showNotification: false,
									pids: [p.pid],
									tids: [p.tid],
									score: p.injury.score ?? 0,
								},
								conditions,
							);
						}
					}
				}

				// Surgery or rehab: the user's choice runs out (surgery) after a few games, or the game decides for him
				if (
					p.injury.treatmentOpen &&
					p.injury.treatment &&
					((p.injury.gamesMissed ?? 0) >= TREATMENT_CHOICE_GAMES ||
						p.injury.gamesRemaining <= 0 ||
						!userDecidesTreatment(p.tid, local.autoPlayUntil !== undefined))
				) {
					await settleTreatment(p, p.injury.treatment, careerAgingOn());
					changed = true;
				}

				if (
					__SPORT === "baseball" &&
					p.pFatigue !== undefined &&
					p.pFatigue > 0
				) {
					p.pFatigue = helpers.bound(
						p.pFatigue - P_FATIGUE_DAILY_REDUCTION,
						0,
						80,
					);
					changed = true;
				}

				if (dayTick && injuryDepthEnabled && injuryDepthDailyTick(p)) {
					changed = true;
				}

				// Is it already over?
				if (p.injury.type !== "Healthy" && p.injury.gamesRemaining <= 0) {
					const score = p.injury.score;
					const treatment = p.injury.treatment;
					if (injuryDepthEnabled) {
						injuryDepthOnHealed(p);
						applyTreatmentReturnWindow(p, treatment);
					}
					// Games he actually missed, on the injury's record
					finishInjuryRecord(p);
					p.injury = {
						type: "Healthy",
						gamesRemaining: 0,
					};
					changed = true;
					const healedText = `${
						last(p.ratings).pos
					} <a href="${helpers.leagueUrl(["player", p.pid])}">${p.firstName} ${
						p.lastName
					}</a>`;

					if (
						p.tid === g.get("userTid") &&
						!pidsInjuredOneGameOrLess.has(p.pid)
					) {
						healedTexts.push(healedText);
					}

					logEvent(
						{
							type: "healed",
							text: `${healedText} has recovered from ${helpers.pronoun(
								g.get("gender"),
								"his",
							)} injury.`,
							showNotification: false,
							pids: [p.pid],
							tids: [p.tid],
							score,
						},
						conditions,
					);
				}

				// Also check for gamesUntilTradable
				if (p.gamesUntilTradable === undefined) {
					p.gamesUntilTradable = 0; // Initialize for old leagues

					changed = true;
				} else if (dayTick && p.gamesUntilTradable > 0) {
					p.gamesUntilTradable -= 1;
					changed = true;
				}

				if (changed) {
					playersToSave.push(p);
				}
			}
			await idb.cache.players.putAll(playersToSave);

			// Salary cap exceptions: a disabled player exception for each player now out for the season
			await grantDisabledPlayerExceptions(players, conditions);

			if (healedTexts.length > 0) {
				logEvent(
					{
						type: "healedList",
						text: healedTexts.join("<br>"),
						showNotification: true,
						saveToDb: false,
					},
					conditions,
				);
			}

			// Tragic deaths only happen during the regular season!
			if (
				dayTick &&
				g.get("phase") !== PHASE.PLAYOFFS &&
				Math.random() < g.get("tragicDeathRate") &&
				!g.get("repeatSeason") &&
				!g.get("forceHistoricalRosters")
			) {
				await player.killOne(conditions);

				if (g.get("stopOnInjury")) {
					await lock.set("stopGameSim", true);
				}

				updateEvents.push("playerMovement");
			}

			// Do this stuff after injuries, so autoSign knows the injury status of players for the next game
			const phase = g.get("phase");
			if (
				dayTick &&
				(phase === PHASE.REGULAR_SEASON || phase === PHASE.AFTER_TRADE_DEADLINE)
			) {
				await freeAgents.decreaseDemands();
				await freeAgents.autoSign();
				await contractHooks.afterDay();

				// Weekly power rankings snapshot, for movement arrows on the Power Rankings page
				await snapshotPowerRankings();
			}
			if (dayTick && phase === PHASE.PLAYOFFS) {
				// The snapshots go on through the playoffs, which now move the rankings too
				await snapshotPowerRankings();
			}
			if (dayTick && phase === PHASE.REGULAR_SEASON) {
				// AI-to-AI trades and AI offers are background activity: a bug in them must not stop the season
				await trade.runAiTradesSafely();

				// GM hot seat news (at the trade deadline, or here mid-season in a league without one)
				try {
					await hotSeatNewsMidSeason();
				} catch (error) {
					console.error(error);
				}
			}
			if (
				dayTick &&
				(phase === PHASE.REGULAR_SEASON || phase === PHASE.AFTER_TRADE_DEADLINE)
			) {
				// The day's signings (an upgrade over the worst player) and trades can leave an AI team above the maximum roster size.
				// Cut down now, so it is never over the limit between game days either
				await trimAiRosters();
			}

			// Rumors (League extras): read-only, on its own random stream. After the day's trades and signings
			if (dayTick) {
				await rumorsAfterDay();
				// Scouting Director & Regions: weekly looks and the board (no-op when off)
				await staffDepthAfterDay();
			}
		}

		// More stuff for LeagueTopBar - update ovrs based on injuries, and (if user just played a game) update the score of the user's last game and add their next game
		// This is safe to do down here because injuries have been processed (if necessay) and games have been deleted from the schedule
		if (gameToUi) {
			const gamesToUi = [gameToUi];

			// Also show next game
			const upcomingGame = await getOneUpcomingGame();
			if (upcomingGame) {
				gamesToUi.push(upcomingGame);
			}

			await toUI("mergeGames", [gamesToUi]);
		} else {
			// This loads next game and calls mergeGames internally
			await recomputeLocalUITeamOvrs();
		}
		await suspensionsToUI();

		// College mode with the quick sim (hundreds of teams): advanced stats every third day of the regular season, and on its last day
		if (
			!college.isCollege() ||
			!college.throttleAdvStats(results, await season.getSchedule())
		) {
			await advStats();
		}

		const playoffsOver =
			g.get("phase") === PHASE.PLAYOFFS &&
			(await season.newSchedulePlayoffsDay());

		// Playoff extras: score the Bracket Challenge after each round, and the news storylines of a round's new matchups
		if (g.get("phase") === PHASE.PLAYOFFS) {
			await playoffExtrasAfterDay();
		}

		let raw;
		let url;

		// If there was a play by play done for one of these games, get it
		if (gidOneGame !== undefined && playByPlay) {
			for (const result of results) {
				// (other games can have their events too, when play-by-play is stored with box scores)
				if (result.playByPlay !== undefined && result.gid === gidOneGame) {
					raw = {
						gidOneGame,
						playByPlay: result.playByPlay,
					};
					url = helpers.leagueUrl(["live_game"]);
				}
			}

			// This is not ideal... it means no event will be sent to other open tabs. But I don't have a way of saying "send this update to all tabs except X" currently
			const merged = mergeUiEvents(updateEvents);
			pendingUiEvents = undefined;
			lastUiRefresh = performance.now();
			await toUI("realtimeUpdate", [merged, url, raw], conditions);
		} else {
			url = undefined;
			const merged = mergeUiEvents(updateEvents);
			const now = performance.now();
			if (
				numDays - 1 <= 0 ||
				playoffsOver ||
				now - lastUiRefresh >= UI_REFRESH_MS
			) {
				pendingUiEvents = undefined;
				lastUiRefresh = now;
				await toUI("realtimeUpdate", [merged]);
			} else {
				pendingUiEvents = merged;
			}
		}

		if (numDays - 1 <= 0 || playoffsOver) {
			await cbNoGames(playoffsOver);
		} else {
			if (dayOver) {
				await flushBetweenDays();
			}
			await play(numDays - 1, conditions, false);
		}
	};

	// Basketball: whether a game's events are saved with its box score (writeGameStats.ts makes the same call), so whether the
	// sim logs them at all for a game nobody watches, and whether loadTeams adds what only the play-by-play text reads
	const pbpStored = (game: { homeTid: number; awayTid: number }) =>
		__SPORT === "basketball" &&
		shouldStorePbp(
			getPbpStoreScope({
				pbpStore: g.get("pbpStore"),
				storePlayByPlay: g.get("storePlayByPlay"),
			}),
			[game.homeTid, game.awayTid],
			g.get("userTids"),
		);

	const getResult = ({
		gid,
		day,
		teams,
		doPlayByPlay = false,
		storePbp,
		homeCourtFactor = 1,
		neutralSite = false,
	}: {
		gid: number;
		day: number | undefined;
		teams: [any, any];
		doPlayByPlay?: boolean;
		storePbp?: boolean;
		homeCourtFactor?: number;
		neutralSite?: boolean;
	}) => {
		let dh;
		if (__SPORT === "baseball") {
			const dhSetting = g.get("dh");
			const cidHome = teams[0].cid;
			dh =
				dhSetting === "all" ||
				(Array.isArray(dhSetting) && dhSetting.includes(cidHome));
		}

		// In FBGM, need to do depth chart generation here (after deepCopy in forceWin case) to maintain referential integrity of players (same object in depth and team).
		for (const t of teams) {
			if (t.depth !== undefined) {
				t.depth = team.getDepthPlayers(t.depth, t.player, dh);
			}
		}

		let baseInjuryRate;
		const allStarGame = teams[0].id === -1 && teams[1].id === -2;
		if (allStarGame) {
			// Fewer injuries in All-Star Game, and no injuries in playoffs All-Star Game
			if (g.get("phase") === PHASE.PLAYOFFS) {
				baseInjuryRate = 0;
			} else {
				baseInjuryRate = g.get("injuryRate") / 4;
			}
		} else {
			baseInjuryRate = g.get("injuryRate");
		}

		return new GameSim({
			gid,
			day,
			teams,
			doPlayByPlay,
			storePbp,
			homeCourtFactor,
			neutralSite: neutralSite || allStarGame,
			allStarGame,
			baseInjuryRate,

			// @ts-expect-error
			dh,

			// All-Star tournament final: to a target score (basketball, set by loadTeams)
			...(allStarGame && teams[0].targetScore !== undefined
				? { targetScore: teams[0].targetScore }
				: {}),
		}).run();
	};

	// Simulates a day of games (whatever is in schedule) and passes the results to cbSaveResults
	const cbSimGames = async (
		schedule: ScheduleGame[],
		teams: Record<number, unknown>,
		dayOver: boolean,
		// College mode: games already played by the quick sim (college/quickSim.ts)
		quickResults: GameResults[] = [],
	) => {
		const results = [...quickResults];

		const marqueeOn = nativeFeatureEnabled("marqueeGames", (key) =>
			g.get(key as any),
		);
		const playoffSeriesState = await getPlayoffSeriesStateFn();
		for (const game of schedule) {
			const doPlayByPlay = gidOneGame === game.gid && playByPlay;
			const storePbp = pbpStored(game);

			const teamsInput = [teams[game.homeTid], teams[game.awayTid]] as any;

			// Marquee Games: a louder home crowd for holiday, national TV and rivalry games (Load, Fatigue & Venue's crowd)
			let crowdBoost = marqueeOn ? marqueeCrowdBoost(game) : 0;

			// Playoff series state (basketball): elimination games and Game 7s tighten rotations and get the home crowd going, up 3-0
			// rests the stars a little
			const state = playoffSeriesState
				? playoffSeriesState(game.homeTid, game.awayTid)
				: undefined;
			for (const [i, t] of teamsInput.entries()) {
				if (t) {
					t.seriesUrgency = state?.urgency[i];
				}
			}
			if (state) {
				crowdBoost += state.crowdBoost;
			}
			if (crowdBoost > 0 && teamsInput[0]) {
				teamsInput[0].crowdBoost = crowdBoost;
			}

			const forceTie = game.forceWin === "tie";
			const invalidForceTie =
				forceTie &&
				!allowForceTie({
					homeTid: game.homeTid,
					awayTid: game.awayTid,
					ties: season.hasTies("current"),
					phase: g.get("phase"),
					elam: g.get("elam"),
					elamASG: g.get("elamASG"),
				});

			if (g.get("godMode") && game.forceWin !== undefined && !invalidForceTie) {
				const NUM_TRIES = 2000;
				const START_CHANGING_HOME_COURT_ADVANTAGE = NUM_TRIES / 4;

				const forceWinHome = game.forceWin === game.homeTid;
				let homeCourtFactor = 1;

				let found = false;
				let homeWonLastGame = false;
				let homeWonCounter = 0;
				for (let i = 0; i < NUM_TRIES; i++) {
					if (i >= START_CHANGING_HOME_COURT_ADVANTAGE) {
						if (!forceTie) {
							// Scale from 1x to 3x linearly, after staying at 1x for some time
							homeCourtFactor =
								1 +
								(2 * (i - START_CHANGING_HOME_COURT_ADVANTAGE)) /
									(NUM_TRIES - START_CHANGING_HOME_COURT_ADVANTAGE);

							if (!forceWinHome) {
								homeCourtFactor = 1 / homeCourtFactor;
							}
						} else {
							// Keep track of homeWonCounter only after START_CHANGING_HOME_COURT_ADVANTAGE
							if (homeWonLastGame) {
								homeWonCounter += 1;
							} else {
								homeWonCounter -= 1;
							}

							// Scale from 1 to 3, where 3 happens when homeWonCounter is 1000
							homeCourtFactor =
								1 + Math.min(2, (Math.abs(homeWonCounter) * 2) / 1000);

							if (homeWonCounter > 0) {
								homeCourtFactor = 1 / homeCourtFactor;
							}
						}
					}

					const result = getResult({
						gid: game.gid,
						day: game.day,
						teams: helpers.deepCopy(teamsInput), // So stats start at 0 each time
						doPlayByPlay,
						storePbp,
						homeCourtFactor,
					});

					const winner = getWinner([result.team[0].stat, result.team[1].stat]);
					let wonTid: number | undefined;
					if (winner === 0) {
						wonTid = result.team[0].id;
						homeWonLastGame = true;
					} else if (winner === 1) {
						wonTid = result.team[1].id;
						homeWonLastGame = false;
					}

					if (
						(forceTie && wonTid === undefined) ||
						(!forceTie && wonTid === game.forceWin)
					) {
						found = true;
						(result as any).forceWin = i + 1;
						results.push(result);
						break;
					}
				}

				if (!found) {
					const teamInfoCache = g.get("teamInfoCache");

					let suffix: string;
					if (game.forceWin === "tie") {
						const t = teamInfoCache[game.homeTid]!;
						const t2 = teamInfoCache[game.awayTid]!;

						suffix = `the ${t.region} ${t.name} tied the ${t2.region} ${
							t2.name
						}`;
					} else {
						const otherTid = forceWinHome ? game.awayTid : game.homeTid;
						const t = teamInfoCache[game.forceWin]!;
						const t2 = teamInfoCache[otherTid]!;

						suffix = `the ${t.region} ${t.name} beat the ${t2.region} ${
							t2.name
						}`;
					}

					logEvent(
						{
							type: "error",
							text: `Could not find a simulation in ${helpers.numberWithCommas(
								NUM_TRIES,
							)} tries where ${suffix}.`,
							showNotification: true,
							persistent: true,
							saveToDb: false,
						},
						conditions,
					);
					await lock.set("stopGameSim", true);
				}
			} else {
				// Only do neutralSite when not forcing a win, since forcing a win uses homeCourtFactor and I don't want to worry about how that interacts with neutralSite
				const neutralSite =
					(g.get("phase") === PHASE.PLAYOFFS &&
						(g.get("neutralSite") === "playoffs" ||
							(g.get("neutralSite") === "finals" && game.finals))) ||
					// College mode: conference tournaments are played on a neutral court
					(g.get("phase") === PHASE.AFTER_TRADE_DEADLINE &&
						college.isCollege());

				const result = getResult({
					gid: game.gid,
					day: game.day,
					teams: teamsInput,
					doPlayByPlay,
					storePbp,
					neutralSite,
				});
				results.push(result);
			}
		}

		// Marquee Games: the schedule's tags go with the box score
		const scheduleByGid = new Map(schedule.map((game) => [game.gid, game]));
		for (const result of results) {
			const game = scheduleByGid.get(result.gid);
			if (game?.marquee !== undefined) {
				result.marquee = game.marquee;
			}
			if (game?.rivalry) {
				result.rivalry = true;
			}
		}

		await cbSaveResults(results, dayOver);
	};

	// Simulates a day of games. If there are no games left, it calls cbNoGames.
	// Promise is resolved after games are run
	const cbPlayGames = async () => {
		await updateStatus(`Playing (${helpers.daysLeft(false, numDays)})`);

		let schedule = await season.getSchedule(true);

		// If live game sim, only do that one game, not the whole day
		let dayOver = true;
		if (gidOneGame !== undefined) {
			const lengthBefore = schedule.length;
			schedule = schedule.filter((game) => game.gid === gidOneGame);
			const lengthAfter = schedule.length;

			if (lengthBefore - lengthAfter > 0) {
				dayOver = false;
			}
		}

		if (schedule[0]?.homeTid === -3 && schedule[0].awayTid === -3) {
			await idb.cache.schedule.delete(schedule[0].gid);
			await phase.newPhase(PHASE.AFTER_TRADE_DEADLINE, conditions);
			await toUI("deleteGames", [[schedule[0].gid]]);
			await play(numDays - 1, conditions, false);
		} else if (
			schedule[0]?.homeTid === -1 &&
			schedule[0].awayTid === -2 &&
			(await allStar.getOrCreate(g.get("season"))) !== undefined &&
			!(await allStar.prepareGame(conditions))
		) {
			// All-Star Game, but not enough healthy All-Stars for two full lineups even after replacements (a tiny league): the
			// contests still happen, the game comes off the schedule, with a news note
			await allStar.skipGame(conditions);
			await idb.cache.schedule.delete(schedule[0].gid);
			await toUI("deleteGames", [[schedule[0].gid]]);
			await play(numDays - 1, conditions, false);
		} else {
			// This should also call cbNoGames after the playoffs end, because g.get("phase") will have been incremented by season.newSchedulePlayoffsDay after the previous day's games
			if (schedule.length === 0 && g.get("phase") !== PHASE.PLAYOFFS) {
				return cbNoGames();
			}

			const tids = new Set<number>();

			// Will loop through schedule and simulate all games
			if (schedule.length === 0 && g.get("phase") === PHASE.PLAYOFFS) {
				// Sometimes the playoff schedule isn't made the day before, so make it now
				// This works because there should always be games in the playoffs phase. The next phase will start before reaching this point when the playoffs are over.
				await season.newSchedulePlayoffsDay();
				schedule = await season.getSchedule(true);
			}

			injuryDepthSetSimDay(schedule[0]?.day);

			// College mode: games without the user's team can be played by the quick sim (college/quickSim.ts)
			let quickResults: GameResults[] = [];
			if (college.isCollege()) {
				const quickGames = schedule.filter((game) => college.useQuickSim(game));
				if (quickGames.length > 0) {
					quickResults = await college.playQuickGames(quickGames);
					const quickGids = new Set(quickGames.map((game) => game.gid));
					schedule = schedule.filter((game) => !quickGids.has(game.gid));
				}
			}

			for (const matchup of schedule) {
				tids.add(matchup.homeTid);
				tids.add(matchup.awayTid);
			}

			// Teams whose game's play-by-play is stored or watched live: only their players get what only the text reads
			const pbpTids = new Set<number>();
			for (const matchup of schedule) {
				if (pbpStored(matchup) || (playByPlay && gidOneGame === matchup.gid)) {
					pbpTids.add(matchup.homeTid);
					pbpTids.add(matchup.awayTid);
				}
			}

			const teams = await loadTeams(Array.from(tids), conditions, pbpTids); // Play games

			// How heated each matchup's rivalry is, for the wording of the play-by-play only (the sim never reads it)
			if (__SPORT === "basketball") {
				const levels = await getPbpRivalryLevels();
				for (const matchup of schedule) {
					const home = teams[matchup.homeTid] as any;
					if (home) {
						home.pbpRivalry = pbpRivalryLevel(
							levels,
							matchup.homeTid,
							matchup.awayTid,
						);
					}
				}
				// Records, streaks and former teams, for the tip-off of the play-by-play only
				await setPbpGameContext(schedule, teams);
				// Coaching systems (the coachSystems setting): each team's coach's tendencies for the sim
				await staff.applyCoachSystems(schedule, teams);
				// Coach Decisions: each head coach's calls for the game (starters, rotation, minutes, matchups, rest nights)
				await applyCoachDecisions(schedule, teams);
				// Coaching audit A3: rebuilding AI teams play their young players more
				await applyRebuildYouth(teams);
				// Offensive Emphasis: each team's play-type dials for the sim
				await applyOffEmphasis(schedule, teams);
			}

			await cbSimGames(schedule, teams, dayOver, quickResults);
		}
	};

	// This simulates a day, including game simulation and any other bookkeeping that needs to be done
	const cbRunDay = async () => {
		const userTeamSizeError = await team.checkRosterSizes("user");

		if (!userTeamSizeError) {
			await updatePlayMenu();

			if (numDays > 0) {
				// If we didn't just stop games, let's play
				// Or, if we are starting games (and already passed the lock), continue even if stopGameSim was just seen
				const stopGameSim = lock.get("stopGameSim");

				if (start || !stopGameSim) {
					// If start is set, then reset stopGames
					if (stopGameSim) {
						await lock.set("stopGameSim", false);
					}

					if (g.get("phase") !== PHASE.PLAYOFFS) {
						await team.checkRosterSizes("other");
					}

					await cbPlayGames();
				} else {
					// Update UI if stopped
					await cbNoGames();
				}
			} else {
				// Not sure why we get here sometimes, but we do
				const playoffsOver =
					g.get("phase") === PHASE.PLAYOFFS &&
					(await season.newSchedulePlayoffsDay());
				await cbNoGames(playoffsOver);
			}
		} else {
			await sendPendingUiUpdate();
			await lock.set("gameSim", false); // Counteract auto-start in lock.canStartGames
			await updatePlayMenu();
			await updateStatus();
			logEvent(
				{
					type: "error",
					text: userTeamSizeError,
					saveToDb: false,
				},
				conditions,
			);
		}
	};

	// If this is a request to start a new simulation... are we allowed to do
	// that? If so, set the lock and update the play menu
	if (start) {
		const canStartGames = lock.canStartGames();

		if (canStartGames) {
			try {
				await cbRunDay();
			} catch (error) {
				// Otherwise the game looks stuck: still "Playing...", and the play menu only offers Stop
				await sendPendingUiUpdate();
				await lock.set("gameSim", false);
				await updateStatus();
				await updatePlayMenu();
				throw error;
			}
		}
	} else {
		await cbRunDay();
	}
};

export default play;
