import { player, team } from "../index.ts";
import cancel from "./cancel.ts";
import { idb } from "../../db/index.ts";
import { g, helpers, toUI } from "../../util/index.ts";
import type { Negotiation, FlatContractInfo } from "../../../common/types.ts";
import { PHASE, PLAYER } from "../../../common/constants.ts";
import { actualPhase } from "../../util/actualPhase.ts";
import { getContractDemand } from "../contract/index.ts";
import type { ContractTerms } from "../../../common/types.ts";
import {
	getContractExp,
	getCurrentContract,
} from "../../../common/contracts.ts";
import { getContractStartSeason } from "../../util/getContractStartSeason.ts";
import {
	getSigningCapInfo,
	recordCapExceptionSigning,
} from "../contract/capExceptions.ts";
import {
	extendContract,
	getExtensionIneligibleReason,
} from "../contract/extension.ts";
import { featureOn } from "../../util/nativeFeatures.ts";
import {
	capHoldsOn,
	getBirdLimit,
	getBirdTier,
	getPlayerMaxContract,
	getPriorSalary,
} from "../freeAgents/faRealism.ts";
import { BIRD_TIERS } from "../../../common/faRealism.ts";
import { aiMatches, rfaActive } from "../freeAgents/rfa.ts";

const acceptExtension = async ({
	negotiation,
	amount,
	exp,
	dryRun,
	terms,
}: {
	negotiation: Negotiation;
	amount: number;
	exp: number;
	dryRun: boolean;
	terms?: ContractTerms;
}): Promise<string | undefined | (() => Promise<boolean>)> => {
	const tid = g.get("userTid");
	const p = await idb.cache.players.get(negotiation.pid);
	if (!p) {
		return "Invalid pid";
	}
	const reason = getExtensionIneligibleReason(p, tid);
	if (reason !== undefined) {
		return reason;
	}
	const contract = getCurrentContract(p)!;
	const firstSeason = getContractExp(contract) + 1;
	if (exp < firstSeason) {
		return "An extension must add at least one season.";
	}

	const mood = await player.moodInfo(p, tid, { contractAmount: amount });
	if (!mood.willing) {
		return "Player is no longer willing to negotiate.";
	}

	// With a hard cap, the extension has to fit under the cap in its first season. With a soft cap, teams can always extend their own players, like re-signing them.
	if (g.get("salaryCapType") === "hard") {
		const payroll = await team.getPayroll(tid, firstSeason);
		if (
			payroll + amount - 1 > g.get("salaryCap") &&
			amount - 1 > g.get("minContract")
		) {
			return "This extension would put you over the hard cap in its first season.";
		}
	}

	if (dryRun) {
		return;
	}

	const rollbackInfo = {
		contracts: helpers.deepCopy(p.contracts),
		holdout: p.holdout,
		tradeRequest: p.tradeRequest,
	};
	const eid = await extendContract(p, { amount, exp, terms });
	await idb.cache.players.put(p);

	return async () => {
		const p = await idb.cache.players.get(negotiation.pid);
		if (!p || p.tid !== tid) {
			return false;
		}
		Object.assign(p, rollbackInfo);
		if (!p.holdout) {
			delete p.holdout;
		}
		if (!p.tradeRequest) {
			delete p.tradeRequest;
		}
		await idb.cache.players.put(p);
		await idb.cache.events.delete(eid);
		void toUI("realtimeUpdate", [["playerMovement"]]);
		return true;
	};
};

/**
 * Accept the player's offer.
 *
 * If successful, then the team's current roster will be displayed.
 *
 * @memberOf core.contractNegotiation
 * @param {number} pid An integer that must correspond with the player ID of a player in an ongoing negotiation.
 * @return {Promise.<string=>} If an error occurs, resolves to a string error message.
 */
const accept = async <
	DryRun extends boolean,
	SuccessReturn extends (DryRun extends true ? void : () => Promise<boolean>),
