import { featureOn, featureOption } from "../../util/nativeFeatures.ts";
import {
	badgeWhyLine,
	displayTiersOf,
	entryForSeason,
} from "../../../common/tieredBadges/compute.ts";
import {
	labelSourceOf,
	user2kLabel,
	type ArchetypeLabelSource,
} from "../../../common/archetypes/twoK/user2kLookup.ts";
import { PLAYER } from "../../../common/constants.ts";
import {
	SCORING_ARCHETYPES,
	DEFAULT_NORMS,
	DEFAULT_NORMS_EXPANDED,
	buildNorms,
	currentEntry,
	isStale,
	explain,
	ARCHETYPE_READING_VERSION,
	archetypeById,
	tierFromPercentile,
	toStored,
	viewOf,
	withEntry,
	type ArchetypeRatings,
	type ArchetypeView,
	type Classification,
	type Norms,
	type StoredArchetype,
} from "../../../common/archetypes/index.ts";
import { ovrPercentile } from "../../../common/archetypes/norms.ts";
import { whyBullets, whyDrivers } from "../../../common/archetypes/whyText.ts";
import {
	classifyV2,
	classifyV2Label,
	warmArchetypeEngine,
	V2_PARAMS,
} from "../../../common/archetypes/v2/engine.ts";
import { VISIBLE_TRAITS } from "../../../common/archetypes/classify.ts";
import { labelEvidence } from "../../../common/archetypes/v2/evidence.ts";
import {
	composeName,
	GROUP_OF,
	isComposedId,
	parseComposedId,
} from "../../../common/archetypes/v2/grammar.ts";
import { nounsOfName } from "../../../common/archetypes/v2/nouns.ts";
import { coverReading } from "../../../common/archetypes/v2/cover.ts";
import { labelContradictions } from "../../../common/archetypes/v2/lint.ts";
import { RATING_KEYS } from "../../../common/ratingsBuilds/solver.ts";
import type { Player } from "../../../common/types.ts";
import { last } from "../../../common/utils.ts";
import { idb } from "../../db/index.ts";
import { g, local, lock } from "../../util/index.ts";
import fuzzRating, { applyFuzz, getFuzz } from "./fuzzRating.ts";
import ovr from "./ovr.ts";
import posFn from "./pos.ts";
import { expandedRatingsOn, expandedRatingsApply } from "./expandedRatings.ts";
import {
	EXPANDED_RATINGS2,
	hasExpandedRatings,
} from "../../../common/expandedRatings.ts";
import {
	getBadgeScoutingLevel,
	getBadgeTraits,
	loadBadgeScoutingLevel,
	traitsEnabled,
} from "./traits.ts";
import { TRAIT_DEFINITIONS } from "../../../common/playerTraits/definitions.ts";
import {
	buildStatNorms,
	multiSeasonStats,
	seasonStats,
	statReading,
	type StatReading,
} from "../../../common/archetypes/stats.ts";
import { DEFAULT_STAT_NORMS } from "../../../common/archetypes/statNorms.data.ts";
import type {
	ArchetypeStats,
	Pos,
	StatNorms,
} from "../../../common/archetypes/types.ts";
import { isPos } from "../../../common/archetypes/position.ts";
import { POS_BUCKET } from "../../../common/archetypes/norms.ts";
import {
	buildPtNorms,
	buildSubNorms,
	playTypesOf,
	ptFeatures,
	type PlayTypes,
	type PtNorms,
	combinePlayTypes,
} from "../../../common/archetypes/subStyle.ts";
import { isValidSubArray } from "../../../common/subRatings.ts";
import { fuzzSubs, subRatingsOn } from "./subRatings.ts";
import { playTypeProfile, sumAdv } from "../../../common/advStats.ts";
import { modelFor } from "../../../common/archetypes/classify.ts";
import {
	applyTuning,
	isEmptyTuning,
} from "../../../common/archetypes/tuning.ts";
import type { FittedModel } from "../../../common/archetypes/model.ts";
import {
	activePickRefs,
	activeTuning,
	overrideFor,
	refitArchetypeTuning,
} from "./archetypeFeedback.ts";
import { pickKey } from "../../../common/archetypes/v2/picks.ts";
import {
	ratingQuantiles,
	rotationOnly,
} from "../../../common/archetypes/v2/gateScale.ts";
import { nounGroupQuantiles } from "../../../common/archetypes/v2/nouns.ts";
import { yieldToForeground } from "../../util/foreground.ts";

// archfb: the shipped model with the user's tuning on top, or undefined (the shipped model) with no tuning
export const tunedModelFor = (
	ratings: ArchetypeRatings,
): FittedModel | undefined => {
	const t = activeTuning();
	return isEmptyTuning(t)
		? undefined
		: applyTuning(modelFor(hasExpandedRatings(ratings)), t);
};

// The archetype a player has is DERIVED from his ratings (src/common/archetypes), but it is STORED on him (p.archetypes) at
// the start of every preseason, so what the UI shows stays fixed between preseasons. Prospects, and players who have no entry
// yet (an older league, a custom file without one), fall back to a live classification until they get one.

const MIN_LEAGUE_FOR_NORMS = 120;

