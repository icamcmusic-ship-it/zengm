import {
	BUDGET_LEVEL_SCALE,
	DEFAULT_LEVEL,
	levelToEffect,
} from "../budgetLevels.ts";
import { Rng } from "../ratingsBuilds/rng.ts";
import { getLeagueSalt } from "../leagueSalt.ts";
import { TRAIT_DEFINITIONS } from "./definitions.ts";
import type { TraitKey } from "./types.ts";

// Draft prospects' traits are only partly known. The reading is the true score plus a fixed per-player error (the same every time you look, so it does not flicker), scaled by an uncertainty that shrinks with scouting and then disappears as the player plays.

export const PROSPECT_SD_HIDDEN = 16;
export const PROSPECT_SD_VISIBLE = 7;
export const ROOKIE_SD_HIDDEN = 8;
// Seasons in the pros after which hidden traits are fully known
export const SEASONS_TO_REVEAL = 3;

export const traitUncertainty = ({
	key,
	isProspect,
	experience,
	scoutingLevel,
	godMode,
}: {
	key: TraitKey;
	isProspect: boolean;
	experience: number;
	// The user team's scouting budget level (getLevelLastThree). Default level gives 1x, the best level 0.6x, the worst 1.4x.
	scoutingLevel?: number;
	godMode?: boolean;
}) => {
	if (godMode) {
		return 0;
	}
	const hidden = TRAIT_DEFINITIONS[key].visibility === "hidden";
	if (isProspect) {
		const effect =
			levelToEffect(scoutingLevel ?? DEFAULT_LEVEL) / BUDGET_LEVEL_SCALE;
		const mult = Math.max(0.6, Math.min(1.4, 1 - 0.4 * effect));
		return (hidden ? PROSPECT_SD_HIDDEN : PROSPECT_SD_VISIBLE) * mult;
	}
	if (!hidden) {
		return 0;
	}
	return Math.max(0, ROOKIE_SD_HIDDEN * (1 - experience / SEASONS_TO_REVEAL));
};

export type ScoutedTrait = {
	key: TraitKey;
	// What to show
	estimate: number;
	// 0 when exactly known
	sd: number;
	// A rough 80% band, clamped to 0-100
	low: number;
	high: number;
	exact: boolean;
};

const clamp100 = (x: number) => Math.max(0, Math.min(100, Math.round(x)));

// A seeded draw is a pure function of its seed and the league salt, and pages like Draft Scouting read every trait of hundreds of
// prospects (several times each) on every load, so the draws are kept
// (league salt, league seed) -> pid -> trait -> unit. Nested maps rather than one string key: building and hashing a new string for every
// reading cost more than the rest of a prospect's traits put together
let unitMemo = new Map<string, Map<number, Map<string, number>>>();
let unitMemoSize = 0;
const MAX_UNIT_MEMO = 100_000;
let lastSalt: number | undefined;
let lastLeagueSeed: number | string | undefined;
let lastByPid: Map<number, Map<string, number>> | undefined;
const scoutUnit = (leagueSeed: number | string, pid: number, key: TraitKey) => {
	const salt = getLeagueSalt();
	if (
		lastByPid === undefined ||
		salt !== lastSalt ||
		leagueSeed !== lastLeagueSeed
	) {
		const outerKey = `${salt}|${typeof leagueSeed}|${leagueSeed}`;
		lastByPid = unitMemo.get(outerKey);
		if (!lastByPid) {
			lastByPid = new Map();
			unitMemo.set(outerKey, lastByPid);
		}
		lastSalt = salt;
		lastLeagueSeed = leagueSeed;
	}
	let byKey = lastByPid.get(pid);
	if (!byKey) {
		byKey = new Map();
		lastByPid.set(pid, byKey);
	}
	let unit = byKey.get(key);
	if (unit === undefined) {
		unit = Math.max(
			-2,
			Math.min(
				2,
				new Rng(`traitScout|${leagueSeed}|${pid}|${key}`).normal(0, 1),
			),
		);
		if (unitMemoSize >= MAX_UNIT_MEMO) {
			unitMemo = new Map();
			unitMemoSize = 0;
			lastByPid = undefined;
		}
		unitMemoSize += 1;
		byKey.set(key, unit);
	}
	return unit;
};

export const scoutTrait = ({
	key,
	trueScore,
	sd,
	leagueSeed,
	pid,
}: {
	key: TraitKey;
	trueScore: number;
	sd: number;
	leagueSeed: number | string;
	pid: number;
}): ScoutedTrait => {
	if (sd < 0.5) {
		return {
			key,
			estimate: trueScore,
			sd: 0,
			low: trueScore,
			high: trueScore,
			exact: true,
		};
	}
	// Error unit is fixed per (league, player, trait), limited to +-2 sd
	const unit = scoutUnit(leagueSeed, pid, key);
	const estimate = clamp100(trueScore + unit * sd);
	return {
		key,
		estimate,
		sd,
		low: clamp100(estimate - 1.28 * sd),
		high: clamp100(estimate + 1.28 * sd),
		exact: false,
	};
};

// How a reading is shown: the exact score once it's known, otherwise only the scouting range with a "?" (never a single number, which would look exact)
export const formatTraitReading = (
	t: Pick<ScoutedTrait, "estimate" | "low" | "high" | "exact">,
) => (t.exact ? String(t.estimate) : `${t.low}-${t.high}?`);
