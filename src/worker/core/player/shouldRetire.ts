import { PHASE, PLAYER, REAL_PLAYERS_INFO } from "../../../common/constants.ts";
import { g } from "../../util/index.ts";
import type { Player } from "../../../common/types.ts"; // Players meeting one of these cutoffs might retire
import { last, range } from "../../../common/utils.ts";
import loadDataBasketball from "../realRosters/loadData.basketball.ts";
import realRosters from "../realRosters/index.ts";
import { idb } from "../../db/index.ts";
import { bySport } from "../../../common/sportFunctions.ts";
import { gauss } from "../../../common/random.ts";
import { getProStats } from "../../../common/preDraft.ts";
import { realisticAgingOn } from "./ratingsModelSwitch.ts";
import {
	careerAgingOn,
	careerRetireFactors,
	freeAgentYearsBeforeRetiring,
} from "./careerAging.ts";
import { getPlayerTraitScores, traitsEnabled } from "./traits.ts";
import type { RetireReason } from "../../../common/careerEndings.ts";
import {
	getContractExp,
	getCurrentContract,
} from "../../../common/contracts.ts";
import { featureOn } from "../../util/nativeFeatures.ts";

// Realistic Aging without Career Aging: the stock rule retires players at 34-39 much faster than the NBA (2000-2025: per season, about
// 8.5/6.2/4.0/2.7 players who played at 36/37/38/39, the stock rule leaves about 3/1.5/1/0.5). Both retirement chances below are
// multiplied by this at these ages. 40+ is unchanged. With Career Aging (a core feature, so every basketball league) its single
// calibrated table (careerAging.ts RETIRE_AGE_SCALE) is used instead of this one, not on top of it.
const OLD_RETIRE_SCALE: Record<number, number> = {
	34: 0.4,
	35: 0.35,
	36: 0.35,
	37: 0.4,
	38: 0.45,
	39: 0.6,
};
const oldRetireScale = (age: number) => {
	if (!realisticAgingOn()) {
		return 1;
	}
	return OLD_RETIRE_SCALE[age] ?? 1;
};

const checkForceRetireSeasons = (p: Player) => {
	// No redshirt seasons before league was created, since we have no stats then
	const firstPossibleRedshirtSeason = Math.max(
		g.get("startingSeason"),
		p.draft.year + 1,
	);

	// Initialize with all possible seasons played, in case a player was unsigned an entire year so there is no entry in p.stats
	const redshirtSeasons = new Set(
		range(firstPossibleRedshirtSeason, g.get("season") + 1),
	);

	// If a season has games played, it can't be a redshirt season
	for (const row of getProStats(p)) {
		if ((row.gp ?? 0) > 0) {
			redshirtSeasons.delete(row.season);
		}
	}

	const NUM_REDSHIRT_YEARS_ALLOWED = 1;
	const numRedshirtSeasons = Math.min(
		NUM_REDSHIRT_YEARS_ALLOWED,
		redshirtSeasons.size,
	);
	const numSeasonsInLeague = g.get("season") - p.draft.year;

	return numSeasonsInLeague - numRedshirtSeasons >= g.get("forceRetireSeasons");
};

// retire -> Real player has no ratings for the season where he is one year older than he is now, so retire him
// noRetire -> Real player does have ratings, so don't retire him
// passThrough -> This age would put the player past the latest season we have real player data for, so don't decide anything here, let the normal retirement algorithm apply
const checkForceRetireRealPlayers = async (
	p: Player,
): Promise<"retire" | "noRetire" | "passThrough"> => {
	const srID = p.srID;
	if (srID === undefined) {
		return "passThrough";
	}

	const basketball = await loadDataBasketball();
	const bio = basketball.bios[srID];
	if (!bio) {
		return "passThrough";
	}

	const age = g.get("season") - p.born.year;

	const targetSeason = bio.bornYear + age + 1;

	if (REAL_PLAYERS_INFO && targetSeason > REAL_PLAYERS_INFO.MAX_SEASON) {
		// We are beyond the latest season of real players data, so just keep him active
		return "passThrough";
	}

	const playerActiveSeasons = await realRosters.getPlayerActiveSeasons();

	// Object.hasOwn check is because the value could be undefined if the team doesn't exist in this league (imported player or deleted team or whatever) but we still want to recognize the player as being active that season
	const active = playerActiveSeasons[srID]
		? Object.hasOwn(playerActiveSeasons[srID], targetSeason)
		: false;

	// Do we need to schedule unretirement?
	if (!active) {
		const retiredUntil = playerActiveSeasons[srID]?.retiredUntil;
		if (retiredUntil) {
			const unretireYear = retiredUntil[targetSeason];
			// Only once: God Mode retire/unretire loops and repeated seasons can get here again for the same comeback
			const already =
				unretireYear !== undefined &&
				(await idb.cache.scheduledEvents.getAll()).some(
					(event) =>
						event.type === "unretirePlayer" &&
						event.info.pid === p.pid &&
						event.season === unretireYear - 1,
				);
			if (unretireYear !== undefined && !already) {
				await idb.cache.scheduledEvents.add({
					type: "unretirePlayer",
					season: unretireYear - 1,
					phase: PHASE.DRAFT_LOTTERY,
					info: {
						pid: p.pid,
					},
				});
			}
		}
	}

	return active ? "noRetire" : "retire";
};

