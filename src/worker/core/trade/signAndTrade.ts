// Sign-and-Trade (League Extras): in the re-signing phase, re-sign one of the user's own free agents at the contract he asks for
// and put him in a trade right away. He is tradable at once (no signing lock), and in that trade his outgoing salary counts for
// salary matching as the larger of his previous salary and half his new one (base year compensation, summary.ts)
import { PHASE } from "../../../common/constants.ts";
import { idb } from "../../db/index.ts";
import { g } from "../../util/index.ts";
import { featureOn } from "../../util/nativeFeatures.ts";
import { contractNegotiation, player } from "../index.ts";
import { getContractDemand } from "../contract/index.ts";
import { getPriorSalary } from "../freeAgents/faRealism.ts";
import get from "./get.ts";
import updatePlayers from "./updatePlayers.ts";

export const signAndTradeAllowed = () =>
	featureOn("signAndTrade") && g.get("phase") === PHASE.RESIGN_PLAYERS;

// Returns an error message, or the undo function of the signing
export const signAndTrade = async (pid: number) => {
	if (!signAndTradeAllowed()) {
		return "Sign-and-trades are only possible in the re-signing phase.";
	}
	const userTid = g.get("userTid");
	const negotiation = await idb.cache.negotiations.get(pid);
	const p = await idb.cache.players.get(pid);
	if (!negotiation || negotiation.tid !== userTid || !p) {
		return "He's not one of your players to re-sign.";
	}
	const prevAmount = getPriorSalary(p);
	const demand = getContractDemand(p);
	const mood = await player.moodInfo(p, userTid, {
		contractAmount: demand.amount,
	});
	if (!mood.willing) {
		return `${p.firstName} ${p.lastName} isn't willing to re-sign with you.`;
	}

	const undo = await contractNegotiation.accept({
		negotiation,
		amount: mood.contractAmount,
		exp: demand.exp,
		dryRun: false,
	});
	if (typeof undo === "string") {
		return undo;
	}
	await contractNegotiation.afterAccept(userTid);

	const p2 = await idb.cache.players.get(pid);
	if (p2) {
		p2.gamesUntilTradable = 0;
		p2.signAndTrade = {
			season: g.get("season"),
			phase: g.get("phase"),
			prevAmount,
		};
		await idb.cache.players.put(p2);
	}

	// Into the trade on the Trade page
	const { teams } = await get();
	if (!teams[0].pids.includes(pid)) {
		teams[0].pids = [...teams[0].pids, pid];
	}
	await updatePlayers(teams);

	return undo;
};
