import type { AdvCareer } from "./advStats.ts";
import type { StoredSubInfo } from "./subRatingsGen.ts";
import type { GenVariety } from "./prospectVariety.ts";
import type { RumorState } from "./rumors/types.ts";
import type { SystemTrends } from "./coachSystems.ts";
import * as z from "zod";
import type { IsExact } from "conditional-type-checks";
import type { FaceConfig } from "facesjs";
import type { FaceAging } from "./faceAging.ts";
import type { ReactNode } from "react";
import type { RBState } from "./recordsBook.ts";
import type { NotificationFilter } from "./notificationCategories.ts";
import type { MarqueeKind } from "./marquee.ts";
import type { DraftCombineResult } from "./draftCombine.ts";
import type { CapExceptionType, TeamCapExceptions } from "./capExceptions.ts";
import type * as views from "../worker/views/index.ts";

import {
	awardSettingsSchema,
	type AwardPlayer,
	type AwardInfoCommon,
	type AwardInfoIndividual,
	type AwardInfoTeam,
	type AwardSettingIndividual,
	type AwardSettingTeam,
	type AwardSettings,
	type PlayerAwardBuiltIn,
	type PlayerAwardSimple,
	type PlayerAward,
	type Award,
	type Awards,
	TEAM_SELECTIONS,
	isAllDefensiveAward,
	isTeamSelection,
	withAllDefensiveTeamSelection,
	type TeamSelection,
} from "../../common/types.ts";

export {
	awardSettingsSchema,
	type AwardPlayer,
	type AwardInfoCommon,
	type AwardInfoIndividual,
	type AwardInfoTeam,
	type AwardSettingIndividual,
	type AwardSettingTeam,
	type AwardSettings,
	type PlayerAwardBuiltIn,
	type PlayerAwardSimple,
	type PlayerAward,
	type Award,
	type Awards,
	TEAM_SELECTIONS,
	isAllDefensiveAward,
	isTeamSelection,
	withAllDefensiveTeamSelection,
	type TeamSelection,
};

// Would be nice to make .at(-1) return T but idk how, so use the `last` function instead!
export type NonEmptyArray<T> = [T, ...T[]];

export type Env = {
	bbgmVersion: string;
	enableLogging: boolean;
	heartbeatID: string;
	mobile: boolean;
	useSharedWorker: boolean;
};

declare global {
	var bbgm: any; // Just for debugging, in worker and UI
	var stream0: unknown; // Only in worker, see where it is assigned
	interface Window {
		// Started by index.html, taken by ui/util/promiseWorker.ts
		bbgmEarlyWorker?: {
			worker: Worker | InstanceType<typeof globalThis.SharedWorker>;
			messages?: unknown[];
			listener?: (event: MessageEvent) => void;
		};
		bbgmVersion: string;
		enableLogging: boolean;
		freestar: any;
		getTheme: () => "dark" | "light";
		getThemeFilename: (theme: "dark" | "light") => string;
		mobile: boolean;
		releaseStage: "unknown" | "development" | "beta" | "production";
		themeCSSLink: HTMLLinkElement;
		useSharedWorker: boolean;
		withGoodUI: () => void;
		withGoodWorker: () => void;
	}

	const __NODE_ENV: "development" | "production" | "test";
	const __SPORT: "basketball" | "football" | "baseball" | "hockey";
	const __JSON_URLS: {
		names: string;
		namesFemale: string;
		realPlayerData: string;
		realPlayerStats: string;
	};
}

type ViewsKeys = keyof typeof views;

export type View<Name extends ViewsKeys> = Exclude<
	Awaited<
		Name extends ViewsKeys
			? ReturnType<(typeof views)[Name]["load"]>
			: Record<string, unknown>
	>,
	void | { redirectUrl: string } | { errorMessage: string }
>;

export type AchievementWhen =
	| "afterAwards"
	| "afterFired"
	| "afterPlayoffs"
	| "afterRegularSeason";

export type Achievement = {
	slug: string;
	name: string;
	category: string;
	desc: string;
	check?: () => boolean | Promise<boolean>;
	when?: AchievementWhen;
};

export type AllStarPlayer = {
	injured?: true;
	pid: number;
	tid: number;
	name: string;
	// Vote selection (allStarVote): voted in as a starter, or named by the commissioner in place of an injured All-Star
	starter?: true;
	replacement?: true;
	// The injured All-Star he replaces (pid), for the news and the vote page
	replacing?: number;
	// The commissioner's honorary pick (allStarHonorary)
	honorary?: true;
};

// A snub (basketball): one of the best players by value, healthy, not picked
export type AllStarSnub = {
	pid: number;
	tid: number;
	name: string;
	cid: number;
	// Rank by value (2.5 x EWA + WS) among players who've played enough
	valueRank: number;
	ppg: number;
};

// One set of ballot returns before the All-Star break (allStarVote): the top of each ballot so far
export type AllStarBallotReturn = {
	season: number;
	// 1, 2, 3: first, second, third returns
	num: number;
	// Team games played when counted
	gp: number;
	rows: AllStarVoteRow[];
};

// Facts about this year's selections, for news and the newspaper (basketball)
export type AllStarStorylines = {
	firstTimers: { pid: number; tid: number; name: string }[];
	oldest?: { pid: number; tid: number; name: string; age: number };
	youngest?: { pid: number; tid: number; name: string; age: number };
	// Teams with 3 or more All-Stars
	bigThrees: { tid: number; pids: number[] }[];
	// Teams with no All-Star, and the best team among them
	numTeamsWithNone: number;
	bestTeamWithNone?: { tid: number; winp: number };
	// The player with the most career selections (including this one)
	mostSelections?: { pid: number; tid: number; name: string; count: number };
};

// One row of the All-Star vote (allStarVote, basketball): the fans' votes and each electorate's rank (1 = first), no ratings
export type AllStarVoteRow = {
	pid: number;
	tid: number;
	name: string;
	// The conference voted in (-1 when the league votes as one)
	cid: number;
	court: "backcourt" | "frontcourt";
	fanVotes: number;
	fanRank: number;
	playerRank: number;
	mediaRank: number;
	// Weighted rank: fans 50%, players 25%, media 25% (lower is better)
	score: number;
	// The coaches' rank (players' and media's ranks with the team's record), for the reserves. Missing in old leagues
	coachRank?: number;
	selected?: "starter" | "reserve" | "replacement";
	// The injured All-Star he replaced (pid)
	replacing?: number;
};

// A short box score for the weekend's exhibition games that aren't stored as games (Rising Stars, the tournament's semifinals)
export type AllStarMiniBoxPlayer = {
	pid: number;
	tid: number;
	name: string;
	min: number;
	pts: number;
	trb: number;
	ast: number;
	stl: number;
	blk: number;
	fg: number;
	fga: number;
	tp: number;
	tpa: number;
	ft: number;
	fta: number;
	// Made shots at the rim (dunks and layups)
	rim: number;
};

export type AllStarMiniGame = {
	teamNames: [string, string];
	score: [number, number];
	// Untimed games to a target score (the tournament)
	target?: number;
	overtimes: number;
	players: [AllStarMiniBoxPlayer[], AllStarMiniBoxPlayer[]];
	mvp?: AllStarPlayer;
};

export type SkillsRun = {
	index: number;
	// Seconds for each station and in all (handle: the dribbling slalom, pass: the passing targets, shoot: the jumper, sprint: the
	// full-court finish), with the misses that cost time
	time: number;
	handle: number;
	pass: number;
	shoot: number;
	sprint: number;
	passMisses: number;
	shotMisses: number;
};

export type DunkAttempt = {
	toss: string;
	distance: string;
	move1: string;
	move2: string;
};

type DunkResult = {
	// Index of dunk.players
	index: number;

	// The five judges' scores (allStarDunkJudges), summing to score. Missing in old leagues
	judges?: number[];

	// Last attempt is the first successful one
	attempts: DunkAttempt[];

	// undefined until a successful dunk or LOWEST_POSSIBLE_SCORE
	score?: number;
	made: boolean;
};

// Done rack when there are 5 entries here
type ThreeRack = boolean[];

export type ThreeResult = {
	index: number;
	racks: ThreeRack[];
	// allStarThreeMoneyRack: the rack (0-4) of all money balls the shooter chose, and the two deep "starry" balls (3 points
	// each), shot after the fifth rack. Missing in old leagues
	moneyRack?: number;
	starry?: boolean[];
};

export type AllStars = {
	season: number;
	teamNames: [string, string];
	teams: [AllStarPlayer[], AllStarPlayer[]];
	remaining: AllStarPlayer[];
	finalized: boolean; // Refers to if draft is complete or not
	type: GameAttributesLeague["allStarType"];

	// After game is complete
	gid?: number;
	score?: [number, number];
	sPts?: [number, number]; // Only if there was a shootout
	overtimes?: number;
	mvp?: {
		pid: number;
		tid: number;
		name: string;
	};

	dunk?: {
		players: AllStarPlayer[];

		// 2 rounds, plus tiebreaker rounds
		rounds: {
			tiebreaker?: true;
			dunkers: number[]; // Index of dunk.players

			// Default is 2 dunks per player per round, but tiebreaker rounds are 1 dunk per round
			dunks: DunkResult[];
		}[];

		controlling: number[]; // Indexes of dunk.players

		// Index of players array above. Undefined if still in progress
		winner?: number;

		// 2 players each because you can't jump over yourself, but the tallest/shortest player might be a contestant
		pidsTall: [number, number];
		pidsShort: [number, number];

		// allStarDunkJudges: five judges, a repeat-dunk penalty (missing in old leagues)
		judges?: true;
		// Invited stars who declined (names, for the page and the news)
		declined?: AllStarPlayer[];
	};

	three?: {
		players: AllStarPlayer[];

		rounds: {
			tiebreaker?: true;
			indexes: number[]; // Index of three.players

			results: ThreeResult[];
		}[];

		// Index of players array above. Undefined if still in progress
		winner?: number;

		// allStarThreeMoneyRack: each shooter picks a money-ball rack and shoots two starry balls (missing in old leagues)
		moneyBall?: true;
	};

	// The All-Star vote (allStarVote, basketball): the top of each ballot
	votes?: AllStarVoteRow[];

	// Missing in old leagues (docs/allstar-ideas.md Applied):
	// The team hype bump for the All-Stars was given (allStarCareerEffects)
	hypeApplied?: true;
	// The best healthy players left off, by value
	snubs?: AllStarSnub[];
	// The ballot returns announced before the break
	ballotReturns?: AllStarBallotReturn[];
	storylines?: AllStarStorylines;
	// Captains draft (Draft format): the order players were picked, captains first
	draftOrder?: number[];
	// Legends game (allStarLegends): retired greats, two teams
	legends?: {
		teamNames: [string, string];
		teams: [AllStarPlayer[], AllStarPlayer[]];
		game?: AllStarMiniGame;
	};
	// Rising Stars tournament (allStarRisingStarsFormat "tournament"): four teams, two semifinals to 40, a final to 25
	risingStarsTournament?: {
		teamNames: string[];
		teams: AllStarPlayer[][];
		games: AllStarMiniGame[];
		winner?: number;
	};
	// Skills challenge, team format (allStarSkillsFormat "teams"): the teams of three, by index into skills.players
	skillsTeams?: { name: string; indexes: number[] }[];

	// Rising Stars game (allStarRisingStars, basketball): first- and second-year players
	risingStars?: {
		teamNames: [string, string];
		teams: [AllStarPlayer[], AllStarPlayer[]];
		game?: AllStarMiniGame;
	};

	// Skills challenge (allStarSkills, basketball): an obstacle course, the two fastest of the first round race again
	skills?: {
		players: AllStarPlayer[];
		rounds: {
			indexes: number[];
			runs: SkillsRun[];
		}[];
		winner?: number;
	};

	// Tournament format (allStarType "tournament"): four teams, two semifinals to a target score, and the final (the All-Star Game,
	// teams[0] vs teams[1]) to its own target
	tournament?: {
		teamNames: string[];
		teams: AllStarPlayer[][];
		semis: {
			// Indexes of tournament.teams
			teams: [number, number];
			game?: AllStarMiniGame;
			winner?: number;
		}[];
		targetSemis: number;
		targetFinal: number;
	};
};

export type CompositeWeights<RatingKey = string> = {
	[key: string]: {
		ratings: (RatingKey | number)[];
		weights?: number[];
		skill?: {
			label: string;
			cutoff?: number;
		};
	};
};

export type Conditions = {
	hostID?: number;
};

export type DraftLotteryResultArray<Completed = boolean> = {
	tid: number;
	originalTid: number;
	chances: number;
	pick: Completed extends true ? number : number | undefined;
	dpid: number;
}[];

export type DraftLotteryResult<Completed = true> = {
	season: number;
	draftType?:
		| Exclude<
				DraftType,
				"random" | "noLottery" | "freeAgents" | "noLotteryReverse"
		  >
		| "dummy";
	rigged?: GameAttributesLeague["riggedLottery"];
	result: DraftLotteryResultArray<Completed>;
	// A lottery winner moves up at most this many spots (NHL 2021, custom lottery setting). The pick it can't reach goes to the
	// best-placed team left in the draw, by record
	maxJump?: number;
	// Indexes of the result array that could not win a draw (NHL 2022: at most two lottery wins in five years)
	ineligible?: number[];
	// Indexes of the result array whose ball was drawn (the lottery winners), for the two-wins-in-five-years cap
	winners?: number[];
} & (
	| {
			draftType: "nba2027";
			// This is so draftTeamHistory can show accurate historical progs for the nba2027 draftType. Values are indexes of the result array, not tids!
			nba2027: {
				restricted1: number[];
				restricted5: number[];
			};
	  }
	| {
			draftType?:
				| Exclude<
						DraftType,
						| "random"
						| "noLottery"
						| "freeAgents"
						| "noLotteryReverse"
						| "nba2027"
				  >
				| "dummy";
			nba2027?: undefined;
	  }
);

export type DraftPickSeason = number | "fantasy" | "expansion";

export type DraftPickWithoutKey = {
	dpid?: number;
	tid: number;
	originalTid: number;
	round: number;
	pick: number; // 0 if not set
	season: DraftPickSeason;
	note?: string;
	noteBool?: 1; // Keep in sync with note - for indexing

	// Draft pick conditions (featureDraftPickConditions), see common/draftPickConditions.ts
	protection?: DraftPickProtection;
	swap?: DraftPickSwapRight;
};

export type DraftPickProtectionThen =
	| "unprotected"
	| "secondRound"
	| "extinguish";

// The pick goes to tid (the team that traded it away) if it lands in the top `top` picks of its round. Then next
// season's pick of the same original team is owed instead, protected top rollover[0], and so on. When rollover runs out
// and the pick was protected again, `then` applies to the following season.
export type DraftPickProtection = {
	tid: number;
	top: number;
	rollover: number[];
	then: DraftPickProtectionThen;
};

// Team tid has the right to swap its own pick (same season and round) for this one, if this one is better
export type DraftPickSwapRight = {
	tid: number;
};

export type PickConditionSpec =
	| {
			type: "protection";
			top: number;
			rollover: number[];
			then: DraftPickProtectionThen;
			// Replaces the protection already stored on the pick (from an earlier trade), instead of adding a new one. top 0 removes it. Only allowed when the team holding that protection is in the trade.
			amend?: true;
	  }
	| {
			type: "swap";
	  };

// A condition added to a pick in a trade. dpid is a pick sent by the team whose TradeTeam holds this, tid is the team receiving it
export type TradePickCondition = PickConditionSpec & {
	dpid: number;
	tid?: number;
};

