import { PHASE, PLAYER } from "../../../common/constants.ts";
import { g, helpers } from "../../util/index.ts";
import { idb } from "../../db/index.ts";
import moodComponents from "./moodComponents.ts";
import { lastDanceContract } from "./careerEndings.ts";
import { getContractSummaryOrThrow } from "../contract/index.ts";
import type { MoodComponents, Player } from "../../../common/types.ts";
import { bySport } from "../../../common/sportFunctions.ts";
import { last } from "../../../common/utils.ts";
import { uniformSeed } from "../../../common/random.ts";
import { getProStats } from "../../../common/preDraft.ts";
import {
	getMoodTraits,
	getPersonalityScores,
	traitsEnabled,
} from "./traits.ts";
import {
	loyaltyContractMult,
	loyaltyMoodMult,
	ringChaserContractMult,
	roleAcceptancePlayingTime,
	winningTeamPerformance,
} from "../../../common/playerTraits/personality.ts";
import {
	faRealismOn,
	getPlayerMaxContract,
	offersOn,
	tieredMaxOn,
} from "../freeAgents/faRealism.ts";

// Realistic Free Agency: how much an AI team's offer is worse than the player's ask, from his mood (the same factor the user pays).
// Exported for the offers in free agency
export const moodPriceMult = (sumComponents: number) =>
	helpers.bound(1 + (0.5 * -sumComponents) / 10, 1, 1.5);

// Realistic Free Agency: is he one of the team's 3 best players (by value)? Then an AI team is about as keen to keep him as the user
const isTopPlayerOnTeam = async (p: Player, tid: number) => {
	const roster = await idb.cache.players.indexGetAll("playersByTid", tid);
	let better = 0;
	for (const p2 of roster) {
		if (p2.pid !== p.pid && p2.value > p.value) {
			better += 1;
		}
	}
	return better < 3;
};

const hasActiveNegotiation = async (tid: number, pid: number) => {
	return (await idb.cache.negotiations.getAll()).some(
		(negotiation) => negotiation.tid === tid && negotiation.pid === pid,
	);
};

// A free agent asking for the minimum signs with anyone, unless he really hates the team (sum of mood components below this). Then it's the normal willingness check, which still gets easier the longer he's unsigned.
export const MIN_CONTRACT_REFUSE_MOOD = -8;

// How much he hates the team, for MIN_CONTRACT_REFUSE_MOOD. Trades and playing time count no more than any other single component (-2), since they're unbounded below, and otherwise a team that made a lot of trades (often a team over the cap, which can only sign minimum contracts) would see every minimum free agent refuse it just for that. Stock BBGM never lets a minimum free agent refuse, so this should only happen when nearly everything about the team is bad.
export const getMinContractHateMood = (components: MoodComponents) => {
	let sum = 0;
	for (const key of helpers.keys(components)) {
		if (key === "custom") {
			for (const row of components.custom!) {
				sum += row.amount;
			}
		} else if (key === "playingTime" || key === "trades") {
			sum += Math.max(components[key], -2);
		} else {
			sum += components[key];
		}
	}
	return sum;
};

