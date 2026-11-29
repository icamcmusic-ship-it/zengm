// @ts-nocheck (node-only script, like marginSlope.script.test.ts)
/* eslint-disable no-undef */
// Game-to-game noise (docs/sim-audit.md): the same pairs of teams play each other many times at a neutral site (no injuries), so the
// spread of the margin within a pair is the sim's pure game noise, without team strength. The NBA's is about 11-12 points (the SD of
// a game's margin around what the two teams' ratings and home court predict). Each config switches settings off on top of the
// new-league defaults (in-process, like marginSlope.script.test.ts), to see which part of the sim adds noise. Run with
//   RUN_NOISE=1 npx vitest run --project basketball --maxWorkers=1 --silent=false src/test/parity/gameNoise.script.test.ts
// Env: NOISE_SEED (default 1), NOISE_PAIRS (default 12), NOISE_REPS (games per pair and config, default 30),
// NOISE_CONFIGS (JSON array of {name, set, const} on top of the defaults; default: the list below; const changes constant objects of
// simSettings.ts for that config, e.g. {"SIM_FIX_RUNS":{"momBump":0}}, and puts them back afterwards)
import { test } from "vitest";
import GameSim from "../../worker/core/GameSim.basketball/index.ts";
import loadTeams from "../../worker/core/game/loadTeams.ts";
import { idb } from "../../worker/db/index.ts";
import {
	ALL_ON,
	createLeague,
	mulberry32,
} from "../ratingInflation/harness.ts";
import * as simSettings from "../../worker/core/GameSim.basketball/simSettings.ts";

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const r = (x: number, d = 2) => Math.round(x * 10 ** d) / 10 ** d;

const DEFAULT_CONFIGS = [
	{ name: "defaults", set: {} },
	{ name: "-smartEndgame", set: { smartEndgame: false } },
	{ name: "-shotShareModel", set: { shotShareModel: false } },
	{ name: "-starClutchCal", set: { starClutchCal: false } },
	{ name: "-realisticPossessions", set: { realisticPossessions: false } },
	{ name: "-simFixes", set: { simFixes: false } },
	{ name: "-realisticRotations", set: { realisticRotations: false } },
	{ name: "-playerTraits", set: { playerTraits: false } },
	{
		name: "-coachSystems/Decisions",
		set: { coachSystems: false, coachDecisions: false },
	},
	{
		name: "-matchup/spacing",
		set: { matchupDefense: false, spacingCreation: false },
	},
	{ name: "-scheduleLoad", set: { scheduleLoad: false } },
	{
		name: "all sim extras off",
		set: {
			smartEndgame: false,
			shotShareModel: false,
			starClutchCal: false,
			realisticPossessions: false,
			simFixes: false,
			realisticRotations: false,
			playerTraits: false,
			coachSystems: false,
			coachDecisions: false,
			matchupDefense: false,
			spacingCreation: false,
			scheduleLoad: false,
			realisticPlayTypes: false,
			featureOffEmphasis: false,
			featureShotProfiles: false,
			positionalComposites: false,
			realisticTurnovers: false,
			technicalFouls: false,
			featureTwoKBadges: false,
		},
	},
];

test.skipIf(!process.env.RUN_NOISE)(
	"game noise",
	async () => {
		if (globalThis.IDBRequest === undefined) {
			await import("fake-indexeddb/auto");
		}
		const seed = Number(process.env.NOISE_SEED ?? 1);
		const nPairs = Number(process.env.NOISE_PAIRS ?? 12);
		const reps = Number(process.env.NOISE_REPS ?? 30);
		const configs = process.env.NOISE_CONFIGS
			? JSON.parse(process.env.NOISE_CONFIGS)
			: DEFAULT_CONFIGS;
		const origRandom = Math.random;
		for (const cfg of configs) {
			const saved = {};
			for (const [k, v] of Object.entries(cfg.const ?? {})) {
				saved[k] = { ...simSettings[k] };
				Object.assign(simSettings[k], v);
			}
			// The same league (rosters) for every config
			Math.random = mulberry32(seed);
			await createLeague({ ...ALL_ON, ...cfg.set });
			const tids = (await idb.cache.teams.getAll())
				.filter((t) => !t.disabled)
				.map((t) => t.tid);
			const pairs = [];
			for (let i = 0; i < nPairs; i++) {
				pairs.push([
					tids[(2 * i) % tids.length],
					tids[(2 * i + 1) % tids.length],
				]);
			}
			Math.random = mulberry32(seed * 1000 + 7);
			let ssWithin = 0;
			let dfWithin = 0;
			let ssPtsWithin = 0;
			let dfPts = 0;
			const absM = [];
			let ot = 0;
			let close3 = 0;
			let blow20 = 0;
			let pts = 0;
			let poss = 0;
			let n = 0;
			for (const [a, b] of pairs) {
				const ms = [];
				const p0 = [];
				for (let k = 0; k < reps; k++) {
					const teams = await loadTeams([a, b], {});
					const res = new GameSim({
						gid: n,
						teams: [teams[a], teams[b]],
						baseInjuryRate: 0,
						doPlayByPlay: false,
						homeCourtFactor: 1,
						allStarGame: false,
						neutralSite: true,
					}).run();
					const [t0, t1] = res.team;
					const m = t0.stat.pts - t1.stat.pts;
					ms.push(m);
					p0.push(t0.stat.pts);
					absM.push(Math.abs(m));
					if (res.overtimes > 0) ot += 1;
					if (Math.abs(m) <= 3) close3 += 1;
					if (Math.abs(m) >= 20) blow20 += 1;
					for (const t of res.team) {
						pts += t.stat.pts;
						poss += t.stat.fga - t.stat.orb + t.stat.tov + 0.44 * t.stat.fta;
					}
					n += 1;
				}
				const mm = mean(ms);
				ssWithin += ms.reduce((acc, m) => acc + (m - mm) ** 2, 0);
				dfWithin += ms.length - 1;
				const mp = mean(p0);
				ssPtsWithin += p0.reduce((acc, x) => acc + (x - mp) ** 2, 0);
				dfPts += p0.length - 1;
			}
			Math.random = origRandom;
			for (const [k, v] of Object.entries(saved)) {
				Object.assign(simSettings[k], v);
			}
			process.stdout.write(
				`NOISE ${JSON.stringify({
					name: cfg.name,
					games: n,
					marginNoiseSd: r(Math.sqrt(ssWithin / dfWithin)),
					teamPtsNoiseSd: r(Math.sqrt(ssPtsWithin / dfPts)),
					absMargin: r(mean(absM)),
					otPct: r((100 * ot) / n, 1),
					le3Pct: r((100 * close3) / n, 1),
					ge20Pct: r((100 * blow20) / n, 1),
					pts: r(pts / n / 2, 1),
					poss: r(poss / n / 2, 1),
				})}\n`,
			);
		}
	},
	24 * 60 * 60 * 1000,
);
