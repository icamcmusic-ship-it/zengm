import type {
	ArchetypeDef,
	ArchetypeGroup,
	ArchetypeRatings,
	Pos,
} from "./types.ts";

const POS_VALUES: Record<Pos, number> = {
	PG: 0,
	SG: 1,
	SF: 2,
	PF: 3,
	C: 4,
	G: 0.5,
	F: 2.5,
	FC: 3.5,
	GF: 1.5,
};

export const POSITIONS: Pos[] = [
	"PG",
	"G",
	"SG",
	"GF",
	"SF",
	"F",
	"PF",
	"FC",
	"C",
];

// BBGM's basketball position from ratings (the game's own regression, see analysis/pos-basketball). The worker's
// pos.basketball.ts uses this too, so an archetype and the position shown next to it are read the same way.
export const positionOf = (
	ratings: Pick<ArchetypeRatings, keyof ArchetypeRatings>,
): Pos => {
	const value =
		-0.922949 +
		0.073339 * ratings.hgt +
		0.009744 * ratings.stre +
		-0.002215 * ratings.spd +
		-0.005438 * ratings.jmp +
		0.003006 * ratings.endu +
		-0.003516 * ratings.ins +
		-0.008239 * ratings.dnk +
		0.001647 * ratings.ft +
		-0.001404 * ratings.fg +
		-0.004599 * ratings.tp +
		0.001407 * ratings.diq +
		0.002433 * ratings.oiq +
		-0.000753 * ratings.drb +
		-0.021888 * ratings.pss +
		0.016867 * ratings.reb;

	let minDiff = Infinity;
	let minDiffPos: Pos = "F";
	for (const [pos, posValue] of Object.entries(POS_VALUES) as [Pos, number][]) {
		const diff = Math.abs(value - posValue);
		if (diff < minDiff) {
			minDiff = diff;
			minDiffPos = pos;
		}
	}
	return minDiffPos;
};

// ---- Improved positions (league setting "Improved positions") ----
// Size band first, then the role within it. Three readings of a player:
// - LENGTH, in inches: his height plus part of his wingspan beyond it (expanded ratings), nudged by his build (strength,
//   defensive more than offensive rebounding, interior defense and inside scoring push him up; speed and perimeter defense
//   down). Strength and rebounding count far less than they used to, so a strong or rebounding guard stays a guard.
// - BALL SKILLS: passing, dribbling, three, speed, offensive IQ and perimeter defense, against his overall level.
// - PLAYMAKING ("who has the ball"): with real minutes, his assist and usage rates (last and current season, by
//   minutes); without, passing, dribbling, offensive IQ and ball security, against his overall level. It sets his band
//   and the tall-guard gates (a 6'6" shot creator handles the ball as much as a 6'6" passer).
// - LEAD PLAYMAKING ("who sets up the others", sgpos): his assists beyond what his own usage brings (assist% minus 0.75 x
//   usage%); without minutes, passing and handle against his scoring tools. It splits the guards into PG / G /
//   SG, so a high-usage scorer who does not run the offense is a shooting guard.
// The band (guard / wing / big) comes from length, moved toward the guards for a playmaker (a 6'8" point forward is a wing,
// not a big), with hard limits: under 6'4" never a big, 7'0" or taller never a guard. Within the band he gets the nearest
// position centroid (length, playmaking, ball skills). Everything is on fixed scales (inches, percentiles against generated
// players and against real NBA seasons), so positions do not drift with the league. Fitted on the real players' listed
// positions (seasons 2000-2015, checked on 2016-2025) and on the 2025 stars, with biases for sensible shares in a random league.

type PosRatings = Pick<
	ArchetypeRatings,
	| "hgt"
	| "stre"
	| "spd"
	| "jmp"
	| "endu"
	| "ins"
	| "dnk"
	| "ft"
	| "fg"
	| "tp"
	| "oiq"
	| "diq"
	| "drb"
	| "pss"
	| "reb"
	| "wng"
	| "pdef"
	| "idef"
	| "oreb"
	| "dreb"
	| "bsc"
>;

// A season's (or two seasons') regular-season playmaking stats: minutes, assist and usage percentage
export type PositionStats = { min: number; astp: number; usgp: number };

// BBGM's hgt rating spans 5'6" (0) to 7'9" (100)
export const hgtToInches = (hgt: number) => 66 + 0.27 * hgt;

