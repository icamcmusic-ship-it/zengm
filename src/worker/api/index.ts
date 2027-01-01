import { validateGameSimSettings } from "../../common/gameSimSettingsValidation.ts";
import { csvFormat, csvFormatRows } from "d3-dsv";
import type {
	CoachRole,
	Contract,
	ContractTerms,
	FlatContractInfo,
	InjuryTreatment,
	PlayerStatAttr,
} from "../../common/types.ts";
import {
	GAME_ACRONYM,
	PHASE,
	PHASE_TEXT,
	PLAYER,
	PLAYER_STATS_TABLES,
	RATINGS,
	DEFAULT_JERSEY,
	POSITIONS,
	LEAGUE_DATABASE_VERSION,
	REAL_PLAYERS_INFO,
	getPlayerStatsTableStats,
	DEFAULT_REAL_DRAFT_RATINGS,
	PHASES_WHERE_TEAMS_CAN_BE_DISABLED,
} from "../../common/constants.ts";
import { isGoldActive } from "../../common/isGoldActive.ts";
import { isTrajectorySeed } from "../../common/playerTraits/development.ts";
import actions from "./actions.ts";
import { getStretchHardCapSeason } from "../core/player/release.ts";
import hype from "./hype.ts";
import recordsBook from "./recordsBook.ts";
import archetypes from "./archetypes.ts";
import scoutingReports from "./scouting.ts";
import {
	archetypeLabelAt,
	evidenceFor,
	getLeagueNorms,
	storeArchetype,
	warmProspectArchetypes,
} from "../core/player/archetype.ts";
import * as awardSettings from "./awardSettings.ts";
import leagueFileUpload, {
	decompressStreamIfNecessary,
	emitProgressStream,
	parseJSON,
} from "./leagueFileUpload.ts";
import {
	allStar,
	contractNegotiation,
	draft,
	league,
	phase,
	player,
	team,
	trade,
	expansionDraft,
	realRosters,
	freeAgents,
	season,
} from "../core/index.ts";
import * as staff from "../core/staff/index.ts";
import { clearRetirementOnComeback } from "../core/phase/unretire.ts";
import * as ownerOffice from "../core/ownerOffice/index.ts";
import { overrideMandate } from "../core/ownerOffice/owner.ts";
import * as commercial from "../core/commercial/index.ts";
import { submitBracketPicks as submitBracketPicksCore } from "../core/playoffExtras/index.ts";
import {
	ensureGms,
	setGmSuccessor as setGmSuccessorCore,
} from "../core/gm/index.ts";
import { idb } from "../db/index.ts";
import { deleteOldRivalryLog } from "../util/rivalryStories.ts";
import { storageSizes } from "../util/dbSize.ts";
import { clearAll as clearPageCache } from "../util/pagePersist.ts";
import { clearAll as clearWrappedCache } from "../util/wrappedPersist.ts";
import { buildGameExport } from "../util/gameExport/index.ts";
import { getActiveSeasonSelector } from "../db/merged/players.ts";
import {
	achievement,
	g,
	helpers,
	local,
	lock,
	updatePlayMenu,
	updateStatus,
	toUI,
	updatePhase,
	logEvent,
} from "../util/index.ts";
import * as views from "../views/index.ts";
import {
	type Conditions,
	type Env,
	type GameAttributesLeague,
	type Local,
	type LockName,
	type Player,
	type PlayerWithoutKey,
	type UpdateEvent,
	type UpdateEvents,
	type TradePickCondition,
	type TradeTeams,
	type PickConditionSpec,
	type MinimalPlayerRatings,
	type Relative,
	type Options,
	type ExpansionDraftSetupTeam,
	type GetLeagueOptions,
	type TeamSeasonWithoutKey,
	type ScheduledEventGameAttributes,
	type ScheduledEventTeamInfo,
	type ScheduleGameWithoutKey,
	type Conf,
	type Div,
	type DunkAttempt,
	type AllStarPlayer,
	type League,
	type View,
	type NonEmptyArray,
	realPlayerPhotosSchema,
	realTeamInfoSchema,
	type Awards,
	type Team,
} from "../../common/types.ts";
import {
	fanReaction,
	type FranchiseChangeKind,
} from "../../common/franchiseStory.ts";
import { getScore } from "../core/player/checkJerseyNumberRetirement.ts";
import type { NewLeagueTeam } from "../../ui/views/NewLeague/types.ts";
import { PointsFormulaEvaluator } from "../core/team/evaluatePointsFormula.ts";
import type { Settings } from "../views/settings.ts";
import {
	getActualAttendance,
	getAutoTicketPriceByTid,
	getBaseAttendance,
} from "../core/game/attendance.ts";
import goatFormula from "../util/goatFormula.ts";
import getRandomTeams from "./getRandomTeams.ts";
import previewGameSim from "../core/game/previewGameSim.ts";
import { withState } from "../core/player/name.ts";
import { initDefaults, loadNames } from "../util/loadNames.ts";
import type { PlayerRatings } from "../../common/types.basketball.ts";
import type { IDBPIndex, IDBPObjectStore } from "@dumbmatter/idb";
import {
	upgradeGamesVersion65,
	type LeagueDB,
	type LeagueDBStoreNames,
} from "../db/connectLeague.ts";
import playMenu from "./playMenu.ts";
import toolsMenu from "./toolsMenu.ts";
import eightyTwoZeroDraft from "./eightyTwoZeroDraft.ts";
import {
	addScheduledEventsUndo,
	deleteScheduledEvent,
	getPlayersForScheduledEvents,
	normalizeScheduledEventsAfterChange,
	upsertScheduledEvent,
} from "./scheduledEvents.ts";
import addFirstNameShort from "../util/addFirstNameShort.ts";
import statsBaseball from "../core/team/stats.baseball.ts";
import { extraRatings } from "../views/playerRatings.ts";
import { getDraftScoutingSeasons } from "../views/draftScouting.ts";
import {
	groupByUnique,
	last,
	maxBy,
	omit,
	orderBy,
	assertDefined,
} from "../../common/utils.ts";
import {
	finalizePlayersRelativesList,
	formatPlayerRelativesList,
} from "../views/customizePlayer.ts";
import { TOO_MANY_TEAMS_TOO_SLOW } from "../core/season/getInitialNumGamesConfDivSettings.ts";
import { advancedPlayerSearch } from "./advancedPlayerSearch.ts";
import * as exhibitionGame from "./exhibitionGame.ts";
import { getSummary } from "../views/trade.ts";
import { statTypes } from "../views/playerGraphs.ts";
import {
	getStats as teamGetStats,
	statTypes as teamStatTypes,
} from "../views/teamGraphs.ts";
import {
	DEFAULT_LEVEL,
	boundBudgetLevel,
	boundTicketPrice,
} from "../../common/budgetLevels.ts";
import {
	frontOfficeEnabled,
	getNewDeptLevel,
} from "../core/frontOffice/index.ts";
import isUntradable from "../core/trade/isUntradable.ts";
import getWinner from "../../common/getWinner.ts";
import formatScoreWithShootout from "../../common/formatScoreWithShootout.ts";
import { getStats } from "../../common/advancedPlayerSearch.ts";
import type { LookingFor } from "../core/trade/makeItWork.ts";
import { signAndTrade } from "../core/trade/signAndTrade.ts";
import {
	acceptAiOffer,
	dismissAiOffer,
	makeAiOfferWork,
	requestAiOffers,
} from "../core/trade/aiOffers.ts";
import {
	evaluateMulti,
	makeItWorkMulti,
	proposeMulti,
	type MultiTeamTrade,
} from "../core/trade/multiTeam.ts";
import type { LookingForState } from "../../ui/views/TradingBlock/useLookingForState.ts";
import { getPlayer } from "../views/player.ts";
import { foldRetiredAdvCareers } from "../core/player/advStatsStorage.ts";
import { getPlayersForExport } from "../util/playerExport.ts";
import { getDraftSlotHof } from "../util/draftSlotHof.ts";
import {
	getPlayerProfileExport,
	getPlayerProfileExportSections,
} from "../util/playerProfileExport.ts";
import {
	getSeasonPackGames,
	getSeasonPackInfo,
} from "../util/seasonExport/index.ts";
import {
	getTeamSeasonExport,
	getTeamSeasonExportSections,
} from "../util/teamExport/index.ts";
import type { NoteInfo } from "../../ui/views/Player/Note.tsx";
import { beforeLeague, beforeNonLeague } from "../util/beforeView.ts";
import loadData from "../core/realRosters/loadData.basketball.ts";
import loadStatsBasketball from "../core/realRosters/loadStats.basketball.ts";
import formatPlayerFactory from "../core/realRosters/formatPlayerFactory.ts";
import { applyRealPlayerPhotos } from "../core/league/processPlayerNewLeague.ts";
import * as scouting from "../core/draft/scouting.ts";
import * as draftDay from "../core/draft/draftDay.ts";
import * as draftNightTrades from "../core/draft/draftNightTrades.ts";
import {
	getMockDraft,
	getProProjections as getProProjectionsCore,
} from "../core/draft/mockDraftData.ts";
import { featureOn } from "../util/nativeFeatures.ts";
import { actualPhase } from "../util/actualPhase.ts";
import { getCol } from "../../common/getCol.ts";
import { getCols } from "../../common/getCols.ts";
import {
	conditionSpecText,
	validatePickConditionSpec,
} from "../../common/draftPickConditions.ts";
import { getNumPicksPerRound } from "../core/trade/getPickValues.ts";
import { formatScheduleForEditor } from "../views/scheduleEditor.ts";
import { repairEditedScheduleThreeInFour } from "../core/season/repairEditedSchedule.ts";
import { fixEditedScheduleTags } from "../core/season/editedScheduleTags.ts";
import type { KeyboardShortcutsLocal } from "../../ui/util/keyboardShortcuts.ts";
import getNumPlayoffTeamsForSeason, {
	getNumPlayoffTeamsRaw,
} from "../core/season/getNumPlayoffTeams.ts";
import type { NewLeagueSettings } from "../views/newLeague.ts";
import { getNumPlayersTradedAwayNormalizedAll } from "../core/player/getNumPlayersTradedAwayNormalized.ts";
import { getAdjustedTicketPrice } from "../../common/getAdjustedTicketPrice.ts";
import { bySport } from "../../common/sportFunctions.ts";
import { generateContractOptions } from "../core/contractNegotiation/generateContractOptions.ts";
import { convertLegacyContracts } from "../core/contract/convertLegacyContracts.ts";
import {
	addContract,
	createContract,
	getContractSummaryOrThrow,
	isReleasedContractOwed,
	updateOwedByTids,
	type ContractInput,
	fillContractDefaults,
} from "../core/contract/index.ts";
import { getContractExp, getCurrentContract } from "../../common/contracts.ts";
import { getContractStartSeason } from "../util/getContractStartSeason.ts";
import * as contractPanel from "../core/contract/playerPanel.ts";
import * as contractOptionsCore from "../core/contract/options.ts";
import {
	getCapExceptionsSummary,
	getStretchedAmounts,
	stretchProvisionEnabled,
} from "../core/contract/capExceptions.ts";
import getRealTeamPlayerData from "../core/league/create/getRealTeamPlayerData.ts";
import * as z from "zod";
import { defaultTragicDeaths } from "../util/defaultTragicDeaths.ts";
import { defaultInjuries } from "../util/defaultInjuries.ts";
import { checkNaNs } from "../util/checkNaNs.ts";
import { checkChanges } from "../util/checkChanges.ts";
import { checkAccount } from "../util/checkAccount.ts";
import { generateFace } from "../util/face.ts";
import { choice } from "../../common/random.ts";
import { getNewLeagueLid } from "../util/getNewLeagueLid.ts";
import { env } from "../util/env.ts";
import { recomputeLocalUITeamOvrs } from "../util/recomputeLocalUITeamOvrs.ts";
import { initUILocalGames } from "../util/initUILocalGames.ts";
import { ValueChangeCalculator } from "../core/team/ValueChangeCalculator.ts";
import type { GenOrderResult } from "../core/draft/genOrder.ts";
import undoLog from "./undoLog.ts";
import { getStorylineWhy } from "../util/storylinesData.ts";
import { getRecentLeagueAchievements } from "../util/leagueAchievements.ts";
import * as regenerateRatings from "./regenerateRatings.ts";
import {
	getAwardsByPlayer,
	updatePlayerAwards,
} from "../core/awards/awardsByPlayer.ts";
import { registerGlobal } from "../../common/registerGlobal.ts";
import { getTeamInfoCache } from "../core/team/getTeamInfoCache.ts";
import {
	getPreDraftAwards,
	getPreDraftSchool,
	isPreDraftStatsRow,
} from "../../common/preDraft.ts";
import {
	getWhatIfChances,
	lotteryWhatIfProbs,
	type WhatIfDraftType,
} from "../core/draft/lotteryWhatIf.ts";
import type { DraftType as DraftTypeWhatIf } from "../../common/types.ts";
import { getMetaAttribute, putMetaAttribute } from "../db/metaAttributes.ts";
import updateExpandedRatingsForLeague from "../core/player/updateExpandedRatingsForLeague.ts";
import updateSubRatingsForLeague from "../core/player/updateSubRatingsForLeague.ts";
import { ensureSubs } from "../core/player/subRatings.ts";
import {
	finishInjuryRecord,
	settleTreatment,
} from "../core/player/injuryRecovery.ts";
import { careerAgingOn } from "../core/player/careerAging.ts";
import {
	ensureTieredBadges,
	refreshTieredBadgesFor,
} from "../core/player/tieredBadges.ts";
import {
	ensureExpandedRatings,
	expandedRatingsOn,
	ratingsKeysForView,
	syncExpandedToCompat,
} from "../core/player/expandedRatings.ts";
import {
	collegeAdvanceRecruitingWeek,
	collegeAutoTargets,
	collegeRecruitAction,
	collegeRespondToOffer,
	collegeSetAutoRecruit,
	collegeSetRedshirt,
	collegeSetTarget,
} from "../core/college/api.ts";
import { getRumorState } from "../core/rumors/index.ts";
import handleUploadedDraftClass from "../core/draft/handleUploadedDraftClass.ts";
import {
	getLinkableCollegeLeagues,
	importLinkedCollegeClass,
	setLinkedCollege,
} from "../core/draft/linkedCollege.ts";
import {
	getEditedScheduleSpread,
	getScheduleDayScale,
} from "../core/season/scheduleDayScale.ts";
import {
	getEditedScheduleRules,
	validateEditedSchedule,
} from "../../common/validateEditedSchedule.ts";
import { isCollege } from "../core/college/isCollege.ts";
import { agePlayerFace, faceAgingOnCustomize } from "../util/faceAging.ts";
import * as staffDepthActions from "../core/staffDepth/actions.ts";
import { getSidebarCounts } from "../util/sidebarCounts.ts";
import * as offEmphasis from "../core/offEmphasis/index.ts";
import {
	DEF_SCHEMES,
	SHOT_PROFILES,
	type DefScheme,
	type ShotProfile,
} from "../../common/shotProfiles.ts";
import type {
	FocusKey,
	ScoutRegion,
	SuggestionAction,
} from "../../common/staffDepth/types.ts";
import * as draftStash from "../core/draftStash/index.ts";
import { coachDecisionsOn } from "../core/staff/rolePromise.ts";
import { getNeedsFinder } from "../core/player/archetypeNeeds.ts";
import type {
	CoachDelegation,
	LineupPreset,
} from "../../common/coachDecisions.ts";
import * as faRfa from "../core/freeAgents/rfa.ts";
import * as faTwoWay from "../core/freeAgents/twoWay.ts";
import { getNegotiationFaInfo } from "../core/freeAgents/faInfo.ts";

const acceptContractNegotiation = async ({
	pid,
	amount,
	exp,
	terms,
}: {
	pid: number;
	amount: number;
	exp: number;
	terms?: ContractTerms;
}) => {
	const negotiation = await contractNegotiation.get(pid);
	if (typeof negotiation === "string") {
		return negotiation;
	}

	const response = await contractNegotiation.accept({
		negotiation,
		amount,
		exp,
		dryRun: false,
		terms,
	});

	// string response is an error message
	if (typeof response === "string") {
		return response;
	}

	// Only do this if there was no error, and don't await because it makes the UI slow
	void contractNegotiation.afterAccept(negotiation.tid);

	return local.undoLog.add(response, [
		"advanceDay",
		"leagueChange",
		"newPhase",
	]);
};

const addTeam = async () => {
	const did = g.get("divs")[0].did;

	const t = await team.addNewTeamToExistingLeague({
		did,
		region: "Region",
		name: "Name",
		abbrev: "ZZZ",
		pop: 1,
		imgURL: undefined,
	});

	await idb.cache.flush();

	// Team format used in ManageTemas
	return {
		tid: t.tid,
		abbrev: t.abbrev,
		region: t.region,
		name: t.name,
		imgURL: t.imgURL,
		imgURLSmall: t.imgURLSmall ?? "",
		did: t.did,
		disabled: t.disabled,
		jersey: t.jersey ?? DEFAULT_JERSEY,
		pop: t.pop, // See comment in types.ts about upgrade
		stadiumCapacity: t.stadiumCapacity, // See comment in types.ts about upgrade
		colors: t.colors,
	};
};

const allStarDraftAll = async () => {
	const pids = await allStar.draftAll();
	return pids;
};

const allStarDraftOne = async () => {
	const { finalized, pid } = await allStar.draftOne();
	return {
		finalized,
		pid,
	};
};

const allStarDraftUser = async (pid: number) => {
	const finalized = await allStar.draftUser(pid);
	return finalized;
};

const allStarDraftReset = async () => {
	const allStars = await idb.cache.allStars.get(g.get("season"));
	if (allStars) {
		allStars.finalized = false;

		// Ideally it would put them back in the same order it started, but that's hard, so just assume draft was old order
		const oldRemaining = allStars.remaining;
		allStars.remaining = [];

		// Interleave teams
		const maxIndex = Math.max(
			allStars.teams[0].length,
			allStars.teams[1].length,
		);
		for (let i = 1; i < maxIndex; i++) {
			for (const t of [0, 1] as const) {
				const p = allStars.teams[t][i];
				if (p) {
					allStars.remaining.push(p);
				}
			}
		}

		allStars.remaining.push(...oldRemaining);

		allStars.teams = [[allStars.teams[0][0]!], [allStars.teams[1][0]!]];
		if (allStars.draftOrder) {
			// The captains stay
			allStars.draftOrder = allStars.draftOrder.slice(0, 2);
		}

		await idb.cache.allStars.put(allStars);

		await toUI("realtimeUpdate", [["playerMovement"]]);
	}
};

const allStarDraftSetPlayers = async (
	players: {
		teams: [AllStarPlayer[], AllStarPlayer[]];
		remaining: AllStarPlayer[];
	},
	conditions: Conditions,
) => {
	const allStars = await idb.cache.allStars.get(g.get("season"));
	if (allStars) {
		const prevPids = [
			...allStars.teams[0],
			...allStars.teams[1],
			...allStars.remaining,
		].map((p) => p.pid);

		const newPlayers = [
			...players.teams[0],
			...players.teams[1],
			...players.remaining,
		];

		const newPids = newPlayers.map((p) => p.pid);

		const pidsToDelete = prevPids.filter((pid) => !newPids.includes(pid));

		// Delete old awards
		const awardsToDelete = pidsToDelete.map((pid) => ({
			pid,
			award: { type: "All-Star" },
		}));

		// Add new awards
		const awardsToSave = newPlayers
			.filter((p) => !prevPids.includes(p.pid))
			.map((p) => ({
				pid: p.pid,
				tid: p.tid,
				name: p.name,
				award: { type: "All-Star" },
			}));
		await updatePlayerAwards({
			awardsToDelete,
			awardsToSave,
			logEventInfo: {
				conditions,
			},
			season: g.get("season"),
		});

		// Save new All-Stars
		allStars.teams = players.teams;
		allStars.remaining = players.remaining;
		if (allStars.type === "draft") {
			for (const i of [0, 1] as const) {
				const p = await idb.cache.players.get(allStars.teams[i][0]!.pid);
				if (p) {
					allStars.teamNames[i] = `Team ${p.firstName}`;
				}
			}
		}
		await idb.cache.allStars.put(allStars);

		await toUI("realtimeUpdate", [["playerMovement"]]);
	}
};

const allStarGameNow = async () => {
	const currentPhase = g.get("phase");
	if (
		currentPhase !== PHASE.REGULAR_SEASON &&
		currentPhase !== PHASE.AFTER_TRADE_DEADLINE
	) {
		return;
	}

	let schedule = (await season.getSchedule()).map((game) => {
		const newGame: ScheduleGameWithoutKey = {
			...game,
		};
		// Delete gid, so ASG added to beginning will be in order
		delete newGame.gid;
		return newGame;
	});

	// Does ASG exist in schedule? If so, delete it.
	schedule = schedule.filter(
		(game) => game.awayTid !== -2 || game.homeTid !== -1,
	);

	// Add 1 to each day, so we can fit in ASG
	for (const game of schedule) {
		game.day += 1;
	}

	// Add new ASG to front of schedule, and adjust days
	schedule.unshift({
		awayTid: -2,
		homeTid: -1,
		day: schedule[0] ? schedule[0].day - 1 : 0,
	});

	await idb.cache.schedule.clear();
	await idb.cache.schedule.addAll(schedule);

	await initUILocalGames();
	await updatePlayMenu();
	await toUI("realtimeUpdate", [["gameSim"]]);
};

const autoSortRoster = async ({
	pos,
	tids,
}: {
	pos?: string;
	tids?: number[];
} = {}) => {
	const tids2 = tids ?? [g.get("userTid")];

	for (const tid of tids2) {
		await team.rosterAutoSort(
			tid,
			false,
			typeof pos === "string" ? pos : undefined,
		);
	}
	await toUI("realtimeUpdate", [["playerMovement"]]);
};

const beforeView = async (
	{
		inLeague,
		lidCurrent,
		lidUrl,
	}: {
		inLeague: boolean;
		lidCurrent: number | undefined;
		lidUrl: number | undefined;
	},
	conditions: Conditions,
) => {
	if (inLeague) {
		// idb.league check is for Safari weirdness - seems we need to reinitialize state sometimes because it is lost? idk
		if (
			lidUrl !== undefined &&
			(lidUrl !== lidCurrent || idb.league === undefined)
		) {
			await beforeLeague(lidUrl, conditions);
		}
	} else {
		// TEMP DISABLE WITH ESLINT 9 UPGRADE eslint-disable-next-line no-lonely-if
		if (lidCurrent !== undefined) {
			await beforeNonLeague(conditions);
		}
	}
};

const cancelContractNegotiation = async (pid: number) => {
	await contractNegotiation.cancel(pid);

	const tid = g.get("userTid");

	await toUI("realtimeUpdate", [["playerMovement"]]);

	return local.undoLog.add(async () => {
		await idb.cache.negotiations.add({
			pid,
			tid,
			resigning: true,
		});

		void toUI("realtimeUpdate", [["playerMovement"]]);

		return true;
	}, ["advanceDay", "leagueChange", "newPhase"]);
};

const checkAccount2 = (param: unknown, conditions: Conditions) =>
	checkAccount(conditions);

const checkParticipationAchievement = async (
	force: boolean,
	conditions: Conditions,
) => {
	if (force) {
		await achievement.add(["participation"], conditions, "normal");
	} else {
		const achievements = await achievement.getAll();
		const participationAchievement = achievements.find(
			({ slug }) => slug === "participation",
		);

		if (participationAchievement && participationAchievement.normal === 0) {
			await achievement.add(["participation"], conditions, "normal");
		}
	}
};

const clearInjuries = async (pids: number[] | "all") => {
	const players = (
		pids === "all"
			? await idb.cache.players.getAll()
			: await idb.merged.players.getAll({ pids })
	).filter((p) => p.injury.gamesRemaining > 0);

	for (const p of players) {
		// Games he actually missed, on the injury's record
		finishInjuryRecord(p);

		// Adjust injuries log
		const lastInjuriesEntry = p.injuries.at(-1);
		if (lastInjuriesEntry?.type === p.injury.type) {
			lastInjuriesEntry.games -= p.injury.gamesRemaining;
			if (lastInjuriesEntry.games <= 0) {
				// Injury was cleared before any days were simmed
				p.injuries.pop();
			}
		}

		p.injury = {
			type: "Healthy",
			gamesRemaining: 0,
		};
		// Injury Depth: healed outright, so no minutes restriction or return period either
		delete p.health;
	}
	await idb.cache.players.putAll(players);

	await toUI("realtimeUpdate", [["playerMovement"]]);
	await recomputeLocalUITeamOvrs();
};

const noteUpdateEvents: Record<NoteInfo["type"], UpdateEvents> = {
	draftPick: ["notes", "playerMovement"],
	game: ["notes"],
	player: ["notes", "playerMovement"],
	teamSeason: ["notes", "team"],
};

const clearNotes = async (type: NoteInfo["type"]) => {
	const storeName = `${type}s` as const;
	const rows = await idb.merged[storeName].getAll({
		note: true,
	});

	const primaryKeyField = (
		{
			draftPicks: "dpid",
			games: "gid",
			players: "pid",
			teamSeasons: "rid",
		} as const
	)[storeName];
	const toUndo = new Map<number, string>();

	for (const row of rows) {
		toUndo.set((row as any)[primaryKeyField], row.note!);

		delete row.note;
		delete row.noteBool;
		await idb.cache[storeName].put(row as any);
	}

	await toUI("realtimeUpdate", [noteUpdateEvents[type]]);

	return local.undoLog.add(async () => {
		for (const [key, note] of toUndo) {
			let row;
			if (storeName === "draftPicks") {
				row = await idb.cache[storeName].get(key);
			} else if (storeName === "games") {
				row = await idb.merged.games.get(key);
			} else if (storeName === "players") {
				row = await idb.merged.players.get(key);
			} else {
				row = await idb.merged.teamSeasons.get(key);
			}
			if (row) {
				row.note = note;
				row.noteBool = 1;
				await idb.cache[storeName].put(row as any);
			}
		}

		void toUI("realtimeUpdate", [noteUpdateEvents[type]]);

		return true;
	}, ["leagueChange"]);
};

const getUpdateWatch = (players: Player[]) => {
	const updateWatch: Record<number, number> = {};
	for (const p of players) {
		updateWatch[p.pid] = p.watch ?? 0;
	}
	return updateWatch;
};

const clearWatchList = async (type: "all" | number) => {
	const players = await idb.merged.players.getAll({ watch: true });

	const toUndo = new Map<number, number>();

	for (const p of players) {
		if (type === "all" || p.watch === type) {
			toUndo.set(p.pid, p.watch!);
			delete p.watch;
			await idb.cache.players.put(p);
		}
	}

	await Promise.all([
		toUI("crossTabEmit", [["updateWatch", getUpdateWatch(players)]]),
		toUI("realtimeUpdate", [["playerMovement", "watchList"]]),
	]);

	return local.undoLog.add(async () => {
		const players = await idb.merged.players.getAll({
			pids: Array.from(toUndo.keys()),
		});

		for (const p of players) {
			const watch = toUndo.get(p.pid);
			if (watch !== undefined) {
				p.watch = watch;
				await idb.cache.players.put(p);
			}
		}

		void Promise.all([
			toUI("crossTabEmit", [["updateWatch", getUpdateWatch(players)]]),
			toUI("realtimeUpdate", [["playerMovement", "watchList"]]),
		]);

		return true;
	}, ["leagueChange"]);
};