export type DraftPick = {
	dpid: number;
} & DraftPickWithoutKey;

export type DraftType =
	| "nba1994"
	| "nba2019"
	| "noLottery"
	| "noLotteryReverse"
	| "random"
	| "coinFlip"
	| "randomLottery"
	| "randomLotteryFirst3"
	| "nba1990"
	| "freeAgents"
	| "nhl2017"
	| "nhl2021"
	| "mlb2022"
	| "custom"
	| "cola"
	| "nba2027";

// Key is team ID receiving this asset
// Why store name and extra draft pick info? For performance a bit, but mostly in case old players are deleted in a league, the trade event will still show something reasonable
type TradeEventAsset =
	| {
			pid: number;
			name: string;
			contract: FlatContractInfo;
			ratingsIndex: number;
			statsIndex: number;
	  }
	| {
			dpid: number;
			season: DraftPickSeason;
			round: number;
			originalTid: number;

			// Text of the condition added in this trade, like "top 10 protected"
			condition?: string;

			// Only the right to swap picks was traded, not the pick itself
			swap?: true;
	  };

export type TradeEventTeams = [
	{
		assets: TradeEventAsset[];
	},
	{
		assets: TradeEventAsset[];
	},
];

export type DiscriminateUnion<T, K extends keyof T, V extends T[K]> =
	T extends Record<K, V> ? T : never;

export type EventBBGMWithoutKey =
	| {
			type: Exclude<
				LogEventType,
				"sisyphus" | "trade" | "freeAgent" | "reSigned"
			>;
			text: string;
			pids?: number[];
			dpids?: number[];
			tids?: number[];
			season: number;

			// < 10: not very important
			// < 20: somewhat important
			// >= 20: very important
			score?: number;
	  }
	| {
			type: "sisyphus";
			pids: [number];
			tids: number[];
			season: number;
			wonTitle: boolean;

			// For TypeScript, never actually used
			score?: undefined;
			text?: undefined;
			dpids?: undefined;
	  }
	| {
			type: "trade";
			text?: string; // Only legacy will have text
			pids: number[];
			dpids: number[];
			tids: [number, number];
			season: number;

			// These three will only be undefined in legacy events
			phase?: Phase;
			score?: number;
			teams?: TradeEventTeams;

			// Why the AI made this trade, or that it was one leg of a three-team trade. Appended to the event text
			note?: string;

			// Draft-night trade (draftNightTrades.ts): the pick each team moved to and the prospect it wanted, for the Why of the pick
			// (stored so a reload in the middle of the draft keeps it)
			draftNightMoves?: {
				dpid: number;
				kind: "up" | "down";
				overall: number;
				target: number;
			}[];

			// The legs of one multi-team trade share this id (the eid of the first leg), so they can be shown as one deal
			multiId?: number;

			// Made in the last week before the trade deadline (Trade Deadline Day recap)
			deadlineWeek?: true;

			// Each side's share of the deal's trade value at the time, by the AI's math from both teams' points of view (the Trade
			// Grader's "expected" grade, so a grade doesn't simply reward luck)
			expectedShare?: [number, number];
	  }
	| {
			type: "freeAgent" | "reSigned";
			text?: string; // Only legacy will have text
			pids: [number];
			tids: [number];
			season: number;

			// These three will only be undefined in legacy events
			phase?: Phase;
			score?: number;
			contract?: FlatContractInfo;

			// Salary cap exception the signing used, if any
			exception?: CapExceptionType;

			// Never defined, just for TypeScript
			dpids?: number[];
	  };

export type EventBBGM = EventBBGMWithoutKey & {
	eid: number;
};

type GameTeam = {
	tid: number;
	players: any[];

	ovr?: number; // Undefined for legacy objects
	won?: number; // Undefined for legacy objects
	lost?: number; // Undefined for legacy objects
	tied?: number; // Undefined for legacy objects or if there are no ties in this sport
	otl?: number; // Undefined for legacy objects or if there are no otls in this sport

	playerFeat?: boolean;
	playoffs?: {
		seed: number;
		won: number;
		lost: number;
	};

	// This stat is guaranteed to be here in all sports. Others maybe not
	pts: number;

	// Defined only if it's a shootout
	sPts?: number;

	// For stats
	[key: string]: any;
};

export type Game = {
	att: number;
	clutchPlays?: string[];
	day?: number; // Only optional for legacy
	finals?: boolean;
	forceWin?: number; // If defined, it's the number of iterations that were used to force the win/tie
	gid: number;
	lost: {
		tid: number;
		pts: number;
		sPts?: number;
	};
	neutralSite?: boolean;
	// Marquee Games: holiday slate or national TV, and rivalry games (from the schedule)
	marquee?: MarqueeKind;
	rivalry?: boolean;
	// Basketball shootout: [team index, pid, made] for each shot, in order
	shootoutShots?: [0 | 1, number, 0 | 1][];
	// Per-game download (basketball, Advanced Tracking Stats): one row per field goal attempt, [shooter pid, defender pid (-1: none),
	// made, blocked, play type index, sub-zone (-1: none), 1000 × xFG (0: none), contest level (-1: none)]. Presentation only
	shotLog?: number[][];
	note?: string;
	noteBool?: 1; // Keep in sync with note - for indexing
	numGamesToWinSeries?: number;
	numPeriods?: number; // Optional only for legacy, otherwise it's the number of periods in the game, defined at the start
	numPlayersOnCourt?: number;
	quarterLength?: number; // Minutes per period when the game was played (missing for older games)
	shotClockLength?: number; // Basketball: seconds on the shot clock when the game was played, only with a custom shot clock (24 otherwise)
	playoffs?: boolean;
	// College mode: an NIT game (also playoffs, played in the national tournament's days). Its stats are not postseason stats
	nit?: boolean;
	overtimes: number;
	scoringSummary?: unknown;
	// Basketball: the play-by-play, compact (see src/common/pbpStore.basketball.ts)
	pbp?: string;
	season: number;
	teams: [GameTeam, GameTeam];
	won: {
		tid: number;
		pts: number;
		sPts?: number;
	};
};

export type GamePlayer = any;

export type GameResults = any;

type GameAttributesNonLeague = { lid: undefined };

export type ScheduledEventGameAttributes = {
	type: "gameAttributes";
	season: number;
	phase: Phase;
	info: Partial<GameAttributesLeague>;
};

export type ScheduledEventTeamInfo = {
	type: "teamInfo";
	season: number;
	phase: Phase;
	info: {
		tid: number;
		abbrev?: string;
		cid?: number;
		colors?: [string, string, string];
		did?: number;
		imgURL?: string;
		imgURLSmall?: string;
		jersey?: string;
		name?: string;
		pop?: number;
		region?: string;
		srID?: string;
		stadiumCapacity?: number;
	};
};

// Changing conferences and divisions requires also specifying which division each team is in. Also there is no way to edit confs/divs from SettingsForm
type ScheduledEventConfsDivs = {
	type: "confsDivs";
	season: number;
	phase: Phase;
	info: {
		confs: GameAttributesLeague["confs"];
		divs: GameAttributesLeague["divs"];

		// Teams not listed here keep the did they had before
		teams: {
			tid: number;
			did: number;
		}[];
	};
};

// No way to edit awards from SettingsForm
type ScheduledEventAwards = {
	type: "awards";
	season: number;
	phase: Phase;
	info: {
		awards: GameAttributesLeague["awards"];
	};
};

export type ScheduledEventWithoutKey = (
	| ScheduledEventTeamInfo
	| ScheduledEventGameAttributes
	| ScheduledEventConfsDivs
	| ScheduledEventAwards
	| {
			type: "expansionDraft";
			season: number;
			phase: Phase;
			info: {
				// Actually stadiumCapacity is optional
				teams: (ExpansionDraftSetupTeam & {
					tid: number;
					srID?: string;
				})[];
				numProtectedPlayers?: number;
			};
	  }
	| {
			type: "contraction";
			season: number;
			phase: Phase;
			info: {
				tid: number;
			};
	  }
	| {
			type: "retirePlayer";
			season: number;
			phase: Phase;
			info: {
				pid: number;
			};
	  }
	| {
			type: "unretirePlayer";
			season: number;
			phase: Phase;
			info: {
				pid: number;
			};
	  }
) & { id?: number };

export type ScheduledEvent = ScheduledEventWithoutKey & { id: number };

export type GameAttributeWithHistory<T> = NonEmptyArray<{
	start: number;
	value: T;
}>;

export type ExpansionDraftSetupTeam = {
	abbrev: string;
	region: string;
	name: string;
	imgURL: string | undefined;
	imgURLSmall?: string;
	colors: [string, string, string];
	jersey?: string;
	pop: string;
	stadiumCapacity: string;
	did: string;
	takeControl: boolean;

	// tid is for referencing a disabled current team
	tid?: number;
};

export type NamesLegacy = {
	first: {
		[key: string]: [string, number][];
	};
	last: {
		[key: string]: [string, number][];
	};
};

export type Conf = { cid: number; name: string; abbrev?: string };
export type Div = { cid: number; did: number; name: string; abbrev?: string };

export type InjuriesSetting = {
	name: string;
	frequency: number;
	games: number;
}[];

export type TragicDeaths = {
	reason: string;
	frequency: number;
}[];

type FootballOvertime = "suddenDeath" | "exceptFg" | "bothPossess";

export type AwardRaceHistory = {
	season: number;
	snapshots: {
		// Most games played by any team when it was taken
		gp: number;
		// Award short name -> pids of the top 5, leader first
		races: Record<string, number[]>;
	}[];
};

export type BracketChallengeEntry = {
	season: number;
	// When the picks were made
	madeAt: "playoffs" | "playIn";
	// picks[round][seriesIndex] = tid the user picked to win that series
	picks: number[][];
	// Points by round, once each round is over
	points?: number[];
	// Rounds that have been scored (news sent for)
	scoredRounds?: number;
};

export type StaffReportHistoryEntry = {
	season: number;
	tid: number;
	// The scorecard and the top recommendations as text, frozen when the season ended
	scorecard?: StaffScorecard;
	recommendations: { area: string; text: string }[];
	// Digests sent this season ("draft", "freeAgency")
	digests?: string[];
};

export type StaffScorecard = {
	season: number;
	tid: number;
	// Average change in ovr of the team's young players vs the league average change (rating points; undefined under No Visible
	// Ratings in views)
	devYou?: number;
	devLeague?: number;
	numDev: number;
	// Draft picks of the last few drafts that turned out better than their slot (hits) out of those judged
	scoutHits: number;
	scoutJudged: number;
	// Games missed through injury vs what an average roster of that size would miss
	injuryGames: number;
	injuryGamesExpected: number;
};

// Game Sim Fixes (basketball): rotation players' mean ratings, the league's first record (ref) and this season's (cur)
export type SimTalentCenter = {
	ref: Record<string, number>;
	season: number;
	cur: Record<string, number>;
};

