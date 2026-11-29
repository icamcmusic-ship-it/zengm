import { veteranExperienceCurve } from "./veteran.ts";
import { completeTraitSeeds, seedKey } from "./seeds.ts";
import {
	TRAIT_KEYS,
	type PlayerTraits,
	type TraitContext,
	type TraitKey,
	type TraitRatings,
	type TraitScores,
} from "./types.ts";

// Scores are 0-100 with 50 meaning "league average rotation player". score = 50 + (rating part) + (age/experience part) + SEED_SD * seed + calibration offset, rounded and clamped.

// Average ratings of the players who actually play (top 300 by ovr in a freshly generated 30 team league). The rating part of a score is relative to these, so an average rotation player has an average score.
export const REFERENCE_RATINGS: Required<TraitRatings> = {
	hgt: 47.2,
	stre: 53.7,
	spd: 55.6,
	jmp: 53.6,
	endu: 47.1,
	ins: 45.2,
	dnk: 52,
	ft: 49,
	fg: 49,
	tp: 49.8,
	oiq: 49,
	diq: 49.2,
	drb: 55.2,
	pss: 52,
	reb: 52.6,
};

// How much of the score comes from ratings (weights per trait sum to 1 or less, times this). 0.45 (was 0.9, ratings audit T2/T8): the
// game already pays for the ratings through the composites, and with 0.9 the mental traits read mostly offensive/defensive IQ (their
// scores correlated 0.83-0.99 through the ratings), so traits re-paid for ratings and "good players were good at everything". Now the
// stored seed (personality) carries most of a trait, the ratings tilt it
export const RATING_SCALE = 0.45;
// Standard deviation, in score points, of the stored random component. Bigger than the rating part on purpose: two players with the same ratings can have very different traits.
export const SEED_SD = 12;

export const NEUTRAL_AGE = 27;
export const NEUTRAL_EXPERIENCE = 4;

const RATING_WEIGHTS: Record<TraitKey, TraitRatings> = {
	clutch: { oiq: 0.35, tp: 0.2, ft: 0.2, fg: 0.15, pss: 0.1 },
	consistency: { oiq: 0.3, diq: 0.2, ft: 0.2, endu: 0.15, drb: 0.15 },
	// (a "body" trait: strength and endurance already lower his injury rate through the sim's injury factor, simFixInjuryFactor, so
	// they are not counted again here; ratings audit T3. Only size, and age below)
	durability: { hgt: -0.15 },
	shotDiscipline: { oiq: 0.55, ft: 0.15, fg: 0.15, pss: 0.15 },
	// (off-ball movement and screening are team-wide synergy traits: mostly personality, the ratings only tilt them, so the best players
	// don't get the team bonus on top of their ratings; ratings audit T1)
	offBall: { oiq: 0.2, tp: 0.1 },
	screen: { stre: 0.2, hgt: 0.15 },
	hustle: { endu: 0.3, spd: 0.2, diq: 0.15, stre: 0.15, jmp: 0.1, reb: 0.1 },
	foulDiscipline: { diq: 0.5, oiq: 0.2, stre: 0.15, endu: 0.15 },
	recovery: { endu: 0.75, stre: 0.25 },
	handle: { drb: 0.45, pss: 0.25, oiq: 0.2, spd: 0.1 },
	lateGameIq: { oiq: 0.5, diq: 0.3, pss: 0.2 },
	leadership: { oiq: 0.3, diq: 0.2, pss: 0.2, endu: 0.1, stre: 0.1, drb: 0.1 },
	veteranSavvy: { oiq: 0.4, diq: 0.4, pss: 0.2 },
	// Personality: not tied to ratings at all
	workEthic: {},
	bigGame: {},
	ego: {},
	temper: {},
	loyalty: {},
	roleAcceptance: {},
	moneyVsWinning: {},
	motor: { endu: 0.5, spd: 0.2, stre: 0.15, jmp: 0.15 },
	defensiveVersatility: { spd: 0.3, diq: 0.35, stre: 0.2, jmp: 0.15 },
	// Personality
	competitiveness: {},
};