const createLeague = async (
	{
		name,
		tid,
		file,
		url,
		shuffleRosters,
		importLid,
		getLeagueOptions,
		keptKeys,
		confs,
		divs,
		teamsFromInput,
		settings,
		fromFile,
		startingSeasonFromInput,
		leagueCreationID,
	}: {
		name: string;
		tid: number;
		file: File | undefined;
		url: string | undefined;
		shuffleRosters: boolean;
		importLid: number | undefined | null;
		getLeagueOptions: GetLeagueOptions | undefined;
		keptKeys: string[];
		confs: Conf[];
		divs: Div[];
		teamsFromInput: NewLeagueTeam[];
		settings: NewLeagueSettings;
		fromFile: {
			gameAttributes: Record<string, unknown> | undefined;
			hasRookieContracts: boolean;
			maxGid: number | undefined;
			startingSeason: number | undefined;
			teams: any[] | undefined;
			version: number | undefined;
		};
		startingSeasonFromInput: string | undefined;
		leagueCreationID: string;
	},
	conditions: Conditions,
): Promise<number> => {
	const keys = new Set([
		...keptKeys,
		"startingSeason",
		"version",
	]) as Set<LeagueDBStoreNames>;

	const setLeagueCreationStatus = (status: string) => {
		toUI(
			"updateLocal",
			[
				{
					leagueCreation: {
						id: leagueCreationID,
						status,
					},
				},
			],
			conditions,
		);
	};

	setLeagueCreationStatus("Initializing...");

	try {
		let actualTid = tid;
		let leagueData: ReadableStream | Record<string, unknown>;
		if (getLeagueOptions) {
			const realLeague = await realRosters.getLeague(getLeagueOptions);

			if (getLeagueOptions.type === "real") {
				if (getLeagueOptions.realStats === "all") {
					keys.add("awards");
					keys.add("playoffSeries");
				}

				if (getLeagueOptions.phase >= PHASE.PLAYOFFS) {
					keys.add("awards");
					keys.add("draftLotteryResults");
					keys.add("draftPicks");
					keys.add("playoffSeries");
				}
			}

			// Since inactive teams are included if realStats=="all", need to translate tid and overwrite fromFile.teams
			if (
				getLeagueOptions.type === "real" &&
				getLeagueOptions.realStats === "all"
			) {
				const srID = fromFile.teams![tid].srID;
				actualTid = realLeague.teams.findIndex((t) => t.srID === srID);
				if (!srID || actualTid < 0) {
					throw new Error("Error finding tid");
				}
			}

			// Definitley need this for realStats=="all", but maybe elsewhere too. This is needed because we don't know if we're keeping history or not when we call getLeagueInfo to display the team/settings in the UI.
			fromFile.gameAttributes = realLeague.gameAttributes;
			fromFile.startingSeason = realLeague.startingSeason;
			fromFile.teams = realLeague.teams;

			leagueData = realLeague;
		} else if (file || url) {
			let baseStream: ReadableStream;
			let sizeInBytes: number | undefined;
			if (file) {
				baseStream = file.stream();
				sizeInBytes = file.size;
			} else {
				const response = await fetch(url!);
				if (!response.ok) {
					throw new Error(`HTTP error ${response.status}`);
				}
				baseStream = response.body as ReadableStream;
				const size = response.headers.get("content-length");
				if (size) {
					sizeInBytes = Number(size);
				}
			}

			const stream0 = baseStream;

			// I HAVE NO IDEA WHY THIS LINE IS NEEDED, but without this, Firefox seems to cut the stream off early
			self.stream0 = stream0;

			leagueData = (
				await decompressStreamIfNecessary(
					stream0.pipeThrough(
						emitProgressStream(leagueCreationID, sizeInBytes, conditions),
					),
				)
			)
				.pipeThrough(new TextDecoderStream())
				.pipeThrough(parseJSON());
		} else {
			leagueData = {};
		}

		const lid = importLid ?? (await getNewLeagueLid());

		await league.createStream(leagueData, {
			conditions,
			confs,
			divs,
			fromFile,
			getLeagueOptions,
			lid,
			keptKeys: keys,
			name,
			setLeagueCreationStatus,
			settings,
			shuffleRosters,
			startingSeasonFromInput,
			teamsFromInput,
			tid: actualTid,
		});

		if (settings.giveMeWorstRoster) {
			await league.swapWorstRoster(false);
		}

		return lid;
	} finally {
		delete self.stream0;

		toUI(
			"updateLocal",
			[
				{
					leagueCreation: undefined,
				},
			],
			conditions,
		);
	}
};

const deleteOldData = async (options: {
	boxScores: boolean;
	events: boolean;
	teamStats: boolean;
	teamHistory: boolean;
	retiredPlayersUnnotable: boolean;
	retiredPlayers: boolean;
	playerStatsUnnotable: boolean;
	playerStats: boolean;
	// Rivalry Stories game log of past seasons (the rivalry score's season rows are kept)
	rivalryLog?: boolean;
	// The cache databases shared by all leagues (rebuilt as pages are visited)
	pageCache?: boolean;
	wrappedCache?: boolean;
}) => {
	if (lock.get("gameSim") || lock.get("newPhase")) {
		return "Wait until the games or the phase change in progress are finished.";
	}

	// The data is deleted in the database and the cache is loaded from it again below, so changes only in the cache would be lost
	await idb.cache.flush();

	const tx = idb.league.transaction(
		[
			"allStars",
			"draftLotteryResults",
			"events",
			"games",
			"headToHeads",
			"teams",
			"teamSeasons",
			"teamStats",
			"players",
		],
		"readwrite",
	);

	if (options.boxScores) {
		tx.objectStore("games").clear();
	}

	if (options.teamHistory) {
		for await (const cursor of tx.objectStore("teamSeasons")) {
			if (cursor.value.season < g.get("season")) {
				await cursor.delete();
			}
		}

		tx.objectStore("draftLotteryResults").clear();

		tx.objectStore("headToHeads").clear();

		for await (const cursor of tx.objectStore("allStars")) {
			if (cursor.value.season < g.get("season")) {
				await cursor.delete();
			}
		}

		for await (const cursor of tx.objectStore("teams")) {
			const t = cursor.value;
			t.retiredJerseyNumbers = [];
			await cursor.update(t);
		}
	}

	if (options.teamStats) {
		for await (const cursor of tx.objectStore("teamStats")) {
			if (cursor.value.season < g.get("season")) {
				await cursor.delete();
			}
		}
	}

	// Retired players who are still owed money by a team that released them are kept, because their contracts still count in payroll
	if (options.retiredPlayers) {
		for await (const cursor of tx
			.objectStore("players")
			.index("tid")
			.iterate(PLAYER.RETIRED)) {
			if (!cursor.value.owedByTids) {
				await cursor.delete();
			}
		}
	} else if (options.retiredPlayersUnnotable) {
		for await (const cursor of tx
			.objectStore("players")
			.index("tid")
			.iterate(PLAYER.RETIRED)) {
			const p = cursor.value;
			if (
				p.awards.length === 0 &&
				!p.statsTids.includes(g.get("userTid")) &&
				!p.owedByTids
			) {
				await cursor.delete();
			}
		}
	}

	const deletePlayerStats = (p: Player) => {
		let updated = false;
		if (p.ratings.length > 1) {
			updated = true;
			const latestSeason = last(p.ratings).season;
			p.ratings = p.ratings.filter((row) => row.season >= latestSeason) as any;
		}
		if (p.stats.length > 0) {
			updated = true;
			let latestSeason = g.get("season");
			if (g.get("phase") === PHASE.PRESEASON) {
				latestSeason -= 1;
			}
			p.stats = p.stats.filter(
				(row) =>
					row.season >= latestSeason ||
					// Draft prospects keep their pre-draft (college) rows, which are old by definition but are all they have
					(p.tid === PLAYER.UNDRAFTED && isPreDraftStatsRow(row, p.draft.year)),
			);
		}
		if (p.injuries.length > 0) {
			if (
				p.injuries.length >= 1 &&
				(p.injury.gamesRemaining > 0 || p.injury.type !== "Healthy")
			) {
				if (p.injuries.length > 1) {
					p.injuries = [p.injuries.at(-1)!];
					updated = true;
				}
			} else {
				p.injuries = [];
				updated = true;
			}
		}
		// Keep the current contract, even if it's expiring and already fully paid, because it still matters until it's replaced (payroll, rookie contracts for re-signing). Also keep released contracts that are still owed.
		const currentContract = getCurrentContract(p);
		const contracts = p.contracts.filter(
			(contract) =>
				contract === currentContract || isReleasedContractOwed(contract),
		);
		if (contracts.length < p.contracts.length) {
			p.contracts = contracts;

			// A released contract that was fully paid after the regular season can be removed before clearPaidReleasedContracts runs
			updateOwedByTids(p);

			updated = true;
		}

		if (updated) {
			return p;
		}
	};

	if (options.playerStats) {
		for await (const cursor of tx.objectStore("players")) {
			const p = cursor.value;
			const p2 = deletePlayerStats(p);
			if (p2) {
				await cursor.update(p2);
			}
		}
	} else if (options.playerStatsUnnotable) {
		for await (const cursor of tx.objectStore("players")) {
			const p = cursor.value;
			if (p.awards.length === 0 && !p.statsTids.includes(g.get("userTid"))) {
				const p2 = deletePlayerStats(p);
				if (p2) {
					await cursor.update(p2);
				}
			}
		}
	}

	if (options.events) {
		tx.objectStore("events").clear();
	}

	await tx.done;

	if (options.rivalryLog) {
		await deleteOldRivalryLog();
	}
	if (options.pageCache) {
		await clearPageCache();
	}
	if (options.wrappedCache) {
		await clearWrappedCache();
	}

	// Without this, cached values will still exist
	await idb.cache.fill();
};

const deleteFromGameAttributesScheduledEvent = async (
	keys: (keyof ScheduledEventGameAttributes["info"])[],
	event: ScheduledEventGameAttributes & { id: number },
) => {
	let updated = false;
	for (const key of keys) {
		if (event.info[key] !== undefined) {
			delete event.info[key];
			updated = true;
		}
	}

	if (Object.keys(event.info).length === 0) {
		await idb.cache.scheduledEvents.delete(event.id);
	} else if (updated) {
		await idb.cache.scheduledEvents.put(event);
	}
};

const deleteFromTeamInfoScheduledEvent = async (
	keys: (keyof ScheduledEventTeamInfo["info"])[],
	event: ScheduledEventTeamInfo & { id: number },
	invert: boolean,
) => {
	let updated = false;
	if (invert) {
		for (const key of helpers.keys(event.info)) {
			if (key !== "tid" && key !== "srID" && !keys.includes(key)) {
				delete event.info[key];
				updated = true;
			}
		}
	} else {
		for (const key of keys) {
			if (event.info[key] !== undefined) {
				delete event.info[key];
				updated = true;
			}
		}
	}

	const keys2 = helpers.keys(event.info);
	if (
		keys2.length <= 1 ||
		(keys2.length === 2 && keys2.includes("tid") && keys2.includes("srID"))
	) {
		await idb.cache.scheduledEvents.delete(event.id);
	} else if (updated) {
		await idb.cache.scheduledEvents.put(event);
	}
};

const deleteScheduledEvents = async (type: string) => {
	const scheduledEvents = await idb.merged.scheduledEvents.getAll();

	// Copy because some events are edited in place below
	const before = helpers.deepCopy(scheduledEvents);

	const deletedExpansionTIDs: number[] = [];

	for (const event of scheduledEvents) {
		if (type === "all") {
			await idb.cache.scheduledEvents.delete(event.id);
		} else if (type === "expansionDraft") {
			if (event.type === "expansionDraft") {
				deletedExpansionTIDs.push(...event.info.teams.map((t) => t.tid));
				await idb.cache.scheduledEvents.delete(event.id);
			}

			if (
				(event.type === "contraction" || event.type === "teamInfo") &&
				deletedExpansionTIDs.includes(event.info.tid)
			) {
				await idb.cache.scheduledEvents.delete(event.id);
			}
		} else if (type === "contraction") {
			if (event.type === "contraction") {
				await idb.cache.scheduledEvents.delete(event.id);
			}
		} else if (type === "retirePlayer") {
			if (event.type === "retirePlayer") {
				await idb.cache.scheduledEvents.delete(event.id);
			}
		} else if (type === "unretirePlayer") {
			if (event.type === "unretirePlayer") {
				await idb.cache.scheduledEvents.delete(event.id);
			}
		} else if (type === "teamInfo") {
			if (event.type === "teamInfo") {
				await deleteFromTeamInfoScheduledEvent(["cid", "did"], event, true);
			}
		} else if (type === "confs") {
			if (event.type === "teamInfo") {
				// cid is legacy
				await deleteFromTeamInfoScheduledEvent(["cid", "did"], event, false);
			}

			if (event.type === "gameAttributes") {
				await deleteFromGameAttributesScheduledEvent(["confs", "divs"], event);
			}

			if (event.type === "confsDivs") {
				await idb.cache.scheduledEvents.delete(event.id);
			}
		} else if (type === "finance") {
			if (event.type === "gameAttributes") {
				await deleteFromGameAttributesScheduledEvent(
					[
						"luxuryPayroll",
						"maxContract",
						"minContract",
						"minPayroll",
						"salaryCap",
						"salaryCapType",
						"luxuryTax",
					],
					event,
				);
			}
		} else if (type === "rules") {
			if (event.type === "gameAttributes") {
				await deleteFromGameAttributesScheduledEvent(
					[
						"numGamesPlayoffSeries",
						"numPlayoffByes",
						"numGames",
						"draftType",
						"threePointers",
						"foulsUntilBonus",
						"playIn",
						"numGamesConf",
						"numGamesDiv",
						"allStarType",
						"elamASG",
						"allStarDunk",
						"allStarThree",
						"allStarVote",
						"allStarRisingStars",
						"allStarSkills",
						"allStarVoteFormat",
						"allStarTeamSuccess",
						"allStarCareerEffects",
						"allStarLegends",
						"allStarSkillsFormat",
						"allStarRisingStarsFormat",
						"allStarHonorary",
						"allStarThreeMoneyRack",
						"allStarDunkJudges",
					],
					event,
				);
			}
		} else if (type === "styleOfPlay") {
			if (event.type === "gameAttributes") {
				await deleteFromGameAttributesScheduledEvent(
					[
						"pace",
						"threePointTendencyFactor",
						"threePointAccuracyFactor",
						"twoPointAccuracyFactor",
						"ftAccuracyFactor",
						"blockFactor",
						"stealFactor",
						"turnoverFactor",
						"orbFactor",
					],
					event,
				);
			}
		} else if (type === "awards") {
			if (event.type === "gameAttributes") {
				await deleteFromGameAttributesScheduledEvent(["awards"], event);
			}

			if (event.type === "awards") {
				await idb.cache.scheduledEvents.delete(event.id);
			}
		}
	}

	// Deleting some events can make others invalid. This also updates the UI.
	await normalizeScheduledEventsAfterChange();

	return addScheduledEventsUndo(before);
};

const discardUnsavedProgress = async () => {
	const lid = g.get("lid");
	await league.close(true);
	await beforeLeague(lid);
};

const draftLottery = async () => {
	const { draftLotteryResult } = (await draft.genOrder(
		false,
	)) as unknown as GenOrderResult<false>;
	return draftLotteryResult;
};

const draftUser = async (pid: number, conditions: Conditions) => {
	if (lock.get("drafting")) {
		return;
	}

	const draftPicks = await draft.getOrder();
	const dp = draftPicks[0];

	if (dp && g.get("userTids").includes(dp.tid)) {
		const selected = await draft.selectPlayer(dp, pid);
		if (selected) {
			draftPicks.shift();
			await draft.afterPicks(draftPicks.length === 0, conditions);
		}
	}
};

const dunkGetProjected = async ({
	dunkAttempt,
	index,
}: {
	dunkAttempt: DunkAttempt;
	index: number;
}) => {
	let score = 0;
	// Undefined under the No Visible Ratings challenge: the success rate comes from his true ratings
	let prob: number | undefined = 0;

	const allStars = await idb.cache.allStars.get(g.get("season"));
	const dunk = allStars?.dunk;
	if (dunk?.players[index]) {
		const pid = dunk.players[index].pid;
		const p = await idb.cache.players.get(pid);
		if (p) {
			score = helpers.bound(
				allStar.dunkContest.getDunkScoreRaw(dunkAttempt),
				allStar.dunkContest.LOWEST_POSSIBLE_SCORE,
				allStar.dunkContest.HIGHEST_POSSIBLE_SCORE,
			);

			if (g.get("challengeNoRatings")) {
				prob = undefined;
			} else {
				const difficulty = allStar.dunkContest.getDifficulty(dunkAttempt);
				prob = allStar.dunkContest.difficultyToProbability(
					difficulty,
					allStar.dunkContest.getDunkerRating(
						p.ratings.at(-1) as PlayerRatings,
					),
				);
			}
		}
	}

	return {
		score,
		prob,
	};
};

const dunkSetControlling = async (controlling: number[]) => {
	const allStars = await idb.cache.allStars.get(g.get("season"));
	const dunk = allStars?.dunk;
	if (dunk) {
		dunk.controlling = controlling;
		await idb.cache.allStars.put(allStars);
		await toUI("realtimeUpdate", [["allStarDunk"]]);
	}
};

const contestSetPlayers = async ({
	type,
	players,
}: {
	type: "dunk" | "three";
	players: AllStarPlayer[];
}) => {
	const allStars = await idb.cache.allStars.get(g.get("season"));
	const contest = allStars?.[type];
	if (contest) {
		contest.players = players;
		await idb.cache.allStars.put(allStars);
		await toUI("realtimeUpdate", [
			[`allStar${helpers.upperCaseFirstLetter(type)}`],
		]);
	}
};

const dunkSimNext = async (
	type: "event" | "dunk" | "round" | "all" | "your",
	conditions: Conditions,
) => {
	if (type === "your") {
		const allStars = await idb.cache.allStars.get(g.get("season"));
		const dunk = allStars?.dunk;
		if (dunk) {
			while (true) {
				const awaitingUserDunkIndex =
					allStar.dunkContest.getAwaitingUserDunkIndex(dunk);
				if (awaitingUserDunkIndex !== undefined) {
					// Found user dunk
					break;
				}

				const newType = await allStar.dunkContest.simNextDunkEvent(conditions);
				if (newType === "all") {
					// Contest over
					break;
				}
			}
		}
	} else {
		const types: (typeof type)[] = ["event", "dunk", "round", "all"];

		// Each call to simNextDunkEvent returns one of `type`. Stopping condition is satisfied if we hit the requested `type`, or any `type` that is after it in `types`.

		const targetIndex = types.indexOf(type);

		while (true) {
			const newType = await allStar.dunkContest.simNextDunkEvent(conditions);
			const newIndex = types.indexOf(newType);
			if (newIndex >= targetIndex) {
				break;
			}
		}
	}

	await toUI("realtimeUpdate", [["allStarDunk"]]);
};

const takeControlTeam = async (userTid: number) => {
	if (g.get("userTids").includes(userTid)) {
		await league.setGameAttributes({
			userTid,
		});
	} else {
		await league.setGameAttributes({
			userTid,
			userTids: [userTid],
		});
	}

	await toUI("realtimeUpdate", [["gameAttributes"]]);
};

const threeSimNext = async (
	type: "event" | "rack" | "player" | "round" | "all",
	conditions: Conditions,
) => {
	const types: (typeof type)[] = ["event", "rack", "player", "round", "all"];

	// Each call to simNextThreeEvent returns one of `type`. Stopping condition is satisfied if we hit the requested `type`, or any `type` that is after it in `types`.

	const targetIndex = types.indexOf(type);

	while (true) {
		const newType = await allStar.threeContest.simNextThreeEvent(conditions);
		const newIndex = types.indexOf(newType);
		if (newIndex >= targetIndex) {
			break;
		}
	}

	await toUI("realtimeUpdate", [["allStarThree"]]);
};

const dunkUser = async (
	{ dunkAttempt, index }: { dunkAttempt: DunkAttempt; index: number },
	conditions: Conditions,
) => {
	await allStar.dunkContest.simNextDunkEvent(conditions, {
		dunkAttempt,
		index,
	});
	await toUI("realtimeUpdate", [["allStarDunk"]]);
};

const evalOnWorker = async (code: string) => {
	const logOutput: (string | boolean | number)[] = [];

	const originalLog = console.log;
	const originalTable = console.table;

	const log = (x: unknown) => {
		if (x === undefined) {
			return;
		}

		if (
			typeof x === "string" ||
			typeof x === "boolean" ||
			typeof x === "number"
		) {
			logOutput.push(x);
		} else {
			try {
				const json = JSON.stringify(x);
				logOutput.push(json);
			} catch (error) {
				logOutput.push(
					`Can only log JSON-serializable variables: ${error.message}`,
				);
			}
		}
	};

	const table = (rows: any[], inputColumns?: string[]) => {
		const csv = csvFormat(rows, inputColumns);
		logOutput.push(csv);
	};

	console.log = log;
	console.table = table;

	try {
		// https://stackoverflow.com/a/63972569/786644
		// eslint-disable-next-line prefer-arrow-callback
		await Object.getPrototypeOf(async function () {}).constructor(code)();

		if (logOutput.length > 0) {
			return logOutput.join("\n");
		}
	} finally {
		console.log = originalLog;
		console.table = originalTable;
	}
};

// exportPlayerAveragesCsv(2015) - just 2015 stats
// exportPlayerAveragesCsv("all") - all stats
const exportPlayerAveragesCsv = async (season: number | "all") => {
	const ratings = [...RATINGS, ...extraRatings];

	let stats: PlayerStatAttr[] = [];

	for (const table of Object.values(PLAYER_STATS_TABLES)) {
		if (table) {
			stats.push(
				...getPlayerStatsTableStats(table.stats).filter((stat) => {
					if (stat.endsWith("Max")) {
						return false;
					}

					if (__SPORT === "baseball") {
						if (
							statsBaseball.byPos &&
							statsBaseball.byPos.includes(stat as any)
						) {
							return false;
						}
					}

					return true;
				}),
			);
		}
	}

	// Ugh
	const shotLocationsGetCols = (cols: string[]) => {
		const colNames: string[] = [];
		const overrides: Record<string, string> = {
			"stat:fgAtRim": "AtRimFG",
			"stat:fgaAtRim": "AtRimFGA",
			"stat:fgpAtRim": "AtRimFGP",
			"stat:fgLowPost": "LowPostFG",
			"stat:fgaLowPost": "LowPostFGA",
			"stat:fgpLowPost": "LowPostFGP",
			"stat:fgMidRange": "MidRangeFG",
			"stat:fgaMidRange": "MidRangeFGA",
			"stat:fgpMidRange": "MidRangeFGP",
		};
		for (const col of cols) {
			if (overrides[col]) {
				colNames.push(overrides[col]);
			} else {
				const col2 = getCol(col);
				colNames.push(col2.title);
			}
		}

		return colNames;
	};

	stats = Array.from(new Set(stats));
	const columns = [
		"pid",
		"Name",
		"Pos",
		"DraftPick",
		"Age",
		"Salary",
		"Team",
		"Season",
		...shotLocationsGetCols(stats.map((stat) => `stat:${stat}`)),
		"Ovr",
		"Pot",
		...getCols(RATINGS.map((rating) => `rating:${rating}`)).map(
			(col) => col.title,
		),
		...getCols(
			extraRatings.length
				? ["ovr", "pot"].flatMap((prefix) =>
						POSITIONS.map((pos) => `rating:${prefix}${pos}`),
					)
				: [],
		).map((col) => col.title),
	];
	const formatOptions = {
		attrs: ["pid", "name", "age", "draft", "salary"],
		ratings: ["pos", "ovr", "pot", ...ratings],
		stats: ["abbrev", ...stats],
		mergeStats: "totOnly",
	} as const;

	// One set of abbrevs, shared by the formatters for every season
	const abbrevs = await player.loadAbbrevs(
		season === "all" ? formatOptions : { ...formatOptions, season },
	);
	const createSeasonFormatter = (season2: number) =>
		player.createFormatter({ ...formatOptions, season: season2 }, abbrevs);
	const seasonFormatters = new Map<
		number,
		ReturnType<typeof createSeasonFormatter>
	>();

	// One row for each season the player has stats in. This runs while reading players, so the full player objects are not all held in memory at once.
	const getRows = (pRaw: Player) => {
		const seasons =
			season === "all"
				? new Set(pRaw.stats.map((row) => row.season))
				: [season];

		const rows = [];
		for (const s of seasons) {
			const formatPlayer = seasonFormatters.getOrInsertComputed(
				s,
				createSeasonFormatter,
			);
			const p = formatPlayer(pRaw);
			if (!p) {
				continue;
			}

			rows.push({
				season: s,
				row: [
					p.pid,
					p.name,
					p.ratings.pos,
					p.draft.round > 0 && p.draft.pick > 0
						? (p.draft.round - 1) * 30 + p.draft.pick
						: "",
					p.age,
					p.salary,
					p.stats.abbrev,
					s,
					...stats.map((stat) => p.stats[stat]),
					p.ratings.ovr,
					p.ratings.pot,
					...RATINGS.map((rating) => p.ratings[rating]),
					...(extraRatings.length
						? (["ovrs", "pots"] as const).flatMap((type) =>
								// In sports with extraRatings, POSITIONS are the keys of ovrs/pots
								(POSITIONS as (keyof typeof p.ratings.ovrs)[]).map(
									(pos) => p.ratings[type][pos],
								),
							)
						: []),
				],
			});
		}
		return rows;
	};

	const rowsByPlayer = await idb.merged.players.getAll(
		season === "all"
			? { activeAndRetired: true }
			: getActiveSeasonSelector(season),
		{ map: getRows },
	);

	// Group rows by season
	const rowsBySeason = new Map<number, any[][]>();
	for (const playerRows of rowsByPlayer) {
		for (const { season, row } of playerRows) {
			rowsBySeason.getOrInsert(season, []).push(row);
		}
	}
	const rows = Array.from(rowsBySeason)
		.sort(([a], [b]) => a - b)
		.flatMap(([, seasonRows]) => seasonRows);

	return csvFormatRows([columns, ...rows]);
};

