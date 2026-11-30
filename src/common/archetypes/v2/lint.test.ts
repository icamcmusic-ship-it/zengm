// audit L1 2061: the contradiction lint on a generated league (sample.testutil.ts, Expanded Ratings and Sub-Ratings on): no label
// may contradict its ratings (v2/lint.ts). The multi-season run with traits and stickiness is
// player/archetypeLint.script.test.ts.
import { assert, test } from "vitest";
import {
	DEFAULT_NORMS_EXPANDED,
	SCORING_ARCHETYPES,
	buildNorms,
} from "../index.ts";
import { positionOf } from "../position.ts";
import { sampleLeague } from "../sample.testutil.ts";
import { classifyV2Label } from "./engine.ts";
import { ratingQuantiles } from "./gateScale.ts";
import { labelContradictions, pdefMedians } from "./lint.ts";
import { nounGroupQuantiles } from "./nouns.ts";
import { GUARD_POS } from "./nouns.ts";

test("no label contradicts its ratings (finishing on low dnk, 2-Way without perimeter D, rim words on guards, Four off F/PF)", async () => {
	const sample = await sampleLeague(300, "lint", 13, 38, true);
	const rows = sample.map((s) => ({
		ratings: s.ratings,
		ovr: s.ovr,
		pos: positionOf(s.ratings),
		age: s.age,
	}));
	const nq = ratingQuantiles(rows);
	const norms = {
		...buildNorms(rows, SCORING_ARCHETYPES, DEFAULT_NORMS_EXPANDED),
		bias: DEFAULT_NORMS_EXPANDED.bias,
		prospect: DEFAULT_NORMS_EXPANDED.prospect,
		nq,
		ng: nounGroupQuantiles(rows),
	};
	const med = pdefMedians(rows.map((x) => ({ r: x.ratings, pos: x.pos })));
	const bad: string[] = [];
	for (const [i, s] of sample.entries()) {
		const pos = rows[i]!.pos;
		const label = classifyV2Label(s.ratings, {
			norms,
			pos,
			ovr: s.ovr,
			pot: s.ovr,
			age: s.age,
		});
		const p = labelContradictions({
			name: label,
			r: s.ratings,
			pos,
			rq: nq,
			pdefMedian: GUARD_POS.has(pos) ? med.guard : med.wing,
			shownTraits: {},
		});
		if (p.length > 0) {
			bad.push(`${label} (${pos}): ${p.join("; ")}`);
		}
	}
	assert.deepEqual(bad, []);
}, 120_000);
