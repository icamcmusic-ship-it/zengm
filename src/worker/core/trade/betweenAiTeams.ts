import { defaultGameAttributes } from "../../../common/defaultGameAttributes.ts";
import { idb } from "../../db/index.ts";
import { g, helpers, local } from "../../util/index.ts";
import { PLAYER } from "../../../common/constants.ts";
import { team } from "../index.ts";
import { getDaysToDeadline } from "./deadline.ts";
import { getDayScale } from "../season/scheduleDayScale.ts";
import { tradedThisSeasonPhase } from "./isUntradable.ts";
import isUntradable from "./isUntradable.ts";
import makeItWork, { withStartingProtections } from "./makeItWork.ts";
import processTrade from "./processTrade.ts";
import summary from "./summary.ts";
import type { Player, TradeTeams } from "../../../common/types.ts";
import { choice } from "../../../common/random.ts";
import { getTradePickConditions } from "../../../common/draftPickConditions.ts";
import { ValueChangeCalculator } from "../team/ValueChangeCalculator.ts";
import {
	getContractSummary,
	getContractSummaryOrThrow,
} from "../contract/index.ts";
import { hasActiveTradeRequest } from "../contract/unrest.ts";
import { featureOn } from "../../util/nativeFeatures.ts";
import {
	getLegs,
	getTeamFlows,
	summaryMulti,
	validateAssets,
	type MultiTeamTrade,
} from "./multiTeam.ts";
import get from "./get.ts";
import {
	countRosterSpots,
	getRosterLimitProblem,
	tradeRosterProblem,
} from "./rosterLimits.ts";
import getPayrolls from "../team/getPayrolls.ts";
import getPayroll from "../team/getPayroll.ts";
import {
	FAIR_TRADE_MIN_DV,
	FAIR_TRADE_RETRIES,
	salaryMatchOk,
} from "./realisticEconomy.ts";
import { getAllGmWeights } from "../gm/index.ts";
import {
	capSpace,
	getBuyerProtected,
	getKindWeights,
	getRationale,
	getSalaryDumpCandidates,
	getSalaryFillerPids,
	getStarCandidates,
	getStarLine,
	getVeteranCandidates,
	DEADLINE_WEEK_DAYS,
	gmTradeWeight,
	isBuyer,
	isSeller,
	pickKind,
	wantsToDumpSalary,
	type CandidatePlayer,
	type NeedContext,
	type NeedTradeKind,
	type TeamNeedInfo,
} from "./aiNeeds.ts";

// Why AI-to-AI trade attempts end, counted for the trade audit script (tradeAudit.script.test.ts) and debugging. Cheap
export const aiTradeStats: Record<string, number> = {};
const stat = (key: string) => {
	aiTradeStats[key] = (aiTradeStats[key] ?? 0) + 1;
};

export const getAITids = async () => {
	const teams = await idb.cache.teams.getAll();
	return teams
		.filter((t) => {
			if (t.disabled) {
				return false;
			}

			if (
				(local.autoPlayUntil || g.get("spectator")) &&
				!g.get("challengeNoTrades")
			) {
				return true;
			}
			return !g.get("userTids").includes(t.tid);
		})
		.map((t) => t.tid);
};

// Realistic AI Economy, no salary cap: soft salary matching for an AI-to-AI trade (true when the extra is off or the
// league has a cap, whose own rules apply)
export const realisticSalaryMatchOk = async (teams: TradeTeams) => {
	if (!featureOn("realisticEconomy") || g.get("salaryCapType") !== "none") {
		return true;
	}
	const salary = async (pids: number[]) => {
		let sum = 0;
		for (const pid of pids) {
			const p = await idb.cache.players.get(pid);
			sum += p ? (getContractSummary(p)?.amount ?? 0) : 0;
		}
		return sum;
	};
	const out0 = await salary(teams[0].pids);
	const out1 = await salary(teams[1].pids);
	return salaryMatchOk(
		[
			{
				payrollBefore: await getPayroll(teams[0].tid),
				salaryOut: out0,
				salaryIn: out1,
			},
			{
				payrollBefore: await getPayroll(teams[1].tid),
				salaryOut: out1,
				salaryIn: out0,
			},
		],
		g.get("luxuryPayroll"),
		g.get("salaryCap") / defaultGameAttributes.salaryCap,
	);
};

// League Parity (setting): an AI-to-AI trade can't add this much team ovr to the team that was already better
export const PARITY_MAX_OVR_GAIN = 2;

const teamOvrAfter = async (
	tid: number,
	pidsAdd: number[],
	pidsRemove: number[],
) => {
	const players = (
		await idb.cache.players.indexGetAll("playersByTid", tid)
	).filter((p) => !pidsRemove.includes(p.pid));
	for (const pid of pidsAdd) {
		const p = await idb.cache.players.get(pid);
		if (p && p.tid !== PLAYER.STASHED) {
			players.push(p);
		}
	}
	return team.ovr(
		players.map((p) => {
			const r = p.ratings.at(-1)!;
			return {
				pid: p.pid,
				value: p.value,
				injury: p.injury,
				ratings: { ovr: r.ovr, ovrs: r.ovrs, pos: r.pos },
			};
		}),
	);
};

