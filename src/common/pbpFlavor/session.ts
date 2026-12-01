/* The "flavor" layer of the basketball play-by-play. Ported from the BBGM League Explorer's play-by-play engine, but fed by BBGM's own
   live events (src/worker/core/GameSim.basketball/PlayByPlayLogger.ts) instead of a box score: one FlavorSession per live game turns each
   event, as the live view reaches it, into a line of text with ratings-based plays, varied phrasing, running tallies, milestones, runs,
   momentum, timeouts, substitutions and crowd colour.

   The layer only words what the sim logged. It never reads or writes the sim's state and never uses Math.random: choices come from a
   separate generator seeded with the game id and the position of the event (see rng.ts), so the same game always reads the same and
   the result of a game cannot depend on its wording. */
import { DefenseNotes } from "./content6.ts";
import { Content7Notes, parseSeasonContext } from "./content7.ts";
import type { PlayByPlayEventOutput } from "../../worker/core/GameSim.basketball/PlayByPlayLogger.ts";
import {
	alleyOop as _alleyOop,
	blockText,
	madeShot,
	missText,
	rebText,
	tovText,
} from "./phrases.ts";
import {
	crowdLine,
	endOfPeriod,
	ejectionText,
	flagrantFoul,
	foulOutText,
	freeThrow,
	heaveText,
	injuryText,
	knockText,
	knockReturnText,
	nonShootingFoul,
	outOfBounds,
	quarterNote,
	shootingFoul,
	substitution,
	technicalFoul,
	technicalFreeThrow,
	timeoutText,
	tipOff,
	type DisciplineCtx,
	type Trip,
} from "./plays.ts";
import { Rng } from "./rng.ts";
import {
	archetypeOf,
	beatClockText,
	bigCall,
	classifyShot,
	doubleDouble,
	droughtLine,
	heatCheckNote,
	homeCrowd,
	hotLine,
	benchHotLine,
	feedHotLine,
	lateClockMiss,
	pointsMilestone,
	runEndedLine,
	runLine,
	secondChanceLead,
	streakLine,
	tripleDouble,
	tripleDoubleWatch,
	type CallKind,
	type ShotKind,
} from "./calls.ts";
import { VarietyMemory, pickV, setVariety, weighted } from "./variety.ts";
import { TrashTalk, applyTrashTalk, tempersFromPlayers } from "./trashTalk.ts";
import { CareerNotes, parseCareer } from "./career.ts";
import * as C4 from "./content4.ts";
import {
	StoryNotes,
	parseCoachSystems,
	parseGameContext,
	parseStakes,
	type CoachSystemsContext,
	type Stakes,
} from "./story.ts";
import * as C5 from "./content5.ts";
import {
	isoShare,
	roleNames,
	setPlay,
	signatureMove,
	stealAction,
	tovAction,
	type ActionKind,
	type MoveResult,
} from "./actions.ts";
import {
	GameFlow,
	ShootingNotes,
	benchLine,
	challengeNote,
	ftRoutine,
	glassNote,
	recordsNote,
	roleBlockNote,
	type TeamRecord,
} from "./color.ts";
import {
	bare,
	aNum,
	cap,
	clockOf,
	makeRatings,
	poss as possessive,
	type FPlayer,
	type TeamLabel,
} from "./types.ts";

void _alleyOop;

export type FlavorStat = {
	pts: number;
	ast: number;
	trb: number;
	stl: number;
	blk: number;
	tov: number;
	pf: number;
	// Shooting, when the host keeps it (old hosts don't: the shooting lines are then left out)
	fg?: number;
	fga?: number;
	tp?: number;
	tpa?: number;
	ft?: number;
	fta?: number;
};

// What the session needs to know about the live game. All numbers are the live box score, already updated for the stat events that
// come before the play being worded
export type FlavorHost = {
	stat: (pid: number) => FlavorStat | undefined;
	score: () => [number, number];
	onCourt: (t: 0 | 1) => number[];
};

export type FlavorResult = {
	text: string;
	// A second, quieter line: running milestones, runs, crowd
	note?: string;
	danger?: boolean;
	// For structural events (a new period...) the UI keeps its own text and only appends the note
	keepText?: boolean;
	// The kind of play, for tests and tuning ("alleyoop", "poster", "pick6", "chasedown"...)
	ptype?: string;
	// A shot's kind ("corner-three", "floater", "putback-dunk"...): from the sim's shot zone and the words picked for it
	shot?: ShotKind;
	// What else the play was, where the sim's events say so: "and-one", "transition", "second-chance", "buzzer", "shot-clock",
	// "heat-check", "clutch", "assisted", "dagger"
	tags?: string[];
	// How it came about, where the words picked say so: the set ("pick-and-roll", "isolation"...), the move ("euro-step",
	// "ankle-breaker"...), the kind of turnover, steal or rebound ("charge-taken", "travel", "loose-ball", "box-out"...). See actions.ts
	action?: ActionKind;
	// The player a play belongs to when it isn't the event's own (the defender who took a charge)
	pidHero?: number;
	// The team of the line's subject: the first player or team its text names ("Smith is fouled by Jones" is Smith's line, "Jones
	// draws the charge on Smith" is Jones's). The UI shows this team's logo next to the line, so the logo always matches the text,
	// whichever side the wording starts from. Unset when the text names no one first (the event's own team is used then)
	t?: 0 | 1;
};

export type FlavorInit = {
	gid: number;
	numPeriods: number;
	// Minutes
	quarterLength: number;
	// Seconds on the shot clock (a custom shot clock); 24 if not given
	shotClock?: number;
	female: boolean;
	teams: [TeamLabel, TeamLabel];
	// "Lakers" or, for the All-Star Game, "Team LeBron" (no article)
	noArticle: boolean;
	players: {
		pid: number;
		name: string;
		pos: string;
		t: 0 | 1;
		ratings?: Record<string, number>;
		// What he had done before the game (career.ts), for the career-high and milestone calls
		career?: readonly number[];
	}[];
	// Game context for the trash talk (trashTalk.ts) and the career calls (career.ts). rivalry: true or 1 for a heated rivalry, 2 for a
	// bitter one; exhibition: a game whose stats don't count (the All-Star Game)
	context?: {
		playoffs?: boolean;
		rivalry?: boolean | number;
		exhibition?: boolean;
		// The teams' records, streaks and ranks coming in (worker/util/pbpGameContext.ts), from the init event
		game?: number[];
	};
	// The teams' records coming into the game, and a playoff series [team 0's wins, team 1's wins] (live games only)
	records?: [TeamRecord | undefined, TeamRecord | undefined];
	series?: [number, number];
};

// The init event the sim sends first: both teams, with each player's name, position and raw ratings
export const playersFromInitEvent = (event: any): FlavorInit["players"] => {
	const out: FlavorInit["players"] = [];
	const teams = event?.boxScore;
	if (!Array.isArray(teams)) {
		return out;
	}
	for (const [t, team] of teams.entries()) {
		for (const p of team?.player ?? []) {
			out.push({
				pid: p.id,
				name: String(p.name ?? "???"),
				pos: String(p.pos ?? ""),
				t: t === 1 ? 1 : 0,
				ratings: p.pbpRatings,
				career: Array.isArray(p.pbpCareer) ? p.pbpCareer : undefined,
			});
		}
	}
	return out;
};

// The game context the sim sends with the init event: how heated the rivalry of the two teams is (1 heated, 2 bitter; see
// worker/util/pbpRivalry.ts). Nothing for a game without one, or an old stored game
export const contextFromInitEvent = (
	event: any,
): { rivalry?: number; game?: number[] } => {
	const r = event?.boxScore?.[0]?.pbpRivalry;
	const game = event?.boxScore?.[0]?.pbpGame;
	return {
		...(typeof r === "number" && r > 0 ? { rivalry: r } : undefined),
		...(Array.isArray(game) ? { game } : undefined),
	};
};

// The words a team's defense gets (actions.ts and the calls): from its coach's defensive system, man-to-man without one
export const schemeOfSystem = (
	def: CoachSystemsContext[number]["def"] | undefined,
): "man" | "zone" | "switch" | "press" =>
	def === "zone" || def === "switch" || def === "press" ? def : "man";

type Attempt = {
	pid: number;
	t: 0 | 1;
	kind: "rim" | "post" | "mid" | "three" | "fake" | "tip" | "put";
	poss: number | undefined;
	desperation: boolean;
	clock: number;
	pidPass: number | undefined;
	// the matchup defender (stored version 5; undefined for older games and without Matchup Defense)
	pidDef?: number;
};

type ShotMeta = {
	three: boolean;
	zone: "rim" | "post" | "mid" | undefined;
	andOne: boolean;
	putback: boolean;
	tip: boolean;
};

// The isolation reads (isoKind): × the classifier's isolation share of an unassisted half-court shot, calibrated with
// isoMeasure.script.test.ts so the made field goals that read as isolations come close to the share the tracker classifies as isolation
export const ISO_READ = 1.3;

const MADE: Record<string, ShotMeta> = {
	fgAtRim: {
		three: false,
		zone: "rim",
		andOne: false,
		putback: false,
		tip: false,
	},
	fgAtRimAndOne: {
		three: false,
		zone: "rim",
		andOne: true,
		putback: false,
		tip: false,
	},
	fgLowPost: {
		three: false,
		zone: "post",
		andOne: false,
		putback: false,
		tip: false,
	},
	fgLowPostAndOne: {
		three: false,
		zone: "post",
		andOne: true,
		putback: false,
		tip: false,
	},
	fgMidRange: {
		three: false,
		zone: "mid",
		andOne: false,
		putback: false,
		tip: false,
	},
	fgMidRangeAndOne: {
		three: false,
		zone: "mid",
		andOne: true,
		putback: false,
		tip: false,
	},
	tp: {
		three: true,
		zone: undefined,
		andOne: false,
		putback: false,
		tip: false,
	},
	tpAndOne: {
		three: true,
		zone: undefined,
		andOne: true,
		putback: false,
		tip: false,
	},
	fgPutBack: {
		three: false,
		zone: "rim",
		andOne: false,
		putback: true,
		tip: false,
	},
	fgPutBackAndOne: {
		three: false,
		zone: "rim",
		andOne: true,
		putback: true,
		tip: false,
	},
	fgTipIn: {
		three: false,
		zone: "rim",
		andOne: false,
		putback: false,
		tip: true,
	},
	fgTipInAndOne: {
		three: false,
		zone: "rim",
		andOne: true,
		putback: false,
		tip: true,
	},
};

const MISSED: Record<string, ShotMeta> = {
	missAtRim: {
		three: false,
		zone: "rim",
		andOne: false,
		putback: false,
		tip: false,
	},
	missLowPost: {
		three: false,
		zone: "post",
		andOne: false,
		putback: false,
		tip: false,
	},
	missMidRange: {
		three: false,
		zone: "mid",
		andOne: false,
		putback: false,
		tip: false,
	},
	missTp: {
		three: true,
		zone: undefined,
		andOne: false,
		putback: false,
		tip: false,
	},
	missPutBack: {
		three: false,
		zone: "rim",
		andOne: false,
		putback: true,
		tip: false,
	},
	missTipIn: {
		three: false,
		zone: "rim",
		andOne: false,
		putback: false,
		tip: true,
	},
	blkAtRim: {
		three: false,
		zone: "rim",
		andOne: false,
		putback: false,
		tip: false,
	},
	blkLowPost: {
		three: false,
		zone: "post",
		andOne: false,
		putback: false,
		tip: false,
	},
	blkMidRange: {
		three: false,
		zone: "mid",
		andOne: false,
		putback: false,
		tip: false,
	},
	blkTp: {
		three: true,
		zone: undefined,
		andOne: false,
		putback: false,
		tip: false,
	},
	blkPutBack: {
		three: false,
		zone: "rim",
		andOne: false,
		putback: true,
		tip: false,
	},
	blkTipIn: {
		three: false,
		zone: "rim",
		andOne: false,
		putback: false,
		tip: true,
	},
};

const ATTEMPT_KIND: Record<string, Attempt["kind"]> = {
	fgaAtRim: "rim",
	fgaLowPost: "post",
	fgaMidRange: "mid",
	fgaTp: "three",
	fgaTpFake: "fake",
	fgaTipIn: "tip",
	fgaPutBack: "put",
};

type StartKind = "make" | "dead" | "steal" | "drb" | "orb" | "tov";

// What a scoring play turned out to be, filled in by scoreNotes
type ScoreFlags = { winner?: boolean; dagger?: boolean; clutch?: boolean };

const isStatEvent = (e: any) => e && e.type === "stat";
const isStructural = (e: any) =>
	e &&
	(e.type === "period" ||
		e.type === "overtime" ||
		e.type === "gameOver" ||
		e.type === "overtime");

// The words that name a stat in a running tally: "Smith (14 PTS)"
const TALLY_LABEL = {
	PTS: "PTS",
	AST: "AST",
	REB: "REB",
	STL: "STL",
	BLK: "BLK",
	TOV: "TOV",
};

// Same wording and weights as the original shootout lines, picked with the session's seeded generator
export const shootoutShotText = (rng: Rng, made: boolean, female: boolean) => {
	const he = female ? "She" : "He";
	const texts = made
		? ["It's good!", "Swish!", "It rattles around but goes in!"]
		: ["It rims out!", `${he} bricks it!`, `${he} misses everything, airball!`];
	const weights = made ? [1, 0.25, 0.25] : [1, 0.1, 0.01];
	let r = rng.random() * (weights[0]! + weights[1]! + weights[2]!);
	for (let i = 0; i < texts.length; i++) {
		r -= weights[i]!;
		if (r < 0) {
			return texts[i]!;
		}
	}
	return texts[0]!;
};

export class FlavorSession {
	private gid: number;
	private numPeriods: number;
	private quarterLength: number;
	private shotClock: number;
	private noArticle: boolean;
	private female: boolean;
	private labels: [TeamLabel, TeamLabel];
	private players = new Map<number, FPlayer>();
	private variety: VarietyMemory;
	private host!: FlavorHost;
	private idx = 0;

	// Game state, only what is needed to word things
	private period = 1;
	private periodLens: number[] = [];
	private absBase = 0;
	private prevScore: [number, number] = [0, 0];
	private pending: Attempt | undefined;
	private lastShot:
		| {
				p?: FPlayer;
				three: boolean;
				blk?: FPlayer;
				ft?: boolean;
				t: 0 | 1;
				// content3: the miss was worded as an airball
				air?: boolean;
		  }
		| undefined;
	// content3: what started the possession, for a few play types of their own. The teammate whose block was rebounded (a break that
	// started with a block), the clock when the ball was won (a foul within a few seconds of it stops a break), the last made three
	// (threes traded on back-to-back possessions), and the delay-of-game warning each team gets at most once
	private blockStart: number | undefined;
	private startClock: number | undefined;
	private lastMadeThree: { t: 0 | 1; idx: number } | undefined;
	private delayWarned: [boolean, boolean] = [false, false];
	private lastReb: { pid: number; own: boolean; t: 0 | 1 } | undefined;
	private defReb: number | undefined;
	private stealer: number | undefined;
	private startKind: StartKind = "dead";
	private trip: Trip | null = null;
	private teamFouls: [number, number] = [0, 0];
	private ato: [boolean, boolean] = [false, false];
	private injured = new Set<number>();
	private fouledOut = new Set<number>();
	private ejected = new Set<number>();
	// For the technical, flagrant and ejection wording: each player's temper trait score (low is a hothead) and his technicals this
	// regular season before the game (only sent with the technicalFouls setting on, for a game whose stats count)
	private tempers = new Map<number, number>();
	private seasonTechs = new Map<number, number>();
	// Technicals per player this game, for the season count
	private gameTechs = new Map<number, number>();
	// the type of the last event worded, and whether it was a dunk (for the wording of a technical foul)
	private lastType: string | undefined;
	private lastDunk = false;
	private foulTrouble = new Set<number>();
	private seen = new Map<
		number,
		{
			PTS: number;
			REB: number;
			AST: number;
			STL: number;
			BLK: number;
			dd: boolean;
			td: boolean;
			t20: boolean;
			f5: boolean;
		}
	>();
	private qPts = new Map<number, number>();
	private streak: [
		{ pid: number | undefined; pts: number; said: boolean },
		{ pid: number | undefined; pts: number; said: boolean },
	] = [
		{ pid: undefined, pts: 0, said: false },
		{ pid: undefined, pts: 0, said: false },
	];
	private hot = new Map<number, number>();
	private hotSaid = new Set<number>();
	private fireSaid = new Set<number>();
	private tdWatchSaid = new Set<number>();
	// players who have been subbed out, so coming back in reads as a return
	private benched = new Set<number>();
	// players whose first time on the court was a substitution (the bench), for the bench hot hand lines
	private reserves = new Set<number>();
	private lastScoreAbs: [number | undefined, number | undefined] = [
		undefined,
		undefined,
	];
	private run: {
		t: 0 | 1 | undefined;
		S: number;
		O: number;
		said: number;
		// when the run started (seconds of game time)
		start: number | undefined;
	} = {
		t: undefined,
		S: 0,
		O: 0,
		said: 0,
		start: undefined,
	};
	private twoForOne = false;
	private lastShotSaid = false;
	private crowdN = 0;
	private lastPtype: string | undefined;
	// each team's defensive look: its coach's actual defensive system (the coachSystems setting, sent with the game context), else
	// man-to-man. It never changes during a game (the sim has no in-game scheme changes), so no line says it changed
	private scheme: [string, string] = ["man", "man"];
	// a rare stoppage, at most one a game
	private oddity: boolean;
	// Trash talk from hotheads (the Temper player trait), see trashTalk.ts
	private trash: TrashTalk;
	private context: NonNullable<FlavorInit["context"]>;
	// Career highs and milestones (career.ts)
	private career: CareerNotes;
	// Storylines: standings, former teams, debuts, what players are known for (story.ts)
	private story: StoryNotes;
	// the flow of the score, shooting lines, and the rest of the game-long colour (color.ts)
	private flow = new GameFlow();
	private shooting = new ShootingNotes();
	private records: FlavorInit["records"];
	private series: FlavorInit["series"];
	private challengeSaid = false;
	private routineSaid = new Set<number>();
	private glassSaid = new Set<number>();
	// content4 (text only, all read off the events): each defense's pick-and-roll coverage from its coach's system and the name of its
	// zone; stops in a row by each defense; the offensive rebounds of the current trip and of each player's game; free throws made in a
	// row and field goals missed in a row; each player's turnovers (game seconds); calls said once; who started; the last out-of-bounds
	// ball; the injured players' status lines
	private cov: [string | undefined, string | undefined] = [
		undefined,
		undefined,
	];
	private zoneName: [string, string];
	private stops: [number, number] = [0, 0];
	private tripOrbs:
		| { t: 0 | 1; n: number; by: Map<number, number> }
		| undefined;
	private orbs = new Map<number, number>();
	private ftRun = new Map<number, number>();
	private missRun = new Map<number, number>();
	private tovTimes = new Map<number, number[]>();
	private said4 = new Set<string>();
	private zoneMakes = new Map<string, number>();
	private enteredAt = new Map<number, { abs: number; pts: number }>();
	private neutral = false;
	private starters: [number[], number[]] | undefined;
	private oobBall: { t: 0 | 1; baseline: boolean } | undefined;
	private atoAdvance: [number | undefined, number | undefined] = [
		undefined,
		undefined,
	];
	private hurt: number[] = [];
	private buzzerWinner = false;
	private ftPressureSaid = 0;
	// content5: the stakes stored with the game (series, season series, rematch), the clutch-time framing (said once), charges drawn by
	// each defender
	private stakes: Stakes | undefined;
	private clutchFramed = false;
	private chargesDrawn = new Map<number, number>();
	// content6: a defender's own night and help-side rotations (the shot's pidDef / pidHelp)
	private defense: DefenseNotes;
	// content7: matchup storylines, hustle, the rotation, rest nights, milestones within reach, the standings, the crowd, stat graphics
	private c7: Content7Notes;
	private c7Tipped = false;
	private c7TipIdx = -1;

