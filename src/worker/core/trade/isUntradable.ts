import { PHASE } from "../../../common/constants.ts";
import { g } from "../../util/index.ts";
import type { PlayerWithoutKey } from "../../../common/types.ts";
import { timeBetweenGames } from "../../../common/timeBetweenGames.ts";
import { getContractSummary } from "../contract/index.ts";
import { featureOn } from "../../util/nativeFeatures.ts";

// Trade Restrictions (League Extras): the last trade that brought him to his current team was this season, in this offseason
// phase. Such a player can't be traded again until the next phase (in season, gamesUntilTradable does it)
export const tradedThisOffseasonPhase = (p: PlayerWithoutKey) => {
	const phase = g.get("phase");
	if (phase >= PHASE.REGULAR_SEASON && phase <= PHASE.PLAYOFFS) {
		return false;
	}
	const last = p.transactions?.at(-1);
	return (
		last?.type === "trade" &&
		last.season === g.get("season") &&
		last.phase === phase
	);
};

// The last trade that brought him to his team was this season, in this phase (AI-to-AI trades don't flip such a player)
export const tradedThisSeasonPhase = (p: PlayerWithoutKey) => {
	const last = p.transactions?.at(-1);
	return (
		last?.type === "trade" &&
		last.season === g.get("season") &&
		last.phase === g.get("phase")
	);
};

// Trade Restrictions: a team can't reacquire a player it traded away within the past year (until the same phase a season
// later). Returns the season and phase the ban ends, or undefined if the team may take him
export const reacquireBanUntil = (p: PlayerWithoutKey, tid: number) => {
	if (!featureOn("tradeRestrictions") || g.get("godMode")) {
		return;
	}
	const season = g.get("season");
	const phase = g.get("phase");
	for (const row of p.transactions ?? []) {
		if (row.type !== "trade" || row.fromTid !== tid) {
			continue;
		}
		const endSeason = row.season + 1;
		if (season < endSeason || (season === endSeason && phase < row.phase)) {
			return { season: endSeason, phase: row.phase };
		}
	}
};

const isUntradable = (
	p: PlayerWithoutKey,
):
	| {
			untradable: false;
			untradableMsg?: string;
	  }
	| {
			untradable: true;
			untradableMsg: string;
	  } => {
	if (!g.get("godMode")) {
		const contract = getContractSummary(p);
		if (
			contract &&
			contract.exp <= g.get("season") &&
			g.get("phase") > PHASE.PLAYOFFS &&
			g.get("phase") < PHASE.FREE_AGENCY
		) {
			// If the season is over, can't trade players whose contracts are expired
			return {
				untradable: true,
				untradableMsg: "Cannot trade expired contracts",
			};
		}

		// Realistic Free Agency: a two-way contract stays with the team that signed it (traded, he was left on the new team's roster
		// with the old team's two-way spot, counted neither against its 15 nor its two-way spots)
		if (p.twoWay) {
			return {
				untradable: true,
				untradableMsg: "Cannot trade a two-way contract",
			};
		}

		if (p.gamesUntilTradable > 0) {
			// Can't trade players who recently were signed or traded
			return {
				untradable: true,
				untradableMsg: `Cannot trade recently-acquired player for ${
					p.gamesUntilTradable
				} more ${timeBetweenGames(p.gamesUntilTradable)}`,
			};
		}

		if (featureOn("tradeRestrictions") && tradedThisOffseasonPhase(p)) {
			return {
				untradable: true,
				untradableMsg:
					"Cannot trade a player acquired in a trade until the next phase",
			};
		}
	}

	return {
		untradable: false,
	};
};

export default isUntradable;