// True when the trade is fine for parity (or the setting is off)
export const parityTradeOk = async (teams: TradeTeams) => {
	if (!featureOn("parityBalance")) {
		return true;
	}
	const [a, b] = teams;
	const before = [
		await teamOvrAfter(a.tid, [], []),
		await teamOvrAfter(b.tid, [], []),
	];
	const better = before[0]! >= before[1]! ? 0 : 1;
	const t = teams[better];
	const other = teams[1 - better]!;
	const after = await teamOvrAfter(t.tid, other.pids, t.pids);
	return after - before[better]! < PARITY_MAX_OVR_GAIN;
};

// League Parity for a multi-team trade: no team that was the best in the trade may gain PARITY_MAX_OVR_GAIN or more
export const parityMultiOk = async (trade: MultiTeamTrade) => {
	if (!featureOn("parityBalance")) {
		return true;
	}
	const flows = getTeamFlows(trade);
	const before = new Map<number, number>();
	for (const flow of flows) {
		before.set(flow.tid, await teamOvrAfter(flow.tid, [], []));
	}
	const best = Math.max(...before.values());
	for (const flow of flows) {
		if (before.get(flow.tid)! < best) {
			continue;
		}
		const after = await teamOvrAfter(flow.tid, flow.pidsIn, flow.pidsOut);
		if (after - best >= PARITY_MAX_OVR_GAIN) {
			return false;
		}
	}
	return true;
};

// AI-to-AI trades don't flip a player acquired in a trade earlier in the same phase (7 such re-trades in 5 seasons before)
const aiCanTrade = (p: Player) =>
	!isUntradable(p).untradable && !tradedThisSeasonPhase(p);

// Contenders trade more than they used to (they were only ~1 in 5 trade sides)
const CONTENDER_INITIATE_WEIGHT = 1.5;

// Share of random attempts where the partner has the other strategy (a contender calls a rebuilding team, or the reverse)
const COMPLEMENTARY_PARTNER_PROB = 0.5;

// Random trades: how strongly the player put up for trade is weighted by value (value^this). Linear weighting almost never
// picked a star, since values only range from about 40 to 75
const RANDOM_ASSET_VALUE_POWER = 4;

// Random trades: the initiating team rejects a trade it wins by more than this share of what it gets ("weird" lopsided trades),
// and never less than this absolute amount. A fixed 15 rejected almost every trade with a star in it, as star trade values are big
const WEIRD_TRADE_MIN = 15;
const WEIRD_TRADE_SHARE = 0.5;

// A random trade that broke the salary cap rules, built again without the partner's players whose salary alone is more than the
// initiating team can take back for what it sends (like makeAiOfferWork's second pass)
const repairRandomSalary = async (
	teams0: TradeTeams,
	valueChangeCalculator: ValueChangeCalculator,
	tid: number,
	otherTid: number,
) => {
	const salaryCapType = g.get("salaryCapType");
	if (salaryCapType === "none") {
		return;
	}
	let outgoing = 0;
	for (const pid of teams0[0].pids) {
		const p = await idb.cache.players.get(pid);
		outgoing += p ? (getContractSummary(p)?.amount ?? 0) : 0;
	}
	const limit =
		salaryCapType === "hard"
			? outgoing
			: (outgoing * g.get("softCapTradeSalaryMatch")) / 100 + 100;
	const tooExpensive = (
		await idb.cache.players.indexGetAll("playersByTid", otherTid)
	)
		.filter((p) => (getContractSummary(p)?.amount ?? 0) > limit)
		.map((p) => p.pid);
	if (tooExpensive.length === 0) {
		return;
	}
	const teams = await makeItWork(
		await withStartingProtections([
			teams0[0],
			{
				...teams0[1],
				pidsExcluded: [...teams0[1].pidsExcluded, ...tooExpensive],
			},
		]),
		{
			holdUserConstant: false,
			maxAssetsToAdd: 5,
			valueChangeCalculator,
			aiPickConditions: true,
			rosterLimitTids: [tid, otherTid],
			excludeRecentlyTraded: true,
		},
	);
	if (
		!teams ||
		(teams[0].pids.length === 0 && teams[1].pids.length === 0) ||
		teams[1].pids.length + teams[1].dpids.length === 0
	) {
		return;
	}
	const s = await summary(teams);
	if (s.warning) {
		return;
	}
	return { teams, summary: s };
};

