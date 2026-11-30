import {
	capExceptionsEnabled,
	getCapExceptionsSummary,
	getSigningAdvice,
	type SigningAdvice,
} from "../core/contract/capExceptions.ts";
import { contractAmountForYears } from "../core/contractNegotiation/contractAmountForYears.ts";
import { getContractStartSeason } from "../util/getContractStartSeason.ts";
import { PHASE, PLAYER } from "../../common/constants.ts";
import type { Phase, Player } from "../../common/types.ts";
import { defineView } from "../util/defineView.ts";
import { groupByUnique, orderBy } from "../../common/utils.ts";
import { player, team } from "../core/index.ts";
import { idb } from "../db/index.ts";
import { g } from "../util/index.ts";
import addFirstNameShort from "../util/addFirstNameShort.ts";
import { loadAbbrevs } from "./gameLog.ts";
import { bySport } from "../../common/sportFunctions.ts";
import type { RouteParams } from "../../ui/router/types.ts";
import { helpers } from "../util/index.ts";
import { validateSeason } from "../util/processInputs.ts";
import { getFreeAgentMarket } from "../core/freeAgents/market.ts";
import { analyticsProjection } from "../../common/frontOffice.ts";
import {
	frontOfficeEnabled,
	getNewDeptLevelLastThree,
} from "../core/frontOffice/index.ts";
import { needsByPid } from "../core/player/archetypeNeeds.ts";
import { getTwoWaySlots, twoWayOn } from "../core/freeAgents/faRealism.ts";
import { twoWayEligible } from "../core/freeAgents/twoWay.ts";

const processInputs = (params: RouteParams<"freeAgents">) => {
	if (g.get("phase") === PHASE.RESIGN_PLAYERS) {
		return {
			redirectUrl: helpers.leagueUrl(["negotiation"]),
		};
	}

	let season: number | "current";
	if (params.season && params.season !== "current") {
		season = validateSeason(params.season);
	} else {
		season = "current";
	}

	let type: "available" | "signed" | "both";
	if (season !== "current") {
		// If this is a previous season, force type to be "both" because "available" will be none and "both" looks better when switching to current season than "signed"
		type = "both";
	} else if (params.type === "signed") {
		type = "signed";
	} else if (params.type === "both") {
		type = "both";
	} else {
		type = "available";
	}

	return {
		season,
		type,
	};
};

// Call this after player.formatAll, with the raw player objects that were passed to player.formatAll. getContractAmount can override the contract amount used for each player's mood
export const addMood = async <T extends { pid: number }>(
	players: T[],
	playersRaw: Player[],
	getContractAmount?: (p: T) => number,
) => {
	const playersRawByPid = groupByUnique(playersRaw, "pid");

	const output: (T & {
		mood: Awaited<ReturnType<(typeof player)["moodInfos"]>>;
	})[] = [];
	for (const p of players) {
		const pRaw = playersRawByPid[p.pid];
		if (!pRaw) {
			throw new Error(`Raw player not found for pid ${p.pid}`);
		}

		output.push({
			...p,
			mood: await player.moodInfos(pRaw, {
				contractAmount: getContractAmount?.(p),
			}),
		});
	}

	return output;
};

export const freeAgentStats = bySport({
	baseball: ["gp", "keyStats", "war"],
	basketball: ["min", "pts", "trb", "ast", "per"],
	football: ["gp", "keyStats", "av"],
	hockey: ["gp", "keyStats", "ops", "dps", "ps"],
} as const);

const isSeason = (
	freeAgencySeason: number,
	toCheck: {
		season: number;
		phase: Phase;
	},
) => {
	return (
		(toCheck.season === freeAgencySeason && toCheck.phase >= PHASE.PLAYOFFS) ||
		(toCheck.season === freeAgencySeason + 1 && toCheck.phase < PHASE.PLAYOFFS)
	);
};

export type FreeAgentTransaction = Extract<
	NonNullable<Player["transactions"]>[number],
	{ type: "freeAgent" }
>;

