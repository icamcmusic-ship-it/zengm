// @ts-nocheck (node-only script, like the rating-inflation scripts)
/* eslint-disable no-undef */
// Prospect generation audit (docs/audit-prospects.md), measurement only: runs the rating-inflation population model (popModel.ts:
// real league creation, draft classes, preseason development, retirement; no games) and records, at each regular season, every
// draft prospect of that year's class (final pre-draft ratings, ranked by value as the pop model drafts them) and every league
// player (base, expanded and sub-ratings, ovr/pot, age, draft year), plus archetype labels for prospects and rookies.
//   RUN_PROSPECT_AUDIT=1 PRA_SEASONS=12 PRA_SEED=1 PRA_OUT=/path.json node_modules/.bin/vitest run --project basketball \
//     src/test/prospectAudit/prospectAudit.script.test.ts
// PRA_NO_KNEE=1 turns the prospect skill knee off; PRA_NO_STEER=1 turns the archetype label steering of new classes off (ablation).
import { writeFileSync } from "node:fs";
import { test } from "vitest";
import { OFF } from "../ratingInflation/harness.ts";
import { TOGGLES } from "../ratingInflation/toggles.ts";
import { runPopModel } from "../ratingInflation/popModel.ts";
import { idb } from "../../worker/db/index.ts";
import { PLAYER } from "../../common/constants.ts";
import { fuzzedArchetypeLabel } from "../../worker/core/player/archetype.ts";
import { DEFAULT_NORMS } from "../../common/archetypes/index.ts";
import {
	labelSteerOptions,
	prospectSkillKneeOptions,
} from "../../worker/core/player/prospectVariety.ts";
import { SUB_DEFS } from "../../common/subRatings.ts";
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

const row = (p, r, extra) => ({
	pid: p.pid,
	age: r.season - p.born.year,
	dy: p.draft.year,
	tid: p.tid,
	ovr: r.ovr,
	pot: r.pot,
	value: p.value,
	r: Object.fromEntries(KEYS.map((k) => [k, r[k]])),
	sub: Array.isArray(r.sub) ? r.sub : undefined,
	...extra,
});
const label = (r) => {
	try {
		const { sub: _s, ...rr } = r;
		return fuzzedArchetypeLabel(rr, 0, DEFAULT_NORMS, {
			ovr: r.ovr,
			pot: r.pot,
		});
	} catch (e) {
		return `ERR ${e.message}`;
	}
};

test.skipIf(!process.env.RUN_PROSPECT_AUDIT)(
	"prospect audit",
	async () => {
		const env = process.env;
		const seasons = Number(env.PRA_SEASONS ?? 12);
		const seed = Number(env.PRA_SEED ?? 1);
		if (env.PRA_NO_STEER) labelSteerOptions.enabled = false;
		// PRA_NO_KNEE=1: prospects' skill sub-ratings as drawn (the knee off), the before of docs/audit-prospects.md Applied
		prospectSubKneeOptions.enabled = !env.PRA_NO_KNEE;
		prospectSkillKneeOptions.enabled = !env.PRA_NO_KNEE;
		const out = {
			seed,
			subNames: SUB_DEFS.map((d) => d.name),
			subBase: SUB_DEFS.map((d) => d.base),
			seasons: [],
		};
		await runPopModel({
			config: "newDefaults",
			settings: { ...OFF, ...TOGGLES.newDefaults },
			seed,
			seasons,
			onRegularSeason: async (players) => {
				const season = players[0].ratings.at(-1).season;
				const prospects = (
					await idb.cache.players.indexGetAll("playersByTid", PLAYER.UNDRAFTED)
				)
					.filter((p) => p.draft.year === season)
					.sort((a, b) => b.value - a.value);
				const s = { season, prospects: [], league: [] };
				prospects.forEach((p, i) => {
					const r = p.ratings.at(-1);
					s.prospects.push(
						row(p, r, { rank: i + 1, label: i < 60 ? label(r) : undefined }),
					);
				});
				for (const p of players) {
					const r = p.ratings.at(-1);
					const rookie = p.draft.year === season - 1;
					s.league.push(
						row(p, r, rookie || r.ovr >= 60 ? { label: label(r) } : {}),
					);
				}
				out.seasons.push(s);
			},
		});
		writeFileSync(env.PRA_OUT ?? "prospectAudit.json", JSON.stringify(out));
		console.log("done");
	},
	24 * 3600 * 1000,
);
