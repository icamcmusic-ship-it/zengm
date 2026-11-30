import { assert, test } from "vitest";
import {
	decodePlayByPlay,
	encodePlayByPlay,
} from "../../../common/pbpFlavor/store.ts";
import { parseReturns } from "../../../common/pbpFlavor/story.ts";
import { describeGame, simulateGame } from "./simLiveGameForTests.ts";

// Content round 6: the shot's matchup defender (pidDef) and help defender at the rim (pidHelp) on the sim's shot attempts, stored (version
// 5) and worded (content6.ts); and the first game back from an injury (pbpGameContext.ts returns, story.ts)

const BAD = /undefined|NaN|\bnull\b|\[object|\${/;
const FGA = /^fga/;
const SETTINGS = { matchupDefense: true, simFixes: true };
const BASE = [40, 20, 2, 3, 30, 0, 38, 22, 1, 5, 30, 0];

const strip = (events: any[]) =>
	events.map((e) => {
		if (e && FGA.test(e.type)) {
			const { pidDef, pidHelp, ...rest } = e;
			return rest;
		}
		return e;
	});

test("shot attempts carry the matchup defender (and the help at the rim), stored and decoded; version 4 strings have neither", async () => {
	const { events } = await simulateGame(11, SETTINGS);
	const fga = events.filter((e) => FGA.test(e.type));
	const withDef = fga.filter((e) => typeof e.pidDef === "number");
	assert.isAbove(withDef.length / fga.length, 0.9);
	assert.isAbove(fga.filter((e) => typeof e.pidHelp === "number").length, 0);
	// the defender is on the other team
	const team = new Map<number, number>();
	for (const [t, tm] of events[0].boxScore.entries()) {
		for (const p of tm.player) {
			team.set(p.id, t);
		}
	}
	for (const e of withDef) {
		assert.notStrictEqual(team.get(e.pidDef), e.t);
		if (e.pidHelp !== undefined) {
			assert.notStrictEqual(team.get(e.pidHelp), e.t);
			assert.notStrictEqual(e.pidHelp, e.pidDef);
		}
	}
	const v5 = decodePlayByPlay(encodePlayByPlay(events)).events;
	const v4 = decodePlayByPlay(encodePlayByPlay(events, 4)).events;
	assert.deepStrictEqual(
		v5.filter((e) => FGA.test(e.type)).map((e) => e.pidDef),
		fga.map((e) => e.pidDef),
	);
	assert.isTrue(
		v4.every((e) => e.pidDef === undefined && e.pidHelp === undefined),
	);
	const growth =
		encodePlayByPlay(events).length - encodePlayByPlay(events, 4).length;
	assert.isBelow(growth, 2.5 * fga.length);
});

test("defender lines fire over a few games, read cleanly, and never for a game stored without defenders", async () => {
	const kinds = new Set<string>();
	let n = 0;
	for (const seed of [21, 22, 23, 24, 25, 26]) {
		const { events } = await simulateGame(seed, SETTINGS);
		const { out, session } = describeGame(seed, events[0], events);
		for (const c of session.defenseCalls()) {
			kinds.add(c.kind);
			n += 1;
		}
		for (const o of out) {
			assert.notMatch(o.r.note ?? "", BAD);
		}
		// an old stored game: no defenders, no defender lines
		const old = describeGame(seed, events[0], strip(events));
		const steals = old.session
			.defenseCalls()
			.filter((c) => c.kind !== "stealsOffHim");
		assert.strictEqual(steals.length, 0);
	}
	assert.isAbove(n, 3);
	assert.isAbove(kinds.size, 2);
});

test("first game back from an injury: at the tip (a starter) and his first basket; nothing without the context", async () => {
	const { events } = await simulateGame(31);
	const starter = events[0].boxScore[0].player[0].id;
	assert.deepStrictEqual(
		parseReturns([...BASE, 9103, 1, starter, 12, 1]).get(starter),
		{ missed: 12, what: "an ankle injury" },
	);
	const init = structuredClone(events[0]);
	init.boxScore[0].pbpGame = [...BASE, 9103, 1, starter, 12, 1];
	const withCtx = describeGame(31, init, [init, ...events.slice(1)]);
	const notes = withCtx.out.map((o) => o.r.note ?? "").join("\n");
	assert.match(notes, /12 games (with|out with) an ankle injury/);
	const kinds = withCtx.session.storyCalls().map((c) => c.kind);
	assert.include(kinds, "returns");
	const without = describeGame(31, events[0], events);
	assert.notMatch(
		without.out.map((o) => o.r.note ?? "").join("\n"),
		/ankle injury/,
	);
});