export type GameAttributesLeague = NativeFeatureGameAttributes & {
	aiJerseyRetirement: boolean;
	aiTradesFactor: number;

	// AI-to-AI trades are driven by team needs (contenders buy, rebuilders sell, salary dumps) rather than just random
	aiTradesNeedBased: boolean;

	// How often AI teams send trade offers to the user during the season, roughly offers per 10 games. 0 disables
	aiTradeOffersFrequency: number;

	// Pending AI-initiated trade offers to the user
	aiTradeOffers: AiTradeOffer[];

	// Rumors (League extras): the rumor mill's rolling window and track record, undefined until the first rumor
	rumors: RumorState | undefined;

	// Award race tracker (the Newspaper): weekly snapshots of the award races' leaders this season, for movement arrows
	awardRaceHistory: AwardRaceHistory | undefined;

	// Bracket challenge (Playoffs): the user's predictions for each season's bracket, scored after each round
	bracketChallenge: BracketChallengeEntry[] | undefined;

	// Staff Report: a compact copy of each past season's report (History tab) and the digests already sent
	staffReportHistory: StaffReportHistoryEntry[] | undefined;

	// AI GM personalities: the successor the user picked from the GM market when fired (hired by his old team when he leaves it)
	gmSuccessor: { tid: number; gmid: number } | undefined;

	allStarGame: number | null;
	allStarNum: number;
	allStarType: "draft" | "byConf" | "top" | "tournament" | "usaWorld";
	allStarDunk: boolean;
	allStarThree: boolean;
	// All-Star weekend (basketball): the fan/player/media vote with position slots, the Rising Stars game and the skills challenge
	allStarVote: boolean;
	allStarRisingStars: boolean;
	allStarSkills: boolean;
	// All-Star options (basketball, docs/allstar-ideas.md Applied): "fans" is the 50/25/25 fan/player/media vote, "merit" players and
	// media only
	allStarVoteFormat: "fans" | "merit";
	// Weight of the team's record on the coaches' (reserves) ballot, 0-1
	allStarTeamSuccess: number;
	// All-Star selections and snubs feed mood, contract asks and the AI's trade value (bounded)
	allStarCareerEffects: boolean;
	// Legends game: retired league greats, the night before the All-Star Game
	allStarLegends: boolean;
	allStarSkillsFormat: "individual" | "teams";
	allStarRisingStarsFormat: "classes" | "tournament";
	// The commissioner's honorary pick: an aging star in what may be his final season
	allStarHonorary: boolean;
	// Three-point contest: a money-ball rack chosen by the shooter and two deep "starry" balls worth 3
	allStarThreeMoneyRack: boolean;
	// Dunk contest: five judges scoring 6-10, a repeat-dunk penalty
	allStarDunkJudges: boolean;
	// Ballot returns of the current season's All-Star vote, before the break (cleared when the All-Stars are picked)
	allStarBallotReturns: AllStarBallotReturn[] | undefined;
	alwaysShowCountry: boolean;
	autoExpand:
		| {
				phase: "vote";
				abbrevs: string[];
		  }
		| undefined;
	autoExpandProb: number;
	autoExpandNumTeams: number;
	autoExpandMaxNumTeams: number;
	autoExpandGeo: "naFirst" | "naOnly" | "any";
	autoRelocate:
		| {
				phase: "vote";
				tid: number;
				abbrev: string;
				realigned?: number[][];
		  }
		| undefined;
	autoRelocateProb: number;
	autoRelocateGeo: "naFirst" | "naOnly" | "any";
	autoRelocateRealign: boolean;
	autoRelocateRebrand: boolean;
	awards: AwardSettings;
	brotherRate: number;
	budget: boolean;
	challengeNoDraftPicks: boolean;
	challengeNoFreeAgents: boolean;
	challengeNoRatings: boolean;
	challengeNoTrades: boolean;
	challengeLoseBestPlayer: boolean;
	challengeFiredLuxuryTax: boolean;
	challengeFiredMissPlayoffs: boolean;
	challengeSisyphusMode: boolean;
	challengeThanosMode: number;
	thanosCooldownEnd: number | undefined;
	confs: NonEmptyArray<Conf>;
	daysLeft: number;
	defaultStadiumCapacity: number;
	dh: "all" | "none" | number[];
	difficulty: number;
	divs: NonEmptyArray<Div>;
	draftAges: [number, number];
	draftPickAutoContract: boolean;
	draftPickAutoContractPercent: number;
	draftPickAutoContractRounds: number;
	draftType: DraftType;
	draftLotteryCustomChances: number[];
	draftLotteryCustomNumPicks: number;
	// Custom lottery: a winner moves up at most this many spots (0 = no cap), see getLotteryMaxJump
	draftLotteryCustomMaxJump: number;
	elam: boolean;
	elamASG: boolean;
	elamMinutes: number;
	elamOvertime: boolean;
	elamPoints: number;
	// Basketball: store each game's play-by-play with its box score
	storePlayByPlay: boolean;
	// Basketball: show the play-by-play feed in the live game view
	pbpLiveGame: boolean;
	// Basketball: box score play-by-play tab always, or only after pressing a button
	pbpBoxScore: import("./pbpSettings.ts").PbpBoxScoreMode;
	// Basketball: which games keep their play-by-play (storePlayByPlay false still means none, for old leagues)
	pbpStore: import("./pbpSettings.ts").PbpStoreScope;
	// Basketball: technical and flagrant fouls, ejections in the game sim
	technicalFouls: boolean;
	realisticPossessions: boolean;
	// Basketball: re-injury risk, minutes restrictions after injuries, load management, back-to-back effects, injury-prone players
	injuryDepth: boolean;
	// Basketball: player traits (clutch, durability, ...) that the game sim reads, see src/common/playerTraits and docs/player-traits.md
	playerTraits: boolean;
	// Seed for the stored trait components, set once when a league is created (0 in older leagues)
	playerTraitsSeed: number;
	// Salt for the personality trait seeds only (not trajectories, aging or scouting, which read playerTraitsSeed alone): drawn for new
	// leagues and when Player Traits is first turned on in a league whose playerTraitsSeed is 0, so those leagues don't all share the same
	// personalities by pid. 0 = none (players keep the seeds they would have had before it existed)
	personalityTraitsSalt: number;
	// League salt (common/leagueSalt.ts): mixed into every seeded derivation, drawn once at league creation (0 = none, older leagues)
	leagueSalt: number;
	// History of God Mode re-rolls of leagueSalt
	leagueSaltHistory?: {
		season: number;
		phase: number;
		from: number;
		to: number;
	}[];
	// Vary real players' sub-rating shapes a little (salted), applied when their shapes are first made
	varyRealPlayers: boolean;
	equalizeRegions: boolean;
	fantasyPoints?: "standard" | "ppr" | "halfPpr";
	forceRetireAge: number;
	forceRetireSeasons: number;
	foulsNeededToFoulOut: number;
	foulsUntilBonus: [number, number, number];
	foulRateFactor: number;
	gameOver: boolean;
	gender: "female" | "male";
	goatFormula?: string;
	// League achievements already announced and their log (basketball, see worker/util/leagueAchievementsStore.ts). Kept with the league so export/import carries it
	leagueAchievements?: {
		v: 1;
		startingSeason: number;
		seen: Record<string, [number, number]>;
		log: {
			id: string;
			season: number;
			phase: number;
			who?: string;
			pid?: number;
			tid?: number;
			at?: number;
			quiet?: boolean;
		}[];
	};
	// Records Book single-game highs, streaks and record holders (basketball, see worker/util/recordsBookData.ts)
	recordsBook?: RBState;
	// Feat rarity, team feats and streaks (basketball, see worker/core/player/featLedger.ts)
	featLedger?: import("./featLedger.ts").LedgerState;
	goatSeasonFormula?: string;
	godMode: boolean;
	godModeInPast: boolean;
	gracePeriodEnd: number;
	groupScheduleSeries: boolean;
	// Realistic schedule length: old compact schedule days / days of the current season's schedule (1 for the old
	// schedule). Daily processes run on that fraction of the days, see worker/core/season/scheduleDayScale.ts
	scheduleDayScale: number;
	// Realistic schedule length: the current season's schedule is spread over the calendar (games every other day or so). Usually
	// the same as scheduleDayScale < 1, but in a 2-3 team league the old schedule already had one game a day, so the scale stays 1
	scheduleSpread: boolean;
	// League Extras "Keep Career Tracking for Retired Players": every retired player's tracking is folded into his career total (false
	// after a league is loaded from before the setting, or after retirements with it off, until the next fold pass)
	advCareerFolded: boolean;
	heightFactor: number;
	hideDisabledTeams: boolean;
	hofFactor: number;
	homeCourtAdvantage: number;
	inflationAvg: number;
	inflationMax: number;
	inflationMin: number;
	inflationStd: number;
	injuries?: InjuriesSetting;
	injuryRate: number;
	lid: number;
	lowestDifficulty: number;
	luxuryPayroll: number;
	luxuryTax: number;
	maxContract: number;
	maxContractLength: number;
	maxOvertimes: number | null; // null means infinite overtimes (no ties/shootouts)
	maxOvertimesPlayoffs: number | null; // null means infinite overtimes (no shootouts)
	maxRosterSize: number;
	minContract: number;
	minContractLength: number;
	minPayroll: number;
	minRetireAge: number;
	minRosterSize: number;
	names?: NamesLegacy;
	nextPhase?: Phase;
	numActiveTeams: number;
	numDraftPicksCurrent?: number;
	numDraftRounds: number;
	numDraftClasses: number;
	numGames: number;
	numGamesDiv: number | null;
	numGamesConf: number | null;
	numGamesPlayoffSeries: number[];
	numPeriods: number;
	numPlayersDunk: number;
	numPlayersOnCourt: number;
	numPlayersThree: number;
	numPlayoffByes: number;
	numSeasonsFutureDraftPicks: number;
	numTeams: number;
	numWatchColors: number;
	playIn: boolean;
	playerMoodTraits: boolean;
	pointsFormula: string;
	shootoutRounds: number;
	shootoutRoundsPlayoffs: number;
	spectator: boolean;
	otl: boolean;
	otherTeamsWantToHire: boolean;
	phase: Phase;
	playerBioInfo?: PlayerBioInfo;
	playersRefuseToNegotiate: boolean;
	// Player/team options and partially guaranteed contracts
	contractOptions: boolean;
	// In-season contract extensions for players in the last seasons of their contracts
	contractExtensions: boolean;
	// Very unhappy stars ask to be traded
	tradeRequests: boolean;
	// How often unhappy players hold out, 0 is never and 1 is the default
	holdoutFrequency: number;
	playoffsByConf: boolean;
	playoffsNumTeamsDiv: number;
	playoffsReseed: boolean;
	quarterLength: number;
	randomDebutsForever?: number;
	realDraftRatings?: RealDraftRatingsSetting;
	realPlayerDeterminism: number;
	repeatSeason:
		| undefined
		| {
				type: "playersAndRosters";
				startingSeason: number;
				players: Record<
					number,
					{
						tid: number;
						contract: FlatContractInfo;
						injury: PlayerInjury;
					}
				>;
		  }
		| {
				type: "players";
				startingSeason: number;
		  };
	riggedLottery?: (number | null)[];
	rookieContractLengths: number[];
	rookiesCanRefuse: boolean;
	salaryCap: number;
	salaryCapType: "hard" | "none" | "soft";
	notificationFilter?: NotificationFilter;
	saveOldBoxScores: {
		pastSeasons: number | "all";
		pastSeasonsType?: "your" | "all";
		note?: "your" | "all";
		playoffs?: "your" | "all";
		finals?: "your" | "all";
		playerFeat?: "your" | "all";
		clutchPlays?: "your" | "all";
		allStar?: "all";
	};
	season: number;
	softCapTradeSalaryMatch: number;
	sonRate: number;
	startingSeason: number;
	saveEveryDay: boolean;
	stopOnInjury: boolean;
	stopOnInjuryGames: number;
	tiebreakers: (keyof typeof TIEBREAKERS)[];
	teamInfoCache: {
		abbrev: string;
		region: string;
		name: string;
		imgURL: string | undefined;
		imgURLSmall: string | undefined;
		disabled: boolean | undefined;
	}[];
	tradeDeadline: number;
	tradeProposalsSeed: number;
	tragicDeathRate: number;
	tragicDeaths?: TragicDeaths;
	userTid: number;
	userTids: number[];
	weightFactor: number;

	threePointers: boolean;
	threePointTendencyFactor: number;
	threePointAccuracyFactor: number;
	twoPointAccuracyFactor: number;
	ftAccuracyFactor: number;
	blockFactor: number;
	stealFactor: number;
	turnoverFactor: number;
	orbFactor: number;
	pace: number;
	expansionDraft:
		| {
				phase: "setup";
				numPerTeam?: string;
				numProtectedPlayers?: string;
				teams?: ExpansionDraftSetupTeam[];
		  }
		| {
				phase: "protection";
				numPerTeam: number;
				numProtectedPlayers: number;
				expansionTids: number[];
				protectedPids: { [key: number]: number[] };
				allowSwitchTeam: boolean;
		  }
		| {
				phase: "draft";
				numPerTeam: number;
				numPerTeamDrafted: Record<number, number>;
				expansionTids: number[];
				availablePids: number[];
		  };

	passFactor: number;
	rushYdsFactor: number;
	passYdsFactor: number;
	completionFactor: number;
	scrambleFactor: number;
	sackFactor: number;
	fumbleFactor: number;
	intFactor: number;
	fgAccuracyFactor: number;
	fourthDownFactor: number;
	onsideFactor: number;
	onsideRecoveryFactor: number;
	hitFactor: number;
	giveawayFactor: number;
	takeawayFactor: number;
	deflectionFactor: number;
	saveFactor: number;
	assistFactor: number;
	foulFactor: number;
	groundFactor: number;
	lineFactor: number;
	flyFactor: number;
	powerFactor: number;
	throwOutFactor: number;
	strikeFactor: number;
	balkFactor: number;
	wildPitchFactor: number;
	passedBallFactor: number;
	hitByPitchFactor: number;
	swingFactor: number;
	contactFactor: number;
	errorFactor: number;
	neutralSite: "never" | "finals" | "playoffs";
	rpdPot: boolean;
	currencyFormat: [string, "." | ",", string];
	overtimeLength: number;
	overtimeLengthPlayoffs: number | null;
	forceRetireRealPlayers: boolean;
	forceHistoricalRosters: boolean;
	scrimmageTouchbackKickoff: number;
	twoPointConversions: boolean;
	footballOvertime: FootballOvertime;
	footballOvertimePlayoffs: FootballOvertime;
	easterEggPlayers: boolean;

	// Basketball only. Generate college stats and honors for each new draft class as it is created
	generateCollegeStats: boolean;

	// College mode (docs/college-mode.md). leagueType is set at league creation and never changes
	leagueType: "pro" | "college";
	collegeLevel: "power" | "major" | "full" | undefined;
	collegeAutoRecruit: boolean;
	collegeState: import("./college/types.ts").CollegeState | undefined;
	// 68-team national tournament with the First Four (new college leagues; off for leagues made before it)
	collegeFirstFour: boolean;
	collegeRecruiting:
		| import("./college/types.ts").CollegeRecruitingState
		| undefined;
	// Pro league: the college league whose departed players become its draft classes (docs/college-mode.md)
	linkedCollege: LinkedCollege | undefined;
	scoutingSystem: boolean;
	rerandomizeDraftClassRatings: boolean;
	// Saved from the Regenerate ratings modal ("save as league default"), used by rerandomizeDraftClassRatings
	draftClassRegenSettings: Record<string, unknown> | undefined;
	// 2K Badges (League Extra, basketball): the league's tier cutoffs, by season (common/tieredBadges, the last CUTOFF_HISTORY seasons)
	tieredBadgeCutoffs:
		| Record<number, import("./tieredBadges/compute.ts").TieredBadgeCutoffs>
		| undefined;
	draftBoardAutoDraft: boolean;
	// Basketball: the version of how ovr and skills are computed from ratings this league's stored values follow (undefined = before
	// version 1; worker/core/player/ratingsModelVersion.ts recomputes them once when it's older)
	ratingsModelVersion: number | undefined;
	// Game Sim Fixes (basketball): the league's talent center, its rotation players' mean ratings (worker/core/game/talentCenter.ts)
	simTalentCenter: SimTalentCenter | undefined;

	// Basketball only. Real coaching staff (coaches with ratings and contracts) instead of the coaching budget slider
	coachingStaff: boolean;
	fakeAgeProb: number;

	// Coach & Executive of the Year (League Extra): custom formulas from Award Settings, undefined for the defaults
	coachExecAwardFormulas:
		| import("./coachExecAwards.ts").CoachExecAwardFormulas
		| undefined;
};

type AlwaysWrap = (typeof ALWAYS_WRAP)[number];

export type GameAttributesLeagueWithHistory = Omit<
	GameAttributesLeague,
	AlwaysWrap
> & {
	[T in AlwaysWrap]: GameAttributeWithHistory<GameAttributesLeague[T]>;
};

export type GameAttributes =
	| GameAttributesNonLeague
	| GameAttributesLeagueWithHistory;

export type GameAttributeKey = keyof GameAttributesLeague;

export type GameAttribute<T extends GameAttributeKey> = {
	key: T;
	value: GameAttributesLeagueWithHistory[T];
};

export type League = {
	lid: number;
	name: string;
	tid: number;
	phaseText: string;
	teamName: string;
	teamRegion: string;
	heartbeatID?: string;
	heartbeatTimestamp?: number;
	difficulty?: number;
	starred?: boolean;
	created?: Date;
	lastPlayed?: Date;
	startingSeason?: number;
	season?: number;
	imgURL?: string; // Should contain imgURLSmall if it exists
};

export type Locks = {
	drafting: boolean;
	gameSim: boolean;
	newPhase: boolean;
	stopGameSim: boolean;
};

export type LockName = "drafting" | "newPhase" | "gameSim" | "stopGameSim";

export type LogEventType =
	| "achievement"
	| "ageFraud"
	| "award"
	| "changes"
	| "draft"
	| "draftLottery"
	| "error"
	| "freeAgent"
	| "gameAttribute"
	| "gameLost"
	| "gameTied"
	| "gameWon"
	| "hallOfFame"
	| "healed"
	| "healedList"
	| "info"
	| "injured"
	| "injuredList"
	| "madePlayoffs"
	| "newLeague"
	| "newTeam"
	| "playerFeat"
	| "playoffs"
	| "reSigned"
	| "refuseToSign"
	| "release"
	| "retired"
	| "retiredList"
	| "retiredJersey"
	| "screenshot"
	| "sisyphus"
	| "sisyphusTeam"
	| "success"
	| "teamContraction"
	| "teamExpansion"
	| "teamLogo"
	| "teamRelocation"
	| "teamRename"
	| "trade"
	| "tragedy"
	| "upgrade"
	| "luxuryTax"
	| "luxuryTaxDist"
	| "ownerDistribution"
	| "ownerSale"
	| "commercialDeal"
	| "revenueSharing"
	| "ownerRequest"
	| "minPayroll"
	| "undo"
	| "contractOption"
	| "offerSheet"
	| "buyout"
	| "twoWay"
	| "extension"
	| "tradeRequest"
	| "holdout"
	| "discipline"
	| "draftPickCondition"
	| "draftStash"
	| "capException";

// https://stackoverflow.com/a/57103940/786644
export type DistributiveOmit<T, K extends keyof T> = T extends any
	? Omit<T, K>
	: never;

export type OwnerMood = {
	money: number;
	playoffs: number;
	wins: number;
};

// The end-of-season owner evaluation as it was applied (worker/core/season/updateOwnerMood), stored on that season's teamSeason so the
// evaluation breakdown shows what really happened and running the evaluation again doesn't apply it twice
export type OwnerEvaluation = {
	// Millions of dollars: the profit the owner judged (project payments left out) and the baseline he expected that season
	profit: number;
	expectedProfit: number;
	deltas: OwnerMood;
	cappedDeltas: OwnerMood;
	// False in the grace period or God Mode, when the mood isn't changed
	applied: boolean;
	// Owner's Office: the owner's requests, ultimatums, mandates and star trade reaction (already in deltas), and the firing line
	adjustments?: import("./ownerProfile.ts").OwnerAdjustment[];
	firingLine?: number;
};