// exportPlayerGamesCsv(2015) - just 2015 games
// exportPlayerGamesCsv("all") - all games
const exportPlayerGamesCsv = async (season: number | "all") => {
	const columns = [
		"gid",
		"pid",
		"Name",
		"Pos",
		"Team",
		"Opp",
		"Score",
		"WL",
		"Season",
		"Playoffs",
		"Min",
		"FGM",
		"FGA",
		"FG%",
		"3PM",
		"3PA",
		"3P%",
		"FTM",
		"FTA",
		"FT%",
		"ORB",
		"DRB",
		"TRB",
		"AST",
		"TO",
		"STL",
		"BLK",
		"BA",
		"PF",
		"PTS",
		"+/-",
	];

	await idb.cache.flush();

	let storeOrIndex:
		| IDBPObjectStore<LeagueDB, ["games"], "games", "readonly">
		| IDBPIndex<LeagueDB, ["games"], "games", "season", "readonly"> =
		idb.league.transaction("games").store;
	let keyRange = undefined;

	if (season !== "all") {
		storeOrIndex = storeOrIndex.index("season");
		keyRange = IDBKeyRange.only(season);
	}

	const rows: any[] = [];

	for await (const cursor of storeOrIndex.iterate(keyRange)) {
		const { gid, playoffs, season, teams } = cursor.value;

		for (const i of [0, 1] as const) {
			const j = i === 0 ? 1 : 0;
			const t = teams[i];
			const t2 = teams[j];

			for (const p of t.players) {
				const winner = getWinner([t, t2]);
				const result = winner === i ? "W" : winner === j ? "L" : "T";

				rows.push([
					gid,
					p.pid,
					p.name,
					p.pos,
					g.get("teamInfoCache")[t.tid]?.abbrev,
					g.get("teamInfoCache")[t2.tid]?.abbrev,
					formatScoreWithShootout(t, t2),
					result,
					season,
					playoffs,
					p.min,
					p.fg,
					p.fga,
					p.fgp,
					p.tp,
					p.tpa,
					p.tpp,
					p.ft,
					p.fta,
					p.ftp,
					p.orb,
					p.drb,
					p.drb + p.orb,
					p.ast,
					p.tov,
					p.stl,
					p.blk,
					p.ba,
					p.pf,
					p.pts,
					p.pm,
				]);
			}
		}
	}

	return csvFormatRows([columns, ...rows]);
};

// Export Players: the league's trait seed, so players without stored trait seeds get the same scores the game gives them
const getTraitLeagueSeed = async () => player.getPersonalityTraitSeed();

const getExportFilename = async (type: "league" | "players") => {
	const leagueName = (await league.getName()).replace(/[^\da-z]/gi, "_");

	if (type === "league") {
		const phase = g.get("phase");
		const season = g.get("season");
		const userTid = g.get("userTid");

		let filename = `${GAME_ACRONYM}_${leagueName}_${g.get(
			"season",
		)}_${PHASE_TEXT[phase].replace(/[^\da-z]/gi, "_")}`;

		if (
			phase === PHASE.REGULAR_SEASON ||
			phase === PHASE.AFTER_TRADE_DEADLINE
		) {
			const teamSeason = await idb.cache.teamSeasons.indexGet(
				"teamSeasonsByTidSeason",
				[userTid, season],
			);
			if (teamSeason) {
				filename += `_${teamSeason.won}-${teamSeason.lost}`;
			}
		}

		if (phase === PHASE.PLAYOFFS) {
			const playoffSeries = await idb.cache.playoffSeries.get(season);
			if (playoffSeries) {
				const rnd = playoffSeries.currentRound;
				if (rnd < 0) {
					filename += "_Play-In";
				} else if (playoffSeries.series.length > 0) {
					filename += `_Round_${playoffSeries.currentRound + 1}`;

					// Find the latest playoff series with the user's team in it
					const roundSeries = playoffSeries.series[rnd];
					if (roundSeries) {
						for (const series of roundSeries) {
							if (series.home.tid === userTid) {
								if (series.away) {
									filename += `_${series.home.won}-${series.away.won}`;
								} else {
									filename += "_bye";
								}
							} else if (series.away?.tid === userTid) {
								filename += `_${series.away.won}-${series.home.won}`;
							}
						}
					}
				}
			}
		}

		return `${filename}.json`;
	} else if (type === "players") {
		return `${GAME_ACRONYM}_players_${leagueName}_${g.get("season")}.json`;
	}

	throw new Error("Not implemented");
};

// One game as a file (Game Log, "Download game data"): the box score and play-by-play as stored, plus the game's context and
// analytics (worker/util/gameExport, layout and data dictionary in common/gameExport). The UI adds the team names and the
// play-by-play as text, which it already has from the page, and makes the CSV zip.
const exportGame = async ({ gid }: { gid: number }) => {
	const file = await buildGameExport(gid);
	return {
		...file,
		leagueName: (await league.getName()).replace(/[^\da-z]/gi, "_"),
	};
};

const exportDraftClass = async ({
	season,
	retiredPlayers,
}: {
	season: number;
	retiredPlayers?: boolean;
}) => {
	const onlyUndrafted =
		!retiredPlayers &&
		(season > g.get("season") ||
			(season === g.get("season") &&
				g.get("phase") >= 0 &&
				g.get("phase") <= PHASE.DRAFT_LOTTERY));

	let players = await idb.merged.players.getAll(
		retiredPlayers
			? {
					retiredYear: season,
				}
			: {
					draftYear: season,
				},
	);

	// For exporting future draft classes (most common use case), the user might have manually changed the tid of some players, in which case we need this check to ensure that the exported draft class matches the draft class shown in the UI
	if (onlyUndrafted) {
		players = players.filter((p) => p.tid === PLAYER.UNDRAFTED);
	}

	const data: any = {
		version: idb.league.version,
		startingSeason: season,
		players: players.map((p) => ({
			born: p.born,
			college: getPreDraftSchool(p),
			draft: {
				...p.draft,
				round: 0,
				pick: 0,
				tid: -1,
				originalTid: -1,
				year: season,
			},
			face: p.face,
			firstName: p.firstName,
			hgt: p.hgt,
			imgURL: p.imgURL,
			injury: p.injury,
			injuries: p.injuries,
			lastName: p.lastName,
			pid: p.pid,
			pos: p.pos,
			ratings: [p.ratings[retiredPlayers ? p.ratings.length - 1 : 0]],
			stats: p.stats,
			// Pre-draft honors go with the pre-draft stats, so a class can be exported and imported without losing them
			...(retiredPlayers ? {} : { awards: getPreDraftAwards(p) }),
			real: p.real,
			relatives: p.relatives,
			srID: p.srID,
			tid: PLAYER.UNDRAFTED,
			weight: p.weight,
		})),
	};

	// When exporting a past draft class, don't include current injuries
	if (
		season < g.get("season") ||
		(season === g.get("season") && g.get("phase") > PHASE.DRAFT)
	) {
		for (const p of data.players) {
			delete p.injury;
			delete p.injuries;
		}
	}

	const leagueName = (await league.getName()).replace(/[^\da-z]/gi, "_");
	const filename = `${GAME_ACRONYM}_${
		retiredPlayers ? "retired" : "draft"
	}_class_${leagueName}_${season}.json`;

	return {
		filename,
		json: JSON.stringify(data, null, 2),
	};
};

// Customize Player's "Randomize" passes his age, for age-appropriate styles (the face is then aged to his age on save, see
// faceAgingOnCustomize)
const generateFace2 = async (
	input: string | undefined | { country: string | undefined; age?: number },
) => {
	const { country, age } =
		typeof input === "object" ? input : { country: input, age: undefined };
	const { race } = await player.name(
		country ? helpers.getCountry(country) : undefined,
	);
	return generateFace({ race, age });
};

const getAutoPos = (ratings: any) => {
	const boundedRatings = {
		...ratings,
	};
	for (const key of RATINGS) {
		boundedRatings[key] = player.limitRating(boundedRatings[key]);
	}
	return player.pos(boundedRatings);
};

const getBornLoc = async (pid: number) => {
	const p = await idb.merged.players.get(pid);
	if (p) {
		return p.born.loc;
	}
};

const getDefaultInjuries = () => {
	return defaultInjuries;
};

const getDefaultNewLeagueSettings = async () => {
	const overrides = await getMetaAttribute("defaultSettingsOverrides");

	return overrides ?? {};
};

const getDefaultTragicDeaths = () => {
	return defaultTragicDeaths;
};

const getEightyTwoZeroDraftPlayer = (pid: number) => {
	const draft = local.eightyTwoZeroDraft;
	if (!draft) {
		return;
	}

	const hasPid = ({ p }: { p: PlayerWithoutKey }) => {
		return p.pid === pid;
	};

	return (
		draft.currentTeam?.players.find(hasPid)?.p ?? draft.picks.find(hasPid)?.p
	);
};

const getDiamondInfo = async (pid: number) => {
	let p;
	if (local.exhibitionGamePlayers) {
		p = local.exhibitionGamePlayers[pid];
	} else {
		p = await idb.cache.players.get(pid);
	}

	if (p) {
		return {
			name: `${p.firstName} ${p.lastName}`,
			spd: last(p.ratings).spd,
		};
	}
};

const getJerseyNumberConflict = async ({
	pid,
	tid,
	jerseyNumber,
}: {
	pid: number | undefined;
	tid: number;
	jerseyNumber: string;
}) => {
	const conflicts = (
		await idb.cache.players.indexGetAll("playersByTid", tid)
	).filter((p) => {
		// Can't conflict with self
		if (p.pid === pid) {
			return false;
		}

		return helpers.getJerseyNumber(p) === jerseyNumber;
	});

	if (conflicts.length === 0) {
		const t = await idb.cache.teams.get(tid);
		if (t?.retiredJerseyNumbers) {
			for (const row of t.retiredJerseyNumbers) {
				if (row.number === jerseyNumber) {
					return {
						type: "retiredJerseyNumber" as const,
					};
				}
			}
		}

		// No player or retired jersey conflicts
		return;
	}

	if (conflicts.length === 1) {
		const p = conflicts[0]!;

		return {
			type: "player" as const,
			name: `${p.firstName} ${p.lastName}`,
			pid: p.pid,
		};
	}

	return {
		type: "multiple" as const,
	};
};

const getLeagueInfo = (
	options: Parameters<typeof realRosters.getLeagueInfo>[0],
) => {
	return realRosters.getLeagueInfo(options);
};

// Start downloading real player stats before the user clicks "Create League", since it's a big file. Not awaited by the UI, and errors are ignored here because they will be handled when the stats are actually needed
const prefetchRealPlayerStats = () => {
	if (__SPORT === "basketball") {
		loadStatsBasketball().catch(() => {});
	}
};

const getLeagueName = () => {
	return league.getName();
};

const getLeagues = () => {
	return idb.meta.getAll("leagues");
};

const getPlayerContractPanel = (pid: number) => {
	return contractPanel.getPlayerContractPanel(pid);
};

const decideTeamOption = async ({
	pid,
	decision,
}: {
	pid: number;
	decision: "exercised" | "declined";
}) => {
	const error = await contractOptionsCore.userDecideTeamOption(pid, decision);
	if (error === undefined) {
		await toUI("realtimeUpdate", [["playerMovement"]]);
	}
	return error;
};

// Realistic Free Agency (setting): give up a player's cap hold, Bird rights and right to match
const renounceRights = async (pid: number) => {
	const error = await faRfa.renounce(pid);
	if (error === undefined) {
		await toUI("realtimeUpdate", [["playerMovement"]]);
	}
	return error;
};

// Realistic Free Agency: match (or not) a restricted free agent's offer sheet
const decideOfferSheet = async ({
	pid,
	match,
}: {
	pid: number;
	match: boolean;
}) => {
	const error = await faRfa.decideOfferSheet(pid, match);
	if (error === undefined) {
		await toUI("realtimeUpdate", [["playerMovement"]]);
	}
	return error;
};

// Realistic Free Agency: two-way contracts
const signTwoWayContract = async (pid: number) => {
	const p = await idb.cache.players.get(pid);
	if (!p) {
		return "Invalid player";
	}
	const phase = g.get("phase");
	if (
		phase !== PHASE.FREE_AGENCY &&
		phase !== PHASE.PRESEASON &&
		phase !== PHASE.REGULAR_SEASON &&
		phase !== PHASE.AFTER_TRADE_DEADLINE &&
		phase !== PHASE.RESIGN_PLAYERS &&
		phase !== PHASE.DRAFT
	) {
		return "You can't sign players now.";
	}
	const error = await faTwoWay.signTwoWay(p, g.get("userTid"));
	if (error === undefined) {
		await toUI("realtimeUpdate", [["playerMovement"]]);
	}
	return error;
};

const convertTwoWayContract = async (pid: number) => {
	const p = await idb.cache.players.get(pid);
	if (!p || !g.get("userTids").includes(p.tid)) {
		return "He isn't on your team.";
	}
	const error = await faTwoWay.convertTwoWay(pid);
	if (error === undefined) {
		await toUI("realtimeUpdate", [["playerMovement"]]);
	}
	return error;
};

const getNegotiationProps = async (pid: number) => {
	const userTid = g.get("userTid");

	const negotiation = await contractNegotiation.get(pid);
	if (typeof negotiation === "string") {
		return negotiation;
	}

	const p2 = await idb.cache.players.get(negotiation.pid);
	let pFiltered;
	if (p2) {
		pFiltered = await player.format(p2, {
			attrs: [
				"pid",
				"tid",
				"name",
				"age",
				"contract",
				"face",
				"imgURL",
				"watch",
			],
			ratings: ["ovr", "pot"],
			season: g.get("season"),
			showNoStats: true,
			showRookies: true,
			fuzz: true,
		});
	}

	// This can happen if a negotiation is somehow started with a retired player, or a player was deleted
	if (!pFiltered || !p2) {
		await contractNegotiation.cancel(negotiation.pid);
		return "Invalid negotiation. Please try again.";
	}

	const p = {
		...pFiltered,
		mood: await player.moodInfos(p2),
	};

	// For an extension, he's asking for a new deal starting after his current contract, not his current contract
	const extension = negotiation.extension;
	let currentContract;
	if (extension) {
		const mood = await player.moodInfo(p2, userTid, {
			contractAmount: extension.amount,
		});
		currentContract = { ...p.contract };
		p.mood.user = { ...p.mood.user, ...mood };
		p.contract = {
			amount: mood.contractAmount / 1000,
			exp: extension.exp,
		};
	}

	const contractOptions = await generateContractOptions(
		negotiation,
		{
			amount: p.mood.user.contractAmount / 1000,
			exp: p.contract.exp,
		},
		p.ratings.ovr,
		extension && currentContract ? currentContract.exp + 1 : undefined,
		extension ? g.get("maxContractLength") : undefined,
	);
	if (contractOptions.length === 0 && g.get("phase") === PHASE.RESIGN_PLAYERS) {
		const t = await idb.cache.teams.get(userTid);
		if (
			t &&
			t.firstSeasonAfterExpansion !== undefined &&
			t.firstSeasonAfterExpansion - 1 === g.get("season")
		) {
			contractOptions.push({
				exp: g.get("season") + 1,
				years: 1,
				amount: p.mood.user.contractAmount / 1000,
				smallestAmount: true,
			});
		}
	}

	const payroll = await team.getPayroll(userTid);

	const t = await team.getFormatted({
		tid: g.get("userTid"),
		attrs: ["colors", "jersey"],
	});
	assertDefined(t);

	return {
		capSpace: (g.get("salaryCap") - payroll) / 1000,
		// Salary Cap Exceptions (setting), undefined when off or not a free agent signing
		capExceptions:
			negotiation.resigning || extension
				? undefined
				: await getCapExceptionsSummary(userTid, payroll),
		challengeNoRatings: g.get("challengeNoRatings"),
		contractOptions,
		salaryCapType: g.get("salaryCapType"),
		payroll: payroll / 1000,
		p,
		resigning: negotiation.resigning,
		extension: !!extension,
		currentContract,
		contractTermsEnabled: featureOn("contractOptions"),
		salaryCap: g.get("salaryCap") / 1000,
		t,
		// Realistic Free Agency (setting): his agent, AI teams' offers, market value, Bird rights, restricted free agency, his max
		faInfo: extension
			? undefined
			: getNegotiationFaInfo(p2, userTid, negotiation.resigning),
		// Coach Decisions: a role the user can promise with the offer (undefined: the setting is off, or an in-season extension)
		rolePromise:
			coachDecisionsOn() && !extension
				? (negotiation.rolePromise ?? ("none" as const))
				: undefined,
	};
};

// Coach Decisions: the role promised with the user's offer (it makes him more willing; the coach honors it, breaking it hurts his mood)
const setNegotiationRolePromise = async ({
	pid,
	role,
}: {
	pid: number;
	role: "none" | "starter" | "rotation";
}) => {
	const negotiation = (await idb.cache.negotiations.getAll()).find(
		(n) => n.pid === pid && n.tid === g.get("userTid"),
	);
	if (!negotiation || !coachDecisionsOn()) {
		return;
	}
	if (role === "none") {
		delete negotiation.rolePromise;
	} else {
		negotiation.rolePromise = role;
	}
	await idb.cache.negotiations.put(negotiation);
};

// Coach Decisions: what the head coach decides on the user's team, and the lineup preset for the next game
const updateCoachDelegation = async ({
	tid,
	delegation,
}: {
	tid: number;
	delegation: CoachDelegation;
}) => {
	const t = await idb.cache.teams.get(tid);
	if (!t) {
		throw new Error("Invalid tid");
	}
	t.coachDelegation = { ...delegation };
	// "Always let coach decide" (the roster stays sorted) is the starters and the rotation order together
	const keep = delegation.starters && delegation.rotation;
	if (keep && !t.keepRosterSorted) {
		await team.rosterAutoSort(tid);
	}
	t.keepRosterSorted = keep;
	await idb.cache.teams.put(t);
	await toUI("realtimeUpdate", [["team"]]);
};

const updateLineupPreset = async ({
	tid,
	preset,
}: {
	tid: number;
	preset: LineupPreset | "coach";
}) => {
	const t = await idb.cache.teams.get(tid);
	if (!t) {
		throw new Error("Invalid tid");
	}
	if (preset === "coach") {
		delete t.lineupPreset;
	} else {
		t.lineupPreset = preset;
	}
	await idb.cache.teams.put(t);
	await toUI("realtimeUpdate", [["team"]]);
};

const getNumPlayoffTeams = ({
	confs,
	numRounds,
	numPlayoffByes,
	playIn,
	playoffsByConf,
}: {
	confs: NonEmptyArray<Conf>;
	numRounds: number;
	numPlayoffByes: number;
	playIn: boolean;
	playoffsByConf: boolean;
}) => {
	const byConf = playoffsByConf ? confs.length : false;

	const actualNumPlayoffByes = season.getNumPlayoffByes({
		numPlayoffByes,
		byConf,
	});

	const numTeams = getNumPlayoffTeamsRaw({
		byConf,
		numRounds,
		numPlayoffByes: actualNumPlayoffByes,
		playIn,
	});
	const numPlayoffTeams = numTeams.numPlayoffTeams + numTeams.numPlayInTeams;
	return numPlayoffTeams;
};

const getPlayerGraphStat = ({
	prev,
}: {
	prev?: { statType?: string; stat?: string };
}) => {
	const statType = prev?.statType ?? choice(statTypes);
	const stats = getStats(statType);
	const stat =
		prev?.stat !== undefined && stats.includes(prev.stat)
			? prev.stat
			: choice(stats);
	return {
		statType,
		stat,
	};
};

const getTeamGraphStat = ({
	prev,
	seasons,
}: {
	prev?: { statType?: string; stat?: string };
	seasons: [number, number];
}) => {
	const statType = prev?.statType ?? choice(teamStatTypes);
	const stats = teamGetStats(statType, seasons);

	const prevStat = prev?.stat;

	// opp logic is so switching between normal and opponent stats keeps the same stat selected (like pts and oppPts)
	let stat;
	if (prevStat !== undefined) {
		if (stats.includes(prevStat)) {
			stat = prevStat;
		} else if (prevStat.startsWith("opp")) {
			// Try removing opp
			const withoutOpp = prevStat.replace("opp", "");
			const withoutOppLower = `${withoutOpp.charAt(0).toLowerCase()}${withoutOpp.slice(1)}`;
			if (stats.includes(withoutOppLower)) {
				stat = withoutOppLower;
			}
		} else {
			// Try adding opp
			const withOpp = `opp${helpers.upperCaseFirstLetter(prevStat)}`;
			if (stats.includes(withOpp)) {
				stat = withOpp;
			}
		}
	}
	if (stat === undefined) {
		stat = choice(stats);
	}

	return {
		statType,
		stat,
	};
};

const getPlayersCommandPalette = async () => {
	const playersAll = await idb.cache.players.indexGetAll("playersByTid", [
		PLAYER.FREE_AGENT,
		Infinity,
	]);

	return player.formatAll(playersAll, {
		attrs: ["pid", "firstName", "lastName", "abbrev", "age"],
		ratings: ["pos", "ovr", "pot"],
		season: g.get("season"),
		showNoStats: true,
		showRookies: true,
		fuzz: true,
	});
};

const getLocal = (name: keyof Local) => {
	return local[name];
};

const getPlayerBioInfoDefaults = initDefaults;

const getPlayerRangeFooterStats = async ({
	pid,
	seasonRange,
}: {
	pid: number;
	seasonRange: [number, number];
}) => {
	const pRaw = await idb.merged.players.get(pid);
	if (!pRaw) {
		return;
	}

	const p = await getPlayer(pRaw, seasonRange);

	if (p) {
		// Would be nice to only return the one we need, but returning them all means tab changes are free
		return {
			careerStatsCombined: p.careerStatsCombined,
			careerStatsPlayoffs: p.careerStatsPlayoffs,
			careerStats: p.careerStats,
		};
	}
};

const getPlayerWatch = async (pid: number) => {
	if (Number.isNaN(pid)) {
		return 0;
	}

	let p;
	if (local.exhibitionGamePlayers) {
		p = local.exhibitionGamePlayers[pid];
		if (!p) {
			return 0;
		}
	} else {
		p = getEightyTwoZeroDraftPlayer(pid);
		if (!p) {
			p = await idb.cache.players.get(pid);
		}
	}

	if (p) {
		return p.watch ?? 0;
	}
	const p2 = await idb.merged.players.get(pid);
	if (p2) {
		return p2.watch ?? 0;
	}

	return 0;
};

const getProjectedAttendance = async ({
	ticketPrice,
	tid,
}: {
	ticketPrice: number;
	tid: number;
}) => {
	if (Number.isNaN(ticketPrice)) {
		return 0;
	}

	const teamSeasons = await idb.cache.teamSeasons.indexGetAll(
		"teamSeasonsByTidSeason",
		[
			[tid, g.get("season") - 2],
			[tid, g.get("season")],
		],
	);
	const teamSeason = teamSeasons.at(-1);
	if (!teamSeason) {
		return 0;
	}

	const baseAttendance = getBaseAttendance({
		hype: teamSeason.hype,
		pop: teamSeason.pop,
		playoffs: false,
	});
	const adjustedTicketPrice = getAdjustedTicketPrice(ticketPrice, false);
	const attendance = await getActualAttendance({
		baseAttendance,
		randomize: false,
		stadiumCapacity: teamSeason.stadiumCapacity,
		teamSeasons,
		tid: teamSeason.tid,
		adjustedTicketPrice,
	});

	return attendance;
};

const getRandomCollege = async () => {
	// Don't use real country, since most have no colleges by default
	const { college } = await player.name("None");
	return college;
};

const getRandomCountry = async () => {
	const playerBioInfo = local.playerBioInfo ?? (await loadNames());

	// Equal odds of every country, otherwise it's too commonly USA - no fun!
	return withState(choice(playerBioInfo.frequencies)[0]);
};

const getRandomInjury = () => {
	return player.injury(DEFAULT_LEVEL);
};

const getRandomJerseyNumber = async ({
	pid,
	pos,
	tid,
}: {
	pid: number | undefined;
	pos: string;
	tid: number;
}) => {
	const jerseyNumber = await player.genJerseyNumber(
		{
			pid,
			tid,
			ratings: [
				{
					pos,
				},
			],
			stats: [],
		},
		undefined,
		undefined,
		true,
	);

	return jerseyNumber;
};

const getRandomName = async (country: string) => {
	const { firstName, lastName } = await player.name(
		helpers.getCountry(country),
	);
	return { firstName, lastName };
};

const getRandomRatings = async ({
	age,
	pos,
}: {
	age: number;
	pos: string | undefined;
}) => {
	// 100 tries to find a matching position
	let p;
	for (let i = 0; i < 100; i++) {
		p = player.generate(
			PLAYER.UNDRAFTED,
			19,
			g.get("season"),
			false,
			g.get("numActiveTeams") / 2,
		);
		if (p.ratings[0].pos === pos || pos === undefined) {
			break;
		}
	}
	assertDefined(p);

	await player.develop(p, age - 19);

	const ratings: Record<string, unknown> = {};
	for (const key of RATINGS) {
		ratings[key] = (p.ratings[0] as any)[key];
	}
	if (pos === undefined) {
		ratings.pos = p.ratings[0].pos;
	}
	return {
		hgt: p.hgt,
		ratings,
	};
};

const getOffers = async (
	userPids: number[],
	userDpids: number[],
	lookingFor: LookingFor,
) => {
	const teams = await idb.cache.teams.getAll();
	const tids = orderBy(
		teams.filter((t) => !t.disabled),
		["region", "name", "tid"],
	).map((t) => t.tid);
	const offers = [];

	const valueChangeCalculator = new ValueChangeCalculator();

	for (const tid of tids) {
		const teams: TradeTeams = [
			{
				tid: g.get("userTid"),
				pids: userPids,
				pidsExcluded: [],
				dpids: userDpids,
				dpidsExcluded: [],
			},
			{
				tid,
				pids: [],
				pidsExcluded: [],
				dpids: [],
				dpidsExcluded: [],
			},
		];

		if (tid !== g.get("userTid")) {
			// Repaired like AI trade offers (salary filler, no expensive single players), and dropped if it still breaks the cap or
			// roster rules, so the Trading Block only shows offers that can actually be accepted
			const teams2 = await makeAiOfferWork(
				teams,
				valueChangeCalculator,
				4 + userPids.length + userDpids.length,
				{ lookingFor, pickConditions: false },
			);

			if (teams2) {
				offers.push(teams2);
			}
		}
	}

	return offers;
};

