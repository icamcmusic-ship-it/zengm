import { assert, test } from "vitest";
import { FlavorSession, type FlavorHost, type FlavorStat } from "./session.ts";
import { makeCareer } from "./career.ts";
import { parseSeasonContext } from "./content7.ts";
import {
	decodePlayByPlay,
	encodePlayByPlay,
	storedInitEvent,
} from "./store.ts";
import { contextFromInitEvent, playersFromInitEvent } from "./session.ts";

/*
 * The seventh content round (content7.ts, docs/pbp-ideas.md): each new line fires where the events and the game context support it and
 * never where they don't. Matchup storylines from the shot's defender (locked up, torched, a defender's stops in a row, a guard going at a
 * big again, two defenders sent at a hot star), hustle tallies, a rotation change, rest nights, career milestones within reach, the
 * standings late in the season, the crowd by the team's hype, a closeout game's last minute, and stat graphics.
 */

const BAD =
	/undefined|NaN|\bnull\b|\[object|\${|[{}]| {2}|^\s|\s$|\.\.|\s[,.:;]/;

const POS = ["PG", "SG", "SF", "PF", "C"];
const NAMES = [
	"Joe Smith",
	"Marcus Hammonds",
	"Andre Davis",
	"Shaq Oneal",
	"Jose Garcia",
	"Luka Cruz",
	"Ty Banks",
	"Cole Rivers",
	"Dante Ashford",
	"Silas Thornton",
	"Bench Guy",
	"Other Bench",
];
// 0-4 the Celtics' starters, 5-9 the Mavericks', 10 a Celtics reserve, 11 a Mavericks reserve
const players = NAMES.map((name, i) => ({
	pid: i,
	name,
	pos: POS[i % 5]!,
	t: (i < 5 || i === 10 ? 0 : 1) as 0 | 1,
}));

type Opt = {
	game?: number[];
	playoffs?: boolean;
	ratings?: (pid: number) => Record<string, number>;
	career?: (pid: number) => number[] | undefined;
	stat?: (pid: number) => FlavorStat;
};

const play = (gid: number, events: any[], o: Opt = {}) => {
	const session = new FlavorSession({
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
			...p,
			ratings: { hgt: p.pos === "C" ? 80 : 45, ...o.ratings?.(p.pid) },
			career: o.career?.(p.pid),
		})),
		context: {
			playoffs: !!o.playoffs,
			...(o.game ? { game: o.game } : undefined),
		},
	});
	const score: [number, number] = [0, 0];
	const onCourt: [number[], number[]] = [
		[0, 1, 2, 3, 4],
		[5, 6, 7, 8, 9],
	];
	// (an event's boxPts sets those players' points from then on)
	const boxPts = new Map<number, number>();
	const host: FlavorHost = {
		stat: (pid) => {
			const st = o.stat?.(pid) ?? {
				pts: 2,
				ast: 1,
				trb: 1,
				stl: 0,
				blk: 0,
				tov: 0,
				pf: 0,
			};
			const p = boxPts.get(pid);
			return p === undefined ? st : { ...st, pts: p };
		},
		score: () => [score[0], score[1]],
		onCourt: (t) => onCourt[t].slice(),
	};
	const out: { text: string; note: string; type: string }[] = [];
	for (const [i, e] of events.entries()) {
		const { pts, boxPts: bp, ...ev } = e;
		if (pts) {
			score[ev.t as 0 | 1] += pts;
		}
		for (const [pid, v] of Object.entries(bp ?? {})) {
			boxPts.set(Number(pid), v as number);
		}
		const r = session.describe(ev, host, events.slice(i + 1));
		if (ev.type === "sub") {
			const t = ev.t as 0 | 1;
			onCourt[t] = onCourt[t]
				.filter((x) => !ev.pidsOff.includes(x))
				.concat(ev.pids);
		}
		if (r && r !== "silent") {
			assert.notMatch(r.text, BAD, r.text);
			if (r.note) {
				assert.notMatch(r.note, BAD, r.note);
			}
			out.push({ text: r.text, note: r.note ?? "", type: ev.type });
		}
	}
	return { out, calls: session.c7Calls() };
};