const attempt = async (
	valueChangeCalculator: ValueChangeCalculator,
): Promise<false | [number, number] | "unfair"> => {
	const aiTids = await getAITids();

	if (aiTids.length === 0) {
		return false;
	}

	// AI GM personalities (setting): dealmakers are picked more often, quiet GMs less
	const gms = await getAllGmWeights();
	const weight =
		gms.size > 0
			? (tid2: number) => gms.get(tid2)?.tradeWeight ?? 1
			: undefined;

	const strategies = new Map(
		(await idb.cache.teams.getAll()).map((t) => [t.tid, t.strategy]),
	);
	const tid = choice(
		aiTids,
		(tid2) =>
			(weight ? weight(tid2) : 1) *
			(strategies.get(tid2) === "contending" ? CONTENDER_INITIATE_WEIGHT : 1),
	);
	let otherTids = aiTids.filter((tid2) => tid !== tid2);
	if (Math.random() < COMPLEMENTARY_PARTNER_PROB) {
		const complementary = otherTids.filter(
			(tid2) => strategies.get(tid2) !== strategies.get(tid),
		);
		if (complementary.length > 0) {
			otherTids = complementary;
		}
	}

	if (otherTids.length === 0) {
		stat("random.noPartner");
		return false;
	}

	const otherTid = weight ? choice(otherTids, weight) : choice(otherTids);
	const players = (
		await idb.cache.players.indexGetAll("playersByTid", tid)
	).filter((p) => aiCanTrade(p));
	const assetWeight = (p: Player) =>
		Math.max(0, p.value / 50) ** RANDOM_ASSET_VALUE_POWER;
	const draftPicks = await idb.cache.draftPicks.indexGetAll(
		"draftPicksByTid",
		tid,
	);

	if (players.length === 0 && draftPicks.length === 0) {
		return false;
	}

	const r = Math.random();
	const pids: number[] = [];
	const dpids: number[] = [];

	if ((r < 0.7 || draftPicks.length === 0) && players.length > 0) {
		// Weight by player value - good player more likely to be in trade
		const p = choice(players, assetWeight);
		if (!p) {
			return false;
		}
		pids.push(p.pid);
	} else if ((r < 0.85 || players.length === 0) && draftPicks.length > 0) {
		dpids.push(choice(draftPicks).dpid);
	} else {
		// Weight by player value - good player more likely to be in trade
		const p = choice(players, assetWeight);
		const dp = choice(draftPicks);
		if (!p || !dp) {
			return false;
		}
		pids.push(p.pid);
		dpids.push(dp.dpid);
	}

	const teams0: TradeTeams = [
		{
			dpids,
			dpidsExcluded: [],
			pids,
			pidsExcluded: [],
			tid,
		},
		{
			dpids: [],
			dpidsExcluded: [],
			pids: [],
			pidsExcluded: [],
			tid: otherTid,
		},
	];

	let teams = await makeItWork(await withStartingProtections(teams0), {
		holdUserConstant: false,
		maxAssetsToAdd: 5,
		valueChangeCalculator,
		aiPickConditions: true,
		rosterLimitTids: [tid, otherTid],
		excludeRecentlyTraded: true,
	});

	if (!teams) {
		stat("random.makeItWorkFailed");
		return false;
	}

	// Don't do trades of just picks, it's weird usually
	if (teams[0].pids.length === 0 && teams[1].pids.length === 0) {
		stat("random.onlyPicks");
		return false;
	}

	// Don't do trades for nothing, it's weird usually
	if (teams[1].pids.length === 0 && teams[1].dpids.length === 0) {
		stat("random.nothingBack");
		return false;
	}

	let tradeSummary = await summary(teams);

	// Salary cap: try again without the partner's players whose salary alone breaks the matching rule for what the initiating team
	// sends. Over the seasons more teams are over the cap, and this was most of why random trades faded away
	if (tradeSummary.warning) {
		const repaired = await repairRandomSalary(
			teams0,
			valueChangeCalculator,
			tid,
			otherTid,
		);
		if (!repaired) {
			stat("random.summaryWarning");
			return false;
		}
		stat("random.salaryRepaired");
		teams = repaired.teams;
		tradeSummary = repaired.summary;
	}

	// Roster limits: no auto-release (and dead money) the next day
	if (await tradeRosterProblem(teams)) {
		stat("random.rosterLimit");
		return false;
	}

	// Make sure this isn't a really shitty trade
	const dv2 = await valueChangeCalculator.evaluate({
		tid: teams[0].tid,
		pidsAdd: teams[1].pids,
		pidsRemove: teams[0].pids,
		dpidsAdd: teams[1].dpids,
		dpidsRemove: teams[0].dpids,
		tradingPartnerTid: undefined,
		pickConditions: getTradePickConditions(teams),
	});
	// The initiating team must not lose much (the other team gains, from makeItWork). This used to allow losing up to 15 without
	// Realistic AI Economy, which let AI teams make clearly bad trades
	if (dv2 < FAIR_TRADE_MIN_DV) {
		stat("random.initiatorLoses");
		return "unfair";
	}

	// Nor win by too much, which is usually a weird trade. Relative to the size of the trade, so star trades can happen
	if (dv2 > WEIRD_TRADE_MIN) {
		const incoming = await valueChangeCalculator.evaluate({
			tid: teams[0].tid,
			pidsAdd: teams[1].pids,
			pidsRemove: [],
			dpidsAdd: teams[1].dpids,
			dpidsRemove: [],
			tradingPartnerTid: undefined,
			pickConditions: getTradePickConditions(teams),
		});
		if (dv2 > Math.max(WEIRD_TRADE_MIN, WEIRD_TRADE_SHARE * incoming)) {
			stat("random.lopsided");
			return false;
		}
	}

	// Realistic AI Economy: soft salary matching without a cap
	if (featureOn("realisticEconomy")) {
		if (!(await realisticSalaryMatchOk(teams))) {
			stat("random.salaryMatch");
			return "unfair";
		}
	}

	if (!(await parityTradeOk(teams))) {
		stat("random.parity");
		return "unfair";
	}

	const finalTids: [number, number] = [teams[0].tid, teams[1].tid];
	await processTrade(teams, undefined);
	stat("random.done");

	return finalTids;
};

