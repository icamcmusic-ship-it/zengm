import { addSimFatigue, type SimFatigue } from "../frontOffice/index.ts";
import { g, local } from "../../util/index.ts";
import type { Player } from "../../../common/types.ts";
import {
	BACK_TO_BACK_ENDURANCE,
	getInjuryRiskFactor,
	getLateSeasonRest,
	getRestrictionFactor,
	isBackToBack,
	isInjuryDepthEnabled,
	shouldRest,
} from "../player/injuryDepth.ts";

// The injuryDepth setting's effects on a team loaded for the game sim (see player/injuryDepth.ts). Mutates the processTeam output.
export const applyInjuryDepth = (
	t: {
		id: number;
		player: {
			id: number;
			injured: boolean;
			ptModifier: number;
			compositeRating: Record<string, number>;
			injuryRiskFactor?: number;
			rested?: boolean;
			traitEffects?: { backToBackEnduranceMult: number };
		}[];
		foTravelScale?: number;
		foFatigue?: SimFatigue;
	},
	teamInput: { tid: number; loadManagement?: boolean },
	teamSeason: Parameters<typeof getLateSeasonRest>[0] & {
		lastGameDay?: number;
	},
	players: Player[],
) => {
	if (!isInjuryDepthEnabled() || t.id < 0) {
		return;
	}

	const backToBack = isBackToBack(teamSeason.lastGameDay);
	// Late-season rest for a team with nothing left to play for (clinched the #1 seed, or eliminated)
	const lateSeason = getLateSeasonRest(teamSeason);
	const playersByPid = new Map(players.map((p) => [p.pid, p]));

	const aiControlled =
		!g.get("userTids").includes(t.id) ||
		g.get("spectator") ||
		local.autoPlayUntil !== undefined;

	const userTeam = g.get("userTids").includes(t.id);

	let numHealthy = t.player.filter((p2) => !p2.injured).length;
	const rankByPid = new Map(
		players
			.filter((p) => p.injury.gamesRemaining === 0)
			.sort((a, b) => b.valueNoPot - a.valueNoPot)
			.map((p, i) => [p.pid, i]),
	);

	for (const p2 of t.player) {
		const p = playersByPid.get(p2.id);
		if (!p) {
			continue;
		}

		p2.injuryRiskFactor = getInjuryRiskFactor(p, backToBack);

		if (p2.injured) {
			continue;
		}

		if (backToBack || lateSeason) {
			const rest = shouldRest({
				// The per-player flag is the user's: on an AI team it's ignored (one set before a trade or release in an older league)
				p: userTeam ? p : { ...p, loadManagement: undefined },
				age: g.get("season") - p.born.year,
				teamLoadManagement: teamInput.loadManagement,
				aiControlled,
				numHealthy,
				rank: rankByPid.get(p.pid) ?? 99,
				backToBack,
				lateSeason,
			});
			if (rest) {
				p2.injured = true;
				p2.rested = true;
				// (for the play-by-play's tip-off: "X is getting the night off"; wording only)
				const pr = (p2 as { pbpRatings?: Record<string, number> }).pbpRatings;
				if (pr) {
					pr.rst = 1;
				}
				numHealthy -= 1;
				continue;
			}
		}

		if (backToBack) {
			if (p2.compositeRating.endurance !== undefined) {
				p2.compositeRating.endurance *=
					// Front Office Budget: Travel & Sports Science scales the penalty (undefined when off)
					(t.foTravelScale === undefined
						? BACK_TO_BACK_ENDURANCE
						: 1 - (1 - BACK_TO_BACK_ENDURANCE) * t.foTravelScale) *
					// Player traits (motor), 1 with the setting off
					(p2.traitEffects?.backToBackEnduranceMult ?? 1);
			}
		}

		p2.ptModifier *= getRestrictionFactor(p.health);
	}

	if (backToBack && t.foTravelScale !== undefined) {
		addSimFatigue(t, BACK_TO_BACK_ENDURANCE, t.foTravelScale);
	}
};