const level = (r: PosRatings) =>
	(r.stre +
		r.spd +
		r.jmp +
		r.endu +
		r.ins +
		r.dnk +
		r.ft +
		r.fg +
		r.tp +
		r.oiq +
		r.diq +
		r.drb +
		r.pss +
		r.reb) /
	14;

// Share of the wingspan-minus-height gap that counts as length, and of the build
const WINGSPAN_K = 0.264;
const BUILD_K = 0.834;
// posaudit (archetype and position review, ExportPlayers2 2050): the wingspan's part of his length is capped at this many
// inches either way (it took up to 1.9" off a short-armed 6'7" player, making him a 6'5" guard)
export const WINGSPAN_CAP_INCHES = 0.5;
// Share of his overall level taken out of ball skills and playmaking (a star is good at everything)
const LEVEL_K = 0.464;

// sgpos: lead playmaking (see above). LEAD.usgK: assist points one usage point is worth (real NBA guards' assist% rises
// about 0.5-0.6 a usage point within each listed position; separating listed PGs from SGs by assist% - k x usage% is best
// at k 0.75, AUC 0.971, against 0.95 for assist% + usage%/10). LEAD.w: the share read from his stats at 1,500 minutes
// (the ratings reading of lead playmaking is weaker than playmaking's: real listed PG vs SG AUC 0.87). Objects so the
// offline fits can try other values.
export const LEAD = { usgK: 0.75, w: 0.95, ratingsPlay: 0.5 };
export const leadStat = (st: { astp: number; usgp: number }) =>
	st.astp - LEAD.usgK * st.usgp;
// Without minutes: the least-squares fit of that stat on the ratings, for the guards and wings of full-engine random
// leagues (posAudit dumps, 500+ minutes; R 0.80), each rating against his overall level: passing, handle, offensive IQ and
// ball security up, the scoring tools (three, jumper, inside, dunk) and speed down
const leadFromLevel = (r: PosRatings, lvl: number) =>
	0.15 * (r.pss - lvl) +
	0.125 * (r.drb - lvl) +
	0.04 * (r.oiq - lvl) +
	0.09 * ((r.bsc ?? r.drb) - lvl) -
	0.075 * (r.tp - lvl) -
	0.09 * (r.fg - lvl) -
	0.1 * (r.ins - lvl) -
	0.125 * (r.dnk - lvl) -
	0.06 * (r.spd - lvl);
export const leadRaw = (r: PosRatings) => leadFromLevel(r, level(r));

export const positionRaw = (r: PosRatings) => {
	const lvl = level(r);
	const wng = r.wng ?? r.hgt;
	// Without expanded ratings: rebounding and defensive IQ stand in for the split ratings
	const reb =
		r.dreb !== undefined && r.oreb !== undefined
			? 0.7 * r.dreb + 0.3 * r.oreb
			: r.reb;
	const idef = r.idef ?? r.diq;
	const pdef = r.pdef ?? r.diq;
	// (posaudit: speed and perimeter D are no longer part of his build: speed is not size, and they took about 0.9" off a
	// low-rated player faster than his own average; they are read on the ball-skills side)
	const build =
		0.1 * (r.stre - lvl) +
		0.15 * (reb - lvl) +
		0.1 * (idef - lvl) +
		0.05 * (r.ins - lvl);
	const wingCap = WINGSPAN_CAP_INCHES / 0.27;
	const wingPart = Math.max(
		-wingCap,
		Math.min(wingCap, WINGSPAN_K * (wng - r.hgt)),
	);
	return {
		inches: hgtToInches(r.hgt),
		length: hgtToInches(r.hgt + wingPart + BUILD_K * build),
		ballSkills:
			(1.2 * r.pss +
				1 * r.drb +
				0.6 * r.tp +
				0.5 * r.spd +
				0.4 * r.oiq +
				0.3 * pdef) /
				4 -
			LEVEL_K * lvl,
		lead: leadFromLevel(r, lvl),
		playmaking:
			(1.4 * r.pss + 0.9 * r.drb + 0.4 * r.oiq + 0.3 * (r.bsc ?? r.drb)) / 3 -
			LEVEL_K * lvl,
	};
};

