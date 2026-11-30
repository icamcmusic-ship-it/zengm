import { beforeEach, describe, expect, test } from "vitest";
import {
	CPOY_FORMULA,
	CPOY_FORMULA_V1,
	defaultAwardsBasketball,
	defaultGameAttributes,
} from "../../../common/defaultGameAttributes.ts";
import { resetCache, resetG } from "../../../test/helpers.ts";
import { idb } from "../../db/index.ts";
import { g } from "../../util/index.ts";
import { FormulaEvaluator } from "../../util/FormulaEvaluator.ts";
import { AWARD_STATS_ALL } from "./getPlayers.ts";
import { trackingAwardFormula } from "./trackingAwards.ts";
import {
	CLUTCH_SHOTS_VAR,
	clutchShotCounts,
	clutchShotsFor,
} from "./clutchPoy.ts";
import { colInfoFor } from "./keyStats.ts";

const evaluator = new FormulaEvaluator(CPOY_FORMULA, AWARD_STATS_ALL, []);
const score = (row: Record<string, number>) => evaluator.evaluate(row as any);

// A clutch star on a good team
const star = {
	seasonFraction: 1,
	teamGp: 82,
	gp: 78,
	winp: 0.65,
	clGp: 34,
	clMin: 110,
	clPts: 130,
	clPm: 60,
	clFga: 85,
	clTsp: 60,
	clGw: 3,
	clUsgp: 36,
	clTov: 9,
};

describe("Clutch Player of the Year formula", () => {
	test("is the default in new basketball leagues and needs Advanced Tracking Stats", () => {
		expect(defaultAwardsBasketball.cpoy.formula).toBe(CPOY_FORMULA);
		expect(defaultAwardsBasketball.cpoy.advStats).toBe(true);
		expect(
			defaultGameAttributes.awards.some((award) => award.shortName === "CPOY"),
		).toBe(true);
		expect(AWARD_STATS_ALL).toContain(CLUTCH_SHOTS_VAR);
		expect(AWARD_STATS_ALL).toContain("clTsp");
		expect(evaluator.usedVariables).toContain(CLUTCH_SHOTS_VAR);
	});

	test("favors clutch volume, plus/minus, efficiency, game-winners and team success", () => {
		const base = score(star);
		expect(Number.isFinite(base)).toBe(true);
		expect(score({ ...star, clPts: 60, clUsgp: 20 })).toBeLessThan(base);
		expect(score({ ...star, clPm: -20 })).toBeLessThan(base);
		expect(score({ ...star, clTsp: 45 })).toBeLessThan(base);
		expect(score({ ...star, clGw: 6 })).toBeGreaterThan(base);
		expect(score({ ...star, winp: 0.35 })).toBeLessThan(base);
		expect(score({ ...star, clTov: 20 })).toBeLessThan(base);
		// Fewer clutch minutes: less weight
		expect(score({ ...star, clMin: 30 })).toBeLessThan(base);
	});

	test("eligibility: 20 clutch games, scaled during the season", () => {
		expect(Number.isNaN(score({ ...star, clGp: 19 }))).toBe(true);
		expect(Number.isFinite(score({ ...star, clGp: 20 }))).toBe(true);
		// The 65-game rule
		expect(Number.isNaN(score({ ...star, gp: 64 }))).toBe(true);
		expect(Number.isFinite(score({ ...star, gp: 65 }))).toBe(true);
		expect(Number.isFinite(score({ ...star, gp: 32, teamGp: 40 }))).toBe(true);
		// Midseason the bar is lower, so the race has candidates
		expect(
			Number.isFinite(
				score({ ...star, seasonFraction: 0.4, clGp: 8, gp: 30, teamGp: 33 }),
			),
		).toBe(true);
		expect(Number.isNaN(score({ ...star, seasonFraction: 0.4, clGp: 6 }))).toBe(
			true,
		);
		// No clutch shots at all: no true shooting term (a missing variable is 0)
		expect(
			score({ ...star, clFga: 0, clTsp: undefined as any, clPts: 0 }),
		).toBeLessThan(score(star));
	});

	test("a league on the first default formula is scored with the current one", () => {
		g.setWithoutSavingToDB("advStats" as any, true);
		expect(
			trackingAwardFormula({
				...defaultAwardsBasketball.cpoy,
				formula: CPOY_FORMULA_V1,
			}),
		).toBe(CPOY_FORMULA);
		expect(trackingAwardFormula(defaultAwardsBasketball.cpoy)).toBeUndefined();
		expect(
			trackingAwardFormula({
				...defaultAwardsBasketball.cpoy,
				formula: "clPts",
			}),
		).toBeUndefined();
	});

	test("key stats column for game-winners", () => {
		expect(colInfoFor([CLUTCH_SHOTS_VAR])[CLUTCH_SHOTS_VAR]?.title).toBe("GW");
	});
});

describe("game-winning shots", () => {
	beforeEach(async () => {
		resetG();
		g.setWithoutSavingToDB("season", 2025);
		await resetCache({});
	});

	test("counted from tagged clutch play events, by game type", async () => {
		const add = (event: Record<string, unknown>) =>
			idb.cache.events.add({
				type: "playerFeat",
				text: "x",
				season: 2025,
				tids: [0],
				...event,
			} as any);
		await add({
			pids: [1],
			meta: { kind: "winner" },
			gameType: "regularSeason",
		});
		await add({
			pids: [1],
			meta: { kind: "tying" },
			gameType: "regularSeason",
		});
		await add({ pids: [1], meta: { kind: "forceOT" }, gameType: "playoffs" });
		// Not counted: a defensive play, the All-Star Game (untagged), an old event without a tag, another season
		await add({
			pids: [1],
			meta: { kind: "defense" },
			gameType: "regularSeason",
		});
		await add({ pids: [1], meta: { kind: "winner" } });
		await add({
			pids: [2],
			meta: { kind: "winner" },
			gameType: "regularSeason",
			season: 2024,
		});
		await add({ pids: [2], text: "y", type: "injured" });

		const counts = await clutchShotCounts(2025);
		expect(counts.get(1)).toEqual({ regularSeason: 2, playoffs: 1 });
		expect(counts.get(2)).toBeUndefined();
		expect(clutchShotsFor(counts.get(1), "regularSeason")).toBe(2);
		expect(clutchShotsFor(counts.get(1), "playoffs")).toBe(1);
		expect(clutchShotsFor(counts.get(1), "combined")).toBe(3);
		expect(clutchShotsFor(undefined, "regularSeason")).toBe(0);
	});
});
