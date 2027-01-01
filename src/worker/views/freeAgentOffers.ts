// Free Agent Offers (Realistic Free Agency, Competing Offers): the user's inbox for free agency. Offer sheets to match (restricted
// free agents), the user's own unsigned free agents (cap holds, Bird rights, qualifying offers) with what AI teams offer them, and the
// league's top free agents with their offers.
import { PLAYER } from "../../common/constants.ts";
import { AGENT_STYLES, BIRD_TIERS } from "../../common/faRealism.ts";
import { orderBy, last } from "../../common/utils.ts";
import type { Player } from "../../common/types.ts";
import { getContractDemand } from "../core/contract/index.ts";
import { player } from "../core/index.ts";
import {
	agentsOn,
	faRealismOn,
	getAgentStyle,
	offersOn,
} from "../core/freeAgents/faRealism.ts";
import { formatOffers } from "../core/freeAgents/faInfo.ts";
import { OFFER_SHEET_DAYS } from "../core/freeAgents/rfa.ts";
import { idb } from "../db/index.ts";
import { defineView } from "../util/defineView.ts";
import { g } from "../util/index.ts";

const row = (p: Player) => {
	const season = g.get("season");
	const ratings = last(p.ratings);
	const demand = getContractDemand(p);
	return {
		pid: p.pid,
		name: `${p.firstName} ${p.lastName}`,
		age: season - p.born.year,
		...(g.get("challengeNoRatings")
			? {}
			: {
					ovr: player.fuzzRating(ratings.ovr, ratings.fuzz),
					pot: player.fuzzRating(ratings.pot, ratings.fuzz),
				}),
		pos: ratings.pos,
		ask: demand.amount / 1000,
		exp: demand.exp,
		daysOnMarket: p.numDaysFreeAgent,
		agent: agentsOn() ? AGENT_STYLES[getAgentStyle(p)].name : undefined,
		offers: offersOn() ? formatOffers(p) : [],
	};
};

export default defineView({
	id: "freeAgentOffers",
	load: async ({ updateEvents }) => {
		if (!faRealismOn()) {
			return {
				errorMessage:
					"Realistic Free Agency is turned off for this league. You can turn it on in League Settings → League Extras.",
			};
		}
		if (
			!updateEvents.has("firstRun") &&
			!updateEvents.has("playerMovement") &&
			!updateEvents.has("gameSim")
		) {
			return;
		}
		const userTids = g.get("userTids");
		const freeAgents = await idb.cache.players.indexGetAll(
			"playersByTid",
			PLAYER.FREE_AGENT,
		);

		const offerSheets = [];
		const yours = [];
		for (const p of freeAgents) {
			const sheet = p.rfa?.offerSheet;
			if (sheet && userTids.includes(p.rfa!.tid)) {
				offerSheets.push({
					...row(p),
					sheet: {
						tid: sheet.tid,
						abbrev: g.get("teamInfoCache")[sheet.tid]?.abbrev ?? "",
						region: g.get("teamInfoCache")[sheet.tid]?.region ?? "",
						name: g.get("teamInfoCache")[sheet.tid]?.name ?? "",
						amount: sheet.amount / 1000,
						exp: sheet.exp,
						daysLeft: Math.max(0, g.get("daysLeft") - sheet.deadline),
					},
				});
				continue;
			}
			const holdTid = p.capHold?.tid ?? p.rfa?.tid;
			if (holdTid !== undefined && userTids.includes(holdTid)) {
				yours.push({
					...row(p),
					hold: p.capHold ? p.capHold.amount / 1000 : undefined,
					bird: p.capHold ? BIRD_TIERS[p.capHold.bird].name : undefined,
					qo: p.rfa ? p.rfa.qo / 1000 : undefined,
				});
			}
		}

		const market = orderBy(
			freeAgents.filter((p) => (p.faOffers ?? []).length > 0),
			"value",
			"desc",
		)
			.slice(0, 50)
			.map(row);

		return {
			offerSheets,
			yours: orderBy(yours, (p) => p.ovr ?? 0, "desc"),
			market,
			offerSheetDays: OFFER_SHEET_DAYS,
			phase: g.get("phase"),
			offersOn: offersOn(),
		};
	},
});
