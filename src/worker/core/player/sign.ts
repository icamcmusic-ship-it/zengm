import { PHASE } from "../../../common/constants.ts";
import { g, helpers, logEvent } from "../../util/index.ts";
import { pickAiContractTerms } from "../contract/options.ts";
import type { Phase, Player, FlatContractInfo } from "../../../common/types.ts";
import genJerseyNumber from "./genJerseyNumber.ts";
import setJerseyNumber from "./setJerseyNumber.ts";
import {
	addContract,
	createContract,
	getContractSummary,
} from "../contract/index.ts";
import { getProStats } from "../../../common/preDraft.ts";
import type { CapExceptionType } from "../../../common/capExceptions.ts";
import { featureOn } from "../../util/nativeFeatures.ts";
import {
	aiRolePromise,
	coachDecisionsOn,
	newPromise,
} from "../staff/rolePromise.ts";
import { userRunsTeam } from "../../util/userRunsTeam.ts";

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
	const reSigningWithRaise =
		p.tid === tid &&
		contractInput.amount > 1.2 * (getContractSummary(p)?.amount ?? Infinity);

	p.tid = tid;
	p.numDaysFreeAgent = 0;
	// A new deal settles a trade request or holdout (like an extension does). Otherwise a player who asked out and then re-signed with
	// the same team would still be asking out, and be traded at a discount for it
	delete p.tradeRequest;
	delete p.holdout;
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
	if (featureOn("contractOptions") && !contractSummary.rookie) {
		const aiTeam = !userRunsTeam(tid);
		const terms =
			contractInput.terms ??
			(aiTeam ? pickAiContractTerms(p, contractSummary) : undefined);
		if (terms) {
			contractSummary.terms = { ...terms };
		}
	}

	// Sigh, don't know why this is needed, but people tell me that sometimes the #1 pick has a massively negative contract
	if (contractSummary.amount < 0) {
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
