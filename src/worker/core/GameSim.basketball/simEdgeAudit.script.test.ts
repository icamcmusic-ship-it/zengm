// @ts-nocheck (diagnostic script)
// Engine robustness probe for docs/audit-sim-offense.md: seeded games under edge cases (short rosters, foul-out limits, Elam, no threes,
// short shot clock, short quarters, many overtimes, All-Star), checking player sums = team totals, quarter sums, minutes, no negatives,
// made <= attempted, zone counts = FGA, and determinism (same seed twice). Prints one JSON line per case. Run with
//   SIM_EDGE=1 SIM_EDGE_OUT=/tmp/edge.jsonl npx vitest run --project basketball --maxWorkers=1 <this file>
import { afterAll, test } from "vitest";
// @ts-expect-error node types are not in the web tsconfig
import { appendFileSync } from "node:fs";
import GameSim from "./index.ts";
import loadTeams from "../game/loadTeams.ts";
import { g } from "../../util/index.ts";
import { resetG } from "../../../test/helpers.ts";
import { genTeams, withSeededRandom } from "./simLiveGameForTests.ts";

const env = (globalThis as any).process.env;
afterAll(() => resetG());

const KEYS = [
	"pts",
	"fg",
	"fga",
	"tp",
	"tpa",
	"ft",
	"fta",
	"orb",
	"drb",
	"ast",
	"tov",
	"stl",
	"blk",
	"pf",
];

const run = async (
	seed,
	settings,
	{ players = 15, allStarGame = false, injureAllBut } = {},
) =>
	withSeededRandom(seed, async () => {
		await genTeams(players);
		for (const [k, v] of Object.entries(settings)) g.setWithoutSavingToDB(k, v);
		const teams = await loadTeams([0, 1], {});
		if (injureAllBut !== undefined) {
			for (const t of [teams[0], teams[1]]) {
				t.player.forEach((p, i) => {
					if (i >= injureAllBut) {
						p.injured = true;
						p.injury = {
							type: "Test",
							gamesRemaining: 5,
							playingThrough: false,
						};
					}
				});
			}
		}
		const sim = new GameSim({
			gid: seed,
			teams: [teams[0], teams[1]],
			baseInjuryRate: g.get("injuryRate"),
			doPlayByPlay: true,
			homeCourtFactor: 1,
			allStarGame,
			neutralSite: allStarGame,
		});
		const t0 = performance.now();
		const res = sim.run();
		return { res, ms: performance.now() - t0 };
	});

const check = (res) => {
	const v = [];
	const np = g.get("numPeriods");
	const ql = g.get("quarterLength");
	const otl = g.get("overtimeLength");
	const npc = g.get("numPlayersOnCourt");
	for (const t of res.team) {
		for (const k of KEYS) {
			let s = 0;
			for (const p of t.player) {
				s += p.stat[k] ?? 0;
				if ((p.stat[k] ?? 0) < 0) v.push(`neg ${k}`);
			}
			if (Math.abs(s - (t.stat[k] ?? 0)) > 1e-9)
				v.push(`sum ${k} ${s} vs ${t.stat[k]}`);
		}
		const q = t.stat.ptsQtrs.reduce((a, b) => a + b, 0);
		if (q !== t.stat.pts) v.push(`ptsQtrs ${q} vs ${t.stat.pts}`);
		if (2 * t.stat.fg + t.stat.tp + t.stat.ft !== t.stat.pts)
			v.push("pts identity");
		let min = 0;
		for (const p of t.player) {
			min += p.stat.min;
			const s = p.stat;
			if (s.fg > s.fga || s.tp > s.tpa || s.ft > s.fta) v.push("made>att");
			if (
				(s.fgaAtRim ?? 0) +
					(s.fgaMidRange ?? 0) +
					(s.fgaLowPost ?? 0) +
					(s.tpa ?? 0) !==
				s.fga
			)
				v.push(`zones!=fga ${p.id}`);
		}
		const exp = npc * (np * ql + res.overtimes * otl);
		if (Number.isFinite(exp) && Math.abs(min - exp) > 1e-6 * exp + 1e-6)
			v.push(`minutes ${min.toFixed(2)} vs ${exp}`);
	}
	return [...new Set(v)];
};

const CASES = [
	["default", {}],
	["roster 5", {}, { players: 5 }],
	["roster 6, foul out at 2", { foulsNeededToFoulOut: 2 }, { players: 6 }],
	["4 healthy (11 injured)", {}, { injureAllBut: 4 }],
	["foul out at 1", { foulsNeededToFoulOut: 1 }],
	["no foul outs (0)", { foulsNeededToFoulOut: 0 }],
	["threes off", { threePointers: false }],
	["Elam", { elam: true, elamMinutes: 4, elamPoints: 24 }],
	["Elam in OT", { elam: true, elamOvertime: true, elamPoints: 8 }],
	["shot clock 10", { shotClockLength: 10 }],
	["shot clock 35", { shotClockLength: 35 }],
	["quarter 3 min", { quarterLength: 3 }],
	[
		"2 halves of 20, 5 fouls",
		{ numPeriods: 2, quarterLength: 20, foulsNeededToFoulOut: 5 },
	],
	["3-on-3", { numPlayersOnCourt: 3 }],
	["max 0 OT (ties allowed)", { maxOvertimes: 0 }],
	["OT 1 min", { overtimeLength: 1 }],
	["All-Star", {}, { allStarGame: true }],
];

test.skipIf(!env.SIM_EDGE)(
	"sim edge audit",
	{ timeout: 3600 * 1000 },
	async () => {
		for (const [name, settings, opts] of CASES) {
			const viol = {};
			let ot = 0;
			let ties = 0;
			let ms = 0;
			let err;
			const seeds = [11, 12, 13, 14, 15, 16, 17, 18];
			for (const seed of seeds) {
				try {
					const { res, ms: m } = await run(seed, settings, opts);
					ms += m;
					ot += res.overtimes;
					if (res.team[0].stat.pts === res.team[1].stat.pts) ties++;
					for (const x of check(res))
						viol[x.split(" ")[0] + " " + (x.split(" ")[1] ?? "")] = x;
				} catch (e) {
					err = `${seed}: ${e?.message ?? e}`.slice(0, 300);
				}
				resetG();
			}
			// determinism: the same seed twice
			let deterministic;
			try {
				const a = await run(21, settings, opts);
				resetG();
				const b = await run(21, settings, opts);
				resetG();
				deterministic =
					JSON.stringify(a.res.team.map((t) => t.stat)) ===
					JSON.stringify(b.res.team.map((t) => t.stat));
			} catch (e) {
				deterministic = `error ${e?.message}`;
			}
			const line = JSON.stringify({
				case: name,
				games: seeds.length,
				ot,
				ties,
				msPerGame: Math.round(ms / seeds.length),
				deterministic,
				err,
				violations: viol,
			});
			console.log(line);
			if (env.SIM_EDGE_OUT) appendFileSync(env.SIM_EDGE_OUT, `${line}\n`);
		}
	},
);
