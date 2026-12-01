// The seventh content round (docs/pbp-ideas.md): matchup storylines from the defender on each shot (locked up, torched, a defender's stops
// in a row, a guard going at a big again, two defenders sent at a hot star), hustle tallies, the coach's rotation, rest nights, career
// milestones within reach, where a team stands late in the season (clinched, eliminated), the home crowd by the team's hype, a series
// one stop from ending, and broadcast stat graphics ("He's 5-for-6 at the rim tonight"). Like the rest of the layer it only words what
// happened, with its own seeded generator: never a game result. The season context comes with the game (worker/util/pbpGameContext.ts,
// marker 9104, stored with the play-by-play); a game stored before it has none, and those lines just don't come up.
import { Rng } from "./rng.ts";
import { pickV } from "./variety.ts";
import { cap, type FPlayer } from "./types.ts";
import type { ShotKind } from "./calls.ts";
import { nextCareerMilestone, parseCareer } from "./career.ts";
import type { Stakes } from "./story.ts";
import { numWord } from "./content4.ts";

const STREAM = 7_700_000;

// ---- the season context: after the game context's other markers (pbpGameContext.ts) ----
export const SEASON_MARKER = 9104;
// [team 0 clinch, team 1 clinch (0 nothing, 1 eliminated, 2 play-in, 3 playoffs, 4 a bye, 5 the top seed), team 0 games left, team 1 games
// left, team 0 hype, team 1 hype (0-100), playoff round (1 = first, 0 = not the playoffs), number of playoff rounds]
const SEASON_LENGTH = 8;
export type SeasonContext = {
	clinch: [number, number];
	left: [number, number];
	hype: [number, number];
	round: number;
	numRounds: number;
};

// Each marker the game context can carry, and how many numbers follow it (the returns list says how many it has)
const MARKER_LENGTH: Record<
	number,
	(raw: readonly unknown[], i: number) => number
> = {
	9101: () => 4,
	9102: () => 6,
	9103: (raw, i) => 1 + 3 * Number(raw[i + 1]),
	9104: () => SEASON_LENGTH,
};

export const parseSeasonContext = (raw: unknown): SeasonContext | undefined => {
	if (!Array.isArray(raw)) {
		return undefined;
	}
	let i = 12;
	while (i < raw.length) {
		const m = raw[i];
		const len = typeof m === "number" ? MARKER_LENGTH[m] : undefined;
		if (!len) {
			return undefined;
		}
		const n = len(raw, i);
		if (!Number.isInteger(n) || n < 0) {
			return undefined;
		}
		if (m === SEASON_MARKER) {
			const v = raw.slice(i + 1, i + 1 + SEASON_LENGTH);
			if (
				v.length !== SEASON_LENGTH ||
				!v.every((x) => Number.isInteger(x) && x >= 0 && x <= 1000)
			) {
				return undefined;
			}
			return {
				clinch: [v[0], v[1]],
				left: [v[2], v[3]],
				hype: [v[4], v[5]],
				round: v[6],
				numRounds: v[7],
			};
		}
		i += 1 + n;
	}
	return undefined;
};

export type C7Kind =
	| "lockedUp"
	| "torched"
	| "stops"
	| "hunt"
	| "twoOnStar"
	| "hustle"
	| "rotation"
	| "rest"
	| "milestoneTip"
	| "milestoneNear"
	| "standing"
	| "crowd"
	| "crowdLate"
	| "seriesLate"
	| "graphic";

export type C7Env = {
	idx: number;
	ev: any;
	res: { text?: string; note?: string; shot?: ShotKind };
	pl: (pid: number) => FPlayer;
	floor: (t: 0 | 1) => FPlayer[];
	stat: (
		pid: number,
	) =>
		| {
				pts: number;
				trb: number;
				ast: number;
				tp?: number;
				stl: number;
				blk: number;
		  }
		| undefined;
	the: (t: 0 | 1) => string;
	score: [number, number];
	period: number;
	numPeriods: number;
	clock: number | undefined;
	run: { t: 0 | 1 | undefined; S: number; O: number };
};

const FGA = new Set([
	"fgaAtRim",
	"fgaLowPost",
	"fgaMidRange",
	"fgaTp",
	"fgaTpFake",
	"fgaTipIn",
	"fgaPutBack",
]);

const isBig = (p: FPlayer) => /^(C|FC|PF)$/.test(p.pos);
const isGuard = (p: FPlayer) => /^(PG|SG|G)$/.test(p.pos);