// Reference quantiles (0%, 5%, ..., 100%): ball skills and playmaking of generated players (ovr >= 38), and assist% + usage%/10
// of real NBA players with 500+ minutes, 2000-2025
const SKILL_KNOTS = [
	12.29, 18.58, 20.18, 21.29, 22.15, 22.91, 23.64, 24.32, 25.03, 25.73, 26.45,
	27.25, 28.01, 28.93, 30.03, 31.21, 32.6, 34.17, 36.07, 38.82, 48,
];
const PLAY_KNOTS = [
	3.88, 15.56, 17.98, 19.82, 21.38, 22.58, 23.57, 24.55, 25.48, 26.33, 27.17,
	28.09, 29.02, 30.13, 31.25, 32.59, 34.25, 36.39, 39.17, 43.44, 55.04,
];
const PLAY_STAT_KNOTS = [
	1.55, 5.8, 6.88, 7.79, 8.55, 9.21, 9.93, 10.65, 11.43, 12.25, 13.18, 14.42,
	15.76, 17.27, 19.09, 21.25, 24.02, 26.79, 30.08, 35.07, 61.47,
];

// sgpos: lead playmaking from ratings (leadRaw) of generated players (rostered at a new league's creation, 3 leagues), and
// the lead stat (assist% - 0.75 x usage%) of real NBA players with 500+ minutes, 2000-2025
const LEAD_KNOTS = [
	-10.89, -5.12, -3.7, -2.87, -2.09, -1.35, -0.66, -0.04, 0.44, 0.99, 1.57,
	2.17, 2.78, 3.49, 4.16, 5.01, 5.97, 7.13, 8.99, 11.29, 18.8,
];
const LEAD_STAT_KNOTS = [
	-17.05, -9.77, -8.5, -7.47, -6.65, -5.88, -5.13, -4.47, -3.75, -3.1, -2.35,
	-1.55, -0.65, 0.53, 1.93, 3.82, 6.02, 8.64, 11.85, 16.35, 38.4,
];

const percentile = (knots: number[], x: number) => {
	const k = knots.length - 1;
	if (x <= knots[0]!) {
		return 0;
	}
	if (x >= knots[k]!) {
		return 1;
	}
	for (let i = 1; i <= k; i++) {
		if (x <= knots[i]!) {
			const lo = knots[i - 1]!;
			const hi = knots[i]!;
			return (i - 1 + (hi > lo ? (x - lo) / (hi - lo) : 0.5)) / k;
		}
	}
	return 1;
};

// Share of playmaking read from stats at PLAY_STATS_FULL_MIN minutes or more (scaled down below, none without minutes)
// (an object so the offline fits can try other values)
export const PLAY_STATS = { w: 0.817 };
const PLAY_STATS_FULL_MIN = 1500;

// inches: his height; length: inches of size (see above); skill, play: percentiles
export type PositionAxes = {
	inches: number;
	length: number;
	skill: number;
	play: number;
	// How much of playmaking comes from his stats, 0..1 (0: read from his ratings alone)
	fromStats?: number;
	// sgpos: lead playmaking, a percentile (the guards' PG / G / SG split; play stands in without it)
	lead?: number;
};

// The quantiles (0%, 5%, ..., 100%) of assist% + usage%/10 among a league's players with PLAY_KNOTS_MIN_MINUTES or more
// (their regular-season minutes of this and last season, as positionStats reads them), or undefined with too few of them.
// Read against these instead of the real NBA's (sgdrift), a player's playmaking is his rank in his own league, so a
// league whose game produces more assists or usage than the real one (realistic play types give guards more
// pick-and-roll possessions) does not move everyone toward point guard over the seasons.
export const PLAY_KNOTS_MIN_MINUTES = 500;
const PLAY_KNOTS_MIN_PLAYERS = 100;
export const playStatKnots = (values: number[]): number[] | undefined => {
	const xs = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
	if (xs.length < PLAY_KNOTS_MIN_PLAYERS) {
		return undefined;
	}
	const k = PLAY_STAT_KNOTS.length - 1;
	const out: number[] = [];
	for (let i = 0; i <= k; i++) {
		const pos = (i / k) * (xs.length - 1);
		const lo = Math.floor(pos);
		const hi = Math.min(xs.length - 1, lo + 1);
		out.push(xs[lo]! + (pos - lo) * (xs[hi]! - xs[lo]!));
	}
	return out;
};

export const positionAxes = (
	r: PosRatings,
	stats?: PositionStats,
	// League quantiles of the playmaking stat (playStatKnots); the real NBA's without
	statKnots?: number[],
	// posaudit: his listed height in inches (p.hgt), for the height gates; without it, his hgt rating's inches
	listedInches?: number,
	// sgpos: league quantiles of the lead playmaking stat (playStatKnots of leadStat); the real NBA's without
	leadKnots?: number[],
): PositionAxes => {
	const a = axesFromRaw(positionRaw(r), stats, statKnots, leadKnots);
	return listedInches !== undefined && Number.isFinite(listedInches)
		? { ...a, inches: listedInches }
		: a;
};

