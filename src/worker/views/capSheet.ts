// Cap Sheet (League Extras: featureCapSheet): five seasons of a team's salary commitments, with options, guarantees, extensions,
// dead money, cap holds, exceptions and the cap/tax/apron lines, plus what each player would cost to release (or stretch) and what
// declining a team option saves, for the what-ifs on the page. All amounts in millions.
import { PHASE, PLAYER } from "../../common/constants.ts";
import {
	getContractAmount,
	getCurrentContract,
} from "../../common/contracts.ts";
import {
	FIRST_APRON_FACTOR,
	SECOND_APRON_FACTOR,
} from "../../common/capExceptions.ts";
import { BIRD_TIERS } from "../../common/faRealism.ts";
import type { Contract } from "../../common/types.ts";
import type { RouteParams } from "../../ui/router/types.ts";
import { player, team } from "../core/index.ts";
import {
	capExceptionsEnabled,
	getCapExceptionsSummary,
	getStretchedAmounts,
	stretchProvisionEnabled,
} from "../core/contract/capExceptions.ts";
import { getOwedContracts } from "../core/contract/index.ts";
import { applyReleaseGuarantees } from "../core/contract/options.ts";
import {
	capHoldsOn,
	faRealismOn,
	getBirdTier,
	getSeasonsWithTeam,
	getTwoWaySlots,
	rfaOn,
	twoWayOn,
} from "../core/freeAgents/faRealism.ts";
import { getCapHolds } from "../core/freeAgents/rfa.ts";
import { getTwoWayGameLimit, twoWayGames } from "../core/freeAgents/twoWay.ts";
import { idb } from "../db/index.ts";
import { defineView } from "../util/defineView.ts";
import { g } from "../util/index.ts";
import { getPayrollSeason } from "../util/getPayrollSeason.ts";
import { validateTeam } from "../util/processInputs.ts";
import { featureOffError } from "../util/nativeFeatures.ts";
import { last } from "../../common/utils.ts";

const NUM_SEASONS = 5;

const processInputs = (params: RouteParams<"capSheet">) => {
	const tid = validateTeam(params.team);
	return { tid };
};

const bySeason = (
	contract: Pick<Contract, "amounts" | "start">,
	seasons: number[],
) =>
	seasons.map((season) => {
		const amount = getContractAmount(contract, season);
		return amount === undefined ? null : amount / 1000;
	});