	constructor(init: FlavorInit) {
		this.context = init.context ?? {};
		const ages = new Map<number, number>();
		if (!this.context.exhibition) {
			for (const p of init.players) {
				const age = parseCareer(p.career)?.age;
				if (age !== undefined) {
					ages.set(p.pid, age);
				}
			}
		}
		this.trash = new TrashTalk(
			init.gid,
			tempersFromPlayers(init.players),
			ages,
		);
		this.trash.setContext(this.context);
		this.career = new CareerNotes(init.gid, init.players, this.context);
		this.story = new StoryNotes(init.gid, init.players, {
			...this.context,
			female: init.female,
		});
		this.defense = new DefenseNotes(init.gid);
		this.gid = init.gid;
		this.numPeriods = init.numPeriods;
		this.quarterLength = init.quarterLength;
		this.shotClock =
			typeof init.shotClock === "number" && init.shotClock > 0
				? init.shotClock
				: 24;
		this.noArticle = init.noArticle;
		this.female = init.female;
		this.labels = init.teams;
		for (const p of init.players) {
			const R = makeRatings(p.ratings);
			// No dunks in a league of women: a rating of 0 keeps every dunk out of the wording
			if (this.female) {
				R.dnk = 0;
			}
			const lft = p.ratings?.["lft"];
			const temper = p.ratings?.["temper"];
			if (typeof temper === "number" && Number.isFinite(temper)) {
				this.tempers.set(p.pid, temper);
			}
			const stf = p.ratings?.["stf"];
			if (typeof stf === "number" && Number.isFinite(stf) && stf >= 0) {
				this.seasonTechs.set(p.pid, stf);
			}
			this.players.set(p.pid, {
				pid: p.pid,
				name: p.name.replaceAll(/\s+/g, " ").trim() || "???",
				pos: p.pos,
				t: p.t,
				R,
				...(lft === 0 || lft === 1 ? { lefty: lft === 1 } : {}),
			});
		}
		const names = [...this.players.values()].map((p) => p.name);
		for (const l of init.teams) {
			names.push(l.name);
		}
		this.variety = new VarietyMemory(names);
		this.oddity = new Rng(this.gid, 555).random() < 0.06;
		const systems = this.context.exhibition
			? undefined
			: parseCoachSystems(this.context.game);
		for (const t of [0, 1] as const) {
			this.scheme[t] = schemeOfSystem(systems?.[t].def);
			this.cov[t] = systems?.[t].def;
		}
		// (a zone is a zone all game: its alignment, picked once per team from the session's own stream)
		const zr = new Rng(this.gid, 7701);
		this.zoneName = [
			zr.pick(["2-3", "2-3", "3-2", "1-3-1"]),
			zr.pick(["2-3", "2-3", "3-2", "1-3-1"]),
		];
		this.periodLens[1] = init.quarterLength * 60;
		this.records = init.records;
		this.series = init.series;
		// A stored game has no records of its own: the ones stored with it (the same numbers the live game had)
		const stored = parseGameContext(this.context.game);
		this.neutral = !!stored?.neutral;
		this.stakes = this.context.exhibition
			? undefined
			: parseStakes(this.context.game);
		// (the stored series score is the one said at the tip, live or stored)
		if (this.stakes?.series) {
			this.series = undefined;
		}
		if (
			!this.records &&
			!this.series &&
			stored &&
			!this.context.playoffs &&
			!this.context.exhibition
		) {
			this.records = [
				{ won: stored.teams[0].won, lost: stored.teams[0].lost },
				{ won: stored.teams[1].won, lost: stored.teams[1].lost },
			];
		}
		this.c7 = new Content7Notes(init.gid, init.players, {
			female: init.female,
			playoffs: !!this.context.playoffs,
			exhibition: !!this.context.exhibition,
			neutral: this.neutral,
			season: this.context.exhibition
				? undefined
				: parseSeasonContext(this.context.game),
			stakes: this.stakes,
		});
	}

	// "the rim protector": how the announcer names a player a second time
	private role(rng: Rng, p: FPlayer) {
		return rng.pick(roleNames(p, this.female));
	}

	// Is he the kind of player an announcer would call by his role on a shooting line? (a sniper on his threes, a post scorer on his twos...)
	private namesBy(p: FPlayer, three: boolean) {
		const a = archetypeOf(p);
		return three
			? a === "sniper" || a === "stretch"
			: a === "slasher" || a === "post" || a === "playmaker" || a === "stretch";
	}

	private half() {
		return this.period <= Math.floor(this.numPeriods / 2) ? 1 : 2;
	}

	// The move that got a shot off: only a shot he made for himself in the half court
	private moveFor(
		rng: Rng,
		play: any,
		ctx: any,
		att: Attempt | undefined,
		made: boolean,
	): MoveResult | null {
		if (
			!att ||
			play.ast ||
			ctx.trans ||
			(ctx.lastReb && ctx.lastReb.pid === play.p.pid) ||
			!["rim", "post", "mid", "three"].includes(att.kind)
		) {
			return null;
		}
		const zone = play.three ? "three" : (play.zone ?? "rim");
		const D = ctx.def(play, !play.three);
		const mv = signatureMove(rng, {
			p: play.p,
			zone,
			made,
			def: D,
			andOne: !!play.andOne,
		});
		if (mv?.def) {
			ctx.defUsed = mv.def;
		}
		if (mv?.wow) {
			ctx.wow = true;
		}
		return mv;
	}

	// The set the offense ran, as a sentence before a half-court shot
	private setFor(
		rng: Rng,
		text: string,
		o: {
			p: FPlayer;
			ast: FPlayer | undefined;
			t: 0 | 1;
			three: boolean;
			zone: "rim" | "post" | "mid" | undefined;
			made: boolean;
			line: string;
			// an isolation: a late-game one (lateIso) most of the time, and the isolation's own sets
			iso?: boolean;
			// the chance of the isolation's set (default: a late-game one's)
			isoChance?: number;
			// content4: early offense (a drag screen), a stalled possession's reset (seconds left on the shot clock then)
			early?: boolean;
			reset?: number;
		},
	): { text: string; action: ActionKind } | undefined {
		if (
			rng.random() >=
			(o.iso ? (o.isoChance ?? (o.made ? 0.8 : 0.5)) : o.made ? 0.2 : 0.16)
		) {
			return undefined;
		}
		const d: 0 | 1 = o.t === 0 ? 1 : 0;
		const sp = setPlay(rng, {
			p: o.p,
			ast: o.ast,
			zone: o.three ? "three" : (o.zone ?? "rim"),
			made: o.made,
			line: this.variety.stripNames(o.line),
			mates: this.floor(o.t),
			defs: this.floor(d),
			scheme: this.scheme[d],
			offense: this.the(o.t),
			defense: this.the(d),
			iso: o.iso,
			cov: this.cov[d],
			zoneName: this.zoneName[d],
			early: o.early,
			reset: o.reset,
		});
		if (!sp) {
			return undefined;
		}
		// "Smith seals his man deep in the paint. Smith (12 PTS) drop-steps...": the second time, his last name
		let rest = cap(text);
		const short = this.shortName(o.p);
		if (
			sp.text.includes(o.p.name) &&
			rest.startsWith(o.p.name) &&
			short !== o.p.name
		) {
			rest = short + rest.slice(o.p.name.length);
		}
		return { text: `${sp.text} ${rest}`, action: sp.action };
	}

	// His last name, when no one else in the game has it
	private shortName(p: FPlayer) {
		const last =
			p.name
				.split(" ")
				.filter((w) => !/^(Jr\.?|Sr\.?|II|III|IV)$/.test(w))
				.pop() ?? p.name;
		const shared = [...this.players.values()].some(
			(q) => q.pid !== p.pid && q.name.split(" ").includes(last),
		);
		return shared || last.length < 2 ? p.name : last;
	}

	// ---- small helpers ----
	private pl(pid: number | undefined): FPlayer {
		let p = pid === undefined ? undefined : this.players.get(pid);
		if (!p) {
			p = {
				pid: pid ?? -1,
				name: "???",
				pos: "",
				t: 0,
				R: makeRatings(undefined),
			};
			if (pid !== undefined) {
				this.players.set(pid, p);
			}
		}
		return p;
	}

	// ---- shootout: who is shooting, the running tally, and what each shot means ----
	private so:
		| {
				rounds: number;
				made: [number, number];
				att: [number, number];
				first?: 0 | 1;
				sudden: boolean;
		  }
		| undefined;

	private shootout() {
		if (!this.so) {
			this.so = { rounds: 5, made: [0, 0], att: [0, 0], sudden: false };
		}
		return this.so;
	}

	private onShootoutStart(rng: Rng, ev: any): FlavorResult {
		this.so = {
			rounds: ev.rounds ?? 5,
			made: [0, 0],
			att: [0, 0],
			sudden: false,
		};
		const r = this.so.rounds;
		return {
			text: pickV(rng, [
				`Still level, so it goes to a three-point shootout: ${r} shots for each team's best shooter.`,
				`The game will now be decided by a three-point shootout with ${r} rounds!`,
				`Nobody could separate them. A shootout settles it: ${r} threes each, from one shooter per side.`,
				`Still tied! A three-point shootout will decide it: ${r} shots each.`,
				`It goes to a shootout: one shooter per team, ${r} threes apiece.`,
				`Regulation couldn't settle it, so it's a three-point shootout, ${r} rounds.`,
			]),
		};
	}

	private onShootoutTeam(rng: Rng, ev: any): FlavorResult {
		const so = this.shootout();
		const t: 0 | 1 = ev.t;
		const n = this.pl(ev.pid).name;
		if (so.first === undefined) {
			so.first = t;
			return {
				text: pickV(rng, [
					`${n} steps up to the line first for ${this.the(t)}.`,
					`${n} will shoot for ${this.the(t)}; it's on him to set the target.`,
					`${n} gets the ball for ${this.the(t)} and walks out to the arc.`,
					`${n} goes first for ${this.the(t)}.`,
					`${cap(this.the(t))} send ${n} out to shoot first.`,
					`First up for ${this.the(t)}: ${n}.`,
				]),
			};
		}
		const other: 0 | 1 = t === 0 ? 1 : 0;
		const target = so.made[other];
		return {
			text:
				target > so.rounds - 1
					? `${n} steps up for ${this.the(t)} needing a perfect ${so.rounds} for ${so.rounds} just to extend it.`
					: target === 0
						? `${n} steps up for ${this.the(t)}: one make wins it.`
						: pickV(rng, [
								`${n} steps up for ${this.the(t)}. The number to beat is ${target}.`,
								`${n} answers for ${this.the(t)}, needing ${target + 1} to win and ${target} to keep it going.`,
								`${n} shoots for ${this.the(t)}; ${target} ties it, ${target + 1} wins it.`,
								`Now ${n} for ${this.the(t)}, chasing ${target}.`,
								`${n} has to answer ${target} for ${this.the(t)}.`,
								`It's on ${n} now: ${target} to match for ${this.the(t)}.`,
							]),
		};
	}

	private onShootoutTie(rng: Rng): FlavorResult {
		const so = this.shootout();
		so.sudden = true;
		return {
			text: pickV(rng, [
				`Tied at ${so.made[0]}! Sudden death: they alternate shots until one makes and the other misses.`,
				"The shootout is tied! Players will alternate shots until there is a winner",
				`All square at ${so.made[0]}! Sudden death now.`,
				`Still tied after the rounds, ${so.made[0]} apiece. On to sudden death.`,
				"Level after the regulation rounds: it's sudden death.",
				`${so.made[0]} each! One shot at a time from here.`,
			]),
		};
	}

	private onShootoutShot(rng: Rng, ev: any): FlavorResult {
		const so = this.shootout();
		const t: 0 | 1 = ev.t;
		const other: 0 | 1 = t === 0 ? 1 : 0;
		const made = !!ev.made;
		so.att[t] += 1;
		if (made) {
			so.made[t] += 1;
		}
		const n = this.pl(ev.pid).name;
		const base = shootoutShotText(rng, made, this.female);
		const tally = `${n} is ${so.made[t]} for ${so.att[t]}.`;
		let end = "";
		if (!so.sudden && so.first !== undefined && t !== so.first) {
			const left = so.rounds - so.att[t];
			if (so.made[t] > so.made[other]) {
				end = pickV(rng, [
					" That wins it!",
					" Ballgame!",
					" And that's the shootout!",
					" That's the winner!",
					" Game over!",
					" That clinches the shootout!",
				]);
			} else if (so.made[t] + left < so.made[other]) {
				end = pickV(rng, [
					" And that's the ballgame.",
					" That ends it.",
					" The shootout is over.",
					" There's no catching up now.",
					" That settles it.",
					" And that's the game.",
				]);
			}
		} else if (so.sudden && t !== so.first && so.made[t] !== so.made[other]) {
			end =
				so.made[t] > so.made[other] ? " That wins it!" : " And that ends it.";
		} else if (!so.sudden && t === so.first && so.att[t] === so.rounds) {
			end = ` That's the mark to beat: ${so.made[t]}.`;
		}
		return { text: `${base} ${tally}${end}` };
	}

	// The Elam Ending switches on (the clock is off, the first team to the target wins): where each team stands
	private onElam(rng: Rng, ev: any, score: [number, number]): FlavorResult {
		const target: number = ev.target;
		const intro = pickV(rng, [
			`Elam Ending! The clock is off: first to ${target} wins.`,
			`The Elam Ending kicks in. No more clock, the first team to ${target} wins it.`,
			`Elam Ending activated! First team to ${target} wins.`,
			`The clock is turned off: the Elam Ending is on, and ${target} wins it.`,
			`Elam Ending time. First to ${target} takes it.`,
			`No more clock: the target is ${target}, and the first team there wins.`,
		]);
		if (!Number.isFinite(target)) {
			return { text: intro };
		}
		let standing;
		if (score[0] === score[1]) {
			standing = `It's tied at ${score[0]}, so both teams need ${target - score[0]}.`;
		} else {
			const lead: 0 | 1 = score[0] > score[1] ? 0 : 1;
			const other: 0 | 1 = lead === 0 ? 1 : 0;
			standing = `With ${this.the(lead)} up ${score[lead]}-${score[other]}, they need ${target - score[lead]} more and ${this.the(other)} need ${target - score[other]}.`;
		}
		return { text: `${intro} ${standing}` };
	}

	private the(t: 0 | 1) {
		const n = this.labels[t].name;
		return this.noArticle ? n : `the ${n}`;
	}

	private floor(t: 0 | 1): FPlayer[] {
		return this.host.onCourt(t).map((pid) => this.pl(pid));
	}

	private abs(clock: number | undefined) {
		if (clock === undefined || !Number.isFinite(clock)) {
			return undefined;
		}
		const len = this.periodLens[this.period] ?? this.quarterLength * 60;
		return this.absBase + (len - clock);
	}

	private finalPeriod() {
		return this.period >= this.numPeriods;
	}

	// A late-game isolation (the sim's End-of-Game Intelligence clears out for the closer): an unassisted half-court shot that would tie
	// the game or win it, in the last 24 seconds of the final period or overtime. margin: the shooting team's lead before the shot
	private lateIso(clock: number | undefined, margin: number) {
		return (
			this.finalPeriod() &&
			clock !== undefined &&
			Number.isFinite(clock) &&
			clock <= 24 &&
			margin <= 0 &&
			margin >= -3
		);
	}

	// Is an unassisted half-court shot told as an isolation: a late-game one (lateIso), or one drawn at the rate the Advanced Tracking
	// classifier calls such a shot an isolation (isoShare × ISO_READ: some of the shot lines already say it, and some can't take a set).
	// The chance of the set: undefined for a late-game one (setFor's own), 1 for the others
	private isoKind(
		rng: Rng,
		p: FPlayer,
		three: boolean,
		zone: "rim" | "post" | "mid" | undefined,
		late: boolean,
	): { isoChance: number | undefined } | undefined {
		if (late) {
			return { isoChance: undefined };
		}
		const share = isoShare(p, three ? "three" : (zone ?? "rim"), false);
		return share > 0 && rng.random() < ISO_READ * share
			? { isoChance: 1 }
			: undefined;
	}

	// What a period of regulation is called in this league (as getPeriodName: halves, quarters, or periods for any other number)
	private periodWord() {
		return this.numPeriods === 2
			? "half"
			: this.numPeriods === 4
				? "quarter"
				: "period";
	}

	// Does the sim's next real event start a new period (or end the game)? Then what we are describing was the last thing to happen
	private endsPeriodNext(future: readonly any[] | undefined) {
		if (!future) {
			return false;
		}
		for (const f of future) {
			if (isStatEvent(f) || f.type === "timeouts" || f.type === "sub") {
				continue;
			}
			return (
				f.type === "period" ||
				f.type === "overtime" ||
				f.type === "gameOver" ||
				f.type === "endOfPeriod" ||
				f.type === "elamActive"
			);
		}
		return true;
	}

	// Points still to come, from the stat events after this one: [team 0, team 1], up to the next period
	private pointsAhead(
		future: readonly any[] | undefined,
		untilOvertime: boolean,
	) {
		const out: { t: number; amt: number }[] = [];
		let sawOvertime = false;
		if (!future) {
			return { events: out, sawOvertime };
		}
		for (const f of future) {
			if (f.type === "overtime" || f.type === "shootoutStart") {
				sawOvertime = true;
				if (untilOvertime) {
					break;
				}
			}
			if (isStatEvent(f) && f.s === "pts" && f.t !== undefined && f.amt) {
				out.push({ t: f.t, amt: f.amt });
			}
		}
		return { events: out, sawOvertime };
	}