// The ratings a label is read from. Scouting fuzz in BBGM is one offset added to every rating but height, so it hardly
// changes the shape of a player's game, which is what a build is; read from the fuzzed ratings, a label could still flip
// when a new season's fuzz is drawn. So a player's label is read from his true ratings (fuzz removed), for every team:
// the shape barely depends on it, and the label shows no number, so it gives away little (at most a hint, through the part
// of the reading that is his absolute standing at his position, of which way the fuzz goes). Draft prospects are the
// exception: scouting them is part of the game, and their fuzz is large, so they are read from the ratings as the user's
// scouts see them (`fuzzed`).
export const ratingsForArchetype = (
	p: Player,
	fuzzed = p.tid === PLAYER.UNDRAFTED,
): ArchetypeRatings | undefined => {
	if (__SPORT !== "basketball") {
		return undefined;
	}
	const row = last(p.ratings) as any;
	if (!row || row.hgt === undefined) {
		return undefined;
	}
	// (a rating that is missing or not a number, from a hand-edited or old league file, would read as a skill or turn
	// every standing NaN: no label then, rather than a wrong one)
	for (const key of RATING_KEYS) {
		if (typeof row[key] !== "number" || !Number.isFinite(row[key])) {
			return undefined;
		}
	}
	const fuzz = fuzzed ? getFuzz(row.fuzz ?? 0) : 0;
	const out = {} as ArchetypeRatings;
	for (const key of RATING_KEYS) {
		out[key] = key === "hgt" ? row[key] : applyFuzz(row[key], fuzz);
	}
	// Expanded ratings, when the setting is on: interior/perimeter defense for the defensive labels, wingspan for rim protection and
	// length (wingspan is a measurement, never fuzzed)
	if (
		expandedRatingsApply(row) &&
		["wng", "pdef", "idef", ...EXPANDED_RATINGS2].every(
			(k) => typeof row[k] === "number" && Number.isFinite(row[k]),
		)
	) {
		out.wng = row.wng;
		out.pdef = applyFuzz(row.pdef, fuzz);
		out.idef = applyFuzz(row.idef, fuzz);
		for (const key of EXPANDED_RATINGS2) {
			out[key] = applyFuzz(row[key], fuzz);
		}
	}
	// arch15: his sub-ratings, with the Sub-Ratings setting on (a prospect's as scouted)
	if (subRatingsOn() && isValidSubArray(row.sub)) {
		out.sub = fuzzed ? fuzzSubs(row.sub, row.fuzz, p) : row.sub;
	}
	return out;
};

// arch15: his play types (Advanced Tracking Stats) over the same seasons as his box score (subStyle.ts combinePlayTypes), or
// undefined with the setting off or no tracked possessions
export const archetypePlayTypes = (
	p: Player,
	season: number,
): PlayTypes | undefined => {
	if (
		!featureOn("advStats") ||
		p.tid === PLAYER.UNDRAFTED ||
		!Array.isArray(p.stats)
	) {
		return undefined;
	}
	const rows = (p.stats as any[]).filter((r) => !r.playoffs);
	return combinePlayTypes(
		[1, 2, 3].map((k) =>
			playTypesOf(
				playTypeProfile(sumAdv(rows.filter((r) => r.season === season - k))),
			),
		),
	);
};

// His box-score stats for the reading: the last three regular seasons before `season`, the older ones counting less
// (stats.ts multiSeasonStats; labels are stored at the preseason, from the seasons just played, and a live reading uses the
// same seasons, so the two agree). Shot zones come with the league's own games. None for a prospect.
export const archetypeStats = (
	p: Player,
	season: number,
): ArchetypeStats | undefined => {
	if (p.tid === PLAYER.UNDRAFTED || !Array.isArray(p.stats)) {
		return undefined;
	}
	const rows = (p.stats as any[]).filter((r) => !r.playoffs);
	return multiSeasonStats(
		[1, 2, 3].map((k) => rows.filter((r) => r.season === season - k)),
	);
};

// The last regular season alone (the league's stat references are built from one season)
const lastSeasonStats = (
	p: Player,
	season: number,
): ArchetypeStats | undefined => {
	if (p.tid === PLAYER.UNDRAFTED || !Array.isArray(p.stats)) {
		return undefined;
	}
	return seasonStats(
		(p.stats as any[]).filter((r) => !r.playoffs && r.season === season - 1),
	);
};

// His player traits as the user sees them (the playerTraits setting): only visible traits, as the scouted estimate for a
// prospect (never hidden traits or the aging curve). Undefined with traits off: trait labels are then never picked.
export const archetypeTraits = (
	p: Player,
	season: number,
): Record<string, number> | undefined => {
	if (!traitsEnabled()) {
		return undefined;
	}
	const all = getBadgeTraits(p as any, season, getBadgeScoutingLevel());
	if (!all) {
		return undefined;
	}
	// arch14 (user request): hidden traits too. The trait-flavored labels and tie-breaks still read only the visible ones
	// (classify.ts visibleTraits); the fitted trait terms read every trait (score.ts TRAIT_GROUPS), so a label may hint at a
	// hidden trait, which the user accepted
	const out: Record<string, number> = {};
	for (const [k, v] of Object.entries(all)) {
		if (k in TRAIT_DEFINITIONS && typeof v === "number") {
			out[k] = v;
		}
	}
	return out;
};

// The settings a stored label depends on: one that needs player traits or expanded ratings is replaced once that is off
// (`current`: as his current label, which an entry from an older reading is not)
const viewContext = (current = true) => ({
	traits: traitsEnabled(),
	expanded: expandedRatingsOn(),
	current,
});

// His position as the game shows it now
const posNow = (p: Player): unknown => (last(p.ratings) as any)?.pos;

let normsCache:
	| {
			key: string;
			norms: Norms;
			statNorms: StatNorms;
			ptNorms: Partial<PtNorms>;
	  }
	| undefined;

export const resetArchetypeNorms = () => {
	normsCache = undefined;
};

