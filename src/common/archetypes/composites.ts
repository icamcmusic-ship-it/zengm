import { COMPOSITE_WEIGHTS } from "../constants.basketball.ts";
import type {
	ArchetypeRatings,
	DimKey,
	RatingKey,
	SkillLabel,
} from "./types.ts";
import {
	ballSecurityBase,
	compositeWeightsFor,
	hasExpandedRatings,
} from "../expandedRatings.ts";

export const DIMS: DimKey[] = [
	"usg",
	"drb",
	"pss",
	"rim",
	"post",
	"mid",
	"three",
	"ft",
	"reb",
	"dint",
	"dper",
	"blk",
	"ath",
	"end",
	"stl",
	"draw",
	"spd",
	"jmp",
	"stre",
	"oiq",
	"diq",
	"hgt",
	"pdef",
	"idef",
	"len",
	"cs",
	"orl",
	"sec",
	"fin",
];

// Dimensions of the expanded ratings. A match only counts the ones an archetype names (as for height), and length only
// for a player who has a wingspan
export const EXPANDED_DIMS: DimKey[] = [
	"pdef",
	"idef",
	"len",
	"cs",
	"orl",
	"sec",
];

// Styles/measurements rather than skills: only counted when an archetype names them, read on the league-wide scale, and only
// for a player with expanded ratings
export const STYLE_DIMS = new Set<DimKey>(["len", "cs", "orl", "sec"]);

// All the expanded ratings (rows from before the second step are filled in before they get here)
export const hasExpanded = (r: ArchetypeRatings) => hasExpandedRatings(r);

// Dimensions that are BBGM composite ratings, and the composite each one is
const COMPOSITE_OF: Partial<Record<DimKey, keyof typeof COMPOSITE_WEIGHTS>> = {
	usg: "usage",
	drb: "dribbling",
	pss: "passing",
	rim: "shootingAtRim",
	post: "shootingLowPost",
	mid: "shootingMidRange",
	three: "shootingThreePointer",
	ft: "shootingFT",
	reb: "rebounding",
	dint: "defenseInterior",
	dper: "defensePerimeter",
	blk: "blocking",
	ath: "athleticism",
	end: "endurance",
	stl: "stealing",
	draw: "drawingFouls",
};

export const DIM_LABELS: Record<DimKey, string> = {
	usg: "Scoring volume",
	drb: "Ball handling",
	pss: "Passing",
	rim: "Finishing at the rim",
	post: "Post scoring",
	mid: "Mid-range shooting",
	three: "Three-point shooting",
	ft: "Free throw shooting",
	reb: "Rebounding",
	dint: "Interior defense",
	dper: "Perimeter defense",
	blk: "Shot blocking",
	ath: "Athleticism",
	end: "Endurance",
	stl: "Steals",
	draw: "Drawing fouls",
	spd: "Speed",
	jmp: "Jumping",
	stre: "Strength",
	oiq: "Offensive IQ",
	diq: "Defensive IQ",
	hgt: "Height",
	pdef: "Perimeter defense rating",
	idef: "Interior defense rating",
	len: "Length",
	cs: "Catch-and-shoot (vs off the dribble)",
	orl: "Offensive rebounding (vs defensive)",
	sec: "Ball security",
	fin: "Finishing (layups and dunks)",
};

export const DIM_RATINGS: Record<DimKey, RatingKey[]> = {
	usg: ["ins", "dnk", "fg", "tp"],
	drb: ["drb", "spd"],
	pss: ["pss", "oiq", "drb"],
	rim: ["hgt", "dnk", "stre"],
	post: ["ins", "hgt", "stre"],
	mid: ["fg", "oiq"],
	three: ["tp", "oiq"],
	ft: ["ft"],
	reb: ["reb", "hgt"],
	dint: ["diq", "hgt", "stre"],
	dper: ["spd", "diq"],
	blk: ["hgt", "jmp", "diq"],
	ath: ["spd", "jmp", "stre"],
	end: ["endu"],
	stl: ["diq", "spd"],
	draw: ["drb", "spd", "dnk"],
	spd: ["spd"],
	jmp: ["jmp"],
	stre: ["stre"],
	oiq: ["oiq"],
	diq: ["diq"],
	hgt: ["hgt"],
	// Without expanded ratings these are his defensive IQ (the expanded keys are not RatingKeys)
	pdef: ["diq"],
	idef: ["diq"],
	len: ["hgt"],
	cs: ["tp"],
	orl: ["reb"],
	sec: ["drb"],
	fin: ["dnk", "ins"],
};