export type MessageWithoutKey = {
	mid?: number;
	from: string;
	read: boolean;
	text: string;
	year: number;
	tid?: number;
	subject?: string;
	ownerMoods?: OwnerMood[];
	// Season of each entry of ownerMoods (missing in old messages, which assume consecutive seasons ending at year)
	ownerMoodSeasons?: number[];
};

export type Message = {
	mid: number;
} & MessageWithoutKey;

export type MenuItemLink = {
	type: "link";
	active?: (pageID?: string, pathname?: string) => boolean;
	league?: true;
	godMode?: true;
	// League extras feature (common/nativeFeatures.ts): hidden when it is turned off
	feature?: NativeFeatureId;
	// Stock page replaced by a League extras feature: hidden when it is turned on
	featureOff?: NativeFeatureId;
	// Only in leagues of this type (college mode). Pro-only pages are listed in ui/util/collegeMode.ts instead
	leagueType?: "college";
	nonLeague?: true;
	commandPalette?: true;
	commandPaletteOnly?: true;
	onClick?: () => undefined | void | false | Promise<undefined | void | false>; // Return false to leave sidebar open
	path?: string | LeagueUrlParts;
	prefix?: ReactNode;
	text:
		| Exclude<ReactNode, null | undefined | number | boolean>
		| {
				side: Exclude<ReactNode, null | undefined | number | boolean>;
				top: Exclude<ReactNode, null | undefined | number | boolean>;
		  };
};

export type MenuItemHeader = {
	type: "header";
	long: string;
	short: string;
	league?: true;
	nonLeague?: true;
	commandPalette?: true;
	commandPaletteOnly?: true;
	// Side menu: the group starts collapsed until the user expands it
	collapsed?: true;
	// Top navbar: the group's links are shown in the dropdown of this other group (long name), to keep the navbar short
	topMenu?: string;
	children: (MenuItemLink | MenuItemText)[];
};

export type MenuItemText = {
	type: "text";
	text: string;
};

export type MoodComponents = {
	marketSize: number;
	facilities: number;
	teamPerformance: number;
	hype: number;
	loyalty: number;
	trades: number;
	playingTime: number;
	rookieContract: number;
	difficulty: number;
	relatives: number;
	// Player traits: teammates' egos (team-first players lift it, divas drag it down). 0 with the setting off
	lockerRoom: number;
	// Coaching systems: his fit in the head coach's systems, the coach's personality and reputation. 0 with the setting off
	coachFit: number;
	// Player–coach relationships: his bond with the team's head coach. 0 with the setting off (missing in old mood snapshots)
	coachRel: number;
	// Coach Decisions: a role promised to him (kept or broken), or offered in the negotiation. 0 with the setting off (missing in old
	// mood snapshots)
	rolePromise: number;
	// All-Star (allStarCareerEffects): picked this season (+), or snubbed (-). 0 with the setting off (missing in old mood
	// snapshots)
	allStar: number;
	custom?: {
		text: string;
		amount: number;
	}[];
};

export type MoodTrait = "F" | "L" | "$" | "W";

export type Negotiation = {
	pid: number;
	tid: number;
	resigning: boolean;

	// Coach Decisions: the role the user promises him with this offer (free agency or re-signing)
	rolePromise?: "starter" | "rotation";

	// In-season extension for a player under contract. Never saved to the database, it's created whenever it's needed, like a free agent negotiation. amount and exp are what he asks for, before mood.
	extension?: FlatContractInfo;
};

export type Option = {
	id: string;
	label: string;
	url?: string;
	keyboardShortcut?: keyof KeyboardShortcuts["playMenu"];
};

export type Options = {
	fullNames?: boolean;
	phaseChangeRedirects: Phase[];
	units?: "metric" | "us";
};

type LocalStateUIGameTeam = {
	ovr?: number;
	tid: number;
	playoffs?: {
		seed: number;
		won: number;
		lost: number;
	};
} & (
	| {
			pts: number;
			sPts?: number;
	  }
	| {
			pts?: undefined;
			sPts?: undefined;
	  }
);

type GameAttributesSyncedToUi = (typeof gameAttributesSyncedToUi)[number];
export type LocalStateUI = {
	customMenu?: MenuItemHeader;
	email?: string;
	flagOverrides: Record<string, string>;
	gameSimInProgress: boolean;
	games: {
		finals?: boolean;
		forceWin?: number; // Number of iterations - defined means result was forced
		gid: number;
		numPeriods?: number;
		overtimes?: number;
		teams: [LocalStateUIGameTeam, LocalStateUIGameTeam];
	}[];
	fullNames: boolean;
	gold?: boolean;
	keyboardShortcuts: KeyboardShortcutsLocal;
	leagueCreation?: {
		id: string;
		status: string;
	};
	leagueCreationPercent?: {
		id: string;
		percent: number;
	};
	lid?: number;
	liveGameInProgress: boolean;
	phaseText: string;
	playMenuOptions: Option[];
	popup: boolean;
	showLeagueTopBar: boolean;
	showNagModal: boolean;
	sidebarOpen: boolean;
	statusText: string;
	units: "metric" | "us";
	username?: string;
	workerBusy: boolean;
	title?: string;
	hideNewWindow: boolean;
	jumpTo: boolean;
	jumpToSeason?: number | "all" | "career";
	dropdown?: TitleBarDropdown;
	moreInfoSeason?: number;
	moreInfoTid?: number;
	stickyFooterAd: boolean;
	stickyFormButtons: boolean;
	// Games left on each active league suspension, by pid (worker/util/suspensionsToUI.ts)
	suspensions: Record<number, number>;
} & {
	[Key in Exclude<GameAttributesSyncedToUi, "lid">]: GameAttributesLeague[Key];
};

export type PartialTopMenu = {
	email: string;
	goldCancelled: boolean;
	goldUntil: number;
	mailingList: boolean;
	username: string;
};

export type Phase = -2 | -1 | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export type PhaseReturn = {
	redirect?: {
		url: string;
		text: string;
	};
	updateEvents?: UpdateEvents;
};

// A flat contract, the same amount every season through exp. This is used for contract demands (what a player is asking for), and for snapshots of contracts in events and trades. Signed contracts are Contract objects in p.contracts.
export type FlatContractInfo = {
	amount: number;
	exp: number;
	rookie?: true; // If present, this is (or signing it would make) a rookie contract. Could be either a rookie scale auto sign, or negotiated.

	// Option and guarantee terms, only with the contractOptions setting. Missing means no option and fully guaranteed.
	terms?: ContractTerms;

	// Realistic Free Agency: a two-way contract, or a restricted free agent's qualifying offer (see Contract)
	twoWay?: true;
	qualifyingOffer?: true;
};

export type ContractOptionType = "player" | "team";

// Terms that can be negotiated on top of amount and exp
export type ContractTerms = {
	// Option on the final season. The player (or team) decides at the start of the re-signing phase before that season whether to keep it.
	option?: ContractOptionType;

	// Fraction (0 to 1) of every season after the first that is guaranteed. A team that releases the player only owes the guaranteed part of those seasons. Missing means 1.
	guaranteed?: number;
};

export type ContractOption = {
	type: ContractOptionType;
	season: number;
	decision?: "exercised" | "declined";
	// Rookie scale (contract/rookieScale.ts): when this option is exercised, the contract gets this many more seasons, one at a time,
	// each with a new option of the same type (first round: team options on years 3 and 4)
	chain?: number;
};

export type ContractExtension = {
	// When it was signed
	season: number;
	phase: Phase;

	// First season added by the extension
	firstSeason: number;
	amount: number;
	eid?: number;
};

// "unknown" is for contracts where the type can't be determined, like contracts migrated from before contracts were tracked, or a rookie contract with an extension merged into it.
export type ContractType = "rookie" | "reSign" | "freeAgent" | "unknown";

export type ContractPayment = {
	season: number;
	tid: number; // PLAYER.DOES_NOT_EXIST if unknown, like for payments migrated from before contracts were tracked
	amount: number;
};

export type ContractEndedEarly =
	| {
			season: number;
			phase: Phase;
			// godMode is for a player moved from a team to free agency in Customize Player
			reason: "retired" | "died" | "godMode";
			tid?: undefined;
	  }
	| {
			season: number;
			phase: Phase;
			reason: "released";

			// Team that released the player, which still owes the rest of the contract. Deleted once the contract is fully paid, so p.owedByTids only has teams that still owe something. After that, payments say which team paid.
			tid?: number;
	  };

export type Contract = {
	type: ContractType;

	// The "freeAgent" or "reSigned" event for this signing, which says when and by which team it was signed. Undefined if there is none, like for rookie contracts (see p.draft instead), real players' contracts, contracts that came with a league file or imported player, and contracts created in Customize Player. The event can also be missing if old events were deleted.
	eid?: number;

	start: number; // First season paid
	amounts: number[]; // One per season, so exp = start + amounts.length - 1
	payments: ContractPayment[]; // Actually paid, added to every game
	endedEarly?: ContractEndedEarly;

	// See ContractTerms. All optional, so contracts from before these existed need no migration.
	option?: ContractOption;

	// Guaranteed amount for each season, same length as amounts. Missing means fully guaranteed.
	guaranteed?: number[];

	// In-season extensions, which append seasons to amounts
	extensions?: ContractExtension[];

	// Signed over the cap with this salary cap exception
	exception?: CapExceptionType;

	// Released with the stretch provision: amounts after the season of the release were spread over more seasons
	stretched?: true;

	// Realistic Free Agency: a two-way contract (doesn't count against the cap or the roster maximum), or a qualifying offer the
	// restricted free agent took
	twoWay?: true;
	qualifyingOffer?: true;
};

export type MoodSnapshot = {
	season: number;
	phase: Phase;
	tid: number;
	// Rounded to 0.1, without custom items (which are included in sum)
	components: Omit<MoodComponents, "custom">;
	sum: number;
	probWilling: number;
};

export type TradeRequest = {
	season: number;
	phase: Phase;
	tid: number;
};

export type Holdout = {
	season: number;
	tid: number;
	gamesRemaining: number;
	gamesMissed: number;
};

export type PlayerFeatWithoutKey = {
	fid?: number;
	pid: number;
	name: string;
	pos: string;
	season: number;
	tid: number;
	oppTid: number;
	playoffs: boolean;
	gid: number;
	stats: any;
	result: "W" | "L" | "T";
	score: string;
	overtimes: number;
	numPeriods: number;
	// College mode: an NIT game (playoffs is false for these)
	nit?: boolean;
	// Scale factor of the cutoffs for this game (game length with overtime, players on the court). Missing in feats
	// from before it was stored
	factor?: number;
	// Feat Rarity & Streaks (basketball): rarity labels, career highs and streak notes at the time, and the era-normalized feat score
	notes?: string[];
	fs?: number;
};

export type PlayerFeat = PlayerFeatWithoutKey & {
	fid: number;
};

export type PlayerInjury = {
	gamesRemaining: number;
	type: string;
	score?: number;
	// Games his team has played while he was out with this injury (counted in game/writePlayerStats.ts; the hardship rule)
	gamesMissed?: number;
	// Injury outlook (basketball, with Injury Depth; common/injuryOutlook.ts): the medical staff's uncertainty (fraction of the games
	// left), set when he got hurt. With it: an estimate range instead of the exact games, setbacks and early returns, and game-time
	// decisions when he's 1-3 games away
	spread?: number;
	// Major injuries (player/injuryRecovery.ts): surgery or rehab, and whether the user can still change it
	treatment?: InjuryTreatment;
	treatmentOpen?: true;
	// Only in the game sim's copy and its box score: he was questionable/doubtful and the game-time decision let him play
	gtd?: "Q" | "D";
};

export type InjuryTreatment = "surgery" | "rehab";

export type PlayerInjuryRecord = {
	season: number;
	// Games he was expected to miss when hurt (gamesRemaining then, so one more than the games out), extended by re-aggravations
	games: number;
	type: string;
	ovrDrop?: number;
	potDrop?: number;
	// Team games he actually missed with it, stored when it's over (from the gamesMissed counter). Missing for older records and
	// injuries not over yet
	missed?: number;
	// Times he re-aggravated it (the same record is extended instead of a new one)
	aggravated?: number;
	// false from when it's over until his next game (the play-by-play's "returns tonight after missing 12 games"); then removed
	back?: false;
	treatment?: InjuryTreatment;
	// Setbacks during the recovery
	setbacks?: number;
	// Career Aging: the rating points this injury took (after the treatment's scale), for the partial recovery over the next two
	// preseasons and the league balancing of injury losses (player/careerAging.ts). Missing on older records and stock-rule losses
	ratingsLoss?: Record<string, number>;
	// Career Aging: "never the same" (no recovery)
	neverSame?: boolean;
};

// Only for legacy league files and the migration from before contracts were tracked
type PlayerSalary = {
	amount: number;
	season: number;
};

type PlayerStatsCommon = {
	jerseyNumber?: string;

	// Only for pre-draft (college) rows, which have tid PLAYER.DOES_NOT_EXIST. The school or program name to show in the team column
	teamName?: string;
	// Draft-and-stash: an overseas season played while a team held his rights (after his draft year, tid PLAYER.DOES_NOT_EXIST).
	// Shown with his pre-draft/overseas rows, never as a pro season (common/preDraft.ts)
	stash?: true;
	playoffs: boolean;
	season: number;
	tid: number;
	yearsWithTeam: number;

	// Advanced Tracking Stats (basketball, common/advStats.ts): compact season totals, only with that setting on
	adv?: number[];
	// ... and once folded into his career (Keep Career Tracking for Retired Players), the season's headline fields (advHeadline)
	advH?: number[];
	// ... and his defensive matchup log (common/advStats.ts mergeMatchupLog)
	dm?: Record<number, number[]>;
};

// Input to processPlayerStats. Not just PlayerStats, it can also be a box score row, player feat, or sums of multiple rows (with extra properties like hasTot), and old rows can be missing stats or have ones that are no longer stored. So it is too varied to type precisely
export type PlayerStatsToProcess = any;

// Stats row as stored in the database, in p.stats. Like PlayerStatsPlus, this has the stats from all sports, because there is no good way to make it depend on the current sport. Numeric stats can be undefined in historical data from before a stat was tracked (even gp and min)
export type PlayerStats = Omit<
	MergeBySport<
		PlayerStatsBaseball,
		PlayerStatsBasketball,
		PlayerStatsFootball,
		PlayerStatsHockey
	>,
	keyof PlayerStatsCommon
> &
	PlayerStatsCommon;

export type RelativeType = "brother" | "father" | "son";

export type Relative = {
	type: RelativeType;
	pid: number;
	name: string;
};

export type MinimalPlayerRatings = {
	ovr: number;
	pot: number;
	fuzz: number;
	pos: string;
	skills: string[];
	season: number;
	// Only in sports with position-specific ratings (not basketball), where they have a value for every position
	ovrs?: Record<string, number>;
	pots?: Record<string, number>;
	injuryIndex?: number;
	hgt: number;
	spd: number;
	endu: number;
	locked?: boolean;
};

// Draft-and-stash rights (p.stash), see common/draftStash.ts
export type PlayerStash = {
	// Team holding his rights
	tid: number;
	// Season (offseason) he was stashed
	season: number;
	// Overseas league he plays in
	league: string;
};

