// Awards audit (docs/audit-awards.md, "Applied"): new default formulas, old defaults upgraded, games-played minimum, All-League
// positions, Coach/Executive of the Year without playoff terms
import { beforeEach, describe, expect, test } from "vitest";
import {
	DEF_FORMULA,
	DEF_FORMULA_V1,
	DEF_FORMULA_V2,
	MIN_GP_FRAC,
	MIP_FORMULA,
	MIP_FORMULA_V1,
	MVP_FORMULA,
	MVP_FORMULA_V1,
	MVP_FORMULA_V2,
	ROY_FORMULA,
	ROY_FORMULA_V1,
	defaultAwards,
	defaultAwardsBasketball,
} from "../../../common/defaultGameAttributes.ts";
import {
	DEFAULT_COY_FORMULA,
	DEFAULT_COY_FORMULA_V1,
	DEFAULT_EOY_FORMULA,
	DEFAULT_EOY_FORMULA_V1,
	upgradeCoachExecFormula,
} from "../../../common/coachExecAwards.ts";
import { awardSettingsSchema } from "../../../common/types.ts";
import { resetG } from "../../../test/helpers.ts";
import { g } from "../../util/index.ts";
import { effectiveAwardFormula } from "./keyStats.ts";
import { allDefensiveFormat } from "./perimeterDefense.ts";
import { awardMinGpFrac, upgradedAwardFormula } from "./trackingAwards.ts";
import {
	awardSettingToEditingState,
	editingStatesToAwards,
} from "../../../ui/views/AwardSettings/EditSettings.tsx";

beforeEach(() => {
	resetG();
	g.setWithoutSavingToDB("advStats" as any, false);
	g.setWithoutSavingToDB("perimeterDefense" as any, false);
});

describe("default award formulas", () => {
	test("new defaults", () => {
		expect(defaultAwards.mvp.formula).toBe(MVP_FORMULA);
		expect(defaultAwards.all.formula).toBe(MVP_FORMULA);
		expect(defaultAwardsBasketball.dpoy.formula).toBe(DEF_FORMULA);
		expect(defaultAwardsBasketball.def.formula).toBe(DEF_FORMULA);
		expect(defaultAwardsBasketball.roy.formula).toBe(ROY_FORMULA);
		expect(defaultAwards.alr.formula).toBe(ROY_FORMULA);
		expect(defaultAwardsBasketball.mip.formula).toBe(MIP_FORMULA);
		expect(DEF_FORMULA).not.toContain("winp");
		expect(DEF_FORMULA).toContain("usgp");
		expect(MVP_FORMULA).not.toContain("teamWs");
		expect(defaultAwards.all.teamSelection).toBe("balanced");
		expect(awardSettingsSchema.safeParse(g.get("awards")).success).toBe(true);
	});

	test("old leagues with unedited defaults are scored with the new ones, edited formulas are kept", () => {
		for (const [old, now] of [
			[MVP_FORMULA_V1, MVP_FORMULA],
			[MVP_FORMULA_V2, MVP_FORMULA],
			[ROY_FORMULA_V1, ROY_FORMULA],
			[MIP_FORMULA_V1, MIP_FORMULA],
		]) {
			const award = { ...defaultAwardsBasketball.mip, formula: old! };
			expect(upgradedAwardFormula(award)).toBe(now);
			expect(effectiveAwardFormula(award, "PG")).toBe(now);
			const edited = { ...award, formula: `${old} + 1` };
			expect(effectiveAwardFormula(edited, "PG")).toBe(edited.formula);
		}
		for (const old of [DEF_FORMULA_V1, DEF_FORMULA_V2]) {
			const dpoy = { ...defaultAwardsBasketball.dpoy, formula: old };
			expect(effectiveAwardFormula(dpoy, "C")).toBe(DEF_FORMULA);
			expect(awardMinGpFrac(dpoy)).toBe(MIN_GP_FRAC);
		}
	});

	test("games-played minimum", () => {
		expect(awardMinGpFrac(defaultAwards.mvp)).toBe(MIN_GP_FRAC);
		expect(awardMinGpFrac({ ...defaultAwards.mvp, minGpFrac: undefined })).toBe(
			MIN_GP_FRAC,
		);
		expect(
			awardMinGpFrac({
				...defaultAwardsBasketball.def,
				formula: DEF_FORMULA_V1,
			}),
		).toBe(MIN_GP_FRAC);
		expect(
			awardMinGpFrac({
				...defaultAwards.all,
				minGpFrac: undefined,
				formula: MVP_FORMULA_V1,
			}),
		).toBe(MIN_GP_FRAC);
		expect(awardMinGpFrac(defaultAwardsBasketball.roy)).toBe(0);
		expect(awardMinGpFrac(defaultAwardsBasketball.smoy)).toBe(0);
		expect(
			awardMinGpFrac({
				...defaultAwards.mvp,
				minGpFrac: undefined,
				formula: "ws",
			}),
		).toBe(0);
		expect(awardMinGpFrac({ ...defaultAwards.mvp, minGpFrac: 0 })).toBe(0);
		expect(
			awardMinGpFrac({ ...defaultAwardsBasketball.roy, minGpFrac: 0.5 }),
		).toBe(0.5);
	});

	test("Award Settings editor round-trips minGpFrac", () => {
		const award = { ...defaultAwardsBasketball.smoy, minGpFrac: 0.6 };
		const state = awardSettingToEditingState(award);
		expect(state.minGpPct).toBe("60");
		const out = editingStatesToAwards([state]);
		expect("awards" in out && out.awards?.[0]?.minGpFrac).toBe(0.6);
		const blank = editingStatesToAwards([{ ...state, minGpPct: "" }]);
		expect("awards" in blank && blank.awards?.[0]?.minGpFrac).toBe(undefined);
		const bad = editingStatesToAwards([{ ...state, minGpPct: "120" }]);
		expect("errorMessages" in bad).toBe(true);
	});

	test("All-League with the default formula is filled balanced", () => {
		expect(allDefensiveFormat(defaultAwards.all)).toBe("balanced");
		for (const formula of [MVP_FORMULA_V1, MVP_FORMULA_V2, MVP_FORMULA]) {
			expect(
				allDefensiveFormat({
					...defaultAwards.all,
					teamSelection: undefined,
					formula,
				}),
			).toBe("balanced");
		}
		expect(
			allDefensiveFormat({ ...defaultAwards.all, teamSelection: "gfc" }),
		).toBe("gfc");
		expect(
			allDefensiveFormat({ ...defaultAwards.all, teamSelection: "none" }),
		).toBe("none");
		expect(
			allDefensiveFormat({
				...defaultAwards.all,
				teamSelection: undefined,
				formula: "ws",
			}),
		).toBe("none");
	});

	test("Coach/Executive of the Year: regular season only", () => {
		expect(DEFAULT_COY_FORMULA).not.toContain("playoffRoundsWon");
		expect(DEFAULT_EOY_FORMULA).not.toContain("playoffRoundsWon");
		expect(upgradeCoachExecFormula(DEFAULT_COY_FORMULA_V1)).toBe(
			DEFAULT_COY_FORMULA,
		);
		expect(upgradeCoachExecFormula(DEFAULT_EOY_FORMULA_V1)).toBe(
			DEFAULT_EOY_FORMULA,
		);
		expect(upgradeCoachExecFormula("winp")).toBe("winp");
	});
});