// compositeRating without fuzz: a weighted mean of ratings (a number is a literal rating value), 0..1
const composite = (
	r: ArchetypeRatings,
	components: (string | number)[],
	weights: number[] | undefined,
) => {
	let num = 0;
	let den = 0;
	for (const [i, c] of components.entries()) {
		const v = typeof c === "number" ? c : (r as Record<string, number>)[c]!;
		const w = weights?.[i] ?? 1;
		num += v * w;
		den += 100 * w;
	}
	return Math.min(1, Math.max(0, num / den));
};

// Expanded ratings (setting on, see ArchetypeRatings): the game's composites with wingspan and perimeter/interior defense
const weightsFor = (r: ArchetypeRatings) =>
	compositeWeightsFor(COMPOSITE_WEIGHTS, hasExpanded(r));

// Length: wingspan relative to height, 0.5 = wingspan as long as his height rating (the average)
const lengthOf = (r: ArchetypeRatings) =>
	hasExpanded(r) ? Math.min(1, Math.max(0, (50 + r.wng! - r.hgt) / 100)) : 0.5;

export const compositeValues = (r: ArchetypeRatings) => {
	const out = {} as Record<DimKey, number>;
	const weights = weightsFor(r);
	for (const dim of DIMS) {
		const comp = COMPOSITE_OF[dim];
		if (dim === "mid") {
			// The mid-range make (fg, strength), not the stock mid-range composite: that one has oiq -0.5 over a shrunken denominator, so it
			// saturated at 1.0 and read a smart shooter as a worse one (ratings audit R7)
			out[dim] = composite(r, ["fg", "stre"], [1, 0.2]);
		} else if (comp) {
			const c = weights[comp]!;
			out[dim] = composite(r, c.ratings, c.weights);
		} else if (dim === "len") {
			out[dim] = lengthOf(r);
		} else if (dim === "cs") {
			out[dim] = hasExpanded(r)
				? Math.min(1, Math.max(0, (50 + r.csh! - r.dsh!) / 100))
				: 0.5;
		} else if (dim === "orl") {
			out[dim] = hasExpanded(r)
				? Math.min(1, Math.max(0, (50 + r.oreb! - r.dreb!) / 100))
				: 0.5;
		} else if (dim === "sec") {
			// Ball security against what his handle, passing and IQ alone would give (the generator's and development's base)
			out[dim] = hasExpanded(r)
				? Math.min(1, Math.max(0, (50 + r.bsc! - ballSecurityBase(r)) / 100))
				: 0.5;
		} else if (dim === "fin") {
			out[dim] = (0.6 * r.dnk + 0.4 * r.ins) / 100;
		} else if (dim === "pdef" || dim === "idef") {
			out[dim] = (r[dim] ?? r.diq) / 100;
		} else {
			out[dim] = r[dim as RatingKey] / 100;
		}
	}
	return out;
};

// BBGM's skills (3, A, B, Di, Dp, Po, Ps, R, V) from the ratings, the game's own cutoffs
export const skillsOf = (r: ArchetypeRatings): SkillLabel[] => {
	const sk: SkillLabel[] = [];
	for (const c of Object.values(weightsFor(r))) {
		if (
			c.skill &&
			composite(r, c.ratings, c.weights) > (c.skill.cutoff ?? 0.61)
		) {
			sk.push(c.skill.label as SkillLabel);
		}
	}
	return sk.sort();
};
