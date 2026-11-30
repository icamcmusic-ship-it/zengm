// Former players who become coaches, assistants or general managers: a summary of his playing career and the (pure) rules that read it.
// Used by the coach pool (staffDepth/careers.ts exPlayerCoaches) and the GM carousel (core/gm fillVacancies).

import type { CoachRole } from "./types.staff.ts";

// A season with this team counts as productive: at least this many regular season minutes (about 15 a game over 70 games), and not a
// replacement level season (PER at least 11 when the stat is there)
export const PRODUCTIVE_MIN = 1000;
export const PRODUCTIVE_PER = 11;
// Seasons with one team that make him one of theirs (a GM job there is more likely)
export const HOMETOWN_SEASONS = 10;

export type ExPlayerCareer = {
	pid: number;
	retiredYear: number;
	born: number;
	ageAtRetire: number;
	proSeasons: number;
	oiq: number;
	diq: number;
	tp: number;
	spd: number;
	pos: string;
	allStars: number;
	titles: number;
	hof: boolean;
	// Productive seasons (PRODUCTIVE_MIN/PER) by team
	productive: Record<number, number>;
	// Player Traits leadership (0-100), undefined when off
	leadership?: number;
	// Mood traits (F, L, $, W)
	moodTraits: string[];
};

type PlayerLike = {
	pid: number;
	born: { year: number };
	retiredYear?: number;
	pos?: string;
	hof?: 1 | boolean;
	awards: { season: number; type: string }[];
	ratings: any[];
	stats: any[];
	moodTraits?: string[];
};

export const exPlayerCareer = (
	p: PlayerLike,
	leadership?: number,
): ExPlayerCareer | undefined => {
	if (p.retiredYear === undefined || p.ratings.length === 0) {
		return;
	}
	const seasons = new Set<number>();
	const byKey = new Map<string, { tid: number; min: number; per?: number }>();
	for (const s of p.stats) {
		if (s.playoffs || s.tid < 0) {
			continue;
		}
		seasons.add(s.season);
		const key = `${s.season}|${s.tid}`;
		const row: { tid: number; min: number; per?: number } = byKey.get(key) ?? {
			tid: s.tid,
			min: 0,
		};
		row.min += s.min ?? 0;
		if (typeof s.per === "number") {
			row.per = Math.max(row.per ?? -Infinity, s.per);
		}
		byKey.set(key, row);
	}
	const productive: Record<number, number> = {};
	for (const row of byKey.values()) {
		if (
			row.min >= PRODUCTIVE_MIN &&
			(row.per === undefined || row.per >= PRODUCTIVE_PER)
		) {
			productive[row.tid] = (productive[row.tid] ?? 0) + 1;
		}
	}
	const r = p.ratings.at(-1);
	const count = (re: RegExp) => p.awards.filter((a) => re.test(a.type)).length;
	return {
		pid: p.pid,
		retiredYear: p.retiredYear,
		born: p.born.year,
		ageAtRetire: p.retiredYear - p.born.year,
		proSeasons: seasons.size,
		oiq: r.oiq ?? 50,
		diq: r.diq ?? 50,
		tp: r.tp ?? 50,
		spd: r.spd ?? 50,
		pos: r.pos ?? p.pos ?? "",
		allStars: count(/^All-Star$/),
		titles: count(/^Won Championship$/),
		hof: !!p.hof,
		productive,
		leadership,
		moodTraits: p.moodTraits ?? [],
	};
};

const clamp = (x: number, lo: number, hi: number) =>
	Math.max(lo, Math.min(hi, x));

// ---- Coaching -------------------------------------------------------------

// Chance he ever goes into coaching (decided once, seeded by his pid). Undefined: not eligible (too short a career)
export const coachChance = (c: ExPlayerCareer) => {
	if (c.proSeasons < 4 || c.ageAtRetire > 42) {
		return 0;
	}
	const iq = (c.oiq + c.diq) / 2;
	let p = 0.18 + 0.008 * (iq - 55);
	if (c.pos.includes("PG")) {
		p += 0.05;
	} else if (c.pos === "G") {
		p += 0.02;
	}
	p += Math.min(0.06, 0.006 * Math.max(0, c.proSeasons - 6));
	p += Math.min(0.04, 0.015 * c.allStars);
	p += Math.min(0.03, 0.01 * c.titles);
	if (c.leadership !== undefined) {
		p += 0.002 * (c.leadership - 50);
	}
	if (c.ageAtRetire >= 38) {
		p -= 0.03;
	}
	return clamp(p, 0.05, 0.55);
};

