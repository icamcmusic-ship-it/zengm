// AI Untouchables (League Extras): each AI team marks up to two franchise players it won't trade unless overwhelmed. Pure, so
// the trade AI (ValueChangeCalculator), the Trade page, the Trade Market and the Trade Value Chart all agree on who and why.

// Value multiplier on an untouchable player the AI team would give up. Trade value goes with value^7 in basketball, so this asks
// about twice his usual trade value
export const UNTOUCHABLE_VALUE_FACTOR = 1.1;

// The best player on a contender this good and young enough is its franchise player
export const UNTOUCHABLE_FRANCHISE_VALUE = 63;
export const UNTOUCHABLE_FRANCHISE_MAX_AGE = 28;

// A young player this good is a star the team is building around, on any team
export const UNTOUCHABLE_YOUNG_VALUE = 60;
export const UNTOUCHABLE_YOUNG_MAX_AGE = 24;

export const MAX_UNTOUCHABLES = 2;

export const getUntouchables = (
	players: { pid: number; value: number; age: number }[],
	strategy: "contending" | "rebuilding" | undefined,
) => {
	const reasons = new Map<number, string>();
	const sorted = players.toSorted((a, b) => b.value - a.value);
	const best = sorted[0];
	if (
		best &&
		strategy === "contending" &&
		best.value >= UNTOUCHABLE_FRANCHISE_VALUE &&
		best.age <= UNTOUCHABLE_FRANCHISE_MAX_AGE
	) {
		reasons.set(best.pid, "Franchise player of a contender");
	}
	for (const p of sorted) {
		if (reasons.size >= MAX_UNTOUCHABLES) {
			break;
		}
		if (
			!reasons.has(p.pid) &&
			p.age <= UNTOUCHABLE_YOUNG_MAX_AGE &&
			p.value >= UNTOUCHABLE_YOUNG_VALUE
		) {
			reasons.set(p.pid, "Young star they're building around");
		}
	}
	return reasons;
};