export const augmentOffers = async (offers: TradeTeams[]) => {
	if (offers.length === 0) {
		return [];
	}

	const teams = await team.getFormattedAll({
		attrs: ["abbrev", "region", "name", "strategy", "tid"],
		seasonAttrs: ["won", "lost", "tied", "otl"],
		season: g.get("season"),
		addDummySeason: true,
	});
	const teamsByTid = groupByUnique(teams, "tid");
	const stats = bySport({
		baseball: ["gp", "keyStats", "war"],
		basketball: ["gp", "min", "pts", "trb", "ast", "per"],
		football: ["gp", "keyStats", "av"],
		hockey: ["gp", "keyStats", "ops", "dps", "ps"],
	} as const);
	// Archetypes: the user's roster needs each player offered fills ("Fills a need")
	const findNeeds = await getNeedsFinder();

	// Take the pids and dpids in each offer and get the info needed to display the offer
	return Promise.all(
		offers.map(async (offerRaw) => {
			const tid = offerRaw[1].tid;
			const t = teamsByTid[tid];
			if (!t) {
				throw new Error("No team found");
			}

			const formatPicks = async (
				tid: number,
				dpids: number[],
				pickConditions?: TradePickCondition[],
			) => {
				let picks = await idb.merged.draftPicks.getAll({ tid });
				picks = picks.filter((dp) => dpids.includes(dp.dpid));

				return await Promise.all(
					picks.map(async (dp) => {
						let desc = await helpers.pickDesc(dp, "short");
						// AI offers can give picks with a new protection or only swap rights
						const condition = pickConditions?.find((c) => c.dpid === dp.dpid);
						if (condition) {
							desc += ` (${conditionSpecText(condition)})`;
						}
						return {
							...dp,
							desc,
						};
					}),
				);
			};

			const formatPlayers = async (tid: number, pids: number[]) => {
				let playersAll = await idb.cache.players.indexGetAll(
					"playersByTid",
					tid,
				);
				playersAll = playersAll.filter(
					(p) => pids.includes(p.pid) && !isUntradable(p).untradable,
				);
				const rawByPid = new Map(playersAll.map((p) => [p.pid, p]));
				return addFirstNameShort(
					await player.formatAll(playersAll, {
						attrs: [
							"pid",
							"firstName",
							"lastName",
							"age",
							"contract",
							"injury",
							"jerseyNumber",
							"draft",
						],
						ratings: ["ovr", "pot", "skills", "badges", "pos"],
						stats,
						season: g.get("season"),
						tid,
						showNoStats: true,
						showRookies: true,
						fuzz: true,
					}),
				).map((p) => {
					const raw = rawByPid.get(p.pid);
					const fillsNeeds = findNeeds && raw ? findNeeds(raw) : [];
					return {
						...p,
						fillsNeeds: fillsNeeds.length > 0 ? fillsNeeds : undefined,
					};
				});
			};

			const payroll = await team.getPayroll(tid);
			return {
				tid,
				strategy: t.strategy,
				won: t.seasonAttrs.won,
				lost: t.seasonAttrs.lost,
				tied: t.seasonAttrs.tied,
				otl: t.seasonAttrs.otl,
				pids: offerRaw[1].pids,
				dpids: offerRaw[1].dpids,
				pidsUser: offerRaw[0].pids,
				dpidsUser: offerRaw[0].dpids,
				payroll,
				pickConditions: offerRaw[1].pickConditions,
				pickConditionsUser: offerRaw[0].pickConditions,
				picks: await formatPicks(
					tid,
					offerRaw[1].dpids,
					offerRaw[1].pickConditions,
				),
				players: await formatPlayers(tid, offerRaw[1].pids),
				picksUser: await formatPicks(
					g.get("userTid"),
					offerRaw[0].dpids,
					offerRaw[0].pickConditions,
				),
				playersUser: await formatPlayers(g.get("userTid"), offerRaw[0].pids),
				summary: await getSummary(offerRaw),
			};
		}),
	);
};

const toConciseLookingFor = (lookingForState: LookingForState) => {
	const output = {
		positions: new Set<string>(),
		skills: new Set<string>(),
		draftPicks: lookingForState.assets.draftPicks!,
		prospects: lookingForState.assets.prospects!,
		bestCurrentPlayers: lookingForState.assets.bestCurrentPlayers!,
	};

	for (const category of ["positions", "skills"] as const) {
		for (const [key, value] of Object.entries(lookingForState[category])) {
			if (value) {
				output[category].add(key);
			}
		}
	}

	return output;
};

const getTradingBlockOffers = async ({
	pids,
	dpids,
	lookingFor,
}: {
	pids: number[];
	dpids: number[];
	lookingFor: LookingForState;
}) => {
	let offers = await getOffers(pids, dpids, toConciseLookingFor(lookingFor));

	let saveLookingFor;
	let positionAndNotDraftPicks = false;
	let draftPicksAndNothingElse = lookingFor.assets.draftPicks;
	for (const [type, obj] of helpers.entries(lookingFor)) {
		for (const [key, value] of Object.entries(obj)) {
			if (value) {
				saveLookingFor = true;

				if (!lookingFor.assets.draftPicks && type === "positions") {
					positionAndNotDraftPicks = true;
				}

				if (
					draftPicksAndNothingElse &&
					(type !== "assets" || key !== "draftPicks")
				) {
					draftPicksAndNothingElse = false;
				}
			}
		}
	}

	// If we're looking for a position and not draft picks, only keep offers that include that position
	if (positionAndNotDraftPicks) {
		offers = offers.filter((offer) => {
			return offer[1].pids.length > 0;
		});
	}

	// If we're looking for draft picks and nothing else, only keep offers that include picks
	if (draftPicksAndNothingElse) {
		offers = offers.filter((offer) => {
			return offer[1].dpids.length > 0;
		});
	}

	const savedTradingBlock = {
		rid: 0 as const,
		dpids,
		pids,
		tid: g.get("userTid"),
		offers: offers.map((offer) => {
			return {
				dpids: offer[1].dpids,
				pids: offer[1].pids,
				tid: offer[1].tid,
			};
		}),
		lookingFor: saveLookingFor ? lookingFor : undefined,
	};
	await idb.cache.savedTradingBlock.put(savedTradingBlock);

	return augmentOffers(offers);
};

const ping = () => {
	return;
};

const generateCollegeStats = async ({
	draftYear,
	seed,
}: {
	draftYear: number;
	seed: string;
}) => {
	const output = await draft.generateCollegeStats({ draftYear, seed });
	await toUI("realtimeUpdate", [["playerMovement"]]);
	return output;
};

const scoutProspect = async ({
	pid,
	type,
}: {
	pid: number;
	type: "scout" | "workout";
}) => {
	const output = await scouting.scoutProspect(pid, type);
	await toUI("realtimeUpdate", [["playerMovement"]]);
	return output;
};

const updateDraftBoard = async (
	entries: {
		pid: number;
		rank?: number;
		tier?: number;
		note?: string;
		// Scouting Director & Regions: keep him where he is when the Director updates the board (undefined: unchanged)
		locked?: boolean;
	}[],
) => {
	for (const { pid, rank, tier, note, locked } of entries) {
		const p = await idb.cache.players.get(pid);
		if (!p) {
			continue;
		}
		const lock = (locked ?? p.draftBoard?.locked) && rank !== undefined;
		const entry = {
			rank,
			tier,
			note: note || undefined,
			...(lock ? { locked: true } : {}),
		};
		if (
			entry.rank === undefined &&
			entry.tier === undefined &&
			entry.note === undefined
		) {
			delete p.draftBoard;
		} else {
			p.draftBoard = entry;
		}
		await idb.cache.players.put(p);
	}
	await toUI("realtimeUpdate", [["playerMovement"]]);
};

// The last mock draft, so leaving and returning to the page shows the same draft: a new one is drawn only when the
// user presses Rerun (or the first time for this league, season and phase)
let lastMockDraft:
	| {
			key: string;
			result: Awaited<ReturnType<typeof getMockDraft>>;
	  }
	| undefined;
const runMockDraft = async (rerun?: boolean) => {
	if (!featureOn("mockDraft")) {
		throw new Error("Mock Draft is turned off");
	}
	const key = `${g.get("lid")}|${g.get("season")}|${g.get("phase")}`;
	if (!rerun && lastMockDraft?.key === key) {
		return lastMockDraft.result;
	}
	const result = await getMockDraft();
	lastMockDraft = { key, result };
	return result;
};

const getProProjections = (pids: number[]) => {
	if (!featureOn("mockDraft")) {
		return Promise.resolve(
			{} as Awaited<ReturnType<typeof getProProjectionsCore>>,
		);
	}
	return getProProjectionsCore(pids);
};

const getDraftDayInfo = async (otherTid: number | undefined) => {
	const boards = await draftDay.getAITeamBoards();
	// The first team that isn't one of the user's (those are listed in spectator mode and auto play, see getAITeamBoards)
	const tid = otherTid ?? boards.find((b) => !b.user)?.tid;
	return {
		boards,
		trade: tid !== undefined ? await draftDay.getDraftDayTrade(tid) : undefined,
	};
};

const getDraftPickValueChart = async () =>
	await draftNightTrades.getPickValueChart();

const getDraftNightOffers = async (shopDpid: number | undefined) =>
	await draftNightTrades.getDraftNightOffers(shopDpid);

const declineDraftNightOffer = (key: string) => {
	draftNightTrades.declineDraftNightOffer(key);
};

const acceptDraftNightOffer = async (teams: TradeTeams) => {
	const result = await draftNightTrades.acceptDraftNightOffer(teams);
	let undoKey;
	if (result.accepted && result.undo) {
		undoKey = local.undoLog.add(result.undo, [
			"advanceDay",
			"leagueChange",
			"newPhase",
		]);
	}
	await toUI("realtimeUpdate", [["playerMovement"]]);
	return { accepted: result.accepted, message: result.message, undoKey };
};

const setDraftBoardAutoDraft = async (draftBoardAutoDraft: boolean) => {
	await league.setGameAttributes({ draftBoardAutoDraft });
	await toUI("realtimeUpdate", [["gameAttributes"]]);
};

const generateCollegeStatsAllClasses = async (options: {
	seed: string;
	onlyMissing: boolean;
}) => {
	const output = await draft.generateCollegeStatsAllClasses(options);
	await toUI("realtimeUpdate", [["playerMovement"]]);
	return output;
};

const staffAction = async (
	action: (
		| {
				type: "hire";
				cid: number;
				role: CoachRole;
				years: number;
				// Coach Market & Succession
				premium?: number;
				match?: boolean;
		  }
		| { type: "fire"; cid: number }
		| { type: "extend"; cid: number; years: number }
		// Coach Market & Succession
		| { type: "interview"; cid: number; role: CoachRole }
		| { type: "walkAway"; cid: number }
		| { type: "setHeir"; cid: number | null }
		| { type: "promoteHeir" }
		| { type: "interim"; cid: number; keep: boolean; years: number }
	) & {
		// The Staff page's team: in multi-team mode it can be any of the user's
		// teams, not only the active one. Without it, the active team.
		tid?: number;
	},
) => {
	const tid = action.tid ?? g.get("userTid");
	if (!g.get("userTids").includes(tid) || g.get("spectator")) {
		throw new Error("You can only manage the staff of your own teams.");
	}
	let buyout;
	let offer;
	if (action.type === "hire") {
		offer = (await staff.userHire({ ...action, tid }))?.offer;
	} else if (action.type === "fire") {
		buyout = await staff.userFire({ cid: action.cid, tid });
	} else if (action.type === "extend") {
		await staff.userExtend({ ...action, tid });
	} else if (action.type === "interview") {
		await staff.interviewCoach({ tid, cid: action.cid, role: action.role });
	} else if (action.type === "walkAway") {
		await staff.walkAway(tid, action.cid);
	} else if (action.type === "setHeir") {
		await staff.setHeir(tid, action.cid);
	} else if (action.type === "promoteHeir") {
		if (!(await staff.promoteHeir(tid))) {
			throw new Error(
				"No associate head coach to promote, or the job is not open.",
			);
		}
		await staff.syncAllBudgets();
	} else {
		await staff.userInterimDecision({ ...action, tid });
		await staff.syncAllBudgets();
	}
	await toUI("realtimeUpdate", [["staff", "teamFinances"]]);
	return { buyout, offer };
};

// Scouting Director & Regions / Coaching Staff Depth (Staff Report, Scouting Department, Draft Board)
const staffDepthAction = async (
	action:
		| {
				type: "settings";
				settings: Parameters<typeof staffDepthActions.setStaffDepthSettings>[0];
		  }
		| { type: "devOverride"; pid: number; focus: FocusKey | null }
		| { type: "scoutRegion"; scoutId: number; region: ScoutRegion }
		| { type: "apply"; action: SuggestionAction; suggestionId?: string }
		| { type: "dismiss"; id: string }
		| { type: "dismissRec"; id: string; undo?: boolean }
		| { type: "boardLock"; pid: number; locked: boolean }
		| { type: "manageScout"; scoutId: number; what: "promote" | "fire" },
): Promise<string | undefined> => {
	// A sentence for the confirmation toast (accepting a recommendation or approving a proposal)
	let message: string | undefined;
	if (action.type === "settings") {
		await staffDepthActions.setStaffDepthSettings(action.settings);
	} else if (action.type === "devOverride") {
		await staffDepthActions.setDevOverride(action.pid, action.focus);
	} else if (action.type === "scoutRegion") {
		await staffDepthActions.setScoutRegion(action.scoutId, action.region);
	} else if (action.type === "apply") {
		message = await staffDepthActions.applyStaffAction(
			action.action,
			action.suggestionId,
		);
	} else if (action.type === "dismiss") {
		await staffDepthActions.dismissStaffSuggestion(action.id);
	} else if (action.type === "dismissRec") {
		await staffDepthActions.dismissStaffRecommendation(action.id, action.undo);
	} else if (action.type === "manageScout") {
		message = await staffDepthActions.manageScout(action.scoutId, action.what);
	} else {
		await staffDepthActions.setDraftBoardLock(action.pid, action.locked);
	}
	await toUI("realtimeUpdate", [
		["staff", "teamFinances", "playerMovement", "gameAttributes", "watchList"],
	]);
	return message;
};

// Offensive Emphasis (Offense tab): the user's dials, mode, or accepting the coach's suggestion
const offEmphasisAction = async (
	action: Parameters<typeof offEmphasis.setOffEmphasis>[0],
) => {
	// (the coach sets the dials while the AI runs the team, ensureTeamEmphasis)
	if (g.get("spectator")) {
		throw new Error("The AI controls your team in spectator mode");
	}
	await offEmphasis.setOffEmphasis(action);
	// (a setting the user just chose: kept even if the tab closes right away)
	await idb.cache.flush();
	await toUI("realtimeUpdate", [["staff", "team"]]);
};

const removeCollegeStats = async (draftYear: number) => {
	const output = await draft.removeCollegeStats(draftYear);
	await toUI("realtimeUpdate", [["playerMovement"]]);
	return output;
};

const idbCacheFlush = async () => {
	await idb.cache.flush();
};

// Contracts from the league a player was exported from, shifted by seasonOffset, and only for seasons before the current season. Teams in the other league aren't the same as teams here, so they're unknown.
const getImportedContractHistory = (
	p: any,
	seasonOffset: number,
	currentSeason: number,
): Contract[] => {
	let contracts: Contract[];
	if (p.contracts) {
		contracts = p.contracts.map((contract: ContractInput) =>
			fillContractDefaults(helpers.deepCopy(contract)),
		);
		for (const contract of contracts) {
			contract.start += seasonOffset;
			if (contract.endedEarly) {
				contract.endedEarly.season += seasonOffset;
			}
			for (const payment of contract.payments) {
				payment.season += seasonOffset;
			}
		}
	} else if (p.salaries) {
		// Legacy format, from before p.contracts
		contracts = convertLegacyContracts({
			p: {
				draft: p.draft,
				retiredYear: Infinity,
				salaries: p.salaries.map((row: any) => ({
					...row,
					season: row.season + seasonOffset,
				})),
				tid: PLAYER.FREE_AGENT,
			},
			leagueState: {
				fractionCurrentSeasonPaid: 0,
				phase: PHASE.PRESEASON,
				season: currentSeason,
			},
			releasedPlayers: [],
			releaseEvents: [],
			signingEvents: [],
		}).contracts;
	} else {
		contracts = [];
	}

	const output: Contract[] = [];
	for (const contract of contracts) {
		const numPastSeasons = currentSeason - contract.start;
		if (numPastSeasons <= 0) {
			continue;
		}
		contract.amounts = contract.amounts.slice(0, numPastSeasons);
		contract.payments = contract.payments
			.filter((payment) => payment.season < currentSeason)
			.map((payment) => ({
				...payment,
				tid: PLAYER.DOES_NOT_EXIST,
			}));
		// Event is in a different league
		delete contract.eid;
		// Not owed by any team in this league
		if (contract.endedEarly?.reason === "released") {
			delete contract.endedEarly.tid;
		}
		output.push(contract);
	}

	return output;
};

const importPlayers = async ({
	includeStats,
	leagueFileVersion,
	players,
}: {
	includeStats: boolean;
	leagueFileVersion: number | undefined;
	players: {
		p: any;
		contractAmount: string;
		contractExp: string;
		draftYear: string;
		season: number;
		seasonOffset: number;
		tid: number;
	}[];
}) => {
	const currentSeason = g.get("season");
	const currentPhase = g.get("phase");

	for (const {
		p,
		contractAmount,
		contractExp,
		draftYear,
		season,
		seasonOffset,
		tid,
	} of players) {
		const stats = (p.stats && includeStats ? p.stats : []) as any[];
		for (const row of stats) {
			// Not worth trying to match up tids - even with srID it's not the same league so those aren't actually the same teams
			row.tid = PLAYER.DOES_NOT_EXIST;
		}

		const newContract: FlatContractInfo = {
			amount: helpers.roundContract(
				helpers.localeParseFloat(contractAmount) * 1000,
			),
			exp: Number.parseInt(contractExp),
		};

		const p2 = {
			born: p.born,
			college: p.college,
			contractDemand: newContract,
			contracts: [] as Contract[],
			draft: {
				...p.draft,
				round: 0,
				pick: 0,
				tid: -1,
				originalTid: -1,
			},
			face: p.face,
			firstName: p.firstName,
			hgt: p.hgt,
			imgURL: p.imgURL,
			injuries: p.injuries ?? [],
			lastName: p.lastName,
			ratings: p.ratings,
			srID: p.srID,
			stats,
			tid,
			transactions: [
				{
					season: currentSeason,
					phase: currentPhase,
					tid,
					type: "import",
				},
			],
			weight: p.weight,

			// Particularly important because stats are ignored, so jersey number is lost without this
			jerseyNumber: p.stats?.at(-1)?.jerseyNumber ?? p.jerseyNumber,
		};

		if (p.customMoodItems) {
			(p2 as any).customMoodItems = p.customMoodItems;
		}
		if (p.noteBool) {
			(p2 as any).note = p.note;
			(p2 as any).noteBool = p.noteBool;
		}
		if (p.real) {
			(p2 as any).real = p.real;
		}
		// Who he is, not where he played: his personality traits (otherwise new ones would be rolled from this league's seed and
		// his new pid) and the build Regenerate Ratings gave him. ensureTraits repairs bad values when the league loads them.
		if (p.traits && typeof p.traits === "object") {
			(p2 as any).traits = p.traits;
		}
		// and his hidden trajectory (aging curve), which would otherwise come from his new pid
		if (isTrajectorySeed(p.trajectorySeed)) {
			(p2 as any).trajectorySeed = p.trajectorySeed;
		}
		if (p.ratingsBuild && typeof p.ratingsBuild === "object") {
			(p2 as any).ratingsBuild = p.ratingsBuild;
		}
		// His archetype history goes with his ratings history (same season shift and filter below)
		if (Array.isArray(p.archetypes)) {
			(p2 as any).archetypes = p.archetypes.filter(
				(row: any) => row && typeof row.season === "number",
			);
		}

		// Only add injury if the season wasn't chaned by the user. These variables copied from ImportPlayers init
		const exportedSeason: number | undefined =
			typeof p.exportedSeason === "number" ? p.exportedSeason : undefined;
		const season2 =
			(exportedSeason !== undefined
				? p.exportedSeason
				: p.ratings.at(-1).season) + seasonOffset;
		if (season === season2) {
			(p2 as any).injury = p.injury;
		}

		const adjustAndFilter = (
			key: "injuries" | "ratings" | "stats",
			seasonOffset: number,
			draftProspect: boolean,
		) => {
			for (const row of p2[key]) {
				row.season += seasonOffset;
			}

			let offset = 0;
			if (!draftProspect) {
				if (key === "injuries" && currentPhase < PHASE.REGULAR_SEASON) {
					// No injuries from current season, if current season has not started yet
					offset = -1;
				} else if (key === "stats" && currentPhase <= PHASE.PLAYOFFS) {
					// Don't include current season stats if the season has not started yet. Might be good to separate playoff stats and non-playoff stats and use differnet phase cutoffs, but whatever.
					offset = -1;
				}
			}

			p2[key] = p2[key].filter(
				(row: any) => row.season <= currentSeason + offset,
			);
		};

		if (tid === PLAYER.UNDRAFTED) {
			const draftYearInt = Number.parseInt(draftYear);
			if (
				Number.isNaN(draftYearInt) ||
				draftYearInt < currentSeason ||
				(currentPhase > PHASE.DRAFT && draftYearInt === currentSeason)
			) {
				throw new Error("Invalid draft year");
			}

			const ratingsSeason = season - seasonOffset;
			const ageAtDraft = ratingsSeason - p2.born.year;

			p2.draft.year = draftYearInt;
			p2.born.year = draftYearInt - ageAtDraft;

			const ratings = p2.ratings.find(
				(row: any) => row.season === ratingsSeason,
			);
			if (!ratings) {
				throw new Error(
					`Ratings not found for player ${p.pid} in season ${ratingsSeason}`,
				);
			}

			p2.injuries = [];
			p2.ratings = [ratings];
			adjustAndFilter("stats", currentSeason - ratingsSeason, true);
			ratings.season = p2.draft.year;
			// A prospect again: his archetype is read from these ratings when the league needs it
			delete (p2 as any).archetypes;
		} else {
			// How many seasons to adjust player to bring him aligned with current season, as an active player at the selected age
			const seasonOffset2 = currentSeason - (season - seasonOffset);

			p2.born.year += seasonOffset2;
			p2.draft.year += seasonOffset2;

			adjustAndFilter("injuries", seasonOffset2, false);
			adjustAndFilter("ratings", seasonOffset2, false);
			adjustAndFilter("stats", seasonOffset2, false);
			// His folded career tracking (Keep Career Tracking for Retired Players) goes with his stats, if all of its seasons are kept
			if (
				includeStats &&
				p.advCareer &&
				typeof p.advCareer.from === "number" &&
				typeof p.advCareer.to === "number"
			) {
				const advCareer = {
					...p.advCareer,
					from: p.advCareer.from + seasonOffset2,
					to: p.advCareer.to + seasonOffset2,
				};
				const lastStatsSeason =
					currentSeason + (currentPhase <= PHASE.PLAYOFFS ? -1 : 0);
				if (advCareer.to <= lastStatsSeason) {
					(p2 as any).advCareer = advCareer;
				}
			}
			const archetypes: { season: number }[] | undefined = (p2 as any)
				.archetypes;
			if (archetypes) {
				for (const row of archetypes) {
					row.season += seasonOffset2;
				}
				(p2 as any).archetypes = archetypes.filter(
					(row) => row.season <= currentSeason,
				);
			}

			p2.contracts = getImportedContractHistory(
				p,
				seasonOffset2,
				currentSeason,
			);
		}

		// Players on a team sign the contract entered when importing
		if (tid >= 0) {
			addContract(
				p2,
				createContract({
					contract: newContract,
					type: "unknown",
				}),
			);
		}

		const p3 = await player.augmentPartialPlayer(
			p2,
			DEFAULT_LEVEL,
			leagueFileVersion,
		);
		if (p3.jerseyNumber !== undefined && g.get("phase") <= PHASE.PLAYOFFS) {
			// Make sure there is no conflict with the team we're importing to
			player.setJerseyNumber(p3, await player.genJerseyNumber(p3));
		}
		await player.updateValues(p3);

		await idb.cache.players.put(p3);

		// 2K badges against this season's cutoffs (otherwise none until the next preseason)
		await refreshTieredBadgesFor(p3 as Player);
	}

	await toUI("realtimeUpdate", [["playerMovement"]]);
};

const importPlayersGetReal = async (param: unknown, conditions: Conditions) => {
	const basketball = await loadData();
	const groupedRatings = Map.groupBy(basketball.ratings, (row) => row.slug);

	const formatPlayer = await formatPlayerFactory(
		basketball,
		{
			type: "real",
			season: REAL_PLAYERS_INFO!.MAX_SEASON,
			phase: g.get("phase"),
			randomDebuts: false,
			randomDebutsKeepCurrent: false,
			realDraftRatings: g.get("realDraftRatings") ?? DEFAULT_REAL_DRAFT_RATINGS,
			realStats: "all", // Maybe should default to "none" on mobile, but then I'd need a UI to change it, and most people probably want "all"  if they are using this feature
			includePlayers: true,
		},
		REAL_PLAYERS_INFO!.MAX_SEASON,
		[],
		-1,
	);

	// Default contract when importing, can be changed in the UI
	const contract = {
		exp: g.get("season") + 2,
		amount: helpers.roundContract(
			Math.sqrt(g.get("minContract") * g.get("maxContract")),
		),
	};

	const { realPlayerPhotos } = await getRealTeamPlayerData(
		{ fileHasPlayers: true, fileHasTeams: false },
		conditions,
	);

	const players = [];
	for (const ratings of groupedRatings.values()) {
		const p = formatPlayer(ratings);
		applyRealPlayerPhotos(realPlayerPhotos, p);
		// Real players have contract history, which is kept. The contract demand is the default contract in the UI.
		const contractDemand = { ...contract };
		p.contractDemand = contractDemand;

		const p2 = await player.augmentPartialPlayer(
			p,
			DEFAULT_LEVEL,
			LEAGUE_DATABASE_VERSION,
		);

		// contractDemand is already on p2, but TypeScript doesn't know unless we are explicit
		players.push({ ...p2, contractDemand });
	}

	return players;
};

const makeItWorkMultiTeamTrade = (multiTeamTrade: MultiTeamTrade) => {
	return makeItWorkMulti(multiTeamTrade, g.get("userTid"));
};

const evaluateMultiTeamTrade = (multiTeamTrade: MultiTeamTrade) => {
	return evaluateMulti(multiTeamTrade, g.get("userTid"));
};

const proposeMultiTeamTrade = async ({
	forceTrade,
	multiTeamTrade,
}: {
	forceTrade: boolean;
	multiTeamTrade: MultiTeamTrade;
}) => {
	const { undo, ...result } = await proposeMulti(multiTeamTrade, forceTrade);

	let undoKey;
	if (undo) {
		undoKey = local.undoLog.add(undo, [
			"advanceDay",
			"leagueChange",
			"newPhase",
		]);
	}
	await toUI("realtimeUpdate", []);

	return { ...result, undoKey };
};

const dismissAiTradeOffer = async (id: number) => {
	await dismissAiOffer(id);
	await toUI("realtimeUpdate", [["gameAttributes"]]);
};

const acceptAiTradeOffer = async (id: number) => {
	const result = await acceptAiOffer(id);
	let undoKey;
	if (result.accepted && result.undo) {
		undoKey = local.undoLog.add(result.undo, [
			"advanceDay",
			"leagueChange",
			"newPhase",
		]);
	}
	await toUI("realtimeUpdate", [["gameAttributes", "playerMovement"]]);
	return { accepted: result.accepted, message: result.message, undoKey };
};

