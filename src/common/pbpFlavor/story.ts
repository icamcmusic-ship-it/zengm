/* Storylines in the play-by-play: where the teams stand at tip-off (streaks, the top and the bottom of the standings), a player facing his
   former team, a rookie's debut, and calls that come from what a player is known for: catch-and-shoot or pull-up jumpers, the offensive glass,
   long arms, lockdown perimeter and interior defense, switching onto a big, a motor that still runs late, ball security, a veteran leader
   pulling the group together, a big-game player in the playoffs, a closer late; and garbage time in a blowout.

   Nothing is said without the data: the expanded ratings come only with that setting on, the traits only with Player Traits on, the records
   and former teams only for games played since they were stored (worker/util/pbpGameContext.ts, stored with the game, so a stored game
   reads like the live one), and every call also checks the play it is attached to (a catch-and-shoot call needs an assisted jumper, a debut
   needs a career that is all on record with no games in it...).

   Cosmetic only, like the rest of the flavor layer: it reads the events and the live box score, picks its words from its own seeded stream
   (no other part of the layer uses it, and it does not touch the shared variety memory) and only adds a note, so the rest of the text is
   the same with or without it. */
import { parseCareer, type PbpCareer } from "./career.ts";
import type { FlavorResult } from "./session.ts";
import { Rng } from "./rng.ts";
import { aNum, cap, poss, type FPlayer } from "./types.ts";

// The expanded ratings and traits the sim sends with a player's ratings (loadTeams), for the wording only
export const PBP_EXPANDED_KEYS = [
	"wng",
	"pdef",
	"idef",
	"oreb",
	"csh",
	"dsh",
	"bsc",
] as const;
export const PBP_TRAIT_KEYS = [
	"motor",
	"leadership",
	"bigGame",
	"defensiveVersatility",
	"clutch",
	"hustle",
] as const;
// Stored after the 14 ratings and the temper (store.ts version 4). Never reorder; add new keys at the end. "former": he has played for the
// other team (worker/util/pbpGameContext.ts). "lft": his shooting hand (common/shootingHand.ts), 1 left, 0 right; missing in games stored
// before it (a count of keys comes first, so those still decode). Then a few of his 2K badges' tiers as the user sees them (PBP_BADGE_KEYS)
export const PBP_BADGE_KEYS = {
	limitlessRange: "btLim",
	rimProtector: "btRim",
	deadeye: "btDead",
} as const;
export const EXTRA_KEYS = [
	...PBP_EXPANDED_KEYS,
	...PBP_TRAIT_KEYS,
	"former",
	"lft",
	...Object.values(PBP_BADGE_KEYS),
	// the Consistency trait (low: streaky), for "a streaky shooter, and tonight he's hot"
	"consistency",
	// 1: a healthy player the coach rests tonight (Coach Decisions' rest nights, Injury Depth's load management; content7.ts)
	"rst",
] as const;
type ExtraKey = (typeof EXTRA_KEYS)[number];

// A team's numbers in the game context: [won, lost, streak, rank, number of teams, neutral]
export type TeamStanding = {
	won: number;
	lost: number;
	streak: number;
	rank: number;
	numTeams: number;
};

export const parseGameContext = (
	raw: unknown,
): { teams: [TeamStanding, TeamStanding]; neutral: boolean } | undefined => {
	if (
		!Array.isArray(raw) ||
		raw.length < 12 ||
		!raw.every((x) => typeof x === "number" && Number.isFinite(x))
	) {
		return undefined;
	}
	const team = (i: number): TeamStanding => ({
		won: raw[i],
		lost: raw[i + 1],
		streak: raw[i + 2],
		rank: raw[i + 3],
		numTeams: raw[i + 4],
	});
	return { teams: [team(0), team(6)], neutral: raw[5] === 1 };
};

// The stakes (worker/util/pbpGameContext.ts loadStakes): after this marker in the game context, the playoff series score coming in (home
// team first), the wins needed (0: not a series), the regular season series and a rematch of last season's playoffs (1 a series, 2 the finals)
const STAKES_MARKER = 9102;
export type Stakes = {
	series?: { won: [number, number]; toWin: number };
	h2h: [number, number];
	rematch: 0 | 1 | 2;
};

export const parseStakes = (raw: unknown): Stakes | undefined => {
	if (!Array.isArray(raw)) {
		return undefined;
	}
	for (let i = 12; i + 6 < raw.length; i++) {
		if (raw[i] === STAKES_MARKER) {
			const v = raw.slice(i + 1, i + 7);
			if (!v.every((x) => Number.isInteger(x) && x >= 0 && x < 1000)) {
				return undefined;
			}
			const [a, b, toWin, h0, h1, r] = v;
			return {
				...(toWin > 1 && a < toWin && b < toWin
					? { series: { won: [a, b] as [number, number], toWin } }
					: undefined),
				h2h: [h0, h1],
				rematch: r === 2 ? 2 : r === 1 ? 1 : 0,
			};
		}
	}
	return undefined;
};

// Back from an injury tonight (worker/util/pbpGameContext.ts): after this marker, how many, then for each [pid, team games missed, body
// part (common/injuryBodyPart.ts INJURY_BODY_PARTS index)]
const RETURNS_MARKER = 9103;
const BODY_PART_WORDS = [
	"a knee injury",
	"an ankle injury",
	"a foot injury",
	"a leg injury",
	"a hip injury",
	"a back injury",
	"an injury to his core",
	"a shoulder injury",
	"an arm injury",
	"a hand injury",
	"a head injury",
	"an injury",
];
export type InjuryReturn = { missed: number; what: string };
export const parseReturns = (raw: unknown): Map<number, InjuryReturn> => {
	const out = new Map<number, InjuryReturn>();
	if (!Array.isArray(raw)) {
		return out;
	}
	for (let i = 12; i + 1 < raw.length; i++) {
		if (raw[i] === RETURNS_MARKER) {
			const n = raw[i + 1];
			if (!Number.isInteger(n) || n <= 0 || i + 2 + 3 * n > raw.length) {
				return out;
			}
			for (let j = 0; j < n; j++) {
				const [pid, missed, part] = raw.slice(i + 2 + 3 * j, i + 5 + 3 * j);
				if (
					Number.isInteger(pid) &&
					Number.isInteger(missed) &&
					missed >= 1 &&
					missed < 1000
				) {
					out.set(pid, {
						missed,
						what: BODY_PART_WORDS[part] ?? "an injury",
					});
				}
			}
			return out;
		}
	}
	return out;
};

// Coaching systems (worker/core/staff/systems.ts applyCoachSystems): after this marker in the game context, each team's offense and defense
// system (indexes into common/coachSystems.ts OFFENSE_SYSTEMS / DEFENSE_SYSTEMS), home team first
const COACH_SYSTEMS_MARKER = 9101;
const OFFENSE_KEYS = [
	"motion",
	"paceSpace",
	"heliocentric",
	"post",
	"iso",
	"princeton",
	"sevenSeconds",
] as const;
const DEFENSE_KEYS = [
	"switch",
	"drop",
	"blitz",
	"packPaint",
	"zone",
	"press",
] as const;
export type CoachSystemsContext = [
	{ off: (typeof OFFENSE_KEYS)[number]; def: (typeof DEFENSE_KEYS)[number] },
	{ off: (typeof OFFENSE_KEYS)[number]; def: (typeof DEFENSE_KEYS)[number] },
];