const getPlayers = async (
	season: number | "current",
	freeAgencySeason: number,
	type: "both" | "available" | "signed",
) => {
	let available: Player[] = [];
	let signed: Player[] = [];
	let user: Player[] = [];

	if (season === "current") {
		user = await idb.cache.players.indexGetAll(
			"playersByTid",
			g.get("userTid"),
		);

		if (type !== "signed") {
			available = await idb.cache.players.indexGetAll(
				"playersByTid",
				PLAYER.FREE_AGENT,
			);
		}

		if (type !== "available") {
			signed = await idb.cache.players.getAll();
		}

		if (type === "both") {
			// Ensure players don't appear both available and signed, like they were signed and then released again
			const availablePids = new Set(available.map((p) => p.pid));
			signed = signed.filter((p) => !availablePids.has(p.pid));
		}
	} else {
		if (type !== "available") {
			signed = await idb.merged.players.getAll({ activeSeason: season });
		}
	}

	const signedWithTransactions: {
		p: Player;
		freeAgentTransaction: FreeAgentTransaction;
	}[] = [];
	for (const p of signed) {
		const freeAgentTransaction = p.transactions?.findLast(
			(row): row is FreeAgentTransaction =>
				row.type === "freeAgent" && isSeason(freeAgencySeason, row),
		);
		if (freeAgentTransaction) {
			signedWithTransactions.push({ p, freeAgentTransaction });
		}
	}

	return {
		available,
		signed: signedWithTransactions,
		user,
	};
};

