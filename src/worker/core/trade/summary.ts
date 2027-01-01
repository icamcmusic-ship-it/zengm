import { player, team } from "../index.ts";
import { conditionSpecText } from "../../../common/draftPickConditions.ts";
import { featureOn } from "../../util/nativeFeatures.ts";
import { idb } from "../../db/index.ts";
import { g, helpers } from "../../util/index.ts";
import type {
	Player,
	TradeSummary,
	PickConditionSpec,
	TradeTeams,
} from "../../../common/types.ts";
import { orderBy } from "../../../common/utils.ts";
import isUntradable from "./isUntradable.ts";
import { analyticsProjection } from "../../../common/frontOffice.ts";
import {
	frontOfficeEnabled,
	getNewDeptLevelLastThree,
} from "../frontOffice/index.ts";
import { getStashedPlayers } from "../draftStash/index.ts";
import { getGmWeights } from "../gm/index.ts";
import { pickTradeDisabledPlayerException } from "../contract/capExceptions.ts";
import { PHASE_TEXT } from "../../../common/constants.ts";
import { reacquireBanUntil } from "./isUntradable.ts";
import { pickTradeException } from "./tradeExceptions.ts";
import { getRosterCount, rosterLimitsInSeason } from "./rosterLimits.ts";
import { countsTowardRoster } from "../team/rosterCount.ts";

// Sign-and-Trade (League Extras): base year compensation. A player re-signed to be traded counts, in the trade's salary matching
// for the team sending him, as the larger of his previous salary and half his new one. Thousands
export const getMatchingSalaryOut = (
	p: Pick<Player, "signAndTrade">,
	amount: number,
) => {
	const st = p.signAndTrade;
	if (
		!st ||
		st.season !== g.get("season") ||
		st.phase !== g.get("phase") ||
		!featureOn("signAndTrade")
	) {
		return amount;
	}
	return Math.max(st.prevAmount, amount / 2);
};

const getTeamOvr = async (playersRaw: Player[]) => {
	const players = await player.formatAll(playersRaw, {
		attrs: ["injury", "pid", "value"],
		fuzz: true,
		ratings: ["ovr", "pos", "ovrs"],
		season: g.get("season"),
	});

	return team.ovr(players);
};

/**
 * Create a summary of the trade, for eventual display to the user.
 *
 * @memberOf core.trade
 * @param {Array.<Object>} teams Array of objects containing the assets for the two teams in the trade. The first object is for the user's team and the second is for the other team. Values in the objects are tid (team ID), pids (player IDs) and dpids (draft pick IDs).
 * @return {Promise.Object} Resolves to an object contianing the trade summary.
 */
