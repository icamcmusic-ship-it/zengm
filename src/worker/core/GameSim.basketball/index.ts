import { schoolDistanceKm } from "../../../common/college/geography.ts";
import { g, helpers } from "../../util/index.ts";
import { nativeFeatureEnabled } from "../../../common/nativeFeatures.ts";
import { skillCutoffs } from "../../../common/skillCutoffs.ts";
import {
	type DefScheme,
	PROFILE_LEAGUE_MAKE,
	PROFILE_MIX,
	profileMakePenalty,
	SCHEME_EFFECTS,
	scaleTilt,
	schemeMatchupScale,
	type ShotProfile,
} from "../../../common/shotProfiles.ts";
import {
	SIM_FIX_LOW_POST,
	SIM_FIX_OFF_FOUL,
	SIM_FIX_FT_ORB,
	SIM_FIX_BLOCK,
	SIM_FIX_KNOCK,
	SIM_FIX_LEFTY,
	SIM_FIX_MID_RANGE,
	SIM_FIX_MID_SELF,
	SIM_FIX_BREAK_REST,
	SIM_FIX_PERF_FACTOR,
	SIM_FIX_STRENGTH_GAP,
	SIM_FIX_SHOT_CHOICE,
	SIM_FIX_THREE,
	SIM_FIX_TRANSITION,
	SIM_FIX_CONTEST,
	SIM_FIX_HELP,
	SIM_FIX_RUNS,
	SIM_FIX_ADJUST,
	SIM_FIX_FATIGUE,
	SIM_FIX_GARBAGE,
	SIM_FIX_FOULS,
	SIM_FIX_SCORE,
	SIM_FIX_AND_ONE,
	DEFENSE_AUDIT,
	SIM_FIX_CREATION_RANK,
} from "./simSettings.ts";
import {
	CLOSER_FACTOR,
	CLOSING_MARGIN,
	CLOSING_SECONDS,
	FOUL_TROUBLE_SIT_FACTOR,
	foulTroubleSitUntil,
	minutesDebtFactor,
	NON_CLOSER_FACTOR,
	pickClosers,
	planMinutes,
	UNPLANNED_FACTOR,
	UNPLANNED_FACTOR_PLAYOFFS,
	MINUTES_CAP,
	rankOf,
	type LineupFit,
} from "./rotationPlanner.ts";
import {
	POSITIONAL_SCALE,
	positionalShares,
	type PositionalShares,
} from "./positionalComposites.ts";
import { PHASE, STARTING_NUM_TIMEOUTS } from "../../../common/constants.ts";
import jumpBallWinnerStartsThisPeriodWithPossession from "./jumpBallWinnerStartsThisPeriodWithPossession.ts";
import getInjuryRate from "./getInjuryRate.ts";
import type {
	GameAttributesLeague,
	PlayerInjury,
	TeamNum,
} from "../../../common/types.ts";
import GameSimBase from "../GameSim/GameSimBase.ts";
import { ovr as teamOvrBasketball } from "../team/ovr.basketball.ts";
import { maxBy } from "../../../common/utils.ts";
import {
	type BlockType,
	type FgaType,
	type FgMakeType,
	type FgMissType,
} from "./PlayByPlayLogger.ts";
import getWinner from "../../../common/getWinner.ts";
import { formatClock } from "../../../common/formatClock.ts";
import type {
	ClutchMeta,
	ClutchPlayerRef,
} from "../../../common/pbpFlavor/clutch.ts";
import PlayByPlayLogger from "./PlayByPlayLogger.ts";
import {
	NEUTRAL_COACH_SIM,
	type CoachSim,
} from "../../../common/coachSystems.ts";
import { choice, truncGauss, uniform } from "../../../common/random.ts";
import {
	CREATION,
	CREATION_POWER,
	lineupSpacing,
	SPACING,
	spacingAround,
	synergySpacingFactor,
	type LineupSpacing,
} from "./spacingCreation.ts";
import {
	assignMatchups,
	ATTENTION,
	defenderFit,
	eliteFinisher,
	driveMismatch,
	MATCHUP,
	mismatchScale,
	postMismatch,
} from "./matchupDefense.ts";
import { SUB_SIM_CAL } from "./subRatingsSim.ts";
import {
	BADGE_CAL,
	BADGE_DIAG,
	BADGE_SIM,
	BI,
	badgeDiag,
	badgeHolderDiag,
	calKey,
	clutchRaw,
	maxScale,
	meanScale,
	SIT_CUT,
	SIT_HEAVY,
	SIT_LATE_CLOCK,
	SIT_MISMATCH,
	SIT_TRANSITION,
	shotMakeEffect,
	tierScale,
} from "./tieredBadgesSim.ts";
import {
	ENDGAME,
	endgameRole,
	endgameRoleScore,
	endgameValues,
	foulToGiveProb,
	foulToGiveTime,
	foulTargetWeights,
	lateIsoWindow,
	runTimeoutSource,
	runTimeoutThreshold,
	saveLastTimeout,
	upThreeFoulProb,
} from "./endgame.ts";
import {
	crowdLevel,
	homeCourtModifier,
	LOAD,
	loadFatigue,
	refLean,
	tiredInjuryWeight,
	travelDistance,
	travelEndurance,
	travelRestFactor,
	tripKm,
} from "./scheduleLoad.ts";
import {
	COMPETE_MARGIN,
	lateGameSituationWeight,
	traitZ,
	teamChemistryBonus,
	teamSwitchDefenseBonus,
	lineupSizeMismatch,
	teamLateGameDecisionQuality,
	clutchSituationWeight,
	type TraitEffects,
	type TraitSituation,
} from "../../../common/playerTraits/index.ts";
import {
	drawBackcourtTime,
	drawHalfCourtSearch,
	drawOrbQuickShot,
	drawRestartSearch,
	drawTransitionTime,
	gaussian,
	HALF_COURT_SEARCH_MODE,
	ORB_RESET_SEARCH_MEAN,
	ORB_RESET_SEARCH_SD,
	paceScales,
	PROB_ORB_QUICK_SHOT,
	PROB_TRANSITION,
	PROB_VIOLATION_IN_CRISIS,
	SHOT_CLOCK_FULL,
	SHOT_CLOCK_RESET_ORB,
	getShotClockOrbReset,
	shotClockMakeFactor,
	teamPaceFactor,
	deriveTraits,
	NEUTRAL_TRAITS,
	type Traits,
	TOV_SCALE,
} from "./possessionModel.ts";
import { TURNOVERS } from "./realisticTurnovers.ts";
import { CLUTCH, STAR, starGapMult } from "./starClutch.ts";
import { PLAY_TYPES } from "./realisticPlayTypes.ts";
import {
	type EmphasisSim,
	NEUTRAL_EMPHASIS_SIM,
} from "../../../common/offEmphasis.ts";
import { AdvTracker } from "./advTracking.ts";
import { ALL_STAR_SIM } from "./allStarSim.ts";
import {
	expectedFg,
	pickShotZone,
	shotZoneProfile,
	type ShotZoneProfile,
} from "./shotZones.ts";
import {
	doubleTeamProb,
	kneeAndFloor,
	sagOf,
	scoringAbility,
	starFoulMult,
	starMakeDelta,
	rotationMeanAbility,
	shareEffect,
	SHOT_SHARE,
	shotPlanMult,
} from "./shotShare.ts";
import {
	BREAKOUT,
	formDraw,
	hotCloser,
	injuryOpening,
	isCareerNight,
	matchupOpening,
	onHeater,
	oppDefense,
	roleFactor,
	startersOut,
	usageForm,
	benchCool,
	usageRanks,
} from "./breakout.ts";
import {
	CONTEST_HEAVY,
	contestLevel,
	flowCount,
	flowSum,
	contestTables,
	contestTypeIndex,
	FLOW_DIAG,
} from "./gameFlow.ts";
import {
	ADV as ADV_LAYOUT,
	SHOT_ZONE_INDEX,
} from "../../../common/advStats.ts";
import {
	HALFTIME,
	type CoachGameSettings,
} from "../../../common/coachDecisions.ts";

// Shot Share Model: the shot diet fields (read once: used in the sim's hot path)
const SD = {
	normal: ADV_LAYOUT.sdNormal,
	created: ADV_LAYOUT.sdCreated,
	putback: ADV_LAYOUT.sdPutback,
	late: ADV_LAYOUT.sdLate,
	hot: ADV_LAYOUT.sdHot,
	kick: ADV_LAYOUT.sdKick,
	hunt: ADV_LAYOUT.sdHunt,
	draws: ADV_LAYOUT.sdDraws,
	coach: ADV_LAYOUT.smCoach,
	fatigue: ADV_LAYOUT.smFatigue,
	discipline: ADV_LAYOUT.smDiscipline,
	attention: ADV_LAYOUT.smAttention,
	plan: ADV_LAYOUT.smPlan,
	role: ADV_LAYOUT.smRole,
};

// Shot Share Model: a player's constants for the game (worked out in the constructor) and his hot hand
type ShotShareState = {
	ability: number;
	// game plan, season drift, ego (all three multiply his weight)
	fixed: number;
	plan: number;
	compete: number;
	roleForce: number;
	roleForceMake: number;
	sag: number;
	hotBoost: number;
	hotAfter: number;
	threat: number;
	streak: number;
	hot: number;
	// Breakout nights (breakout.ts): his role factor (0 the top scorer, 1 a role player), how many shooter draws his hot hand lasts, his
	// straight misses while hot, and the make probability his career night adds
	rf: number;
	hotPossN: number;
	cold: number;
	nightMake: number;
};

// Player traits: the chance that a team misses the right end-of-game call (foul when behind, hold for the last shot, 2-for-1) at full
// weight, before late-game IQ moves it (see applyLateGameDecision)
const LATE_GAME_BASE_ERROR = 0.06;

// The most likely a shot attempt is a three (shot-type roll), whatever the settings
export const MAX_THREE_PROB = 0.85;

// Game Sim Fixes: the three-point draw (the product of its factors) keeps only threeExcess of the part above threeKnee, times
// threeScale (see SIM_FIX_SHOT_CHOICE)
const threeDrawKnee = (
	simFixes: boolean,
	x: number,
	c: PlayerGameSim["compositeRating"],
	selfCreated: boolean,
	spotUp = false,
) => {
	if (!simFixes) {
		return x;
	}
	const fix = SIM_FIX_SHOT_CHOICE;
	const edge = helpers.bound(
		fix.threeVsMid *
			(c.shootingThreePointer - (c.shootingMidRangeMake ?? c.shootingMidRange)),
		-fix.threeVsMidMax,
		fix.threeVsMidMax,
	);
	const y = x * (1 + edge);
	// (offense audit S1: a catch-and-shoot draw keeps more above the knee, so movement shooters reach a 3PA rate of .65-.80; the knee was
	// for volume, which the Shot Share Model now caps)
	// (sim audit 3 #7: more again for the five's lowest-usage player, so the true specialists reach .75+)
	const excess = selfCreated
		? fix.threeExcess
		: spotUp
			? fix.threeExcessSpot
			: fix.threeExcessCS;
	return (
		fix.threeScale *
		(y > fix.threeKnee ? fix.threeKnee + excess * (y - fix.threeKnee) : y)
	);
};

// A probability in [0, 1] (NaN -> 0, which is what comparing NaN with Math.random() did)
const clampProb = (x: number) => (x > 0 ? (x < 1 ? x : 1) : 0);
// const NUM_TIMEOUTS_MAX_FINAL_PERIOD = 4;
// const NUM_TIMEOUTS_MAX_FINAL_PERIOD_LAST_3_MIN = 2;
const NUM_TIMEOUTS_OVERTIME = 2;

const TIMEOUTS_STOP_CLOCK = 2; // [minutes]

const TIP_IN_ONLY_LIMIT = 0.2; // [seconds] - only tip-ins from an inbound with less than this much time

// Technical and flagrant fouls (the technicalFouls setting). Rates are per chance: a tech can follow any dead ball, a flagrant can happen
// on any half-court possession. Tuned so a game has about 0.8 technicals (0.4 before sim audit 3), 0.08 flagrant 1s and 0.005 flagrant 2s (see technicalFouls.test.ts,
// which also changes them to test rare cases)
export const TECHNICAL_FOUL_RATES = {
	// (sim audit 3 #10: 0.0029 -> 0.0058, technicals were 0.4-0.5 a game vs the NBA's ~0.8-1.0)
	techPerDeadBall: 0.0058,
	// Of technicals, the share called on the bench (the coach) rather than a player on the floor
	techBench: 0.2,
	flagrantPerPossession: 0.0005,
	// Of flagrant fouls, the share that are flagrant 2 (an ejection)
	flagrant2: 0.06,
};

type ShotType =
	| "atRim"
	| "ft"
	| "lowPost"
	| "midRange"
	| "threePointer"
	| "tipIn"
	| "putBack";
type Stat =
	| "ast"
	| "ba"
	| "benchTime"
	| "blk"
	| "courtTime"
	| "drb"
	| "energy"
	| "fg"
	| "fgAtRim"
	| "fgLowPost"
	| "fgMidRange"
	| "fga"
	| "fgaAtRim"
	| "fgaLowPost"
	| "fgaMidRange"
	| "ft"
	| "fta"
	| "gp"
	| "gs"
	| "min"
	| "orb"
	| "pf"
	| "pts"
	| "stl"
	| "tov"
	| "tp"
	| "tpa"
	| "tf"
	| "ff"
	| "sAtt"
	| "sPts";
type CompositeRating =
	| "blocking"
	| "fouling"
	| "passing"
	| "rebounding"
	| "offRebounding"
	| "defRebounding"
	| "stealing"
	| "turnovers"
	| "usage"
	| "jumpBall"
	| "creation";
// Expanded ratings calibration (see docs/native-features.md, Expanded ratings): keeps league blocks and field goal percentages the same as with the
// setting off
const EXPANDED_BLK_FACTOR = 1.17;
const EXPANDED_BLK_JUMPER_FACTOR = 0.9;
const EXPANDED_FINISH_OVER = 1.5;
const EXPANDED_LENGTH_REF = 0.5;
const EXPANDED_INTERIOR_OFFSET = 0.006;
const EXPANDED_PERIMETER_OFFSET = 0.008;
const EXPANDED_STL_FACTOR = 1.034;

// Perimeter Defense: how much the perimeter defense composite tilts who is credited with a steal, and how much of the stealing
// composite's power (4) it takes back. The two composites are close (speed, defense), so without the damping the pick went as about
// the fifth power and piled steals on the best few defenders (4-5 players at 2.0+ a season, leader ~2.5)
const PERIMETER_STEAL_POWER = 1;
const PERIMETER_STEAL_DAMPING = 1.5;
// ... and the top of the tail: a weight above this many times the five players' mean keeps only part of the excess, so an extreme
// speed/defense guard (spd 99) doesn't get 3.3 steals a game (the real-life maximum is 2.5-3, leaders are usually 2-2.5). Only who
// gets the steal changes, not how many (sweep19: leaders 2.2-3.3 -> 2.2-2.3 over seeds 1, 2, 6, 18)
const STEAL_WEIGHT_SOFT_CAP = 1.6;
const STEAL_WEIGHT_EXCESS = 0.4;
// Second step (offensive/defensive rebounding, catch-and-shoot/off-the-dribble shooting, ball security): keeps league offensive
// rebounds, turnovers and jump shooting the same as with the setting off
const EXPANDED_ORB_FACTOR = 1.004;
// Rebound chance with the second step: P(DRB) = k (base + defRebounding_def) / (base + offRebounding_off) (stock: 0.75, base 2). The
// stock "2 +" damped the five-man composites so much that a +10 oreb/dreb moved his team's rebound rate about 0.2 points (ratings
// audit R2: rebounding ratings were worth about nothing); base 1 doubles the lever, k keeps the league's offensive rebound rate
export const EXPANDED_REB = { base: 1, k: 0.748 };
// Intercept of the at-rim make (drives and putbacks: intercept + 0.41 x composite; stock 0.54). With expanded ratings the at-rim
// composite reads finishing (dnk 0.8) more and height (1.1) less than the stock one (EXPANDED_COMPOSITE_WEIGHTS.shootingAtRim). The
// first ratings audit's rec 4 described that change but it was only made in ratings audit 2 (R1, until then hgt 1.65, dnk 0.3);
// this intercept keeps the league's rim FG% (0.531 -> 0.526 then, with ratings audit 2's other sim changes)
export const EXPANDED_RIM_MAKE = { intercept: 0.526 };
// Share of the turnover denominator that is ball security (the rest is dribbling and passing, as with the setting off)
const EXPANDED_BSC_SHARE = 0.6;
const EXPANDED_TOV_FACTOR = 1.048;
// How much of the catch-and-shoot / off-the-dribble gap a jumper's make probability gets. Ratings audit 2 R2: centered on his own shot
// mix, so a lean only pays when it matches how he gets his jumpers: off a pass + STYLE x gap x (1 - a), self-created - STYLE x gap x a,
// a his share of jumpers off a pass (this game, starting from the league's share with JUMPER_PRIOR jumpers' weight). His expected make
// over his own mix is then unchanged by the lean (it was + STYLE / 2 x gap x (2a - 1) for everyone: about +0.6 points a game per 10
// points of catch-and-shoot lean whatever his role)
const EXPANDED_JUMPER_STYLE = 0.32;
const EXPANDED_JUMPER_OFFSET = 0.003;
const JUMPER_ASSISTED_LEAGUE = 0.75;
const JUMPER_PRIOR = 6;
// Player traits x 2K Badges: the most their turnover multipliers move a possession's turnover chance together
const TOV_STACK_CAP = 0.15;

type PlayerGameSim = {
	id: number;
	// (perf2) his value for substitutions, set by updatePlayersOnCourt each time it runs
	subOvr?: number;
	ovr?: number;
	name: string;
	age: number;
	pos: string;
	valueNoPot: number;
	stat: any;
	compositeRating: any;
	skills: string[];
	// 2K Badges: his tier per badge (common/tieredBadges TIERED_BADGE_INDEX), when the setting is on and he has any
	bt?: number[];
	injured: boolean;
	newInjury: boolean;
	// Game Sim Fixes: shot zone tendencies [three, mid, rim, post] (player/zoneTendencies.ts), when not all 1
	zt?: number[];
	// Game Sim Fixes: a knock (minor in-game injury), with the game minute when he is evaluated
	knock?: { evalAt: number };
	injury: PlayerInjury & {
		playingThrough: boolean;
	};
	ptModifier: number;
	// Raw ratings, for the wording of the play-by-play only (see loadTeams)
	pbpRatings?: Record<string, number>;
	// Player traits (the playerTraits setting): his effects on the game, set once per game in loadTeams, undefined with the setting off.
	// gameZ is his game-to-game form this game, one standard normal draw per player per game (only when traitEffects exist)
	traitEffects?: TraitEffects;
	gameZ?: number;
	// His height rating, for defensive versatility (size mismatches). Only set with traitEffects
	traitHgt?: number;
	// Shot Share Model (loadTeams): his game plan (-1 Fewer shots, 1 More shots) and season drift correction, and (the constructor) his
	// constants for the game and hot hand
	shotPlan?: number;
	shotDrift?: number;
	ss?: ShotShareState;
	// Shot Zones (the constructor): his sub-zone tendencies for the game
	sz?: ShotZoneProfile;
	// Shot Profiles & Defensive Schemes (loadTeams): his shot profile. Undefined when off
	shotProfile?: ShotProfile;
	// Game Sim Fixes (loadTeams): whether he shoots left-handed (common/shootingHand.ts). Undefined when off
	lefty?: boolean;
	// Expanded Ratings / Sub-Ratings in Sim: his jumpers this game and how many came off a pass (jumpShotStyleDelta)
	jumpers?: number;
	jumpersOffPass?: number;
	// Matchup Defense (loadTeams): height, speed and lateral quickness (Sub-Ratings in Sim) ratings
	simHgt?: number;
	simSpd?: number;
	simLat?: number;
	// Game Sim Fixes: rim protection value (sim audit 3 #8, set by loadTeams)
	simRimProt?: number;
};
type TeamGameSim = {
	id: number;
	pace: number; // mean number of possessions the team likes to have in a game
	// Coaching systems (the coachSystems setting, common/coachSystems.ts), set by staff/systems.ts applyCoachSystems. Undefined: no effect
	coachSim?: CoachSim;
	// Coach Decisions (the coachDecisions setting), set by staff/coachDecisions.ts applyCoachDecisions. Undefined: no effect
	coachDecisions?: CoachGameSettings;
	// Offensive Emphasis (featureOffEmphasis, common/offEmphasis.ts), set by worker/core/offEmphasis applyOffEmphasis. Undefined: no effect
	offEmphasis?: EmphasisSim;
	// Shot Profiles & Defensive Schemes (loadTeams): the team's defensive scheme. Undefined when off
	defScheme?: DefScheme;
	stat: any;
	compositeRating: any;
	player: PlayerGameSim[];
	synergy: {
		def: number;
		off: number;
		reb: number;
	};
};

type PossessionOutcome =
	| "tov"
	| "stl"
	| "endOfPeriod"
	| "nonShootingFoul"
	| "drb"
	| "orb"
	| "fg"
	| "ft"
	| "timeout"
	| "outOfBoundsDefense"
	| "outOfBoundsOffense";

type ClockFactor = ReturnType<GameSim["getClockFactor"]>;

// Coaching audit R1: the substitution value of a fouled-out player who has to play (too few others), below any player who can
const FOULED_OUT_OVR = -1e9;

const teamNums: [TeamNum, TeamNum] = [0, 1];

// Coach Decisions: late-game free throws (see pickFormClosers)
const CD_FT_LEAD = 6;
const CD_FT_SECONDS = 120;
const CD_FT_REF = 0.55;

// perf4: what a value cached for a lineup was worked out from: the players on the court in court order, and what of theirs
// the lineup caches read (their trait effects and height, set once per game in loadTeams; compared too, so a test or a God
// Mode change that swaps them can't be served a stale value)
type LineupKey = {
	players: PlayerGameSim[];
	effects: (TraitEffects | undefined)[];
	hgts: (number | undefined)[];
};
const newLineupKey = (): LineupKey => ({ players: [], effects: [], hgts: [] });
type TraitBonusCache = {
	own: LineupKey;
	opp: LineupKey;
	valid: boolean;
	chemistry: number;
	switchDefense: number;
};
type ConstantTraitKey =
	| "foulProneness"
	| "gambleStealMultiplier"
	| "techProneness"
	| "flagrantProneness";
type TraitMeanCache = {
	own: LineupKey;
	values: Partial<Record<ConstantTraitKey, number>>;
};
type PossessionTraitsCache = {
	own: LineupKey;
	traits: Traits | undefined;
};

// perf4: is this lineup the one in key? If not, key becomes it. Order matters: the values cached with it are sums over the
// lineup in court order
const sameLineupElseCopy = (key: LineupKey, lineup: PlayerGameSim[]) => {
	const { players, effects, hgts } = key;
	let same = players.length === lineup.length;
	for (let i = 0; same && i < lineup.length; i++) {
		const p = lineup[i]!;
		same =
			players[i] === p &&
			effects[i] === p.traitEffects &&
			hgts[i] === p.traitHgt;
	}
	if (!same) {
		players.length = lineup.length;
		effects.length = lineup.length;
		hgts.length = lineup.length;
		for (let i = 0; i < lineup.length; i++) {
			const p = lineup[i]!;
			players[i] = p;
			effects[i] = p.traitEffects;
			hgts[i] = p.traitHgt;
		}
	}
	return same;
};
// (perf2: an empty list to loop over without allocating one)
const NO_PLAYERS: readonly PlayerGameSim[] = [];

// Return the indexes of the elements in ovrs, sorted from smallest to largest.
// So [50, 70, 10, 20, 60] => [2, 3, 0, 4, 1]
// The set is to handle ties.
// The descending sort and reverse is so ties are handled with the later entry in ovrs getting the lower index, like:
// [0, 0, 0, 0, 0] => [4, 3, 2, 1, 0]
// perf2: the same steps in reused buffers (sort is the same algorithm toSorted uses, on the same values in the same order).
// The returned list is only good until the next call
const sortedDescBuffer: number[] = [];
const sortedIndexesBuffer: number[] = [];
const usedIndexesBuffer = new Set<number>();
const byDesc = (a: number, b: number) => b - a;
const getSortedIndexes = (ovrs: number[]) => {
	const ovrsSortedDesc = sortedDescBuffer;
	ovrsSortedDesc.length = ovrs.length;
	for (let i = 0; i < ovrs.length; i++) {
		ovrsSortedDesc[i] = ovrs[i]!;
	}
	ovrsSortedDesc.sort(byDesc);
	const usedIndexes = usedIndexesBuffer;
	usedIndexes.clear();
	const n = ovrsSortedDesc.length;
	const sortedIndexes = sortedIndexesBuffer;
	sortedIndexes.length = n;
	for (let k = 0; k < n; k++) {
		let index = ovrs.indexOf(ovrsSortedDesc[k]!);
		while (usedIndexes.has(index)) {
			index += 1;
		}
		usedIndexes.add(index);
		// (reversed: the old .map(...).reverse())
		sortedIndexes[n - 1 - k] = index;
	}

	return sortedIndexes;
};

const NEUTRAL_CS: CoachSim = {
	...NEUTRAL_COACH_SIM,
	off: "motion",
	def: "switch",
};

// Use if denominator of prob might be 0
const boundProb = (prob: number) => helpers.bound(prob, 0.001, 0.999);

const ref = (p: { id: number; name: string }): ClutchPlayerRef => ({
	pid: p.id,
	name: p.name,
});

// perf4: the game settings read during possessions, read once per game. A game is simulated in one synchronous run, so they
// can't change under it, and g.get (with its history lookup) was a measurable share of a possession
const readSimSettings = () => ({
	foulRateFactor: g.get("foulRateFactor"),
	turnoverFactor: g.get("turnoverFactor"),
	stealFactor: g.get("stealFactor"),
	threePointTendencyFactor: g.get("threePointTendencyFactor"),
	threePointers: g.get("threePointers"),
	threePointAccuracyFactor: g.get("threePointAccuracyFactor"),
	twoPointAccuracyFactor: g.get("twoPointAccuracyFactor"),
	blockFactor: g.get("blockFactor"),
	assistFactor: g.get("assistFactor"),
	ftAccuracyFactor: g.get("ftAccuracyFactor"),
	foulsNeededToFoulOut: g.get("foulsNeededToFoulOut"),
	orbFactor: g.get("orbFactor"),
	foulsUntilBonus: g.get("foulsUntilBonus"),
	quarterLength: g.get("quarterLength"),
	pace: g.get("pace"),
});

class GameSim extends GameSimBase {
	team: [TeamGameSim, TeamGameSim];

	playersOnCourt: [PlayerGameSim[], PlayerGameSim[]];

	// (perf4: see readSimSettings)
	ga = readSimSettings();

	t: number;

	numPeriods: number;

	foulsThisQuarter: [number, number];

	foulsLastTwoMinutes: [number, number];

	paceFactor: number;

	synergyFactor: number;

	lastScoringPlay: {
		team: TeamNum;
		player: PlayerGameSim;
		type: ShotType;
		time: number;
		// Additive metadata for the clutch-play flavor text (no random draws): the assister and the defender the shot was made over, if known
		ast?: PlayerGameSim;
		def?: PlayerGameSim;
	}[];

	clutchPlays: {
		text: string;
		showNotification: boolean;
		pids: [number];
		tids: [number];
		// What happened, for the flavor wording (src/common/pbpFlavor/clutch.ts). Present without play-by-play logging
		meta?: ClutchMeta;
	}[];

	// Latest candidate for a game-saving defensive play (see noteDefensiveStop)
	defensiveStop:
		| {
				t: TeamNum;
				period: number;
				oppPts: number;
				meta: Extract<ClutchMeta, { kind: "defense" }>;
		  }
		| undefined;

	o: TeamNum;

	d: TeamNum;

	playByPlay: PlayByPlayLogger;

	elam: boolean;

	elamActive: boolean;

	elamDone: boolean;

	elamTarget: number;

	fatigueFactor: number;

	numPlayersOnCourt: number;

	gender: GameAttributesLeague["gender"];

	timeouts: [number, number] = [STARTING_NUM_TIMEOUTS!, STARTING_NUM_TIMEOUTS!];

	isClockRunning = true;

	// Individual possession state
	prevPossessionOutcome: PossessionOutcome | undefined;
	possessionLength = 0;
	lastOrbPlayer: PlayerGameSim | undefined;

	ratingArrayCache: number[];

	// Technical and flagrant fouls, ejections (the technicalFouls setting). When it is off, nothing here is ever used, so the sim's random
	// numbers are exactly what they were before this existed
	techFouls: boolean;
	ejected = new Set<PlayerGameSim>();
	// Injured or ejected players who had to stay on the court because no substitute was eligible (updatePlayersOnCourt)
	stuckOnCourt = new Set<PlayerGameSim>();
	techs = new Map<PlayerGameSim | number, number>();
	// Ejections of players and coaches, counted for the results (rivalry stories), which no longer read them from the play-by-play
	numEjections = 0;
	flagrants = new Map<PlayerGameSim, number>();
	// Flagrant foul points by pid (1 for a flagrant 1, 2 for a flagrant 2), for league discipline (player/techDiscipline.ts)
	flagrantPts = new Map<number, number>();
	flagrant2s = new Map<number, number>();
	// The realistic possession model (the realisticPossessions setting, see possessionModel.ts): a real shot clock, transition and
	// half-court possessions, late-clock shots and violations, end-of-period clock management. When it is off, nothing here is used and no
	// extra random numbers are drawn, so games play out exactly as before
	realPoss: boolean;
	shotClock = SHOT_CLOCK_FULL;
	// Shot clock length (the customShotClock setting; 24 unless it is on) and what it resets to after an offensive rebound
	shotClockFull = SHOT_CLOCK_FULL;
	shotClockOrb = SHOT_CLOCK_RESET_ORB;
	// One-and-one bonus (the oneAndOne setting): team fouls in a period from which a non-shooting foul gives a one-and-one, undefined = off
	oneAndOneFouls: number | undefined;
	shotClockViolations: [number, number] = [0, 0];
	teamPaceFactor: [number, number] = [1, 1];
	// Player traits (the playerTraits setting, see docs/player-traits.md). When no player has trait effects, nothing here is used and no
	// extra random numbers are drawn, so games play out exactly as before. None of it reads or depends on the play-by-play
	traitsOn: boolean;
	// What the traits of the players on the court mean for the realistic possession model (see possessionModel.ts Traits), refreshed every
	// possession
	traits: [Traits, Traits] = [{ ...NEUTRAL_TRAITS }, { ...NEUTRAL_TRAITS }];
	// Expanded ratings (the expandedRatings setting, see docs/native-features.md, Expanded ratings): wingspan and perimeter/interior defense. loadTeams then
	// gives every player a "length" composite (and the defense, rebounding and finishing composites read the new ratings). Off: nothing
	// below is used, games play out exactly as before
	expandedRatings: boolean;

	// Perimeter Defense (League extras, see docs/native-features.md): who gets credited with a steal leans to quick on-ball defenders
	perimeterDefense: boolean;
	// Game Sim Fixes (League extras, see simSettings.ts): make probabilities of mid-range and post shots, the trailing team's boost,
	// synergy skill cutoffs with expanded ratings. Off: nothing below is used
	simFixes: boolean;
	// Game Sim Fixes: the lefties' at-rim/post edge (SIM_FIX_LEFTY), set in the constructor. makeOffset and the drive multipliers take
	// the average edge over everyone in the game back out, so the league totals stay the same. Undefined when off
	lefty?: {
		makeOffset: number;
		sameHandExpected: number;
		driveLefty: number;
		driveRighty: number;
	};
	// Position-aware team composites (League extras, see positionalComposites.ts): each player counts by his role for the team
	// composites. Off: plain 5-man averages, as before
	positionalComposites: boolean;
	// Realistic Rotations (League extras, see rotationPlanner.ts): minutes targets planned at tip-off, foul trouble rules, closers,
	// garbage time by value. Off: the stock substitution values, as before. Either way the same random numbers are drawn
	realisticRotations: boolean;
	// Minutes per regulation game planned for each player, his rank by value on his team, and until when (elapsed regulation seconds)
	// he sits in foul trouble
	minutesTargets = new Map<PlayerGameSim, number>();
	valueRanks = new Map<PlayerGameSim, number>();
	foulTroubleSitUntil = new Map<PlayerGameSim, number>();
	// (game settings read once at tip-off)
	rotationQuarterSeconds = 720;
	rotationFoulsToFoulOut = 6;
	// Each team's shares for its last lineup (recomputed only when the lineup changes)
	positionalSharesCache: [
		PositionalShares | undefined,
		PositionalShares | undefined,
	] = [undefined, undefined];
	positionalSharesLineup: [PlayerGameSim[], PlayerGameSim[]] = [[], []];
	// Expanded ratings, second step (offRebounding/defRebounding/ballSecurity/catchShoot/offDribble composites from loadTeams)
	expandedRatings2: boolean;
	// Sub-Ratings in Sim (League extras, see subRatingsSim.ts): loadTeams folded the sub-ratings into the composites and added the jumper
	// style gaps by shot type. Off: nothing here is used
	subRatingsSim: boolean;
	// 2K Badges (League extras, see tieredBadgesSim.ts): the badge effects. Off: nothing here is used
	badgeSim: boolean;
	// Player traits: a playoff game, where the big-game trait applies (the whole game)
	bigGame = false;
	// Player traits: picking the player who gets a technical or flagrant foul (temper weighs in, see traitPickWeight)
	pickingTechFoul = false;
	possTimeScale = 1;
	gameClockFactor = 1;
	// Coaching systems (the coachSystems setting, see common/coachSystems.ts): each team's multipliers. When neither team has them, nothing
	// below is used and no random numbers are drawn differently, so games play out exactly as before
	coachSys = false;
	cs: [CoachSim, CoachSim] = [NEUTRAL_CS, NEUTRAL_CS];
	// Coach Decisions (staff/coachDecisions.ts): each team's coach's in-game settings (foul trouble, hot hand, closers, halftime, the
	// stopper). Undefined with the setting off: nothing changes
	cd: [CoachGameSettings | undefined, CoachGameSettings | undefined] = [
		undefined,
		undefined,
	];
	// The current segment of the possession followed a shot or free throw attempt (for the shot clock reset when it goes out off the defense)
	afterShotAttempt = false;
	// Spacing & Shot Creation (League extras, see spacingCreation.ts): the spacing of each team's five (refreshed with the synergy, at
	// each substitution) and the creator of the current shot. Off: nothing here is used and no extra random numbers are drawn
	spacingCreation: boolean;
	lineupSpacing: [LineupSpacing, LineupSpacing] = [
		{ sum: 0, nonShooters: 0 },
		{ sum: 0, nonShooters: 0 },
	];
	creator: PlayerGameSim | undefined;
	// Matchup Defense, defensive attention: each on-court player's share of the last capped draw, and the shooter of the possession with
	// his share (for the help-defense make penalty)
	attentionShares: number[] = [];
	attentionShooter: PlayerGameSim | undefined;
	attentionShooterShare = 0;
	// Star & Clutch Calibration: the shooter's attention multiplier from his ovr over the defense's (starGapMult)
	attentionGapMult = 1;
	// Matchup Defense, help on elite finishers: what the help takes from a team's best finishers goes to all its two-point shots
	helpGive: [number, number] = [0, 0];
	// Game Sim Fixes: each team's predicted margin minus its opponent's (SIM_FIX_STRENGTH_GAP)
	strengthGap: [number, number] = [0, 0];
	// Matchup Defense (League extras, see matchupDefense.ts): for each team on defense, the index of the defender guarding each offensive
	// player (by his index on the court), assigned at each substitution, and the team's average defensive versatility. Off: nothing here is
	// used and no extra random numbers are drawn
	matchupDefense: boolean;
	guards: [number[], number[]] = [[], []];
	teamVersatility: [number, number] = [0, 0];
	// The matchup of the last shot (for the calibration script)
	lastMatchup = { delta: 0, post: 0, drive: 0, fitRel: 0 };
	// The shooter's defender on the last shot (Matchup Defense), for who is charged with a shooting foul (SIM_FIX_FOULS)
	lastShotDefender: PlayerGameSim | undefined;

	// The shot-diet bucket of the last recorded shot (undone when the miss drew a foul)
	ssLastShot: number | undefined;

	// Defense audit: who part of a steal or block credit goes to (ratingArray), and the rim protector of the last rim shot
	creditFocus: PlayerGameSim | undefined;
	creditFocusShare = 0;
	lastRimProtector: PlayerGameSim | undefined;
	// Advanced Tracking (sim audit 3, second pass): how much the rim protector took off the last rim shot's make probability, so his
	// tracked expected FG% is the shot's own (shooter, play, defense) without him rather than the zone's league average
	lastRimProtMake = 0;
	// End-of-Game Intelligence (League extras, see endgame.ts): run-stopping timeouts (each team's extra timeouts and the opponent's
	// unanswered points), offense/defense substitutions in the last minute, who gets fouled on purpose, fouling when up 3, last shots and
	// 2-for-1s in the stock possession model. Off: nothing here is used and no extra random numbers are drawn
	smartEndgame: boolean;
	// End-of-Game Intelligence: this possession is a late-game isolation (a go-ahead or tying possession at the end, see lateIsoPossession)
	lateIso = false;

	// Star & Clutch Calibration (starClutchCal, with Matchup Defense on): see starClutch.ts
	starClutchCal = false;

	// (the attention load of the shooting five: what each of its shots gets back, and for which team)
	starGive = 0;

	starGiveTeam: TeamNum = 0;
	// Realistic Turnovers (League extras, see realisticTurnovers.ts): fewer turnovers, the same steals
	realisticTurnovers: boolean;
	// Realistic Play Types (League extras, see realisticPlayTypes.ts): the play-type mix moves toward the NBA's. Only with the realistic
	// possession model and Spacing & Shot Creation; off: nothing here is used and no extra random numbers are drawn. quickPutback: the
	// shot of this possession segment is the offensive rebounder's putback
	playTypes = false;
	// Offensive Emphasis (only with Realistic Play Types): each team's play-type dials. Off: neutral, never read
	offEmph = false;
	// Shot Profiles & Defensive Schemes (featureShotProfiles, common/shotProfiles.ts)
	shotProfiles = false;
	oe: [EmphasisSim, EmphasisSim] = [NEUTRAL_EMPHASIS_SIM, NEUTRAL_EMPHASIS_SIM];
	quickPutback = false;
	earlyTimeouts: [number, number] = [0, 0];
	// Unanswered points by each team
	scoringRun: [number, number] = [0, 0];
	// The team that has the ball next (for the substitutions at a dead ball)
	nextOffense: TeamNum | undefined;
	// Does each team's coach foul when up 3 (decided the first time it comes up)
	up3Coach: [boolean | undefined, boolean | undefined] = [undefined, undefined];
	runTimeoutNow = false;
	// (for the tests and the calibration script)
	endgameCounts = { runTimeouts: 0, up3Fouls: 0, odSubs: 0, foulsToGive: 0 };
	// Game Sim Fixes: game minutes played so far, and the knocked players waiting for their evaluation
	elapsedMin = 0;
	knocked: PlayerGameSim[] = [];
	// The period in which each team (on defense) last decided on a foul to give
	ftgPeriod: [number, number] = [0, 0];
	// ...and when this possession's foul to give happens (seconds left)
	ftgAt: number | undefined;
	// Load, Fatigue & Venue (League extras, see scheduleLoad.ts): nonlinear fatigue, injury risk with tiredness, the home court split
	// into base, crowd and referees, travel, and the referee crew. foulMult is each team's foul rate on defense (the referees' lean and
	// crew). Off: nothing here is used and no extra random numbers are drawn
	scheduleLoad: boolean;
	foulMult: [number, number] = [1, 1];
	// The away team's trip in km (undefined without the regions' coordinates)
	travelKm: number | undefined;
	// Each team's trip to this game, softened by rest (km; undefined: none known)
	travelLoadKm: [number | undefined, number | undefined] = [
		undefined,
		undefined,
	];
	// Advanced Tracking Stats (League extras, see advTracking.ts): records play types, defense, on/off, lineups and clutch stats. It never
	// changes a game (no random numbers, nothing the sim reads). Off: undefined, and nothing is recorded. advTransition/advQuick: the
	// realistic possession model's transition and quick putback chances for this possession segment, noted for the classifier only
	adv: AdvTracker | undefined;
	// Shot Share Model (League extras, see shotShare.ts). Off: nothing here is used and no extra random numbers are drawn. The weights of the
	// shooter draw and what each modifier contributed (by court index), each team's roles in its five, best creator and matchup
	// multipliers (refreshed when the lineups change, ssVersion), the late shot clock flag of this possession, and the last draw (for the
	// shot diet)
	shotShare = false;
	// Breakout nights (breakout.ts): with the Shot Share Model, not in All-Star games
	breakout = false;
	// Shot Zones (League extras, see shotZones.ts): sub-zones, their make shifts and xFG. Off: nothing here runs and no extra random
	// number is drawn. szZone/szXfg: the last shot's sub-zone and expected FG% (-1: none), for Advanced Tracking Stats
	shotZones = false;
	szZone = -1;
	szXfg = 0;
	ssW: number[] = [];
	ssPre: number[] = [];
	ssAbility: number[] = [];
	ssCoach: number[] = [];
	ssFatigue: number[] = [];
	ssDiscipline: number[] = [];
	ssPlan: number[] = [];
	ssRole: number[] = [];
	ssKickW: number[] = [];
	// (the boosts from the late shot clock, the hot hand and mismatch hunting, for the shot diet)
	ssBoostLate: number[] = [];
	ssBoostHot: number[] = [];
	ssBoostHunt: number[] = [];
	ssVersion = 0;
	ssLineupVersion: [number, number] = [-1, -1];
	ssTier: [number[], number[]] = [[], []];
	ssCreator: [number, number] = [0, 0];
	ssHunt: [number[], number[]] = [[], []];
	ssLate = false;
	ssPick: PlayerGameSim | undefined;
	ssPickKick: PlayerGameSim | undefined;
	ssPickSource = 0;
	ssPickMods: number[] = [1, 1, 1, 1, 1, 1];
	advTransition = false;
	advQuick = false;
	advThreePointers = true;
	// Game flow (Game Sim Fixes, gameFlow.ts). contestOn: contest levels (with Matchup Defense); contestLevelLast: the last shot's level
	// (-1: none) and its make change; helpZ/rimProtZ: each defense's help and rim protection (0 until help defense is worked out)
	contestOn = false;
	contestLevelLast = -1;
	contestMake = 0;
	helpZ: [number, number] = [0, 0];
	rimProtZ: [number, number] = [0, 0];
	// Help defense (SIM_FIX_HELP): each player's help value, and for each defense's five its help z with the scheme's sag (inside, and
	// on threes), the drive multiplier it gives the offense and its smallest defender (the one a switch leaves on a big)
	helpValue = new Map<PlayerGameSim, number>();
	helpZThree: [number, number] = [0, 0];
	helpRimSel: [number, number] = [1, 1];
	smallestDefender: [PlayerGameSim | undefined, PlayerGameSim | undefined] = [
		undefined,
		undefined,
	];
	// Runs, momentum and timeouts (SIM_FIX_RUNS, with End-of-Game Intelligence): the scoring since the last timeout or the start of the
	// period (team, points), the possession count and each team's last scoring possession, the momentum of the team with the ball this
	// possession, and the timeouts each team used
	flowRuns = false;
	runLogTeam: TeamNum[] = [];
	runLogPts: number[] = [];
	possCount = 0;
	lastScorePoss: [number, number] = [0, 0];
	momentum = 0;
	timeoutsUsed: [number, number] = [0, 0];
	// Mandatory timeouts (SIM_FIX_RUNS.mediaMarks): "period:mark" -> timeouts used (both teams) when the mark passed, or -1 when done
	mediaState = new Map<string, number>();
	// A run-stopping or rest timeout was called before the possession started (with the whole shot clock): the possession after it is a
	// normal half-court one, not a set play with what is left of the shot clock
	freshTimeout = false;
	// Coaching adjustments at the breaks (SIM_FIX_ADJUST, with coaching systems): each defense's focus (the opponent's hot scorer its best
	// defender goes to) and how much more his threat counts, the zone it takes away (contest type index, -1: none) with the opponent's
	// selection multiplier and make change there, and each player's minutes plan at tip-off
	flowAdjust = false;
	adjFocus: [PlayerGameSim | undefined, PlayerGameSim | undefined] = [
		undefined,
		undefined,
	];
	adjFocusW: [number, number] = [0, 0];
	adjZone: [number, number] = [-1, -1];
	adjSel: [number, number] = [1, 1];
	adjMake: [number, number] = [0, 0];
	minutesPlan0 = new Map<PlayerGameSim, number>();
	// Per-game download (worker/util/gameExport): each player's energy at the end of every period (read only, presentation)
	energyLog = new Map<PlayerGameSim, number[]>();
	// Fatigue and minutes (SIM_FIX_FATIGUE): tired legs show on defense first, back-to-backs and travel, stars' minutes by the score
	flowFatigue = false;
	// Garbage time (SIM_FIX_GARBAGE, with Realistic Rotations): whether it is on now, and whether it came this game
	flowGarbage = false;
	garbage = false;
	hadGarbage = false;
	// Realistic Rotations in the playoffs (coaching audit L2): a tighter rotation, unplanned players and garbage time rarer
	playoffRotation = false;
	// Coaching audit L1: each player's lineup fit attributes (lineupFitOf)
	lineupFitCache = new Map<PlayerGameSim, LineupFit>();
	skillsCountCache = new Map<
		PlayerGameSim,
		Record<"3" | "A" | "B" | "Di" | "Dp" | "Po" | "Ps" | "R", number>
	>();

	/**
	 * Initialize the two teams that are playing this game.
	 *
	 * When an instance of this class is created, information about the two teams is passed to GameSim. Then GameSim.run will actually simulate a game and return the results (i.e. stats) of the simulation. Also see core.game where the inputs to this function are generated.
	 */
	constructor({
		gid,
		day,
		teams,
		doPlayByPlay,
		storePbp,
		homeCourtFactor,
		allStarGame,
		baseInjuryRate,
		neutralSite,
		targetScore,
	}: {
		gid: number;
		day?: number;
		teams: [TeamGameSim, TeamGameSim];
		doPlayByPlay: boolean;
		// Whether this game's events are saved with its box score (game/play.ts: the pbpStore setting, common/pbpSettings.ts). When
		// undefined, the storePlayByPlay setting alone decides. Logging never draws a random number, so the game is the same either way
		storePbp?: boolean;
		homeCourtFactor: number;
		allStarGame: boolean;
		baseInjuryRate: number;
		neutralSite: boolean;
		// All-Star tournament games (allStarType "tournament"): untimed, the first team to this score wins (an Elam ending from
		// the tip). Ignored outside All-Star games
		targetScore?: number;
	}) {
		super({
			gid,
			day,
			allStarGame,
			baseInjuryRate,
			neutralSite,
		});
		// A game logs its events when they are stored with the box score (only what the text needs, if nobody watches it live), and
		// not at all when they would just be thrown away (writeGameStats.ts)
		const storePlayByPlay = storePbp ?? !!g.get("storePlayByPlay");
		this.playByPlay = new PlayByPlayLogger(
			doPlayByPlay || storePlayByPlay,
			doPlayByPlay,
		);
		this.techFouls = !!g.get("technicalFouls") && !allStarGame;

		this.team = teams; // If a team plays twice in a day, this needs to be a deep copy

		if (
			!allStarGame &&
			nativeFeatureEnabled("advStats", (key) => g.get(key as any))
		) {
			this.adv = new AdvTracker(gid, teams, g.get("numPlayersOnCourt"));
			this.advThreePointers = !!g.get("threePointers");
		}

		// Player traits: one normal draw per player per game for his game-to-game form, only when he has trait effects
		this.traitsOn = false;
		for (const t of teams) {
			for (const p of t.player) {
				if (p.traitEffects) {
					this.traitsOn = true;
					p.gameZ = gaussian();
				}
			}
		}

		if (!allStarGame) {
			this.cd = [teams[0].coachDecisions, teams[1].coachDecisions];
		}

		if (teams[0].coachSim || teams[1].coachSim) {
			this.coachSys = true;
			this.cs = [
				teams[0].coachSim ?? NEUTRAL_CS,
				teams[1].coachSim ?? NEUTRAL_CS,
			];
		}

		this.perimeterDefense = nativeFeatureEnabled("perimeterDefense", (key) =>
			g.get(key as any),
		);

		this.simFixes = nativeFeatureEnabled("simFixes", (key) =>
			g.get(key as any),
		);
		if (this.simFixes) {
			this.initLefty();
		}
		this.positionalComposites = nativeFeatureEnabled(
			"positionalComposites",
			(key) => g.get(key as any),
		);

		this.expandedRatings = teams.some((t) =>
			t.player.some((p) => p.compositeRating.length !== undefined),
		);
		this.expandedRatings2 = teams.some((t) =>
			t.player.some((p) => p.compositeRating.offRebounding !== undefined),
		);
		this.subRatingsSim = teams.some((t) =>
			t.player.some((p) => p.compositeRating.jumperGap3 !== undefined),
		);
		this.badgeSim =
			nativeFeatureEnabled("twoKBadges", (key) => g.get(key as any)) &&
			teams.some((t) => t.player.some((p) => p.bt !== undefined));
		this.matchupDefense = nativeFeatureEnabled("matchupDefense", (key) =>
			g.get(key as any),
		);
		// Matchup Defense, defensive attention: help defense on elite finishers (diminishing returns on their two-point make composites)
		if (this.matchupDefense) {
			for (const [i, t] of this.team.entries()) {
				let drop = 0;
				for (const p of t.player) {
					const cr = p.compositeRating;
					const rim = cr.shootingAtRimMake ?? cr.shootingAtRim;
					const mid = cr.shootingMidRangeMake ?? cr.shootingMidRange;
					const post = cr.shootingLowPostMake ?? cr.shootingLowPost;
					cr.shootingAtRimMake = eliteFinisher(rim, ATTENTION.makeKnee.atRim);
					cr.shootingMidRangeMake = eliteFinisher(
						mid,
						ATTENTION.makeKnee.midRange,
					);
					cr.shootingLowPostMake = eliteFinisher(
						post,
						ATTENTION.makeKnee.lowPost,
					);
					cr.drawingFouls = eliteFinisher(
						cr.drawingFouls,
						ATTENTION.makeKnee.drawingFouls,
					);
					drop +=
						rim -
						cr.shootingAtRimMake +
						mid -
						cr.shootingMidRangeMake +
						post -
						cr.shootingLowPostMake;
				}
				if (t.player.length > 0) {
					this.helpGive[i as TeamNum] =
						(ATTENTION.helpGive * drop) / t.player.length;
				}
			}
		}
		// Game Sim Fixes: the team strength gap (see SIM_FIX_STRENGTH_GAP)
		if (this.simFixes && !allStarGame) {
			const pred = this.team.map((t) =>
				teamOvrBasketball(
					t.player
						.filter((p) => !p.injured)
						.map((p) => ({ ratings: { ovr: p.ovr ?? 0, pos: p.pos } })),
					{ rating: "ovr" },
				),
			);
			this.strengthGap = [pred[0]! - pred[1]!, pred[1]! - pred[0]!];
		}
		// Game flow: contest levels and help defense
		this.contestOn = this.simFixes && this.matchupDefense && !allStarGame;
		if (this.contestOn) {
			const H = SIM_FIX_HELP;
			for (const t of teams) {
				for (const p of t.player) {
					const lat = p.simLat ?? p.simSpd ?? p.pbpRatings?.spd ?? 50;
					this.helpValue.set(
						p,
						(H.diq * (p.pbpRatings?.diq ?? 50)) / 100 +
							(H.lat * lat) / 100 +
							H.idef * p.compositeRating.defenseInterior,
					);
				}
			}
		}
		this.starClutchCal =
			this.matchupDefense &&
			!allStarGame &&
			nativeFeatureEnabled("starClutchCal", (key) => g.get(key as any));
		// (loadTeams adds the creation composite only with the setting on)
		this.spacingCreation = teams.some((t) =>
			t.player.some((p) => p.compositeRating.creation !== undefined),
		);

		this.smartEndgame =
			!allStarGame &&
			nativeFeatureEnabled("smartEndgame", (key) => g.get(key as any));
		if (this.smartEndgame) {
			this.earlyTimeouts = [ENDGAME.earlyTimeouts, ENDGAME.earlyTimeouts];
			this.rotationQuarterSeconds = g.get("quarterLength") * 60;
		}
		// Game flow: coaching adjustments at the breaks
		this.flowAdjust = this.simFixes && this.coachSys && !allStarGame;
		// Game flow: fatigue and minutes, garbage time
		this.flowFatigue = this.simFixes && !allStarGame;
		// Game flow: runs, momentum and timeouts. The run-stopping timeouts scale with the number of periods
		this.flowRuns = this.simFixes && this.smartEndgame;
		if (this.flowRuns) {
			const n = Math.max(
				1,
				Math.round((ENDGAME.earlyTimeouts * g.get("numPeriods")) / 4),
			);
			this.earlyTimeouts = [n, n];
		}

		this.realisticTurnovers = nativeFeatureEnabled(
			"realisticTurnovers",
			(key) => g.get(key as any),
		);

		this.scheduleLoad =
			!allStarGame &&
			nativeFeatureEnabled("scheduleLoad", (key) => g.get(key as any));
		if (this.scheduleLoad && g.get("scheduleLoadRefVariance")) {
			// One draw per game: how tightly this crew calls it
			const crew = Math.exp(LOAD.refSd * gaussian());
			this.foulMult = [crew, crew];
		}

		// Shot Share Model: each player's constants for the game
		this.shotShare = nativeFeatureEnabled("shotShareModel", (key) =>
			g.get(key as any),
		);
		if (this.shotShare) {
			for (const t of teams) {
				// Star foul drawing, relative to his team's rotation
				const teamMean = rotationMeanAbility(
					t.player.map((p) => ({
						valueNoPot: p.valueNoPot,
						injured: p.injured,
						usage: p.compositeRating.usage,
					})),
				);
				for (const p of t.player) {
					p.ss = this.shotShareState(p);
					p.compositeRating.drawingFouls *= starFoulMult(
						p.ss.ability,
						teamMean,
					);
				}
			}
			if (!allStarGame) {
				this.breakout = true;
				this.breakoutSetup();
			}
		}

		// Shot Zones: each player's sub-zone tendencies
		this.shotZones =
			!allStarGame &&
			nativeFeatureEnabled("shotZones", (key) => g.get(key as any));
		if (this.shotZones) {
			for (const t of teams) {
				for (const p of t.player) {
					p.sz = shotZoneProfile(p.pbpRatings);
				}
			}
		}

		// Starting lineups, which will be reset by updatePlayersOnCourt. This must be done because of injured players in the top 5.
		this.numPlayersOnCourt = g.get("numPlayersOnCourt");

		this.realisticRotations = nativeFeatureEnabled(
			"realisticRotations",
			(key) => g.get(key as any),
		);
		if (this.realisticRotations) {
			// (also set below, needed here for the first lineup)
			this.numPeriods = g.get("numPeriods");
			this.planRotations();
		}
		this.flowGarbage = this.simFixes && this.realisticRotations && !allStarGame;
		this.playersOnCourt = [
			this.team[0].player.slice(0, this.numPlayersOnCourt),
			this.team[1].player.slice(0, this.numPlayersOnCourt),
		];
		this.ratingArrayCache = new Array(this.numPlayersOnCourt);

		this.updatePlayersOnCourt({
			recordStarters: true,
		});
		this.updateSynergy();

		this.t = g.get("quarterLength") * 60; // Game clock, in seconds
		this.numPeriods = g.get("numPeriods");
		this.gender = g.get("gender");

		this.paceFactor = g.get("pace") / 100;
		this.paceFactor +=
			0.025 * helpers.bound((this.paceFactor - 1) / 0.2, -1, 1);

		// Sanity check for very small values - things behave weirdly below this
		this.paceFactor = Math.max(this.paceFactor, 0.1);

		// All-Star Game: a faster game (allStarSim.ts)
		if (allStarGame) {
			this.paceFactor *= ALL_STAR_SIM.pace;
		}

		this.realPoss = !!g.get("realisticPossessions");
		this.playTypes =
			this.realPoss &&
			this.spacingCreation &&
			nativeFeatureEnabled("realisticPlayTypes", (key) => g.get(key as any));
		if (this.adv && this.playTypes) {
			this.adv.realisticPlayTypes = true;
		}
		if (this.playTypes && (teams[0].offEmphasis || teams[1].offEmphasis)) {
			this.offEmph = true;
			this.oe = [
				teams[0].offEmphasis ?? NEUTRAL_EMPHASIS_SIM,
				teams[1].offEmphasis ?? NEUTRAL_EMPHASIS_SIM,
			];
			if (this.adv) {
				this.adv.emphasis = this.oe;
			}
		}
		this.shotProfiles =
			!allStarGame &&
			nativeFeatureEnabled("shotProfiles", (key) => g.get(key as any)) &&
			(teams[0].defScheme !== undefined || teams[1].defScheme !== undefined);
		if (g.get("customShotClock")) {
			this.shotClockFull = helpers.bound(
				Math.round(g.get("shotClockLength")),
				10,
				60,
			);
			this.shotClockOrb = getShotClockOrbReset(this.shotClockFull);
			this.shotClock = this.shotClockFull;
		}
		if (g.get("oneAndOne")) {
			this.oneAndOneFouls = g.get("oneAndOneFouls");
		}
		if (this.realPoss) {
			const scales = paceScales(this.paceFactor, this.shotClockFull);
			this.possTimeScale = scales.possTimeScale;
			this.gameClockFactor = scales.gameClockFactor;
			this.teamPaceFactor = [
				teamPaceFactor(this.team[0].pace),
				teamPaceFactor(this.team[1].pace),
			];
			if (this.coachSys) {
				this.teamPaceFactor = [
					this.teamPaceFactor[0] * this.cs[0].pace,
					this.teamPaceFactor[1] * this.cs[1].pace,
				];
			}
		}

		this.foulsThisQuarter = [0, 0];
		this.foulsLastTwoMinutes = [0, 0];

		// Parameters
		this.synergyFactor = 0.1; // How important is synergy?

		this.lastScoringPlay = [];
		this.clutchPlays = [];
		this.defensiveStop = undefined;
		this.elam = this.allStarGame ? g.get("elamASG") : g.get("elam");
		this.elamActive = false;
		this.elamDone = false;
		this.elamTarget = 0;
		if (allStarGame && targetScore !== undefined && targetScore > 0) {
			this.elam = true;
			this.elamActive = true;
			this.elamTarget = targetScore;
			this.t = Infinity;
			this.playByPlay.logEvent({
				type: "elamActive",
				target: this.elamTarget,
			});
		}

		this.fatigueFactor = 0.055;

		this.bigGame = g.get("phase") === PHASE.PLAYOFFS && !allStarGame;

		if (g.get("phase") === PHASE.PLAYOFFS) {
			this.fatigueFactor /= 1.85;
			this.synergyFactor *= 2.5;
		}

		if (!neutralSite) {
			this.homeCourtAdvantage(homeCourtFactor);
		}

		// Game flow: the second night of a back-to-back and a long trip start the game a little tired
		if (this.flowFatigue) {
			const F = SIM_FIX_FATIGUE;
			for (const t of teamNums) {
				let deficit = (this.team[t] as any).backToBack ? F.b2bEnergy : 0;
				const travelLoad = this.travelLoadKm[t];
				if (travelLoad !== undefined) {
					deficit += F.travelEnergy * Math.min(1, travelLoad / LOAD.travelKm);
				}
				if (deficit > 0) {
					for (const p of this.team[t].player) {
						p.stat.energy = Math.min(p.stat.energy, 1 - deficit);
					}
				}
			}
		}

		this.o = 0;
		this.d = 1;
	}

	/**
	 * Home court advantage.
	 *
	 * Scales composite ratings, giving home players bonuses and away players penalties.
	 *
	 */
	homeCourtAdvantage(homeCourtFactor: number) {
		const homeCourtModifier =
			homeCourtFactor *
			helpers.bound(
				this.scheduleLoad
					? this.loadHomeCourtModifier()
					: 1 + g.get("homeCourtAdvantage") / 100,
				0.01,
				Infinity,
			);

		for (const t of teamNums) {
			let factor;

			if (t === 0) {
				factor = homeCourtModifier; // Bonus for home team
			} else {
				factor = 1.0 / homeCourtModifier; // Penalty for away team
			}

			for (let p = 0; p < this.team[t].player.length; p++) {
				for (const r of Object.keys(this.team[t].player[p]!.compositeRating)) {
					if (r !== "endurance") {
						if (r === "turnovers" || r === "fouling") {
							// These are negative ratings, so the bonus or penalty should be inversed
							this.team[t].player[p]!.compositeRating[r] /= factor;
						} else {
							// Apply bonus or penalty
							this.team[t].player[p]!.compositeRating[r] *= factor;
						}
					}
				}
			}
		}
	}

	// Load, Fatigue & Venue: the base and crowd parts of the home court, and the rest of it as the referees' lean and the visitors' trip
	loadHomeCourtModifier() {
		const hca = g.get("homeCourtAdvantage");
		const lean = refLean(hca);
		this.foulMult = [
			this.foulMult[0] * (1 - lean),
			this.foulMult[1] * (1 + lean),
		];
		// College mode: campus to campus (the region is the school's name)
		const dist =
			g.get("leagueType") === "college" ? schoolDistanceKm : travelDistance;
		const venue: string | undefined = (this.team[0] as any).region;
		// Each team's trip, from the city of its previous game (see scheduleLoad.ts LOAD.travelKm), softened by rest days; without one,
		// the visitors' trip from home
		for (const t of teamNums) {
			const team = this.team[t] as any;
			const km = tripKm(team.lastSite, team.region, venue, dist);
			if (t === 1) {
				this.travelKm = km;
			}
			const load =
				km === undefined
					? undefined
					: km *
						(team.lastSite === undefined ? 1 : travelRestFactor(team.restDays));
			this.travelLoadKm[t] = load;
			let travel = travelEndurance(load);
			// Front Office Budget: the team's Travel & Sports Science scales the travel penalty (undefined when off), measured for the
			// season review
			const foTravelScale: number | undefined = team.foTravelScale;
			if (foTravelScale !== undefined && travel < 1) {
				const neutral = travel;
				travel = 1 - (1 - neutral) * foTravelScale;
				team.foFatigue ??= { penalty: 0, saved: 0 };
				team.foFatigue.penalty += 100 * (1 - neutral);
				team.foFatigue.saved += 100 * (1 - neutral) * (1 - foTravelScale);
			}
			if (FLOW_DIAG.on) {
				// (endurance penalty, in 0.0001s)
				flowCount(`travelPen${t}`, 10000 * (1 - travel));
			}
			if (travel < 1) {
				for (const p of this.team[t].player) {
					if (p.compositeRating.endurance !== undefined) {
						p.compositeRating.endurance *= travel;
					}
				}
			}
		}
		return homeCourtModifier(
			hca,
			crowdLevel(
				// Marquee Games: holiday, national TV and rivalry games are a little louder
				((this.team[0] as any).crowdHype ?? 0.5) +
					((this.team[0] as any).crowdBoost ?? 0),
				g.get("phase") === PHASE.PLAYOFFS,
			),
		);
	}

	/**
	 * Simulates the game and returns the results.
	 *
	 * Also see core.game where the outputs of this function are used.
	 *
	 * @return {Array.<Object>} Game result object, an array of two objects similar to the inputs to GameSim, but with both the team and player "stat" objects filled in and the extraneous data (pace, valueNoPot, compositeRating) removed. In other words...
	 *     {
	 *         "gid": 0,
	 *         "overtimes": 0,
	 *         "team": [
	 *             {
	 *                 "id": 0,
	 *                 "stat": {},
	 *                 "player": [
	 *                     {
	 *                         "id": 0,
	 *                         "stat": {},
	 *                         "skills": [],
	 *                         "injured": false
	 *                     },
	 *                     ...
	 *                 ]
	 *             },
	 *         ...
	 *         ]
	 *     }
	 */
	run() {
		// Simulate the game up to the end of regulation
		this.simRegulation();

		// Play overtime periods if necessary
		let numOvertimes = 0;
		while (
			this.team[0].stat.pts === this.team[1].stat.pts &&
			numOvertimes < this.maxOvertimes
		) {
			this.checkGameTyingShot();
			this.simOvertime();
			numOvertimes += 1;
		}

		this.checkGameWinner();
		this.checkDefensiveStop();

		this.doShootout();

		this.playByPlay.logEvent({
			type: "gameOver",
		});

		this.adv?.finish();

		if (FLOW_DIAG.on) {
			this.flowGameDiag();
		}

		// Game flow: timeouts used by each team (a box score and team stat)
		if (this.flowRuns) {
			this.team[0].stat.tmo = this.timeoutsUsed[0];
			this.team[1].stat.tmo = this.timeoutsUsed[1];
		}

		// Per-game download (worker/util/gameExport): each player's playing-time setting, minutes restriction, rest and the minutes the
		// rotation planned for him at tip-off and at the end (Realistic Rotations). Read after the game, presentation only: nothing here
		// draws a random number or feeds back into the sim
		if (this.overtimes > 0) {
			this.logEnergy();
		}
		const gameCtx = teamNums.map((t) =>
			this.team[t].player.map((p) => {
				const planEnd = this.minutesTargets.get(p);
				return {
					pid: p.id,
					ptm: p.ptModifier,
					restr: (p as any).minutesRestriction as number | undefined,
					rest: (p as any).rested === true,
					plan: this.minutesPlan0.get(p) ?? planEnd,
					planEnd,
					energy: p.stat.min > 0 ? this.energyLog.get(p) : undefined,
				};
			}),
		);

		// Delete stuff that isn't needed before returning
		for (const t of teamNums) {
			delete this.team[t].compositeRating;

			// @ts-expect-error
			delete this.team[t].pace;

			for (const p of this.team[t].player) {
				// @ts-expect-error
				delete p.age;

				// @ts-expect-error
				delete p.valueNoPot;
				delete p.ovr;
				delete p.compositeRating;
				delete p.traitEffects;
				delete p.gameZ;

				// @ts-expect-error
				delete p.ptModifier;
				delete p.stat.benchTime;
				delete p.stat.courtTime;
				delete p.stat.energy;
			}
		}

		const out = {
			gid: this.id,
			day: this.day,
			overtimes: this.overtimes,
			team: this.team,
			clutchPlays: this.clutchPlays,
			playByPlay: this.playByPlay.getPlayByPlay(this.team),
			numPlayersOnCourt: this.numPlayersOnCourt,
			neutralSite: this.neutralSite,
			gameCtx,
			// (Advanced Tracking Stats: each field goal attempt's defender, play type, sub-zone, xFG and contest level, for the download)
			...(this.adv && this.adv.shotLog.length > 0
				? { shotLog: this.adv.shotLog }
				: {}),
			// scoringSummary: this.playByPlay.scoringSummary,
			// (Technical fouls: the game's technicals and ejections, for rivalry stories, play-by-play or not)
			...(this.techFouls
				? {
						techCounts: {
							techs: [...this.techs.values()].reduce((a, b) => a + b, 0),
							ejections: this.numEjections,
							...(this.flagrantPts.size > 0
								? {
										flagrantPts: Object.fromEntries(this.flagrantPts),
										flagrant2s: Object.fromEntries(this.flagrant2s),
									}
								: {}),
						},
					}
				: {}),
			...(this.shootoutShots.length > 0
				? { shootoutShots: this.shootoutShots }
				: {}),
		};
		return out;
	}

	doShootoutShot(t: TeamNum, p: PlayerGameSim) {
		// 20% to 80%
		const probMake = p.compositeRating.shootingThreePointer * 0.6 + 0.2;

		const made = Math.random() < probMake;

		this.recordStat(t, undefined, "sAtt");
		if (made) {
			this.recordStat(t, undefined, "sPts");
		}

		this.playByPlay.logEvent({
			type: "shootoutShot",
			t,
			pid: p.id,
			made,
		});
		// Presentation only (box score shootout section, news): who shot and whether it went in
		this.shootoutShots.push([t, p.id, made ? 1 : 0]);
	}

	shootoutShots: [TeamNum, number, 0 | 1][] = [];

	doShootout() {
		if (
			this.shootoutRounds <= 0 ||
			this.team[0].stat.pts !== this.team[1].stat.pts
		) {
			return;
		}

		this.shootout = true;
		this.t = 1; // So fast-forward to end of period stops before the shootout
		this.team[0].stat.sPts = 0;
		this.team[0].stat.sAtt = 0;
		this.team[1].stat.sPts = 0;
		this.team[1].stat.sAtt = 0;

		this.playByPlay.logEvent({
			type: "shootoutStart",
			rounds: this.shootoutRounds,

			// So fast-forward to end of period stops before the shootout
			clock: this.t,
		});

		const foulsNeededToFoulOut = this.ga.foulsNeededToFoulOut;
		const shooters = teamNums.map((t) => {
			// Find best shooter - slight bias towards high usage players. Injured, ejected and fouled out players only if nobody else can
			// shoot
			return maxBy(
				this.team[t].player,
				(p) =>
					p.compositeRating.shootingThreePointer +
					0.2 * p.compositeRating.usage -
					(p.injured ? 1000 : 0) -
					(this.ejected.has(p) ? 1000 : 0) -
					(foulsNeededToFoulOut > 0 && p.stat.pf >= foulsNeededToFoulOut
						? 1000
						: 0),
			)!;
		}) as [PlayerGameSim, PlayerGameSim];

		const reversedTeamNums = [1, 0] as const;

		for (const t of reversedTeamNums) {
			const shooter = shooters[t];

			this.playByPlay.logEvent({
				type: "shootoutTeam",
				t,
				pid: shooter.id,
			});

			for (let i = 0; i < this.shootoutRounds; i++) {
				if (
					this.shouldEndShootoutEarly(t, i, [
						this.team[0].stat.sPts,
						this.team[1].stat.sPts,
					])
				) {
					break;
				}

				this.doShootoutShot(t, shooter);
			}
		}

		if (this.team[0].stat.sPts === this.team[1].stat.sPts) {
			this.playByPlay.logEvent({
				type: "shootoutTie",
			});

			while (this.team[0].stat.sPts === this.team[1].stat.sPts) {
				for (const t of reversedTeamNums) {
					this.doShootoutShot(t, shooters[t]);
				}
			}
		}

		// Log winner
		const winner = this.team[0].stat.sPts > this.team[1].stat.sPts ? 0 : 1;
		const loser = winner === 0 ? 1 : 0;
		this.clutchPlays.push({
			text: `<a href="${helpers.leagueUrl(["player", shooters[winner].id])}">${
				shooters[winner].name
			}</a> defeated <a href="${helpers.leagueUrl(["player", shooters[loser].id])}">${
				shooters[loser].name
			}</a> in a shootout`,
			showNotification: this.team[winner].id === g.get("userTid"),
			pids: [shooters[winner].id],
			tids: [this.team[winner].id],
			meta: {
				kind: "shootout",
				player: ref(shooters[winner]),
				opp: ref(shooters[loser]),
				made: [this.team[winner].stat.sPts, this.team[loser].stat.sPts],
				att: [this.team[winner].stat.sAtt, this.team[loser].stat.sAtt],
			},
		});
	}

	jumpBall() {
		const jumpers = teamNums.map((t) => {
			const ratios = this.ratingArray("jumpBall", t, 1, this.ratingArrayCache);
			const maxRatio = Math.max(...ratios);
			let ind = ratios.indexOf(maxRatio);
			if (ind < 0) {
				ind = 0;
			}
			return this.playersOnCourt[t][ind];
		}) as [PlayerGameSim, PlayerGameSim];
		let prob: number;
		if (this.simFixes) {
			// Game Sim Fixes: a fair contest, r0^3 / (r0^3 + r1^3). The stock formula, 0.5 (r0 / r1)^3, favors team 0 (a 10% better
			// jumper wins 67% for team 0 but 62% for team 1). Same single draw, so the random stream is unchanged
			const a = Math.max(0, jumpers[0].compositeRating.jumpBall) ** 3;
			const b = Math.max(0, jumpers[1].compositeRating.jumpBall) ** 3;
			prob = a + b > 0 ? a / (a + b) : 0.5;
		} else {
			prob =
				0.5 *
				(jumpers[0].compositeRating.jumpBall /
					jumpers[1].compositeRating.jumpBall) **
					3;
		}

		// Team assignments are the opposite of what you'd expect, cause in simPossession it swaps possession at top
		this.o = Math.random() < prob ? 1 : 0;
		this.d = this.o === 0 ? 1 : 0;
		this.playByPlay.logEvent({
			type: "jumpBall",
			t: this.d,
			pid: jumpers[this.d].id,
			pid2: jumpers[this.o].id,
			clock: this.t,
		});
		return this.d;
	}

	checkElamEnding() {
		if (
			this.elam &&
			!this.elamActive &&
			((g.get("elamOvertime") &&
				this.team[0].stat.ptsQtrs.length > this.numPeriods) ||
				(!g.get("elamOvertime") &&
					this.team[0].stat.ptsQtrs.length >= this.numPeriods &&
					this.t <= g.get("elamMinutes") * 60))
		) {
			const maxPts = Math.max(
				this.team[this.d].stat.pts,
				this.team[this.o].stat.pts,
			);
			this.elamTarget = maxPts + g.get("elamPoints");
			this.elamActive = true;
			this.t = Infinity; // This disables any late clock effects
			this.playByPlay.logEvent({
				type: "elamActive",
				target: this.elamTarget,
			});
		}
	}

	logTimeouts() {
		this.playByPlay.logEvent({
			type: "timeouts",
			timeouts: [...this.timeouts],
		});
	}

	// Set the number of timeouts for each team to maxTimeouts, unless it's already lower than that in which case do nothing
	/*setMaxTimeouts(maxTimeouts: number) {
		this.timeouts = this.timeouts.map(timeouts => {
			return Math.min(timeouts, maxTimeouts);
		}) as [number, number];
		this.logTimeouts();
	}*/

	simRegulation() {
		let period = 1;
		const wonJump = this.jumpBall();
		// let doneSettingTimeoutsLastThreeMinutes = false;

		while (!this.elamDone) {
			if (period !== 1) {
				this.doSubstitutionsIfDeadBall({
					type: "newPeriod",
				});
			}

			const finalPeriod = period === this.numPeriods;
			// Coaching systems: a quick-trigger coach has used a timeout by now (to stop runs), so he has one fewer for the end
			// (End-of-Game Intelligence: the timeouts to stop runs are simulated instead, and at most two of the extra ones are left)
			if (finalPeriod && this.smartEndgame) {
				for (const t of teamNums) {
					this.earlyTimeouts[t] = Math.min(
						this.earlyTimeouts[t],
						ENDGAME.maxFinalPeriod,
					);
				}
			} else if (finalPeriod && this.coachSys) {
				for (const t of teamNums) {
					if (this.cs[t].burnTimeout && this.timeouts[t] > 1) {
						this.timeouts[t] -= 1;
						this.logTimeouts();
					}
				}
			}
			/*if (finalPeriod) {
				this.setMaxTimeouts(NUM_TIMEOUTS_MAX_FINAL_PERIOD);
			}*/

			// Team assignments are the opposite of what you'd expect, cause in simPossession it swaps possession at top
			if (
				jumpBallWinnerStartsThisPeriodWithPossession(period, this.numPeriods)
			) {
				this.o = wonJump === 0 ? 1 : 0;
			} else {
				this.o = wonJump === 0 ? 0 : 1;
			}
			this.d = this.o === 0 ? 1 : 0;

			this.checkElamEnding(); // Before loop, in case it's at 0
			while (this.t > 0 && !this.elamDone) {
				/*if (
					finalPeriod &&
					!doneSettingTimeoutsLastThreeMinutes &&
					this.t <= 3 * 60
				) {
					this.setMaxTimeouts(NUM_TIMEOUTS_MAX_FINAL_PERIOD_LAST_3_MIN);
					doneSettingTimeoutsLastThreeMinutes = true;
				}*/

				this.simPossession();
				this.checkElamEnding();
			}

			this.logEnergy();

			// (an untimed game to a target score, the All-Star tournament, ends in its first period)
			if (finalPeriod || this.elamDone) {
				break;
			}

			period += 1;

			// Game Sim Fixes: everyone gets some rest at the break, more at halftime
			if (this.simFixes) {
				const rest =
					period - 1 === Math.ceil(this.numPeriods / 2)
						? SIM_FIX_BREAK_REST.halftime
						: SIM_FIX_BREAK_REST.quarter;
				for (const t of this.team) {
					for (const p of t.player) {
						p.stat.energy = Math.min(
							1,
							p.stat.energy + rest * (p.traitEffects?.energyRecoveryRate ?? 1),
						);
					}
				}
			}

			// Game flow: the coaches' adjustments, mostly at halftime
			if (this.flowAdjust) {
				this.coachAdjust(
					period - 1 === Math.ceil(this.numPeriods / 2)
						? 1
						: SIM_FIX_ADJUST.quarter,
				);
			}

			this.team[0].stat.ptsQtrs.push(0);
			this.team[1].stat.ptsQtrs.push(0);
			this.foulsThisQuarter = [0, 0];
			this.foulsLastTwoMinutes = [0, 0];
			this.lastScoringPlay = [];
			this.scoringRun = [0, 0];
			this.clearRuns();
			this.t = this.ga.quarterLength * 60;
			this.playByPlay.logEvent({
				type: "period",
				period: this.team[0].stat.ptsQtrs.length,
				clock: this.t,
			});
		}
	}

	// Per-game download: each player's energy at the end of a period (read only: no random number, nothing the sim reads)
	logEnergy() {
		for (const t of this.team) {
			for (const p of t.player) {
				let arr = this.energyLog.get(p);
				if (!arr) {
					arr = [];
					this.energyLog.set(p, arr);
				}
				arr.push(Math.round(100 * (p.stat.energy ?? 1)) / 100);
			}
		}
	}

	simOvertime() {
		if (this.overtimes > 0) {
			this.logEnergy();
		}
		this.t = 60 * this.getOvertimeLength();

		this.timeouts = [NUM_TIMEOUTS_OVERTIME, NUM_TIMEOUTS_OVERTIME];
		this.earlyTimeouts = [0, 0];
		this.scoringRun = [0, 0];
		this.clearRuns();
		this.logTimeouts();

		this.lastScoringPlay = [];
		this.overtimes += 1;
		this.team[0].stat.ptsQtrs.push(0);
		this.team[1].stat.ptsQtrs.push(0);
		this.foulsThisQuarter = [0, 0];
		this.foulsLastTwoMinutes = [0, 0];
		this.lastScoringPlay = [];
		this.playByPlay.logEvent({
			type: "overtime",
			period: this.team[0].stat.ptsQtrs.length,
			clock: this.t,
		});

		// Check for elamOvertime
		this.checkElamEnding();

		this.doSubstitutionsIfDeadBall({
			type: "newPeriod",
		});

		this.jumpBall();

		while (this.t > 0 && !this.elamDone) {
			this.simPossession();
		}
	}

	getClockFactor() {
		if (this.elamActive) {
			return;
		}

		if (this.realPoss) {
			return this.getClockFactorRealistic();
		}

		if (this.shouldIntentionalFoul()) {
			return "intentionalFoul";
		}
		if (this.smartEndgame && this.t <= 26 && this.shouldFoulToGive()) {
			return "intentionalFoul";
		}

		const period = this.team[this.o].stat.ptsQtrs.length;
		const pointDifferential =
			this.team[this.o].stat.pts - this.team[this.d].stat.pts;

		// Run out the clock if winning
		if (
			period >= this.numPeriods &&
			this.t <= this.shotClockFull &&
			pointDifferential > 0
		) {
			return "runOutClock" as const;
		}

		if (this.t <= 26 && (period < this.numPeriods || pointDifferential >= 0)) {
			return "holdForLastShot" as const;
		}

		if (
			period >= this.numPeriods &&
			((this.t <= 3 * 60 && pointDifferential <= -10) ||
				(this.t <= 2 * 60 && pointDifferential <= -5) ||
				(this.t <= 1 * 60 && pointDifferential < 0))
		) {
			return "catchUp";
		}
		if (
			period >= this.numPeriods &&
			((this.t <= 3 * 60 && pointDifferential > 10) ||
				(this.t <= 2 * 60 && pointDifferential > 5) ||
				(this.t <= 1 * 60 && pointDifferential > 0))
		) {
			return "maintainLead";
		}

		if (this.t >= 32 && this.t <= 52) {
			return "twoForOne";
		}
	}

	// Call this before running clock for possession
	shouldIntentionalFoul() {
		const diff = this.team[this.o].stat.pts - this.team[this.d].stat.pts;
		if (this.smartEndgame && diff === -3 && this.shouldFoulUpThree()) {
			return true;
		}
		const offenseWinningByABit = diff > 0 && diff <= 6;
		const intentionalFoul =
			offenseWinningByABit &&
			this.team[0].stat.ptsQtrs.length >= this.numPeriods &&
			this.t < (this.coachSys ? this.cs[this.d].foulWindow : 27) &&
			this.t > 0.3 &&
			this.getNumFoulsUntilBonus() <= 10;

		return intentionalFoul;
	}

	probNonShootingFoul() {
		let probability = 0.08;
		const defensiveLead =
			this.team[this.d].stat.pts - this.team[this.o].stat.pts;

		// Protect a close lead (or a tie) without giving away free throws. Keep
		// fouls to give and intentional fouling separate from this adjustment.
		// Calibrated to 2021-24 NBA play-by-play: roughly 4-5 non-shooting
		// penalty fouls per 100 possessions in this situation. The probability
		// here is per check, so it is not directly a per-possession rate.
		if (
			!this.elamActive &&
			this.team[this.o].stat.ptsQtrs.length >= this.numPeriods &&
			this.t <= 60 &&
			defensiveLead >= 0 &&
			defensiveLead <= 2 &&
			this.getNumFoulsUntilBonus() <= 1
		) {
			probability *= 0.5;
		}

		if (this.traitsOn) {
			probability *= this.traitMeanConst(this.d, "foulProneness");
		}

		if (this.coachSys) {
			probability *= this.cs[this.d].foul;
		}

		// Load, Fatigue & Venue: the referees
		if (this.scheduleLoad) {
			probability *= this.foulMult[this.d];
		}

		if (this.allStarGame) {
			probability *= ALL_STAR_SIM.nonShootingFoul;
		}

		return probability * this.ga.foulRateFactor;
	}

	// When a shot is made and the clock is still running, some time runs off the clock before the next possession starts. No need to worry about going into negative clock values, since the clock stops after made baskets with under 2 minutes left
	dtInbound() {
		let dt = 0;

		if (
			(this.prevPossessionOutcome === "fg" ||
				this.prevPossessionOutcome === "ft") &&
			this.isClockRunning
		) {
			// Time to gather ball after shot was made, and then to inbound it too
			dt += uniform(1, 5);
			if (this.realPoss) {
				// (2-3 s on average in the NBA; it runs off the game clock, not the shot clock)
				dt *=
					(0.75 * this.possTimeScale * this.gameClockFactor) /
					this.teamPaceFactor[this.o];
			}
		}

		return dt;
	}

	doSubstitutionsIfDeadBall(
		info:
			| {
					type: "afterPossession";
					injuries: boolean;
			  }
			| {
					type: "newPeriod";
			  },
	) {
		const outcome = this.prevPossessionOutcome;
		const deadBall =
			info.type === "newPeriod" ||
			(info.type === "afterPossession" && info.injuries) ||
			outcome === "timeout" ||
			outcome === "outOfBoundsDefense" ||
			outcome === "outOfBoundsOffense" ||
			outcome === "nonShootingFoul" ||
			outcome === "ft";
		if (deadBall) {
			// (the possession changes at the start of the next one, so the defense has the ball next)
			this.nextOffense = info.type === "afterPossession" ? this.d : undefined;
			const substitutions = this.updatePlayersOnCourt();

			if (substitutions) {
				this.updateSynergy();
			}
		}
	}

	simPossession() {
		// Possession change
		this.o = this.o === 1 ? 0 : 1;
		this.d = this.o === 1 ? 0 : 1;
		this.nextOffense = this.o;
		this.runTimeoutNow = false;
		if (this.flowRuns) {
			this.possCount += 1;
			this.momentum = this.momentumOf(this.o);
			if (this.prevPossessionOutcome !== "timeout") {
				this.freshTimeout = false;
			}
		}
		if (FLOW_DIAG.on) {
			flowCount("poss");
			if (this.garbage) {
				flowCount("garbagePoss");
			}
		}
		this.updateTeamCompositeRatings();

		const dtInbound = this.dtInbound();
		this.t -= dtInbound;
		this.possessionLength = 0;
		this.isClockRunning = true; // Set after computing dtIinbound!
		this.advTransition = false;
		this.advQuick = false;
		this.quickPutback = false;
		if (this.adv) {
			const period = this.team[0].stat.ptsQtrs.length;
			this.adv.possessionStart(
				this.o,
				period,
				period >= this.numPeriods &&
					this.t <= 300 &&
					Math.abs(this.team[0].stat.pts - this.team[1].stat.pts) <= 5,
				this.playersOnCourt,
				Math.max(0, this.t + dtInbound - 300),
			);
		}
		if (this.realPoss) {
			this.resetShotClock();
			if (this.traitsOn) {
				// (perf4: only depends on the lineup, worked out again when it changes)
				for (const t of teamNums) {
					const cache = this.possessionTraitsCache[t];
					if (
						!sameLineupElseCopy(cache.own, this.playersOnCourt[t]) ||
						!cache.traits
					) {
						cache.traits = deriveTraits(
							this.playersOnCourt[t].map((p) => p.traitEffects),
						);
					}
				}
				this.traits = [
					this.possessionTraitsCache[0].traits!,
					this.possessionTraitsCache[1].traits!,
				];
			}
		}

		this.ftgAt = undefined;
		const clockFactor = this.applyLateGameDecision(this.getClockFactor());
		if (clockFactor !== "intentionalFoul") {
			this.ftgAt = undefined;
		}
		const outcome = this.getPossessionOutcome(clockFactor);
		this.adv?.possessionEnd();

		// Swap o and d so that o will get another possession when they are swapped again at the beginning of the loop.
		if (
			outcome === "orb" ||
			outcome === "nonShootingFoul" ||
			outcome === "timeout" ||
			outcome === "outOfBoundsDefense"
		) {
			this.o = this.o === 1 ? 0 : 1;
			this.d = this.o === 1 ? 0 : 1;
		}

		const possessionTime = dtInbound + this.possessionLength;
		this.updatePlayingTime(possessionTime);
		this.adv?.time(possessionTime, this.playersOnCourt);

		if (this.techFouls) {
			this.maybeTechnicalFoul(outcome);
		}

		// Nobody can get hurt if no time elapsed, otherwise a player could be injured immediately after subbing in, with 0 minutes played
		// (End-of-Game Intelligence: nor during a timeout to stop a run, which is not a possession)
		const injuries =
			possessionTime > 0 && !this.runTimeoutNow ? this.injuries() : false;

		this.prevPossessionOutcome = outcome;

		// With 0 on the clock, either the game is over (no subs) or the subs should happen at start of next period
		if (this.t > 0 && !this.elamDone) {
			this.doSubstitutionsIfDeadBall({
				type: "afterPossession",
				injuries,
			});
		}
	}

	isLateGame() {
		const quarter = this.team[0].stat.ptsQtrs.length;
		let lateGame;
		if (this.elamActive) {
			const ptsToTarget =
				this.elamTarget -
				Math.max(this.team[this.d].stat.pts, this.team[this.o].stat.pts);
			lateGame = ptsToTarget <= 15;
		} else {
			lateGame = quarter >= this.numPeriods && this.t < 6 * 60;
		}

		return lateGame;
	}

	/**
	 * Convert energy into fatigue, which can be multiplied by a rating to get a fatigue-adjusted value.
	 *
	 * @param {number} energy A player's energy level, from 0 to 1 (0 = lots of energy, 1 = none).
	 * @return {number} Fatigue, from 0 to 1 (0 = lots of fatigue, 1 = none).
	 */
	fatigue(energy: number, skip?: boolean, loadCurve?: boolean): number {
		energy += 0.016;

		if (energy > 1) {
			energy = 1;
		}
		if (skip) {
			return energy;
		}

		// Load, Fatigue & Venue: the shooter's penalty steepens as he tires
		if (loadCurve && this.scheduleLoad) {
			energy = loadFatigue(energy);
		}

		// Late in games, or in OT, fatigue matters less
		if (this.isLateGame()) {
			const factor = this.elamActive ? 2 : 6 - this.t / 60;
			return (energy + factor) / (1 + factor);
		}

		return energy;
	}

	// perf4: fatigue(energy) (no skip, no load curve) with this.isLateGame() worked out by the caller, once for a loop over players
	// (nothing in those loops moves the clock or the score). The same arithmetic as fatigue
	fatigueLate(energy: number, lateGame: boolean): number {
		energy += 0.016;

		if (energy > 1) {
			energy = 1;
		}

		if (lateGame) {
			const factor = this.elamActive ? 2 : 6 - this.t / 60;
			return (energy + factor) / (1 + factor);
		}

		return energy;
	}

	// Realistic Rotations: minutes targets for the game (rotationPlanner.ts) and each player's rank by value
	planRotations() {
		const playoffs = g.get("phase") === PHASE.PLAYOFFS;
		this.playoffRotation = playoffs && !this.allStarGame;
		this.rotationQuarterSeconds = this.ga.quarterLength * 60;
		this.rotationFoulsToFoulOut = this.ga.foulsNeededToFoulOut;
		for (const t of this.team) {
			// (No Visible Ratings: the user's team plans by the fuzzed value he sees, game/loadTeams.ts)
			const planValue = (p: PlayerGameSim): number =>
				(p as any).planValue ?? p.valueNoPot;
			// The user's own team: his roster order (the starters) and playing time buttons count (game/loadTeams.ts sets it)
			// His starters: the first ones in his roster order who can play (an injured starter's place goes to the next one)
			const userControlled = (t as any).userRotation === true;
			const userStarters = new Set(
				userControlled
					? t.player
							.filter((p) => !p.injured && p.ptModifier > 0)
							.slice(0, this.numPlayersOnCourt)
					: [],
			);
			const targets = planMinutes(
				t.player.map((p) => ({
					valueNoPot: planValue(p),
					userStarter: userStarters.has(p),
					injured: p.injured,
					ptModifier: this.allStarGame ? 1 : p.ptModifier,
					minutesRestriction: (p as any).minutesRestriction,
					injuryRestriction: (p as any).injuryRestriction,
					coachMinutesMult: (p as any).coachMinutesMult,
					// Coach Decisions: his place in the coach's order and a minutes floor (staff/coachDecisions.ts)
					coachKeyMult: (p as any).coachKeyMult,
					coachFloor: (p as any).coachFloor,
				})),
				{
					playoffs,
					backToBack: !!(t as any).backToBack,
					numPlayersOnCourt: this.numPlayersOnCourt,
					allStarGame: this.allStarGame,
					// The coach's rotation style and rest philosophy (coaching systems, staff/systems.ts applyCoachSystems)
					rotationStyle: (t as any).rotationStyle,
					backToBackCut: (t as any).backToBackCut,
					regulationMinutes: this.numPeriods * this.ga.quarterLength,
					// Playoff series state (set in game/play.ts, common/seriesState.ts)
					seriesUrgency: (t as any).seriesUrgency,
					userControlled,
				},
			);
			for (const [i, p] of t.player.entries()) {
				this.minutesTargets.set(p, targets[i]!);
			}
			// Healthy players first (injured and rested players last), so garbage time and the stars-by-score rule rank the players who
			// can play. Before, with the two best players out only 3 healthy starters counted as starters
			const byValue = t.player.toSorted(
				(a, b) =>
					Number(a.injured) - Number(b.injured) || planValue(b) - planValue(a),
			);
			for (const [rank, p] of byValue.entries()) {
				this.valueRanks.set(p, rank);
			}
		}
	}

	// Realistic Rotations: seconds of regulation played so far (regulation length in overtime)
	elapsedRegulationSeconds() {
		const quarterSeconds = this.rotationQuarterSeconds;
		const period = this.team[0].stat.ptsQtrs.length;
		// Overtime, or an Elam ending (untimed, the clock is Infinity): all of regulation, like overtime. Before, an Elam ending gave
		// -Infinity, so every player with planned minutes looked far ahead of his plan and the end of the bench closed the game
		if (period > this.numPeriods || !Number.isFinite(this.t)) {
			return this.numPeriods * quarterSeconds;
		}
		const t = this.t ?? quarterSeconds;
		return (period - 1) * quarterSeconds + (quarterSeconds - t);
	}

	// Realistic Rotations: after a foul, does he have to sit for a while (rotationPlanner.ts foulTroubleSitUntil)
	onPersonalFoul(p: PlayerGameSim, t: TeamNum) {
		const sitUntil = foulTroubleSitUntil({
			pf: p.stat.pf,
			period: this.team[0].stat.ptsQtrs.length,
			numPeriods: this.numPeriods,
			foulsNeededToFoulOut: this.rotationFoulsToFoulOut,
			quarterSeconds: this.rotationQuarterSeconds,
			elapsed: this.elapsedRegulationSeconds(),
			// Coach Decisions: the coach's own foul-trouble rules (undefined with the setting off)
			ride: this.cd[t]?.ride,
		});
		if (
			sitUntil !== undefined &&
			sitUntil > (this.foulTroubleSitUntil.get(p) ?? -1)
		) {
			this.foulTroubleSitUntil.set(p, sitUntil);
		}
	}

	// Realistic Rotations: the closing lineup of each team, in the last minutes of a close game (undefined otherwise)
	getClosers(): [Set<PlayerGameSim>, Set<PlayerGameSim>] | undefined {
		const quarter = this.team[0].stat.ptsQtrs.length;
		const closingSeconds =
			(CLOSING_SECONDS * this.rotationQuarterSeconds) / 720;
		if (
			this.elamActive ||
			quarter < this.numPeriods ||
			this.t === undefined ||
			this.t > Math.min(closingSeconds, CLOSING_SECONDS) ||
			Math.abs(this.team[0].stat.pts - this.team[1].stat.pts) > CLOSING_MARGIN
		) {
			return undefined;
		}
		// End-of-Game Intelligence: offense/defense substitutions in the last minute (without Realistic Rotations, closers only then)
		const od = this.endgameOd();
		if (!od && !this.realisticRotations) {
			return undefined;
		}
		const foulsNeededToFoulOut = this.ga.foulsNeededToFoulOut;
		return teamNums.map((t) => {
			const candidates = this.team[t].player
				.filter(
					(p) =>
						!p.injured &&
						!this.ejected.has(p) &&
						!(foulsNeededToFoulOut > 0 && p.stat.pf >= foulsNeededToFoulOut) &&
						(this.allStarGame || p.ptModifier > 0),
				)
				.sort(
					(a, b) =>
						b.valueNoPot * (this.allStarGame ? 1 : this.closerPt(b)) -
						a.valueNoPot * (this.allStarGame ? 1 : this.closerPt(a)),
				);
			if (od) {
				return this.pickEndgameClosers(t, candidates);
			}
			// Coach Decisions: the best five for this game (tonight's play counts), not just the best on paper
			if (this.cd[t] && this.cd[t]!.closerForm > 0) {
				return this.pickFormClosers(t, candidates);
			}
			const fitContext = this.closerFitContext(t);
			if (fitContext) {
				return this.pickFitClosers(t, candidates, fitContext);
			}
			return this.breakout
				? this.pickHotClosers(candidates)
				: pickClosers(candidates, this.numPlayersOnCourt);
		}) as [Set<PlayerGameSim>, Set<PlayerGameSim>];
	}

	// Coaching audit L1: closing lineups scored by fit (spacing, rim protection, a ball handler, the other team's size) on top of value.
	// Off by default: on the same rosters it did not win more than the value-only rule (lineupAB.script.test.ts, docs/audit-coaching.md
	// Applied), so only a team object with lineupFit === true (the A/B script) uses it. No random numbers
	closerFitContext(t: TeamNum) {
		if (
			!this.realisticRotations ||
			this.allStarGame ||
			(this.team[t] as any).lineupFit !== true
		) {
			return undefined;
		}
		const other = t === 0 ? 1 : 0;
		return {
			oppSmall: !this.playersOnCourt[other].some((p) => p.pos === "C"),
		};
	}

	// A player's fit attributes for lineup scoring (composites, fixed for the game: computed once)
	lineupFitOf(p: PlayerGameSim): LineupFit {
		let fit = this.lineupFitCache.get(p);
		if (fit === undefined) {
			const c = p.compositeRating;
			fit = {
				three: c.shootingThreePointer ?? 0,
				rim:
					0.5 * (c.blocking ?? 0) + 0.5 * (c.defenseInterior ?? c.defense ?? 0),
				handle: 0.5 * (c.dribbling ?? 0) + 0.5 * (c.passing ?? 0),
			};
			this.lineupFitCache.set(p, fit);
		}
		return fit;
	}

	pickFitClosers(
		t: TeamNum,
		candidates: PlayerGameSim[],
		fitContext: { oppSmall: boolean },
	) {
		const hot = (p: PlayerGameSim) =>
			this.breakout && p.ss !== undefined && p.ss.rf > 0 && hotCloser(p.stat);
		const picked = pickClosers(
			candidates
				.map((p) => ({
					pos: p.pos,
					valueNoPot:
						p.valueNoPot *
						(this.allStarGame ? 1 : this.closerPt(p)) *
						(hot(p) ? 1 + BREAKOUT.closerHot : 1),
					fit: this.lineupFitOf(p),
					p,
				}))
				.sort((a, b) => b.valueNoPot - a.valueNoPot),
			this.numPlayersOnCourt,
			fitContext,
		);
		const closers = new Set<PlayerGameSim>();
		for (const { p } of picked) {
			closers.add(p);
		}
		return closers;
	}

	// Coaching audit A2: the playing time setting in the closing lineup. "-" (and an Injury Depth restriction) no longer keeps a player
	// out of the closing lineup; "0" still does (the candidates already exclude ptModifier 0), "+" and "++" still count
	closerPt(p: PlayerGameSim) {
		return this.realisticRotations ? Math.max(1, p.ptModifier) : p.ptModifier;
	}

	// Coach Decisions: late-game free throws (pickFormClosers): ahead by 1-CD_FT_LEAD with CD_FT_SECONDS or less left, a closer's value
	// is cut by ftSubs x how far his free throw composite is below CD_FT_REF
	// Coach Decisions: the closing lineup by value x tonight's play (game score per minute against the team's, by the coach's game prep),
	// with Breakout nights' hot role players on top. No random numbers
	pickFormClosers(t: TeamNum, candidates: PlayerGameSim[]) {
		const w = this.cd[t]!.closerForm;
		const rate = (p: PlayerGameSim) =>
			helpers.gameScore(p.stat) / (p.stat.min + 6);
		let sum = 0;
		let n = 0;
		for (const p of candidates) {
			if (p.stat.min >= 6) {
				sum += rate(p);
				n += 1;
			}
		}
		const teamRate = n > 0 ? sum / n : 0;
		const hot = (p: PlayerGameSim) =>
			this.breakout && p.ss !== undefined && p.ss.rf > 0 && hotCloser(p.stat);
		// Late-game free throws: ahead in the last 2 minutes (before End-of-Game Intelligence's last-minute substitutions), the other team
		// may foul, so a coach who prepares for it plays his free throw shooters (by his game prep)
		const lead = this.team[t].stat.pts - this.team[t === 0 ? 1 : 0].stat.pts;
		const ftWeight =
			lead >= 1 &&
			lead <= CD_FT_LEAD &&
			this.t !== undefined &&
			this.t <= CD_FT_SECONDS
				? this.cd[t]!.ftSubs
				: 0;
		const scored = candidates
			.map((p) => {
				const form =
					p.stat.min >= 6
						? helpers.bound((rate(p) - teamRate) / 0.25, -1, 1)
						: 0;
				const ft =
					ftWeight > 0
						? 1 -
							ftWeight *
								helpers.bound(
									CD_FT_REF - (p.compositeRating.shootingFT ?? CD_FT_REF),
									0,
									0.4,
								)
						: 1;
				return {
					pos: p.pos,
					valueNoPot:
						p.valueNoPot *
						(this.allStarGame ? 1 : this.closerPt(p)) *
						(1 + w * form) *
						ft *
						(hot(p) ? 1 + BREAKOUT.closerHot : 1),
					p,
				};
			})
			.sort((a, b) => b.valueNoPot - a.valueNoPot);
		const closers = new Set<PlayerGameSim>();
		for (const { p } of pickClosers(scored, this.numPlayersOnCourt)) {
			closers.add(p);
		}
		return closers;
	}

	// Breakout nights (Shot Share Model): a role player who is hot tonight counts as (1 + closerHot) × his value for the closing lineup
	pickHotClosers(candidates: PlayerGameSim[]) {
		const hot = (p: PlayerGameSim) =>
			p.ss !== undefined && p.ss.rf > 0 && hotCloser(p.stat);
		if (!candidates.some(hot)) {
			return pickClosers(candidates, this.numPlayersOnCourt);
		}
		const picked = pickClosers(
			candidates.map((p) => ({
				pos: p.pos,
				valueNoPot: p.valueNoPot * (hot(p) ? 1 + BREAKOUT.closerHot : 1),
				p,
			})),
			this.numPlayersOnCourt,
		);
		const closers = new Set<PlayerGameSim>();
		for (const { p } of picked) {
			closers.add(p);
		}
		return closers;
	}

	// ---- End-of-Game Intelligence (the smartEndgame setting, see endgame.ts). Only called with the setting on ----

	// The coach's game management, -1 to 1 (0 without coaching systems)
	endgameMgmt(t: TeamNum) {
		return this.coachSys
			? helpers.bound((this.cs[t].foulWindow - 27) / 6, -1, 1)
			: 0;
	}

	// Late-game isolations (endgame.ts lateIsoWindow): a go-ahead or tying possession in the last seconds, not when the defense fouls on
	// purpose or with the Elam ending (no clock). No random numbers
	lateIsoPossession(clockFactor: ClockFactor) {
		return (
			this.smartEndgame &&
			clockFactor !== "intentionalFoul" &&
			!this.elamActive &&
			lateIsoWindow(
				this.t,
				this.team[this.o].stat.pts - this.team[this.d].stat.pts,
				this.team[0].stat.ptsQtrs.length >= this.numPeriods,
			)
		);
	}

	// Late-game isolations: ENDGAME.isoKeep of the time the closer (the best scorer on the floor, leaning to those who create their own
	// shot) gets the ball, creates and takes the shot himself (one random number, only in a late-game isolation); otherwise the usual
	// shooter draw
	lateIsoShooter() {
		if (!this.lateIso || Math.random() >= ENDGAME.isoKeep) {
			return undefined;
		}
		let closer: PlayerGameSim | undefined;
		let best = -Infinity;
		// (sim audit 3 #5: down 3, the ball goes to a three-point shooter)
		const down3 =
			this.team[this.d].stat.pts - this.team[this.o].stat.pts === 3
				? ENDGAME.isoDown3Three
				: 0;
		for (const p of this.playersOnCourt[this.o]) {
			const c = p.compositeRating;
			const score =
				c.usage +
				ENDGAME.isoCloserCreation * (c.creation ?? 0) +
				down3 * c.shootingThreePointer;
			if (score > best) {
				best = score;
				closer = p;
			}
		}
		if (closer === undefined) {
			return undefined;
		}
		this.creator = closer;
		this.ssPick = undefined;
		this.ssPickKick = undefined;
		return closer;
	}

	// The last minute of a close game (final period or overtime), when teams substitute for offense and defense at dead balls
	endgameOd() {
		return (
			this.smartEndgame &&
			!this.elamActive &&
			this.nextOffense !== undefined &&
			this.t !== undefined &&
			this.t <= ENDGAME.odSeconds &&
			this.team[0].stat.ptsQtrs.length >= this.numPeriods &&
			Math.abs(this.team[0].stat.pts - this.team[1].stat.pts) <=
				ENDGAME.odMargin
		);
	}

	// The closing lineup for the situation: the team's best players, with the last spots going to free throw shooters (ahead, with the
	// ball), shooters (behind) or defenders and rebounders (on defense). candidates are sorted best first
	pickEndgameClosers(t: TeamNum, candidates: PlayerGameSim[]) {
		const role = endgameRole(
			t === this.nextOffense,
			this.team[t].stat.pts - this.team[t === 0 ? 1 : 0].stat.pts,
		);
		const pool = candidates.slice(0, Math.max(9, this.numPlayersOnCourt));
		// (coaching audit L3: on a defense-only possession a player one foul from fouling out is worth less, so the coach can sub him
		// out for a defender and bring him back on offense)
		const limit = this.ga.foulsNeededToFoulOut;
		const defense = role === "stop" || role === "stopThree";
		const values = endgameValues(
			pool.map(
				(p) =>
					p.valueNoPot *
					(this.allStarGame ? 1 : this.closerPt(p)) *
					(defense && limit > 0 && p.stat.pf >= limit - 1
						? ENDGAME.fiveFoulDefense
						: 1),
			),
			pool.map((p) => endgameRoleScore(role, p.compositeRating)),
			this.endgameMgmt(t),
		);
		const picked = pickClosers(
			pool
				.map((p, i) => ({ pos: p.pos, valueNoPot: values[i]!, p }))
				.sort((a, b) => b.valueNoPot - a.valueNoPot),
			this.numPlayersOnCourt,
		);
		const closers = new Set<PlayerGameSim>();
		for (const { p } of picked) {
			closers.add(p);
		}
		return closers;
	}

	// A timeout is a breather for everyone on the floor
	timeoutBreather() {
		for (const t of teamNums) {
			for (const p of this.playersOnCourt[t]) {
				p.stat.energy = Math.min(1, p.stat.energy + ENDGAME.timeoutRest);
			}
		}
	}

	// ---- Game flow: fatigue, minutes and garbage time (SIM_FIX_FATIGUE, SIM_FIX_GARBAGE). Only called with Game Sim Fixes on ----

	// Fatigue multipliers (1 = fresh) of his defense and his offense, from the stock one: steeper on defense, flatter on offense, the
	// same as the stock one at the league's average fatigue x0 (x0Shot for a shooter's own make)
	defFatigue(fatigue: number) {
		const F = SIM_FIX_FATIGUE;
		const x = 1 - F.def * (1 - fatigue) + (F.def - 1) * F.x0;
		return x > 0 ? x : 0;
	}
	offFatigue(fatigue: number, x0: number = SIM_FIX_FATIGUE.x0) {
		const F = SIM_FIX_FATIGUE;
		const x = 1 - F.off * (1 - fatigue) + (F.off - 1) * x0;
		return x > 0 ? x : 0;
	}

	// The mean (true) ovr of a team's five on the court
	meanOvrOnCourt(t: TeamNum) {
		let s = 0;
		for (let i = 0; i < this.numPlayersOnCourt; i++) {
			s += this.playersOnCourt[t][i]!.ovr ?? 50;
		}
		return s / this.numPlayersOnCourt;
	}

	// Whether his team leads (Game Sim Fixes, the minutes-by-score rule)
	leadingTeamOf(p: PlayerGameSim) {
		const t = this.team[0].player.includes(p) ? 0 : 1;
		return this.team[t].stat.pts > this.team[1 - t]!.stat.pts;
	}

	// In the second half, the stars' minutes plan by the score: more in a close game, fewer in a lopsided one (only the leader's: sim
	// audit rec 2)
	scoreMinutesScale(p: PlayerGameSim, elapsed: number) {
		const F = SIM_FIX_FATIGUE;
		if (elapsed < (this.numPeriods * this.rotationQuarterSeconds) / 2) {
			return 1;
		}
		const rank = this.valueRanks.get(p) ?? Infinity;
		const w = rank < F.starRanks ? 1 : rank < F.starRanks + 2 ? 0.5 : 0;
		if (w === 0) {
			return 1;
		}
		const margin = Math.abs(this.team[0].stat.pts - this.team[1].stat.pts);
		if (margin <= F.closeMargin) {
			return 1 + w * F.close;
		}
		// (sim audit rec 2: only the leading team rests its stars; the trailing team keeps them on plan until garbage time)
		if (margin > F.blowoutFrom && this.leadingTeamOf(p)) {
			return (
				1 -
				w * F.blowout * Math.min(1, (margin - F.blowoutFrom) / F.blowoutSpan)
			);
		}
		return 1;
	}

	// Garbage time: on when the lead is big for the time left, off again only if it shrinks well below that
	updateGarbage() {
		const G = SIM_FIX_GARBAGE;
		const quarter = this.team[0].stat.ptsQtrs.length;
		if (
			this.elamActive ||
			this.overtimes > 0 ||
			quarter > this.numPeriods ||
			!Number.isFinite(this.t)
		) {
			this.garbage = false;
			return false;
		}
		const remaining =
			((this.numPeriods - quarter) * this.ga.quarterLength * 60 + this.t) /
			60 /
			this.gameLengthScale();
		const lead = Math.abs(this.team[0].stat.pts - this.team[1].stat.pts);
		// (coaching audit L2: in the playoffs garbage time comes later and needs a bigger lead)
		const line =
			G.base +
			G.perMin * remaining +
			(this.playoffRotation ? G.playoffExtra : 0);
		if (remaining > (this.playoffRotation ? G.playoffWindow : G.window)) {
			this.garbage = false;
		} else if (this.garbage) {
			if (lead < line - G.exit) {
				this.garbage = false;
			}
		} else if (lead >= line) {
			this.garbage = true;
			this.hadGarbage = true;
		}
		return this.garbage;
	}

	// Garbage time: the starters sit, the deep bench plays
	garbageFactor(p: PlayerGameSim) {
		const G = SIM_FIX_GARBAGE;
		const rank = this.valueRanks.get(p) ?? 0;
		return rank < 5 ? G.starter : rank < 8 ? G.rotation : G.bench;
	}

	// Calibration counters at the end of a game: minutes by value rank, the best player's minutes by the final margin, garbage time
	flowGameDiag() {
		const margin = Math.abs(this.team[0].stat.pts - this.team[1].stat.pts);
		const bucket =
			margin <= 5
				? "0-5"
				: margin <= 10
					? "6-10"
					: margin <= 20
						? "11-20"
						: "21+";
		for (const t of teamNums) {
			for (const p of this.team[t].player) {
				const rank = this.valueRanks.get(p);
				if (rank === undefined || p.injured) {
					continue;
				}
				flowSum(`min_r${rank}`, p.stat.min);
				flowSum(`min2_r${rank}`, p.stat.min * p.stat.min);
				if (rank === 0) {
					flowSum(`starMin_${bucket}`, p.stat.min);
				}
			}
			flowSum("tmo", this.timeoutsUsed[t]);
		}
		flowCount("games");
		if (this.hadGarbage) {
			flowCount("garbageGames");
		}
	}

	// ---- Game flow: coaching adjustments at the breaks (SIM_FIX_ADJUST). Only called with Game Sim Fixes and coaching systems on ----

	coachAdjust(weight: number) {
		const A = SIM_FIX_ADJUST;
		// (the thresholds are for halftime of a regulation game, scaled to how much of it has been played)
		const regulation = this.numPeriods * this.ga.quarterLength * 60;
		const scale =
			regulation > 0
				? Math.max(0.25, this.elapsedRegulationSeconds() / (regulation / 2))
				: 1;
		for (const t of teamNums) {
			const opp: TeamNum = t === 0 ? 1 : 0;
			const cs = this.cs[t];
			const adapt = helpers.bound(cs.adapt ?? 50, 0, 100);
			const skill = helpers.bound(
				((cs.mgmt ?? 50) - 50 + adapt - 50) / 50,
				-1,
				1,
			);
			const amount = (weight * adapt) / 100;
			const good = (1 + skill) / 2;

			// Minutes: the hot hand plays more, a cold one less (Coach Decisions: by his player management)
			if (this.realisticRotations) {
				const hotScale = this.cd[t]?.hotScale ?? 1;
				this.adjustMinutes(
					t,
					amount * good * hotScale,
					scale,
					((weight * (1 + good)) / 2) * hotScale,
				);
			}
			// Coach Decisions: at halftime, a matchup that isn't working is undone (or the one he held back is made)
			if (weight === 1 && this.realisticRotations && this.cd[t]?.halftime) {
				this.halftimeMatchup(t);
			}

			// Matchups: the best fitting defender goes to the opponent's top scorer
			let top: PlayerGameSim | undefined;
			for (const p of this.team[opp].player) {
				if (!top || p.stat.pts > top.stat.pts) {
					top = p;
				}
			}
			if (
				top &&
				top.stat.pts >= A.focusPts * scale &&
				top.stat.pts >= A.focusShare * this.team[opp].stat.pts
			) {
				this.adjFocus[t] = top;
				this.adjFocusW[t] = A.focus * amount * good;
				if (FLOW_DIAG.on) {
					flowCount("adjFocus");
				}
			}

			// Scheme: take away the zone that hurt the most
			const st = this.team[opp].stat;
			const zones = [
				[st.tpa, 3 * st.tp],
				[st.fgaMidRange, 2 * st.fgMidRange],
				[st.fgaAtRim, 2 * st.fgAtRim],
				[st.fgaLowPost, 2 * st.fgLowPost],
			];
			let best = -1;
			let bestExcess = A.zoneMin * scale;
			for (let ti = 0; ti < zones.length; ti++) {
				const [fga, pts] = zones[ti]!;
				const excess = (pts ?? 0) - (fga ?? 0) * A.pps[ti]!;
				if (excess >= bestExcess) {
					best = ti;
					bestExcess = excess;
				}
			}
			if (best >= 0) {
				this.adjZone[t] = best;
				this.adjSel[t] = 1 - A.sel * amount * good;
				this.adjMake[t] = -A.make * amount * skill;
				if (FLOW_DIAG.on) {
					flowCount(`adjZone${best}`);
					flowSum("adjMake", this.adjMake[t]);
				}
			}
		}
		if (this.matchupDefense) {
			this.assignMatchups();
			this.ssVersion += 1;
		}
	}

	// Coach Decisions: trailing at halftime, undo the pregame matchup swap (the starter he benched gets HALFTIME.minutes of the plan back
	// from the one he started), or make the swap he held back when it's going badly. No random numbers
	halftimeMatchup(t: TeamNum) {
		const cd = this.cd[t];
		if (!cd) {
			return;
		}
		const opp: TeamNum = t === 0 ? 1 : 0;
		const margin = this.team[t].stat.pts - this.team[opp].stat.pts;
		let from: PlayerGameSim | undefined;
		let to: PlayerGameSim | undefined;
		const byId = (id: number) => this.team[t].player.find((p) => p.id === id);
		if (cd.swap && cd.swap.kind !== "change" && margin <= -HALFTIME.trail) {
			from = byId(cd.swap.in);
			to = byId(cd.swap.out);
		} else if (!cd.swap && cd.altSwap && margin <= -HALFTIME.trailAlt) {
			from = byId(cd.altSwap.out);
			to = byId(cd.altSwap.in);
		}
		if (!from || !to || from.injured || to.injured) {
			return;
		}
		const a = this.minutesTargets.get(from) ?? 0;
		const b = this.minutesTargets.get(to) ?? 0;
		const move = Math.min(HALFTIME.minutes, a);
		if (move <= 0) {
			return;
		}
		this.minutesTargets.set(from, a - move);
		this.minutesTargets.set(to, b + move);
		if (FLOW_DIAG.on) {
			flowCount("cdHalftime");
		}
	}

	// A coach's minutes adjustment (k: how far, 0-1): the hot hand's plan goes up, a cold shooter's down, the rest of the rotation
	// evens it out. Breakout nights (Shot Share Model): a hot bench player's goes up benchK × benchHotMin more, unless it's a blowout
	adjustMinutes(t: TeamNum, k: number, scale: number, benchK: number = 0) {
		const A = SIM_FIX_ADJUST;
		const B = BREAKOUT;
		if (k <= 0) {
			return;
		}
		const benchRide =
			this.breakout &&
			Math.abs(this.team[0].stat.pts - this.team[1].stat.pts) < B.benchBlowout;
		let change = 0;
		const moved = new Set<PlayerGameSim>();
		for (const p of this.team[t].player) {
			const target = this.minutesTargets.get(p) ?? 0;
			if (target <= 0 || p.injured) {
				continue;
			}
			if (!this.minutesPlan0.has(p)) {
				this.minutesPlan0.set(p, target);
			}
			const fga = p.stat.fga;
			const eff = p.stat.pts / Math.max(1, fga + 0.44 * p.stat.fta);
			let delta = 0;
			let maxShift = A.maxShift;
			if (
				fga >= A.hotFga * scale &&
				eff >= A.hotEff &&
				p.stat.pts >= A.hotPts * scale
			) {
				delta = A.hotMin * k;
				if (benchRide && p.stat.gs === 0) {
					delta += B.benchHotMin * benchK;
					maxShift = B.benchMaxShift;
					if (FLOW_DIAG.on) {
						flowCount("brkBenchMin");
					}
				}
			} else if (fga >= A.coldFga * scale && eff <= A.coldEff) {
				delta = -A.coldMin * k;
			}
			if (delta !== 0) {
				const plan0 = this.minutesPlan0.get(p)!;
				const next = helpers.bound(
					target + delta,
					Math.max(0, plan0 - A.maxShift),
					plan0 + maxShift,
				);
				change += next - target;
				this.minutesTargets.set(p, next);
				moved.add(p);
				if (FLOW_DIAG.on) {
					flowCount(delta > 0 ? "adjHot" : "adjCold");
				}
			}
		}
		if (change === 0) {
			return;
		}
		// The others give (or take) the difference, by their planned minutes
		let sum = 0;
		for (const p of this.team[t].player) {
			const target = this.minutesTargets.get(p) ?? 0;
			if (target > 0 && !moved.has(p) && !p.injured) {
				sum += target;
			}
		}
		if (sum <= 0) {
			return;
		}
		for (const p of this.team[t].player) {
			const target = this.minutesTargets.get(p) ?? 0;
			if (target > 0 && !moved.has(p) && !p.injured) {
				this.minutesTargets.set(
					p,
					Math.max(0, target - (change * target) / sum),
				);
			}
		}
	}

	// ---- Game flow: runs, momentum and timeouts (SIM_FIX_RUNS). Only called with Game Sim Fixes and End-of-Game Intelligence on ----

	// Any timeout (and a new period) ends every run
	clearRuns() {
		this.runLogTeam.length = 0;
		this.runLogPts.length = 0;
		this.momentum = 0;
	}

	// The most team t has outscored the other team by, over the scoring since the last timeout, while the other team scored at most
	// SIM_FIX_RUNS.maxOwn (an 8-0 or a 10-2 run is 8)
	runNet(t: TeamNum) {
		const maxOwn = SIM_FIX_RUNS.maxOwn;
		let mine = 0;
		let theirs = 0;
		let best = 0;
		for (let i = this.runLogTeam.length - 1; i >= 0; i--) {
			if (this.runLogTeam[i] === t) {
				mine += this.runLogPts[i]!;
			} else {
				theirs += this.runLogPts[i]!;
				if (theirs > maxOwn) {
					break;
				}
			}
			if (mine - theirs > best) {
				best = mine - theirs;
			}
		}
		return best;
	}

	// The run (net points) that makes team t's coach call a timeout: quicker for a quick trigger and for a good game manager
	runTimeoutNet(t: TeamNum) {
		const R = SIM_FIX_RUNS;
		const cs = this.cs[t];
		const dial = this.coachSys ? (cs.timeoutDial ?? 0) : 0;
		const mgmt = this.coachSys
			? helpers.bound(((cs.mgmt ?? 50) - 50) / 25, -1, 1)
			: 0;
		// (the timeouts he can't take into the final period are spent more readily in the period before it)
		const period = this.team[0].stat.ptsQtrs.length;
		const spare =
			period === this.numPeriods - 1 &&
			this.earlyTimeouts[t] > ENDGAME.maxFinalPeriod
				? R.spare
				: 0;
		return helpers.bound(
			Math.round(R.net - R.dial * dial - R.mgmt * mgmt) - spare,
			R.minNet - spare,
			R.maxNet,
		);
	}

	// Team t's momentum: its run, fading with each of its possessions since its last basket
	momentumOf(t: TeamNum) {
		const R = SIM_FIX_RUNS;
		const net = this.runNet(t);
		if (net < R.momStart) {
			return 0;
		}
		const since = Math.max(0, (this.possCount - this.lastScorePoss[t] - 2) / 2);
		return (
			R.momBump *
			Math.min(1, (net - R.momStart) / R.momSpan) *
			R.momDecay ** since
		);
	}

	// Late in a close game, a breather for a tired five: one of the team's early timeouts at a dead ball, with the ball
	maybeRestTimeout(): PossessionOutcome | undefined {
		const R = SIM_FIX_RUNS;
		const o = this.o;
		if (
			this.earlyTimeouts[o] <= 0 ||
			this.overtimes > 0 ||
			this.team[0].stat.ptsQtrs.length < this.numPeriods ||
			this.t > R.restSeconds * this.gameLengthScale() ||
			this.t <= ENDGAME.noRunTimeoutSeconds ||
			Math.abs(this.team[0].stat.pts - this.team[1].stat.pts) > R.restMargin ||
			(this.prevPossessionOutcome !== "fg" &&
				this.prevPossessionOutcome !== "ft")
		) {
			return;
		}
		let energy = 0;
		for (const p of this.playersOnCourt[o]) {
			energy += p.stat.energy;
		}
		energy /= Math.max(1, this.playersOnCourt[o].length);
		if (energy >= R.restEnergy) {
			return;
		}
		this.earlyTimeouts[o] -= 1;
		this.clearRuns();
		this.timeoutsUsed[o] += 1;
		this.freshTimeout = true;
		if (FLOW_DIAG.on) {
			flowCount("restTimeouts");
		}
		this.runTimeoutNow = true;
		this.isClockRunning = false;
		this.timeoutBreather();
		this.playByPlay.logEvent({
			type: "timeout",
			clock: this.t,
			t: o,
			numLeft: this.earlyTimeouts[o] + this.timeouts[o],
			advancesBall: false,
		});
		return "timeout";
	}

	// Game flow: a mandatory timeout at the first dead ball after a mark (SIM_FIX_RUNS.mediaMarks) in a regulation period, unless a timeout
	// was taken since the mark. No random numbers
	maybeMediaTimeout(): PossessionOutcome | undefined {
		const period = this.team[0].stat.ptsQtrs.length;
		if (this.overtimes > 0 || this.elamActive || period > this.numPeriods) {
			return;
		}
		const used = this.timeoutsUsed[0] + this.timeoutsUsed[1];
		const scale = this.ga.quarterLength / 12;
		const marks =
			period % 2 === 1 && period < this.numPeriods
				? [SIM_FIX_RUNS.mediaMarkOdd, ...SIM_FIX_RUNS.mediaMarks]
				: SIM_FIX_RUNS.mediaMarks;
		for (const mark of marks) {
			if (this.t > mark * scale || this.t <= ENDGAME.noRunTimeoutSeconds) {
				continue;
			}
			const key = `${period}:${mark}`;
			const state = this.mediaState.get(key);
			if (state === undefined) {
				this.mediaState.set(key, used);
				continue;
			}
			if (state < 0) {
				continue;
			}
			if (used > state) {
				this.mediaState.set(key, -1);
				continue;
			}
			if (
				this.prevPossessionOutcome !== "fg" &&
				this.prevPossessionOutcome !== "ft"
			) {
				continue;
			}
			this.mediaState.set(key, -1);
			const o = this.o;
			this.clearRuns();
			this.timeoutsUsed[o] += 1;
			this.freshTimeout = true;
			if (FLOW_DIAG.on) {
				flowCount("mediaTimeouts");
			}
			this.runTimeoutNow = true;
			this.isClockRunning = false;
			this.timeoutBreather();
			this.playByPlay.logEvent({
				type: "timeout",
				clock: this.t,
				t: o,
				numLeft: this.earlyTimeouts[o] + this.timeouts[o],
				advancesBall: false,
			});
			return "timeout";
		}
		return;
	}

	// At the start of a possession: the team with the ball stops the other team's run with a timeout
	maybeRunTimeout(): PossessionOutcome | undefined {
		const o = this.o;
		const quick = this.coachSys ? this.cs[o].burnTimeout : undefined;
		if (this.flowRuns) {
			const media = this.maybeMediaTimeout();
			if (media) {
				return media;
			}
			// Game flow: a run of 8-0 or 10-2 (by the coach), or late in a close game a breather for a tired five
			if (this.elamActive || this.garbage) {
				return;
			}
			if (this.runNet(this.d) < this.runTimeoutNet(o)) {
				return this.maybeRestTimeout();
			}
		} else if (
			this.elamActive ||
			this.scoringRun[this.d] < runTimeoutThreshold(quick)
		) {
			return;
		}
		const finalPeriod = this.team[0].stat.ptsQtrs.length >= this.numPeriods;
		if (
			finalPeriod &&
			Math.abs(this.team[0].stat.pts - this.team[1].stat.pts) >
				ENDGAME.runMaxMargin
		) {
			return;
		}
		const source = runTimeoutSource({
			early: this.earlyTimeouts[o],
			late: this.timeouts[o],
			finalPeriod,
			overtime: this.overtimes > 0,
			t: this.t,
			quickTrigger: quick,
		});
		if (!source) {
			return;
		}
		if (source === "early") {
			this.earlyTimeouts[o] -= 1;
		} else {
			this.timeouts[o] -= 1;
			this.logTimeouts();
		}
		this.scoringRun[this.d] = 0;
		if (this.flowRuns) {
			this.clearRuns();
			this.timeoutsUsed[o] += 1;
			this.freshTimeout = true;
			if (FLOW_DIAG.on) {
				flowCount("runTimeouts");
			}
		}
		this.runTimeoutNow = true;
		this.endgameCounts.runTimeouts += 1;
		this.isClockRunning = false;
		this.timeoutBreather();
		this.playByPlay.logEvent({
			type: "timeout",
			clock: this.t,
			t: o,
			numLeft: this.earlyTimeouts[o] + this.timeouts[o],
			advancesBall: false,
		});
		return "timeout";
	}

	// Up 3 on defense with a few seconds left: foul before a three can go up (each coach either does it or not, more often the good
	// game managers; decided with one random number the first time it comes up)
	shouldFoulUpThree() {
		if (this.elamActive || this.team[0].stat.ptsQtrs.length < this.numPeriods) {
			return false;
		}
		const prob = upThreeFoulProb(this.t, this.endgameMgmt(this.d));
		if (prob <= 0) {
			return false;
		}
		let coach = this.up3Coach[this.d];
		if (coach === undefined) {
			coach = Math.random() < prob;
			this.up3Coach[this.d] = coach;
		}
		if (coach) {
			this.endgameCounts.up3Fouls += 1;
		}
		return coach;
	}

	// End-of-Game Intelligence: a foul to give at the end of a period (see endgame.ts foulToGiveProb), the offense holding for the last
	// shot. Once a period per team; draws random numbers only inside the window with a foul to give
	shouldFoulToGive() {
		const period = this.team[0].stat.ptsQtrs.length;
		if (
			this.ftgPeriod[this.d] === period ||
			// (one-and-one setting: it would be a free throw foul)
			(this.oneAndOneFouls !== undefined &&
				this.overtimes === 0 &&
				this.oneAndOneFouls - this.foulsThisQuarter[this.d] <= 1)
		) {
			return false;
		}
		const prob = foulToGiveProb({
			t: this.t,
			foulsUntilBonus: this.getNumFoulsUntilBonus(),
			defLead: this.team[this.d].stat.pts - this.team[this.o].stat.pts,
			finalPeriod: period >= this.numPeriods,
			mgmt: this.endgameMgmt(this.d),
		});
		if (prob <= 0) {
			return false;
		}
		// (decided once: a coach who passes on it doesn't change his mind a possession later)
		this.ftgPeriod[this.d] = period;
		if (Math.random() >= prob) {
			return false;
		}
		this.endgameCounts.foulsToGive += 1;
		if (FLOW_DIAG.on) {
			flowCount("foulToGive");
		}
		this.ftgAt = foulToGiveTime(this.t, Math.random());
		return true;
	}

	// Who the defense fouls on purpose: the worst free throw shooter it can get to (one random number, like the pick it replaces)
	pickFoulTarget() {
		const players = this.playersOnCourt[this.o];
		const weights = this.ratingArray("usage", this.o, 1, this.ratingArrayCache);
		const ftProbs = [];
		for (let i = 0; i < this.numPlayersOnCourt; i++) {
			ftProbs.push(this.freeThrowProb(this.o, players[i]!));
		}
		foulTargetWeights(weights, ftProbs, this.endgameMgmt(this.d), weights);
		let sum = 0;
		for (const w of weights) {
			sum += w;
		}
		const rand = Math.random() * sum;
		let runningSum = 0;
		for (let i = 0; i < this.numPlayersOnCourt; i++) {
			runningSum += weights[i]!;
			if (rand < runningSum) {
				return players[i]!;
			}
		}
		return players[0]!;
	}

	// Shot Share Model: a player's constants for the game
	shotShareState(p: PlayerGameSim): ShotShareState {
		const S = SHOT_SHARE;
		const cr = p.compositeRating;
		const ability = scoringAbility(cr.usage);
		const e = p.traitEffects;
		const z = (
			key: "ego" | "competitiveness" | "roleAcceptance" | "consistency",
		) => (e && !e.neutral ? traitZ(e.scores[key]) : 0);
		const zEgo = z("ego");
		const zRole = z("roleAcceptance");
		const zCons = z("consistency");
		const threat = cr.spacingThreat ?? cr.shootingThreePointer ?? 0.5;
		const sag = sagOf(threat);
		const plan = shotPlanMult(p.shotPlan);
		return {
			ability,
			fixed:
				plan *
				(p.shotDrift ?? 1) *
				(1 + S.ego * Math.max(0, -zEgo) * ability) *
				(1 - S.sagPass * sag),
			plan,
			compete: 1 + S.compete * z("competitiveness"),
			roleForce: 1 + S.roleForce * Math.max(0, -zRole),
			roleForceMake: S.roleForceMake * Math.max(0, -zRole),
			sag,
			hotBoost: 1 + S.hot * (1 - S.hotCons * zCons),
			hotAfter: zCons < -S.streakyZ ? S.hotAfterStreaky : S.hotAfter,
			threat,
			streak: 0,
			hot: 0,
			rf: 0,
			hotPossN: S.hotPoss,
			cold: 0,
			nightMake: 0,
		};
	}

	// Breakout nights (breakout.ts): each player's role factor, usage form, career night, openings and hot hand for the game. No draws
	// from Math.random (his form draw is a stream seeded by the game and the player)
	breakoutSetup() {
		const B = BREAKOUT;
		const S = SHOT_SHARE;
		for (const t of teamNums) {
			const players = this.team[t].player;
			const ranks = usageRanks(
				players.map((p) => ({
					p,
					valueNoPot: p.valueNoPot,
					injured: p.injured,
					usage: p.compositeRating.usage,
				})),
			);
			const out = startersOut(players);
			const def = oppDefense(this.team[t === 0 ? 1 : 0].player);
			if (FLOW_DIAG.on) {
				flowSum("brkPerim", def.perim);
				flowSum("brkInt", def.int);
			}
			for (const [{ p }, rank] of ranks) {
				const s = p.ss;
				if (!s) {
					continue;
				}
				const rf = roleFactor(rank);
				s.rf = rf;
				const draw = formDraw(this.id, p.id);
				let form = usageForm(rf, p.gameZ, draw.z);
				if (isCareerNight(rf, draw.u)) {
					form *= B.careerUsage;
					s.nightMake = B.careerMake;
					if (FLOW_DIAG.on) {
						flowCount("brkCareer");
					}
				}
				const cr = p.compositeRating;
				form *=
					injuryOpening(rf, out) *
					matchupOpening(
						rf,
						s.threat,
						cr.shootingAtRimMake ?? cr.shootingAtRim ?? 0,
						def,
					);
				s.fixed *= form;
				s.hotBoost = 1 + (s.hotBoost - 1) * (1 + (B.hotRole * rf) / S.hot);
				s.hotPossN = S.hotPoss + Math.round(B.hotPossRole * rf);
			}
		}
	}

	// Shot Share Model (with Breakout nights): a miss ends a star's hot hand, a role player's after coldMisses straight
	ssMiss(s: ShotShareState) {
		s.streak = 0;
		if (s.rf > 0 && s.hot > 0) {
			s.cold += 1;
			if (s.cold < BREAKOUT.coldMisses) {
				return;
			}
		}
		s.hot = 0;
		s.cold = 0;
	}

	// Shot Share Model: team t's roles in its five (by usage composite times game plan), its best creator and, with Matchup Defense, the
	// mismatch hunting and lockdown multipliers, worked out again when the lineups change
	ssRefreshLineup(t: TeamNum) {
		if (this.ssLineupVersion[t] === this.ssVersion) {
			return;
		}
		this.ssLineupVersion[t] = this.ssVersion;
		const S = SHOT_SHARE;
		const n = this.numPlayersOnCourt;
		const players = this.playersOnCourt[t];
		const tier = this.ssTier[t];
		tier.length = n;
		let creator = 0;
		for (let i = 0; i < n; i++) {
			const p = players[i]!;
			const key = p.compositeRating.usage * (p.ss?.plan ?? 1);
			let rank = 0;
			for (let j = 0; j < n; j++) {
				if (j === i) {
					continue;
				}
				const q = players[j]!;
				const keyQ = q.compositeRating.usage * (q.ss?.plan ?? 1);
				if (keyQ > key || (keyQ === key && j < i)) {
					rank += 1;
				}
			}
			tier[i] = Math.min(rank, S.tier.length - 1);
			const c = this.spacingCreation
				? (p.compositeRating.creation ?? 0)
				: p.compositeRating.usage;
			const best = this.spacingCreation
				? (players[creator]!.compositeRating.creation ?? 0)
				: players[creator]!.compositeRating.usage;
			if (c > best) {
				creator = i;
			}
		}
		this.ssCreator[t] = creator;

		const hunt = this.ssHunt[t];
		hunt.length = n;
		for (let i = 0; i < n; i++) {
			hunt[i] = 1;
		}
		if (this.matchupDefense) {
			const d: TeamNum = t === 0 ? 1 : 0;
			const defense = this.playersOnCourt[d];
			const switching = this.isSwitching(d);
			const sizeWeight = switching ? MATCHUP.switchSizeWeight : 1;
			let bestGap = S.huntMin;
			let bestIdx = -1;
			for (let j = 0; j < n; j++) {
				const a = players[j]!;
				const defender = defense[this.guards[d][j] ?? j];
				if (!defender) {
					continue;
				}
				let mean = 0;
				for (const q of defense) {
					mean += defenderFit(q, a, sizeWeight);
				}
				mean /= defense.length;
				const fit = defenderFit(defender, a, sizeWeight);
				const relief = mismatchScale(
					defender,
					switching,
					this.teamVersatility[d],
				);
				// (Game flow: the post mismatches a switch leaves, see postMismatchFlow)
				const gap =
					mean -
					fit +
					0.25 *
						(this.contestOn
							? this.postMismatchFlow(a, defender, d, switching) +
								relief * driveMismatch(a, defender)
							: relief *
								(postMismatch(a, defender) + driveMismatch(a, defender)));
				if (gap > bestGap) {
					bestGap = gap;
					bestIdx = j;
				}
				// An elite defender takes some of his man's shots away
				if (fit > S.lockRef) {
					hunt[j] =
						1 - Math.min(S.lock, (S.lock * (fit - S.lockRef)) / S.lockScale);
				}
			}
			if (bestIdx >= 0) {
				hunt[bestIdx] =
					hunt[bestIdx]! *
					(1 + S.hunt * Math.min(1, (bestGap - S.huntMin) / S.huntScale));
			}
		}
	}

	// Shot Share Model: the weights of team t's shooter draw (in this.ssW, by court index), with what the coach, fatigue, shot discipline, the
	// game plan and the role contributed (ssCoach ... ssRole) and each one's scoring ability (ssAbility)
	shotShareWeights(t: TeamNum) {
		this.ssRefreshLineup(t);
		const S = SHOT_SHARE;
		const n = this.numPlayersOnCourt;
		const players = this.playersOnCourt[t];
		const lateGame = this.isLateGame();
		const cs = this.cs[t];
		const coachMult = this.coachSys
			? cs.usage * (this.isClutchTime() ? cs.clutchUsage : 1)
			: 1;
		const power = S.power * coachMult * this.clutchUsageMult();
		const close = this.traitsOn && this.closeGame();
		const late = this.ssLate;
		const tier = this.ssTier[t];
		const hunt = this.ssHunt[t];
		const creator = this.ssCreator[t];
		const w = this.ssW;
		for (let i = 0; i < n; i++) {
			const p = players[i]!;
			const s = p.ss!;
			const fatigue = this.fatigueLate(p.stat.energy, lateGame);
			const x = p.compositeRating.usage * fatigue;
			let v = x ** power;
			this.ssFatigue[i] = fatigue ** power;
			this.ssCoach[i] = coachMult === 1 ? 1 : x ** (power - power / coachMult);
			const discipline =
				this.traitsOn && p.traitEffects
					? this.traitPickWeight("usage", p, t)
					: 1;
			this.ssDiscipline[i] = discipline;
			const rank = tier[i]!;
			const role =
				(rank === 0
					? S.tier[0]! + S.firstAbility * (s.ability - 0.5)
					: S.tier[rank]!) *
				(rank >= 3 ? s.roleForce : 1) *
				(this.bigGame && p.stat.gs === 0 ? S.playoffBench : 1) *
				// The defense keys on a hot bench player (core sim, breakout.ts)
				benchCool(p.stat.gs, p.stat.pts);
			this.ssRole[i] = role;
			this.ssPlan[i] = s.plan;
			const huntMult = hunt[i]!;
			v *= discipline * role * s.fixed * huntMult;
			if (close) {
				v *= s.compete;
			}
			const hotMult = s.hot > 0 ? s.hotBoost : 1;
			let lateMult = 1;
			if (late) {
				if (i === creator) {
					lateMult *= 1 + S.lateCreator;
				}
				if (rank === 0) {
					lateMult *= 1 + S.lateFirst;
				}
			}
			v *= hotMult * lateMult;
			this.ssBoostLate[i] = lateMult;
			this.ssBoostHot[i] = hotMult;
			this.ssBoostHunt[i] = huntMult > 1 ? huntMult : 1;
			w[i] = v;
			this.ssAbility[i] = s.ability;
		}
		kneeAndFloor(w, this.ssAbility, n);
		return w;
	}

	// Shot Share Model: the shooter draw. One random number, as in the stock draw: the double team takes the end of the star's part of it
	// and gives it to a teammate
	pickShooterShotShare() {
		const t = this.o;
		const n = this.numPlayersOnCourt;
		const players = this.playersOnCourt[t];
		const w = this.shotShareWeights(t);
		let total = 0;
		let star = 0;
		for (let i = 0; i < n; i++) {
			total += w[i]!;
			this.ssPre[i] = w[i]!;
			if (w[i]! > w[star]!) {
				star = i;
			}
		}
		const dbl =
			this.matchupDefense && total > 0 ? doubleTeamProb(w[star]! / total) : 0;
		if (this.matchupDefense) {
			this.attentionCap(w, SHOT_SHARE.attnShare, SHOT_SHARE.attnExcess);
		}
		// Star & Clutch Calibration (sim audit 3, second pass): a hot night draws the double teams, fewer shots for him
		if (this.starClutchCal) {
			for (let i = 0; i < n; i++) {
				const pts = players[i]!.stat.pts;
				if (pts > STAR.hotFrom) {
					w[i] =
						w[i]! *
						(1 -
							STAR.hotUsage * Math.min(1, (pts - STAR.hotFrom) / STAR.hotSpan));
				}
			}
		}
		let sum = 0;
		for (let i = 0; i < n; i++) {
			sum += w[i]!;
		}

		if (FLOW_DIAG.on && sum > 0) {
			let starters = 0;
			for (let i = 0; i < n; i++) {
				if (players[i]!.stat.gs > 0) {
					starters += 1;
				}
			}
			const k = `bench:${this.bigGame ? "po" : "rs"}:${starters}`;
			for (let i = 0; i < n; i++) {
				if (players[i]!.stat.gs === 0) {
					flowCount(`${k}:n`);
					flowCount(`${k}:share`, w[i]! / sum);
					flowCount(`${k}:tier${this.ssTier[t][i]}`);
				}
			}
		}
		let picked = 0;
		let kick: PlayerGameSim | undefined;
		// Where in his part of the draw the random number fell, 0 to 1 (for the shot diet)
		let u = 0;
		if (sum > 0) {
			const rand = Math.random() * sum;
			let runningSum = 0;
			picked = n - 1;
			for (let i = 0; i < n; i++) {
				runningSum += w[i]!;
				if (rand < runningSum) {
					picked = i;
					break;
				}
			}
			const start = runningSum - w[picked]!;
			u = w[picked]! > 0 ? (rand - start) / w[picked]! : 0;
			if (picked === star && dbl > 0 && n > 1) {
				const cut = start + (1 - dbl) * w[star]!;
				u = (rand - start) / ((1 - dbl) * w[star]!);
				if (rand >= cut) {
					// The open man: by his weight, leaning to shooters
					const u = (rand - cut) / (dbl * w[star]!);
					let kickTotal = 0;
					for (let i = 0; i < n; i++) {
						const k =
							i === star
								? 0
								: w[i]! * (1 + SHOT_SHARE.kickThreat * players[i]!.ss!.threat);
						this.ssKickW[i] = k;
						kickTotal += k;
					}
					if (kickTotal > 0) {
						const target = u * kickTotal;
						let running = 0;
						let j = star === 0 ? 1 : 0;
						for (let i = 0; i < n; i++) {
							running += this.ssKickW[i]!;
							if (target < running) {
								j = i;
								break;
							}
						}
						if (j !== star) {
							kick = players[star];
							picked = j;
						}
					}
				}
			}
		} else {
			picked = Math.floor(Math.random() * n);
		}

		const p = players[picked]!;
		this.ssPick = p;
		this.ssPickKick = kick;
		// The shot came from a boost when the random number fell in the part of his weight the boost added: the last (1 - 1 / boost) of it,
		// split as late clock, hot hand, mismatch hunting
		let source = SD.normal;
		if (kick !== undefined) {
			source = SD.kick;
		} else {
			const hunt = this.ssBoostHunt[picked]!;
			const hot = this.ssBoostHot[picked]! * hunt;
			const late = this.ssBoostLate[picked]! * hot;
			if (u >= 1 / hunt) {
				source = SD.hunt;
			} else if (u >= 1 / hot) {
				source = SD.hot;
			} else if (u >= 1 / late) {
				source = SD.late;
			}
		}
		this.ssPickSource = source;
		// What each modifier did to his share of the draw (attention: the cap and the double team)
		if (this.adv) {
			const mods = this.ssPickMods;
			mods[0] = shareEffect(this.ssPre, this.ssCoach, picked, n);
			mods[1] = shareEffect(this.ssPre, this.ssFatigue, picked, n);
			mods[2] = shareEffect(this.ssPre, this.ssDiscipline, picked, n);
			mods[3] =
				(this.ssPre[picked]! > 0 ? w[picked]! / this.ssPre[picked]! : 1) *
				(total > 0 ? total / sum : 1) *
				(picked === star ? 1 - dbl : 1);
			mods[4] = shareEffect(this.ssPre, this.ssPlan, picked, n);
			mods[5] = shareEffect(this.ssPre, this.ssRole, picked, n);
		}

		// The hot hand cools down with each of his team's shooter draws
		for (let i = 0; i < n; i++) {
			const q = players[i]!.ss!;
			if (q.hot > 0) {
				q.hot -= 1;
				if (q.hot === 0) {
					q.streak = 0;
				}
			}
		}
		return p;
	}

	// Shot Share Model: the doubled star, if p's shot is his kick-out
	ssKickFor(p: PlayerGameSim) {
		return this.ssPickKick !== undefined && p === this.ssPick
			? this.ssPickKick
			: undefined;
	}

	// Shot Share Model: the multiplier on the three-point draw (spacing sag, kick-outs and catch-and-shoot role players)
	ssThreeTilt(p: PlayerGameSim, selfCreated: boolean) {
		const s = p.ss;
		if (!s) {
			return 1;
		}
		let tilt = SHOT_SHARE.threeCal * (1 - SHOT_SHARE.sagThree * s.sag);
		if (this.ssKickFor(p) !== undefined) {
			tilt *= SHOT_SHARE.kickThree;
		} else {
			const i = this.playersOnCourt[this.o].indexOf(p);
			const rank = i >= 0 ? (this.ssTier[this.o][i] ?? 2) : 2;
			if (rank >= 3) {
				if (!selfCreated) {
					tilt *= SHOT_SHARE.roleThree;
				}
			} else if (rank === 0) {
				tilt *= SHOT_SHARE.optionThree;
			}
		}
		return tilt;
	}

	// Shot Share Model: make probability taken off a forced late-clock shot (not the creator's or the 1st option's) and a role player's
	// forced shot (low role acceptance)
	ssMakeDelta(p: PlayerGameSim) {
		const s = p.ss;
		if (!s) {
			return 0;
		}
		const t = this.o;
		const i = this.playersOnCourt[t].indexOf(p);
		if (i < 0) {
			return -SHOT_SHARE.makeCal;
		}
		const five = this.playersOnCourt[t];
		let fiveMean = 0;
		for (const q of five) {
			fiveMean += q.ss?.ability ?? 0;
		}
		fiveMean /= five.length;
		let delta = -SHOT_SHARE.makeCal - starMakeDelta(s.ability, fiveMean);
		if (this.ssLate && i !== this.ssCreator[t] && this.ssTier[t][i] !== 0) {
			delta += SHOT_SHARE.lateForced;
		}
		if ((this.ssTier[t][i] ?? 0) >= 3) {
			delta += s.roleForceMake;
		}
		// Breakout nights: his career night, and the calibration
		return delta - s.nightMake + (this.breakout ? BREAKOUT.makeCal : 0);
	}

	// Shot Share Model: the shot diet (Advanced Tracking Stats): where this shot came from and, for the shooter draw, what moved his share
	ssRecordShot(p: PlayerGameSim, putBack: boolean, tipIn: boolean) {
		const a = this.adv!.arr.get(p);
		if (!a) {
			return;
		}
		if (putBack) {
			a[SD.putback]! += 1;
			this.ssLastShot = SD.putback;
			return;
		}
		if (tipIn || p !== this.ssPick) {
			a[SD.normal]! += 1;
			this.ssLastShot = SD.normal;
			return;
		}
		let source = this.ssPickSource;
		if (source === SD.normal && this.spacingCreation && this.creator === p) {
			source = SD.created;
		}
		a[source]! += 1;
		this.ssLastShot = source;
		a[SD.draws]! += 1;
		const mods = this.ssPickMods;
		a[SD.coach]! += Math.round(1000 * mods[0]!);
		a[SD.fatigue]! += Math.round(1000 * mods[1]!);
		a[SD.discipline]! += Math.round(1000 * mods[2]!);
		a[SD.attention]! += Math.round(1000 * mods[3]!);
		a[SD.plan]! += Math.round(1000 * mods[4]!);
		a[SD.role]! += Math.round(1000 * mods[5]!);
		this.ssPick = undefined;
	}

	// Offense audit U1: a missed shot that drew a foul is not a field goal attempt, so it leaves the shot diet (which then sums to FGA)
	ssUndoShot(p: PlayerGameSim) {
		const source = this.ssLastShot;
		this.ssLastShot = undefined;
		const a = source === undefined ? undefined : this.adv?.arr.get(p);
		if (a && source !== undefined && a[source]! > 0) {
			a[source]! -= 1;
		}
	}

	// The shooter of the possession: by usage, or when the defense fouls on purpose, its target
	pickShooter(clockFactor: ClockFactor) {
		if (this.smartEndgame && clockFactor === "intentionalFoul") {
			this.attentionShooter = undefined;
			this.ssPick = undefined;
			this.ssPickKick = undefined;
			return this.pickFoulTarget();
		}
		const p =
			this.lateIsoShooter() ??
			(this.shotShare
				? this.pickShooterShotShare()
				: this.pickPlayer("usage", this.o, this.usagePower(), undefined, true));
		if (this.matchupDefense) {
			this.attentionShooter = p;
			this.attentionShooterShare =
				this.attentionShares[this.playersOnCourt[this.o].indexOf(p)] ?? 0;
			if (this.starClutchCal) {
				// Star & Clutch Calibration: the five's expected attention loss per shot, given back to all of its shots. The attention grows
				// with how much better than the defense he is (sim audit rec 5: starGapMult)
				const defOvr = this.meanOvrOnCourt(this.d);
				let load = 0;
				this.attentionGapMult = 1;
				for (let i = 0; i < this.numPlayersOnCourt; i++) {
					const share = this.attentionShares[i] ?? 0;
					if (share > STAR.ref) {
						const q = this.playersOnCourt[this.o][i]!;
						const gm = starGapMult(q.ovr ?? 50, defOvr);
						if (q === p) {
							this.attentionGapMult = gm;
						}
						// (the give-back counts his attention without the gap multiplier: with it the give-back ran above the penalty taken, since
						// only the drawn shooter's own shots pay it, and raised league scoring)
						load += share * (share - STAR.ref);
					}
				}
				this.starGive = STAR.give * STAR.make * load;
				this.starGiveTeam = this.o;
			}
		}
		return p;
	}

	// The stock possession model: shoot early for a 2-for-1 (the realistic model plans it itself; the stock model already holds for
	// the last shot). dt is when the shot would go up otherwise
	endgameShotTime(dt: number) {
		if (
			Math.random() <
			ENDGAME.twoForOneProb + ENDGAME.clockMgmt * this.endgameMgmt(this.o)
		) {
			const target = this.t - uniform(29, 35);
			if (target >= 0.5) {
				return Math.min(dt, target);
			}
		}
		return dt;
	}

	// Realistic Rotations: how much more or less he is wanted on the court than his value and fatigue say (not in blowouts)
	rotationFactor(
		p: PlayerGameSim,
		foulLimit: number,
		elapsed: number,
		closers: Set<PlayerGameSim> | undefined,
	) {
		let factor = 1;
		const sitUntil = this.foulTroubleSitUntil.get(p);
		const rulesApply = this.numPeriods >= 1 && this.rotationFoulsToFoulOut >= 5;
		if (rulesApply) {
			if (
				sitUntil !== undefined &&
				sitUntil > elapsed &&
				this.overtimes === 0 &&
				!this.elamActive
			) {
				// Sitting: his minutes plan doesn't bring him back early, but he can still close a game
				return FOUL_TROUBLE_SIT_FACTOR * (closers?.has(p) ? CLOSER_FACTOR : 1);
			}
		} else {
			factor *= this.getFoulTroubleFactor(p, foulLimit);
		}

		if (closers) {
			factor *= closers.has(p) ? CLOSER_FACTOR : NON_CLOSER_FACTOR;
		} else {
			const target =
				(this.minutesTargets.get(p) ?? 0) *
				(this.flowFatigue ? this.scoreMinutesScale(p, elapsed) : 1);
			if (target > 0) {
				const regulationSeconds = this.numPeriods * this.rotationQuarterSeconds;
				factor *= minutesDebtFactor(
					target,
					p.stat.min,
					// (no regulation at all, quarter length 0: all of it has been played, rather than 0 / 0)
					regulationSeconds > 0 ? elapsed / regulationSeconds : 1,
				);
			} else {
				factor *= this.playoffRotation
					? UNPLANNED_FACTOR_PLAYOFFS
					: UNPLANNED_FACTOR;
			}
		}
		// Coaching audit L4: regular season, regulation only, a heavy-minutes cap (MINUTES_CAP). Sim audit 3, second pass: a close game
		// late (and the closers) no longer lifts the cap, it raises it to closeStar / closeOther, so 45+ minute games come from overtime
		if (
			!this.playoffRotation &&
			!this.allStarGame &&
			this.overtimes === 0 &&
			!this.elamActive
		) {
			const star = rankOf(this.valueRanks, p) < MINUTES_CAP.starRanks;
			const late = closers !== undefined || this.closeLate();
			const cap = late
				? star
					? MINUTES_CAP.closeStar
					: MINUTES_CAP.closeOther
				: star
					? MINUTES_CAP.star
					: MINUTES_CAP.other;
			if (p.stat.min >= cap * this.gameLengthScale()) {
				factor *= MINUTES_CAP.factor;
			}
		} else if (
			!this.playoffRotation &&
			!this.allStarGame &&
			this.overtimes > 0 &&
			p.stat.min >= MINUTES_CAP.otCap * this.gameLengthScale()
		) {
			factor *= MINUTES_CAP.otFactor;
		}
		return factor;
	}

	// The final period, the last MINUTES_CAP.closeSeconds, within MINUTES_CAP.closeMargin
	closeLate() {
		return (
			this.team[0].stat.ptsQtrs.length >= this.numPeriods &&
			this.t !== undefined &&
			this.t <= MINUTES_CAP.closeSeconds * this.gameLengthScale() &&
			Math.abs(this.team[0].stat.pts - this.team[1].stat.pts) <=
				MINUTES_CAP.closeMargin
		);
	}

	// Regulation length / 48 minutes, for clock thresholds written for a 48-minute game (1 with default settings)
	gameLengthScale() {
		const minutes = this.numPeriods * this.ga.quarterLength;
		return Number.isFinite(minutes) && minutes > 0 ? minutes / 48 : 1;
	}

	getFoulTroubleLimit() {
		const foulsNeededToFoulOut = this.ga.foulsNeededToFoulOut;

		// No foul trouble in overtime or late in 4th quarter
		const quarter = this.team[0].stat.ptsQtrs.length;
		if (
			this.overtimes > 0 ||
			this.elamActive ||
			(quarter === this.numPeriods && this.t < 8 * 60 * this.gameLengthScale())
		) {
			return foulsNeededToFoulOut;
		}

		const quarterLength = this.ga.quarterLength;

		const gameCompletionFraction =
			quarterLength > 0
				? (quarter - this.t / (quarterLength * 60)) / this.numPeriods
				: 1;

		// For default settings, the limit by quarter is 2/3/5/5. (Last quarter is 5 because of that Math.min)
		let foulLimit = Math.ceil(gameCompletionFraction * foulsNeededToFoulOut);
		if (foulLimit < 2) {
			// Don't worry about 1 foul
			foulLimit = 2;
		} else if (foulLimit >= foulsNeededToFoulOut) {
			// Worry about actually fouling out, otherwise this does nothing
			foulLimit = foulsNeededToFoulOut - 1;
		}

		return foulLimit;
	}

	// 1 -> no foul trouble
	// less than 1 -> decreases
	getFoulTroubleFactor(p: PlayerGameSim, foulLimit: number) {
		if (p.stat.pf === foulLimit) {
			// More likely to sub off at limit
			return 0.75;
		} else if (p.stat.pf > foulLimit) {
			// Very likely to sub off beyond limit
			return 0.1;
		}

		return 1;
	}

	/**
	 * Perform appropriate substitutions.
	 *
	 * Can this be sped up?
	 *
	 * @return {boolean} true if a substitution occurred, false otherwise.
	 */
	updatePlayersOnCourt({
		recordStarters = false,
		shooter = undefined,
	}: {
		recordStarters?: boolean;
		shooter?: PlayerGameSim;
	} = {}) {
		let substitutions = false;
		let blowout = false;
		const lateGame = this.isLateGame();
		if (this.adv) {
			// (the tracker re-reads the lineups at the next possession)
			this.adv.dirty = true;
		}

		const foulsNeededToFoulOut = this.ga.foulsNeededToFoulOut;

		if (this.o !== undefined && this.d !== undefined) {
			const diff = Math.abs(
				this.team[this.d].stat.pts - this.team[this.o].stat.pts,
			);
			const quarter = this.team[this.o].stat.ptsQtrs.length;
			if (this.elamActive) {
				const ptsToTarget =
					this.elamTarget -
					Math.max(this.team[this.d].stat.pts, this.team[this.o].stat.pts);
				blowout = diff >= 20 && ptsToTarget < diff;
			} else if (this.flowGarbage) {
				// Game flow: garbage time
				blowout = this.updateGarbage();
			} else {
				// (cutoffs for a 48-minute game, scaled to the game's length)
				const s = this.gameLengthScale();
				blowout =
					quarter === this.numPeriods &&
					((diff >= 30 && this.t < 12 * 60 * s) ||
						(diff >= 25 && this.t < 9 * 60 * s) ||
						(diff >= 20 && this.t < 7 * 60 * s) ||
						(diff >= 15 && this.t < 3 * 60 * s) ||
						(diff >= 10 && this.t < 1 * 60 * s));
			}
		}

		const foulLimit = this.getFoulTroubleLimit();

		// Realistic Rotations
		const elapsed = this.realisticRotations
			? this.elapsedRegulationSeconds()
			: 0;
		const closers =
			(this.realisticRotations || this.smartEndgame) && !blowout
				? this.getClosers()
				: undefined;
		// End-of-Game Intelligence: offense/defense substitutions don't wait for a player to have been on or off the court for a while
		const odSubs = closers !== undefined && this.endgameOd();

		for (const t of teamNums) {
			const getOvrs = (includeFouledOut: boolean) => {
				// Overall values scaled by fatigue, etc
				// (perf2: each player's value goes on the player, subOvr, instead of a new Map each time)
				let numEligiblePlayers = 0;

				const players = this.team[t].player;
				for (let i = 0; i < players.length; i++) {
					const p = players[i]!;
					// Injured or fouled out players can't play
					if (
						p.injured ||
						this.ejected.has(p) ||
						(!includeFouledOut &&
							foulsNeededToFoulOut > 0 &&
							p.stat.pf >= foulsNeededToFoulOut)
					) {
						p.subOvr = -Infinity;
					} else {
						let ovr =
							p.valueNoPot *
							this.fatigueLate(p.stat.energy, lateGame) *
							(!lateGame ? uniform(0.9, 1.1) : 1);

						if (!this.allStarGame) {
							// (Realistic Rotations: an Injury Depth minutes restriction, also in ptModifier, is already in his minutes plan, so
							// it isn't taken off here a second time)
							ovr *=
								this.realisticRotations &&
								(p as any).injuryRestriction !== undefined
									? p.ptModifier / (p as any).injuryRestriction
									: p.ptModifier;
						}

						// Also scale based on margin late in games, so stars play less in blowouts (this doesn't really work that well, but better than nothing)
						if (blowout) {
							// Realistic Rotations: the end of the bench by value, not by roster order (Game flow: the starters sit)
							ovr *= this.realisticRotations
								? ((this.valueRanks.get(p)! + 1) / 10) *
									(this.flowGarbage ? this.garbageFactor(p) : 1)
								: (i + 1) / 10;
						} else if (this.realisticRotations) {
							ovr *= this.rotationFactor(p, foulLimit, elapsed, closers?.[t]);
						} else {
							// If it's not a blowout, worry about foul trouble
							const foulTroubleFactor = this.getFoulTroubleFactor(p, foulLimit);
							ovr *= foulTroubleFactor;
							if (closers) {
								// (End-of-Game Intelligence without Realistic Rotations: the last minute's closers)
								ovr *= closers[t].has(p) ? CLOSER_FACTOR : NON_CLOSER_FACTOR;
							}
						}

						// (coaching audit R1: with too many fouled out, the fouled-out ones rank below everyone else, so the players who can
						// still play are used first. Realistic Rotations only; before, a fouled-out player could stay on with an eligible one on
						// the bench)
						if (
							includeFouledOut &&
							this.realisticRotations &&
							foulsNeededToFoulOut > 0 &&
							p.stat.pf >= foulsNeededToFoulOut
						) {
							ovr = FOULED_OUT_OVR + Math.max(0, Math.min(1000, ovr));
						}
						p.subOvr = ovr;
						if (ovr > -Infinity) {
							numEligiblePlayers += 1;
						}
					}
				}

				return numEligiblePlayers;
			};

			const numEligiblePlayers = getOvrs(false);

			// What if too many players fouled out? Play them. Ideally would force non fouled out players to play first, but whatever. Without this, it would only play bottom of the roster guys (tied at -Infinity)
			if (numEligiblePlayers < this.numPlayersOnCourt) {
				getOvrs(true);
			}

			// (perf4: a reused buffer)
			const ovrsOnCourt = this.ovrsOnCourtBuffer;
			ovrsOnCourt.length = this.playersOnCourt[t].length;
			for (let i = 0; i < ovrsOnCourt.length; i++) {
				ovrsOnCourt[i] = this.playersOnCourt[t][i]!.subOvr!;
			}

			const pids = [];
			const pidsOff = [];

			// Sub off the lowest ovr guy first
			for (const pp of getSortedIndexes(ovrsOnCourt)) {
				const p = this.playersOnCourt[t][pp]!;
				const onCourtOvr = p.subOvr!;
				const onCourtIsIneligible =
					onCourtOvr === -Infinity || onCourtOvr < FOULED_OUT_OVR + 1001;
				this.playersOnCourt[t][pp] = p; // Don't sub out guy shooting FTs!

				if (t === this.o && p === shooter) {
					continue;
				}
				if (!(p.stat.courtTime > 2) && !onCourtIsIneligible && !odSubs) {
					continue;
				}

				// The other lineup slots stay fixed until a substitute is accepted.
				let positions:
					| { numG: number; numPG: number; numF: number; numC: number }
					| undefined;

				// Loop through bench players (in order of current roster position) to see if any should be subbed in)
				for (const b of this.team[t].player) {
					if (this.playersOnCourt[t].includes(b)) {
						continue;
					}

					const benchIsValidAndBetter =
						(odSubs || (p.stat.courtTime > 2 && b.stat.benchTime > 2)) &&
						b.subOvr! > onCourtOvr;
					const benchIsEligible =
						b.subOvr! !== -Infinity &&
						(onCourtOvr === -Infinity || b.subOvr! >= FOULED_OUT_OVR + 1001);

					if (
						benchIsValidAndBetter ||
						(onCourtIsIneligible && benchIsEligible)
					) {
						// Check if position of substitute makes for a valid lineup
						// Requre 2 Gs (or 1 PG) and 2 Fs (or 1 C)
						if (positions === undefined) {
							positions = { numG: 0, numPG: 0, numF: 0, numC: 0 };
							for (let j = 0; j < this.playersOnCourt[t].length; j++) {
								if (j !== pp) {
									const pos = this.playersOnCourt[t][j]!.pos;
									positions.numG += Number(pos.includes("G"));
									positions.numPG += Number(pos === "PG");
									positions.numF += Number(pos.includes("F"));
									positions.numC += Number(pos === "C");
								}
							}
						}
						const numG = positions.numG + Number(b.pos.includes("G"));
						const numPG = positions.numPG + Number(b.pos === "PG");
						const numF = positions.numF + Number(b.pos.includes("F"));
						const numC = positions.numC + Number(b.pos === "C");

						const cutoff =
							this.numPlayersOnCourt >= 5
								? 2
								: this.numPlayersOnCourt >= 3
									? 1
									: 0;
						if (
							(numG < cutoff && numPG === 0) ||
							(numF < cutoff && numC === 0)
						) {
							if (this.fatigue(p.stat.energy) > 0.728 && !onCourtIsIneligible) {
								// Exception for ridiculously tired players, so really unbalanced teams won't play starters whole game
								continue;
							}
						}

						substitutions = true;
						if (odSubs) {
							this.endgameCounts.odSubs += 1;
						}

						// Substitute player
						this.playersOnCourt[t][pp] = b;
						b.stat.courtTime = uniform(-2, 2);
						b.stat.benchTime = uniform(-2, 2);
						p.stat.courtTime = uniform(-2, 2);
						p.stat.benchTime = uniform(-2, 2);

						/*// Keep track of deviations from the normal starting lineup for the play-by-play
						if (this.playByPlay?.active) {
							this.playByPlay.push({
								type: "sub",
								t,
								on: b.id,
								off: p.id,
							});
						}*/

						// It's only a "substitution" if it's not the starting lineup
						if (!recordStarters) {
							pids.push(b.id);
							pidsOff.push(p.id);
						}

						break;
					}
				}
			}

			if (pids.length > 0) {
				this.playByPlay.logEvent({
					type: "sub",
					t,
					pids,
					pidsOff,
					clock: this.t,
				});
			}

			// An injured (or ejected) player only stays on the court when nobody on the bench can play at all (fouled out players are
			// already allowed in that case, see getOvrs(true)): the team still has to field a lineup. Marked, so it's visible rather than
			// silent
			for (const p of this.playersOnCourt[t]) {
				if (p.injured || this.ejected.has(p)) {
					this.stuckOnCourt.add(p);
				}
			}
		}

		// Record starters if that hasn't been done yet. This should run the first time this function is called, and never again.
		for (const t of teamNums) {
			for (const p of this.playersOnCourt[t]) {
				if (recordStarters) {
					this.recordStat(t, p, "gs");
				}
				this.recordStat(t, p, "gp");
			}
		}

		return substitutions;
	}

	/**
	 * Update synergy.
	 *
	 * This should be called after this.updatePlayersOnCourt as it only produces different output when the players on the court change.
	 */
	/* Player traits (the playerTraits setting). Everything below is only called when this.traitsOn, and works on the sim's own numbers (score,
	   clock, ratings): nothing here reads the play-by-play. */

	// The game situation for team t, for the situational trait hooks
	traitSituation(t: TeamNum): TraitSituation {
		return {
			scoreDiff: this.team[t].stat.pts - this.team[1 - t]!.stat.pts,
			timeLeft: this.t,
			period: this.team[0].stat.ptsQtrs.length,
			numPeriods: this.numPeriods,
		};
	}

	// Average of an effect over the players on the court for team t (neutral, 1 or 0, for a player without trait effects)
	traitMean(
		t: TeamNum,
		f: (e: TraitEffects) => number,
		neutral: number,
	): number {
		let total = 0;
		for (const p of this.playersOnCourt[t]) {
			total += p.traitEffects ? f(p.traitEffects) : neutral;
		}
		return total / this.playersOnCourt[t].length;
	}

	// perf4: traitMean of one of the players' constant trait numbers, kept until team t's lineup changes (the same sum in the same
	// order, so the same number)
	traitMeanCache = teamNums.map(() => ({
		own: newLineupKey(),
		values: {} as Partial<Record<ConstantTraitKey, number>>,
	})) as unknown as [TraitMeanCache, TraitMeanCache];
	traitMeanConst(t: TeamNum, key: ConstantTraitKey): number {
		const cache = this.traitMeanCache[t];
		if (!sameLineupElseCopy(cache.own, this.playersOnCourt[t])) {
			cache.values = {};
		}
		let value = cache.values[key];
		if (value === undefined) {
			value = this.traitMean(t, (e) => e[key], 1);
			cache.values[key] = value;
		}
		return value;
	}

	// How hard the defense of team t's opponent pressures the ball, 0 to 1, from its perimeter defense
	traitPressure(offense: TeamNum) {
		return helpers.bound(
			(this.team[1 - offense]!.compositeRating.defensePerimeter - 0.3) / 0.4,
			0,
			1,
		);
	}

	// Realistic Play Types (sim audit rec 4): the make by play context, on top of make2. A finish off a pass (cuts, lobs, the roll man) and
	// a transition finish are easier shots than a self-created drive, a post-up a little better than it was
	playTypeMake(type: ShotType, passer: PlayerGameSim | undefined) {
		if (type === "atRim") {
			return Math.max(
				passer !== undefined ? PLAY_TYPES.makeRimAssisted : 0,
				this.advTransition ? PLAY_TYPES.makeTransition : 0,
			);
		}
		if (type === "lowPost") {
			return PLAY_TYPES.makePost;
		}
		return 0;
	}

	// Game Sim Fixes (sim audit rec 3): a player one or two fouls from fouling out fouls less (careful)
	foulCareful(p: PlayerGameSim) {
		const F = this.ga.foulsNeededToFoulOut;
		if (F <= 0) {
			return 1;
		}
		const pf = p.stat.pf;
		return pf >= F - 1
			? SIM_FIX_FOULS.at5
			: pf === F - 2
				? SIM_FIX_FOULS.at4
				: 1;
	}

	// Game Sim Fixes with Matchup Defense (sim audit rec 3): who is charged with a shooting foul. His own defender with SIM_FIX_FOULS.defender
	// (less when that defender is in foul trouble), else undefined (the usual draw on the fouling composite). One random number, only with
	// both settings on
	shootingFouler(): PlayerGameSim | undefined {
		if (!this.simFixes || !this.matchupDefense) {
			return undefined;
		}
		const d = this.lastShotDefender;
		if (!d || !this.playersOnCourt[this.d].includes(d)) {
			return undefined;
		}
		return Math.random() < SIM_FIX_FOULS.defender * this.foulCareful(d)
			? d
			: undefined;
	}

	// Game Sim Fixes (sim audit rec 2): the score effect on the make probability of the team on offense. In the second half and overtime a
	// team up more than SIM_FIX_SCORE.from eases up (minus), the trailing team presses (plus the same)
	scoreMakeDelta() {
		const S = SIM_FIX_SCORE;
		if (
			this.overtimes === 0 &&
			this.team[0].stat.ptsQtrs.length <= this.numPeriods / 2
		) {
			return 0;
		}
		const lead = this.team[this.o].stat.pts - this.team[this.d].stat.pts;
		const abs = lead < 0 ? -lead : lead;
		if (abs <= S.from) {
			return 0;
		}
		const x = S.make * Math.min(1, (abs - S.from) / S.span);
		return lead > 0 ? -x : x;
	}

	// The offense's turnover probability, scaled: clutch (in clutch time) and handling under pressure, averaged over the players on the court
	traitTurnoverMult(offense: TeamNum) {
		const sit = this.traitSituation(offense);
		const pressure = this.traitPressure(offense);
		const bigGame = this.bigGame;
		const close = this.closeGame();
		return this.traitMean(
			offense,
			(e) =>
				e.clutchTurnoverMult(sit) *
				e.pressureTurnoverMult(pressure) *
				(bigGame ? e.bigGameTurnoverMult : 1) *
				(close ? e.competeTurnoverMult : 1),
			1,
		);
	}

	// Game Sim Fixes: on a shot he creates himself, a late-clock shot (SIM_FIX_MID_SELF.lateClock seconds or less) or a late-game isolation,
	// the mid-range draw leans on his mid-range minus three-point make (fg - tp, as composites): a pull-up shooter takes the mid-range
	// jumper when he has to create, not on every possession (ratings audit R4)
	midSelfTilt(p: PlayerGameSim, selfCreated: boolean) {
		const k = SIM_FIX_MID_SELF;
		if (
			!selfCreated &&
			!this.lateIso &&
			!(
				this.realPoss &&
				this.t > this.shotClock &&
				this.shotClock <= k.lateClock
			)
		) {
			return 1;
		}
		const cr = p.compositeRating;
		const gap =
			(cr.shootingMidRangeMake ?? cr.shootingMidRange) -
			cr.shootingThreePointer;
		return 1 + helpers.bound(k.k * (gap - k.center), -k.max, k.max);
	}

	// Shot make probability changes for a shooter: his game-to-game form, shot selection quality, clutch and, for assisted jumpers and
	// finishes (the plays that come off a screen, roll or pop), screening
	traitShotDelta(
		p: PlayerGameSim,
		passer: PlayerGameSim | undefined,
		type: ShotType,
	) {
		const e = p.traitEffects!;
		let delta = e.gameFormShotDelta(p.gameZ ?? 0);
		delta += this.shotSelection(p, e).shotQualityDelta;
		delta += e.clutchShotModifier(this.traitSituation(this.o));
		if (this.bigGame) {
			delta += e.bigGameShotDelta;
		}
		if (this.closeGame()) {
			delta += e.competeShotDelta;
		}
		if (
			passer !== undefined &&
			(type === "midRange" || type === "threePointer" || type === "atRim")
		) {
			delta += e.screenShotDelta;
		}
		return delta;
	}

	// perf4: his shot selection bias (player traits) from his usage composite, which is fixed once the game has started, so it is
	// worked out once per game instead of on every shot and every pick of a shooter (each made a new object)
	shotSelectionCache = new Map<
		PlayerGameSim,
		{
			e: TraitEffects;
			usage: number;
			bias: ReturnType<TraitEffects["shotSelectionBias"]>;
		}
	>();
	shotSelection(p: PlayerGameSim, e: TraitEffects) {
		const usage = p.compositeRating.usage;
		let cached = this.shotSelectionCache.get(p);
		if (cached === undefined || cached.e !== e || cached.usage !== usage) {
			cached = { e, usage, bias: e.shotSelectionBias(usage) };
			this.shotSelectionCache.set(p, cached);
		}
		return cached.bias;
	}

	// Weight multiplier for a player in a pickPlayer draw (who shoots, fouls, steals, rebounds or turns it over)
	traitPickWeight(rating: CompositeRating, p: PlayerGameSim, t: TeamNum) {
		const e = p.traitEffects;
		if (!e) {
			return 1;
		}
		switch (rating) {
			case "usage":
				return this.shotSelection(p, e).attemptWeightMult;
			case "fouling":
				// Technical and flagrant fouls: temper too
				return this.pickingTechFoul
					? e.foulProneness * e.techProneness
					: e.foulProneness;
			case "stealing":
				return e.gambleStealMultiplier * e.looseBallBonus;
			case "rebounding":
				return e.looseBallBonus;
			case "turnovers":
				return (
					e.clutchTurnoverMult(this.traitSituation(t)) *
					e.pressureTurnoverMult(this.traitPressure(t)) *
					(this.bigGame ? e.bigGameTurnoverMult : 1) *
					(this.closeGame() ? e.competeTurnoverMult : 1)
				);
			default:
				return 1;
		}
	}

	// Technical and flagrant fouls (the technicalFouls setting): multiply the rate by the average temper of team t's players on the court
	// (techProneness or flagrantProneness, 1 for an average temper). Exactly 1 with traits off
	traitTemperRate(t: TeamNum, type: "tech" | "flagrant") {
		if (!this.traitsOn) {
			return this.coachSys ? this.cs[t].temper : 1;
		}
		return (
			(this.coachSys ? this.cs[t].temper : 1) *
			this.traitMeanConst(
				t,
				type === "tech" ? "techProneness" : "flagrantProneness",
			)
		);
	}

	// Who gets a technical or flagrant foul: like any foul, plus temper with traits on. Same random numbers either way
	pickTechFouler(t: TeamNum) {
		this.pickingTechFoul = true;
		try {
			return this.pickPlayer("fouling", t, 1);
		} finally {
			this.pickingTechFoul = false;
		}
	}

	// End-of-game decisions (foul when behind, hold for the last shot, two-for-one): a team with poor late-game IQ sometimes misses the right
	// call and plays the possession normally. The chance of missing it is 0 outside the last four minutes
	applyLateGameDecision(clockFactor: ClockFactor): ClockFactor {
		if (
			!this.traitsOn ||
			(clockFactor !== "intentionalFoul" &&
				clockFactor !== "holdForLastShot" &&
				clockFactor !== "twoForOne")
		) {
			return clockFactor;
		}
		// The trailing team (on defense) decides to foul, otherwise the offense decides how to use the clock
		const t = clockFactor === "intentionalFoul" ? this.d : this.o;
		const sit = this.traitSituation(t);
		const weight = lateGameSituationWeight(sit);
		if (weight <= 0) {
			return clockFactor;
		}
		const effects = this.playersOnCourt[t]
			.toSorted(
				(a, b) => b.compositeRating.dribbling - a.compositeRating.dribbling,
			)
			.map((p) => p.traitEffects)
			.filter((e) => e !== undefined);
		const quality = teamLateGameDecisionQuality(effects, sit);
		const probCorrect = helpers.bound(
			1 - LATE_GAME_BASE_ERROR * weight + quality,
			0,
			1,
		);
		return Math.random() < probCorrect ? clockFactor : undefined;
	}

	updateSynergy() {
		for (const t of teamNums) {
			// Count all the *fractional* skills of the active players on a team (including duplicates)
			const skillsCount = {
				"3": 0,
				A: 0,
				B: 0,
				Di: 0,
				Dp: 0,
				Po: 0,
				Ps: 0,
				R: 0,
			};

			for (let i = 0; i < this.numPlayersOnCourt; i++) {
				const p = this.playersOnCourt[t][i]!;

				let skills = this.skillsCountCache.get(p);

				if (!skills) {
					// 1 / (1 + e^-(15 * (x - cutoff))) from 0 to 1, with the same cutoffs as the skill labels (common/skillCutoffs.ts)
					const r = p.compositeRating;
					const cutoffs = skillCutoffs({
						expanded: this.expandedRatings,
						simFixes: this.simFixes,
					});
					skills = {
						"3": helpers.sigmoid(r.shootingThreePointer, 15, cutoffs["3"]),
						A: helpers.sigmoid(r.athleticism, 15, cutoffs.A),
						B: helpers.sigmoid(r.dribbling, 15, cutoffs.B),
						Di: helpers.sigmoid(r.defenseInterior, 15, cutoffs.Di),
						Dp: helpers.sigmoid(r.defensePerimeter, 15, cutoffs.Dp),
						Po: helpers.sigmoid(r.shootingLowPost, 15, cutoffs.Po),
						Ps: helpers.sigmoid(r.passing, 15, cutoffs.Ps),
						R: helpers.sigmoid(r.rebounding, 15, cutoffs.R),
					};

					this.skillsCountCache.set(p, skills);
				}

				skillsCount["3"] += skills["3"];
				skillsCount.A += skills.A;
				skillsCount.B += skills.B;
				skillsCount.Di += skills.Di;
				skillsCount.Dp += skills.Dp;
				skillsCount.Po += skills.Po;
				skillsCount.Ps += skills.Ps;
				skillsCount.R += skills.R;
			}

			// Base offensive synergy
			this.team[t].synergy.off = 0;
			this.team[t].synergy.off += 5 * helpers.sigmoid(skillsCount["3"], 3, 2); // 5 / (1 + e^-(3 * (x - 2))) from 0 to 5

			this.team[t].synergy.off +=
				3 * helpers.sigmoid(skillsCount.B, 15, 0.75) +
				helpers.sigmoid(skillsCount.B, 5, 1.75); // 3 / (1 + e^-(15 * (x - 0.75))) + 1 / (1 + e^-(5 * (x - 1.75))) from 0 to 5

			this.team[t].synergy.off +=
				3 * helpers.sigmoid(skillsCount.Ps, 15, 0.75) +
				helpers.sigmoid(skillsCount.Ps, 5, 1.75) +
				helpers.sigmoid(skillsCount.Ps, 5, 2.75); // 3 / (1 + e^-(15 * (x - 0.75))) + 1 / (1 + e^-(5 * (x - 1.75))) + 1 / (1 + e^-(5 * (x - 2.75))) from 0 to 5

			this.team[t].synergy.off += helpers.sigmoid(skillsCount.Po, 15, 0.75); // 1 / (1 + e^-(15 * (x - 0.75))) from 0 to 5

			this.team[t].synergy.off +=
				helpers.sigmoid(skillsCount.A, 15, 1.75) +
				helpers.sigmoid(skillsCount.A, 5, 2.75); // 1 / (1 + e^-(15 * (x - 1.75))) + 1 / (1 + e^-(5 * (x - 2.75))) from 0 to 5

			this.team[t].synergy.off /= 17; // Punish teams for not having multiple perimeter skills

			const perimFactor =
				helpers.bound(
					Math.sqrt(1 + skillsCount.B + skillsCount.Ps + skillsCount["3"]) - 1,
					0,
					2,
				) / 2; // Between 0 and 1, representing the perimeter skills

			// Spacing & Shot Creation: the spacing of the five takes over part of the perimeter factor
			if (this.spacingCreation) {
				const spacing = lineupSpacing(this.playersOnCourt[t]);
				this.lineupSpacing[t] = spacing;
				this.team[t].synergy.off *=
					0.5 +
					0.5 *
						((1 - SPACING.synergyShare) * perimFactor +
							SPACING.synergyShare *
								synergySpacingFactor(spacing, this.numPlayersOnCourt));
			} else {
				this.team[t].synergy.off *= 0.5 + 0.5 * perimFactor; // Defensive synergy
			}

			// Player traits: floor spacing (off-ball movement) and screening
			if (this.traitsOn) {
				for (let i = 0; i < this.numPlayersOnCourt; i++) {
					const e = this.playersOnCourt[t][i]!.traitEffects;
					if (e) {
						this.team[t].synergy.off +=
							e.spacingContribution + e.screenContribution;
					}
				}
			}

			this.team[t].synergy.def = 0;
			this.team[t].synergy.def += helpers.sigmoid(skillsCount.Dp, 15, 0.75); // 1 / (1 + e^-(15 * (x - 0.75))) from 0 to 5

			this.team[t].synergy.def += 2 * helpers.sigmoid(skillsCount.Di, 15, 0.75); // 2 / (1 + e^-(15 * (x - 0.75))) from 0 to 5

			this.team[t].synergy.def +=
				helpers.sigmoid(skillsCount.A, 5, 2) +
				helpers.sigmoid(skillsCount.A, 5, 3.25); // 1 / (1 + e^-(5 * (x - 2))) + 1 / (1 + e^-(5 * (x - 3.25))) from 0 to 5

			this.team[t].synergy.def /= 6; // Rebounding synergy

			this.team[t].synergy.reb = 0;
			this.team[t].synergy.reb +=
				helpers.sigmoid(skillsCount.R, 15, 0.75) +
				helpers.sigmoid(skillsCount.R, 5, 1.75); // 1 / (1 + e^-(15 * (x - 0.75))) + 1 / (1 + e^-(5 * (x - 1.75))) from 0 to 5

			this.team[t].synergy.reb /= 4;
		}

		if (this.matchupDefense) {
			this.assignMatchups();
		}
		// Shot Share Model: the roles and matchups are worked out again for the new lineups
		this.ssVersion += 1;
	}

	// Matchup Defense: each defense's assignments for the current lineups, and its average defensive versatility
	assignMatchups() {
		for (const d of teamNums) {
			const o = teamNums[1 - d]!;
			// Coach Decisions: the stopper on their best scorer when both are on the floor
			const stopper = this.cd[d]?.stopper;
			assignMatchups(
				this.playersOnCourt[o],
				this.playersOnCourt[d],
				this.isSwitching(d),
				this.guards[d],
				this.adjFocus[d],
				1 + this.adjFocusW[d],
				stopper
					? this.playersOnCourt[o].find((p) => p.id === stopper[1])
					: undefined,
				stopper
					? this.playersOnCourt[d].find((p) => p.id === stopper[0])
					: undefined,
			);
			let versatility = 0;
			for (const p of this.playersOnCourt[d]) {
				versatility += p.traitEffects?.switchDefenseContribution ?? 0;
			}
			this.teamVersatility[d] =
				versatility / Math.max(1, this.playersOnCourt[d].length);
			if (this.contestOn) {
				this.updateHelpDefense(d);
			}
		}
	}

	// Game flow: help defense of team d's five (SIM_FIX_HELP)
	updateHelpDefense(d: TeamNum) {
		const H = SIM_FIX_HELP;
		const lineup = this.playersOnCourt[d];
		if (lineup.length === 0) {
			return;
		}
		let sum = 0;
		let min = Infinity;
		let rim = -Infinity;
		let smallest = lineup[0]!;
		for (const p of lineup) {
			const h = this.helpValue.get(p) ?? H.ref;
			sum += h;
			if (h < min) {
				min = h;
			}
			const r = p.compositeRating.defenseInterior;
			if (r > rim) {
				rim = r;
			}
			if ((p.simHgt ?? 50) < (smallest.simHgt ?? 50)) {
				smallest = p;
			}
		}
		const help = (1 - H.weakest) * (sum / lineup.length) + H.weakest * min;
		const scheme = this.team[d].coachSim?.def ?? "";
		const helpZ =
			helpers.bound((help - H.ref) / H.scale, -H.max, H.max) +
			(H.schemeInside[scheme] ?? 0);
		const rimZ = helpers.bound((rim - H.rimRef) / H.rimScale, -H.max, H.max);
		this.helpZ[d] = helpZ;
		this.helpZThree[d] = helpZ + (H.schemeThree[scheme] ?? 0);
		this.rimProtZ[d] = rimZ;
		this.helpRimSel[d] =
			helpers.bound(1 - H.rimSel * helpZ - H.deter * rimZ, H.selMin, H.selMax) /
			H.selNorm;
		this.smallestDefender[d] = smallest;
	}

	// Game flow: the post mismatch of attacker a against defender, with switches (SIM_FIX_HELP): no switch relief on the post, and on some
	// possessions the smallest defender ends up on him. Returns the mismatch and the part of it from a switch
	postMismatchFlow(
		a: PlayerGameSim,
		defender: PlayerGameSim,
		d: TeamNum,
		switching: boolean,
	) {
		const own =
			mismatchScale(defender, false, this.teamVersatility[d]) *
			postMismatch(a, defender);
		const small = this.smallestDefender[d];
		const sw =
			switching && small
				? SIM_FIX_HELP.switchExposure * postMismatch(a, small)
				: 0;
		return sw > own ? sw : own;
	}

	isSwitching(d: TeamNum) {
		return this.team[d].coachSim?.def === "switch";
	}

	// Game Sim Fixes: the lefties' edge (SIM_FIX_LEFTY), from the share of lefties among the players in this game (no random numbers)
	initLefty() {
		let n = 0;
		let lefties = 0;
		for (const t of this.team) {
			for (const p of t.player) {
				n += 1;
				if (p.lefty) {
					lefties += 1;
				}
			}
		}
		const share = n > 0 ? lefties / n : 0;
		const { make, sameHand, drive } = SIM_FIX_LEFTY;
		// expected bonus factor when the defender is unknown: a lefty defender with probability share
		const sameHandExpected = 1 - share * (1 - sameHand);
		const driveNorm = 1 + (drive - 1) * share;
		this.lefty = {
			makeOffset: make * share * sameHandExpected,
			sameHandExpected,
			driveLefty: drive / driveNorm,
			driveRighty: 1 / driveNorm,
		};
	}

	// Game Sim Fixes: the make-probability edge of an at-rim or post shot by p (his bonus if a lefty, minus the game's average bonus)
	leftyMakeEdge(p: PlayerGameSim, defender: PlayerGameSim | undefined) {
		const lefty = this.lefty!;
		let bonus = 0;
		if (p.lefty) {
			const sameHand =
				defender === undefined
					? lefty.sameHandExpected
					: defender.lefty
						? SIM_FIX_LEFTY.sameHand
						: 1;
			bonus = SIM_FIX_LEFTY.make * sameHand;
		}
		return bonus - lefty.makeOffset;
	}

	// Matchup Defense: the player guarding offensive player p (undefined if he is not on the court)
	defenderOf(p: PlayerGameSim) {
		const j = this.playersOnCourt[this.o].indexOf(p);
		if (j < 0) {
			return undefined;
		}
		return this.playersOnCourt[this.d][this.guards[this.d][j] ?? j];
	}

	// Matchup Defense: how much better (or worse) the shooter's defender defends this type of shot than his teammates on the court, on the
	// scale of the team's shot defense
	matchupRel(type: ShotType, defender: PlayerGameSim) {
		const lateGame = this.isLateGame();
		const rating = (q: PlayerGameSim) => {
			const r = q.compositeRating;
			const value =
				type === "threePointer" || type === "midRange"
					? r.defensePerimeter
					: type === "lowPost"
						? r.defenseInterior
						: 0.5 * (r.defensePerimeter + r.defenseInterior);
			const fatigue = this.fatigueLate(q.stat.energy, lateGame);
			return value * (this.flowFatigue ? this.defFatigue(fatigue) : fatigue);
		};
		const lineup = this.playersOnCourt[this.d];
		let sum = 0;
		for (const q of lineup) {
			sum += rating(q);
		}
		return rating(defender) - sum / lineup.length;
	}

	// Defense audit #4: the rim protector of a drive defended by defender: himself if his interior defense is within
	// DEFENSE_AUDIT.protSlack of the best on the floor, else the best interior defender (help)
	rimProtectorOf(defender: PlayerGameSim) {
		let best: PlayerGameSim | undefined;
		let bestValue = -Infinity;
		for (const q of this.playersOnCourt[this.d]) {
			const v = q.simRimProt ?? q.compositeRating.defenseInterior;
			if (v > bestValue) {
				bestValue = v;
				best = q;
			}
		}
		return (defender.simRimProt ?? defender.compositeRating.defenseInterior) >=
			bestValue - DEFENSE_AUDIT.protSlack
			? defender
			: best;
	}

	// His interior defense composite, fatigued
	interiorFatigued(q: PlayerGameSim, rim = false) {
		const fatigue = this.fatigueLate(q.stat.energy, this.isLateGame());
		return (
			((rim ? q.simRimProt : undefined) ?? q.compositeRating.defenseInterior) *
			(this.flowFatigue ? this.defFatigue(fatigue) : fatigue)
		);
	}

	// Position-aware team composites: the shares of team t's players on the court, cached until the lineup changes
	getPositionalShares(t: TeamNum) {
		const lineup = this.playersOnCourt[t];
		const last = this.positionalSharesLineup[t];
		let same = last.length === lineup.length;
		for (let i = 0; same && i < lineup.length; i++) {
			same = last[i] === lineup[i];
		}
		if (!same) {
			// (perf2: refilled in place; the cache holds the only reference)
			this.positionalSharesCache[t] = positionalShares(
				lineup,
				this.positionalSharesCache[t],
			);
			const copy = this.positionalSharesLineup[t];
			copy.length = lineup.length;
			for (let i = 0; i < lineup.length; i++) {
				copy[i] = lineup[i]!;
			}
		}
		return this.positionalSharesCache[t];
	}

	/**
	 * Update team composite ratings.
	 *
	 * This should be called once every possession, after this.updatePlayersOnCourt and this.updateSynergy as they influence output, to update the team composite ratings based on the players currently on the court.
	 */
	// perf2: one value per player on team t's court, in court order, written into a reused buffer (slot 0 or 1) instead of a new
	// array each possession. The buffer is only good until the next call with the same slot
	lineupBuffers: [number[], number[]] = [[], []];
	ovrsOnCourtBuffer: number[] = [];
	// perf4: team t's chemistry and switch defense bonuses (player traits), and the lineups they were worked out for
	traitBonusCache = teamNums.map(() => ({
		own: newLineupKey(),
		opp: newLineupKey(),
		valid: false,
		chemistry: 0,
		switchDefense: 0,
	})) as unknown as [TraitBonusCache, TraitBonusCache];
	// perf4: each team's possession traits (deriveTraits), and the lineup they were worked out for
	possessionTraitsCache = teamNums.map(() => ({
		own: newLineupKey(),
		traits: undefined as Traits | undefined,
	})) as unknown as [PossessionTraitsCache, PossessionTraitsCache];
	lineupValues(
		t: TeamNum,
		fn: (p: PlayerGameSim) => number,
		slot: 0 | 1,
	): number[] {
		const lineup = this.playersOnCourt[t];
		const out = this.lineupBuffers[slot];
		out.length = lineup.length;
		for (let i = 0; i < lineup.length; i++) {
			out[i] = fn(lineup[i]!);
		}
		return out;
	}

	updateTeamCompositeRatings() {
		const foulLimit = this.getFoulTroubleLimit();
		const lateGame = this.isLateGame();

		// Scale composite ratings
		for (const t of teamNums) {
			const oppT = teamNums[1 - t]!;
			const diff = this.team[t].stat.pts - this.team[oppT].stat.pts;

			const perfFactor =
				1 - (this.simFixes ? SIM_FIX_PERF_FACTOR : 0.2) * Math.tanh(diff / 60);

			// Only update ones that are actually used
			let dribbling = 0;
			let passing = 0;
			let rebounding = 0;
			let defense = 0;
			let defensePerimeter = 0;
			let blocking = 0;
			let defenseInterior = 0;
			let offRebounding = 0;
			let defRebounding = 0;
			let ballSecurity = 0;
			let defenseInside = 0;
			let defenseOutside = 0;
			// Position-aware team composites: each player weighted by his share of the job (undefined: plain averages, as before)
			const shares = this.positionalComposites
				? this.getPositionalShares(t)
				: undefined;
			if (shares) {
				const S = POSITIONAL_SCALE;
				const lineup = this.playersOnCourt[t];
				for (let i = 0; i < lineup.length; i++) {
					const p = lineup[i]!;
					const ratings = p.compositeRating;
					const fatigue = this.fatigueLate(p.stat.energy, lateGame);
					if (FLOW_DIAG.on) {
						flowSum("xCourt", 1 - fatigue);
					}
					const pf = p.stat.pf;
					const foulLimitFactor =
						pf === foulLimit ? 0.9 : pf > foulLimit ? 0.75 : 1;
					// (Game flow: tired legs show on defense first, and garbage time lets up)
					const base =
						(this.flowFatigue ? this.offFatigue(fatigue) : fatigue) *
						perfFactor;
					const baseD = this.flowFatigue
						? this.defFatigue(fatigue) *
							perfFactor *
							foulLimitFactor *
							(this.garbage ? SIM_FIX_GARBAGE.effort : 1)
						: base * foulLimitFactor;
					const int = shares.interior[i]!;
					const reb = shares.rebound[i]!;
					const per = shares.perimeter[i]!;
					const ball = shares.ball[i]!;

					dribbling += ratings.dribbling * base * ball * S.dribbling;
					passing += ratings.passing * base;
					rebounding += ratings.rebounding * base * reb * S.rebounding;
					defense += ratings.defense * baseD;
					defensePerimeter +=
						ratings.defensePerimeter * baseD * per * S.defensePerimeter;
					blocking += ratings.blocking * baseD * int * S.blocking;
					if (this.expandedRatings) {
						defenseInterior +=
							ratings.defenseInterior * baseD * int * S.defenseInterior;
					} else {
						defenseInside += ratings.defense * baseD * int * S.defenseInside;
						defenseOutside += ratings.defense * baseD * per * S.defenseOutside;
					}
					if (this.expandedRatings2) {
						offRebounding +=
							ratings.offRebounding * base * reb * S.offRebounding;
						defRebounding +=
							ratings.defRebounding * base * reb * S.defRebounding;
						ballSecurity += ratings.ballSecurity * base * ball * S.ballSecurity;
					}
				}
			}
			// Plain averages (the setting off): exactly the old arithmetic
			for (const p of shares ? NO_PLAYERS : this.playersOnCourt[t]) {
				const ratings = p.compositeRating;
				const fatigue = this.fatigueLate(p.stat.energy, lateGame);
				const pf = p.stat.pf;
				const foulLimitFactor =
					pf === foulLimit ? 0.9 : pf > foulLimit ? 0.75 : 1;

				dribbling += ratings.dribbling * fatigue * perfFactor;
				passing += ratings.passing * fatigue * perfFactor;
				rebounding += ratings.rebounding * fatigue * perfFactor;
				defense += ratings.defense * fatigue * perfFactor * foulLimitFactor;
				defensePerimeter +=
					ratings.defensePerimeter * fatigue * perfFactor * foulLimitFactor;
				blocking += ratings.blocking * fatigue * perfFactor * foulLimitFactor;
				if (this.expandedRatings) {
					defenseInterior +=
						ratings.defenseInterior * fatigue * perfFactor * foulLimitFactor;
				}
				if (this.expandedRatings2) {
					offRebounding += ratings.offRebounding * fatigue * perfFactor;
					defRebounding += ratings.defRebounding * fatigue * perfFactor;
					ballSecurity += ratings.ballSecurity * fatigue * perfFactor;
				}
			}

			const ratings = this.team[t].compositeRating;
			const synergy = this.team[t].synergy;

			// (the number of players on the court, 5 unless the league changed it; this was a literal 5, which weakened 3-on-3 teams)
			const nOn = this.numPlayersOnCourt;
			ratings.dribbling = dribbling / nOn + this.synergyFactor * synergy.off;
			ratings.passing = passing / nOn + this.synergyFactor * synergy.off;
			ratings.rebounding = rebounding / nOn + this.synergyFactor * synergy.reb;
			ratings.defense = defense / nOn + this.synergyFactor * synergy.def;
			ratings.defensePerimeter =
				defensePerimeter / nOn + this.synergyFactor * synergy.def;
			ratings.blocking = blocking / nOn + this.synergyFactor * synergy.def;
			if (this.expandedRatings) {
				ratings.defenseInterior =
					defenseInterior / nOn + this.synergyFactor * synergy.def;
			} else if (shares) {
				// Position-aware team composites without expanded ratings: shot defense inside and outside (see shotDefense)
				ratings.defenseInside =
					defenseInside / nOn + this.synergyFactor * synergy.def;
				ratings.defenseOutside =
					defenseOutside / nOn + this.synergyFactor * synergy.def;
			} else if (this.positionalComposites) {
				// Not 5 players on the court, so no shares: shots inside and outside face the plain team defense (these were left undefined,
				// which made every shot's make probability NaN, so no shot ever went in)
				ratings.defenseInside = ratings.defense;
				ratings.defenseOutside = ratings.defense;
			}
			if (this.expandedRatings2) {
				ratings.offRebounding =
					offRebounding / nOn + this.synergyFactor * synergy.reb;
				ratings.defRebounding =
					defRebounding / nOn + this.synergyFactor * synergy.reb;
				ratings.ballSecurity =
					ballSecurity / nOn + this.synergyFactor * synergy.off;
			}

			// Player traits: team chemistry (leadership) lifts or lowers every team composite rating a little
			if (this.traitsOn) {
				// (perf4: both bonuses only depend on the two lineups, so they are worked out again only when one changes)
				const cache = this.traitBonusCache[t];
				const sameOwn = sameLineupElseCopy(cache.own, this.playersOnCourt[t]);
				const sameOpp = sameLineupElseCopy(
					cache.opp,
					this.playersOnCourt[oppT],
				);
				if (!sameOwn || !sameOpp || !cache.valid) {
					cache.chemistry = teamChemistryBonus(
						this.lineupValues(
							t,
							(p) => p.traitEffects?.chemistryContribution ?? 0,
							0,
						),
					);
					cache.switchDefense = teamSwitchDefenseBonus(
						this.lineupValues(
							t,
							(p) => p.traitEffects?.switchDefenseContribution ?? 0,
							0,
						),
						lineupSizeMismatch(
							this.lineupValues(oppT, (p) => p.traitHgt ?? 50, 1),
						),
					);
					cache.valid = true;
				}
				const bonus = cache.chemistry;
				if (bonus !== 0) {
					const factor = 1 + bonus;
					ratings.dribbling *= factor;
					ratings.passing *= factor;
					ratings.rebounding *= factor;
					if (this.expandedRatings2) {
						ratings.offRebounding *= factor;
						ratings.defRebounding *= factor;
						ratings.ballSecurity *= factor;
					}
					ratings.defense *= factor;
					ratings.defensePerimeter *= factor;
					ratings.blocking *= factor;
					if (this.expandedRatings) {
						ratings.defenseInterior *= factor;
					}
				}

				// Defensive versatility: switching against a lineup that mixes big and small players
				const switchBonus = cache.switchDefense;
				if (switchBonus !== 0) {
					const factor = 1 + switchBonus;
					ratings.defense *= factor;
					ratings.defensePerimeter *= factor;
					ratings.blocking *= factor;
					if (this.expandedRatings) {
						ratings.defenseInterior *= factor;
					}
				}
			}
		}
	}

	/**
	 * Update playing time stats.
	 *
	 * This should be called once every possession, at the end, to record playing time and bench time for players.
	 */
	updatePlayingTime(possessionLength: number) {
		const min = possessionLength / 60;
		this.elapsedMin += min;
		// (perf4: loop invariants read once)
		const logMin = this.playByPlay.active && this.playByPlay.live;
		for (const t of teamNums) {
			const playersOnCourt = this.playersOnCourt[t];
			const teamStat = this.team[t].stat;
			// 2K Badges: the opponents' best Brick Wall on the floor (once per team per update)
			const brickWall = this.badgeSim
				? BADGE_SIM.brickWall *
					maxScale(this.playersOnCourt[t === 0 ? 1 : 0], BI.brickWall)
				: 0;

			// Update minutes (overall, court, and bench)
			for (const p of this.team[t].player) {
				if (playersOnCourt.includes(p)) {
					p.stat.min += min;
					teamStat.min += min;
					if (logMin) {
						this.playByPlay.logStat(t, p.id, "min", min);
					}

					p.stat.courtTime += min;

					// This used to be 0.04. Increase more to lower PT
					p.stat.energy +=
						-min *
						this.fatigueFactor *
						(1 - p.compositeRating.endurance) *
						(p.traitEffects?.energyDrainRate ?? 1) * // player traits (motor)
						(this.badgeSim ? this.badgeEnergyMult(p, brickWall) : 1); // 2K Badges (Iron Lungs, Workhorse, Brick Wall)

					if (p.stat.energy < 0) {
						p.stat.energy = 0;
					}
				} else {
					p.stat.benchTime += min;
					p.stat.energy +=
						min * 0.094 * (p.traitEffects?.energyRecoveryRate ?? 1);

					if (p.stat.energy > 1) {
						p.stat.energy = 1;
					}
				}
			}
		}
	}

	/**
	 * See if any injuries occurred this possession, and handle the consequences.
	 *
	 * This doesn't actually compute the type of injury, it just determines if a player is injured bad enough to miss the rest of the game.
	 */
	// perf4: each player's injury rate before the tiredness terms, the same product as before in the same order (so the same
	// numbers), kept with what it was worked out from (none of which changes during a game; checked anyway, it's cheaper than the
	// power of his age it saves on every possession)
	injuryRateBase = new Map<
		PlayerGameSim,
		{
			baseRate: number;
			age: number;
			playingThrough: boolean;
			riskFactor: unknown;
			effects: TraitEffects | undefined;
			simFactor: unknown;
			medicalFactor: unknown;
			value: number;
			// 2K Badges: Iron Man (centered), fixed for the game (sim audit 3 #9: worked out once, not every possession)
			badge: number;
		}
	>();
	injuryPaceRate: number | undefined;
	injuryPaceRateFrom: number | undefined;
	// (perf4: the tired weights of the players on the court, in court order, worked out once per possession instead of twice)
	tiredWeights: [number[], number[]] = [[], []];

	injuries() {
		if (this.baseInjuryRate === 0) {
			return false;
		}
		// Game Sim Fixes: players shaken up earlier are evaluated (no random numbers unless one is due)
		if (this.knocked.length > 0) {
			this.evaluateKnocks();
		}

		let newInjury = false;

		// Modulate by pace - since injuries are evaluated per possession, but really probably happen per minute played
		if (
			this.injuryPaceRate === undefined ||
			this.injuryPaceRateFrom !== this.baseInjuryRate
		) {
			// (pace floored at 10, like the sim's pace factor: a tiny pace used to multiply the injury rate by up to 10,000)
			this.injuryPaceRate =
				this.baseInjuryRate * (100 / Math.max(10, this.ga.pace));
			this.injuryPaceRateFrom = this.baseInjuryRate;
		}
		const baseRate = this.injuryPaceRate;

		// Load, Fatigue & Venue: the tired players on the court are the ones at risk (normalized over the ten on the court)
		let tiredNorm = 1;
		if (this.scheduleLoad) {
			let sum = 0;
			let n = 0;
			for (const t of teamNums) {
				const lineup = this.playersOnCourt[t];
				const weights = this.tiredWeights[t];
				weights.length = lineup.length;
				for (let j = 0; j < lineup.length; j++) {
					const w = tiredInjuryWeight(lineup[j]!.stat.energy);
					weights[j] = w;
					sum += w;
					n += 1;
				}
			}
			tiredNorm = n / sum;
		}

		for (const t of teamNums) {
			const lineup = this.playersOnCourt[t];
			for (const p of this.team[t].player) {
				// Only players on the court can be injured
				const j = lineup.indexOf(p);
				if (j >= 0) {
					const playingThrough = p.injury.gamesRemaining > 0;
					const riskFactor = (p as any).injuryRiskFactor;
					const simFactor = (p as any).simInjuryFactor;
					const medicalFactor = (p as any).medicalInjuryFactor;
					let cached = this.injuryRateBase.get(p);
					if (
						cached === undefined ||
						cached.baseRate !== baseRate ||
						cached.age !== p.age ||
						cached.playingThrough !== playingThrough ||
						cached.riskFactor !== riskFactor ||
						cached.effects !== p.traitEffects ||
						cached.simFactor !== simFactor ||
						cached.medicalFactor !== medicalFactor
					) {
						cached = {
							baseRate,
							age: p.age,
							playingThrough,
							riskFactor,
							effects: p.traitEffects,
							simFactor,
							medicalFactor,
							value:
								getInjuryRate(baseRate, p.age, playingThrough) *
								(riskFactor ?? 1) * // injuryDepth setting, see game/injuryDepthTeam.ts
								(p.traitEffects?.injuryRateMultiplier ?? 1) * // player traits (durability)
								(simFactor ?? 1) * // Game Sim Fixes: strength and endurance
								(medicalFactor ?? 1), // Front Office Budget: Medical
							badge: this.badgeSim ? this.badgeInjuryMult(p) : 1,
						};
						this.injuryRateBase.set(p, cached);
					}
					const base = cached.value;
					const injuryRate =
						base *
						// 2K Badges: Iron Man (centered)
						cached.badge *
						// Load, Fatigue & Venue: tired players, 3 games in 4 nights
						(this.scheduleLoad
							? ((p as any).loadInjuryFactor ?? 1) *
								this.tiredWeights[t][j]! *
								tiredNorm
							: 1);

					const r = Math.random();
					if (r < injuryRate) {
						p.injured = true;
						p.newInjury = true;
						newInjury = true;
						this.playByPlay.logEvent({
							type: "injury",
							t,
							pid: p.id,
							clock: this.t,
						});
					} else if (
						this.simFixes &&
						r < injuryRate * (1 + SIM_FIX_KNOCK.rate) &&
						!p.knock &&
						!p.injured
					) {
						// Game Sim Fixes: a knock (same random number, so the real injuries are unchanged), never to a player already
						// out (injured this game and not subbed out yet), whose evaluation would clear the injury
						p.injured = true;
						p.knock = {
							evalAt:
								this.elapsedMin +
								uniform(SIM_FIX_KNOCK.minMin, SIM_FIX_KNOCK.maxMin),
						};
						this.knocked.push(p);
						newInjury = true;
						if (FLOW_DIAG.on) {
							flowCount("knocks");
						}
						this.playByPlay.logEvent({
							type: "knock",
							t,
							pid: p.id,
							clock: this.t,
						});
					}
				}
			}
		}

		return newInjury;
	}

	// Game Sim Fixes: knocked players whose evaluation is due are cleared to return or ruled out for the game
	evaluateKnocks() {
		for (let i = this.knocked.length - 1; i >= 0; i--) {
			const p = this.knocked[i]!;
			if (this.elapsedMin < p.knock!.evalAt) {
				continue;
			}
			this.knocked.splice(i, 1);
			const back = Math.random() < SIM_FIX_KNOCK.returnProb;
			// (not if he was really injured before he got to the bench: that injury stands)
			if (back && !p.newInjury) {
				p.injured = false;
			}
			if (FLOW_DIAG.on && back) {
				flowCount("knockReturns");
			}
			const t = this.team[0].player.includes(p) ? 0 : 1;
			this.playByPlay.logEvent({
				type: "knockReturn",
				t,
				pid: p.id,
				back,
				clock: this.t,
			});
		}
	}

	getNumFoulsUntilBonus() {
		const foulsUntilBonus = this.ga.foulsUntilBonus;

		// Different cutoff for OT/regulation
		const normal =
			foulsUntilBonus[this.overtimes >= 1 ? 1 : 0] -
			this.foulsThisQuarter[this.d];

		// Also check last 2 minutes limit, when appropriate;
		if (this.t <= 2 * 60) {
			return Math.min(
				normal,
				foulsUntilBonus[2] - this.foulsLastTwoMinutes[this.d],
			);
		}

		// Not in last 2 minutes
		return normal;
	}

	advanceClockSeconds(seconds: number) {
		if (this.t === 0) {
			throw new Error("advanceClockSeconds called with 0 already on the clock");
		}

		// Adjust for pace up until near the end of the period, so we don't make end of game stuff too weird
		let secondsAdjusted;
		if (this.realPoss) {
			// Possession times are already scaled for pace (possessionModel.ts); only extra dead time for a very slow pace setting
			this.shotClock -= seconds;
			secondsAdjusted =
				this.t - seconds * this.gameClockFactor > 40
					? seconds * this.gameClockFactor
					: seconds;
		} else {
			secondsAdjusted =
				this.t - seconds / this.paceFactor > 40
					? seconds / this.paceFactor
					: seconds;
		}

		if (secondsAdjusted > this.t) {
			this.possessionLength += this.t;
			this.t = 0;
		} else {
			this.possessionLength += secondsAdjusted;
			this.t -= secondsAdjusted;
		}
	}

	timeoutAdvancesBall() {
		return (
			this.team[this.o].stat.ptsQtrs.length >= this.numPeriods &&
			this.t <= TIMEOUTS_STOP_CLOCK * 60
		);
	}

	doOutOfBounds(probOffenseRetainsBall: number) {
		this.isClockRunning = false;
		const offenseRetainsBall = Math.random() < probOffenseRetainsBall;
		this.playByPlay.logEvent({
			type: "outOfBounds",
			on: offenseRetainsBall ? "defense" : "offense",
			t: offenseRetainsBall ? this.d : this.o,
			clock: this.t,
		});
		return offenseRetainsBall ? "outOfBoundsDefense" : "outOfBoundsOffense";
	}

	getPossessionOutcome(clockFactor: ClockFactor): PossessionOutcome {
		this.lateIso = false;
		// If winning at end of game, just run out the clock
		if (clockFactor === "runOutClock") {
			this.advanceClockSeconds(Infinity);
			this.playByPlay.logEvent({
				type: "endOfPeriod",
				t: this.o,
				clock: this.t,
				reason: "runOutClock",
			});
			return "endOfPeriod";
		}

		// End-of-Game Intelligence: a timeout to stop the other team's run
		if (this.smartEndgame) {
			const timeout = this.maybeRunTimeout();
			if (timeout) {
				return timeout;
			}
		}

		const tipInFromOutOfBounds =
			this.t <= TIP_IN_ONLY_LIMIT && this.sideOutOfBounds();
		const lateGamePutBack =
			this.prevPossessionOutcome === "orb" && this.t < 1.5;

		// With not much time on the clock at the end of a quarter, possession might end with the clock running out
		if (this.t <= 6 && !tipInFromOutOfBounds) {
			const noShot = this.noShotBeforeBuzzer(clockFactor, lateGamePutBack);
			if (noShot) {
				return noShot;
			}
		}

		const timeoutAdvancesBall = this.timeoutAdvancesBall();
		const possessionStartsInFrontcourt =
			this.prevPossessionOutcome === "orb" ||
			this.prevPossessionOutcome === "nonShootingFoul" ||
			(this.prevPossessionOutcome === "timeout" && timeoutAdvancesBall);

		if (this.realPoss) {
			return this.getPossessionOutcomeRealistic(
				clockFactor,
				possessionStartsInFrontcourt,
				tipInFromOutOfBounds,
				lateGamePutBack,
			);
		}

		const timeout = this.maybeTimeoutToAdvanceBall(
			possessionStartsInFrontcourt,
			timeoutAdvancesBall,
		);
		if (timeout) {
			return timeout;
		}

		// Simulate backcourt events, only if necessary
		if (!possessionStartsInFrontcourt) {
			// Turnover in backcourt? Actually for possessions starting in backcourt, currently this simulates
			if (this.t > 0.2 && Math.random() < this.probTov()) {
				let dt;
				if (this.t < 8 || clockFactor === "intentionalFoul") {
					dt = uniform(0.1, Math.min(this.t, 5));
				} else {
					dt = uniform(1, 8);
				}
				this.advanceClockSeconds(dt);
				return this.doTov();
			}

			// Offense loses ball out of bounds, but retains possession
			if (Math.random() < 0.01) {
				return this.doOutOfBounds(1);
			}
		}

		// End-of-Game Intelligence: a go-ahead or tying possession at the end is a clear-out for the closer
		this.lateIso = this.lateIsoPossession(clockFactor);
		// Spacing & Shot Creation: the creator first, then the shooter
		if (this.spacingCreation) {
			this.creator = this.pickPlayer(
				"creation",
				this.o,
				this.creationPower(),
				undefined,
				true,
			);
		}
		if (this.shotShare) {
			this.ssLate = false;
		}
		const shooter = this.pickShooter(clockFactor);
		if (this.playTypes) {
			this.maybeSelfCreate(shooter);
		}
		if (
			this.shotShare &&
			this.ssPickKick !== undefined &&
			shooter === this.ssPick
		) {
			this.creator = this.ssPickKick;
		}

		// Flagrant foul? (only with the technicalFouls setting, so otherwise no random number is drawn here)
		if (
			this.techFouls &&
			clockFactor !== "intentionalFoul" &&
			this.t > 10 &&
			Math.random() <
				TECHNICAL_FOUL_RATES.flagrantPerPossession *
					this.ga.foulRateFactor *
					this.traitTemperRate(this.d, "flagrant")
		) {
			return this.doFlagrantFoul(shooter);
		}

		// Non-shooting foul?
		if (
			Math.random() < this.probNonShootingFoul() ||
			clockFactor === "intentionalFoul"
		) {
			return this.doNonShootingFoulPossession(shooter, clockFactor);
		}

		// Time to advance ball to frontcourt
		if (!possessionStartsInFrontcourt) {
			const upperLimitMin =
				clockFactor === "catchUp" ? 1 : clockFactor === "maintainLead" ? 4 : 2;
			const min = Math.max(Math.min(this.t - 0.3, upperLimitMin), 0);
			const upperLimitMax =
				clockFactor === "catchUp" ? 4 : clockFactor === "maintainLead" ? 8 : 6;
			const max = Math.max(Math.min(this.t - 0.3, upperLimitMax), 0);
			let dt = uniform(min, max);
			if (this.coachSys) {
				dt = Math.min(dt / this.cs[this.o].pace, max);
			}
			this.advanceClockSeconds(dt);
		}

		// Shot!
		return this.doShot(
			shooter,
			clockFactor,
			possessionStartsInFrontcourt,
			tipInFromOutOfBounds,
			lateGamePutBack,
		);
	}

	// The possession ends with the clock running out before a shot goes up (end of a period), or undefined if a shot can still be tried
	noShotBeforeBuzzer(
		clockFactor: ClockFactor,
		lateGamePutBack: boolean,
	): PossessionOutcome | undefined {
		// When lateGamePutBack is true, more likely to get a shot up
		if (
			this.t <= 0.1 ||
			Math.random() > (this.t / 8) ** (1 / (lateGamePutBack ? 12 : 6))
		) {
			const period = this.team[this.o].stat.ptsQtrs.length;
			const pointDifferential =
				this.team[this.o].stat.pts - this.team[this.d].stat.pts;
			this.advanceClockSeconds(Infinity);
			this.playByPlay.logEvent({
				type: "endOfPeriod",
				t: this.o,
				clock: this.t,
				reason:
					clockFactor === "intentionalFoul"
						? "intentionalFoul"
						: period >= this.numPeriods && pointDifferential > 0
							? "runOutClock"
							: "noShot",
			});
			return "endOfPeriod";
		}
	}

	// Late in the game, a trailing team may call a timeout to advance the ball to the frontcourt
	maybeTimeoutToAdvanceBall(
		possessionStartsInFrontcourt: boolean,
		timeoutAdvancesBall: boolean,
	): PossessionOutcome | undefined {
		if (
			!possessionStartsInFrontcourt &&
			timeoutAdvancesBall &&
			this.t < 120 &&
			this.timeouts[this.o] > 0
		) {
			const pointDifferential =
				this.team[this.o].stat.pts - this.team[this.d].stat.pts;
			let takeTimeout = false;
			const smart = this.smartEndgame;
			if (pointDifferential === 0) {
				if (this.t <= 10) {
					takeTimeout = true;
				}
			} else if (smart && pointDifferential > 0) {
				// End-of-Game Intelligence: ahead by a basket after the other team scored, with the fouls coming: a timeout to advance the
				// ball and put the free throw shooters in (better game managers more often)
				if (
					pointDifferential <= 3 &&
					this.t <= this.shotClockFull &&
					this.t > 2 &&
					(this.prevPossessionOutcome === "fg" ||
						this.prevPossessionOutcome === "ft") &&
					Math.random() < 0.5 + 0.3 * this.endgameMgmt(this.o)
				) {
					takeTimeout = true;
				}
			} else if (pointDifferential < 0) {
				// If comeback is very unlikely, no point in taking a timeout
				let comebackAttempt = false;
				if (this.t > 60 && pointDifferential >= -21) {
					comebackAttempt = true;
				} else if (this.t > 30 && pointDifferential >= -18) {
					comebackAttempt = true;
				} else if (this.t > 20 && pointDifferential >= -15) {
					comebackAttempt = true;
				} else if (this.t > 10 && pointDifferential >= -12) {
					comebackAttempt = true;
				} else if (this.t > 5 && pointDifferential >= -9) {
					comebackAttempt = true;
				} else if (this.t > 2 && pointDifferential >= -6) {
					comebackAttempt = true;
				} else if (pointDifferential >= -3) {
					comebackAttempt = true;
				}

				if (comebackAttempt) {
					if (this.t < 10) {
						// If time is really low, definitely take a timeout to advance ball
						takeTimeout = true;
					} else if (
						this.t < 25 &&
						(this.isClockRunning || (smart && pointDifferential >= -3))
					) {
						// If time is somewhat low, definitely take a timeout to advance ball
						// (End-of-Game Intelligence: also after a made basket, when a three can tie or win it)
						takeTimeout = true;
					} else if (
						smart &&
						saveLastTimeout(this.timeouts[this.o], pointDifferential, this.t)
					) {
						// End-of-Game Intelligence: within a basket, the last timeout is kept for the final possession
					} else if (this.t < 60 && this.isClockRunning) {
						// If time is a little low, sometimes take a timeout to advance ball
						// (coaching systems: better game managers use them more readily)
						const mgmt = this.coachSys
							? (this.cs[this.o].foulWindow - 27) / 6
							: 0;
						if (
							((this.t - 25) / (60 - 25)) * (1 - 0.3 * mgmt) <
							Math.random()
						) {
							takeTimeout = true;
						}
					}
				}
			}

			if (takeTimeout) {
				this.isClockRunning = false;
				this.timeouts[this.o] -= 1;
				this.logTimeouts();
				if (this.flowRuns) {
					this.clearRuns();
					this.timeoutsUsed[this.o] += 1;
					if (FLOW_DIAG.on) {
						flowCount("lateTimeouts");
					}
				}
				if (smart) {
					this.timeoutBreather();
				}
				this.playByPlay.logEvent({
					type: "timeout",
					clock: this.t,
					t: this.o,
					numLeft: this.timeouts[this.o],
					advancesBall: this.timeoutAdvancesBall(),
				});
				return "timeout";
			}
		}
	}

	// A non-shooting foul (or an intentional foul, with that clockFactor). dtNormal, if given, is when an ordinary foul happens
	doNonShootingFoulPossession(
		shooter: PlayerGameSim,
		clockFactor: ClockFactor,
		dtNormal?: () => number,
	): PossessionOutcome {
		let dt;
		if (this.ftgAt !== undefined) {
			// (End-of-Game Intelligence: a foul to give, when the defense chose)
			dt = Math.max(0.1, Math.min(this.t - 0.2, this.t - this.ftgAt));
			this.ftgAt = undefined;
		} else if (clockFactor === "intentionalFoul") {
			if (this.t < 8) {
				if (this.t <= 0.2 || (this.t < 1 && Math.random() > this.t)) {
					// Time ran out while trying to foul
					this.advanceClockSeconds(Infinity);
					this.playByPlay.logEvent({
						type: "endOfPeriod",
						t: this.o,
						clock: this.t,
						reason: "intentionalFoul",
					});
					return "endOfPeriod";
				}
				dt = uniform(0.1, Math.min(this.t - 0.2, 4));
			} else {
				dt = uniform(1, 5);
			}
		} else if (dtNormal) {
			dt = dtNormal();
		} else {
			if (this.t < 2) {
				dt = uniform(0, this.t);
			} else {
				dt = uniform(
					1,
					Math.min(this.t, this.shotClockFull - this.possessionLength),
				);
			}
		}
		this.advanceClockSeconds(dt);
		this.isClockRunning = false;

		// In the bonus? Checks offset by 1, because the foul counter won't increment until doPf is called below
		const numFoulsUntilBonus = this.getNumFoulsUntilBonus();
		let inBonus = numFoulsUntilBonus <= 1;

		// One-and-one (oneAndOne setting): before the two-shot bonus, from the oneAndOneFouls-th team foul of the period
		let oneAndOne = false;
		if (
			!inBonus &&
			this.oneAndOneFouls !== undefined &&
			this.overtimes === 0 &&
			this.oneAndOneFouls - this.foulsThisQuarter[this.d] <= 1
		) {
			inBonus = true;
			oneAndOne = true;
		}

		if (this.t <= 0) {
			throw new Error("Clock at 0 for non-shooting foul");
		}

		if (inBonus) {
			this.doPf({ t: this.d, type: "pfBonus", shooter });
		} else {
			this.doPf({ t: this.d, type: "pfNonShooting" });
		}

		if (inBonus) {
			return this.doFt(shooter, 2, oneAndOne);
		}

		return "nonShootingFoul";
	}

	// ---- Realistic possession model (realisticPossessions setting; see possessionModel.ts) ----

	// The "poss" of a play-by-play event: seconds of shot clock used (what the text reads as "late in the shot clock"), or with the shot clock
	// off, or in the old model, seconds since the possession started
	eventPoss() {
		if (this.realPoss && this.t > this.shotClock) {
			return this.shotClockFull - this.shotClock;
		}
		return this.possessionLength;
	}

	// At the start of each segment of a possession: a full 24 on a change of possession, 14 after an offensive rebound (or a missed shot out of
	// bounds off the defense), at least 14 after a defensive foul, unchanged after a timeout or the ball going out off the defense
	resetShotClock() {
		const prev = this.prevPossessionOutcome;
		if (prev === "orb") {
			this.shotClock = this.shotClockOrb;
		} else if (prev === "nonShootingFoul") {
			this.shotClock = Math.max(this.shotClockOrb, this.shotClock);
		} else if (prev === "outOfBoundsDefense") {
			this.shotClock = this.afterShotAttempt
				? this.shotClockOrb
				: Math.max(1, this.shotClock);
		} else if (prev === "timeout") {
			this.shotClock = Math.max(1, this.shotClock);
		} else {
			this.shotClock = this.shotClockFull;
		}
		this.afterShotAttempt = false;
	}

	getClockFactorRealistic() {
		if (this.shouldIntentionalFoulRealistic()) {
			return "intentionalFoul" as const;
		}
		if (
			this.smartEndgame &&
			this.t <= this.shotClock + 2 &&
			this.shouldFoulToGive()
		) {
			return "intentionalFoul" as const;
		}

		const period = this.team[this.o].stat.ptsQtrs.length;
		const pointDifferential =
			this.team[this.o].stat.pts - this.team[this.d].stat.pts;
		const finalPeriod = period >= this.numPeriods;

		// Run out the clock if winning, once the shot clock can't make them shoot
		if (
			finalPeriod &&
			pointDifferential > 0 &&
			this.t <= this.shotClock + 0.5
		) {
			return "runOutClock" as const;
		}

		// Hold for the last shot, when the shot clock is (about) off
		if (
			this.t <= this.shotClock + 2 &&
			(!finalPeriod || pointDifferential >= 0)
		) {
			return "holdForLastShot" as const;
		}

		if (
			finalPeriod &&
			((this.t <= 3 * 60 && pointDifferential <= -10) ||
				(this.t <= 2 * 60 && pointDifferential <= -5) ||
				(this.t <= 1 * 60 && pointDifferential < 0))
		) {
			return "catchUp" as const;
		}
		if (
			finalPeriod &&
			((this.t <= 3 * 60 && pointDifferential > 10) ||
				(this.t <= 2 * 60 && pointDifferential > 5) ||
				(this.t <= 1 * 60 && pointDifferential > 0))
		) {
			return "maintainLead" as const;
		}

		// 2-for-1: with ~34-50 s left, shoot with ~29-35 s left, early enough to get the ball back for the last shot
		if (this.t >= 34 && this.t <= 50) {
			return "twoForOne" as const;
		}
	}

	// The trailing team (on defense) fouls on purpose late in the game: down 1-2 once the leader could run out the clock (shot clock off), down 3 then too unless time is nearly gone,
	// down 4-6 inside ~35 s (sometimes inside a minute), down 7-12 a bit earlier and only sometimes
	shouldIntentionalFoulRealistic() {
		if (this.team[0].stat.ptsQtrs.length < this.numPeriods || this.t <= 0.3) {
			return false;
		}
		const lead = this.team[this.o].stat.pts - this.team[this.d].stat.pts;
		if (this.smartEndgame && lead === -3 && this.shouldFoulUpThree()) {
			return true;
		}
		if (lead <= 0) {
			return false;
		}
		const shotClockOff = this.t <= this.shotClock;
		let prob = 0;
		if (lead <= 2) {
			prob = shotClockOff ? 1 : 0;
		} else if (lead === 3) {
			// (down 3, most teams play for a stop and a three, but with the leader about to run out the clock, foul)
			prob = shotClockOff && this.t > 10 ? 1 : 0;
		} else if (lead <= 6) {
			// (coaching systems: better game managers start fouling at the right time, worse ones late)
			const w = this.coachSys ? this.cs[this.d].foulWindow / 27 : 1;
			// (Star & Clutch Calibration: later, once the leader can nearly run the clock, so a two-possession game isn't turned into a free
			// throw contest with a minute left)
			const [always, sometimes] = this.starClutchCal
				? [CLUTCH.foulAlways, CLUTCH.foulSometimes]
				: [35, 60];
			prob = this.t <= always * w ? 1 : this.t <= sometimes * w ? 0.3 : 0;
		} else if (lead <= 9) {
			prob = this.t <= 60 ? 0.5 : this.t <= 90 ? 0.15 : 0;
		} else if (lead <= 12) {
			prob = this.t <= 40 ? 0.2 : 0;
		}
		return prob >= 1 || (prob > 0 && Math.random() < prob);
	}

	// How likely a late-clock crisis ends in a violation rather than a forced shot: ball handling and the defense's pressure, through the same
	// ratings as the turnover chance (~1 for an average matchup)
	violationTendency() {
		return helpers.bound(
			(this.traits[this.o].shotDiscipline * this.probTov()) / 0.13,
			0.5,
			1.8,
		);
	}

	// When the shot goes up (seconds from now), or that the shot clock runs out first
	planPossession(
		clockFactor: ClockFactor,
		possessionStartsInFrontcourt: boolean,
		tipInFromOutOfBounds: boolean,
		lateGamePutBack: boolean,
	) {
		const sc = this.shotClock;
		const tLeft = this.t;
		this.quickPutback = false;
		if (tipInFromOutOfBounds) {
			return { shotAt: 0, violation: false };
		}
		if (lateGamePutBack) {
			return {
				shotAt: uniform(Math.min(tLeft, 0.1), Math.min(tLeft, 1)) * 0.9,
				violation: false,
			};
		}

		// Faster teams (pace rating) and a faster league (pace setting) take less time
		const k = this.possTimeScale / this.teamPaceFactor[this.o];
		const prev = this.prevPossessionOutcome;

		let shotAt;
		// (Game flow: after a timeout called before the possession started, a normal half-court possession, without transition)
		const fresh = this.freshTimeout && prev === "timeout";
		this.freshTimeout = false;
		if (
			prev === "nonShootingFoul" ||
			prev === "outOfBoundsDefense" ||
			(prev === "timeout" && !fresh)
		) {
			// Inbounding with part of the shot clock used: run a set play with what is left
			shotAt = k * drawRestartSearch(sc, clockFactor === "maintainLead");
		} else if (prev === "orb") {
			const quick =
				Math.random() <
				(this.playTypes ? PLAY_TYPES.orbQuick : PROB_ORB_QUICK_SHOT);
			this.advQuick = quick;
			if (
				this.playTypes &&
				quick &&
				!tipInFromOutOfBounds &&
				!lateGamePutBack &&
				this.lastOrbPlayer !== undefined &&
				this.playersOnCourt[this.o].includes(this.lastOrbPlayer) &&
				Math.random() < PLAY_TYPES.orbRebounder
			) {
				this.quickPutback = true;
			}
			shotAt = quick
				? drawOrbQuickShot()
				: k *
					Math.max(1, ORB_RESET_SEARCH_MEAN + ORB_RESET_SEARCH_SD * gaussian());
		} else {
			let probTransition =
				possessionStartsInFrontcourt || fresh
					? 0
					: (prev === "stl"
							? PROB_TRANSITION.steal
							: prev === "drb"
								? PROB_TRANSITION.drb
								: PROB_TRANSITION.inbound) *
						this.teamPaceFactor[this.o] ** 3;
			if (clockFactor === "maintainLead") {
				probTransition *= 0.3;
			} else if (clockFactor === "catchUp") {
				probTransition *= 1.5;
			}
			if (this.coachSys) {
				probTransition *=
					this.cs[this.o].transition * this.cs[this.d].oppTransition;
			}
			if (this.playTypes) {
				probTransition *= PLAY_TYPES.transition;
				if (this.offEmph) {
					probTransition *= this.oe[this.o].transition;
				}
			}
			if (this.allStarGame) {
				probTransition *= ALL_STAR_SIM.transition;
			}
			// 2K Badges: Outlet Passer, the rebounding team's best on the floor (centered)
			if (this.badgeSim && prev === "drb" && probTransition > 0) {
				probTransition *= this.badgeTransitionMult();
			}
			if (Math.random() < probTransition) {
				shotAt = k * drawTransitionTime();
				this.advTransition = true;
			} else {
				let backcourt = possessionStartsInFrontcourt
					? 0
					: k * drawBackcourtTime();
				let mean = this.playTypes
					? PLAY_TYPES.halfCourt *
						HALF_COURT_SEARCH_MODE *
						(this.offEmph ? this.oe[this.o].halfCourt : 1)
					: HALF_COURT_SEARCH_MODE;
				if (clockFactor === "catchUp") {
					mean = 5;
					backcourt *= 0.7;
				} else if (clockFactor === "maintainLead") {
					// Milk the shot clock
					mean += 4;
				}
				shotAt =
					backcourt +
					drawHalfCourtSearch(k * mean, this.traits[this.o].consistency);
			}
		}

		// End of a period
		if (
			clockFactor === "holdForLastShot" &&
			tLeft > 1.5 &&
			Math.random() <
				(this.smartEndgame
					? ENDGAME.holdProb + ENDGAME.clockMgmt * this.endgameMgmt(this.o)
					: 0.85)
		) {
			// Hold for the last shot, going with ~1-4 s left
			shotAt = tLeft - uniform(1, Math.min(4.5, tLeft - 0.5));
		} else if (
			clockFactor === "twoForOne" &&
			Math.random() <
				(this.smartEndgame
					? ENDGAME.twoForOneProb + ENDGAME.clockMgmt * this.endgameMgmt(this.o)
					: 0.7)
		) {
			const target = tLeft - uniform(29, 35);
			if (target >= 1.5) {
				shotAt = Math.min(shotAt, target);
			}
		}

		let violation = false;
		if (tLeft <= sc) {
			// Shot clock off: the game clock is the limit, and someone gets a shot up before the buzzer (the chance of not even getting one
			// up is at the start of the possession, noShotBeforeBuzzer)
			if (shotAt > tLeft - 0.3) {
				shotAt = tLeft - uniform(0.1, Math.min(1.5, tLeft * 0.8));
			}
		} else if (shotAt >= sc - 0.3) {
			// Late-clock crisis: no shot found in time. Either a violation or a forced, contested shot just before the horn
			if (Math.random() < PROB_VIOLATION_IN_CRISIS * this.violationTendency()) {
				violation = true;
				shotAt = sc;
			} else {
				shotAt = sc - uniform(0.1, Math.min(1.5, sc * 0.8));
			}
		}

		return { shotAt: Math.max(0, shotAt), violation };
	}

	getPossessionOutcomeRealistic(
		clockFactor: ClockFactor,
		possessionStartsInFrontcourt: boolean,
		tipInFromOutOfBounds: boolean,
		lateGamePutBack: boolean,
	): PossessionOutcome {
		const timeout = this.maybeTimeoutToAdvanceBall(
			possessionStartsInFrontcourt,
			this.timeoutAdvancesBall(),
		);
		if (timeout) {
			return timeout;
		}

		const { shotAt, violation } = this.planPossession(
			clockFactor,
			possessionStartsInFrontcourt,
			tipInFromOutOfBounds,
			lateGamePutBack,
		);
		// Something that happens before the shot (or violation) would have
		const beforeShot = (fraction: number) =>
			Math.max(0, Math.min(fraction * shotAt, this.t - 0.05));

		// Turnover
		if (
			!tipInFromOutOfBounds &&
			this.t > 0.2 &&
			Math.random() < TOV_SCALE * this.probTov()
		) {
			this.advanceClockSeconds(
				clockFactor === "intentionalFoul"
					? uniform(0.1, Math.min(this.t - 0.05, 5))
					: beforeShot(uniform(0.15, 1)),
			);
			return this.doTov();
		}

		// Offense loses ball out of bounds, but retains possession
		if (!tipInFromOutOfBounds && Math.random() < 0.01) {
			this.advanceClockSeconds(beforeShot(uniform(0.1, 0.9)));
			return this.doOutOfBounds(1);
		}

		// Shot Share Model: a shot late in the shot clock (while the shot clock is on)
		if (this.shotShare) {
			this.ssLate =
				this.t > this.shotClock && this.shotClock - shotAt < SHOT_SHARE.lateSec;
		}

		// End-of-Game Intelligence: a go-ahead or tying possession at the end is a clear-out for the closer
		this.lateIso = this.lateIsoPossession(clockFactor);
		// Spacing & Shot Creation: the creator first, then the shooter
		if (this.spacingCreation) {
			this.creator = this.pickPlayer(
				"creation",
				this.o,
				this.creationPower(),
				undefined,
				true,
			);
		}
		const shooter = this.pickShooter(clockFactor);
		if (this.playTypes) {
			this.maybeSelfCreate(shooter);
		}
		// Shot Share Model: a kick-out from a double team was set up by the doubled star
		if (
			this.shotShare &&
			this.ssPickKick !== undefined &&
			shooter === this.ssPick
		) {
			this.creator = this.ssPickKick;
		}

		// Flagrant foul? (only with the technicalFouls setting)
		if (
			this.techFouls &&
			clockFactor !== "intentionalFoul" &&
			this.t > 10 &&
			Math.random() <
				TECHNICAL_FOUL_RATES.flagrantPerPossession *
					this.ga.foulRateFactor *
					this.traitTemperRate(this.d, "flagrant")
		) {
			return this.doFlagrantFoul(shooter);
		}

		// Non-shooting foul, or an intentional foul
		if (
			!tipInFromOutOfBounds &&
			(Math.random() < this.probNonShootingFoul() ||
				clockFactor === "intentionalFoul")
		) {
			return this.doNonShootingFoulPossession(shooter, clockFactor, () =>
				beforeShot(uniform(0.1, 1)),
			);
		}

		if (shotAt > 0) {
			this.advanceClockSeconds(Math.min(shotAt, this.t));
		}

		if (violation) {
			return this.doShotClockViolation();
		}

		if (this.t <= 0) {
			// (should not happen: shots are planned before the buzzer)
			this.playByPlay.logEvent({
				type: "endOfPeriod",
				t: this.o,
				clock: this.t,
				reason: "noShot",
			});
			return "endOfPeriod";
		}

		return this.doShot(
			shooter,
			clockFactor,
			possessionStartsInFrontcourt,
			tipInFromOutOfBounds,
			lateGamePutBack,
			true,
		);
	}

	// The shot clock runs out: a turnover, and the other team inbounds the ball
	doShotClockViolation(): PossessionOutcome {
		const p = this.pickTurnoverPlayer();
		this.recordStat(this.o, p, "tov");
		if (this.adv) {
			this.adv.turnover(
				p,
				false,
				false,
				this.matchupDefense ? this.defenderOf(p) : undefined,
			);
		}
		this.shotClockViolations[this.o] += 1;
		this.isClockRunning = false;
		this.playByPlay.logEvent({
			type: "tov",
			t: this.o,
			pid: p.id,
			outOfBounds: false,
			clock: this.t,
			poss: this.shotClockFull,
			shotClock: true,
		});
		return "outOfBoundsOffense";
	}

	/**
	 * Probability of the current possession ending in a turnover.
	 *
	 * @return {number} Probability from 0 to 1.
	 */
	// Expanded ratings: a jumper off a pass leans on catch-and-shoot, a self-created one on off-the-dribble shooting. csh and dsh average
	// the player's fg/tp level; the gap is weighted by his own mix of jumpers off a pass (see EXPANDED_JUMPER_STYLE)
	// Sub-Ratings in Sim: the gap by shot type (jumperGap3/jumperGapMid from loadTeams, see subRatingsSim.ts), also without Expanded
	// Ratings (then with no offset)
	jumpShotStyleDelta(
		p: PlayerGameSim,
		passer: PlayerGameSim | undefined,
		subGap?: number,
	) {
		const gap =
			subGap ?? p.compositeRating.catchShoot - p.compositeRating.offDribble;
		const n = p.jumpers ?? 0;
		const a =
			(JUMPER_ASSISTED_LEAGUE * JUMPER_PRIOR + (p.jumpersOffPass ?? 0)) /
			(JUMPER_PRIOR + n);
		p.jumpers = n + 1;
		if (passer !== undefined) {
			p.jumpersOffPass = (p.jumpersOffPass ?? 0) + 1;
		}
		return (
			EXPANDED_JUMPER_STYLE *
				(passer !== undefined ? gap * (1 - a) : -gap * a) +
			(this.expandedRatings2 ? EXPANDED_JUMPER_OFFSET : 0)
		);
	}

	probTov() {
		const o = this.team[this.o].compositeRating;
		const prob = this.expandedRatings2
			? // Expanded ratings: ball security carries most of it, dribbling and passing the rest
				(EXPANDED_TOV_FACTOR *
					this.ga.turnoverFactor *
					(0.14 * this.team[this.d].compositeRating.defense)) /
				((1 - EXPANDED_BSC_SHARE) * 0.5 * (o.dribbling + o.passing) +
					EXPANDED_BSC_SHARE * o.ballSecurity)
			: (this.ga.turnoverFactor *
					(0.14 * this.team[this.d].compositeRating.defense)) /
				(0.5 * (o.dribbling + o.passing));
		let prob2 = this.coachSys
			? prob * this.cs[this.o].tov * this.cs[this.d].forceTov
			: prob;
		if (this.realisticTurnovers) {
			prob2 *= TURNOVERS.tovMult;
		}
		if (this.allStarGame) {
			prob2 *= ALL_STAR_SIM.tov;
		}
		// 2K Badges: the offense's Handles, Ball Security, Unpluckable and Bail Out on the floor (centered)
		let badgeMult = 1;
		if (this.badgeSim) {
			const o = this.playersOnCourt[this.o];
			const x =
				1 -
				BADGE_SIM.ballSecurity *
					(meanScale(o, BI.ballSecurity) + 0.5 * meanScale(o, BI.handles)) -
				BADGE_SIM.unpluckable * meanScale(o, BI.unpluckable) -
				BADGE_SIM.bailOut * meanScale(o, BI.bailOut) +
				// (the defense's best Menace)
				BADGE_SIM.menace * maxScale(this.playersOnCourt[this.d], BI.menace);
			if (BADGE_DIAG.on) {
				badgeDiag("tov", x);
			}
			badgeMult = x / BADGE_CAL.tov;
			prob2 *= badgeMult;
		}
		// Shot Profiles & Defensive Schemes: the blitz forces turnovers
		if (this.shotProfiles) {
			prob2 *= SCHEME_EFFECTS[this.team[this.d].defScheme ?? "standard"].tov;
		}
		if (!this.traitsOn) {
			return boundProb(prob2);
		}
		let traitMult = this.traitTurnoverMult(this.o);
		// Player traits and 2K Badges: their turnover multipliers stack (handle under pressure, Bail Out, Unpluckable...), so their product
		// stays within ±TOV_STACK_CAP (ratings audit 2 T2)
		if (this.badgeSim) {
			const both = badgeMult * traitMult;
			if (both > 1 + TOV_STACK_CAP || both < 1 - TOV_STACK_CAP) {
				traitMult =
					helpers.bound(both, 1 - TOV_STACK_CAP, 1 + TOV_STACK_CAP) / badgeMult;
			}
		}
		return boundProb(prob2 * traitMult);
	}

	/**
	 * Turnover.
	 *
	 * @return {string} Either "tov" or "stl" depending on whether the turnover was caused by a steal or not.
	 */
	doTov(pOverride?: PlayerGameSim) {
		const p = pOverride ?? this.pickTurnoverPlayer();
		this.recordStat(this.o, p, "tov");
		const advDefender = this.matchupDefense ? this.defenderOf(p) : undefined;
		if (this.adv) {
			this.adv.turnover(
				p,
				this.advTransition,
				this.advPutbackTurnover(p),
				advDefender,
			);
		}

		if (this.probStl() > Math.random()) {
			return this.doStl(p);
		}
		// Defense audit (hustle): some of the other turnovers were tipped by his defender (tracking only, no random number)
		this.adv?.deflection(advDefender, DEFENSE_AUDIT.deflTov);

		// Credited to his matchup (same slot on the court), so no random draw is needed
		// (Matchup Defense: his actual defender)
		const ind = this.playersOnCourt[this.o].indexOf(p);
		const matchup = this.matchupDefense
			? (this.defenderOf(p) ?? this.playersOnCourt[this.d][0])
			: this.playersOnCourt[this.d][ind >= 0 ? ind : 0];
		if (matchup) {
			this.noteDefensiveStop("tov", matchup, p);
		}

		// Ball could go out of bounds on the turnover
		const outOfBounds = Math.random() < 0.3;
		if (outOfBounds) {
			this.isClockRunning = false;
		}

		this.playByPlay.logEvent({
			type: "tov",
			t: this.o,
			pid: p.id,
			outOfBounds,
			clock: this.t,
			poss: this.eventPoss(),
			// (the play-by-play text would otherwise guess from a long possession that this was a shot-clock violation)
			shotClock:
				this.realPoss && this.eventPoss() >= this.shotClockFull - 7
					? false
					: undefined,
		});
		return outOfBounds ? "outOfBoundsOffense" : ("tov" as const);
	}

	/**
	 * Probability that a turnover occurring in this possession is a steal.
	 *
	 * @return {number} Probability from 0 to 1.
	 */
	probStl() {
		const prob =
			this.ga.stealFactor *
			((0.45 * this.team[this.d].compositeRating.defensePerimeter) /
				(0.5 *
					(this.team[this.o].compositeRating.dribbling +
						this.team[this.o].compositeRating.passing)));
		let prob2 = this.expandedRatings ? prob * EXPANDED_STL_FACTOR : prob;
		if (this.subRatingsSim) {
			prob2 *= SUB_SIM_CAL.stl;
		}
		if (this.coachSys) {
			prob2 *= this.cs[this.d].stl;
		}
		if (this.realisticTurnovers) {
			prob2 *= TURNOVERS.stlMult;
		}
		if (this.allStarGame) {
			prob2 *= ALL_STAR_SIM.stl;
		}
		// 2K Badges: the defense's best Glove and best Interceptor, the offense's Needle Threaders (centered)
		if (this.badgeSim) {
			const d = this.playersOnCourt[this.d];
			const x =
				1 +
				BADGE_SIM.glove * maxScale(d, BI.glove) +
				BADGE_SIM.interceptor * maxScale(d, BI.interceptor) -
				BADGE_SIM.needleThreader *
					meanScale(this.playersOnCourt[this.o], BI.needleThreader);
			if (BADGE_DIAG.on) {
				badgeDiag("stl", x);
			}
			prob2 *= x / BADGE_CAL.stl;
		}
		return boundProb(
			this.traitsOn
				? prob2 * this.traitMeanConst(this.d, "gambleStealMultiplier")
				: prob2,
		);
	}

	/**
	 * Steal.
	 *
	 * @return {string} Currently always returns "stl".
	 */
	doStl(pStoleFrom: PlayerGameSim) {
		// Ball could go out of bounds on the steal
		const outOfBounds = Math.random() < 0.1;
		if (outOfBounds) {
			this.isClockRunning = false;
		}

		// Defense audit #7: with Game Sim Fixes and Matchup Defense part of the credit goes to the ball handler's own defender (only who
		// gets the steal changes, the same one random number)
		this.creditFocus =
			this.simFixes && this.matchupDefense
				? this.defenderOf(pStoleFrom)
				: undefined;
		this.creditFocusShare = DEFENSE_AUDIT.stealOnBall;
		const p = this.pickPlayer("stealing", this.d, 4);
		this.creditFocus = undefined;
		this.recordStat(this.d, p, "stl");
		this.adv?.deflection(p, 1);
		this.noteDefensiveStop("stl", p, pStoleFrom);
		this.playByPlay.logEvent({
			type: "stl",
			t: this.d,
			pid: p.id,
			pidTov: pStoleFrom.id,
			outOfBounds,
			clock: this.t,
			poss: this.eventPoss(),
		});
		return outOfBounds ? "outOfBoundsOffense" : ("stl" as const);
	}

	sideOutOfBounds() {
		return (
			this.prevPossessionOutcome === "nonShootingFoul" ||
			(this.prevPossessionOutcome === "timeout" &&
				this.timeoutAdvancesBall()) ||
			this.prevPossessionOutcome === "outOfBoundsDefense" ||
			this.prevPossessionOutcome === "outOfBoundsOffense"
		);
	}

	// Shot Profiles & Defensive Schemes: the multipliers on a shooter's shot-type weights from his profile and the defense's scheme (the
	// tilt away from threes or the rim scaled by how quick his defender is). Bounded: each factor is within ±30%
	shotProfileMix(
		p: PlayerGameSim,
		selfCreated: boolean | undefined,
		passer: PlayerGameSim | undefined,
		defender: PlayerGameSim | undefined,
	) {
		const prof = PROFILE_MIX[p.shotProfile ?? "normal"];
		const scheme = this.team[this.d].defScheme ?? "standard";
		const eff = SCHEME_EFFECTS[scheme];
		const self = selfCreated ?? passer === undefined;
		const mix = self ? eff.self : eff.other;
		const scale = schemeMatchupScale(
			defender?.compositeRating.defensePerimeter,
		);
		let three = scaleTilt(mix.three, scale);
		let mid = mix.mid;
		if (scheme === "blitz" && self && this.isOnCourtStar(p)) {
			three *= eff.starThree;
			mid *= eff.starMid;
		}
		return {
			three: prof.three * three,
			mid: prof.mid * mid,
			rim: prof.rim * scaleTilt(mix.rim, scale),
			post: prof.post * mix.post,
		};
	}

	// The offense's best scorer on the court (highest usage)
	isOnCourtStar(p: PlayerGameSim) {
		let best: PlayerGameSim | undefined;
		for (const q of this.playersOnCourt[this.o]) {
			if (!best || q.compositeRating.usage > best.compositeRating.usage) {
				best = q;
			}
		}
		return best === p;
	}

	shotProfileMake(
		p: PlayerGameSim,
		type: ShotType,
		selfCreated: boolean | undefined,
	) {
		const key =
			type === "threePointer"
				? "three"
				: type === "midRange"
					? "mid"
					: type === "atRim"
						? "rim"
						: type === "lowPost"
							? "post"
							: undefined;
		if (!key) {
			return 0;
		}
		const c = p.compositeRating;
		let delta =
			PROFILE_LEAGUE_MAKE -
			profileMakePenalty(p.shotProfile, key, {
				three: c.shootingThreePointer,
				mid: c.shootingMidRange,
				rim: c.shootingAtRim,
				post: c.shootingLowPost,
			});
		const eff = SCHEME_EFFECTS[this.team[this.d].defScheme ?? "standard"];
		if (key === "three") {
			delta += selfCreated ? eff.makeThreeSelf : eff.makeThreeOther;
		} else if (key === "mid") {
			delta += eff.makeMid;
		} else if (key === "rim") {
			delta += eff.makeRim;
		}
		return delta;
	}

	getShotInfo({
		currentFatigue,
		lateGamePutBack,
		p,
		passer,
		tipInFromOutOfBounds,
		putBack,
		deferAssist = false,
	}: {
		currentFatigue: number;
		lateGamePutBack: boolean;
		p: PlayerGameSim;
		passer: PlayerGameSim | undefined;
		tipInFromOutOfBounds: boolean;
		putBack: boolean;
		// Spacing & Shot Creation: decide whether the shot is assisted (and by whom) once its type is known
		deferAssist?: boolean;
	}) {
		// Spacing & Shot Creation: is the shooter his own creator, and the spacing around him
		const sc = this.spacingCreation;
		const selfCreated =
			sc && (this.creator === undefined || this.creator === p);
		const spacing = sc
			? spacingAround(
					this.lineupSpacing[this.o],
					p.compositeRating.spacingThreat ?? 0,
					this.numPlayersOnCourt - 1,
				)
			: 0;
		// Matchup Defense: his defender, and the size and speed mismatches (relieved by switching and versatility)
		const md = this.matchupDefense;
		this.lastShotDefender = undefined;
		this.lastRimProtector = undefined;
		this.lastRimProtMake = 0;
		let defender: PlayerGameSim | undefined;
		let mismatchRelief = 1;
		let postTilt = 1;
		let driveTilt = 1;
		let pullUpTilt = 1;
		if (md) {
			defender = this.defenderOf(p);
			this.lastShotDefender = defender;
			if (defender) {
				mismatchRelief = mismatchScale(
					defender,
					this.isSwitching(this.d),
					this.teamVersatility[this.d],
				);
				// (Game flow: switches leave smalls on bigs, see postMismatchFlow)
				const post = this.contestOn
					? this.postMismatchFlow(p, defender, this.d, this.isSwitching(this.d))
					: mismatchRelief * postMismatch(p, defender);
				const drive = mismatchRelief * driveMismatch(p, defender);
				// (divided by the league average, so the league shot mix stays the same)
				postTilt = (1 + post) / MATCHUP.postNorm;
				driveTilt = (1 + drive) / MATCHUP.driveNorm;
				this.lastMatchup.post = post;
				this.lastMatchup.drive = drive;
			}
			if (
				this.team[this.d].coachSim?.def === "drop" &&
				(sc ? selfCreated : passer === undefined)
			) {
				pullUpTilt = MATCHUP.dropPullUpSelect;
			}
		}
		// Shot Profiles & Defensive Schemes: his profile and the defense's scheme, as multipliers on the shot-type weights (all 1 when off)
		const sp = this.shotProfiles
			? this.shotProfileMix(p, selfCreated, passer, defender)
			: undefined;

		let shootingThreePointerScaled = p.compositeRating.shootingThreePointer;

		// Too many players shooting 3s at the high end - scale 0.55-1.0 to 0.55-0.85
		if (shootingThreePointerScaled > 0.55) {
			shootingThreePointerScaled =
				0.55 + (shootingThreePointerScaled - 0.55) * (0.3 / 0.45);
		}

		// Too many players shooting 3s at the low end - scale 0.35-0.45 to 0.1-0.45, and 0-0.35 to 0-0.1
		let shootingThreePointerScaled2 = shootingThreePointerScaled;
		if (shootingThreePointerScaled2 < 0.35) {
			shootingThreePointerScaled2 =
				0 + shootingThreePointerScaled2 * (0.1 / 0.35);
		} else if (shootingThreePointerScaled2 < 0.45) {
			shootingThreePointerScaled2 =
				0.1 + (shootingThreePointerScaled2 - 0.35) * (0.35 / 0.1);
		}

		// In some situations (4th quarter late game situations depending on score, and last second heaves in other quarters) players shoot more 3s
		const diff = this.team[this.d].stat.pts - this.team[this.o].stat.pts;
		const quarter = this.team[this.o].stat.ptsQtrs.length;
		// Game Sim Fixes: no forced threes without a three-point line, and late in the game they depend on the shooter (a poor three-point
		// shooter isn't forced to take one unless it's a heave). The same random number as before is drawn, in the same situations.
		const fix = SIM_FIX_SHOT_CHOICE;
		const forceThreeShooter =
			!this.simFixes || this.t < 2
				? 1
				: helpers.bound(
						(p.compositeRating.shootingThreePointer - fix.forceThreeNone) /
							(fix.forceThreeFull - fix.forceThreeNone),
						0,
						1,
					);
		const forceThreePointer =
			(!this.simFixes || this.ga.threePointers) &&
			((diff >= 3 &&
				diff <= 10 &&
				// (sim audit 3 #5: End-of-Game Intelligence widens the window, so a trailing team takes the tying three earlier)
				this.t <=
					(this.simFixes && this.smartEndgame ? ENDGAME.down3Window : 10) &&
				quarter >= this.numPeriods &&
				(this.simFixes
					? Math.random() < (1 - this.t / 60) * forceThreeShooter
					: Math.random() > this.t / 60)) ||
				(quarter < this.numPeriods &&
					this.t < 2 &&
					this.possessionLength <= 3 &&
					!this.sideOutOfBounds()));
		// Game Sim Fixes: trailing by 1-2 late, look for a two at the rim rather than a three
		const trailBy2 =
			this.simFixes &&
			diff >= 1 &&
			diff <= 2 &&
			this.t <= fix.trailBy2Seconds &&
			quarter >= this.numPeriods;

		const rushed = this.t < 2 && this.possessionLength < 6;

		if (this.t <= 0) {
			throw new Error("Clock at 0 when a shot is taken");
		}

		// Pick the type of shot and store the success rate (with no defense) in probMake and the probability of an and one in probAndOne
		let probAndOne;
		let probMake;
		let probMissAndFoul;
		let type: ShotType;
		let fgaLogType: FgaType | "fgaTpFake" | "fgaTp" | "fgaTipIn";
		if (tipInFromOutOfBounds && passer !== undefined) {
			fgaLogType = "fgaTipIn";
			type = "tipIn";
			probMissAndFoul = 0.02;
			probMake =
				0.1 +
				(p.compositeRating.shootingPutBack ?? p.compositeRating.shootingAtRim) *
					0.1;
			probAndOne = 0.01;
		} else if (putBack) {
			type = "putBack";
			fgaLogType = "fgaPutBack";
			probMissAndFoul = 0.37;
			probMake =
				(p.compositeRating.shootingPutBack ?? p.compositeRating.shootingAtRim) *
					0.41 +
				(this.expandedRatings ? EXPANDED_RIM_MAKE.intercept : 0.54);
			// Realistic Play Types: a putback is a contested tip in traffic (sim audit rec 4)
			if (this.playTypes) {
				probMake += PLAY_TYPES.makePutBack;
			}
			probAndOne = 0.25;

			if (lateGamePutBack) {
				probMissAndFoul *= 0.75;
				probMake *= 0.75;
				probAndOne *= 0.75;
			}
		} else if (
			forceThreePointer ||
			Math.random() <
				// (capped: up to 7 factors multiply here, and past a three-point tendency of about 1.5 nearly every shot was a three)
				Math.min(
					MAX_THREE_PROB,
					threeDrawKnee(
						this.simFixes,
						(this.shotShare ? this.ssThreeTilt(p, selfCreated) : 1) *
							(trailBy2 ? fix.trailBy2Three : 1) *
							0.67 *
							shootingThreePointerScaled2 *
							this.ga.threePointTendencyFactor *
							(this.coachSys
								? this.cs[this.o].three * this.cs[this.d].dThree
								: 1) *
							(sc
								? selfCreated
									? CREATION.selfThree
									: CREATION.otherThree
								: 1) *
							(this.playTypes
								? PLAY_TYPES.three *
									(selfCreated ? PLAY_TYPES.selfThree : PLAY_TYPES.otherThree) *
									(this.offEmph
										? selfCreated
											? this.oe[this.o].selfThree
											: this.oe[this.o].three
										: 1)
								: 1) *
							(sp ? sp.three : 1) *
							(this.adjZone[this.d] === 0 ? this.adjSel[this.d] : 1) *
							(this.allStarGame ? ALL_STAR_SIM.three : 1) *
							// (Game Sim Fixes: his three tendency, learned from his makes)
							(p.zt ? p.zt[0]! : 1),
						p.compositeRating,
						selfCreated,
						// (sim audit 3 #7: the five's lowest-usage player, a spot-up shooter; second pass: the two lowest, since a
						// non-shooting big is often the lowest and the draw only matters above the knee)
						this.simFixes && !selfCreated && this.usageRole(p) >= 0.75,
					),
				)
		) {
			// Three pointer
			type = "threePointer";
			if (deferAssist) {
				passer = this.drawAssist(p, type, selfCreated);
			}
			fgaLogType = this.ga.threePointers ? "fgaTp" : "fgaTpFake";
			probMissAndFoul = 0.02;
			probMake = this.simFixes
				? // Game Sim Fixes: the make reads the composite itself (the high end squash above is for how often he shoots), with only the
					// help defense's knee at the very top
					SIM_FIX_THREE.intercept +
					SIM_FIX_THREE.slope *
						(this.matchupDefense
							? eliteFinisher(
									p.compositeRating.shootingThreePointer,
									SIM_FIX_THREE.knee,
								)
							: p.compositeRating.shootingThreePointer)
				: (this.matchupDefense
						? eliteFinisher(
								shootingThreePointerScaled,
								ATTENTION.makeKnee.threePointer,
							)
						: shootingThreePointerScaled) *
						0.3 +
					0.36;
			probAndOne = 0.01;
			if (this.expandedRatings2 || this.subRatingsSim) {
				probMake += this.jumpShotStyleDelta(
					p,
					passer,
					p.compositeRating.jumperGap3,
				);
				if (this.subRatingsSim) {
					probMake += this.expandedRatings2
						? SUB_SIM_CAL.three
						: SUB_SIM_CAL.threeNoExpanded;
				}
			}

			// Better shooting in the ASG, why not?
			if (this.allStarGame) {
				probMake += ALL_STAR_SIM.makeThree;
			}
			probMake *= this.ga.threePointAccuracyFactor;
		} else {
			// Game Sim Fixes: the shot selection has its own composites (see simSettings.ts)
			const cso = this.cs[this.o];
			const csd = this.cs[this.d];
			// (multiplier products in the same order as before, so the old sim's floating point is unchanged)
			const m1 =
				(this.coachSys ? cso.mid * csd.dMid : 1) *
				pullUpTilt *
				(this.playTypes && selfCreated ? PLAY_TYPES.selfMid : 1) *
				// (End-of-Game Intelligence: a late-game isolation leans to the pull-up)
				(this.lateIso && selfCreated ? ENDGAME.isoMid : 1) *
				(this.offEmph ? this.oe[this.o].mid : 1) *
				(sp ? sp.mid : 1) *
				(this.adjZone[this.d] === 1 ? this.adjSel[this.d] : 1) *
				(this.allStarGame ? ALL_STAR_SIM.mid : 1);
			const m2 =
				(this.coachSys ? cso.rim * csd.dRim : 1) *
				(sc
					? (selfCreated
							? CREATION.selfRim
							: this.playTypes
								? PLAY_TYPES.otherRim
								: 1) * Math.max(0.2, 1 + SPACING.selectRim * spacing)
					: 1) *
				driveTilt *
				(this.contestOn ? this.helpRimSel[this.d] : 1) *
				(this.adjZone[this.d] === 2 ? this.adjSel[this.d] : 1) *
				(p.ss ? 1 + SHOT_SHARE.sagShort * p.ss.sag : 1) *
				(this.offEmph ? this.oe[this.o].rim : 1) *
				(this.simFixes && this.advTransition ? SIM_FIX_TRANSITION.rim : 1) *
				(sp ? sp.rim : 1) *
				(this.lefty
					? p.lefty
						? this.lefty.driveLefty
						: this.lefty.driveRighty
					: 1) *
				(this.allStarGame ? ALL_STAR_SIM.rim : 1);
			const m3 =
				(this.coachSys ? cso.post * csd.dPost : 1) *
				(this.playTypes ? PLAY_TYPES.post : 1) *
				(this.offEmph ? this.oe[this.o].post : 1) *
				postTilt *
				(this.simFixes && this.advTransition ? SIM_FIX_TRANSITION.post : 1) *
				(p.ss ? 1 + SHOT_SHARE.sagShort * p.ss.sag : 1) *
				(sp ? sp.post : 1) *
				(this.adjZone[this.d] === 3 ? this.adjSel[this.d] : 1) *
				(this.allStarGame ? ALL_STAR_SIM.post : 1);
			// Synergy makes easy shots either more likely or less likely
			const synergy =
				this.synergyFactor *
				(this.team[this.o].synergy.off - this.team[this.d].synergy.def);
			const base1 = this.simFixes
				? (p.compositeRating.shootingMidRangeSelect ??
					p.compositeRating.shootingMidRange)
				: p.compositeRating.shootingMidRange;
			const base2 =
				(this.simFixes
					? (p.compositeRating.shootingAtRimSelect ??
						p.compositeRating.shootingAtRim)
					: p.compositeRating.shootingAtRim) + synergy;
			const base3 =
				(this.simFixes
					? (p.compositeRating.shootingLowPostSelect ??
						p.compositeRating.shootingLowPost)
					: p.compositeRating.shootingLowPost) + synergy;

			let r1;
			let r2;
			let r3;
			if (this.simFixes) {
				// Game Sim Fixes: proportional selection from deterministic weights (the clamped product of the multipliers times the
				// floored rating + synergy), with one random number instead of the old race of three (weight x random, biggest wins)
				const clampMult = (m: number) =>
					helpers.bound(m, fix.multMin, fix.multMax);
				// (and his zone tendencies, learned from his makes: player/zoneTendencies.ts)
				const zt = p.zt;
				// (offense audit S3: the select composite to a power, so a poor mid-range shooter takes 5-8% of his shots there, not 14%)
				const w1 =
					fix.mid *
					clampMult(m1) *
					fix.midRef *
					(Math.max(fix.baseFloor, base1) / fix.midRef) **
						(base1 < fix.midRef ? fix.midPowLow : fix.midPow) *
					(zt ? zt[1]! : 1) *
					this.midSelfTilt(p, selfCreated);
				const w2 =
					fix.rim *
					clampMult(m2 * (trailBy2 ? fix.trailBy2Rim : 1)) *
					Math.max(fix.baseFloor, base2) *
					(zt ? zt[2]! : 1);
				const w3 =
					fix.post *
					clampMult(m3) *
					Math.max(fix.baseFloor, base3) *
					(zt ? zt[3]! : 1);
				const rand = Math.random() * (w1 + w2 + w3);
				// (encoded as r1/r2/r3 so the comparisons below pick the drawn type)
				r1 = rand < w1 ? 1 : 0;
				r2 = rand >= w1 && rand < w1 + w2 ? 1 : 0;
				r3 = r1 === 0 && r2 === 0 ? 0.5 : 0;
			} else {
				r1 = m1 * 0.8 * Math.random() * base1;
				r2 = m2 * Math.random() * base2;
				r3 = m3 * Math.random() * base3;
			}

			if (deferAssist) {
				passer = this.drawAssist(
					p,
					r1 > r2 && r1 > r3 ? "midRange" : r2 > r3 ? "atRim" : "lowPost",
					selfCreated,
				);
			}
			if (r1 > r2 && r1 > r3) {
				// Two point jumper
				type = "midRange";
				fgaLogType = "fgaMidRange";
				probMissAndFoul = 0.07;
				// Game Sim Fixes: offensive IQ only steers the shot selection above, the make is fg and strength
				probMake = this.simFixes
					? SIM_FIX_MID_RANGE.intercept +
						SIM_FIX_MID_RANGE.slope *
							(p.compositeRating.shootingMidRangeMake ??
								p.compositeRating.shootingMidRange)
					: p.compositeRating.shootingMidRange * 0.32 + 0.42;
				probAndOne = 0.05;
				if (this.expandedRatings2 || this.subRatingsSim) {
					probMake += this.jumpShotStyleDelta(
						p,
						passer,
						p.compositeRating.jumperGapMid,
					);
					if (this.subRatingsSim) {
						probMake += SUB_SIM_CAL.mid;
					}
				}
			} else if (r2 > r3) {
				// Dunk, fast break or half court
				type = "atRim";
				fgaLogType = "fgaAtRim";
				probMissAndFoul = 0.37;
				// (Sub-Ratings in Sim: the make has its own composite, finesse and max vertical)
				probMake =
					(p.compositeRating.shootingAtRimMake ??
						p.compositeRating.shootingAtRim) *
						0.41 +
					(this.expandedRatings ? EXPANDED_RIM_MAKE.intercept : 0.54);
				if (this.subRatingsSim) {
					probMake += SUB_SIM_CAL.rim;
				}
				probAndOne = 0.25;
			} else {
				// Post up
				fgaLogType = "fgaLowPost";
				type = "lowPost";
				probMissAndFoul = 0.33;
				// Game Sim Fixes: the make leans more on inside scoring
				probMake = this.simFixes
					? SIM_FIX_LOW_POST.intercept +
						SIM_FIX_LOW_POST.slope *
							(p.compositeRating.shootingLowPostMake ??
								p.compositeRating.shootingLowPost)
					: p.compositeRating.shootingLowPost * 0.32 + 0.34;
				probAndOne = 0.15;
				if (this.subRatingsSim) {
					probMake += SUB_SIM_CAL.post;
				}
			}
			// Game Sim Fixes: a lefty's unfamiliarity edge at the rim and in the post
			if (this.lefty && type !== "midRange") {
				probMake += this.leftyMakeEdge(p, defender);
			}
			// Better shooting in the ASG, why not?
			if (this.allStarGame) {
				probMake += ALL_STAR_SIM.makeTwo;
			}

			if (this.playTypes) {
				probMake += PLAY_TYPES.make2 + this.playTypeMake(type, passer);
			}
			// Matchup Defense with Realistic Play Types (the drive-and-kick model): the help on a team's elite finishers leaves its other
			// shots a little more open (league totals stay the same)
			if (this.playTypes) {
				probMake += this.helpGive[this.o];
			}
			probMake *= this.ga.twoPointAccuracyFactor;
		}

		// Shot Zones: the sub-zone (one more random number, only with the setting on) with its small make shift, and the expected FG%
		if (this.shotZones) {
			this.szShot(p, type, passer, defender, spacing, rushed);
			if (type === "threePointer" || type === "midRange" || type === "atRim") {
				probMake += this.szMake;
			}
		}

		// Game flow: how closely the shot is contested (one more random number, only with Game Sim Fixes and Matchup Defense)
		let contestBlk = 1;
		// (player traits' make delta on this shot, for the traits plus badges cap)
		let traitMakeDelta = 0;
		let contestFoul = 1;
		this.contestLevelLast = -1;
		this.contestMake = 0;
		if (this.contestOn && !putBack && !tipInFromOutOfBounds) {
			const ti = contestTypeIndex(type);
			if (ti >= 0) {
				const level = this.drawContest(ti, defender, spacing, passer, rushed);
				const tb = contestTables()[ti]!;
				this.contestLevelLast = level;
				this.contestMake = tb.make[level]!;
				contestBlk = tb.blk[level]!;
				contestFoul = tb.foul[level]!;
			}
		}

		let blocked;
		if (
			(this.expandedRatings ? this.probBlkExpanded(p, type) : this.probBlk()) *
				(this.subRatingsSim ? SUB_SIM_CAL.blk : 1) *
				contestBlk *
				(this.allStarGame ? ALL_STAR_SIM.blk : 1) *
				(this.badgeSim ? this.badgeBlkMult(type, p) : 1) >
			Math.random()
		) {
			blocked = true;
		} else {
			blocked = false;

			let foulFactor =
				0.65 *
				(p.compositeRating.drawingFouls / 0.5) ** 2 *
				this.ga.foulRateFactor;

			if (this.allStarGame) {
				foulFactor *= ALL_STAR_SIM.shootingFoul;
			}

			// Sub-Ratings in Sim: calibration (the league's contact finishing is below its dunks/layups rating)
			if (this.subRatingsSim) {
				foulFactor *= SUB_SIM_CAL.foul;
			}

			// Player traits: a defense of foul-prone players fouls more shooters
			if (this.traitsOn) {
				foulFactor *= this.traitMeanConst(this.d, "foulProneness");
			}

			if (this.coachSys) {
				foulFactor *= this.cs[this.d].foul;
			}

			// Load, Fatigue & Venue: the referees
			if (this.scheduleLoad) {
				foulFactor *= this.foulMult[this.d];
			}

			// Game flow: a tightly contested shot draws more shooting fouls
			foulFactor *= contestFoul;

			probMissAndFoul *= foulFactor;
			if (this.playTypes && type !== "threePointer") {
				probMissAndFoul *= PLAY_TYPES.foul2;
			}
			// Game Sim Fixes: fewer and-ones at the rim and in the post, the free throws back as two-shot fouls on misses (sim audit rec 7)
			if (this.simFixes) {
				if (type === "atRim" || type === "putBack") {
					probAndOne *= SIM_FIX_AND_ONE.rim;
					probMissAndFoul *= SIM_FIX_AND_ONE.missFoul;
				} else if (type === "lowPost") {
					probAndOne *= SIM_FIX_AND_ONE.post;
					probMissAndFoul *= SIM_FIX_AND_ONE.missFoul;
				}
			}
			probAndOne *= foulFactor;
			const teamDefense = this.expandedRatings
				? this.shotDefenseExpanded(type)
				: this.positionalComposites
					? this.shotDefensePositional(type)
					: this.team[this.d].compositeRating.defense;
			// Matchup Defense: partly his defender (a weak one gets attacked), partly the team (help defense)
			let matchupDelta = 0;
			if (md && defender) {
				const rel = this.matchupRel(type, defender);
				matchupDelta =
					MATCHUP.share *
					((rel < 0 ? rel * mismatchRelief : rel) -
						(type === "threePointer"
							? MATCHUP.centerThree
							: type === "midRange"
								? MATCHUP.centerMid
								: type === "lowPost"
									? MATCHUP.centerPost
									: MATCHUP.centerRim));
				this.lastMatchup.delta = matchupDelta;
				this.lastMatchup.fitRel = rel;
				// Defense audit #4: at the rim, the rim protector (the drive's own defender if he is the best interior defender on the
				// floor or close to it, else the best one helping) adds his interior defense (fatigued) relative to the league's protectors
				if (this.simFixes && (type === "atRim" || type === "putBack")) {
					const prot = this.rimProtectorOf(defender);
					this.lastRimProtector = prot;
					if (prot) {
						const interior = this.interiorFatigued(prot, true);
						if (FLOW_DIAG.on) {
							flowCount("rimProtN");
							flowCount("rimProtSum", interior);
						}
						const protDelta =
							DEFENSE_AUDIT.rimHelp * (interior - DEFENSE_AUDIT.rimHelpCenter);
						matchupDelta += protDelta;
						// (tracking only: his share of the make probability, see lastRimProtMake)
						this.lastRimProtMake =
							0.25 *
							protDelta *
							(this.allStarGame ? ALL_STAR_SIM.defense : 1) *
							currentFatigue;
					}
				}
			}
			probMake =
				(probMake -
					0.25 *
						(md ? teamDefense + matchupDelta : teamDefense) *
						(this.allStarGame ? ALL_STAR_SIM.defense : 1) +
					this.synergyFactor *
						(this.team[this.o].synergy.off - this.team[this.d].synergy.def)) *
				currentFatigue;

			if (this.coachSys) {
				probMake += this.coachMakeDelta();
			}
			// Game Sim Fixes: the team strength gap, and the score (a big lead eases up, the trailing team presses)
			if (this.simFixes) {
				probMake += this.scoreMakeDelta();
				probMake -= SIM_FIX_STRENGTH_GAP.k * this.strengthGap[this.o];
			}
			// Offensive Emphasis: how well the team's play-type dials fit its roster
			if (this.offEmph) {
				probMake += this.oe[this.o].make;
			}

			// End-of-Game Intelligence: a play drawn up in a late timeout, better from a good game manager
			if (
				this.smartEndgame &&
				this.coachSys &&
				this.prevPossessionOutcome === "timeout" &&
				this.t <= ENDGAME.atoSeconds &&
				this.team[0].stat.ptsQtrs.length >= this.numPeriods
			) {
				probMake += ENDGAME.atoMake * this.endgameMgmt(this.o);
			}
			// End-of-Game Intelligence: a late-game isolation's jumper off the dribble, against a set defense
			if (
				this.lateIso &&
				selfCreated &&
				passer === undefined &&
				(type === "threePointer" || type === "midRange")
			) {
				probMake += ENDGAME.isoMake;
			}

			// End-of-Game Intelligence (sim audit 3, second pass): the last shot of a tied game, against a set defense that knows the
			// play (overtime was 4.1% of games vs the NBA's ~6%: NBA go-ahead shots in the last 24 seconds of a tie go in about a third
			// of the time)
			if (
				this.smartEndgame &&
				this.simFixes &&
				!putBack &&
				this.t <= ENDGAME.tieSeconds &&
				this.team[0].stat.ptsQtrs.length >= this.numPeriods
			) {
				const lead = this.team[this.o].stat.pts - this.team[this.d].stat.pts;
				if (lead === 0) {
					probMake += ENDGAME.tieMake;
				} else if (lead > 0 && lead <= ENDGAME.leadMargin) {
					// ... and a team up 1-3 milking the clock, playing not to lose
					probMake += ENDGAME.leadMake;
				}
			}

			// Matchup Defense, defensive attention: help defense on a shooter who carries much of his team's offense
			if (
				md &&
				p === this.attentionShooter &&
				this.attentionShooterShare > ATTENTION.makeRef
			) {
				probMake -=
					ATTENTION.make *
					(this.attentionShooterShare - ATTENTION.makeRef) *
					(type === "threePointer" || type === "midRange"
						? ATTENTION.makeJumper
						: 1);
			}

			// Shot Share Model: a forced shot late in the shot clock, a role player forcing his shots
			if (this.shotShare && !putBack && !tipInFromOutOfBounds) {
				probMake -= this.ssMakeDelta(p);
			}

			// Star & Clutch Calibration: defensive attention by load (see starClutch.ts)
			if (this.starClutchCal) {
				if (this.starGiveTeam === this.o) {
					probMake += this.starGive;
				}
				if (
					p === this.attentionShooter &&
					this.attentionShooterShare > STAR.ref
				) {
					probMake -=
						STAR.make *
						this.attentionGapMult *
						(this.attentionShooterShare - STAR.ref) *
						(type === "threePointer" || type === "midRange"
							? STAR.makeJumper
							: 1);
				}
				// (sim audit 3, second pass) a hot night: the defense keys on a player who already has hotFrom points in this game
				if (p.stat.pts > STAR.hotFrom) {
					probMake -=
						STAR.hotMake *
						Math.min(1, (p.stat.pts - STAR.hotFrom) / STAR.hotSpan);
				}
				if (type === "threePointer") {
					probMake += STAR.threeCal;
				} else if (type === "midRange") {
					probMake += STAR.midCal;
				}
				// Clutch time: the defense tightens (late-game intensity, the scouting report, shots late in the shot clock)
				if (this.isClutchNba()) {
					probMake += CLUTCH.make;
				}
			}

			// Matchup Defense: drop coverage gives up pull-up jumpers
			if (
				md &&
				type === "midRange" &&
				passer === undefined &&
				this.team[this.d].coachSim?.def === "drop"
			) {
				probMake += MATCHUP.dropPullUpMake;
			}

			// Shot Profiles & Defensive Schemes: forcing a profile against his ratings, and what the scheme gives up or takes away
			if (sp && !putBack && !tipInFromOutOfBounds) {
				probMake += this.shotProfileMake(p, type, selfCreated);
			}

			// Spacing & Shot Creation: room to drive and post up
			if (sc) {
				if (type === "atRim") {
					probMake += SPACING.makeRim * (spacing - SPACING.makeCenter);
				} else if (type === "lowPost") {
					probMake += SPACING.makePost * (spacing - SPACING.makeCenter);
				}
			}

			// Game flow: open, contested or heavily contested
			probMake += this.contestMake;
			// Game flow: the defense's adjustment at the last break, against the zone that hurt it
			if (
				this.adjZone[this.d] >= 0 &&
				this.adjZone[this.d] === contestTypeIndex(type)
			) {
				probMake += this.adjMake[this.d];
			}
			// Game flow: a team on a run
			if (this.flowRuns) {
				probMake += this.momentum - SIM_FIX_RUNS.momOffset;
				if (FLOW_DIAG.on) {
					flowSum("momentum", this.momentum);
				}
			}
			// Game flow: posting up the small a switch left on him
			if (
				this.contestOn &&
				type === "lowPost" &&
				this.isSwitching(this.d) &&
				this.lastMatchup.post > 0
			) {
				probMake +=
					(SIM_FIX_HELP.switchMake * this.lastMatchup.post) / MATCHUP.post;
				if (FLOW_DIAG.on) {
					flowSum("switchPost", this.lastMatchup.post);
				}
			}

			if (!tipInFromOutOfBounds) {
				// Adjust probMake for end of quarter situations, where shot quality will be lower without much time
				if (rushed) {
					probMake *= Math.sqrt(this.possessionLength / 8);
				}

				// Assisted shots are easier (Spacing & Shot Creation: more so from better passers)
				if (passer !== undefined) {
					probMake += sc
						? (CREATION.bonus * passer.compositeRating.passing) /
							CREATION.bonusPassingRef
						: 0.025;
				}

				// Early-clock shots are better, late-clock shots are contested (only while the shot clock is on)
				if (this.realPoss && !putBack && this.t > this.shotClock) {
					probMake *= shotClockMakeFactor(this.shotClock, this.shotClockFull);
				}

				// Player traits: his game form, shot selection (gunners vs disciplined shooters), clutch and screens. Clamped, since the
				// deltas can push a probability out of range, and at most traitBadgeCap either way (with badges: their sum, below)
				if (this.traitsOn && p.traitEffects) {
					traitMakeDelta = this.traitShotDelta(p, passer, type);
					const cap = BADGE_SIM.traitBadgeCap;
					probMake = helpers.bound(
						probMake + helpers.bound(traitMakeDelta, -cap, cap),
						0,
						1,
					);
				}
			}
		}

		// 2K Badges: the badge effects on the make and the and-one (centered, see tieredBadgesSim.ts)
		if (this.badgeSim && !blocked && !tipInFromOutOfBounds) {
			const badgeMake = this.badgeMakeDelta(
				type,
				p,
				passer,
				defender,
				sc ? selfCreated : passer === undefined,
				(this.advTransition ? SIT_TRANSITION : 0) |
					(this.realPoss &&
					!putBack &&
					this.t > this.shotClock &&
					this.shotClock <= BADGE_SIM.shotClockLate
						? SIT_LATE_CLOCK
						: 0) |
					// (the fifth set: a cut, a heavily contested shot, a size or speed mismatch in his favor)
					(this.shotZones &&
					type === "atRim" &&
					this.szZone === SHOT_ZONE_INDEX.cut
						? SIT_CUT
						: 0) |
					(this.contestLevelLast === CONTEST_HEAVY ? SIT_HEAVY : 0) |
					(md &&
					defender &&
					((type === "lowPost" && this.lastMatchup.post > 0) ||
						(type === "atRim" &&
							passer === undefined &&
							this.lastMatchup.drive > 0))
						? SIT_MISMATCH
						: 0),
				currentFatigue,
			);
			if (type === "atRim") {
				// Fearless Finisher, Bulldozer: the and-one; Quick First Step: the shooting foul on a miss; the defense's best Verticality:
				// both, fewer
				const vert =
					1 -
					BADGE_SIM.verticality *
						maxScale(this.playersOnCourt[this.d], BI.verticality);
				const andOne =
					(1 +
						BADGE_SIM.fearlessFinisher * tierScale(p, BI.fearlessFinisher) +
						BADGE_SIM.bulldozer * tierScale(p, BI.bulldozer)) *
					vert;
				const foulDrawn =
					(1 + BADGE_SIM.quickFirstStep * tierScale(p, BI.quickFirstStep)) *
					vert;
				if (BADGE_DIAG.on) {
					badgeDiag("andOne", andOne);
					badgeDiag("foulDrawn", foulDrawn);
				}
				probAndOne *= andOne / BADGE_CAL.andOne;
				probMissAndFoul *= foulDrawn / BADGE_CAL.foulDrawn;
			} else if (type === "lowPost") {
				// Post Spin Technician: the shooting foul on a missed post-up
				const x = 1 + BADGE_SIM.postSpin * tierScale(p, BI.postSpin);
				if (BADGE_DIAG.on) {
					badgeDiag("foulPost", x);
				}
				probMissAndFoul *= x / BADGE_CAL.foulPost;
			} else if (type === "threePointer" || type === "midRange") {
				// Rip Through: the shooting foul on a missed jumper
				const x = 1 + BADGE_SIM.ripThrough * tierScale(p, BI.ripThrough);
				if (BADGE_DIAG.on) {
					badgeDiag("foulJumper", x);
				}
				probMissAndFoul *= x / BADGE_CAL.foulJumper;
			}
			// (Clutch Gene is in badgeMakeDelta, inside the badge cap.) Player traits plus badges: at most traitBadgeCap either way
			const badgeDelta = badgeMake + this.badgeBigStageDelta(p);
			const cap = BADGE_SIM.traitBadgeCap;
			probMake +=
				helpers.bound(traitMakeDelta + badgeDelta, -cap, cap) -
				helpers.bound(traitMakeDelta, -cap, cap);
		}

		// Always valid probabilities (only clamped before when player traits applied). Compared with Math.random() in [0, 1), so this
		// changes no outcome, it just keeps NaN-free, sane values for anything that reads them
		return {
			blocked,
			passer,
			desperation: forceThreePointer || rushed,
			fgaLogType,
			probAndOne: clampProb(probAndOne),
			probMake: clampProb(
				this.allStarGame ? Math.min(probMake, ALL_STAR_SIM.makeMax) : probMake,
			),
			probMissAndFoul: clampProb(probMissAndFoul),
			type,
		};
	}

	doShot(
		p: PlayerGameSim,
		clockFactor: ClockFactor,
		possessionStartsInFrontcourt: boolean,
		tipInFromOutOfBounds: boolean,
		lateGamePutBack: boolean,
		// The realistic possession model already ran the clock to the shot, and handled turnovers
		preTimed: boolean = false,
	) {
		// (Realistic Play Types: also the offensive rebounder's quick putback)
		const putBack = lateGamePutBack || this.quickPutback; // Eventually use this in more situations

		// If it's a putback, override shooter selection with whoever got the last offensive rebound
		if (putBack && this.lastOrbPlayer !== undefined) {
			p = this.lastOrbPlayer;
		}

		// (Game flow: his own shot feels less of his fatigue than his defense does)
		const currentFatigue = this.flowFatigue
			? this.offFatigue(
					this.fatigue(p.stat.energy, false, true),
					SIM_FIX_FATIGUE.x0Shot,
				)
			: this.fatigue(p.stat.energy, false, true);
		if (FLOW_DIAG.on) {
			flowSum("xShot", 1 - this.fatigue(p.stat.energy, false, true));
		}

		// Is this an "assisted" attempt (i.e. an assist will be recorded if it's made)
		let passer: PlayerGameSim | undefined;
		// Spacing & Shot Creation: decided once the type of shot is known (getShotInfo), except for a tip-in off an inbound
		let deferAssist = false;
		if (this.spacingCreation) {
			if (!putBack && this.numPlayersOnCourt > 1) {
				if (tipInFromOutOfBounds) {
					passer = this.creatorPasser(p);
				} else {
					deferAssist = this.t > 1;
				}
			}
		} else if (
			(tipInFromOutOfBounds ||
				(this.t > 1 && this.probAst() > Math.random())) &&
			!putBack &&
			this.numPlayersOnCourt > 1
		) {
			passer = this.pickPlayer("passing", this.o, 10, p);
		}

		// Ball is already in frontcourt. How long until the shot goes up?
		let lowerLimit = Math.min(this.t / 2, 2);
		let upperLimit = Math.min(
			this.shotClockFull - this.possessionLength,
			this.t - 0.1,
		);
		if (upperLimit < 0) {
			lowerLimit = 0;
			upperLimit = 0;
		}

		// Time from the ball being in the frontcourt to a shot
		let dt;
		if (preTimed || tipInFromOutOfBounds) {
			dt = 0;
		} else if (putBack) {
			dt = uniform(Math.min(this.t, 0.1), Math.min(this.t, 1));
		} else if (this.t <= 0.3) {
			dt = uniform(0, upperLimit);
		} else if (this.t < 1) {
			// Less than 1 second left
			dt = uniform(0.2, upperLimit);
		} else if (lowerLimit > upperLimit) {
			// Less than 2 seconds left
			dt = uniform(0.5, upperLimit);
		} else if (upperLimit - lowerLimit < 4) {
			// Due to being near the end of the quarter, upperLimit and lowerLimit are close
			dt = uniform(lowerLimit, upperLimit);
		} else {
			const mean =
				clockFactor === "catchUp"
					? 5
					: clockFactor === "maintainLead"
						? 12
						: 6.25;

			dt = truncGauss(
				this.coachSys ? mean / this.cs[this.o].pace : mean,
				5,
				lowerLimit,
				upperLimit,
			);
		}
		// End-of-Game Intelligence: 2-for-1s in the stock possession model
		if (
			this.smartEndgame &&
			!preTimed &&
			!tipInFromOutOfBounds &&
			!putBack &&
			clockFactor === "twoForOne"
		) {
			dt = this.endgameShotTime(dt);
		}
		this.advanceClockSeconds(dt);

		// Turnovers for possessions that start in the frontcourt only (other turnovers are already handled above for the entire possession, although I guess it'd be better to do it here)
		if (possessionStartsInFrontcourt && !preTimed) {
			if (Math.random() < this.probTov()) {
				let pTurnover;
				if (tipInFromOutOfBounds) {
					pTurnover = passer;
				} else if (putBack) {
					pTurnover = p;
				}
				return this.doTov(pTurnover);
			}

			// Offense loses ball out of bounds, but retains possession
			if (Math.random() < 0.01) {
				return this.doOutOfBounds(1);
			}
		}

		const shotInfo = this.getShotInfo({
			currentFatigue,
			lateGamePutBack,
			p,
			passer,
			tipInFromOutOfBounds,
			putBack,
			deferAssist,
		});
		const {
			blocked,
			desperation,
			fgaLogType,
			probAndOne,
			probMake,
			probMissAndFoul,
			type,
		} = shotInfo;
		passer = shotInfo.passer;
		// (Advanced Tracking: the rim protector's expected FG% on this shot, read when the shot is done)
		if (this.adv) {
			this.adv.rimProtSim = this.simFixes && this.matchupDefense;
			// (a missed shot that is fouled is not a field goal attempt, so the expected FG% is the make among the attempts left)
			const pNo = clampProb(probMake + this.lastRimProtMake);
			const attempts = pNo + (1 - pNo) * (1 - probMissAndFoul);
			this.adv.rimProtExp =
				this.lastRimProtector !== undefined && attempts > 0
					? pNo / attempts
					: -1;
		}

		// Game Sim Fixes: some drives and post-ups end in an offensive foul (a charge) instead of a shot
		if (
			this.simFixes &&
			!putBack &&
			!tipInFromOutOfBounds &&
			(type === "atRim" || type === "lowPost")
		) {
			const outcome = this.maybeOffensiveFoul(p);
			if (outcome) {
				return outcome;
			}
		}

		if (this.adv) {
			this.advShot(
				p,
				passer,
				type,
				possessionStartsInFrontcourt,
				tipInFromOutOfBounds,
			);
			if (this.shotShare) {
				this.ssRecordShot(p, putBack, tipInFromOutOfBounds);
			}
		}

		// The shot's matchup defender and the help defender at the rim, for the wording only (read from getShotInfo, no random number)
		const shotDef = this.matchupDefense ? this.lastShotDefender : undefined;
		const shotHelp =
			this.lastRimProtector && this.lastRimProtector !== shotDef
				? this.lastRimProtector
				: undefined;
		const baseLogInformation = {
			t: this.o,
			pid: p.id,
			clock: this.t,
			poss: this.eventPoss(),
			...(shotDef ? { pidDef: shotDef.id } : undefined),
		};
		const helpInfo = shotHelp ? { pidHelp: shotHelp.id } : undefined;
		if (
			fgaLogType === "fgaLowPost" ||
			fgaLogType === "fgaMidRange" ||
			fgaLogType === "fgaAtRim"
		) {
			this.playByPlay.logEvent({
				...baseLogInformation,
				...(fgaLogType === "fgaAtRim" ? helpInfo : undefined),
				type: fgaLogType,
			});
		} else if (fgaLogType === "fgaTp" || fgaLogType === "fgaTpFake") {
			this.playByPlay.logEvent({
				...baseLogInformation,
				type: fgaLogType,
				desperation,
			});
		} else if (fgaLogType === "fgaTipIn" && passer !== undefined) {
			this.playByPlay.logEvent({
				...baseLogInformation,
				...helpInfo,
				type: fgaLogType,
				pidPass: passer.id,
			});
		}
		if (blocked) {
			return this.doBlk(p, type); // orb or drb
		}

		const advanceClock = () => {
			if (!this.isClockRunning) {
				// Time between shot and foul being called, rarely
				if (Math.random() < 0.1) {
					this.advanceClockSeconds(uniform(0, 0.2));
				}
				return;
			}

			// Time between the shot being released and the shot being decided (either make or miss, not including time to rebound)
			this.advanceClockSeconds(
				uniform(
					...((type === "atRim" || type === "tipIn" || type === "putBack"
						? [0.2, 0.5]
						: type === "lowPost"
							? [0.7, 1.1]
							: type === "midRange"
								? [0.9, 1.3]
								: [1.2, 1.9]) as [number, number]),
				),
			);
		};

		// Make
		if (probMake > Math.random()) {
			const andOne = probAndOne > Math.random();
			if (andOne) {
				this.isClockRunning = false;
			}
			advanceClock();
			return this.doFg(p, passer, type, andOne);
		}

		// Miss, but fouled
		if (probMissAndFoul > Math.random()) {
			this.isClockRunning = false;
			advanceClock();
			if (this.adv && this.shotShare) {
				this.ssUndoShot(p);
			}
			const threePointer = type === "threePointer" && this.ga.threePointers;

			this.doPf({
				t: this.d,
				type: threePointer ? "pfTP" : "pfFG",
				fouler: this.shootingFouler(),
				shooter: p,
			});

			if (threePointer) {
				return this.doFt(p, 3);
			}

			return this.doFt(p, 2);
		}

		// Miss
		advanceClock();
		this.recordStat(this.o, p, "fga");
		let fgMissLogType: FgMissType | undefined;
		if (type === "tipIn") {
			this.recordStat(this.o, p, "fgaAtRim");
			fgMissLogType = "missTipIn";
		} else if (type === "putBack") {
			this.recordStat(this.o, p, "fgaAtRim");
			fgMissLogType = "missPutBack";
		} else if (type === "atRim") {
			this.recordStat(this.o, p, "fgaAtRim");
			fgMissLogType = "missAtRim";
		} else if (type === "lowPost") {
			this.recordStat(this.o, p, "fgaLowPost");
			fgMissLogType = "missLowPost";
		} else if (type === "midRange") {
			this.recordStat(this.o, p, "fgaMidRange");
			fgMissLogType = "missMidRange";
		} else if (type === "threePointer") {
			this.recordStat(this.o, p, this.longTwoStat("tpa"));
			fgMissLogType = "missTp";
		} else {
			throw new Error(`Should never happen ${fgMissLogType}`);
		}

		this.playByPlay.logEvent({
			type: fgMissLogType,
			t: this.o,
			pid: p.id,
			clock: this.t,
		});
		this.adv?.shotDone(false, undefined, this.d, this.playersOnCourt[this.d]);
		if (FLOW_DIAG.on) {
			this.flowShotDone(false, type);
		}
		if (p.ss) {
			this.ssMiss(p.ss);
		}

		return this.doReb();
	}

	// Advanced Tracking Stats: the play type of the shot that is up, and its closest defender (Matchup Defense: his assignment, otherwise
	// the defender in the same court slot, like the stock steal credit). Transition: the realistic possession model's transition chance,
	// or in the stock model a shot within 7 s of a defensive rebound or steal. Putback: a shot right after an offensive rebound (the
	// realistic model's quick putback chance, or within 3 s) at the rim or by the rebounder
	advShot(
		p: PlayerGameSim,
		passer: PlayerGameSim | undefined,
		type: ShotType,
		possessionStartsInFrontcourt: boolean,
		tipInFromOutOfBounds: boolean,
	) {
		const prev = this.prevPossessionOutcome;
		const transition = this.realPoss
			? this.advTransition
			: !possessionStartsInFrontcourt &&
				(prev === "stl" || prev === "drb") &&
				this.possessionLength <= 7;
		const quick = this.realPoss ? this.advQuick : this.possessionLength <= 3;
		const putback =
			prev === "orb" &&
			(type === "putBack" ||
				(quick && (p === this.lastOrbPlayer || type === "atRim")));
		const j = this.playersOnCourt[this.o].indexOf(p);
		const defender =
			this.matchupDefense && j >= 0
				? this.playersOnCourt[this.d][this.guards[this.d][j] ?? j]
				: this.playersOnCourt[this.d][j >= 0 ? j : 0];
		this.adv!.emphO = this.o;
		this.adv!.szZone = this.shotZones ? this.szZone : -1;
		this.adv!.szXfg = this.szXfg;
		this.adv!.ctLevel = this.contestLevelLast;
		this.adv!.rimProtector = this.lastRimProtector;
		this.adv!.shot(
			p,
			passer,
			this.spacingCreation ? this.creator : undefined,
			type,
			tipInFromOutOfBounds,
			transition,
			putback,
			defender,
			this.advThreePointers,
		);
		// Defense audit (hustle): some passes into shots were tipped by the passer's defender (tracking only, no random number)
		if (passer && this.matchupDefense) {
			this.adv!.deflection(this.defenderOf(passer), DEFENSE_AUDIT.deflPass);
		}
	}

	// Shot Zones: the sub-zone of the shot that is up (szZone, with its make shift szMake) and its expected FG% (szXfg). The xFG reads where
	// the shot is, the team defense and his man (Matchup Defense), an assist and spacing, not the shooter's skill
	szMake = 0;
	szShot(
		p: PlayerGameSim,
		type: ShotType,
		passer: PlayerGameSim | undefined,
		defender: PlayerGameSim | undefined,
		spacing: number,
		rushed: boolean,
	) {
		this.szMake = 0;
		let zone;
		if (type === "putBack" || type === "tipIn") {
			zone = SHOT_ZONE_INDEX.putback;
		} else if (type === "lowPost") {
			zone = SHOT_ZONE_INDEX.post;
		} else if (
			type === "threePointer" ||
			type === "midRange" ||
			type === "atRim"
		) {
			const picked = pickShotZone(
				type,
				p.sz ?? shotZoneProfile(p.pbpRatings),
				passer !== undefined,
				Math.random(),
				type === "threePointer" && this.simFixes ? this.usageRole(p) : 0.5,
			);
			// (offense audit R2: with the three-point line off, a "three" is a long two)
			if (type === "threePointer" && !this.advThreePointers) {
				picked.zone = SHOT_ZONE_INDEX.long;
				picked.make = 0;
			}
			zone = picked.zone;
			this.szMake = picked.make;
		} else {
			this.szZone = -1;
			return;
		}
		this.szZone = zone;
		this.szXfg = expectedFg(
			zone,
			this.team[this.d].compositeRating.defense,
			defender?.compositeRating.defense,
			passer !== undefined,
			spacing,
			rushed ? Math.sqrt(this.possessionLength / 8) : 1,
		);
	}

	// Game flow calibration counters: a field goal attempt by contest level
	flowShotDone(made: boolean, type: ShotType) {
		const ti = contestTypeIndex(type);
		if (ti >= 0 && this.contestLevelLast >= 0) {
			FLOW_DIAG.ctN[ti]![this.contestLevelLast]! += 1;
			if (made) {
				FLOW_DIAG.ctMake[ti]![this.contestLevelLast]! += 1;
			}
		}
	}

	// Game flow: the contest level of a shot (gameFlow.ts, SIM_FIX_CONTEST) from its score z: positive is tighter. One random number
	drawContest(
		ti: number,
		defender: PlayerGameSim | undefined,
		spacing: number,
		passer: PlayerGameSim | undefined,
		rushed: boolean,
	) {
		const C = SIM_FIX_CONTEST;
		let z = -C.center[ti]!;
		if (defender) {
			const r = defender.compositeRating;
			const v =
				ti <= 1
					? r.defensePerimeter
					: ti === 3
						? r.defenseInterior
						: 0.5 * (r.defensePerimeter + r.defenseInterior);
			z +=
				C.defender[ti]! *
				(v *
					this.defFatigue(
						this.fatigueLate(defender.stat.energy, this.isLateGame()),
					) -
					C.defRef[ti]!);
		}
		z +=
			C.help[ti]! * (ti === 0 ? this.helpZThree[this.d] : this.helpZ[this.d]) +
			C.rimProtector[ti]! * this.rimProtZ[this.d];
		z -= C.spacing * spacing;
		if (
			this.realPoss &&
			this.t > this.shotClock &&
			this.shotClock < C.lateSeconds
		) {
			z += (C.late * (C.lateSeconds - this.shotClock)) / C.lateSeconds;
		}
		if (ti <= 1) {
			z += passer === undefined ? C.pullUp[ti]! : C.catchShoot[ti]!;
		}
		if (this.advTransition) {
			z += C.transition;
		}
		if (rushed) {
			z += C.rushed;
		}
		const level = contestLevel(ti, z, Math.random());
		if (FLOW_DIAG.on) {
			flowSum("helpZ", this.helpZ[this.d]);
			flowSum("rimProtZ", this.rimProtZ[this.d]);
			flowSum("helpRimSel", this.helpRimSel[this.d]);
			FLOW_DIAG.zSum[ti]! += z;
			FLOW_DIAG.zN[ti]! += 1;
			FLOW_DIAG.deltaSum[ti]! += contestTables()[ti]!.make[level]!;
		}
		return level;
	}

	// Advanced Tracking Stats: a turnover by the offensive rebounder right after his rebound counts as a putback possession
	advPutbackTurnover(p: PlayerGameSim) {
		return (
			this.prevPossessionOutcome === "orb" &&
			p === this.lastOrbPlayer &&
			(!this.realPoss || this.advQuick)
		);
	}

	// 2K Badges: a shot's make effect (capped, then centered by the league calibration)
	badgeMakeDelta(
		type: ShotType,
		p: PlayerGameSim,
		passer: PlayerGameSim | undefined,
		defender: PlayerGameSim | undefined,
		selfCreated: boolean,
		situation: number,
		fatigue: number,
	) {
		if (type === "ft") {
			return 0;
		}
		// (Clutch Gene, inside the cap: the clutch weight of the moment)
		const clutchW = clutchSituationWeight(this.traitSituation(this.o));
		const x = shotMakeEffect(
			type,
			p,
			passer,
			defender,
			this.playersOnCourt[this.d],
			this.playersOnCourt[this.o],
			selfCreated,
			situation,
			fatigue,
			clutchW,
		);
		const key = calKey(type);
		// (its calibration: the mean raw Clutch Gene effect of a clutch-time shot, times the weight)
		const cal = BADGE_CAL[key] + BADGE_CAL.clutch * clutchW;
		if (BADGE_DIAG.on) {
			badgeDiag(key, x);
			badgeHolderDiag(key, p, x - cal);
			if (clutchW > 0) {
				badgeDiag(
					"clutch",
					clutchRaw(p, defender, this.playersOnCourt[this.d]),
				);
			}
		}
		return x - cal;
	}

	// 2K Badges: the best rim protector on the floor blocks more shots inside, the best Pterodactyl more of every shot, and a Slithery
	// shooter is blocked less inside (centered)
	badgeBlkMult(type: ShotType, p: PlayerGameSim) {
		const inside =
			type === "atRim" ||
			type === "lowPost" ||
			type === "putBack" ||
			type === "tipIn";
		const d = this.playersOnCourt[this.d];
		let x = 1 + BADGE_SIM.pterodactyl * maxScale(d, BI.pterodactyl);
		// (Chase-Down Artist: in transition)
		if (this.advTransition) {
			x *= 1 + BADGE_SIM.chaseDown * maxScale(d, BI.chaseDown);
		}
		if (inside) {
			x *=
				(1 + BADGE_SIM.rimProtectorBlk * maxScale(d, BI.rimProtector)) *
				(1 - BADGE_SIM.slithery * tierScale(p, BI.slithery));
		}
		if (BADGE_DIAG.on) {
			badgeDiag("blk", x);
		}
		return x / BADGE_CAL.blk;
	}

	// 2K Badges: Charge Taker, the chance that a drive or post-up against him is an offensive foul, and the driver's Body Control (fewer)
	// (relative, centered)
	badgeOffFoulMult(defender: PlayerGameSim, p: PlayerGameSim) {
		const x =
			(1 + BADGE_SIM.chargeTaker * tierScale(defender, BI.chargeTaker)) *
			(1 - BADGE_SIM.bodyControl * tierScale(p, BI.bodyControl));
		if (BADGE_DIAG.on) {
			badgeDiag("offFoul", x);
		}
		return x / BADGE_CAL.offFoul;
	}

	// 2K Badges: Big Stage, his make probability in playoff games (centered; the calibration is measured over every shot, as a stand-in
	// for playoff shots)
	badgeBigStageDelta(p: PlayerGameSim) {
		if (!this.bigGame && !BADGE_DIAG.on) {
			return 0;
		}
		const x = BADGE_SIM.bigStage * tierScale(p, BI.bigStage);
		if (BADGE_DIAG.on) {
			badgeDiag("bigStage", x);
		}
		return this.bigGame ? x - BADGE_CAL.bigStage : 0;
	}

	// 2K Badges: Outlet Passer, the rebounding team's transition chance after a defensive rebound (relative, centered)
	badgeTransitionMult() {
		const x =
			(1 +
				BADGE_SIM.outletPasser *
					maxScale(this.playersOnCourt[this.o], BI.outletPasser)) *
			(1 -
				BADGE_SIM.transitionStopper *
					maxScale(this.playersOnCourt[this.d], BI.transitionStopper));
		if (BADGE_DIAG.on) {
			badgeDiag("transition", x);
		}
		return x / BADGE_CAL.transition;
	}

	// 2K Badges: Iron Lungs and Workhorse, his energy drain on the court, and the opponents' best Brick Wall (BADGE_SIM.brickWall x his
	// scale, worked out once per team per update) (relative, centered)
	badgeEnergyMult(p: PlayerGameSim, brickWall: number) {
		const x =
			(1 -
				BADGE_SIM.ironLungs * tierScale(p, BI.ironLungs) -
				BADGE_SIM.workhorse * tierScale(p, BI.workhorse)) *
			(1 + brickWall);
		if (BADGE_DIAG.on) {
			badgeDiag("energy", x);
		}
		return x / BADGE_CAL.energy;
	}

	// 2K Badges: Iron Man, his injury rate in games (relative, centered; per player and possession on the court)
	badgeInjuryMult(p: PlayerGameSim) {
		const x = 1 - BADGE_SIM.ironMan * tierScale(p, BI.ironMan);
		if (BADGE_DIAG.on) {
			badgeDiag("injury", x);
		}
		return x / BADGE_CAL.injury;
	}

	// 2K Badges: defensive rebound probability shift (centered). A blocked ball still in play: each side's best Loose Ball Hound too
	badgeDrbDelta(afterBlock: boolean) {
		const d = this.playersOnCourt[this.d];
		const o = this.playersOnCourt[this.o];
		const k = BADGE_SIM;
		let x =
			k.boxoutBeast * maxScale(d, BI.boxoutBeast) +
			k.reboundChaser * maxScale(d, BI.reboundChaser) -
			k.putbackBossOrb * maxScale(o, BI.putbackBoss) -
			k.reboundChaser * maxScale(o, BI.reboundChaser) -
			k.hustleRebounder * maxScale(o, BI.hustleRebounder);
		if (afterBlock) {
			x +=
				k.looseBallHound *
				(maxScale(d, BI.looseBallHound) - maxScale(o, BI.looseBallHound));
		}
		if (BADGE_DIAG.on) {
			badgeDiag("drb", x);
		}
		return x - BADGE_CAL.drb;
	}

	/**
	 * Probability that a shot taken this possession is blocked.
	 *
	 * @return {number} Probability from 0 to 1.
	 */
	probBlk() {
		return (
			this.ga.blockFactor *
			0.2 *
			this.team[this.d].compositeRating.blocking ** 2
		);
	}

	// Expanded ratings: block probability. Shots at the rim and in the post are blocked more by long, interior defenses (the blocking
	// composite reads wingspan and interior defense) and less when the shooter is long himself (finishing over defenders); jump shots
	// a little less. Calibrated so league blocks stay the same (docs/native-features.md, Expanded ratings).
	probBlkExpanded(p: PlayerGameSim, type: ShotType) {
		let factor = EXPANDED_BLK_FACTOR;
		if (
			type === "atRim" ||
			type === "lowPost" ||
			type === "putBack" ||
			type === "tipIn"
		) {
			factor *= helpers.bound(
				1 -
					EXPANDED_FINISH_OVER *
						(p.compositeRating.length - EXPANDED_LENGTH_REF),
				0.7,
				1.3,
			);
		} else {
			factor *= EXPANDED_BLK_JUMPER_FACTOR;
		}
		return this.probBlk() * factor;
	}

	// Expanded ratings: the defense a shot faces. Shots at the rim and in the post are contested by the interior defense, jump shots by
	// the perimeter defense, each mixed with the overall team defense (calibrated to the same league average as the stock "defense")
	// Position-aware team composites without expanded ratings: shots inside are defended more by the bigs, jumpers by the smaller
	// players (half the plain team defense, half the weighted one, like shotDefenseExpanded)
	shotDefensePositional(type: ShotType) {
		const ratings = this.team[this.d].compositeRating;
		if (
			type === "atRim" ||
			type === "lowPost" ||
			type === "putBack" ||
			type === "tipIn"
		) {
			return 0.5 * ratings.defense + 0.5 * ratings.defenseInside;
		}
		return 0.5 * ratings.defense + 0.5 * ratings.defenseOutside;
	}

	shotDefenseExpanded(type: ShotType) {
		const ratings = this.team[this.d].compositeRating;
		if (
			type === "atRim" ||
			type === "lowPost" ||
			type === "putBack" ||
			type === "tipIn"
		) {
			return (
				0.5 * ratings.defense +
				0.5 * ratings.defenseInterior +
				EXPANDED_INTERIOR_OFFSET
			);
		}
		return (
			0.5 * ratings.defense +
			0.5 * ratings.defensePerimeter +
			EXPANDED_PERIMETER_OFFSET
		);
	}

	/**
	 * Blocked shot.
	 *
	 * @param {number} shooter Integer from 0 to 4 representing the index of this.playersOnCourt[this.o] for the shooting player.
	 * @return {string} Output of this.doReb.
	 */
	doBlk(p: PlayerGameSim, type: ShotType) {
		if (p.ss) {
			this.ssMiss(p.ss);
		}
		this.recordStat(this.o, p, "ba");
		this.recordStat(this.o, p, "fga");

		if (type === "atRim" || type === "tipIn" || type === "putBack") {
			this.recordStat(this.o, p, "fgaAtRim");
		} else if (type === "lowPost") {
			this.recordStat(this.o, p, "fgaLowPost");
		} else if (type === "midRange") {
			this.recordStat(this.o, p, "fgaMidRange");
		} else if (type === "threePointer") {
			this.recordStat(this.o, p, this.longTwoStat("tpa"));
		}

		// Defense audit #4/#7: with Game Sim Fixes and Matchup Defense part of the block credit goes to the shot's rim protector (at the
		// rim) or the shooter's own defender (only who gets it changes, the same one random number)
		this.creditFocus =
			this.simFixes && this.matchupDefense
				? ((type === "atRim" || type === "putBack" || type === "tipIn"
						? this.lastRimProtector
						: undefined) ?? this.lastShotDefender)
				: undefined;
		this.creditFocusShare = DEFENSE_AUDIT.blockOnBall;
		const p2 = this.pickPlayer("blocking", this.d, 10);
		this.creditFocus = undefined;
		this.recordStat(this.d, p2, "blk");
		this.adv?.shotDone(false, p2, this.d, this.playersOnCourt[this.d]);
		if (FLOW_DIAG.on) {
			this.flowShotDone(false, type);
		}
		this.noteDefensiveStop("blk", p2, p, type);
		let blockLogType: BlockType | undefined;
		if (type === "tipIn") {
			blockLogType = "blkTipIn";
		} else if (type === "putBack") {
			blockLogType = "blkPutBack";
		} else if (type === "lowPost") {
			blockLogType = "blkLowPost";
		} else if (type === "midRange") {
			blockLogType = "blkMidRange";
		} else if (type === "threePointer") {
			blockLogType = "blkTp";
		} else if (type === "atRim") {
			blockLogType = "blkAtRim";
		} else {
			throw new Error(`Should never happen ${type}`);
		}
		this.playByPlay.logEvent({
			type: blockLogType,
			t: this.d,
			pid: p2.id,
			clock: this.t,
		});
		if (this.simFixes) {
			return this.blockedBallOutcome();
		}
		return this.doReb();
	}

	// Game Sim Fixes: where a blocked shot goes. Out of bounds off the blocker (the offense keeps the ball, without a new shot clock), or
	// a loose ball the defense usually gets
	blockedBallOutcome() {
		if (this.t === 0) {
			return "endOfPeriod" as const;
		}
		if (Math.random() < SIM_FIX_BLOCK.oob) {
			this.afterShotAttempt = false;
			this.advanceClockSeconds(Math.min(this.t, uniform(0.1, 0.7)));
			if (this.t === 0) {
				return "endOfPeriod" as const;
			}
			if (FLOW_DIAG.on) {
				flowCount("blkOob");
			}
			return this.doOutOfBounds(1);
		}
		return this.doReb(false, true);
	}

	/**
	 * Field goal.
	 *
	 * Simulate a successful made field goal.
	 *
	 * @param {number} shooter Integer from 0 to 4 representing the index of this.playersOnCourt[this.o] for the shooting player.
	 * @param {number} shooter Integer from 0 to 4 representing the index of this.playersOnCourt[this.o] for the passing player, who will get an assist. -1 if no assist.
	 * @param {number} type 2 for a two pointer, 3 for a three pointer.
	 * @return {string} fg, orb, or drb (latter two are for and ones)
	 */
	doFg(
		p: PlayerGameSim,
		passer: PlayerGameSim | undefined,
		type: ShotType,
		andOne: boolean = false,
	) {
		const pid = p.id;
		// Shot Share Model: the hot hand (the team feeds him for its next few shooter draws)
		// (Breakout nights: a role player's lasts longer, and also starts on a heater)
		if (p.ss) {
			p.ss.streak += 1;
			p.ss.cold = 0;
			if (p.ss.streak >= p.ss.hotAfter) {
				p.ss.hot = p.ss.hotPossN;
			} else if (p.ss.rf > 0 && p.ss.hot === 0 && onHeater(p.stat)) {
				p.ss.hot = p.ss.hotPossN;
			}
		}
		this.recordStat(this.o, p, "fga");
		this.recordStat(this.o, p, "fg");
		this.recordStat(this.o, p, "pts", 2); // 2 points for 2's

		let fouler;
		if (andOne) {
			fouler = this.shootingFouler() ?? this.pickPlayer("fouling", this.d, 1);
		}

		let fgMakeLogType: FgMakeType | undefined;
		if (type === "tipIn") {
			this.recordStat(this.o, p, "fgaAtRim");
			this.recordStat(this.o, p, "fgAtRim");
			fgMakeLogType = andOne ? "fgTipInAndOne" : "fgTipIn";
		} else if (type === "putBack") {
			this.recordStat(this.o, p, "fgaAtRim");
			this.recordStat(this.o, p, "fgAtRim");
			fgMakeLogType = andOne ? "fgPutBackAndOne" : "fgPutBack";
		} else if (type === "atRim") {
			this.recordStat(this.o, p, "fgaAtRim");
			this.recordStat(this.o, p, "fgAtRim");
			fgMakeLogType = andOne ? "fgAtRimAndOne" : "fgAtRim";
		} else if (type === "lowPost") {
			this.recordStat(this.o, p, "fgaLowPost");
			this.recordStat(this.o, p, "fgLowPost");
			fgMakeLogType = andOne ? "fgLowPostAndOne" : "fgLowPost";
		} else if (type === "midRange") {
			this.recordStat(this.o, p, "fgaMidRange");
			this.recordStat(this.o, p, "fgMidRange");
			fgMakeLogType = andOne ? "fgMidRangeAndOne" : "fgMidRange";
		} else if (type === "threePointer") {
			if (this.ga.threePointers) {
				this.recordStat(this.o, p, "pts"); // Extra point for 3's
			}
			this.recordStat(this.o, p, this.longTwoStat("tpa"));
			this.recordStat(this.o, p, this.longTwoStat("tp"));
			fgMakeLogType = andOne ? "tpAndOne" : "tp";
		} else {
			throw new Error(`Should never happen ${type}`);
		}
		if (passer !== undefined) {
			this.recordStat(this.o, passer, "ast");
		}

		const baseLogInformation = {
			t: this.o,
			pid,
			clock: this.t,
			pidFoul: fouler?.id,
		};
		let defender: PlayerGameSim | undefined = fouler;

		// assign correct log events
		if (fgMakeLogType === "fgPutBackAndOne" || fgMakeLogType === "fgPutBack") {
			this.playByPlay.logEvent({
				...baseLogInformation,
				type: fgMakeLogType,
			});
		} else if (
			fgMakeLogType === "fgAtRimAndOne" ||
			fgMakeLogType === "fgAtRim"
		) {
			// Randomly pick a name to be dunked on
			const pDefense = fouler ?? this.pickPlayer("blocking", this.d, 5);
			defender = pDefense;
			const pidDefense = pDefense.id;

			this.playByPlay.logEvent({
				...baseLogInformation,
				type: fgMakeLogType,
				pidDefense,
				pidAst: passer?.id,
			});
		} else {
			this.playByPlay.logEvent({
				...baseLogInformation,
				type: fgMakeLogType,
				pidAst: passer?.id,
			});
		}
		this.recordLastScore(this.o, p, type, passer, defender);
		this.adv?.shotDone(true, undefined, this.d, this.playersOnCourt[this.d]);
		if (FLOW_DIAG.on) {
			this.flowShotDone(true, type);
		}

		if (andOne && !this.elamDone) {
			this.doPf({ t: this.d, type: "pfAndOne", shooter: p, fouler });
			return this.doFt(p, 1); // fg, orb, or drb
		}

		// In the last 2 minutes of a period, stop clock after made FG
		if (this.t <= 2 * 60) {
			this.isClockRunning = false;
		}

		return "fg";
	}

	/**
	 * Probability that a shot taken this possession is assisted.
	 *
	 * @return {number} Probability from 0 to 1.
	 */
	probAst() {
		return (
			((0.6 * (2 + this.team[this.o].compositeRating.passing)) /
				(2 + this.team[this.d].compositeRating.defense)) *
			this.ga.assistFactor *
			(this.coachSys ? this.cs[this.o].ast : 1)
		);
	}

	// Coaching systems: late in a close game (final period or overtime, last 5 minutes, within 8)
	// Player traits (competitiveness): the game is within COMPETE_MARGIN points
	closeGame() {
		return (
			Math.abs(this.team[0].stat.pts - this.team[1].stat.pts) <= COMPETE_MARGIN
		);
	}

	isClutchTime() {
		return (
			this.team[0].stat.ptsQtrs.length >= this.numPeriods &&
			this.t <= 300 &&
			Math.abs(this.team[0].stat.pts - this.team[1].stat.pts) <= 8
		);
	}

	// Star & Clutch Calibration: clutch time as the NBA counts it (and as Advanced Tracking Stats record it), the last 5 minutes of the final
	// period or overtime within 5
	isClutchNba() {
		return (
			this.team[0].stat.ptsQtrs.length >= this.numPeriods &&
			this.t <= 300 &&
			Math.abs(this.team[0].stat.pts - this.team[1].stat.pts) <= 5
		);
	}

	// Star & Clutch Calibration: in clutch time the stars take over (a multiplier on the shooter and creator draw powers)
	clutchUsageMult() {
		return this.starClutchCal && this.isClutchNba() ? CLUTCH.usage : 1;
	}

	// Power on the usage composite when picking the shooter: 1.25 stock, more for star-centric systems and, late, for closers
	usagePower() {
		if (!this.coachSys) {
			return 1.25 * this.clutchUsageMult();
		}
		const cs = this.cs[this.o];
		return (
			1.25 *
			cs.usage *
			(this.isClutchTime() ? cs.clutchUsage : 1) *
			this.clutchUsageMult()
		);
	}

	// Spacing & Shot Creation: power on the creation composite when picking the creator (the coach's usage multipliers apply)
	creationPower() {
		// (End-of-Game Intelligence: a late-game isolation goes to the best creator)
		const iso = this.lateIso ? ENDGAME.isoCreatorPower : 1;
		if (!this.coachSys) {
			return CREATION_POWER * this.clutchUsageMult() * iso;
		}
		const cs = this.cs[this.o];
		return (
			CREATION_POWER *
			cs.usage *
			(this.isClutchTime() ? cs.clutchUsage : 1) *
			this.clutchUsageMult() *
			iso
		);
	}

	// Realistic Play Types: a shooter who can create sometimes creates for himself (pick-and-roll or isolation), by his creation composite
	maybeSelfCreate(shooter: PlayerGameSim) {
		if (this.creator === undefined || this.creator === shooter) {
			return;
		}
		let prob =
			Math.min(
				PLAY_TYPES.selfMax,
				PLAY_TYPES.selfSlope *
					((shooter.compositeRating.creation ?? 0) - PLAY_TYPES.selfMin),
			) * (this.offEmph ? this.oe[this.o].selfCreate : 1);
		// Offense audit S2 (Game Sim Fixes): by his creation rank in the five, so the lead creator makes his own shots and a big mostly
		// finishes others' (the same random number)
		if (this.simFixes) {
			prob *= SIM_FIX_CREATION_RANK.self[this.creationRank(shooter)]!;
		}
		// End-of-Game Intelligence: in a late-game isolation a shooter who can create goes on his own more often (the same random number)
		if (this.lateIso && prob > 0) {
			prob += (1 - prob) * ENDGAME.isoSelf;
		}
		if (prob > 0 && Math.random() < prob) {
			this.creator = shooter;
		}
	}

	// Offense audit R2 (Game Sim Fixes): with the three-point line off, a "three" is a long two, so it is recorded as a mid-range attempt,
	// not tpa/tp (2·FG + 3P + FT = PTS, and eFG%, TS%, shot zones and the learned zone tendencies read it right)
	longTwoStat(stat: "tpa" | "tp") {
		if (this.ga.threePointers || !this.simFixes) {
			return stat;
		}
		return stat === "tpa" ? "fgaMidRange" : "fgMidRange";
	}

	// Shot Zones (offense audit S4): his usage rank among his team's players on the court, 0 (the top) to 1 (the lowest)
	usageRole(p: PlayerGameSim) {
		const lineup = this.playersOnCourt[this.o];
		if (lineup.length < 2) {
			return 0.5;
		}
		const u = p.compositeRating.usage;
		let rank = 0;
		for (const q of lineup) {
			if (q !== p && q.compositeRating.usage > u) {
				rank += 1;
			}
		}
		return rank / (lineup.length - 1);
	}

	// His rank (0 = best) by the creation composite among his team's players on the court
	creationRank(p: PlayerGameSim) {
		const c = p.compositeRating.creation ?? 0;
		let rank = 0;
		for (const q of this.playersOnCourt[this.o]) {
			if (q !== p && (q.compositeRating.creation ?? 0) > c) {
				rank += 1;
			}
		}
		return rank > 4 ? 4 : rank;
	}

	// Spacing & Shot Creation: who passes to shooter p, the creator unless he is the shooter himself
	creatorPasser(p: PlayerGameSim) {
		const creator = this.creator;
		if (
			creator !== undefined &&
			creator !== p &&
			this.playersOnCourt[this.o].includes(creator)
		) {
			if (
				this.simFixes &&
				// (not the doubled star's kick-out: that pass is his)
				creator !== this.ssPickKick &&
				this.creationRank(creator) === 0 &&
				Math.random() > SIM_FIX_CREATION_RANK.leadPasserKeep
			) {
				return this.pickPlayer(
					"creation",
					this.o,
					this.playTypes ? PLAY_TYPES.astSelfPower : 1,
					p,
				);
			}
			return creator;
		}
		return this.pickPlayer("creation", this.o, this.creationPower(), p);
	}

	// Spacing & Shot Creation: is a shot of this type assisted, and by whom
	drawAssist(p: PlayerGameSim, type: ShotType, selfCreated: boolean) {
		// Shot Share Model: the doubled star's kick-out is an assisted catch-and-shoot attempt (no random number drawn)
		if (this.ssKickFor(p) !== undefined) {
			return this.ssPickKick;
		}
		const typeFactor =
			type === "threePointer"
				? CREATION.astThree
				: type === "atRim"
					? CREATION.astRim
					: type === "lowPost"
						? CREATION.astPost
						: CREATION.astMid;
		const prob =
			this.probAst() *
			typeFactor *
			(selfCreated ? CREATION.astSelf : CREATION.astOther) *
			// (End-of-Game Intelligence: a late-game isolation has no handoff or re-screen)
			(this.lateIso && selfCreated ? ENDGAME.isoAst : 1) *
			(this.playTypes
				? PLAY_TYPES.ast *
					(selfCreated
						? type !== "threePointer"
							? PLAY_TYPES.astSelfTwo
							: PLAY_TYPES.astSelfThree
						: 1)
				: 1) *
			// (offense audit S2: by his creation rank in the five, the lead creator's own shots are assisted less, the others' more)
			(this.simFixes
				? selfCreated
					? SIM_FIX_CREATION_RANK.astSelf[this.creationRank(p)]!
					: SIM_FIX_CREATION_RANK.astOther[this.creationRank(p)]!
				: 1);
		if (prob > Math.random()) {
			const passer = this.drawAssistPasser(p, type, selfCreated);
			// Game Sim Fixes (sim audit 3, second pass): a passer with astGameFrom assists in this game already gets the next one
			// astGameDecay ^ (the excess) as often, else the ball moves on to a teammate (the defense takes him away)
			if (this.simFixes && passer !== undefined) {
				const extra = passer.stat.ast - SIM_FIX_CREATION_RANK.astGameFrom;
				const td =
					Math.min(passer.stat.orb + passer.stat.drb, passer.stat.ast) -
					SIM_FIX_CREATION_RANK.tdGameFrom;
				if (
					(extra > 0 || td > 0) &&
					Math.random() >
						SIM_FIX_CREATION_RANK.astGameDecay ** Math.max(0, extra) *
							SIM_FIX_CREATION_RANK.tdGameDecay ** Math.max(0, td)
				) {
					return this.pickPlayer(
						"creation",
						this.o,
						this.playTypes ? PLAY_TYPES.astSelfPower : 1,
						p,
					);
				}
			}
			return passer;
		}
		return undefined;
	}

	// Who passes into an assisted shot
	drawAssistPasser(p: PlayerGameSim, type: ShotType, selfCreated: boolean) {
		// Realistic Play Types: the handoff or re-screen into a self-created two can come from any teammate, so it is spread more
		// evenly than a creator's pass (the steep creation power would credit nearly all of them to the team's lead creator)
		if (this.playTypes && selfCreated && type !== "threePointer") {
			return this.pickPlayer("creation", this.o, PLAY_TYPES.astSelfPower, p);
		}
		return this.creatorPasser(p);
	}

	// Coaching systems: change to the make probability of a shot (scheme fit, coaching strengths, installation, late-game management, and
	// in the stock possession model an easier shot after a defensive rebound against a team that crashed the glass)
	coachMakeDelta() {
		const o = this.cs[this.o];
		const d = this.cs[this.d];
		let delta = o.make + d.dMake;
		if (this.isClutchTime()) {
			delta += o.clutchMake - d.clutchMake;
		}
		if (!this.realPoss && this.prevPossessionOutcome === "drb") {
			delta += 0.06 * (d.oppTransition - 1);
		}
		return delta;
	}

	// This runs before an overtime period is played, so all these shots lead to another overtime period, not the end of the game
	checkGameTyingShot() {
		// can assume that the last scoring play tied the game
		const play = this.lastScoringPlay.at(-1);

		if (!play || this.elamActive) {
			return;
		}

		let shotType = "a basket";

		switch (play.type) {
			case "atRim":
			case "tipIn":
			case "putBack":
			case "lowPost":
			case "midRange":
				break;

			case "threePointer":
				shotType = "a three-pointer";
				break;

			case "ft": {
				shotType = "a free throw";

				const prevPlay = this.lastScoringPlay.at(-2);
				if (play && prevPlay) {
					if (prevPlay.team === play.team) {
						switch (prevPlay.type) {
							case "atRim":
							case "tipIn":
							case "putBack":
							case "lowPost":
							case "midRange":
								shotType = "a three-point play";
								break;

							case "threePointer":
								shotType = "a four-point play";
								break;

							case "ft":
								if (
									this.lastScoringPlay.at(-3)?.team === play.team &&
									this.lastScoringPlay.at(-3)?.type === "ft"
								) {
									shotType = "three free throws";
								} else {
									shotType = "two free throws";
								}

								break;

							default:
						}
					}
				}

				break;
			}

			default:
		}

		const team = this.team[play.team];
		const p = play.player;
		let eventText = `<a href="${helpers.leagueUrl(["player", p.id])}">${
			p.name
		}</a> made ${shotType}`;

		if (play.time > 0) {
			eventText += ` with ${formatClock(play.time)} seconds remaining`;
		} else {
			eventText +=
				play.type === "ft" ? " with no time on the clock" : " at the buzzer";
		}

		const otLabel = helpers.overtimeCounter(
			this.team[0].stat.ptsQtrs.length - this.numPeriods + 1,
		);
		eventText += ` to force ${otLabel} overtime`;
		this.clutchPlays.push({
			text: eventText,
			showNotification: team.id === g.get("userTid"),
			pids: [p.id],
			tids: [team.id],
			meta: {
				...this.scoringMeta(this.lastScoringPlay.length - 1, "forceOT"),
				otLabel,
			},
		});
	}

	// This runs after the game ends (except shootout) so it could be a game-tying shot if the game will end in a tie or shootout
	checkGameWinner() {
		if (this.lastScoringPlay.length === 0) {
			return;
		}

		const winner = getWinner([this.team[0].stat, this.team[1].stat])!;
		const loser = winner === 0 ? 1 : 0;
		const finalMargin =
			winner === -1
				? 0
				: this.team[winner].stat.pts - this.team[loser].stat.pts;
		let margin = finalMargin;

		// work backwards from last scoring plays, check if any resulted in a tie-break or lead change
		let pts = 0;
		let shotType = "basket";
		for (let i = this.lastScoringPlay.length - 1; i >= 0; i--) {
			const play = this.lastScoringPlay[i]!;

			switch (play.type) {
				case "atRim":
				case "tipIn":
				case "putBack":
				case "lowPost":
				case "midRange":
					pts = 2;
					break;

				case "threePointer":
					shotType = "three-pointer";
					pts = 3;
					break;

				case "ft":
					// Special handling for free throws
					shotType = "free throw";

					if (i > 0) {
						const prevPlay = this.lastScoringPlay[i - 1]!;

						if (prevPlay.team === play.team) {
							switch (prevPlay.type) {
								// cases where the basket ties the game, and the and-one wins it
								case "atRim":
								case "tipIn":
								case "putBack":
								case "lowPost":
								case "midRange":
									shotType = "three-point play";
									break;

								case "threePointer":
									shotType = "four-point play";
									break;

								default:
							}
						}
					}

					pts = 1;
					break;

				default:
			}

			margin -= winner === -1 || play.team === winner ? pts : -pts;

			if (margin <= 0) {
				const team = this.team[play.team];
				const p = play.player;

				const winningOrTying = winner === -1 ? "game-tying" : "game-winning";

				let eventText = `<a href="${helpers.leagueUrl([
					"player",
					p.id,
				])}">${p.name}</a> made a ${winningOrTying} ${shotType}`;

				if (!this.elamActive) {
					if (play.time > 0) {
						eventText += ` with ${formatClock(play.time)} seconds remaining`;
					} else {
						eventText +=
							play.type === "ft"
								? " with no time on the clock"
								: " at the buzzer";
					}
				}

				if (winner === -1 && this.shootoutRounds > 0) {
					eventText += " to force a shootout";
				}

				this.clutchPlays.push({
					text: eventText,
					showNotification: team.id === g.get("userTid"),
					pids: [p.id],
					tids: [team.id],
					meta: {
						...this.scoringMeta(i, winner === -1 ? "tying" : "winner"),
						shootout: winner === -1 && this.shootoutRounds > 0,
					},
				});
				return;
			}
		}
	}

	// Flavor metadata for the scoring play at this.lastScoringPlay[i] (only reads what the sim already recorded)
	scoringMeta(
		i: number,
		kind: "winner" | "tying" | "forceOT",
	): Extract<ClutchMeta, { kind: "winner" | "tying" | "forceOT" }> {
		const play = this.lastScoringPlay[i]!;
		const prev = this.lastScoringPlay[i - 1];
		let finish: "and1" | "and1Three" | "twoFt" | "threeFt" | undefined;
		let fgPlay = play;
		if (play.type === "ft" && prev && prev.team === play.team) {
			if (prev.type === "threePointer") {
				finish = "and1Three";
				fgPlay = prev;
			} else if (prev.type === "ft") {
				if (kind === "forceOT") {
					const prev2 = this.lastScoringPlay[i - 2];
					finish =
						prev2 && prev2.team === play.team && prev2.type === "ft"
							? "threeFt"
							: "twoFt";
				}
			} else {
				finish = "and1";
				fgPlay = prev;
			}
		}
		return {
			kind,
			player: ref(play.player),
			shot: play.type as Extract<ClutchMeta, { kind: "winner" }>["shot"],
			finish,
			time: play.time,
			elam: this.elamActive,
			ast: fgPlay.ast ? ref(fgPlay.ast) : undefined,
			def: fgPlay.def ? ref(fgPlay.def) : undefined,
		};
	}

	// A block, steal or forced turnover by the defense in the last 10 seconds of the 4th quarter or overtime, with the defense tied or
	// ahead by no more than the offense could have scored on the play (2 or 3 for a block, 3 otherwise), so it stopped a go-ahead or tying
	// score. Only a candidate: checkDefensiveStop keeps it if the defense went on to win in that period and the offense never scored again.
	noteDefensiveStop(
		play: "blk" | "stl" | "tov",
		defender: PlayerGameSim,
		opp: PlayerGameSim,
		shot?: ShotType,
	) {
		const period = this.team[0].stat.ptsQtrs.length;
		if (period < this.numPeriods || this.t > 10 || this.elamActive) {
			return;
		}
		const lead = this.team[this.d].stat.pts - this.team[this.o].stat.pts;
		const maxPts = play === "blk" && shot !== "threePointer" ? 2 : 3;
		if (lead < 0 || lead > maxPts) {
			return;
		}
		this.defensiveStop = {
			t: this.d,
			period,
			oppPts: this.team[this.o].stat.pts,
			meta: {
				kind: "defense",
				play,
				player: ref(defender),
				opp: ref(opp),
				shot: shot as Extract<ClutchMeta, { kind: "defense" }>["shot"],
				time: this.t,
				lead,
			},
		};
	}

	checkDefensiveStop() {
		const stop = this.defensiveStop;
		if (!stop) {
			return;
		}
		const winner = getWinner([this.team[0].stat, this.team[1].stat]);
		const other = stop.t === 0 ? 1 : 0;
		if (
			winner !== stop.t ||
			stop.period !== this.team[0].stat.ptsQtrs.length ||
			this.team[other].stat.pts !== stop.oppPts
		) {
			return;
		}
		const { meta } = stop;
		const verb =
			meta.play === "blk"
				? "blocked"
				: meta.play === "stl"
					? "stole the ball from"
					: "forced a turnover by";
		const team = this.team[stop.t];
		this.clutchPlays.push({
			text: `<a href="${helpers.leagueUrl(["player", meta.player.pid])}">${
				meta.player.name
			}</a> ${verb} <a href="${helpers.leagueUrl(["player", meta.opp.pid])}">${
				meta.opp.name
			}</a> with ${formatClock(meta.time)} seconds remaining to preserve the win`,
			showNotification: team.id === g.get("userTid"),
			pids: [meta.player.pid],
			tids: [team.id],
			meta,
		});
	}

	recordLastScore(
		teamnum: TeamNum,
		playernum: PlayerGameSim,
		type: ShotType,
		ast?: PlayerGameSim,
		def?: PlayerGameSim,
	) {
		// only record plays in the fourth quarter or overtime...
		if (this.team[0].stat.ptsQtrs.length < this.numPeriods) {
			return;
		}

		// ...in the last 24 seconds...
		if (this.t > 24) {
			return;
		}

		// ...when the lead is 3 or less
		if (Math.abs(this.team[0].stat.pts - this.team[1].stat.pts) > 4) {
			return;
		}

		const currPlay = {
			team: teamnum,
			player: playernum,
			type,
			time: this.t,
			ast,
			def,
		};

		if (!this.lastScoringPlay[0]) {
			this.lastScoringPlay.push(currPlay);
		} else {
			const lastPlay = this.lastScoringPlay[0];

			if (lastPlay.time !== currPlay.time) {
				this.lastScoringPlay = [];
			}

			this.lastScoringPlay.push(currPlay);
		}
	}

	// 95% max, a 75 FT rating gets you 90%, and a 25 FT rating gets you 60%. Player traits: clutch free throw shooting
	freeThrowProb(t: TeamNum, p: PlayerGameSim) {
		// The FT accuracy factor scales the whole probability (it used to scale only the ratings part, so a factor of 0 still made 45%)
		let base =
			this.ga.ftAccuracyFactor * (p.compositeRating.shootingFT * 0.6 + 0.45);
		// 2K Badges: Free-Throw Ace, Set Shot Specialist, and Ice Water in clutch time (centered)
		if (this.badgeSim) {
			let x =
				BADGE_SIM.freeThrowAce * tierScale(p, BI.freeThrowAce) +
				BADGE_SIM.setShotSpecialist * tierScale(p, BI.setShotSpecialist);
			const ice = tierScale(p, BI.iceWater);
			if (ice > 0) {
				x +=
					BADGE_SIM.iceWater *
					ice *
					clutchSituationWeight(this.traitSituation(t));
			}
			if (BADGE_DIAG.on) {
				badgeDiag("ft", x);
			}
			base += x - BADGE_CAL.ft;
		}
		if (this.traitsOn && p.traitEffects) {
			return helpers.bound(
				base +
					p.traitEffects.clutchFtModifier(this.traitSituation(t)) +
					(this.bigGame ? p.traitEffects.bigGameFtDelta : 0),
				0,
				0.95,
			);
		}
		return helpers.bound(base, 0, 0.95);
	}

	// oneAndOne: the second shot is only taken if the first one is made
	doFt(p: PlayerGameSim, amount: number, oneAndOne: boolean = false) {
		const ftp = this.freeThrowProb(this.o, p);

		let outcome: PossessionOutcome | undefined;

		for (let i = 0; i < amount; i++) {
			this.recordStat(this.o, p, "fta");

			if (Math.random() < ftp) {
				// Between 60% and 90%
				this.recordStat(this.o, p, "ft");
				this.recordStat(this.o, p, "pts");
				this.playByPlay.logEvent({
					type: "ft",
					t: this.o,
					pid: p.id,
					clock: this.t,
				});
				outcome = "ft";
				this.recordLastScore(this.o, p, "ft");

				if (this.elamDone) {
					break;
				}
			} else {
				this.playByPlay.logEvent({
					type: "missFt",
					t: this.o,
					pid: p.id,
					clock: this.t,
				});
				outcome = undefined;
				if (oneAndOne) {
					break;
				}
			}
		}

		if (outcome === "ft") {
			this.isClockRunning = false;
		} else {
			this.isClockRunning = true;
			outcome = this.doReb(true);
		}

		return outcome;
	}

	// Game Sim Fixes: an offensive foul on a drive or post-up (a turnover and a personal foul on the ball handler, not a team foul).
	// Returns undefined if there is no foul (one random draw)
	maybeOffensiveFoul(p: PlayerGameSim) {
		const ind = this.playersOnCourt[this.o].indexOf(p);
		const defender = this.matchupDefense
			? (this.defenderOf(p) ?? this.playersOnCourt[this.d][0])
			: this.playersOnCourt[this.d][ind >= 0 ? ind : 0];
		if (!defender) {
			return;
		}
		const { base, k } = SIM_FIX_OFF_FOUL;
		const risk = p.compositeRating.offFoulRisk ?? 0.5;
		const draw = defender.compositeRating.drawingCharges ?? 0.5;
		let prob =
			base *
			Math.max(0, 1 + k * (risk - 0.5)) *
			Math.max(0, 1 + k * (draw - 0.5));
		// 2K Badges: Charge Taker, the defender (centered)
		if (this.badgeSim) {
			prob *= this.badgeOffFoulMult(defender, p);
		}
		// (sim audit rec 3: a driver in foul trouble is careful too)
		prob *= this.foulCareful(p);
		if (Math.random() >= prob) {
			return;
		}

		this.isClockRunning = false;
		this.recordStat(this.o, p, "tov");
		if (this.adv) {
			this.adv.turnover(
				p,
				this.advTransition,
				this.advPutbackTurnover(p),
				this.matchupDefense ? defender : undefined,
			);
			// Defense audit #7: charges drawn are recorded
			this.adv.charge(defender);
		}
		this.noteDefensiveStop("tov", defender, p);
		// (doPf logs the offFoul event after recording the foul, so the play-by-play shows his foul count with this one)
		this.doPf({ t: this.o, type: "offFoul", fouler: p, drawer: defender });
		return "outOfBoundsOffense" as const;
	}

	/**
	 * Personal foul.
	 *
	 * @param {number} t Team (0 or 1, this.o or this.d).
	 */
	doPf(
		info:
			| {
					t: TeamNum;
					type: "pfNonShooting" | "offFoul";
					shooter?: undefined;
					fouler?: PlayerGameSim;
					// offFoul: the defender who drew it
					drawer?: PlayerGameSim;
			  }
			| {
					t: TeamNum;
					type: "pfBonus" | "pfFG" | "pfTP" | "pfAndOne";
					shooter: PlayerGameSim;
					fouler?: PlayerGameSim;
			  },
	) {
		const t = info.t;
		const p = info.fouler ?? this.pickPlayer("fouling", t, 1);
		this.recordStat(t, p, "pf");

		// pfAndOne is handled in the shot event
		if (info.type !== "pfAndOne") {
			const baseLogInformation = {
				t,
				pid: p.id,
				clock: this.t,
			};
			if (info.type === "offFoul") {
				if (info.drawer) {
					this.playByPlay.logEvent({
						...baseLogInformation,
						type: "offFoul",
						pidDefense: info.drawer.id,
						poss: this.eventPoss(),
					});
				}
			} else if (info.type === "pfNonShooting") {
				this.playByPlay.logEvent({
					...baseLogInformation,
					type: info.type,
				});
			} else if (info.shooter) {
				this.playByPlay.logEvent({
					...baseLogInformation,
					type: info.type,
					pidShooting: info.shooter.id,
				});
			}
		}

		// Foul out
		const foulsNeededToFoulOut = this.ga.foulsNeededToFoulOut;
		if (foulsNeededToFoulOut > 0 && p.stat.pf >= foulsNeededToFoulOut) {
			this.playByPlay.logEvent({
				type: "foulOut",
				t,
				pid: p.id,
				clock: this.t,
			});

			// Force substitutions now
			this.updatePlayersOnCourt({
				shooter: info.shooter,
			});
			this.updateSynergy();
		}

		// An offensive foul is not a team foul (bonus)
		if (info.type === "offFoul") {
			return;
		}

		this.foulsThisQuarter[t] += 1;

		if (this.t <= 2 * 60) {
			this.foulsLastTwoMinutes[t] += 1;
		}
	}

	// Free throws with no rebound after them: a technical's (by the other team, possession unchanged) or a flagrant's (the ball goes back to the
	// fouled team)
	shootFreeThrowsDeadBall(
		t: TeamNum,
		p: PlayerGameSim,
		amount: number,
		tech: boolean,
	) {
		const ftp = this.freeThrowProb(t, p);
		for (let i = 0; i < amount; i++) {
			this.recordStat(t, p, "fta");
			if (Math.random() < ftp) {
				this.recordStat(t, p, "ft");
				this.recordStat(t, p, "pts");
				this.playByPlay.logEvent({
					type: "ft",
					t,
					pid: p.id,
					clock: this.t,
					...(tech ? { tech: true } : {}),
				});
				this.recordLastScore(t, p, "ft");
				if (this.elamDone) {
					break;
				}
			} else {
				this.playByPlay.logEvent({
					type: "missFt",
					t,
					pid: p.id,
					clock: this.t,
					...(tech ? { tech: true } : {}),
				});
			}
		}
	}

	eject(
		t: TeamNum,
		p: PlayerGameSim,
		reason: "flagrant2" | "flagrants" | "techs",
		shooter?: PlayerGameSim,
	) {
		this.ejected.add(p);
		this.numEjections += 1;
		this.playByPlay.logEvent({
			type: "ejection",
			t,
			pid: p.id,
			reason,
			clock: this.t,
		});
		if (this.playersOnCourt[t].includes(p)) {
			// Force substitutions now, like a foul out
			this.updatePlayersOnCourt({
				shooter,
			});
			this.updateSynergy();
		}
	}

	// After a possession: maybe a technical foul at the dead ball. One free throw for the other team, possession unchanged
	maybeTechnicalFoul(outcome: PossessionOutcome) {
		if (this.t <= 0 || this.elamDone) {
			return;
		}
		const deadBall =
			outcome === "fg" ||
			outcome === "ft" ||
			outcome === "nonShootingFoul" ||
			outcome === "timeout" ||
			outcome === "outOfBoundsDefense" ||
			outcome === "outOfBoundsOffense";
		if (!deadBall) {
			return;
		}
		// Players argue calls more than they argue anything else
		const factor = outcome === "nonShootingFoul" || outcome === "ft" ? 2 : 1;
		// Player traits: hotheads on the court mean more technicals (exactly 1 with the setting off)
		const temper =
			(this.traitTemperRate(0, "tech") + this.traitTemperRate(1, "tech")) / 2;
		if (
			Math.random() >=
			TECHNICAL_FOUL_RATES.techPerDeadBall * factor * temper
		) {
			return;
		}

		const t: TeamNum = Math.random() < 0.5 ? 0 : 1;
		const other: TeamNum = t === 0 ? 1 : 0;
		const bench = Math.random() < TECHNICAL_FOUL_RATES.techBench;
		const p = bench ? undefined : this.pickTechFouler(t);

		// Coaches are keyed by team number, players by themselves
		const key = p ?? t;
		const num = (this.techs.get(key) ?? 0) + 1;
		this.techs.set(key, num);
		// (a box score stat: the player's, or only the team's for a bench or coach technical)
		this.recordStat(t, p, "tf");

		this.playByPlay.logEvent({
			type: "techFoul",
			t,
			pid: p?.id,
			num,
			clock: this.t,
		});

		if (num >= 2) {
			if (p) {
				this.eject(t, p, "techs");
			} else {
				this.numEjections += 1;
				this.playByPlay.logEvent({
					type: "ejection",
					t,
					pid: undefined,
					reason: "techs",
					clock: this.t,
				});
			}
		}

		// The best free throw shooter on the floor takes it
		const shooter = maxBy(
			this.playersOnCourt[other],
			(p2) => p2.compositeRating.shootingFT,
		);
		if (shooter) {
			this.shootFreeThrowsDeadBall(other, shooter, 1, true);
		}
	}

	// A flagrant foul by the defense: a personal (and team) foul, two free throws, and the fouled team keeps the ball. A flagrant 2, or a
	// second flagrant, ejects the fouler
	doFlagrantFoul(shooter: PlayerGameSim): PossessionOutcome {
		const maxDt = Math.max(
			0.5,
			Math.min(this.t - 1, this.shotClockFull - this.possessionLength),
		);
		this.advanceClockSeconds(uniform(Math.min(1, maxDt), maxDt));
		this.isClockRunning = false;

		const t = this.d;
		const fouler = this.pickTechFouler(t);
		const level: 1 | 2 = Math.random() < TECHNICAL_FOUL_RATES.flagrant2 ? 2 : 1;
		this.recordStat(t, fouler, "pf");
		this.recordStat(t, fouler, "ff");
		this.foulsThisQuarter[t] += 1;
		if (this.t <= 2 * 60) {
			this.foulsLastTwoMinutes[t] += 1;
		}

		this.playByPlay.logEvent({
			type: "flagrantFoul",
			t,
			pid: fouler.id,
			pidShooting: shooter.id,
			level,
			clock: this.t,
		});

		const numFlagrants = (this.flagrants.get(fouler) ?? 0) + 1;
		this.flagrants.set(fouler, numFlagrants);
		this.flagrantPts.set(
			fouler.id,
			(this.flagrantPts.get(fouler.id) ?? 0) + level,
		);
		if (level === 2) {
			this.flagrant2s.set(fouler.id, (this.flagrant2s.get(fouler.id) ?? 0) + 1);
		}

		const foulsNeededToFoulOut = this.ga.foulsNeededToFoulOut;
		if (level === 2) {
			this.eject(t, fouler, "flagrant2", shooter);
		} else if (numFlagrants >= 2) {
			this.eject(t, fouler, "flagrants", shooter);
		} else if (
			foulsNeededToFoulOut > 0 &&
			fouler.stat.pf >= foulsNeededToFoulOut
		) {
			this.playByPlay.logEvent({
				type: "foulOut",
				t,
				pid: fouler.id,
				clock: this.t,
			});
			this.updatePlayersOnCourt({
				shooter,
			});
			this.updateSynergy();
		}

		this.shootFreeThrowsDeadBall(this.o, shooter, 2, false);

		// The offense keeps the ball, inbounding in the frontcourt
		return "nonShootingFoul";
	}

	doReb(afterFt: boolean = false, afterBlock: boolean = false) {
		let p;
		this.afterShotAttempt = true;

		if (this.t === 0) {
			return "endOfPeriod";
		}

		this.advanceClockSeconds(uniform(0.1, 0.7));

		if (this.t === 0) {
			return "endOfPeriod";
		}

		if (Math.random() < 0.1) {
			return this.doOutOfBounds(0.1);
		}

		// Expanded ratings: the defense's defensive rebounding against the offense's offensive rebounding
		const exp2 = this.expandedRatings2;
		const dReb = exp2
			? this.team[this.d].compositeRating.defRebounding
			: this.team[this.d].compositeRating.rebounding;
		const oReb = exp2
			? EXPANDED_ORB_FACTOR * this.team[this.o].compositeRating.offRebounding
			: this.team[this.o].compositeRating.rebounding;
		const rebBase = exp2 ? EXPANDED_REB.base : 2;
		let probDrb =
			((exp2 ? EXPANDED_REB.k : 0.75) * (rebBase + dReb)) /
			(this.ga.orbFactor *
				(rebBase + oReb) *
				(this.coachSys ? this.cs[this.o].orb * this.cs[this.d].orbAllowed : 1) *
				(this.shotProfiles
					? SCHEME_EFFECTS[this.team[this.d].defScheme ?? "standard"].orb
					: 1));
		// Game Sim Fixes: fewer offensive rebounds off a missed free throw (the defense has inside position)
		if (afterFt && this.simFixes) {
			probDrb = 1 - SIM_FIX_FT_ORB * (1 - probDrb);
		}
		// Game Sim Fixes: a blocked ball still in play is usually the defense's
		if (afterBlock) {
			probDrb = 1 - SIM_FIX_BLOCK.orbFactor * (1 - probDrb);
		} else if (this.simFixes && !afterFt) {
			probDrb = 1 - SIM_FIX_BLOCK.orbOther * (1 - probDrb);
		}
		// 2K Badges: the defense's best box-out and chaser against the offense's best putback and chaser (centered)
		if (this.badgeSim) {
			probDrb += this.badgeDrbDelta(afterBlock);
		}
		if (probDrb > Math.random()) {
			p = this.pickPlayer(exp2 ? "defRebounding" : "rebounding", this.d, 3);
			this.recordStat(this.d, p, "drb");
			this.playByPlay.logEvent({
				type: "drb",
				t: this.d,
				pid: p.id,
				clock: this.t,
			});
			return "drb" as const;
		}

		this.lastOrbPlayer = this.pickPlayer(
			exp2 ? "offRebounding" : "rebounding",
			this.o,
			5,
		);
		p = this.lastOrbPlayer;
		this.recordStat(this.o, p, "orb");
		this.playByPlay.logEvent({
			type: "orb",
			t: this.o,
			pid: p.id,
			clock: this.t,
		});
		return "orb" as const;
	}

	/**
	 * Generate an array of composite ratings.
	 *
	 * @param {string} rating Key of this.team[t].player[p].compositeRating to use.
	 * @param {number} t Team (0 or 1, this.or or this.d).
	 * @param {number=} power Power that the composite rating is raised to after the components are linearly combined by  the weights and scaled from 0 to 1. This can be used to introduce nonlinearities, like making a certain stat more uniform (power < 1) or more unevenly distributed (power > 1) or making a composite rating an inverse (power = -1). Default value is 1.
	 * @return {Array.<number>} Array of composite ratings of the players on the court for the given rating and team.
	 */
	ratingArray(
		rating: CompositeRating,
		t: TeamNum,
		power: number,
		array: number[],
	) {
		const foulLimit = rating === "fouling" ? this.getFoulTroubleLimit() : 0;
		const lateGame = this.isLateGame();
		let total = 0;

		// Scale composite ratings
		for (let i = 0; i < this.numPlayersOnCourt; i++) {
			const p = this.playersOnCourt[t][i]!;

			let compositeRating = p.compositeRating[rating];

			if (rating === "fouling") {
				const pf = p.stat.pf;
				if (pf === foulLimit - 1) {
					compositeRating *= 0.8;
				} else if (pf === foulLimit) {
					compositeRating *= 0.5;
				} else if (pf > foulLimit) {
					compositeRating *= 0.25;
				}
				// Game Sim Fixes: a player one or two fouls from fouling out plays careful (sim audit rec 3)
				if (this.simFixes && !this.pickingTechFoul) {
					compositeRating *= this.foulCareful(p);
				}
			}

			// (perf2: fatigue is a pure function of the game state, worked out once per player)
			const fatigue = this.fatigueLate(p.stat.energy, lateGame);
			let value = (compositeRating * fatigue) ** power;

			// Perimeter Defense: the steal goes more often to the on-ball, perimeter defender. Only who gets it changes, not how many
			// steals there are, and no extra random numbers are drawn.
			if (rating === "stealing" && this.perimeterDefense) {
				value *=
					(p.compositeRating.defensePerimeter * fatigue) **
						PERIMETER_STEAL_POWER /
					(compositeRating * fatigue) ** PERIMETER_STEAL_DAMPING;
			}

			// Player traits: shot selection, foul proneness, steals and hustle
			if (this.traitsOn && p.traitEffects) {
				value *= this.traitPickWeight(rating, p, t);
			}

			// 2K Badges: who gets a rebound (only who, not how many)
			if (this.badgeSim && p.bt) {
				if (
					rating === "defRebounding" ||
					(rating === "rebounding" && t === this.d)
				) {
					value *=
						(1 +
							BADGE_SIM.rebWeight *
								Math.max(
									tierScale(p, BI.boxoutBeast),
									tierScale(p, BI.reboundChaser),
								)) *
						(1 + BADGE_SIM.pogoStick * tierScale(p, BI.pogoStick));
				} else if (rating === "offRebounding" || rating === "rebounding") {
					value *=
						(1 +
							BADGE_SIM.rebWeight *
								Math.max(
									tierScale(p, BI.putbackBoss),
									tierScale(p, BI.reboundChaser),
								)) *
						(1 + BADGE_SIM.worm * tierScale(p, BI.worm)) *
						(1 + BADGE_SIM.pogoStick * tierScale(p, BI.pogoStick));
				} else if (rating === "fouling" && !this.pickingTechFoul) {
					// Whistle Proof: fewer of his team's defensive fouls are his (only who, not how many)
					value *= 1 - BADGE_SIM.whistleProof * tierScale(p, BI.whistleProof);
				} else if (rating === "blocking") {
					// Paint Patroller: more of his team's blocks are his (only who, not how many)
					value *=
						1 + BADGE_SIM.paintPatroller * tierScale(p, BI.paintPatroller);
				}
			}

			array[i] = value;
			total += value;
		}

		if (rating === "stealing" && this.perimeterDefense && total > 0) {
			// (defense audit #5: a little lower with Game Sim Fixes)
			const cap =
				((this.simFixes ? DEFENSE_AUDIT.stealCap : STEAL_WEIGHT_SOFT_CAP) *
					total) /
				this.numPlayersOnCourt;
			total = 0;
			for (let i = 0; i < this.numPlayersOnCourt; i++) {
				const value = array[i]!;
				if (value > cap) {
					array[i] = cap + STEAL_WEIGHT_EXCESS * (value - cap);
				}
				total += array[i]!;
			}
		}
		// Defense audit #5: with Game Sim Fixes the block credit has a soft cap too (power 10 piled blocks on one big: leaders 3-4.7 a game)
		if (rating === "blocking" && this.simFixes && total > 0) {
			const cap = (DEFENSE_AUDIT.blockCap * total) / this.numPlayersOnCourt;
			total = 0;
			for (let i = 0; i < this.numPlayersOnCourt; i++) {
				const value = array[i]!;
				if (value > cap) {
					array[i] = cap + DEFENSE_AUDIT.blockExcess * (value - cap);
				}
				total += array[i]!;
			}
		}
		// Sim audit 3 #10: with Game Sim Fixes the rebound pick has a soft cap too (100-150 20-rebound games a season vs the NBA's
		// ~50-80); only who gets the rebound changes
		if (
			this.simFixes &&
			total > 0 &&
			(rating === "defRebounding" ||
				rating === "offRebounding" ||
				rating === "rebounding")
		) {
			const cap = (DEFENSE_AUDIT.rebCap * total) / this.numPlayersOnCourt;
			total = 0;
			for (let i = 0; i < this.numPlayersOnCourt; i++) {
				const value = array[i]!;
				if (value > cap) {
					array[i] = cap + DEFENSE_AUDIT.rebExcess * (value - cap);
				}
				total += array[i]!;
			}
		}
		// ... and part of a steal or block goes to the player guarding the play (creditFocus, set by doStl and doBlk)
		const focus = this.creditFocus;
		if (focus !== undefined && total > 0) {
			const j = this.playersOnCourt[t].indexOf(focus);
			if (j >= 0) {
				const share = this.creditFocusShare;
				for (let i = 0; i < this.numPlayersOnCourt; i++) {
					array[i] = (1 - share) * array[i]! + (i === j ? share * total : 0);
				}
			}
		}

		// Sim audit 3, second pass: with Game Sim Fixes a player's steal credit fades once he has DEFENSE_AUDIT.stlGameFrom steals in
		// this game (× stlGameDecay per steal above it): the season soft cap above does not stop a hot night (5-steal games were ~135 a
		// season vs the NBA's ~50-70). Only who gets the steal changes
		const gameFade =
			rating === "stealing"
				? 1
				: rating === "defRebounding" ||
					  rating === "offRebounding" ||
					  rating === "rebounding"
					? 2
					: 0;
		if (gameFade > 0 && this.simFixes && total > 0) {
			total = 0;
			for (let i = 0; i < this.numPlayersOnCourt; i++) {
				const st = this.playersOnCourt[t][i]!.stat;
				if (gameFade === 1) {
					const extra = st.stl - DEFENSE_AUDIT.stlGameFrom;
					if (extra > 0) {
						array[i] = array[i]! * DEFENSE_AUDIT.stlGameDecay ** extra;
					}
				} else {
					const trb = st.orb + st.drb;
					const extra = trb - DEFENSE_AUDIT.rebGameFrom;
					if (extra > 0) {
						array[i] = array[i]! * DEFENSE_AUDIT.rebGameDecay ** extra;
					}
					const td = Math.min(trb, st.ast) - SIM_FIX_CREATION_RANK.tdGameFrom;
					if (td > 0) {
						array[i] = array[i]! * SIM_FIX_CREATION_RANK.tdGameDecay ** td;
					}
				}
				total += array[i]!;
			}
		}

		// Set floor (5% of total)
		const floor = 0.05 * total;

		for (let i = 0; i < this.numPlayersOnCourt; i++) {
			if (array[i]! < floor) {
				array[i] = floor;
			}
		}

		return array;
	}

	pickPlayer(
		rating: CompositeRating,
		t: TeamNum,
		power: number,
		exempt?: PlayerGameSim,
		attention?: boolean,
	) {
		const ratios = this.ratingArray(rating, t, power, this.ratingArrayCache);
		const playersOnCourt = this.playersOnCourt[t];

		// Matchup Defense: the defense loads up on a dominant scorer or creator
		if (attention && this.matchupDefense) {
			this.attentionCap(ratios);
		}

		if (exempt !== undefined) {
			const index = playersOnCourt.indexOf(exempt);
			if (index >= 0) {
				ratios[index] = 0;
			}
		}

		let sum = 0;
		for (const ratio of ratios) {
			sum += ratio;
		}

		// Special case for all 0 rated players - randomly pick one
		if (sum === 0) {
			const candidates = playersOnCourt.filter((p) => p !== exempt);
			return choice(candidates);
		}

		const rand = Math.random() * sum;

		let runningSum = 0;

		// (perf4: an index loop, entries() allocated a pair per player)
		for (let i = 0; i < ratios.length; i++) {
			runningSum += ratios[i]!;
			if (rand < runningSum) {
				return playersOnCourt[i]!;
			}
		}

		return playersOnCourt[0]!;
	}

	// Matchup Defense, defensive attention: the more of his team's offense one player carries, the more the defense shows him help, traps
	// and doubles, so above a share of ATTENTION.share of the five's weight (shot or creation) only ATTENTION.excess of the rest gets
	// through and the ball goes to his teammates. Records the shooter's share (before the cap) for the make penalty in doShot. No random
	// numbers
	attentionCap(
		weights: number[],
		share: number = ATTENTION.share,
		excess: number = ATTENTION.excess,
	) {
		let total = 0;
		for (let i = 0; i < this.numPlayersOnCourt; i++) {
			total += weights[i]!;
		}
		if (total <= 0) {
			return;
		}
		const cap = share * total;
		for (let i = 0; i < this.numPlayersOnCourt; i++) {
			const w = weights[i]!;
			this.attentionShares[i] = w / total;
			if (w > cap) {
				weights[i] = cap + excess * (w - cap);
			}
		}
	}

	// Who turns it over. Stock: by the turnovers composite (carelessness), which hands most turnovers to low-rated role players. Realistic
	// Turnovers: the ball handlers commit them, so the carelessness weight is multiplied by ball-handling responsibility (the usage
	// composite, and the creation composite with Spacing & Shot Creation). Only who commits it changes, with one random number either way
	pickTurnoverPlayer() {
		if (!this.realisticTurnovers) {
			return this.pickPlayer("turnovers", this.o, 2);
		}
		const t = this.o;
		const weights = this.ratingArray(
			"turnovers",
			t,
			TURNOVERS.carelessPower,
			this.ratingArrayCache,
		);
		const players = this.playersOnCourt[t];
		const lateGame = this.isLateGame();
		let sum = 0;
		for (let i = 0; i < this.numPlayersOnCourt; i++) {
			const p = players[i]!;
			const fatigue = this.fatigueLate(p.stat.energy, lateGame);
			let handle = (p.compositeRating.usage * fatigue) ** TURNOVERS.usagePower;
			if (p.compositeRating.creation !== undefined) {
				handle *=
					(p.compositeRating.creation * fatigue) ** TURNOVERS.creationPower;
			}
			weights[i] = weights[i]! * handle;
			sum += weights[i]!;
		}
		const rand = Math.random() * sum;
		let runningSum = 0;
		for (let i = 0; i < this.numPlayersOnCourt; i++) {
			runningSum += weights[i]!;
			if (rand < runningSum) {
				return players[i]!;
			}
		}
		return players[0]!;
	}

	/**
	 * Increments a stat (s) for a player (p) on a team (t) by amount (default is 1).
	 *
	 * @param {number} t Team (0 or 1, this.or or this.d).
	 * @param {number} p Integer index of this.team[t].player for the player of interest.
	 * @param {string} s Key for the property of this.team[t].player[p].stat to increment.
	 * @param {number} amt Amount to increment (default is 1).
	 */
	recordStat(
		t: TeamNum,
		p: PlayerGameSim | undefined,
		s: Exclude<Stat, "benchTime" | "courtTime" | "energy" | "min">,
		amt: number = 1,
	) {
		if (p !== undefined) {
			if (s === "gp") {
				p.stat[s] = 1;
			} else {
				p.stat[s] += amt;
				if (s === "pf" && this.realisticRotations) {
					this.onPersonalFoul(p, t);
				}
			}
		}

		if (s !== "gs" && s !== "gp") {
			const teamStat = this.team[t].stat;
			teamStat[s] += amt; // Record quarter-by-quarter scoring too

			if (s === "pts") {
				teamStat.ptsQtrs[teamStat.ptsQtrs.length - 1] += amt;
				if (this.smartEndgame) {
					this.scoringRun[t] += amt;
					this.scoringRun[t === 0 ? 1 : 0] = 0;
				}
				if (this.flowRuns) {
					this.runLogTeam.push(t);
					this.runLogPts.push(amt);
					this.lastScorePoss[t] = this.possCount;
				}

				for (const i of [0, 1] as const) {
					for (let j = 0; j < this.numPlayersOnCourt; j++) {
						const p2 = this.playersOnCourt[i][j]!;
						p2.stat.pm += i === t ? amt : -amt;
					}
				}

				if (
					this.elamActive &&
					(this.team[this.d].stat.pts >= this.elamTarget ||
						this.team[this.o].stat.pts >= this.elamTarget)
				) {
					this.elamDone = true;
				}
			}
		}

		if (this.playByPlay?.active) {
			this.playByPlay.logStat(t, p === undefined ? undefined : p.id, s, amt);
		}

		if (
			this.adv !== undefined &&
			(s === "pts" || this.adv.clutch || this.adv.afterBlock)
		) {
			this.adv.stat(t, p, s, amt, this.playersOnCourt);
		}
	}
}

export default GameSim;