	// ---- the entry point ----
	describe(
		e: PlayByPlayEventOutput,
		host: FlavorHost,
		future?: readonly any[],
	): FlavorResult | "silent" | undefined {
		this.idx += 1;
		setVariety(this.variety);
		this.host = host;
		const rng = new Rng(this.gid, this.idx);
		const score = host.score();
		const dPts: [number, number] = [
			score[0] - this.prevScore[0],
			score[1] - this.prevScore[1],
		];
		this.prevScore = [score[0], score[1]];
		const ev: any = e;
		const pendingShooter = this.pending?.pid;
		this.defense.observe(ev);
		this.c7.observe(ev);
		let res: FlavorResult | "silent" | undefined;

		switch (e.type) {
			case "period":
			case "overtime":
				res = this.onPeriod(rng, ev, score);
				break;
			case "gameOver":
				res = this.onGameOver(rng, score);
				break;
			case "jumpBall":
				res = this.onJumpBall(rng, ev);
				break;
			case "fgaAtRim":
			case "fgaLowPost":
			case "fgaMidRange":
			case "fgaTp":
			case "fgaTpFake":
			case "fgaTipIn":
			case "fgaPutBack":
				this.pending = {
					pid: ev.pid,
					t: ev.t,
					kind: ATTEMPT_KIND[e.type]!,
					poss: ev.poss,
					desperation: !!ev.desperation,
					clock: ev.clock,
					pidPass: ev.pidPass,
					pidDef: typeof ev.pidDef === "number" ? ev.pidDef : undefined,
				};
				// (the ball is theirs: nothing to word until the shot has an outcome)
				res = "silent";
				break;
			default:
				if (MADE[e.type]) {
					res = this.onMade(rng, ev, MADE[e.type]!, dPts, score, future);
				} else if (MISSED[e.type]) {
					res = this.onMissOrBlock(
						rng,
						ev,
						MISSED[e.type]!,
						e.type.startsWith("blk"),
						score,
						future,
					);
				} else if (e.type === "tov") {
					res = this.onTov(rng, ev, score);
				} else if (e.type === "offFoul") {
					res = this.onTov(rng, ev, score, true);
				} else if (e.type === "stl") {
					res = this.onSteal(rng, ev, score);
				} else if (e.type === "orb" || e.type === "drb") {
					res = this.onRebound(rng, ev, future);
				} else if ((e.type === "ft" || e.type === "missFt") && ev.tech) {
					res = this.onTechFt(rng, ev, dPts, score, future);
				} else if (e.type === "ft" || e.type === "missFt") {
					res = this.onFt(rng, ev, dPts, score, future);
				} else if (e.type === "techFoul") {
					res = this.onTechFoul(rng, ev, future, score);
				} else if (e.type === "flagrantFoul") {
					res = this.onFlagrant(rng, ev, score);
				} else if (e.type === "ejection") {
					res = this.onEjection(rng, ev, score);
				} else if (
					e.type === "pfNonShooting" ||
					e.type === "pfBonus" ||
					e.type === "pfFG" ||
					e.type === "pfTP"
				) {
					res = this.onFoul(rng, ev, score, future);
				} else if (e.type === "shootoutStart") {
					res = this.onShootoutStart(rng, ev);
				} else if (e.type === "shootoutTeam") {
					res = this.onShootoutTeam(rng, ev);
				} else if (e.type === "shootoutTie") {
					res = this.onShootoutTie(rng);
				} else if (e.type === "shootoutShot") {
					// (worded from this session's seeded generator, so a replay reads the same as the live game)
					res = this.onShootoutShot(rng, ev);
				} else if (e.type === "foulOut") {
					this.fouledOut.add(ev.pid);
					res = {
						text: foulOutText(rng, this.pl(ev.pid), this.host.stat(ev.pid)?.pf),
						danger: true,
					};
				} else if (e.type === "sub") {
					res = this.onSub(rng, ev);
				} else if (e.type === "timeout") {
					res = this.onTimeout(rng, ev, score, future);
				} else if (e.type === "injury") {
					this.injured.add(ev.pid);
					this.hurt.push(ev.pid);
					res = { text: injuryText(rng, this.pl(ev.pid)) };
				} else if (e.type === "knock") {
					this.injured.add(ev.pid);
					res = { text: knockText(rng, this.pl(ev.pid)) };
				} else if (e.type === "knockReturn") {
					if (ev.back) {
						this.injured.delete(ev.pid);
					} else {
						this.hurt.push(ev.pid);
					}
					res = { text: knockReturnText(rng, this.pl(ev.pid), !!ev.back) };
				} else if (e.type === "endOfPeriod") {
					res = this.onEndOfPeriod(rng, ev);
				} else if (e.type === "outOfBounds") {
					res = this.onOutOfBounds(rng, ev);
				} else if (e.type === "elamActive") {
					res = this.onElam(rng, ev, score);
				}
		}

		if (
			![
				"outOfBounds",
				"sub",
				"timeout",
				"timeouts",
				"stat",
				"fgaAtRim",
				"fgaLowPost",
				"fgaMidRange",
				"fgaTp",
				"fgaTpFake",
				"fgaTipIn",
				"fgaPutBack",
			].includes(e.type)
		) {
			this.oobBall = undefined;
		}
		if (!this.starters && this.period === 1 && e.type === "jumpBall") {
			this.starters = [host.onCourt(0).slice(), host.onCourt(1).slice()];
		}
		if (
			typeof res === "object" &&
			this.oddity &&
			(e.type === "timeout" || e.type === "outOfBounds" || e.type === "sub") &&
			rng.random() < 0.03
		) {
			this.oddity = false;
			const fl = this.floor(0).concat(this.floor(1));
			const someone = fl.length > 0 ? rng.pick(fl).name : "A player";
			const odd = pickV(rng, [
				"A wet spot near the baseline brings out the mop crew.",
				"The shot clock malfunctions; play stops while it's reset.",
				`${someone} loses a shoe and has to stop to put it back on.`,
				"The scoreboard briefly shows the wrong score; it's fixed during the stoppage.",
				"A fan's ball lands on the floor during the stoppage; it's cleared off.",
				"The officials stop to fix a loose net.",
				"A brief delay while the rim is checked; it's fine.",
				"The game clock needs a quick reset during the stoppage.",
			]);
			res.note = [res.note, odd].filter(Boolean).join(" ");
		}
		if (typeof res === "object" && this.trash.active) {
			applyTrashTalk(this.trash, ev, res, {
				idx: this.idx,
				pendingShooter,
				pl: (pid) => this.pl(pid),
				floor: (t) => this.floor(t),
				score,
				late: this.finalPeriod(),
				run: this.run,
				playoffs: this.context.playoffs,
				rivalry: this.context.rivalry,
			});
		}
		// (before the career and story notes: those are added after it, so a game without them reads the same up to them)
		if (typeof res === "object" && this.story.active) {
			this.defense.check({
				idx: this.idx,
				ev,
				res,
				pl: (pid) => this.pl(pid),
				female: this.female,
			});
		}
		if (typeof res === "object" && this.c7.active) {
			const env = this.c7Env(ev, res, score);
			if (e.type === "jumpBall" && this.period === 1 && !this.c7Tipped) {
				this.c7Tipped = true;
				this.c7TipIdx = this.idx;
				this.c7.tip(new Rng(this.gid, 7_699_999), env);
			} else {
				this.c7.check(env);
			}
		}
		if (typeof res === "object" && this.career.active) {
			this.careerNotes(ev, res);
		}
		if (typeof res === "object" && this.story.active) {
			this.story.check({
				idx: this.idx,
				ev,
				res,
				pl: (pid) => this.pl(pid),
				floor: (t) => this.floor(t),
				stat: (pid) => this.host.stat(pid),
				the: (t) => this.the(t),
				score,
				period: this.period,
				numPeriods: this.numPeriods,
				clock: Number.isFinite(ev.clock) ? ev.clock : undefined,
				pendingShooter,
				run: this.run,
			});
		}
		// content7's career milestones within reach: last, like the career calls (a game without career numbers reads the same up to them)
		if (typeof res === "object" && this.c7.active) {
			const env = this.c7Env(ev, res, score);
			if (this.idx === this.c7TipIdx) {
				this.c7.careerTip(env);
			} else {
				this.c7.careerCheck(env);
			}
		}
		if (typeof res === "object") {
			this.lastType = e.type;
			this.lastDunk =
				MADE[e.type] !== undefined &&
				/dunk|slam|jam|flush|throws it down|hammers|tomahawk|posteriz|windmill|rocks the rim/i.test(
					res.text,
				);
		}
		if (typeof res !== "object") {
			return res;
		}
		const out = this.cleanResult(res, undefined);
		if ((ev.t === 0 || ev.t === 1) && !out.keepText) {
			const t = this.subjectTeam(out.text);
			if (t !== undefined) {
				out.t = t;
			}
		}
		return out;
	}

	private c7Env(ev: any, res: FlavorResult, score: [number, number]) {
		return {
			idx: this.idx,
			ev,
			res,
			pl: (pid: number) => this.pl(pid),
			floor: (t: 0 | 1) => this.floor(t),
			stat: (pid: number) => this.host.stat(pid),
			the: (t: 0 | 1) => this.the(t),
			score,
			period: this.period,
			numPeriods: this.numPeriods,
			clock: Number.isFinite(ev.clock) ? (ev.clock as number) : undefined,
			run: this.run,
		};
	}

	// ---- whose line it is ----
	// Every name a line can call a player or a team by, with its team (undefined when both teams have it). Built once the rosters are known
	private subjectNames: { name: string; t: 0 | 1 | undefined }[] | undefined;
	private subjectNamesSize = -1;

	private namesForSubject() {
		if (this.subjectNames && this.subjectNamesSize === this.players.size) {
			return this.subjectNames;
		}
		const byName = new Map<string, 0 | 1 | undefined>();
		const add = (name: string, t: 0 | 1) => {
			if (name === "" || name === "???") {
				return;
			}
			byName.set(
				name,
				byName.has(name) && byName.get(name) !== t ? undefined : t,
			);
		};
		for (const p of this.players.values()) {
			add(p.name, p.t);
			add(this.shortName(p), p.t);
		}
		for (const t of [0, 1] as const) {
			add(this.labels[t].name, t);
			add(this.labels[t].abbrev, t);
		}
		this.subjectNames = [...byName].map(([name, t]) => ({ name, t }));
		this.subjectNamesSize = this.players.size;
		return this.subjectNames;
	}

	// The team of the first player or team a line names (FlavorResult.t). A line led by a pronoun is the event's own player's
	private subjectTeam(text: string): 0 | 1 | undefined {
		if (/^(He|She|His|Her|They|Their)\b/.test(text)) {
			return undefined;
		}
		const wordChar = /[\p{L}\p{N}]/u;
		let best: { at: number; len: number; t: 0 | 1 | undefined } | undefined;
		for (const { name, t } of this.namesForSubject()) {
			let at = text.indexOf(name);
			while (at >= 0) {
				const before = at > 0 ? text[at - 1]! : "";
				const after = text[at + name.length] ?? "";
				if (!wordChar.test(before) && !wordChar.test(after)) {
					break;
				}
				at = text.indexOf(name, at + 1);
			}
			if (
				at >= 0 &&
				(!best || at < best.at || (at === best.at && name.length > best.len))
			) {
				best = { at, len: name.length, t };
			}
		}
		return best?.t;
	}

	// Career highs and milestones for the players whose line this event changed (career.ts)
	private careerNotes(ev: any, res: FlavorResult) {
		const type: string = ev.type;
		const made = MADE[type] !== undefined;
		const ft = type === "ft";
		if (
			!made &&
			!ft &&
			type !== "orb" &&
			type !== "drb" &&
			type !== "stl" &&
			!type.startsWith("blk")
		) {
			return;
		}
		const pids = [ev.pid, made ? ev.pidAst : undefined].filter(
			(pid, i, a): pid is number =>
				typeof pid === "number" && a.indexOf(pid) === i,
		);
		for (const pid of pids) {
			const p = this.pl(pid);
			const line = this.career.check(this.idx, p, this.host.stat(pid), {
				late: this.finalPeriod(),
				how:
					pid !== ev.pid
						? undefined
						: ft
							? "free throw"
							: made
								? MADE[type]!.three
									? "three"
									: "basket"
								: undefined,
			});
			// (the scorer and the passer can each have one on the same play)
			if (line) {
				res.note = [res.note, line].filter(Boolean).join(" ");
			}
		}
	}

	// ---- structure ----
	private onPeriod(rng: Rng, ev: any, score: [number, number]): FlavorResult {
		const prevLabel =
			this.period > this.numPeriods
				? "overtime"
				: `${["first", "second", "third", "fourth", "fifth", "sixth"][this.period - 1] ?? "last"} ${this.periodWord()}`;
		const prevLen = this.periodLens[this.period] ?? this.quarterLength * 60;
		this.absBase += prevLen;
		this.period = ev.period;
		this.periodLens[this.period] = Number.isFinite(ev.clock)
			? ev.clock
			: prevLen;
		this.teamFouls = [0, 0];
		this.qPts.clear();
		this.tripOrbs = undefined;
		this.twoForOne = false;
		this.lastShotSaid = false;
		this.startKind = "dead";
		this.pending = undefined;
		this.lastReb = undefined;
		this.defReb = undefined;
		this.stealer = undefined;
		this.ato = [false, false];
		const label = prevLabel.replace(/^(\w+) quarter$/, "$1 quarter");
		const notes = [
			quarterNote(
				rng,
				label,
				this.labels[0].name,
				this.labels[1].name,
				score[0],
				score[1],
			),
		];
		// (no "they switch to a zone" here: a team's defense is its coach's system all game, story.ts says it at tip-off)
		// at the half and after three: lead changes, the largest lead
		if (
			notes.length < 2 &&
			ev.type === "period" &&
			this.period - 1 >= this.numPeriods / 2 &&
			rng.random() < 0.45
		) {
			const sum = this.flow.summary(rng, [this.the(0), this.the(1)]);
			if (sum) {
				notes.push(sum);
			}
		}
		// content4: at the half, the leader's line and his team's shooting, or a team's passing or shooting from three
		const halfDone =
			ev.type === "period" &&
			this.numPeriods % 2 === 0 &&
			this.period - 1 === this.numPeriods / 2;
		if (halfDone && notes.length < 2 && rng.random() < 0.5) {
			const half = this.halftimeNote(rng);
			if (half) {
				notes.push(half);
			}
		}
		// content4: an injured player's status, at most one a period
		if (notes.length < 2) {
			const hn = this.hurtNote(rng);
			if (hn) {
				notes.push(hn);
			}
		}
		// now and then, who leads the scoring so far
		if (notes.length < 2 && rng.random() < 0.35) {
			const top = [...this.players.values()]
				.map((p) => ({ p, pts: this.host.stat(p.pid)?.pts ?? 0 }))
				.sort((a, b) => b.pts - a.pts || a.p.pid - b.p.pid)[0];
			if (top && top.pts >= 8) {
				notes.push(
					pickV(rng, [
						`${top.p.name} leads all scorers with ${top.pts}.`,
						`${top.p.name} has a game-high ${top.pts} so far.`,
						`${top.p.name} has been the best player on the floor: ${top.pts} points.`,
						`${top.p.name} is the top scorer so far with ${top.pts}.`,
						`Leading the way: ${top.p.name}, ${top.pts} points.`,
						`${top.pts} for ${top.p.name}, the most of anyone.`,
					]),
				);
			}
		}
		if (ev.type === "overtime") {
			const n = this.period - this.numPeriods;
			// the league's overtime length (the overtime's clock), in words: "five minutes"
			const otMin = Math.round(this.periodLens[this.period]! / 6) / 10;
			const otLen =
				otMin === 5
					? "five minutes"
					: `${otMin} ${otMin === 1 ? "minute" : "minutes"}`;
			// content4: free basketball, double overtime, and who has fouled out
			const frame = rng.random() < 0.5 ? C4.overtimeFrame(rng, n) : "";
			const out = [...this.fouledOut].map((pid) => this.pl(pid).name);
			const fo =
				out.length > 0 && rng.random() < 0.7 ? C4.fouledOutNote(rng, out) : "";
			if (frame || fo) {
				notes.length = Math.min(notes.length, 1);
				notes.push([frame, fo].filter(Boolean).join(" "));
			} else if (n >= 2) {
				notes.push(
					pickV(rng, [
						`Overtime number ${n}. Legs are heavy on both benches.`,
						`Another ${otLen}. Hands on knees all around during the break.`,
						"Into overtime again; the starters look gassed.",
						`Overtime number ${n}, and the bodies are tired.`,
						"Another overtime. The trainers are busy with the ice bags.",
						"Yet another overtime, and both benches look worn out.",
					]),
				);
			} else {
				notes.push(
					pickV(rng, [
						"Nobody could separate them in regulation.",
						"The building braces for extra basketball.",
						`${cap(otLen.replace(/ (minutes?)$/, " more $1"))} to settle it.`,
						"Tied after regulation: overtime it is.",
						"Overtime, and the fans are on their feet.",
						"Extra time to decide it.",
					]),
				);
			}
		}
		return { text: "", note: notes.join(" "), keepText: true };
	}

	private onGameOver(rng: Rng, score: [number, number]): FlavorResult {
		const w: 0 | 1 = score[0] >= score[1] ? 0 : 1;
		const top = [...this.players.values()]
			.map((p) => ({ p, pts: this.host.stat(p.pid)?.pts ?? 0 }))
			.sort((a, b) => b.pts - a.pts)[0];
		const bits = [
			`Final: ${bare(this.the(w))} ${score[w]}, ${bare(this.the(w === 0 ? 1 : 0))} ${score[w === 0 ? 1 : 0]}.`,
		];
		// content4: a game decided at the buzzer, a comeback (the loser's largest lead)
		const l: 0 | 1 = w === 0 ? 1 : 0;
		if (score[w] !== score[l]) {
			if (this.buzzerWinner) {
				bits.push(C4.buzzerFinal(rng));
			} else if (this.flow.largest[l] >= 12) {
				bits.push(C4.comebackFinal(rng, this.the(w), this.flow.largest[l]));
			}
			// content5: where the series stands now
			const sf = this.stakes
				? C5.stakesFinal(rng, this.stakes, [this.the(0), this.the(1)], w)
				: undefined;
			if (sf) {
				bits.push(sf);
			}
		}
		if (top && top.pts >= 20) {
			bits.push(
				pickV(rng, [
					`${top.p.name} led all scorers with ${top.pts}.`,
					`${top.p.name} finished with a game-high ${top.pts} points.`,
					`${top.pts} points for ${top.p.name}, the most of anyone.`,
					`The top scorer: ${top.p.name} with ${top.pts}.`,
					`${top.p.name} paced everyone with ${top.pts}.`,
					`No one scored more than ${top.p.name}, with ${top.pts}.`,
				]),
			);
		}
		return { text: "", note: bits.join(" "), keepText: true };
	}

	// The halftime numbers: the leading scorer's points and rebounds with his team's shooting, or a team's assists or threes
	private halftimeNote(rng: Rng): string | undefined {
		const team = (t: 0 | 1) => {
			const x = { fg: 0, fga: 0, tp: 0, tpa: 0, ast: 0, known: true };
			for (const q of this.players.values()) {
				if (q.t !== t) {
					continue;
				}
				const st = this.host.stat(q.pid);
				if (!st) {
					continue;
				}
				if (st.fga === undefined) {
					x.known = false;
				}
				x.fg += st.fg ?? 0;
				x.fga += st.fga ?? 0;
				x.tp += st.tp ?? 0;
				x.tpa += st.tpa ?? 0;
				x.ast += st.ast;
			}
			return x;
		};
		const ts = [team(0), team(1)] as const;
		const r = rng.random();
		if (r < 0.5) {
			const top = [...this.players.values()]
				.map((p) => ({ p, st: this.host.stat(p.pid) }))
				.filter((x) => x.st)
				.sort((a, b) => b.st!.pts - a.st!.pts || a.p.pid - b.p.pid)[0];
			if (!top || top.st!.pts < 12) {
				return undefined;
			}
			const x = ts[top.p.t];
			return C4.halftimeLeaders(
				rng,
				top.p.name,
				top.st!.pts,
				top.st!.trb,
				this.the(top.p.t),
				x.known && x.fga >= 10 ? Math.round((100 * x.fg) / x.fga) : undefined,
			);
		}
		for (const t of [0, 1] as const) {
			const x = ts[t];
			if (!x.known) {
				continue;
			}
			if (r < 0.75 && x.ast >= 15 && x.fg > 0 && x.ast >= 0.65 * x.fg) {
				return C4.assistsAtHalf(rng, x.ast, x.fg, this.the(t));
			}
			if (r >= 0.75 && x.tpa >= 12 && x.tp / x.tpa >= 0.45) {
				return C4.threesAtHalf(rng, x.tp, x.tpa, this.the(t));
			}
		}
		return undefined;
	}

	// An injured player's status at a period break: gone to the locker room, then (a period or more later) back on the bench
	private hurtStage = new Map<number, { stage: number; period: number }>();
	private hurtNote(rng: Rng): string | undefined {
		for (const pid of this.hurt) {
			const h = this.hurtStage.get(pid) ?? { stage: 0, period: this.period };
			if (h.stage === 0) {
				this.hurtStage.set(pid, { stage: 1, period: this.period });
				if (rng.random() < 0.6) {
					return C4.hurtStatus(rng, this.pl(pid).name, false);
				}
			} else if (
				h.stage === 1 &&
				this.period >= h.period + 2 &&
				rng.random() < 0.4
			) {
				this.hurtStage.set(pid, { stage: 2, period: this.period });
				return C4.hurtStatus(rng, this.pl(pid).name, true);
			}
		}
		return undefined;
	}

	private onJumpBall(rng: Rng, ev: any): FlavorResult {
		const a = this.pl(ev.pid);
		const b = this.pl(ev.pid2);
		// (the opening tip happens with a full period on the clock)
		if (this.period === 1 && Number.isFinite(ev.clock)) {
			this.periodLens[1] = ev.clock;
		}
		this.startKind = "dead";
		const res: FlavorResult = {
			text: tipOff(rng, a, b, this.the(ev.t), this.period > this.numPeriods),
		};
		if (this.period === 1 && (this.records || this.series)) {
			// (picked without the variety memory: only live games know the records, and the rest of the game must read the same as a replay)
			const rec = recordsNote(
				rng,
				[this.the(0), this.the(1)],
				this.records ?? [undefined, undefined],
				this.series,
			);
			this.records = undefined;
			this.series = undefined;
			if (rec) {
				res.note = rec;
			}
		}
		// content2: a rivalry game gets a line at the opening tip (its own generator, so the rest of the game reads the same)
		const level = Number(this.context?.rivalry ?? 0);
		if (this.period === 1 && level > 0 && !this.rivalryTipped) {
			this.rivalryTipped = true;
			const rr = new Rng(this.gid, 99001);
			const line =
				level >= 2
					? rr.pick([
							`There's no love lost between ${this.the(0)} and ${this.the(1)}, and the building knows it.`,
							`A bitter rivalry renewed: ${this.the(0)} and ${this.the(1)} have been at each other for years.`,
							`Bad blood tonight: ${this.the(0)} and ${this.the(1)} renew a bitter rivalry.`,
							`These two don't like each other, and it shows from the opening tip.`,
							`${cap(this.the(0))} and ${this.the(1)}: one of the league's nastiest rivalries.`,
							`Expect fireworks: ${this.the(0)} and ${this.the(1)} have plenty of history.`,
						])
					: rr.pick([
							`A rivalry game, and the crowd is loud from the opening tip.`,
							`${cap(this.the(0))} and ${this.the(1)} always seem to bring out the best in each other.`,
							`A rivalry matchup tonight, and both teams know it.`,
							`${cap(this.the(0))} and ${this.the(1)} have a little history.`,
							`There's always a little extra when ${this.the(0)} and ${this.the(1)} meet.`,
							`A heated rivalry, and the building is buzzing.`,
						]);
			res.note = [res.note, line].filter(Boolean).join(" ");
		}
		// content5: the stakes (a series score, the season series, a rematch), at the opening tip only (its own generator too)
		if (this.period === 1 && this.stakes && !this.stakesTipped) {
			this.stakesTipped = true;
			const line = C5.stakesTip(
				new Rng(this.gid, 99101),
				[this.the(0), this.the(1)],
				this.stakes,
				!!this.context.playoffs || !!this.stakes.series,
			);
			if (line) {
				res.note = [res.note, line].filter(Boolean).join(" ");
			}
		}
		return res;
	}

	private rivalryTipped = false;
	private stakesTipped = false;