// The league's own distribution (everyone on a roster or in free agency), rebuilt when the season or phase moves on, or when
// asked. A tiny league falls back to the built-in reference league.
export const getLeagueNorms = async (force = false): Promise<Norms> => {
	// sweep20: a reading takes the traits as the user's scouts see them (archetypeTraits), which needs the user's scouting
	// level. It was only loaded by player.formatAll (and only with Skill Badges on), so a reading before any page had
	// formatted players (the warm-up after the league loads, the labels stored at a phase change) read the traits with no
	// level, got different estimates and could give another label, and the warm-up's results were never reused. Every
	// reading gets its norms here first, so load the level here
	await loadBadgeScoutingLevel();
	const expanded = expandedRatingsOn();
	const key = `${g.get("lid")}:${g.get("season")}:${g.get("phase")}:${expanded}:${subRatingsOn()}:${featureOn("advStats")}`;
	if (!force && normsCache?.key === key) {
		return normsCache.norms;
	}
	const players = await idb.cache.players.indexGetAll("playersByTid", [
		PLAYER.FREE_AGENT,
		Infinity,
	]);
	const rows: {
		ratings: ArchetypeRatings;
		ovr: number;
		pos?: string;
		age?: number;
		tid?: number;
	}[] = [];
	const statRows: { stats: ArchetypeStats; pos: Pos }[] = [];
	const ptRows: { pt: PlayTypes; bucket: (typeof POS_BUCKET)[Pos] }[] = [];
	const season = g.get("season");
	const advOn = featureOn("advStats");
	// (archnouns3: how common each current label is)
	const labelCounts: Record<string, number> = {};
	let labeled = 0;
	for (const p of players) {
		const id = currentEntry(p.archetypes)?.id;
		if (id) {
			labelCounts[id] = (labelCounts[id] ?? 0) + 1;
			labeled++;
		}
	}
	for (const p of players) {
		const ratings = ratingsForArchetype(p);
		if (ratings) {
			const pos = (last(p.ratings) as any).pos;
			rows.push({
				ratings,
				ovr: (last(p.ratings) as any).ovr ?? ovr(last(p.ratings) as any),
				pos,
				age: season - p.born.year,
				tid: p.tid,
			});
			const st = lastSeasonStats(p, season);
			if (st && isPos(pos)) {
				statRows.push({ stats: st, pos });
			}
			if (advOn && isPos(pos) && Array.isArray(p.stats)) {
				const pt = playTypesOf(
					playTypeProfile(
						sumAdv(
							(p.stats as any[]).filter(
								(r) => !r.playoffs && r.season === season - 1,
							),
						),
					),
				);
				if (pt) {
					ptRows.push({ pt, bucket: POS_BUCKET[pos] });
				}
			}
		}
	}
	// The reference league (and its calibration) for the ratings the league has: with Expanded Ratings on, the one generated
	// with the setting on
	const reference = expanded ? DEFAULT_NORMS_EXPANDED : DEFAULT_NORMS;
	const norms: Norms =
		rows.length >= MIN_LEAGUE_FOR_NORMS
			? {
					// (arch15: a table per scoring profile, classify.ts SCORING_ARCHETYPES)
					...buildNorms(rows, SCORING_ARCHETYPES, reference),
					bias: reference.bias,
					// (a league holds one draft class or two: prospects are read against the reference prospects)
					prospect: reference.prospect,
				}
			: { ...reference };
	// arch15: how the league's sub-ratings sit around their bases (real players' shapes from their stats are smaller than
	// generated ones: each is read against the league it is in)
	const subNorms = subRatingsOn()
		? buildSubNorms(rows.map((r) => r.ratings))
		: undefined;
	if (subNorms) {
		norms.sub = subNorms;
	}
	// Stat references from the league's own last season (with the shot zones its games record), when enough players have
	// real minutes in every position bucket; else the real NBA's
	const own = buildStatNorms(statRows);
	const statNorms: StatNorms = {} as StatNorms;
	for (const b of ["PG", "SG", "W", "F", "C"] as const) {
		const n = statRows.filter(
			(r) => r.stats.min >= 500 && POS_BUCKET[r.pos] === b,
		).length;
		statNorms[b] = n >= 30 ? own[b]! : DEFAULT_STAT_NORMS[b];
	}
	// archreview: the league's scale for the absolute gates (common/archetypes/v2/gateScale.ts), for a real-players league
	// only (real players' ratings sit on another scale: Chris Paul passes at 58). A random league, however weak, is read
	// on the absolute bars (archreview2: the user's weak leagues should have no elite labels at all)
	if (labeled >= MIN_LEAGUE_FOR_NORMS) {
		norms.common = Object.fromEntries(
			Object.entries(labelCounts).map(([id, n]) => [id, n / labeled]),
		);
	}
	if (rows.length >= MIN_LEAGUE_FOR_NORMS) {
		// (audit L1 2061: the noun standings are read against rotation players only, gateScale.ts rotationOnly)
		const rot = rotationOnly(rows, MIN_LEAGUE_FOR_NORMS);
		const q = ratingQuantiles(rot);
		// (archnouns: the nouns' standings, in every league; archcov: and among his position group)
		norms.nq = q;
		norms.ng = nounGroupQuantiles(rot);
		if (
			players.filter((p) => p.srID !== undefined).length >=
			players.length / 2
		) {
			norms.rq = q;
		}
	}
	normsCache = { key, norms, statNorms, ptNorms: buildPtNorms(ptRows) };
	return norms;
};

const currentStatNorms = () => normsCache?.statNorms ?? DEFAULT_STAT_NORMS;