export type PlayerWithoutKey<PlayerRatings = MinimalPlayerRatings> = {
	awards: PlayerAward[];
	born: {
		year: number;
		loc: string;
	};
	college: string;

	// College mode (docs/college-mode.md): class year (0 = signed recruit, 1-4 = Fr-Sr), recruiting profile, how he left school
	classYear?: number;
	recruit?: import("./college/types.ts").PlayerRecruit;
	collegeExit?: import("./college/types.ts").PlayerCollegeExit;
	// A draft prospect imported from a linked college league: where he came from there
	linkedCollege?: {
		lid: number;
		pid: number;
		season: number;
		school: string;
		exit: "graduated" | "pro" | "left";
		pick?: number;
		classYear?: number;
	};

	// What the player is asking for. Defined for free agents, draft prospects, and players on a team who need a new contract (unsigned draft picks, or expiring contracts while re-signing).
	contractDemand?: FlatContractInfo & {
		temp?: true; // Used only during league creation, to mark demands that need to be normalized
	};

	// Every contract the player signed, oldest first. If he's on a team, his current contract is the last one, unless it ended early.
	contracts: Contract[];

	// Mood snapshots for players on teams, a couple per season (see contract/moodHistory.ts)
	moodHistory?: MoodSnapshot[];

	// Public trade request, until he's traded or his mood improves
	tradeRequest?: TradeRequest;

	// Holding out (missing games) over his contract
	holdout?: Holdout;

	// League discipline for technical and flagrant fouls this regular season (player/techDiscipline.ts): technicals, flagrant points,
	// fines in dollars, and the games left on (and served of) a suspension
	discipline?: {
		season: number;
		tf: number;
		fp: number;
		fines: number;
		suspension?: number;
		served?: number;
	};

	customMoodItems?: {
		amount: number;
		text: string;
		tid?: number;
	}[];
	diedYear?: number;
	draft: {
		round: number;
		pick: number;
		tid: number;
		originalTid: number;
		year: number;
		pot: number;
		ovr: number;
		skills: string[];
		dpid?: number;
		// Basketball AI picks: the top factors that moved the pick (draft/draftDecision.ts explainPick), plain lines without hidden numbers
		why?: string[];
	};
	face: FaceConfig;
	// League Extras "Face Aging": generated face, per-season snapshots and edit lock (common/faceAging.ts)
	faceAging?: FaceAging;
	firstName: string;
	gamesUntilTradable: number;
	// Sign-and-Trade (League Extras): re-signed to be traded right away. For salary matching in that trade, his outgoing salary
	// counts as the larger of prevAmount and half his new salary (base year compensation). Only in the season/phase it was set
	signAndTrade?: { season: number; phase: Phase; prevAmount: number };
	hgt: number;
	hof?: 1; // Would rather be boolean, but can't index boolean
	// Hall of Fame plaque text (without the prime face line) and induction speech, written once at induction or on the first view
	// after it (worker/util/hofStory.ts). v is HOF_STORY_VERSION there: an older one is written again
	hofStory?: {
		v: number;
		plaque: string;
		speech: string[];
	};
	// Hall of Fame ballot (League Extras, core/hallOfFame): his vote share each season on the ballot, from `first` on, and how it ended
	// ("veterans": inducted by the veterans committee after falling off). score/threshold as screened at his first ballot
	hofBallot?: {
		first: number;
		votes: number[];
		score: number;
		threshold: number;
		status?: "inducted" | "dropped" | "expired" | "veterans";
		// Screened before his waiting period was up because he had died
		posthumous?: boolean;
	};
	// College Hall of Fame (college leagues, core/hallOfFame/college.ts): the season he was inducted
	collegeHof?: number;
	imgURL: string;
	injury: PlayerInjury;
	injuries: PlayerInjuryRecord[];
	// injuryDepth setting: state after returning from an injury
	health?: PlayerHealth;
	// injuryDepth setting: rest this player on the second night of back-to-backs
	loadManagement?: boolean;
	// Coach Decisions (basketball, common/coachDecisions.ts): his recent form for earned and lost roles, updated after each game
	coachForm?: import("./coachDecisions.ts").CoachForm;
	// Coach Decisions: a role promised when he signed (free agency or re-signing), honored by the head coach; breaking it hurts his mood
	rolePromise?: import("./coachDecisions.ts").RolePromise;
	// AI Roster Balance: signed to a hardship contract by this team this season (released when the team is healthy again)
	hardship?: { tid: number; season: number };
	// Realistic Free Agency (common/faRealism.ts, all optional so older leagues need no upgrade). capHold: his old team's cap hold
	// and Bird rights while he's an unsigned free agent (re-signing phase and free agency, until signed or renounced). season is the
	// league year (first season of a new contract)
	capHold?: {
		tid: number;
		season: number;
		amount: number;
		bird: "full" | "early" | "non";
	};
	// Restricted free agent: his old team tendered a qualifying offer and can match an offer sheet. offerSheet: one he signed with
	// another team, waiting for the old team (the user's) to match until the given daysLeft of free agency
	rfa?: {
		tid: number;
		season: number;
		qo: number;
		offerSheet?: {
			tid: number;
			amount: number;
			exp: number;
			deadline: number;
			exception?: CapExceptionType;
			terms?: ContractTerms;
		};
	};
	// Offers AI teams made him on his last day on the market (amounts in thousands; mult is his mood price factor for that team)
	faOffers?: {
		tid: number;
		amount: number;
		exp: number;
		mult: number;
		day: number;
	}[];
	// On a two-way contract with this team: games played this season count against the two-way game limit
	twoWay?: { tid: number; season: number; games: number };
	// Bought out by this team (buyout market): contenders look for him, and he takes the minimum
	buyout?: { tid: number; season: number };
	jerseyNumber?: string; // Should be undefined only for a player who has never been on a team, or a player signed to his first team before the preseason
	lastName: string;
	moodTraits: MoodTrait[];
	numPlayersTradedAwayNormalized?: Record<number, number>;
	note?: string;
	noteBool?: 1; // Keep in sync with note - for indexing
	numDaysFreeAgent: number;

	// Teams that released this player and still owe him money, from endedEarly.tid of his contracts. This is only so the database can index players who are still owed, since IndexedDB can't index inside p.contracts. Missing if nobody owes him. Update with updateOwedByTids whenever endedEarly.tid changes.
	owedByTids?: number[];

	pid?: number;
	pos?: string; // Only in players from custom league files
	ptModifier: number;
	// Shot Share Model (basketball): the user's game plan for him, -1 Fewer shots, 1 More shots (missing: Normal). Reset when he changes
	// teams, like ptModifier
	shotPlan?: -1 | 1;
	// Shot Profiles & Defensive Schemes (basketball): the user's shot profile for him (missing: the coach picks). Reset when he changes teams
	shotProfile?: import("./shotProfiles.ts").ShotProfile;
	ratings: NonEmptyArray<PlayerRatings>;

	// Basketball only: the stored random components of the player traits (see common/playerTraits). Created at player generation and lazily; scores are derived from these plus ratings.
	traits?: PlayerTraits;
	// Basketball: the seed of his hidden trajectory (aging curve, growth profile), stored with his trait seeds so it follows him to
	// another league. Missing in older players: derived from the league's trait seed and his pid, which gives the same value
	trajectorySeed?: number;

	// Set by "Regenerate ratings": the build (archetype) the player's ratings were rebuilt around, plus the ratings from before the first regeneration so another regeneration never compounds on the last
	ratingsBuild?: StoredRatingsBuild;
	// Scouting the user's team did on this prospect (scouting system), one entry per scout assignment or workout
	scouting?: ScoutingEntry[];
	// Scouting Reports setting: compact snapshots of the user's scouts' grades (stock up/down history) and their take at the draft (track record). See common/scoutingReports/history.ts
	scoutSnaps?: ScoutSnap[];
	scoutDraft?: ScoutDraftRecord;
	// Draft Lottery Night & Combine: his results, stored when the combine of his class is held, so later changes to his ratings (or a
	// regenerated class) don't rewrite them. Only on invited prospects. See worker/core/draftCombine
	combine?: Omit<DraftCombineResult, "pid">;
	// The user's own draft board entry for this prospect (draft board planner)
	draftBoard?: DraftBoardEntry;
	// Frozen Pre-draft Ranks setting: his ranks in his class when the draft started (s: draft year, r: your scouts' list, v: the consensus
	// board by value, n: class size), so they don't move as players are picked. See worker/core/draft/preDraftRanks.ts
	preDraftRank?: PreDraftRank;
	// Mock Draft accuracy: his slot in the consensus mock run when his draft started (s: draft year, o: overall pick). See
	// worker/core/draft/mockAccuracy.ts
	mockPick?: { s: number; o: number };
	// Big boards (media outlets): each outlet's final rank of him when the draft started (r, OUTLETS order; 0 = off its board), the
	// consensus rank (c) and your board's rank (y). See worker/core/draftOutlets
	outletRanks?: { s: number; r: number[]; c: number; y?: number };
	// Scouting Director & Regions: the user's looks at a prospect this season and the fuzz narrowing applied (common/staffDepth)
	scoutLooks?: import("./staffDepth/types.ts").ProspectLooks;
	// Coaching Staff Depth: this season's development plan
	devPlan?: import("./staffDepth/types.ts").PlayerDevPlan;
	// Feat Rarity & Streaks: his single-game highs as this league saw them (w: every game of his career was seen)
	featHi?: { w: boolean; pts: number; trb: number; ast: number };
	// Player–coach relationships (featurePlayerCoachRel): his bonds with the head coaches he played for, most recent first
	coachRels?: import("./playerCoachRel.ts").PlayerCoachRel[];
	// Basketball: his team's college season in his draft year (conference tournaments, March Madness), see common/collegeStats/ncaa.ts
	collegeSeason?: StoredCollegeSeason;
	// Basketball: his years before the draft (schools, redshirt years, transfers, junior college), his story if he is one of the class's unusual prospects, and his recruiting ranking, see common/collegeStats/career.ts. Only on prospects whose college stats were generated with the career model
	preDraftCareer?: StoredPreDraftCareer;
	// Basketball: version of the college stats model his pre-draft stats were generated with (COLLEGE_STATS_VERSION in common/collegeStats/season.ts). Missing: 1, or not generated
	collegeStatsV?: number;
	// Draft-and-stash: while tid is PLAYER.STASHED, the team holding his rights and where he plays (common/draftStash.ts)
	stash?: PlayerStash;

	// Basketball, the Draft Class Shapes setting: the shape his class was given (a key of DRAFT_CLASS_SHAPES), or "pending" between being generated and being shaped
	draftClassShape?: string;
	// Version of the shapes his class was given (DRAFT_CLASS_SHAPE_VERSION when it was shaped). Missing: 1
	draftClassShapeV?: number;
	// The injury-riddled class: he comes into the draft off an injury (his college story)
	draftClassShapeInjury?: boolean;
	// A second, compatible shape his class was given on top of the first (one about strength, one about composition)
	draftClassShape2?: string;

	// Basketball: prospect variety (common/prospectVariety.ts), for players generated since it exists: his variety seed (development group
	// rates), a ceiling multiplier and, until his class is saved, the ages he developed at before the draft. Hidden from the UI.
	genVar?: GenVariety;

	// Basketball, the subRatings setting: his sub-ratings seed, hidden growth profile and generation info (see common/subRatingsGen.ts)
	subP?: StoredSubInfo;

	// Basketball: the archetype derived from his ratings at the start of each preseason (see src/common/archetypes), oldest first
	archetypes?: StoredArchetype[];
	// Basketball, 2K Badges: his tiered badges, set each preseason (see src/common/tieredBadges), oldest first
	badges2k?: import("./tieredBadges/compute.ts").TieredBadgeEntry[];
	real?: boolean;
	relatives: Relative[];
	retiredYear: number;
	// Why he retired (player/shouldRetire.ts retireDecision, common/careerEndings.ts). Missing for retirements before it was recorded
	retireReason?: import("./careerEndings.ts").RetireReason;
	// Career Endings (League extras): the season he announced would be his last (a farewell season), and when he announced it
	lastSeason?: { season: number; announced: number };
	// Career Endings: jersey retirements waiting for their ceremony (a few seasons after he retires)
	pendingJerseys?: {
		tid: number;
		number: string;
		score: number;
		season: number;
	}[];
	// Career Endings: what he does after playing (besides coaching and front office jobs, which have their own systems)
	postCareer?: import("./careerEndings.ts").PostCareer;
	// Unretirements: the season he came back (League extras "Unretirements")
	unretired?: number;
	rosterOrder: number;
	srID?: string;
	stats: PlayerStats[];
	// Advanced Tracking Stats, League Extras "Keep Career Tracking for Retired Players": his tracking folded into a career total when
	// he retired (the rows' adv is deleted then). See common/advStats.ts AdvCareer.
	advCareer?: AdvCareer;
	// College mode: his NIT games, apart from the national tournament's postseason stats (same rows, playoffs true). Not read by
	// career totals, awards or records
	nitStats?: PlayerStats[];
	statsTids: number[];
	tid: number;
	transactions?: (
		| {
				season: number;
				phase: Phase;
				tid: number;
				type: "draft";
				pickNum: number;
		  }
		| {
				season: number;
				phase: Phase;
				tid: number;
				type: "freeAgent";
				eid?: number;
		  }
		| {
				season: number;
				phase: Phase;
				tid: number;
				type: "trade";
				fromTid: number;
				eid?: number;
		  }
		| {
				season: number;
				phase: Phase;
				tid: number;
				type: "godMode";
		  }
		| {
				season: number;
				phase: Phase;
				tid: number;
				type: "import";
		  }
		| {
				season: number;
				phase: Phase;
				tid: number;
				type: "sisyphus";
				fromTid: number;
		  }
	)[]; // Only optional cause I'm worried about upgrades
	value: number;
	valueNoPot: number;
	valueFuzz: number;
	valueNoPotFuzz: number;
	watch?: number;
	weight: number;
	yearsFreeAgent: number;

	// Only for hockey goalies
	numConsecutiveGamesG?: number;

	// Only for baseball pitchers
	pFatigue?: number;
};

export type Player<PlayerRatings = MinimalPlayerRatings> = {
	pid: number;
} & PlayerWithoutKey<PlayerRatings>;

// Contract info in the format from before p.contracts (league DB version 75). This can still be in league files, player exports, and real players data.
export type LegacyPlayerContractInfo = {
	contract?: FlatContractInfo & {
		rookieResign?: true;
		temp?: true;
	};
	salaries?: PlayerSalary[];
};

export type PlayerStatType = "per36" | "perGame" | "totals";

// For keys present in multiple sports, the value type is the union of the types from each sport
type MergeBySport<A, B, C, D> = {
	[K in keyof A | keyof B | keyof C | keyof D]:
		| (K extends keyof A ? A[K] : never)
		| (K extends keyof B ? B[K] : never)
		| (K extends keyof C ? C[K] : never)
		| (K extends keyof D ? D[K] : never);
};

// Season rows are [value, gid]. Career rows add [abbrev, tid, season] of when the max happened. null means not yet initialized, undefined is for upgraded rows from before this existed
export type PlayerStatMax =
	| [number, number]
	| [number, number, string, number, number]
	| null
	| undefined;

// Not using a homomorphic mapped type, so optional properties become required but still include undefined, since player.formatAll always sets the key
type PlayerKey = keyof Player;
type PlayerAllKeys = {
	[K in PlayerKey]: Player[K];
};