export type RetireDecision = {
	retire: boolean;
	reason?: RetireReason;
};

const yes = (reason: RetireReason): RetireDecision => ({
	retire: true,
	reason,
});
const NO: RetireDecision = { retire: false };

// Young free agents nobody signs leave the league (overseas, the G League, a job) instead of waiting for minRetireAge: after two seasons
// unsigned for a player with no real future (pot under 40), three for one who might still turn into a rotation player (pot under 48).
// yearsFreeAgent counts the checks he was already unsigned at, so 1 here means this is his second.
export const YOUNG_FA_EXIT = {
	junkPot: 40,
	junkYears: 1,
	pot: 48,
	years: 2,
};

// A player under contract next season with real money left (more than twice the minimum) rarely walks away from it: at most this chance
// in total, unless he's hurt or 38+ (a reason other than money)
export const MONEY_LEFT_MAX_PROB = 0.04;

// Medical retirement: 30+, still out at the start of next season, and well below his peak
export const medicalRetireProb = (
	p: Pick<Player, "injury" | "ratings">,
	age: number,
	ovr: number,
	numGames: number,
) => {
	if (age < 30 || p.injury.gamesRemaining < numGames) {
		return 0;
	}
	const maxOvr = Math.max(...p.ratings.map((row) => row.ovr));
	if (maxOvr - ovr < 8) {
		return 0;
	}
	let prob = 0.15 + 0.03 * (age - 30);
	if (p.injury.gamesRemaining > 1.5 * numGames) {
		prob *= 1.5;
	}
	return Math.min(prob, 0.45);
};

/**
 * Whether a player retires at the end of the season (newPhaseBeforeDraft), and why.
 */
