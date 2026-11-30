// archreview: the absolute gates (tests.ts ABS_GATES) are on the scale of a random-players league, where the user's
// review fitted them. A league whose ratings sit on another scale (real players: Chris Paul 2025 passes at 58, Giannis
// at 54) reads each cutoff as the same standing among its own players: the cutoff's percentile among the reference
// league's players (gateScale.data.ts, a new random league's players on rosters and in free agency, made by
// gateScale.script.test.ts) is mapped to the rating at that percentile among the league's own players (Norms.rq, built
// with the league's norms). In a random league the two tables are about the same, so the cutoffs are the user's.
import type { ArchetypeRatings } from "../types.ts";
import { SUB_INDEX } from "../../subRatings.ts";
import { GATE_REF } from "./gateScale.data.ts";

export const GATE_SCALE_KEYS = [
	"tp",
	"fg",
	"ins",
	"dnk",
	"spd",
	"jmp",
	"stre",
	"pss",
	"drb",
	"reb",
	"oiq",
	"diq",
	"pdef",
	"idef",
	"hgt",
	"fin",
	"best",
	"ath",
	"ovr",
	// (the rim-protection noun's own value, nouns.ts: its standing is read against its own table, not defensive IQ's)
	"rimD",
	// (ratings audit 2 A2: what the game sim reads. The blocking composite, who blocks shots: rim-protection words need a league
	// standing in it. The at-rim make composite, how well he finishes: the finishing noun's value)
	"blkC",
	"rimMake",
] as const;
export type GateScaleKey = (typeof GATE_SCALE_KEYS)[number];
export type RatingQuantiles = Partial<Record<GateScaleKey, number[]>>;

// 41 points, 0%..100%
export const RQ_POINTS = 41;

export const gateScaleValue = (
	r: ArchetypeRatings,
	k: GateScaleKey,
	ovr?: number,
): number | undefined => {
	switch (k) {
		case "fin":
			return Math.max(r.ins ?? 0, r.dnk ?? 0);
		case "best":
			return Math.max(r.tp ?? 0, r.fg ?? 0, r.ins ?? 0, r.dnk ?? 0);
		case "ath":
			return Math.max(r.spd ?? 0, r.jmp ?? 0);
		case "ovr":
			return ovr;
		case "rimD":
			return rimDValue(r);
		case "blkC":
			return blockingValue(r);
		case "rimMake":
			return rimMakeValue(r);
		default: {
			const v = r[k];
			return typeof v === "number" ? v : undefined;
		}
	}
};

// Rim protection (nouns.ts rimD): his interior defense (defensive IQ without expanded ratings) and, with Sub-Ratings on,
// his shot blocking. The block sub-rating and defensive IQ carry no size, so with either of them his size and leaping count
// too: a small guard who blocks well is not a rim protector. (the expanded interior-defense rating alone, without the
// sub-rating, is read as it is: its split from defensive IQ leans on size; a sub-rating of 0 is missing)
export const rimDValue = (r: ArchetypeRatings): number => {
	const blk = r.sub?.[SUB_INDEX.blk!];
	const hasBlk = typeof blk === "number" && blk > 0;
	if (!hasBlk && r.idef !== undefined) {
		return r.idef;
	}
	// (audit L1 2061, production check: blocks per 36 follow the blocks sub, height and leaping, r .64 for bigs, against
	// .52 with interior D in the mean; interior D stands in only without the blocks sub)
	const xs = hasBlk ? [blk, r.hgt, r.jmp] : [r.idef ?? r.diq, r.hgt, r.jmp];
	return xs.reduce((x, y) => x + y, 0) / xs.length;
};

const subOr = (r: ArchetypeRatings, key: string, base: number): number => {
	const v = r.sub?.[SUB_INDEX[key as keyof typeof SUB_INDEX]!];
	return typeof v === "number" && v > 0 ? v : base;
};

// Ratings audit 2 A2: the game sim's blocking composite (who gets the blocks, to the 10th power: common/expandedRatings.ts, with
// Sub-Ratings in Sim's shot blocking and standing vertical; the stock composite without wingspan), 0-100
export const blockingValue = (r: ArchetypeRatings): number => {
	const jmp = subOr(r, "stj", r.jmp);
	if (typeof r.wng === "number" && typeof r.idef === "number") {
		const idef = subOr(r, "blk", r.idef);
		return (1.5 * r.hgt + 1.25 * r.wng + 1.5 * jmp + 0.75 * idef) / 5;
	}
	const diq = subOr(r, "blk", r.diq);
	return (2.5 * r.hgt + 1.5 * jmp + 0.5 * diq) / 4.5;
};

