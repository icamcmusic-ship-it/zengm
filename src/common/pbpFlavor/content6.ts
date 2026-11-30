// The sixth content round (docs/pbp-ideas.md): a defender's own night and help-side rotations, from the matchup defender (pidDef) and the
// help defender at the rim (pidHelp) the sim now puts on each shot attempt (stored play-by-play version 5). A game stored before that, or
// one without Matchup Defense, has neither, and then nothing here says anything. Like the rest of the layer it only words what happened,
// with its own seeded generator: never a game result.
import { Rng } from "./rng.ts";
import { pickV } from "./variety.ts";
import type { FPlayer } from "./types.ts";

const STREAM = 6_600_000;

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

export type DefenseKind =
	| "heldTo"
	| "beaten"
	| "wall"
	| "helpBlock"
	| "rotation"
	| "blocksOnHim"
	| "stealsOffHim"
	| "switchBig";

export type DefenseEnv = {
	idx: number;
	ev: any;
	res: { text?: string; note?: string };
	pl: (pid: number) => FPlayer;
	female: boolean;
};

export class DefenseNotes {
	private gid: number;
	// the shot up: shooter, defender, help
	private cur: { pid: number; def?: number; help?: number } | undefined;
	// by "def,shooter": [attempts, makes, blocks]
	private pairs = new Map<string, [number, number, number]>();
	// by defender: [attempts, makes]
	private byDef = new Map<number, [number, number]>();
	private steals = new Map<string, number>();
	private said = new Set<string>();
	private lastIdx = -100;
	private count = 0;
	private kindCount = new Map<DefenseKind, number>();
	readonly calls: { idx: number; pid: number; kind: DefenseKind }[] = [];

	constructor(gid: number) {
		this.gid = gid;
	}

	// Every event, before it is worded (shot attempts are silent)
	observe(ev: any) {
		if (ev && FGA.has(ev.type)) {
			this.cur =
				typeof ev.pid === "number"
					? {
							pid: ev.pid,
							def: typeof ev.pidDef === "number" ? ev.pidDef : undefined,
							help: typeof ev.pidHelp === "number" ? ev.pidHelp : undefined,
						}
					: undefined;
		}
	}

	private room(idx: number, kind: DefenseKind, max: number) {
		return (
			idx - this.lastIdx >= 5 &&
			this.count < 8 &&
			(this.kindCount.get(kind) ?? 0) < max
		);
	}

	private add(env: DefenseEnv, kind: DefenseKind, pid: number, line: string) {
		this.lastIdx = env.idx;
		this.count += 1;
		this.kindCount.set(kind, (this.kindCount.get(kind) ?? 0) + 1);
		this.calls.push({ idx: env.idx, pid, kind });
		env.res.note = [env.res.note, line].filter(Boolean).join(" ");
	}