>({
	negotiation,
	amount,
	exp,
	dryRun,
	terms,
}: {
	negotiation: Negotiation;
	amount: number;
	exp: number;
	dryRun: DryRun;
	terms?: ContractTerms;
}) => {
	const salaryCapType = g.get("salaryCapType");
	const tid = g.get("userTid");

	if (negotiation.extension) {
		return acceptExtension({
			negotiation,
			amount,
			exp,
			dryRun,
			terms,
		}) as Promise<SuccessReturn | string>;
	}

	// Salary cap exceptions (setting, soft cap): how a free agent signing for more than the minimum counts, undefined if they don't apply
	let capInfo: ReturnType<typeof getSigningCapInfo>;
	let payrollBefore = 0;

	const pBefore = await idb.cache.players.get(negotiation.pid);

	if (salaryCapType !== "none") {
		const payroll = await team.getPayroll(tid);
		payrollBefore = payroll;
		let birdException = negotiation.resigning && salaryCapType === "soft";

		// Realistic Free Agency (Cap Holds): his old team keeps his Bird rights through free agency, until it renounces them, but over
		// the cap it can only pay what his Bird rights allow
		if (capHoldsOn() && pBefore) {
			const hold =
				pBefore.capHold?.tid === tid &&
				pBefore.capHold.season === getContractStartSeason()
					? pBefore.capHold
					: undefined;
			if (hold) {
				birdException = true;
			}
			if (birdException) {
				const bird = hold?.bird ?? getBirdTier(pBefore, tid);
				const limit = getBirdLimit(
					bird,
					getPriorSalary(pBefore),
					getPlayerMaxContract(pBefore, true),
				);
				const payrollWithoutHim = payroll - (hold?.amount ?? 0);
				if (
					payrollWithoutHim + amount - 1 > g.get("salaryCap") &&
					amount - 1 > limit
				) {
					return `With ${BIRD_TIERS[bird].name} rights you can only go over the cap to pay him up to ${helpers.formatCurrency(limit / 1000, "M")}/year.`;
				}
			}
		}

		if (!birdException && amount - 1 > g.get("minContract")) {
			const t = await idb.cache.teams.get(tid);
			if (t) {
				capInfo = getSigningCapInfo(
					t,
					payroll,
					amount,
					exp - getContractStartSeason() + 1,
				);
			}
		}

		// If this contract brings team over the salary cap, it's not a minimum contract, and it's not re-signing a current
		// player with the Bird exception, ERROR! Unless a salary cap exception covers it.
		if (
			!birdException &&
			payroll + amount - 1 > g.get("salaryCap") &&
			amount - 1 > g.get("minContract") &&
			capInfo?.type !== "exception"
		) {
			return `You cannot go over the salary cap to sign ${
				salaryCapType === "hard" ? "players" : "free agents"
			} to contracts higher than the minimum salary.${
				capInfo?.type === "none" ? ` ${capInfo.reason}` : ""
			}`;
		}
	}

	// This error is for sanity checking in multi team mode. Need to check for existence of negotiation.tid because it
	// wasn't there originally and I didn't write upgrade code. Can safely get rid of it later.
	if (negotiation.tid !== undefined && negotiation.tid !== tid) {
		return `This negotiation was started by the ${
			g.get("teamInfoCache")[negotiation.tid]?.region
		} ${g.get("teamInfoCache")[negotiation.tid]?.name} but you are the ${
			g.get("teamInfoCache")[tid]?.region
		} ${
			g.get("teamInfoCache")[tid]?.name
		}. Either switch teams or cancel this negotiation.`;
	}

	const p = pBefore;
	if (!p) {
		return "Invalid pid";
	}

	// Make sure the user didn't do something in another tab to change the willingness to negotiate, such as trading away players
	const mood = await player.moodInfo(p, tid);
	if (!mood.willing) {
		return "Player is no longer willing to negotiate.";
	}

	// What signing takes away from a free agent, to give it back on undo (read before an offer sheet or the signing ends his old team's
	// rights)
	const rights = helpers.deepCopy({
		capHold: p.capHold,
		rfa: p.rfa,
		faOffers: p.faOffers,
		rolePromise: p.rolePromise,
	});

	// Restricted Free Agency (setting): signing another team's restricted free agent is an offer sheet, which it can match
	if (!dryRun && p.rfa && rfaActive(p) && p.rfa.tid !== tid) {
		const rfaTid = p.rfa.tid;
		if (await aiMatches(p, { amount, exp }, rfaTid)) {
			await player.sign(
				p,
				rfaTid,
				{ amount, exp, terms: terms ?? {} },
				actualPhase(),
			);
			await idb.cache.players.put(p);
			await cancel(negotiation.pid);
			await team.rosterAutoSort(rfaTid);
			void toUI("realtimeUpdate", [["playerMovement"]]);
			return `The ${g.get("teamInfoCache")[rfaTid]?.region} ${g.get("teamInfoCache")[rfaTid]?.name} matched your offer sheet, so ${p.firstName} ${p.lastName} stays with them.`;
		}
		delete p.rfa;
	}

	const phase = actualPhase();

	const contract: FlatContractInfo = {
		amount,
		exp,
	};
	if (terms && featureOn("contractOptions")) {
		contract.terms = terms;
	}
	if (getContractDemand(p).rookie && phase === PHASE.RESIGN_PLAYERS) {
		// Not sure if the phase condition is necessary. The purpose of this is for hard cap rookies with rookie contract scale.
		contract.rookie = true;
	}

	if (!dryRun) {
		const rollbackInfo = {
			numDaysFreeAgent: p.numDaysFreeAgent,
			numPlayersTradedAwayNormalized: helpers.deepCopy(
				p.numPlayersTradedAwayNormalized,
			),
			jerseyNumber: p.jerseyNumber,
			contractDemand: helpers.deepCopy(p.contractDemand),
			contracts: [...p.contracts],
			transactions: helpers.deepCopy(p.transactions),
			tradeRequest: p.tradeRequest,
			holdout: p.holdout,
		};

		const exception =
			capInfo?.type === "exception" ? capInfo.exception.type : undefined;
		const eid = await player.sign(
			p,
			tid,
			contract,
			phase,
			exception,
			negotiation.rolePromise,
		);
		await idb.cache.players.put(p);
		const undoCapException = capInfo
			? await recordCapExceptionSigning(tid, {
					pid: p.pid,
					amount,
					exception,
					payroll: payrollBefore,
				})
			: undefined;
		await cancel(negotiation.pid);

		// Rollback
		return (async () => {
			const p = await idb.cache.players.get(negotiation.pid);
			if (!p) {
				return false;
			}

			if (p.tid !== tid) {
				return false;
			}

			Object.assign(p, rollbackInfo);
			p.tid = PLAYER.FREE_AGENT;
			if (!p.tradeRequest) {
				delete p.tradeRequest;
			}
			if (!p.holdout) {
				delete p.holdout;
			}
			for (const key of [
				"capHold",
				"rfa",
				"faOffers",
				"rolePromise",
			] as const) {
				if (rights[key] === undefined) {
					delete p[key];
				} else {
					Object.assign(p, { [key]: rights[key] });
				}
			}
			delete p.signAndTrade;

			if (phase === PHASE.RESIGN_PLAYERS) {
				await idb.cache.negotiations.add({
					pid: p.pid,
					tid,
					resigning: true,
				});
			}

			await idb.cache.players.put(p);
			await idb.cache.events.delete(eid);
			await undoCapException?.();

			void toUI("realtimeUpdate", [["playerMovement"]]);

			return true;
		}) as SuccessReturn;
	}

	return undefined as SuccessReturn;
};

export default accept;
