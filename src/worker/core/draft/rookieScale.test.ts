import { assert, beforeEach, describe, test } from "vitest";
import { resetG } from "../../../test/helpers.ts";
import { g } from "../../util/index.ts";
import getRookieSalaries, { getRookieSalary } from "./getRookieSalaries.ts";
import {
	addRookieScaleOptions,
	chainRookieOption,
} from "../contract/rookieScale.ts";
import { applyOptionDecision } from "../contract/options.ts";
import type { Contract } from "../../../common/types.ts";

describe("rookie scale", () => {
	beforeEach(() => {
		resetG();
		g.setWithoutSavingToDB("numActiveTeams", 30);
		g.setWithoutSavingToDB("numDraftRounds", 2);
		g.setWithoutSavingToDB("draftPickAutoContractRounds", 1);
		g.setWithoutSavingToDB("draftPickAutoContractPercent", 25);
	});

	test("exponential decay: No. 1 at 25% of the max, No. 30 about twice the minimum, second round the minimum", () => {
		const min = g.get("minContract");
		const max = g.get("maxContract");
		const s = getRookieSalaries();
		assert.lengthOf(s, 60);
		assert.closeTo(s[0]!, max / 4, 10);
		assert.closeTo(s[29]! / min, 2, 0.05);
		for (let i = 1; i < 30; i++) {
			assert.isBelow(s[i]!, s[i - 1]!);
		}
		// The NBA shape (approx.): No. 10 ~40-55% of No. 1, No. 20 ~25-32%
		assert.isAbove(s[9]! / s[0]!, 0.4);
		assert.isBelow(s[9]! / s[0]!, 0.56);
		assert.isAbove(s[19]! / s[0]!, 0.24);
		assert.isBelow(s[19]! / s[0]!, 0.33);
		for (let i = 30; i < 60; i++) {
			assert.strictEqual(s[i], min);
		}
	});

	test("lookup is clamped when the table is shorter than the draft", () => {
		const s = getRookieSalaries();
		assert.strictEqual(getRookieSalary(1, 1), s[0]);
		assert.strictEqual(getRookieSalary(3, 5), s.at(-1));
		assert.strictEqual(getRookieSalary(1, 0), s[0]);
		g.setWithoutSavingToDB("numActiveTeams", 0);
		assert.strictEqual(getRookieSalary(1, 1), g.get("minContract"));
	});

	test("team options: first round 2 + 2 (chained), second round 1 + 1", () => {
		const c: Contract = {
			type: "rookie",
			start: 2026,
			amounts: [5000, 5000, 5000],
			payments: [],
		};
		addRookieScaleOptions(c, 1);
		assert.deepEqual(c.option, { type: "team", season: 2028, chain: 1 });
		assert.isTrue(applyOptionDecision(c, "exercised"));
		assert.deepEqual(c.amounts, [5000, 5000, 5000, 5000]);
		assert.deepEqual(c.option, { type: "team", season: 2029 });
		assert.isFalse(chainRookieOption(c));
		// Declining the year 4 option ends it after year 3
		assert.isTrue(applyOptionDecision(c, "declined"));
		assert.lengthOf(c.amounts, 3);

		const r2: Contract = {
			type: "rookie",
			start: 2026,
			amounts: [1200, 1200],
			payments: [],
		};
		addRookieScaleOptions(r2, 2);
		assert.deepEqual(r2.option, { type: "team", season: 2027 });
		assert.isTrue(applyOptionDecision(r2, "exercised"));
		assert.lengthOf(r2.amounts, 2);
	});
});