export default defineView({
	id: "capSheet",
	processInputs,
	load: async ({ inputs, updateEvents, prevInputs }) => {
		const error = featureOffError("capSheet");
		if (error) {
			return error;
		}
		if (
			!updateEvents.has("firstRun") &&
			!updateEvents.has("playerMovement") &&
			!updateEvents.has("gameSim") &&
			!updateEvents.has("teamFinances") &&
			inputs.tid === prevInputs?.tid
		) {
			return;
		}
		const tid = inputs.tid;
		const firstSeason = getPayrollSeason();
		const seasons = Array.from(
			{ length: NUM_SEASONS },
			(_, i) => firstSeason + i,
		);
		const phase = g.get("phase");
		const season = g.get("season");
		const inSeason = phase >= PHASE.REGULAR_SEASON && phase <= PHASE.PLAYOFFS;

		const players = [];
		for (const p of await idb.cache.players.indexGetAll("playersByTid", tid)) {
			const contract = getCurrentContract(p);
			if (!contract) {
				continue;
			}
			// After a release: guarantees and team options applied (what would still be owed), and stretched if allowed
			const released: Contract = {
				...contract,
				amounts: [...contract.amounts],
				guaranteed: contract.guaranteed ? [...contract.guaranteed] : undefined,
				option: contract.option ? { ...contract.option } : undefined,
			};
			applyReleaseGuarantees(released, season);
			const stretched =
				stretchProvisionEnabled() && !contract.twoWay
					? getStretchedAmounts(released)
					: undefined;
			const option = contract.option;
			const optionSeasonAmount =
				option && option.decision === undefined
					? (getContractAmount(contract, option.season) ?? 0) / 1000
					: undefined;
			const ratings = last(p.ratings);
			players.push({
				pid: p.pid,
				name: `${p.firstName} ${p.lastName}`,
				age: season - p.born.year,
				ovr: g.get("challengeNoRatings")
					? undefined
					: player.fuzzRating(ratings.ovr, ratings.fuzz),
				pos: ratings.pos,
				type: contract.type,
				amounts: bySeason(contract, seasons),
				guaranteed: contract.guaranteed
					? seasons.map((s) => {
							const i = s - contract.start;
							const value = contract.guaranteed![i];
							return value === undefined ? null : value / 1000;
						})
					: undefined,
				ifReleased: bySeason(released, seasons),
				ifStretched: stretched
					? bySeason(
							{ amounts: stretched.amounts, start: contract.start },
							seasons,
						)
					: undefined,
				option: option
					? {
							type: option.type,
							season: option.season,
							decision: option.decision,
							amount: optionSeasonAmount,
						}
					: undefined,
				extended: (contract.extensions ?? []).length > 0,
				exception: contract.exception,
				rookie: contract.type === "rookie",
				twoWay: contract.twoWay === true,
				twoWayGames: contract.twoWay ? twoWayGames(p) : undefined,
				qualifyingOffer: contract.qualifyingOffer === true,
				stretched: contract.stretched === true,
				bird:
					faRealismOn() && capHoldsOn()
						? {
								tier: BIRD_TIERS[getBirdTier(p, tid)].name,
								seasons: getSeasonsWithTeam(p, tid),
							}
						: undefined,
			});
		}
		players.sort(
			(a, b) =>
				(b.amounts[0] ?? 0) - (a.amounts[0] ?? 0) ||
				(b.ovr ?? 0) - (a.ovr ?? 0),
		);

		const deadMoney = [];
		for (const { p, contract } of await getOwedContracts(tid)) {
			deadMoney.push({
				pid: p.pid,
				name: `${p.firstName} ${p.lastName}`,
				amounts: bySeason(contract, seasons),
				stretched: contract.stretched === true,
			});
		}

		const capHolds = [];
		for (const { p, amount } of await getCapHolds(tid)) {
			capHolds.push({
				pid: p.pid,
				name: `${p.firstName} ${p.lastName}`,
				amount: amount / 1000,
				bird: p.capHold ? BIRD_TIERS[p.capHold.bird].name : "",
				rfa: p.rfa ? p.rfa.qo / 1000 : undefined,
			});
		}
		// Restricted free agents of this team with no hold (no cap holds setting)
		const rfas = [];
		if (
			rfaOn() &&
			(phase === PHASE.RESIGN_PLAYERS || phase === PHASE.FREE_AGENCY)
		) {
			for (const p of await idb.cache.players.indexGetAll(
				"playersByTid",
				PLAYER.FREE_AGENT,
			)) {
				if (p.rfa?.tid === tid) {
					rfas.push({
						pid: p.pid,
						name: `${p.firstName} ${p.lastName}`,
						qo: p.rfa.qo / 1000,
						offerSheet: p.rfa.offerSheet
							? {
									abbrev:
										g.get("teamInfoCache")[p.rfa.offerSheet.tid]?.abbrev ?? "",
									amount: p.rfa.offerSheet.amount / 1000,
									exp: p.rfa.offerSheet.exp,
								}
							: undefined,
					});
				}
			}
		}

		const payroll = await team.getPayroll(tid);
		const luxuryPayroll = g.get("luxuryPayroll");
		const t = g.get("teamInfoCache")[tid];

		return {
			abbrev: t?.abbrev ?? "",
			region: t?.region ?? "",
			name: t?.name ?? "",
			tid,
			userTid: g.get("userTid"),
			userTeam: g.get("userTids").includes(tid) && !g.get("spectator"),
			seasons,
			inSeason,
			phase,
			players,
			deadMoney,
			capHolds,
			rfas,
			payroll: payroll / 1000,
			salaryCap: g.get("salaryCap") / 1000,
			salaryCapType: g.get("salaryCapType"),
			minPayroll: g.get("minPayroll") / 1000,
			luxuryPayroll: luxuryPayroll / 1000,
			aprons: capExceptionsEnabled()
				? {
						first: (FIRST_APRON_FACTOR * luxuryPayroll) / 1000,
						second: (SECOND_APRON_FACTOR * luxuryPayroll) / 1000,
					}
				: undefined,
			capExceptions: await getCapExceptionsSummary(tid, payroll),
			twoWay: twoWayOn()
				? { slots: getTwoWaySlots(), gameLimit: getTwoWayGameLimit() }
				: undefined,
			stretchProvision: stretchProvisionEnabled(),
		};
	},
});