// The groups of shots a stat graphic counts, from the shot's kind (the words picked for it, so a graphic agrees with the lines)
const GRAPHIC_GROUP: Partial<Record<ShotKind, string>> = {
	dunk: "rim",
	layup: "rim",
	"alley-oop": "rim",
	"putback-dunk": "rim",
	"tip-in": "rim",
	putback: "rim",
	"inbound-lob": "rim",
	floater: "floater",
	hook: "post",
	"post-move": "post",
	"corner-three": "corner",
	"pull-up": "pullup",
	"step-back": "pullup",
	"pull-up-three": "pullup",
	"step-back-three": "pullup",
	"catch-and-shoot-three": "catch",
	jumper: "mid",
	fadeaway: "mid",
	"bank-shot": "mid",
};
const GRAPHIC_WHERE: Record<string, string[]> = {
	rim: ["at the rim", "in the restricted area", "around the basket"],
	floater: ["on floaters", "on runners and floaters"],
	post: ["in the post", "on post-ups", "out of the post"],
	corner: ["from the corner", "on corner threes", "from the corners"],
	pullup: ["on pull-ups", "off the dribble", "on shots off the bounce"],
	catch: ["on catch-and-shoot threes", "on spot-up threes"],
	mid: ["from midrange", "from the midrange", "on mid-range jumpers"],
};

const STAT_WORDS = {
	pts: ["point", "points"],
	trb: ["rebound", "rebounds"],
	ast: ["assist", "assists"],
	tp: ["three", "threes"],
} as const;
const fmt = (n: number) => n.toLocaleString("en-US");

export class Content7Notes {
	private gid: number;
	readonly active: boolean;
	private female: boolean;
	private playoffs: boolean;
	private season: SeasonContext | undefined;
	private stakes: Stakes | undefined;
	private homeCourt: boolean;
	// the shot that is up: shooter, defender
	private cur: { pid: number; def?: number; t: 0 | 1 } | undefined;
	// by "def,shooter": the shots in a row he has missed (make: -1 back to 0) and made against him
	private missRun = new Map<string, number>();
	private makeRun = new Map<string, number>();
	// by defender: misses in a row by the men he guards
	private defRun = new Map<number, number>();
	// by "guard,big": times the guard scored with that big on him
	private hunted = new Map<string, number>();
	// hustle: [steals, blocks, charges drawn, loose balls]
	private hustle = new Map<number, [number, number, number, number]>();
	private lastBlk: { t: 0 | 1; idx: number } | undefined;
	// who has been on the floor
	private played = new Set<number>();
	private graphic = new Map<string, [number, number]>();
	private careers = new Map<number, ReturnType<typeof parseCareer>>();
	private rested: number[] = [];
	private said = new Set<string>();
	private lastIdx = -100;
	private count = 0;
	private kindCount = new Map<C7Kind, number>();
	readonly calls: { idx: number; pid?: number; kind: C7Kind }[] = [];

	constructor(
		gid: number,
		players: readonly {
			pid: number;
			t: 0 | 1;
			ratings?: Record<string, number>;
			career?: readonly number[];
		}[],
		opts: {
			female: boolean;
			playoffs: boolean;
			exhibition: boolean;
			neutral: boolean;
			season: SeasonContext | undefined;
			stakes: Stakes | undefined;
		},
	) {
		this.gid = gid;
		this.active = !opts.exhibition;
		this.female = opts.female;
		this.playoffs = opts.playoffs;
		this.season = opts.season;
		this.stakes = opts.stakes;
		this.homeCourt = !opts.neutral;
		for (const p of players) {
			if (p.ratings?.["rst"] === 1) {
				this.rested.push(p.pid);
			}
			if (!opts.playoffs) {
				const c = parseCareer(p.career);
				if (c) {
					this.careers.set(p.pid, c);
				}
			}
		}
	}

	private he() {
		return this.female ? "she" : "he";
	}

	private his() {
		return this.female ? "her" : "his";
	}

	// (spaced out, at most 8 a game, and never on a line that already has two sentences of notes)
	private room(idx: number, kind: C7Kind, max: number, gap = 4, note?: string) {
		return (
			idx - this.lastIdx >= gap &&
			this.count < 8 &&
			(this.kindCount.get(kind) ?? 0) < max &&
			(note ?? "").split(/[.!?](?:\s|$)/).length <= 2
		);
	}

	private add(env: C7Env, kind: C7Kind, pid: number | undefined, line: string) {
		this.lastIdx = env.idx;
		this.count += 1;
		this.kindCount.set(kind, (this.kindCount.get(kind) ?? 0) + 1);
		this.calls.push({ idx: env.idx, pid, kind });
		env.res.note = [env.res.note, line].filter(Boolean).join(" ");
	}