const tip = { type: "jumpBall", t: 0, pid: 4, pid2: 9, clock: 720 };
// a shot by `pid` (team t) with `def` guarding him, made or missed
const shot = (
	t: 0 | 1,
	pid: number,
	def: number,
	made: boolean,
	clock: number,
	extra: Record<string, unknown> = {},
) => [
	{ type: "fgaMidRange", t, pid, clock, poss: 12, pidDef: def },
	made
		? { type: "fgMidRange", t, pid, clock, pts: 2, ...extra }
		: { type: "missMidRange", t, pid, clock },
];

test("the season context is read after the other markers, and an older game has none", () => {
	const base = [40, 30, 2, 8, 30, 0, 38, 32, -1, 10, 30, 0];
	assert.isUndefined(parseSeasonContext(base));
	assert.isUndefined(parseSeasonContext(undefined));
	// stakes, returns (with a pid that looks like the marker), coach systems, then the season
	const full = [
		...base,
		9102,
		0,
		0,
		0,
		1,
		1,
		0,
		9103,
		2,
		9104,
		3,
		1,
		77,
		5,
		2,
		9101,
		0,
		1,
		2,
		3,
		9104,
		3,
		1,
		8,
		9,
		90,
		10,
		0,
		4,
	];
	const s = parseSeasonContext(full)!;
	assert.deepEqual(s, {
		clinch: [3, 1],
		left: [8, 9],
		hype: [90, 10],
		round: 0,
		numRounds: 4,
	});
	// something unknown in the way: nothing rather than a guess
	assert.isUndefined(
		parseSeasonContext([...base, 7777, 1, 9104, 3, 1, 8, 9, 90, 10, 0, 4]),
	);
});

test("the standings late in the season, a rest night and the crowd at the tip, only with the context", () => {
	const kinds = new Map<string, number>();
	for (let gid = 1; gid <= 200; gid++) {
		const game = [
			40,
			30,
			2,
			8,
			30,
			0,
			38,
			32,
			-1,
			10,
			30,
			0,
			9104,
			gid % 2 === 0 ? 3 : 1,
			0,
			6,
			6,
			90,
			50,
			0,
			4,
		];
		const { out, calls } = play(gid, [tip], {
			game,
			ratings: (pid): Record<string, number> => (pid === 11 ? { rst: 1 } : {}),
		});
		for (const c of calls) {
			kinds.set(c.kind, (kinds.get(c.kind) ?? 0) + 1);
		}
		const note = out[0]!.note;
		if (calls.some((c) => c.kind === "standing")) {
			assert.match(
				note,
				gid % 2 === 0
					? /playoff|Playoffs|clinched|punched/
					: /eliminated|No playoffs|out of the playoff|out of reach|playing out the string/,
				note,
			);
		}
		if (calls.some((c) => c.kind === "rest")) {
			assert.include(note, "Other Bench");
		}
		// without the context: none of it (the rest night comes from the player's own ratings)
		const plain = play(gid, [tip]);
		assert.isFalse(
			plain.calls.some((c) => c.kind === "standing" || c.kind === "crowd"),
		);
	}
	assert.strictEqual(kinds.get("rest"), 200);
	assert.isAbove(kinds.get("standing") ?? 0, 150);
	// (90 hype at home and nothing else to say: a packed house, some of the time)
	let crowd = 0;
	for (let gid = 1; gid <= 200; gid++) {
		const { out, calls } = play(gid, [tip], {
			game: [
				40, 30, 2, 8, 30, 0, 38, 32, -1, 10, 30, 0, 9104, 0, 0, 30, 30, 90, 50,
				0, 4,
			],
		});
		if (calls.some((c) => c.kind === "crowd")) {
			crowd += 1;
			assert.match(
				out[0]!.note,
				/sellout|packed|full house|bought in|Every seat|loud crowd/,
			);
		}
	}
	assert.isAbove(crowd, 60);
	assert.isBelow(crowd, 200);
	// early in the season (20 games left): nothing about clinching
	const early = play(1, [tip], {
		game: [
			40, 30, 2, 8, 30, 0, 38, 32, -1, 10, 30, 0, 9104, 3, 0, 20, 20, 50, 50, 0,
			4,
		],
	});
	assert.isFalse(early.calls.some((c) => c.kind === "standing"));
});