export const parseCoachSystems = (
	raw: unknown,
): CoachSystemsContext | undefined => {
	if (!Array.isArray(raw)) {
		return undefined;
	}
	for (let i = 12; i + 4 < raw.length; i++) {
		if (raw[i] === COACH_SYSTEMS_MARKER) {
			const [o0, d0, o1, d1] = raw.slice(i + 1, i + 5);
			const off0 = OFFENSE_KEYS[o0];
			const def0 = DEFENSE_KEYS[d0];
			const off1 = OFFENSE_KEYS[o1];
			const def1 = DEFENSE_KEYS[d1];
			if (off0 && def0 && off1 && def1) {
				return [
					{ off: off0, def: def0 },
					{ off: off1, def: def1 },
				];
			}
		}
	}
	return undefined;
};

const OFFENSE_PHRASES: Record<(typeof OFFENSE_KEYS)[number], string[]> = {
	motion: [
		"move the ball in their motion offense",
		"run a read-and-react motion offense",
		"keep the ball and the bodies moving",
		"share it in a motion offense",
		"play a passing game with constant cutting",
		"move it until they find the open man",
	],
	paceSpace: [
		"play five-out, pace and space",
		"spread the floor and fire away from three",
		"spread it out and let it fly",
		"play fast and shoot a lot of threes",
		"put five shooters around the arc",
		"live by the three",
	],
	heliocentric: [
		"run everything through the pick-and-roll",
		"put the ball in their star's hands and spread the floor around him",
		"lean on their lead ball handler",
		"run their offense through one creator",
		"set screen after screen for their star",
		"let their best player run the show",
	],
	post: [
		"play inside-out through their bigs",
		"pound it into the post",
		"feed the low block",
		"throw it inside and play off the post",
		"work through their big men",
		"go inside first",
	],
	iso: [
		"clear out and go one-on-one",
		"lean on isolation scoring",
		"let their scorers go one-on-one",
		"run plenty of isolations",
		"give their best players room to isolate",
		"clear a side and attack one-on-one",
	],
	princeton: [
		"run the Princeton offense, all cuts and passing",
		"look for backdoor cuts",
		"run the Princeton sets",
		"cut and pass, cut and pass",
		"move without the ball",
		"punish overplays with backdoor cuts",
	],
	sevenSeconds: [
		"want a shot in seven seconds or less",
		"push the pace at every chance",
		"run at every opportunity",
		"get up the floor in a hurry",
		"look for early offense",
		"play as fast as anyone",
	],
};
const DEFENSE_PHRASES: Record<(typeof DEFENSE_KEYS)[number], string[]> = {
	switch: [
		"switch everything",
		"switch every screen",
		"switch one through five",
		"trade assignments on every screen",
		"switch on the ball and off it",
		"try to switch their way out of trouble",
	],
	drop: [
		"drop their big back to protect the rim",
		"play drop coverage",
		"keep their big near the basket",
		"sag back and protect the paint on screens",
		"drop and give up the pull-up",
		"play the pick-and-roll conservatively",
	],
	blitz: [
		"blitz the pick-and-roll",
		"trap the ball handler",
		"send two at the ball on screens",
		"get the ball out of the handler's hands",
		"jump out at the ball handler",
		"trap hard on every screen",
	],
	packPaint: [
		"pack the paint",
		"wall off the lane",
		"build a wall in the paint",
		"sag into the lane",
		"take away the rim and dare them to shoot",
		"crowd the paint",
	],
	zone: [
		"sit in a zone",
		"play zone",
		"stay in their zone",
		"play a zone most of the night",
		"guard an area, not a man",
		"mix in a lot of zone",
	],
	press: [
		"press full court",
		"pick up full court",
		"press from the inbound",
		"pressure the ball the length of the floor",
		"trap in the backcourt",
		"press after makes",
	],
};

const STREAM = 9_000_000;

// The kinds of call, for tests
export type StoryKind =
	| "standing"
	| "former"
	| "formerPays"
	| "debut"
	| "catchShoot"
	| "pullUp"
	| "oreb"
	| "length"
	| "lockdown"
	| "wall"
	| "switch"
	| "motor"
	| "secure"
	| "leader"
	| "bigGame"
	| "closer"
	| "garbage"
	| "benchMob"
	| "system"
	| "badge"
	| "returns"
	| "returnsScores"
	| "streaky";

export type StoryEnv = {
	idx: number;
	ev: any;
	res: FlavorResult;
	pl: (pid: number) => FPlayer;
	floor: (t: 0 | 1) => FPlayer[];
	stat: (pid: number) => { pts: number; ast: number; tov: number } | undefined;
	the: (t: 0 | 1) => string;
	score: [number, number];
	period: number;
	numPeriods: number;
	// seconds left in the period, when known
	clock: number | undefined;
	// the shooter of a blocked shot
	pendingShooter: number | undefined;
	// a run by a team: [team, its points, the other team's]
	run: { t: 0 | 1 | undefined; S: number };
};

const MADE_TYPES = new Set([
	"fgAtRim",
	"fgAtRimAndOne",
	"fgLowPost",
	"fgLowPostAndOne",
	"fgMidRange",
	"fgMidRangeAndOne",
	"tp",
	"tpAndOne",
	"fgPutBack",
	"fgPutBackAndOne",
	"fgTipIn",
	"fgTipInAndOne",
]);

const PULL_UP_SHOTS = new Set([
	"pull-up",
	"step-back",
	"fadeaway",
	"pull-up-three",
	"step-back-three",
]);

const isBig = (p: FPlayer) => /^(C|FC|PF)$/.test(p.pos);
const isGuard = (p: FPlayer) => /^(PG|SG|G|GF)$/.test(p.pos);

export class StoryNotes {
	private gid: number;
	private female: boolean;
	private playoffs: boolean;
	private extras = new Map<number, Partial<Record<ExtraKey, number>>>();
	private careers = new Map<number, PbpCareer>();
	private game: ReturnType<typeof parseGameContext>;
	private systems: CoachSystemsContext | undefined;
	private systemNotes = 0;
	private said = new Set<string>();
	private used = new Set<string>();
	private perPlayer = new Map<number, number>();
	private lastIdx = -100;
	private count = 0;
	private orb = new Map<number, number>();
	// blocks at the rim, by blocker (the Rim Protector badge)
	private rimBlocks = new Map<number, number>();
	private garbage = false;
	// players who came in after garbage time started
	private garbageSubs = new Set<number>();
	private debuted = new Set<number>();
	// back from an injury tonight, and who has been worded (on the floor, then first basket)
	private returns = new Map<number, InjuryReturn>();
	private returnSaid = new Set<number>();
	private returnScored = new Set<number>();
	readonly active: boolean;
	readonly calls: { idx: number; pid?: number; kind: StoryKind }[] = [];