	// Every event, before it is worded (shot attempts are silent)
	observe(ev: any) {
		if (ev && FGA.has(ev.type) && typeof ev.pid === "number") {
			this.cur = {
				pid: ev.pid,
				def: typeof ev.pidDef === "number" ? ev.pidDef : undefined,
				t: ev.t === 1 ? 1 : 0,
			};
		}
	}

	// The note at the opening tip (at most one line of its own; the other storylines have theirs)
	tip(rng: Rng, env: C7Env) {
		const lines: [C7Kind, string][] = [];
		const s = this.season;
		// where a team stands late in the regular season
		if (s && !this.playoffs && s.round === 0) {
			for (const t of [0, 1] as const) {
				const c = s.clinch[t];
				const left = s.left[t];
				const T = cap(env.the(t));
				if (left === 0 || left > 15 || c === 0) {
					continue;
				}
				const games = `${left} ${left === 1 ? "game" : "games"}`;
				lines.push([
					"standing",
					c === 1
						? pickV(rng, [
								`${T} have been eliminated from playoff contention, with ${games} left to play.`,
								`No playoffs for ${env.the(t)} this year; ${games} left, playing for pride.`,
								`${T} are out of the playoff race and playing out the string.`,
								`The playoffs are out of reach for ${env.the(t)}, with ${games} to go.`,
								`${T} were eliminated from postseason contention already.`,
								`Nothing to play for in the standings for ${env.the(t)}: they're out of the playoff picture.`,
							])
						: c === 2
							? pickV(rng, [
									`${T} have locked up at least a spot in the play-in.`,
									`${T} are guaranteed a place in the play-in tournament.`,
									`At worst, ${env.the(t)} are headed to the play-in.`,
									`${T} have clinched a play-in spot, with ${games} left.`,
									`The play-in is secured for ${env.the(t)}; now they want more.`,
									`${T} know they'll be in the play-in at least.`,
								])
							: c === 3
								? pickV(rng, [
										`${T} have already clinched a playoff spot.`,
										`${T} are in the playoffs; the question is where they'll be seeded.`,
										`A playoff berth is locked up for ${env.the(t)}.`,
										`${T} punched their playoff ticket already, with ${games} left.`,
										`${T} have clinched; now it's about seeding.`,
										`Playoffs secured for ${env.the(t)}.`,
									])
								: c === 4
									? pickV(rng, [
											`${T} have clinched a first-round bye.`,
											`A playoff bye is already wrapped up for ${env.the(t)}.`,
											`${T} will sit out the first round: they've clinched a bye.`,
											`${T} have locked up a bye, with ${games} left.`,
											`${T} can rest easy: a first-round bye is theirs.`,
											`The bye is clinched for ${env.the(t)}.`,
										])
									: pickV(rng, [
											`${T} have clinched the top seed.`,
											`${T} have wrapped up the number one seed.`,
											`The top seed is locked up for ${env.the(t)}, with ${games} left.`,
											`${T} will be the top seed in the playoffs.`,
											`Nobody can catch ${env.the(t)}: they've clinched the best record.`,
											`${T} have the number one seed sewn up.`,
										]),
				]);
				break;
			}
		}
		// rest nights (Coach Decisions: the coach sits a healthy player)
		for (const pid of this.rested) {
			const p = env.pl(pid);
			const T = env.the(p.t);
			lines.push([
				"rest",
				pickV(rng, [
					`${p.name} is getting the night off to rest.`,
					`No ${p.name} tonight: ${T} are resting ${this.female ? "her" : "him"}.`,
					`${p.name} sits this one out on a rest night.`,
					`${cap(T)} give ${p.name} a scheduled night off.`,
					`${p.name} is healthy but resting tonight.`,
					`A rest night for ${p.name}, who is in street clothes on the bench.`,
				]),
			]);
			break;
		}
		// the home crowd, by how the fans feel about the team
		if (s && this.homeCourt) {
			const h = s.hype[0];
			if (
				(h >= 85 || h <= 20 || (this.playoffs && h >= 50)) &&
				rng.random() < 0.6
			) {
				lines.push([
					"crowd",
					this.playoffs
						? pickV(rng, [
								`A playoff crowd, and they're on their feet before the tip.`,
								`The building is packed and loud for the playoffs.`,
								`Towels waving all over the arena: playoff basketball is here.`,
								`The home crowd has been waiting for this one, and it's loud.`,
								`Not an empty seat in the house for a playoff game.`,
								`The fans are ready: this place is rocking for the playoffs.`,
							])
						: h >= 85
							? pickV(rng, [
									`Another sellout crowd: the fans here are all in on this team.`,
									`The building is packed again. This team has the city's attention.`,
									`A full house, as usual this season.`,
									`The fans have bought in: another packed arena tonight.`,
									`Every seat is taken; this has been a hot ticket all season.`,
									`A big, loud crowd, the way it has been all year here.`,
								])
							: pickV(rng, [
									`Plenty of empty seats tonight; the fans haven't had much to cheer about.`,
									`A sparse crowd for this one.`,
									`The arena is far from full tonight.`,
									`It's a quiet building. The fans have been waiting for a reason to come back.`,
									`Lots of open seats in the upper deck.`,
									`The crowd is thin; it has been a long season for the home fans.`,
								]),
				]);
			}
		}
		// (the news first: a rest night, the standings, then the crowd; two when the tip has room for them)
		const order: C7Kind[] = ["rest", "standing", "crowd"];
		lines.sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
		const n = (env.res.note ?? "").split(/[.!?](?:\s|$)/).length <= 2 ? 2 : 1;
		for (const [kind, line] of lines.slice(0, n)) {
			this.add(env, kind, undefined, line);
		}
		for (const t of [0, 1] as const) {
			for (const p of env.floor(t)) {
				this.played.add(p.pid);
			}
		}
	}

