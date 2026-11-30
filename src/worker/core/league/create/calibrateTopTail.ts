// New random leagues (basketball): the best players of a freshly generated league are matched to a long-running league's (progression
// audit item 1, docs/audit-progression.md). A new league's players are 20 simulated draft classes developed with no injuries, career wear
// or competition for minutes, so its top tail didn't match what the draft and development pipeline keeps up. Before the 2026-11
// development changes the best player started ~86-88 and faded to ~80 over 10-15 seasons ("the league got worse"); with them (realized
// aging targets) a generated league's top 5 come out ~2-7 below the long run instead, so the stars would rise. The top players are moved to
// the steady state's ovr by rank (a quantile map that keeps the order): lowered all the way, raised by at most MAX_RAISE.

import { RATINGS } from "../../../../common/constants.ts";
import { EXPANDED_RATINGS } from "../../../../common/expandedRatings.ts";
import { player } from "../../index.ts";
import type { PlayerWithoutKey } from "../../../../common/types.ts";

// The steady state's best rostered ovrs by rank: mean of seasons 15-29 of 30-season progression-audit runs (population model, newDefaults,
// seeds 1-2, the 2026-11 development). Only these ranks are mapped: below them a new league already matches within a point
export const STEADY_STATE_TOP_OVRS: readonly number[] = [
	84, 80, 77, 75, 74, 73, 72, 71, 70, 70, 69, 68, 68, 68, 67, 67, 67, 66, 66,
	66, 66, 65, 65, 65, 64, 64, 64, 64, 64, 63,
];

// Ovr points a generated player can be raised by (a new league shouldn't invent superstars from role players)
export const MAX_RAISE = 4;

// For measurement scripts (the progression audit measures an uncalibrated new league with enabled = false)
export const calibrateTopTailOptions = { enabled: true };

const NOT_MOVED = new Set(["hgt", "wng"]);

// Move every developed rating (not height or wingspan) one point at a time until his ovr reaches the target
const moveTo = (p: PlayerWithoutKey, target: number) => {
	const r = p.ratings.at(-1) as unknown as Record<string, number>;
	const keys = [...RATINGS, ...EXPANDED_RATINGS].filter(
		(key) => !NOT_MOVED.has(key) && typeof r[key] === "number",
	);
	const step = r.ovr! > target ? -1 : 1;
	for (
		let i = 0;
		i < 30 && (step < 0 ? r.ovr! > target : r.ovr! < target);
		i++
	) {
		for (const key of keys) {
			r[key] = Math.max(0, Math.min(100, r[key]! + step));
		}
		r.ovr = player.ovr(r as any);
	}
};

/**
 * Map the top of a new league's generated players onto STEADY_STATE_TOP_OVRS by rank. Returns how many players were moved. Their pot is
 * recomputed (develop with 0 years); their draft ovr and pot (from their draft year) are kept.
 */
export const calibrateTopTail = async (players: PlayerWithoutKey[]) => {
	if (__SPORT !== "basketball" || !calibrateTopTailOptions.enabled) {
		return 0;
	}
	const sorted = [...players].sort(
		(a, b) => b.ratings.at(-1)!.ovr - a.ratings.at(-1)!.ovr,
	);
	let moved = 0;
	for (const [i, steady] of STEADY_STATE_TOP_OVRS.entries()) {
		const p = sorted[i];
		if (!p) {
			continue;
		}
		const ovr0 = p.ratings.at(-1)!.ovr;
		const target = Math.min(steady, ovr0 + MAX_RAISE);
		if (ovr0 === target) {
			continue;
		}
		moveTo(p, target);
		const { ovr, pot } = p.draft;
		await player.develop(p, 0);
		p.draft.ovr = ovr;
		p.draft.pot = pot;
		moved += 1;
	}
	return moved;
};
