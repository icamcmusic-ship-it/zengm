// audit L1 2061 (the user): the contradiction lint. A label contradicts his ratings when
//  - a finishing word sits on dnk below the league's 55th percentile;
//  - "2-Way" goes to a guard or wing whose perimeter D (pdef) is below his position group's median;
//  - a rim-protection word goes to a guard;
//  - "Four" goes to someone who is not F or PF;
//  - a trait word rests on a trait he has not shown (a hidden trait not revealed: not among the traits the user sees);
// archetype review 2082:
//  - a handle word ("Ball Handler", "Shifty", ...) sits on a dribble rating (or handle sub) below the league's 35th;
//  - a stopper word ("Point-of-Attack Stopper", "Lockdown", ...) sits on a pdef below the league's 40th;
//  - a word that says he gets somewhere fast or high (Downhill, Cutter, Roll, Lob, Rim Runner, Relocation, ...) sits on speed
//    and leaping both below the league's 40th;
//  - "Sniper" sits on a 3PT rating below 85 (an elite word names its own skill's elite tier).
// review 2050 (ExportPlayers2): a steals word on Steals under 60, a perimeter-defense word on a guard or wing with pdef under 55,
// 2-Way with pdef (idef for a big) under 65, a mobility word on lateral and straight-line speed both under the 30th, "Wing" on
// a big, "Two Guard" on a PG, a bare position word.
// Run by archetypeLint.test.ts on generated leagues, and at every preseason (archetype.ts updateArchetypesForPreseason),
// where it only logs.
import type { ArchetypeRatings, Pos } from "../types.ts";
import { percentileIn, type RatingQuantiles } from "./gateScale.ts";
import { GATE_REF } from "./gateScale.data.ts";
import { GUARD_POS, RIM_WORDS_RE } from "./nouns.ts";
import { SUB_INDEX } from "../../subRatings.ts";

// (its own list, independent of the engine's word tests: the lint checks the engine)
const LINT_FINISH_RE =
	/Finish|Dunk|Slash|Rim Runner|Rim-Running|Lob|\bRoll\b|Rolling|Backdoor|Cutter|Cutting|Rim Rocker|High Flyer|And-One|Above-the-Rim|Drive & Rise|Bulldozer|Vertical Spacer/;

export const LINT_FINISH_PCT = 0.55;
const LINT_HANDLE_RE = /Ball Handler|\bHandler\b|Shifty|Ball-Handling|Dribble/;
export const LINT_HANDLE_PCT = 0.35;
const LINT_STOPPER_RE = /Stopper|Lockdown|Point-of-Attack|Perimeter Defender/;
const LINT_ATHLETIC_RE =
	/Downhill|Cutter|\bRoll\b|Rolling|Roll Man|Lob|Rim Runner|Rim-Running|Rim Rocker|Rim-Rocking|Relocation|Movement/;
export const LINT_ATHLETIC_PCT = 0.4;
export const LINT_STOPPER_PCT = 0.4;
// (a sub-rating of 0 is missing)
const subOf = (r: ArchetypeRatings, k: string): number | undefined => {
	const i = SUB_INDEX[k];
	const v = i === undefined ? undefined : r.sub?.[i];
	return typeof v === "number" && v > 0 ? v : undefined;
};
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
const BIG_POS: ReadonlySet<Pos> = new Set(["PF", "FC", "C"]);
// review 2050 (ExportPlayers2): a steals word on a Steals rating (sub, or diq) under 60; a perimeter-defense word on a guard or
// wing with pdef under 55; 2-Way with pdef (guards, wings) or idef (bigs) under 65; a mobility word (switch, roam, stop, hawk,
// cut, attack, run) on lateral quickness and straight-line speed both under the league's 30th (of spd); "Wing" on a big; "Two
// Guard" on a PG; a bare position word
const LINT_STEAL_RE = /Ball Hawk|Ball-Hawk|Interceptor|Pick-Pocket|Pickpocket/;
export const LINT_STEAL_MIN = 60;
const LINT_PERIM_DEF_RE =
	/Stopper|Lockdown|Perimeter Defender|Positional Defender|3 & D|3-and-D|Point-of-Attack|Ball Hawk|Ball-Hawk/;