test("locked up, torched and a defender's stops in a row follow the shots against the same defender", () => {
	let locked = 0;
	let torched = 0;
	let stops = 0;
	for (let gid = 1; gid <= 300; gid++) {
		const ev: any[] = [tip];
		let clock = 700;
		// Joe Smith (0) misses four straight with Luka Cruz (5) on him
		for (let k = 0; k < 4; k++) {
			ev.push(...shot(0, 0, 5, false, clock), {
				type: "drb",
				t: 1,
				pid: 9,
				clock: clock - 1,
			});
			clock -= 30;
		}
		// Ty Banks (6) scores three straight on Marcus Hammonds (1)
		for (let k = 0; k < 3; k++) {
			ev.push(...shot(1, 6, 1, true, clock));
			clock -= 30;
		}
		// whoever Andre Davis (2) guards misses five straight
		for (let k = 0; k < 5; k++) {
			ev.push(...shot(1, 7 + (k % 2), 2, false, clock), {
				type: "drb",
				t: 0,
				pid: 4,
				clock: clock - 1,
			});
			clock -= 30;
		}
		const { out, calls } = play(gid, ev);
		for (const c of calls) {
			const o = out.find((x) => x.note && x.type !== "jumpBall" && c.kind);
			assert.isOk(o);
		}
		const notes = out.map((o) => `${o.type}|${o.note}`);
		if (calls.some((c) => c.kind === "lockedUp")) {
			locked += 1;
			assert.isTrue(
				notes.some((n) =>
					/^missMidRange\|.*Luka Cruz.*Joe Smith|^missMidRange\|.*Joe Smith.*Luka Cruz/.test(
						n,
					),
				),
			);
			assert.isTrue(notes.some((n) => /four/i.test(n) && /Luka Cruz/.test(n)));
		}
		if (calls.some((c) => c.kind === "torched")) {
			torched += 1;
			assert.isTrue(
				notes.some(
					(n) =>
						/^fgMidRange\|.*Ty Banks/.test(n) &&
						/Marcus Hammonds/.test(n) &&
						/three/i.test(n),
				),
			);
		}
		if (calls.some((c) => c.kind === "stops")) {
			stops += 1;
			assert.isTrue(
				notes.some((n) => /five/i.test(n) && /Andre Davis/.test(n)),
			);
		}
		// never with fewer: three misses on one man is not locked up, two makes is not torched
		const short = play(gid, [
			tip,
			...shot(0, 0, 5, false, 700),
			...shot(0, 0, 5, false, 650),
			...shot(0, 0, 5, false, 600),
			...shot(1, 6, 1, true, 550),
			...shot(1, 6, 1, true, 500),
		]);
		assert.isFalse(
			short.calls.some((c) => c.kind === "lockedUp" || c.kind === "torched"),
		);
	}
	assert.isAbove(locked, 30);
	assert.isAbove(torched, 20);
	assert.isAbove(stops, 20);
});

test("a guard going at a big again, and two defenders sent at a hot star", () => {
	let hunt = 0;
	let two = 0;
	for (let gid = 1; gid <= 300; gid++) {
		// Joe Smith (PG) scores twice with Silas Thornton (C) on him
		const a = play(gid, [
			tip,
			...shot(0, 0, 9, true, 700),
			...shot(0, 0, 9, true, 600),
		]);
		if (a.calls.some((c) => c.kind === "hunt")) {
			hunt += 1;
			assert.match(a.out.at(-1)!.note, /Silas Thornton/);
		}
		// a big guarding a big: never
		const b = play(gid, [
			tip,
			...shot(0, 4, 9, true, 700),
			...shot(0, 4, 9, true, 600),
		]);
		assert.isFalse(b.calls.some((c) => c.kind === "hunt"));
		// Andre Davis has 30 and sets up Joe Smith
		const c = play(gid, [tip, ...shot(0, 0, 5, true, 700, { pidAst: 2 })], {
			stat: (pid) => ({
				pts: pid === 2 ? 30 : 4,
				ast: 3,
				trb: 2,
				stl: 0,
				blk: 0,
				tov: 0,
				pf: 0,
			}),
		});
		if (c.calls.some((x) => x.kind === "twoOnStar")) {
			two += 1;
			assert.match(c.out.at(-1)!.note, /Andre Davis/);
		}
		// with 10 points he is no reason to send two
		const d = play(gid, [tip, ...shot(0, 0, 5, true, 700, { pidAst: 2 })], {
			stat: () => ({ pts: 10, ast: 3, trb: 2, stl: 0, blk: 0, tov: 0, pf: 0 }),
		});
		assert.isFalse(d.calls.some((x) => x.kind === "twoOnStar"));
	}
	assert.isAbove(hunt, 40);
	assert.isAbove(two, 30);
});

