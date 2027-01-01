import { leagueLeadStatKnots, leaguePlayStatKnots } from "./playStatKnots.ts";
import {
	NOT_REAL_POSITIONS,
	PLAYER,
	POSITIONS,
	RATINGS,
} from "../../../common/constants.ts";
import { withRandom } from "../../../common/random.ts";
import {
	developSeason,
	developSeasonSync,
	getRealPlayerDeterminismInfo,
} from "./developSeason.ts";
import ovr from "./ovr.ts";
import pos from "./pos.ts";
import { rawHeight } from "./rawHeight.ts";
import { refreshSkills } from "./skills.ts";
import { g, helpers } from "../../util/index.ts";
import type {
	MinimalPlayerRatings,
	NonEmptyArray,
} from "../../../common/types.ts";
import {
	applyMentorBonus,
	MENTOR_RATING_KEYS,
} from "../../../common/playerTraits/veteran.ts";
import { Rng } from "../../../common/ratingsBuilds/rng.ts";
import type { TraitDevelopment } from "../../../common/playerTraits/development.ts";
import genWeight from "./genWeight.ts";
import potEstimator from "./potEstimator.ts";
import { TOO_MANY_TEAMS_TOO_SLOW } from "../season/getInitialNumGamesConfDivSettings.ts";
import { DEFAULT_LEVEL } from "../../../common/budgetLevels.ts";
import { bySport } from "../../../common/sportFunctions.ts";
import { last, assertDefined } from "../../../common/utils.ts";
import {
	ensureExpandedRatings,
	syncExpandedToCompat,
} from "./expandedRatings.ts";
import {
	devRatesOf,
	potRatesOf,
	type DevRates,
	type GenVariety,
} from "../../../common/prospectVariety.ts";
import {
	emptyDevPartsRatings,
	makeDevParts,
	ovrPointsBetween,
} from "./devParts.ts";
import type { DevPartsRatings } from "./developSeason.basketball.ts";
import {
	basesBefore,
	developRowSubs,
	ensureSubs,
	pruneSubHistory,
	subRatingsOn,
	syncLatestSubs,
	tiltRowSubKeys,
	tiltRowSubs,
} from "./subRatings.ts";

// ovrs and pots only exist in sports with position-specific ratings, and there they have a value for every position
const getRatingByPos = (
	ratingsByPos: Record<string, number> | undefined,
	pos: string,
) => ratingsByPos![pos]!;

// Basketball prospect variety: what his potential reads of his development (potRatesOf), for a generated (not real) player
export const potRatesForPlayer = (p: {
	genVar?: GenVariety;
	srID?: string;
}): DevRates | undefined =>
	__SPORT === "basketball" && p.genVar && !p.srID
		? potRatesOf(p.genVar)
		: undefined;

// Pot range (basketball, the 25th-75th percentile of the simulated peaks) is stored and shown up to this age
export const POT_RANGE_MAX_AGE = 22;

let warnedMissingRatings = false;

/**
 * Replace a non-finite or missing base rating with the mean of his other ones (40 if none), in place. Returns the keys it filled. Warns
 * once per session.
 */
export const fillMissingRatings = (ratings: MinimalPlayerRatings): string[] => {
	const r = ratings as unknown as Record<string, unknown>;
	const bad: string[] = [];
	let sum = 0;
	let n = 0;
	for (const key of RATINGS) {
		const x = r[key];
		if (typeof x === "number" && Number.isFinite(x)) {
			sum += x;
			n += 1;
		} else {
			bad.push(key);
		}
	}
	if (bad.length === 0) {
		return bad;
	}
	const fill = n > 0 ? Math.round(sum / n) : 40;
	for (const key of bad) {
		r[key] = helpers.bound(fill, 0, 100);
	}
	if (!warnedMissingRatings) {
		warnedMissingRatings = true;
		console.warn(
			`Missing or invalid ratings (${bad.join(", ")}) filled with ${fill}`,
		);
	}
	return bad;
};

// Higher is more accurate, but slower. 20 gave a noisy percentile (pot moved +-2 between calls for the same ratings); the sims now run
// on their own seeded stream (below), so the same ratings always give the same pot, and 30 keeps the season-to-season jitter small
export const NUM_SIMULATIONS = 30;

// Pot is this percentile of the simulated peak ovrs. Tuned with the progression audit (docs/audit-progression.md item 4) so a young
// player's realized peak is at least his pot about a quarter of the time
export const POT_PERCENTILE = 0.75;