const getTeamName = (tid: number) => {
	const t = g.get("teamInfoCache")[tid];
	return t ? `${t.region} ${t.name}` : "???";
};

export const getNeedInfo = async (aiTids: number[]) => {
	const teams = (await idb.cache.teams.getAll()).filter((t) =>
		aiTids.includes(t.tid),
	);
	const payrolls = await getPayrolls();
	const teamSeasons = await idb.cache.teamSeasons.indexGetAll(
		"teamSeasonsBySeasonTid",
		[[g.get("season")], [g.get("season"), "Z"]],
	);

	const gms = await getAllGmWeights();

	let gpSum = 0;
	const infos: TeamNeedInfo[] = teams.map((t) => {
		const teamSeason = teamSeasons.find((ts) => ts.tid === t.tid);
		const gp = teamSeason ? helpers.getTeamSeasonGp(teamSeason) : 0;
		gpSum += gp;
		const info: TeamNeedInfo = {
			tid: t.tid,
			strategy: t.strategy,
			payroll: payrolls[t.tid] ?? 0,
			winp: teamSeason && gp > 0 ? helpers.calcWinp(teamSeason) : undefined,
		};
		const gm = gms.get(t.tid);
		if (gm) {
			info.gm = {
				tradeWeight: gm.tradeWeight,
				buyerWinpShift: gm.buyerWinpShift,
				dumpPayrollFactor: gm.dumpPayrollFactor,
			};
		}
		return info;
	});

	const ctx: NeedContext = {
		phase: g.get("phase"),
		seasonProgress:
			infos.length > 0 ? gpSum / infos.length / g.get("numGames") : 0,
		tradeDeadline: g.get("tradeDeadline"),
		salaryCap: g.get("salaryCap"),
		luxuryPayroll: g.get("luxuryPayroll"),
		salaryCapType: g.get("salaryCapType"),
		daysToDeadline: await getDaysToDeadline(),
	};

	// Stars that selling teams would shop (starShop trades)
	const allPlayers = await idb.cache.players.indexGetAll("playersByTid", [
		0,
		Infinity,
	]);
	const starLine = getStarLine(
		allPlayers.map((p) => p.value),
		g.get("numActiveTeams"),
	);
	const starsBySeller = new Map<number, CandidatePlayer[]>();
	for (const t of infos) {
		if (!isSeller(t, ctx)) {
			continue;
		}
		const stars = getStarCandidates(
			toCandidates(
				allPlayers.filter(
					(p) =>
						p.tid === t.tid &&
						p.value >= starLine &&
						!isUntradable(p).untradable,
				),
			),
			starLine,
			t.strategy,
		);
		if (stars.length > 0) {
			starsBySeller.set(t.tid, stars);
		}
	}
	ctx.numStarsAvailable = Array.from(starsBySeller.values()).reduce(
		(sum, stars) => sum + stars.length,
		0,
	);

	// Stars on AI teams who asked to be traded (Trade Requests setting)
	const requesters: Player[] = [];
	if (featureOn("tradeRequests")) {
		for (const p of await idb.cache.players.indexGetAll("playersByTid", [
			0,
			Infinity,
		])) {
			if (
				aiTids.includes(p.tid) &&
				hasActiveTradeRequest(p) &&
				!isUntradable(p).untradable
			) {
				requesters.push(p);
			}
		}
		ctx.numTradeRequests = requesters.length;
	}

	return { infos, ctx, requesters, starsBySeller };
};

export { getDaysToDeadline };

const toCandidates = (players: Player[]): CandidatePlayer[] =>
	players.map((p) => {
		const contract = getContractSummaryOrThrow(p);
		return {
			pid: p.pid,
			age: g.get("season") - p.born.year,
			value: p.value,
			contractAmount: contract.amount,
			contractExp: contract.exp,
		};
	});

const getSalaryFiller = ({
	incoming,
	payroll,
	candidates,
}: {
	incoming: number;
	payroll: number;
	candidates: CandidatePlayer[];
}) =>
	getSalaryFillerPids({
		incoming,
		payroll,
		candidates,
		salaryCap: g.get("salaryCap"),
		salaryCapType: g.get("salaryCapType"),
		softCapTradeSalaryMatch: g.get("softCapTradeSalaryMatch"),
	});

const emptyTeam = (tid: number) => ({
	dpids: [],
	dpidsExcluded: [],
	pids: [],
	pidsExcluded: [],
	tid,
});

// Chance that a buy/sell/trade request deal blocked by the buyer's salary tries a third team with cap space
export const THREE_TEAM_PROB = 0.5;

