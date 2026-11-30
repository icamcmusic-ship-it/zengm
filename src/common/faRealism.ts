// Realistic Free Agency (League Extras, basketball): the parts shared by the worker and the UI. See docs/native-features.md.

// Agent personalities (option faAgents): a hidden trait of every player's agent, from his pid (no stored field, so every league
// has it). Hard-liners ask a bit more, come down slowly and wait for more offers; quick closers take the first fair offer.
export type AgentStyle = "hardliner" | "balanced" | "quickClose";

export const AGENT_STYLES: Record<
	AgentStyle,
	{
		name: string;
		description: string;
		// His opening ask, times this
		askMult: number;
		// How fast an unwanted ask comes down, times the normal speed
		decayMult: number;
		// The share of his ask an offer must reach on his first day on the market, the lowest it gets, and how much it drops a day
		acceptStart: number;
		acceptFloor: number;
		acceptPerDay: number;
		// A top free agent waits this many days for more offers before taking one (unless 2+ teams already bid)
		waitDays: number;
	}
> = {
	hardliner: {
		name: "Hard-liner",
		description:
			"His agent holds out for the best deal: a higher ask, slow to come down, waits for more offers.",
		askMult: 1.05,
		decayMult: 0.5,
		acceptStart: 1,
		acceptFloor: 0.92,
		acceptPerDay: 0.004,
		waitDays: 3,
	},
	balanced: {
		name: "Balanced",
		description: "His agent takes a fair offer after shopping around a little.",
		askMult: 1,
		decayMult: 1,
		acceptStart: 0.97,
		acceptFloor: 0.86,
		acceptPerDay: 0.008,
		waitDays: 1,
	},
	quickClose: {
		name: "Quick closer",
		description:
			"His agent wants a deal done: a slightly lower ask, comes down fast, takes the first fair offer.",
		askMult: 0.97,
		decayMult: 1.4,
		acceptStart: 0.93,
		acceptFloor: 0.8,
		acceptPerDay: 0.012,
		waitDays: 0,
	},
};

// 25% hard-liners, 50% balanced, 25% quick closers, fixed per player
export const getAgentStyleForPid = (pid: number | undefined): AgentStyle => {
	// Knuth's multiplicative hash, so neighboring pids aren't the same style
	const x = (((pid ?? 0) + 1) * 2654435761) % 4294967296;
	const r = (x >>> 8) % 100;
	return r < 25 ? "hardliner" : r < 75 ? "balanced" : "quickClose";
};

// Share of his ask he takes from the best offer, after days on the market
export const getAcceptShare = (style: AgentStyle, days: number) => {
	const info = AGENT_STYLES[style];
	return Math.max(
		info.acceptFloor,
		info.acceptStart - info.acceptPerDay * Math.max(0, days),
	);
};

// Bird rights (option faCapHolds): what a team can pay its own free agent over the cap, from seasons with the team (trades keep them)
export type BirdTier = "full" | "early" | "non";

export const BIRD_TIERS: Record<
	BirdTier,
	{ name: string; short: string; minSeasons: number; holdFactor: number }
> = {
	full: { name: "Full Bird", short: "Bird", minSeasons: 3, holdFactor: 1.5 },
	early: {
		name: "Early Bird",
		short: "Early Bird",
		minSeasons: 2,
		holdFactor: 1.3,
	},
	non: { name: "Non-Bird", short: "Non-Bird", minSeasons: 0, holdFactor: 1.2 },
};

export const getBirdTierFromSeasons = (seasons: number): BirdTier =>
	seasons >= BIRD_TIERS.full.minSeasons
		? "full"
		: seasons >= BIRD_TIERS.early.minSeasons
			? "early"
			: "non";

// Longest contract a player of this age gets or asks for (the NBA's big veteran deals are mostly 2-3 years; no 5-year deal at 37)
export const maxYearsForAge = (age: number) =>
	age <= 29 ? 5 : age <= 31 ? 4 : age <= 33 ? 3 : age <= 35 ? 2 : 1;

// Tiered max (option faTieredMax): share of the league's max contract by seasons in the league
export const MAX_TIERS = [
	{ minService: 0, share: 0.75, name: "0-6 seasons" },
	{ minService: 7, share: 0.9, name: "7-9 seasons" },
	{ minService: 10, share: 1, name: "10+ seasons" },
] as const;

export const getMaxTierIndex = (service: number) => {
	let index = 0;
	for (const [i, tier] of MAX_TIERS.entries()) {
		if (service >= tier.minService) {
			index = i;
		}
	}
	return index;
};

// Two-way contracts (option faTwoWay): who can sign one
export const TWO_WAY_MAX_AGE = 25;
export const TWO_WAY_MAX_SERVICE = 3;