	// ---- shots ----
	private defenderPicker(
		rng: Rng,
		shooterT: 0 | 1,
		ev: any,
		fouler: FPlayer | undefined,
	) {
		return (x: any, big: boolean) => {
			if (fouler && x.andOne && rng.random() < 0.85) {
				return fouler;
			}
			if (ev.pidDefense !== undefined && big) {
				return this.pl(ev.pidDefense);
			}
			const ds = this.floor(shooterT === 0 ? 1 : 0);
			return ds.length > 0
				? weighted(rng, ds, (p) =>
						big ? Math.pow(Math.max(20, p.R.hgt) / 50, 3) : 1,
					)
				: null;
		};
	}

	private baseCtx(
		rng: Rng,
		t: 0 | 1,
		poss: number | undefined,
		p: FPlayer | undefined,
		ev: any,
		fouler?: FPlayer,
	) {
		const o: 0 | 1 = t === 0 ? 1 : 0;
		const gap = poss ?? 10;
		// A shot soon after a steal or a long rebound is a break
		let trans = false;
		if (poss !== undefined && poss <= 9) {
			if (this.startKind === "steal") {
				trans = rng.random() < 0.7;
			} else if (this.startKind === "drb") {
				trans = poss <= 7 && rng.random() < 0.22;
			}
		}
		const score = this.host.score();
		const late =
			this.finalPeriod() &&
			(ev.clock ?? 999) <= 120 &&
			Math.abs(score[t] - score[o]) <= 5;
		const ctx: any = {
			trans,
			lastReb: this.lastReb && this.lastReb.t === t ? this.lastReb : null,
			defReb: this.startKind === "drb" ? this.defReb : undefined,
			stealer: this.startKind === "steal" ? this.stealer : undefined,
			gap,
			late,
			inbound:
				(this.startKind === "make" || this.startKind === "dead") &&
				gap <= 7 &&
				!trans,
			fouler,
			mate: (x: any) => {
				const ms = this.floor(x.ti ?? t).filter((q) => q.pid !== x.p.pid);
				return ms.length > 0 ? rng.pick(ms) : null;
			},
			third: (x: any) => {
				const ms = this.floor(x.ti ?? t).filter(
					(q) => q !== x.p && q !== x.ast,
				);
				return ms.length > 0 ? rng.pick(ms) : null;
			},
			def: this.defenderPicker(rng, t, ev, fouler),
			dmate: (x: any) => {
				const ds = this.floor(o).filter((q) => q !== x.stl);
				return ds.length > 0 ? rng.pick(ds) : null;
			},
			female: this.female,
			zone: this.scheme[o] === "zone",
			press: this.scheme[o] === "press",
		};
		void p;
		return ctx;
	}

	private foulTagFor(fouler: FPlayer, defT: 0 | 1, andOne: boolean) {
		// (the personal foul of an and-one is recorded just after its shot)
		const pf = (this.host.stat(fouler.pid)?.pf ?? 0) + (andOne ? 1 : 0);
		const tf = this.teamFouls[defT] + (andOne ? 1 : 0);
		return `P${pf}, team foul ${tf}`;
	}

	private onMade(
		rng: Rng,
		ev: any,
		meta: ShotMeta,
		dPts: [number, number],
		score: [number, number],
		future: readonly any[] | undefined,
	): FlavorResult {
		const t: 0 | 1 = ev.t;
		const o: 0 | 1 = t === 0 ? 1 : 0;
		const att = this.pending;
		this.pending = undefined;
		const p = this.pl(ev.pid);
		const ast = ev.pidAst === undefined ? undefined : this.pl(ev.pidAst);
		const fouler = ev.pidFoul === undefined ? undefined : this.pl(ev.pidFoul);
		const pts = dPts[t] || (meta.three ? 3 : 2);
		const fake = att?.kind === "fake";
		// (an offensive rebound started this possession; his streak of made field goals before this one)
		const secondChance = this.startKind === "orb";
		const hotBefore = this.hot.get(p.pid) ?? 0;
		// content4: how the possession started, its offensive rebounds, an inbound after the ball went out, his misses in a row
		const start0 = this.startKind;
		const orbTrip =
			this.tripOrbs && this.tripOrbs.t === t ? this.tripOrbs : undefined;
		const oob = this.oobBall && this.oobBall.t === t ? this.oobBall : undefined;
		const missedBefore = meta.tip || fake ? 0 : (this.missRun.get(p.pid) ?? 0);
		if (!fake) {
			this.missRun.set(p.pid, 0);
		}
		// content3: the teammate whose block started this possession; a three right after the other team's three
		const blockStarter =
			this.startKind === "drb" && this.blockStart !== undefined
				? this.pl(this.blockStart)
				: undefined;
		const answersThree =
			meta.three &&
			!fake &&
			this.lastMadeThree !== undefined &&
			this.lastMadeThree.t === o &&
			this.idx - this.lastMadeThree.idx <= 2;
		this.lastMadeThree = meta.three && !fake ? { t, idx: this.idx } : undefined;
		const play: any = {
			k: "fg",
			made: true,
			three: meta.three && !fake,
			zone: fake ? "mid" : meta.zone,
			p,
			ast,
			andOne: meta.andOne,
			putback: meta.putback,
			ti: t,
		};
		const ctx = this.baseCtx(rng, t, att?.poss, p, ev, fouler);
		ctx.cs = this.clockSets(att, ctx);
		if (fouler) {
			ctx.foulTag = this.foulTagFor(fouler, o, true);
		}
		const lastAction = this.endsPeriodNext(future);
		const heave =
			meta.three &&
			!fake &&
			!!att?.desperation &&
			(att.clock ?? 99) <= 2.5 &&
			lastAction;
		ctx.secondChance = secondChance && !meta.putback;
		ctx.made = true;
		ctx.beatClock = !lastAction && this.lateInShotClock(att);
		ctx.beatClockText = () => beatClockText(rng);
		let text: string;
		let core: string;
		let buzzer = heave;
		let move: MoveResult | null = null;
		if (heave) {
			text = heaveText(rng, p, true);
			core = text;
			ctx.ptype = "heave-made";
			ctx.wow = true;
		} else if (meta.tip) {
			text = this.tipIn(rng, play, att, true);
			core = text;
		} else if (fake) {
			text = this.deepTwo(rng, play, true);
			core = text;
		} else {
			ctx.shotEnd = undefined;
			move = ctx.beatClock ? null : this.moveFor(rng, play, ctx, att, true);
			let t0 = move ? move.text : madeShot(rng, play, ctx);
			// the and-one belongs to the shot: it goes before the pass that set it up
			const cut =
				ctx.shotEnd !== undefined && ctx.shotEnd < t0.length
					? ctx.shotEnd
					: t0.length;
			const tail = t0.slice(cut);
			t0 = t0.slice(0, cut);
			core = t0;
			if (meta.andOne) {
				const f = fouler;
				const hit = /contact|hit|bump|foul/.test(t0);
				if (f && ctx.defUsed === f) {
					t0 +=
						pickV(rng, [
							`, and ${f.name} is called for the foul`,
							`, and ${f.name} is whistled on the play`,
							`, and the whistle is on ${f.name}`,
							`, with ${f.name} called for the foul`,
							`, and ${f.name} gets the foul`,
							`, and it's a foul on ${f.name}`,
						]) + ` (${ctx.foulTag})`;
				} else if (f) {
					t0 +=
						pickV(
							rng,
							hit
								? [
										`, and the foul on ${f.name}`,
										`, and ${f.name} is whistled for the foul`,
									]
								: [
										`, and the foul on ${f.name}`,
										` through contact from ${f.name}; and-one`,
										`, and ${f.name} is whistled for the foul`,
										` while getting hit by ${f.name}: and-one`,
										`, drawing the foul from ${f.name}`,
										`, and he'll go to the line: the foul is on ${f.name}`,
										`, plus the foul on ${f.name}`,
									],
						) + ` (${ctx.foulTag})`;
				} else {
					t0 += pickV(
						rng,
						hit
							? [", and the foul", "; and-one"]
							: [
									", and he's fouled",
									", and the foul",
									" through contact, and the foul",
									"; and-one",
									", and the basket counts",
								],
					);
				}
			}
			text =
				t0 + (tail && meta.andOne ? `, ${tail.replace(/^,?\s*/, "")}` : tail);
			if (
				!heave &&
				lastAction &&
				(att?.clock ?? 99) <= 3 &&
				!/horn|buzzer/.test(text)
			) {
				text += pickV(rng, [
					" at the buzzer",
					" as the horn sounds",
					" just before the horn",
					" with time expiring",
					" as the clock hits zero",
					" ahead of the horn",
					" with the clock running out",
				]);
				ctx.wow = true;
				buzzer = true;
			} else if (lastAction && (att?.clock ?? 99) <= 3) {
				buzzer = true;
			}
			text += ".";
		}

		// the assist's own stats, the team foul of an and-one
		if (meta.andOne && fouler) {
			this.teamFouls[o] += 1;
		}
		this.trip = meta.andOne
			? {
					shooter: p,
					n: 1,
					i: 0,
					m: 0,
					three: meta.three && !fake,
					andOne: true,
					intentional: false,
					bonus: false,
					fouler,
				}
			: null;
		if (meta.andOne && fouler) {
			const pf = (this.host.stat(fouler.pid)?.pf ?? 0) + 1;
			this.checkFoulTrouble(fouler, pf);
		}
		this.afterPlay("make", t, ctx);
		const margin = score[t] - pts - score[o];
		const shot = classifyShot(this.variety.stripNames(core), {
			three: meta.three && !fake,
			zone: play.zone,
			putback: meta.putback,
			inboundTip: meta.tip,
			fake,
			ptype: ctx.ptype,
		});
		const heatCheck = meta.three && !fake && !heave && hotBefore >= 3;
		const flags: ScoreFlags = {};
		const res: FlavorResult = { text: "", ptype: ctx.ptype, shot };
		const notes = this.scoreNotes(rng, {
			t,
			p,
			pts,
			margin,
			clock: ev.clock,
			wow: !!ctx.wow,
			future,
			three: meta.three,
			andOne: meta.andOne,
			ast,
			fg: true,
			flags,
		});
		// content3: threes on back-to-back possessions
		if (answersThree && !heave && notes.length < 2 && rng.random() < 0.5) {
			notes.push(
				pickV(rng, [
					`${p.name} answers right back with a three of his own.`,
					"Threes on back-to-back possessions.",
					`${cap(this.the(t))} answer from deep.`,
					`Anything you can do: ${this.the(t)} match that three at the other end.`,
					"They're trading threes now.",
					`${cap(this.the(t))} answer three with three.`,
				]),
			);
		}
		if (heatCheck && rng.random() < 0.55) {
			// (the heat check says how many in a row: no second line about his streak)
			for (let i = notes.length - 1; i >= 0; i--) {
				if (/straight|in a row|can't miss|on fire/.test(notes[i]!)) {
					notes.splice(i, 1);
				}
			}
			notes.unshift(heatCheckNote(rng, p.name, hotBefore, true));
			notes.length = Math.min(notes.length, 2);
		}
		res.text = this.tally(text, ev, { p, ast });
		this.rememberFoul(ev);
		this.lastShot = undefined;
		// A late-game isolation: the clear-out goes first, before any lead-in ("Out of the timeout: the Celtics clear out...")
		// (and an isolation drawn at the tracker's rate: see isoKind. A signature move, a crossover or a step-back, is how one ends)
		const iso =
			!ast &&
			!ctx.trans &&
			!heave &&
			!fake &&
			!meta.tip &&
			!meta.putback &&
			!ctx.ptype &&
			meta.zone !== "post"
				? this.isoKind(
						rng,
						p,
						meta.three,
						meta.zone,
						this.lateIso(ev.clock, margin),
					)
				: undefined;
		const isoSet = iso
			? this.setFor(rng, res.text, {
					p,
					ast,
					t,
					three: meta.three,
					zone: meta.zone,
					made: true,
					line: text,
					iso: true,
					isoChance: iso.isoChance,
				})
			: undefined;
		if (isoSet) {
			res.text = isoSet.text;
			ctx.isoSet = true;
		}
		const plain = res.text;
		res.text = this.leadIn(rng, res.text, t, ev, att, ctx);
		let action: ActionKind | undefined = move?.action ?? isoSet?.action;
		if (
			ctx.trans &&
			ast &&
			ctx.defReb !== undefined &&
			ctx.defReb !== p.pid &&
			!heave &&
			!/2-on-1|coast|alley|lob/.test(core)
		) {
			// off a defensive rebound: the outlet, and now and then the scorer was already gone
			const rebounder = this.pl(ctx.defReb);
			action = ctx.defReb === ast.pid ? "outlet" : undefined;
			if (p.R.spd >= 52 && res.text === plain && rng.random() < 0.4) {
				action = "leak-out";
				res.text = `${pickV(rng, [
					`${p.name} leaks out early.`,
					`${p.name} is already running before ${rebounder.name} comes down with the board.`,
					`${p.name} leaks out before the rebound is secured.`,
					`${p.name} takes off the moment the shot goes up.`,
					`${p.name} cheats down the floor as the shot goes up.`,
					`${p.name} releases early and gets behind the defense.`,
					`${p.name} is off and running as ${rebounder.name} clears the rebound.`,
				])} ${cap(res.text)}`;
			}
		} else if (
			!move &&
			!isoSet &&
			!ctx.trans &&
			!heave &&
			!fake &&
			!meta.tip &&
			!meta.putback &&
			!ctx.ptype &&
			res.text === plain
		) {
			const ib = this.inboundSetFor(rng, t, p, oob, att, !!ast);
			const sp = ib
				? undefined
				: this.setFor(rng, res.text, {
						p,
						ast,
						t,
						three: meta.three,
						zone: meta.zone,
						made: true,
						line: text,
						...ctx.cs,
					});
			if (ib) {
				res.text = `${ib} ${cap(res.text)}`;
				action = "inbound-set";
			} else if (sp) {
				res.text = sp.text;
				action = sp.action;
			}
		}
		// content4: the break, worded: the trailer's three, the pass ahead, numbers off a steal
		if (ctx.trans && !heave && !fake && res.text === plain && !action) {
			let lead: string | undefined;
			// (the whole line: the pass is in its tail)
			if (
				ast &&
				meta.three &&
				(p.R.hgt >= 55 || p.R.spd < 50) &&
				!/trail|sprints|races|beats everyone|ahead|in stride/.test(text) &&
				rng.random() < 0.5
			) {
				lead = C4.trailer(rng, p.name);
				action = "trailer";
			} else if (
				ast &&
				!meta.three &&
				!/ahead|outlet|in stride|pushing the pace|finds him|finding him|2-on-1|3-on-2|coast|alley|\blob|leaks|races|beats everyone/.test(
					text,
				) &&
				rng.random() < 0.3
			) {
				lead = C4.hitAhead(rng, ast.name, p.name);
				action = "hit-ahead";
			} else if (
				!ast &&
				start0 === "steal" &&
				meta.zone === "rim" &&
				!/2-on-1|3-on-|numbers|alone|all by himself|ahead of the pack/.test(
					text,
				) &&
				rng.random() < 0.25
			) {
				lead = C4.numbers(rng, this.the(t));
			}
			if (lead) {
				res.text = `${lead} ${cap(res.text)}`;
			}
		}
		// content3: a break that started with a teammate's block (the blocked shot was rebounded by his team, and the basket came on the run)
		if (
			blockStarter &&
			blockStarter.t === t &&
			ctx.trans &&
			ctx.defReb !== undefined &&
			!heave &&
			res.text === plain &&
			rng.random() < 0.6
		) {
			const b = blockStarter;
			res.text = `${
				b.pid === p.pid
					? pickV(rng, [
							`${p.name} blocked it at one end; now he finishes at the other.`,
							`${p.name} turns his own block into a basket.`,
							`From his block to the other basket: ${p.name} does it all.`,
							`${p.name} blocks it, runs, and scores.`,
							`A block and a basket for ${p.name} on the same trip down.`,
							`${p.name} starts it with the block and finishes it himself.`,
						])
					: pickV(rng, [
							`${possessive(b.name)} block starts the break.`,
							`It started with the block by ${b.name}.`,
							`${possessive(b.name)} rejection turns into points the other way.`,
							`Defense to offense: ${b.name} blocked it, and they run.`,
							`${b.name} swatted it at one end, and it becomes a basket at the other.`,
							`The block by ${b.name} gets them running.`,
						])
			} ${cap(res.text)}`;
		}
		if (action) {
			res.action = action;
		}
		// content4: what the possession took, the end of a cold stretch, makes from one spot, the shimmy, live-ball points, nobody back,
		// a glue guy's pass, the bench on its feet after a dunk
		if (!flags.winner && !heave && notes.length < 2) {
			const c4 = this.madeNotes4(rng, {
				t,
				o,
				p,
				ast,
				meta,
				fake,
				orbTrip,
				missedBefore,
				start0,
				trans: !!ctx.trans,
				wowDunk: !!ctx.wow && shot === "dunk",
			});
			if (c4) {
				notes.push(c4);
			}
		}
		// his shooting line, and the bench after an ankle-breaker
		if (notes.length < 2 && !flags.winner) {
			const sl = this.shooting.made(
				rng,
				p,
				this.host.stat(p.pid),
				meta.three && !fake,
				rng.random() < 0.5 && this.namesBy(p, meta.three && !fake)
					? this.role(rng, p)
					: undefined,
			);
			if (sl) {
				notes.push(sl);
			}
		}
		if (
			move?.action === "ankle-breaker" &&
			notes.length < 2 &&
			rng.random() < 0.45
		) {
			notes.push(benchLine(rng, "move", this.the(t), p.name));
		}
		this.finishNotes(res, notes);
		// an announcer's call for the big ones
		const call = this.callFor(rng, {
			flags,
			heave,
			buzzer,
			heatCheck,
			shot,
			ptype: ctx.ptype,
			wow: !!ctx.wow,
		});
		if (call) {
			res.note = [call, res.note].filter(Boolean).join(" ");
		}
		// content3: a delay-of-game warning after a made basket (a warning has no stat and changes nothing; at most one a team, since a
		// second one would be a technical foul, which only the sim can call). Not on an and-one, a buzzer shot or late in a close game
		if (
			!res.note &&
			!this.delayWarned[o] &&
			!meta.andOne &&
			!buzzer &&
			!heave &&
			!flags.clutch &&
			!flags.winner &&
			rng.random() < 0.006
		) {
			this.delayWarned[o] = true;
			const ds = this.floor(o);
			const d = ds.length > 0 ? rng.pick(ds) : undefined;
			res.note = pickV(rng, [
				`${cap(this.the(o))} are warned for delay of game after the basket.`,
				`Delay-of-game warning on ${this.the(o)}: the ball was knocked away after it went through the net.`,
				`The officials warn ${this.the(o)} for delay of game.`,
				`${cap(this.the(o))} get a delay-of-game warning after the basket.`,
				`A warning for ${this.the(o)}: they slowed the inbound after the basket.`,
				...(d
					? [
							`${d.name} bats the ball away after the make, and ${this.the(o)} get a delay-of-game warning.`,
							`${d.name} is slow to give the ball up after the basket: delay-of-game warning on ${this.the(o)}.`,
						]
					: []),
			]);
		}
		res.tags = [
			meta.andOne && "and-one",
			ctx.trans && "transition",
			(secondChance || meta.putback) && "second-chance",
			buzzer && "buzzer",
			ctx.beatClockSaid && "shot-clock",
			heatCheck && "heat-check",
			flags.clutch && "clutch",
			flags.dagger && "dagger",
			ast && "assisted",
		].filter((x): x is string => typeof x === "string");
		return this.cleanResult(res, ctx);
	}

	// A shot late in the shot clock: the possession had lasted 21.5 seconds or more (of a 24-second shot clock: the league's shot clock less
	// 2.5), and the shot clock was on (the game clock had a full shot clock left when the possession started)
	private lateInShotClock(att: Attempt | undefined) {
		return (
			!!att &&
			att.poss !== undefined &&
			att.poss >= this.shotClock - 2.5 &&
			Number.isFinite(att.clock) &&
			att.clock + att.poss >= this.shotClock
		);
	}

	private callFor(
		rng: Rng,
		o: {
			flags: ScoreFlags;
			heave: boolean;
			buzzer: boolean;
			heatCheck: boolean;
			shot: ShotKind;
			ptype: string | undefined;
			wow: boolean;
		},
	): string | undefined {
		const rows: [CallKind, number][] = [];
		if (o.flags.winner) {
			rows.push(["winner", 0.8]);
		} else if (o.heave) {
			rows.push(["heave", 0.9]);
		} else if (o.ptype === "poster") {
			rows.push(["poster", 0.6]);
		} else if (o.shot === "logo-three" || o.shot === "deep-three") {
			rows.push(["deep", 0.5]);
		} else if (o.buzzer) {
			rows.push(["buzzer", 0.5]);
		} else if (o.shot === "alley-oop" && o.wow) {
			rows.push(["oop", 0.4]);
		} else if (o.shot === "dunk" && o.wow) {
			rows.push(["dunk", 0.35]);
		} else if (o.heatCheck) {
			rows.push(["heat", 0.3]);
		}
		const x = rows[0];
		if (!x || rng.random() >= x[1]) {
			return undefined;
		}
		return bigCall(rng, x[0]);
	}

