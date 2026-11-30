import { idb } from "../../db/index.ts";
import { PLAYER, PHASE } from "../../../common/constants.ts";
import { team, player, draft } from "../index.ts";
import { g, helpers } from "../../util/index.ts";
import { getContractStartSeason } from "../../util/getContractStartSeason.ts";
import type { Player } from "../../../common/types.ts";
import { TOO_MANY_TEAMS_TOO_SLOW } from "../season/getInitialNumGamesConfDivSettings.ts";
import { countBy, last, orderBy } from "../../../common/utils.ts";
import { bySport } from "../../../common/sportFunctions.ts";
import { randInt, shuffle, uniform } from "../../../common/random.ts";
import { fillCumulativeWeights } from "./getCumulativeWeights.ts";
import { getInSeasonContractExp } from "./decreaseDemands.ts";
import { getContractSummaryOrThrow } from "../contract/index.ts";
import { getAiTraitValueFactor, traitsEnabled } from "../player/traits.ts";
import {
	capExceptionsEnabled,
	getAiCapExceptionCapacity,
} from "../contract/capExceptions.ts";
import { SECOND_APRON_FACTOR } from "../../../common/capExceptions.ts";
import { getAllGmWeights } from "../gm/index.ts";
import {
	capYearsForAge,
	faRealismOn,
	getAgentInfo,
	getBirdLimit,
	getBirdTier,
	getPlayerMaxContract,
	getPriorSalary,
	getValueFloorShare,
} from "./faRealism.ts";

const TEMP = 0.35;
const LEARNING_RATE = 0.5;
const DEFAULT_ROUNDS = 60;

const getExpiration = (
	p: Player,
	randomizeExp: boolean,
	contractStartSeason: number,
) => {
	const { ovr, pot } = last(p.ratings);

	// pot is predictable via age+ovr with R^2=0.94, so skip it b/c wasn't in data
	const age = g.get("season") - p.born.year;
	let years =
		1 +
		0.001629 * (age * age) -
		0.003661 * (age * ovr) +
		0.002178 * (ovr * ovr) +
		0 * pot;
	years = Math.round(years);

	// Randomize expiration for contracts generated at beginning of new game
	if (randomizeExp) {
		years = randInt(1, years);
		years = helpers.bound(years, 1, g.get("maxContractLength"));
	} else {
		// Realistic Free Agency: shorter deals for older players (no 5-year deal at 37)
		years = capYearsForAge(p, years);
		years = helpers.bound(
			years,
			g.get("minContractLength"),
			g.get("maxContractLength"),
		);
	}

	return contractStartSeason + years - 1;
};