type PlayerAttrsPlus<Contract = FlatContractInfo> = Omit<
	PlayerAllKeys,
	"diedYear" | "draft" | "hof" | "jerseyNumber" | "ratings" | "stats" | "watch"
> & {
	abbrev: string;
	age: number;
	ageAtDeath: number | null;
	contract: Contract;
	diedYear: number | null;
	draft: Player["draft"] & {
		abbrev: string;
		age: number;
		originalAbbrev: string;
	};
	draftPosition: number;
	experience: number;
	hof: boolean;
	jerseyNumber: string | undefined;
	lastSalary: number | undefined;
	latestTransaction: string;
	latestTransactionSeason: number | undefined;
	name: string;
	numAllStar: number;
	numBrothers: number;
	numFathers: number;
	numSons: number;
	salaries: PlayerSalaryRow[];
	salariesTotal: number;
	salary: number;
	untradable: boolean;
	watch: number;
};
export type PlayerAttr = keyof PlayerAttrsPlus;

// One row per season of each contract, for the player page
export type PlayerSalaryRow = {
	amount: number; // Paid for past seasons, contracted for current and future seasons
	season: number;
	type: "past" | "current" | "future";

	// Teams that paid for this season (past), or are expected to pay (current/future), with the largest first. tid is PLAYER.DOES_NOT_EXIST (abbrev "DNE") if unknown, like for salaries from before this was tracked.
	payers: {
		tid: number;
		abbrev: string;
		amount: number;
		released: boolean;
	}[];
};

// Rating keys from all sports, like RATINGS
export type PlayerRatingKey =
	| RatingKeyBaseball
	| RatingKeyBasketball
	| RatingKeyFootball
	| RatingKeyHockey
	// Basketball expanded ratings (the expandedRatings setting)
	| ExpandedRatingKey;

type PlayerRatingsPlus = Record<PlayerRatingKey, number> & {
	abbrev: string;
	age: number;
	dovr: number;
	dpot: number;
	fuzz: number;
	injuryIndex: number | undefined;
	locked: boolean | undefined;
	ovr: number;
	pos: string;
	pot: number;
	season: number;
	skills: string[];
	// Extended skill badges, basketball only (see common/skillBadges)
	badges: string[];
	tid: number | undefined;
	// Sub-ratings, basketball only (the subRatings setting; undefined when off or on a row without them)
	sub: number[] | undefined;
	// Development breakdown, basketball only (undefined on rows without it)
	devParts: import("./types.basketball.ts").DevParts | undefined;

	// Not in basketball
	ovrs: Record<PositionBaseball | PositionFootball | PositionHockey, number>;
	pots: Record<PositionBaseball | PositionFootball | PositionHockey, number>;
};
export type PlayerRatingAttr = keyof PlayerRatingsPlus;

type PlayerStatsPlusCommon = {
	abbrev: string;
	age: number;
	jerseyNumber: string | undefined;
	playoffs: boolean | "combined";
	season: number;
	tid: number;
	yearsWithTeam: number;
};
type PlayerStatsPlus = Omit<
	MergeBySport<
		PlayerStatsPlusBaseball,
		PlayerStatsPlusBasketball,
		PlayerStatsPlusFootball,
		PlayerStatsPlusHockey
	>,
	keyof PlayerStatsPlusCommon
> &
	PlayerStatsPlusCommon;
export type PlayerStatAttr = keyof PlayerStatsPlus;

export type PlayerStatsTables = Record<
	string,
	{
		name: string;
		onlyShowIf?: PlayerStatAttr[];

		// "pos" is not a real stat, it's a column in baseball fielding tables filled in by expandFieldingStats
		stats: (PlayerStatAttr | "pos")[];

		superCols?: SuperCol[];
	}
>;

export type PlayerSummary = Record<
	string,
	{
		name: string;

		// Positions, not stats
		onlyShowIf?: string[];

		stats: PlayerStatAttr[];
		superCols?: SuperCol[];
	}
>;

export type PlayerSeasonType = "regularSeason" | "playoffs" | "combined";

export type PlayerFormatOptions = {
	season?: number;
	seasonRange?: [number, number];
	tid?: number;
	attrs?: Readonly<PlayerAttr[]>;
	ratings?: Readonly<PlayerRatingAttr[]>;
	stats?: Readonly<PlayerStatAttr[]>;

	// A single value means exactly one season type, so if season is also specified then stats will be a single object. An array means stats will always be an array. Default is "regularSeason"
	seasonType?: PlayerSeasonType | Readonly<PlayerSeasonType[]>;

	showNoStats?: boolean;
	showRookies?: boolean;
	showDraftProspectRookieRatings?: boolean;
	showRetired?: boolean;
	fuzz?: boolean;
	oldStats?: boolean;
	statType?: PlayerStatType;
	mergeStats?: "none" | "totOnly" | "totAndTeams";

	// Stats rows from before the player was drafted (college seasons, tid DOES_NOT_EXIST). "exclude" (default) hides them so they can't affect career totals etc, "only" returns just them, "include" returns everything
	preDraftStats?: "exclude" | "only" | "include";

	// With no season: skip the career totals (careerStats, careerStatsPlayoffs, careerStatsCombined), for callers that only read
	// the per-season rows (speed: the award races read every season's rows every week)
	noCareerStats?: boolean;
};

// Is SeasonType one of the values in the seasonType option? Distributes over unions, so if seasonType is a union of single values (like "playoffs" | "regularSeason"), the result is boolean because it's not known which one it is
type SeasonTypeIncluded<
	SeasonTypeOption extends PlayerFormatOptions["seasonType"],
	SeasonType extends PlayerSeasonType,
> =
	SeasonTypeOption extends Readonly<(infer Values)[]>
		? SeasonType extends Values
			? true
			: false
		: SeasonType extends SeasonTypeOption
			? true
			: false;

// Single seasonType value means a single stats row, array means an array of stats rows
type SeasonTypeSingle<
	SeasonTypeOption extends PlayerFormatOptions["seasonType"],
> = SeasonTypeOption extends Readonly<unknown[]> ? false : true;

type RowOrRows<
	Single extends boolean,
	Row,
	SingleExtra = never,
> = Single extends true ? Row | SingleExtra : Row[];

// Rows added by showNoStats have no playoffs value
type PlayerStatsRow<
	Stats extends Readonly<PlayerStatAttr[]>,
	Combined extends boolean,
	ShowNoStats extends boolean,
> = Pick<PlayerStatsPlus, Stats[number]> & {
	playoffs:
		| boolean
		| ([Combined] extends [false] ? never : "combined")
		| ([ShowNoStats] extends [false] ? never : undefined);
	hasTot?: true;
};

// playoffs has the same value as in the rows being summed - false for careerStats, true for careerStatsPlayoffs, "combined" for careerStatsCombined
type PlayerCareerStatsRow<
	Stats extends Readonly<PlayerStatAttr[]>,
	PlayoffsValue extends boolean | "combined",
> = Omit<Pick<PlayerStatsPlus, Stats[number]>, "playoffs"> & {
	playoffs: PlayoffsValue;
	hasTot?: true;
};

// Career stats are only present when season is undefined and the corresponding flag is true. If either is ambiguous, it's optional
type CareerStatsKey<
	Key extends string,
	Row,
	Season extends number | undefined,
	Flag extends boolean,
> = [Season] extends [number]
	? unknown
	: [Flag] extends [false]
		? unknown
		: [Season] extends [undefined]
			? [Flag] extends [true]
				? { [K in Key]: Row }
				: { [K in Key]?: Row }
			: { [K in Key]?: Row };

// A contract for showing in the UI. amount (what the player is paid this season, in millions of dollars) and exp are a summary of it, which is all most of the UI needs.
export type FormattedContract = FlatContractInfo & {
	// Breakdown of the summary by season, from this season through exp (amounts in millions of dollars). Only present if the amounts are different in different seasons, since otherwise the summary already describes the contract.
	remainingSeasons?: {
		season: number;
		amount: number;
	}[];
};

// With seasonRange and no season, contract is the sum of salaries in the range, with exp set to the (undefined) season
type PlayerContractFiltered<
	Season extends number | undefined,
	SeasonRange extends [number, number] | undefined,
> = [SeasonRange] extends [undefined]
	? FormattedContract
	: [Season] extends [number]
		? FormattedContract
		: Omit<FlatContractInfo, "exp"> & { exp: number | undefined };

type PlayerAttrsPart<
	Attrs extends Readonly<PlayerAttr[]>,
	Season extends number | undefined,
	SeasonRange extends [number, number] | undefined,
> = Pick<
	PlayerAttrsPlus<PlayerContractFiltered<Season, SeasonRange>>,
	Attrs[number]
> &
	("untradable" extends Attrs[number] ? { untradableMsg?: string } : unknown);

type PlayerRatingsPart<
	Ratings extends Readonly<PlayerRatingAttr[]>,
	Season extends number | undefined,
> = {
	// Never empty, because player.formatAll filters out players with no ratings rows
	ratings: Season extends number
		? PlayerRatingsPick<Ratings>
		: NonEmptyArray<PlayerRatingsPick<Ratings>>;
};

// Wherever skills are requested, the extended skill badges come with them when that League Extra is on (basketball)
type PlayerRatingsPick<Ratings extends Readonly<PlayerRatingAttr[]>> = Pick<
	PlayerRatingsPlus,
	Ratings[number]
> &
	("skills" extends Ratings[number] ? { badges?: string[] } : unknown);

// For a single season, stats can be undefined if showRookies kept a player with no stats rows. showNoStats prevents that by adding an empty row
type PlayerStatsSingleUndefined<
	ShowNoStats extends boolean,
	ShowRookies extends boolean,
> = [ShowRookies] extends [false]
	? never
	: [ShowNoStats] extends [true]
		? never
		: undefined;

type PlayerStatsPart<
	Stats extends Readonly<PlayerStatAttr[]>,
	Season extends number | undefined,
	Single extends boolean,
	Playoffs extends boolean,
	RegularSeason extends boolean,
	Combined extends boolean,
	ShowNoStats extends boolean,
	ShowRookies extends boolean,
> = {
	stats: Season extends number
		? RowOrRows<
				Single,
				PlayerStatsRow<Stats, Combined, ShowNoStats>,
				PlayerStatsSingleUndefined<ShowNoStats, ShowRookies>
			>
		: PlayerStatsRow<Stats, Combined, ShowNoStats>[];
} & CareerStatsKey<
	"careerStats",
	PlayerCareerStatsRow<Stats, false>,
	Season,
	RegularSeason
> &
	CareerStatsKey<
		"careerStatsPlayoffs",
		PlayerCareerStatsRow<Stats, true>,
		Season,
		Playoffs
	> &
	CareerStatsKey<
		"careerStatsCombined",
		PlayerCareerStatsRow<Stats, "combined">,
		Season,
		Combined
	>;

// If it's not known whether attrs/ratings/stats were requested (like the type includes undefined), then its properties are optional
type PlayerFilteredInner<
	Attrs extends Readonly<PlayerAttr[]> | undefined,
	Ratings extends Readonly<PlayerRatingAttr[]> | undefined,
	Stats extends Readonly<PlayerStatAttr[]> | undefined,
	Season extends number | undefined,
	SeasonRange extends [number, number] | undefined,
	Single extends boolean,
	Playoffs extends boolean,
	RegularSeason extends boolean,
	Combined extends boolean,
	ShowNoStats extends boolean,
	ShowRookies extends boolean,
> = ([Attrs] extends [undefined]
	? unknown
	: [Attrs] extends [Readonly<PlayerAttr[]>]
		? PlayerAttrsPart<Attrs, Season, SeasonRange>
		: Partial<PlayerAttrsPart<NonNullable<Attrs>, Season, SeasonRange>>) &
	// Empty ratings array is the same as not requesting ratings
	([Ratings] extends [undefined]
		? unknown
		: [NonNullable<Ratings>[number]] extends [never]
			? unknown
			: [Ratings] extends [Readonly<PlayerRatingAttr[]>]
				? PlayerRatingsPart<Ratings, Season>
				: Partial<PlayerRatingsPart<NonNullable<Ratings>, Season>>) &
	([Stats] extends [undefined]
		? unknown
		: [Stats] extends [Readonly<PlayerStatAttr[]>]
			? PlayerStatsPart<
					Stats,
					Season,
					Single,
					Playoffs,
					RegularSeason,
					Combined,
					ShowNoStats,
					ShowRookies
				>
			: Partial<
					PlayerStatsPart<
						NonNullable<Stats>,
						Season,
						Single,
						Playoffs,
						RegularSeason,
						Combined,
						ShowNoStats,
						ShowRookies
					>
				>);

// Value of an option, or its default value if it may be missing. Uses Options[Key] rather than inferring from an optional property, because that would drop undefined from the type
type PlayerFormatOptionValue<
	Options,
	Key extends keyof PlayerFormatOptions,
	Default,
> = Key extends keyof Options
	?
			| Exclude<Options[Key], undefined>
			| (undefined extends Options[Key] ? Default : never)
	: Default;

type PlayerFilteredWithSeasonType<
	Options extends PlayerFormatOptions,
	SeasonTypeOption extends PlayerFormatOptions["seasonType"],
> = PlayerFilteredInner<
	PlayerFormatOptionValue<Options, "attrs", undefined>,
	PlayerFormatOptionValue<Options, "ratings", undefined>,
	PlayerFormatOptionValue<Options, "stats", undefined>,
	PlayerFormatOptionValue<Options, "season", undefined>,
	PlayerFormatOptionValue<Options, "seasonRange", undefined>,
	SeasonTypeSingle<SeasonTypeOption>,
	SeasonTypeIncluded<SeasonTypeOption, "playoffs">,
	SeasonTypeIncluded<SeasonTypeOption, "regularSeason">,
	SeasonTypeIncluded<SeasonTypeOption, "combined">,
	PlayerFormatOptionValue<Options, "showNoStats", false>,
	PlayerFormatOptionValue<Options, "showRookies", false>
>;

// Output of player.formatAll for a given set of options
export type PlayerFiltered<Options extends PlayerFormatOptions> =
	PlayerFilteredWithSeasonType<
		Options,
		PlayerFormatOptionValue<Options, "seasonType", "regularSeason">
	>;

export type Race = "asian" | "black" | "brown" | "white";

export type PlayerBioInfo = {
	// This either overwrites a built-in country, or adds a new country
	countries?: Record<
		string,
		{
			// If any of these properties is undefined, fall back to default, then whatever the built-in value is (if it exists)
			first?: Record<string, number>;
			last?: Record<string, number>;
			colleges?: Record<string, number>;
			fractionSkipCollege?: number;
			races?: Record<Race, number>;
			flag?: string;
		}
	>;

	default?: {
		// Applies to all built-in countries, since there is just one global country list to override
		colleges?: Record<string, number>;

		// Applies to all built-in countries except US and Canada, where it's overridden to 0.02 by default
		fractionSkipCollege?: number;

		// Applies to no built-in countries, since they all have built-in defaults
		races?: Record<Race, number>;
	};

	// This specifies which countries (from the built-in database, and supplemented by "data" above)
	frequencies?: Record<string, number>;
};

export type PlayerBioInfoProcessed = {
	countries: Record<
		string,
		{
			first: [string, number][];
			last: [string, number][];
			colleges?: [string, number][];
			fractionSkipCollege?: number;
			races?: [Race, number][];
		}
	>;

	default: {
		colleges: [string, number][];
		fractionSkipCollege: number;
		races: [Race, number][];
	};

	// This specifies which countries (from the built-in database, and supplemented by "data" above)
	frequencies: [string, number][];
};

