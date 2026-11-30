// The trade deadline: days left before it, and the Trade Deadline Day recap (League Extras)
import { PHASE } from "../../../common/constants.ts";
import { idb } from "../../db/index.ts";
import { g, helpers, local, logEvent } from "../../util/index.ts";
import { featureOn } from "../../util/nativeFeatures.ts";
import getDaysLeftSchedule from "../season/getDaysLeftSchedule.ts";

// Days with games left before the trade deadline, or undefined outside the regular season or in a league without one
export const getDaysToDeadline = async () => {
	if (g.get("phase") !== PHASE.REGULAR_SEASON || g.get("tradeDeadline") >= 1) {
		return;
	}
	try {
		return await getDaysLeftSchedule("tradeDeadline");
	} catch {
		return;
	}
};

// Deadline week: the last 7 days with games before the deadline
export const DEADLINE_WEEK = 7;

const teamLink = (tid: number) => {
	const info = g.get("teamInfoCache")[tid];
	if (!info) {
		return "a team";
	}
	return `<a href="/l/${g.get("lid")}/roster/${info.abbrev}_${tid}">${info.region} ${info.name}</a>`;
};

// Roughly the AI's trade value of a player (value z-score to the 7th power, like ValueChangeCalculator before team adjustments)
const playerTradeValue = (value: number) => {
	const z = (value - local.playerOvrMean) / Math.max(local.playerOvrStd, 1);
	return z > 1 ? z ** 7 : Math.max(z, 0);
};

// Pure: net trade value per team over a set of trades. received: for each trade, each team's incoming player values and picks
export const getDeadlineWinners = (
	trades: { tid: number; valuesIn: number[]; valuesOut: number[] }[][],
	tradeValue: (value: number) => number,
) => {
	const net = new Map<number, number>();
	for (const sides of trades) {
		for (const side of sides) {
			const gained =
				side.valuesIn.reduce((sum, v) => sum + tradeValue(v), 0) -
				side.valuesOut.reduce((sum, v) => sum + tradeValue(v), 0);
			net.set(side.tid, (net.get(side.tid) ?? 0) + gained);
		}
	}
	const sorted = Array.from(net.entries()).sort((a, b) => b[1] - a[1]);
	return {
		winners: sorted.filter(([, v]) => v > 0).slice(0, 3),
		losers: sorted
			.filter(([, v]) => v < 0)
			.slice(-3)
			.reverse(),
	};
};

// When the deadline passes: a news item recapping deadline week's trades (Trade Deadline Day setting). Trades made in deadline
// week are marked by processTrade
export const deadlineRecap = async () => {
	if (!featureOn("tradeDeadlineDay")) {
		return;
	}
	const season = g.get("season");
	const events = (await idb.cache.events.getAll()).filter(
		(e) => e.type === "trade" && e.season === season && e.deadlineWeek,
	);
	const trades: { tid: number; valuesIn: number[]; valuesOut: number[] }[][] =
		[];
	let numPlayers = 0;
	let numPicks = 0;
	let biggest: { name: string; value: number; pid: number } | undefined;
	for (const e of events) {
		if (e.type !== "trade" || !e.teams) {
			continue;
		}
		const sides: { tid: number; valuesIn: number[]; valuesOut: number[] }[] =
			e.tids.map((tid) => ({ tid, valuesIn: [], valuesOut: [] }));
		for (const [i, side] of e.teams.entries()) {
			for (const asset of side.assets) {
				if ("pid" in asset) {
					numPlayers += 1;
					const p = await idb.cache.players.get(asset.pid);
					const value = p?.value ?? 40;
					sides[i]?.valuesIn.push(value);
					sides[1 - i]?.valuesOut.push(value);
					if (p && (!biggest || value > biggest.value)) {
						biggest = { name: asset.name, value, pid: p.pid };
					}
				} else {
					numPicks += 1;
				}
			}
		}
		trades.push(sides);
	}

	let text;
	if (events.length === 0) {
		text =
			"The trade deadline passed quietly: no trades were made in deadline week.";
	} else {
		const { winners, losers } = getDeadlineWinners(trades, playerTradeValue);
		text = `Trade deadline: ${events.length} ${helpers.plural("trade", events.length)} in deadline week moved ${numPlayers} ${helpers.plural("player", numPlayers)} and ${numPicks} ${helpers.plural("draft pick", numPicks)}.`;
		if (biggest) {
			text += ` The biggest name moved: <a href="/l/${g.get("lid")}/player/${biggest.pid}">${biggest.name}</a>.`;
		}
		if (winners.length > 0) {
			text += ` Winners, by the AI's own trade values: ${winners.map(([tid]) => teamLink(tid)).join(", ")}.`;
		}
		if (losers.length > 0) {
			text += ` Sellers: ${losers.map(([tid]) => teamLink(tid)).join(", ")}.`;
		}
	}

	await logEvent({
		type: "info",
		category: "trades",
		text,
		showNotification: true,
		tids: Array.from(
			new Set(events.flatMap((e) => (e.type === "trade" ? e.tids : []))),
		),
		pids: biggest ? [biggest.pid] : [],
		score: 20,
	});
};
