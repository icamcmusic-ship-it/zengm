// Bugs found in the January 2027 code sweep: awards without a type, positions in women's leagues, rebounding of new prospects, sub
// rating pairs over 100, and the Hall of Fame watch after the trade deadline
import { afterEach, assert, beforeEach, describe, test } from "vitest";
import { countAwardsWon } from "../../../common/awards.ts";
import { PHASE, PLAYER } from "../../../common/constants.ts";
import { resetCache, resetG } from "../../../test/helpers.ts";
import { g, helpers } from "../../util/index.ts";
import { seasonFracs } from "../hallOfFame/watch.ts";
import { player, team } from "../index.ts";
import { rawHeight } from "./rawHeight.ts";

test("countAwardsWon: awards from the award settings count when he won them, not as a runner-up or for a conference", () => {
	const mvp = { name: "Most Valuable Player", shortName: "MVP" };
	const awards = [
		{ ...mvp, season: 2020, type: undefined, rank: 1 },
		{ ...mvp, season: 2021, type: undefined, rank: 2 },
		{ ...mvp, season: 2022, type: undefined, rank: 1, group: ["conf", 0] },
		{ season: 2019, type: "Most Valuable Player" },
		{ season: 2020, type: "All-Star" },
	];
	assert.strictEqual(countAwardsWon(awards, "Most Valuable Player"), 2);
	assert.strictEqual(countAwardsWon(awards, "All-Star"), 1);
});

describe("players", () => {
	beforeEach(() => {
		resetG();
		g.setWithoutSavingToDB("improvedPositions", true);
		g.setWithoutSavingToDB("expandedRatings", true);
	});
	afterEach(() => {
		resetG();
	});

	test("rawHeight undoes the height factors", () => {
		assert.strictEqual(rawHeight(80), 80);
		g.setWithoutSavingToDB("gender", "female");
		assert.strictEqual(rawHeight(Math.round(80 * 0.92)), 80);
		g.setWithoutSavingToDB("heightFactor", 1.5);
		assert.strictEqual(rawHeight(Math.round(80 * 0.92 * 1.5)), 80);
	});

	test("positions after development are about the same in a women's league", async () => {
		const bigs = async (gender: "male" | "female") => {
			g.setWithoutSavingToDB("gender", gender);
			const num = 300;
			let count = 0;
			for (let i = 0; i < num; i++) {
				const p = player.generate(
					PLAYER.UNDRAFTED,
					22,
					g.get("season"),
					true,
					50,
				);
				await player.develop(p, 2);
				if (["PF", "FC", "C"].includes(p.ratings.at(-1)!.pos)) {
					count += 1;
				}
			}
			return count / num;
		};
		const men = await bigs("male");
		const women = await bigs("female");
		assert.isAbove(men, 0.2);
		assert.closeTo(women, men, 0.15);
	});

	test("new prospects' offensive and defensive rebounding average their reb with older draft ages", () => {
		for (const draftAges of [
			[19, 22],
			[18, 22],
			[22, 25],
		] as [number, number][]) {
			g.setWithoutSavingToDB("draftAges", draftAges);
			for (let i = 0; i < 30; i++) {
				const p = player.generate(
					PLAYER.UNDRAFTED,
					draftAges[0],
					g.get("season"),
					false,
					50,
				);
				const r = p.ratings[0] as any;
				assert.isNumber(r.oreb);
				assert.closeTo((r.oreb + r.dreb) / 2, r.reb, 0.5);
			}
		}
	});
});

test("the season isn't finished after the trade deadline (Hall of Fame watch)", async () => {
	resetG();
	await resetCache({
		players: [],
		teams: helpers
			.getTeamsDefault()
			.slice(0, 2)
			.map((t) => team.generate(t)),
	});
	g.setWithoutSavingToDB("phase", PHASE.AFTER_TRADE_DEADLINE);
	assert.isBelow((await seasonFracs()).default, 1);
	g.setWithoutSavingToDB("phase", PHASE.PLAYOFFS);
	assert.strictEqual((await seasonFracs()).default, 1);
});
