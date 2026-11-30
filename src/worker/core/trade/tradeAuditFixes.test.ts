// Pure rules from the trades audit fixes (docs/audit-trades.md, "Applied")
import { assert, describe, test } from "vitest";
import { PHASE } from "../../../common/constants.ts";
import { rosterLimitProblem } from "./rosterLimits.ts";
import {
	getKindWeights,
	getStarCandidates,
	getStarLine,
	isDeadlineWeek,
	type NeedContext,
	type TeamNeedInfo,
} from "./aiNeeds.ts";
import { getDeadlineSurge } from "./betweenAiTeams.ts";
import { getUntouchables } from "../../../common/untouchables.ts";
import {
	pickTradeExceptionUse,
	tradeExceptionAmount,
} from "./tradeExceptions.ts";
import { getMaxPatience, patienceCost } from "./negotiation.ts";
import { getInjuryShare } from "../team/ValueChangeCalculator.ts";
import { getDeadlineWinners } from "./deadline.ts";
import { describeOfferNeed } from "./aiOffers.ts";

const ctx = (overrides: Partial<NeedContext> = {}): NeedContext => ({
	phase: PHASE.REGULAR_SEASON,
	seasonProgress: 0.5,
	tradeDeadline: 0.6,
	salaryCap: 140000,
	luxuryPayroll: 170000,
	salaryCapType: "soft",
	...overrides,
});

const team = (
	tid: number,
	strategy: "contending" | "rebuilding",
	winp?: number,
): TeamNeedInfo => ({ tid, strategy, payroll: 120000, winp });

describe("roster limits", () => {
	const base = { maxRosterSize: 15, minRosterSize: 13 };
	test("in season: strict maximum, and the minimum", () => {
		assert.isUndefined(
			rosterLimitProblem({
				...base,
				before: 14,
				playersIn: 2,
				playersOut: 1,
				inSeason: true,
			}),
		);
		assert.isDefined(
			rosterLimitProblem({
				...base,
				before: 15,
				playersIn: 2,
				playersOut: 1,
				inSeason: true,
			}),
		);
		assert.isDefined(
			rosterLimitProblem({
				...base,
				before: 13,
				playersIn: 0,
				playersOut: 1,
				inSeason: true,
			}),
		);
	});
	test("offseason: only can't make an over-the-limit roster bigger", () => {
		assert.isUndefined(
			rosterLimitProblem({
				...base,
				before: 17,
				playersIn: 1,
				playersOut: 2,
				inSeason: false,
			}),
		);
		assert.isDefined(
			rosterLimitProblem({
				...base,
				before: 15,
				playersIn: 2,
				playersOut: 1,
				inSeason: false,
			}),
		);
		assert.isUndefined(
			rosterLimitProblem({
				...base,
				before: 10,
				playersIn: 0,
				playersOut: 1,
				inSeason: false,
			}),
		);
	});
});

describe("deadline surge and star shopping", () => {
	test("surge ramps up to the deadline", () => {
		assert.strictEqual(getDeadlineSurge(undefined), 1);
		assert.strictEqual(getDeadlineSurge(40), 1);
		assert.isAbove(getDeadlineSurge(10), 1);
		assert.isAbove(getDeadlineSurge(5), getDeadlineSurge(10));
		assert.isAbove(getDeadlineSurge(1), getDeadlineSurge(5));
		assert.isTrue(isDeadlineWeek(ctx({ daysToDeadline: 5 })));
		assert.isFalse(isDeadlineWeek(ctx({ daysToDeadline: 20 })));
		assert.isFalse(
			isDeadlineWeek(ctx({ daysToDeadline: 5, phase: PHASE.FREE_AGENCY })),
		);
	});

	test("star line and candidates", () => {
		const values = Array.from({ length: 60 }, (_, i) => 80 - i / 2);
		assert.strictEqual(getStarLine(values, 30), values[29]);
		assert.strictEqual(getStarLine(values, 15), values[14]);
		const players = [
			{ pid: 1, age: 24, value: 70, contractAmount: 1, contractExp: 1 },
			{ pid: 2, age: 27, value: 70, contractAmount: 1, contractExp: 1 },
			{ pid: 3, age: 30, value: 70, contractAmount: 1, contractExp: 1 },
			{ pid: 4, age: 30, value: 50, contractAmount: 1, contractExp: 1 },
		];
		assert.deepEqual(
			getStarCandidates(players, 65, "rebuilding").map((p) => p.pid),
			[2, 3],
		);
		assert.deepEqual(
			getStarCandidates(players, 65, "contending").map((p) => p.pid),
			[3],
		);
	});

	test("starShop needs stars and buyers", () => {
		const teams = [team(0, "contending", 0.7), team(1, "rebuilding", 0.3)];
		assert.strictEqual(getKindWeights(teams, ctx()).starShop, 0);
		assert.isAbove(
			getKindWeights(teams, ctx({ numStarsAvailable: 1 })).starShop,
			0,
		);
		assert.strictEqual(
			getKindWeights(
				[team(1, "rebuilding", 0.3)],
				ctx({ numStarsAvailable: 1 }),
			).starShop,
			0,
		);
	});
});

