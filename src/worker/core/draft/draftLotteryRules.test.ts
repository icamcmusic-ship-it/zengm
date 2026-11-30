import { assert, describe, test } from "vitest";
import { makeSeededRandom } from "../../../common/random.ts";
import {
	getDraftLotteryProbs,
	simLottery,
	simLotteryWithRules,
} from "./draftLottery.ts";
import { getLotteryInfo } from "./genOrder.ts";
import type { DraftLotteryResult } from "../../../common/types.ts";

const NHL2021 = [
	185, 135, 115, 95, 85, 75, 65, 60, 50, 35, 30, 25, 20, 15, 5, 5,
];

describe("lottery max jump and ineligible teams (NHL 2021/2022)", () => {
	test("a winner moves up at most 10 spots; the pick it can't reach goes to the worst team left", () => {
		Math.random = makeSeededRandom(7);
		const N = 20000;
		let seed16First = 0;
		let seed1Worst = 0;
		let jumpedFrom12Plus = 0;
		for (let i = 0; i < N; i++) {
			const order = simLottery("nhl2021", NHL2021, 2, undefined, undefined, {
				maxJump: 10,
			});
			assert.lengthOf(order, NHL2021.length);
			assert.strictEqual(new Set(order).size, NHL2021.length);
			order.forEach((index, pick) => {
				// Never more than 10 spots up
				assert.isAtMost(index - pick, 10);
			});
			if (order[0] === 15) {
				seed16First += 1;
			}
			seed1Worst = Math.max(seed1Worst, order.indexOf(0) + 1);
			if (order[0]! >= 11 || order[1]! >= 12) {
				jumpedFrom12Plus += 1;
			}
		}
		assert.strictEqual(seed16First, 0);
		assert.strictEqual(jumpedFrom12Plus, 0);
		// Worst team: 1st, 2nd or 3rd (two draws, at most one team can pass it twice... NHL: drops at most 2 spots)
		assert.isAtMost(seed1Worst, 3);
	});

	test("bubble winner lands 10 spots up and the No. 1 pick goes to the last-place team", () => {
		// Rig: seed 14 (index 13) wins draw 1, via a lottery with only it eligible for the first draw
		const { order, winners } = simLotteryWithRules(
			[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 10, 0, 0],
			1,
			{ maxJump: 10 },
			undefined,
		);
		assert.deepEqual(winners, [13]);
		assert.strictEqual(order[0], 0, "No. 1 goes to the last-place team");
		assert.strictEqual(order[3], 13, "the winner moves up 10, to No. 4");
		assert.deepEqual(order.slice(0, 5), [0, 1, 2, 13, 3]);
	});

	test("ineligible teams never win a draw but keep their place otherwise", () => {
		Math.random = makeSeededRandom(3);
		for (let i = 0; i < 5000; i++) {
			const { order, winners } = simLotteryWithRules(
				NHL2021,
				2,
				{ maxJump: 10, ineligible: [0, 1] },
				undefined,
			);
			assert.notInclude(winners, 0);
			assert.notInclude(winners, 1);
			assert.strictEqual(new Set(order).size, NHL2021.length);
		}
	});

	test("probabilities with a jump cap: nobody outside the bottom 11 at No. 1, the worst team gets more than its 18.5%", () => {
		Math.random = makeSeededRandom(11);
		const input: DraftLotteryResult<false> = {
			draftType: "nhl2021",
			season: 2026,
			maxJump: 10,
			result: NHL2021.map((chances, i) => ({
				tid: i,
				originalTid: i,
				chances,
				dpid: i,
				pick: undefined,
			})),
		};
		const { probs } = getDraftLotteryProbs(input, "nhl2021", 2);
		assert.isAbove(probs![0]![0]!, 0.2);
		for (let i = 11; i < NHL2021.length; i++) {
			assert.isBelow(probs![i]![0] ?? 0, 1e-9);
		}
	});
});

describe("nba1990", () => {
	test("the 1990-93 format: 11 lottery teams weighted 11..1", () => {
		const info = getLotteryInfo("nba1990", 14, 0);
		assert.deepEqual(info.chances, [11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
		assert.strictEqual(info.numToPick, 3);
		const small = getLotteryInfo("nba1990", 7, 0);
		assert.deepEqual(small.chances, [7, 6, 5, 4, 3, 2, 1]);
	});
});