const clamp = (x: number, lo: number, hi: number) =>
	Math.max(lo, Math.min(hi, x));

// Age and experience part. All are 0 at the neutral age (27) and experience (4), small, and slow.
const contextPart = (
	key: TraitKey,
	age: number,
	experience: number,
	proSeasons: number = experience,
): number => {
	switch (key) {
		case "clutch":
			return 1.2 * (Math.min(experience, 12) - NEUTRAL_EXPERIENCE);
		case "consistency":
			return 0.5 * (clamp(age, 20, 36) - NEUTRAL_AGE);
		case "durability":
			return age > NEUTRAL_AGE
				? -1.2 * (Math.min(age, 40) - NEUTRAL_AGE)
				: 0.3 * (NEUTRAL_AGE - Math.max(age, 19));
		case "shotDiscipline":
		case "foulDiscipline":
			return 0.8 * (Math.min(experience, 10) - NEUTRAL_EXPERIENCE);
		case "hustle":
			return age > 31 ? -0.6 * (Math.min(age, 40) - 31) : 0;
		case "recovery":
			return age > NEUTRAL_AGE ? -0.8 * (Math.min(age, 40) - NEUTRAL_AGE) : 0;
		case "lateGameIq":
			return 1.0 * (Math.min(experience, 12) - NEUTRAL_EXPERIENCE);
		case "leadership":
			return (
				1.2 * (Math.min(experience, 12) - NEUTRAL_EXPERIENCE) +
				0.3 * (clamp(age, 20, 36) - NEUTRAL_AGE)
			);
		case "temper":
			return 0.4 * (clamp(age, 20, 36) - NEUTRAL_AGE);
		case "loyalty":
		case "roleAcceptance":
			// Settles down a little with age
			return 0.4 * (clamp(age, 20, 36) - NEUTRAL_AGE);
		case "moneyVsWinning":
			// Veterans past 30 start chasing rings
			return age > 30 ? 1.5 * (Math.min(age, 38) - 30) : 0;
		case "motor":
			return age > 30 ? -0.6 * (Math.min(age, 40) - 30) : 0;
		case "veteranSavvy":
			// Pro seasons played, plateau at 9 (see veteran.ts)
			return (
				veteranExperienceCurve(proSeasons) -
				veteranExperienceCurve(NEUTRAL_EXPERIENCE)
			);
		default:
			// offBall, screen, handle, workEthic, bigGame and ego do not change with age or experience, only through the ratings
			return 0;
	}
};

// Offsets that make the average player on the court average (score 50): the average of the rotation (top 300 by ovr in a generated league), then moved down by the amount
// the players who actually play minutes and take the shots sit above that average (about 1-2 points, see playerTraitsSim.test.ts: the minutes-weighted mean of every trait is
// 50 in the sim, so the league-wide averages of points, FG%, turnovers, fouls and injuries do not move when traits are on). Found by simulation.
// Re-measured after the ratings audit (RATING_SCALE 0.9 -> 0.45; offBall, screen and durability rating parts cut): each offset moved by
// the change of its trait's minutes-weighted mean in the sim, paired (same leagues and seeds, 1,000 games of traitsMetrics' league)
export const CALIBRATION_OFFSETS: Record<TraitKey, number> = {
	clutch: -4.5,
	consistency: -0.1,
	durability: 2.0,
	shotDiscipline: -2.9,
	offBall: -0.3,
	// Re-centered (was -1.8) for development reliability (prospect variety version 2), which leaves a generated league's rotation
	// weaker in the ratings screening reads (top 300 by ovr, 12 leagues: strength 53.8 -> 52.1, inside 45.5 -> 43.9, offensive IQ
	// 51.5 -> 50.3), 0.9 points of screen score lower; this puts the rotation's mean back where it was calibrated
	screen: -0.4,
	hustle: 0,
	foulDiscipline: -2.8,
	recovery: 1.7,
	handle: -0.8,
	lateGameIq: -2.3,
	leadership: -3.8,
	veteranSavvy: -3.2,
	// Pure personality (no ratings part), so the average on the court is already 50
	workEthic: 0,
	bigGame: 0,
	ego: 0,
	temper: 0,
	loyalty: 0,
	roleAcceptance: 0,
	moneyVsWinning: 0,
	// Top 300 by ovr in generated leagues (12 leagues), like recovery
	motor: 1.1,
	defensiveVersatility: 0.2,
	// Pure personality
	competitiveness: 0,
};

