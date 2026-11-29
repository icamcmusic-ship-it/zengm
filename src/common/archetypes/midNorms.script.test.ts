/* eslint-disable no-undef */
// @ts-nocheck
// Rebuilds only the "mid" dimension's tables (league and prospect quantiles, position quantiles, height beta) of norms.data.ts or, with
// ARCH_EXPANDED=1, normsExpanded.data.ts, from the same reference samples as calibrate.script.test.ts, after the mid dimension moved to
// the mid-range make composite (ratings audit R7). Prints JSON for patching the data file: RUN_MID_NORMS=1 [ARCH_EXPANDED=1] vitest ...
import { writeFileSync } from "node:fs";
import { test } from "vitest";
import { buildBaseNorms } from "./norms.ts";
import { positionFor } from "./position.ts";
import { sampleLeague } from "./sample.testutil.ts";

const EXPANDED = Boolean(process.env.ARCH_EXPANDED);

test.skipIf(!process.env.RUN_MID_NORMS)(
	"mid norms",
	async () => {
		const round = (xs: number[]) =>
			xs.map((x) => Math.round(x * 10000) / 10000);
		const sample = await sampleLeague(8000, "norms-v2", 13, 38, EXPANDED);
		for (const p of sample) {
			p.pos = positionFor(p.ratings, true);
		}
		const league = buildBaseNorms(sample);
		const prospects = buildBaseNorms(
			(await sampleLeague(4000, "norms-prospects-read", 0, 0, EXPANDED)).map(
				(p) => ({ ...p, pos: positionFor(p.ratings, true) }),
			),
		);
		const pick = (n) => ({
			q: round(n.q.mid),
			beta: n.beta.mid,
			pq: n.pq
				? Object.fromEntries(Object.entries(n.pq).map(([b, t]) => [b, t.mid]))
				: undefined,
		});
		const out = { league: pick(league), prospect: pick(prospects) };
		writeFileSync(
			process.env.MID_NORMS_OUT ?? "/dev/stdout",
			JSON.stringify(out),
		);
	},
	3600 * 1000,
);