export default defineView({
	id: "freeAgents",
	processInputs,
	load: async ({ inputs: { season, type }, updateEvents, prevInputs }) => {
		if (
			updateEvents.has("firstRun") ||
			season === "current" ||
			(updateEvents.has("newPhase") && g.get("phase") === PHASE.FREE_AGENCY) ||
			season !== prevInputs?.season ||
			type !== prevInputs?.type
		) {
			const userTid = g.get("userTid");

			let freeAgencySeason;
			if (season === "current") {
				if (g.get("phase") >= PHASE.PLAYOFFS) {
					freeAgencySeason = g.get("season");
				} else {
					freeAgencySeason = g.get("season") - 1;
				}
			} else {
				// Starting free agency in season, up until right before free agency in season + 1
				freeAgencySeason = season;
			}

			const payroll = await team.getPayroll(userTid);
			const playersByType = await getPlayers(season, freeAgencySeason, type);
			const capSpace = (g.get("salaryCap") - payroll) / 1000;

			const getPlayersFiltered = (players: Player[]) =>
				player.formatAll(players, {
					attrs: [
						"pid",
						"name",
						"firstName",
						"lastName",
						"tid",
						"age",
						"contract",
						"injury",
						"watch",
						"jerseyNumber",
						"draft",
					],
					ratings: ["ovr", "pot", "skills", "badges", "pos"],
					stats: freeAgentStats,
					season: season === "current" ? g.get("season") : freeAgencySeason,
					showNoStats: true,
					showRookies: true,
					fuzz: true,
					oldStats: true,
					mergeStats: "totOnly",
				});

			const availablePlayers = (
				await addMood(
					await getPlayersFiltered(playersByType.available),
					playersByType.available,
				)
			).map((p) => ({
				...p,
				freeAgentType: "available" as const,
			}));

			const signedByPid = groupByUnique(
				playersByType.signed,
				(row) => row.p.pid,
			);

			// + 1 because it should consider abbrevs from the next game actually played, which will be the following calendar year after free agency starts
			const abbrevs =
				playersByType.signed.length > 0
					? await loadAbbrevs(freeAgencySeason + 1)
					: {};

			const signedPlayers = (
				await getPlayersFiltered(playersByType.signed.map((row) => row.p))
			).map((p) => {
				const row = signedByPid[p.pid];
				if (!row) {
					throw new Error(`Signed player not found for pid ${p.pid}`);
				}
				const freeAgentTransaction: FreeAgentTransaction & { abbrev: string } =
					{
						...row.freeAgentTransaction,
						abbrev: abbrevs[row.freeAgentTransaction.tid] ?? "???",
					};
				return {
					...p,
					freeAgentType: "signed" as const,
					freeAgentTransaction,
				};
			});

			let players = addFirstNameShort([...availablePlayers, ...signedPlayers]);

			// Apply contract
			for (const p of players) {
				if (p.freeAgentType === "available") {
					p.contract.amount = p.mood.user.contractAmount / 1000;
				} else {
					let event;
					if (p.freeAgentTransaction.eid !== undefined) {
						event = await idb.merged.events.get(p.freeAgentTransaction.eid);
					}
					if (event && event.type === "freeAgent" && event.contract) {
						p.contract = {
							amount: event.contract.amount / 1000,
							exp: event.contract.exp,
						};
					} else {
						p.contract = {
							amount: 0,
							exp: p.freeAgentTransaction.season,
						};
					}
				}
			}

			// Salary cap exceptions (setting): where he asks for more years than the exception that covers him allows, what the Sign
			// button can offer instead
			const userTeam =
				season === "current" && capExceptionsEnabled()
					? await idb.cache.teams.get(userTid)
					: undefined;
			const signingAdvice: Record<number, SigningAdvice> = {};
			if (userTeam) {
				const startSeason = getContractStartSeason();
				for (const p of players) {
					if (p.freeAgentType !== "available") {
						continue;
					}
					const askedYears = p.contract.exp - startSeason + 1;
					const advice = getSigningAdvice(userTeam, payroll, {
						amount: p.mood.user.contractAmount,
						exp: p.contract.exp,
						amountForYears: (years) =>
							Math.round(
								contractAmountForYears({
									amount: p.mood.user.contractAmount / 1000,
									askedYears,
									years,
									ovr: p.ratings.ovr,
								}) * 1000,
							),
					});
					if (advice) {
						signingAdvice[p.pid] = advice;
					}
				}
			}

			// Default sort, used for the compare players link
			players = orderBy(players, (p) => p.contract.amount, "desc");

			const userPlayers = await player.formatAll(playersByType.user, {
				attrs: [],
				ratings: ["pos"],
				stats: [],
				season: g.get("season"),
				showNoStats: true,
				showRookies: true,
			});

			// Which AI teams are interested in each available free agent
			const market =
				season === "current"
					? await getFreeAgentMarket(playersByType.available)
					: {};

			// Front Office Budget: the user's analytics projection of next season's ovr (80% range), undefined when off
			let analytics: Record<number, { lo: number; hi: number }> | undefined;
			if (
				frontOfficeEnabled() &&
				season === "current" &&
				!g.get("challengeNoRatings")
			) {
				analytics = {};
				const level = await getNewDeptLevelLastThree("analytics", {
					tid: userTid,
				});
				for (const p of playersByType.available) {
					const r = p.ratings.at(-1)!;
					const fuzz = g.get("godMode") ? 0 : (r.fuzz ?? 0);
					const { lo, hi } = analyticsProjection({
						ovr: r.ovr + fuzz,
						fuzz,
						age: g.get("season") - p.born.year,
						level,
					});
					analytics[p.pid] = { lo, hi };
				}
			}

			return {
				analytics,
				capSpace,
				// Salary Cap Exceptions (setting), undefined when off
				capExceptions:
					season === "current"
						? await getCapExceptionsSummary(userTid, payroll)
						: undefined,
				market,
				// Archetypes: the user's roster needs each available free agent fills (basketball; empty when off)
				needs:
					season === "current" ? await needsByPid(playersByType.available) : {},
				signingAdvice,
				challengeNoFreeAgents: g.get("challengeNoFreeAgents"),
				freeAgencySeason,
				// (two-way players don't take a roster spot)
				numRosterSpots:
					g.get("maxRosterSize") -
					playersByType.user.filter((p) => !p.twoWay).length,
				// Realistic Free Agency: two-way contracts (who can sign one, spots left), undefined when off
				twoWay:
					season === "current" && twoWayOn()
						? {
								eligible: playersByType.available
									.filter(twoWayEligible)
									.map((p) => p.pid),
								slotsLeft:
									getTwoWaySlots() -
									playersByType.user.filter((p) => p.twoWay).length,
							}
						: undefined,
				payroll: payroll / 1000,
				players,
				season,
				stats: freeAgentStats,
				type,
				userPlayers,
			};
		}
	},
});
