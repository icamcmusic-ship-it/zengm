// Realistic Free Agency: what the negotiation window, the Free Agents page and the Free Agent Offers page show about a free agent's
// market (his agent, AI teams' offers, his market value, Bird rights, restricted free agency, his max)
import { PLAYER } from "../../../common/constants.ts";
import { AGENT_STYLES, BIRD_TIERS } from "../../../common/faRealism.ts";
import type { Player } from "../../../common/types.ts";
import { g } from "../../util/index.ts";
import { estimateMarketValue } from "../contract/options.ts";
import {
	agentsOn,
	capHoldsOn,
	faRealismOn,
	getAgentStyle,
	getBirdLimit,
	getBirdTier,
	getMaxTierInfo,
	getPriorSalary,
	offersOn,
	rfaOn,
	tieredMaxOn,
} from "./faRealism.ts";
import { rfaActive } from "./rfa.ts";

export type FaOfferInfo = {
	tid: number;
	abbrev: string;
	region: string;
	name: string;
	// Millions
	amount: number;
	exp: number;
};

export const formatOffers = (p: Pick<Player, "faOffers">): FaOfferInfo[] => {
	const teamInfoCache = g.get("teamInfoCache");
	return (p.faOffers ?? [])
		.toSorted((a, b) => b.amount / b.mult - a.amount / a.mult)
		.map((offer) => ({
			tid: offer.tid,
			abbrev: teamInfoCache[offer.tid]?.abbrev ?? "",
			region: teamInfoCache[offer.tid]?.region ?? "",
			name: teamInfoCache[offer.tid]?.name ?? "",
			amount: offer.amount / 1000,
			exp: offer.exp,
		}));
};

export type NegotiationFaInfo = {
	agent?: { name: string; description: string };
	// Millions: what his value is worth on a typical market
	marketValue: number;
	daysOnMarket?: number;
	offers?: FaOfferInfo[];
	bird?: { name: string; limit: number; hold?: number };
	rfa?: { qo: number; ownTeam: boolean; abbrev: string };
	max?: { amount: number; tier: number; service: number; supermax: boolean };
};

export const getNegotiationFaInfo = (
	p: Player,
	tid: number,
	resigning: boolean,
): NegotiationFaInfo | undefined => {
	if (!faRealismOn()) {
		return;
	}
	const info: NegotiationFaInfo = {
		marketValue: estimateMarketValue(p) / 1000,
	};
	if (agentsOn()) {
		const style = AGENT_STYLES[getAgentStyle(p)];
		info.agent = { name: style.name, description: style.description };
	}
	if (p.tid === PLAYER.FREE_AGENT && !resigning) {
		info.daysOnMarket = p.numDaysFreeAgent;
	}
	if (offersOn() && p.faOffers && p.faOffers.length > 0) {
		info.offers = formatOffers(p);
	}
	const ownTeam =
		resigning ||
		p.tid === tid ||
		p.capHold?.tid === tid ||
		(p.rfa !== undefined && p.rfa.tid === tid);
	if (capHoldsOn() && ownTeam) {
		const tier = p.capHold?.bird ?? getBirdTier(p, tid);
		const maxInfo = getMaxTierInfo(p, true);
		info.bird = {
			name: BIRD_TIERS[tier].name,
			limit:
				getBirdLimit(
					tier,
					getPriorSalary(p),
					tieredMaxOn() ? maxInfo.amount : g.get("maxContract"),
				) / 1000,
			hold: p.capHold ? p.capHold.amount / 1000 : undefined,
		};
	}
	if (rfaOn() && p.rfa && rfaActive(p)) {
		info.rfa = {
			qo: p.rfa.qo / 1000,
			ownTeam: p.rfa.tid === tid,
			abbrev: g.get("teamInfoCache")[p.rfa.tid]?.abbrev ?? "",
		};
	}
	if (tieredMaxOn()) {
		const maxInfo = getMaxTierInfo(p, ownTeam);
		info.max = {
			amount: maxInfo.amount / 1000,
			tier: maxInfo.tier,
			service: maxInfo.service,
			supermax: maxInfo.supermax,
		};
	}
	return info;
};