// Years between retiring and his first coaching job (0-5, most within two)
export const coachDelay = (u: number) =>
	u < 0.2 ? 0 : u < 0.5 ? 1 : u < 0.72 ? 2 : u < 0.86 ? 3 : u < 0.95 ? 4 : 5;

// A star who walks straight into a head coaching job (a few a decade at most), instead of starting as an assistant
export const startsAsHead = (c: ExPlayerCareer, u: number) =>
	(c.hof || c.allStars >= 4) && (c.oiq + c.diq) / 2 >= 60 && u < 0.2;

// His first job: the assistant role his game points to
export const exPlayerRole = (
	c: ExPlayerCareer,
	roles: CoachRole[],
	u: number,
): CoachRole => {
	const w: Partial<Record<CoachRole, number>> = {
		off: 1 + Math.max(0, c.oiq - c.diq) / 10,
		def: 1 + Math.max(0, c.diq - c.oiq) / 10,
		dev: 0.6 + c.proSeasons / 15 + (c.leadership ?? 50) / 100,
		shoot: c.tp >= 60 ? 1 + (c.tp - 60) / 10 : 0.1,
		video: c.proSeasons <= 8 ? 0.5 : 0.2,
		sc: 0.25,
	};
	const options = roles.filter((r) => r !== "head" && (w[r] ?? 0) > 0);
	const total = options.reduce((t, r) => t + w[r]!, 0);
	let x = u * total;
	for (const r of options) {
		x -= w[r]!;
		if (x < 0) {
			return r;
		}
	}
	return options.at(-1) ?? "off";
};

// His coaching style leans on how he played: shooters run spread offenses, defenders defend, quick guards push the pace
export const exPlayerStyleLean = (c: ExPlayerCareer) => ({
	pace: clamp((c.spd - 55) / 40, -0.6, 0.6),
	threes: clamp((c.tp - 50) / 35, -0.6, 0.8),
	defense: clamp((c.diq - c.oiq) / 30, -0.6, 0.6),
});

// ---- General managers -------------------------------------------------------

// A great former player: Hall of Fame, three All-Star games, or a long career with a title or an All-Star game
export const isGreatExPlayer = (c: ExPlayerCareer) =>
	c.hof ||
	c.allStars >= 3 ||
	(c.proSeasons >= 12 && c.allStars + c.titles >= 2);

export const GM_MIN_YEARS_RETIRED = 2;
export const GM_MAX_YEARS_RETIRED = 20;
export const GM_MAX_AGE = 62;

// Per vacancy and candidate: the chance he is the one hired. Base tiny; a team he played HOMETOWN_SEASONS+ productive seasons for is
// HOMETOWN_FACTOR times as likely (more if he's loyal)
export const GM_BASE_CHANCE = 0.004;
export const HOMETOWN_FACTOR = 8;
// Cap on the chance a vacancy goes to any former player (a mature league has dozens of candidates)
export const GM_MAX_VACANCY_CHANCE = 0.06;
export const gmCandidateChance = (c: ExPlayerCareer, tid: number) => {
	let p =
		GM_BASE_CHANCE * (c.hof ? 1.5 : 1) * (1 + 0.1 * Math.min(5, c.titles));
	if ((c.productive[tid] ?? 0) >= HOMETOWN_SEASONS) {
		p *= HOMETOWN_FACTOR * (c.moodTraits.includes("L") ? 1.5 : 1);
	}
	return p;
};

// His GM traits (each -1 to 1) lean on his career: a winner wants to win now, a loyal player is loyal to his players, a fame seeker hunts
// stars, a long career makes him old-school, and the rest is noise
export const exPlayerGmTraitShift = (c: ExPlayerCareer) => ({
	patience:
		-0.1 * Math.min(3, c.titles) - (c.moodTraits.includes("W") ? 0.2 : 0),
	analytics: -0.25 + (c.oiq - 60) / 100,
	loyalty: c.moodTraits.includes("L") ? 0.35 : 0.1,
	faStars:
		(c.moodTraits.includes("F") ? 0.3 : 0) + 0.05 * Math.min(4, c.allStars),
	taxTolerance: c.moodTraits.includes("$") ? -0.25 : 0,
	risk: (c.leadership !== undefined ? (50 - c.leadership) / 200 : 0) + 0.05,
});
