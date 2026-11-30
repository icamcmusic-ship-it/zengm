// Realistic Free Agency, option Buyout Market (faBuyouts): after the trade deadline, an AI rebuilding team may buy out one declining
// veteran a season (30+, not one of its 5 best, paid at least twice the minimum, contract ending within two seasons). He gives back
// part of what he's still owed (BUYOUT_GIVEBACK), is released, and asks for the minimum; only contenders bid for him (offers.ts), and
// he picks the one he likes best (team performance counts with his mood). See docs/native-features.md.
import { PHASE } from "../../../common/constants.ts";
import { getCurrentContract } from "../../../common/contracts.ts";
import type { Player } from "../../../common/types.ts";
import { idb } from "../../db/index.ts";
import { g, helpers, logEvent } from "../../util/index.ts";
import { userRunsTeam } from "../../util/userRunsTeam.ts";
import sign from "../player/sign.ts";
import release from "../player/release.ts";
import moodInfo from "../player/moodInfo.ts";
import getPayroll from "../team/getPayroll.ts";
import rosterAutoSort from "../team/rosterAutoSort.ts";
const player = { sign, release, moodInfo };
const team = { getPayroll, rosterAutoSort };
import { buyoutsOn } from "./faRealism.ts";

// Share of what's left on his deal he gives up
export const BUYOUT_GIVEBACK = 0.15;
// Chance a rebuilding team with a candidate buys him out on a given day after the deadline
const DAILY_CHANCE = 0.12;
const MIN_AGE = 30;

export const isBuyoutPlayer = (p: Pick<Player, "buyout">) =>
	p.buyout !== undefined && p.buyout.season === g.get("season");

export const buyoutPass = async () => {
	if (!buyoutsOn() || g.get("phase") !== PHASE.AFTER_TRADE_DEADLINE) {
		return;
	}
	const season = g.get("season");
	const minContract = g.get("minContract");
	// Teams that already bought someone out this season (the flag stays on him after he signs elsewhere)
	const boughtOut = new Set<number>();
	for (const p of await idb.cache.players.indexGetAll("playersByTid", [
		-1,
		Infinity,
	])) {
		if (p.buyout && p.buyout.season === season) {
			boughtOut.add(p.buyout.tid);
		}
	}
	for (const t of await idb.cache.teams.getAll()) {
		if (boughtOut.has(t.tid)) {
			continue;
		}
		if (t.disabled || userRunsTeam(t.tid) || t.strategy !== "rebuilding") {
			continue;
		}
		const roster = await idb.cache.players.indexGetAll("playersByTid", t.tid);
		if (roster.length <= g.get("minRosterSize")) {
			continue;
		}
		const sorted = roster.toSorted((a, b) => b.value - a.value);
		const candidates = sorted.slice(5).filter((p) => {
			const contract = getCurrentContract(p);
			return (
				contract &&
				!p.twoWay &&
				season - p.born.year >= MIN_AGE &&
				contract.amounts.at(-1)! >= 2 * minContract &&
				contract.start + contract.amounts.length - 1 <= season + 1 &&
				p.injury.gamesRemaining < 10
			);
		});
		if (candidates.length === 0 || Math.random() >= DAILY_CHANCE) {
			continue;
		}
		// The biggest salary first
		const p = candidates.toSorted(
			(a, b) =>
				getCurrentContract(b)!.amounts.at(-1)! -
				getCurrentContract(a)!.amounts.at(-1)!,
		)[0]!;
		const contract = getCurrentContract(p)!;
		// He gives back part of what's still owed: the unpaid rest of this season and later seasons
		for (let i = 0; i < contract.amounts.length; i++) {
			const s = contract.start + i;
			if (s < season) {
				continue;
			}
			const paid = contract.payments
				.filter((row) => row.season === s)
				.reduce((sum, row) => sum + row.amount, 0);
			const amount = contract.amounts[i]!;
			const rest = Math.max(0, amount - paid);
			contract.amounts[i] = Math.round(paid + (1 - BUYOUT_GIVEBACK) * rest);
			if (contract.guaranteed) {
				contract.guaranteed[i] = Math.min(
					contract.guaranteed[i] ?? contract.amounts[i]!,
					contract.amounts[i]!,
				);
			}
		}
		const tid = p.tid;
		await logEvent({
			type: "buyout",
			text: `The <a href="${helpers.leagueUrl(["roster", `${g.get("teamInfoCache")[tid]?.abbrev}_${tid}`, season])}">${g.get("teamInfoCache")[tid]?.name}</a> bought out <a href="${helpers.leagueUrl(["player", p.pid])}">${p.firstName} ${p.lastName}</a>, who gave back ${Math.round(100 * BUYOUT_GIVEBACK)}% of what he was owed.`,
			pids: [p.pid],
			tids: [tid],
			showNotification: false,
		});
		await player.release(p, false);
		p.buyout = { tid, season };
		p.contractDemand = { amount: minContract, exp: season };
		await idb.cache.players.put(p);
	}
};