	private rememberFoul(_ev: any) {
		// (kept for symmetry with the other handlers; and-one fouls are counted in onMade)
	}

	private tipIn(rng: Rng, play: any, att: Attempt | undefined, made: boolean) {
		const n = play.p.name;
		const pass = att?.pidPass === undefined ? play.ast : this.pl(att.pidPass);
		const an = pass ? pass.name : "a teammate";
		const r = play.p.R;
		const dunk = r.dnk >= 60 && r.jmp >= 60;
		if (made) {
			return (
				pickV(rng, [
					`${n} cuts to the rim and ${dunk ? "flushes" : "tips in"} the inbound lob from ${an}`,
					`${an} lobs the inbound pass and ${n} ${dunk ? "slams it home" : "tips it in"}`,
					`${n} catches the lob off the inbound from ${an} and ${dunk ? "throws it down" : "finishes at the rim"}`,
					`${an} throws the inbound pass toward the rim, and ${n} ${dunk ? "dunks it" : "guides it in"}`,
					`${n} gets free on the inbound play and ${dunk ? "slams home" : "lays in"} the lob from ${an}`,
					`${an} finds ${n} at the rim on the inbound, and he ${dunk ? "hammers it home" : "lays it in"}`,
				]) + "."
			);
		}
		return (
			pickV(rng, [
				`${n} cuts to the rim for the inbound lob from ${an} but can't get it to fall`,
				`${an} lobs the inbound pass, and ${n}'s tip-in attempt rolls off`,
				`${n} goes up for the inbound lob from ${an} and misses`,
				`${an} throws the inbound lob to the rim, but ${n} can't finish it`,
				`${n} can't handle the inbound lob from ${an} at the rim`,
				`The inbound lob from ${an} is a little off, and ${n} misses`,
			]) + "."
		);
	}

	private deepTwo(rng: Rng, play: any, made: boolean) {
		const n = play.p.name;
		return made
			? pickV(rng, [
					`${n} knocks down a deep two from way out`,
					`${n} hits a long jumper from beyond the old three-point line`,
					`${n} drains a deep shot from downtown`,
					`${n} pulls up from deep and hits`,
					`${n} buries a long two from well out`,
					`${n} hits from deep, but his foot is on the line: two`,
				]) + "."
			: pickV(rng, [
					`${n}'s deep shot is off the mark`,
					`${n} misses a long jumper from deep`,
					`${n}'s deep shot rims out`,
					`${n} throws up a deep one that falls short`,
					`${n}'s long two-pointer won't go`,
					`${n} can't connect on a long two`,
				]) + ".";
	}

	private onMissOrBlock(
		rng: Rng,
		ev: any,
		meta: ShotMeta,
		blocked: boolean,
		score: [number, number],
		future: readonly any[] | undefined,
	): FlavorResult {
		const att = this.pending;
		this.pending = undefined;
		let shooter: FPlayer | undefined;
		if (blocked) {
			shooter = att
				? this.pl(att.pid)
				: this.lastReb
					? this.pl(this.lastReb.pid)
					: undefined;
		} else {
			shooter = this.pl(ev.pid);
		}
		const shotT: 0 | 1 = blocked ? (ev.t === 0 ? 1 : 0) : ev.t;
		const blocker = blocked ? this.pl(ev.pid) : undefined;
		const fake = att?.kind === "fake";
		const three = meta.three && !fake;
		const secondChance = this.startKind === "orb";
		const hotBefore = shooter ? (this.hot.get(shooter.pid) ?? 0) : 0;
		const ctx = this.baseCtx(rng, shotT, att?.poss, shooter, ev);
		ctx.secondChance = secondChance && !meta.putback;
		ctx.cs = this.clockSets(att, ctx);
		const oob =
			this.oobBall && this.oobBall.t === shotT ? this.oobBall : undefined;
		if (shooter && !fake && !meta.tip) {
			this.missRun.set(shooter.pid, (this.missRun.get(shooter.pid) ?? 0) + 1);
		}
		// a miss by the player who just rebounded is a putback attempt
		const play: any = {
			k: "fg",
			made: false,
			three,
			zone: fake ? "mid" : meta.zone,
			p: shooter ?? blocker,
			blk: blocker,
			ti: shotT,
		};
		const lastAction = this.endsPeriodNext(future);
		let text: string;
		let core: string | undefined;
		let lateClock = false;
		let ptype: string | undefined;
		let move: MoveResult | null = null;
		if (!shooter) {
			text = `${cap(pickV(rng, [`blocked by ${blocker!.name}`, `${blocker!.name} gets a hand on it`, `${blocker!.name} swats it away`, `${blocker!.name} rejects it`, `${blocker!.name} sends it back`, `${blocker!.name} gets a piece of it`]))}.`;
		} else if (
			!blocked &&
			three &&
			att?.desperation &&
			(att.clock ?? 99) <= 2.5 &&
			lastAction
		) {
			text = heaveText(rng, shooter, false);
			ptype = "heave";
		} else if (meta.tip) {
			text = this.tipIn(
				rng,
				{
					p: shooter,
					ast: att?.pidPass === undefined ? undefined : this.pl(att.pidPass),
				},
				att,
				false,
			);
			if (blocked) {
				text = `${shooter.name} cuts to the rim for the inbound lob; ${pickV(rng, [`blocked by ${blocker!.name}`, `${blocker!.name} swats it away`, `${blocker!.name} gets up and blocks it`, `${blocker!.name} reads it and rejects it`, `${blocker!.name} meets him at the rim`, `${blocker!.name} gets a hand on it`])}.`;
			}
		} else if (fake) {
			text = blocked
				? `${shooter.name} tries a deep shot; ${pickV(rng, [`blocked by ${blocker!.name}`, `${blocker!.name} gets a hand on it`, `${blocker!.name} contests and blocks it`, `${blocker!.name} gets a piece of it`, `${blocker!.name} swats it`, `${blocker!.name} rejects it`])}.`
				: this.deepTwo(rng, play, false);
		} else {
			if (meta.putback && !blocked) {
				ctx.lastReb = { pid: shooter.pid, own: true };
			}
			const trans =
				!!ctx.trans && !(ctx.lastReb && ctx.lastReb.pid === shooter.pid);
			move =
				blocked || this.lateInShotClock(att)
					? null
					: this.moveFor(rng, play, ctx, att, false);
			core = move ? move.text : missText(rng, play, ctx);
			// a forced shot late in the shot clock
			lateClock =
				!blocked &&
				!lastAction &&
				this.lateInShotClock(att) &&
				!/shot clock|wide-open/.test(core) &&
				rng.random() < 0.4;
			// content6: a block by the shooter's own defender is never worded as help-side, a block by someone else more often is
			ctx.help =
				blocked && att?.pidDef !== undefined
					? att.pidDef !== blocker?.pid
					: undefined;
			text =
				core +
				(lateClock ? lateClockMiss(rng) : "") +
				(blocked ? `; ${blockText(rng, blocker, three, trans, ctx)}` : "") +
				".";
			ptype = ctx.ptype;
		}
		if (blocked && blocker) {
			this.lastShot = { p: shooter, three, blk: blocker, t: shotT };
		} else {
			this.lastShot = {
				p: shooter,
				three,
				t: shotT,
				air: /airball|misses everything/.test(text),
			};
		}
		this.afterPlay("miss", shotT, ctx);
		if (shooter) {
			// a miss (or a blocked shot) ends his hot streak
			this.hot.set(shooter.pid, 0);
		}
		const notes: string[] = [];
		// the heat check that missed
		const heatCheck = !!shooter && three && hotBefore >= 3;
		if (heatCheck && shooter && rng.random() < 0.4) {
			notes.push(heatCheckNote(rng, shooter.name, hotBefore, false));
		}
		// a block by a big or a chase-down earns a call or a reaction now and then
		if (
			blocked &&
			(ctx.wow || ctx.ptype === "chasedown") &&
			notes.length === 0
		) {
			const r = rng.random();
			if (r < 0.3) {
				notes.push(
					bigCall(rng, ctx.ptype === "chasedown" ? "chasedown" : "block"),
				);
			} else if (r < 0.55) {
				notes.push(crowdLine(rng, "wow", this.the(ev.t)));
			}
		}
		this.ato = [false, false];
		const res: FlavorResult = { text: "", ptype: ptype ?? ctx.ptype };
		if (shooter) {
			res.shot = classifyShot(this.variety.stripNames(core ?? text), {
				three,
				zone: play.zone,
				putback: meta.putback,
				inboundTip: meta.tip,
				fake,
				ptype: res.ptype,
			});
		}
		res.tags = [
			blocked && "blocked",
			ctx.trans && "transition",
			(secondChance || meta.putback) && "second-chance",
			lateClock && "shot-clock",
			heatCheck && "heat-check",
		].filter((x): x is string => typeof x === "string");
		res.text = this.tally(text, ev, { p: shooter, blk: blocker });
		let action: ActionKind | undefined = move?.action;
		if (shooter && !blocked && !/heave|horn/.test(text)) {
			const halfCourt =
				!move &&
				core !== undefined &&
				!ctx.trans &&
				!meta.putback &&
				!meta.tip &&
				!fake &&
				!ctx.ptype &&
				!(ctx.lastReb && ctx.lastReb.pid === shooter.pid);
			// A late-game isolation: the clear-out goes first, before any lead-in
			const iso =
				halfCourt && meta.zone !== "post"
					? this.isoKind(
							rng,
							shooter,
							three,
							meta.zone,
							this.lateIso(ev.clock, score[shotT] - score[shotT === 0 ? 1 : 0]),
						)
					: undefined;
			const isoSet = iso
				? this.setFor(rng, res.text, {
						p: shooter,
						ast: undefined,
						t: shotT,
						three,
						zone: meta.zone,
						made: false,
						line: core!,
						iso: true,
						isoChance: iso.isoChance,
					})
				: undefined;
			if (isoSet) {
				res.text = isoSet.text;
				action = isoSet.action;
				ctx.isoSet = true;
			}
			const plain = res.text;
			res.text = this.leadIn(rng, res.text, shotT, ev, att, ctx);
			if (halfCourt && !isoSet && res.text === plain) {
				const ib = this.inboundSetFor(rng, shotT, shooter, oob, att, true);
				const sp = ib
					? undefined
					: this.setFor(rng, res.text, {
							p: shooter,
							ast: undefined,
							t: shotT,
							three,
							zone: meta.zone,
							made: false,
							line: core!,
							...ctx.cs,
						});
				if (ib) {
					res.text = `${ib} ${cap(res.text)}`;
					action = "inbound-set";
				} else if (sp) {
					res.text = sp.text;
					action = sp.action;
				}
			}
		}
		if (ctx.ptype === "chasedown") {
			action = "chase-down";
		}
		if (action) {
			res.action = action;
		}
		void score;
		// content4: a defender sprints back to contest a layup on the break
		if (
			shooter &&
			!blocked &&
			ctx.trans &&
			meta.zone === "rim" &&
			!meta.putback &&
			notes.length === 0 &&
			!/dunk|slam|jam|contest|back in time|recover/.test(text) &&
			rng.random() < 0.2
		) {
			const ds = this.floor(shotT === 0 ? 1 : 0);
			if (ds.length > 0) {
				const d = weighted(rng, ds, (q) => 0.4 + q.R.spd / 100) ?? ds[0]!;
				notes.push(C4.sprintBack(rng, d.name));
			}
		}
		if (shooter && notes.length === 0 && rng.random() < 0.6) {
			const cold = this.shooting.missed(
				rng,
				shooter,
				this.host.stat(shooter.pid),
				this.half(),
			);
			if (cold) {
				notes.push(cold);
			}
		}
		this.finishNotes(res, notes);
		if (blocker) {
			this.milestoneNotes(rng, res, [blocker]);
			// the rim protector, named as one now and then
			const nb = this.host.stat(blocker.pid)?.blk ?? 0;
			const roles = roleNames(blocker, this.female);
			if (
				!res.note &&
				nb >= 2 &&
				nb < 5 &&
				roles.includes("the rim protector") &&
				rng.random() < 0.3
			) {
				res.note = roleBlockNote(rng, "the rim protector", nb);
			} else if (!res.note && ctx.ptype === "chasedown" && rng.random() < 0.3) {
				res.note = benchLine(rng, "block", this.the(ev.t), blocker.name);
			}
		}
		return this.cleanResult(res, ctx);
	}

	// ---- turnovers, steals ----
	// charge: a real offensive foul from the sim (an offFoul event: the turnover and the personal foul on the ball handler, drawn by
	// pidDefense). A plain turnover is never worded as an offensive foul, since it has no foul in the box score
	private onTov(
		rng: Rng,
		ev: any,
		score: [number, number],
		charge = false,
	): FlavorResult {
		const t: 0 | 1 = ev.t;
		const o: 0 | 1 = t === 0 ? 1 : 0;
		const p = this.pl(ev.pid);
		const ctx = this.baseCtx(rng, t, ev.poss, p, ev);
		const play: any = { k: "tov", p, ti: t };
		if (charge) {
			this.checkFoulTrouble(p, this.host.stat(p.pid)?.pf ?? 0);
		}
		// a turnover after a very long possession is a shot-clock violation, if the shot clock was on (not at the end of a period, when the game
		// clock was under 24 seconds as the possession started). The realistic possession model says which turnovers were violations (shotClock
		// true/false); otherwise it is a guess from the possession length
		if (charge) {
			// (not a violation)
		} else if (typeof ev.shotClock === "boolean") {
			play.shotClock = ev.shotClock;
		} else if (
			!ev.outOfBounds &&
			ev.poss !== undefined &&
			ev.poss >= this.shotClock - 7 &&
			(typeof ev.clock !== "number" || ev.clock + ev.poss >= this.shotClock)
		) {
			play.shotClock = true;
		}
		if (charge) {
			ctx.drawer = ev.pidDefense !== undefined ? this.pl(ev.pidDefense) : null;
		} else {
			const ds = this.floor(o);
			ctx.drawer =
				ds.length > 0 ? weighted(rng, ds, (q) => 0.5 + q.R.diq / 100) : null;
		}
		ctx.offFoul = charge;
		ctx.chargeOnly = charge;
		ctx.offFoulW = 1;
		ctx.oob = !charge && !!ev.outOfBounds;
		ctx.trans = false;
		const s = tovText(rng, play, ctx);
		let text = `${s.charAt(0).toUpperCase()}${s.slice(1)}.`;
		const rc = ctx.chargeTaken ? rng.random() : 1;
		if (rc < 0.12) {
			text += ` ${ctx.chargeTaken.name} takes a moment to get up after the contact.`;
		} else if (rc < 0.24) {
			// content4: the collision, then the call
			text = C4.collision(rng) + text;
		}
		this.afterPlay(ev.outOfBounds || charge ? "dead" : "tov", t, ctx);
		this.lastShot = undefined;
		void score;
		const res: FlavorResult = {
			text: this.tally(text, ev, { p }),
			ptype: play.shotClock
				? "shotclock"
				: ctx.offFoulUsed
					? ctx.chargeTaken
						? "charge"
						: "offensive-foul"
					: undefined,
			action: tovAction(this.variety.stripNames(s), {
				shotClock: !!play.shotClock,
				charge: !!ctx.chargeTaken,
				offFoul: !!ctx.offFoulUsed,
			}),
		};
		if (ctx.chargeTaken) {
			res.pidHero = ctx.chargeTaken.pid;
		}
		// content4: stops in a row, a careless stretch, a dead ball at least
		const c4 =
			this.stopNote(rng, o) ??
			this.tovNote(rng, p, ev.clock) ??
			(!charge && !play.shotClock && ev.outOfBounds && rng.random() < 0.04
				? C4.deadBall(rng, this.the(t))
				: undefined);
		// content5: a defender drawing his second (or later) charge of the game
		// (counted from every offensive foul he drew, said when this one is worded as his charge)
		const drawnN =
			charge && ev.pidDefense !== undefined
				? (this.chargesDrawn.get(ev.pidDefense) ?? 0) + 1
				: 0;
		if (drawnN > 0) {
			this.chargesDrawn.set(ev.pidDefense, drawnN);
		}
		if (drawnN >= 2 && ctx.chargeTaken?.pid === ev.pidDefense) {
			res.note = C5.chargeCount(rng, ctx.chargeTaken.name, drawnN);
		} else if (ctx.chargeTaken && !/get up/.test(text) && rng.random() < 0.3) {
			res.note = benchLine(
				rng,
				rng.random() < 0.4 ? "charge" : "hustle",
				this.the(o),
				ctx.chargeTaken.name,
			);
		} else if (c4) {
			res.note = c4;
		} else if (
			ctx.offFoulUsed &&
			!this.challengeSaid &&
			this.finalPeriod() &&
			(ev.clock ?? 999) <= 150 &&
			rng.random() < 0.25
		) {
			this.challengeSaid = true;
			res.note = challengeNote(rng, this.the(t));
		}
		this.ato = [false, false];
		return this.cleanResult(res, ctx);
	}

	private onSteal(rng: Rng, ev: any, score: [number, number]): FlavorResult {
		const t: 0 | 1 = ev.t; // the stealer's team
		const o: 0 | 1 = t === 0 ? 1 : 0;
		const stealer = this.pl(ev.pid);
		const victim = this.pl(ev.pidTov);
		const ctx = this.baseCtx(rng, o, ev.poss, victim, ev);
		const play: any = { k: "tov", p: victim, stl: stealer, ti: o };
		ctx.oob = !!ev.outOfBounds;
		const s = tovText(rng, play, ctx);
		const text = `${s.charAt(0).toUpperCase()}${s.slice(1)}.`;
		this.afterPlay(ev.outOfBounds ? "dead" : "steal", o, ctx);
		if (!ev.outOfBounds) {
			this.stealer = stealer.pid;
		}
		this.startClock = Number.isFinite(ev.clock) ? ev.clock : undefined;
		this.lastShot = undefined;
		void score;
		const res: FlavorResult = {
			text: this.tally(text, ev, { p: victim, stl: stealer }),
			ptype: "steal",
			action: stealAction(this.variety.stripNames(s)),
		};
		const notes: string[] = [];
		if (res.action === "loose-ball" && rng.random() < 0.35) {
			notes.push(benchLine(rng, "hustle", this.the(t), stealer.name));
		}
		// content4: stops in a row, a careless stretch
		const c4 = this.stopNote(rng, t) ?? this.tovNote(rng, victim, ev.clock);
		if (c4 && notes.length === 0) {
			notes.push(c4);
		}
		this.ato = [false, false];
		this.finishNotes(res, notes);
		this.milestoneNotes(rng, res, [stealer]);
		return this.cleanResult(res, ctx);
	}