// Seller A sends player X to buyer B, who pays A in draft picks (only picks, so A's cap is not the problem). B is over the cap, so it sends
// salary filler to team C, which has room for it, and C gets one of B's picks for its trouble if it wants one. Every team has to like its
// part, by the usual AI math, and the salary cap rules hold for each team's total incoming and outgoing salary (summaryMulti).
const threeTeamAttempt = async ({
	kind,
	seller,
	buyer,
	vet,
	buyerPlayers,
	protectedPids,
	infos,
	ctx,
	valueChangeCalculator,
}: {
	kind: NeedTradeKind;
	seller: TeamNeedInfo;
	buyer: TeamNeedInfo;
	vet: CandidatePlayer;
	buyerPlayers: Player[];
	protectedPids: Set<number>;
	infos: TeamNeedInfo[];
	ctx: NeedContext;
	valueChangeCalculator: ValueChangeCalculator;
}) => {
	if (ctx.salaryCapType === "none") {
		return;
	}

	// B pays A in picks
	const teams = await makeItWork(
		[
			{ ...emptyTeam(seller.tid), pids: [vet.pid] },
			{
				...emptyTeam(buyer.tid),
				pidsExcluded: buyerPlayers.map((p) => p.pid),
			},
		],
		{
			holdUserConstant: true,
			maxAssetsToAdd: 3,
			valueChangeCalculator,
		},
	);
	if (!teams || teams[1].dpids.length === 0) {
		return;
	}

	// B's filler, which only needs to fit B's side (incoming vet, outgoing filler)
	const fillerPids = getSalaryFiller({
		incoming: vet.contractAmount,
		payroll: buyer.payroll,
		candidates: toCandidates(buyerPlayers).filter(
			(p) => !protectedPids.has(p.pid),
		),
	});
	if (!fillerPids || fillerPids.length === 0) {
		return;
	}
	const fillerSalary = toCandidates(
		buyerPlayers.filter((p) => fillerPids.includes(p.pid)),
	).reduce((sum, p) => sum + p.contractAmount, 0);

	// C absorbs the filler into its cap space, giving nothing back. Rebuilding teams are likelier to take on salary for a pick
	const third = choice(
		infos.filter(
			(t) =>
				t.tid !== seller.tid &&
				t.tid !== buyer.tid &&
				capSpace(t, ctx) >= fillerSalary,
		),
		(t) => (t.strategy === "rebuilding" ? 2 : 1),
	);
	if (!third) {
		return;
	}

	const evaluateC = (dpids: number[]) =>
		valueChangeCalculator.evaluate({
			tid: third.tid,
			pidsAdd: fillerPids,
			pidsRemove: [],
			dpidsAdd: dpids,
			dpidsRemove: [],
			tradingPartnerTid: buyer.tid,
		});
	let dpidsToC: number[] = [];
	if ((await evaluateC([])) <= 0) {
		// Cheapest of B's other picks that makes it worth it for C (later seasons and 2nd rounders first)
		const picks = (
			await idb.cache.draftPicks.indexGetAll("draftPicksByTid", buyer.tid)
		)
			.filter(
				(dp) => !teams[1].dpids.includes(dp.dpid) && !dp.protection && !dp.swap,
			)
			.sort((a, b) => b.round - a.round || Number(b.season) - Number(a.season));
		for (const dp of picks) {
			if ((await evaluateC([dp.dpid])) > 0) {
				dpidsToC = [dp.dpid];
				break;
			}
		}
		if (dpidsToC.length === 0) {
			return;
		}
	}

	const trade: MultiTeamTrade = {
		tids: [seller.tid, buyer.tid, third.tid],
		assets: [
			{ type: "player", id: vet.pid, fromTid: seller.tid, toTid: buyer.tid },
			...teams[1].dpids.map((dpid) => ({
				type: "pick" as const,
				id: dpid,
				fromTid: buyer.tid,
				toTid: seller.tid,
			})),
			...fillerPids.map((pid) => ({
				type: "player" as const,
				id: pid,
				fromTid: buyer.tid,
				toTid: third.tid,
			})),
			...dpidsToC.map((dpid) => ({
				type: "pick" as const,
				id: dpid,
				fromTid: buyer.tid,
				toTid: third.tid,
			})),
		],
	};

	const multiSummary = await summaryMulti(trade);
	if (multiSummary.warnings.length > 0) {
		return;
	}

	// The same gates as a 2-team AI trade: roster limits (also in the offseason) and League Parity. Salary matching without a cap
	// doesn't apply (no 3-team trades then)
	if (
		(await getRosterLimitProblem(
			await Promise.all(
				getTeamFlows(trade).map(async (flow) => ({
					tid: flow.tid,
					playersIn: await countRosterSpots(flow.pidsIn, flow.tid, "in"),
					playersOut: await countRosterSpots(flow.pidsOut, flow.tid, "out"),
				})),
			),
		)) ||
		!(await parityMultiOk(trade))
	) {
		return;
	}

	// Each team, with what it gets and gives in the whole trade
	for (const flow of getTeamFlows(trade)) {
		const dv = await valueChangeCalculator.evaluate({
			tid: flow.tid,
			pidsAdd: flow.pidsIn,
			pidsRemove: flow.pidsOut,
			dpidsAdd: flow.dpidsIn,
			dpidsRemove: flow.dpidsOut,
			tradingPartnerTid: undefined,
		});
		if (dv < (flow.tid === seller.tid ? -1 : 0)) {
			return;
		}
	}

	const p = await idb.cache.players.get(vet.pid);
	const name = p ? `${p.firstName} ${p.lastName}` : "a player";
	const what =
		kind === "tradeRequest"
			? `move ${name}, who had asked out,`
			: `send ${name}`;
	const note = `Three-team deal: the ${getTeamName(seller.tid)} ${what} to the ${getTeamName(buyer.tid)} for draft picks, and the ${getTeamName(third.tid)} use their cap space to take salary from the ${getTeamName(buyer.tid)}.`;

	return { kind, multi: trade, note };
};