	constructor(
		gid: number,
		players: readonly {
			pid: number;
			ratings?: Record<string, number>;
			career?: unknown;
		}[],
		opts: {
			playoffs?: boolean;
			exhibition?: boolean;
			female: boolean;
			game?: unknown;
		},
	) {
		this.gid = gid;
		this.female = opts.female;
		this.playoffs = !!opts.playoffs;
		for (const p of players) {
			const x: Partial<Record<ExtraKey, number>> = {};
			for (const key of EXTRA_KEYS) {
				const v = p.ratings?.[key];
				if (typeof v === "number" && Number.isFinite(v)) {
					x[key] = v;
				}
			}
			this.extras.set(p.pid, x);
			if (!opts.exhibition) {
				const c = parseCareer(p.career);
				if (c) {
					this.careers.set(p.pid, c);
				}
			}
		}
		this.game = opts.exhibition ? undefined : parseGameContext(opts.game);
		this.systems = opts.exhibition ? undefined : parseCoachSystems(opts.game);
		if (!opts.exhibition) {
			this.returns = parseReturns(opts.game);
		}
		// (never in the All-Star Game: no records, no debuts, no storylines)
		this.active = !opts.exhibition;
	}

	private x(pid: number | undefined, key: ExtraKey) {
		return pid === undefined ? undefined : this.extras.get(pid)?.[key];
	}

	private his() {
		return this.female ? "her" : "his";
	}
	private he() {
		return this.female ? "she" : "he";
	}

	// A line not used before in this game
	private pick(rng: Rng, lines: string[]): string | undefined {
		const fresh = lines.filter((l) => !this.used.has(l));
		if (fresh.length === 0) {
			return undefined;
		}
		const line = rng.pick(fresh);
		this.used.add(line);
		return line;
	}

	// The everyday calls are spaced out: one at least 6 events after the last, at most 3 a player and 14 a game
	private room(idx: number, pid: number | undefined) {
		return (
			idx - this.lastIdx >= 6 &&
			this.count < 14 &&
			(pid === undefined || (this.perPlayer.get(pid) ?? 0) < 3)
		);
	}

	private record(
		env: StoryEnv,
		kind: StoryKind,
		pid: number | undefined,
		line: string | undefined,
		key?: string,
	) {
		if (!line) {
			return false;
		}
		if (key) {
			this.said.add(key);
		}
		this.lastIdx = env.idx;
		this.count += 1;
		if (pid !== undefined) {
			this.perPlayer.set(pid, (this.perPlayer.get(pid) ?? 0) + 1);
		}
		this.calls.push({ idx: env.idx, pid, kind });
		env.res.note = [env.res.note, line].filter(Boolean).join(" ");
		return true;
	}

	private late(env: StoryEnv) {
		return env.period >= env.numPeriods;
	}

	check(env: StoryEnv) {
		if (!this.active) {
			return;
		}
		const rng = new Rng(this.gid, STREAM + env.idx);
		const type: string = env.ev.type;
		if (type === "jumpBall") {
			if (env.period === 1) {
				this.tipOff(rng, env);
			}
		} else if (type === "sub") {
			this.onSub(rng, env);
		} else if (MADE_TYPES.has(type)) {
			const before = this.count;
			this.onMade(rng, env);
			if (this.count === before) {
				this.onSystemPlay(rng, env);
			}
		} else if (type.startsWith("blk")) {
			this.onBlock(rng, env);
		} else if (type === "stl") {
			const before = this.count;
			this.onSteal(rng, env);
			if (this.count === before) {
				this.onSystemPlay(rng, env);
			}
		} else if (type === "orb") {
			this.onOrb(rng, env);
		} else if (type === "timeout") {
			this.onTimeout(rng, env);
		} else if (type === "period") {
			this.onPeriod(rng, env);
		}
	}

	// ---- tip-off ----
	private tipOff(rng: Rng, env: StoryEnv) {
		const bits: string[] = [];
		const g = this.game;
		if (g && !this.playoffs) {
			const line = this.standingLine(rng, env, g.teams);
			if (line) {
				bits.push(line);
				this.calls.push({ idx: env.idx, kind: "standing" });
			}
		}
		// one player with a story: a debut, then a former team, then a big-game reputation in the playoffs
		const starters = [...env.floor(0), ...env.floor(1)];
		const debut = starters.find((p) => this.isDebut(p.pid));
		if (debut) {
			this.debuted.add(debut.pid);
			bits.push(
				this.pick(rng, [
					`${debut.name} makes ${this.his()} professional debut, and ${this.he()} starts.`,
					`A first career game for ${debut.name}, in the starting lineup no less.`,
					`${debut.name} gets the start in ${this.his()} first professional game.`,
					`${debut.name} is in the starting five for ${this.his()} debut.`,
					`Debut night for ${debut.name}, and ${this.he()} is starting.`,
					`${debut.name} starts ${this.his()} first career game.`,
				])!,
			);
			this.calls.push({ idx: env.idx, pid: debut.pid, kind: "debut" });
		}
		for (const p of starters) {
			if (this.isDebut(p.pid)) {
				this.debuted.add(p.pid);
			}
		}
		const back = starters.find((p) => this.returns.has(p.pid));
		if (back && bits.length < 2) {
			const line = this.returnLine(rng, back, true);
			if (line) {
				bits.push(line);
				this.calls.push({ idx: env.idx, pid: back.pid, kind: "returns" });
			}
		}
		if (bits.length < 2) {
			const former = starters.find((p) => this.x(p.pid, "former") === 1);
			if (former) {
				const o: 0 | 1 = former.t === 0 ? 1 : 0;
				const atHome = o === 0 && !g?.neutral && g !== undefined;
				const line = this.pick(
					rng,
					atHome
						? [
								`${former.name} is back in the building where ${this.he()} used to play, this time in the visitors' uniform.`,
								`A return for ${former.name}: ${this.he()} used to call this arena home.`,
								`${former.name} is back where ${this.he()} used to play, wearing the other jersey.`,
								`Familiar building for ${former.name}, who used to play here.`,
								`${former.name} returns to ${this.his()} old arena tonight.`,
								`The fans here know ${former.name}: ${this.he()} used to play for them.`,
							]
						: [
								`${former.name} faces ${env.the(o)}, ${this.his()} former team.`,
								`Some history here: ${former.name} used to play for ${env.the(o)}.`,
								`${former.name} gets a look at ${this.his()} old team tonight.`,
								`${former.name} sees ${this.his()} former team across the floor.`,
								`A reunion of sorts: ${former.name} used to suit up for ${env.the(o)}.`,
								`${former.name} goes up against ${env.the(o)}, where ${this.he()} used to play.`,
							],
				);
				if (line) {
					bits.push(line);
					this.said.add(`former${former.pid}`);
					this.calls.push({ idx: env.idx, pid: former.pid, kind: "former" });
				}
			}
		}
		if (bits.length < 2 && this.playoffs) {
			const star = starters.find(
				(p) =>
					(this.x(p.pid, "bigGame") ?? 0) >= 75 &&
					!this.said.has(`former${p.pid}`),
			);
			if (star) {
				bits.push(
					this.pick(rng, [
						`${star.name} has a reputation for rising to the occasion in games like this.`,
						`Playoff basketball, and ${star.name} tends to like the big stage.`,
						`${star.name} has been at ${this.his()} best in games like this.`,
						`Big games tend to bring out the best in ${star.name}.`,
						`${star.name} has a reputation as a big-game player.`,
						`Watch ${star.name}: ${this.he()} has a way of showing up in the playoffs.`,
					])!,
				);
				this.calls.push({ idx: env.idx, pid: star.pid, kind: "bigGame" });
			}
		}
		if (bits.length < 2 && this.systems) {
			const t: 0 | 1 = rng.random() < 0.5 ? 0 : 1;
			const s = this.systems[t];
			const o: 0 | 1 = t === 0 ? 1 : 0;
			const so = this.systems[o];
			bits.push(
				rng.pick([
					`${cap(env.the(t))} ${rng.pick(OFFENSE_PHRASES[s.off])}; ${env.the(o)} ${rng.pick(DEFENSE_PHRASES[so.def])}.`,
					`On the other end, ${env.the(o)} ${rng.pick(OFFENSE_PHRASES[so.off])}, and ${env.the(t)} ${rng.pick(DEFENSE_PHRASES[s.def])}.`,
					`Styles to watch: ${env.the(t)} ${rng.pick(OFFENSE_PHRASES[s.off])}, and ${env.the(o)} ${rng.pick(DEFENSE_PHRASES[so.def])}.`,
					`${cap(env.the(o))} ${rng.pick(DEFENSE_PHRASES[so.def])}; ${env.the(t)} ${rng.pick(OFFENSE_PHRASES[s.off])}.`,
					`The matchup of systems: ${env.the(t)} ${rng.pick(OFFENSE_PHRASES[s.off])}, ${env.the(o)} ${rng.pick(DEFENSE_PHRASES[so.def])}.`,
				]),
			);
			this.calls.push({ idx: env.idx, kind: "system" });
		}
		if (bits.length > 0) {
			env.res.note = [env.res.note, ...bits].filter(Boolean).join(" ");
		}
	}

