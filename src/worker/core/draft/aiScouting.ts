/**
 * Fog of war for the AI draft (docs/audit-draft.md item 1). Every AI front office drafts on its own scouts' read of a prospect, not on
 * his true value: true value plus an error, seeded by league, class, team and prospect (so a reload or a rerun gives the same
 * board), with a spread that shrinks with the team's scouting budget (three-season level, the same department quality as Scouting
 * Reports) and, with Scouting Director & Regions on, its Director. The error is independent between teams, so two teams can disagree
 * on a prospect; half of its variance is the league-wide perception error the outlets hear too (AI_SHARED_SHARE), and the consensus factor
 * of draftDecision.ts still pulls every board a little further toward the media's view.
 *
 * Nothing here draws from the game's random numbers. Fantasy and expansion drafts (veterans, whose ratings everyone sees) are not
 * fogged.
 */
import { PLAYER } from "../../../common/constants.ts";
import { Rng } from "../../../common/ratingsBuilds/rng.ts";
import { perceptionError } from "../../../common/draftOutlets.ts";
import { departmentQualityForLevel } from "../../../common/scoutingReports/scouts.ts";
import { idb } from "../../db/index.ts";
import { g } from "../../util/index.ts";
import getLevelLastThree from "../finances/getLevelLastThree.ts";
import { leagueSeed } from "../scoutingReports/input.ts";
import { directorFor, scoutingDepthOn } from "../staffDepth/scouting.ts";
import type { ProspectFacts } from "./draftDecision.ts";

// The spread of a team's read, in value points: AI_SCOUT_SD_BASE - AI_SCOUT_SD_PER_QUALITY × department quality (0.18 at the lowest
// budget, 0.41 at the default, 0.88 at the highest), so about 4.0 / 3.3 / 1.8 value points. A class spans about 35 value points
// (No. 1 ~65, No. 60 ~34), so a default team misjudges a prospect by a few draft slots in the first round and more later
export const AI_SCOUT_SD_BASE = 4.6;
export const AI_SCOUT_SD_PER_QUALITY = 3.2;
// How much of the error shows up in his projected ceiling (pot) too, so the timeline/upside factors read the same fogged prospect
const POT_SHARE = 1;

// The top of a class is read with more uncertainty in value points (more upside to project, and the gaps between prospects there are
// wider, so an error of the same size would never move anyone): the error grows from value 45 by TOP_PER point, up to TOP_MAX times
const TOP_FROM = 45;
const TOP_PER = 0.04;
const TOP_MAX = 1.8;
export const topFactor = (value: number) =>
	Math.min(TOP_MAX, 1 + TOP_PER * Math.max(0, value - TOP_FROM));

export const aiScoutSd = (quality: number) =>
	Math.max(1, AI_SCOUT_SD_BASE - AI_SCOUT_SD_PER_QUALITY * quality);

// Share of a team's error that is the league-wide perception every front office and outlet hears (the outlets' public perception error,
// common/draftOutlets.ts): real teams' boards track the consensus more than independent reads would, so the consensus big board is a
// decent guide to the draft without being a copy of it
export const AI_SHARED_SHARE = 0.5;

// A team's unit error on a prospect, fixed for the class: part shared with the media and every other team, part its own
export const aiScoutError = (
	seed: string,
	draftYear: number,
	tid: number,
	pid: number,
) =>
	Math.sqrt(AI_SHARED_SHARE) * perceptionError(seed, draftYear, pid) +
	Math.sqrt(1 - AI_SHARED_SHARE) *
		new Rng(`aiScout|${seed}|${draftYear}|${tid}|${pid}`).normal(0, 1);

export const aiScoutingOn = () => __SPORT === "basketball";

// Scouting department quality of a team (0.1-0.92): budget level over the last three seasons, plus its Director when that setting is on
const qualityMemo = new Map<string, number>();
export const getAiScoutQuality = async (tid: number, season: number) => {
	const key = `${g.get("lid")}|${season}|${tid}`;
	const cached = qualityMemo.get(key);
	if (cached !== undefined) {
		return cached;
	}
	let level = await getLevelLastThree("scouting", { tid });
	if (!Number.isFinite(level)) {
		level = 34;
	}
	let quality = departmentQualityForLevel(level);
	if (scoutingDepthOn()) {
		const t = await idb.cache.teams.get(tid);
		if (t) {
			quality = 0.5 * quality + 0.5 * directorFor(t, season, level).quality;
		}
	}
	if (qualityMemo.size > 500) {
		qualityMemo.clear();
	}
	qualityMemo.set(key, quality);
	return quality;
};

/**
 * A team's read of a class: the class facts with value (and pot) moved by the team's error, and valueRank redone on its own board.
 * Pure given the seed and the spread.
 */
export const fogFacts = ({
	facts,
	tid,
	sd,
	seed,
	draftYear,
}: {
	facts: Map<number, ProspectFacts>;
	tid: number;
	sd: number;
	seed: string;
	draftYear: number;
}): Map<number, ProspectFacts> => {
	const out = new Map<number, ProspectFacts>();
	for (const [pid, f] of facts) {
		const delta =
			sd * topFactor(f.value) * aiScoutError(seed, draftYear, tid, pid);
		out.set(pid, {
			...f,
			value: f.value + delta,
			pot: Math.round(f.pot + POT_SHARE * delta),
		});
	}
	const byValue = [...out.values()].sort((a, b) => b.value - a.value);
	for (const [i, f] of byValue.entries()) {
		f.valueRank = i + 1;
	}
	return out;
};

// Per draft: tid -> its fogged facts. Keyed by the class facts object, so it is rebuilt whenever they are
let teamMemo:
	| {
			facts: Map<number, ProspectFacts>;
			byTid: Map<number, Map<number, ProspectFacts>>;
	  }
	| undefined;

export const getTeamFacts = async (
	facts: Map<number, ProspectFacts>,
	tid: number,
	draftYear: number,
) => {
	if (!aiScoutingOn() || tid < 0 || tid === PLAYER.UNDRAFTED) {
		return facts;
	}
	if (teamMemo?.facts !== facts) {
		teamMemo = { facts, byTid: new Map() };
	}
	let out = teamMemo.byTid.get(tid);
	if (!out) {
		const quality = await getAiScoutQuality(tid, draftYear);
		out = fogFacts({
			facts,
			tid,
			sd: aiScoutSd(quality),
			seed: leagueSeed(),
			draftYear,
		});
		teamMemo.byTid.set(tid, out);
	}
	return out;
};
