// @ts-nocheck (node-only script)
/* eslint-disable no-undef */
// Prospect generation audit (docs/audit-prospects.md), paired before/after: generates draft classes, each from its own fresh league (new
// league defaults) and seeded random numbers (like draft/classBench.script.test.ts), once with the prospect skill knee off and once on,
// and writes every prospect (ratings, sub-ratings, ovr/pot/value, label) of both runs. The knee runs after everything random about a
// class, so the same pid is the same prospect in both runs.
//   RUN_PROSPECT_CLASSES=1 PRC_CLASSES=40 PRC_OUT=/path.json node_modules/.bin/vitest run --project basketball \
//     src/test/prospectAudit/prospectClasses.script.test.ts
import { writeFileSync } from "node:fs";
import { test } from "vitest";
import { DEFAULT_LEVEL } from "../../common/budgetLevels.ts";
import { PHASE, PLAYER } from "../../common/constants.ts";
import { nativeFeatureNewLeagueDefaults } from "../../common/nativeFeatures.ts";
import { Rng } from "../../common/ratingsBuilds/rng.ts";
import { mockIDBLeague, resetCache, resetG } from "../helpers.ts";
import { idb } from "../../worker/db/index.ts";
import { g } from "../../worker/util/index.ts";
import { draft } from "../../worker/core/index.ts";
import {
	resetArchetypeNorms,
	fuzzedArchetypeLabel,
} from "../../worker/core/player/archetype.ts";
import { DEFAULT_NORMS } from "../../common/archetypes/index.ts";
import { prospectSkillKneeOptions } from "../../worker/core/player/prospectVariety.ts";
import { prospectSubKneeOptions } from "../../common/subRatingsGen.ts";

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
	"wng",
	"pdef",
	"idef",
	"oreb",
	"dreb",
	"csh",
	"dsh",
	"bsc",
];

test.skipIf(!process.env.RUN_PROSPECT_CLASSES)(
	"prospect classes",
	async () => {
		const env = process.env;
		const n = Number(env.PRC_CLASSES ?? 40);
		const realRandom = Math.random;
		const realNow = Date.now;
		Date.now = () => 1_700_000_000_000;
		const out = { off: [], on: [] };
		for (const mode of ["off", "on"]) {
			prospectSkillKneeOptions.enabled = mode === "on";
			prospectSubKneeOptions.enabled = mode === "on";
			for (let i = 0; i < n; i++) {
				const rng = new Rng(`prospectClasses|${i}`);
				Math.random = () => rng.random();
				resetG();
				Object.assign(g, nativeFeatureNewLeagueDefaults(), {
					lid: i,
					phase: PHASE.DRAFT_LOTTERY,
					playerTraitsSeed: 12345,
				});
				idb.league = mockIDBLeague();
				await resetCache({});
				resetArchetypeNorms();
				const season = g.get("season");
				await draft.genPlayers(season, DEFAULT_LEVEL);
				const players = (
					await idb.cache.players.indexGetAll("playersByTid", PLAYER.UNDRAFTED)
				).sort((a, b) => b.value - a.value);
				players.forEach((p, j) => {
					const r = p.ratings.at(-1);
					let label;
					if (j < 60) {
						const { sub: _s, ...rr } = r;
						label = fuzzedArchetypeLabel(rr, 0, DEFAULT_NORMS, {
							ovr: r.ovr,
							pot: r.pot,
						});
					}
					out[mode].push({
						cls: i,
						pid: p.pid,
						rank: j + 1,
						age: season - p.born.year,
						ovr: r.ovr,
						pot: r.pot,
						value: p.value,
						r: Object.fromEntries(KEYS.map((k) => [k, r[k]])),
						sub: r.sub,
						label,
					});
				});
			}
		}
		Math.random = realRandom;
		Date.now = realNow;
		prospectSkillKneeOptions.enabled = true;
		prospectSubKneeOptions.enabled = true;
		writeFileSync(env.PRC_OUT ?? "prospectClasses.json", JSON.stringify(out));
		console.log("done");
	},
	24 * 3600 * 1000,
);