// positionAxes from his raw readings (positionRaw)
export const axesFromRaw = (
	raw: ReturnType<typeof positionRaw>,
	stats?: PositionStats,
	statKnots?: number[],
	leadKnots?: number[],
): PositionAxes => {
	let play = percentile(PLAY_KNOTS, raw.playmaking);
	let lead =
		(1 - LEAD.ratingsPlay) * percentile(LEAD_KNOTS, raw.lead) +
		LEAD.ratingsPlay * percentile(PLAY_KNOTS, raw.playmaking);
	let fromStats = 0;
	if (
		stats &&
		stats.min > 0 &&
		Number.isFinite(stats.astp) &&
		Number.isFinite(stats.usgp)
	) {
		const w = PLAY_STATS.w * Math.min(1, stats.min / PLAY_STATS_FULL_MIN);
		play =
			(1 - w) * play +
			w *
				percentile(statKnots ?? PLAY_STAT_KNOTS, stats.astp + 0.1 * stats.usgp);
		const wl = LEAD.w * Math.min(1, stats.min / PLAY_STATS_FULL_MIN);
		lead =
			(1 - wl) * lead +
			wl * percentile(leadKnots ?? LEAD_STAT_KNOTS, leadStat(stats));
		fromStats = w / PLAY_STATS.w;
	}
	return {
		inches: raw.inches,
		length: raw.length,
		skill: percentile(SKILL_KNOTS, raw.ballSkills),
		play,
		fromStats,
		lead,
	};
};

// His regular-season playmaking stats over `season` and the one before (a stats row per team stint), by minutes
export const positionStats = (
	rows: unknown,
	season: number,
): PositionStats | undefined => {
	if (!Array.isArray(rows)) {
		return undefined;
	}
	let min = 0;
	let astp = 0;
	let usgp = 0;
	for (const row of rows) {
		if (
			row &&
			!row.playoffs &&
			(row.season === season || row.season === season - 1) &&
			row.min > 0 &&
			Number.isFinite(row.astp) &&
			Number.isFinite(row.usgp)
		) {
			min += row.min;
			astp += row.astp * row.min;
			usgp += row.usgp * row.min;
		}
	}
	return min > 0 ? { min, astp: astp / min, usgp: usgp / min } : undefined;
};

export type SizeBand = "guard" | "wing" | "big";

export const BAND_POSITIONS: Record<SizeBand, Pos[]> = {
	guard: ["PG", "G", "SG"],
	wing: ["SG", "GF", "SF", "F"],
	big: ["F", "PF", "FC", "C"],
};

// Band cutoffs on length minus BAND_PLAY_K inches per unit of playmaking above the median
const GUARD_MAX = 77.33;
const WING_MAX = 82.311;
const BAND_PLAY_K = 5.17;
// Hard limits, in inches of height: never a guard at 7'0"
const GUARD_MAX_INCHES = 84;
// posaudit (archetype and position review, ExportPlayers2 2050: 22% of guards were 6'6"+, most of them with neither a pass
// nor a handle; shooting guards averaged 6'5.2" against about 6'4" in the NBA). Gates on his listed height, before anything
// else:
// - a non-playmaker's guard ceiling is lower: GUARD_MAX falls by up to GUARD_NONPLAY_DROP inches as his playmaking goes from
//   the median to nothing (the playmaker shift stays, so a 6'7" passer can still be a point guard);
// - a guard at 6'6"-6'7" (GUARD_TALL_INCHES) needs ball skills: playmaking (passing and dribbling, or his assist and usage
//   rates) at GUARD_TALL_PLAY; at 6'8"+ (GUARD_JUMBO_INCHES) at GUARD_JUMBO_PLAY (a Magic Johnson or Ben Simmons);
// - never a big under 6'7" (BIG_MIN_INCHES; was 6'4");
// - a wing at 7'0"+ (WING_MAX_INCHES) without playmaking at WING_TALL_PLAY is a big.
export const GUARD_NONPLAY_DROP = 0.8;
export const GUARD_TALL_INCHES = 78;
export const GUARD_TALL_PLAY = 0.75;
export const GUARD_JUMBO_INCHES = 80;
export const GUARD_JUMBO_PLAY = 0.9;
const BIG_MIN_INCHES = 79;
export const WING_MAX_INCHES = 84;
export const WING_TALL_PLAY = 0.65;