// The seed of a pot estimate: his ratings, age and development rates. The sims never touch the game's random stream (Math.random), so
// asking for pot (more sims, an extra refresh after an edit) can't change anything else in a league, and the same ratings give the same pot
const potSeed = (
	ratings: MinimalPlayerRatings,
	age: number,
	srID: string | undefined,
	pos: string | undefined,
	rates: DevRates | undefined,
) => {
	let key = `pot|${age}|${srID ?? ""}|${pos ?? ""}`;
	for (const rating of RATINGS) {
		key += `|${(ratings as any)[rating]}`;
	}
	if (rates) {
		for (const [k, v] of Object.entries(rates)) {
			key += `|${k}${v}`;
		}
	}
	return key;
};

// Repeatedly simulate aging up to 29, and pick the POT_PERCENTILE max
export const monteCarloPot = async ({
	ratings,
	age,
	srID,
	pos,
	usePotEstimator,
	rates,
	range,
}: {
	ratings: MinimalPlayerRatings;
	age: number;
	srID?: string;
	pos?: string;
	usePotEstimator?: boolean;
	// Basketball prospect variety: what potential reads of his development (potRatesOf)
	rates?: DevRates;
	// Filled with the 25th-75th percentile of the simulated peaks (the pot range shown for young players), when the sims run
	range?: { lo: number; hi: number };
}): Promise<number> => {
	if (age >= 29) {
		return pos ? getRatingByPos(ratings.ovrs, pos) : ratings.ovr;
	}

	if (
		bySport({
			baseball: true,
			basketball:
				usePotEstimator || g.get("numActiveTeams") >= TOO_MANY_TEAMS_TOO_SLOW,
			football: true,
			hockey: true,
		})
	) {
		let ovr;
		let pot;

		if (__SPORT !== "basketball") {
			if (pos === undefined) {
				throw new Error("pos is required for potEstimator");
			}

			ovr = getRatingByPos(ratings.ovrs, pos);
			pot = potEstimator(ovr, age, pos);
		} else {
			ovr = ratings.ovr;
			pot = potEstimator(ovr, age);
			// His growth rate scales his gains (developSeason), so it scales his expected growth too
			if (rates) {
				pot = ovr + (pot - ovr) * rates.ath;
			}
		}

		if (ovr > pot) {
			return ovr;
		}

		return helpers.bound(Math.round(pot), 0, 100);
	}

	// Only do the async part once, rather than in every iteration of the loop
	const realPlayerDeterminismInfo = await getRealPlayerDeterminismInfo(
		srID,
		true,
	);

	const startOvr = pos ? getRatingByPos(ratings.ovrs, pos) : ratings.ovr;
	const rng = new Rng(potSeed(ratings, age, srID, pos, rates));
	const maxOvrs = withRandom(
		() => rng.random(),
		() => {
			const out: number[] = [];
			for (let i = 0; i < NUM_SIMULATIONS; i++) {
				// Shallow copy is sufficient because developSeason (only basketball gets here) only modifies top level numeric ratings
				const copiedRatings = { ...ratings };
				let maxOvr = startOvr;

				for (let ageTemp = age + 1; ageTemp < 30; ageTemp++) {
					developSeasonSync(
						copiedRatings,
						ageTemp,
						DEFAULT_LEVEL,
						realPlayerDeterminismInfo,
						undefined,
						rates,
					);

					const currentOvr = ovr(copiedRatings, pos);

					if (currentOvr > maxOvr) {
						maxOvr = currentOvr;
					}
				}

				out.push(maxOvr);
			}
			return out;
		},
	);

	maxOvrs.sort((a, b) => a - b);
	if (range) {
		range.lo = maxOvrs[Math.floor(0.25 * NUM_SIMULATIONS)]!;
		range.hi = maxOvrs[Math.floor(0.75 * NUM_SIMULATIONS)]!;
	}
	return maxOvrs[Math.floor(POT_PERCENTILE * NUM_SIMULATIONS)]!;
};

/**
 * Develop (increase/decrease) player's ratings. This operates on whatever the last row of p.ratings is.
 *
 * Make sure to call updateValues after this! Otherwise, player values will be out of sync.
 *
 * @memberOf core.player
 * @param {Object} p Player object.
 * @param {number=} years Number of years to develop (default 1).
 * @param {boolean=} newPlayer Generating a new player? (default false). If true, then the player's age is also updated based on years.
 * @param {number=} coachingLevel
 * @return {Object} Updated player object.
 */
