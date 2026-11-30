import { describe, expect, test } from "vitest";
import {
	defaultAwards,
	defaultAwardsBasketball,
} from "../../../common/defaultGameAttributes.ts";
import {
	allDefensiveFormat,
	fillAllDefensive,
	PERIMETER_DEFENSE_FORMULA,
} from "./perimeterDefense.ts";
import { FormulaEvaluators } from "./processAwards.ts";
import { resetG } from "../../../test/helpers.ts";
import g from "../../util/g.ts";
import {
	awardSettingsSchema,
	withAllDefensiveTeamSelection,
} from "../../../common/types.ts";

const players = (positions: string[]) =>
	positions.map((pos, i) => ({ pos, id: i }));

describe("fillAllDefensive", () => {
	const sorted = players([
		"C",
		"PF",
		"SF",
		"C",
		"F",
		"FC",
		"SF",
		"PF",
		"C",
		"F",
		"GF",
		"SF",
		"PG",
		"C",
		"SG",
		"F",
		"G",
		"PG",
		"SF",
		"C",
		"SG",
	]);

	test("none is the plain top 15", () => {
		const teams = fillAllDefensive(sorted, 3, "none");
		expect(teams.flat().map((p) => p.id)).toEqual([...Array(15).keys()]);
	});

	test("oneGuard puts a true guard on every team", () => {
		const teams = fillAllDefensive(sorted, 3, "oneGuard");
		for (const team of teams) {
			expect(team).toHaveLength(5);
			expect(team.some((p) => ["PG", "SG", "G"].includes(p.pos))).toBe(true);
		}
		// The first four slots stay the best scores
		expect(teams[0]!.slice(0, 4).map((p) => p.id)).toEqual([0, 1, 2, 3]);
		expect(teams[0]![4]!.pos).toBe("PG");
		expect(new Set(teams.flat()).size).toBe(15);
	});

	test("gfc is 2 guards, 2 forwards and a center", () => {
		const teams = fillAllDefensive(sorted, 3, "gfc");
		for (const team of teams) {
			expect(team).toHaveLength(5);
			const g = team.filter((p) => ["PG", "SG", "G", "GF"].includes(p.pos));
			const c = team.filter((p) => ["C"].includes(p.pos));
			expect(g.length).toBeGreaterThanOrEqual(2);
			expect(c.length).toBeLessThanOrEqual(1);
		}
		expect(new Set(teams.flat()).size).toBe(15);
	});

	test("balanced: best scores, 1-3 true guards and 1-3 bigs a team", () => {
		const teams = fillAllDefensive(
			players([
				"PG",
				"PG",
				"G",
				"SG",
				"C",
				"FC",
				"C",
				"C",
				"SF",
				"PG",
				"F",
				"PG",
				"GF",
				"C",
				"PF",
				"G",
				"SF",
				"FC",
				"F",
			]),
			3,
			"balanced",
		);
		for (const team of teams) {
			expect(team).toHaveLength(5);
			const guards = team.filter((p) => ["PG", "SG", "G"].includes(p.pos));
			const bigs = team.filter((p) => ["FC", "C"].includes(p.pos));
			expect(guards.length).toBeGreaterThanOrEqual(1);
			expect(guards.length).toBeLessThanOrEqual(3);
			expect(bigs.length).toBeGreaterThanOrEqual(1);
			expect(bigs.length).toBeLessThanOrEqual(3);
		}
		// The 4th guard (SG, id 3) waits; the best big takes the last slot
		expect(teams[0]!.map((p) => p.id)).toEqual([0, 1, 2, 4, 5]);
		expect(new Set(teams.flat()).size).toBe(15);
	});

	test("fills with the best left when a position runs out", () => {
		const teams = fillAllDefensive(
			players(["C", "C", "C", "C", "C", "C"]),
			1,
			"gfc",
		);
		expect(teams[0]).toHaveLength(5);
	});
});

test("the perimeter defense formula is valid", () => {
	const evaluators = new FormulaEvaluators(
		[{ ...defaultAwardsBasketball.dpoy, formula: PERIMETER_DEFENSE_FORMULA }],
		[],
	);
	expect(evaluators.errorMessages).toBeUndefined();
	expect(evaluators.variables.normal.has("usgp")).toBe(true);
});

describe("allDefensiveFormat", () => {
	const def = defaultAwardsBasketball.def;
	const custom = { ...def, formula: "blk + stl" };
	const setOption = (perimeterDefense: boolean, option: string) => {
		resetG();
		g.setWithoutSavingToDB("perimeterDefense" as any, perimeterDefense);
		g.setWithoutSavingToDB("perimeterDefenseAllDefensive" as any, option);
	};

	test("an All-Defensive award with an imported formula follows the league option", () => {
		setOption(true, "gfc");
		expect(allDefensiveFormat(def)).toBe("gfc");
		expect(allDefensiveFormat(custom)).toBe("gfc");
		expect(
			allDefensiveFormat({ ...custom, shortName: "XYZ", showStats: "offense" }),
		).toBe("none");
	});

	test("the award's own teamSelection wins, for any team award", () => {
		setOption(true, "gfc");
		expect(allDefensiveFormat({ ...custom, teamSelection: "none" })).toBe(
			"none",
		);
		expect(
			allDefensiveFormat({
				...defaultAwards.alr,
				teamSelection: "oneGuard",
			}),
		).toBe("oneGuard");
		setOption(false, "gfc");
		expect(allDefensiveFormat(custom)).toBe("none");
		expect(allDefensiveFormat({ ...custom, teamSelection: "gfc" })).toBe("gfc");
		expect(
			allDefensiveFormat({
				...defaultAwardsBasketball.dpoy,
				teamSelection: "gfc",
			} as any),
		).toBe("none");
	});

	test("withAllDefensiveTeamSelection carries the old option into the awards", () => {
		const awards = withAllDefensiveTeamSelection(
			[
				custom,
				defaultAwards.alr,
				{ ...def, shortName: "DEF2", teamSelection: "none" },
			],
			"oneGuard",
		);
		expect(awards.map((award) => award.teamSelection)).toEqual([
			"oneGuard",
			undefined,
			"none",
		]);
		expect(awardSettingsSchema.parse(awards)).toEqual(awards);
		expect(withAllDefensiveTeamSelection([custom], "bogus")).toEqual([custom]);
	});
});