export type Local = {
	autoPlayUntil?: {
		reject: (error: Error) => void;
		resolve: () => void;
		phase: number;
		season: number;

		// Time in milliseconds of the start of auto play
		start: number;
	};
	autoSave: boolean;
	// Coaching systems: the systems that won lately in this league, for new coaches' profiles (worker/core/staff/systems.ts). Reset with
	// the league, so a league never uses another one's trends
	coachSystemTrends?: SystemTrends;
	email: string | undefined;
	eightyTwoZeroDraft?: {
		round: number;
		picks: {
			p: Player;
			teamAbbrev: string;
			season: number;
		}[];
		eliteBallKnowerMode: boolean;
		lockTopPlayers: boolean;
		lifelinesUsed: {
			newTeam: boolean;
			newSeason: boolean;
			unlock: boolean;
		};
		currentTeam:
			| ({
					players: {
						p: Player;
						locked: boolean;
					}[];
					season: number;
					seasonInfo?: {
						won: number;
						lost: number;
						tied: number;
						otl: number;
						roundsWonText?: string;
					};
					srID: string;
			  } & Pick<
					Team,
					"abbrev" | "imgURL" | "imgURLSmall" | "name" | "region" | "tid"
			  >)
			| undefined;
	};
	exhibitionGamePlayers?: Record<number, Player>;
	fantasyDraftResults: (Player<any> & {
		prevAbbrev: string | undefined;
		prevTid: number;
	})[];
	goldUntil: number;
	leagueLoaded: boolean;
	liveSimRatingsStatsPopoverPlayers: Record<number, Player> | undefined;
	mailingList: boolean;
	minFractionDiffs:
		| Record<
				number,
				{
					tid: number;
					diff: number;
				}
		  >
		| undefined;
	phaseText: string;
	playerBioInfo?: PlayerBioInfoProcessed;
	playerOvrMean: number;
	playerOvrStd: number;
	playerOvrMeanStdStale: boolean;
	playingUntilEndOfRound: boolean;
	realPlayerActiveSeasons:
		| Record<
				string,
				Record<number, number | undefined> & {
					retiredUntil?: Record<number, number>;
				}
		  >
		| undefined;
	seasonLeaders: SeasonLeaders | undefined;
	statusText: string;
	undoLog: UndoLog;
	unviewedSeasonSummary: boolean;
	username: string | undefined;
};

export type PlayoffSeriesTeam = {
	abbrev?: string;
	cid: number;
	colors?: [string, string, string];
	imgURL?: string;
	imgURLSmall?: string;
	pendingPlayIn?: true;
	region?: string;
	regularSeason?: {
		won: number;
		lost: number;
		tied?: number;
		otl?: number;
	};
	seed: number;
	tid: number;
	won: number;

	// pts and sPts are basically only used when there is one game in the series, but they're tracked as the sum of all games for some reason. Beside the one game use case, pts is used in a couple places to identify if a series has started or not. Might be good to improve that some day.
	pts?: number; // undefined means game hasn't happened yet
	sPts?: number; // undefined means game hasn't happened yet or there was no shootout
};

export type PlayoffSeriesTeamAugmented = PlayoffSeriesTeam & {
	abbrev: string;
	colors: [string, string, string];
	region: string;
	regularSeason: NonNullable<PlayoffSeriesTeam["regularSeason"]>;
};

type PlayInMatchup = {
	home: PlayoffSeriesTeam;
	away: PlayoffSeriesTeam;
	gids?: number[];
};

// Each entry is the 2 first round games (7/8 and 9/10) and the 1 game between the loser of the 7/8 game and the winner of the 9/10 game
export type PlayInTournament =
	| [PlayInMatchup, PlayInMatchup]
	| [PlayInMatchup, PlayInMatchup, PlayInMatchup];

export type ByConf = number | false;

export type PlayoffSeries = {
	byConf?: ByConf; // undefined is for upgraded leagues and real players leagues
	currentRound: number;
	season: number;
	series: {
		home: PlayoffSeriesTeam;
		away?: PlayoffSeriesTeam;
		gids?: number[];
	}[][];

	// undefined means no play-in tournament
	playIns?: PlayInTournament[];

	// Playoff extras: rounds whose series storylines were in the news
	storylinesAnnounced?: number[];
};

export type ContractInfo = {
	pid: number;
	firstName: string;
	lastName: string;
	skills: string[];
	pos: string;
	injury: PlayerInjury;
	jerseyNumber: string | undefined;
	amount: number; // Current amount, as counted in payroll
	exp: number;

	// Amount for each season, starting with start
	start: number;
	amounts: number[];

	released: boolean;
	watch: number;
};

export type ScheduleGameWithoutKey = {
	gid?: number;
	awayTid: number;
	homeTid: number;
	forceWin?: number | "tie"; // either awayTid or homeTid, if defined
	finals?: boolean; // Used for easily checking neutralSite "finals" setting
	day: number; // In the playoffs the values are kind of weird
	// Marquee Games: holiday slate or national TV, and rivalry games
	marquee?: MarqueeKind;
	rivalry?: boolean;
};

export type ScheduleGame = ScheduleGameWithoutKey & {
	gid: number;
};

export type SortOrder = "asc" | "desc";

export type SortType =
	| "country"
	| "draftPick"
	| "lastTen"
	| "name"
	| "number"
	| "record"
	| "string"
	| "pos";

export type Team = {
	tid: number;
	cid: number;
	did: number;
	region: string;
	name: string;
	abbrev: string;
	imgURL?: string;
	imgURLSmall?: string;
	colors: [string, string, string];
	jersey?: string;
	budget: Record<
		// ticketPrice is in dollars, others are levels
		"ticketPrice" | "scouting" | "coaching" | "health" | "facilities",
		number
	>;
	// initialBudget is for when starting a new league, it can use initialBudget as values for the past 2 seasons when no data exists
	initialBudget: Record<
		"scouting" | "coaching" | "health" | "facilities",
		number
	>;
	strategy: "contending" | "rebuilding";

	// Salary cap exceptions used (League Extras: Salary Cap Exceptions)
	capExceptions?: TeamCapExceptions;
	// Trade Negotiation (League Extras): the AI GM's patience with the user's offers, in a phase (key) on a day of it
	tradePatience?: {
		key: string;
		day: number;
		value: number;
		blockedUntil?: number;
	};
	// Coaching staff: the development score the team played a season with, carried into the next (staff/index.ts STAFF_DEV_CARRY)
	staffDevCarry?: { season: number; score: number };
	// Front Office Budget (League Extra): levels (1-100) of the two departments that are not budget items. Missing: the team's average
	// level of its other departments (common/frontOffice.ts, worker/core/frontOffice)
	frontOffice?: Record<"analytics" | "travel", number>;
	// Owner's Office (League Extra): arena/facilities projects (common/ownerOffice.ts)
	ownerOffice?: import("./ownerOffice.ts").OwnerOfficeTeam;
	// Commercial Deals & Ownership (League Extra): sponsorship/local TV deals and the owner's type (common/commercial.ts)
	commercial?: import("./commercial.ts").CommercialTeam;
	// Scouting Director & Regions / Coaching Staff Depth: the user's priorities, delegation, suggestions and reports (common/staffDepth)
	staffDepth?: import("./staffDepth/types.ts").StaffDepthTeam;
	// Offensive Emphasis (League Extra): the team's play-type dials and who sets them (common/offEmphasis.ts)
	offEmphasis?: import("./offEmphasis.ts").OffEmphasisTeam;
	// Shot Profiles & Defensive Schemes (League Extra): the user's defensive scheme (missing: the coach picks from the roster)
	defScheme?: import("./shotProfiles.ts").DefScheme;
	// Scouting Director & Regions: the scouting department's careers (every team)
	scoutCareer?: import("./staffDepth/types.ts").ScoutCareerTeam;
	// Coach Market & Succession: interviews and competing offers of the current hiring season
	coachMarket?: import("./staffDepth/types.ts").CoachMarketTeam;
	depth?:
		| {
				QB: number[];
				RB: number[];
				WR: number[];
				TE: number[];
				OL: number[];
				DL: number[];
				LB: number[];
				CB: number[];
				S: number[];
				K: number[];
				P: number[];
				KR: number[];
				PR: number[];
		  }
		| {
				F: number[];
				D: number[];
				G: number[];
		  }
		| {
				L: number[]; // Lineup
				LP: number[]; // Lineup (no DH)
				D: number[]; // Defense
				DP: number[]; // Defense (no DH)
				P: number[]; // Pitching
		  };
	firstSeasonAfterExpansion?: number;
	srID?: string;

	pop: number;
	stadiumCapacity: number;

	adjustForInflation: boolean;
	disabled: boolean;
	keepRosterSorted: boolean;

	// [regular season, playoffs]
	playThroughInjuries: [number, number];

	// Optional because no upgrade
	autoTicketPrice?: boolean;

	// Optional because no upgrade. Otherwise, would make this empty array by default
	retiredJerseyNumbers?: {
		number: string;
		seasonRetired: number;
		seasonTeamInfo: number;
		pid?: number;
		score?: number;
		text: string;
	}[];

	draftLottery?:
		| {
				type: "cola";
				chances: number;
				optOut?: true;
		  }
		| {
				type: "nba2027";
				restricted1?: true; // True if team got the top pick last year
				restricted5?: 1 | 2; // Number of prior seasons in a row that team got a top 5 pick (2 is max to track, undefined is 0)
		  };

	// injuryDepth setting: rest older/injury-prone players on the second night of back-to-backs
	loadManagement?: boolean;

	// Coach Decisions (basketball): what the head coach decides on the user's team (missing: everything when keepRosterSorted, else
	// nothing), the user's lineup preset for the next game, and how often the user overrode the coach this season
	coachDelegation?: import("./coachDecisions.ts").CoachDelegation;
	lineupPreset?: import("./coachDecisions.ts").LineupPreset;
	coachPushback?: import("./coachDecisions.ts").CoachPushback;

	// featureGmPersonalities setting: the AI general manager (none for a team the user runs), and GMs who left this team and are
	// still on the market (or retired), see core/gm
	gm?: import("./types.gm.ts").Gm;
	formerGms?: import("./types.gm.ts").Gm[];
};

export type TeamAttr = keyof Team;

type TeamSeasonPlus = Omit<TeamSeason, "lastTen"> & {
	winp: number;
	revenue: number;
	profit: number;
	salaryPaid: number;
	payroll: number;
	payrollOrSalaryPaid: number;
	lastTen: string;
	streak: string;
	pts: number;
	ptsDefault: number;
	ptsMax: number;
	ptsPct: number;
	avgAge: number | undefined;
	gp: number;
};
export type TeamSeasonAttr = keyof TeamSeasonPlus;

import type {
	PlayerStats as PlayerStatsBaseball,
	PlayerStatsPlus as PlayerStatsPlusBaseball,
	Position as PositionBaseball,
	RatingKey as RatingKeyBaseball,
	TeamStatAttr as TeamStatAttrBaseball,
	TeamStatAttrByPos as TeamStatAttrByPosBaseball,
} from "./types.baseball.ts";
import type {
	PlayerStats as PlayerStatsBasketball,
	PlayerStatsPlus as PlayerStatsPlusBasketball,
	RatingKey as RatingKeyBasketball,
	TeamStatAttr as TeamStatAttrBasketball,
} from "./types.basketball.ts";
import type {
	PlayerStats as PlayerStatsFootball,
	PlayerStatsPlus as PlayerStatsPlusFootball,
	Position as PositionFootball,
	RatingKey as RatingKeyFootball,
	TeamStatAttr as TeamStatAttrFootball,
} from "./types.football.ts";
import type {
	PlayerStats as PlayerStatsHockey,
	PlayerStatsPlus as PlayerStatsPlusHockey,
	Position as PositionHockey,
	RatingKey as RatingKeyHockey,
	TeamStatAttr as TeamStatAttrHockey,
} from "./types.hockey.ts";
import type { REAL_DRAFT_RATINGS, TIEBREAKERS } from "./constants.ts";
import type { TitleBarDropdown } from "../ui/components/Dropdown.tsx";
import type { SuperCol } from "../ui/components/DataTable/index.tsx";
import type { LookingForState } from "../ui/views/TradingBlock/useLookingForState.ts";
import type { ALWAYS_WRAP } from "../worker/core/league/loadGameAttributes.ts";
import type {
	KeyboardShortcuts,
	KeyboardShortcutsLocal,
} from "../ui/util/keyboardShortcuts.ts";
import type { gameAttributesSyncedToUi } from "./gameAttributesSyncedToUi.ts";
import type {
	NativeFeatureGameAttributes,
	NativeFeatureId,
} from "./nativeFeatures.ts";
import type { UndoLog } from "../worker/util/UndoLog.ts";
import type { StoredCollegeSeason } from "./collegeStats/ncaa.ts";
import type { StoredPreDraftCareer } from "./collegeStats/career.ts";
import type { LeagueUrlParts } from "../ui/router/types.ts";
import type { StoredRatingsBuild } from "./ratingsBuilds/types.ts";
import type { StoredArchetype } from "./archetypes/types.ts";
import type { PlayerTraits } from "./playerTraits/types.ts";
import type { ScoutDraftRecord, ScoutSnap } from "./scoutingReports/history.ts";
import type { ExpandedRatingKey } from "./expandedRatings.ts";

type TeamStatsPlus = Record<TeamStatAttrBaseball, number> &
	Record<TeamStatAttrByPosBaseball, number[]> &
	Record<TeamStatAttrBasketball, number> &
	Record<TeamStatAttrFootball, number> &
	Record<TeamStatAttrHockey, number> & {
		season: number;
		playoffs: boolean;
	};
export type TeamStatAttr = keyof TeamStatsPlus;

export type TeamFiltered<
	Attrs extends Readonly<TeamAttr[]> | undefined = undefined,
	SeasonAttrs extends Readonly<TeamSeasonAttr[]> | undefined = undefined,
	StatAttrs extends Readonly<TeamStatAttr[]> | undefined = undefined,
	Season extends number | undefined = undefined,
> = (Attrs extends Readonly<TeamAttr[]>
	? Pick<Team, Attrs[number]>
	: Record<string, unknown>) &
	(SeasonAttrs extends Readonly<TeamSeasonAttr[]>
		? {
				seasonAttrs: Season extends number
					? Pick<TeamSeasonPlus, SeasonAttrs[number]>
					: Pick<TeamSeasonPlus, SeasonAttrs[number]>[];
			}
		: Record<string, unknown>) &
	(StatAttrs extends Readonly<TeamStatAttr[]>
		? {
				stats: Season extends number
					? Pick<TeamStatsPlus, StatAttrs[number]> & { playoffs: boolean }
					: (Pick<TeamStatsPlus, StatAttrs[number]> & { playoffs: boolean })[];
			}
		: Record<string, unknown>);

export type TeamBasic = {
	tid: number;
	cid: number;
	did: number;
	region: string;
	name: string;
	abbrev: string;
	pop: number;
	imgURL?: string;
	imgURLSmall?: string;
	colors: [string, string, string];
	jersey?: string;
};

export type TeamStatType = "perGame" | "totals";

