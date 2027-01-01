import { PHASE, PLAYER } from "../../../common/constants.ts";
import { contractNegotiation, draft, league } from "../index.ts";
import { idb } from "../../db/index.ts";
import { g, local } from "../../util/index.ts";
import type { Conditions, PhaseReturn } from "../../../common/types.ts";
import { cancelReleasedContracts } from "../contract/index.ts";

const newPhaseFantasyDraft = async (
	conditions: Conditions,
	tids: number[],
): Promise<PhaseReturn> => {
	local.fantasyDraftResults = [];
	await contractNegotiation.cancelAll();
	await draft.genOrderFantasy(tids);
	await league.setGameAttributes({
		nextPhase: g.get("phase"),
	});
	await cancelReleasedContracts();

	// Protect draft prospects from being included in this
	const playersUndrafted = await idb.cache.players.indexGetAll(
		"playersByTid",
		PLAYER.UNDRAFTED,
	);

	for (const p of playersUndrafted) {
		p.tid = PLAYER.UNDRAFTED_FANTASY_TEMP;
	}
	await idb.cache.players.putAll(playersUndrafted);

	// Make all players draftable
	const players = await idb.cache.players.indexGetAll("playersByTid", [
		PLAYER.FREE_AGENT,
		Infinity,
	]);

	for (const p of players) {
		p.tid = PLAYER.UNDRAFTED;

		// Rights, offers and special contracts end, like when signing (player/sign.ts)
		delete p.capHold;
		delete p.rfa;
		delete p.faOffers;
		delete p.twoWay;
		delete p.hardship;
		const contract = p.contracts.at(-1);
		if (contract?.twoWay) {
			delete contract.twoWay;
		}

		// Delete empty stats row in preseason
		if (g.get("phase") === PHASE.PRESEASON) {
			const lastStats = p.stats.at(-1);
			if (
				lastStats &&
				lastStats.season === g.get("season") &&
				lastStats.gp === 0
			) {
				p.stats.pop();
			}
		}
	}
	await idb.cache.players.putAll(players);

	// Return traded draft picks to original teams, without the protections and swaps from those trades
	const draftPicks = (await idb.cache.draftPicks.getAll()).filter(
		(dp) => dp.tid !== dp.originalTid || dp.protection || dp.swap,
	);

	for (const dp of draftPicks) {
		dp.tid = dp.originalTid;
		delete dp.protection;
		delete dp.swap;
	}
	await idb.cache.draftPicks.putAll(draftPicks);

	return {
		updateEvents: ["playerMovement"],
	};
};

export default newPhaseFantasyDraft;