	// An event that was worded
	check(env: DefenseEnv) {
		const ev = env.ev;
		const type: string = ev.type;
		const he = env.female ? "she" : "he";
		const his = env.female ? "her" : "his";
		const him = env.female ? "her" : "him";
		const rng = new Rng(this.gid, STREAM + env.idx);

		if (type === "stl") {
			if (typeof ev.pid !== "number" || typeof ev.pidTov !== "number") {
				return;
			}
			const key = `${ev.pid},${ev.pidTov}`;
			const n = (this.steals.get(key) ?? 0) + 1;
			this.steals.set(key, n);
			if (n === 2 && this.room(env.idx, "stealsOffHim", 2)) {
				const d = env.pl(ev.pid);
				const o = env.pl(ev.pidTov);
				this.add(
					env,
					"stealsOffHim",
					ev.pid,
					pickV(rng, [
						`That's the second time ${d.name} has picked ${o.name}'s pocket tonight.`,
						`${d.name} has ${o.name}'s number: a second steal off ${him}.`,
						`Two steals now for ${d.name}, both off ${o.name}.`,
						`${o.name} keeps putting it where ${d.name} can get it: steal number two.`,
						`Again ${d.name} takes it from ${o.name}.`,
						`${d.name} has been all over ${o.name}'s dribble tonight.`,
					]),
				);
			}
			return;
		}

		const made = /^fg|^tp/.test(type) && !type.startsWith("fga");
		const miss = type.startsWith("miss") && type !== "missFt";
		const blk = type.startsWith("blk");
		if (!(made || miss || blk)) {
			return;
		}
		const cur = this.cur;
		this.cur = undefined;
		if (!cur) {
			return;
		}
		const shooter = cur.pid;
		const defPid = cur.def;

		// help at the rim
		if (blk && typeof ev.pid === "number" && defPid !== undefined) {
			if (ev.pid !== defPid) {
				if (
					this.room(env.idx, "helpBlock", 3) &&
					!/help|weak side|rotat|comes across|back line/.test(
						env.res.text ?? "",
					) &&
					rng.random() < 0.2
				) {
					const b = env.pl(ev.pid);
					const d = env.pl(defPid);
					const s = env.pl(shooter);
					this.add(
						env,
						"helpBlock",
						ev.pid,
						pickV(rng, [
							`Help defense: ${b.name} leaves ${his} man and gets there in time.`,
							`${s.name} got by ${d.name}, but not by ${b.name} on the back line.`,
							`Great rotation from ${b.name}, sliding over from the weak side.`,
							`${d.name} gets beat, and ${b.name} cleans it up.`,
							`That's help-side defense: ${b.name} rotates and erases it.`,
							`${b.name} comes from the weak side to bail out ${d.name}.`,
							`Nobody gets a free run at the rim with ${b.name} lurking.`,
						]),
					);
				}
			}
		}

		if (defPid === undefined) {
			return;
		}
		const key = `${defPid},${shooter}`;
		const pr = this.pairs.get(key) ?? [0, 0, 0];
		this.pairs.set(key, pr);
		const bd = this.byDef.get(defPid) ?? [0, 0];
		this.byDef.set(defPid, bd);
		if (blk) {
			// (a block is the attempt's end; the miss event that follows is the same shot)
			pr[0] += 1;
			bd[0] += 1;
			if (ev.pid === defPid) {
				pr[2] += 1;
			}
			this.cur = undefined;
		} else if (made) {
			pr[0] += 1;
			pr[1] += 1;
			bd[0] += 1;
			bd[1] += 1;
		} else {
			pr[0] += 1;
			bd[0] += 1;
		}
		const d = env.pl(defPid);
		const s = env.pl(shooter);
		if (d.t === s.t) {
			return;
		}

		// blocks on his own man
		if (blk && ev.pid === defPid && pr[2] === 2) {
			if (this.room(env.idx, "blocksOnHim", 2)) {
				this.add(
					env,
					"blocksOnHim",
					defPid,
					pickV(rng, [
						`That's ${d.name}'s second block on ${s.name} tonight.`,
						`${d.name} has sent back two of ${s.name}'s shots now.`,
						`Twice now ${s.name} has gone at ${d.name}, and twice ${he}'s been blocked.`,
						`${s.name} can't get one past ${d.name}: block number two on ${him}.`,
						`${d.name} owns this matchup at the rim so far.`,
						`Another one for ${d.name}, and again it's ${s.name}.`,
					]),
				);
			}
			return;
		}

		// a rotation at the rim on a miss
		if (miss && type === "missAtRim" && cur.help !== undefined) {
			if (this.room(env.idx, "rotation", 3) && rng.random() < 0.12) {
				const h = env.pl(cur.help);
				if (h.t === d.t) {
					this.add(
						env,
						"rotation",
						cur.help,
						pickV(rng, [
							`${h.name} rotated over to meet ${him} at the rim.`,
							`Good help from ${h.name}, who made ${him} change the shot.`,
							`${h.name} slid over from the weak side to challenge it.`,
							`The help was there: ${h.name} walls up at the rim.`,
							`${h.name} came across in time to make that tough.`,
							`${s.name} had a step on ${d.name}, but ${h.name} was waiting.`,
						]),
					);
				}
			}
			return;
		}

		const [att, mk] = pr;
		// held to: misses
		if ((miss || blk) && att >= 6 && mk / att <= 0.2) {
			const k = `held${key}${att >= 9 ? "b" : ""}`;
			if (!this.said.has(k) && this.room(env.idx, "heldTo", 3)) {
				this.said.add(k);
				const r = `${mk}-for-${att}`;
				this.add(
					env,
					"heldTo",
					defPid,
					pickV(rng, [
						`${d.name} has held ${s.name} to ${r} tonight.`,
						`${s.name} is ${r} with ${d.name} guarding ${him}.`,
						`${d.name} has hounded ${s.name} all night: ${r} with ${d.name} on ${him}.`,
						`${r} for ${s.name} against ${d.name}. That's a defender's night.`,
						`${d.name} keeps winning this matchup: ${s.name} is ${r} so far.`,
						`Another stop for ${d.name}; ${s.name} is ${r} when ${d.name} is the man.`,
						`${d.name} is making ${s.name} work for everything: ${r}.`,
					]),
				);
				return;
			}
		}

		// beaten: makes
		if (made && mk >= 5 && mk / att >= 0.7) {
			const k = `beat${key}`;
			if (!this.said.has(k) && this.room(env.idx, "beaten", 2)) {
				this.said.add(k);
				const r = `${mk}-for-${att}`;
				this.add(
					env,
					"beaten",
					shooter,
					pickV(rng, [
						`${s.name} is ${r} with ${d.name} guarding ${him}.`,
						`${d.name} has had no answer for ${s.name}: ${r}.`,
						`${s.name} keeps going at ${d.name}, and it keeps working: ${r}.`,
						`${r} for ${s.name} against ${d.name} tonight.`,
						`That matchup belongs to ${s.name} so far: ${r} on ${d.name}.`,
						`${d.name} is doing what ${he} can, but ${s.name} is ${r} on ${him}.`,
					]),
				);
				return;
			}
		}

		// a wall: everyone he has guarded
		if ((miss || blk) && bd[0] >= 10 && bd[1] / bd[0] <= 0.2) {
			const k = `wall${defPid}`;
			if (!this.said.has(k) && this.room(env.idx, "wall", 2)) {
				this.said.add(k);
				const r = `${bd[1]}-for-${bd[0]}`;
				this.add(
					env,
					"wall",
					defPid,
					pickV(rng, [
						`Whoever ${d.name} guards is ${r} tonight.`,
						`${d.name} has been a wall: ${r} shooting against ${him}.`,
						`Shooters are ${r} with ${d.name} as the primary defender.`,
						`${d.name}'s defensive night: ${r} by the players ${he}'s guarded.`,
						`Nothing easy against ${d.name} tonight: ${r} against ${him}.`,
						`Quietly one of the stories of the game: ${d.name} has held ${his} men to ${r}.`,
					]),
				);
				return;
			}
		}

		// a big going at a guard after a switch
		if (
			made &&
			(type.startsWith("fgLowPost") || type.startsWith("fgAtRim")) &&
			isBig(s) &&
			isGuard(d) &&
			s.R.hgt - d.R.hgt >= 15 &&
			this.room(env.idx, "switchBig", 1) &&
			rng.random() < 0.2
		) {
			this.add(
				env,
				"switchBig",
				shooter,
				pickV(rng, [
					`${s.name} saw ${d.name} on ${him} after the switch and went right to work.`,
					`The switch left ${d.name} on ${s.name}, and that's a mismatch.`,
					`${s.name} punishes the switch, scoring over the smaller ${d.name}.`,
					`Size wins there: ${s.name} over ${d.name}.`,
					`${d.name} gives up too much size on that switch.`,
					`${s.name} seals ${d.name} and finishes over the top.`,
				]),
			);
		}
	}
}