	// Coaching systems: a play that is what a team's system is about (at most 3 a game)
	private onSystemPlay(rng: Rng, env: StoryEnv) {
		const sys = this.systems;
		const tRaw: unknown = env.ev.t;
		if (!sys || (tRaw !== 0 && tRaw !== 1) || this.systemNotes >= 3) {
			return;
		}
		const t: 0 | 1 = tRaw;
		if (!this.room(env.idx, undefined) || rng.random() > 0.25) {
			return;
		}
		const o: 0 | 1 = t === 0 ? 1 : 0;
		const type: string = env.ev.type;
		const team = cap(env.the(t));
		let lines: string[] | undefined;
		if (type === "stl" && (sys[t].def === "press" || sys[t].def === "blitz")) {
			lines =
				sys[t].def === "press"
					? [
							`The full-court press forces another one for ${env.the(t)}.`,
							`${team}' pressure pays off again.`,
							`${team} pick it up full court, and it works.`,
							`The press forces a mistake.`,
							`Pressure the length of the floor gets ${env.the(t)} the ball back.`,
							`${team} press, and it pays off again.`,
						]
					: [
							`${team} trap the ball handler and it pays off.`,
							`The blitz on the pick-and-roll gets ${env.the(t)} a turnover.`,
							`${team} jump the ball handler, and it pays off.`,
							`Two on the ball, and ${env.the(t)} come away with it.`,
							`The trap works again for ${env.the(t)}.`,
							`${team} get it back with the trap.`,
						];
		} else if (
			(type === "tp" || type === "tpAndOne") &&
			(sys[o].def === "packPaint" || sys[o].def === "zone")
		) {
			lines = [
				`That's the shot ${env.the(o)} are giving up, and ${env.the(t)} are taking it.`,
				`${cap(env.the(o))} pack it in, so the three is there.`,
				`${cap(env.the(o))} are daring them to shoot, and ${env.the(t)} oblige.`,
				`The paint is packed, so ${env.the(t)} take the open three.`,
				`${cap(env.the(o))} stay home in the lane, and the three goes in.`,
				`That's the cost of packing the paint: an open three for ${env.the(t)}.`,
			];
		} else if (
			(type === "tp" || type === "tpAndOne") &&
			(sys[t].off === "paceSpace" || sys[t].off === "sevenSeconds")
		) {
			lines = [
				`Spacing and shooting: that's how ${env.the(t)} want to play.`,
				`Another three for ${env.the(t)}, right out of the system.`,
				`Pace and space for ${env.the(t)}: the three is the shot they want.`,
				`${team} let it fly again, just how they draw it up.`,
				`That's ${env.the(t)} basketball: spread it out and shoot.`,
				`${team} live by the three, and that one went in.`,
			];
		} else if (
			(type === "fgLowPost" || type === "fgLowPostAndOne") &&
			sys[o].def === "switch"
		) {
			lines = [
				`${cap(env.the(o))} switch, and ${env.the(t)} go right at the mismatch inside.`,
				`Hunting the mismatch after the switch, and it works.`,
				`${cap(env.the(o))} switch it, and ${env.the(t)} punish it on the block.`,
				`A switch, a smaller defender, and an easy one inside for ${env.the(t)}.`,
				`${team} find the switch and go to the post.`,
				`Switching everything has a cost: that one inside.`,
			];
		} else if (
			(type === "fgLowPost" || type === "fgLowPostAndOne") &&
			sys[t].off === "post"
		) {
			lines = [
				`${team} go inside, like they always do.`,
				`Through the post again for ${env.the(t)}.`,
				`${team} pound it inside again.`,
				`Inside-out basketball from ${env.the(t)}, and it works again.`,
				`${team} keep feeding the post, and it keeps paying off.`,
				`Another one on the block for ${env.the(t)}.`,
			];
		} else if (
			(type === "fgMidRange" || type === "fgMidRangeAndOne") &&
			sys[o].def === "drop"
		) {
			lines = [
				`${cap(env.the(o))} drop back, and the pull-up is open.`,
				`That's the mid-range jumper drop coverage concedes.`,
				`${cap(env.the(o))} drop their big, and the jumper is there.`,
				`The big stays back, and the pull-up goes down.`,
				`Drop coverage gives up that shot, and ${env.the(t)} take it.`,
				`${cap(env.the(o))} protect the rim and concede the jumper.`,
			];
		}
		if (lines && this.record(env, "system", undefined, this.pick(rng, lines))) {
			this.systemNotes += 1;
		}
	}