	// An event that was worded
	check(env: C7Env) {
		const ev = env.ev;
		const type: string = ev.type;
		const rng = new Rng(this.gid, STREAM + env.idx);
		if (type === "sub") {
			this.onSub(rng, env);
			return;
		}
		this.onHustle(rng, env);
		const made = /^fg|^tp/.test(type) && !type.startsWith("fga");
		const miss = type.startsWith("miss") && type !== "missFt";
		const blk = type.startsWith("blk");
		if (made || miss || blk) {
			const cur = this.cur;
			this.cur = undefined;
			this.onShot(rng, env, made, cur);
			if (made) {
				this.onSeriesLate(rng, env);
			}
		} else if (type === "ft" || type === "timeout") {
			this.onSeriesLate(rng, env);
		}
		this.onCrowdLate(rng, env);
	}

	// Another player than the matchup defender named in the line: a matchup note would read as a contradiction
	private namesOther(env: C7Env, t: 0 | 1, def: FPlayer) {
		const text = env.res.text ?? "";
		return env
			.floor(t)
			.some(
				(p) => p.pid !== def.pid && p.name.length > 2 && text.includes(p.name),
			);
	}

	private onShot(
		rng: Rng,
		env: C7Env,
		made: boolean,
		cur: { pid: number; def?: number; t: 0 | 1 } | undefined,
	) {
		const ev = env.ev;
		const shooter =
			typeof ev.pid === "number" && !ev.type.startsWith("blk")
				? ev.pid
				: cur?.pid;
		if (shooter === undefined) {
			return;
		}
		const s = env.pl(shooter);
		// broadcast stat graphics: the shot's kind, by group, with his makes and tries
		const group = env.res.shot ? GRAPHIC_GROUP[env.res.shot] : undefined;
		if (group && !ev.type.startsWith("blk")) {
			const key = `${shooter}|${group}`;
			const g = this.graphic.get(key) ?? [0, 0];
			g[1] += 1;
			if (made) {
				g[0] += 1;
			}
			this.graphic.set(key, g);
			if (
				made &&
				g[1] >= 4 &&
				g[0] >= 4 &&
				g[0] / g[1] >= 0.7 &&
				!this.said.has(`gr${key}`) &&
				this.room(env.idx, "graphic", 3, 4, env.res.note) &&
				rng.random() < 0.4
			) {
				this.said.add(`gr${key}`);
				const where = pickV(rng, GRAPHIC_WHERE[group]!);
				const line = `${g[0]}-for-${g[1]}`;
				this.add(
					env,
					"graphic",
					shooter,
					pickV(rng, [
						`A look at the numbers: ${s.name} is ${line} ${where} tonight.`,
						`The graphic tells the story: ${s.name}, ${line} ${where}.`,
						`${s.name} is now ${line} ${where} tonight.`,
						`By the numbers, ${s.name} is ${line} ${where} this game.`,
						`Tonight's shot chart for ${s.name}: ${line} ${where}.`,
						`${s.name} has gone ${line} ${where} tonight.`,
						`Put it on the screen: ${line} ${where} for ${s.name}.`,
					]),
				);
				return;
			}
		}
		if (!cur || cur.pid !== shooter || cur.def === undefined) {
			return;
		}
		const d = env.pl(cur.def);
		const dt: 0 | 1 = cur.t === 0 ? 1 : 0;
		if (d.t !== dt) {
			return;
		}
		const key = `${cur.def},${shooter}`;
		const mr = made ? 0 : (this.missRun.get(key) ?? 0) + 1;
		const kr = made ? (this.makeRun.get(key) ?? 0) + 1 : 0;
		this.missRun.set(key, mr);
		this.makeRun.set(key, kr);
		const dr = made ? 0 : (this.defRun.get(cur.def) ?? 0) + 1;
		this.defRun.set(cur.def, dr);
		const clean = !this.namesOther(env, dt, d);
		const him = this.female ? "her" : "him";
		if (
			!made &&
			mr === 4 &&
			clean &&
			!this.said.has(`lock${key}`) &&
			this.room(env.idx, "lockedUp", 2, 4, env.res.note) &&
			rng.random() < 0.3
		) {
			this.said.add(`lock${key}`);
			this.add(
				env,
				"lockedUp",
				cur.def,
				pickV(rng, [
					`${d.name} has locked up ${s.name}: four straight misses with ${d.name} on ${him}.`,
					`Four in a row ${s.name} has missed with ${d.name} guarding ${him}.`,
					`${d.name} is winning this matchup: ${s.name} has missed ${this.his()} last four against ${d.name}.`,
					`${s.name} can't shake ${d.name}: four straight misses.`,
					`Lockdown work by ${d.name}, and ${s.name} is 0-for-4 on ${this.his()} last four against ${d.name}.`,
					`${d.name} has ${s.name} in handcuffs: four misses in a row.`,
				]),
			);
			return;
		}
		if (
			made &&
			kr === 3 &&
			clean &&
			!this.said.has(`torch${key}`) &&
			this.room(env.idx, "torched", 2, 4, env.res.note) &&
			rng.random() < 0.2
		) {
			this.said.add(`torch${key}`);
			this.add(
				env,
				"torched",
				shooter,
				pickV(rng, [
					`${s.name} has torched ${d.name}: three straight buckets with ${d.name} on ${him}.`,
					`Three in a row for ${s.name} against ${d.name}.`,
					`${d.name} has no answer for ${s.name} right now: three straight makes.`,
					`${s.name} keeps going right at ${d.name}, and it keeps working: three in a row.`,
					`That's three straight times ${s.name} has scored on ${d.name}.`,
					`${s.name} is cooking ${d.name}: three straight makes.`,
				]),
			);
			return;
		}
		if (
			!made &&
			dr === 5 &&
			!this.said.has(
				`stops${cur.def}|${env.period > env.numPeriods / 2 ? 2 : 1}`,
			) &&
			this.room(env.idx, "stops", 2, 4, env.res.note) &&
			rng.random() < 0.2
		) {
			this.said.add(
				`stops${cur.def}|${env.period > env.numPeriods / 2 ? 2 : 1}`,
			);
			this.add(
				env,
				"stops",
				cur.def,
				pickV(rng, [
					`That's five straight misses by whoever ${d.name} has been guarding.`,
					`${d.name} has forced five misses in a row now.`,
					`Five straight stops with ${d.name} as the man on the ball.`,
					`Nobody is scoring on ${d.name} right now: five misses in a row.`,
					`${d.name} is on a roll at the defensive end: five straight misses by ${this.his()} men.`,
					`Another miss with ${d.name} defending. That's five in a row.`,
				]),
			);
			return;
		}
		// a guard going at a big (his own defender on the shot) again and scoring
		if (made && isGuard(s) && isBig(d) && clean) {
			const hk = `${shooter},${cur.def}`;
			const n = (this.hunted.get(hk) ?? 0) + 1;
			this.hunted.set(hk, n);
			if (
				n === 2 &&
				this.room(env.idx, "hunt", 2, 4, env.res.note) &&
				rng.random() < 0.6
			) {
				this.add(
					env,
					"hunt",
					shooter,
					pickV(rng, [
						`${s.name} gets ${d.name} on ${him} again and goes right at the big man.`,
						`${cap(env.the(s.t))} keep hunting the matchup with ${d.name}, and ${s.name} cashes in again.`,
						`${s.name} sees ${d.name} in front of ${him} again and attacks.`,
						`Same matchup, same result: ${s.name} beats the bigger ${d.name}.`,
						`${s.name} has found the matchup ${this.he()} wants: ${d.name}, and ${this.he()} has scored on ${d.name} twice now.`,
						`They keep looking for ${s.name} against ${d.name}, and it keeps working.`,
					]),
				);
				return;
			}
		}
		// a hot star draws two defenders and finds the open man
		if (made && typeof ev.pidAst === "number") {
			const a = env.pl(ev.pidAst);
			const st = env.stat(ev.pidAst);
			if (
				st &&
				st.pts >= 22 &&
				!this.said.has(`two${ev.pidAst}`) &&
				this.room(env.idx, "twoOnStar", 2, 4, env.res.note) &&
				rng.random() < 0.35
			) {
				this.said.add(`two${ev.pidAst}`);
				this.add(
					env,
					"twoOnStar",
					ev.pidAst,
					pickV(rng, [
						`With ${a.name} at ${st.pts} points, the defense sends two at ${this.female ? "her" : "him"}, and the ball finds ${s.name}.`,
						`${a.name} draws a second defender and makes the right pass.`,
						`They have to send help at ${a.name} now, and ${s.name} makes them pay.`,
						`Two defenders on ${a.name}, so ${s.name} is the one left open.`,
						`${a.name} has ${st.pts}, so the defense loads up on ${this.female ? "her" : "him"}; ${s.name} benefits.`,
						`The attention on ${a.name} opens it up for ${s.name}.`,
					]),
				);
			}
		}
	}