// Build a trade (not yet processed) driven by a team need. Returns undefined if no sensible trade was found
export const needAttempt = async (
	valueChangeCalculator: ValueChangeCalculator = new ValueChangeCalculator({
		quick: true,
	}),
	aiTids: number[],
	forceKind?: NeedTradeKind,
	failures?: string[],
) => {
	// Record why no trade happened, for debugging and tests
	const fail = (reason: string) => {
		failures?.push(reason);
		return undefined;
	};

	const { infos, ctx, requesters, starsBySeller } = await getNeedInfo(aiTids);
	const kind = forceKind ?? pickKind(getKindWeights(infos, ctx), Math.random());
	if (!kind) {
		return fail("noKind");
	}

	let teams0: TradeTeams;
	let mainTid: number;
	let otherTid: number;
	let salary: number | undefined;
	let holdUserConstant: boolean;

	// A buy/sell/trade request deal blocked by the buyer's salary sometimes tries a third team with cap space
	let threeTeamInput: Parameters<typeof threeTeamAttempt>[0] | undefined;
	const tryThreeTeam = () => {
		if (
			threeTeamInput &&
			featureOn("threeTeamTrades") &&
			Math.random() < THREE_TEAM_PROB
		) {
			return threeTeamAttempt(threeTeamInput);
		}
	};

	if (
		kind === "deadlineBuy" ||
		kind === "rebuildSell" ||
		kind === "tradeRequest" ||
		kind === "starShop"
	) {
		let seller: TeamNeedInfo | undefined;
		let buyer: TeamNeedInfo | undefined;
		let vet: CandidatePlayer | undefined;
		if (kind === "starShop") {
			// A selling team shops a star to a contender, which pays with real talent and picks
			seller = choice(
				infos.filter((t) => starsBySeller.has(t.tid)),
				gmTradeWeight,
			);
			buyer = choice(
				infos.filter((t) => t.tid !== seller?.tid && isBuyer(t)),
				(t) => (0.2 + (t.winp ?? 0.5)) ** 2 * gmTradeWeight(t),
			);
			vet = seller
				? choice(starsBySeller.get(seller.tid) ?? [], (p) => p.value)
				: undefined;
			if (!seller || !buyer || !vet) {
				return fail("noStar");
			}
		} else if (kind === "tradeRequest") {
			// Shop a player who asked out to any other AI team. Contenders and winning teams are likelier buyers, but anyone can bid
			const requester = choice(requesters, (p) => p.value);
			seller = infos.find((t) => t.tid === requester?.tid);
			buyer = choice(
				infos.filter((t) => t.tid !== seller?.tid),
				(t) =>
					(t.strategy === "contending" ? 2 : 1) *
					(0.2 + (t.winp ?? 0.5)) *
					gmTradeWeight(t),
			);
			if (requester) {
				vet = toCandidates([requester])[0];
			}
			if (!seller || !buyer || !vet) {
				return fail("noRequester");
			}
		} else {
			const sellers = infos.filter((t) => isSeller(t, ctx));
			// Better teams are more eager to buy
			const buyers = infos.filter((t) => isBuyer(t));
			seller = sellers.some((t) => t.gm)
				? choice(sellers, gmTradeWeight)
				: choice(sellers);
			buyer = choice(
				buyers.filter((t) => t.tid !== seller?.tid),
				(t) => (t.winp ?? 0.5) ** 2 * gmTradeWeight(t),
			);
			if (!seller || !buyer) {
				return fail("noSellerOrBuyer");
			}

			const sellerPlayers = (
				await idb.cache.players.indexGetAll("playersByTid", seller.tid)
			).filter((p) => aiCanTrade(p));
			const vets = getVeteranCandidates(toCandidates(sellerPlayers));
			vet = choice(vets, (p) => p.value);
			if (!vet) {
				return fail("noVeteran");
			}
		}

		const buyerPlayers = (
			await idb.cache.players.indexGetAll("playersByTid", buyer.tid)
		).filter((p) => aiCanTrade(p));
		const protectedPids = getBuyerProtected(
			toCandidates(buyerPlayers),
			kind === "tradeRequest" || kind === "starShop" ? 2 : 5,
		);

		// A buyer over the cap has to send salary back
		const fillerPids = getSalaryFiller({
			incoming: vet.contractAmount,
			payroll: buyer.payroll,
			candidates: toCandidates(buyerPlayers).filter(
				(p) => !protectedPids.has(p.pid),
			),
		});
		threeTeamInput = {
			kind,
			seller,
			buyer,
			vet,
			buyerPlayers,
			protectedPids,
			infos,
			ctx,
			valueChangeCalculator,
		};
		if (!fillerPids) {
			return (await tryThreeTeam()) ?? fail("noSalaryFiller");
		}

		mainTid = seller.tid;
		otherTid = buyer.tid;
		holdUserConstant = true;
		teams0 = [
			{ ...emptyTeam(seller.tid), pids: [vet.pid] },
			{
				...emptyTeam(buyer.tid),
				pids: fillerPids,
				pidsExcluded: Array.from(protectedPids),
			},
		];
	} else {
		const dumpers = infos.filter((t) => wantsToDumpSalary(t, ctx));
		const dumper = dumpers.some((t) => t.gm)
			? choice(dumpers, gmTradeWeight)
			: choice(dumpers);
		if (!dumper) {
			return fail("noDumper");
		}

		const dumperPlayers = (
			await idb.cache.players.indexGetAll("playersByTid", dumper.tid)
		).filter((p) => aiCanTrade(p));
		const candidates = getSalaryDumpCandidates(
			toCandidates(dumperPlayers),
			g.get("season"),
			g.get("minContract"),
			g.get("maxContract"),
		).slice(0, 3);
		const p = choice(candidates);
		if (!p) {
			return fail("noDumpCandidate");
		}

		// Receiving team needs room for the whole contract
		const receivers = infos.filter(
			(t) => t.tid !== dumper.tid && capSpace(t, ctx) >= p.contractAmount,
		);
		const receiver = choice(
			receivers,
			(t) => (t.strategy === "rebuilding" ? 2 : 1) * gmTradeWeight(t),
		);
		if (!receiver) {
			return fail("noReceiver");
		}

		// Receiving team gives nothing back, the dumping team adds sweeteners
		const receiverPlayers = await idb.cache.players.indexGetAll(
			"playersByTid",
			receiver.tid,
		);
		const receiverPicks = await idb.cache.draftPicks.indexGetAll(
			"draftPicksByTid",
			receiver.tid,
		);

		mainTid = dumper.tid;
		otherTid = receiver.tid;
		salary = p.contractAmount;
		holdUserConstant = false;
		// Sweeteners are draft picks, not more players, which would just eat up the receiving team's cap space
		teams0 = [
			{
				...emptyTeam(dumper.tid),
				pids: [p.pid],
				pidsExcluded: dumperPlayers
					.filter((p2) => p2.pid !== p.pid)
					.map((p2) => p2.pid),
			},
			{
				...emptyTeam(receiver.tid),
				pidsExcluded: receiverPlayers.map((p) => p.pid),
				dpidsExcluded: receiverPicks.map((dp) => dp.dpid),
			},
		];
	}

	const teams = await makeItWork(teams0, {
		holdUserConstant,
		// A star costs a bigger package
		maxAssetsToAdd: kind === "starShop" ? 6 : 4,
		valueChangeCalculator,
		aiPickConditions: true,
		rosterLimitTids: [mainTid, otherTid],
		excludeRecentlyTraded: true,
	});
	if (!teams) {
		return fail("makeItWorkFailed");
	}

	if (
		kind !== "salaryDump" &&
		teams[1].pids.length + teams[1].dpids.length === 0
	) {
		return fail("nothingInReturn");
	}

	const tradeSummary = await summary(teams);
	if (tradeSummary.warning) {
		return (await tryThreeTeam()) ?? fail("salaryCapWarning");
	}

	// Roster limits: no auto-release (and dead money) the next day
	if (await tradeRosterProblem(teams)) {
		return (await tryThreeTeam()) ?? fail("rosterLimit");
	}

	// The main team needs to be OK with this too. A salary dump is allowed to cost some value, that's the point of it
	const dvMain = await valueChangeCalculator.evaluate({
		tid: teams[0].tid,
		pidsAdd: teams[1].pids,
		pidsRemove: teams[0].pids,
		dpidsAdd: teams[1].dpids,
		dpidsRemove: teams[0].dpids,
		tradingPartnerTid: undefined,
		pickConditions: getTradePickConditions(teams),
	});
	if (dvMain < (kind === "salaryDump" ? -4 : -1)) {
		return fail("mainTeamRejects");
	}

	const names = [];
	for (const pid of teams[0].pids) {
		const p = await idb.cache.players.get(pid);
		if (p) {
			names.push(`${p.firstName} ${p.lastName}`);
		}
	}
	let numYoungPlayers = 0;
	for (const pid of teams[1].pids.length > 0 ? teams[1].pids : []) {
		const p = await idb.cache.players.get(pid);
		if (p && g.get("season") - p.born.year <= 25) {
			numYoungPlayers += 1;
		}
	}

	// For a salary dump, the "return" is what the dumping team attached
	const returnTo =
		kind === "salaryDump"
			? {
					numPlayers: teams[0].pids.length - 1,
					numYoungPlayers: 0,
					numPicks: teams[0].dpids.length,
				}
			: {
					numPlayers: teams[1].pids.length,
					numYoungPlayers,
					numPicks: teams[1].dpids.length,
				};

	const note = getRationale({
		kind,
		mainTeam: getTeamName(mainTid),
		otherTeam: getTeamName(otherTid),
		playerNames: names.slice(0, kind === "salaryDump" ? 1 : names.length),
		returnTo,
		salary,
	});

	return { kind, teams, note };
};

