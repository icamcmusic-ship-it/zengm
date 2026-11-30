// Rookie scale team options (Contract Options setting, docs/audit-draft.md item 6). The NBA's first-round scale is 2 guaranteed seasons
// plus team options on years 3 and 4; second-round deals are usually 2 seasons with the second not guaranteed. The fork's options are
// one per contract, on its final season, decided at the start of the re-signing phase before that season (options.ts). Two options in a
// row are a chain: the contract is signed through year 3 with a team option on it (chain 1); exercising it adds year 4 with a new team
// option, decided a year later.
import type { Contract } from "../../../common/types.ts";

// Seasons covered by the first option of a first-round scale contract and the extra option seasons it chains to (years 3 and 4)
export const ROOKIE_FIRST_ROUND_CHAIN = 1;

/**
 * Put the scale's team option on a freshly signed rookie contract (2+ seasons): on its final season, chained for one more season in the
 * first round. A 1-season contract gets nothing.
 */
export const addRookieScaleOptions = (contract: Contract, round: number) => {
	if (contract.amounts.length < 2 || contract.option) {
		return;
	}
	const season = contract.start + contract.amounts.length - 1;
	contract.option = {
		type: "team",
		season,
		...(round === 1 ? { chain: ROOKIE_FIRST_ROUND_CHAIN } : {}),
	};
};

/**
 * After an option with a chain is exercised: one more season at the same salary (fully guaranteed like the rest once exercised), with
 * a new option of the same type on it. Returns true when a season was added.
 */
export const chainRookieOption = (contract: Contract) => {
	const option = contract.option;
	if (!option || option.decision !== "exercised" || !option.chain) {
		return false;
	}
	const last = contract.amounts.at(-1)!;
	const exp = contract.start + contract.amounts.length - 1;
	if (exp !== option.season) {
		return false;
	}
	contract.amounts.push(last);
	if (contract.guaranteed) {
		contract.guaranteed.push(last);
	}
	contract.option = {
		type: option.type,
		season: exp + 1,
		...(option.chain > 1 ? { chain: option.chain - 1 } : {}),
	};
	return true;
};