	private standingLine(
		rng: Rng,
		env: StoryEnv,
		teams: [TeamStanding, TeamStanding],
	): string | undefined {
		const lines: string[] = [];
		for (const t of [0, 1] as const) {
			const s = teams[t];
			const team = cap(env.the(t));
			if (s.streak >= 3) {
				lines.push(
					rng.pick([
						`${team} come in on a ${s.streak}-game winning streak.`,
						`${team} have won ${s.streak} straight.`,
						`${team} are winners of ${s.streak} in a row.`,
						`${team} have rattled off ${s.streak} straight wins.`,
						`${team} haven't lost in ${s.streak} games.`,
						`${s.streak} wins in a row for ${team} coming in.`,
					]),
				);
			} else if (s.streak <= -3) {
				lines.push(
					rng.pick([
						`${team} have dropped ${-s.streak} straight.`,
						`${team} come in having lost ${-s.streak} in a row.`,
						`${team} are looking to snap a ${-s.streak}-game skid.`,
						`${team} haven't won in ${-s.streak} games.`,
						`${-s.streak} straight losses for ${team} coming in.`,
						`${team} need a win badly: ${-s.streak} losses in a row.`,
					]),
				);
			}
		}
		const gp = (s: TeamStanding) => s.won + s.lost;
		if (gp(teams[0]) >= 10 && gp(teams[1]) >= 10 && teams[0].numTeams >= 6) {
			const [a, b] = teams;
			if (a.rank <= 3 && b.rank <= 3) {
				lines.push(
					rng.pick([
						"Two of the league's top three teams by record meet tonight.",
						"A meeting of two of the three best records in the league.",
						"Two of the league's best teams by record go at it tonight.",
						"A heavyweight matchup: two of the top three records.",
						"Two teams at the top of the standings meet tonight.",
						"Top-three records on both sides tonight.",
					]),
				);
			} else {
				for (const t of [0, 1] as const) {
					const s = teams[t];
					if (s.rank === 1) {
						lines.push(
							rng.pick([
								`${cap(env.the(t))} sit atop the league standings.`,
								`Nobody in the league has a better record than ${env.the(t)}.`,
								`${cap(env.the(t))} have the league's best record.`,
								`The best record in the league belongs to ${env.the(t)}.`,
								`${cap(env.the(t))} come in at the top of the standings.`,
								`First place in the league: ${env.the(t)}.`,
							]),
						);
						break;
					}
					if (s.rank === s.numTeams) {
						lines.push(
							rng.pick([
								`${cap(env.the(t))} come in at the bottom of the league standings.`,
								`Nobody in the league has a worse record than ${env.the(t)}.`,
								`${cap(env.the(t))} have the league's worst record.`,
								`${cap(env.the(t))} are last in the league standings.`,
								`It has been a long season for ${env.the(t)}, at the bottom of the standings.`,
								`The league's worst record belongs to ${env.the(t)}.`,
							]),
						);
						break;
					}
				}
			}
		}
		return lines.length > 0 ? lines.slice(0, 2).join(" ") : undefined;
	}

	// "X returns tonight after missing 12 games with an ankle injury" (once a player)
	private returnLine(rng: Rng, p: FPlayer, start: boolean) {
		const r = this.returns.get(p.pid);
		if (!r || this.returnSaid.has(p.pid)) {
			return undefined;
		}
		this.returnSaid.add(p.pid);
		const games = `${r.missed} ${r.missed === 1 ? "game" : "games"}`;
		const what = this.female ? r.what.replace(" his ", " her ") : r.what;
		const long = r.missed >= 15;
		return rng.pick(
			start
				? [
						`${p.name} returns tonight after missing ${games} with ${what}, and ${this.he()} starts.`,
						`${p.name} is back in the starting lineup after ${games} out with ${what}.`,
						`Welcome back, ${p.name}: ${games} missed with ${what}, and ${this.he()}'s starting tonight.`,
						long
							? `A long road back for ${p.name}, out ${games} with ${what}; ${this.he()} starts tonight.`
							: `${p.name} has missed the last ${games} with ${what}, but ${this.he()}'s back and starting.`,
					]
				: [
						`${p.name} checks in for the first time since missing ${games} with ${what}.`,
						`${p.name} is back on the floor after ${games} out with ${what}.`,
						`First action in ${games} for ${p.name}, back from ${what}.`,
						long
							? `${p.name} returns from ${what} after ${games} out, and the crowd notices.`
							: `${p.name}, out the last ${games} with ${what}, gets back on the court.`,
					],
		);
	}

	private isDebut(pid: number) {
		const c = this.careers.get(pid);
		return !!c && c.complete && c.rookie && c.gp === 0 && !this.playoffs;
	}

	// ---- substitutions: a debut off the bench, garbage time ----
	private onSub(rng: Rng, env: StoryEnv) {
		const ev = env.ev;
		const t: 0 | 1 = ev.t;
		const on: number[] = ev.pids ?? [];
		if (this.garbage) {
			for (const pid of on) {
				this.garbageSubs.add(pid);
			}
		}
		const back = on.find(
			(pid) => this.returns.has(pid) && !this.returnSaid.has(pid),
		);
		if (back !== undefined) {
			this.record(
				env,
				"returns",
				back,
				this.returnLine(rng, env.pl(back), false),
			);
			return;
		}
		const debut = on.find((pid) => this.isDebut(pid) && !this.debuted.has(pid));
		if (debut !== undefined) {
			this.debuted.add(debut);
			const p = env.pl(debut);
			this.record(
				env,
				"debut",
				debut,
				this.pick(rng, [
					`${p.name} checks in for ${this.his()} professional debut.`,
					`First career minutes for ${p.name}.`,
					`${p.name} gets into ${this.his()} first professional game.`,
					`${p.name} makes ${this.his()} debut.`,
					`${p.name} comes off the bench for ${this.his()} first career minutes.`,
					`Here comes ${p.name}, making ${this.his()} debut.`,
				]),
			);
			return;
		}
		// garbage time: the last period of regulation, 6 minutes or less, a lead of 25 or more, and the leading team going to its bench
		const margin = env.score[t] - env.score[t === 0 ? 1 : 0];
		if (
			!this.garbage &&
			env.period === env.numPeriods &&
			env.clock !== undefined &&
			env.clock <= 360 &&
			margin >= 25 &&
			on.length >= 2
		) {
			this.garbage = true;
			for (const pid of on) {
				this.garbageSubs.add(pid);
			}
			this.record(
				env,
				"garbage",
				undefined,
				this.pick(rng, [
					`Garbage time: ${env.the(t)} empty the bench with a ${margin}-point lead.`,
					`With this one decided, ${env.the(t)} send in the reserves.`,
					`The starters can grab a towel; ${env.the(t)} are up ${margin}.`,
					`Mop-up duty begins for ${env.the(t)}, up ${margin}.`,
					`Up ${margin}, ${env.the(t)} go to the end of the bench.`,
					`${cap(env.the(t))} pull their starters with ${aNum(margin)} ${margin}-point lead.`,
				]),
			);
		}
	}