// An AI-only multi-team trade: one trade event per leg, like processMulti, with the deal's own note. Atomic: every asset is checked
// before anything moves, and if a leg fails the legs already done are undone, so there is never half a trade. Rosters are sorted
// like after any AI-to-AI trade. Returns whether the trade happened
export const processMultiAi = async (trade: MultiTeamTrade, note: string) => {
	const invalid = await validateAssets(trade);
	if (invalid) {
		stat("multi.invalid");
		return false;
	}

	// processTrade's undo resets the user's trade page to the leg, so remember what was there
	const tradeBefore = helpers.deepCopy(await get());
	const undos: Awaited<ReturnType<typeof processTrade>>[] = [];
	const eids: number[] = [];
	try {
		for (const leg of getLegs(trade)) {
			undos.push(
				await processTrade(leg, undefined, {
					note,
					multiId: eids[0],
					onEid: (eid) => eids.push(eid),
				}),
			);
		}
		// The first leg's event id links them all (the first leg was logged before it was known)
		const first =
			eids[0] !== undefined ? await idb.cache.events.get(eids[0]) : undefined;
		if (first && first.type === "trade") {
			first.multiId = eids[0];
			await idb.cache.events.put(first);
		}
	} catch (error) {
		for (const undo of undos.toReversed()) {
			await undo();
		}
		await idb.cache.trade.put(tradeBefore);
		stat("multi.rolledBack");
		console.error("3-team AI trade rolled back", error);
		return false;
	}
	stat("multi.done");
	return true;
};