// How he is read beyond his ratings: his age, his stats from the last season (StatReading) and whether he is a prospect
export const readOptionsFor = (
	p: Player,
	pos: Pos,
	season: number,
): {
	age?: number;
	stats?: StatReading;
	prospect?: boolean;
	pt?: ReturnType<typeof ptFeatures>;
} => {
	const prospect =
		p.tid === PLAYER.UNDRAFTED || p.tid === PLAYER.UNDRAFTED_FANTASY_TEMP;
	if (prospect) {
		return { prospect: true };
	}
	// archreview2 (the user: "take stat and shot tracking out of the archetype formula"): ratings and traits only, so
	// neither his box score nor his play types are read (the reading's useStats; the why line cites neither)
	if (!V2_PARAMS.useStats) {
		return { age: season - p.born.year };
	}
	// arch15: his play types against his position's peers in this league (none without tracking stats or a league table)
	const pt = archetypePlayTypes(p, season);
	const ptRead = pt
		? ptFeatures(pt, normsCache?.ptNorms[POS_BUCKET[pos]])
		: undefined;
	return {
		age: season - p.born.year,
		stats: statReading(archetypeStats(p, season), pos, currentStatNorms()),
		...(ptRead ? { pt: ptRead } : {}),
	};
};

// The label for ratings as scouts see them (fuzzed), used where ratings are not on a stored player yet
export const fuzzedArchetypeLabel = (
	ratings: ArchetypeRatings,
	fuzz: number,
	norms: Norms,
	// (archreview2: his ovr and potential, for the honest names' tier and upside, as the game reads him)
	level: { ovr?: number; pot?: number } = {},
): string => {
	const f = getFuzz(fuzz);
	const shown = {} as ArchetypeRatings;
	for (const key of RATING_KEYS) {
		shown[key] = key === "hgt" ? ratings[key] : applyFuzz(ratings[key], f);
	}
	if (hasExpandedRatings(ratings) && expandedRatingsOn()) {
		shown.wng = ratings.wng;
		shown.pdef = applyFuzz(ratings.pdef!, f);
		shown.idef = applyFuzz(ratings.idef!, f);
		for (const key of EXPANDED_RATINGS2) {
			shown[key] = applyFuzz(ratings[key]!, f);
		}
	}
	// (arch15: his sub-ratings as scouted)
	if (subRatingsOn() && isValidSubArray(ratings.sub)) {
		shown.sub = fuzzSubs(ratings.sub, fuzz);
	}
	// His position comes from the true ratings, as the game shows it; a prospect is read against the prospect tables
	const model = tunedModelFor(shown);
	const { refs, rejects } = activePickRefs();
	return classifyV2Label(shown, {
		norms,
		pos: posFn(ratings as any),
		prospect: true,
		// (his ovr and pot as scouted too, like his ratings, so the tier and upside words never give away the true ones)
		ovr: level.ovr === undefined ? undefined : applyFuzz(level.ovr, f),
		pot: level.pot === undefined ? undefined : applyFuzz(level.pot, f),
		...(model ? { model } : {}),
		...(refs.length > 0 ? { extraRefs: refs } : {}),
		...(rejects.length > 0 ? { rejects } : {}),
	});
};

// (JSON turns NaN and Infinity into null: keep them apart in the key)
const memoReplacer = (_key: string, v: unknown) =>
	typeof v === "number" && !Number.isFinite(v) ? `#${v}` : v;

export const classifyPlayer = (
	p: Player,
	norms: Norms,
	previousId?: string,
): Classification | undefined => {
	const ratings = ratingsForArchetype(p);
	if (!ratings) {
		return undefined;
	}
	const row = last(p.ratings) as any;
	const season =
		typeof row.season === "number" ? (row.season as number) : g.get("season");
	const pos: Pos = isPos(row.pos) ? row.pos : "F";
	// A prospect's ovr and pot as scouted, like his ratings above, so his tier and upside ("Raw", "Project") never give away the true ones
	const levelFuzz = p.tid === PLAYER.UNDRAFTED ? getFuzz(row.fuzz ?? 0) : 0;
	// His position as the game shows it decides which builds he may have
	const opts = {
		ovr: levelFuzz ? applyFuzz(row.ovr, levelFuzz) : row.ovr,
		// (archreview2: upside for the honest names)
		pot: levelFuzz ? applyFuzz(row.pot, levelFuzz) : row.pot,
		previousId,
		pos: isPos(row.pos) ? row.pos : undefined,
		traits:
			typeof row.season === "number"
				? archetypeTraits(p, row.season)
				: undefined,
		...readOptionsFor(p, pos, season),
	};
	// classify is a pure function of its inputs and costs several ms, and pages like Draft Scouting read every prospect
	// live on each load, so remember results per norms object (rebuilt each phase) and inputs
	let memo = classifyMemo.get(norms);
	if (!memo) {
		memo = new Map();
		classifyMemo.set(norms, memo);
	}
	// (arch16: the reading version too, so a new reading never reuses an old result; archfb: and the user's tuning)
	const tuning = activeTuning();
	// (archv3: and the user's picks, which vote as labeled players)
	const { refs, refsKey, rejects } = activePickRefs();
	const key = JSON.stringify(
		[ARCHETYPE_READING_VERSION, tuning.hash, refsKey, p.srID, ratings, opts],
		memoReplacer,
	);
	if (memo.has(key)) {
		return memo.get(key);
	}
	const model = tunedModelFor(ratings);
	// archv2: the one engine (common/archetypes/v2), a labeled real player never voting for himself
	const { v2: _info, ...c } = classifyV2(ratings, {
		norms,
		...opts,
		...(model ? { model } : {}),
		...(p.srID ? { srID: p.srID } : {}),
		...(refs.length > 0 ? { extraRefs: refs } : {}),
		...(rejects.length > 0 ? { rejects } : {}),
		pickKey: pickKey(g.get("lid"), p.pid),
	});
	if (memo.size >= CLASSIFY_MEMO_MAX) {
		memo.clear();
	}
	memo.set(key, c);
	return c;
};
const CLASSIFY_MEMO_MAX = 5000;