const requestAiTradeOffers = async ({
	pids,
	dpids,
}: {
	pids: number[];
	dpids: number[];
}) => {
	const count = await requestAiOffers(pids, dpids);
	await toUI("realtimeUpdate", [["gameAttributes"]]);
	return count;
};

// Dashboard card: rumors about the user's team first, then the latest from around the league
const getRumorsCard = () => {
	if (!featureOn("rumors")) {
		return [];
	}
	const userTid = g.get("userTid");
	const season = g.get("season");
	const items = getRumorState()
		.items.filter(
			(r) =>
				r.season === season ||
				r.status === "open" ||
				r.resolved?.season === season,
		)
		.toReversed();
	const mine = items
		.filter((r) => r.user || r.tids.includes(userTid) || r.fromTid === userTid)
		.slice(0, 4)
		.map((r) => ({ ...r, user: true as const }));
	const others = items
		.filter((r) => !mine.some((row) => row.rid === r.rid))
		.slice(0, Math.max(0, 5 - mine.length))
		.map((r) => ({ ...r, user: undefined }));
	return [...mine, ...others];
};

const incrementTradeProposalsSeed = async () => {
	await league.setGameAttributes({
		tradeProposalsSeed: g.get("tradeProposalsSeed") + 1,
	});

	await toUI("realtimeUpdate", [["g.tradeProposalsSeed"]]);
};

let initRan = false;
const init = async (inputEnv: Env, conditions: Conditions) => {
	Object.assign(env, inputEnv);

	// Kind of hacky, only run this for the first host tab
	if (!initRan) {
		initRan = true;
		checkNaNs();

		// Account and changes checks can be async
		(async () => {
			// Account check needs to complete before initAds, though
			await checkAccount(conditions);
			await toUI("initAds", ["accountChecked"], conditions);

			// This might make another HTTP request, and is less urgent than ads
			await checkChanges(conditions);
		})();
	} else {
		// No need to run checkAccount and make another HTTP request
		await toUI("updateLocal", [
			{
				gold: local.goldUntil < Infinity && isGoldActive(local.goldUntil),
				email: local.email,
				username: local.username,
			},
		]);

		(async () => {
			await toUI("initAds", ["accountChecked"], conditions);
		})();
	}

	// Send options and current state to all new tabs
	const options = (await getMetaAttribute("options")) ?? {};
	const keyboardShortcuts = await getMetaAttribute("keyboardShortcuts");
	await toUI(
		"updateLocal",
		[
			{
				fullNames: options.fullNames,
				gameSimInProgress: lock.get("gameSim"),
				keyboardShortcuts,
				units: options.units,
				workerBusy: lock.isWorkerBusy(),
			},
		],
		conditions,
	);
};

const initGold = async () => {
	await toUI("initGold", []);
};

const loadRetiredPlayers = async () => {
	const playerNames = await idb.merged.players.getAll(undefined, {
		map: formatPlayerRelativesList,
	});

	return finalizePlayersRelativesList(playerNames);
};

const lockSet = async ([name, value]: [LockName, boolean]) => {
	await lock.set(name, value);
};

const ovr = ({
	ratings,
	pos,
}: {
	ratings: MinimalPlayerRatings;
	pos: string;
}) => {
	return player.ovr(ratings, pos);
};

const ratingsStatsPopoverInfo = async ({
	pid,
	season,
}: {
	pid: number;
	season?: number;
}) => {
	const blankObj = {
		abbrev: undefined,
		archetype: undefined,
		archetypeEvidence: undefined,
		age: undefined,
		jerseyNumber: undefined,
		name: undefined,
		note: undefined,
		ratings: undefined,
		stats: undefined,
		tid: undefined,
		type: undefined,
	};

	if (Number.isNaN(pid) || typeof pid !== "number") {
		return blankObj;
	}

	let p;
	let eightyTwoZeroDraftPlayer = false;
	if (local.exhibitionGamePlayers) {
		p = local.exhibitionGamePlayers[pid];
	} else if (local.liveSimRatingsStatsPopoverPlayers) {
		p = local.liveSimRatingsStatsPopoverPlayers[pid];
	} else {
		p = getEightyTwoZeroDraftPlayer(pid);
		eightyTwoZeroDraftPlayer = p !== undefined;
	}

	if (!p) {
		p = await idb.merged.players.get(pid);
	}

	if (!p) {
		return blankObj;
	}

	const currentSeason = g.get("season");

	let actualSeason: number | undefined;
	let draftProspect = false;
	if (
		(local.exhibitionGamePlayers || eightyTwoZeroDraftPlayer) &&
		p.stats.length > 0
	) {
		actualSeason = p.stats.at(-1)!.season;
	} else {
		if (season !== undefined) {
			// For draft prospects, show their draft season, otherwise they will be skipped due to not having ratings in g.get("season")
			actualSeason = p.draft.year > season ? p.draft.year : season;
		} else {
			actualSeason =
				p.draft.year > currentSeason ? p.draft.year : currentSeason;
		}

		// If player has no stats that season and is not a draft prospect, show career stats
		if (
			p.draft.year < actualSeason &&
			!p.ratings.some((row) => row.season === actualSeason)
		) {
			actualSeason = undefined;
		}

		if (p.draft.year === actualSeason) {
			draftProspect = true;
			actualSeason = undefined;
		}
	}

	const stats = bySport({
		baseball: ["keyStats"],
		basketball: [
			"pts",
			"trb",
			"ast",
			"blk",
			"stl",
			"tov",
			"min",
			"per",
			"ewa",
			"tsp",
			"tpar",
			"ftr",
			"fgp",
			"tpp",
			"ftp",
		],
		football: ["keyStats"],
		hockey: ["keyStatsWithGoalieGP"],
	} as const);

	const includeAbbrev =
		!local.exhibitionGamePlayers && !eightyTwoZeroDraftPlayer;
	const attrs = [
		"name",
		"jerseyNumber",
		"tid",
		"age",
		"note",
		...(includeAbbrev ? (["abbrev"] as const) : []),
	] as const;
	const ratings = [
		"pos",
		"ovr",
		"pot",
		"season",
		"tid",
		...ratingsKeysForView(RATINGS),
		...(__SPORT === "basketball" ? (["sub"] as const) : []),
		...(includeAbbrev ? (["abbrev"] as const) : []),
	] as const;

	const formatOptions = {
		attrs,
		ratings,
		stats: ["tid", "season", "playoffs", ...stats],
		showNoStats: true,
		showRetired: true,
		oldStats: true,
		fuzz: true,
	} as const;

	let info;
	if (actualSeason === undefined) {
		// Career stats
		const p2 = await player.format(p, formatOptions);
		if (!p2) {
			return blankObj;
		}

		const { careerStats, ratings: allRatings, stats: allStats, ...rest } = p2;

		// Draft prospect ratings, or peak ratings
		const ratingsRow = draftProspect
			? allRatings[0]
			: (maxBy(allRatings, (row) => row.ovr) ?? last(allRatings));

		info = {
			...rest,
			age: ratingsRow.season - p.born.year,
			ratingsRow,
			statsRow: careerStats,
		};
	} else {
		const p2 = await player.format(p, {
			...formatOptions,
			season: actualSeason,
		});
		if (!p2) {
			return blankObj;
		}

		const { ratings: ratingsRow, stats: statsRow, ...rest } = p2;
		info = {
			...rest,
			ratingsRow,
			statsRow,
		};
	}

	// abbrev and tid in ratings/stats are only used to determine the team for past seasons, so remove them from the output
	const {
		abbrev: ratingsAbbrev,
		tid: ratingsTid,
		...ratingsOutput
	} = info.ratingsRow;
	const {
		playoffs: statsPlayoffs,
		season: statsSeason,
		tid: statsTid,
		...statsOutput
	} = info.statsRow;
	const {
		ratingsRow,
		statsRow,
		abbrev: currentAbbrev,
		tid: currentTid,
		...rest
	} = info;

	let abbrev: string | undefined = currentAbbrev;
	let tid: number | undefined = currentTid;
	if (
		!eightyTwoZeroDraftPlayer &&
		(actualSeason === undefined || actualSeason < currentSeason)
	) {
		abbrev = ratingsAbbrev;
		tid = ratingsTid;
	}

	let type: "career" | "current" | "draft" | number;
	if (draftProspect) {
		type = "draft";
	} else if (actualSeason === undefined) {
		type = "career";
	} else if (actualSeason >= currentSeason) {
		type = "current";
	} else {
		type = actualSeason;
	}
	// Same ratings as the player page: with sub-ratings, the expanded splits they cover (shooting, defense, rebounding, ball security) are
	// shown through the subs there, so the popover shows the base ratings (defensive IQ as "Def", rebounding) instead of the old splits
	const { sub, ...ratingsBase } = ratingsOutput as typeof ratingsOutput & {
		sub?: unknown;
	};
	const hasSub = Array.isArray(sub);
	if (hasSub) {
		for (const key of ["csh", "dsh", "bsc", "oreb", "dreb", "pdef", "idef"]) {
			delete (ratingsBase as Record<string, unknown>)[key];
		}
	}
	// The player's archetype, as on his player page (basketball, Archetypes on)
	let archetype: string | undefined;
	// audit L1 2061: the ratings behind each word, as the user sees them (shown on hover)
	let archetypeEvidence: string[] | undefined;
	if (
		__SPORT === "basketball" &&
		!local.exhibitionGamePlayers &&
		!eightyTwoZeroDraftPlayer
	) {
		try {
			const norms = await getLeagueNorms();
			archetype = norms
				? archetypeLabelAt(
						p as Player,
						draftProspect ? p.draft.year : (actualSeason ?? currentSeason),
						norms,
					)
				: undefined;
			if (archetype) {
				archetypeEvidence = evidenceFor(p as Player, archetype);
			}
		} catch (error) {
			console.error(error);
		}
	}
	return {
		...rest,
		abbrev,
		archetype,
		archetypeEvidence,
		tid,
		ratings: { ...ratingsBase, hasSub },
		stats: statsOutput,
		type,
	};
};

// Why does this exist, just to send it back to the UI? So an action in one tab will trigger and update in all tabs! Never pass a URL here because it would apply to all tabs.
const realtimeUpdate = async (updateEvents: UpdateEvents) => {
	await toUI("realtimeUpdate", [updateEvents]);
};

const regenerateDraftClass = async (season: number, conditions: Conditions) => {
	// Not a class whose draft is under way (as with Regenerate all classes): the new prospects would have no frozen ranks, big boards,
	// college season or combine
	if (season === g.get("season") && g.get("phase") === PHASE.DRAFT) {
		logEvent(
			{
				type: "error",
				text: "A draft class can't be regenerated while its draft is in progress.",
				saveToDb: false,
			},
			conditions,
		);
		return;
	}

	const proceed = await toUI(
		"confirm",
		[
			"This will delete the existing draft class and replace it with a new one filled with randomly generated players. Are you sure you want to do that?",
			{
				okText: "Regenerate Draft Class",
			},
		],
		conditions,
	);

	if (proceed) {
		// Delete old players from draft class
		const oldPlayers = await idb.cache.players.indexGetAll(
			"playersByDraftYearRetiredYear",
			[[season], [season, Infinity]],
		);

		const toRemove = [];
		for (const p of oldPlayers) {
			if (p.tid === PLAYER.UNDRAFTED) {
				toRemove.push(p.pid);
			}
		}
		await player.remove(toRemove);

		// Generate new players
		await draft.genPlayers(season);
		await toUI("realtimeUpdate", [["playerMovement"]]);
	}
};

// Every upcoming draft class at once (God Mode): the same as Regenerate on each class, nearest class first (a later
// class's prospects are placed onto the college rosters of the classes before it)
const regenerateAllDraftClasses = async (
	seasons: number[],
	conditions: Conditions,
) => {
	const proceed = await toUI(
		"confirm",
		[
			`This will delete all ${seasons.length} upcoming draft classes and replace them with new ones filled with randomly generated players. Are you sure you want to do that?`,
			{
				okText: "Regenerate All Classes",
			},
		],
		conditions,
	);
	if (!proceed) {
		return;
	}

	// (not a class whose draft is under way)
	const sorted = [...new Set(seasons)]
		.filter(
			(season) =>
				!(season === g.get("season") && g.get("phase") === PHASE.DRAFT),
		)
		.sort((a, b) => a - b);
	// Remove every class first, so no new class is built around prospects about to be replaced
	for (const season of sorted) {
		const oldPlayers = await idb.cache.players.indexGetAll(
			"playersByDraftYearRetiredYear",
			[[season], [season, Infinity]],
		);
		await player.remove(
			oldPlayers.filter((p) => p.tid === PLAYER.UNDRAFTED).map((p) => p.pid),
		);
	}
	for (const season of sorted) {
		await draft.genPlayers(season);
	}
	await toUI("realtimeUpdate", [["playerMovement"]]);
};

// Marquee Games: the last schedule made by regenerateSchedule, with temporary gids, so saving it from the editor keeps the tags of
// the games the user didn't change (fixEditedScheduleTags matches games by gid)
let lastRegeneratedSchedule: ScheduleGameWithoutKey[] | undefined;

const regenerateSchedule = async (param: unknown, conditions: Conditions) => {
	// College mode makes its own schedule (rounds, the season's poll weeks and conference tournaments), not this one
	if (isCollege()) {
		throw new Error("The schedule can't be regenerated in college mode.");
	}

	const teams = await team.getFormattedAll({
		attrs: ["tid"],
		seasonAttrs: ["cid", "did", "abbrev"],
		season: g.get("season"),
		active: true,
	});

	// Same as newPhaseRegularSeason
	const marqueeInput = season.marqueeGamesOn()
		? await season.getMarqueeInput(teams.map((t) => t.tid))
		: undefined;
	const { tids, days, marquee } = season.newScheduleWithDays(
		teams,
		conditions,
		marqueeInput,
	);

	const schedule = season.addDaysToSchedule(
		tids.map(([homeTid, awayTid]) => ({
			homeTid,
			awayTid,
		})),
		undefined,
		days,
	);
	for (const [i, game] of schedule.entries()) {
		game.gid = -1 - i;
		const tags = marquee?.[i];
		if (tags?.marquee !== undefined) {
			game.marquee = tags.marquee;
		}
		if (tags?.rivalry) {
			game.rivalry = true;
		}
	}
	lastRegeneratedSchedule = schedule;

	return formatScheduleForEditor(schedule, teams, []);
};

// Stretch provision (setting): what stretching a player's contract on release would do, undefined if it's off or there is nothing to stretch
const getStretchInfo = async (pid: number) => {
	if (!stretchProvisionEnabled()) {
		return;
	}
	const p = await idb.cache.players.get(pid);
	const contract = p ? getCurrentContract(p) : undefined;
	if (!p || !contract) {
		return;
	}
	// Same as releasing him: only the guaranteed part of later seasons, and no undecided team option
	const copy = helpers.deepCopy(contract);
	contractOptionsCore.applyReleaseGuarantees(copy);
	const stretched = getStretchedAmounts(copy);
	if (!stretched) {
		return;
	}
	const numSeasonsBefore = getContractExp(copy) - stretched.firstSeason + 1;
	if (numSeasonsBefore < 1) {
		return;
	}
	return {
		total: stretched.total / 1000,
		amount: stretched.amount / 1000,
		numSeasons: stretched.numSeasons,
		numSeasonsBefore,
		firstSeason: stretched.firstSeason,
		exp: stretched.exp,
	};
};

// Draft-and-stash: stash one of the user's draft picks overseas, or bring one of the user's stashed players over. Returns an
// error message, or undefined
const stashDraftPick = async (pid: number) => {
	const p = await idb.cache.players.get(pid);
	if (!p) {
		return "Player not found";
	}
	if (!g.get("userTids").includes(p.tid) || g.get("spectator")) {
		return `${p.firstName} ${p.lastName} is not on your team.`;
	}
	return draftStash.stashPlayer(p);
};

const bringOverStashed = async (pid: number) => {
	const p = await idb.cache.players.get(pid);
	if (!p) {
		return "Player not found";
	}
	if (
		!p.stash ||
		!g.get("userTids").includes(p.stash.tid) ||
		g.get("spectator")
	) {
		return `Your team does not hold the rights to ${p.firstName} ${p.lastName}.`;
	}
	return draftStash.bringOverPlayer(p);
};

const releasePlayer = async ({
	pids,
	stretch,
}: {
	pids: number[];
	stretch?: boolean;
}) => {
	if (pids.length === 0) {
		return;
	}

	const players = await idb.merged.players.getAll({ pids });
	if (players.length !== pids.length) {
		return "Player not found";
	}

	// Could happen if the UI hasn't updated yet after a player was released or traded
	const notOnTeam = players.filter((p) => p.tid !== g.get("userTid"));
	if (notOnTeam.length === 1) {
		const p = notOnTeam[0]!;
		return `${p.firstName} ${p.lastName} is no longer on your team.`;
	} else if (notOnTeam.length > 1) {
		return `${notOnTeam.length} players are no longer on your team.`;
	}

	// Stretch provision with a hard cap: refuse a stretch that would put the team over it
	if (stretch && stretchProvisionEnabled()) {
		for (const p of players) {
			const justDrafted = helpers.justDrafted(
				{ draft: p.draft, contract: getContractSummaryOrThrow(p) },
				g.get("phase"),
				g.get("season"),
			);
			const season = justDrafted ? undefined : await getStretchHardCapSeason(p);
			if (season !== undefined) {
				return `Stretching ${p.firstName} ${p.lastName}'s contract would put your payroll over the hard cap in ${season}.`;
			}
		}
	}

	for (const p of players) {
		const justDrafted = helpers.justDrafted(
			{ draft: p.draft, contract: getContractSummaryOrThrow(p) },
			g.get("phase"),
			g.get("season"),
		);

		await player.release(p, justDrafted, !!stretch);
	}

	await toUI("realtimeUpdate", [["playerMovement"]]);
	await recomputeLocalUITeamOvrs();

	// Purposely after realtimeUpdate, so the UI update happens without waiting for this to complete
	await freeAgents.normalizeContractDemands({
		type: "dummyExpiringContracts",
		pids,
	});
};

const expandVote = (
	params: { override: boolean; userVote: boolean },
	conditions: Conditions,
) => {
	return team.expandVote(params, conditions);
};

const relocateVote = (params: {
	override: boolean;
	realign: boolean;
	rebrandTeam: boolean;
	userVote: boolean;
}) => {
	return team.relocateVote(params);
};

const removeLastTeam = async () => {
	const tid = g.get("numTeams") - 1;
	const players = await idb.cache.players.indexGetAll("playersByTid", tid);

	const numPlayersTradedAwayNormalized =
		await getNumPlayersTradedAwayNormalizedAll();
	for (const p of players) {
		player.addToFreeAgents(p, numPlayersTradedAwayNormalized);
	}
	await idb.cache.players.putAll(players);

	// Delete draft picks, and return traded ones to original owner
	await draft.genPicks();

	const teamSeasons = await idb.cache.teamSeasons.indexGetAll(
		"teamSeasonsByTidSeason",
		[[tid], [tid, "Z"]],
	);

	for (const teamSeason of teamSeasons) {
		await idb.cache.teamSeasons.delete(teamSeason.rid);
	}

	const teamStats = [
		...(await idb.cache.teamStats.indexGetAll("teamStatsByPlayoffsTid", [
			[false, tid],
			[false, tid],
		])),
		...(await idb.cache.teamStats.indexGetAll("teamStatsByPlayoffsTid", [
			[true, tid],
			[true, tid],
		])),
	];

	for (const teamStat of teamStats) {
		await idb.cache.teamStats.delete(teamStat.rid);
	}

	await idb.cache.teams.delete(tid);
	const updatedGameAttributes: any = {
		numActiveTeams: g.get("numActiveTeams") - 1,
		numTeams: g.get("numTeams") - 1,
		teamInfoCache: g.get("teamInfoCache").slice(0, -1),
		userTids: g.get("userTids").filter((userTid) => userTid !== tid),
	};

	if (g.get("userTid") === tid && tid > 0) {
		updatedGameAttributes.userTid = tid - 1;

		if (!updatedGameAttributes.userTids.includes(tid - 1)) {
			updatedGameAttributes.userTids.push(tid - 1);
		}
	}

	await league.setGameAttributes(updatedGameAttributes);

	// Manually removing a new team can mess with scheduled events, because they are indexed on tid. Let's try to adjust them.
	// Delete future scheduledEvents for the deleted team, and decrement future tids for new teams
	const scheduledEvents = await idb.merged.scheduledEvents.getAll();
	for (const scheduledEvent of scheduledEvents) {
		if (scheduledEvent.season < g.get("season")) {
			await idb.cache.scheduledEvents.delete(scheduledEvent.id);
		} else if (scheduledEvent.type === "expansionDraft") {
			let updated;
			let hasTid;
			for (const t2 of scheduledEvent.info.teams) {
				if (typeof t2.tid === "number" && tid < t2.tid) {
					t2.tid -= 1;
					updated = true;
				} else if (typeof t2.tid === "number" && tid === t2.tid) {
					hasTid = true;
				}
			}

			if (hasTid) {
				scheduledEvent.info.teams = scheduledEvent.info.teams.filter(
					(t2) => t2.tid !== tid,
				);
				updated = true;
			}

			if (updated) {
				await idb.cache.scheduledEvents.put(scheduledEvent);
			}
		} else if (
			scheduledEvent.type === "contraction" ||
			scheduledEvent.type === "teamInfo"
		) {
			if (tid === scheduledEvent.info.tid) {
				await idb.cache.scheduledEvents.delete(scheduledEvent.id);
			} else if (tid < scheduledEvent.info.tid) {
				scheduledEvent.info.tid -= 1;
				await idb.cache.scheduledEvents.put(scheduledEvent);
			}
		} else if (scheduledEvent.type === "confsDivs") {
			let updated;
			let hasTid;
			for (const t2 of scheduledEvent.info.teams) {
				if (tid < t2.tid) {
					t2.tid -= 1;
					updated = true;
				} else if (tid === t2.tid) {
					hasTid = true;
				}
			}

			if (hasTid) {
				scheduledEvent.info.teams = scheduledEvent.info.teams.filter(
					(t2) => t2.tid !== tid,
				);
				updated = true;
			}

			if (updated) {
				await idb.cache.scheduledEvents.put(scheduledEvent);
			}
		}
	}

	await idb.cache.flush();
};

const cloneLeague = async (lid: number) => {
	const name = await league.clone(lid);
	await toUI("realtimeUpdate", [["leagues"]]);
	return name;
};

const removeLeague = async (lid: number) => {
	await league.remove(lid);
	await toUI("realtimeUpdate", [["leagues"]]);
};

const removePlayers = async (pids: number[]) => {
	await player.remove(pids);
	await toUI("realtimeUpdate", [["playerMovement"]]);
};

const reorderDepthDrag = async ({
	pos,
	sortedPids,
}: {
	pos: string;
	sortedPids: number[];
}) => {
	const t = await idb.cache.teams.get(g.get("userTid"));
	if (!t) {
		throw new Error("Invalid tid");
	}
	const depth = t.depth;

	if (depth === undefined) {
		throw new Error("Missing depth");
	}

	if (Object.hasOwn(depth, pos)) {
		t.keepRosterSorted = false;

		// https://github.com/microsoft/TypeScript/issues/21732
		// @ts-expect-error
		depth[pos] = sortedPids;
		await idb.cache.teams.put(t);
		await toUI("realtimeUpdate", [["playerMovement"]]);
	}
};

const reorderDraftDrag = async (sortedDpids: number[]) => {
	const draftPicks = await draft.getOrder();
	for (const dp of draftPicks) {
		const sortedIndex = sortedDpids.indexOf(dp.dpid);
		const dpToTakeOrderFrom = draftPicks[sortedIndex];
		if (!dpToTakeOrderFrom) {
			throw new Error("Invalid dpid");
		}

		// Only need to update database if something changed
		if (dpToTakeOrderFrom.dpid !== dp.dpid) {
			await idb.cache.draftPicks.put({
				...dp,
				round: dpToTakeOrderFrom.round,
				pick: dpToTakeOrderFrom.pick,
			});
		}
	}

	await toUI("realtimeUpdate", [["playerMovement"]]);
};

const reorderRosterDrag = async (sortedPids: number[]) => {
	for (const [rosterOrder, pid] of sortedPids.entries()) {
		const p = await idb.cache.players.get(pid);
		if (!p) {
			throw new Error("Invalid pid");
		}

		if (p.rosterOrder !== rosterOrder) {
			p.rosterOrder = rosterOrder;
			await idb.cache.players.put(p);
		}
	}

	const t = await idb.cache.teams.get(g.get("userTid"));
	if (t) {
		t.keepRosterSorted = false;
		await idb.cache.teams.put(t);
	}

	await toUI("realtimeUpdate", [["gameAttributes", "playerMovement"]]);
};

const resetPlayingTime = async (tids: number[] | undefined) => {
	const tids2 = tids ?? [g.get("userTid")];

	const players = (
		await idb.cache.players.indexGetAll("playersByTid", [0, Infinity])
	).filter((p) => tids2.includes(p.tid) && p.ptModifier !== 1);

	for (const p of players) {
		p.ptModifier = 1;
	}
	await idb.cache.players.putAll(players);

	await toUI("realtimeUpdate", [["playerMovement"]]);
};

const retiredJerseyNumberDelete = async ({
	tid,
	i,
}: {
	tid: number;
	i: number;
}) => {
	const t = await idb.cache.teams.get(tid);
	if (!t) {
		throw new Error("Invalid tid");
	}

	if (t.retiredJerseyNumbers) {
		t.retiredJerseyNumbers = t.retiredJerseyNumbers.filter((row, j) => i !== j);
		await idb.cache.teams.put(t);
		await toUI("realtimeUpdate", [["retiredJerseys", "playerMovement"]]);
	}
};

