import { g, helpers } from "../../util/index.ts";

// The NBA's rookie scale (approx., 2024): No. 1 ~25% of the max, No. 10 ~44% of No. 1, No. 20 ~26%, No. 30 ~2x the minimum. The fork
// fits it with an exponential decay toward the minimum: salary = min + excess × exp(-k × (pick - 1)), k set so the last pick of the first
// round gets LAST_FIRST_ROUND_MULT × the minimum (k ≈ 0.077 with 30 teams and the default max/min)
export const LAST_FIRST_ROUND_MULT = 2;

/**
 * The rookie scale: the first-year salary of every pick of the draft, in draft order (pick 1 of round 1 first).
 *
 * The decay runs over the picks with a scale contract (draftPickAutoContractRounds, usually the first round); picks after them get the
 * minimum. If No. 1 makes less than LAST_FIRST_ROUND_MULT × the minimum, the scale falls linearly to the minimum instead.
 *
 * @memberOf core.draft
 * @return {Array.<number>} Array of salaries, in thousands of dollars/year.
 */
const getRookieSalaries = (): number[] => {
	const numActiveTeams = g.get("numActiveTeams");
	const numDraftRounds = g.get("numDraftRounds");

	if (numActiveTeams === 0 || numDraftRounds === 0) {
		return [];
	}

	const minContract = g.get("minContract");
	const maxContract = g.get("maxContract");
	const draftPickAutoContractPercent = g.get("draftPickAutoContractPercent");
	const draftPickAutoContractRounds = g.get("draftPickAutoContractRounds");

	let firstPickSalary = Math.max(
		(maxContract * draftPickAutoContractPercent) / 100,
		minContract,
	);
	if (draftPickAutoContractRounds < 1) {
		firstPickSalary = minContract;
	}

	const numTotal = numActiveTeams * numDraftRounds;
	const numScale =
		numActiveTeams *
		Math.max(0, Math.min(draftPickAutoContractRounds, numDraftRounds));
	const excess = firstPickSalary - minContract;
	// Excess left at the end of the first round
	const lastExcess = (LAST_FIRST_ROUND_MULT - 1) * minContract;

	const salaries: number[] = [];
	for (let i = 0; i < numTotal; i++) {
		if (i >= numScale || excess <= 0) {
			salaries.push(minContract);
		} else if (excess > lastExcess && numActiveTeams > 1) {
			const k = Math.log(excess / lastExcess) / (numActiveTeams - 1);
			salaries.push(minContract + excess * Math.exp(-k * i));
		} else {
			// Small scale: linear from No. 1 to the minimum at the end of the scale picks
			salaries.push(firstPickSalary - (excess * i) / Math.max(1, numScale));
		}
	}

	return salaries.map((salary) => helpers.roundContract(salary));
};

/**
 * Salary of a pick on the rookie scale, clamped to the table: the table is built from the current number of teams and rounds, which can
 * change in the middle of a draft (a team added or disabled, rounds changed in God Mode). Out of range: the last entry, or the minimum.
 */
export const getRookieSalary = (round: number, pick: number) => {
	const salaries = getRookieSalaries();
	const i = pick - 1 + g.get("numActiveTeams") * (round - 1);
	if (salaries.length === 0) {
		return g.get("minContract");
	}
	return salaries[helpers.bound(i, 0, salaries.length - 1)]!;
};

export default getRookieSalaries;