	// ---- made shots ----
	private onMade(rng: Rng, env: StoryEnv) {
		const ev = env.ev;
		const pid: number = ev.pid;
		const p = env.pl(pid);
		const res = env.res;
		const tags = res.tags ?? [];
		const shot = res.shot ?? "";
		const three = ev.type === "tp" || ev.type === "tpAndOne";
		const pts = env.stat(pid)?.pts ?? 0;
		const finalPeriod = this.late(env);
		const close = Math.abs(env.score[0] - env.score[1]) <= 4;

		// (the once-a-game calls first: they skip the spacing)
		// a streaky shooter (Consistency trait 30 or lower) on a hot night: 15+ points by halftime, or 4+ threes
		const cons = this.x(pid, "consistency");
		if (
			cons !== undefined &&
			cons <= 30 &&
			!this.said.has(`streaky${pid}`) &&
			((pts >= 15 && env.period <= Math.floor(env.numPeriods / 2)) ||
				(three && (env.stat(pid) as any)?.tp >= 4))
		) {
			if (
				this.record(
					env,
					"streaky",
					pid,
					this.pick(rng, [
						`${p.name} can run hot and cold, and tonight ${this.he()}'s hot.`,
						`When ${p.name} gets going, look out: a streaky shooter on one of ${this.his()} good nights.`,
						`${p.name} is a streaky scorer, and this is one of the streaks.`,
						`The streaky ${p.name} has found it tonight.`,
						`${p.name} is in one of those moods where everything goes in.`,
						`Hot and cold is ${p.name}'s reputation; tonight it's all hot.`,
					]),
					`streaky${pid}`,
				)
			) {
				return;
			}
		}
		// his first basket back from an injury
		if (
			this.returnSaid.has(pid) &&
			!this.returnScored.has(pid) &&
			!this.debuted.has(pid)
		) {
			this.returnScored.add(pid);
			const r = this.returns.get(pid)!;
			if (
				this.record(
					env,
					"returnsScores",
					pid,
					this.pick(rng, [
						`${p.name}'s first basket since coming back.`,
						`And ${p.name} is on the board in ${this.his()} first game back.`,
						`First points for ${p.name} after ${r.missed} ${r.missed === 1 ? "game" : "games"} out.`,
						`${p.name} gets one to go in his return.`.replace(
							" his ",
							` ${this.his()} `,
						),
						`Good to see: ${p.name} scores in ${this.his()} first game back.`,
						`${p.name} gets that first one back out of the way.`,
						`The first bucket back for ${p.name}.`,
					]),
				)
			) {
				return;
			}
		}
		// making his old team pay
		if (
			this.x(pid, "former") === 1 &&
			finalPeriod &&
			pts >= 20 &&
			!this.said.has(`pays${pid}`)
		) {
			const o: 0 | 1 = p.t === 0 ? 1 : 0;
			if (
				this.record(
					env,
					"formerPays",
					pid,
					this.pick(rng, [
						`${p.name} is making ${this.his()} old team pay: ${pts} points against ${env.the(o)}.`,
						`${pts} for ${p.name} against ${this.his()} former team.`,
						`${p.name} has ${pts} against the team that let ${this.female ? "her" : "him"} go.`,
						`${pts} points for ${p.name}, and ${this.his()} old team is feeling it.`,
						`${p.name} is enjoying this one against ${env.the(o)}: ${pts} points.`,
						`Revenge game? ${p.name} has ${pts} against ${this.his()} old team.`,
					]),
					`pays${pid}`,
				)
			) {
				return;
			}
		}
		// a big-game player in the playoffs
		if (
			this.playoffs &&
			(this.x(pid, "bigGame") ?? 0) >= 75 &&
			(pts === 25 || pts === 26 || pts >= 30) &&
			!this.said.has(`big${pid}`)
		) {
			if (
				this.record(
					env,
					"bigGame",
					pid,
					this.pick(rng, [
						`Big stage, big numbers: ${p.name} has ${pts}.`,
						`This is the time of year ${p.name} lives for. ${pts} points now.`,
						`${p.name} has ${pts}, and ${this.he()} is known for nights like this in the playoffs.`,
						`${pts} points for ${p.name} on the big stage.`,
						`${p.name} rises to the moment again: ${pts} points.`,
						`Playoff ${p.name} is here: ${pts} points.`,
					]),
					`big${pid}`,
				)
			) {
				return;
			}
		}
		// a closer: the final period, under two minutes, a close game
		if (
			finalPeriod &&
			env.clock !== undefined &&
			env.clock <= 120 &&
			close &&
			(this.x(pid, "clutch") ?? 0) >= 75 &&
			!this.said.has(`closer${pid}`)
		) {
			if (
				this.record(
					env,
					"closer",
					pid,
					this.pick(rng, [
						`${p.name} wants the ball at this time of night, and it shows.`,
						`Give it to the closer: ${p.name} delivers again.`,
						`${p.name} has always lived for moments like this.`,
						`Late and close, and ${p.name} wants it.`,
						`${p.name} comes through when it matters, again.`,
						`The closer does it again: ${p.name}.`,
					]),
					`closer${pid}`,
				)
			) {
				return;
			}
		}
		// the bench mob: a reserve sent in for garbage time scores
		if (
			this.garbage &&
			this.garbageSubs.has(pid) &&
			(three || /dunk/.test(shot)) &&
			!this.said.has("benchMob")
		) {
			if (
				this.record(
					env,
					"benchMob",
					pid,
					this.pick(rng, [
						"The bench is on its feet for that one.",
						`The reserves on the bench go wild for ${p.name}.`,
						`Towels are waving on the bench for ${p.name}.`,
						`${p.name} has the whole bench up.`,
						`The end of the bench loves that one from ${p.name}.`,
						`${poss(p.name)} teammates on the bench are out of their seats.`,
					]),
					"benchMob",
				)
			) {
				return;
			}
		}

		if (!this.room(env.idx, pid)) {
			return;
		}
		if (this.onBadgeShot(rng, env, p, three, tags, shot)) {
			return;
		}
		// a ball-secure passer: lots of assists, no turnovers, late
		const astPid: number | undefined = ev.pidAst;
		if (astPid !== undefined && finalPeriod) {
			const a = env.stat(astPid);
			if (
				a &&
				a.ast >= 7 &&
				a.tov === 0 &&
				(this.x(astPid, "bsc") ?? 0) >= 65 &&
				!this.said.has(`secure${astPid}`) &&
				rng.random() < 0.6
			) {
				const ap = env.pl(astPid);
				this.record(
					env,
					"secure",
					astPid,
					this.pick(rng, [
						`${a.ast} assists for ${ap.name}, and not a single turnover.`,
						`${ap.name} has ${a.ast} assists without a turnover. That's how you take care of the ball.`,
						`${poss(ap.name)} handle: ${a.ast} assists, zero giveaways.`,
						`${ap.name} is running the show: ${a.ast} assists, no turnovers.`,
						`Clean as can be for ${ap.name}: ${a.ast} assists and no turnovers.`,
						`${a.ast} assists and zero turnovers for ${ap.name}. Careful with the ball all night.`,
					]),
					`secure${astPid}`,
				);
				return;
			}
		}
		// catch-and-shoot or off the dribble
		const jumper =
			three || ev.type === "fgMidRange" || ev.type === "fgMidRangeAndOne";
		if (
			jumper &&
			tags.includes("assisted") &&
			(this.x(pid, "csh") ?? 0) >= 70 &&
			rng.random() < 0.22
		) {
			this.record(
				env,
				"catchShoot",
				pid,
				this.pick(rng, [
					`Catch and shoot: that's ${p.name}'s bread and butter.`,
					`${p.name} doesn't need a dribble. Catch, rise, splash.`,
					`Feet set before the ball arrives; ${p.name} is one of the purest spot-up shooters around.`,
					`Find ${p.name} on the catch and it's money.`,
					`One of the best catch-and-shoot players in the league, and ${this.he()} shows why.`,
					`Catch, shoot, score: ${p.name} at ${this.his()} best.`,
				]),
			);
			return;
		}
		if (
			jumper &&
			!tags.includes("assisted") &&
			(PULL_UP_SHOTS.has(shot) || (shot === "jumper" && !ev.pidAst)) &&
			(this.x(pid, "dsh") ?? 0) >= 70 &&
			rng.random() < 0.25
		) {
			this.record(
				env,
				"pullUp",
				pid,
				this.pick(rng, [
					`${p.name} can get that jumper off the dribble any time ${this.he()} wants.`,
					`Shot creation: ${p.name} makes it look easy off the bounce.`,
					`Nobody had to set that up for ${p.name}. Off the dribble, all ${this.his()} own.`,
					`${p.name} is as dangerous off the dribble as anyone.`,
					`${p.name} creates ${this.his()} own shot again.`,
					`Off the bounce and in: that's ${p.name}.`,
				]),
			);
			return;
		}
		// a motor that still runs: a break or a putback in the last period
		if (
			finalPeriod &&
			(this.x(pid, "motor") ?? 0) >= 75 &&
			(tags.includes("transition") ||
				ev.type.startsWith("fgPutBack") ||
				ev.type.startsWith("fgTipIn")) &&
			rng.random() < 0.5
		) {
			this.record(
				env,
				"motor",
				pid,
				this.pick(rng, [
					`${p.name} is still running hard this late. That motor never stops.`,
					`Fresh legs? No, that's just ${p.name}. Still going full speed.`,
					`Late in the game and ${p.name} is still outworking everyone.`,
					`${p.name} has not slowed down all night.`,
					`That's effort: ${p.name} is still going hard.`,
					`${p.name} keeps running, and it keeps paying off.`,
				]),
			);
		}
	}

