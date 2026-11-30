// Not a real test: audit measurement (docs/audit-draft.md). Simulates N lotteries per draft type with the pure
// simLottery and prints P(#1), P(top N), expected pick and worst-case pick per seed. Skipped unless LOTTERY_ODDS is set:
//   LOTTERY_ODDS=1 node_modules/.bin/vitest run --project basketball src/worker/core/draft/lotteryOdds.script.test.ts
import { test } from "vitest";
import { getLotteryMaxJump, simLottery } from "./draftLottery.ts";
import { getLotteryInfo } from "./genOrder.ts";

const env = (globalThis as any).process.env;
const N = Number(env.LOTTERY_ODDS_N ?? 100000);

const TABLES: Record<
	string,
	{ numToPick: number; chances: number[]; maxJump?: number }
> = {
	nba1994: {
		numToPick: 3,
		chances: [250, 199, 156, 119, 88, 63, 43, 28, 17, 11, 8, 7, 6, 5],
	},
	nba2019: {
		numToPick: 4,
		chances: [140, 140, 140, 125, 105, 90, 75, 60, 45, 30, 20, 15, 10, 5],
	},
	nhl2017: {
		numToPick: 3,
		chances: [185, 135, 115, 95, 85, 75, 65, 60, 50, 35, 30, 25, 20, 15, 10],
	},
	mlb2022: {
		numToPick: 6,
		chances: [
			1650, 1650, 1650, 1325, 1000, 750, 550, 390, 270, 180, 140, 110, 90, 76,
			62, 48, 36, 23,
		],
	},
	// The game's table (11 lottery teams in a 30-team league with 14 non-playoff teams since the 1990 fix)
	nba1990: getLotteryInfo("nba1990", 14, 0),
	nhl2021: {
		...getLotteryInfo("nhl2021", 16, 0),
		maxJump: getLotteryMaxJump("nhl2021"),
	},
};

test.skipIf(!env.LOTTERY_ODDS)("lottery odds", () => {
	for (const [type, { numToPick, chances, maxJump }] of Object.entries(
		TABLES,
	)) {
		const n = chances.length;
		const first = new Array(n).fill(0);
		const topK = new Array(n).fill(0);
		const sumPick = new Array(n).fill(0);
		const worst = new Array(n).fill(0);
		const t0 = performance.now();
		for (let it = 0; it < N; it++) {
			const order = simLottery(
				type as any,
				chances,
				numToPick,
				undefined,
				undefined,
				maxJump ? { maxJump } : undefined,
			);
			order.forEach((idx, pick) => {
				if (pick === 0) first[idx]++;
				if (pick < numToPick) topK[idx]++;
				sumPick[idx] += pick + 1;
				worst[idx] = Math.max(worst[idx], pick + 1);
			});
		}
		const ms = performance.now() - t0;
		console.log(`LOTTERY ${type} (${N} sims, ${ms.toFixed(0)}ms)`);
		for (let i = 0; i < n; i++) {
			console.log(
				`  seed ${i + 1}: P1 ${((100 * first[i]) / N).toFixed(2)}% top${numToPick} ${((100 * topK[i]) / N).toFixed(2)}% E[pick] ${(sumPick[i] / N).toFixed(2)} worst ${worst[i]}`,
			);
		}
	}
});
