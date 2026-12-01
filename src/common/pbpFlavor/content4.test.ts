import { assert, test } from "vitest";
import { setPlay } from "./actions.ts";
import { FlavorSession, type FlavorHost, type FlavorStat } from "./session.ts";
import { Rng } from "./rng.ts";
import { VarietyMemory, setVariety } from "./variety.ts";
import { RATING_KEYS, type FPlayer, type Ratings } from "./types.ts";

/*
 * The fourth content round (docs/pbp-ideas.md, the "text only" ideas): each line type fires where the events support it and never where
 * they don't. Sets: named actions, the pick-and-roll coverage, early offense, a reset, the decoy and the isolation variants. Session
 * lines: stops in a row, offensive rebounds on one trip, a long rebound that starts a break, free throws in a row, pressure free throws,
 * a hack-a, a careless stretch, the cold shooter, inbound sets, 20-20 and five-by-five nights, the final framing, and no isolation after
 * an offensive-board lead-in.
 */

const BAD = /undefined|NaN|\bnull\b|\[object|\${|[{}]| {2}|^\s|\s$/;

const ratings = (v: number, o: Partial<Ratings> = {}): Ratings => {
	const R: any = {};
	for (const k of RATING_KEYS) {
		R[k] = v;
	}
	return { ...R, ...o };
};

const NAMES = [
	"Joe Smith",
	"Marcus Hammonds",
	"Andre Davis Jr.",
	"Shaq O'Neal",
	"Jose Garcia-Lopez",
	"Luka De La Cruz",
	"Ty Banks",
	"Cole Rivers",
	"Dante Ashford",
	"Silas Thornton",
];

const players: FPlayer[] = NAMES.map((name, i) => ({
	pid: i,
	name,
	pos: "G",
	t: (i % 2) as 0 | 1,
	R: ratings(40 + i * 6),
}));

const makeSession = (
	gid: number,
	rat: (pid: number) => Record<string, number>,
) =>
	new FlavorSession({
		gid,
		numPeriods: 4,
		quarterLength: 12,
		female: false,
		noArticle: false,
		teams: [
			{ name: "Celtics", abbrev: "BOS" },
			{ name: "Mavericks", abbrev: "DAL" },
		],
		players: players.map((p) => ({
			pid: p.pid,
			name: p.name,
			pos: p.pos,
			t: p.t,
			ratings: rat(p.pid),
		})),
	});

// Plays a list of events through a session; `pts` on an event is added to its team's score before it is worded. stat: the box score
const play = (
	gid: number,
	events: any[],
	o: {
		stat?: (pid: number) => FlavorStat;
		rat?: (pid: number) => Record<string, number>;
	} = {},
) => {
	const session = makeSession(
		gid,
		o.rat ?? (() => ({ ...ratings(60, { spd: 70 }) })),
	);
	const score: [number, number] = [0, 0];
	const host: FlavorHost = {
		stat:
			o.stat ??
			(() => ({ pts: 2, ast: 1, trb: 1, stl: 1, blk: 1, tov: 1, pf: 1 })),
		score: () => [score[0], score[1]],
		onCourt: (t) => players.filter((p) => p.t === t).map((p) => p.pid),
	};
	const out: { text: string; note: string; type: string }[] = [];
	for (const [i, e] of events.entries()) {
		const { pts, ...ev } = e;
		if (pts) {
			score[ev.t as 0 | 1] += pts;
		}
		const r = session.describe(ev, host, events.slice(i + 1));
		if (r && r !== "silent") {
			assert.notMatch(r.text, BAD, r.text);
			if (r.note) {
				assert.notMatch(r.note, BAD, r.note);
			}
			out.push({ text: r.text, note: r.note ?? "", type: ev.type });
		}
	}
	return out;
};

// ---- sets ----

const mates = players.filter((p) => p.t === 0);
const defs = players.filter((p) => p.t === 1);
const NAMED =
	/Chicago action|zipper screen|run floppy|Iverson cut|pistol action|ghosts the screen|short roll|makes the extra pass|Everybody's eyes on|is the one left open/;

test("named actions, the decoy and the hockey assist go only before an assisted basket", () => {
	const seen = new Set<string>();
	for (let i = 0; i < 20000; i++) {
		setVariety(new VarietyMemory(NAMES));
		const rng = new Rng(41, i);
		const p = { ...mates[i % 5]!, R: ratings(40 + ((i * 7) % 45)) };
		const ast = {
			...mates[(i + 1) % 5]!,
			R: ratings(45 + ((i * 3) % 40)),
		};
		const assisted = i % 3 !== 0;
		const zone = (["rim", "mid", "three"] as const)[i % 3]!;
		const made = assisted || i % 2 === 0;
		const sp = setPlay(rng, {
			p,
			ast: assisted ? ast : undefined,
			zone,
			made,
			line: "N hits a shot",
			mates,
			defs,
			scheme: "man",
			offense: "the Celtics",
			defense: "the Mavericks",
		});
		if (!sp) {
			continue;
		}
		assert.match(sp.text, /^[A-Z].*\.$/, sp.text);
		const m = NAMED.exec(sp.text);
		if (m) {
			seen.add(sp.action);
			assert.isTrue(assisted, sp.text);
			assert.isTrue(
				sp.text.includes(ast.name) || sp.text.includes(p.name),
				sp.text,
			);
		}
	}
	for (const a of [
		"chicago",
		"zipper",
		"floppy",
		"iverson-cut",
		"pistol",
		"ghost-screen",
		"short-roll",
		"extra-pass",
		"decoy",
	]) {
		assert.isTrue(seen.has(a), `no ${a}`);
	}
});

test("the coverage, the drag screen, the reset and the zone's name need the defense's system, early offense, a long possession and a zone", () => {
	const COV =
		/drop their big|blitz .* off the screen|go under the screen|switch the screen from/;
	const seen = { cov: 0, drag: 0, reset: 0, zone: 0 };
	for (let i = 0; i < 12000; i++) {
		setVariety(new VarietyMemory(NAMES));
		const rng = new Rng(43, i);
		const p = { ...mates[0]!, R: ratings(70) };
		const cov = (["drop", "blitz", "packPaint", "switch", undefined] as const)[
			i % 5
		];
		const early = i % 7 === 0;
		const reset = i % 11 === 0 ? 9 : undefined;
		const zoneD = i % 13 === 0;
		const sp = setPlay(rng, {
			p,
			ast: undefined,
			zone: (["rim", "mid", "three"] as const)[i % 3]!,
			made: i % 2 === 0,
			line: "N hits a shot",
			mates,
			defs,
			scheme: zoneD ? "zone" : cov === "switch" ? "switch" : "man",
			offense: "the Celtics",
			defense: "the Mavericks",
			cov,
			zoneName: "2-3",
			early,
			reset,
		});
		if (!sp) {
			continue;
		}
		if (COV.test(sp.text)) {
			seen.cov += 1;
			assert.isDefined(cov, sp.text);
			assert.strictEqual(sp.action, "pick-and-roll");
		}
		if (/Drag screen/.test(sp.text)) {
			seen.drag += 1;
			assert.isTrue(early, sp.text);
		}
		if (/first action goes nowhere/.test(sp.text)) {
			seen.reset += 1;
			assert.isDefined(reset, sp.text);
			assert.include(sp.text, "9 on the clock");
		}
		if (/2-3/.test(sp.text)) {
			seen.zone += 1;
			assert.isTrue(zoneD, sp.text);
		}
		// (no pass before an unassisted make)
		if (i % 2 === 0) {
			assert.notMatch(
				sp.text,
				/kicks it out|hand-off|pin-down|pops out|rolls to the rim|backdoor/,
				sp.text,
			);
		}
	}
	for (const [k, v] of Object.entries(seen)) {
		assert.isAbove(v, 10, k);
	}
});

test("the isolation's variants: the mismatch hunt needs a much taller defender, the elbow a midrange shot", () => {
	let hunt = 0;
	let elbow = 0;
	for (let i = 0; i < 8000; i++) {
		setVariety(new VarietyMemory(NAMES));
		const rng = new Rng(47, i);
		const p = { ...mates[0]!, R: ratings(65, { hgt: 30 + (i % 40) }) };
		const zone = (["rim", "mid", "three"] as const)[i % 3]!;
		const sp = setPlay(rng, {
			p,
			ast: undefined,
			zone,
			made: true,
			line: "N hits a shot",
			mates,
			defs,
			scheme: "man",
			offense: "the Celtics",
			defense: "the Mavericks",
			iso: true,
		});
		if (!sp) {
			continue;
		}
		assert.strictEqual(sp.action, "isolation");
		if (/calls for the switch|hunts the mismatch/.test(sp.text)) {
			hunt += 1;
			const tall = Math.max(...defs.map((d) => d.R.hgt));
			assert.isAtLeast(tall, p.R.hgt + 15, sp.text);
		}
		if (/at the elbow/.test(sp.text)) {
			elbow += 1;
			assert.strictEqual(zone, "mid");
		}
	}
	assert.isAbove(hunt, 10);
	assert.isAbove(elbow, 10);
});

// ---- whole lines, through a session ----

const SECOND =
	/^(On the second chance|Second-chance points|Given a second look|After the offensive rebound|Off the offensive board|With another chance)/;
const ISO =
	/isolat|clears? out|clear to one side|one-on-one|on an island|sizes up|floor empties|spaces to the corners|spread the floor for|waves everyone away|jab-steps at|go to work/i;

test("no isolation follows an offensive-board lead-in", () => {
	let leads = 0;
	let isos = 0;
	for (let gid = 1; gid <= 1500; gid++) {
		const out = play(
			gid,
			[
				{ type: "fgaMidRange", t: 0, pid: 2, clock: 600, poss: 12 },
				{ type: "missMidRange", t: 0, pid: 2, clock: 600 },
				{ type: "orb", t: 0, pid: 4, clock: 598 },
				{ type: "fgaMidRange", t: 0, pid: 0, clock: 588, poss: 10 },
				{ type: "fgMidRange", t: 0, pid: 0, clock: 588, pts: 2 },
			],
			{ rat: () => ({ ...ratings(85, { hgt: 40 }) }) },
		);
		const made = out.at(-1)!.text;
		if (SECOND.test(made)) {
			leads += 1;
			assert.notMatch(made, ISO, made);
		} else if (ISO.test(made)) {
			isos += 1;
		}
	}
	assert.isAbove(leads, 20);
	assert.isAbove(isos, 20);
});

const STOPS =
	/straight stops|empty trips in a row|stops in a row|straight trips without a point/;
const NUM: Record<string, number> = { three: 3, five: 5, seven: 7 };

test("stops in a row count the other team's empty trips, and a score starts the count over", () => {
	let seen = 0;
	for (let gid = 1; gid <= 400; gid++) {
		const ev: any[] = [];
		let clock = 700;
		for (let k = 0; k < 8; k++) {
			ev.push(
				{ type: "fgaTp", t: 1, pid: 1, clock, poss: 12 },
				{ type: "missTp", t: 1, pid: 1, clock },
				{ type: "drb", t: 0, pid: 0, clock: clock - 1 },
			);
			clock -= 15;
			// team 0 scores after its 4th stop: no effect on its own count
			if (k === 3) {
				ev.push(
					{ type: "fgaAtRim", t: 0, pid: 2, clock, poss: 10 },
					{ type: "fgAtRim", t: 0, pid: 2, clock, pts: 2 },
				);
				clock -= 5;
			}
		}
		// then team 1 scores, and two more stops: never a third straight
		ev.push(
			{ type: "fgaAtRim", t: 1, pid: 3, clock, poss: 10 },
			{ type: "fgAtRim", t: 1, pid: 3, clock, pts: 2 },
		);
		for (let k = 0; k < 2; k++) {
			clock -= 15;
			ev.push(
				{ type: "fgaTp", t: 1, pid: 1, clock, poss: 12 },
				{ type: "missTp", t: 1, pid: 1, clock },
				{ type: "drb", t: 0, pid: 0, clock: clock - 1 },
			);
		}
		const out = play(gid, ev);
		let n = 0;
		let after = false;
		for (const o of out) {
			if (o.type === "drb") {
				n += 1;
			}
			if (o.type === "fgAtRim" && /\(2 PTS\)/.test(o.text) && n >= 8) {
				after = true;
				n = 0;
			}
			const m = STOPS.exec(o.note);
			if (m) {
				seen += 1;
				assert.strictEqual(o.type, "drb", o.note);
				assert.isFalse(after, o.note);
				const w = /(three|five|seven)/i.exec(o.note)![1]!.toLowerCase();
				assert.strictEqual(NUM[w], n, o.note);
			}
		}
	}
	assert.isAbove(seen, 20);
});

const TRIP =
	/chance on the trip|offensive rebounds on the possession|try is the one|won't be denied|keeps going back up/;

test("the offensive rebounds of a trip are counted on the basket that ends it, and only for that trip", () => {
	let seen = 0;
	for (let gid = 1; gid <= 600; gid++) {
		const out = play(gid, [
			{ type: "fgaAtRim", t: 0, pid: 0, clock: 600, poss: 10 },
			{ type: "missAtRim", t: 0, pid: 0, clock: 600 },
			{ type: "orb", t: 0, pid: 2, clock: 599 },
			{ type: "fgaPutBack", t: 0, pid: 2, clock: 598, poss: 1 },
			{ type: "missPutBack", t: 0, pid: 2, clock: 598 },
			{ type: "orb", t: 0, pid: 2, clock: 597 },
			{ type: "fgaPutBack", t: 0, pid: 2, clock: 596, poss: 1 },
			{ type: "fgPutBack", t: 0, pid: 2, clock: 596, pts: 2 },
			// a new trip with one offensive rebound: nothing to count
			{ type: "fgaTp", t: 1, pid: 1, clock: 580, poss: 12 },
			{ type: "missTp", t: 1, pid: 1, clock: 580 },
			{ type: "drb", t: 0, pid: 4, clock: 579 },
			{ type: "fgaAtRim", t: 0, pid: 0, clock: 570, poss: 9 },
			{ type: "missAtRim", t: 0, pid: 0, clock: 570 },
			{ type: "orb", t: 0, pid: 6, clock: 569 },
			{ type: "fgaAtRim", t: 0, pid: 6, clock: 567, poss: 2 },
			{ type: "fgAtRim", t: 0, pid: 6, clock: 567, pts: 2 },
		]);
		const made = out.filter((o) => o.type.startsWith("fg"));
		assert.strictEqual(made.length, 2);
		if (TRIP.test(made[0]!.note)) {
			seen += 1;
			assert.match(
				made[0]!.note,
				/third chance|two offensive|third try|won't be denied|keeps going back/i,
			);
		}
		assert.notMatch(made[1]!.note, TRIP);
	}
	assert.isAbove(seen, 60);
});

const LONG =
	/Long rebound off the three|caroms long|tracks down the long rebound|Long rebound, and/;

test("a long rebound is a defensive rebound of a missed three, followed by a quick shot the other way", () => {
	let seen = 0;
	for (let gid = 1; gid <= 600; gid++) {
		const out = play(gid, [
			{ type: "fgaTp", t: 1, pid: 1, clock: 600, poss: 12 },
			{ type: "missTp", t: 1, pid: 1, clock: 600 },
			{ type: "drb", t: 0, pid: 0, clock: 598 },
			{ type: "fgaAtRim", t: 0, pid: 0, clock: 594, poss: 4 },
			{ type: "fgAtRim", t: 0, pid: 0, clock: 594, pts: 2 },
			// a missed two: no long rebound
			{ type: "fgaMidRange", t: 1, pid: 1, clock: 580, poss: 12 },
			{ type: "missMidRange", t: 1, pid: 1, clock: 580 },
			{ type: "drb", t: 0, pid: 2, clock: 578 },
			{ type: "fgaAtRim", t: 0, pid: 2, clock: 574, poss: 4 },
			{ type: "fgAtRim", t: 0, pid: 2, clock: 574, pts: 2 },
			// a missed three, but a slow possession after it
			{ type: "fgaTp", t: 1, pid: 3, clock: 560, poss: 12 },
			{ type: "missTp", t: 1, pid: 3, clock: 560 },
			{ type: "drb", t: 0, pid: 4, clock: 558 },
			{ type: "fgaMidRange", t: 0, pid: 4, clock: 540, poss: 18 },
			{ type: "fgMidRange", t: 0, pid: 4, clock: 540, pts: 2 },
		]);
		const rebs = out.filter((o) => o.type === "drb");
		assert.strictEqual(rebs.length, 3);
		if (LONG.test(rebs[0]!.text)) {
			seen += 1;
		}
		assert.notMatch(rebs[1]!.text, LONG);
		assert.notMatch(rebs[2]!.text, LONG);
	}
	assert.isAbove(seen, 50);
});

test("free throws in a row are counted from the 10th make, and the streak's end only after 8 or more", () => {
	let seen = 0;
	for (let gid = 1; gid <= 200; gid++) {
		const ev: any[] = [];
		let clock = 700;
		for (let k = 0; k < 7; k++) {
			ev.push(
				{
					type: "pfFG",
					t: 1,
					pid: 1,
					pidShooting: 0,
					clock,
				},
				{ type: "ft", t: 0, pid: 0, clock, pts: 1 },
				{
					type: k === 6 ? "missFt" : "ft",
					t: 0,
					pid: 0,
					clock,
					pts: k === 6 ? 0 : 1,
				},
			);
			clock -= 40;
		}
		const out = play(gid, ev);
		let made = 0;
		for (const o of out) {
			if (o.type === "ft") {
				made += 1;
			}
			const m =
				/made (\d+) straight|(\d+) free throws in a row|at the line in a while: (\d+)|has hit (\d+) in a row at the line|at the stripe: (\d+) in a row|keeps it going at the line: (\d+)/.exec(
					o.note,
				);
			if (m) {
				seen += 1;
				const n = Number(m[1] ?? m[2] ?? m[3] ?? m[4] ?? m[5] ?? m[6]);
				assert.strictEqual(n, made, o.note);
				assert.isAtLeast(n, 10);
			}
			if (
				/straight makes at the line|straight free throws is over|finally misses at the line after|streak at the line ends at|in a row, and then a miss|straight free throws\. Not this one/.test(
					o.note,
				)
			) {
				assert.strictEqual(o.type, "missFt");
			}
		}
	}
	assert.isAbove(seen, 30);
});

test("pressure free throws: two shots in the last 30 seconds of a close game, said on the foul", () => {
	let seen = 0;
	const PRESS =
		/Two shots to|Two free throws that could ice|two shots to|Two free throws, and a chance|Make both|One makes it a tie|Two free throws to|A chance to stretch|Two free throws with the game|Two shots that could|A tie game, and two|The tie can be broken|Two shots with the score/;
	for (let gid = 1; gid <= 600; gid++) {
		const out = play(gid, [
			{ type: "period", period: 4, clock: 720 },
			// early in the fourth: nothing
			{ type: "pfFG", t: 1, pid: 1, pidShooting: 0, clock: 500 },
			{ type: "ft", t: 0, pid: 0, clock: 500, pts: 1 },
			{ type: "ft", t: 0, pid: 0, clock: 500, pts: 1 },
			// late, the shooter's team down 1 (2-3)
			{ type: "fgaTp", t: 1, pid: 3, clock: 40, poss: 12 },
			{ type: "tp", t: 1, pid: 3, clock: 40, pts: 3 },
			{ type: "pfFG", t: 1, pid: 1, pidShooting: 0, clock: 20 },
			{ type: "ft", t: 0, pid: 0, clock: 20, pts: 1 },
			{ type: "ft", t: 0, pid: 0, clock: 20, pts: 1 },
		]);
		const fouls = out.filter((o) => o.type === "pfFG");
		assert.notMatch(fouls[0]!.note, PRESS);
		if (PRESS.test(fouls[1]!.note)) {
			seen += 1;
			assert.match(
				fouls[1]!.note,
				/take the lead|go ahead|go in front|they lead|flip the lead|a lead/,
			);
		}
		for (const o of out.filter((x) => x.type === "ft")) {
			assert.notMatch(o.note, PRESS);
		}
	}
	assert.isAbove(seen, 100);
});

test("a careless stretch: three turnovers within six minutes, and not when they are spread out", () => {
	let seen = 0;
	const TOV =
		/giveaways in|A careless stretch|given it away|turnovers in|turnovers for .* in /;
	for (let gid = 1; gid <= 300; gid++) {
		const quick = play(gid, [
			{ type: "tov", t: 0, pid: 0, clock: 700, poss: 6 },
			{ type: "tov", t: 0, pid: 0, clock: 600, poss: 6 },
			{ type: "tov", t: 0, pid: 0, clock: 500, poss: 6 },
		]);
		if (TOV.test(quick[2]!.note)) {
			seen += 1;
			assert.include(quick[2]!.note, "three");
		}
		assert.notMatch(quick[1]!.note, TOV);
		const slow = play(gid, [
			{ type: "tov", t: 0, pid: 0, clock: 700, poss: 6 },
			{ type: "tov", t: 0, pid: 0, clock: 400, poss: 6 },
			{ type: "tov", t: 0, pid: 0, clock: 100, poss: 6 },
		]);
		for (const o of slow) {
			assert.notMatch(o.note, TOV);
		}
	}
	assert.isAbove(seen, 100);
});

test("a cold shooter's make is called only after six or more misses in a row", () => {
	let seen = 0;
	const COLD = /straight misses|had missed his last/;
	for (let gid = 1; gid <= 300; gid++) {
		const misses = 3 + (gid % 6);
		const ev: any[] = [];
		let clock = 700;
		for (let k = 0; k < misses; k++) {
			ev.push(
				{ type: "fgaMidRange", t: 0, pid: 0, clock, poss: 12 },
				{ type: "missMidRange", t: 0, pid: 0, clock },
				{ type: "drb", t: 1, pid: 1, clock: clock - 1 },
			);
			clock -= 20;
		}
		ev.push(
			{ type: "fgaMidRange", t: 0, pid: 0, clock, poss: 12 },
			{ type: "fgMidRange", t: 0, pid: 0, clock, pts: 2 },
		);
		const out = play(gid, ev);
		const last = out.at(-1)!;
		if (COLD.test(last.note)) {
			seen += 1;
			assert.isAtLeast(misses, 6);
			assert.include(last.note, String(misses));
		}
	}
	assert.isAbove(seen, 20);
});

test("an inbound set follows the ball going out of bounds to the shooting team, early in the possession", () => {
	let seen = 0;
	const IB =
		/box set on the baseline|out-of-bounds (play|set)|sideline inbound play|sideline out-of-bounds/i;
	for (let gid = 1; gid <= 600; gid++) {
		const out = play(gid, [
			{ type: "fgaTp", t: 1, pid: 1, clock: 600, poss: 12 },
			{ type: "missTp", t: 1, pid: 1, clock: 600 },
			{ type: "outOfBounds", t: 1, on: "offense", clock: 598 },
			{ type: "fgaMidRange", t: 0, pid: 0, clock: 594, poss: 4 },
			{ type: "missMidRange", t: 0, pid: 0, clock: 594 },
			{ type: "drb", t: 1, pid: 1, clock: 593 },
			// no ball out of bounds before this one
			{ type: "fgaMidRange", t: 1, pid: 3, clock: 589, poss: 4 },
			{ type: "missMidRange", t: 1, pid: 3, clock: 589 },
		]);
		const shots = out.filter((o) => o.type === "missMidRange");
		if (IB.test(shots[0]!.text)) {
			seen += 1;
			assert.match(shots[0]!.text, /Celtics|Joe Smith/);
		}
		assert.notMatch(shots[1]!.text, IB);
	}
	assert.isAbove(seen, 50);
});

test("20-20 and five-by-five nights are called once, when the line is reached", () => {
	let t20 = 0;
	let f5 = 0;
	for (let gid = 1; gid <= 50; gid++) {
		const line = { pts: 18, ast: 4, trb: 20, stl: 5, blk: 5, tov: 0, pf: 0 };
		const out = play(
			gid,
			[
				{ type: "fgaAtRim", t: 0, pid: 0, clock: 600, poss: 12 },
				{ type: "fgAtRim", t: 0, pid: 0, clock: 600, pts: 2 },
				{ type: "fgaAtRim", t: 0, pid: 0, clock: 580, poss: 12 },
				{ type: "fgAtRim", t: 0, pid: 0, clock: 580, pts: 2 },
			],
			{
				stat: (pid) =>
					pid === 0
						? {
								...line,
								// (the box score after each basket: 18, then 20, then 22)
								pts: (line.pts += 2),
								ast: line.pts >= 22 ? 5 : 4,
							}
						: { pts: 0, ast: 0, trb: 0, stl: 0, blk: 0, tov: 0, pf: 0 },
			},
		);
		const notes = out.map((o) => o.note).join(" | ");
		t20 += notes.split("20-20").length - 1;
		f5 += notes.split("five-by-five").length - 1;
	}
	assert.strictEqual(t20, 50);
	assert.isAtLeast(f5, 50);
});

test("the final names a comeback only for a team that trailed by 12 or more", () => {
	let seen = 0;
	for (let gid = 1; gid <= 100; gid++) {
		const ev: any[] = [];
		let clock = 700;
		for (let k = 0; k < 5; k++) {
			ev.push(
				{ type: "fgaTp", t: 1, pid: 1, clock, poss: 12 },
				{ type: "tp", t: 1, pid: 1, clock, pts: 3 },
			);
			clock -= 20;
		}
		for (let k = 0; k < 8; k++) {
			ev.push(
				{ type: "fgaTp", t: 0, pid: 0, clock, poss: 12 },
				{ type: "tp", t: 0, pid: 0, clock, pts: 3 },
			);
			clock -= 20;
		}
		ev.push({ type: "gameOver", clock: 0 });
		const out = play(gid, ev);
		const fin = out.at(-1)!.note;
		if (
			/15-point comeback|were down 15 and won|from 15 down|15 points down|15-point deficit/.test(
				fin,
			)
		) {
			seen += 1;
		}
		assert.notMatch(fin, /Mavericks finish off|Mavericks were down/);
	}
	assert.isAbove(seen, 80);
});