	private onHustle(rng: Rng, env: C7Env) {
		const ev = env.ev;
		const type: string = ev.type;
		let pid: number | undefined;
		let kind = -1;
		if (type === "stl" && typeof ev.pid === "number") {
			pid = ev.pid;
			kind = 0;
		} else if (type.startsWith("blk") && typeof ev.pid === "number") {
			pid = ev.pid;
			kind = 1;
			this.lastBlk = { t: ev.t === 1 ? 1 : 0, idx: env.idx };
		} else if (type === "offFoul" && typeof ev.pidDefense === "number") {
			pid = ev.pidDefense;
			kind = 2;
		} else if (
			(type === "drb" || type === "orb") &&
			typeof ev.pid === "number" &&
			this.lastBlk &&
			env.idx - this.lastBlk.idx <= 2
		) {
			// the loose ball after a block
			pid = ev.pid;
			kind = 3;
		}
		// (the loose ball is the rebound right after the block, nothing later)
		if (!type.startsWith("blk")) {
			this.lastBlk = undefined;
		}
		if (pid === undefined || kind < 0) {
			return;
		}
		const h = this.hustle.get(pid) ?? [0, 0, 0, 0];
		h[kind] = (h[kind] ?? 0) + 1;
		this.hustle.set(pid, h);
		const total = h[0] + h[1] + h[2] + h[3];
		const kinds = h.filter((x) => x > 0).length;
		if (
			total < 5 ||
			kinds < 3 ||
			this.said.has(`hustle${pid}`) ||
			!this.room(env.idx, "hustle", 2, 4, env.res.note)
		) {
			return;
		}
		this.said.add(`hustle${pid}`);
		const p = env.pl(pid);
		const parts: string[] = [];
		const one = (n: number, a: string, b: string) =>
			n === 1 ? `a ${a}` : `${numWord(n)} ${b}`;
		if (h[0] > 0) {
			parts.push(one(h[0], "steal", "steals"));
		}
		if (h[1] > 0) {
			parts.push(one(h[1], "block", "blocks"));
		}
		if (h[2] > 0) {
			parts.push(
				h[2] === 1 ? "a charge drawn" : `${numWord(h[2])} charges drawn`,
			);
		}
		if (h[3] > 0) {
			parts.push(h[3] === 1 ? "a loose ball" : `${numWord(h[3])} loose balls`);
		}
		const list =
			parts.length <= 2
				? parts.join(" and ")
				: `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
		this.add(
			env,
			"hustle",
			pid,
			pickV(rng, [
				`${p.name} is all over the floor: ${list}.`,
				`Hustle numbers for ${p.name}: ${list}.`,
				`${p.name} has been everywhere tonight: ${list}.`,
				`The dirty work adds up for ${p.name}: ${list}.`,
				`${cap(list)}: ${p.name} is doing a bit of everything on defense.`,
				`${p.name} keeps making winning plays: ${list} so far.`,
			]),
		);
	}

	// A player's first minutes of the night in the second half of a game that isn't decided: a change in the rotation
	private onSub(rng: Rng, env: C7Env) {
		const ev = env.ev;
		const on: number[] = Array.isArray(ev.pids) ? ev.pids : [];
		const t: 0 | 1 = ev.t === 1 ? 1 : 0;
		const margin = Math.abs(env.score[0] - env.score[1]);
		for (const pid of on) {
			const first = !this.played.has(pid);
			this.played.add(pid);
			if (
				first &&
				env.period > env.numPeriods / 2 &&
				env.period <= env.numPeriods &&
				margin <= 12 &&
				!this.said.has(`rot${t}`) &&
				this.room(env.idx, "rotation", 2, 2, env.res.note) &&
				rng.random() < 0.6
			) {
				this.said.add(`rot${t}`);
				const p = env.pl(pid);
				const T = env.the(t);
				this.add(
					env,
					"rotation",
					pid,
					pickV(rng, [
						`First minutes of the night for ${p.name}: ${T} are looking for something different.`,
						`A change in the rotation: ${p.name} gets ${this.his()} first action tonight.`,
						`${p.name} hadn't played yet. The coach is shaking things up.`,
						`${cap(T)} go deeper into the bench: ${p.name} makes ${this.his()} first appearance.`,
						`${p.name} comes off the bench for the first time tonight, a new look for ${T}.`,
						`The coach turns to ${p.name}, who hadn't seen the floor until now.`,
					]),
				);
			}
		}
	}

	/* Career milestones within reach (regular season totals; career.ts says it when one is reached). Like career.ts, these calls only add
	   to the end of a note, from their own seeded stream and without the shared variety memory or the other lines' spacing, so a game
	   without career numbers reads the same up to them */
	private msCount = 0;
	private msLast = -100;
	readonly careerCalls: { idx: number; pid?: number; kind: C7Kind }[] = [];

	private addCareer(env: C7Env, kind: C7Kind, pid: number, line: string) {
		this.msCount += 1;
		this.msLast = env.idx;
		this.careerCalls.push({ idx: env.idx, pid, kind });
		this.calls.push({ idx: env.idx, pid, kind });
		env.res.note = [env.res.note, line].filter(Boolean).join(" ");
	}

	// At the tip: a starter close to a milestone
	careerTip(env: C7Env) {
		if (this.careers.size === 0) {
			return;
		}
		const rng = new Rng(this.gid, STREAM + 500_000 + env.idx);
		// a career milestone within reach (regular season totals, a starter)
		for (const p of [...env.floor(0), ...env.floor(1)]) {
			const c = this.careers.get(p.pid);
			if (!c) {
				continue;
			}
			for (const stat of ["pts", "trb", "ast", "tp"] as const) {
				const total = c.total[stat];
				const m =
					total === undefined ? undefined : nextCareerMilestone(stat, total);
				if (total === undefined || m === undefined) {
					continue;
				}
				const gap = m - total;
				const reach = { pts: 20, trb: 8, ast: 6, tp: 3 }[stat];
				if (gap > 0 && gap <= reach) {
					const what = STAT_WORDS[stat][gap === 1 ? 0 : 1];
					this.said.add(`mst${p.pid}${stat}`);
					this.addCareer(
						env,
						"milestoneTip",
						p.pid,
						rng.pick([
							`${p.name} comes in ${gap} ${what} shy of ${fmt(m)} for ${this.his()} career.`,
							`Milestone watch: ${p.name} needs ${gap} ${what} for ${fmt(m)} in ${this.his()} career.`,
							`${p.name} is ${gap} ${what} away from ${fmt(m)} career ${STAT_WORDS[stat][1]}.`,
							`Keep an eye on ${p.name}: ${gap} more ${what} and ${this.he()} reaches ${fmt(m)} for ${this.his()} career.`,
							`${p.name} could get to ${fmt(m)} career ${STAT_WORDS[stat][1]} tonight; ${this.he()} needs ${gap}.`,
							`${fmt(m)} career ${STAT_WORDS[stat][1]} is within reach for ${p.name}: ${gap} to go.`,
						]),
					);
					return;
				}
			}
		}
	}

	// A career total about to reach a round number
	careerCheck(env: C7Env) {
		const rng = new Rng(this.gid, STREAM + 500_000 + env.idx);
		this.onMilestoneNear(rng, env);
	}

	private onMilestoneNear(rng: Rng, env: C7Env) {
		const ev = env.ev;
		const type: string = ev.type;
		if (this.careers.size === 0) {
			return;
		}
		const made = /^fg|^tp/.test(type) && !type.startsWith("fga");
		const pids: number[] = [];
		if (
			(made || type === "ft" || type === "drb" || type === "orb") &&
			typeof ev.pid === "number"
		) {
			pids.push(ev.pid);
		}
		if (made && typeof ev.pidAst === "number") {
			pids.push(ev.pidAst);
		}
		for (const pid of pids) {
			if (this.nearOne(rng, env, pid)) {
				return;
			}
		}
	}

	private nearOne(rng: Rng, env: C7Env, pid: number) {
		const c = this.careers.get(pid);
		const st = env.stat(pid);
		if (!c || !st) {
			return false;
		}
		for (const stat of ["pts", "trb", "ast", "tp"] as const) {
			const total = c.total[stat];
			if (total === undefined || this.said.has(`ms${pid}${stat}`)) {
				continue;
			}
			const m = nextCareerMilestone(stat, total);
			if (m === undefined) {
				continue;
			}
			const now = total + (st[stat] ?? 0);
			const gap = m - now;
			const near = { pts: 6, trb: 3, ast: 2, tp: 1 }[stat];
			if (
				gap > 0 &&
				gap <= near &&
				this.msCount < 3 &&
				env.idx - this.msLast >= 3
			) {
				this.said.add(`ms${pid}${stat}`);
				const p = env.pl(pid);
				const what = STAT_WORDS[stat][gap === 1 ? 0 : 1];
				this.addCareer(
					env,
					"milestoneNear",
					pid,
					rng.pick([
						`${p.name} is ${gap} ${what} from ${fmt(m)} for ${this.his()} career.`,
						`Milestone watch: ${gap} more ${what} and ${p.name} reaches ${fmt(m)} career ${STAT_WORDS[stat][1]}.`,
						`${p.name} is closing in on ${fmt(m)} career ${STAT_WORDS[stat][1]}: ${gap} to go.`,
						`${fmt(m)} career ${STAT_WORDS[stat][1]} is right there for ${p.name}, ${gap} away.`,
						`${p.name} needs just ${gap} more ${what} for ${fmt(m)} in ${this.his()} career.`,
						`Getting close: ${p.name} is ${gap} ${what} shy of ${fmt(m)} career ${STAT_WORDS[stat][1]}.`,
					]),
				);
				return true;
			}
		}
		return false;
	}

	// A series a minute or so from ending: the team that can close it out is ahead late (once)
	private onSeriesLate(rng: Rng, env: C7Env) {
		const st = this.stakes?.series;
		if (
			!st ||
			!this.playoffs ||
			this.said.has("seriesLate") ||
			env.clock === undefined
		) {
			return;
		}
		if (env.period < env.numPeriods || env.clock > 75 || env.clock < 10) {
			return;
		}
		const toWin = st.toWin;
		for (const t of [0, 1] as const) {
			const lead = env.score[t] - env.score[t === 0 ? 1 : 0];
			if (
				st.won[t] !== toWin - 1 ||
				lead < 3 ||
				lead > 12 ||
				!this.room(env.idx, "seriesLate", 1, 1, env.res.note)
			) {
				continue;
			}
			this.said.add("seriesLate");
			const o: 0 | 1 = t === 0 ? 1 : 0;
			const s = this.season;
			const finalRound =
				s !== undefined && s.numRounds > 0 && s.round === s.numRounds;
			const semis =
				s !== undefined && s.numRounds > 1 && s.round === s.numRounds - 1;
			const prize = finalRound
				? "a championship"
				: semis
					? "the Finals"
					: "the next round";
			const T = cap(env.the(t));
			const eliminated =
				st.won[o] === toWin - 1 ? "the season" : "their season";
			this.add(
				env,
				"seriesLate",
				undefined,
				pickV(rng, [
					`${T} are about a minute from ${prize}.`,
					`${T} can almost taste it: ${prize} is a few stops away.`,
					`${cap(env.the(o))} are running out of time, and ${eliminated} with it.`,
					`Under a minute and a half, and ${env.the(t)} are closing in on ${prize}.`,
					`${cap(env.the(o))} need something fast, or ${eliminated} ends here.`,
					`A few more stops and ${env.the(t)} are on to ${prize}.`,
				]),
			);
			return;
		}
	}

	// The home crowd in a close finish, by how it has felt about the team this season (once)
	private onCrowdLate(rng: Rng, env: C7Env) {
		const s = this.season;
		if (
			!s ||
			!this.homeCourt ||
			this.said.has("crowdLate") ||
			env.clock === undefined
		) {
			return;
		}
		const type: string = env.ev.type;
		if (!(/^fg|^tp/.test(type) && !type.startsWith("fga")) || env.ev.t !== 0) {
			return;
		}
		const margin = Math.abs(env.score[0] - env.score[1]);
		if (
			env.period < env.numPeriods ||
			env.clock > 120 ||
			margin > 3 ||
			!this.room(env.idx, "crowdLate", 1, 2, env.res.note)
		) {
			return;
		}
		const h = s.hype[0];
		if (h < 75 && h > 30) {
			return;
		}
		this.said.add("crowdLate");
		this.add(
			env,
			"crowdLate",
			undefined,
			h >= 75
				? pickV(rng, [
						`This crowd has been behind them all season, and it's deafening now.`,
						`The packed house is on its feet for the finish.`,
						`It's as loud as it has been all year in here.`,
						`The fans who have filled this place all season are roaring.`,
						`You can feel the building shake.`,
						`A sold-out crowd, and nobody is sitting down now.`,
					])
				: pickV(rng, [
						`The crowd has had little to cheer this season, but it's into this one.`,
						`Even a small crowd can make noise, and this one is.`,
						`The fans who came are finally on their feet.`,
						`What's here of the crowd is up and loud.`,
						`A close finish has brought the quiet building to life.`,
						`The home fans have found their voice.`,
					]),
		);
	}
}
