// Realistic Free Agency (League Extras: featureFaRealism, basketball). The switches and the rules shared by free agency, re-signing,
// negotiation and the Cap Sheet: Bird rights and cap holds, tiered max contracts, contract length by age, the demand floor and
// agents. See docs/native-features.md and docs/audit-free-agency.md ("Applied").
import { PHASE, PLAYER } from "../../../common/constants.ts";
import {
	AGENT_STYLES,
	BIRD_TIERS,
	getAgentStyleForPid,
	getBirdTierFromSeasons,
	getMaxTierIndex,
	MAX_TIERS,
	maxYearsForAge,
	type AgentStyle,
	type BirdTier,
} from "../../../common/faRealism.ts";
import { getProStats } from "../../../common/preDraft.ts";
import type {
	Player,
	PlayerAward,
	PlayerWithoutKey,
} from "../../../common/types.ts";
import g from "../../util/g.ts";
import { roundContract as roundContractRaw } from "../../../common/roundContract.ts";

const helpers = {
	roundContract: (amount: number) =>
		roundContractRaw(amount, g.get("minContract")),
	bound: (x: number, min: number, max: number) =>
		Math.min(max, Math.max(min, x)),
};
import { featureOn, featureOption } from "../../util/nativeFeatures.ts";
import {
	getCurrentContract,
	getNearestContractAmount,
} from "../../../common/contracts.ts";

export const faRealismOn = () =>
	__SPORT === "basketball" && featureOn("faRealism");

const option = (key: Parameters<typeof featureOption>[0]) =>
	faRealismOn() && featureOption<boolean>(key) === true;

// Cap holds and Bird tiers only mean something with a soft cap
export const capHoldsOn = () =>
	option("faCapHolds") && g.get("salaryCapType") === "soft";
export const rfaOn = () => option("faRfa");
export const tieredMaxOn = () =>
	option("faTieredMax") && g.get("maxContract") > g.get("minContract");
export const twoWayOn = () =>
	option("faTwoWay") && featureOption<number>("faTwoWaySlots") > 0;
export const buyoutsOn = () => option("faBuyouts");
export const agentsOn = () => option("faAgents");
export const offersOn = () => option("faOffers");

export const getTwoWaySlots = () =>
	twoWayOn() ? featureOption<number>("faTwoWaySlots") : 0;

export const getAgentStyle = (p: { pid?: number }): AgentStyle =>
	agentsOn() ? getAgentStyleForPid(p.pid) : "balanced";
export const getAgentInfo = (p: { pid?: number }) =>
	AGENT_STYLES[getAgentStyle(p)];

// Contract length cap by age (applies to demands and every AI contract with the setting on)
export const capYearsForAge = (
	p: Pick<PlayerWithoutKey, "born">,
	years: number,
	// Season the age is counted at (default: the current one)
	season: number = g.get("season"),
) => {
	if (!faRealismOn()) {
		return years;
	}
	return Math.max(
		g.get("minContractLength"),
		Math.min(years, maxYearsForAge(season - p.born.year)),
	);
};

// Seasons in the league: regular seasons he played for a team
export const getYearsOfService = (
	p: Pick<Player, "stats" | "draft"> & Partial<Pick<Player, "born">>,
) => {
	const seasons = new Set<number>();
	for (const row of getProStats(p as any) as any[]) {
		if (!row.playoffs && row.tid >= 0 && (row as any).gp > 0) {
			seasons.add(row.season);
		}
	}
	// A player who was already in the league when it started (a random or real players league) has no stats for those seasons:
	// count the seasons since he was drafted (or turned 20) before the league's first season
	const startingSeason = g.get("startingSeason");
	const firstSeason = Math.max(
		p.draft.year + 1,
		p.born ? p.born.year + 20 : -Infinity,
	);
	const before =
		Number.isFinite(firstSeason) && firstSeason < startingSeason
			? startingSeason - firstSeason
			: 0;
	return seasons.size + before;
};

const awardKind = (a: PlayerAward) => {
	const name = a.type ?? a.name ?? "";
	if (a.type === undefined) {
		if (a.numTeams !== undefined) {
			return /All-League/.test(name) && !/Defens/.test(name)
				? "allLeague"
				: undefined;
		}
		if (a.rank !== 1) {
			return;
		}
		if (a.actAs === "mvp") {
			return "mvp";
		}
	}
	if (/Most Valuable Player/.test(name) && !/Finals|Playoff/.test(name)) {
		return "mvp";
	}
	if (/Defensive Player of the Year/.test(name)) {
		return "dpoy";
	}
	if (/All-League/.test(name) && !/Defens/.test(name)) {
		return "allLeague";
	}
};

// Supermax / Rose rule honors: All-League (any team) or DPOY in the last completed season or 2 of the last 3, or MVP in the last 3
export const hasSupermaxHonors = (p: Pick<Player, "awards">) => {
	const lastSeason =
		g.get("phase") > PHASE.PLAYOFFS ? g.get("season") : g.get("season") - 1;
	let recent = 0;
	let lastYear = false;
	for (const a of p.awards) {
		if (a.season > lastSeason || a.season < lastSeason - 2) {
			continue;
		}
		const kind = awardKind(a);
		if (kind === "mvp") {
			return true;
		}
		if (kind === "allLeague" || kind === "dpoy") {
			recent += 1;
			if (a.season === lastSeason) {
				lastYear = true;
			}
		}
	}
	return lastYear || recent >= 2;
};

