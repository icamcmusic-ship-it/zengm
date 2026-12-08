import {
	PLAY_KNOTS_MIN_MINUTES,
	leadStat,
	playStatKnots,
	positionStats,
} from "../../../common/archetypes/position.ts";
import { idb } from "../../db/index.ts";
import { g } from "../../util/index.ts";
import { featureOn } from "../../util/nativeFeatures.ts";

// The league's quantiles of assist% + usage%/10 (improved positions, sgdrift: see playStatKnots in
// common/archetypes/position.ts) and of the lead playmaking stat, assist% - 0.75 x usage% (sgpos: leadStat), from the active
// players' regular seasons of `season` and the one before, as positions read them. Worked out once a season (the first time
// positions are assigned in it, normally in the preseason, when last season's stats are complete) and kept for the rest of it.
type Knots = { play: number[] | undefined; lead: number[] | undefined };
const cached = new Map<string, Knots>();

const leagueKnots = async (season: number): Promise<Knots | undefined> => {
	if (__SPORT !== "basketball" || !featureOn("improvedPositions")) {
		return undefined;
	}
	let key;
	let current;
	try {
		key = `${g.get("lid")}|${season}`;
		current = g.get("season");
	} catch {
		return undefined;
	}
	// sgpos: a reading for a later season than the league's (a draft prospect's ratings row, developed during the season)
	// uses this season's quantiles. Before, it computed and cached the later season's from this season's unfinished stats:
	// fewer than 100 players at 500+ minutes, so no quantiles, kept for that whole season, and from a league's third season
	// on positions read the stats against the real NBA's tables, which this game's higher assist and usage rates outgrow
	// (guards drifted toward point and combo guard: in 3 leagues, SG 100 -> 69 of the rotation guards from season 1 to 4)
	if (season > current) {
		return leagueKnots(current);
	}
	const hit = cached.get(key);
	if (hit) {
		return hit;
	}
	let knots: Knots;
	try {
		const play: number[] = [];
		const lead: number[] = [];
		for (const p of await idb.cache.players.getAll()) {
			if (p.tid < -1) {
				continue;
			}
			const st = positionStats(p.stats, season);
			if (st && st.min >= PLAY_KNOTS_MIN_MINUTES) {
				play.push(st.astp + 0.1 * st.usgp);
				lead.push(leadStat(st));
			}
		}
		knots = { play: playStatKnots(play), lead: playStatKnots(lead) };
	} catch {
		knots = { play: undefined, lead: undefined };
	}
	if (cached.size > 10) {
		cached.clear();
	}
	// (sgpos: none yet, too few players with minutes, is not kept: worked out again at the next reading)
	if (knots.play || knots.lead) {
		cached.set(key, knots);
	}
	return knots;
};

export const leaguePlayStatKnots = async (
	season: number,
): Promise<number[] | undefined> => (await leagueKnots(season))?.play;

export const leagueLeadStatKnots = async (
	season: number,
): Promise<number[] | undefined> => (await leagueKnots(season))?.lead;
