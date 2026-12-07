// Which players count against the roster limits (minRosterSize/maxRosterSize). Shared by team/checkRosterSizes.ts and the views that
// show open roster spots (Roster, League Finances, Free Agents, Re-sign Players), so the displayed number matches what is enforced:
// - Realistic Free Agency: two-way players never count (they have their own limit, freeAgents/twoWay.ts)
// - AI Roster Balance: an AI team's hardship signings don't count (freeAgents/hardship.ts)
import type { Player } from "../../../common/types.ts";
import { userRunsTeam } from "../../util/userRunsTeam.ts";
import { isHardshipPlayer } from "../freeAgents/hardship.ts";
import { rosterBalanceOn } from "../freeAgents/rosterBalance.ts";

export const countsTowardRoster = (
	p: Player,
	tid: number,
	userTeamAndActive = userRunsTeam(tid),
) => {
	if (p.twoWay) {
		return false;
	}
	if (!userTeamAndActive && rosterBalanceOn() && isHardshipPlayer(p, tid)) {
		return false;
	}
	return true;
};

export const getRosterCount = (players: Player[], tid: number) => {
	const userTeamAndActive = userRunsTeam(tid);
	return players.filter(
		(p) => p.tid === tid && countsTowardRoster(p, tid, userTeamAndActive),
	).length;
};
