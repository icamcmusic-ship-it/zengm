// Clutch Player of the Year (basketball, Advanced Tracking Stats): the award variable clGw, game-winning and game-tying shots
// (and shots forcing overtime) counted from the season's clutch play events. Only events tagged with their game type count
// (writeGameStats tags them; older seasons, the All-Star Game and events from before the tag count 0), so nothing changes for
// old seasons and no random numbers are drawn.

import { idb } from "../../db/index.ts";

export const CLUTCH_SHOTS_VAR = "clGw";

const SHOT_KINDS = new Set(["winner", "tying", "forceOT"]);

type Counts = { regularSeason: number; playoffs: number };

export const clutchShotCounts = async (season: number) => {
	const counts = new Map<number, Counts>();
	const events = await idb.merged.events.getAll({ season });
	for (const event of events as any[]) {
		if (
			event.type !== "playerFeat" ||
			!SHOT_KINDS.has(event.meta?.kind) ||
			(event.gameType !== "regularSeason" && event.gameType !== "playoffs")
		) {
			continue;
		}
		const pid = event.pids?.[0];
		if (typeof pid !== "number") {
			continue;
		}
		let row = counts.get(pid);
		if (!row) {
			row = { regularSeason: 0, playoffs: 0 };
			counts.set(pid, row);
		}
		row[event.gameType as keyof Counts] += 1;
	}
	return counts;
};

export const clutchShotsFor = (
	counts: Counts | undefined,
	statRange: string,
) => {
	if (!counts) {
		return 0;
	}
	if (statRange === "regularSeason") {
		return counts.regularSeason;
	}
	if (statRange === "playoffs") {
		return counts.playoffs;
	}
	if (statRange === "combined") {
		return counts.regularSeason + counts.playoffs;
	}
	return 0;
};