// The band his length alone gives (with the playmaker shift and the non-playmaker's lower guard ceiling), before the gates
const lengthBand = (a: PositionAxes): SizeBand => {
	const x = a.length - BAND_PLAY_K * (a.play - 0.5);
	const guardMax =
		GUARD_MAX -
		GUARD_NONPLAY_DROP * Math.max(0, Math.min(1, (0.5 - a.play) / 0.5));
	return x < guardMax ? "guard" : x < WING_MAX ? "wing" : "big";
};

// (the height gates a guard fails: too tall for a guard with his playmaking)
const guardGateFails = (a: PositionAxes) =>
	a.inches >= GUARD_MAX_INCHES ||
	(a.inches >= GUARD_JUMBO_INCHES && a.play < GUARD_JUMBO_PLAY) ||
	(a.inches >= GUARD_TALL_INCHES && a.play < GUARD_TALL_PLAY);

export const sizeBand = (a: PositionAxes): SizeBand => {
	let band = lengthBand(a);
	if (band === "guard" && guardGateFails(a)) {
		band = "wing";
	}
	if (
		band === "wing" &&
		a.inches >= WING_MAX_INCHES &&
		a.play < WING_TALL_PLAY
	) {
		band = "big";
	}
	if (band === "big" && a.inches < BIG_MIN_INCHES) {
		band = "wing";
	}
	return band;
};

// The positions his band allows: a player too tall for a guard with his playmaking (the height gates) is never an SG through
// the wing band either (posaudit: the gated 6'6"-6'7" non-handlers kept reading as SG there)
export const bandPositions = (a: PositionAxes): Pos[] => {
	const ps = BAND_POSITIONS[sizeBand(a)];
	return guardGateFails(a) ? ps.filter((p) => p !== "SG") : ps;
};

// [length in inches, playmaking, ball skills]
export const POSITION_CENTROIDS: Record<Pos, [number, number, number]> = {
	PG: [75.19, 0.933, 0.65],
	G: [75.39, 0.66, 0.68],
	SG: [76.4, 0.327, 0.61],
	GF: [78.19, 0.49, 0.51],
	SF: [79.3, 0.43, 0.46],
	F: [80.34, 0.37, 0.35],
	PF: [82.51, 0.3, 0.27],
	FC: [83.45, 0.43, 0.14],
	C: [84.96, 0.28, 0.2],
};

// fixes4: re-fitted (with the guard band cutoff GUARD_MAX 76.726 -> 77.33) after the sgfix generation change left GF at 7%
// and SF/F high. Rostered player-seasons of random leagues (population model, 2 leagues x 8 seasons, sticky positions):
// PG 13.2 -> 12.2, G 9.1 -> 9.1, SG 12.9 -> 12.8, GF 7.0 -> 14.6, SF 12.6 -> 8.9, F 16.3 -> 11.3, PF 8.7 -> 10.0,
// FC 10.5 -> 11.2, C 9.8 -> 9.9 (real NBA listings 2016-2025: 12.1, 11.7, 12.9, 14.0, 7.9, 9.2, 8.8, 12.3, 11.1); real
// players 82.8% -> 83.0% exact or adjacent, the 2025 star targets kept.
// sgdrift: re-fitted again, with the guard and wing centroids (PG, G, SG and GF: length and playmaking), on the axes of
// full-engine random leagues (playmaking read from stats against the league's own quantiles, see playStatKnots) against the
// real listed shares, mostly those of the players who came in through the draft (what a league turns into), with the
// real-NBA accuracy, the 2025 star targets and the unit-test fixtures as constraints (sgdriftFit.script.test.ts). Before,
// guards drifted to PG as their stats came in (with the ratings-only PG bias faded out) and wings to GF: rostered shares
// over 10 seasons of 2 leagues, first -> last season, PG 12.3 -> 15.3, G 10.5 -> 7.2, SG 13.0 -> 10.0, GF 13.6 -> 17.2;
// after, PG 11.5 -> 12.7, G 12.6 -> 11.0, SG 13.2 -> 12.6, GF 13.6 -> 15.7.
export const POSITION_BIAS: Record<Pos, number> = {
	PG: -0.29,
	G: -0.23,
	SG: 0.6,
	GF: 0.7,
	SF: -0.1,
	F: -0.81,
	// (the user: "forwards still run a bit low in leagues": PF +0.2 and FC -0.2, which moves the PF / FC line only; wings unchanged)
	PF: 0.61,
	FC: 0.77,
	C: -0.38,
};

