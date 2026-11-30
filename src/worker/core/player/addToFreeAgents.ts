import { PLAYER } from "../../../common/constants.ts";
import type { PlayerWithoutKey } from "../../../common/types.ts";
import { setContractDemandFromCurrentContract } from "../contract/index.ts";

/**
 * Adds player to the free agents list.
 *
 * This should be THE ONLY way that players are added to the free agents list.
 *
 * @memberOf core.player
 * @param {Object} p Player object.
 */
const addToFreeAgents = (
	p: PlayerWithoutKey,
	numPlayersTradedAwayNormalized: Record<number, number>,
) => {
	// Free agents always have a contract demand
	setContractDemandFromCurrentContract(p);

	p.tid = PLAYER.FREE_AGENT;
	p.numDaysFreeAgent = 0;
	p.ptModifier = 1;
	delete p.shotPlan;
	delete p.shotProfile;
	// Injury Depth: the old team's load management flag doesn't follow him
	delete p.loadManagement;
	// AI Roster Balance: a hardship deal is over
	delete p.hardship;
	// Realistic Free Agency: so is a two-way deal, and old offers
	delete p.twoWay;
	delete p.faOffers;

	// Extra check is for console scripts from before numPlayersTradedAwayNormalized was a required parameter
	// Spread is because addToFreeAgents is often called in a loop, with numPlayersTradedAwayNormalized calculated once up front
	p.numPlayersTradedAwayNormalized = numPlayersTradedAwayNormalized
		? { ...numPlayersTradedAwayNormalized }
		: undefined;
};

export default addToFreeAgents;
