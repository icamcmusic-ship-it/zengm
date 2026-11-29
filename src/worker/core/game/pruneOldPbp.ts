import { PHASE } from "../../../common/constants.ts";
import {
	getPbpStoreScope,
	RECENT_PBP_DAYS,
} from "../../../common/pbpSettings.ts";
import { idb } from "../../db/index.ts";
import { g } from "../../util/index.ts";

// Save Play-By-Play "recent" (perf6, the default of new basketball leagues): after a day of games, the other teams' regular season
// games played RECENT_PBP_DAYS or more days before it lose their stored play-by-play and shot log (the heaviest part of a box
// score: memory while the season's box scores are in the cache, disk, every save and every league load). Kept for good: the user's
// teams' games, playoff games, All-Star games, games with a note or a statistical feat. Box scores, clutch plays and stats stay;
// what reads the play-by-play (box score page, Best Games, top plays, game downloads) already handles a game without it, as with
// the "user" scope. The games just played are never touched, so the newspaper and the day's top plays read them as before.
export const pruneOldPbp = async (today: number | undefined) => {
	if (__SPORT !== "basketball" || today === undefined) {
		return;
	}
	const scope = getPbpStoreScope({
		pbpStore: g.get("pbpStore"),
		storePlayByPlay: g.get("storePlayByPlay"),
	});
	if (scope !== "recent") {
		return;
	}
	const phase = g.get("phase");
	if (
		phase !== PHASE.REGULAR_SEASON &&
		phase !== PHASE.AFTER_TRADE_DEADLINE &&
		phase !== PHASE.PLAYOFFS
	) {
		return;
	}
	const season = g.get("season");
	const userTids = g.get("userTids");
	const cutoff = today - RECENT_PBP_DAYS;
	for (const game of await idb.cache.games.getAll()) {
		const day = game.day;
		if (
			game.pbp === undefined ||
			game.season !== season ||
			game.playoffs ||
			day === undefined ||
			day > cutoff ||
			game.noteBool ||
			game.teams.some(
				(t) => t.tid < 0 || userTids.includes(t.tid) || t.playerFeat,
			)
		) {
			continue;
		}
		delete game.pbp;
		delete (game as any).shotLog;
		await idb.cache.games.put(game);
	}
};
