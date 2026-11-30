import { idb } from "../../db/index.ts";
import type { ContractInfo } from "../../../common/types.ts";
import { getCurrentContract } from "../../../common/contracts.ts";
import { getOwedContracts, getPayrollAmount } from "../contract/index.ts";
import { getCapHolds } from "../freeAgents/capHolds.ts";

/**
 * Get the total current payroll for a team.
 *
 * This includes players who have been released but are still owed money from their old contracts. Players on the roster who haven't signed yet, like some draft picks, don't count until they sign.
 *
 * @memberOf core.team
 * @param {number | ContractInfo[]} tid Team ID, or a list of contracts from getContracts.
 * @param {number | undefined} season Only with a team ID. If defined, the payroll for that season, otherwise for the first season that's not fully paid yet.
 * @return {Promise.<number>} Resolves to payroll in thousands of dollars.
 */
const getPayroll = async (
	input: number | ContractInfo[],
	season?: number,
): Promise<number> => {
	let payroll = 0;

	if (typeof input === "number") {
		const tid = input;
		for (const p of await idb.cache.players.indexGetAll("playersByTid", tid)) {
			const contract = getCurrentContract(p);
			// Realistic Free Agency: two-way contracts don't count against the cap
			if (contract && !contract.twoWay) {
				payroll += getPayrollAmount(contract, season);
			}
		}
		for (const { contract } of await getOwedContracts(tid)) {
			payroll += getPayrollAmount(contract, season);
		}
		// Realistic Free Agency (Cap Holds): the user's unsigned free agents still count, until re-signed or renounced
		if (season === undefined) {
			for (const { amount } of await getCapHolds(tid)) {
				payroll += amount;
			}
		}
	} else {
		if (season !== undefined) {
			throw new Error("season parameter is not supported");
		}

		for (const contract of input) {
			payroll += contract.amount;
		}
	}

	return payroll;
};

export default getPayroll;