const retiredJerseyNumberUpsert = async ({
	tid,
	i,
	info,
}: {
	tid: number;
	i?: number;
	info: {
		number: string;
		seasonRetired: number;
		seasonTeamInfo: number;
		pid: number | undefined;
		text: string;
	};
}) => {
	const t = await idb.cache.teams.get(tid);
	if (!t) {
		throw new Error("Invalid tid");
	}

	if (Number.isNaN(info.seasonRetired)) {
		throw new Error("Invalid value for seasonRetired");
	}
	if (Number.isNaN(info.seasonTeamInfo)) {
		throw new Error("Invalid value for seasonTeamInfo");
	}
	if (Number.isNaN(info.pid)) {
		throw new Error("Invalid value for player ID number");
	}

	let playerText = "";
	let score: number | undefined;
	if (info.pid !== undefined) {
		const p = await idb.merged.players.get(info.pid);
		if (p) {
			playerText = `<a href="${helpers.leagueUrl(["player", p.pid])}">${
				p.firstName
			} ${p.lastName}</a>'s `;

			score = getScore(p, tid);
		}
	}

	// Insert or update?
	let saveEvent = false;
	if (i === undefined) {
		saveEvent = true;

		if (!t.retiredJerseyNumbers) {
			t.retiredJerseyNumbers = [];
		}

		t.retiredJerseyNumbers.push({
			...info,
			score,
		});
	} else {
		if (!t.retiredJerseyNumbers) {
			throw new Error("Cannot edit when retiredJerseyNumbers is undefined");
		}

		if (i >= t.retiredJerseyNumbers.length) {
			throw new Error("Invalid index");
		}

		const prevNumber = t.retiredJerseyNumbers[i]?.number;
		if (prevNumber !== info.number) {
			saveEvent = true;
		}

		t.retiredJerseyNumbers[i] = {
			...info,
			score,
		};
	}

	if (saveEvent) {
		logEvent({
			type: "retiredJersey",
			text: `The ${t.region} ${t.name} retired ${playerText}#${info.number}.`,
			showNotification: false,
			pids: info.pid ? [info.pid] : [],
			tids: [t.tid],
			score: 20,
		});
	}

	await idb.cache.teams.put(t);

	// Handle players who have the retired jersey number
	if (actualPhase() <= PHASE.PLAYOFFS) {
		const players = await idb.cache.players.indexGetAll("playersByTid", tid);
		for (const p of players) {
			if (p.stats.length === 0) {
				continue;
			}

			const jerseyNumber = helpers.getJerseyNumber(p);
			if (jerseyNumber === info.number) {
				player.setJerseyNumber(p, await player.genJerseyNumber(p));
				await idb.cache.players.put(p);
			}
		}
	}

	await toUI("realtimeUpdate", [["retiredJerseys", "playerMovement"]]);
};

const runBefore = async (
	{
		viewId,
		params,
		ctxBBGM,
		updateEvents,
		prevOutput,
		prevInputs,
	}: {
		viewId: string;
		params: unknown;
		ctxBBGM: unknown;
		updateEvents: ReadonlySet<UpdateEvent>;
		prevOutput: unknown;
		prevInputs: unknown;
	},
	conditions: Conditions,
): Promise<void | {
	data: {
		[key: string]: any;
	};

	// Sent back as prevInputs next time, if this page is still loaded
	inputs?: unknown;

	// Next time, prevOutput only needs to contain these properties
	keepPrevOutputKeys?: string[];
}> => {
	// Special case for errors, so that the condition right below (when league is loading) does not cause no update
	if (viewId === "error") {
		return { data: {} };
	}

	if (typeof g.get("lid") === "number" && !local.leagueLoaded) {
		return;
	}

	// https://github.com/microsoft/TypeScript/issues/21732
	// @ts-expect-error
	const view = views[viewId];

	// Return empty object rather than undefined
	const inputs = view?.processInputs?.(params, ctxBBGM) ?? {};

	if (typeof inputs.redirectUrl === "string") {
		// Short circuit from processInputs alone
		return {
			data: {
				redirectUrl: inputs.redirectUrl,
			},
		};
	}

	if (view) {
		const data = await lock.runView(() =>
			view.load({
				inputs,
				updateEvents,
				prevInputs,
				prevOutput,
				conditions,
			}),
		);
		return {
			data: data ?? {},
			inputs,
			keepPrevOutputKeys: view.keepPrevOutputKeys,
		};
	}

	return { data: {}, inputs };
};

const setForceWin = async ({
	gid,
	tidOrTie,
}: {
	gid: number;
	tidOrTie?: number | "tie";
}) => {
	const game = await idb.cache.schedule.get(gid);
	if (!game) {
		throw new Error("Game not found");
	}

	game.forceWin = tidOrTie;
	await idb.cache.schedule.put(game);
};

const setForceWinAll = async ({
	tid,
	type,
}: {
	tid: number;
	type: "none" | "win" | "lose" | "tie";
}) => {
	const games = (await idb.cache.schedule.getAll()).filter(
		(game) => game.homeTid === tid || game.awayTid === tid,
	);
	for (const game of games) {
		if (type === "win") {
			game.forceWin = tid;
		} else if (type === "lose") {
			game.forceWin = game.homeTid === tid ? game.awayTid : game.homeTid;
		} else if (type === "tie") {
			game.forceWin = "tie";
		} else {
			delete game.forceWin;
		}
	}
	await idb.cache.schedule.putAll(games);

	await toUI("realtimeUpdate", [["gameSim"]]);
};

const setGOATFormula = async ({
	formula,
	type,
}: {
	formula: string;
	type: "season" | "career";
}) => {
	// Arbitrary player for testing
	const players = await idb.cache.players.getAll();
	const p = players[0];
	if (!p) {
		throw new Error("No players found");
	}

	// Confirm it actually works
	goatFormula.evaluate(
		p,
		formula,
		type === "season"
			? {
					type,
					season: g.get("season"),
				}
			: {
					type,
				},
	);

	if (type === "career") {
		await league.setGameAttributes({
			goatFormula: formula,
		});
		await toUI("realtimeUpdate", [["g.goatFormula"]]);
	} else {
		await league.setGameAttributes({
			goatSeasonFormula: formula,
		});
		await toUI("realtimeUpdate", [["g.goatSeasonFormula"]]);
	}
};

const setLocal = async <T extends keyof Local>([key, value]: [T, Local[T]]) => {
	if (key === "autoSave" && value === false) {
		await idb.cache.flush();
	}

	// @ts-expect-error
	local[key] = value;

	if (key === "autoSave" && value === true) {
		await idb.cache.flush();
		await idb.cache.fill();

		await league.updateMeta({
			phaseText: `${g.get("season")} ${PHASE_TEXT[g.get("phase")]}`,
			difficulty: g.get("difficulty"),
		});
	}
};

const setNote = async (info: NoteInfo & { editedNote: string }) => {
	let cacheStore;
	let object;
	if (info.type === "draftPick") {
		cacheStore = idb.cache.draftPicks;
		object = await idb.cache.draftPicks.get(info.dpid);
	} else if (info.type === "game") {
		cacheStore = idb.cache.games;
		object = await idb.merged.games.get(info.gid);
	} else if (info.type === "player") {
		cacheStore = idb.cache.players;
		object = await idb.merged.players.get(info.pid);
	} else {
		cacheStore = idb.cache.teamSeasons;
		object = await idb.merged.teamSeasons.getByTidSeason(info.tid, info.season);
	}

	if (object) {
		if (info.editedNote === "") {
			delete object.note;
			delete object.noteBool;
		} else {
			object.note = info.editedNote;
			object.noteBool = 1;
		}
		await cacheStore.put(object as any);
	} else {
		throw new Error("Invalid object");
	}

	await toUI("realtimeUpdate", [noteUpdateEvents[info.type]]);
};

// Sign-and-Trade (League Extras): re-sign him at his asking price and put him in a trade on the Trade page
const signAndTradePlayer = async (pid: number) => {
	const result = await signAndTrade(pid);
	if (typeof result === "string") {
		return { error: result };
	}
	const undoKey = local.undoLog.add(result, [
		"advanceDay",
		"leagueChange",
		"newPhase",
	]);
	await toUI("realtimeUpdate", [["playerMovement"]]);
	return { undoKey };
};

const reSignAll = async (players: any[]) => {
	const userTid = g.get("userTid");
	let negotiations = await idb.cache.negotiations.getAll();

	// For Multi Team Mode, might have other team's negotiations going on
	negotiations = negotiations.filter(
		(negotiation) => negotiation.tid === userTid,
	);

	const undoFunctions: (() => Promise<boolean>)[] = [];

	if (negotiations.length > 0) {
		for (const negotiation of negotiations) {
			const p = players.find((p) => p.pid === negotiation.pid);

			if (p && p.mood.user.willing) {
				const response = await contractNegotiation.accept({
					negotiation,
					amount: p.mood.user.contractAmount,
					exp: p.contract.exp,
					dryRun: false,
				});

				if (typeof response === "string") {
					// Undo any signings that already happened, so a partial failure doesn't leave some players signed with no way to undo it
					for (const undo of undoFunctions.toReversed()) {
						await undo();
					}
					return response;
				} else {
					undoFunctions.push(response);
				}
			}
		}

		await contractNegotiation.afterAccept(userTid);
	}

	return local.undoLog.add(async () => {
		const values = await Promise.all(undoFunctions.map((undo) => undo()));
		return values.every((value) => value === true);
	}, ["advanceDay", "leagueChange", "newPhase"]);
};

const updateExpansionDraftSetup = async (changes: {
	numProtectedPlayers?: string;
	numPerTeam?: string;
	teams?: ExpansionDraftSetupTeam[];
}) => {
	const expansionDraft = g.get("expansionDraft");
	if (expansionDraft.phase !== "setup") {
		throw new Error("Invalid expansion draft phase");
	}

	if (changes.teams) {
		for (const t of changes.teams) {
			for (const key of ["imgURL", "imgURLSmall"] as const) {
				if (typeof t[key] === "string") {
					t[key] = helpers.stripBbcode(t[key]);
				}
			}
		}
	}

	await league.setGameAttributes({
		expansionDraft: {
			...expansionDraft,
			...changes,
		},
	});
};

const advanceToPlayerProtection = async (
	param: unknown,
	conditions: Conditions,
) => {
	const errors = await expansionDraft.advanceToPlayerProtection(
		false,
		conditions,
	);

	if (errors) {
		return errors;
	}

	await phase.newPhase(PHASE.EXPANSION_DRAFT, conditions);
};

const autoProtect = async (tid: number) => {
	const pids = await expansionDraft.autoProtect(tid);
	await expansionDraft.updateProtectedPids(tid, pids);
	await toUI("realtimeUpdate", [["gameAttributes"]]);
};

const cancelExpansionDraft = async () => {
	const expansionDraft = g.get("expansionDraft");
	if (expansionDraft.phase !== "protection") {
		throw new Error("Invalid expansion draft phase");
	}
	for (let i = 0; i < expansionDraft.expansionTids.length; i++) {
		await removeLastTeam();
	}
	await league.setGameAttributes({
		expansionDraft: { phase: "setup" },
		phase: g.get("nextPhase"),
		nextPhase: undefined,
	});
	await updatePhase();
	await updatePlayMenu();
};

const updateProtectedPlayers = async ({
	tid,
	protectedPids,
}: {
	tid: number;
	protectedPids: number[];
}) => {
	await expansionDraft.updateProtectedPids(tid, protectedPids);
	await toUI("realtimeUpdate", [["gameAttributes"]]);
};

const startExpansionDraft = async () => {
	await expansionDraft.start();
	await toUI("realtimeUpdate", [["gameAttributes"]]);
};

const startFantasyDraft = async (tids: number[], conditions: Conditions) => {
	await phase.newPhase(PHASE.FANTASY_DRAFT, conditions, tids);
};

// AI GM personalities: fired, pick who takes over your old team (undefined: the owner decides)
const setGmSuccessor = async (gmid: number | undefined) => {
	await setGmSuccessorCore(gmid);
	await toUI("realtimeUpdate", [["gameAttributes"]]);
};

// Playoffs → Bracket Challenge: the user's picks for this season's bracket
const submitBracketPicks = async (picks: number[][]) => {
	await submitBracketPicksCore(picks);
	await toUI("realtimeUpdate", [["gameAttributes"]]);
};

const switchTeam = async (tid: number, conditions: Conditions) => {
	const t = await idb.cache.teams.get(tid);
	if (!t) {
		throw new Error("Invalid tid");
	}

	const userTid = g.get("userTid");
	if (userTid !== tid) {
		await team.switchTo(tid);
		await updateStatus();
		await updatePlayMenu();
	}

	if (g.get("otherTeamsWantToHire")) {
		await league.setGameAttributes({
			otherTeamsWantToHire: false,
		});
		await updateStatus();
		await updatePlayMenu();
	}

	const expansionDraft = g.get("expansionDraft");
	if (
		g.get("phase") === PHASE.EXPANSION_DRAFT &&
		expansionDraft.phase === "protection" &&
		expansionDraft.allowSwitchTeam
	) {
		await league.setGameAttributes({
			expansionDraft: {
				...expansionDraft,
				allowSwitchTeam: false,
			},
		});

		if (userTid !== tid) {
			logEvent(
				{
					saveToDb: false,
					text: `You are now the GM of a new expansion team, the ${t.region} ${t.name}!`,
					type: "info",
				},
				conditions,
			);
		}
	}
};

const onLiveSimOver = async () => {
	local.liveSimRatingsStatsPopoverPlayers = undefined;

	await toUI("updateLocal", [{ liveGameInProgress: false }]);
};

const updateBudget = async ({
	budgetLevels,
	adjustForInflation,
	autoTicketPrice,
	frontOffice,
}: {
	budgetLevels: {
		coaching: number;
		facilities: number;
		health: number;
		scouting: number;
		ticketPrice: number;
	};
	adjustForInflation: boolean;
	autoTicketPrice: boolean;
	// Front Office Budget: the Analytics and Travel & Sports Science levels
	frontOffice?: { analytics: number; travel: number };
}) => {
	const userTid = g.get("userTid");

	const t = await idb.cache.teams.get(userTid);
	if (!t) {
		throw new Error("Invalid tid");
	}

	// Trait badges read the user's scouting level: read it again next time
	player.resetBadgeScoutingLevel();

	for (const key of helpers.keys(budgetLevels)) {
		// With a coaching staff, the coaching level is set by the staff
		if (key === "coaching" && staff.staffEnabled()) {
			continue;
		}

		// Check for NaN (and other non-numbers) before updating, and keep the value in its valid range
		const value = budgetLevels[key];
		if (typeof value !== "number" || !Number.isFinite(value)) {
			continue;
		}
		t.budget[key] =
			key === "ticketPrice"
				? boundTicketPrice(value, g.get("salaryCap"))
				: boundBudgetLevel(value);
	}

	if (frontOffice && frontOfficeEnabled()) {
		const current = {
			analytics: getNewDeptLevel(t, "analytics"),
			travel: getNewDeptLevel(t, "travel"),
		};
		for (const key of helpers.keys(current)) {
			const level = frontOffice[key];
			if (typeof level === "number" && Number.isFinite(level)) {
				current[key] = boundBudgetLevel(level);
			}
		}
		t.frontOffice = current;
	}

	if (autoTicketPrice && t.autoTicketPrice === false) {
		t.budget.ticketPrice = await getAutoTicketPriceByTid(userTid);
	}

	t.adjustForInflation = adjustForInflation;
	t.autoTicketPrice = autoTicketPrice;

	await idb.cache.teams.put(t);
	await toUI("realtimeUpdate", [["teamFinances"]]);
};

// Owner's Office: the user starts an arena/facilities project. Returns an error message, or undefined
const chooseCommercialOffer = async ({
	kind,
	style,
}: {
	kind: import("../../common/commercial.ts").DealKind;
	style: import("../../common/commercial.ts").DealStyle;
}) => {
	return await commercial.chooseOffer(kind, style);
};

const startOwnerProject = async ({
	type,
}: {
	type: import("../../common/ownerOffice.ts").OwnerProjectType;
}) => {
	return await ownerOffice.startProject(type);
};

const overrideOwnerMandate = async ({ id }: { id: number }) => {
	return await overrideMandate(id);
};

const updateDefaultSettingsOverrides = async (
	defaultSettingsOverrides: Partial<Settings>,
) => {
	if (Object.keys(defaultSettingsOverrides).length === 0) {
		await idb.meta.delete("attributes", "defaultSettingsOverrides");
	} else {
		await putMetaAttribute(
			"defaultSettingsOverrides",
			defaultSettingsOverrides,
		);
	}
};

// Expanded ratings or Sim-Calibrated Ovr turned on or off: fill in / stop using the new ratings, and recompute ovr, pot and skills
const expandedRatingsChanged = (
	gameAttributes: Partial<GameAttributesLeague>,
) =>
	__SPORT === "basketball" &&
	((gameAttributes.expandedRatings !== undefined &&
		!!gameAttributes.expandedRatings !== !!g.get("expandedRatings")) ||
		(gameAttributes.ovrV2 !== undefined &&
			!!gameAttributes.ovrV2 !== !!g.get("ovrV2")));

const updateGameAttributes = async (
	gameAttributes: Partial<GameAttributesLeague>,
) => {
	const expandedChanged = expandedRatingsChanged(gameAttributes);
	await league.setGameAttributes(gameAttributes);
	if (expandedChanged) {
		await updateExpandedRatingsForLeague();
		await idb.cache.flush();
	}
	if (__SPORT === "basketball" && gameAttributes.subRatings) {
		// Sub-ratings turned on: filled in from the current ratings
		await updateSubRatingsForLeague();
		await idb.cache.flush();
	}
	if (gameAttributes.coachingStaff) {
		// Turning on the coaching staff from the League Extras tab generates staffs, like League Settings does
		await staff.ensureStaff();
		await idb.cache.flush();
	}
	if (gameAttributes.featureGmPersonalities) {
		await ensureGms();
		await idb.cache.flush();
	}
	// Keep Career Tracking for Retired Players turned on: retired players' remaining tracking rows folded now (no-op when done)
	if (await foldRetiredAdvCareers()) {
		await idb.cache.flush();
	}
	// The archetype norms are keyed on some of these settings (expanded ratings, sub-ratings, advanced stats): read the
	// prospects again in the background, as after a phase change, so Draft Scouting doesn't make the user wait (sweep20)
	warmProspectArchetypes();
	await toUI("realtimeUpdate", [["gameAttributes"]]);
};
// God Mode: a new league salt. Values derived from now on use it; stored values (sub-ratings, trait seeds, faces, college stats) are kept,
// values recomputed when shown (face styles and aging, future award vote noise, newspaper and story wording) change. Recorded in the
// event log and leagueSaltHistory.
const rerollLeagueSalt = async () => {
	if (!g.get("godMode")) {
		throw new Error("God Mode required");
	}
	const { to } = await league.rerollSalt();
	await idb.cache.flush();
	await toUI("realtimeUpdate", [["gameAttributes"]]);
	return to;
};

const updateGameAttributesGodMode = async (
	settings: Settings,
	conditions: Conditions,
) => {
	const gameAttributes: Partial<GameAttributesLeague> = omit(settings, [
		"repeatSeason",
	]);

	// Game sim range checks, for the values being changed (a league that already has an out of range value can still save other settings)
	validateGameSimSettings(
		Object.fromEntries(
			Object.entries(gameAttributes).filter(
				([key, value]) =>
					!(Object.hasOwn(g, key) && value === g.get(key as any)),
			),
		),
	);

	const currentRepeatSeasonType = g.get("repeatSeason")?.type ?? "disabled";
	const repeatSeason = settings.repeatSeason;

	if (repeatSeason !== "disabled" && repeatSeason !== currentRepeatSeasonType) {
		if (g.get("phase") < 0 || g.get("phase") > PHASE.DRAFT_LOTTERY) {
			throw new Error("Groundhog Day can only be enabled before the draft");
		}
	}

	if (
		gameAttributes.forceHistoricalRosters &&
		!g.get("forceHistoricalRosters")
	) {
		if (g.get("phase") < 0 || g.get("phase") > PHASE.DRAFT_LOTTERY) {
			throw new Error(
				"Force Historical Rosters can only be enabled before the draft",
			);
		}

		if (REAL_PLAYERS_INFO && g.get("season") >= REAL_PLAYERS_INFO.MAX_SEASON) {
			throw new Error(
				"Force Historical Rosters can only be enabled before the current season",
			);
		}
	}

	// Will be handled in setRepeatSeason, don't pass through a string
	delete gameAttributes.repeatSeason;

	// Check schedule, unless it'd be too slow
	const teams = (await idb.cache.teams.getAll()).filter((t) => !t.disabled);
	if (teams.length < TOO_MANY_TEAMS_TOO_SLOW) {
		season.newSchedule(
			teams.map((t) => ({
				tid: t.tid,
				seasonAttrs: {
					cid: t.cid,
					did: t.did,
				},
			})),
			conditions,
		);
	}

	const currentRpdPot = g.get("rpdPot");
	const currentRealPlayerDeterminism = g.get("realPlayerDeterminism");
	const expandedChanged = expandedRatingsChanged(gameAttributes);

	await league.setGameAttributes(gameAttributes);

	if (expandedChanged) {
		await updateExpandedRatingsForLeague();
	}
	if (__SPORT === "basketball" && gameAttributes.subRatings) {
		await updateSubRatingsForLeague();
	}

	// Turning on the coaching staff in an existing league generates staffs
	await staff.ensureStaff();
	await ensureGms();
	await foldRetiredAdvCareers();
	await ensureTieredBadges();

	// Raising the number of future draft classes generates the missing ones now
	await draft.topUpDraftClasses();

	if (repeatSeason !== currentRepeatSeasonType) {
		await league.setRepeatSeason(repeatSeason);
	}

	// Need to recompute pot for real players?
	if (
		(gameAttributes.rpdPot !== undefined &&
			currentRpdPot !== gameAttributes.rpdPot) ||
		(gameAttributes.realPlayerDeterminism !== undefined &&
			currentRealPlayerDeterminism !== gameAttributes.realPlayerDeterminism)
	) {
		// The cache can have retired players, like ones who are still owed money by a team that released them
		const players = (await idb.cache.players.getAll()).filter(
			(p) => p.real && p.tid !== PLAYER.RETIRED,
		);
		for (const p of players) {
			await player.develop(p, 0);
			await player.updateValues(p);
		}
		await idb.cache.players.putAll(players);
	}

	await idb.cache.flush();

	warmProspectArchetypes();
	await toUI("realtimeUpdate", [["gameAttributes"]]);
};

const updateKeepRosterSorted = async ({
	tid,
	keepRosterSorted,
}: {
	tid: number;
	keepRosterSorted: boolean;
}) => {
	const t = await idb.cache.teams.get(tid);
	if (!t) {
		throw new Error("Invalid tid");
	}

	t.keepRosterSorted = keepRosterSorted;
	// Coach Decisions: "Always let coach decide" sets every area (the per-area switches are on the Roster page)
	if (t.coachDelegation) {
		t.coachDelegation = {
			starters: keepRosterSorted,
			rotation: keepRosterSorted,
			minutes: keepRosterSorted,
			matchups: keepRosterSorted,
		};
	}
	await idb.cache.teams.put(t);
	await toUI("realtimeUpdate", [["team"]]);
};

const updateKeyboardShortcuts = async (
	keyboardShortcuts: NonNullable<KeyboardShortcutsLocal>,
) => {
	await putMetaAttribute("keyboardShortcuts", keyboardShortcuts);
	await toUI("updateLocal", [{ keyboardShortcuts }]);
};

const updateLeague = async ({
	lid,
	obj,
}: {
	lid: number;
	obj: Partial<League>;
}) => {
	await league.updateMeta(obj, lid, true);
	await toUI("realtimeUpdate", [["leagues"]]);
};

const updateMultiTeamMode = async (gameAttributes: {
	userTids: number[];
	userTid?: number;
}) => {
	await league.setGameAttributes(gameAttributes);

	await league.updateMeta();

	await toUI("realtimeUpdate", [["gameAttributes"]]);
};

const updateOptions = async (
	options: Options & {
		realPlayerPhotos: string;
		realTeamInfo: string;
	},
) => {
	let realPlayerPhotos;
	let realTeamInfo;
	if (options.realPlayerPhotos !== "") {
		let parsedJson;
		try {
			parsedJson = JSON.parse(options.realPlayerPhotos);
		} catch (error) {
			console.log(error);
			throw new Error("Invalid JSON in real player photos");
		}

		const result = realPlayerPhotosSchema.safeParse(parsedJson);
		if (result.success) {
			realPlayerPhotos = result.data;
		} else {
			throw new Error(
				`In real player photos:<br><span style="white-space: pre-wrap">${z.prettifyError(result.error)}</span>`,
			);
		}
	}
	if (options.realTeamInfo !== "") {
		let parsedJson;
		try {
			parsedJson = JSON.parse(options.realTeamInfo);
		} catch (error) {
			console.log(error);
			throw new Error("Invalid JSON in real team info");
		}

		const result = realTeamInfoSchema.safeParse(parsedJson);
		if (result.success) {
			realTeamInfo = result.data;
		} else {
			throw new Error(
				`In real team info:<br><span style="white-space: pre-wrap">${z.prettifyError(result.error)}</span>`,
			);
		}
	}

	const attributesStore = (
		await idb.meta.transaction("attributes", "readwrite")
	).store;
	await attributesStore.put(
		{
			units: options.units,
			fullNames: options.fullNames,
			phaseChangeRedirects: options.phaseChangeRedirects,
		},
		"options",
	);
	await attributesStore.put(realPlayerPhotos, "realPlayerPhotos");
	await attributesStore.put(realTeamInfo, "realTeamInfo");
	await toUI("updateLocal", [
		{ units: options.units, fullNames: options.fullNames },
	]);
	await toUI("realtimeUpdate", [["options"]]);
};

// Draft lottery what-if simulator. rows are the current lottery teams, reordered by the user (worst first). Rows keep their current chances
// for draftType "current", otherwise chances follow the chosen format by position.
const draftLotteryWhatIf = async ({
	draftType,
	rows,
	currentDraftType,
	currentNumToPick,
	season,
}: {
	draftType: WhatIfDraftType;
	rows: { tid: number; chances: number }[];
	currentDraftType: DraftTypeWhatIf;
	currentNumToPick: number;
	season: number;
}) => {
	const info = getWhatIfChances({
		draftType,
		numLotteryTeams: rows.length,
		currentChances: rows.map((row) => row.chances),
		currentDraftType,
		currentNumToPick,
		numPlayInTeams: (await getNumPlayoffTeamsForSeason(season)).numPlayInTeams,
	});
	const output = lotteryWhatIfProbs({
		draftType: info.draftType,
		chances: info.chances,
		numToPick: info.numToPick,
		numSims: 20000,
	});
	return {
		...output,
		chances: info.chances,
		numToPick: info.numToPick,
	};
};

// injuryDepth setting: rest a player (pid) or a team's veterans (tid) on the second night of back-to-backs
const setLoadManagement = async ({
	pid,
	tid,
	value,
}: {
	pid?: number;
	tid?: number;
	value: boolean;
}) => {
	if (pid !== undefined) {
		const p = await idb.cache.players.get(pid);
		if (p) {
			if (value) {
				p.loadManagement = true;
			} else {
				delete p.loadManagement;
			}
			await idb.cache.players.put(p);
		}
	}
	if (tid !== undefined) {
		const t = await idb.cache.teams.get(tid);
		if (t) {
			if (value) {
				t.loadManagement = true;
			} else {
				delete t.loadManagement;
			}
			await idb.cache.teams.put(t);
		}
	}
	await toUI("realtimeUpdate", [["playerMovement"]]);
};

// Surgery or rehab for a major injury on the user's team, while the choice is open (player/injuryRecovery.ts)
const setInjuryTreatment = async ({
	pid,
	treatment,
}: {
	pid: number;
	treatment: InjuryTreatment;
}) => {
	const p = await idb.cache.players.get(pid);
	if (
		!p ||
		!p.injury.treatmentOpen ||
		!g.get("userTids").includes(p.tid) ||
		(treatment !== "surgery" && treatment !== "rehab")
	) {
		return;
	}
	await settleTreatment(p, treatment, careerAgingOn());
	await idb.cache.players.put(p);
	await toUI("realtimeUpdate", [["playerMovement"]]);
	await recomputeLocalUITeamOvrs();
};