	// 2K badges (only the tiers the user can see, sent with the ratings), named when the play is what the badge is about: a deep three
	// (the line itself says how deep) for Limitless Range, an unassisted pull-up three for Deadeye. Once a game each, and only now and then
	private onBadgeShot(
		rng: Rng,
		env: StoryEnv,
		p: FPlayer,
		three: boolean,
		tags: readonly string[],
		shot: string,
	) {
		if (!three) {
			return false;
		}
		const text = env.res.text ?? "";
		if (
			(shot === "deep-three" || shot === "logo-three") &&
			(this.x(p.pid, "btLim") ?? 0) >= 1 &&
			!this.said.has(`btLim${p.pid}`) &&
			rng.random() < 0.5
		) {
			const feet = /\b(\d{2}) feet\b/.exec(text)?.[1];
			return this.record(
				env,
				"badge",
				p.pid,
				this.pick(
					rng,
					feet
						? [
								`Limitless Range from ${feet} feet.`,
								`${feet} feet is nothing for ${p.name}: Limitless Range.`,
							]
						: shot === "logo-three"
							? [
									`From the logo. That's Limitless Range.`,
									`Limitless Range: ${p.name} can hit from the logo.`,
								]
							: [
									`Limitless Range: no distance is too far for ${p.name}.`,
									`That's the Limitless Range badge at work.`,
								],
				),
				`btLim${p.pid}`,
			);
		}
		if (
			PULL_UP_SHOTS.has(shot) &&
			!tags.includes("assisted") &&
			(this.x(p.pid, "btDead") ?? 0) >= 1 &&
			!this.said.has(`btDead${p.pid}`) &&
			rng.random() < 0.4
		) {
			return this.record(
				env,
				"badge",
				p.pid,
				this.pick(rng, [
					`${p.name} is a Deadeye off the dribble.`,
					`That's the Deadeye in ${p.name}: off the bounce, no hesitation.`,
					`Deadeye shooting from ${p.name}, off the dribble.`,
					`${p.name} lives up to the Deadeye badge.`,
					`The Deadeye strikes off the bounce: ${p.name}.`,
					`Contest it or not, ${p.name} is a Deadeye off the dribble.`,
				]),
				`btDead${p.pid}`,
			);
		}
		return false;
	}

	// ---- defense ----
	private onBlock(rng: Rng, env: StoryEnv) {
		const blocker: number = env.ev.pid;
		const type0: string = env.ev.type;
		// (counted whether or not there is room to say anything)
		const rimBlock =
			type0 === "blkAtRim" || type0 === "blkTipIn" || type0 === "blkPutBack";
		const rimBlocks = (this.rimBlocks.get(blocker) ?? 0) + (rimBlock ? 1 : 0);
		this.rimBlocks.set(blocker, rimBlocks);
		if (!this.room(env.idx, blocker)) {
			return;
		}
		const b = env.pl(blocker);
		// the Rim Protector badge: his second block at the rim, then maybe one more later
		if (
			rimBlock &&
			rimBlocks >= 2 &&
			(this.x(blocker, "btRim") ?? 0) >= 1 &&
			!this.said.has(`btRim${blocker}:${rimBlocks >= 4 ? 2 : 1}`) &&
			rng.random() < 0.5
		) {
			const again = rimBlocks >= 4;
			this.record(
				env,
				"badge",
				blocker,
				this.pick(
					rng,
					again
						? [
								`${rimBlocks} blocks at the rim for ${b.name}. The Rim Protector is having a night.`,
								`Another one at the rim: ${b.name} lives up to the Rim Protector badge.`,
							]
						: [
								`The Rim Protector strikes again.`,
								`${b.name}, Rim Protector, turns away another one at the rim.`,
							],
				),
				`btRim${blocker}:${again ? 2 : 1}`,
			);
			return;
		}
		const shooter =
			env.pendingShooter === undefined ? undefined : env.pl(env.pendingShooter);
		const type: string = env.ev.type;
		const jumper = type === "blkMidRange" || type === "blkTp";
		// a guard switched onto a big and won
		if (
			shooter &&
			isGuard(b) &&
			isBig(shooter) &&
			(this.x(blocker, "defensiveVersatility") ?? 0) >= 70 &&
			rng.random() < 0.6
		) {
			this.record(
				env,
				"switch",
				blocker,
				this.pick(rng, [
					`${b.name} switched onto the big man and held ${this.his()} ground.`,
					`Mismatch? Not for ${b.name}, who can guard anybody.`,
					`${b.name} gives up inches on the switch and still gets the stop.`,
					`${b.name} holds up against the bigger man.`,
					`${b.name} can guard anyone on the floor, and ${this.he()} just proved it.`,
					`Smaller, but ${b.name} doesn't give an inch.`,
				]),
			);
			return;
		}
		if (!jumper && (this.x(blocker, "idef") ?? 0) >= 72 && rng.random() < 0.3) {
			this.record(
				env,
				"wall",
				blocker,
				this.pick(rng, [
					`${b.name} is a wall in there.`,
					`Nothing comes easy at the rim with ${b.name} around.`,
					`${b.name} owns the paint tonight.`,
					`Think twice before going at ${b.name}.`,
					`${b.name} is protecting the rim like it's ${this.his()} own.`,
					`The paint is closed with ${b.name} in there.`,
				]),
			);
			return;
		}
		if ((this.x(blocker, "wng") ?? 0) >= 72 && rng.random() < 0.3) {
			this.record(
				env,
				"length",
				blocker,
				this.pick(rng, [
					`That wingspan: ${b.name} gets a piece of a shot that looked clean.`,
					`${poss(b.name)} long arms come out of nowhere.`,
					`Length kills. ${b.name} recovers and still gets there.`,
					`${b.name} gets there with those long arms.`,
					`Those arms let ${b.name} contest shots most can't.`,
					`${poss(b.name)} reach gets a piece of that one.`,
				]),
			);
			return;
		}
		if (jumper && (this.x(blocker, "pdef") ?? 0) >= 72 && rng.random() < 0.3) {
			this.record(
				env,
				"lockdown",
				blocker,
				this.pick(rng, [
					`${b.name} is a lockdown defender, and ${this.he()} stayed glued to ${this.his()} man.`,
					`Perimeter defense of the highest order from ${b.name}.`,
					`${b.name} stays in front and gets a hand on it.`,
					`On-ball defense from ${b.name}: right there on the shot.`,
					`${b.name} smothers the jumper.`,
					`${b.name} takes away the jumper with a perfect contest.`,
				]),
			);
		}
	}

