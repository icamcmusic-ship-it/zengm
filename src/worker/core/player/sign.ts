import { PHASE } from "../../../common/constants.ts";
import { g, helpers, logEvent } from "../../util/index.ts";
import { pickAiContractTerms } from "../contract/options.ts";
import type { Phase, Player, FlatContractInfo } from "../../../common/types.ts";
import genJerseyNumber from "./genJerseyNumber.ts";
import setJerseyNumber from "./setJerseyNumber.ts";
import { addContract, createContract } from "../contract/index.ts";
import { getProStats } from "../../../common/preDraft.ts";
import { getContractStartSeason } from "../../util/getContractStartSeason.ts";
import type { CapExceptionType } from "../../../common/capExceptions.ts";
import { featureOn } from "../../util/nativeFeatures.ts";
import {
	aiRolePromise,
	coachDecisionsOn,
	newPromise,
} from "../staff/rolePromise.ts";
import { userRunsTeam } from "../../util/userRunsTeam.ts";
import { faRealismOn, getPriorSalary } from "../freeAgents/faRealism.ts";
import { applyTermsToAmount } from "../contract/extension.ts";

// Games a newly signed player can't be traded. Stock: 17% of the season (14 for basketball, 3 for football). Trade Restrictions
// (League Extras): 33% (27 games, about the NBA's December 15 for offseason signings), 40% for a re-signing with a raise over 20%.
// A sign-and-trade is traded right away, so it has none
export const getSignedLockGames = (
	reSigningWithRaise: boolean,
	signAndTrade?: boolean,
) => {
	if (signAndTrade) {
		return 0;
	}
	if (!featureOn("tradeRestrictions")) {
		return Math.round(0.17 * g.get("numGames"));
	}
	return Math.round((reSigningWithRaise ? 0.4 : 0.33) * g.get("numGames"));
};