	// ---- rebounds ----
	private onRebound(rng: Rng, ev: any, future?: readonly any[]): FlavorResult {
		const p = this.pl(ev.pid);
		const off = ev.type === "orb";
		const ls = this.lastShot;
		const ownBlock = off && !!ls?.blk && ls.p?.pid === p.pid;
		let text: string;
		if (ls?.ft && !ls.blk && rng.random() < 0.35) {
			text = off
				? pickV(rng, [
						`${p.name} gets the offensive rebound off the missed free throw`,
						`${p.name} fights for the rebound after the miss at the line and keeps it alive`,
						`${p.name} slips in from the lane line and takes the missed free throw`,
						`${p.name} beats the box-out on the free throw and gets it back`,
						`${p.name} crashes in off the lane and rebounds the missed free throw`,
						`${p.name} tips the missed free throw to himself`,
					])
				: pickV(rng, [
						`${p.name} grabs the rebound off the missed free throw`,
						`${p.name} collects the miss at the line`,
						`${p.name} takes the missed free throw off the rim`,
						`${p.name} has the rebound after the miss at the line`,
						`${p.name} clears the missed free throw`,
						`${p.name} boxes out on the lane and takes the missed free throw`,
						`${p.name} rebounds the miss at the line`,
						`${p.name} pulls down the missed free throw`,
					]);
		} else if (
			!off &&
			ls?.three &&
			!ls.blk &&
			!ls.ft &&
			this.breakNext(ev.t, future) &&
			rng.random() < 0.2
		) {
			// content4: a long rebound off a missed three that starts a break (the next shot comes within six seconds)
			text = C4.longRebound(rng, p.name);
		} else {
			text = rebText(rng, p, off, !!ls?.three, ownBlock, ls?.blk, {
				own: off && !ls?.blk && !ls?.ft && ls?.p?.pid === p.pid,
				air: !!ls?.air,
			});
		}
		// content3: a block his own team rebounds can start a break; the clock when the ball was won
		this.blockStart =
			!off && ls?.blk && ls.blk.t === ev.t ? ls.blk.pid : undefined;
		this.startClock = Number.isFinite(ev.clock) ? ev.clock : undefined;
		text = `${cap(text)}.`;
		const t: 0 | 1 = ev.t;
		// content4: the trip's offensive rebounds, each player's
		let c4: string | undefined;
		if (off) {
			const trip =
				this.tripOrbs && this.tripOrbs.t === t
					? this.tripOrbs
					: { t, n: 0, by: new Map<number, number>() };
			trip.n += 1;
			trip.by.set(p.pid, (trip.by.get(p.pid) ?? 0) + 1);
			this.tripOrbs = trip;
			const k = (this.orbs.get(p.pid) ?? 0) + 1;
			this.orbs.set(p.pid, k);
			if ((k === 5 || k === 7 || k === 9) && rng.random() < 0.5) {
				c4 = C4.orbCount(rng, p.name, k);
			}
		} else {
			this.tripOrbs = undefined;
			c4 = this.stopNote(rng, t);
		}
		if (off) {
			this.lastReb = { pid: p.pid, own: ls?.p?.pid === p.pid, t };
			this.startKind = "orb";
			this.defReb = undefined;
		} else {
			this.defReb = p.pid;
			this.lastReb = undefined;
			this.startKind = "drb";
		}
		this.stealer = undefined;
		this.lastShot = undefined;
		this.trip = null;
		const res: FlavorResult = { text: this.tally(text, ev, { p }) };
		if (
			/box(?:es)? out|boxing out|seals|carves out|walls off|puts a body on/.test(
				text,
			)
		) {
			res.action = "box-out";
		} else if (
			/battle|scrum|wrestles|outfights|fights|tie-up|out-muscles/.test(text)
		) {
			res.action = "rebound-battle";
		}
		this.milestoneNotes(rng, res, [p]);
		if (c4 && !res.note) {
			res.note = c4;
		}
		// the battle on the glass, once a half
		const half = this.half();
		if (
			!res.note &&
			this.period >= 2 &&
			!this.glassSaid.has(half) &&
			rng.random() < 0.05
		) {
			const reb: [number, number] = [0, 0];
			for (const q of this.players.values()) {
				reb[q.t] += this.host.stat(q.pid)?.trb ?? 0;
			}
			const lead: 0 | 1 = reb[0] >= reb[1] ? 0 : 1;
			if (reb[lead] - reb[lead === 0 ? 1 : 0] >= 8) {
				this.glassSaid.add(half);
				res.note = glassNote(
					rng,
					this.the(lead),
					reb[lead],
					reb[lead === 0 ? 1 : 0],
				);
			}
		}
		this.ato = [false, false];
		return this.cleanResult(res, {});
	}

	// ---- fouls and free throws ----
	private checkFoulTrouble(f: FPlayer, pf: number) {
		const firstHalf = this.period <= Math.floor(this.numPeriods / 2);
		if (pf >= 5 || (pf >= 3 && firstHalf)) {
			this.foulTrouble.add(f.pid);
		}
	}

	private isIntentional(
		fouledT: 0 | 1,
		score: [number, number],
		clock: number,
	) {
		const margin = score[fouledT] - score[fouledT === 0 ? 1 : 0];
		return (
			this.finalPeriod() &&
			Number.isFinite(clock) &&
			clock <= 27 &&
			margin >= 1 &&
			margin <= 6
		);
	}

	// What follows a foul in the sim's events: whether the fouler fouls out on it, and whether a bonus trip is the front end of a one-and-one
	// that is missed (one free throw, then the ball is live: college rules)
	private afterFoul(ev: any, future: readonly any[] | undefined) {
		let foulsOut = false;
		let fts = 0;
		let firstMissed = false;
		for (const f of future ?? []) {
			if (isStatEvent(f) || f.type === "sub" || f.type === "timeouts") {
				continue;
			}
			if (f.type === "foulOut" && f.pid === ev.pid && fts === 0) {
				foulsOut = true;
				continue;
			}
			if (
				(f.type === "ft" || f.type === "missFt") &&
				!f.tech &&
				f.pid === ev.pidShooting
			) {
				fts += 1;
				if (fts === 1) {
					firstMissed = f.type === "missFt";
					continue;
				}
			}
			break;
		}
		return {
			foulsOut,
			frontEndMissed: ev.type === "pfBonus" && fts === 1 && firstMissed,
		};
	}

	private onFoul(
		rng: Rng,
		ev: any,
		score: [number, number],
		future: readonly any[] | undefined,
	): FlavorResult {
		const f = this.pl(ev.pid);
		const next = this.afterFoul(ev, future);
		const defT: 0 | 1 = ev.t;
		const offT: 0 | 1 = defT === 0 ? 1 : 0;
		this.teamFouls[defT] += 1;
		const pf = this.host.stat(f.pid)?.pf ?? 0;
		this.checkFoulTrouble(f, pf);
		const tag = `P${pf}, team foul ${this.teamFouls[defT]}`;
		let text: string;
		// content3: a foul within a few seconds of a steal or a defensive rebound is a foul on a break that has just started
		const sinceStart =
			this.startClock !== undefined && Number.isFinite(ev.clock)
				? this.startClock - ev.clock
				: undefined;
		const onBreak =
			(this.startKind === "steal" || this.startKind === "drb") &&
			sinceStart !== undefined &&
			sinceStart >= 0 &&
			sinceStart <= 5;
		this.startKind = "dead";
		this.lastReb = undefined;
		this.defReb = undefined;
		this.stealer = undefined;
		this.lastShot = undefined;
		this.pending = undefined;
		if (ev.type === "pfNonShooting") {
			const intentional = this.isIntentional(offT, score, ev.clock);
			// content3: no free throws on this one, so the team had a foul to give: said as one late in a period
			const stopsBreak = !intentional && onBreak && rng.random() < 0.6;
			const toGive =
				!intentional &&
				!stopsBreak &&
				Number.isFinite(ev.clock) &&
				ev.clock >= 1 &&
				ev.clock <= 24 &&
				rng.random() < 0.6
					? ev.clock
					: undefined;
			text = nonShootingFoul(rng, f, tag, this.the(offT), {
				intentional,
				bonus: false,
				stopsBreak,
				toGive,
			});
			this.trip = null;
		} else if (ev.type === "pfBonus") {
			const shooter = this.pl(ev.pidShooting);
			const intentional = this.isIntentional(offT, score, ev.clock);
			text = nonShootingFoul(rng, f, tag, this.the(offT), {
				intentional,
				shooter,
				bonus: true,
				teamPenalty: this.the(defT),
				oneAndOne: next.frontEndMissed,
			});
			this.trip = {
				shooter,
				n: next.frontEndMissed ? 1 : 2,
				oneAndOne: next.frontEndMissed,
				i: 0,
				m: 0,
				three: false,
				andOne: false,
				intentional,
				bonus: true,
				fouler: f,
			};
		} else {
			const shooter = this.pl(ev.pidShooting);
			const three = ev.type === "pfTP";
			text = shootingFoul(rng, shooter, f, tag, three, three ? 3 : 2, {
				trans: !three && onBreak && rng.random() < 0.7,
			});
			this.trip = {
				shooter,
				n: three ? 3 : 2,
				i: 0,
				m: 0,
				three,
				andOne: false,
				intentional: false,
				bonus: false,
				fouler: f,
			};
		}
		this.ato = [false, false];
		const res: FlavorResult = { text };
		const notes: string[] = [];
		// (not on the foul he fouls out on: the next line says so)
		if (
			!next.foulsOut &&
			(pf >= 5 ||
				(pf >= 3 &&
					this.period <= Math.floor(this.numPeriods / 2) &&
					!this.fouledOut.has(f.pid)))
		) {
			if (pf >= 3 && !this.fouledOut.has(f.pid) && rng.random() < 0.55) {
				notes.push(
					pickV(rng, [
						`That's foul number ${pf} on ${f.name}.`,
						`${f.name} is in foul trouble with ${pf}.`,
						`${f.name} now has ${pf} fouls.`,
						`Foul trouble for ${f.name}: that's ${pf}.`,
						`${pf} fouls on ${f.name} now.`,
						`${f.name} picks up number ${pf}.`,
					]),
				);
			}
		}
		// content4: two late free throws with the game on them (said on the foul, before the trip)
		if (
			notes.length === 0 &&
			ev.type !== "pfNonShooting" &&
			this.trip &&
			this.trip.n >= 2 &&
			!this.trip.intentional &&
			this.finalPeriod() &&
			Number.isFinite(ev.clock) &&
			ev.clock <= 30 &&
			this.ftPressureSaid < 3 &&
			rng.random() < 0.6
		) {
			const pressure = C4.pressureFt(
				rng,
				score[offT] - score[defT],
				this.noArticle || this.context.exhibition || this.neutral
					? undefined
					: offT === 0,
			);
			if (pressure) {
				this.ftPressureSaid += 1;
				notes.push(pressure);
			}
		}
		// content4: a hack-a on a poor free-throw shooter, a three-shot foul, a charge that wasn't
		if (notes.length === 0) {
			const sh =
				ev.pidShooting === undefined ? undefined : this.pl(ev.pidShooting);
			if (
				ev.type === "pfBonus" &&
				sh &&
				this.trip?.intentional &&
				sh.R.ft < 50 &&
				rng.random() < 0.6
			) {
				const st = this.host.stat(sh.pid);
				notes.push(C4.hackA(rng, sh.name, st?.ft, st?.fta));
			} else if (ev.type === "pfTP" && sh && rng.random() < 0.2) {
				notes.push(C4.threeShotFoul(rng, f.name, sh.name));
			} else if (
				ev.type === "pfFG" &&
				sh &&
				sh.R.ins < 60 &&
				/drive|basket|rim|layup|lane/.test(text) &&
				rng.random() < 0.03
			) {
				notes.push(C4.flopAside(rng, f.name));
			}
		}
		if (
			(ev.type === "pfFG" || ev.type === "pfTP") &&
			notes.length === 0 &&
			!this.challengeSaid &&
			this.finalPeriod() &&
			(ev.clock ?? 999) <= 150 &&
			rng.random() < 0.15
		) {
			this.challengeSaid = true;
			notes.push(challengeNote(rng, this.the(defT)));
		}
		this.finishNotes(res, notes);
		return this.cleanResult(res, {});
	}

	private onFt(
		rng: Rng,
		ev: any,
		dPts: [number, number],
		score: [number, number],
		future: readonly any[] | undefined,
	): FlavorResult {
		const made = ev.type === "ft";
		const p = this.pl(ev.pid);
		const t: 0 | 1 = ev.t;
		const o: 0 | 1 = t === 0 ? 1 : 0;
		const margin = score[t] - (dPts[t] || 0) - score[o];
		const late =
			this.finalPeriod() && (ev.clock ?? 999) <= 120 && Math.abs(margin) <= 5;
		const trip =
			this.trip && this.trip.shooter.pid === p.pid ? this.trip : null;
		const firstOfTrip = !!trip && trip.i === 0 && trip.n >= 2;
		const text = freeThrow(rng, trip, p, made, {
			late,
			makesBefore: trip?.m ?? 0,
		});
		let lastOfTrip = true;
		if (trip) {
			trip.i += 1;
			if (made) {
				trip.m += 1;
			}
			lastOfTrip = trip.i >= trip.n;
			if (lastOfTrip) {
				this.trip = null;
			}
		}
		const keepBall = !!trip?.keepBall;
		if (lastOfTrip && !keepBall) {
			this.tripOrbs = undefined;
		}
		if (made && lastOfTrip && !keepBall) {
			this.startKind = "make";
		} else if (lastOfTrip) {
			this.startKind = "dead";
		}
		this.lastShot =
			lastOfTrip && !made && !keepBall
				? { p, three: false, ft: true, t }
				: undefined;
		const res: FlavorResult = { text: "" };
		const notes = made
			? this.scoreNotes(rng, {
					t,
					p,
					pts: 1,
					margin,
					clock: ev.clock,
					wow: false,
					future,
					three: false,
					andOne: false,
					ast: undefined,
					fg: false,
				})
			: [];
		res.text = this.tally(text, ev, { p });
		// content4: free throws in a row
		const runBefore = this.ftRun.get(p.pid) ?? 0;
		this.ftRun.set(p.pid, made ? runBefore + 1 : 0);
		if (
			made &&
			runBefore + 1 >= 10 &&
			(runBefore + 1) % 5 === 0 &&
			notes.length < 2 &&
			rng.random() < 0.6
		) {
			notes.push(C4.ftStreak(rng, p.name, runBefore + 1));
		} else if (
			!made &&
			runBefore >= 8 &&
			notes.length < 2 &&
			rng.random() < 0.5
		) {
			notes.push(C4.ftStreakEnded(rng, p.name, runBefore));
		} else if (
			firstOfTrip &&
			notes.length === 0 &&
			!this.routineSaid.has(p.pid) &&
			rng.random() < (late ? 0.2 : 0.04)
		) {
			this.routineSaid.add(p.pid);
			notes.push(ftRoutine(rng, p));
		} else if (made && lastOfTrip && notes.length < 2) {
			const ftLine = this.shooting.freeThrows(rng, p, this.host.stat(p.pid));
			if (ftLine) {
				notes.push(ftLine);
			}
		}
		this.finishNotes(res, notes);
		this.ato = [false, false];
		return this.cleanResult(res, {});
	}

	// ---- technical and flagrant fouls, ejections ----
	// The situation, for their context lines: team t is the one called for it, p the player (none for the bench)
	private disciplineCtx(
		t: 0 | 1,
		p: FPlayer | undefined,
		score: [number, number] | undefined,
		clock: number | undefined,
	): DisciplineCtx {
		const margin = score ? Math.abs(score[0] - score[1]) : undefined;
		const temper = p ? this.tempers.get(p.pid) : undefined;
		return {
			late:
				margin !== undefined &&
				this.finalPeriod() &&
				clock !== undefined &&
				Number.isFinite(clock) &&
				clock <= 120 &&
				margin <= 6,
			blowout: margin !== undefined && margin >= 20,
			playoffs: !!this.context.playoffs,
			rivalry: Number(this.context.rivalry ?? 0) > 0,
			// (the home team is the first one, except in an exhibition between named teams)
			home: this.noArticle || this.context.exhibition ? undefined : t === 0,
			hothead: temper !== undefined && temper < 35,
		};
	}

	private onTechFoul(
		rng: Rng,
		ev: any,
		future: readonly any[] | undefined,
		score?: [number, number],
	): FlavorResult {
		const t: 0 | 1 = ev.t;
		const p = ev.pid === undefined ? undefined : this.pl(ev.pid);
		let shooter: FPlayer | undefined;
		for (const f of future ?? []) {
			if ((f.type === "ft" || f.type === "missFt") && f.tech) {
				shooter = this.pl(f.pid);
				break;
			}
			if (!isStatEvent(f) && f.type !== "ejection" && f.type !== "sub") {
				break;
			}
		}
		let seasonNum: number | undefined;
		if (p) {
			const inGame = (this.gameTechs.get(p.pid) ?? 0) + 1;
			this.gameTechs.set(p.pid, inGame);
			const before = this.seasonTechs.get(p.pid);
			seasonNum = before === undefined ? undefined : before + inGame;
		}
		const text = technicalFoul(rng, p, this.the(t), ev.num ?? 1, {
			...this.disciplineCtx(t, p, score, ev.clock),
			seasonNum,
			afterDunk: this.lastDunk,
			afterFoul:
				this.lastType !== undefined &&
				(this.lastType.startsWith("pf") || this.lastType === "missFt"),
			shooter,
		});
		this.ato = [false, false];
		return { text, ptype: "technical" };
	}

	private onTechFt(
		rng: Rng,
		ev: any,
		dPts: [number, number],
		score: [number, number],
		future: readonly any[] | undefined,
	): FlavorResult {
		const made = ev.type === "ft";
		const p = this.pl(ev.pid);
		const t: 0 | 1 = ev.t;
		const o: 0 | 1 = t === 0 ? 1 : 0;
		const margin = score[t] - (dPts[t] || 0) - score[o];
		const res: FlavorResult = { text: "" };
		const notes = made
			? this.scoreNotes(rng, {
					t,
					p,
					pts: 1,
					margin,
					clock: ev.clock,
					wow: false,
					future,
					three: false,
					andOne: false,
					ast: undefined,
					fg: false,
				})
			: [];
		res.text = this.tally(technicalFreeThrow(rng, p, made), ev, { p });
		this.finishNotes(res, notes);
		return this.cleanResult(res, {});
	}

	private onFlagrant(
		rng: Rng,
		ev: any,
		score?: [number, number],
	): FlavorResult {
		const f = this.pl(ev.pid);
		const shooter = this.pl(ev.pidShooting);
		const defT: 0 | 1 = ev.t;
		const offT: 0 | 1 = defT === 0 ? 1 : 0;
		this.teamFouls[defT] += 1;
		const pf = this.host.stat(f.pid)?.pf ?? 0;
		this.checkFoulTrouble(f, pf);
		const tag = `P${pf}, team foul ${this.teamFouls[defT]}`;
		const level: 1 | 2 = ev.level === 2 ? 2 : 1;
		this.startKind = "dead";
		this.lastReb = undefined;
		this.defReb = undefined;
		this.stealer = undefined;
		this.lastShot = undefined;
		this.pending = undefined;
		this.trip = {
			shooter,
			n: 2,
			i: 0,
			m: 0,
			three: false,
			andOne: false,
			intentional: false,
			bonus: false,
			fouler: f,
			keepBall: true,
		};
		this.ato = [false, false];
		return {
			text: flagrantFoul(
				rng,
				f,
				shooter,
				tag,
				level,
				this.the(offT),
				this.disciplineCtx(defT, f, score, ev.clock),
			),
			danger: level === 2,
			ptype: level === 2 ? "flagrant2" : "flagrant1",
		};
	}

	private onEjection(
		rng: Rng,
		ev: any,
		score?: [number, number],
	): FlavorResult {
		const p = ev.pid === undefined ? undefined : this.pl(ev.pid);
		if (p) {
			this.ejected.add(p.pid);
		}
		return {
			text: ejectionText(
				rng,
				p,
				this.the(ev.t),
				ev.reason,
				this.disciplineCtx(ev.t === 1 ? 1 : 0, p, score, ev.clock),
			),
			danger: true,
			ptype: "ejection",
		};
	}

	// ---- substitutions, timeouts, the rest ----
	private onSub(rng: Rng, ev: any): FlavorResult {
		const on: number[] = ev.pids ?? [];
		const off: number[] = ev.pidsOff ?? [];
		const pairs = on.map((pid, i): [FPlayer, FPlayer | undefined] => [
			this.pl(pid),
			off[i] === undefined ? undefined : this.pl(off[i]),
		]);
		const text = substitution(rng, this.the(ev.t), pairs, {
			foulTrouble: this.foulTrouble,
			injured: this.injured,
			fouledOut: this.fouledOut,
			ejected: this.ejected,
			back: this.benched,
		});
		for (const pid of on) {
			if (!this.benched.has(pid)) {
				this.reserves.add(pid);
			}
		}
		for (const pid of off) {
			this.foulTrouble.delete(pid);
			this.benched.add(pid);
		}
		// content4: when each player checked in (a microwave off the bench), a hockey-line change, the starters back to close it
		const abs = this.abs(ev.clock);
		for (const pid of on) {
			if (abs !== undefined) {
				this.enteredAt.set(pid, {
					abs,
					pts: this.host.stat(pid)?.pts ?? 0,
				});
			}
		}
		const t: 0 | 1 = ev.t === 1 ? 1 : 0;
		let note: string | undefined;
		if (
			on.length >= 5 &&
			!this.said4.has(`hockey:${t}`) &&
			rng.random() < 0.5
		) {
			this.said4.add(`hockey:${t}`);
			note = C4.wholesale(rng, on.length, this.the(t));
		} else if (
			this.starters &&
			this.finalPeriod() &&
			this.period === this.numPeriods &&
			Number.isFinite(ev.clock) &&
			ev.clock <= 300 &&
			!this.said4.has(`close:${t}`) &&
			!/reserve|bench|rest|breather|second unit/i.test(text)
		) {
			const now = new Set(
				this.host
					.onCourt(t)
					.filter((pid) => !off.includes(pid))
					.concat(on),
			);
			const st = this.starters[t];
			if (
				st.length === 5 &&
				now.size === 5 &&
				st.every((pid) => now.has(pid)) &&
				on.every((pid) => st.includes(pid)) &&
				rng.random() < 0.6
			) {
				this.said4.add(`close:${t}`);
				note = C4.closingFive(rng, this.the(t));
			}
		}
		return note ? { text, note } : { text };
	}

