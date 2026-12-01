import { assert, test } from "vitest";
import { FlavorSession, type FlavorHost } from "./session.ts";
import { parseStakes } from "./story.ts";
import { RATING_KEYS, type FPlayer, type Ratings } from "./types.ts";

/*
 * The fifth content round (content5.ts): the stakes stored with the game (series score, Game 7, elimination, the series result at the
 * final horn, the season series, a rematch), the clutch-time framing, a defender's second charge and the All-Star Game color. Each fires
 * where the events and the context support it and never where they don't.
 */

const BAD = /undefined|NaN|\bnull\b|\[object|\${|[{}]| {2}|^\s|\s$/;

const ratings = (v: number): Ratings => {
	const R: any = {};
	for (const k of RATING_KEYS) {
		R[k] = v;
	}
	return R;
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

// The base game context (records, ranks) and then the stakes
const BASE = [40, 20, 2, 3, 30, 0, 38, 22, 1, 5, 30, 0];
const withStakes = (st: number[]) => [...BASE, 9102, ...st];

const play = (
	gid: number,
	events: any[],
	context: Record<string, unknown> = {},
) => {
	const session = new FlavorSession({
		gid,
		numPeriods: 4,
		quarterLength: 12,
		female: false,
		noArticle: !!context.exhibition,
		teams: [
			{ name: "Celtics", abbrev: "BOS" },
			{ name: "Mavericks", abbrev: "DAL" },
		],
		players: players.map((p) => ({
			pid: p.pid,
			name: p.name,
			pos: p.pos,
			t: p.t,
			ratings: { ...ratings(60), spd: 70 } as any,
		})),
		context,
	} as any);
	const score: [number, number] = [0, 0];
	const host: FlavorHost = {
		stat: () => ({ pts: 2, ast: 1, trb: 1, stl: 1, blk: 1, tov: 1, pf: 1 }),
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

const TIP = { type: "jumpBall", t: 0, pid: 0, pid2: 1, clock: 720 };

test("parseStakes reads the section after its marker, and nothing else", () => {
	assert.deepEqual(parseStakes(withStakes([3, 2, 4, 0, 0, 1])), {
		series: { won: [3, 2], toWin: 4 },
		h2h: [0, 0],
		rematch: 1,
	});
	assert.deepEqual(parseStakes(withStakes([0, 0, 0, 2, 1, 0])), {
		h2h: [2, 1],
		rematch: 0,
	});
	assert.isUndefined(parseStakes(BASE));
	assert.isUndefined(parseStakes([...BASE, 9101, 0, 1, 2, 3]));
	assert.isUndefined(parseStakes(withStakes([1, 2, 3])));
});

test("the tip names a Game 7, an elimination game and the season series", () => {
	for (let gid = 1; gid <= 30; gid++) {
		const g7 = play(gid, [TIP], {
			playoffs: true,
			game: withStakes([3, 3, 4, 0, 0, 0]),
		})[0]!.note;
		assert.match(g7, /Game 7|one game to settle it/, g7);
		const elim = play(gid, [TIP], {
			playoffs: true,
			game: withStakes([1, 3, 4, 0, 0, 0]),
		})[0]!.note;
		assert.match(
			elim,
			/elimination|close it out|one win away|finish the series|Win or go home|keep their season going/,
			elim,
		);
		assert.notMatch(elim, /Game 7/);
		const h2h = play(gid, [TIP], { game: withStakes([0, 0, 0, 2, 0, 0]) })[0]!
			.note;
		assert.match(h2h, /Celtics .*(won all 2 meetings|2-0)/, h2h);
		const none = play(gid, [TIP], { game: BASE })[0]!.note;
		assert.notMatch(none, /series|meetings|rematch|Game \d/);
	}
});

test("the final horn says where the series stands", () => {
	const fin = (gid: number, st: number[], winner: 0 | 1) => {
		const out = play(
			gid,
			[
				{ type: "fgaTp", t: winner, pid: winner, clock: 30, poss: 12 },
				{ type: "tp", t: winner, pid: winner, clock: 30, pts: 3 },
				{ type: "gameOver", clock: 0 },
			],
			{ playoffs: true, game: withStakes(st) },
		);
		return out.at(-1)!.note;
	};
	for (let gid = 1; gid <= 30; gid++) {
		assert.match(fin(gid, [3, 2, 4, 0, 0, 0], 0), /4-2/);
		assert.match(fin(gid, [3, 2, 4, 0, 0, 0], 1), /Game 7/);
		assert.match(fin(gid, [3, 0, 4, 0, 0, 0], 0), /sweep|4-0/i);
		assert.match(fin(gid, [0, 2, 4, 0, 0, 0], 0), /stay alive|2-1/);
		assert.notMatch(fin(gid, [0, 0, 0, 3, 0, 0], 0), /series/);
	}
});

test("clutch time is framed once, only late in a close final period", () => {
	let seen = 0;
	const CLUTCH =
		/Clutch time|clutch time|crunch time|Crunch time|Inside the last five minutes|Down the stretch we go/;
	for (let gid = 1; gid <= 60; gid++) {
		const ev: any[] = [
			{ type: "period", period: 2, clock: 720 },
			{ type: "period", period: 3, clock: 720 },
			{ type: "period", period: 4, clock: 720 },
		];
		let clock = 400;
		for (let k = 0; k < 8; k++) {
			const t = (k % 2) as 0 | 1;
			ev.push(
				{ type: "fgaMidRange", t, pid: t, clock, poss: 12 },
				{ type: "fgMidRange", t, pid: t, clock, pts: 2 },
			);
			clock -= 25;
		}
		const out = play(gid, ev);
		const hits = out.filter((o) => CLUTCH.test(o.note));
		assert.isAtMost(hits.length, 1);
		if (hits.length === 1) {
			seen += 1;
		}
		// (a blowout never gets it)
		const blow: any[] = [
			{ type: "period", period: 4, clock: 720 },
			{ type: "fgaTp", t: 0, pid: 0, clock: 400, poss: 12 },
			{ type: "tp", t: 0, pid: 0, clock: 400, pts: 20 },
		];
		for (let k = 0; k < 8; k++) {
			blow.push(
				{ type: "fgaTp", t: 0, pid: 0, clock: 290 - k * 10, poss: 12 },
				{ type: "tp", t: 0, pid: 0, clock: 290 - k * 10, pts: 3 },
			);
		}
		const b = play(gid, blow).filter((o) => CLUTCH.test(o.note));
		assert.strictEqual(b.length, 0, b[0]?.note);
	}
	assert.isAbove(seen, 20);
});

test("a defender's second charge of the game is counted", () => {
	let seen = 0;
	let taken = 0;
	for (let gid = 1; gid <= 40; gid++) {
		const out = play(gid, [
			{ type: "offFoul", t: 0, pid: 0, pidDefense: 1, clock: 600, poss: 8 },
			{ type: "offFoul", t: 0, pid: 2, pidDefense: 1, clock: 500, poss: 8 },
		]);
		const notes = out.filter((o) => o.type === "offFoul").map((o) => o.note);
		assert.notMatch(
			notes[0] ?? "",
			/offensive fouls? (now|drawn|number)|has drawn tonight/i,
		);
		// (when the second offensive foul is worded as a charge Hammonds took, the note counts it)
		const second = out.filter((o) => o.type === "offFoul")[1]!;
		if (/Marcus Hammonds/.test(second.text) && /charge/i.test(second.text)) {
			taken += 1;
			if (
				/offensive fouls? (now|drawn)|has drawn tonight|number \d drawn/.test(
					notes[1] ?? "",
				)
			) {
				seen += 1;
			}
		}
	}
	assert.isAbove(taken, 10);
	assert.strictEqual(seen, taken);
});

test("All-Star Game color only in an exhibition", () => {
	const ALL = /All-Star|closeouts are optional|defense is very much optional/;
	let seen = 0;
	for (let gid = 1; gid <= 40; gid++) {
		const ev: any[] = [];
		for (let k = 0; k < 20; k++) {
			ev.push(
				{ type: "fgaTp", t: 0, pid: 0, clock: 700 - k * 20, poss: 12 },
				{ type: "tp", t: 0, pid: 0, clock: 700 - k * 20, pts: 3 },
			);
		}
		const ex = play(gid, ev, { exhibition: true });
		if (ex.some((o) => ALL.test(o.note))) {
			seen += 1;
		}
		const reg = play(gid, ev);
		assert.isFalse(reg.some((o) => ALL.test(o.note)));
	}
	assert.isAbove(seen, 5);
});