// Read the draft prospects' live archetypes in the background, in small chunks, after the league loads or the phase changes, so the
// first visit to Draft Scouting (every prospect is read live) finds them in the memo. Results are the same either way.
let warmToken = 0;
export const warmProspectArchetypes = () => {
	// Not in tests: only there to save a visible wait in the UI
	if (__NODE_ENV === "test" || __SPORT !== "basketball") {
		return;
	}
	const archetypesOn = featureOn("archetypes");
	const token = ++warmToken;
	const lid = g.get("lid");
	const busy = () =>
		token !== warmToken ||
		g.get("lid") !== lid ||
		local.autoPlayUntil !== undefined ||
		lock.get("newPhase") ||
		lock.get("gameSim");
	// Not right away: this is called while a league is opening, and the first page shouldn't wait for it
	setTimeout(async () => {
		try {
			if (busy()) {
				return;
			}
			if (archetypesOn) {
				// (archv3: the neighbours' index and the names table are built once, here rather than on the first reading.
				// Several hundred ms, so it waits until the first page is shown, and any reading that comes first builds them itself)
				await yieldToForeground();
				if (busy()) {
					return;
				}
				warmArchetypeEngine();
				await yieldToForeground();
				if (busy()) {
					return;
				}
				const norms = await getLeagueNorms();
				const prospects = await idb.cache.players.indexGetAll(
					"playersByTid",
					PLAYER.UNDRAFTED,
				);
				for (let i = 0; i < prospects.length; i += 4) {
					if (busy()) {
						return;
					}
					for (const p of prospects.slice(i, i + 4)) {
						archetypeFor(p, norms);
					}
					await yieldToForeground();
				}
			}
			// The rest of what Draft Scouting reads of each prospect and keeps: his traits as scouted, his badges and his real
			// player comps. (A dynamic import: that module reaches the core namespaces, which this one is part of)
			const { warmDraftScouting } = await import("../draft/scoutingWarm.ts");
			await warmDraftScouting(busy, yieldToForeground);
		} catch (error) {
			// Only a warm-up: the page reads them itself if this fails
			console.error(error);
		}
	}, 1000);
};
const classifyMemo = new WeakMap<
	Norms,
	Map<string, Classification | undefined>
>();

// Write this season's entry (replacing one for the same season). Returns true if the primary archetype changed.
export const storeArchetype = (p: Player, norms: Norms): boolean => {
	if (!featureOn("archetypes")) {
		return false;
	}
	// (a label from an older reading is not kept by stickiness: he is read afresh; nor is a drafted rookie's scouted
	// reading, storeScoutedArchetype: his first label from his true ratings is his own)
	const prev = currentEntry(p.archetypes);
	const fresh = prev && !isStale(prev) && !prev.scouted;
	const c = classifyPlayer(p, norms, fresh ? prev.id : undefined);
	if (!c) {
		return false;
	}
	const season = (last(p.ratings) as any).season as number;
	const before = currentEntry(p.archetypes)?.id;
	p.archetypes = withEntry(p.archetypes, toStored(season, c));
	return before !== c.id;
};

// Everyone at the start of a preseason (after development): the label that holds until the next one
export const updateArchetypesForPreseason = async (players: Player[]) => {
	if (__SPORT !== "basketball" || !featureOn("archetypes")) {
		return;
	}
	const norms = await getLeagueNorms(true);
	// archfb: the user's tuning from all picks so far
	await refitArchetypeTuning();
	let n = 0;
	const lint: string[] = [];
	for (const p of players) {
		if (p.tid === PLAYER.RETIRED || p.tid === PLAYER.UNDRAFTED) {
			continue;
		}
		storeArchetype(p, norms);
		lintStored(p, norms, lint);
		await idb.cache.players.put(p);
		// (a reading costs several ms, a league holds hundreds of players: yield now and then so the UI stays responsive)
		if (++n % STORE_CHUNK === 0) {
			await yieldToEventLoop();
		}
	}
	// audit L1 2061: the contradiction lint, every preseason: logged, never thrown (v2/lint.ts)
	if (lint.length > 0) {
		console.warn(
			`Archetype lint: ${lint.length} label(s) contradict their ratings`,
			lint.slice(0, 20),
		);
	}
};
// The contradiction lint on his current label (v2/lint.ts), as the user sees it: true ratings for the finishing and 2-Way
// tests the engine reads, his visible or revealed traits for trait words
const lintStored = (p: Player, norms: Norms, out: string[]) => {
	try {
		const id = currentEntry(p.archetypes)?.id;
		const ratings = ratingsForArchetype(p);
		const row = last(p.ratings) as any;
		const name = id ? archetypeById(id)?.name : undefined;
		if (!name || !ratings || !isPos(row.pos)) {
			return;
		}
		const problems = labelContradictions({
			name,
			r: ratings,
			pos: row.pos,
			rq: norms.nq,
			shownTraits: archetypeTraits(p, row.season),
		});
		if (problems.length > 0) {
			out.push(
				`${p.firstName} ${p.lastName} (${row.pos}) "${name}": ${problems.join("; ")}`,
			);
		}
	} catch (error) {
		console.error(error);
	}
};
const STORE_CHUNK = 25;
const yieldToEventLoop = () =>
	__NODE_ENV === "test"
		? Promise.resolve()
		: new Promise((resolve) => setTimeout(resolve, 0));

// arch audit: a drafted prospect (or one who goes undrafted into free agency) keeps the reading the user's scouts gave
// him until his first preseason, instead of flipping to his true ratings' reading the moment he is picked. Call while
// he is still a prospect (before his tid changes).
export const storeScoutedArchetype = async (p: Player) => {
	if (
		__SPORT !== "basketball" ||
		!featureOn("archetypes") ||
		p.tid !== PLAYER.UNDRAFTED
	) {
		return;
	}
	const c = classifyPlayer(p, await getLeagueNorms());
	if (!c) {
		return;
	}
	const season = (last(p.ratings) as any).season as number;
	p.archetypes = withEntry(p.archetypes, {
		...toStored(season, c),
		scouted: true,
	});
};