// ... and its at-rim make composite (drives and putbacks; expanded weights, with Sub-Ratings in Sim's finesse and max vertical in
// place of dnk), 0-100: what the finishing words promise
export const rimMakeValue = (r: ArchetypeRatings): number => {
	// (as GameSim.basketball/subRatingsSim.ts folds them in: dnk + (fns - dnk) + 0.5 (mxv - dnk), within ±15)
	const lean =
		subOr(r, "fns", r.dnk) - r.dnk + 0.5 * (subOr(r, "mxv", r.dnk) - r.dnk);
	const dnk = r.dnk + Math.max(-15, Math.min(15, lean));
	return (
		(1.1 * r.hgt +
			0.4 * (r.wng ?? r.hgt) +
			0.3 * r.stre +
			0.8 * dnk +
			0.2 * r.oiq) /
		2.8
	);
};

// The quantiles of each gate key among some players (ratings with their ovr)
export const ratingQuantiles = (
	rows: readonly { ratings: ArchetypeRatings; ovr?: number }[],
): RatingQuantiles => {
	const out: RatingQuantiles = {};
	for (const k of GATE_SCALE_KEYS) {
		const v = rows
			.map((x) => gateScaleValue(x.ratings, k, x.ovr))
			.filter((x): x is number => typeof x === "number" && Number.isFinite(x))
			.sort((a, b) => a - b);
		if (v.length < 50) {
			continue;
		}
		out[k] = Array.from({ length: RQ_POINTS }, (_, i) => {
			const pos = (i / (RQ_POINTS - 1)) * (v.length - 1);
			const lo = Math.floor(pos);
			const hi = Math.min(v.length - 1, lo + 1);
			return Math.round((v[lo]! + (v[hi]! - v[lo]!) * (pos - lo)) * 10) / 10;
		});
	}
	return out;
};

// Where x sits in q (0..1), linear between the points
export const percentileIn = (q: readonly number[], x: number) => {
	if (x <= q[0]!) {
		return 0;
	}
	if (x >= q.at(-1)!) {
		return 1;
	}
	for (let i = 1; i < q.length; i++) {
		if (x <= q[i]!) {
			const span = q[i]! - q[i - 1]!;
			return (i - 1 + (span > 0 ? (x - q[i - 1]!) / span : 1)) / (q.length - 1);
		}
	}
	return 1;
};
const valueAt = (q: readonly number[], p: number) => {
	const pos = p * (q.length - 1);
	const lo = Math.floor(pos);
	const hi = Math.min(q.length - 1, lo + 1);
	return q[lo]! + (q[hi]! - q[lo]!) * (pos - lo);
};

// A cutoff on the reference scale, as the league reads it (the cutoff itself without the league's table)
export const scaleCutoff = (
	cutoff: number,
	k: GateScaleKey,
	rq: RatingQuantiles | undefined,
): number => {
	const ref = GATE_REF[k];
	const own = rq?.[k];
	if (!ref || !own) {
		return cutoff;
	}
	return valueAt(own, percentileIn(ref, cutoff));
};

// audit L1 2061 (the user): percentiles are read against rotation players, not everyone on a roster or in free agency
// (free agents, about a quarter of the pool, flattered every standing). A rotation player is one of the ROTATION_SIZE
// best players by ovr on a team's roster (tid >= 0): the minutes a team will give, known in every phase (minutes played
// are not, at a preseason). Fewer than `min` such rows (a tiny league): every row.
export const ROTATION_SIZE = 10;
export const rotationOnly = <T extends { tid?: number; ovr?: number }>(
	rows: readonly T[],
	min = 120,
): T[] => {
	const byTeam = new Map<number, T[]>();
	for (const r of rows) {
		if (r.tid !== undefined && r.tid >= 0) {
			const t = byTeam.get(r.tid) ?? [];
			t.push(r);
			byTeam.set(r.tid, t);
		}
	}
	const out: T[] = [];
	for (const t of byTeam.values()) {
		t.sort((a, b) => (b.ovr ?? 0) - (a.ovr ?? 0));
		out.push(...t.slice(0, ROTATION_SIZE));
	}
	return out.length >= min ? out : [...rows];
};