// arch13: playmaking read from ratings alone (a generated player before his first minutes, a draft prospect) puts more
// players at point guard than their stats later do: a random league read from ratings had 18.1% PG against 14.3% with
// BBGM's formula (real NBA 2016-2025 listings: 12.1%), the extra ones combo guards (old formula G). Without stats, PG's
// bias is RATINGS_ONLY_PG lower, faded out as his stats take over (`fromStats`), so a player with a full season of minutes
// reads exactly as before.
// (sgdrift: 1.2 -> 0.8 with the re-fitted centroids, so a new league is not short of point guards)
export const RATINGS_ONLY_PG = 0.8;

// Distance scales: inches of length, and percentile points (per 0.25) of playmaking and ball skills, weighted
const LENGTH_SCALE = 1.472;
const PLAY_WEIGHT = 0.976;
const SKILL_WEIGHT = 0.299;

// A re-assigned player keeps his previous position unless the best one is closer by at least this much, both on this season's
// reading and on the average of this and last season's
export const POSITION_STICKINESS = 0.3;

// sgpos: the guard band's roles (PG, G, SG) are read on lead playmaking instead of playmaking: nearest of these centroids
// [length in inches, lead playmaking, ball skills] with these biases (the ratings-only PG bias applies as above). Before,
// playmaking counted his usage with his assists, so the best scoring guards read PG or G and SG was the label of the
// low-usage guards who did neither (of the top 20 scoring guards each season, about 20 of 240 were SGs). Fitted on full-engine
// random leagues (posAudit dumps: guard shares, the top scorers' positions, role stats) and the real players' listed
// positions and stars (POS_AUDIT_DUMP, sgposDump.script.test.ts). Objects so the offline fits can try other values.
type GuardRole = "PG" | "G" | "SG";
export const GUARD_ROLE_CENTROIDS: Record<GuardRole, [number, number, number]> =
	{
		PG: [74.8, 0.978, 0.565],
		G: [75.257, 0.693, 0.644],
		SG: [75.834, 0.437, 0.937],
	};
export const GUARD_ROLE_BIAS: Record<GuardRole, number> = {
	PG: -0.025,
	G: 0,
	SG: 0.79,
};
// Distance scales: inches of length; weights of lead playmaking and ball skills (per 0.25)
export const GUARD_ROLE_WEIGHTS = { length: 1.391, lead: 1.305, skill: 0.478 };

const isGuardRole = (pos: Pos): pos is GuardRole =>
	pos === "PG" || pos === "G" || pos === "SG";

const posDistance = (a: PositionAxes, pos: Pos, band = sizeBand(a)) => {
	if (band === "guard" && isGuardRole(pos)) {
		const [l, p, k] = GUARD_ROLE_CENTROIDS[pos];
		return (
			((a.length - l) / GUARD_ROLE_WEIGHTS.length) ** 2 +
			GUARD_ROLE_WEIGHTS.lead * (((a.lead ?? a.play) - p) / 0.25) ** 2 +
			GUARD_ROLE_WEIGHTS.skill * ((a.skill - k) / 0.25) ** 2 -
			GUARD_ROLE_BIAS[pos] -
			(pos === "PG" ? -(1 - (a.fromStats ?? 0)) * RATINGS_ONLY_PG : 0)
		);
	}
	const [l, p, k] = POSITION_CENTROIDS[pos];
	return (
		((a.length - l) / LENGTH_SCALE) ** 2 +
		PLAY_WEIGHT * ((a.play - p) / 0.25) ** 2 +
		SKILL_WEIGHT * ((a.skill - k) / 0.25) ** 2 -
		POSITION_BIAS[pos] -
		(pos === "PG" ? -(1 - (a.fromStats ?? 0)) * RATINGS_ONLY_PG : 0)
	);
};

const nearestPosition = (a: PositionAxes): Pos => {
	let best: Pos = "F";
	let bestD = Infinity;
	const band = sizeBand(a);
	for (const pos of bandPositions(a)) {
		const d = posDistance(a, pos, band);
		if (d < bestD) {
			bestD = d;
			best = pos;
		}
	}
	return best;
};