export const LINT_DEF_PDEF = 55;
export const LINT_TWO_WAY_MIN = 65;
const LINT_MOBILITY_RE =
	/Switch|Roaming|Roamer|Stopper|Attacker|Ball Hawk|Ball-Hawk|Cutter|Rim Runner|Rim-Running/;
export const LINT_MOBILITY_PCT = 0.3;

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
	if (LINT_HANDLE_RE.test(name) && rq.drb) {
		const v = Math.max(r.drb, subOf(r, "hnd") ?? 0);
		if (percentileIn(rq.drb, v) < LINT_HANDLE_PCT) {
			out.push(`handle word on drb ${r.drb}`);
		}
	}
	if (LINT_STOPPER_RE.test(name)) {
		const pdef = r.pdef ?? r.diq;
		const t = r.pdef !== undefined ? rq.pdef : rq.diq;
		if (t && percentileIn(t, pdef) < LINT_STOPPER_PCT) {
			out.push(`stopper word with pdef ${pdef}`);
		}
	}
	if (LINT_ATHLETIC_RE.test(name) && rq.spd && rq.jmp) {
		const leap = Math.max(r.jmp, subOf(r, "mxv") ?? 0);
		if (
			percentileIn(rq.spd, r.spd) < LINT_ATHLETIC_PCT &&
			percentileIn(rq.jmp, leap) < LINT_ATHLETIC_PCT
		) {
			out.push(`athletic word on spd ${r.spd}, leaping ${leap}`);
		}
	}
	if (/Sniper/.test(name) && r.tp < 85) {
		out.push(`Sniper on tp ${r.tp}`);
	}
	if (RIM_WORDS_RE.test(name) && GUARD_POS.has(pos)) {
		out.push(`rim word on a ${pos}`);
	}
	if (/\bFour\b/.test(name) && pos !== "F" && pos !== "PF") {
		out.push(`"Four" on a ${pos}`);
	}
	// review 2050 (ExportPlayers2)
	if (LINT_STEAL_RE.test(name)) {
		const stl = subOf(r, "stl") ?? r.diq;
		if (stl < LINT_STEAL_MIN) {
			out.push(`steals word on steals ${stl}`);
		}
	}
	if (
		LINT_PERIM_DEF_RE.test(name) &&
		!BIG_POS.has(pos) &&
		(r.pdef ?? r.diq) < LINT_DEF_PDEF
	) {
		out.push(`defensive word on a ${pos} with pdef ${r.pdef ?? r.diq}`);
	}
	if (/2-Way|Two-Way/.test(name)) {
		const d = BIG_POS.has(pos) ? (r.idef ?? r.diq) : (r.pdef ?? r.diq);
		if (d < LINT_TWO_WAY_MIN) {
			out.push(
				`2-Way on a ${pos} with ${BIG_POS.has(pos) ? "idef" : "pdef"} ${d}`,
			);
		}
	}
	if (LINT_MOBILITY_RE.test(name) && rq.spd) {
		const feet = Math.max(subOf(r, "lat") ?? r.spd, subOf(r, "sls") ?? r.spd);
		if (percentileIn(rq.spd, feet) < LINT_MOBILITY_PCT) {
			out.push(`mobility word on lateral/straight-line ${feet}`);
		}
	}
	if (/\bWing\b/.test(name) && BIG_POS.has(pos)) {
		out.push(`"Wing" on a ${pos}`);
	}
	if (/\bTwo Guard\b/.test(name) && pos === "PG") {
		out.push(`"Two Guard" on a PG`);
	}
	if (/^(Point|Guard|Wing|Forward|Big|Center)$/.test(name)) {
		out.push(`a bare position word`);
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