const develop = async (
	p: {
		born: {
			loc: string;
			year: number;
		};
		draft: {
			ovr: number;
			pot: number;
			skills: string[];
		};
		pos?: string;
		ratings: NonEmptyArray<MinimalPlayerRatings>;
		tid: number;
		weight: number;
		srID?: string;
		// Box-score stats, when loaded (improved positions read assist and usage rates)
		stats?: unknown;
	},
	years: number = 1,
	newPlayer: boolean = false,
	coachingLevel: number = DEFAULT_LEVEL,
	skipPot: boolean = false, // Only for making testing or core/debug faster
	// Basketball player traits: mentoring by savvy veterans (ovr points in expectation, see getMentorBonuses). 0 = none, nothing drawn
	mentor?: { bonus: number; seed: string },
	// Basketball player traits: work ethic and aging curve (see getTraitDevelopment). Only for one season of development
	traitDev?: TraitDevelopment,
) => {
	// Expanded ratings: a player made without them (real player, imported, custom, ratings builds) gets them derived now. No-op with the
	// setting off.
	if (__SPORT === "basketball") {
		ensureExpandedRatings(p);
	}

	// A missing or broken base rating (an imported or custom player, a hand-edited file) would develop to NaN for good and take ovr with
	// it: filled in first (stored ratings rows are otherwise left alone)
	fillMissingRatings(last(p.ratings));

	// Sub-ratings: filled in if missing (generated players get their shape now), then developed with the bases. Off: nothing.
	const subsOn = __SPORT === "basketball" && subRatingsOn();
	if (subsOn) {
		ensureSubs(p as any);
	}

	const ratings = last(p.ratings);
	let age = ratings.season - p.born.year;

	// Prospect variety: players generated since it exists develop each rating group at their own rate
	const genVar = (p as { genVar?: GenVariety }).genVar;
	const rates =
		__SPORT === "basketball" && genVar && !p.srID
			? devRatesOf(genVar)
			: undefined;

	// Development breakdown (basketball): one season of a player's development (preseason), not new players or debug runs
	const devParts: DevPartsRatings | undefined =
		__SPORT === "basketball" &&
		years === 1 &&
		!newPlayer &&
		!skipPot &&
		!ratings.locked
			? emptyDevPartsRatings()
			: undefined;
	const devBefore = devParts ? { ...ratings } : undefined;
	let mentorOvr = 0;

	for (let i = 0; i < years; i++) {
		// (CONFUSING!) Don't increment age for existing players developing one season (i.e. newPhasePreseason) because the season is already incremented before this function is called. But in other scenarios (new league and draft picks), the season is not changing, so age should be incremented every iteration of this loop.
		if (newPlayer || years > 1) {
			age += 1;
		}

		if (!ratings.locked) {
			const before = subsOn ? basesBefore(ratings) : undefined;
			await developSeason(
				ratings,
				age,
				p.srID,
				coachingLevel,
				false,
				__SPORT === "basketball" && years === 1 ? traitDev : undefined,
				rates,
				devParts,
			);
			if (before) {
				developRowSubs(p as any, ratings, before, age);
				// Coaching Staff Depth: the development plan's tilt toward its sub-ratings
				const tilt =
					__SPORT === "basketball" && years === 1
						? traitDev?.subTilt
						: undefined;
				if (tilt) {
					tiltRowSubs(p as any, ratings, tilt.focus, tilt.amount, tilt.center);
				}
				// Career Aging: late-career reinvention toward a specialist's subs
				const careerTilt =
					__SPORT === "basketball" && years === 1
						? traitDev?.careerTilt
						: undefined;
				if (careerTilt) {
					tiltRowSubKeys(p as any, ratings, careerTilt.keys, careerTilt.amount);
				}
			}
		}
	}

	if (
		__SPORT === "basketball" &&
		mentor &&
		mentor.bonus !== 0 &&
		!ratings.locked
	) {
		const beforeMentor = devParts ? { ...ratings } : undefined;
		applyMentorBonus(
			ratings as any,
			mentor.bonus,
			new Rng(mentor.seed).random(),
			MENTOR_RATING_KEYS,
		);
		syncExpandedToCompat(ratings as any);
		if (beforeMentor) {
			mentorOvr = ovrPointsBetween(beforeMentor, ratings);
		}
	}

	if (subsOn) {
		// Bases changed outside development (mentor bonus, an edit, a bonus, an injury): subs follow, keeping the shape
		syncLatestSubs(p as any);
		if (years > 0 && !newPlayer) {
			pruneSubHistory(p as any);
		}
	}

	// years===0 condition is so editing locked player in God Mode will update ovr and pot
	if (!ratings.locked || years === 0) {
		// Run these even for players developing 0 seasons
		if (__SPORT === "basketball") {
			ratings.ovr = ovr(ratings);

			if (!skipPot) {
				const range = { lo: NaN, hi: NaN };
				ratings.pot = await monteCarloPot({
					ratings,
					age,
					srID: p.srID,
					rates: potRatesForPlayer(p as { genVar?: GenVariety; srID?: string }),
					range,
				});
				// Pot range (shown for players POT_RANGE_MAX_AGE and younger): the middle half of his simulated peaks
				if (
					age <= POT_RANGE_MAX_AGE &&
					Number.isFinite(range.lo) &&
					Number.isFinite(range.hi)
				) {
					(ratings as any).potRange = [
						Math.min(range.lo, ratings.pot),
						Math.max(range.hi, ratings.pot),
					];
				} else {
					delete (ratings as any).potRange;
				}
			}

			if (typeof p.pos === "string") {
				// Must be a custom league player, let's not rock the boat
				ratings.pos = p.pos;
			} else {
				// A developing player sticks to his current position (improved positions only); a new one gets a fresh one
				// (his assist and usage rates and last season's ratings: the two-season comparison)
				// (playmaking stats ranked within the league: leaguePlayStatKnots; sgpos: lead playmaking too)
				const hasStats = Array.isArray(p.stats) && p.stats.length > 0;
				const statKnots = hasStats
					? await leaguePlayStatKnots(ratings.season)
					: undefined;
				const leadKnots = hasStats
					? await leagueLeadStatKnots(ratings.season)
					: undefined;
				// (posaudit: and his listed height, for the height gates)
				const listedInches =
					typeof (p as { hgt?: unknown }).hgt === "number"
						? rawHeight((p as { hgt?: unknown }).hgt as number)
						: undefined;
				ratings.pos = newPlayer
					? pos(ratings, undefined, {
							stats: p.stats,
							statKnots,
							leadKnots,
							listedInches,
						})
					: pos(ratings, ratings.pos, {
							stats: p.stats,
							previousRatings: p.ratings.at(-2) as any,
							statKnots,
							leadKnots,
							listedInches,
						});
			}
		} else {
			let pos;
			let maxOvr = -Infinity; // A player can never have KR or PR as his main position

			ratings.ovrs = POSITIONS.reduce((ovrs, pos2) => {
				ovrs[pos2] = ovr(ratings, pos2);

				if (!NOT_REAL_POSITIONS.has(pos2) && ovrs[pos2] > maxOvr) {
					pos = pos2;
					maxOvr = ovrs[pos2];
				}

				return ovrs;
			}, {});

			if (!skipPot) {
				ratings.pots = {};
				for (const pos2 of POSITIONS) {
					ratings.pots[pos2] = await monteCarloPot({
						ratings,
						age,
						srID: p.srID,
						pos: pos2,
					});
				}
			}

			assertDefined(pos);

			if (typeof p.pos === "string") {
				pos = p.pos;
			}

			ratings.ovr = getRatingByPos(ratings.ovrs, pos);
			ratings.pot = getRatingByPos(ratings.pots, pos);
			ratings.pos = pos;
		}
	}

	if (!ratings.locked && years > 0) {
		// In the NBA displayed weights seem to never change and seem inaccurate
		if (__SPORT === "football") {
			const newWeight = genWeight(
				ratings.hgt,
				(ratings as any).stre,
				ratings.pos,
			);
			if (p.ratings.length <= 1) {
				p.weight = newWeight;
			} else {
				// Not a new player? Don't adjust too much.
				const oldWeight = p.weight;
				if (newWeight - oldWeight > 10) {
					p.weight = oldWeight + 10;
				} else if (newWeight - oldWeight < -10) {
					p.weight = oldWeight - 10;
				} else {
					p.weight = newWeight;
				}
			}
		}
	}

	if (devParts && devBefore) {
		(ratings as any).devParts = makeDevParts({
			before: devBefore,
			parts: devParts,
			mentor: mentorOvr,
			ovrChange: ratings.ovr - devBefore.ovr,
		});
	}

	refreshSkills(p, ratings, p.tid === PLAYER.UNDRAFTED);

	if (p.tid === PLAYER.UNDRAFTED) {
		p.draft.ovr = ratings.ovr;

		if (!skipPot) {
			p.draft.pot = ratings.pot;
		}
	}

	if (newPlayer) {
		p.born.year -= years;
	}
};

export default develop;
