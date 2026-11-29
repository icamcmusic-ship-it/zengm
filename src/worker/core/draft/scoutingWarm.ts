// Background warm-up for Draft Scouting (run after the prospects' archetypes, see player/archetype.ts warmProspectArchetypes): the
// pieces of a prospect's row that are worked out once and kept, so the first visit doesn't wait for them. Every one of them is a
// pure function of what it reads and is kept under all of it, so this never changes what the page shows: the seeded trait-scouting
// draws (common/playerTraits/scouting.ts), the live 2K badge tiers of his ratings as scouted (player/tieredBadges.ts) and his
// closest real seasons (realComps.ts).
import { PHASE, PLAYER } from "../../../common/constants.ts";
import type { Player } from "../../../common/types.ts";
import { last } from "../../../common/utils.ts";
import { idb } from "../../db/index.ts";
import { g } from "../../util/index.ts";
import {
	getTraitViewContext,
	getTraitsForView,
} from "../../util/playerTraitsView.ts";
import { getSkillBadgesForRow } from "../player/format.ts";
import { warmRealComps } from "./realComps.ts";

export const warmDraftScouting = async (
	stop: () => boolean,
	pause: () => Promise<unknown>,
) => {
	if (__SPORT !== "basketball" || g.get("phase") === PHASE.FANTASY_DRAFT) {
		return;
	}
	// The same prospects in the same order as Draft Scouting (views/draftScouting.ts), the nearest class first
	const seasonOffset = g.get("phase") >= PHASE.RESIGN_PLAYERS ? 1 : 0;
	const firstSeason = g.get("season") + seasonOffset;
	const players = (
		await idb.cache.players.indexGetAll("playersByDraftYearRetiredYear", [
			[firstSeason],
			[Infinity, Infinity],
		])
	).filter((p) => p.tid === PLAYER.UNDRAFTED);
	const byYear = new Map<number, Player[]>();
	for (const p of players) {
		const list = byYear.get(p.draft.year) ?? [];
		list.push(p);
		byYear.set(p.draft.year, list);
	}
	const classes = [...byYear.entries()]
		.sort((a, b) => a[0] - b[0])
		.map(([, list]) => list);

	const traitContext = await getTraitViewContext();
	for (const list of classes) {
		for (const [i, p] of list.entries()) {
			if (i % 8 === 0) {
				await pause();
				if (stop()) {
					return;
				}
			}
			getTraitsForView(p, traitContext);
			getSkillBadgesForRow(p, last(p.ratings), true);
		}
	}

	await warmRealComps(classes, stop, pause);
};