// Share of AI-to-AI trade attempts that are need-driven, when that setting is enabled. Higher in deadline week, when buyers and
// sellers drive the market
const NEED_ATTEMPT_SHARE = 0.5;
const NEED_ATTEMPT_SHARE_DEADLINE_WEEK = 0.75;

// Trade deadline surge: how many times the usual number of AI-to-AI trade attempts are made, by days with games left before the
// deadline. About half of in-season trades happen in the last week, like the NBA
export const getDeadlineSurge = (daysToDeadline: number | undefined) => {
	if (daysToDeadline === undefined) {
		return 1;
	}
	if (daysToDeadline <= 1) {
		return 20;
	}
	if (daysToDeadline <= 3) {
		return 12;
	}
	if (daysToDeadline <= 7) {
		return 8;
	}
	if (daysToDeadline <= 14) {
		return 1.5;
	}
	return 1;
};

const DEFAULT_NUM_TEAMS = 30;

const betweenAiTeams = async () => {
	if (g.get("forceHistoricalRosters")) {
		return false;
	}

	// If aiTradesFactor is not an integer, use the fractional part as a probability. Like for 3.5, 50% of the times it will be 3, and 50% will be 4.
	// Also scale so there are fewer trade attempts if there are fewer teams.
	let float = g.get("aiTradesFactor");
	if (__SPORT === "baseball") {
		float *= 0.25;
	}
	if (g.get("numActiveTeams") < DEFAULT_NUM_TEAMS) {
		float *= g.get("numActiveTeams") / DEFAULT_NUM_TEAMS;
	}
	const daysToDeadline = await getDaysToDeadline();
	const surge = getDeadlineSurge(daysToDeadline);
	if (surge > 1) {
		// With the realistic schedule length, daily processes only run on some days (getDayScale), so the surge per day that runs is
		// bigger, to make the same number of attempts per calendar day
		float *= surge / getDayScale();
	}
	stat(`days.surge${surge}`);
	const needShare =
		daysToDeadline !== undefined && daysToDeadline <= DEADLINE_WEEK_DAYS
			? NEED_ATTEMPT_SHARE_DEADLINE_WEEK
			: NEED_ATTEMPT_SHARE;
	let numAttempts = Math.floor(float);
	const remainder = float % 1;
	if (remainder > 0 && Math.random() < remainder) {
		numAttempts += 1;
	}

	if (numAttempts > 0) {
		// This runs every day when simulating games, so it needs to be fast
		const valueChangeCalculator = new ValueChangeCalculator({ quick: true });

		for (let i = 0; i < numAttempts; i++) {
			let tradeTids: number[] | false | undefined;
			if (featureOn("aiNeedTrades") && Math.random() < needShare) {
				const aiTids = await getAITids();
				const failures: string[] = [];
				const result = await needAttempt(
					valueChangeCalculator,
					aiTids,
					undefined,
					failures,
				);
				for (const reason of failures) {
					stat(`need.${reason}`);
				}
				if (result && "multi" in result) {
					if (await processMultiAi(result.multi, result.note)) {
						tradeTids = result.multi.tids;
					}
				} else if (
					result &&
					(await realisticSalaryMatchOk(result.teams)) &&
					(await parityTradeOk(result.teams))
				) {
					tradeTids = [result.teams[0].tid, result.teams[1].tid];
					await processTrade(result.teams, undefined, { note: result.note });
					stat(`need.done.${result.kind}`);
				} else if (result) {
					stat("need.parityOrSalary");
				}
			} else {
				const res = await attempt(valueChangeCalculator);
				if (res === "unfair") {
					// Realistic AI Economy: try again with other players, so trade volume stays close to stock
					for (let j = 0; j < FAIR_TRADE_RETRIES; j++) {
						const res2 = await attempt(valueChangeCalculator);
						if (res2 !== "unfair") {
							tradeTids = res2;
							break;
						}
					}
				} else {
					tradeTids = res;
				}
			}
			if (tradeTids) {
				// Don't need to recompute draft pick value
				valueChangeCalculator.invalidateCache({ teams: tradeTids });
			}
		}
	}
};

export default betweenAiTeams;