export type TeamSeasonWithoutKey = {
	rid?: number;
	// injuryDepth setting: day of the team's most recent game, for back-to-backs
	lastGameDay?: number;
	// scheduleLoad setting: day of the game before that one, for 3 games in 4 nights
	prevGameDay?: number;
	// scheduleLoad setting: the city (region of the host) of the team's most recent game, for the next trip
	lastGameSite?: string;
	tid: number;
	season: number;
	gpHome: number; // Includes playoff games! Used for attendance average
	att: number;
	cash: number;
	won: number;
	lost: number;
	tied: number;
	otl: number;
	wonHome: number;
	lostHome: number;
	tiedHome: number;
	otlHome: number;
	wonAway: number;
	lostAway: number;
	tiedAway: number;
	otlAway: number;
	wonDiv: number;
	lostDiv: number;
	tiedDiv: number;
	otlDiv: number;
	wonConf: number;
	lostConf: number;
	tiedConf: number;
	otlConf: number;
	lastTen: (-1 | 0 | 1 | "OTL")[];
	streak: number;
	playoffRoundsWon: number;
	// -1: didn't make playoffs. 0: lost in first round. ... N: won championship
	hype: number;
	pop: number;
	stadiumCapacity: number;
	revenues: {
		luxuryTaxShare: number;
		merch: number;
		sponsor: number;
		ticket: number;
		nationalTv: number;
		localTv: number;
		// Commercial Deals & Ownership (League Extra): multi-year deal payments and the revenue sharing payout
		sponsorDeal?: number;
		localTvDeal?: number;
		revenueSharing?: number;
	};
	expenses: {
		luxuryTax: number;
		minTax: number;
		salary: number;
		coaching: number;
		health: number;
		facilities: number;
		scouting: number;
		// Commercial Deals & Ownership: the contribution to the revenue sharing pool
		revenueSharing?: number;
	};
	// These are cumsums per game, divide by gp for the average
	expenseLevels: {
		coaching: number;
		facilities: number;
		health: number;
		scouting: number;
	};
	// Front Office Budget (League Extra): spending and levels of the two new departments (like expenses and expenseLevels), and what the
	// spending measurably bought this season (worker/core/frontOffice)
	frontOffice?: TeamSeasonFrontOffice;
	// Realistic AI Economy: cash the owner took out this season (thousands of dollars). Not an expense, so it doesn't lower profit, but
	// cash change = revenue - expenses - ownerDistributions
	ownerDistributions?: number;
	// Owner's Office (League Extra): arena/facilities project payments this season (an expense, in profit, but not in the profit the
	// owner judges: common/teamSeasonFinances.ts seasonOwnerJudgedProfit), and the owner's goals from the preseason budget meeting
	// (common/ownerOffice.ts)
	projectExpenses?: number;
	ownerGoals?: import("./ownerOffice.ts").OwnerGoals;
	// Owner's Office: the owner's mid-season requests, ultimatums and mandates and their mood adjustments (user's team,
	// common/ownerProfile.ts)
	ownerSeason?: import("./ownerProfile.ts").OwnerSeasonState;
	payrollEndOfSeason: number;
	// Coach & Executive of the Year (League Extra): Executive of the Year won by a front office with no AI GM (the user's team, which
	// has no GM object). An AI GM's award is stored on the GM instead (Gm.awards)
	execOfTheYear?: { name: string; user: boolean };
	// Who ran a team the user had that season, recorded when the regular season and the playoffs start: "user" (the user himself at
	// least once) or "auto" (spectator mode or auto play both times). Missing on other teams and in older leagues
	userControl?: "user" | "auto";
	ownerMood?: OwnerMood;
	ownerEvaluation?: OwnerEvaluation;
	// Power rankings snapshots taken about once a week during the regular season and the playoffs (playoffs: true, ranked with the playoff
	// ratings and results), used for movement arrows and the rank-over-time chart
	powerRankHistory?: {
		day: number;
		rank: number;
		playoffs?: true;
	}[];
	numPlayersTradedAway: number;
	note?: string;
	noteBool?: 1; // Keep in sync with note - for indexing

	// w - clinched play-in tournament
	// x - clinched playoffs
	// y - if byes exist - clinched bye
	// z - clinched #1 seed advantage
	// o - eliminated
	clinchedPlayoffs?: "w" | "x" | "y" | "z" | "o";

	// Value only written here after the end of the season
	avgAge?: number;

	// Start of first game, and end of regular season
	ovrStart?: number;
	ovrEnd?: number;

	// Copied over from Team
	cid: number;
	did: number;
	region: string;
	name: string;
	abbrev: string;
	imgURL?: string;
	imgURLSmall?: string;
	colors: [string, string, string];
	jersey?: string;

	// Only used in historical leagues when realStats="all"
	srID?: string;
};

export type PlayerHealth = {
	// Games left under a minutes restriction, and how many it started with
	restrict: number;
	restrictTotal: number;
	// Games left with raised re-injury risk, and the body part that was hurt
	returnGames: number;
	bodyPart: string;
};

export type TeamSeason = TeamSeasonWithoutKey & {
	rid: number;
};

// opp stats (except Blk) can be undefined
export type TeamStatsWithoutKey = any;

export type TeamStats = TeamStatsWithoutKey & {
	rid: number;
};

export type TradePickValues = {
	[key: string]: number[] | undefined;
	default: number[];
};
type TradeSummaryTeam = {
	name: string;
	ovrAfter: number;
	ovrBefore: number;
	payrollAfterTrade: number;
	payrollBeforeTrade: number;
	picks: {
		dpid: number;
		season: DraftPickSeason;
		round: number;
		pick: number;
		desc: string;

		// Condition added in this trade, and whether one can be added
		condition?: PickConditionSpec;
		conditionText?: string;
		canHaveCondition?: boolean;
	}[];
	total: number;
	// Informational lines for this team (a trade exception used or created, sign-and-trade salary, roster over the maximum)
	notes?: string[];
	trade: (PlayerFiltered<{
		attrs: ["pid", "name", "contract", "draft"];
		season: number;
		showRookies: true;
		showNoStats: true;
	}> &
		// Front Office Budget: the user's analytics projection of next season's ovr, for players he'd receive
		{ analytics?: { lo: number; hi: number } })[];
};

export type TeamSeasonFrontOffice = {
	expenses: Record<"analytics" | "travel", number>;
	expenseLevels: Record<"analytics" | "travel", number>;
	// Games recorded (the setting can be turned on mid-season)
	gpRecorded?: number;
	review?: FrontOfficeReview;
};

// Measured during the season, each relative to the same events at league-average spending
export type FrontOfficeReview = {
	// In-game injuries, and games they cost
	injuries: number;
	injuryGames: number;
	// Games saved on those injuries' durations (health budget + Medical recovery of 30+ players), from the same random draws
	durationGamesSaved: number;
	// Injuries the Medical injury rate avoided (or added, negative), sum over injuries of 1/factor - 1, and their games
	injuriesAvoided: number;
	injuryGamesAvoided: number;
	// Games with a travel, back-to-back or 3-in-4 fatigue penalty, the penalties (sum of endurance %) and the part saved
	fatigueGames: number;
	fatiguePenalty: number;
	fatigueSaved: number;
};

export type TradeSummary = {
	teams: [TradeSummaryTeam, TradeSummaryTeam];
	warning: null | string;
	warningAmount?: number;
};

export type TradeTeam = {
	dpids: number[];
	dpidsExcluded: number[];
	pickConditions?: TradePickCondition[];
	pids: number[];
	pidsExcluded: number[];
	tid: number;
	warning?: string | null;
	warningAmount?: number;
};

export type TradeTeams = [TradeTeam, TradeTeam];

// A trade offer an AI team sent to the user, see trade/aiOffers.ts. teams[0] is the user's team
export type AiTradeOffer = {
	id: number;
	tid: number;
	season: number;
	phase: Phase;

	// Number of games the user's team had played when the offer was made, used to expire offers
	gp: number;

	// g.daysLeft when the offer was made, used to expire offers during free agency. Missing in old leagues
	daysLeft?: number;

	// The AI team's roster (sorted pids) when the offer was made. A changed roster expires the offer
	rosterKey?: string;

	// Why the offer was made. Missing in old leagues
	source?: "tradingBlock" | "unsolicited" | "requested";

	teams: TradeTeams;
	reason: string;
};

export type Trade = {
	rid: 0;
	teams: TradeTeams;
};

export type UpdateEvent =
	| "account"
	| "allStarDunk"
	| "allStarThree"
	| "firstRun"
	| "g.goatFormula"
	| "g.goatSeasonFormula"
	| "g.tradeProposalsSeed"
	| "gameAttributes"
	| "gameSim"
	| "leagues"
	| "newPhase"
	| "notes"
	| "options"
	| "playerMovement"
	| "playoffs"
	| "savedTrades"
	| "scheduledEvents"
	// Coaching staff changes
	| "staff"
	| "retiredJerseys"
	| "team"
	| "teamFinances"
	| "draftLottery"
	| "undoTrade"
	// The Wrapped and Storylines snapshot finished building, or made progress
	| "wrappedReady"
	| "wrappedProgress"
	// A League achievement was unlocked
	| "leagueAchievements"

	// This should be used for things that do stuff like "select all players on watch list", not updating the watch property for individual players. crossTabEmit handles that automatically.
	| "watchList";

export type UpdateEvents = UpdateEvent[];

const idSchema = z.object({ id: z.string() });

const faceConfigStrictSchema = z.object({
	fatness: z.number(),
	teamColors: z.tuple([z.string(), z.string(), z.string()]),
	hairBg: idSchema,
	body: z.object({ id: z.string(), color: z.string(), size: z.number() }),
	jersey: idSchema,
	ear: z.object({ id: z.string(), size: z.number() }),
	head: z.object({ id: z.string(), shave: z.string() }),
	eyeLine: idSchema,
	smileLine: z.object({ id: z.string(), size: z.number() }),
	miscLine: idSchema,
	facialHair: idSchema,
	eye: z.object({ id: z.string(), angle: z.number() }),
	eyebrow: z.object({ id: z.string(), angle: z.number() }),
	hair: z.object({ id: z.string(), color: z.string(), flip: z.boolean() }),
	mouth: z.object({ id: z.string(), flip: z.boolean() }),
	nose: z.object({ id: z.string(), flip: z.boolean(), size: z.number() }),
	glasses: idSchema,
	accessories: idSchema,
});

// Compile error if FaceConfig and the schema ever differ, in either direction
true satisfies IsExact<FaceConfig, z.infer<typeof faceConfigStrictSchema>>;

// Unknown properties are kept rather than rejected or stripped
const faceConfigSchema = faceConfigStrictSchema.loose();

// Each value is either an imgURL or a facesjs face. Not z.union, because that only reports "Invalid input" for a bad face, rather than which property of the face is wrong.
const realPlayerPhotoSchema = z
	.unknown()
	.transform((value, ctx): string | FaceConfig => {
		const result = (
			typeof value === "string" ? z.string() : faceConfigSchema
		).safeParse(value);
		if (!result.success) {
			for (const issue of result.error.issues) {
				ctx.addIssue({ ...issue });
			}
			return z.NEVER;
		}
		return result.data;
	});

export const realPlayerPhotosSchema = z.record(
	z.string(),
	realPlayerPhotoSchema,
);
export type RealPlayerPhotos = z.infer<typeof realPlayerPhotosSchema>;

export const individualRealTeamInfoSchema = z.object({
	abbrev: z.string().exactOptional(),
	region: z.string().exactOptional(),
	name: z.string().exactOptional(),
	pop: z.number().exactOptional(),
	colors: z.tuple([z.string(), z.string(), z.string()]).exactOptional(),
	imgURL: z.string().exactOptional(),
	imgURLSmall: z.string().exactOptional(),
	jersey: z.string().exactOptional(),
});
export type IndividualRealTeamInfo = z.infer<
	typeof individualRealTeamInfoSchema
>;

export const realTeamInfoSchema = z.record(
	z.string(),
	individualRealTeamInfoSchema.extend({
		seasons: z.record(z.number(), individualRealTeamInfoSchema).exactOptional(),
	}),
);
export type RealTeamInfo = z.infer<typeof realTeamInfoSchema>;

export type RealDraftRatings = (typeof REAL_DRAFT_RATINGS)[number];

// Either one mode, or a weighted mixture of several
export type RealDraftRatingsSetting =
	| RealDraftRatings
	| Record<RealDraftRatings, number>;

export type GetLeagueOptionsReal = {
	type: "real";
	season: number;
	phase: Phase;
	randomDebuts: boolean;
	randomDebutsKeepCurrent: boolean;
	realDraftRatings: RealDraftRatingsSetting;
	realStats: "none" | "lastSeason" | "allActive" | "allActiveHOF" | "all";
	includePlayers: boolean;

	// For callers that need historical team records/players attached to teams
	includeSeasonInfo?: boolean;
	preservePlayerOvrContext?: boolean;
	pidOffset?: number;
};

export type GetLeagueOptions =
	| GetLeagueOptionsReal
	| {
			type: "legends";
			decade:
				| "1950s"
				| "1960s"
				| "1970s"
				| "1980s"
				| "1990s"
				| "2000s"
				| "2010s"
				| "2020s"
				| "all";
	  };

// Would probably be better to have this all at the root, and store one object per (season, t0, t1) but it's awkward to separate t0 and t1 and IndexedDB does not let you make a compound index that includes a multiEntry index, so maybe this is better?
export type HeadToHead = {
	season: number;

	// The keys are team IDs. First should be the lowest of the pair
	regularSeason: Record<
		number,
		Record<
			number,
			{
				won: number;
				lost: number;
				tied: number;
				otl: number;
				pts: number;
				oppPts: number;

				// Needed because we're only storing one record per (tid, tid) pair, and we swap the results when returning the other
				otw: number;
			}
		>
	>;

	playoffs: Record<
		number,
		Record<
			number,
			// This assumes you can only play one playoff series against a given team in a season
			{
				round: number;
				result: "won" | "lost" | undefined;
				won: number;
				lost: number;
				pts: number;
				oppPts: number;
			}
		>
	>;
};

export type SeasonLeaders = {
	season: number;
	age: number;
	regularSeason: Record<string, unknown>;
	playoffs: Record<string, unknown>;
	combined?: Record<string, unknown>;
	ratings: Record<string, unknown>;

	// Optional because we can't compute this for real players leagues without scanning the whole history (slow, tedious) and probably nobody cares
	ratingsFuzz?: Record<string, unknown>;
};

export type SavedTrade = {
	hash: string;
	tid: number;
};

export type SavedTradingBlock = {
	rid: 0;
	dpids: number[];
	pids: number[];
	tid: number;
	offers: {
		dpids: number[];
		pids: number[];
		tid: number;
	}[];
	lookingFor?: LookingForState;
};

export type TeamNum = 0 | 1;

export type ScoutingEntry = {
	season: number;
	type: "scout" | "workout";
	points: number;
	// |fuzz| before this action, so the report can say how much it narrowed
	fuzzBefore: number;
};

export type PreDraftRank = {
	s: number;
	r: number;
	v: number;
	n: number;
};

export type DraftBoardEntry = {
	// 1 = top of the board, undefined = unranked
	rank?: number;
	// 1 = top tier
	tier?: number;
	note?: string;
	// Scouting Director & Regions: kept where it is when the Director updates the board
	locked?: boolean;
};
export type * from "./types.staff.ts";
export type * from "./types.gm.ts";

// Pro league linked to a college league (docs/college-mode.md)
export type LinkedCollege = {
	lid: number;
	// Import the college league's latest departed class automatically when the season is over
	auto: boolean;
	imports: { collegeSeason: number; draftYear: number; num: number }[];
};
