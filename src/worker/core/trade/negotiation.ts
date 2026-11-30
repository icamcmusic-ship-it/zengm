// Trade Negotiation (League Extras): counter-offers when an AI team turns the user down, and a patience meter per AI GM. Repeated
// lowball offers use up patience, and at 0 the team stops taking the user's calls for a few days.
import { PHASE } from "../../../common/constants.ts";
import { getTradePickConditions } from "../../../common/draftPickConditions.ts";
import type { TradeTeams } from "../../../common/types.ts";
import { idb } from "../../db/index.ts";
import { g, helpers } from "../../util/index.ts";
import { featureOn } from "../../util/nativeFeatures.ts";
import { getGmWeights } from "../gm/index.ts";
import { ValueChangeCalculator } from "../team/ValueChangeCalculator.ts";
import makeItWork from "./makeItWork.ts";
import summary from "./summary.ts";

export const negotiationOn = () => featureOn("tradeNegotiation");

// Days a team won't take calls once its patience runs out
export const BLOCKED_DAYS = 3;

// Patience lost for a rejected offer, by how far it was from working for the AI (dv, its trade value change)
export const patienceCost = (dv: number) => (dv > -2 ? 0 : dv > -5 ? 1 : 2);

// Patience from the GM's patience trait (-1 to 1), or 4 without GM personalities
export const getMaxPatience = (gmPatience: number | undefined) =>
	gmPatience === undefined
		? 4
		: helpers.bound(Math.round(4 + 3 * gmPatience), 2, 7);

// A day counter that only means something within a phase: games played by the user's team in season, days into free agency, 0
// otherwise. Patience resets when the phase changes
const getDayStamp = async () => {
	const phase = g.get("phase");
	let day = 0;
	if (phase >= PHASE.REGULAR_SEASON && phase <= PHASE.PLAYOFFS) {
		const ts = await idb.cache.teamSeasons.indexGet("teamSeasonsBySeasonTid", [
			g.get("season"),
			g.get("userTid"),
		]);
		day = ts ? helpers.getTeamSeasonGp(ts) : 0;
	} else if (phase === PHASE.FREE_AGENCY) {
		day = Math.max(0, 30 - g.get("daysLeft"));
	}
	return { key: `${g.get("season")}-${phase}`, day };
};

export type Patience = {
	value: number;
	max: number;
	// Days until the team takes calls again, if it doesn't now
	blockedDays?: number;
};

export const getPatience = async (tid: number): Promise<Patience> => {
	const t = await idb.cache.teams.get(tid);
	const gm = await getGmWeights(tid);
	const max = getMaxPatience(gm?.traits.patience);
	const stored = t?.tradePatience;
	const stamp = await getDayStamp();
	if (!stored || stored.key !== stamp.key) {
		return { value: max, max };
	}
	if (stored.blockedUntil !== undefined) {
		if (stamp.day < stored.blockedUntil) {
			return { value: 0, max, blockedDays: stored.blockedUntil - stamp.day };
		}
		return { value: max, max };
	}
	// One point back a day
	return {
		value: Math.min(max, stored.value + Math.max(0, stamp.day - stored.day)),
		max,
	};
};

// After a rejected offer: patience goes down by how bad the offer was. Returns the new patience
export const usePatience = async (tid: number, dv: number) => {
	const t = await idb.cache.teams.get(tid);
	if (!t) {
		return;
	}
	const patience = await getPatience(tid);
	const stamp = await getDayStamp();
	const value = Math.max(0, patience.value - patienceCost(dv));
	t.tradePatience = {
		key: stamp.key,
		day: stamp.day,
		value,
		...(value === 0 ? { blockedUntil: stamp.day + BLOCKED_DAYS } : {}),
	};
	await idb.cache.teams.put(t);
	return getPatience(tid);
};

export type CounterOffer = {
	teams: TradeTeams;
	description: string;
};

const assetNames = async (pids: number[], dpids: number[]) => {
	const names: string[] = [];
	for (const pid of pids) {
		const p = await idb.cache.players.get(pid);
		if (p) {
			names.push(`${p.firstName} ${p.lastName}`);
		}
	}
	for (const dpid of dpids) {
		const dp = await idb.cache.draftPicks.get(dpid);
		if (dp) {
			names.push(await helpers.pickDesc(dp, "short"));
		}
	}
	return names.join(", ");
};

// Up to two counter-offers to a rejected trade (teams[0] is the user): what the AI would want added from the user's side, and the
// smallest thing it could hold back from its own side. Each one is a trade the AI accepts and that breaks no rule
export const getCounterOffers = async (
	teams: TradeTeams,
	valueChangeCalculator = new ValueChangeCalculator(),
): Promise<CounterOffer[]> => {
	const counters: CounterOffer[] = [];
	const evaluate = (t: TradeTeams) =>
		valueChangeCalculator.evaluate({
			tid: t[1].tid,
			pidsAdd: t[0].pids,
			pidsRemove: t[1].pids,
			dpidsAdd: t[0].dpids,
			dpidsRemove: t[1].dpids,
			pickConditions: getTradePickConditions(t),
			tradingPartnerTid: t[0].tid,
		});

	// 1. Ask for more from the user (or give back some of it), like "What would make this deal work?" but only a couple of assets
	const more = await makeItWork(helpers.deepCopy(teams), {
		holdUserConstant: false,
		maxAssetsToAdd: 2,
		valueChangeCalculator,
		rosterLimitTids: [teams[1].tid],
	});
	if (more && !(await summary(more)).warning) {
		const addedPids = more[0].pids.filter(
			(pid) => !teams[0].pids.includes(pid),
		);
		const addedDpids = more[0].dpids.filter(
			(dpid) => !teams[0].dpids.includes(dpid),
		);
		const theirPids = more[1].pids.filter(
			(pid) => !teams[1].pids.includes(pid),
		);
		const theirDpids = more[1].dpids.filter(
			(dpid) => !teams[1].dpids.includes(dpid),
		);
		const parts = [];
		if (addedPids.length + addedDpids.length > 0) {
			parts.push(`add ${await assetNames(addedPids, addedDpids)}`);
		}
		if (theirPids.length + theirDpids.length > 0) {
			parts.push(`they add ${await assetNames(theirPids, theirDpids)}`);
		}
		if (parts.length > 0) {
			counters.push({
				teams: more,
				description: `If you ${parts.join(" and ")}.`,
			});
		}
	}

	// 2. Hold back the AI asset that gets closest to a fair trade (the smallest one that makes it work)
	let best: { teams: TradeTeams; dv: number; name: string } | undefined;
	for (const type of ["pids", "dpids"] as const) {
		for (const id of teams[1][type]) {
			const candidate = helpers.deepCopy(teams);
			candidate[1][type] = candidate[1][type].filter((x) => x !== id);
			if (type === "dpids" && candidate[1].pickConditions) {
				candidate[1].pickConditions = candidate[1].pickConditions.filter(
					(c) => c.dpid !== id,
				);
			}
			if (
				candidate[1].pids.length + candidate[1].dpids.length === 0 &&
				candidate[0].pids.length + candidate[0].dpids.length === 0
			) {
				continue;
			}
			const dv = await evaluate(candidate);
			if (dv > 0 && (!best || dv < best.dv)) {
				const name =
					type === "pids"
						? await assetNames([id], [])
						: await assetNames([], [id]);
				if (!(await summary(candidate)).warning) {
					best = { teams: candidate, dv, name };
				}
			}
		}
	}
	if (best) {
		counters.push({
			teams: best.teams,
			description: `Without ${best.name} from their side.`,
		});
	}

	return counters.slice(0, 2);
};