test("hustle: five plays of three kinds (steals, blocks, charges, loose balls) get one tally that lists them", () => {
	let seen = 0;
	for (let gid = 1; gid <= 100; gid++) {
		const ev: any[] = [
			tip,
			{ type: "stl", t: 0, pid: 3, pidTov: 6, clock: 700, poss: 5 },
			{ type: "stl", t: 0, pid: 3, pidTov: 7, clock: 650, poss: 5 },
			{ type: "fgaAtRim", t: 1, pid: 8, clock: 600, poss: 8, pidDef: 3 },
			{ type: "blkAtRim", t: 0, pid: 3, clock: 600 },
			{ type: "drb", t: 0, pid: 3, clock: 599 },
			{ type: "offFoul", t: 1, pid: 6, pidDefense: 3, clock: 550, poss: 6 },
		];
		const { out, calls } = play(gid, ev);
		const h = calls.filter((c) => c.kind === "hustle");
		assert.isAtMost(h.length, 1);
		if (h.length === 1) {
			seen += 1;
			const note = out.at(-1)!.note;
			assert.match(note, /Shaq Oneal/);
			assert.match(note, /two steals/i);
			assert.match(note, /a block/);
			assert.match(note, /charge drawn/);
			assert.match(note, /loose ball/);
		}
		// four plays: not yet
		const { calls: c4 } = play(gid, ev.slice(0, 5));
		assert.isFalse(c4.some((c) => c.kind === "hustle"));
	}
	assert.isAbove(seen, 90);
});

test("a rotation change: a player's first minutes in the second half of a close game, not in the first half or a blowout", () => {
	let seen = 0;
	for (let gid = 1; gid <= 200; gid++) {
		const sub = { type: "sub", t: 0, pids: [10], pidsOff: [1], clock: 500 };
		const close = play(gid, [
			tip,
			{ type: "period", period: 3, clock: 720 },
			sub,
		]);
		if (close.calls.some((c) => c.kind === "rotation")) {
			seen += 1;
			assert.match(close.out.at(-1)!.note, /Bench Guy/);
		}
		const early = play(gid, [tip, sub]);
		assert.isFalse(early.calls.some((c) => c.kind === "rotation"));
		const blowout = play(gid, [
			tip,
			{ type: "period", period: 3, clock: 720 },
			...shot(0, 0, 5, true, 700, { pts: 20 }),
			sub,
		]);
		assert.isFalse(blowout.calls.some((c) => c.kind === "rotation"));
	}
	assert.isAbove(seen, 80);
});

test("a career milestone within reach: at the tip for a starter, and as the total closes in; never past it or in the playoffs", () => {
	const career = (pid: number) =>
		pid === 0
			? makeCareer({ gp: 500, gpSeason: 40, age: 30, total: { pts: 9988 } })
			: undefined;
	let tipSeen = 0;
	let nearSeen = 0;
	for (let gid = 1; gid <= 200; gid++) {
		// 2, 4, then 8 points: 10,000 is 8 away, then 4
		const { out, calls } = play(
			gid,
			[
				tip,
				...shot(0, 0, 5, true, 700, { boxPts: { 0: 2 } }),
				...shot(0, 0, 5, true, 650, { boxPts: { 0: 4 } }),
				...shot(0, 0, 5, true, 600, { boxPts: { 0: 8 } }),
			],
			{ career },
		);
		if (calls.some((c) => c.kind === "milestoneTip")) {
			tipSeen += 1;
			assert.match(out[0]!.note, /\b12\b.*points|points.*\b12\b/);
			assert.match(out[0]!.note, /10,000/);
		}
		if (calls.some((c) => c.kind === "milestoneNear")) {
			nearSeen += 1;
			assert.isTrue(
				out.some((o) => /10,000/.test(o.note) && /Joe Smith/.test(o.note)),
			);
		}
		const po = play(gid, [tip, ...shot(0, 0, 5, true, 700)], {
			career,
			playoffs: true,
		});
		assert.isFalse(po.calls.some((c) => /milestone/.test(c.kind)));
	}
	assert.isAbove(tipSeen, 30);
	assert.isAbove(nearSeen, 0);
});