// arch audit: after a reading-version bump every stored label is stale, so every page read everyone live (several ms
// each, on every load). Once per league load (in the background, in chunks that yield, like warmProspectArchetypes),
// players whose current entry is stale or missing are read and stored again. Stickiness is off for a stale entry
// (storeArchetype), so the label stored is the live reading the pages already showed.
let restoreToken = 0;
export const restoreStaleArchetypes = () => {
	if (
		__NODE_ENV === "test" ||
		__SPORT !== "basketball" ||
		!featureOn("archetypes")
	) {
		return;
	}
	const token = ++restoreToken;
	const lid = g.get("lid");
	const busy = () =>
		token !== restoreToken ||
		g.get("lid") !== lid ||
		local.autoPlayUntil !== undefined ||
		lock.get("newPhase") ||
		lock.get("gameSim");
	setTimeout(async () => {
		try {
			if (busy()) {
				return;
			}
			const norms = await getLeagueNorms();
			const players = (
				await idb.cache.players.indexGetAll("playersByTid", [
					PLAYER.FREE_AGENT,
					Infinity,
				])
			).filter((p) => {
				const e = currentEntry(p.archetypes);
				return !e || isStale(e);
			});
			await restoreChunks(players, norms, busy, yieldToForeground);
		} catch (error) {
			console.error(error);
		}
	}, 1000);
};
export const restoreChunks = async (
	players: Player[],
	norms: Norms,
	busy: () => boolean = () => false,
	pause: () => Promise<unknown> = yieldToEventLoop,
) => {
	for (let i = 0; i < players.length; i += 8) {
		if (busy()) {
			return;
		}
		for (const p of players.slice(i, i + 8)) {
			// (re-read from the cache: a player changed since the list was read is stored as he is now)
			const cur = await idb.cache.players.get(p.pid);
			if (!cur || cur.tid < PLAYER.FREE_AGENT) {
				continue;
			}
			const e = currentEntry(cur.archetypes);
			if (e && !isStale(e)) {
				continue;
			}
			storeArchetype(cur, norms);
			await idb.cache.players.put(cur);
		}
		await pause();
	}
};

// New league: everyone gets a first entry
export const initArchetypesForNewLeague = async () => {
	if (__SPORT !== "basketball" || !featureOn("archetypes")) {
		return;
	}
	const players = await idb.cache.players.indexGetAll("playersByTid", [
		PLAYER.FREE_AGENT,
		Infinity,
	]);
	const norms = await getLeagueNorms(true);
	for (const p of players) {
		if (!p.archetypes || p.archetypes.length === 0) {
			storeArchetype(p, norms);
			await idb.cache.players.put(p);
		}
	}
};

// What to show for a player: his stored entry, or a live classification when he has none (prospects always, since their
// ratings can still be regenerated). `stored` says which it was.
export const archetypeFor = (
	p: Player,
	norms: Norms,
):
	| {
			view: ArchetypeView;
			stored: boolean;
			classification?: Classification;
			// archfb: the user's own pick for him
			user?: boolean;
	  }
	| undefined => {
	if (!featureOn("archetypes")) {
		return undefined;
	}
	const isProspect =
		p.tid === PLAYER.UNDRAFTED || p.tid === PLAYER.UNDRAFTED_FANTASY_TEMP;
	const entry = isProspect ? undefined : currentEntry(p.archetypes);
	// archfb: the user's pick, while his position allows it (else the reading)
	const ov = userView(p, entry);
	if (ov) {
		return { view: ov, stored: true, user: true };
	}
	// An entry his position no longer allows (stored by an older version) is read live until the next preseason
	const v = viewOf(entry, posNow(p), viewContext());
	if (v) {
		return { view: v, stored: true };
	}
	const c = classifyPlayer(p, norms);
	if (!c) {
		return undefined;
	}
	const season = (last(p.ratings) as any).season as number;
	const live = viewOf(toStored(season, c), posNow(p));
	return live ? { view: live, stored: false, classification: c } : undefined;
};

// archfb: the user's pick for him as a view (the same display as any archetype)
const userView = (
	p: Player,
	entry: StoredArchetype | undefined,
): ArchetypeView | null => {
	const id = overrideFor(p.pid);
	if (!id) {
		return null;
	}
	const row = last(p.ratings) as any;
	return viewOf(
		{
			season: typeof row?.season === "number" ? row.season : g.get("season"),
			id,
			tier: entry?.tier,
			conf: entry?.conf,
			v: ARCHETYPE_READING_VERSION,
		},
		posNow(p),
		viewContext(),
	);
};

// arch2kfix: the "Archetype Label Source" setting (League Extras -> Archetypes) and NBA 2K's own archetype for a real
// player in the user's 2K list (twoK/user2kLookup.ts: by srID and name, in the matched season only). Random and fictional
// players have none, so they always show the game's label.
export const archetypeLabelSource = (): ArchetypeLabelSource =>
	labelSourceOf(featureOption<string>("archetypeLabelSource"));

export const twoKLabelFor = (
	p: Pick<Player, "srID" | "lastName">,
	season: number,
): string | undefined =>
	archetypeLabelSource() === "game" ? undefined : user2kLabel(p, season);

