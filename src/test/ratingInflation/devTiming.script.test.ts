// @ts-nocheck (node-only script, like pop.script.test.ts)
/* eslint-disable no-undef */
// Timing of the development-heavy steps (progression audit item 4: pot sims): new league creation (random players, 20 simulated draft
// classes developed) and one draft class's generation, newDefaults settings, a few repetitions.
//   RUN_DEV_TIMING=1 [DT_REPS=3] node_modules/.bin/vitest run --project basketball src/test/ratingInflation/devTiming.script.test.ts
import { appendFileSync } from "node:fs";
import { test } from "vitest";
import { OFF, createLeague, mulberry32 } from "./harness.ts";
import { TOGGLES } from "./toggles.ts";
import { draft } from "../../worker/core/index.ts";
import { g } from "../../worker/util/index.ts";
import { DEFAULT_LEVEL } from "../../common/budgetLevels.ts";

test.skipIf(!process.env.RUN_DEV_TIMING)(
	"development timing",
	async () => {
		const reps = Number(process.env.DT_REPS ?? 3);
		const origRandom = Math.random;
		const create = [];
		const classes = [];
		try {
			for (let i = 0; i < reps; i++) {
				Math.random = mulberry32(100 + i);
				let t0 = performance.now();
				await createLeague({ ...OFF, ...TOGGLES.newDefaults });
				create.push(performance.now() - t0);
				t0 = performance.now();
				await draft.genPlayers(g.get("season") + 3, DEFAULT_LEVEL);
				classes.push(performance.now() - t0);
			}
		} finally {
			Math.random = origRandom;
		}
		const fmt = (xs) =>
			`${(xs.reduce((a, b) => a + b, 0) / xs.length / 1000).toFixed(2)} s (${xs.map((x) => (x / 1000).toFixed(2)).join(", ")})`;
		appendFileSync(
			process.env.DT_OUT ?? "/dev/stdout",
			`TIMING league creation ${fmt(create)}\n`,
		);
		appendFileSync(
			process.env.DT_OUT ?? "/dev/stdout",
			`TIMING draft class ${fmt(classes)}\n`,
		);
	},
	3600 * 1000,
);