// RATING_WEIGHTS as arrays, in the same order, so ratingPart (hot: every trait score) skips Object.entries. Same arithmetic, same results.
const RATING_WEIGHT_ENTRIES = Object.fromEntries(
	Object.entries(RATING_WEIGHTS).map(([key, weights]) => [
		key,
		Object.entries(weights).map(
			([rating, weight]) =>
				[
					rating as keyof TraitRatings,
					weight as number,
					REFERENCE_RATINGS[rating as keyof TraitRatings],
				] as const,
		),
	]),
) as unknown as Record<
	TraitKey,
	readonly (readonly [keyof TraitRatings, number, number])[]
>;

export const ratingPart = (key: TraitKey, ratings: TraitRatings) => {
	let total = 0;
	for (const [rating, weight, reference] of RATING_WEIGHT_ENTRIES[key]) {
		const r = ratings[rating] ?? reference;
		total += weight * (r - reference);
	}
	return RATING_SCALE * total;
};

export const scoreOne = (
	key: TraitKey,
	ratings: TraitRatings,
	seed: number,
	context: TraitContext = {},
) => {
	const age = context.age ?? NEUTRAL_AGE;
	const experience = context.experience ?? NEUTRAL_EXPERIENCE;
	const raw =
		50 +
		CALIBRATION_OFFSETS[key] +
		ratingPart(key, ratings) +
		contextPart(key, age, experience, context.proSeasons ?? experience) +
		SEED_SD * seed;
	return clamp(Math.round(raw), 0, 100);
};

// The normalised 0-100 scores. traitSeeds may be partial or missing (missing seeds count as 0, which is "average"); pass the result of completeTraitSeeds first to get a player's real ones.
export const traitScores = (
	ratings: TraitRatings,
	traitSeeds: PlayerTraits | undefined,
	context?: TraitContext,
): TraitScores => {
	const scores = {} as TraitScores;
	for (const key of TRAIT_KEYS) {
		scores[key] = scoreOne(
			key,
			ratings,
			traitSeeds?.[seedKey(key)] ?? 0,
			context,
		);
	}
	return scores;
};

// For a player on the way in/out of storage: scores from stored seeds, filling in missing ones deterministically from the league seed and pid.
export const traitScoresForPlayer = (
	ratings: TraitRatings,
	traitSeeds: PlayerTraits | undefined,
	leagueSeed: number | string,
	pid: number,
	context?: TraitContext,
): TraitScores =>
	traitScores(
		ratings,
		completeTraitSeeds(traitSeeds, leagueSeed, pid),
		context,
	);

// Inverse of scoreOne for the seed: the seed that gives a wanted score (used by the God Mode editor). Clamped by the seed limit, so very extreme scores may not be reachable for a given set of ratings.
export const seedForScore = (
	key: TraitKey,
	ratings: TraitRatings,
	wantedScore: number,
	context: TraitContext = {},
) => {
	const age = context.age ?? NEUTRAL_AGE;
	const experience = context.experience ?? NEUTRAL_EXPERIENCE;
	const rest =
		50 +
		CALIBRATION_OFFSETS[key] +
		ratingPart(key, ratings) +
		contextPart(key, age, experience, context.proSeasons ?? experience);
	return (wantedScore - rest) / SEED_SD;
};

export const NEUTRAL_SCORES: TraitScores = Object.fromEntries(
	TRAIT_KEYS.map((key) => [key, 50]),
) as TraitScores;