const updatePlayThroughInjuries = async ({
	tid,
	value,
	playoffs,
}: {
	tid: number;
	value: number;
	playoffs?: boolean;
}) => {
	const index = playoffs ? 1 : 0;

	const t = await idb.cache.teams.get(tid);
	if (t) {
		t.playThroughInjuries[index] = value;
		await idb.cache.teams.put(t);

		// So roster re-renders, which is needed to maintain state on mobile when the panel is closed
		await toUI("realtimeUpdate", [["playerMovement"]]);

		const phase = actualPhase();
		if (
			(!playoffs &&
				(phase === PHASE.REGULAR_SEASON ||
					phase === PHASE.AFTER_TRADE_DEADLINE)) ||
			(playoffs && phase === PHASE.PLAYOFFS)
		) {
			await recomputeLocalUITeamOvrs();
		}
	}
};

const updatePlayerWatch = async ({
	pid,
	watch,
}: {
	pid: number;
	watch: number;
}) => {
	let p;
	let eightyTwoZeroDraftPlayer = false;
	if (local.exhibitionGamePlayers) {
		p = local.exhibitionGamePlayers[pid];
		if (!p) {
			return;
		}
	} else {
		p = getEightyTwoZeroDraftPlayer(pid);
		eightyTwoZeroDraftPlayer = p !== undefined;
		if (!p) {
			p = await idb.merged.players.get(pid);
		}
	}

	if (p) {
		if (
			watch < 1 ||
			(!local.exhibitionGamePlayers &&
				!eightyTwoZeroDraftPlayer &&
				watch > g.get("numWatchColors"))
		) {
			delete p.watch;
		} else {
			p.watch = watch;
		}
		if (!local.exhibitionGamePlayers && !eightyTwoZeroDraftPlayer) {
			await idb.cache.players.put(p);
			await Promise.all([
				toUI("crossTabEmit", [["updateWatch", getUpdateWatch([p])]]),
				toUI("realtimeUpdate", [["playerMovement", "watchList"]]),
			]);
		}
	}
};

const getPlayersNextWatch = (players: Player[]) => {
	const watchCounts = new Map<number, number>();
	for (const p of players) {
		const watch = p.watch ?? 0;
		const count = watchCounts.get(watch) ?? 0;
		watchCounts.set(watch, count + 1);
	}
	const mostCommonCurrentWatch = maxBy(
		Array.from(watchCounts.entries()),
		1,
	)![0];

	const nextWatch =
		(mostCommonCurrentWatch + 1) % (g.get("numWatchColors") + 1);

	if (nextWatch === 0) {
		return undefined;
	}

	return nextWatch;
};

const updatePlayersWatch = async ({
	pids,
	watch,
}: {
	pids: number[];
	watch?: number;
}) => {
	// Need to get all players to see what the new watch value should be!
	const players = await idb.merged.players.getAll({
		pids: Array.from(new Set(pids)),
	});

	if (players.length === 0) {
		return;
	}

	let nextWatch = watch ?? getPlayersNextWatch(players);
	if (nextWatch === 0) {
		// If we're clearing the watch list, watch value is 0, but we want to make it undefined in player object
		nextWatch = undefined;
	}

	for (const p of players) {
		// Only update players who changed
		if (p.watch !== nextWatch) {
			if (nextWatch === undefined) {
				delete p.watch;
			} else {
				p.watch = nextWatch;
			}
			await idb.cache.players.put(p);
		}
	}

	await Promise.all([
		toUI("crossTabEmit", [["updateWatch", getUpdateWatch(players)]]),
		toUI("realtimeUpdate", [["playerMovement", "watchList"]]),
	]);
};

const updatePlayingTime = async ({
	pid,
	ptModifier,
}: {
	pid: number;
	ptModifier: number;
}) => {
	const p = await idb.cache.players.get(pid);
	if (!p) {
		throw new Error("Invalid pid");
	}
	p.ptModifier = ptModifier;
	await idb.cache.players.put(p);

	await toUI("realtimeUpdate", [["playerMovement"]]);
};

// Shot Share Model: the game plan for a player on the user's team (-1 Fewer shots, 0 Normal, 1 More shots)
const updateShotPlan = async ({
	pid,
	shotPlan,
}: {
	pid: number;
	shotPlan: number;
}) => {
	const p = await idb.cache.players.get(pid);
	if (!p) {
		throw new Error("Invalid pid");
	}
	if (!g.get("userTids").includes(p.tid)) {
		throw new Error("Not on your team");
	}
	// (the sim ignores it while the AI runs the team, game/loadTeams.ts)
	if (g.get("spectator")) {
		throw new Error("The AI controls your team in spectator mode");
	}
	if (shotPlan === 1 || shotPlan === -1) {
		p.shotPlan = shotPlan;
	} else {
		delete p.shotPlan;
	}
	await idb.cache.players.put(p);

	await toUI("realtimeUpdate", [["playerMovement"]]);
};

// Shot Profiles & Defensive Schemes: the shot profile for a player on the user's team (undefined: the coach picks)
const updateShotProfile = async ({
	pid,
	shotProfile,
}: {
	pid: number;
	shotProfile: string | undefined;
}) => {
	const p = await idb.cache.players.get(pid);
	if (!p) {
		throw new Error("Invalid pid");
	}
	if (!g.get("userTids").includes(p.tid)) {
		throw new Error("Not on your team");
	}
	if (g.get("spectator")) {
		throw new Error("The AI controls your team in spectator mode");
	}
	if (SHOT_PROFILES.includes(shotProfile as any)) {
		p.shotProfile = shotProfile as ShotProfile;
	} else {
		delete p.shotProfile;
	}
	await idb.cache.players.put(p);

	await toUI("realtimeUpdate", [["playerMovement"]]);
};

// Shot Profiles & Defensive Schemes: the user's team's defensive scheme (undefined: the coach picks)
const updateDefScheme = async ({ defScheme }: { defScheme?: string }) => {
	if (g.get("spectator")) {
		throw new Error("The AI controls your team in spectator mode");
	}
	const t = await idb.cache.teams.get(g.get("userTid"));
	if (!t) {
		return;
	}
	if (DEF_SCHEMES.includes(defScheme as any)) {
		t.defScheme = defScheme as DefScheme;
	} else {
		delete t.defScheme;
	}
	await idb.cache.teams.put(t);
	await idb.cache.flush();
	await toUI("realtimeUpdate", [["staff", "team"]]);
};

const updatePlayoffTeams = async (
	teams: {
		tid: number;
		cid: number;
		seed: number | undefined;
	}[],
) => {
	const playoffSeries = await idb.cache.playoffSeries.get(g.get("season"));
	if (playoffSeries) {
		const { playIns, series } = playoffSeries;
		const byConf = await season.getPlayoffsByConf(g.get("season"));

		const findTeam = (seed: number, cid: number) => {
			// If byConf, we need to find the seed in the same conference, cause multiple teams will have this seed. Otherwise, can just check seed.
			const t = teams.find(
				(t) => seed === t.seed && (!byConf || cid === t.cid),
			);

			if (!t) {
				throw new Error("Team not found");
			}

			return t;
		};

		const tidsPlayoffs = new Set();

		const checkMatchups = (matchups: (typeof series)[0]) => {
			for (const matchup of matchups) {
				const home = findTeam(matchup.home.seed, matchup.home.cid);
				matchup.home.tid = home.tid;
				matchup.home.cid = home.cid;
				tidsPlayoffs.add(home.tid);
				if (matchup.away) {
					const away = findTeam(matchup.away.seed, matchup.away.cid);
					matchup.away.tid = away.tid;
					matchup.away.cid = away.cid;
					tidsPlayoffs.add(away.tid);
				}
			}
		};

		checkMatchups(series[0]!);

		if (playIns) {
			checkMatchups(playIns.flatMap((playIn) => playIn.slice(0, 2)));
		}

		await idb.cache.playoffSeries.put(playoffSeries);

		// Update schedule, since games might have changed
		await season.newSchedulePlayoffsDay();

		// Update teamSeasons, since playoffRoundsWon might need to be updated
		const teamSeasons = await idb.cache.teamSeasons.indexGetAll(
			"teamSeasonsBySeasonTid",
			[[g.get("season")], [g.get("season"), "Z"]],
		);
		for (const teamSeason of teamSeasons) {
			const playoffRoundsWon = tidsPlayoffs.has(teamSeason.tid) ? 0 : -1;
			if (playoffRoundsWon !== teamSeason.playoffRoundsWon) {
				teamSeason.playoffRoundsWon = playoffRoundsWon;
				await idb.cache.teamSeasons.put(teamSeason);
			}
		}

		await toUI("realtimeUpdate", [["playoffs"]]);
	}
};

const logFranchiseChange = async (
	t: Team,
	old: { region: string; name: string; colors: string; imgURL?: string },
) => {
	const kind: FranchiseChangeKind | undefined =
		old.region !== t.region
			? "relocation"
			: old.name !== t.name
				? "rename"
				: old.colors !== t.colors.join() || old.imgURL !== t.imgURL
					? "rebrand"
					: undefined;
	if (!kind) {
		return;
	}
	const season = g.get("season");
	const ts = await idb.cache.teamSeasons.indexGet("teamSeasonsByTidSeason", [
		t.tid,
		season,
	]);
	const change = {
		tid: t.tid,
		season,
		kind,
		from: `${old.region} ${old.name}`,
		to: `${t.region} ${t.name}`,
		fromRegion: old.region,
		toRegion: t.region,
		hype: ts?.hype,
	};
	const link = `<a href="${helpers.leagueUrl(["roster", `${t.abbrev}_${t.tid}`, season])}">${t.region} ${t.name}</a>`;
	const head =
		kind === "rebrand"
			? `The ${link} unveiled new colors and a new look.`
			: `The ${old.region} ${old.name} are now the ${link}.`;
	logEvent({
		text: `${head} ${fanReaction(change)}`,
		type:
			kind === "relocation"
				? "teamRelocation"
				: kind === "rename"
					? "teamRename"
					: "teamLogo",
		tids: [t.tid],
		showNotification: false,
		score: 20,
	});
};

const updateTeamInfo = async ({
	teams: newTeams,
	from,
}: {
	teams: {
		tid: number;
		cid?: number;
		did: number;
		region: string;
		name: string;
		abbrev: string;
		imgURL?: string;
		imgURLSmall?: string;
		pop: number | string;
		stadiumCapacity: number | string;
		colors: [string, string, string];
		jersey: string;
		disabled?: boolean;
	}[];
	from: "manageTeams" | "manageConfs";
}) => {
	const teams = await idb.cache.teams.getAll();

	const newTeamsByTid = groupByUnique(newTeams, "tid");

	// Like the UI: a team's status can't change during the regular season, playoffs or draft (its games and picks are already set)
	if (!PHASES_WHERE_TEAMS_CAN_BE_DISABLED.has(g.get("phase"))) {
		for (const t of teams) {
			const newTeam = newTeamsByTid[t.tid];
			if (newTeam && !!newTeam.disabled !== !!t.disabled) {
				throw new Error(
					"Teams can only be enabled or disabled during the preseason, draft lottery, after the draft, re-signing players, or free agency.",
				);
			}
		}
	}

	for (const t of teams) {
		const newTeam = newTeamsByTid[t.tid];
		if (!newTeam) {
			// manageConfs doesn't include disabled teams, on purpose
			if (from === "manageConfs" && t.disabled) {
				continue;
			} else {
				throw new Error(`New team not found for tid ${t.tid}`);
			}
		}

		// For the franchise reboot story (news with the fan reaction), when God Mode renames, moves or recolors a team
		const oldInfo = {
			region: t.region,
			name: t.name,
			colors: t.colors.join(),
			imgURL: t.imgURL,
		};

		if (newTeam.did !== undefined) {
			const divs = g.get("divs");
			const newDiv = divs.find((div) => div.did === newTeam.did) ?? divs[0];
			t.did = newDiv.did;
			t.cid = newDiv.cid;
		}

		t.region = newTeam.region;
		t.name = newTeam.name;
		t.abbrev = newTeam.abbrev;

		for (const key of ["imgURL", "imgURLSmall"] as const) {
			if (Object.hasOwn(newTeam, key)) {
				t[key] = newTeam[key];
				if (typeof t[key] === "string") {
					t[key] = helpers.stripBbcode(t[key]);
				}
			}
		}

		t.colors = newTeam.colors;
		t.jersey = newTeam.jersey;

		t.pop =
			typeof newTeam.pop === "number"
				? newTeam.pop
				: helpers.localeParseFloat(newTeam.pop);
		t.stadiumCapacity =
			typeof newTeam.stadiumCapacity === "number"
				? Math.round(newTeam.stadiumCapacity)
				: Number.parseInt(newTeam.stadiumCapacity);

		const disableTeam = newTeam.disabled && !t.disabled;
		const enableTeam = !newTeam.disabled && t.disabled;

		t.disabled = !!newTeam.disabled;

		if (Number.isNaN(t.pop)) {
			throw new Error("Invalid pop");
		}

		if (Number.isNaN(t.stadiumCapacity)) {
			throw new Error("Invalid stadiumCapacity");
		}

		await idb.cache.teams.put(t);

		if (from === "manageTeams" && !t.disabled && !enableTeam) {
			await logFranchiseChange(t, oldInfo);
		}

		if (enableTeam) {
			await draft.genPicks();
			await draft.deleteLotteryResultIfNoDraftYet();

			if (t.tid === g.get("userTid")) {
				await league.setGameAttributes({
					gameOver: false,
				});
				await updateStatus();
				await updatePlayMenu();
			}
		} else if (disableTeam) {
			await team.disable(t.tid);
		}

		// Also apply team info changes to this season
		if (actualPhase() < PHASE.PLAYOFFS) {
			let teamSeason: TeamSeasonWithoutKey | undefined =
				await idb.cache.teamSeasons.indexGet("teamSeasonsByTidSeason", [
					t.tid,
					g.get("season"),
				]);

			if (enableTeam) {
				const prevSeason = await idb.cache.teamSeasons.indexGet(
					"teamSeasonsByTidSeason",
					[t.tid, g.get("season") - 1],
				);

				teamSeason = team.genSeasonRow(t, prevSeason);
			}

			if (teamSeason && !t.disabled) {
				teamSeason.cid = t.cid;
				teamSeason.did = t.did;
				teamSeason.region = t.region;
				teamSeason.name = t.name;
				teamSeason.abbrev = t.abbrev;
				teamSeason.imgURL = t.imgURL;
				teamSeason.imgURLSmall = t.imgURLSmall;
				teamSeason.colors = t.colors;
				teamSeason.jersey = t.jersey;
				teamSeason.pop = t.pop;
				teamSeason.stadiumCapacity = t.stadiumCapacity;

				if (teamSeason.imgURLSmall === "") {
					delete teamSeason.imgURLSmall;
				}

				await idb.cache.teamSeasons.put(teamSeason);
			}
		}

		if (t.imgURLSmall === "") {
			delete t.imgURLSmall;
		}
	}

	await league.setGameAttributes({
		teamInfoCache: getTeamInfoCache(teams),

		// numActiveTeams is only needed when enabling a disabled team, and numTeams should never be needed. But might as well do these every time just to be sure, because it's easy.
		numActiveTeams: teams.filter((t) => !t.disabled).length,
		numTeams: teams.length,
	});

	await league.updateMeta();
};

const updateConfsDivs = async ({
	confs,
	divs,
	teams,
}: {
	confs: Conf[];
	divs: Div[];
	teams: (Omit<Parameters<typeof updateTeamInfo>[0]["teams"][number], "cid"> & {
		cid: number;
	})[];
}) => {
	// First some sanity checks to make sure they're consistent
	for (const div of divs) {
		const conf = confs.find((c) => c.cid === div.cid);
		if (!conf) {
			throw new Error("div has invalid cid");
		}
	}
	for (const t of teams) {
		const div = divs.find((d) => d.did === t.did);
		if (!div) {
			throw new Error("team has invalid did");
		}
		if (div.cid !== t.cid) {
			throw new Error("team has invalid cid");
		}
	}

	const currentTeams = await idb.cache.teams.getAll();
	for (const t of currentTeams) {
		if (t.disabled) {
			continue;
		}

		const info = teams.find((row) => row.tid === t.tid);
		if (!info) {
			throw new Error("Inconsistent teams");
		}
	}

	await league.setGameAttributes({ confs: confs as any, divs: divs as any });

	await updateTeamInfo({ teams, from: "manageConfs" });
};

const updateAwards = async (
	newAwards: Pick<Awards, "awards" | "season">,
	conditions: Conditions,
): Promise<any> => {
	const oldAwards = await idb.merged.awards.get(newAwards.season);

	if (!oldAwards) {
		throw new Error("oldAwards not found");
	}

	const playersAll = await idb.merged.players.getAll({
		activeSeason: newAwards.season,
	});
	const players = await player.formatAll(playersAll, {
		attrs: ["name", "pid"],
	});

	const awardsToDelete = getAwardsByPlayer(oldAwards.awards, players);
	const awardsToSave = getAwardsByPlayer(newAwards.awards, players);

	await idb.cache.awards.put({
		...oldAwards,
		...newAwards,
	});

	await updatePlayerAwards({
		awardsToDelete,
		awardsToSave,
		logEventInfo: {
			conditions,
		},
		season: newAwards.season,
	});
};

const upgrade65Estimate = async () => {
	// cursor is null if there are no saved box scores. Using IDBObjectStore.count() is slower if there are a lot of games
	const cursor = await idb.league.transaction("games").store.openKeyCursor();
	if (!cursor) {
		return {
			numFeats: 0,
			numPlayoffSeries: 0,
		};
	}

	const [numFeats, numPlayoffSeries] = await Promise.all([
		idb.league.count("playerFeats"),
		idb.league.count("playoffSeries"),
	]);

	return {
		numFeats,
		numPlayoffSeries,
	};
};

const upgrade65 = async () => {
	console.time("upgrade65");
	const transaction = idb.league.transaction(
		["games", "playerFeats", "playoffSeries"],
		"readwrite",
	);
	await upgradeGamesVersion65({
		transaction,
		stopIfTooMany: false,
		lid: g.get("lid"),
	});
	console.timeEnd("upgrade65");
};

// Apply the contract from the Customize Player form, which is the player's current contract or contract demand. p.contracts must be the player's actual contracts, not the ones sent from the UI. contractSeasons is for a contract with different amounts in different seasons, starting at the first season that can still be edited.
const applyCustomizedContract = (
	p: PlayerWithoutKey,
	originalTid: number | undefined,
	contractInput: FlatContractInfo,
	contractSeasons: CustomizedContractSeasons | undefined,
) => {
	if (contractSeasons && contractSeasons.amounts.length === 0) {
		throw new Error("Contract must have at least one season");
	}

	const prevCurrentContract =
		originalTid !== undefined && originalTid >= 0 && !p.contractDemand
			? getCurrentContract({ contracts: p.contracts, tid: originalTid })
			: undefined;

	// Retiring or moving to free agency ends the current contract, unless it was already fully paid. Nobody pays the rest of it.
	const endPrevCurrentContract = (reason: "retired" | "godMode") => {
		if (
			prevCurrentContract &&
			getContractExp(prevCurrentContract) >= getContractStartSeason()
		) {
			prevCurrentContract.endedEarly = {
				season: g.get("season"),
				phase: g.get("phase"),
				reason,
			};
		}
	};

	if (p.tid === PLAYER.RETIRED) {
		endPrevCurrentContract("retired");
		return;
	}

	const unsignedOnTeam =
		p.contractDemand !== undefined &&
		originalTid !== undefined &&
		originalTid >= 0;
	if (p.tid < 0 || unsignedOnTeam) {
		// Free agent, draft prospect, or unsigned player on a team
		if (contractSeasons) {
			throw new Error(
				"A contract demand can't have different amounts in different seasons",
			);
		}
		p.contractDemand = {
			...p.contractDemand,
			amount: contractInput.amount,
			exp: contractInput.exp,
		};

		if (p.tid < 0) {
			endPrevCurrentContract("godMode");
		}
		return;
	}

	if (prevCurrentContract) {
		// Keep seasons that were already paid, and change the rest
		const firstEditableSeason = Math.max(
			prevCurrentContract.start,
			getContractStartSeason(),
		);
		const amounts = prevCurrentContract.amounts.slice(
			0,
			firstEditableSeason - prevCurrentContract.start,
		);

		if (contractSeasons) {
			checkContractSeasonsStart(contractSeasons, firstEditableSeason);
			amounts.push(...contractSeasons.amounts);
		} else {
			for (let s = firstEditableSeason; s <= contractInput.exp; s++) {
				amounts.push(contractInput.amount);
			}
		}

		if (amounts.length > 0) {
			prevCurrentContract.amounts = amounts;
		}
		return;
	}

	// Moving to a team, so he needs a contract
	const contract = createContract({
		contract: contractSeasons
			? {
					amount: contractSeasons.amounts[0]!,
					exp: contractSeasons.start + contractSeasons.amounts.length - 1,
				}
			: contractInput,
		type: "unknown",
	});
	if (contractSeasons) {
		checkContractSeasonsStart(contractSeasons, contract.start);
		contract.amounts = contractSeasons.amounts;
	}
	addContract(p, contract);
};

type CustomizedContractSeasons = {
	start: number;
	amounts: number[];
};

// The UI shows seasons starting from when the form was loaded, which could be out of date, like if the phase changed since then
const checkContractSeasonsStart = (
	contractSeasons: CustomizedContractSeasons,
	start: number,
) => {
	if (contractSeasons.start !== start) {
		throw new Error(
			`Contract seasons start in ${contractSeasons.start}, but the first season that can be edited is ${start}. Reload the page and try again.`,
		);
	}
};

