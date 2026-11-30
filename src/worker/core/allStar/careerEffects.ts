// All-Star selections in a career (allStarCareerEffects, basketball; docs/allstar-ideas.md Applied): small, bounded effects
//  - contract asks (genContract): +3% per All-Star selection in the last 3 seasons, at most +8%;
//  - the AI's trade value (ValueChangeCalculator): +2% per selection in the last 3 seasons, at most +5% (positive values only);
//  - mood (moodComponents "allStar"): +1 this season for an All-Star (+0.5 more for a first selection on a rookie contract), -1.5
//    for a snub (allStars.snubs), nothing otherwise.
// Off: every factor is exactly 1 and the mood component 0, so nothing changes.
import type { AllStars, Player } from "../../../common/types.ts";
import { g } from "../../util/index.ts";

export const CAREER_EFFECTS = {
	recentSeasons: 3,
	contractPer: 0.03,
	contractMax: 0.08,
	tradePer: 0.02,
	tradeMax: 0.05,
	moodSelected: 1,
	moodFirstRookie: 0.5,
	moodSnubbed: -1.5,
};

export const careerEffectsOn = () =>
	__SPORT === "basketball" && !!g.get("allStarCareerEffects");

// All-Star selections in the last few seasons (this one included)
export const recentAllStars = (
	p: Pick<Player, "awards">,
	season: number = g.get("season"),
) =>
	p.awards.filter(
		(a) =>
			a.type === "All-Star" &&
			a.season > season - CAREER_EFFECTS.recentSeasons &&
			a.season <= season,
	).length;

export const allStarContractFactor = (p: Pick<Player, "awards">) => {
	if (!careerEffectsOn() || !Array.isArray(p.awards)) {
		return 1;
	}
	return (
		1 +
		Math.min(
			CAREER_EFFECTS.contractMax,
			CAREER_EFFECTS.contractPer * recentAllStars(p),
		)
	);
};

export const allStarTradeFactor = (p: Pick<Player, "awards">) => {
	if (!careerEffectsOn() || !Array.isArray(p.awards)) {
		return 1;
	}
	return (
		1 +
		Math.min(
			CAREER_EFFECTS.tradeMax,
			CAREER_EFFECTS.tradePer * recentAllStars(p),
		)
	);
};

// The mood component for this season's All-Star selection or snub
export const allStarMood = (
	p: Pick<Player, "pid" | "awards" | "contracts">,
	allStars: AllStars | undefined,
	season: number,
) => {
	if (!careerEffectsOn()) {
		return 0;
	}
	const selections = p.awards.filter((a) => a.type === "All-Star");
	if (selections.some((a) => a.season === season)) {
		const first = selections.length === 1;
		return (
			CAREER_EFFECTS.moodSelected +
			(first && p.contracts.at(-1)?.type === "rookie"
				? CAREER_EFFECTS.moodFirstRookie
				: 0)
		);
	}
	if (allStars?.snubs?.some((s) => s.pid === p.pid)) {
		return CAREER_EFFECTS.moodSnubbed;
	}
	return 0;
};