const summary = async (teams: TradeTeams): Promise<TradeSummary> => {
	const tids = [teams[0].tid, teams[1].tid] as const;
	const pids = [teams[0].pids, teams[1].pids] as const;
	const dpids = [teams[0].dpids, teams[1].dpids] as const;
	const s: TradeSummary = {
		teams: [
			{
				name: "",
				ovrAfter: 0,
				ovrBefore: 0,
				payrollAfterTrade: 0,
				payrollBeforeTrade: 0,
				picks: [],
				total: 0,
				trade: [],
			},
			{
				name: "",
				ovrAfter: 0,
				ovrBefore: 0,
				payrollAfterTrade: 0,
				payrollBeforeTrade: 0,
				picks: [],
				total: 0,
				trade: [],
			},
		],
		warning: null,
	};

	// Calculate properties of the trade
	// Crosswise, like ovrBefore/ovrAfter (the UI reads them from the other side's summary): playersAfter[0] is teams[1]'s roster after
	// the trade, playersAfter[1] is teams[0]'s
	const playersAfter: [Player[], Player[]] = [[], []];
	// Outgoing salary as it counts for salary matching (sign-and-trade), and notes per team
	const matchingOut: [number, number] = [0, 0];
	const notes: [string[], string[]] = [[], []];
	for (const i of [0, 1] as const) {
		const playersBefore = await idb.cache.players.indexGetAll(
			"playersByTid",
			tids[i],
		);
		// Draft-and-stash: rights to players abroad can be in the trade, but they are not on the roster (no ovr, no salary)
		const rights = await getStashedPlayers(tids[i]);
		const playersOrdered = orderBy(
			[...playersBefore, ...rights].filter(
				(p) => pids[i].includes(p.pid) && !isUntradable(p).untradable,
			),
			"valueFuzz",
			"desc",
		);
		const players = await player.formatAll(playersOrdered, {
			attrs: ["pid", "name", "contract", "draft"],
			season: g.get("season"),
			tid: tids[i],
			showRookies: true,
			showNoStats: true,
		});
		s.teams[i].trade = players;

		// Front Office Budget: the user's analytics projection of next season's ovr for the players he'd receive
		if (frontOfficeEnabled() && tids[i] !== g.get("userTid")) {
			const level = await getNewDeptLevelLastThree("analytics", {
				tid: g.get("userTid"),
			});
			for (const p of s.teams[i].trade) {
				const raw = playersOrdered.find((p2) => p2.pid === p.pid);
				const r = raw?.ratings.at(-1);
				if (raw && r && !g.get("challengeNoRatings")) {
					const fuzz = g.get("godMode") ? 0 : (r.fuzz ?? 0);
					const { lo, hi } = analyticsProjection({
						ovr: r.ovr + fuzz,
						fuzz,
						age: g.get("season") - raw.born.year,
						level,
					});
					p.analytics = { lo, hi };
				}
			}
		}
		s.teams[i].total = s.teams[i].trade.reduce(
			(memo, p) => memo + p.contract.amount,
			0,
		);
		matchingOut[i] = playersOrdered.reduce((memo, p) => {
			const amount =
				s.teams[i].trade.find((p2) => p2.pid === p.pid)?.contract.amount ?? 0;
			const matching = getMatchingSalaryOut(p, amount * 1000) / 1000;
			if (matching !== amount) {
				notes[i].push(
					`Sign-and-trade: ${p.firstName} ${p.lastName}'s salary counts as ${helpers.formatCurrency(matching, "M")} for salary matching (base year compensation).`,
				);
			}
			return memo + matching;
		}, 0);

		const picks = await idb.cache.draftPicks.indexGetAll(
			"draftPicksByTid",
			tids[i],
		);
		for (const dp of picks) {
			if (dpids[i].includes(dp.dpid)) {
				const condition = teams[i].pickConditions?.find(
					(c) => c.dpid === dp.dpid,
				);
				let conditionSpec: PickConditionSpec | undefined;
				if (condition) {
					const { dpid, tid, ...spec } = condition;
					conditionSpec = spec;
				}
				s.teams[i].picks.push({
					dpid: dp.dpid,
					desc: await helpers.pickDesc(dp, "short"),
					condition: conditionSpec,
					conditionText: conditionSpec
						? conditionSpecText(
								conditionSpec,
								g.get("teamInfoCache")[tids[i === 0 ? 1 : 0]]?.abbrev,
							)
						: undefined,
					canHaveCondition:
						featureOn("draftPickConditions") &&
						typeof dp.season === "number" &&
						dp.pick === 0 &&
						!dp.protection &&
						!dp.swap,
					pick: dp.pick,
					round: dp.round,
					season: dp.season,
				});
			}
		}

		const j = i === 0 ? 1 : 0;
		s.teams[j].ovrBefore = await getTeamOvr(playersBefore);

		playersAfter[j].push(
			...playersBefore.filter(
				(p) => !(pids[i].includes(p.pid) && !isUntradable(p).untradable),
			),
		);
		playersAfter[i].push(
			...playersBefore.filter(
				(p) => pids[i].includes(p.pid) && !isUntradable(p).untradable,
			),
		);
	}
	for (const i of [0, 1] as const) {
		s.teams[i].ovrAfter = await getTeamOvr(playersAfter[i]);
	}

	const overCap: [boolean, boolean] = [false, false];
	const ratios: [number, number] = [0, 0];
	for (const j of [0, 1] as const) {
		const k = j === 0 ? 1 : 0;
		s.teams[j].name = `${g.get("teamInfoCache")[tids[j]]?.region} ${
			g.get("teamInfoCache")[tids[j]]?.name
		}`;

		if (matchingOut[j] > 0) {
			ratios[j] = Math.floor((100 * s.teams[k].total) / matchingOut[j]);
		} else if (s.teams[k].total > 0) {
			ratios[j] = Infinity;
		} else {
			ratios[j] = 100;
		}

		s.teams[j].payrollBeforeTrade = (await team.getPayroll(tids[j])) / 1000;
		s.teams[j].payrollAfterTrade =
			s.teams[j].payrollBeforeTrade + s.teams[k].total - s.teams[j].total;

		if (s.teams[j].payrollAfterTrade > g.get("salaryCap") / 1000) {
			overCap[j] = true;
		}
	}

	const softCapTradeSalaryMatch = g.get("softCapTradeSalaryMatch");

	// Salary cap exceptions: a disabled player exception lets a team over the cap take in one expiring contract outside salary matching
	const usesDisabledPlayerException = async (j: 0 | 1) => {
		const k = j === 0 ? 1 : 0;
		const t = await idb.cache.teams.get(tids[j]);
		return (
			!!t &&
			pickTradeDisabledPlayerException(
				t,
				Math.round(s.teams[j].payrollBeforeTrade * 1000),
				s.teams[k].trade.map((p) => ({
					pid: p.pid,
					amount: Math.round(p.contract.amount * 1000),
					exp: p.contract.exp,
				})),
				Math.round(matchingOut[j] * 1000),
			) !== undefined
		);
	};
	// Trade Exceptions (League Extras): a team over the cap can take in one player whose salary fits a traded player exception
	const usesTradeException = async (j: 0 | 1) => {
		const k = j === 0 ? 1 : 0;
		const t = await idb.cache.teams.get(tids[j]);
		if (!t) {
			return false;
		}
		const use = pickTradeException(
			t,
			Math.round(s.teams[j].payrollBeforeTrade * 1000),
			s.teams[k].trade.map((p) => ({
				pid: p.pid,
				amount: Math.round(p.contract.amount * 1000),
			})),
			Math.round(matchingOut[j] * 1000),
		);
		if (use) {
			const p = s.teams[k].trade.find((p2) => p2.pid === use.pid);
			notes[j].push(
				`Uses a ${helpers.formatCurrency(use.amount / 1000, "M")} slice of a trade exception to take in ${p?.name ?? "a player"} without matching salary.`,
			);
		}
		return use !== undefined;
	};
	const softCapFails: [boolean, boolean] = [false, false];
	for (const j of [0, 1] as const) {
		softCapFails[j] =
			g.get("salaryCapType") === "soft" &&
			ratios[j] > softCapTradeSalaryMatch &&
			overCap[j] &&
			!(await usesDisabledPlayerException(j)) &&
			!(await usesTradeException(j));
	}
	const softCapCondition = softCapFails[0] || softCapFails[1];

	const overCapAndIncreasing = (i: 0 | 1) =>
		overCap[i] && s.teams[i].payrollAfterTrade > s.teams[i].payrollBeforeTrade;

	const hardCapCondition =
		g.get("salaryCapType") === "hard" &&
		(overCapAndIncreasing(0) || overCapAndIncreasing(1));

	if (softCapCondition) {
		// Which team is at fault?;
		const j = softCapFails[0] ? 0 : 1;
		s.warning = `The ${s.teams[j].name} are over the salary cap, so the players it receives must have a combined salary of less than ${softCapTradeSalaryMatch}% of the salaries of the players it trades away.  Currently, that value is ${ratios[j] === Infinity ? "infinite" : `${ratios[j]}%`}.`;
		s.warningAmount = ratios[j];
	} else if (hardCapCondition) {
		const j = overCapAndIncreasing(0) ? 0 : 1;
		const amountIncrease =
			s.teams[j].payrollAfterTrade - s.teams[j].payrollBeforeTrade;
		const amountOverCap =
			s.teams[j].payrollAfterTrade - g.get("salaryCap") / 1000;
		s.warning = `This trade is not allowed because it increases the payroll of the ${
			s.teams[j].name
		} by ${helpers.formatCurrency(
			amountIncrease,
			"M",
		)} and puts them over the salary cap by ${helpers.formatCurrency(
			amountOverCap,
			"M",
		)}.`;
		s.warningAmount = amountOverCap;
	} else if (g.get("salaryCapType") !== "hard" && g.get("luxuryTax") > 0) {
		// AI GM personalities: a tax-averse GM takes on no salary that leaves his team over the luxury tax line
		const luxuryPayroll = g.get("luxuryPayroll") / 1000;
		for (const j of [0, 1] as const) {
			const { payrollAfterTrade, payrollBeforeTrade } = s.teams[j];
			if (
				payrollAfterTrade > luxuryPayroll &&
				payrollAfterTrade > payrollBeforeTrade &&
				(await getGmWeights(tids[j]))?.refusesTax
			) {
				s.warning = `The ${s.teams[j].name}' general manager won't take on salary that puts them over the luxury tax (${helpers.formatCurrency(luxuryPayroll, "M")}).`;
				s.warningAmount = payrollAfterTrade - luxuryPayroll;
				break;
			}
		}
	}

	// Roster limits and Trade Restrictions, when nothing else is wrong
	if (!s.warning) {
		const inSeason = rosterLimitsInSeason(g.get("phase"));
		const maxRosterSize = g.get("maxRosterSize");
		for (const j of [0, 1] as const) {
			// (rights to stashed players abroad aren't on the roster, before or after)
			// (two-way players and an AI team's hardship signings don't take a roster spot, before or after)
			const rosterBefore = await getRosterCount(tids[j]);
			const rosterAfter = playersAfter[j === 0 ? 1 : 0].filter((p) =>
				countsTowardRoster(p, tids[j]),
			).length;
			if (!inSeason || rosterAfter <= maxRosterSize) {
				continue;
			}
			const userTeam =
				g.get("userTids").includes(tids[j]) && !g.get("spectator");
			if (userTeam) {
				// The user can make it, but has to release someone before the next game
				notes[j].push(
					`You'd have ${rosterAfter} players, more than the maximum of ${maxRosterSize}: you'll have to release ${rosterAfter - maxRosterSize} before the next game (their contracts still count).`,
				);
			} else if (rosterAfter > rosterBefore) {
				// AI teams don't take on players they would have to release (dead money)
				s.warning = `The ${s.teams[j].name} would have ${rosterAfter} players, more than the maximum of ${maxRosterSize}. They won't take on more players than they can keep.`;
				s.warningAmount = rosterAfter - maxRosterSize;
				break;
			}
		}
	}
	if (!s.warning) {
		for (const i of [0, 1] as const) {
			const j = i === 0 ? 1 : 0;
			for (const pid of pids[i]) {
				const p = await idb.cache.players.get(pid);
				const ban = p ? reacquireBanUntil(p, tids[j]) : undefined;
				if (p && ban) {
					s.warning = `The ${s.teams[j].name} traded ${p.firstName} ${p.lastName} away within the past year, so they can't reacquire him until the ${ban.season} ${(PHASE_TEXT as Record<string, string>)[String(ban.phase)] ?? "season"}.`;
					break;
				}
			}
			if (s.warning) {
				break;
			}
		}
	}

	for (const j of [0, 1] as const) {
		if (notes[j].length > 0) {
			s.teams[j].notes = notes[j];
		}
	}

	return s;
};

export default summary;
