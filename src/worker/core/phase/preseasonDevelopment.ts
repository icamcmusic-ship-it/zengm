// A season of development for every player in the preseason (basketball's extras: mentoring, Player Traits' work ethic and aging curve,
// Career Aging, Coaching Staff Depth's plans and the head coach's philosophy), shared by newPhasePreseason and the rating-inflation
// population model (src/test/ratingInflation/popModel.ts), so the long-run checks run exactly the game's development (progression audit
// item 3, docs/audit-progression.md).

import {
	type CareerAgingDev,
	getCareerAgingDevelopment,
	mergeCareerAging,
} from "../player/careerAging.ts";
import { prepareDevelopment } from "../staffDepth/coaching.ts";
import type { TraitDevelopment } from "../../../common/playerTraits/development.ts";
import { player } from "../index.ts";
import * as staff from "../staff/index.ts";
import { g, helpers } from "../../util/index.ts";
import type { Player } from "../../../common/types.ts";

export type PreseasonDevelopment = {
	// One season of development of one player (his new ratings row must already be added), with his team's coaching level
	develop: (p: Player, coachingLevel: number | undefined) => Promise<void>;
	// After every player developed and got his new value (Coaching Staff Depth's bookkeeping)
	finish: (players: Player[]) => Promise<void>;
	traitDevelopment: Map<number, TraitDevelopment>;
};

/**
 * Prepare this preseason's development. players: everyone developing (ratings still last season's), for the league centering of each part.
 * Extra players (draft-and-stash) can be included for the centering of work ethic and get a plan too.
 */
export const preparePreseasonDevelopment = async (
	players: Player[],
	newSeason: number,
): Promise<PreseasonDevelopment> => {
	const basketball = __SPORT === "basketball";

	// Player traits: mentoring of young players by savvy veteran teammates (empty map when the setting is off)
	const mentorBonuses = basketball
		? player.getMentorBonuses(players as any, newSeason)
		: new Map<number, number>();

	// Player traits: work ethic and aging curve, centered on the league (empty map when the setting is off)
	const traitDevelopment = basketball
		? player.getTraitDevelopment(players as any, newSeason)
		: new Map<number, TraitDevelopment>();

	// Career Aging: wear and tear, style, reinvention, past 39, injury recovery, young players' minutes (empty map when the setting is off)
	const careerAging = basketball
		? getCareerAgingDevelopment(players as any, newSeason)
		: new Map<number, CareerAgingDev>();

	// Coaching Staff Depth: development plans, shooting coach and strength & conditioning (undefined when off)
	const depthDev = basketball
		? await prepareDevelopment(newSeason, players as any)
		: undefined;

	// Coaching systems: the head coach's philosophy (development coaches help young players, win-now coaches veterans)
	const headProfiles = await staff.getHeadProfiles();
	const philosophyMean = staff.philosophyLeagueMean(headProfiles);

	return {
		traitDevelopment,
		develop: async (p, coachingLevel) => {
			const mentorBonus = mentorBonuses.get(p.pid);
			await player.develop(
				p,
				1,
				false,
				headProfiles.has(p.tid) && coachingLevel !== undefined
					? helpers.bound(
							coachingLevel +
								staff.philosophyLevelDelta(
									headProfiles.get(p.tid)!,
									newSeason - p.born.year,
									philosophyMean,
								),
							1,
							100,
						)
					: coachingLevel,
				false,
				mentorBonus === undefined
					? undefined
					: {
							bonus: mentorBonus,
							seed: `mentor|${g.get("playerTraitsSeed") ?? 0}|${p.pid}|${newSeason}`,
						},
				mergeCareerAging(
					depthDev
						? depthDev.devFor(p as any, traitDevelopment.get(p.pid))
						: traitDevelopment.get(p.pid),
					careerAging.get(p.pid),
				),
			);
			player.developTraits(p as any, newSeason);
		},
		finish: async (players2) => {
			await depthDev?.finish(players2 as any);
		},
	};
};
