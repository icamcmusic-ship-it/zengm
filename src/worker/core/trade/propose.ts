import { PHASE } from "../../../common/constants.ts";
import { getTradePickConditions } from "../../../common/draftPickConditions.ts";
import { team } from "../index.ts";
import { g } from "../../util/index.ts";
import clear from "./clear.ts";
import processTrade from "./processTrade.ts";
import summary from "./summary.ts";
import get from "./get.ts";
import { idb } from "../../db/index.ts";
import { hashSavedTrade } from "../../../common/hashSavedTrade.ts";
import { ValueChangeCalculator } from "../team/ValueChangeCalculator.ts";
import explain from "./explain.ts";
import {
	getCounterOffers,
	getPatience,
	negotiationOn,
	spendPatience,
	type CounterOffer,
	type Patience,
} from "./negotiation.ts";

/**
 * Proposes the current trade in the database.
 *
 * Before proposing the trade, the trade is validated to ensure that all player IDs match up with team IDs.
 *
 * @memberOf core.trade
 * @param {boolean} forceTrade When true (like in God Mode), this trade is accepted regardless of the AI
 * @return {Promise.<boolean, string>} Resolves to an array. The first argument is a boolean for whether the trade was accepted or not. The second argument is a string containing a message to be dispalyed to the user.
 */
const propose = async (
	forceTrade: boolean = false,
	// AI trade offers accepted by the user skip the negotiation (patience, counter-offers)
	{ fromAiOffer = false }: { fromAiOffer?: boolean } = {},
) => {
	if (
		g.get("phase") >= PHASE.AFTER_TRADE_DEADLINE &&
		g.get("phase") <= PHASE.PLAYOFFS
	) {
		return {
			accepted: false as const,
			explanation: undefined,
			message: `Error! You're not allowed to make trades ${
				g.get("phase") === PHASE.AFTER_TRADE_DEADLINE
					? "after the trade deadline"
					: "now"
			}.`,
		};
	}

	const { teams } = await get();
	const tids: [number, number] = [teams[0].tid, teams[1].tid];

	// The summary will return a warning if (there is a problem. In that case,
	// that warning will already be pushed to the user so there is no need to
	// return a redundant message here.
	const s = await summary(teams);

	if (s.warning && !forceTrade) {
		return { accepted: false as const, message: null, explanation: undefined };
	}

	// Trade Negotiation: a GM whose patience ran out isn't taking calls
	const negotiation = negotiationOn() && !forceTrade && !fromAiOffer;
	if (negotiation) {
		const patience = await getPatience(teams[1].tid);
		if (patience.blockedDays !== undefined) {
			return {
				accepted: false as const,
				message: `Trade rejected! "I'm not taking your calls right now. Too many lowball offers." Try again in ${patience.blockedDays} ${patience.blockedDays === 1 ? "day" : "days"}.`,
				explanation: undefined,
				patience,
			};
		}
	}

	const dv = await new ValueChangeCalculator().evaluate({
		tid: teams[1].tid,
		pidsAdd: teams[0].pids,
		pidsRemove: teams[1].pids,
		dpidsAdd: teams[0].dpids,
		dpidsRemove: teams[1].dpids,
		pickConditions: getTradePickConditions(teams),
		tradingPartnerTid: g.get("userTid"),
	});

	if (dv > 0 || forceTrade) {
		const hash = hashSavedTrade(teams);
		const undo = await processTrade(teams, hash);

		await idb.cache.savedTrades.delete(hash);

		await clear();

		// Auto-sort team rosters
		for (const tid of tids) {
			const t = await idb.cache.teams.get(tid);
			const onlyNewPlayers =
				g.get("userTids").includes(tid) &&
				!g.get("spectator") &&
				t &&
				!t.keepRosterSorted;

			await team.rosterAutoSort(tid, onlyNewPlayers);
		}

		return {
			accepted: true as const,
			message: 'Trade accepted! "Nice doing business with you!"',
			undo,
			explanation: undefined,
		};
	}

	// Return a different rejection message based on how close we are to a deal. When dv < 0, the closer to 0, the better the trade for the AI.
	let message;

	if (dv > -2) {
		message = "Close, but not quite good enough.";
	} else if (dv > -5) {
		message = "That's not a good deal for me.";
	} else {
		message = "What, are you crazy?!";
	}

	let explanation;
	try {
		explanation = await explain(teams);
	} catch (error) {
		// Explanation is just extra info, never block the trade response on it
		console.error(error);
	}

	// Trade Negotiation: patience goes down with lowball offers, and the GM answers with counter-offers
	let counterOffers: CounterOffer[] | undefined;
	let patience: Patience | undefined;
	if (negotiation) {
		patience = await spendPatience(teams[1].tid, dv);
		if (patience && patience.blockedDays === undefined) {
			try {
				counterOffers = await getCounterOffers(teams);
			} catch (error) {
				console.error(error);
			}
		}
		if (patience?.blockedDays !== undefined) {
			message = `${message} And that's enough for now: I'm done taking your calls for a few days.`;
		}
	}

	return {
		accepted: false as const,
		message: `Trade rejected! "${message}"`,
		explanation,
		counterOffers,
		patience,
	};
};

export default propose;