// "includeExpiringContracts" - use this at the start of re-signing phase
// "freeAgentsOnly" - use this at the start of free agency phase
// "dummyExpiringContracts" - use this at beginning of regular season, or during season (like when releasing a player)
const normalizeContractDemands = async ({
	type,
	pids,
	nextSeason,
}: {
	type:
		| "newLeague"
		| "freeAgentsOnly"
		| "includeExpiringContracts"
		| "dummyExpiringContracts";
	pids?: number[];
	nextSeason?: boolean;
}) => {
	if (pids && pids.length === 0) {
		return;
	}

	const pidsSet = pids ? new Set(pids) : undefined;

	// Higher means more unequal salaries
	const PARAM = bySport({
		baseball: 1,
		basketball: 0.5 * (type === "newLeague" ? 5 : 15),
		football: 1,
		hockey: 2.5,
	});

	const maxContract = g.get("maxContract");
	const minContract = g.get("minContract");
	const salaryCap = g.get("salaryCap");
	const season = g.get("season");

	let numRounds = DEFAULT_ROUNDS;

	// 0 for FBGM because we don't actually do bidding there, it had too much variance. Instead, use the old genContract formula. Same if minContract and maxContract are the same, no point in doing auction.
	if (
		bySport({
			baseball: true,
			basketball: false,
			football: true,

			// For hockey, we want the fast method (numRounds 0) for any in-season free agents created by releasing players. For basketball (due to fewer players) this optimization is not needed.
			hockey: type === "dummyExpiringContracts" && pids !== undefined,
		}) ||
		minContract === maxContract ||
		g.get("numActiveTeams") >= TOO_MANY_TEAMS_TOO_SLOW
	) {
		numRounds = 0;
	}

	// Lower number results in higher bids (more players being selected, and therefore having increases) but seems to be too much in hypothetical FAs (everything except freeAgentsOnly) because we don't know that all these players are actually going to be available
	const NUM_BIDS_BEFORE_REMOVED = 2;

	const playersAll = await idb.cache.players.indexGetAll("playersByTid", [
		PLAYER.FREE_AGENT,
		Infinity,
	]);
	let players;
	if (type === "newLeague") {
		players = playersAll;
	} else if (type === "freeAgentsOnly") {
		players = playersAll.filter((p) => p.tid === PLAYER.FREE_AGENT);
	} else {
		players = playersAll.filter(
			(p) =>
				p.tid === PLAYER.FREE_AGENT ||
				getContractSummaryOrThrow(p).exp === season,
		);
	}

	const traitsOn = traitsEnabled();

	// Store contracts here, so they can be edited without editing player object (for including dummy players in pool)
	const playerInfos = players.map((p) => {
		let dummy = false;
		if (pidsSet) {
			dummy = !pidsSet.has(p.pid);
		} else if (
			type === "dummyExpiringContracts" &&
			p.tid !== PLAYER.FREE_AGENT
		) {
			dummy = true;
		}

		// Player traits (setting): teams bid a little more for durable, savvy players and a little less for injury prone ones. Damped, and centered so the overall pay level doesn't move. 1 with the setting off
		const traitFactor =
			traitsOn && p.value > 0
				? getAiTraitValueFactor(p, { contract: true })
				: 1;
		const value = (p.value < 0 ? -1 : 1) * (p.value * traitFactor) ** 2;

		return {
			pid: p.pid,
			dummy,
			value,
			softmaxValue: value * TEMP,
			numBids: 0,
			contractAmount: helpers.bound(
				getContractSummaryOrThrow(p).amount,
				minContract,
				maxContract,
			),
			p,
		};
	});

	let playerInfosCurrent: typeof playerInfos;
	if (type === "newLeague") {
		// For performance, especially for FBGM, just assume the bottom X% of the league will be min contracts
		const cutoff = Math.round(0.75 * playerInfos.length);
		const ordered = orderBy(playerInfos, "value", "desc");
		playerInfosCurrent = ordered.slice(0, cutoff);
	} else {
		playerInfosCurrent = playerInfos;
	}

	const teams = (await idb.cache.teams.getAll())
		.filter((t) => !t.disabled)
		.map((t) => ({
			...t,
			payroll: 0,
			// Realistic Free Agency: an over the cap team can bid for one player with its biggest salary cap exception
			exceptionCapacity: 0,
		}));

	// Realistic Free Agency (setting): over the cap teams bid too, like in decreaseDemands' market (their biggest exception), and a
	// team re-signing one of its best players bids for him with his Bird rights. Without this half the league bid nothing, and star
	// salaries deflated year after year (docs/audit-free-agency.md #1)
	const realism = faRealismOn() && type !== "newLeague" && numRounds > 0;
	for (const t of teams) {
		const contracts = (await team.getContracts(t.tid)).filter((contract) => {
			if (pidsSet?.has(contract.pid)) {
				return false;
			}

			if (type === "newLeague" || type === "freeAgentsOnly") {
				return true;
			}

			return contract.exp > season;
		});
		t.payroll = await team.getPayroll(contracts);
	}

	// Bird bids: pid -> the incumbent's limit for him
	const birdBids = new Map<number, { tid: number; limit: number }>();
	if (realism) {
		if (capExceptionsEnabled()) {
			const gms = await getAllGmWeights();
			for (const t of teams) {
				t.exceptionCapacity = getAiCapExceptionCapacity(
					t,
					t.payroll,
					gms.get(t.tid),
				);
			}
		}
		if (
			type === "includeExpiringContracts" &&
			g.get("salaryCapType") === "soft"
		) {
			const payrollByTid = new Map(teams.map((t) => [t.tid, t.payroll]));
			const byTid = Map.groupBy(
				playersAll.filter((p) => p.tid >= 0),
				(p) => p.tid,
			);
			for (const [tid, roster] of byTid) {
				const sorted = roster.toSorted((a, b) => b.value - a.value);
				for (const [i, p] of sorted.entries()) {
					// His team keeps bidding for its 5 best players with an expiring contract
					if (i >= 5 || getContractSummaryOrThrow(p).exp !== season) {
						continue;
					}
					const limit = Math.min(
						getBirdLimit(
							getBirdTier(p, tid),
							getPriorSalary(p),
							getPlayerMaxContract(p, true),
						),
						// Not past the second apron
						Math.max(
							0,
							SECOND_APRON_FACTOR * g.get("luxuryPayroll") -
								(payrollByTid.get(tid) ?? 0),
						),
					);
					birdBids.set(p.pid, { tid, limit });
				}
			}
		}
	}

	//console.time("foo");
	const updatedPIDs = new Set<number>();
	const randTeams = [...teams];
	const weightsBuffer = new Float64Array(playerInfosCurrent.length);
	for (let i = 0; i < numRounds; i++) {
		const OFFSET = LEARNING_RATE * (1 / (1 + i / numRounds) ** 4);
		const SCALE_UP = 1.0 + OFFSET;
		const SCALE_DOWN = 1.0 - OFFSET;

		for (const p of playerInfosCurrent) {
			p.numBids = 0;
		}
		shuffle(randTeams);
		for (const t of randTeams) {
			let capSpace = salaryCap - t.payroll;
			if (type === "newLeague") {
				if (g.get("salaryCapType") !== "hard") {
					// Simulating that teams could have gone over the cap to sign players with bird rights
					capSpace += salaryCap;
				} else {
					// Not sure why lol
					capSpace += 0.5 * salaryCap;
				}
			}

			// Realistic Free Agency: one more bid up to the team's biggest exception, if that's more than its cap space
			let exceptionLeft = realism ? t.exceptionCapacity : 0;
			const budget = () => Math.max(capSpace, exceptionLeft);

			const availablePlayers = playerInfosCurrent.filter(
				(p) =>
					p.contractAmount <= budget() && p.numBids < NUM_BIDS_BEFORE_REMOVED,
			);
			while (budget() > minContract && availablePlayers.length > 0) {
				const total = fillCumulativeWeights(
					availablePlayers,
					PARAM,
					weightsBuffer,
				);
				const draw = Math.random() * total;
				let index = 0;
				const lastIndex = availablePlayers.length - 1;
				while (index < lastIndex && !(weightsBuffer[index]! >= draw)) {
					index += 1;
				}
				const p = availablePlayers[index]!;

				p.numBids += 1;
				if (p.contractAmount <= capSpace || exceptionLeft <= 0) {
					capSpace -= p.contractAmount;
				} else {
					// Used the exception: no cap space left either (the team is over the cap)
					exceptionLeft = 0;
					capSpace = Math.min(capSpace, 0);
				}
				if (budget() > minContract) {
					// Preserve the order used by weighted choice while removing unavailable players.
					const left = budget();
					let count = 0;
					for (const candidate of availablePlayers) {
						if (candidate !== p && !(candidate.contractAmount > left)) {
							availablePlayers[count++] = candidate;
						}
					}
					availablePlayers.length = count;
				}
			}
		}

		// Bird rights: his own team bids for him over the cap, up to what his Bird rights allow
		if (birdBids.size > 0) {
			for (const p of playerInfosCurrent) {
				const bird = birdBids.get(p.pid);
				if (bird && p.contractAmount <= bird.limit) {
					p.numBids += 1;
				}
			}
		}

		// Players adjust expectations
		for (const p of playerInfosCurrent) {
			const playerBids = p.numBids;
			if (playerBids === 0) {
				// Got 0 bids - decrease demands
				if (p.contractAmount >= minContract) {
					p.contractAmount = helpers.bound(
						p.contractAmount * SCALE_DOWN,
						minContract,
						maxContract,
					);
					updatedPIDs.add(p.pid);
				}
			} else if (playerBids > 1) {
				// Got multiple bids - increase demands
				if (p.contractAmount <= maxContract) {
					p.contractAmount = helpers.bound(
						p.contractAmount * SCALE_UP,
						minContract,
						maxContract,
					);
					updatedPIDs.add(p.pid);
				}
			}
		}
	}
	//console.timeEnd("foo");

	// See selectPlayer.ts - for hard cap, players are not auto signed, so special logic here
	let rookieSalaries;
	if (g.get("draftPickAutoContract") && g.get("salaryCapType") === "hard") {
		rookieSalaries = draft.getRookieSalaries();
	}

	// For includeExpiringContracts, every player needs a new contract demand, even if his amount didn't change, because his exp is from his expiring contract
	const playerInfosToUpdate = playerInfos.filter((info) => {
		return (
			(type === "freeAgentsOnly" ||
				type === "newLeague" ||
				type === "includeExpiringContracts" ||
				numRounds === 0 ||
				updatedPIDs.has(info.pid)) &&
			!info.dummy
		);
	});

	// Realistic Free Agency: a demand floor by league-wide rank (the best players ask for their max, top 30 close to it), capped
	// at his own max (tiered max), and his agent's style
	const playerMaxByPid = new Map<number, number>();
	if (realism) {
		const rankByPid = new Map(
			playersAll
				.toSorted((a, b) => b.value - a.value)
				.map((p, i) => [p.pid, i]),
		);
		for (const info of playerInfosToUpdate) {
			const p = info.p;
			if (rookieSalaries && p.draft.year === season) {
				continue;
			}
			const ownTeam = type === "includeExpiringContracts" && p.tid >= 0;
			const playerMax = getPlayerMaxContract(p, ownTeam);
			playerMaxByPid.set(p.pid, playerMax);
			const floor =
				getValueFloorShare(rankByPid.get(p.pid) ?? Infinity) * playerMax;
			info.contractAmount = Math.min(
				playerMax,
				Math.max(info.contractAmount, floor) * getAgentInfo(p).askMult,
			);
		}
	}

	// Set contract amounts to final values, especially for numRounds=0
	for (const info of playerInfosToUpdate) {
		const p = info.p;
		if (rookieSalaries && p.draft.year === season) {
			const pickIndex =
				(p.draft.round - 1) * g.get("numActiveTeams") + p.draft.pick - 1;
			info.contractAmount = rookieSalaries[pickIndex] ?? rookieSalaries.at(-1)!;
		} else if (numRounds === 0) {
			info.contractAmount = player.genContract(p, type === "newLeague").amount;
		} else if (type === "newLeague") {
			info.contractAmount *= uniform(0.4, 1.1);
		}
	}
	if (
		__SPORT === "football" &&
		numRounds === 0 &&
		type === "freeAgentsOnly" &&
		maxContract !== minContract
	) {
		let totalCapSpace = 0;
		for (const t of teams) {
			totalCapSpace += helpers.bound(salaryCap - t.payroll, 0, Infinity);
		}

		if (totalCapSpace === 0) {
			// No cap space, min contracts for everyone
			for (const info of playerInfosToUpdate) {
				info.contractAmount = minContract;
			}
		} else {
			const playerInfosToUpdateSorted = orderBy(
				playerInfosToUpdate,
				"value",
				"desc",
			);

			let numOpenRosterSpots = 0;
			const numPlayersByTid = countBy(playersAll, (p) => p.tid);
			for (const t of teams) {
				const numPlayers = numPlayersByTid[t.tid] ?? 0;
				numOpenRosterSpots += Math.max(0, g.get("maxRosterSize") - numPlayers);
			}

			// For the top free agents (up to the available number of roster spots), adjust their contract demands up/down based on available cap space. Anyone beyond the available number of roster spots, set to a min contract
			let topPlayersAmountSum = 0;
			let topPlayersCount = 0; // In case there are fewer than roster spots, somehow
			for (const [i, info] of playerInfosToUpdateSorted.entries()) {
				const playerNum = i + 1;

				if (playerNum < numOpenRosterSpots) {
					topPlayersAmountSum += info.contractAmount;
					topPlayersCount += 1;
				} else {
					info.contractAmount = minContract;
				}
			}

			// Adjust contracts of top players - bound is so it's not too crazy, especially in a new league
			const fraction = helpers.bound(
				totalCapSpace / topPlayersAmountSum,
				0.6,
				1.4,
			);
			for (const info of playerInfosToUpdateSorted.slice(0, topPlayersCount)) {
				info.contractAmount =
					minContract +
					(info.contractAmount - minContract) * fraction * uniform(0.75, 1);
				// console.log(`${info.p.firstName} ${info.p.lastName} ${prev} -> ${info.contractAmount}`)
			}
		}
	}

	// nextSeason is for newPhasePreseason, where season has already been incremented but phase has not been updated yet
	const contractStartSeason = getContractStartSeason(
		nextSeason ? PHASE.PRESEASON : undefined,
	);
	const minNewContractExp =
		contractStartSeason + g.get("minContractLength") - 1;

	for (const info of playerInfosToUpdate) {
		const p = info.p;

		let exp =
			rookieSalaries && p.draft.year === season
				? g.get("season") + draft.getRookieContractLength(p.draft.round)
				: getExpiration(p, type === "newLeague", contractStartSeason);

		// During regular season, should only look for short contracts that teams will actually sign
		const inSeasonShortContract =
			type === "dummyExpiringContracts" &&
			info.contractAmount >= maxContract / 4;
		if (inSeasonShortContract) {
			info.contractAmount = (info.contractAmount + maxContract / 4) / 2;
		}

		let amount = info.contractAmount;

		// HACK - assume within first 3 years it is a rookie contract. Only need to check players with draftPickAutoContract disabled, because otherwise there is other code handling rookie contracts.
		let labelAsRookieContract = rookieSalaries && p.draft.year === season;
		if (
			type === "newLeague" &&
			p.draft.round > 0 &&
			!g.get("draftPickAutoContract")
		) {
			if (g.get("season") <= p.draft.year + 3) {
				labelAsRookieContract = true;

				// Decrease salary by 50%, like in newPhaseResignPlayers
				amount /= 2;
			}
		}

		amount = helpers.bound(
			helpers.roundContract(amount),
			minContract,
			playerMaxByPid.get(p.pid) ?? maxContract,
		);

		if (inSeasonShortContract) {
			exp = getInSeasonContractExp(amount, contractStartSeason);
		}

		// Make sure to remove "temp" flag!
		p.contractDemand = {
			amount,
			exp,
		};
		if (
			p.tid === PLAYER.FREE_AGENT &&
			p.contractDemand.exp < minNewContractExp
		) {
			p.contractDemand.exp = minNewContractExp;
		}

		if (labelAsRookieContract) {
			p.contractDemand.rookie = true;
		}
	}

	await idb.cache.players.putAll(playerInfosToUpdate.map((info) => info.p));
};

export default normalizeContractDemands;