const moodInfo = async (
	p: Player,
	tid: number,
	overrides: {
		contractAmount?: number;

		// For "what if" projections, like the mood panel on the player page. Changes the components before anything else uses them.
		adjustComponents?: (components: MoodComponents) => void;
	} = {},
) => {
	const components = await moodComponents(p, tid);
	overrides.adjustComponents?.(components);

	// Player traits: loyalty, role acceptance and money vs winning. The minimum contract check below uses the components from before these, so
	// a minimum contract free agent signs exactly where he would without them (over-the-cap teams can always fill out a roster)
	const personality = traitsEnabled() ? getPersonalityScores(p) : undefined;
	const baseTeamPerformance = components.teamPerformance;
	let minContractHateMood: number | undefined;
	if (personality) {
		minContractHateMood = getMinContractHateMood(components);
		components.loyalty *= loyaltyMoodMult(personality.loyalty);
		components.playingTime = roleAcceptancePlayingTime(
			components.playingTime,
			personality.roleAcceptance,
		);
		components.teamPerformance = winningTeamPerformance(
			components.teamPerformance,
			personality.moneyVsWinning,
		);
	}
	let probWilling = 0;

	// What he's asking for, or his current contract if he's not asking for anything
	const contract = getContractSummaryOrThrow(p);

	const phase = g.get("phase");
	const season = g.get("season");

	const resigning = phase === PHASE.RESIGN_PLAYERS;
	const rookie =
		phase >= PHASE.DRAFT &&
		phase <= PHASE.RESIGN_PLAYERS &&
		p.draft.year === season;

	let firstSeasonAfterExpansionOverride = false;
	if (
		(contract.exp === season &&
			phase >= PHASE.PLAYOFFS &&
			phase <= PHASE.RESIGN_PLAYERS) ||
		(phase === PHASE.RESIGN_PLAYERS && p.tid === PLAYER.FREE_AGENT)
	) {
		const t = await idb.cache.teams.get(tid);
		if (
			t &&
			t.firstSeasonAfterExpansion !== undefined &&
			t.firstSeasonAfterExpansion - 1 === season
		) {
			firstSeasonAfterExpansionOverride = true;
		}
	}

	let sumComponents = 0;
	for (const key of helpers.keys(components)) {
		if (key === "custom") {
			for (const row of components.custom!) {
				sumComponents += row.amount;
			}
		} else {
			sumComponents += components[key];
		}
	}

	// Add some based on how long free agency has lasted and how good/bad the player is
	let sumAndStuff = sumComponents - 0.5;
	const realism = faRealismOn();
	if (p.tid === PLAYER.FREE_AGENT) {
		// Realistic Free Agency: the bonus stops after 12 days (+4, not +10), so waiting out free agency doesn't make everyone willing
		sumAndStuff += helpers.bound(p.numDaysFreeAgent, 0, realism ? 12 : 30) / 3;
	}

	let valueDiff =
		(p.value -
			bySport({ baseball: 75, basketball: 65, football: 85, hockey: 75 })) /
		2;

	// It's annoying to root against your player improving, but you do that for very good players sometimes. This prevents that from happening by capping valueDiff, but only when you're re-signing your own player
	const MAX_RESIGNING_VALUE_DIFF = 4;
	if (valueDiff > MAX_RESIGNING_VALUE_DIFF) {
		// Is player really re-signing? Otherwise do nothing.
		if (
			p.tid === tid ||
			(resigning &&
				p.tid === PLAYER.FREE_AGENT &&
				(await hasActiveNegotiation(tid, p.pid)))
		) {
			valueDiff = MAX_RESIGNING_VALUE_DIFF;
		}
	}

	sumAndStuff -= valueDiff > 0 ? Math.sqrt(valueDiff) : valueDiff;

	const thisIsAUserTeam = g.get("userTids").includes(tid);

	// More AI players testing free agency
	if (!thisIsAUserTeam) {
		if (realism) {
			// Realistic Free Agency: an AI team's best players are about as willing to stay as the user's are, the rest a bit less.
			// The flat -3 moved a neutral player from ~41% willing to ~8%, so AI teams lost most of their stars
			// (docs/audit-free-agency.md #3)
			sumAndStuff -= (await isTopPlayerOnTeam(p, tid)) ? 0 : 1;
		} else {
			sumAndStuff -= 3;
		}
	}

	let contractAmount = overrides.contractAmount ?? contract.amount;

	// Up to 50% penalty for bad mood, except if this is a rookie contract
	const autoRookieContract =
		components.rookieContract > 0 && g.get("draftPickAutoContract");
	let priceMult = 1;
	if (!autoRookieContract && contractAmount > g.get("minContract")) {
		const before = contractAmount;
		contractAmount *= moodPriceMult(sumComponents);

		if (personality) {
			const reSigning =
				p.tid === tid ||
				(resigning &&
					p.tid === PLAYER.FREE_AGENT &&
					(await hasActiveNegotiation(tid, p.pid)));
			contractAmount *= reSigning
				? loyaltyContractMult(personality.loyalty)
				: ringChaserContractMult(
						personality.moneyVsWinning,
						baseTeamPerformance,
					);
		}

		// Career Endings "last dance": a veteran in his announced final season takes less from a contender
		contractAmount *= lastDanceContract(p, baseTeamPerformance);
		priceMult = contractAmount / before;
	}

	// Realistic Free Agency (Competing Offers): a free agent with a better offer elsewhere (on his own scale, money over mood) wants the
	// user to beat it
	if (
		offersOn() &&
		thisIsAUserTeam &&
		p.tid === PLAYER.FREE_AGENT &&
		p.faOffers &&
		p.faOffers.length > 0 &&
		contractAmount > g.get("minContract")
	) {
		let best = 0;
		for (const offer of p.faOffers) {
			if (offer.tid !== tid) {
				best = Math.max(best, offer.amount / offer.mult);
			}
		}
		contractAmount = Math.max(contractAmount, best * priceMult * 1.01);
	}

	contractAmount = helpers.bound(
		helpers.roundContract(contractAmount),
		g.get("minContract"),
		tieredMaxOn()
			? getPlayerMaxContract(
					p,
					p.tid === tid ||
						(p.tid === PLAYER.FREE_AGENT &&
							(p.capHold?.tid === tid || p.rfa?.tid === tid)),
				)
			: g.get("maxContract"),
	);

	let willing = false;
	if (
		!g.get("playersRefuseToNegotiate") ||
		rookie ||
		firstSeasonAfterExpansionOverride ||
		(contractAmount <= g.get("minContract") &&
			p.tid === PLAYER.FREE_AGENT &&
			(minContractHateMood ?? getMinContractHateMood(components)) >
				MIN_CONTRACT_REFUSE_MOOD)
	) {
		probWilling = 1;
		willing = true;
	} else if (components.rookieContract > 0 && !g.get("rookiesCanRefuse")) {
		probWilling = 1;
		willing = true;
	} else {
		// Decrease that 0.7 to make players less likely to be at extremes (1% or 99%) in mood
		probWilling = 1 / (1 + Math.exp(-0.7 * sumAndStuff));

		// Pre-draft (college) rows are not part of his pro history
		const proStats = getProStats(p);

		let seed =
			tid +
			p.pid +
			proStats.length +
			last(p.ratings).ovr +
			(proStats.at(-1)?.min ?? 0);

		if (__SPORT === "baseball") {
			// Since min is 0 in baseball
			seed += (proStats.at(-1)?.pa ?? 0) + (proStats.at(-1)?.outs ?? 0);
		}

		const rand = uniformSeed(seed);
		willing = rand < probWilling;
	}

	// Outside the above if/else so it plays nice with any branch
	if (
		g.get("challengeNoFreeAgents") &&
		!resigning &&
		contractAmount * 0.99 > g.get("minContract")
	) {
		willing = false;
	}

	return {
		components,
		traits: g.get("playerMoodTraits") ? getMoodTraits(p as any) : [],
		probWilling,
		willing,
		contractAmount,
	};
};

export default moodInfo;