	private onSteal(rng: Rng, env: StoryEnv) {
		const pid: number = env.ev.pid;
		if (!this.room(env.idx, pid)) {
			return;
		}
		const p = env.pl(pid);
		if ((this.x(pid, "pdef") ?? 0) >= 72 && rng.random() < 0.3) {
			this.record(
				env,
				"lockdown",
				pid,
				this.pick(rng, [
					`${p.name} is a lockdown defender, and ${this.he()} makes ${this.his()} man pay.`,
					`On-ball pressure from ${p.name}; ball handlers hate seeing ${this.female ? "her" : "him"}.`,
					`${p.name} hounds the ball handler into a mistake.`,
					`${p.name} picks up full and takes it away.`,
					`Lockdown defense from ${p.name} forces that one.`,
					`${p.name} smothers the dribble and comes away with it.`,
				]),
			);
			return;
		}
		if ((this.x(pid, "wng") ?? 0) >= 72 && rng.random() < 0.3) {
			this.record(
				env,
				"length",
				pid,
				this.pick(rng, [
					`${poss(p.name)} long arms get into the passing lane.`,
					`That wingspan takes away the passing lane.`,
					`${p.name} gets a fingertip on it; those arms go on forever.`,
					`Long arms, quick hands: ${p.name} gets it.`,
					`${poss(p.name)} reach takes it away.`,
					`${p.name} uses every inch of that wingspan.`,
				]),
			);
			return;
		}
		if (
			this.late(env) &&
			(this.x(pid, "motor") ?? 0) >= 75 &&
			rng.random() < 0.35
		) {
			this.record(
				env,
				"motor",
				pid,
				this.pick(rng, [
					`${p.name} is still flying around this late in the game.`,
					`Relentless: ${p.name} hasn't taken a play off.`,
					`${p.name} is everywhere, even this late.`,
					`Still hustling: ${p.name} gets another one.`,
					`The motor is still going for ${p.name}.`,
					`Late in the game, ${p.name} is still active on defense.`,
				]),
			);
		}
	}

	private onOrb(rng: Rng, env: StoryEnv) {
		const pid: number = env.ev.pid;
		const n = (this.orb.get(pid) ?? 0) + 1;
		this.orb.set(pid, n);
		if (
			n < 3 ||
			(this.x(pid, "oreb") ?? 0) < 68 ||
			!this.room(env.idx, pid) ||
			this.said.has(`orb${pid}:${n}`) ||
			rng.random() >= 0.45
		) {
			return;
		}
		const p = env.pl(pid);
		const ord = n === 3 ? "3rd" : `${n}th`;
		this.record(
			env,
			"oreb",
			pid,
			this.pick(rng, [
				`That's ${poss(p.name)} ${ord} offensive rebound. ${cap(this.he())} crashes every time.`,
				`${p.name} keeps crashing the offensive glass: ${n} offensive boards now.`,
				`${n} offensive rebounds for ${p.name}. Somebody has to put a body on ${this.female ? "her" : "him"}.`,
				`Another one off the offensive glass for ${p.name}, ${this.his()} ${ord}.`,
				`${p.name} is living on the offensive glass: ${n} tonight.`,
				`${n} offensive boards for ${p.name}, who never stops crashing.`,
			]),
			`orb${pid}:${n}`,
		);
	}

	// ---- leadership ----
	private leaderOf(t: 0 | 1, env: StoryEnv) {
		return env
			.floor(t)
			.filter((p) => (this.x(p.pid, "leadership") ?? 0) >= 75)
			.sort(
				(a, b) =>
					(this.x(b.pid, "leadership") ?? 0) -
						(this.x(a.pid, "leadership") ?? 0) || a.pid - b.pid,
			)[0];
	}

	private onTimeout(rng: Rng, env: StoryEnv) {
		const t: 0 | 1 = env.ev.t;
		const o: 0 | 1 = t === 0 ? 1 : 0;
		if (env.run.t !== o || env.run.S < 8 || this.said.has(`leader${t}`)) {
			return;
		}
		const p = this.leaderOf(t, env);
		if (!p) {
			return;
		}
		const age = this.careers.get(p.pid)?.age;
		const who =
			age !== undefined && age >= 30 ? `the veteran ${p.name}` : p.name;
		this.record(
			env,
			"leader",
			p.pid,
			this.pick(rng, [
				`${cap(who)} gathers everyone on the way to the bench.`,
				`${cap(who)} is doing the talking in the huddle before the coach gets there.`,
				`You can see ${who} rallying the group.`,
				`${cap(who)} has a word for the group on the way to the bench.`,
				`${cap(who)} claps the guys together.`,
				`${cap(who)} is talking to everyone as they come off.`,
			]),
			`leader${t}`,
		);
	}

	private onPeriod(rng: Rng, env: StoryEnv) {
		// the last period of a close game: a leader on the floor (the five who start it are not known yet; those who ended the last one are)
		if (
			env.ev.type !== "period" ||
			env.period !== env.numPeriods ||
			Math.abs(env.score[0] - env.score[1]) > 6
		) {
			return;
		}
		for (const t of rng.random() < 0.5
			? ([0, 1] as const)
			: ([1, 0] as const)) {
			if (this.said.has(`leader${t}`)) {
				continue;
			}
			const p = this.leaderOf(t, env);
			if (p && rng.random() < 0.6) {
				this.record(
					env,
					"leader",
					p.pid,
					this.pick(rng, [
						`${p.name} pulls ${this.his()} teammates together before the final period. ${cap(this.he())} has been here before.`,
						`${p.name}, the voice of that locker room, has the group huddled up.`,
						`${p.name} has a few words for the group before the final period.`,
						`${p.name} gets everyone together before the last period.`,
						`The leader, ${p.name}, is the one talking in the huddle.`,
						`${p.name} pulls the group in close before the final period.`,
					]),
					`leader${t}`,
				);
				return;
			}
		}
	}
}