	private onTimeout(
		rng: Rng,
		ev: any,
		score: [number, number],
		future?: readonly any[],
	): FlavorResult {
		const t: 0 | 1 = ev.t;
		const o: 0 | 1 = t === 0 ? 1 : 0;
		const opts: Parameters<typeof timeoutText>[3] = {
			advancesBall: !!ev.advancesBall,
		};
		if (this.run.t === o && this.run.S >= 8) {
			opts.runBy = { team: this.the(o), label: `${this.run.S}-${this.run.O}` };
		} else if (this.period >= this.numPeriods - 1 && (ev.clock ?? 999) <= 60) {
			const margin = score[o] - score[t];
			if (margin >= 1 && margin <= 3) {
				opts.down = { margin, clock: clockOf(ev.clock) };
			} else if (margin === 0) {
				opts.lateTie = true;
			}
		}
		this.ato[t] = true;
		this.atoAdvance[t] =
			ev.advancesBall && Number.isFinite(ev.clock) ? ev.clock : undefined;
		this.startKind = "dead";
		this.pending = undefined;
		this.lastShot = undefined;
		this.lastReb = undefined;
		this.stealer = undefined;
		const res: FlavorResult = {
			text: timeoutText(rng, this.the(t), ev.numLeft ?? 0, opts),
		};
		// content4: icing a shooter: the next play is the other team's free throw, late in the game
		if (
			this.finalPeriod() &&
			Number.isFinite(ev.clock) &&
			ev.clock <= 120 &&
			rng.random() < 0.6
		) {
			for (const f of future ?? []) {
				if (isStatEvent(f) || f.type === "sub" || f.type === "timeouts") {
					continue;
				}
				if ((f.type === "ft" || f.type === "missFt") && !f.tech && f.t === o) {
					res.note = C4.iceShooter(rng, this.pl(f.pid).name);
				}
				break;
			}
		}
		// a big lead that has been slipping away
		const had = this.flow.largest[t];
		const now = score[t] - score[o];
		if (!res.note && had >= 12 && now <= 4 && rng.random() < 0.6) {
			res.note =
				now > 0
					? pickV(rng, [
							`${cap(this.the(t))} led by ${had}. It's down to ${now}.`,
							`${cap(aNum(had))} ${had}-point lead has become ${now}, and the coach has seen enough.`,
							`What was ${aNum(had)} ${had}-point lead is down to ${now}. Time to regroup.`,
							`${cap(this.the(t))} were up ${had}; now it's ${now}, and they need a breather.`,
							`The lead was ${had}. It's ${now} now, and the coach wants to stop the bleeding.`,
							`Up ${had} earlier, up just ${now} now: timeout.`,
						])
					: now === 0
						? pickV(rng, [
								`${cap(this.the(t))} led by ${had}; it's tied now.`,
								`${cap(aNum(had))} ${had}-point lead, gone: it's all even.`,
								`${cap(this.the(t))} were up ${had}, and now it's tied.`,
								`From ${had} up to a tie game: the coach needs to stop this.`,
								`All of that ${had}-point lead is gone.`,
								`${cap(this.the(t))} have let ${aNum(had)} ${had}-point lead slip to a tie.`,
							])
						: pickV(rng, [
								`${cap(this.the(t))} led by ${had} and now trail by ${-now}.`,
								`From up ${had} to down ${-now}: the coach needs answers.`,
								`${cap(this.the(t))} were up ${had}; now they're down ${-now}.`,
								`${cap(aNum(had))} ${had}-point lead has turned into ${aNum(-now)} ${-now}-point deficit.`,
								`The lead was ${had}. Now ${this.the(t)} trail by ${-now}.`,
								`${cap(this.the(t))} blew ${aNum(had)} ${had}-point lead and are behind by ${-now}.`,
							]);
		}
		return res;
	}

	private onEndOfPeriod(rng: Rng, ev: any): FlavorResult {
		const t: 0 | 1 = ev.t;
		let sh: FPlayer | undefined;
		if (ev.reason === "noShot") {
			const ps = this.floor(t);
			sh =
				ps.length > 0
					? (weighted(
							rng,
							ps,
							(p) => 0.5 + p.R.fg / 100 + p.R.tp / 100 + p.R.drb / 200,
						) ?? undefined)
					: undefined;
		}
		return { text: endOfPeriod(rng, ev.reason, this.the(t), sh) };
	}

	private onOutOfBounds(rng: Rng, ev: any): FlavorResult {
		const touched: 0 | 1 = ev.t;
		const other: 0 | 1 = touched === 0 ? 1 : 0;
		const prev: "shot" | "block" | "other" = this.lastShot
			? this.lastShot.blk
				? "block"
				: "shot"
			: "other";
		const defT: 0 | 1 = ev.on === "defense" ? touched : other;
		const offT: 0 | 1 = defT === 0 ? 1 : 0;
		const fo = this.floor(offT);
		const fd = this.floor(defT);
		const text = outOfBounds(rng, {
			on: ev.on,
			prev,
			teamOn: this.the(touched),
			other: this.the(other),
			a: fo.length > 0 ? rng.pick(fo) : undefined,
			d:
				fd.length > 0
					? (weighted(rng, fd, (p) => 0.6 + p.R.diq / 100) ?? undefined)
					: undefined,
			blocker: this.lastShot?.blk,
		});
		const keeps = other;
		// content4: the inbound that follows, for a set out of it (a ball out off a shot or a block is a baseline inbound)
		this.oobBall = {
			t: keeps,
			baseline: prev !== "other" || rng.random() < 0.4,
		};
		this.lastShot = undefined;
		this.startKind = "dead";
		this.lastReb = undefined;
		this.defReb = undefined;
		if (this.tripOrbs && this.tripOrbs.t !== keeps) {
			this.tripOrbs = undefined;
		}
		return { text };
	}

	// ---- state kept after a play ----
	private afterPlay(
		kind: StartKind | "miss" | "dead" | "make",
		t: 0 | 1,
		ctx: any,
	) {
		void t;
		void ctx;
		if (kind === "miss") {
			// a rebound comes next: possession state is set there
			this.stealer = undefined;
			this.lastReb = undefined;
			this.defReb = undefined;
			return;
		}
		this.startKind = kind as StartKind;
		this.lastReb = undefined;
		this.defReb = undefined;
		this.tripOrbs = undefined;
		if (kind !== "steal") {
			this.stealer = undefined;
		}
	}

	// ---- content4 ----
	// The shot clock around a half-court shot, for its set: early offense (a drag screen: 3 to 8 seconds into a possession won on a stop or
	// after a make) and a stalled possession that was reset (15 seconds or more, not on a second chance; the seconds then left on the
	// shot clock, about four more than at the shot). Nothing on a break, a shot late in the clock, or with the shot clock off
	private clockSets(
		att: Attempt | undefined,
		ctx: any,
	): { early?: boolean; reset?: number } {
		const poss = att?.poss;
		if (
			!att ||
			poss === undefined ||
			!Number.isFinite(poss) ||
			ctx.trans ||
			this.lateInShotClock(att) ||
			!Number.isFinite(att.clock) ||
			att.clock + poss < this.shotClock
		) {
			return {};
		}
		const out: { early?: boolean; reset?: number } = {};
		if (
			poss >= 3 &&
			poss <= 8 &&
			(this.startKind === "drb" ||
				this.startKind === "steal" ||
				this.startKind === "make")
		) {
			out.early = true;
		}
		if (poss >= 15 && this.startKind !== "orb") {
			out.reset = Math.max(3, Math.round(this.shotClock - poss + 4));
		}
		return out;
	}

	// A set run out of a dead ball that went out of bounds: the first shot of the possession, within a few seconds of the inbound
	private inboundSetFor(
		rng: Rng,
		t: 0 | 1,
		p: FPlayer,
		oob: { t: 0 | 1; baseline: boolean } | undefined,
		att: Attempt | undefined,
		pass: boolean,
	) {
		if (
			!oob ||
			oob.t !== t ||
			att?.poss === undefined ||
			att.poss > 6 ||
			rng.random() >= 0.4
		) {
			return undefined;
		}
		return C4.inboundSet(rng, this.the(t), p.name, oob.baseline, pass);
	}

	// Does team t's next shot come within six seconds of the possession starting (a break)?
	private breakNext(t: 0 | 1, future: readonly any[] | undefined) {
		for (const f of future ?? []) {
			if (isStatEvent(f) || f.type === "sub" || f.type === "timeouts") {
				continue;
			}
			return (
				typeof f.type === "string" &&
				f.type.startsWith("fga") &&
				f.t === t &&
				typeof f.poss === "number" &&
				f.poss <= 6
			);
		}
		return false;
	}

	// One note after a made basket, the first that applies (each now and then)
	private madeNotes4(
		rng: Rng,
		o: {
			t: 0 | 1;
			o: 0 | 1;
			p: FPlayer;
			ast: FPlayer | undefined;
			meta: ShotMeta;
			fake: boolean;
			orbTrip: { t: 0 | 1; n: number; by: Map<number, number> } | undefined;
			missedBefore: number;
			start0: StartKind;
			trans: boolean;
			wowDunk: boolean;
		},
	): string | undefined {
		const { p, meta } = o;
		// the offensive rebounds of this trip: a third chance or more
		if (o.orbTrip && o.orbTrip.n >= 2 && rng.random() < 0.6) {
			return C4.tripChances(
				rng,
				p.name,
				o.orbTrip.n + 1,
				o.orbTrip.by.get(p.pid) ?? 0,
				meta.putback,
			);
		}
		if (o.missedBefore >= 6 && rng.random() < 0.6) {
			return C4.coldEnds(rng, p.name, o.missedBefore);
		}
		// makes from one spot: midrange or the block, the fourth and the sixth
		if (
			!o.fake &&
			!meta.putback &&
			!meta.tip &&
			(meta.zone === "mid" || meta.zone === "post") &&
			!meta.three
		) {
			const key = `${p.pid}:${meta.zone}`;
			const n = (this.zoneMakes.get(key) ?? 0) + 1;
			this.zoneMakes.set(key, n);
			if ((n === 4 || n === 6) && rng.random() < 0.35) {
				return C4.spotMakes(rng, p.name, n, meta.zone);
			}
		}
		if (
			meta.three &&
			!o.fake &&
			!o.ast &&
			p.R.tp >= 65 &&
			p.R.drb >= 55 &&
			!this.said4.has(`shimmy:${p.pid}`) &&
			rng.random() < 0.06
		) {
			this.said4.add(`shimmy:${p.pid}`);
			return C4.shimmy(rng, p.name);
		}
		if (o.start0 === "steal" && o.trans && rng.random() < 0.2) {
			return C4.liveBall(rng, this.the(o.t));
		}
		if (o.trans && rng.random() < 0.06) {
			return C4.nobodyBack(rng, this.the(o.o));
		}
		if (
			o.ast &&
			archetypeOf(o.ast) === "glue" &&
			!this.said4.has(`glue:${o.ast.pid}`) &&
			rng.random() < 0.015
		) {
			this.said4.add(`glue:${o.ast.pid}`);
			return C4.glueGuy(rng, o.ast.name);
		}
		if (o.wowDunk && rng.random() < 0.15) {
			return benchLine(rng, "dunk", this.the(o.t), p.name);
		}
		return undefined;
	}

	// Stops in a row by team d (a defensive rebound, a turnover): the third and the fifth are said now and then
	private stopNote(rng: Rng, d: 0 | 1) {
		this.stops[d] += 1;
		const n = this.stops[d];
		const w = n === 3 ? 0.04 : n === 5 ? 0.3 : n === 7 ? 0.5 : 0;
		const key = `stops:${d}:${this.period}`;
		if (w > 0 && !this.said4.has(key) && rng.random() < w) {
			this.said4.add(key);
			return C4.stopsLine(rng, n, this.the(d), this.the(d === 0 ? 1 : 0));
		}
		return undefined;
	}

	// A player's turnovers: three within six minutes of game time, once a half
	private tovNote(rng: Rng, p: FPlayer, clock: number | undefined) {
		const abs = this.abs(clock);
		if (abs === undefined) {
			return undefined;
		}
		const ts = (this.tovTimes.get(p.pid) ?? []).filter((x) => abs - x <= 360);
		ts.push(abs);
		this.tovTimes.set(p.pid, ts);
		const key = `tov:${p.pid}:${this.half()}`;
		if (ts.length >= 3 && !this.said4.has(key) && rng.random() < 0.6) {
			this.said4.add(key);
			return C4.tovStreak(
				rng,
				p.name,
				ts.length,
				Math.max(1, Math.ceil((abs - ts[0]!) / 60)),
			);
		}
		return undefined;
	}

	// ---- lead-ins: out of a timeout, two-for-one, holding for the last shot ----
	private leadIn(
		rng: Rng,
		text: string,
		t: 0 | 1,
		ev: any,
		att: Attempt | undefined,
		ctx: any,
	) {
		const lead = (w: string) => {
			const names = [...this.players.values()].some((p) =>
				text.startsWith(p.name),
			);
			return (
				w +
				(names || /^[A-Z][a-z]+ [A-Z]/.test(text)
					? text
					: text.charAt(0).toLowerCase() + text.slice(1))
			);
		};
		const clock = att?.clock ?? ev.clock;
		const poss = att?.poss;
		if (this.ato[t]) {
			this.ato[t] = false;
			// content4: a designed play out of the timeout, or the ball advanced to the frontcourt late
			// (not before a heave or a buzzer shot: a designed play doesn't end in a shot from beyond half court)
			const adv = this.atoAdvance[t];
			this.atoAdvance[t] = undefined;
			const plainShot =
				!ctx.ptype &&
				!/half court|three-quarters|full court|heave|launches|horn|buzzer|time expiring/.test(
					text,
				);
			if (plainShot && adv !== undefined && adv <= 24 && rng.random() < 0.5) {
				return lead(C4.advanceLead(rng));
			}
			return lead(plainShot ? C4.atoLead(rng) : "Out of the timeout: ");
		}
		if (
			!this.twoForOne &&
			Number.isFinite(clock) &&
			clock >= 28 &&
			clock <= 40 &&
			!ctx.trans &&
			rng.random() < 0.3
		) {
			this.twoForOne = true;
			return lead(C4.twoForOneLead(rng));
		}
		if (
			!this.lastShotSaid &&
			Number.isFinite(clock) &&
			clock > 2 &&
			clock <= 14 &&
			(poss ?? 0) >= 10 &&
			!ctx.trans &&
			rng.random() < 0.6
		) {
			const sc = this.host.score();
			const o: 0 | 1 = t === 0 ? 1 : 0;
			if (!(this.finalPeriod() && sc[t] < sc[o]) && !/horn|buzzer/.test(text)) {
				this.lastShotSaid = true;
				return lead(C4.lastShotLead(rng));
			}
		}
		// a second chance off an offensive rebound (not a putback, which says so itself)
		// (never before an isolation: the clear-out is a new set, not the putback of a second chance)
		if (
			ctx.secondChance &&
			!ctx.trans &&
			!ctx.isoSet &&
			!/putback|offensive|second|tip|board|rebound|isolat|sizes up|one-on-one|clears? out|on an island/.test(
				text,
			) &&
			rng.random() < 0.25
		) {
			return lead(secondChanceLead(rng, !!ctx.made));
		}
		return text;
	}