const averageAxes = (a: PositionAxes, b: PositionAxes): PositionAxes => ({
	inches: (a.inches + b.inches) / 2,
	length: (a.length + b.length) / 2,
	skill: (a.skill + b.skill) / 2,
	play: (a.play + b.play) / 2,
	fromStats: ((a.fromStats ?? 0) + (b.fromStats ?? 0)) / 2,
	lead: ((a.lead ?? a.play) + (b.lead ?? b.play)) / 2,
});

// `previous`: his current position, kept unless the new one is clearly better now and over two seasons (`previousAxes`: last
// season's reading)
export const improvedPosition = (
	axes: PositionAxes,
	previous?: unknown,
	previousAxes?: PositionAxes,
	margin = POSITION_STICKINESS,
): Pos => {
	const best = nearestPosition(axes);
	// (posaudit: stickiness keeps a position only inside his band: a guard who has outgrown the guard band, or fails its
	// height gates, moves the next time positions are read, instead of staying a guard for his whole career)
	if (
		isPos(previous) &&
		previous !== best &&
		bandPositions(axes).includes(previous)
	) {
		for (const a of previousAxes
			? [axes, averageAxes(axes, previousAxes)]
			: [axes]) {
			if (
				nearestPosition(a) !== best ||
				posDistance(a, previous) - posDistance(a, best) < margin
			) {
				return previous;
			}
		}
	}
	return best;
};

export type PositionContext = {
	// His box-score stats (rows as stored on a player): assist and usage rates of this and last regular season
	stats?: unknown;
	// Last season's ratings, for the two-season comparison when re-assigning
	previousRatings?: PosRatings & { season?: number };
	// The league's quantiles of the playmaking stat (playStatKnots), when known
	statKnots?: number[];
	// posaudit: his listed height in inches (p.hgt), for the height gates
	listedInches?: number;
	// sgpos: the league's quantiles of the lead playmaking stat (playStatKnots of leadStat), when known
	leadKnots?: number[];
};

// Position for ratings: the improved model when on (sticky to `previous`), else BBGM's formula
export const positionFor = (
	ratings: Pick<ArchetypeRatings, keyof ArchetypeRatings> & {
		season?: number;
	},
	improved: boolean,
	previous?: unknown,
	context?: PositionContext,
): Pos => {
	if (!improved) {
		return positionOf(ratings);
	}
	const season = ratings.season;
	const axes = positionAxes(
		ratings,
		season === undefined ? undefined : positionStats(context?.stats, season),
		context?.statKnots,
		context?.listedInches,
		context?.leadKnots,
	);
	const prev = context?.previousRatings;
	const prevAxes =
		prev && isPos(previous)
			? positionAxes(
					prev,
					prev.season === undefined
						? undefined
						: positionStats(context?.stats, prev.season),
					context?.statKnots,
					context?.listedInches,
					context?.leadKnots,
				)
			: undefined;
	return improvedPosition(axes, previous, prevAxes);
};

export const isPos = (x: unknown): x is Pos =>
	typeof x === "string" && (POSITIONS as string[]).includes(x);

// Position is a strong prior on an archetype: an additive nudge on the fit z, or null when the pairing is never allowed.
// Archetypes can override single positions (a Big Guard may be a GF), but HARD_BLOCK always wins.
export const GROUP_POS_PRIOR: Record<
	ArchetypeGroup,
	Record<Pos, number | null>
> = {
	guard: {
		PG: 0,
		G: 0,
		SG: 0,
		GF: -0.3,
		SF: -1,
		F: null,
		PF: null,
		FC: null,
		C: null,
	},
	wing: {
		PG: -0.8,
		G: -0.4,
		SG: 0,
		GF: 0,
		SF: 0,
		F: 0,
		PF: -0.6,
		FC: -1.2,
		C: -2,
	},
	forward: {
		PG: null,
		G: null,
		SG: -1.5,
		GF: -0.5,
		SF: -0.1,
		F: 0,
		PF: 0,
		FC: 0,
		// A "... Forward" label reads wrong on a center: only when no big archetype fits
		C: -0.8,
	},
	big: {
		PG: null,
		G: null,
		SG: null,
		GF: null,
		SF: -1.5,
		F: -0.4,
		PF: 0,
		FC: 0,
		C: 0,
	},
};