export const retireDecision = async (p: Player): Promise<RetireDecision> => {
	const season = g.get("season");
	const forceRetireAge = g.get("forceRetireAge");

	const age = season - p.born.year;

	if (forceRetireAge >= g.get("draftAges")[1] && age >= forceRetireAge) {
		return yes("forced");
	}

	if (g.get("forceRetireSeasons") > 0 && checkForceRetireSeasons(p)) {
		return yes("forced");
	}

	if (
		(g.get("forceRetireRealPlayers") || g.get("forceHistoricalRosters")) &&
		p.srID !== undefined
	) {
		const response = await checkForceRetireRealPlayers(p);
		if (response === "noRetire") {
			return NO;
		} else if (response === "retire") {
			return yes("forced");
		}
	}

	// Career Endings: he announced this would be his last season (unless he has since signed on for more, like an extension)
	if (
		__SPORT === "basketball" &&
		p.lastSeason?.season === season &&
		featureOn("careerEndings")
	) {
		const contract = getCurrentContract(p);
		if (!contract || p.tid < 0 || getContractExp(contract) <= season) {
			return yes("farewell");
		}
		delete p.lastSeason;
	}

	const { ovr, pos } = last(p.ratings);

	// Originally this used pot, but pot is about 1.1*value, and value is consistent in leagues with different ratings distributions
	const pot = 1.1 * p.value;

	if (age < g.get("minRetireAge")) {
		if (
			careerAgingOn() &&
			p.tid === PLAYER.FREE_AGENT &&
			((p.yearsFreeAgent >= YOUNG_FA_EXIT.junkYears &&
				pot < YOUNG_FA_EXIT.junkPot) ||
				(p.yearsFreeAgent >= YOUNG_FA_EXIT.years && pot < YOUNG_FA_EXIT.pot))
		) {
			return yes("overseas");
		}
		return NO;
	}

	if (__SPORT === "basketball") {
		const maxAge = 33;
		let scale = careerAgingOn() ? 1 : oldRetireScale(age);
		// Career Aging: one age table, role, contract, title, injuries, milestones and mentor value
		let add = 0;
		let titleAdd = 0;
		let maxProb = Infinity;
		if (careerAgingOn()) {
			const factors = careerRetireFactors({
				p,
				age,
				season,
				ovr,
				veteranSavvy: traitsEnabled()
					? getPlayerTraitScores(p as any, season).veteranSavvy
					: undefined,
			});
			scale *= factors.mult;
			add = factors.add;
			titleAdd = factors.titleAdd;

			const medical = medicalRetireProb(p, age, ovr, g.get("numGames"));
			if (medical > 0 && medical > Math.random()) {
				return yes("medical");
			}

			// Money left: under contract next season for more than twice the minimum, healthy and under 38
			const contract = getCurrentContract(p);
			if (
				p.tid >= 0 &&
				age < 38 &&
				contract &&
				getContractExp(contract) > season &&
				p.injury.gamesRemaining <= 60
			) {
				const next =
					contract.amounts[season + 1 - contract.start] ??
					contract.amounts.at(-1) ??
					0;
				if (next > 2 * g.get("minContract")) {
					maxProb = MONEY_LEFT_MAX_PROB;
				}
			}
		}
		const minPot = 40;

		// Only players older than maxAge or without a contract will retire
		if (age > maxAge || (pot < minPot && p.tid === PLAYER.FREE_AGENT)) {
			let ws = 0;
			for (const stats of getProStats(p)) {
				if (stats.season === g.get("season") && !stats.playoffs) {
					ws += (stats.dws ?? 0) + (stats.ows ?? 0);
				}
			}

			// Formulas from @nicidob
			const estWS = (1 / 85.017) * (Math.max(pot, 37) - 37) ** 2;
			const logit =
				-1.4134 +
				(1 / 175.19) * (Math.max(age, 18) - 18) ** 2 -
				0.971 * Math.max(ws, estWS);

			const odds = Math.exp(logit);
			const base = (scale * odds) / (1 + odds);
			const prob = Math.min(base + add, maxProb);

			const r = Math.random();
			if (prob > r) {
				const injured =
					p.injury.gamesRemaining > 60 ||
					(p.injuries ?? []).some((x) => x.season === season && x.games > 25);
				// The part of the chance that came from the title bonus decides whether it was the title
				return yes(
					titleAdd > 0 && r < (titleAdd / (base + add)) * prob
						? "title"
						: injured
							? "injury"
							: p.tid === PLAYER.FREE_AGENT && age <= maxAge
								? "unsigned"
								: "age",
				);
			}

			// Second condition, for aging stars who are still pretty good, but clearly past their prime
			if (age > maxAge) {
				const maxOvr = Math.max(...p.ratings.map((row) => row.ovr));
				const ovrFraction = ovr / maxOvr;
				if (ovrFraction < 0.7) {
					const prob2 = Math.min(
						scale * (0.2 + (0.7 - ovrFraction)),
						maxProb / 2,
					);
					if (prob2 > Math.random()) {
						return yes("decline");
					}
				}
			}
		}
	} else {
		const maxAge = bySport({
			baseball: 36,
			basketball: 0,
			football: pos === "QB" || pos === "P" || pos === "K" ? 35 : 32,
			hockey: 36,
		});
		const minPot = 50;

		// Only players older than maxAge or without a contract will retire
		if (age > maxAge || (pot < minPot && p.tid === PLAYER.FREE_AGENT)) {
			let excessAge = 0;

			if (age > maxAge) {
				excessAge = (age - maxAge) / 40; // 0.025 for each year beyond maxAge
			}

			const excessPot = (minPot - pot) / 50; // 0.02 for each potential rating below minPot (this can be negative)

			if (excessAge + excessPot + gauss(0, 1) > 0) {
				return yes("age");
			}
		}
	}

	// Retire players who have been free agents for more than one years
	if (
		p.tid === PLAYER.FREE_AGENT &&
		p.yearsFreeAgent >=
			(careerAgingOn()
				? freeAgentYearsBeforeRetiring(age, last(p.ratings).ovr)
				: 1)
	) {
		return yes("unsigned");
	}

	return NO;
};

const shouldRetire = async (p: Player): Promise<boolean> =>
	(await retireDecision(p)).retire;

export default shouldRetire;