// A label as the setting shows it where there is room for only one string (search columns, roster lists): the game's
// (the default), 2K's when known, or the game's with 2K's after it
export const displayArchetypeLabel = (
	p: Pick<Player, "srID" | "lastName">,
	season: number,
	label: string,
): string => {
	const mode = archetypeLabelSource();
	if (mode === "game") {
		return label;
	}
	const tk = user2kLabel(p, season);
	if (!tk) {
		return label;
	}
	return mode === "twoK" ? tk : `${label} (2K: ${tk})`;
};

// The label to show for a player in a given season: the entry in force then, else (current season or prospect) a live reading
const gameLabelAt = (
	p: Player,
	season: number,
	norms: Norms,
): string | undefined => {
	if (!featureOn("archetypes")) {
		return undefined;
	}
	const isProspect =
		p.tid === PLAYER.UNDRAFTED || p.tid === PLAYER.UNDRAFTED_FANTASY_TEMP;
	if (isProspect || season >= g.get("season")) {
		const ov = userView(p, currentEntry(p.archetypes));
		if (ov) {
			return ov.label;
		}
	}
	if (!isProspect) {
		const v = viewOf(
			currentEntry(p.archetypes, season),
			(p.ratings as any[]).findLast((r) => r.season <= season)?.pos,
			viewContext(season >= g.get("season")),
		);
		if (v) {
			return v.label;
		}
	}
	if (isProspect || season >= g.get("season")) {
		return archetypeFor(p, norms)?.view.label;
	}
	return undefined;
};

// The label to show for a player in a given season, as the Archetype Label Source setting shows it
export const archetypeLabelAt = (
	p: Player,
	season: number,
	norms: Norms,
): string | undefined => {
	const label = gameLabelAt(p, season, norms);
	return label === undefined
		? undefined
		: displayArchetypeLabel(p, season, label);
};

export type PlayerArchetypeInfo = {
	id: string;
	name: string;
	label: string;
	desc: string;
	group: ArchetypeView["group"];
	tier?: ArchetypeView["tier"];
	conf?: number;
	// Season the label was set (the preseason it belongs to); undefined when it is a live reading
	season?: number;
	live: boolean;
	why: { label: string; z: number; want: number }[];
	// arch16 / arch2kfix: 2-4 short bullets in words (no numbers) citing what drove the pick (common/archetypes/whyText.ts)
	whyBullets?: string[];
	// archfb: the user's own pick (internal: shown like any archetype; the popover offers to clear it)
	user?: boolean;
	pid?: number;
	// arch2kfix (Archetype Label Source): "Show both": 2K's archetype for him, as a small second line; "2K labels when known":
	// the game's label (the shown label is 2K's)
	twoK?: string;
	gameLabel?: string;
	// audit L1 2061: the ratings behind each word of the label, as the user sees them (v2/evidence.ts)
	evidence?: string[];
	// audit L1 2061: confidence below LOW_CONF: shown greyed, marked tentative
	lowConf?: boolean;
};
// audit L1 2061: a label below this confidence (0-100) is shown greyed out as tentative
export const LOW_CONF = 35;
// archetype review 2082: what the evidence reads besides the shown words: the full composed name behind a pair name, and the
// label's own skills (a catalog name's); from the label's id (his stored label's when it is the one shown)
const evidenceSource = (
	p: Player,
	label: string,
	id: string | undefined,
): { fullName?: string; nouns?: string[] } => {
	const e = currentEntry(p.archetypes);
	const theId =
		id ?? (e && archetypeById(e.id)?.name === label ? e.id : undefined);
	// (a many-skills name, "Swiss-Army-Knife", names no skill of its own: the skills its stored reason names)
	const reasonNouns =
		e && e.id === theId && Array.isArray(e.why?.skills) ? e.why.skills : [];
	const withReason = (ns: string[]) => (ns.length > 0 ? ns : reasonNouns);
	if (!theId) {
		return { nouns: nounsOfName(label)?.nouns ?? [] };
	}
	if (isComposedId(theId)) {
		const pc = parseComposedId(theId);
		if (pc) {
			const full = composeName(pc.role, pc.descs, pc.group, pc.pick);
			return {
				fullName: full,
				nouns: withReason(nounsOfName(full)?.nouns ?? []),
			};
		}
	}
	const name = archetypeById(theId)?.name ?? label;
	return { nouns: withReason(nounsOfName(name)?.nouns ?? []) };
};
// The evidence lines for his label: from the ratings the user sees (scouting fuzz) and his visible traits; none under the
// No Visible Ratings challenge
export const evidenceFor = (
	p: Player,
	label: string,
	id?: string,
): string[] | undefined => {
	if (g.get("challengeNoRatings")) {
		return undefined;
	}
	const shown = ratingsForArchetype(p, true);
	if (!shown) {
		return undefined;
	}
	const row = last(p.ratings) as any;
	const season =
		typeof row.season === "number" ? (row.season as number) : g.get("season");
	const traits = archetypeTraits(p, season);
	const src0 = evidenceSource(p, label, id);
	// (a name that names no skill, Jack-Of-All-Trades or Swiss-Army-Knife: his three best skills, as the reading sees them)
	const src =
		(src0.nouns ?? []).length > 0 || !isPos(row.pos)
			? src0
			: {
					...src0,
					nouns: coverReading(shown, row.pos as Pos, {
						...(normsCache?.norms.nq ? { rq: normsCache.norms.nq } : {}),
						...(normsCache?.norms.ng ? { ng: normsCache.norms.ng } : {}),
					}).skills.slice(0, 3),
				};
	const ev = labelEvidence(label, shown, {
		...src,
		...(isPos(row.pos) ? { group: GROUP_OF[row.pos as Pos] } : {}),
		rq: normsCache?.norms.nq,
		...(traits
			? {
					traits: Object.fromEntries(
						Object.entries(traits).filter(([k]) => VISIBLE_TRAITS.has(k)),
					),
				}
			: {}),
	});
	return ev.length > 0 ? ev : undefined;
};