	// ---- notes after a scoring play: milestones, runs, momentum, lead changes, the crowd ----
	private scoreNotes(
		rng: Rng,
		o: {
			t: 0 | 1;
			p: FPlayer;
			pts: number;
			margin: number;
			clock: number | undefined;
			wow: boolean;
			future: readonly any[] | undefined;
			three: boolean;
			andOne: boolean;
			ast: FPlayer | undefined;
			fg: boolean;
			flags?: ScoreFlags;
		},
	): string[] {
		const { t, p, pts } = o;
		const opp: 0 | 1 = t === 0 ? 1 : 0;
		const out: string[] = [];
		const clutch: string[] = [];
		const score = this.host.score();
		const marginAfter = score[t] - score[opp];
		const abs = this.abs(o.clock);

		// (content4: a score ends the other team's string of stops)
		this.stops[opp] = 0;
		// ---- the run, tracked from every basket and free throw ----
		const run = this.run;
		let ended = "";
		if (run.t === t) {
			run.S += pts;
		} else if (run.t === opp) {
			run.O += pts;
			// the other side scored too much: that run is over
			if (run.O > 4 || run.O * 3 > run.S) {
				if (run.said > 0) {
					ended = runEndedLine(
						rng,
						this.the(t),
						this.the(opp),
						`${run.S}-${run.O - pts}`,
					);
				}
				run.t = t;
				run.S = pts;
				run.O = 0;
				run.said = 0;
				run.start = abs;
			}
		} else {
			run.t = t;
			run.S = pts;
			run.O = 0;
			run.said = 0;
			run.start = abs;
		}
		let runNote = "";
		if (run.t === t && run.S >= 10 && run.S >= run.said + 4 && !o.andOne) {
			run.said = run.S;
			runNote = runLine(
				rng,
				this.the(t),
				run.S,
				run.O,
				abs !== undefined && run.start !== undefined
					? abs - run.start
					: undefined,
				clockOf,
			);
		}

		// ---- the player's streak ----
		const st = this.streak[t];
		if (st.pid === p.pid) {
			st.pts += pts;
		} else {
			st.pid = p.pid;
			st.pts = pts;
			st.said = false;
		}
		this.streak[opp].pid = undefined;
		let streakNote = "";
		const reserve = this.reserves.has(p.pid);
		if (st.pts >= 8 && !st.said) {
			st.said = true;
			streakNote = reserve
				? feedHotLine(rng, p.name, st.pts, this.the(t))
				: streakLine(rng, p.name, st.pts, this.the(t));
		}

		// ---- a drought that just ended ----
		let droughtNote = "";
		const last = this.lastScoreAbs[t];
		if (abs !== undefined) {
			if (last !== undefined && abs - last >= 180) {
				const d = clockOf(abs - last);
				droughtNote = droughtLine(rng, d, this.the(t));
			}
			this.lastScoreAbs[t] = abs;
		}

		// ---- the hot hand ----
		let hotNote = "";
		if (o.fg) {
			const h = (this.hot.get(p.pid) ?? 0) + 1;
			this.hot.set(p.pid, h);
			if (reserve && h >= 3 && !this.hotSaid.has(p.pid)) {
				this.hotSaid.add(p.pid);
				hotNote = benchHotLine(rng, p.name, h);
			} else if (h >= 4 && !this.hotSaid.has(p.pid)) {
				this.hotSaid.add(p.pid);
				hotNote = hotLine(rng, p.name, h);
			} else if (h >= 6 && !this.fireSaid.has(p.pid)) {
				this.fireSaid.add(p.pid);
				hotNote = hotLine(rng, p.name, h);
			}
		}

		// ---- ten in a quarter ----
		let tenNote = "";
		const qp = (this.qPts.get(p.pid) ?? 0) + pts;
		this.qPts.set(p.pid, qp);
		if (qp >= 10 && qp - pts < 10 && rng.random() < 0.6) {
			const per = this.periodWord();
			const which = this.period > this.numPeriods ? "period" : per;
			tenNote = pickV(rng, [
				`That's 10 in the ${which} for ${p.name}.`,
				`${p.name} has 10 in the ${which} already.`,
				`${p.name} is taking over this ${which}: 10 points and counting.`,
				`10 points in the ${which} for ${p.name}.`,
				`${p.name} is up to 10 in the ${which}.`,
				`Double figures in the ${which} alone for ${p.name}.`,
			]);
		} else if (qp >= 15 && qp - pts < 15 && rng.random() < 0.7) {
			// content4: a quarter high, "16 in the third quarter alone"
			const which =
				this.period > this.numPeriods
					? "overtime"
					: `${C4.ordWord(this.period)} ${this.periodWord()}`;
			tenNote = C4.quarterHigh(rng, p.name, qp, which);
		}
		// content4: a microwave off the bench, 8 or more points within four minutes of checking in (once)
		const entered = this.enteredAt.get(p.pid);
		if (
			!tenNote &&
			reserve &&
			entered &&
			abs !== undefined &&
			!this.said4.has(`micro:${p.pid}`)
		) {
			const since = (this.host.stat(p.pid)?.pts ?? 0) - entered.pts;
			const secs = abs - entered.abs;
			if (since >= 8 && secs <= 240 && secs > 0 && rng.random() < 0.6) {
				this.said4.add(`micro:${p.pid}`);
				tenNote = C4.microwave(
					rng,
					p.name,
					since,
					Math.max(1, Math.ceil(secs / 60)),
				);
			}
		}

		// ---- the finish: game-winners and forcing overtime, from what the sim goes on to log ----
		if (
			this.finalPeriod() &&
			o.future &&
			Number.isFinite(o.clock ?? Number.NaN)
		) {
			const ahead = this.pointsAhead(o.future, true);
			let diff = marginAfter;
			let minDiff = diff;
			for (const f of ahead.events) {
				diff += f.t === t ? f.amt : -f.amt;
				minDiff = Math.min(minDiff, diff);
			}
			const noMoreScoring = ahead.events.length === 0;
			const marginBefore = marginAfter - pts;
			const secs = Math.max(0, o.clock ?? 0);
			// (at the buzzer only when nothing else happens before the period ends: not with a fraction of a second left and a timeout to come)
			const when =
				secs < 0.05 || (secs < 1 && this.endsPeriodNext(o.future))
					? " at the buzzer"
					: secs <= 10
						? ` with ${Math.round(secs * 10) / 10} seconds left`
						: "";
			if (
				ahead.sawOvertime &&
				marginAfter === 0 &&
				noMoreScoring &&
				secs <= 15 &&
				this.period === this.numPeriods
			) {
				clutch.push(
					pickV(rng, [
						`${p.name} ties it${when} to force overtime.`,
						`That sends it to overtime${when}.`,
						`${p.name} sends it to overtime${when}!`,
						`We're going to overtime: ${p.name} ties it${when}.`,
						`${p.name} forces overtime${when}.`,
						`${p.name} ties it${when}: overtime!`,
					]),
				);
			} else if (
				!ahead.sawOvertime &&
				marginBefore <= 0 &&
				marginAfter > 0 &&
				minDiff > 0 &&
				!o.andOne
			) {
				clutch.push(
					secs <= 10
						? pickV(rng, [
								`${p.name} has the game-winner${when}!`,
								`That's the game-winner${when}.`,
								`${p.name} wins it${when}!`,
								`Game-winner${when} from ${p.name}!`,
								`${p.name} puts it away${when}!`,
								`${p.name} delivers the winner${when}!`,
							])
						: pickV(rng, [
								`That puts ${this.the(t)} ahead for good.`,
								`${cap(this.the(t))} take the lead, and they won't give it back.`,
								`That's the basket that wins it for ${this.the(t)}.`,
								`${cap(this.the(t))} go in front for good.`,
								`The lead goes to ${this.the(t)}, and it stays there.`,
								`${p.name} puts ${this.the(t)} ahead to stay.`,
							]),
				);
				if (when === " at the buzzer") {
					this.buzzerWinner = true;
				}
			} else if (
				!ahead.sawOvertime &&
				marginBefore <= 0 &&
				marginAfter > 0 &&
				minDiff > 0 &&
				o.andOne
			) {
				clutch.push(
					`That puts ${this.the(t)} ahead for good, and there's a free throw coming.`,
				);
			} else if (
				!ahead.sawOvertime &&
				secs <= 90 &&
				marginBefore >= 1 &&
				marginBefore <= 3 &&
				marginAfter >= 4 &&
				minDiff > 0
			) {
				// a one-possession game made a two-possession game, and it stays that way
				if (o.flags) {
					o.flags.dagger = true;
				}
				clutch.push(
					pickV(rng, [
						`That might be the dagger, and ${this.the(t)} lead by ${marginAfter}.`,
						`${p.name} with the dagger. It's ${aNum(marginAfter)} ${marginAfter}-point game.`,
						`That's a two-possession game now, ${score[t]}-${score[opp]}.`,
						`${p.name} with the backbreaker: ${this.the(t)} up ${marginAfter}.`,
						`That could be the one that does it: ${this.the(t)} by ${marginAfter}.`,
						`Dagger from ${p.name}, and it's ${score[t]}-${score[opp]}.`,
					]),
				);
			}
			if (clutch.length > 0 && o.flags) {
				o.flags.winner = clutch.some((c) => /game-winner/.test(c));
			}
		}
		if (
			o.flags &&
			this.finalPeriod() &&
			(o.clock ?? 999) <= 120 &&
			Math.abs(marginAfter - pts) <= 5
		) {
			o.flags.clutch = true;
		}

		// ---- the lead changes hands in a close finish ----
		let leadNote = "";
		const marginBefore = marginAfter - pts;
		if (
			this.finalPeriod() &&
			(o.clock ?? 999) <= 300 &&
			!o.andOne &&
			clutch.length === 0
		) {
			if (marginBefore <= 0 && marginAfter > 0) {
				leadNote =
					marginBefore === 0
						? C5.takeLead(rng, this.the(t), score[t], score[opp])
						: C5.backInFront(rng, this.the(t), score[t], score[opp]);
			} else if (marginAfter === 0 && marginBefore < 0) {
				leadNote = C5.tiesIt(rng, score[t]);
			}
		}

		// content5: clutch time framed once, at the first basket in the last five minutes of a close final period (an elimination game or a
		// Game 7 says so)
		let clutchFrame = "";
		if (
			!this.clutchFramed &&
			o.fg &&
			this.period === this.numPeriods &&
			(o.clock ?? 999) < 300 &&
			(o.clock ?? 0) >= 60 &&
			Math.abs(marginAfter) <= 5 &&
			clutch.length === 0
		) {
			this.clutchFramed = true;
			const lead: 0 | 1 = marginAfter >= 0 ? t : opp;
			clutchFrame =
				(this.stakes &&
					C5.stakesLate(
						rng,
						this.stakes,
						[this.the(0), this.the(1)],
						Math.abs(marginAfter),
					)) ||
				(rng.random() < 0.6
					? C5.clutchFrame(rng, Math.abs(marginAfter), this.the(lead))
					: "");
		}
		// content5: All-Star Game color on a highlight now and then
		let allStarNote = "";
		if (
			this.context.exhibition &&
			o.fg &&
			rng.random() < (o.wow ? 0.25 : 0.04)
		) {
			allStarNote = C5.allStarLine(
				rng,
				o.wow && !o.three ? "dunk" : o.three ? "three" : "other",
			);
		}

		// ---- the flow of the game: lead changes, ties, comebacks, a lead slipping away, the largest lead ----
		const flowNote = this.flow.note(rng, {
			t,
			score,
			teams: [this.the(0), this.the(1)],
			late: this.finalPeriod() && (o.clock ?? 999) <= 300,
			change: this.flow.update(score, t),
		});

		// ---- the crowd and the bench, now and then ----
		let crowdNote = "";
		const late =
			this.finalPeriod() &&
			(o.clock ?? 999) <= 120 &&
			Math.abs(marginAfter) <= 3;
		// (the home team is the first one, except in an exhibition between named teams)
		const homeKnown = !this.noArticle;
		if (o.wow && rng.random() < 0.45) {
			crowdNote =
				homeKnown && rng.random() < 0.4
					? homeCrowd(rng, t === 0, "wow", this.the(t))
					: crowdLine(rng, "wow", this.the(t));
		} else if (o.fg && late && this.crowdN < 2 && rng.random() < 0.3) {
			this.crowdN += 1;
			crowdNote =
				homeKnown && rng.random() < 0.4
					? homeCrowd(rng, t === 0, "tight", this.the(t))
					: crowdLine(rng, "tight", this.the(t));
		} else if (runNote && homeKnown && rng.random() < 0.3) {
			crowdNote = homeCrowd(rng, t === 0, "run", this.the(t));
		} else if (
			homeKnown &&
			!this.context.exhibition &&
			!this.neutral &&
			!this.said4.has("exits") &&
			this.finalPeriod() &&
			this.period === this.numPeriods &&
			(o.clock ?? 0) >= 120 &&
			(o.clock ?? 0) <= 420 &&
			score[1] - score[0] >= 20 &&
			rng.random() < 0.5
		) {
			// content4: the home crowd heads for the exits in a blowout (once)
			this.said4.add("exits");
			crowdNote = C4.exits(rng, Math.round((o.clock ?? 0) / 60));
		}

		if (ended) {
			out.push(ended);
		}
		out.push(...clutch);
		const mil = this.milestones(
			rng,
			[p, o.ast].filter((x): x is FPlayer => !!x),
		);
		out.push(...mil);
		for (const n of [
			runNote,
			flowNote,
			leadNote,
			clutchFrame,
			streakNote,
			droughtNote,
			hotNote,
			tenNote,
			allStarNote,
			crowdNote,
		]) {
			if (n && out.length < 2) {
				out.push(n);
			}
		}
		return out.slice(0, 2);
	}

	private milestones(rng: Rng, ps: FPlayer[]): string[] {
		const notes: string[] = [];
		const LABEL = {
			PTS: "points",
			REB: "rebounds",
			AST: "assists",
			STL: "steals",
			BLK: "blocks",
		} as const;
		for (const p of ps) {
			const st = this.host.stat(p.pid);
			if (!st) {
				continue;
			}
			const before = this.seen.get(p.pid) ?? {
				PTS: 0,
				REB: 0,
				AST: 0,
				STL: 0,
				BLK: 0,
				dd: false,
				td: false,
				t20: false,
				f5: false,
			};
			const now = {
				PTS: st.pts,
				REB: st.trb,
				AST: st.ast,
				STL: st.stl,
				BLK: st.blk,
			};
			const last =
				p.name
					.split(" ")
					.filter((w) => !/^(Jr\.?|Sr\.?|II|III|IV)$/.test(w))
					.pop() ?? p.name;
			const firstHalf =
				this.numPeriods >= 4 && this.period <= this.numPeriods / 2;
			const secondHalf = this.period > this.numPeriods / 2;
			const nameIdx =
				[...this.players.values()].filter(
					(q) => q.name.split(" ").pop() === last,
				).length > 1;
			const short = nameIdx ? p.name : last;
			let said = false;
			for (const m of [30, 40, 50, 60]) {
				if (before.PTS < m && now.PTS >= m) {
					const gameHigh = [...this.players.values()].every(
						(q) =>
							q.pid === p.pid || (this.host.stat(q.pid)?.pts ?? 0) < now.PTS,
					);
					notes.push(pointsMilestone(rng, short, m, now.PTS === m, gameHigh));
					said = true;
				}
			}
			const keys = ["PTS", "REB", "AST", "STL", "BLK"] as const;
			const tens = keys.filter((k) => now[k] >= 10);
			const line = (ks: readonly (typeof keys)[number][]) =>
				ks.map((k) => `${now[k]} ${LABEL[k]}`);
			const nextState = {
				...now,
				dd: before.dd,
				td: before.td,
				t20: before.t20,
				f5: before.f5,
			};
			// content4: a 20-20 (points with rebounds or assists) and a five-by-five
			const twenty = (["REB", "AST"] as const).find(
				(k) => now.PTS >= 20 && now[k] >= 20,
			);
			if (twenty && !before.t20) {
				nextState.t20 = true;
				notes.push(
					C4.twentyTwenty(
						rng,
						short,
						`${now.PTS} points`,
						`${now[twenty]} ${LABEL[twenty]}`,
					),
				);
				said = true;
			}
			if (!before.f5 && keys.every((k) => now[k] >= 5)) {
				nextState.f5 = true;
				notes.push(C4.fiveByFive(rng, short));
				said = true;
			}
			if (tens.length >= 3 && !before.td) {
				nextState.td = true;
				nextState.dd = true;
				const l = line(tens.slice(0, 3));
				notes.push(tripleDouble(rng, p.name, `${l[0]}, ${l[1]} and ${l[2]}`));
			} else if (tens.length >= 2 && !before.dd) {
				nextState.dd = true;
				const l = line(tens.slice(0, 2));
				notes.push(doubleDouble(rng, p.name, l[0]!, l[1]!));
			} else if (!said && firstHalf && before.PTS < 20 && now.PTS >= 20) {
				notes.push(
					pickV(rng, [
						`${short} already has 20, and it's still the first half.`,
						`20 points before halftime for ${short}.`,
						`${short} has 20 and there's still time left in the half.`,
						`${short} is at 20 already, in the first half.`,
						`A big first half for ${short}: 20 points and counting.`,
						`${short} gets to 20 before the break.`,
					]),
				);
			} else if (before.BLK < 5 && now.BLK >= 5) {
				notes.push(
					pickV(rng, [
						`That's 5 blocks for ${short}.`,
						`${short} is protecting the rim: 5 blocks now.`,
						`Block number 5 for ${short}.`,
						`${short} has 5 blocks now.`,
						`Five rejections for ${short} tonight.`,
						`${short} keeps swatting: that's 5.`,
					]),
				);
			} else if (before.STL < 5 && now.STL >= 5) {
				notes.push(
					pickV(rng, [
						`That's 5 steals for ${short}.`,
						`${short} has 5 steals already.`,
						`${short} has his hands in everything: 5 steals.`,
						`Five steals for ${short}.`,
						`Steal number 5 for ${short}.`,
						`${short} keeps taking it away: 5 steals now.`,
					]),
				);
			} else if (before.AST < 10 && now.AST >= 10 && notes.length === 0) {
				notes.push(
					pickV(rng, [
						`That's 10 assists for ${short}.`,
						`${short} reaches double figures in assists.`,
						`Assist number 10 for ${short}.`,
						`${short} has 10 assists now.`,
						`Double-digit assists for ${short}.`,
						`10 dimes for ${short}.`,
					]),
				);
			} else if (before.REB < 15 && now.REB >= 15 && notes.length === 0) {
				notes.push(
					pickV(rng, [
						`That's 15 rebounds for ${short}.`,
						`${short} is cleaning the glass: 15 boards.`,
						`${short} has 15 rebounds now.`,
						`Rebound number 15 for ${short}.`,
						`15 boards for ${short} tonight.`,
						`${short} is up to 15 rebounds.`,
					]),
				);
			}
			// Triple-double watch: two of points, rebounds and assists in double figures in the second half, the third at 7 to 9
			if (
				!nextState.td &&
				secondHalf &&
				notes.length === 0 &&
				!this.tdWatchSaid.has(p.pid)
			) {
				const big3 = ["PTS", "REB", "AST"] as const;
				const missing = big3.filter((k) => now[k] < 10);
				const m = missing[0];
				if (missing.length === 1 && m && now[m] >= 7) {
					this.tdWatchSaid.add(p.pid);
					const need = 10 - now[m];
					notes.push(
						tripleDoubleWatch(
							rng,
							short,
							need,
							need === 1 ? LABEL[m].slice(0, -1) : LABEL[m],
						),
					);
				}
			}
			this.seen.set(p.pid, nextState);
		}
		return notes;
	}

	private milestoneNotes(rng: Rng, res: FlavorResult, ps: FPlayer[]) {
		const m = this.milestones(rng, ps);
		if (m.length > 0) {
			res.note = [res.note, ...m].filter(Boolean).join(" ");
		}
	}

	private finishNotes(res: FlavorResult, notes: string[]) {
		if (notes.length > 0) {
			res.note = notes.join(" ");
		}
	}

	// ---- running totals after each name: "Jalen Jackson makes a jumper (27 PTS) ... from Chris Norton (8 AST)" ----
	private tally(
		text: string,
		ev: any,
		o: { p?: FPlayer; ast?: FPlayer; blk?: FPlayer; stl?: FPlayer },
	) {
		const at = (s: string, i: number, name: string, label: string) => {
			if (i < 0) {
				return s;
			}
			let j = i + name.length;
			if (s.startsWith("'s ", j)) {
				const m = /^'s [A-Za-z-]+/.exec(s.slice(j));
				j += m ? m[0].length : 2;
			} else if (s.startsWith("' ", j)) {
				const m = /^' [A-Za-z-]+/.exec(s.slice(j));
				j += m ? m[0].length : 1;
			}
			return `${s.slice(0, j)} (${label})${s.slice(j)}`;
		};
		const first = (s: string, name: string, label: string) =>
			at(s, s.indexOf(name), name, label);
		const lastOf = (s: string, name: string, label: string) =>
			at(s, s.lastIndexOf(name), name, label);
		const stat = (p: FPlayer | undefined) =>
			p ? this.host.stat(p.pid) : undefined;
		let s = text;
		const type: string = ev.type;
		if (MADE[type] && o.p) {
			const ps = stat(o.p);
			if (o.ast) {
				const a = stat(o.ast);
				if (a) {
					s = lastOf(s, o.ast.name, `${a.ast} ${TALLY_LABEL.AST}`);
				}
			}
			if (ps) {
				s = first(s, o.p.name, `${ps.pts} ${TALLY_LABEL.PTS}`);
			}
		} else if (type.startsWith("blk") && o.blk) {
			const b = stat(o.blk);
			if (b) {
				s = lastOf(s, o.blk.name, `${b.blk} ${TALLY_LABEL.BLK}`);
			}
		} else if (type === "ft" && o.p) {
			const ps = stat(o.p);
			if (ps) {
				s = first(s, o.p.name, `${ps.pts} ${TALLY_LABEL.PTS}`);
			}
		} else if ((type === "orb" || type === "drb") && o.p) {
			const ps = stat(o.p);
			if (ps) {
				s = first(s, o.p.name, `${ps.trb} ${TALLY_LABEL.REB}`);
			}
		} else if (type === "tov" && o.p) {
			const ps = stat(o.p);
			if (ps) {
				s = lastOf(s, o.p.name, `${ps.tov} ${TALLY_LABEL.TOV}`);
			}
		} else if (type === "offFoul" && o.p) {
			// a charge: his personal fouls too (the sim records the foul before the event)
			const ps = stat(o.p);
			if (ps) {
				s = lastOf(s, o.p.name, `P${ps.pf}, ${ps.tov} ${TALLY_LABEL.TOV}`);
			}
		} else if (type === "stl") {
			if (o.stl) {
				const sp = stat(o.stl);
				if (sp) {
					s = first(s, o.stl.name, `${sp.stl} ${TALLY_LABEL.STL}`);
				}
			}
			if (o.p) {
				const ps = stat(o.p);
				if (ps) {
					s = lastOf(s, o.p.name, `${ps.tov} ${TALLY_LABEL.TOV}`);
				}
			}
		}
		return s;
	}

	// ---- final cleanup of a line: doubled punctuation, "s's", pronouns for women's leagues, anything that must never show ----
	private cleanText(s: string): string {
		let t = s
			.replaceAll(/(?<!\.)\.\.(?=\s|$)/g, ".")
			.replaceAll(/\.([,;]) /g, ".$1 ")
			.replaceAll(/\s+([!,.:;])/g, "$1")
			.replaceAll(/ {2,}/g, " ")
			.replaceAll(/\b([A-Z][\w.À-ɏ-]*s)'s\b/g, "$1'")
			.replaceAll(
				/\b(the|a|an|and|to|of|in|on|for|his|her|he|she|it|is|at|by) \1\b/gi,
				"$1",
			)
			.trim();
		if (this.female) {
			t = t
				.replaceAll(/\bhimself\b/g, "herself")
				.replaceAll(/\bhim\b/g, "her")
				.replaceAll(/\bhis\b/g, "her")
				.replaceAll(/\bHe's\b/g, "She's")
				.replaceAll(/\bhe's\b/g, "she's")
				.replaceAll(/\bHe\b/g, "She")
				.replaceAll(/\bhe\b/g, "she");
		}
		return t;
	}

	private cleanResult(res: FlavorResult, ctx: any): FlavorResult {
		const text = this.cleanText(res.text);
		const note = res.note ? this.cleanText(res.note) : undefined;
		const bad = /undefined|NaN|\[object|null\b/;
		const out: FlavorResult = { ...res, text, note };
		if (bad.test(text) || (note && bad.test(note))) {
			out.text =
				text.replaceAll(/\s*\(?(undefined|NaN|null)\)?/g, "").trim() ||
				"Play continues.";
			out.note = undefined;
		}
		if (ctx && ctx.wow) {
			// (carried for tests; the UI does not use it)
		}
		this.lastPtype = out.ptype;
		return out;
	}

	// For tests: what the trash talk and the career calls said, and when (the position of the event)
	// The storyline calls made so far (story.ts), for tests
	storyCalls() {
		return this.story.calls;
	}

	// For tests: the defense calls made so far
	defenseCalls() {
		return this.defense.calls;
	}

	// For tests: the content7 calls made so far (careerCalls: the ones from career numbers)
	c7Calls() {
		return this.c7.calls;
	}

	c7CareerCalls() {
		return this.c7.careerCalls;
	}

	debugLog() {
		return { trash: this.trash.log, career: this.career.calls, idx: this.idx };
	}

	// For tests: the last kind of play worded
	lastKind() {
		return this.lastPtype;
	}
}

export const hasText = (
	r: FlavorResult | "silent" | undefined,
): r is FlavorResult => r !== undefined && r !== "silent";
export { isStructural };
void possessive;