describe("untouchables", () => {
	test("franchise player of a contender and young stars, at most 2", () => {
		const players = [
			{ pid: 1, value: 70, age: 27 },
			{ pid: 2, value: 62, age: 22 },
			{ pid: 3, value: 61, age: 23 },
			{ pid: 4, value: 55, age: 30 },
		];
		const contending = getUntouchables(players, "contending");
		assert.deepEqual(Array.from(contending.keys()), [1, 2]);
		const rebuilding = getUntouchables(players, "rebuilding");
		assert.deepEqual(Array.from(rebuilding.keys()), [2, 3]);
		assert.strictEqual(
			getUntouchables([{ pid: 1, value: 70, age: 31 }], "contending").size,
			0,
		);
	});
});

describe("trade exceptions", () => {
	test("created only by a team over the cap sending out more salary", () => {
		const base = { salaryCap: 140000, minContract: 1000 };
		assert.strictEqual(
			tradeExceptionAmount({
				...base,
				payrollAfter: 150000,
				sentTotal: 20000,
				receivedTotal: 5000,
			}),
			15000,
		);
		assert.strictEqual(
			tradeExceptionAmount({
				...base,
				payrollAfter: 130000,
				sentTotal: 20000,
				receivedTotal: 5000,
			}),
			0,
		);
		assert.strictEqual(
			tradeExceptionAmount({
				...base,
				payrollAfter: 150000,
				sentTotal: 5500,
				receivedTotal: 5000,
			}),
			0,
		);
	});

	test("absorbs one player that fits, the rest matched", () => {
		const use = pickTradeExceptionUse({
			exceptions: [
				{ id: 0, amount: 8000 },
				{ id: 1, amount: 20000 },
			],
			payrollBefore: 150000,
			received: [
				{ pid: 1, amount: 7000 },
				{ pid: 2, amount: 1000 },
			],
			sentTotal: 1000,
			salaryCap: 140000,
			softCapTradeSalaryMatch: 125,
		});
		// The smallest exception it fits
		assert.deepEqual(use, { pid: 1, amount: 7000, id: 0 });
		assert.isUndefined(
			pickTradeExceptionUse({
				exceptions: [{ id: 0, amount: 5000 }],
				payrollBefore: 150000,
				received: [{ pid: 1, amount: 7000 }],
				sentTotal: 0,
				salaryCap: 140000,
				softCapTradeSalaryMatch: 125,
			}),
		);
	});
});

describe("negotiation", () => {
	test("patience", () => {
		assert.strictEqual(patienceCost(-1), 0);
		assert.strictEqual(patienceCost(-3), 1);
		assert.strictEqual(patienceCost(-10), 2);
		assert.strictEqual(getMaxPatience(undefined), 4);
		assert.strictEqual(getMaxPatience(1), 7);
		assert.strictEqual(getMaxPatience(-1), 2);
	});
});

describe("injury share", () => {
	test("games missed out of those left on the contract", () => {
		const base = { numGames: 82, gamesLeftThisSeason: 82 };
		// 40 games of a 3 season contract, rebuilding team: mostly future games matter
		const rebuilding = getInjuryShare({
			...base,
			gamesRemaining: 40,
			futureSeasons: 2,
			strategy: "rebuilding",
		});
		const contending = getInjuryShare({
			...base,
			gamesRemaining: 40,
			futureSeasons: 2,
			strategy: "contending",
		});
		assert.isBelow(rebuilding, contending);
		assert.isBelow(contending, 0.5);
		// Out for the rest of an expiring contract
		assert.strictEqual(
			getInjuryShare({
				...base,
				gamesRemaining: 90,
				futureSeasons: 0,
				strategy: "contending",
			}),
			1,
		);
		assert.strictEqual(
			getInjuryShare({
				...base,
				gamesRemaining: 0,
				futureSeasons: 2,
				strategy: "contending",
			}),
			0,
		);
	});
});

describe("deadline recap", () => {
	test("winners and losers by net trade value", () => {
		const { winners, losers } = getDeadlineWinners(
			[
				[
					{ tid: 1, valuesIn: [70], valuesOut: [50, 50] },
					{ tid: 2, valuesIn: [50, 50], valuesOut: [70] },
				],
			],
			(v) => v ** 3,
		);
		assert.deepEqual(
			winners.map(([tid]) => tid),
			[1],
		);
		assert.deepEqual(
			losers.map(([tid]) => tid),
			[2],
		);
	});
});

describe("AI calls with reasons", () => {
	test("injury, depth, race", () => {
		assert.include(
			describeOfferNeed({
				group: "big man",
				injured: [{ name: "A B", games: 30 }],
				numAtGroup: 2,
				strategy: "contending",
				won: 20,
				lost: 10,
			}),
			"A B out",
		);
		assert.include(
			describeOfferNeed({
				group: "guard",
				injured: [],
				numAtGroup: 1,
				strategy: "rebuilding",
				won: 0,
				lost: 0,
			}),
			"thin at guard",
		);
		assert.include(
			describeOfferNeed({
				group: "guard",
				injured: [],
				numAtGroup: 3,
				strategy: "contending",
				won: 20,
				lost: 10,
			}),
			"20-10",
		);
		assert.isUndefined(
			describeOfferNeed({
				group: "guard",
				injured: [],
				numAtGroup: 3,
				strategy: "rebuilding",
				won: 5,
				lost: 20,
			}),
		);
	});
});