const sign = async (
	p: Player,
	tid: number,
	contractInput: FlatContractInfo,
	phase: Phase,
	// Salary cap exception this signing uses (League Extras: Salary Cap Exceptions), for the transaction text and the contract
	exception?: CapExceptionType,
	// Coach Decisions: the role the user promised him in the negotiation (AI teams make their own, aiRolePromise)
	rolePromise?: "starter" | "rotation",
) => {
	const isRookie =
		getProStats(p).length === 0 &&
		p.draft.year === g.get("season") &&
		p.draft.tid === tid;

	// Trade Restrictions: a re-signing with a big raise is locked longer (read before the new contract replaces the old one)
	// (an AI team's player is still on his team, the user's is a free agent by now. getContractSummary would give what he asks for)
	const reSigningWithRaise =
		(p.tid === tid ||
			(phase === PHASE.RESIGN_PLAYERS && p.draft.year !== g.get("season"))) &&
		p.contracts.length > 0 &&
		contractInput.amount > 1.2 * getPriorSalary(p);

	p.tid = tid;
	p.numDaysFreeAgent = 0;
	// A new deal settles a trade request or holdout (like an extension does). Otherwise a player who asked out and then re-signed with
	// the same team would still be asking out, and be traded at a discount for it
	delete p.tradeRequest;
	delete p.holdout;
	// Realistic Free Agency: his old team's cap hold and rights, and other teams' offers, end with a new deal. A two-way contract
	// marks him again after this (freeAgents/twoWay.ts)
	delete p.capHold;
	delete p.rfa;
	delete p.faOffers;
	delete p.twoWay;
	p.gamesUntilTradable = isRookie ? 0 : getSignedLockGames(reSigningWithRaise);
	delete p.numPlayersTradedAwayNormalized;

	// Handle stats if the season is in progress. Otherwise, not needed until next season.
	if (phase <= PHASE.PLAYOFFS) {
		setJerseyNumber(p, await genJerseyNumber(p));
	}

	let score = p.valueFuzz - 45;
	if (__SPORT === "football") {
		score -= 7;
	}
	score = Math.round(helpers.bound(score, 0, Infinity));

	// Copy so later changes to the contract demand don't affect this
	const contractSummary: FlatContractInfo = {
		amount: contractInput.amount,
		exp: contractInput.exp,
	};
	if (contractInput.rookie) {
		contractSummary.rookie = true;
	}
	if (contractInput.twoWay) {
		contractSummary.twoWay = true;
	}
	if (contractInput.qualifyingOffer) {
		contractSummary.qualifyingOffer = true;
	}
	const realism = faRealismOn();
	if (
		featureOn("contractOptions") &&
		!contractSummary.rookie &&
		!contractSummary.twoWay &&
		// Realistic Free Agency: no terms on minimum deals (they'd cost more than the minimum)
		!(realism && contractSummary.amount <= g.get("minContract"))
	) {
		const aiTeam = !userRunsTeam(tid);
		let terms = contractInput.terms;
		if (!terms && aiTeam) {
			terms = pickAiContractTerms(p, contractSummary);
			// Realistic Free Agency: the AI pays for the terms it picks, like the user does (+10% for a team option, the per-season
			// guarantee premium). Free agent offers price them in already (freeAgents/offers.ts), and pass {} for no terms; this is for re-signings (Bird
			// rights, so no cap space needed), with a hard cap only when it still fits under the cap
			if (terms && realism && g.get("salaryCapType") !== "hard") {
				contractSummary.amount = applyTermsToAmount(
					contractSummary.amount,
					terms,
					contractSummary.exp - getContractStartSeason() + 1,
				);
			}
		}
		if (terms && Object.keys(terms).length > 0) {
			contractSummary.terms = { ...terms };
		}
	}

	// A negative or missing amount can only come from a contract in a league file or player import (rookie scales, mood prices and
	// demands are all bounded at the minimum). Stop it here so a bad file can't leave a negative salary on the books
	if (!(contractSummary.amount >= 0)) {
		console.warn(
			`Invalid contract amount ${contractSummary.amount} for pid ${p.pid}, using the minimum`,
		);
		contractSummary.amount = g.get("minContract");
	}

	const resigning =
		phase === PHASE.RESIGN_PLAYERS && p.draft.year !== g.get("season");

	const eventType = resigning ? "reSigned" : "freeAgent";
	const eid = await logEvent({
		type: eventType,
		showNotification: false,
		pids: [p.pid],
		tids: [p.tid],
		score,
		contract: contractSummary,
		...(exception ? { exception } : undefined),
	});

	const contract = createContract({
		contract: contractSummary,
		eid,
		type: contractSummary.rookie
			? "rookie"
			: resigning
				? "reSign"
				: "freeAgent",
	});
	if (exception) {
		contract.exception = exception;
	}
	if (contractSummary.twoWay) {
		contract.twoWay = true;
	}
	if (contractSummary.qualifyingOffer) {
		contract.qualifyingOffer = true;
	}
	addContract(p, contract);

	// Coach Decisions: a role promised with this contract (the user's from the negotiation, an AI team's from where he'd rank on it). An
	// old promise from another team ends
	if (
		__SPORT === "basketball" &&
		coachDecisionsOn() &&
		!contractSummary.rookie
	) {
		const promise = rolePromise
			? newPromise(tid, rolePromise, contractSummary.exp, "user")
			: await aiRolePromise(p, tid, contractSummary.exp);
		if (promise) {
			p.rolePromise = promise;
		} else if (p.rolePromise) {
			delete p.rolePromise;
		}
	}

	const freeAgent = !resigning && !isRookie;
	if (freeAgent) {
		if (!p.transactions) {
			p.transactions = [];
		}
		p.transactions.push({
			season: g.get("season"),
			phase: g.get("phase"),
			tid: p.tid,
			type: "freeAgent",
			eid,
		});
	}

	return eid;
};

export default sign;