const upsertCustomizedPlayer = async (
	{
		p: pInput,
		contractSeasons,
		originalTid,
		season,
		recomputePosOvrPot,
		keepPot,
	}: {
		p: PlayerWithoutKey & {
			// The contract fields in the form
			contract: FlatContractInfo;
		};

		// If the form has different amounts in different seasons
		contractSeasons: CustomizedContractSeasons | undefined;

		originalTid: number | undefined;
		season: number;
		recomputePosOvrPot: boolean;

		// Keep the pot in the form even though ratings changed, for "Regenerate build", which promises pot is unchanged
		keepPot?: boolean;
	},
	conditions: Conditions,
): Promise<number> => {
	const { contract: contractInput, ...p } = pInput;

	// Hall of Fame words (worker/util/hofStory.ts) are written again from the edited player the next time they are shown
	delete p.hofStory;

	if (p.tid >= 0) {
		const t = await idb.cache.teams.get(p.tid);
		if (!t) {
			throw new Error("Invalid tid");
		}

		if (t.retiredJerseyNumbers) {
			const retiredJerseyNumbers = t.retiredJerseyNumbers.map(
				(row) => row.number,
			);
			const jerseyNumber = helpers.getJerseyNumber(p);
			if (jerseyNumber && retiredJerseyNumbers.includes(jerseyNumber)) {
				throw new Error(
					`Jersey number "${jerseyNumber}" is retired by the ${t.region} ${t.name}. Either un-retire it at Team > History or pick a new number.`,
				);
			}
		}

		delete p.numPlayersTradedAwayNormalized;

		// When switching teams, reset some stuff, especially ptModifier
		if (p.tid !== originalTid) {
			p.numDaysFreeAgent = 0;
			p.gamesUntilTradable = 0;
			p.ptModifier = 1;
			delete p.shotPlan;
			delete p.shotProfile;
		}
	}

	// Contracts can't be edited directly in the UI, so use the current ones, which might have changed since the UI got them (like payments from games played)
	const prevPlayer =
		p.pid !== undefined ? await idb.merged.players.get(p.pid) : undefined;
	p.contracts = prevPlayer ? helpers.deepCopy(prevPlayer.contracts) : [];

	// Without God Mode the UI never gets trait seeds (they'd reveal hidden traits), and can't edit them anyway
	if (prevPlayer && !g.get("godMode")) {
		if (prevPlayer.traits) {
			p.traits = helpers.deepCopy(prevPlayer.traits);
		} else {
			delete p.traits;
		}
	}
	// His trajectory seed (secret aging curve) never goes to the UI either
	if (prevPlayer?.trajectorySeed !== undefined) {
		p.trajectorySeed = prevPlayer.trajectorySeed;
	} else {
		delete p.trajectorySeed;
	}
	// Sub-ratings: the UI never gets his seed and hidden growth profile
	if (prevPlayer?.subP) {
		p.subP = helpers.deepCopy(prevPlayer.subP);
	} else {
		delete p.subP;
	}
	// A hand-edited college is where his pre-draft path ends now, so his bio and College/Overseas page agree
	if (__SPORT === "basketball" && prevPlayer) {
		draft.renamePathSchool(p as any, prevPlayer.college);
	}
	applyCustomizedContract(p, originalTid, contractInput, contractSeasons);
	updateOwedByTids(p);

	// League Extras "Face Aging": an edited face is locked from aging unless "Allow aging" is ticked
	const ageFreshFace = faceAgingOnCustomize(
		p as any,
		prevPlayer as any,
		g.get("season"),
	);

	// Handle making player a FA
	if (p.tid === PLAYER.FREE_AGENT && originalTid !== PLAYER.FREE_AGENT) {
		player.addToFreeAgents(p, await getNumPlayersTradedAwayNormalizedAll());
	}

	p.imgURL = helpers.stripBbcode(p.imgURL);

	// Expanded ratings: diq is the average of perimeter and interior defense. The form keeps them in sync when either is edited; a diq
	// changed some other way (Regenerate build) moves both.
	if (__SPORT === "basketball" && expandedRatingsOn()) {
		ensureExpandedRatings(p);
		syncExpandedToCompat(last(p.ratings));
	}

	// Sub-ratings: the form keeps each base equal to its subs; a base changed some other way moves its subs (keeping the shape)
	if (__SPORT === "basketball") {
		ensureSubs(p as any);
	}

	// Fix draft and ratings season
	if (p.tid === PLAYER.UNDRAFTED) {
		if (p.draft.year < season) {
			p.draft.year = season;
		}

		// Once a new draft class is generated, if the next season hasn't started, need to bump up year numbers
		if (p.draft.year === season && actualPhase() >= PHASE.RESIGN_PLAYERS) {
			p.draft.year += 1;
		}

		last(p.ratings).season = p.draft.year;
	} else if (p.tid !== PLAYER.RETIRED) {
		p.retiredYear = Infinity;

		// If a player was a draft prospect (or some other weird shit happened), ratings season might be wrong
		last(p.ratings).season = g.get("season");
	}

	// If player was retired, add ratings (but don't develop, because that would change ratings)
	if (originalTid === PLAYER.RETIRED && p.tid !== PLAYER.RETIRED) {
		if (g.get("season") - last(p.ratings).season > 0) {
			player.addRatingsRow(p);
		}
		// Hall of Fame ballot: a fresh one when he retires again (unless he was inducted). Also his retirement reason, a jersey ceremony
		// still to come and a number already retired for him (back in circulation)
		await clearRetirementOnComeback(p as Player);
	}

	// If player is now retired, check HoF eligibility
	if (
		typeof p.pid === "number" &&
		p.tid === PLAYER.RETIRED &&
		originalTid !== PLAYER.RETIRED
	) {
		await player.retire(p as Player, conditions, {
			forceHofNotification: true,
		});
	}

	// Recalculate player pos, ovr, pot, and values if necessary
	const originalPot = last(p.ratings).pot;
	await player.develop(p, 0);
	if (keepPot) {
		last(p.ratings).pot = originalPot;
		if (p.tid === PLAYER.UNDRAFTED) {
			p.draft.pot = originalPot;
		}
	} else if (!recomputePosOvrPot) {
		// Make sure not to randomly change pot if it was not necessary (no ratings/age change, and in non-basketball sports no pos change).
		// Why do this here, rather than just calling develop only if this stuff changed? Because develop handles PlayerRatings.pos being set to the right value too, and that can change in BBGM even if no ratings change.
		last(p.ratings).pot = originalPot;
	}
	await player.updateValues(p);

	// His ratings were edited by hand, so his archetype for this season is read again
	if (__SPORT === "basketball" && p.tid >= PLAYER.FREE_AGENT) {
		storeArchetype(p as Player, await getLeagueNorms());
	}

	if (p.tid >= 0 && p.tid !== originalTid) {
		if (!p.transactions) {
			p.transactions = [];
		}
		p.transactions.push({
			season: g.get("season"),
			phase: g.get("phase"),
			tid: p.tid,
			type: "godMode",
		});
	}

	// Fill in player names for relatives
	const relatives: Relative[] = [];

	const getInverseType = (type: Player["relatives"][number]["type"]) => {
		let type2: typeof type;
		if (type === "father") {
			type2 = "son";
		} else if (type === "son") {
			type2 = "father";
		} else {
			type2 = "brother";
		}

		return type2;
	};

	const ensureRelationExists = async (
		p: Player,
		p2: Player,
		type: Player["relatives"][number]["type"],
	) => {
		const type2 = getInverseType(type);

		let name = p.firstName;
		if (p.lastName) {
			name += ` ${p.lastName}`;
		}

		const existingRelation = p2.relatives.find(
			(rel) => rel.type === type2 && rel.pid === p.pid,
		);
		if (existingRelation) {
			// We found relation! Make sure name is correct
			if (name !== existingRelation.name) {
				existingRelation.name = name;
				await idb.cache.players.put(p2);
			}
		} else {
			// Need to add this relation
			p2.relatives.push({
				type: type2,
				pid: p.pid,
				name,
			});
			await idb.cache.players.put(p2);
		}
	};

	for (const rel of p.relatives) {
		const p2 = await idb.merged.players.get(rel.pid);

		if (p2) {
			rel.name = p2.firstName;
			if (p2.lastName) {
				rel.name += ` ${p2.lastName}`;
			}
		}

		if (rel.name !== "") {
			// This will keep names of deleted players too, just not blank entries
			relatives.push(rel);
		}
	}

	p.relatives = relatives;

	if (prevPlayer) {
		// Any relation in here that is no longer in p should be deleted in the corresponding player too
		for (const prevRel of prevPlayer.relatives) {
			const currentRel = p.relatives.find(
				(rel) => rel.type === prevRel.type && rel.pid === prevRel.pid,
			);
			if (!currentRel) {
				// prevRel has been deleted!
				const p2 = await idb.merged.players.get(prevRel.pid);
				if (p2) {
					p2.relatives = p2.relatives.filter(
						(rel) =>
							!(
								rel.type === getInverseType(prevRel.type) &&
								rel.pid === prevPlayer.pid
							),
					);
					await idb.cache.players.put(p2);
				}
			}
		}

		// If the injury was added in this edit, do some stuff depending on what the previous injury was
		const editedInjuryType = p.injury.type !== prevPlayer.injury.type;
		const editedInjuryGames =
			p.injury.gamesRemaining !== prevPlayer.injury.gamesRemaining;
		if (editedInjuryType || editedInjuryGames) {
			let lastInjuriesEntry = p.injuries.at(-1);
			if (lastInjuriesEntry?.type !== prevPlayer.injury.type) {
				// If somehow injuries does not contain the previous injury, ignore it
				lastInjuriesEntry = undefined;
			}

			// Was the injury type changed, or just the duration of injury?
			if (editedInjuryType) {
				// Adjust prevInjuriesEntry, since that old injury no longer applies and it healed prematurely
				if (lastInjuriesEntry) {
					finishInjuryRecord({
						injury: prevPlayer.injury,
						injuries: p.injuries,
					});
					lastInjuriesEntry.games -= prevPlayer.injury.gamesRemaining;
					if (lastInjuriesEntry.games <= 0) {
						// Injury was edited before any days were simmed
						p.injuries.pop();
					}
				}

				// A new injury: its own count of games missed, and no outlook or treatment carried over from the old one (an injury
				// made by hand shows its exact games)
				delete p.injury.spread;
				delete p.injury.treatment;
				delete p.injury.treatmentOpen;
				delete p.injury.score;
				if (p.injury.type === "Healthy") {
					delete p.injury.gamesMissed;
					// Injury Depth: healed outright, so no minutes restriction or return period either
					delete p.health;
				} else {
					p.injury.gamesMissed = 0;
					p.injuries.push({
						season: g.get("season"),
						games: p.injury.gamesRemaining,
						type: p.injury.type,
					});
				}
			} else {
				// Only the duration of injury was changed, so adjust lastInjuriesEntry to reflect that
				if (lastInjuriesEntry) {
					const extraGames =
						p.injury.gamesRemaining - prevPlayer.injury.gamesRemaining;
					lastInjuriesEntry.games += extraGames;
					if (lastInjuriesEntry.games <= 0) {
						// Injury was edited before any days were simmed
						p.injuries.pop();
					}
				} else if (p.injury.type !== "Healthy" && p.injury.gamesRemaining > 0) {
					// An injury with no record (from before records were kept, or made healthy by hand with games left): record it
					p.injury.gamesMissed ??= 0;
					p.injuries.push({
						season: g.get("season"),
						games: p.injury.gamesRemaining,
						type: p.injury.type,
					});
				}
			}
		}
	} else if (p.injury.type !== "Healthy" && p.injury.gamesRemaining > 0) {
		// A new player created injured: his injury goes on record too
		p.injuries ??= [];
		const lastEntry = p.injuries.at(-1);
		if (
			lastEntry?.type !== p.injury.type ||
			lastEntry.season !== g.get("season")
		) {
			p.injury.gamesMissed = 0;
			p.injuries.push({
				season: g.get("season"),
				games: p.injury.gamesRemaining,
				type: p.injury.type,
			});
		}
	}

	if (p.tid >= 0) {
		let jerseyNumber = p.jerseyNumber;
		if (jerseyNumber === undefined && actualPhase() <= PHASE.PLAYOFFS) {
			// If no specified jersey number and it's during the season
			jerseyNumber = await player.genJerseyNumber(p);
		}
		if (jerseyNumber !== undefined) {
			// Update stats row if necessary
			player.setJerseyNumber(p, jerseyNumber);

			// Extra write so genJerseyNumber sees it
			await idb.cache.players.put(p);

			// If jersey number is the same as a teammate, edit the teammate's
			const conflicts = (
				await idb.cache.players.indexGetAll("playersByTid", p.tid)
			).filter((p2) => p2.pid !== p.pid && p2.jerseyNumber === jerseyNumber);
			for (const conflict of conflicts) {
				const newJerseyNumber = await player.genJerseyNumber(conflict);
				player.setJerseyNumber(conflict, newJerseyNumber);
				await idb.cache.players.put(conflict);
			}
		}
	}

	// Save to database, adding pid if it doesn't already exist
	await idb.cache.players.put(p);

	// A generated face nobody edited is aged to his age, now that he has a pid (its seed)
	if (ageFreshFace && featureOn("faceAging") && typeof p.pid === "number") {
		if (agePlayerFace(p as any, g.get("season"))) {
			await idb.cache.players.put(p);
		}
	}

	// Basketball player traits: new players get seeds from the league seed and pid now that the pid is known, edited ones keep (and repair) theirs
	if (__SPORT === "basketball" && typeof p.pid === "number") {
		const pWithPid = p as Player;
		const changed = pWithPid.traits
			? player.ensureTraits(pWithPid)
			: (player.initTraits(pWithPid), true);
		if (changed) {
			await idb.cache.players.put(pWithPid);
		}

		// 2K badges for a new player (created or cloned: a clone's copied entry could hold a second Legend), one whose ratings were
		// edited, or one without badges this season (unretired), against this season's cutoffs
		if (
			!prevPlayer ||
			JSON.stringify(last(prevPlayer.ratings)) !==
				JSON.stringify(last(pWithPid.ratings)) ||
			!pWithPid.badges2k?.some((e) => e.season === g.get("season"))
		) {
			await refreshTieredBadgesFor(pWithPid);
		}
	}

	// Only after pid is known - update current relatives
	for (const rel of p.relatives) {
		const p2 = await idb.merged.players.get(rel.pid);

		if (p2) {
			await ensureRelationExists(p as Player, p2, rel.type);
		}
	}

	// In case a player was injured or moved to another team
	await recomputeLocalUITeamOvrs();

	// @ts-expect-error
	return p.pid;
};

const clearTrade = async (
	type: "all" | "other" | "user" | "keepUntradeable",
) => {
	await trade.clear(type);
	await toUI("realtimeUpdate", []);
};

const createTrade = async (teams: TradeTeams) => {
	await trade.create(teams);
	await toUI("realtimeUpdate", []);
};

const proposeTrade = async (forceTrade: boolean, conditions: Conditions) => {
	const result = await trade.propose(forceTrade);
	const { accepted, message } = result;
	const undo = result.accepted ? result.undo : undefined;
	const explanation = result.explanation;
	const counterOffers =
		!result.accepted && "counterOffers" in result
			? result.counterOffers
			: undefined;
	const patience = "patience" in result ? result.patience : undefined;
	await toUI("realtimeUpdate", []);

	let undoKey;
	if (undo) {
		undoKey = local.undoLog.add(undo, [
			"advanceDay",
			"leagueChange",
			"newPhase",
		]);
	}

	return {
		accepted,
		counterOffers,
		explanation,
		message,
		patience,
		undoKey,
	};
};

const toggleColaOptOut = async () => {
	const t = await idb.cache.teams.get(g.get("userTid"));
	assertDefined(t);

	if (t.draftLottery?.type === "cola") {
		if (t.draftLottery.optOut) {
			delete t.draftLottery.optOut;
		} else {
			t.draftLottery.optOut = true;
		}
	} else {
		// Should never happen
		t.draftLottery = {
			type: "cola",
			chances: 0,
			optOut: true,
		};
	}
	await idb.cache.teams.put(t);

	await toUI("realtimeUpdate", [["draftLottery"]]);
};

const toggleTradeDeadline = async () => {
	const currentPhase = g.get("phase");
	if (currentPhase === PHASE.AFTER_TRADE_DEADLINE) {
		await league.setGameAttributes({
			phase: PHASE.REGULAR_SEASON,
		});

		await updatePlayMenu();
		await toUI("realtimeUpdate", [["newPhase"]]);
	} else if (currentPhase === PHASE.REGULAR_SEASON) {
		await league.setGameAttributes({
			phase: PHASE.AFTER_TRADE_DEADLINE,
		});

		// Delete scheduled trade deadline
		const schedule = await season.getSchedule();
		const tradeDeadline = schedule.find(
			(game) => game.homeTid === -3 && game.awayTid === -3,
		);
		if (tradeDeadline) {
			await idb.cache.schedule.delete(tradeDeadline.gid);
			await toUI("deleteGames", [[tradeDeadline.gid]]);
		}

		await updatePlayMenu();
		await toUI("realtimeUpdate", [["newPhase"]]);
	}
};

const tradeCounterOffer = async () => {
	const response = await trade.makeItWorkTrade();
	await toUI("realtimeUpdate", []);
	return response;
};

// Add, change or remove (spec null) a condition on a pick in the current 2-team trade
const setTradePickCondition = async ({
	dpid,
	spec,
}: {
	dpid: number;
	spec: PickConditionSpec | null;
}) => {
	const tr = await trade.get();
	const teams = helpers.deepCopy(tr.teams);
	for (const t of teams) {
		const conditions = (t.pickConditions ?? []).filter((c) => c.dpid !== dpid);
		if (spec && t.dpids.includes(dpid)) {
			conditions.push({ ...spec, dpid });
		}
		t.pickConditions = conditions;
	}
	const teams2 = await trade.updatePlayers(teams);
	await toUI("realtimeUpdate", []);
	if (
		spec &&
		!teams2.some((t) => t.pickConditions?.some((c) => c.dpid === dpid))
	) {
		const dp = await idb.cache.draftPicks.get(dpid);
		const error = dp
			? validatePickConditionSpec(spec, dp, getNumPicksPerRound())
			: "Invalid pick.";
		return (
			error ??
			"That condition isn't possible for this pick (for a swap, the other team needs its own pick in the same round)."
		);
	}
};

const updateTrade = async (teams: TradeTeams) => {
	await trade.updatePlayers(teams);
	await toUI("realtimeUpdate", []);
};

const validatePointsFormula = (pointsFormula: string) => {
	if (pointsFormula !== "") {
		new PointsFormulaEvaluator(pointsFormula);
	}
};

const validatePlayoffSettings = async ({
	numRounds,
	numPlayoffByes,
	numActiveTeams,
	playIn,
	playoffsByConf,
	confs,
}: {
	numRounds: number;
	numPlayoffByes: number;
	numActiveTeams: number | undefined;
	playIn: boolean;
	playoffsByConf: boolean;
	confs: GameAttributesLeague["confs"];
}) => {
	// Season doesn't matter, since we provide overrides and skipPlayoffSeries
	const byConf = await season.getPlayoffsByConf(Infinity, {
		skipPlayoffSeries: true,
		playoffsByConf,
		confs,
	});

	season.validatePlayoffSettings({
		numRounds,
		numPlayoffByes: season.getNumPlayoffByes({ numPlayoffByes, byConf }),
		numActiveTeams,
		playIn,
		byConf,
	});
};

const getSavedTrade = async (hash: string) => {
	const value = await idb.cache.savedTrades.get(hash);

	// Use 1 and 0 rather than boolean for consistency with watch list, and in case we want to add more trade lists in the future
	return value ? 1 : 0;
};

const setSavedTrade = async ({
	saved,
	hash,
	tid,
}: {
	saved: number;
	hash: string;
	tid: number;
}) => {
	if (saved !== 0) {
		await idb.cache.savedTrades.put({ hash, tid });
	} else {
		await idb.cache.savedTrades.delete(hash);
	}

	await toUI("realtimeUpdate", [["savedTrades"]]);
};

const clearSavedTrades = async (hashes: string[]) => {
	for (const hash of hashes) {
		await idb.cache.savedTrades.delete(hash);
	}

	await toUI("realtimeUpdate", [["savedTrades"]]);
};

// The rules validateEditedSchedule checks a schedule from the editor against, from the saved schedule and the league
const getEditedScheduleRulesWorker = async (
	scheduleBefore: { homeTid: number; awayTid: number }[],
) =>
	getEditedScheduleRules({
		activeTids: new Set(
			(await idb.cache.teams.getAll())
				.filter((t) => !t.disabled)
				.map((t) => t.tid),
		),
		allStarGameAlreadyHappened: !!(await idb.cache.allStars.get(
			g.get("season"),
		)),
		allStarGameSetting: g.get("allStarGame"),
		phase: g.get("phase"),
		scheduleHasAllStarGame: scheduleBefore.some(
			(game) => game.homeTid === -1 && game.awayTid === -2,
		),
	});

// Normally use season.setSchedule, but this skips various checks and saves exactly what the user has edited
const setScheduleFromEditor = async ({
	regenerated,
	schedule,
}: {
	regenerated: boolean;
	schedule: View<"scheduleEditor">["schedule"];
}) => {
	// Check the edited schedule before saving anything: the game loop assumes each team plays at most once a day and the
	// All-Star Game and trade deadline are alone on their days
	const scheduleBefore = await idb.cache.schedule.getAll();
	const errorMessage = validateEditedSchedule(
		schedule.filter((game) => game.type !== "placeholder"),
		await getEditedScheduleRulesWorker(scheduleBefore),
	);
	if (errorMessage !== undefined) {
		throw new Error(errorMessage);
	}

	if (regenerated) {
		// It's the regular season with 0 games played and we're allowed to regenerate the schedule (see canRegenerateSchedule). In that case, season.newSchedule uses the latest settings for numGames/numGamesConf/numGamesDiv/divs, both because that's what the user would want (tweaking schedule settings) and because numGamesConf/numGamesDiv are currently not wrapped. So if we know numGames or divs has changed for next season, we need to update the setting for those (and also confs for consistency) to apply to this season.
		// Originally I added this so updateClinchedPlayoffs would work correctly, but now updateClinchedPlayoffs uses the actual upcoming schedule rather than (numGames - GP) so this shouldn't affect that now. TBH I'm not sure if this matters for other things, but probably it does for something at least!
		const season = g.get("season");
		const toAdjust = ["numGames", "divs", "confs"] as const;
		for (const key of toAdjust) {
			const value = g.getRaw(key);
			if (value.length > 1) {
				const updated = helpers.deepCopy(value);

				const lastValue = updated.at(-1)!;
				if (lastValue.start === season + 1) {
					// We need to update! Either change last entry to current season, or delete 2nd-last entry and overwrite 2nd-last one with current value (if 2nd-last entry was only for this season).

					const secondLastValue = updated.at(-2)!;
					if (secondLastValue.start === season) {
						updated.pop();
						secondLastValue.value = lastValue.value;
					} else {
						lastValue.start = season;
					}

					await idb.cache.gameAttributes.put({
						key,
						value: updated,
					});
					g.setWithoutSavingToDB(key, updated);
				}
			}
		}
	}

	// Marquee Games: tags of games whose teams or holiday day were edited no longer apply
	const edited = fixEditedScheduleTags(
		schedule
			.filter(
				(game) => game.type !== "placeholder" && game.type !== "completed",
			)
			.map((game) => ({ ...game })),
		regenerated && lastRegeneratedSchedule
			? lastRegeneratedSchedule
			: scheduleBefore,
	);
	lastRegeneratedSchedule = undefined;

	await idb.cache.schedule.clear();
	await idb.cache.schedule.addAll(
		edited.map((game) => omit(game, ["gid", "type"])),
	);

	// Realistic schedule length: keep the daily processes and the rest days calibrated to the edited schedule, like
	// newPhaseRegularSeason does (which leaves both alone in college mode)
	if (
		!isCollege() &&
		(g.get("phase") === PHASE.REGULAR_SEASON ||
			g.get("phase") === PHASE.AFTER_TRADE_DEADLINE)
	) {
		const dayScale = getScheduleDayScale(
			schedule.filter((game) => game.type !== "placeholder"),
		);
		if (dayScale !== g.get("scheduleDayScale")) {
			await league.setGameAttributes({ scheduleDayScale: dayScale });
		}
		const spread = getEditedScheduleSpread(
			dayScale,
			season.realisticScheduleOn(),
		);
		if (g.get("scheduleSpread") !== spread) {
			await league.setGameAttributes({ scheduleSpread: spread });
		}
	}

	// This is needed in case the upcoming game was edited/deleted
	await initUILocalGames();
};

// Schedule editor's "Auto-repair 3-in-4s" (its "Validate schedule" panel): the edited schedule with games moved out of 3 games in
// 4 nights, not saved
const repairEditedSchedule = async (
	schedule: View<"scheduleEditor">["schedule"],
) => {
	const errorMessage = validateEditedSchedule(
		schedule.filter((game) => game.type !== "placeholder"),
		await getEditedScheduleRulesWorker(await idb.cache.schedule.getAll()),
	);
	if (errorMessage !== undefined) {
		throw new Error(errorMessage);
	}
	return repairEditedScheduleThreeInFour(schedule);
};

// Marks the worker as busy (which spins the logo in the UI) while function runs. For slow things.
const whileWorkerBusy =
	<Args extends unknown[], Return>(cb: (...args: Args) => Promise<Return>) =>
	(...args: Args) =>
		lock.whileWorkerBusy(() => cb(...args));

const api = {
	actions,
	archetypes,
	awardSettings,
	eightyTwoZeroDraft,
	exhibitionGame,
	hype,
	leagueFileUpload,
	playMenu,
	recordsBook,
	regenerateRatings,
	scoutingReports,
	toolsMenu,
	undoLog,
	main: {
		acceptContractNegotiation,
		addTeam,
		advancedPlayerSearch,
		allStarDraftAll,
		allStarDraftOne,
		allStarDraftUser,
		allStarDraftReset,
		allStarDraftSetPlayers,
		allStarGameNow,
		autoSortRoster,
		beforeView,
		cancelContractNegotiation,
		checkAccount: checkAccount2,
		checkParticipationAchievement,
		clearInjuries,
		clearSavedTrades,
		clearNotes,
		clearTrade,
		clearWatchList,
		collegeAutoTargets,
		collegeSetAutoRecruit,
		collegeSetRedshirt,
		collegeRecruitAction,
		collegeAdvanceRecruitingWeek,
		collegeRespondToOffer,
		collegeSetTarget,
		getLinkableCollegeLeagues,
		importLinkedCollegeClass: () => importLinkedCollegeClass(),
		setLinkedCollege,
		createLeague: whileWorkerBusy(createLeague),
		createTrade,
		deleteOldData: whileWorkerBusy(deleteOldData),
		storageSizes,
		deleteScheduledEvent,
		deleteScheduledEvents,
		discardUnsavedProgress,
		draftLottery,
		draftUser,
		dunkGetProjected,
		dunkSetControlling,
		contestSetPlayers,
		dunkSimNext,
		dunkUser,
		evalOnWorker,
		exportDraftClass,
		exportGame,
		getExportFilename,
		getTraitLeagueSeed,
		exportPlayerAveragesCsv,
		exportPlayerGamesCsv,
		generateFace: generateFace2,
		getAutoPos,
		getBornLoc,
		getDefaultInjuries,
		getDefaultNewLeagueSettings,
		getDefaultTragicDeaths,
		getDiamondInfo,
		getJerseyNumberConflict,
		getLeagueInfo,
		getLeagueName,
		getLeagues,
		getNegotiationProps,
		getPlayerContractPanel,
		decideTeamOption,
		renounceRights,
		decideOfferSheet,
		signTwoWayContract,
		convertTwoWayContract,
		getNumPlayoffTeams,
		getPlayerGraphStat,
		getPlayersCommandPalette,
		getLocal,
		getPlayerBioInfoDefaults,
		getPlayerRangeFooterStats,
		getPlayersForExport,
		getPlayerProfileExport,
		getPlayerProfileExportSections,
		getSeasonPackGames,
		getSeasonPackInfo,
		getTeamSeasonExport,
		getTeamSeasonExportSections,
		getPlayerWatch,
		getProjectedAttendance,
		getRandomCollege,
		getRandomCountry,
		getRandomInjury,
		getRandomJerseyNumber,
		getRandomName,
		getRandomRatings,
		getRandomTeams,
		previewGameSim,
		getStorylineWhy,
		getRecentLeagueAchievements,
		getPlayersForScheduledEvents,
		getSavedTrade,
		getTeamGraphStat,
		getTradingBlockOffers,
		ping,
		prefetchRealPlayerStats,
		handleUploadedDraftClass,
		generateCollegeStats,
		removeCollegeStats,
		generateCollegeStatsAllClasses,
		scoutProspect,
		updateDraftBoard,
		setDraftBoardAutoDraft,
		runMockDraft,
		getProProjections,
		getDraftDayInfo,
		getDraftSlotHof,
		getDraftPickValueChart,
		getDraftNightOffers,
		declineDraftNightOffer,
		acceptDraftNightOffer,
		staffAction,
		staffDepthAction,
		getSidebarCounts,
		offEmphasisAction,
		idbCacheFlush,
		importPlayers,
		importPlayersGetReal,
		dismissAiTradeOffer,
		evaluateMultiTeamTrade,
		makeItWorkMultiTeamTrade,
		proposeMultiTeamTrade,
		incrementTradeProposalsSeed,
		acceptAiTradeOffer,
		requestAiTradeOffers,
		getRumorsCard,
		init,
		initGold,
		loadRetiredPlayers,
		lockSet,
		ovr,
		proposeTrade,
		ratingsStatsPopoverInfo,
		reSignAll,
		signAndTradePlayer,
		realtimeUpdate,
		regenerateDraftClass,
		regenerateAllDraftClasses,
		// Draft Scouting: the classes of another page
		draftScoutingSeasons: getDraftScoutingSeasons,
		regenerateSchedule,
		releasePlayer,
		stashDraftPick,
		bringOverStashed,
		getStretchInfo,
		expandVote,
		relocateVote,
		cloneLeague: whileWorkerBusy(cloneLeague),
		removeLeague,
		removePlayers,
		reorderDepthDrag,
		reorderDraftDrag,
		reorderRosterDrag,
		resetPlayingTime,
		retiredJerseyNumberDelete,
		retiredJerseyNumberUpsert,
		runBefore,
		setForceWin,
		setForceWinAll,
		setGOATFormula,
		setLocal,
		setNote,
		setSavedTrade,
		setScheduleFromEditor,
		repairEditedSchedule,
		updateExpansionDraftSetup,
		advanceToPlayerProtection,
		autoProtect,
		cancelExpansionDraft,
		updateProtectedPlayers,
		startExpansionDraft,
		startFantasyDraft,
		switchTeam,
		setGmSuccessor,
		submitBracketPicks,
		takeControlTeam,
		threeSimNext,
		toggleColaOptOut,
		toggleTradeDeadline,
		tradeCounterOffer,
		onLiveSimOver,
		updateAwards,
		updateBudget,
		startOwnerProject,
		overrideOwnerMandate,
		chooseCommercialOffer,
		updateConfsDivs,
		updateDefaultSettingsOverrides,
		updateGameAttributes,
		updateGameAttributesGodMode,
		rerollLeagueSalt,
		updateKeepRosterSorted,
		updateCoachDelegation,
		updateLineupPreset,
		setNegotiationRolePromise,
		updateKeyboardShortcuts,
		updateLeague,
		updateMultiTeamMode,
		updateOptions,
		updatePlayThroughInjuries,
		setLoadManagement,
		setInjuryTreatment,
		draftLotteryWhatIf,
		updatePlayerWatch,
		updatePlayersWatch,
		updatePlayingTime,
		updateShotPlan,
		updateShotProfile,
		updateDefScheme,
		updatePlayoffTeams,
		updateTeamInfo,
		updateTrade,
		setTradePickCondition,
		upgrade65,
		upgrade65Estimate,
		upsertCustomizedPlayer,
		upsertScheduledEvent,
		validatePointsFormula,
		validatePlayoffSettings,
	},
};

export default api;

export type WorkerAPICategory = keyof typeof api;

registerGlobal({ api });