// archcov: the stored reason in words (no numbers: the no-visible-ratings challenge hides them)
const REASON_WORDS: Record<string, string> = {
	three: "3-point shooting",
	mid: "mid-range shooting",
	post: "post scoring",
	finish: "finishing",
	rimD: "rim protection",
	perimD: "perimeter defense",
	steal: "steals",
	handle: "ball handling",
	creator: "shot creation",
	pass: "passing",
	reb: "rebounding",
	speed: "speed",
	jump: "leaping",
	strength: "strength",
	crafty: "basketball IQ",
};
export const reasonLine = (
	r: NonNullable<StoredArchetype["why"]>,
): string | undefined => {
	const words = r.skills
		.map((k) => REASON_WORDS[k])
		.filter((w): w is string => w !== undefined);
	if (words.length === 0) {
		return undefined;
	}
	const list =
		words.length === 1
			? words[0]!
			: `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
	const kept =
		r.variant === "kept from last season" ? " (kept from last season)" : "";
	const other =
		r.runnerUp && !r.runnerUp.name.startsWith("(")
			? `; the closest other name: ${r.runnerUp.name}`
			: "";
	return `Named for his ${list}${kept}${other}.`;
};

// The tier shown with his label: from his ovr as the user's scouts see it (scouting fuzz, as everywhere an ovr is shown)
// in the season the label is for; none under the No Visible Ratings challenge (a tier is his ovr in words)
const shownTier = (
	p: Player,
	norms: Norms,
	season: number,
): ArchetypeView["tier"] => {
	if (g.get("challengeNoRatings")) {
		return undefined;
	}
	const row =
		(p.ratings as any[]).findLast((r) => r.season <= season) ??
		(last(p.ratings) as any);
	if (typeof row?.ovr !== "number") {
		return undefined;
	}
	return tierFromPercentile(
		ovrPercentile(norms, fuzzRating(row.ovr, row.fuzz ?? 0)),
	);
};

// Everything the player page shows. Read-only: a player with no valid entry is read live, as on every other page (the
// roster panel, League > Archetypes), and gets his entry at the next preseason. Viewing him never stores one (a stored
// entry is the next preseason's "last season's label", so a page view would change his future labels).
export const archetypeInfoForPlayer = async (
	p: Player,
): Promise<PlayerArchetypeInfo | undefined> => {
	if (__SPORT !== "basketball" || !featureOn("archetypes")) {
		return undefined;
	}
	const norms = await getLeagueNorms();
	const found = archetypeFor(p, norms);
	if (!found) {
		return undefined;
	}
	const ratings = ratingsForArchetype(p);
	const row = last(p.ratings) as any;
	const season =
		typeof row.season === "number" ? (row.season as number) : g.get("season");
	const read = readOptionsFor(p, isPos(row.pos) ? row.pos : "F", season);
	const rows = ratings ? explain(found.view.id, ratings, norms, read) : [];
	const why = rows.map((w) => ({
		label: w.label,
		z: w.z,
		want: w.want,
	}));
	// arch16 / arch2kfix: the why bullets, from what drove the pick (sub-ratings, play types, traits, ratings), in words read
	// from the ratings the user sees (scouting fuzz as on the ratings pages); no numbers, so nothing to hide under the
	// no-visible-ratings challenge
	const a = archetypeById(found.view.id);
	let whyList: string[] | undefined;
	if (ratings && a) {
		const traits = archetypeTraits(p, season);
		whyList = whyBullets(
			whyDrivers({
				a,
				ratings,
				norms,
				read,
				rows,
				pt: read.pt ? archetypePlayTypes(p, season) : undefined,
				traits: traits
					? Object.fromEntries(
							Object.entries(traits).filter(([k]) => VISIBLE_TRAITS.has(k)),
						)
					: undefined,
				shown: ratingsForArchetype(p, true),
			}),
		);
	}
	const v = found.view;
	// archcov: why this name and not another (the reason stored with the label), in words
	const reason = found.stored ? currentEntry(p.archetypes)?.why : undefined;
	if (reason) {
		const line = reasonLine(reason);
		if (line) {
			whyList = [...(whyList ?? []), line];
		}
	}
	// 2K Badges: his best badges back the reading up (cited only; badges never change the archetype)
	const badgeEntry =
		__SPORT === "basketball" ? entryForSeason(p.badges2k, season) : undefined;
	const badgeLine = badgeEntry
		? badgeWhyLine(displayTiersOf(badgeEntry))
		: undefined;
	if (badgeLine) {
		whyList = [...(whyList ?? []), badgeLine];
	}
	const mode = archetypeLabelSource();
	const tk =
		mode === "game"
			? undefined
			: user2kLabel(p, found.stored ? v.season : season);
	return {
		id: v.id,
		name: v.name,
		label: tk && mode === "twoK" ? tk : v.label,
		...(tk && mode === "twoK" ? { gameLabel: v.label } : {}),
		...(tk && mode === "both" ? { twoK: tk } : {}),
		desc: v.desc,
		group: v.group,
		tier: shownTier(p, norms, found.stored ? v.season : season),
		conf: v.conf,
		...(v.also ? { also: v.also } : {}),
		season: found.stored ? v.season : undefined,
		live: !found.stored,
		why,
		...(whyList && whyList.length > 0 ? { whyBullets: whyList } : {}),
		pid: p.pid,
		...(found.user ? { user: true } : {}),
		...(() => {
			const ev = evidenceFor(p, v.label, v.id);
			return ev ? { evidence: ev } : {};
		})(),
		...(v.conf !== undefined && v.conf < LOW_CONF ? { lowConf: true } : {}),
	};
};

export type { StoredArchetype };
