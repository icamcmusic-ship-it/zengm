// audit L1 2061 (the user): the contradiction lint. A label contradicts his ratings when
//  - a finishing word sits on dnk below the league's 55th percentile;
//  - "2-Way" goes to a guard or wing whose perimeter D (pdef) is below his position group's median;
//  - a rim-protection word goes to a guard;
//  - "Four" goes to someone who is not F or PF;
//  - a trait word rests on a trait he has not shown (a hidden trait not revealed: not among the traits the user sees).
// Run by archetypeLint.test.ts on generated leagues, and at every preseason (archetype.ts updateArchetypesForPreseason),
// where it only logs.
import type { ArchetypeRatings, Pos } from "../types.ts";
import { percentileIn, type RatingQuantiles } from "./gateScale.ts";
import { GATE_REF } from "./gateScale.data.ts";
import { GUARD_POS, RIM_WORDS_RE } from "./nouns.ts";

// (its own list, independent of the engine's word tests: the lint checks the engine)
const LINT_FINISH_RE =
	/Finish|Dunk|Slash|Rim Runner|Rim-Running|Lob|\bRoll\b|Rolling|Backdoor|Cutter|Cutting|Rim Rocker|High Flyer|And-One|Above-the-Rim|Drive & Rise|Bulldozer|Vertical Spacer/;

export const LINT_FINISH_PCT = 0.55;
const TRAIT_WORDS_LINT: [RegExp, string][] = [
	[/Clutch|Closer|Ice-Cold/, "clutch"],
	[/Motor|Relentless|Demon/, "motor"],
	[/Hustl|Energy|Spark Plug|Junkyard|Gritty|Grinder/, "hustle"],
	[/Savvy|Veteran|Old Head/, "veteranSavvy"],
	[/Iron Man|\bIron\b|Durable/, "durability"],
	[/Ruthless/, "competitiveness"],
	[/Versatile/, "defensiveVersatility"],
];
const WING_POS: ReadonlySet<Pos> = new Set(["GF", "SF", "F"]);

export type LintInput = {
	name: string;
	r: ArchetypeRatings;
	pos: Pos;
	// the league's rating tables (norms.nq)
	rq?: RatingQuantiles;
	// the median pdef of his position group (guards PG/G/SG, wings GF/SF/F); absent: the league's median
	pdefMedian?: number;
	// the traits the user can see (visible, or hidden and revealed); undefined: traits are off (no trait word allowed)
	shownTraits?: Record<string, number>;
};
export const labelContradictions = (x: LintInput): string[] => {
	const out: string[] = [];
	const rq = x.rq ?? GATE_REF;
	const { name, r, pos } = x;
	if (LINT_FINISH_RE.test(name) && rq.dnk) {
		if (percentileIn(rq.dnk, r.dnk) < LINT_FINISH_PCT) {
			out.push(`finishing word on dnk ${r.dnk}`);
		}
	}
	if (/2-Way|Two-Way/.test(name) && (GUARD_POS.has(pos) || WING_POS.has(pos))) {
		const pdef = r.pdef ?? r.diq;
		const med =
			x.pdefMedian ??
			(rq.pdef ? rq.pdef[Math.floor(rq.pdef.length / 2)] : undefined);
		if (med !== undefined && pdef < med) {
			out.push(`2-Way on a ${pos} with pdef ${pdef} (median ${med})`);
		}
	}
	if (RIM_WORDS_RE.test(name) && GUARD_POS.has(pos)) {
		out.push(`rim word on a ${pos}`);
	}
	if (/\bFour\b/.test(name) && pos !== "F" && pos !== "PF") {
		out.push(`"Four" on a ${pos}`);
	}
	for (const [re, k] of TRAIT_WORDS_LINT) {
		if (re.test(name) && x.shownTraits?.[k] === undefined) {
			out.push(`trait word on an unshown trait (${k})`);
		}
	}
	return out;
};
// The median of a position group's pdef (or diq without expanded ratings) among rows
export const pdefMedians = (
	rows: readonly { r: ArchetypeRatings; pos: Pos }[],
): Partial<Record<"guard" | "wing", number>> => {
	const med = (xs: number[]) => {
		const s = [...xs].sort((a, b) => a - b);
		return s.length === 0 ? undefined : s[Math.floor(s.length / 2)];
	};
	const g = rows
		.filter((x) => GUARD_POS.has(x.pos))
		.map((x) => x.r.pdef ?? x.r.diq);
	const w = rows
		.filter((x) => WING_POS.has(x.pos))
		.map((x) => x.r.pdef ?? x.r.diq);
	const out: Partial<Record<"guard" | "wing", number>> = {};
	const mg = med(g);
	const mw = med(w);
	if (mg !== undefined) out.guard = mg;
	if (mw !== undefined) out.wing = mw;
	return out;
};