// Pairings that are wrong whatever an archetype says: a guard is never a big or a forward, a center or power forward is
// never a guard, a GF is never a big
export const HARD_BLOCK: Record<ArchetypeGroup, Pos[]> = {
	guard: ["F", "PF", "FC", "C"],
	wing: [],
	forward: ["PG", "G"],
	big: ["PG", "G", "SG", "GF"],
};

export const posPrior = (
	group: ArchetypeGroup,
	override: Partial<Record<Pos, number | null>> | undefined,
	pos: Pos,
): number | null => {
	if (HARD_BLOCK[group].includes(pos)) {
		return null;
	}
	if (override && pos in override) {
		return override[pos] as number | null;
	}
	return GROUP_POS_PRIOR[group][pos];
};

// An archetype's position prior for a player at `pos`: null when its allowed positions (a hard gate) leave him out, else
// the group's soft nudge (with the archetype's overrides). Universal archetypes have no group nudge.
export const archetypePrior = (
	a: Pick<ArchetypeDef, "group" | "pos" | "positions" | "tags">,
	pos: Pos,
): number | null => {
	if (!a.positions.includes(pos)) {
		return null;
	}
	if (a.tags.includes("universal")) {
		return (a.pos?.[pos] as number | undefined) ?? 0;
	}
	return posPrior(a.group, a.pos, pos);
};

// ---- What a label's NAME says about position ----
// A label must not name a position the player does not play: "... Center" is for FC/C, "... Guard" for PG/G/SG, and so on.
// Every rule that matches narrows the set. The two named exceptions are taken out of the name once matched (so a "Point
// Forward" is not also read as a "Point" guard or a plain "Forward").
export type PosWord = "guard" | "wing" | "forward" | "big";

const NAME_RULES: [RegExp, Pos[], PosWord, true?][] = [
	// Explicit exceptions: a point forward is a forward who runs the offense, a point center a center who does
	[/\bPoint Forward\b/, ["GF", "SF", "F", "PF"], "forward", true],
	[/\bPoint Center\b/, ["FC", "C"], "big", true],
	// (2K: a power forward who runs the offense)
	[/\bPoint Four\b/, ["F", "PF", "FC"], "forward", true],
	// "Point of Attack" is a defensive role, not the position
	[/\bPoint\b(?! of\b)/, ["PG", "G"], "guard"],
	[/\bGuard\b/, ["PG", "G", "SG"], "guard"],
	[/\bWing\b/, ["SG", "GF", "SF", "F"], "wing"],
	[/\bFour\b/, ["F", "PF", "FC"], "forward"],
	[/\bForward\b/, ["SF", "F", "PF", "FC"], "forward"],
	[/\b(?:Center|Five)\b/, ["FC", "C"], "big"],
	// "Big" as the noun: a "Big Guard" or a "Big Wing" is a tall guard or wing (and the 2K nicknames Big Glide, Big Range
	// and Big Smooth name no position)
	[/\bBig\b(?! (?:Guard|Wing|Glide|Range|Smooth)\b)/, ["PF", "FC", "C"], "big"],
];

const nameInfoCache = new Map<
	string,
	{ positions: Pos[] | null; word: PosWord | null }
>();
const nameInfo = (name: string) => {
	let info = nameInfoCache.get(name);
	if (!info) {
		let rest = name;
		let positions: Pos[] | null = null;
		let word: PosWord | null = null;
		for (const [re, ps, w, takeOut] of NAME_RULES) {
			if (re.test(rest)) {
				if (takeOut) {
					rest = rest.replace(re, " ");
				}
				positions = positions ? positions.filter((p) => ps.includes(p)) : ps;
				word ??= w;
			}
		}
		info = { positions, word };
		nameInfoCache.set(name, info);
	}
	return info;
};

// The positions a label's name allows (null: the name names no position)
export const namePositions = (name: string): Pos[] | null =>
	nameInfo(name).positions;

// The position a label's name names, as a family: "Lockdown Guard" -> guard, "Stretch Four" -> forward, "Point Center" -> big
export const positionWordOf = (name: string): PosWord | null =>
	nameInfo(name).word;

// Does the name say he plays somewhere else?
export const nameContradictsPosition = (name: string, pos: Pos) => {
	const ps = namePositions(name);
	return ps !== null && !ps.includes(pos);
};

// Two labels that name different positions ("Switchable Forward / Switchable Center") cannot describe one player
export const namesContradict = (a: string, b: string) => {
	const x = positionWordOf(a);
	const y = positionWordOf(b);
	return x !== null && y !== null && x !== y;
};