// The most a player can be paid. With tiered max, by seasons in the league; re-signing or extending with his own team after
// honors (supermax, or the Rose rule for a player on his rookie deal) moves him up a tier.
export const getPlayerMaxContract = (
	p: Pick<Player, "stats" | "draft" | "awards" | "tid" | "born">,
	ownTeam: boolean = false,
) => {
	const maxContract = g.get("maxContract");
	if (!tieredMaxOn()) {
		return maxContract;
	}
	const info = getMaxTierInfo(p, ownTeam);
	return info.amount;
};

export const getMaxTierInfo = (
	p: Pick<Player, "stats" | "draft" | "awards" | "born">,
	ownTeam: boolean,
) => {
	const service = getYearsOfService(p);
	let index = getMaxTierIndex(service);
	const supermax =
		ownTeam && index < MAX_TIERS.length - 1 && hasSupermaxHonors(p);
	if (supermax) {
		index += 1;
	}
	const minContract = g.get("minContract");
	return {
		service,
		tier: index,
		supermax,
		amount: Math.max(
			minContract,
			helpers.roundContract(g.get("maxContract") * MAX_TIERS[index]!.share),
		),
	};
};

// Seasons with his current team since he joined it as a free agent or a draft pick (trades keep Bird rights). During the regular
// season the current season counts.
export const getSeasonsWithTeam = (
	p: Pick<Player, "transactions" | "stats" | "tid" | "draft">,
	tid: number = p.tid,
) => {
	const season = g.get("season");
	const transactions = p.transactions ?? [];
	for (let i = transactions.length - 1; i >= 0; i--) {
		const tr = transactions[i]!;
		if (tr.type === "trade") {
			continue;
		}
		// (if he joined some other team this way and came here by trade, the Bird rights came with him)
		return Math.max(
			0,
			season - tr.season + (tr.phase <= PHASE.PLAYOFFS ? 1 : 0),
		);
	}
	// No transactions (league files, random players in a new league, old leagues): consecutive regular seasons with this team, most
	// recent first. With no history at all he's treated as a long-time member of the team (Bird rights), like a real league's
	// players would be
	let count = 0;
	const rows = (getProStats(p as any) as any[]).filter((row) => !row.playoffs);
	const seasonsHere = new Set(
		rows.filter((row) => row.tid === tid).map((row) => row.season),
	);
	const lastSeason = rows.at(-1)?.season ?? season;
	for (let s = lastSeason; seasonsHere.has(s); s--) {
		count += 1;
	}
	if (rows.every((row) => row.tid === tid)) {
		return Math.max(count, BIRD_TIERS.full.minSeasons);
	}
	return count;
};

export const getBirdTier = (
	p: Pick<Player, "transactions" | "stats" | "tid" | "draft">,
	tid: number = p.tid,
): BirdTier => getBirdTierFromSeasons(getSeasonsWithTeam(p, tid));

// His salary in his last season (for Bird limits and cap holds)
export const getPriorSalary = (p: Pick<Player, "contracts" | "tid">) => {
	const contract = getCurrentContract(p as any) ?? p.contracts.at(-1);
	if (!contract) {
		return g.get("minContract");
	}
	return getNearestContractAmount(
		contract,
		contract.start + contract.amounts.length - 1,
	);
};

// A rough league average salary, for Early Bird limits (the NBA uses 105% of the average salary)
const averageSalary = () => 0.08 * g.get("salaryCap");

// The most his team can pay him in the first season when re-signing him over the cap
export const getBirdLimit = (
	bird: BirdTier,
	priorSalary: number,
	playerMax: number,
) => {
	const minContract = g.get("minContract");
	let limit;
	if (bird === "full") {
		limit = playerMax;
	} else if (bird === "early") {
		limit = Math.max(1.75 * priorSalary, 1.05 * averageSalary());
	} else {
		limit = Math.max(1.2 * priorSalary, 1.2 * minContract);
	}
	return Math.min(
		playerMax,
		Math.max(minContract, helpers.roundContract(limit)),
	);
};

export const getCapHoldAmount = (
	bird: BirdTier,
	priorSalary: number,
	playerMax: number,
	rookieScale: boolean,
) => {
	const factor = rookieScale ? 2.5 : BIRD_TIERS[bird].holdFactor;
	return helpers.bound(
		helpers.roundContract(priorSalary * factor),
		g.get("minContract"),
		playerMax,
	);
};

// Holds count during the re-signing phase and free agency, for the league year they were set for
export const capHoldCounts = (
	p: Pick<Player, "capHold" | "tid">,
	tid: number,
) => {
	const phase = g.get("phase");
	return (
		p.capHold !== undefined &&
		p.capHold.tid === tid &&
		p.tid === PLAYER.FREE_AGENT &&
		(phase === PHASE.RESIGN_PLAYERS || phase === PHASE.FREE_AGENCY) &&
		p.capHold.season === g.get("season") + 1
	);
};

// Rank-based demand floor: the league's best players ask for (close to) their max, so star salaries don't deflate as ratings drift
// and payrolls pile up just over the cap. Share of his max, by league-wide rank by value (0 = best)
export const VALUE_FLOOR = [
	{ rank: 10, share: 1 },
	{ rank: 30, share: 0.85 },
	{ rank: 60, share: 0.55 },
	{ rank: 100, share: 0.3 },
	{ rank: 150, share: 0.15 },
] as const;

export const getValueFloorShare = (rank: number) => {
	for (const row of VALUE_FLOOR) {
		if (rank < row.rank) {
			return row.share;
		}
	}
	return 0;
};
