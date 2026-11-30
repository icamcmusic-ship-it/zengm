// @ts-nocheck (node-only script, like pop.script.test.ts)
/* eslint-disable no-undef */
// Player progression audit (docs/audit-progression.md): runs the rating-inflation population model (popModel.ts, real develop /
// draft / retirement code, no games) and records every player's ovr and ratings each regular season, then prints NBA-style
// progression metrics: ovr age curve, year-to-year volatility, peak ages, draft outcomes, career lengths, top-player ovr, invariants.
//   RUN_PROG_AUDIT=1 PA_SEASONS=15 PA_SEED=1 PA_CONFIG=newDefaults node_modules/.bin/vitest run --project basketball \
//     src/test/ratingInflation/progressionAudit.script.test.ts
import { writeFileSync } from "node:fs";
import { test } from "vitest";
import { OFF } from "./harness.ts";
import { TOGGLES } from "./toggles.ts";
import { runPopModel } from "./popModel.ts";
import { calibrateTopTailOptions } from "../../worker/core/league/create/calibrateTopTail.ts";

const KEYS = [
	"hgt",
	"stre",
	"spd",
	"jmp",
	"endu",
	"ins",
	"dnk",
	"ft",
	"fg",
	"tp",
	"oiq",
	"diq",
	"drb",
	"pss",
	"reb",
];

test.skipIf(!process.env.RUN_PROG_AUDIT)(
	"progression audit",
	async () => {
		const env = process.env;
		const seasons = Number(env.PA_SEASONS ?? 15);
		const config = env.PA_CONFIG ?? "newDefaults";
		const seed = Number(env.PA_SEED ?? 1);
		// PA_NO_CALIBRATE=1: a new league's top tail as generated (calibrateTopTail.ts off), to measure what it calibrates
		calibrateTopTailOptions.enabled = !env.PA_NO_CALIBRATE;
		// pid -> { born, draft, seasons: { [season]: {ovr, pot, tid, r} } }
		const hist = new Map();
		const bad = [];
		const top = [];
		await runPopModel({
			config,
			settings: { ...OFF, ...TOGGLES[config] },
			seed,
			seasons,
			onRegularSeason: (players) => {
				const ovrs = [];
				for (const p of players) {
					const r = p.ratings.at(-1);
					const season = r.season;
					for (const k of [...KEYS, "ovr", "pot"]) {
						const v = r[k];
						if (
							typeof v !== "number" ||
							!Number.isFinite(v) ||
							v < 0 ||
							v > 100
						) {
							bad.push({ pid: p.pid, k, v, season });
						}
					}
					let h = hist.get(p.pid);
					if (!h) {
						h = { born: p.born.year, draft: { ...p.draft }, s: {} };
						hist.set(p.pid, h);
					}
					h.draft = { ...p.draft };
					h.s[season] = {
						ovr: r.ovr,
						pot: r.pot,
						tid: p.tid,
						r: Object.fromEntries(KEYS.map((k) => [k, r[k]])),
					};
					if (p.tid >= 0) {
						ovrs.push(r.ovr);
					}
				}
				ovrs.sort((a, b) => b - a);
				top.push({
					top1: ovrs[0],
					top10: ovrs.slice(0, 10).reduce((a, b) => a + b, 0) / 10,
					mean: ovrs.reduce((a, b) => a + b, 0) / ovrs.length,
					n150: ovrs[149],
				});
			},
		});
		const out = {
			config,
			seed,
			seasons,
			bad: bad.slice(0, 50),
			nBad: bad.length,
			top,
			players: [...hist.entries()],
		};
		writeFileSync(env.PA_OUT ?? "/tmp/progAudit.json", JSON.stringify(out));
		console.log("done", hist.size, "players, bad", bad.length);
	},
	24 * 3600 * 1000,
);
