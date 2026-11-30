// Realistic Free Agency (Cap Holds): the holds of a team's unsigned free agents. Kept apart from rfa.ts so team/getPayroll.ts can
// read them without importing the free agency code
import { PHASE, PLAYER } from "../../../common/constants.ts";
import type { Player } from "../../../common/types.ts";
import { idb } from "../../db/index.ts";
import g from "../../util/g.ts";
import { capHoldsOn } from "./faRealism.ts";

const leagueYear = () => g.get("season") + 1;

// Cap holds of a team's unsigned free agents
export const getCapHolds = async (tid: number) => {
	const out: { p: Player; amount: number }[] = [];
	if (!capHoldsOn() || !g.get("userTids").includes(tid)) {
		return out;
	}
	const phase = g.get("phase");
	if (phase !== PHASE.RESIGN_PLAYERS && phase !== PHASE.FREE_AGENCY) {
		return out;
	}
	for (const p of await idb.cache.players.indexGetAll(
		"playersByTid",
		PLAYER.FREE_AGENT,
	)) {
		if (
			p.capHold &&
			p.capHold.tid === tid &&
			p.capHold.season === leagueYear()
		) {
			out.push({ p, amount: p.capHold.amount });
		}
	}
	return out;
};