test("a closeout game's last minute names what is at stake, once, only for the team a win away and ahead", () => {
	let seen = 0;
	// the home team up 3-2 in a best-of-seven, the third round of four (a win sends them to the Finals)
	const game = [
		40, 30, 0, 8, 30, 0, 38, 32, 0, 10, 30, 0, 9102, 3, 2, 4, 0, 0, 0, 9104, 3,
		3, 0, 0, 80, 70, 3, 4,
	];
	for (let gid = 1; gid <= 200; gid++) {
		const ev = [
			tip,
			{ type: "period", period: 4, clock: 720 },
			...shot(0, 0, 5, true, 70, { pts: 6 }),
			{ type: "timeout", t: 1, numLeft: 2, clock: 60 },
			...shot(0, 1, 6, true, 40, { pts: 2 }),
		];
		const { out, calls } = play(gid, ev, { game, playoffs: true });
		const late = calls.filter((c) => c.kind === "seriesLate");
		assert.isAtMost(late.length, 1);
		if (late.length === 1) {
			seen += 1;
			assert.isTrue(out.some((o) => /Finals|season/.test(o.note)));
		}
		// down late: nothing
		const down = play(
			gid,
			[
				tip,
				{ type: "period", period: 4, clock: 720 },
				...shot(1, 6, 1, true, 70, { pts: 6 }),
			],
			{ game, playoffs: true },
		);
		assert.isFalse(down.calls.some((c) => c.kind === "seriesLate"));
	}
	assert.isAbove(seen, 60);
});

test("a stat graphic after the fourth make of a kind, with his makes and tries", () => {
	let seen = 0;
	for (let gid = 1; gid <= 200; gid++) {
		const ev: any[] = [tip];
		let clock = 700;
		for (let k = 0; k < 6; k++) {
			ev.push(
				{ type: "fgaAtRim", t: 0, pid: 0, clock, poss: 8, pidDef: 5 },
				{ type: "fgAtRim", t: 0, pid: 0, clock, pts: 2 },
			);
			clock -= 40;
		}
		const { out, calls } = play(gid, ev, { ratings: () => ({ dnk: 30 }) });
		for (const _c of calls.filter((x) => x.kind === "graphic")) {
			seen += 1;
			const GR =
				/(\d+)-for-(\d+) (at the rim|in the restricted area|around the basket)/;
			const o = out.find((x) => GR.test(x.note) && /Joe Smith/.test(x.note))!;
			const m = GR.exec(o.note)!;
			assert.strictEqual(m[1], m[2]);
			assert.isAtLeast(Number(m[1]), 4);
		}
	}
	assert.isAbove(seen, 30);
});

test("the season context and a rest night are stored: a stored game reads as it did live", () => {
	const game = [
		40, 30, 2, 8, 30, 0, 38, 32, -1, 10, 30, 0, 9104, 5, 1, 3, 3, 95, 15, 0, 4,
	];
	const init = {
		type: "init",
		boxScore: [
			{
				pbpGame: game,
				player: players
					.filter((p) => p.t === 0)
					.map((p) => ({
						id: p.pid,
						name: p.name,
						pos: p.pos,
						pbpRatings: { hgt: 50 },
					})),
			},
			{
				player: players
					.filter((p) => p.t === 1)
					.map((p) => ({
						id: p.pid,
						name: p.name,
						pos: p.pos,
						pbpRatings: { hgt: 50, ...(p.pid === 11 ? { rst: 1 } : {}) },
					})),
			},
		],
	};
	const events = [init, tip];
	const s = encodePlayByPlay(events as any);
	const dec = decodePlayByPlay(s);
	assert.deepEqual(dec.game, game);
	const back = storedInitEvent(
		dec.players,
		[
			{ players: players.filter((p) => p.t === 0) },
			{ players: players.filter((p) => p.t === 1) },
		],
		dec.rivalry,
		dec.game,
	);
	assert.strictEqual(
		playersFromInitEvent(back).find((p) => p.pid === 11)!.ratings!["rst"],
		1,
	);
	assert.deepEqual(contextFromInitEvent(back).game, game);
});
