import { assignClassSubs, subRatingsOn } from "../player/subRatings.ts";
import { isValidSubArray, subOffsets } from "../../../common/subRatings.ts";
import { applyPendingShape } from "./classShape.ts";
import {
	applyPreDraftTrajectory,
	kneeProspectSkills,
	prospectSkillKneeOptions,
} from "../player/prospectVariety.ts";
import { player } from "../index.ts";
import { PLAYER } from "../../../common/constants.ts";
import {
	COLLEGE_STATS_VERSION,
	COLLEGE_STATS_VERSION_BASE,
	RATING_KEYS,
	generateCollegeClass,
	type CollegeProspect,
	type NcaaSeason,
	type Ratings,
} from "../../../common/collegeStats/index.ts";
import {
	buildNcaaSeasonForClass,
	storeCollegeSeasonMarkers,
	type ClassNcaaSeason,
} from "./collegeSeason.ts";
import { getCareerSchool, hasPreDraftStats } from "../../../common/preDraft.ts";
import { assignRecruitRanks } from "./recruiting.ts";
import { getClassTeamContext } from "./classTeams.ts";
import { idb } from "../../db/index.ts";
import { g } from "../../util/index.ts";
import { featureOn, featureOption } from "../../util/nativeFeatures.ts";
import { autoRegenerateClass } from "./regenerateRatings.ts";
import {
	makeBlankPreDraftStatsRow,
	replacePreDraftAwards,
	replacePreDraftStats,
} from "../player/normalizePreDraft.ts";
import { last } from "../../../common/utils.ts";
import type { Player } from "../../../common/types.ts";
import { expandedRatingsApply } from "../player/expandedRatings.ts";
import { getPlayerTraitScores, traitsEnabled } from "../player/traits.ts";
import { trajectoryLatenessOf } from "../player/trajectory.ts";

const getProspects = async (draftYear: number) => {
	// In a fantasy draft the prospects are temporary and there's no point
	const players = await idb.cache.players.indexGetAll(
		"playersByDraftYearRetiredYear",
		[[draftYear], [draftYear, Infinity]],
	);
	return players.filter((p) => p.tid === PLAYER.UNDRAFTED);
};

/**
 * The college generation starts from: p.college, except when p.college was set to the school his last generated path ended at (the pro
 * pathway program, say) and that path started from another one (p.preDraftCareer.collegeInput). Then that one, so remaking his stats
 * with the same seed gives the same path, as long as nobody changed his college since.
 */
export const getGenerationCollege = (p: Player) => {
	const college = p.college ?? "";
	const input = p.preDraftCareer?.collegeInput;
	if (input !== undefined && college === getCareerSchool(p)) {
		return input;
	}
	return college;
};

/**
 * Keep p.college equal to the school his pre-draft path ends at (common/preDraft.ts getPreDraftSchool), the one his bio lists. A real
 * player keeps his real college and a linked college league prospect his school there, only a blank one being filled in. When p.college
 * changes from what generation read (`input`), that is kept on the path so it can be remade the same way. Returns whether p changed.
 */
export const syncCollegeToPath = (p: Player, input: string) => {
	const before = p.college;
	const beforeInput = p.preDraftCareer?.collegeInput;
	const final = getCareerSchool(p);
	if (p.real || p.linkedCollege) {
		if ((p.college ?? "") === "" && final !== undefined) {
			p.college = final;
		}
	} else if (final !== undefined) {
		p.college = final;
	}
	if (p.preDraftCareer) {
		if (input !== "" && input !== p.college && final !== undefined) {
			p.preDraftCareer.collegeInput = input;
		} else {
			delete p.preDraftCareer.collegeInput;
		}
	}
	return before !== p.college || beforeInput !== p.preDraftCareer?.collegeInput;
};

/**
 * Existing leagues: players whose stored pre-draft path ends at a school other than p.college (stats made before p.college was kept equal
 * to it, like a prospect in the pro pathway program still listed at the Division I school he was headed to) get p.college set to it, the
 * college they had kept as what generation read. Players in the cache (everyone but retired players, whose views and exports read
 * getPreDraftSchool anyway). Idempotent: once synced, nothing changes. Returns how many players changed.
 */
export const syncPreDraftSchools = async () => {
	if (__SPORT !== "basketball") {
		return 0;
	}
	let count = 0;
	for (const p of await idb.cache.players.getAll()) {
		const final = getCareerSchool(p);
		if (final === undefined || p.college === final) {
			continue;
		}
		if ((p.real || p.linkedCollege) && (p.college ?? "") !== "") {
			continue;
		}
		if (syncCollegeToPath(p, p.college ?? "")) {
			await idb.cache.players.put(p);
			count += 1;
		}
	}
	return count;
};

/**
 * His college was edited by hand (Customize Player): his pre-draft path ends there now. His last stop (the run of seasons at the school
 * his path ended at) and those seasons' stats rows are renamed, so his bio and his College/Overseas page still agree.
 */
export const renamePathSchool = (
	p: {
		college: string;
		real?: boolean;
		linkedCollege?: unknown;
		preDraftCareer?: Player["preDraftCareer"];
		stats: { tid: number; season: number; teamName?: string }[];
		draft: { year: number };
	},
	oldCollege: string | undefined,
) => {
	const career = p.preDraftCareer;
	const final = getCareerSchool(p);
	if (
		!career ||
		final === undefined ||
		p.real ||
		p.linkedCollege ||
		p.college === "" ||
		p.college === final ||
		p.college === oldCollege
	) {
		return;
	}
	const seasons = new Set<number>();
	for (let i = career.years.length - 1; i >= 0; i--) {
		const year = career.years[i]!;
		if (year.school !== final) {
			break;
		}
		year.school = p.college;
		seasons.add(year.season);
	}
	delete career.collegeInput;
	for (const row of p.stats) {
		if (
			row.tid === PLAYER.DOES_NOT_EXIST &&
			row.season <= p.draft.year &&
			seasons.has(row.season) &&
			row.teamName === final
		) {
			row.teamName = p.college;
		}
	}
};

export const toCollegeProspect = (
	p: Player,
	draftYear: number,
): CollegeProspect => {
	const ratingsRow = last(p.ratings);
	const ratings = {} as Ratings;
	for (const key of RATING_KEYS) {
		ratings[key] = (ratingsRow as any)[key];
	}
	// Expanded ratings: steals and blocks read perimeter/interior defense and wingspan
	if (expandedRatingsApply(ratingsRow as any)) {
		const r = ratingsRow as any;
		ratings.wng = r.wng;
		ratings.pdef = r.pdef;
		ratings.idef = r.idef;
		ratings.oreb = r.oreb;
		ratings.dreb = r.dreb;
		ratings.csh = r.csh;
		ratings.dsh = r.dsh;
		ratings.bsc = r.bsc;
	}
	// Sub-ratings (setting on): blocks, steals, threes, assists, turnovers and the rebounding split read them
	if (subRatingsOn() && isValidSubArray((ratingsRow as any).sub)) {
		ratings.subOff = subOffsets((ratingsRow as any).sub, ratingsRow as any);
	}

	// No projection for classes years away: prospects don't develop before they're drafted (only players on a team or in free agency
	// do, in the preseason), so the ratings a prospect has now are the ones he has in his draft year. Projecting them forward (as
	// this used to) gave classes 3-6 years out ratings 10-25 points too high, which inflated their scoring, assists, 3-point volume
	// and percentages and made everyone a three-point shooter
	const ovr = ratingsRow.ovr;

	return {
		key: String(p.pid),
		age: draftYear - p.born.year,
		ovr,
		pot: ratingsRow.pot,
		pos: ratingsRow.pos,
		ratings,
		college: getGenerationCollege(p),
		...(p.real || p.linkedCollege ? { fixedSchool: true } : {}),
		...(p.linkedCollege ? { linked: true } : {}),
		bornLoc: p.born.loc,
		heightInches: p.hgt,
		...(p.draftClassShapeInjury ? { injuryHistory: true } : {}),
		// Pre-Draft Injuries & Combine Medicals: low durability means more injuries before the draft (his score in his draft year)
		...(featureOn("preDraftMedicals") && traitsEnabled()
			? { durability: getPlayerTraitScores(p, draftYear).durability }
			: {}),
		lateness: trajectoryLatenessOf(p),
	};
};

export type GenerateCollegeStatsOptions = {
	draftYear: number;
	seed: string;
	// Skip prospects who already have college rows (for classes where only some prospects need them, like when a new class is topped off after an import). Default false, which replaces whatever is there.
	onlyMissing?: boolean;
	// Give prospects with a blank college one, like a pro club or prep program for international prospects. Default true
	fillBlankColleges?: boolean;
	// Only these prospects (default: all of the class, or all missing stats with onlyMissing)
	pids?: number[];
	// Keep the class's stored college season (schedule, results, bracket) as it is, prospects' places in it included, and only remake the stats. For upgradeCollegeStats
	keepSeason?: boolean;
};

/**
 * Generate college stats and honors for the undrafted prospects of one draft class, as pre-draft stats rows (tid DOES_NOT_EXIST) and pre-draft awards (type prefixed with "College: "). They replace any pre-draft rows in the draft year and five seasons before it, so running this again does not give duplicates. Ratings, value and everything else about a prospect's pro career is untouched, except that a blank college can be filled in.
 */
export const generateCollegeStats = async ({
	draftYear,
	seed,
	onlyMissing,
	fillBlankColleges,
	pids,
	keepSeason,
}: GenerateCollegeStatsOptions) => {
	if (__SPORT !== "basketball") {
		return { numPlayers: 0, numSeasons: 0, numHonors: 0 };
	}

	const classPlayers = await getProspects(draftYear);
	let players = classPlayers;
	if (onlyMissing) {
		players = players.filter((p) => !hasPreDraftStats(p));
	}
	if (pids) {
		const pidSet = new Set(pids);
		players = players.filter((p) => pidSet.has(p.pid));
	}

	const prospects = players.map((p) => toCollegeProspect(p, draftYear));
	const options = {
		seed,
		draftYear,
		fillBlankColleges: fillBlankColleges ?? true,
		// More pre-draft paths: the transfer portal's coaching changes, the pro pathway program, overseas tiers, routes (prep years, academies,
		// small colleges, the NBL's Next Stars...), more leagues
		paths: featureOn("preDraftPaths"),
		// Measured against the whole class, also when only some of it gets stats
		...(players.length < classPlayers.length
			? {
					classProspects: classPlayers.map((p) =>
						toCollegeProspect(p, draftYear),
					),
				}
			: {}),
	};

	// College season (conference tournaments, March Madness) of the draft year, built from every prospect in the class
	let ncaa: ClassNcaaSeason | undefined;
	if (featureOn("collegeSeason") && players.length > 0) {
		ncaa = await buildNcaaSeasonForClass({
			draftYear,
			seed,
			classPlayers,
			targets: players,
			targetProspects: prospects,
			options,
			reuse: keepSeason ? "all" : !!onlyMissing || !!pids,
		});
	}
	const ncaaSeason: NcaaSeason | undefined = ncaa?.season;

	// Class-aware teams: teammates from other classes (and from this one, with stats already), and team seasons other classes' college
	// seasons played
	const teamContext = await getClassTeamContext({
		draftYear,
		targets: new Set(players.map((p) => p.pid)),
		toProspect: toCollegeProspect,
		paths: options.paths,
	});

	const results = generateCollegeClass(prospects, {
		...options,
		ncaaSeason,
		injuries: featureOn("preDraftMedicals"),
		...teamContext,
	});
	const resultsByKey = new Map(results.map((result) => [result.key, result]));

	let numSeasons = 0;
	let numHonors = 0;
	for (const p of players) {
		const result = resultsByKey.get(String(p.pid));
		if (!result) {
			continue;
		}

		const rows = result.seasons.map((season) => {
			const row: any = makeBlankPreDraftStatsRow(season.season);
			for (const [key, value] of Object.entries(season.stats)) {
				row[key] = value;
			}
			for (const [key, value] of Object.entries(season.max)) {
				row[key] = value;
			}
			row.teamName = season.school;
			return row;
		});

		p.stats = replacePreDraftStats(p.stats, rows, draftYear);
		// Sub-ratings read: the current version; otherwise generation is the same as the version before them
		const prospect = prospects.find((x) => x.key === String(p.pid));
		p.collegeStatsV =
			prospect?.ratings.subOff !== undefined
				? COLLEGE_STATS_VERSION
				: COLLEGE_STATS_VERSION_BASE;
		p.awards = replacePreDraftAwards(p.awards, result.honors, draftYear);
		// His years before the draft. The recruiting ranking is set below, against the rest of his high school class
		if (result.career) {
			p.preDraftCareer = structuredClone(result.career);
		} else {
			delete p.preDraftCareer;
		}
		// His college is where his path ends (a transfer's last school, the pro pathway program, an overseas club...), so his bio and his
		// College/Overseas page agree. With no path (no seasons), a blank college is still filled in with his destination
		const input = prospect?.college ?? p.college ?? "";
		if (result.career) {
			syncCollegeToPath(p, input);
		} else if (p.college === "" && result.school !== "") {
			p.college = result.school;
		}

		numSeasons += rows.length;
		numHonors += result.honors.length;
	}
	await assignRecruitRanks(players);
	for (const p of players) {
		if (resultsByKey.has(String(p.pid))) {
			await idb.cache.players.put(p);
		}
	}

	await storeCollegeSeasonMarkers({
		draftYear,
		ncaa,
		targets: players,
		results: resultsByKey,
	});

	return { numPlayers: players.length, numSeasons, numHonors };
};

/**
 * Remove college stats and honors from a class's undrafted prospects.
 */
export const removeCollegeStats = async (draftYear: number) => {
	const players = await getProspects(draftYear);
	let numPlayers = 0;
	for (const p of players) {
		const stats = replacePreDraftStats(p.stats, [], draftYear);
		const awards = replacePreDraftAwards(p.awards, [], draftYear);
		if (
			stats.length !== p.stats.length ||
			awards.length !== p.awards.length ||
			p.collegeSeason ||
			p.preDraftCareer
		) {
			p.stats = stats;
			p.awards = awards;
			delete p.collegeSeason;
			delete p.preDraftCareer;
			delete p.collegeStatsV;
			numPlayers += 1;
			await idb.cache.players.put(p);
		}
	}
	return { numPlayers };
};

/**
 * Prospect skill knee (docs/audit-prospects.md): each generated prospect's skill ratings, once, after everything that shapes a new class
 * (the class steps, his pre-draft trajectory, the class shape) and before his college stats, which read them. His ovr is kept (pot and
 * value follow from the same ovr and age), and his sub-ratings are drawn again from the new bases (same seed, same build).
 */
const kneeNewProspects = async (years: number[]) => {
	if (!prospectSkillKneeOptions.enabled) {
		return;
	}
	const prospects = (
		await idb.cache.players.indexGetAll("playersByTid", PLAYER.UNDRAFTED)
	).filter((p) => p.genVar && !p.genVar.k && years.includes(p.draft.year));
	const changed = [];
	for (const p of prospects) {
		p.genVar!.k = 1;
		if (kneeProspectSkills(p.ratings.at(-1))) {
			await player.develop(p, 0);
			await player.updateValues(p);
			changed.push(p);
		}
	}
	assignClassSubs(changed);
	for (const p of prospects) {
		await idb.cache.players.put(p);
	}
};

/**
 * What happens to a newly created draft class (each season's new class, all classes at league creation, imported or topped off classes), in this order since stats depend on ratings:
 * 0. "Draft Class Shapes": a class generated from scratch (marked pending when it was made) gets its shape, once
 * 1. "Re-randomize ratings when a new draft class is created": prospects never regenerated get rebuilt with the league's saved regenerator settings
 * 2. "Auto-generate college/overseas stats for new draft classes": prospects without pre-draft stats get them
 * Both are seeded from the league and the class year, and only ever touch undrafted prospects. draftYears defaults to every class with prospects.
 */
export const processNewDraftClasses = async (
	draftYears?: number[],
	options?: {
		// false for a class that was imported and only topped off, so imported ratings are kept
		rerandomize?: boolean;
		// false to leave out the automatic college stats (a class of forced scrubs)
		stats?: boolean;
	},
) => {
	if (__SPORT !== "basketball") {
		return;
	}
	let years = draftYears;
	if (!years) {
		const prospects = await idb.cache.players.indexGetAll(
			"playersByTid",
			PLAYER.UNDRAFTED,
		);
		years = [...new Set(prospects.map((p) => p.draft.year))];
	}
	years = [...years].sort((a, b) => a - b);
	// Prospect variety: the hidden trajectory of the seasons new prospects developed before they had a pid, before anything reads the class
	const prospects = await idb.cache.players.indexGetAll(
		"playersByTid",
		PLAYER.UNDRAFTED,
	);
	for (const p of prospects) {
		if (p.genVar?.pre && years.includes(p.draft.year)) {
			if (applyPreDraftTrajectory(p)) {
				await player.develop(p, 0);
				await player.updateValues(p);
			}
			await idb.cache.players.put(p);
		}
	}
	for (const draftYear of years) {
		await applyPendingShape(draftYear);
	}
	await kneeNewProspects(years);

	const rerandomize =
		g.get("rerandomizeDraftClassRatings") && options?.rerandomize !== false;
	// Also off with the College Stats switch of League Extras
	const stats =
		options?.stats !== false && featureOption<boolean>("generateCollegeStats");
	if (!rerandomize && !stats) {
		return;
	}
	for (const draftYear of years) {
		if (rerandomize) {
			await autoRegenerateClass(
				draftYear,
				g.get("draftClassRegenSettings") as any,
			);
		}
		if (stats) {
			await generateCollegeStats({
				draftYear,
				seed: `${g.get("lid")}-${draftYear}-auto`,
				onlyMissing: true,
			});
		}
	}
};

/**
 * Existing leagues: remake the college stats of undrafted prospects whose stats were generated by an older version of the model (COLLEGE_STATS_VERSION). Version 1 projected the ratings of classes years away forward as if prospects developed before the draft, which they don't, so most classes had inflated, same-looking lines. Only prospects with generated stats (a stored career) are touched, never imported rows without one or drafted players. Generation is deterministic: each class is remade with the seed it was generated with (stored with its college season, otherwise the automatic seed), and its college season (schedule, results, bracket) is kept as it was. Returns the draft years remade.
 */
export const upgradeCollegeStats = async () => {
	if (__SPORT !== "basketball") {
		return [];
	}
	const prospects = await idb.cache.players.indexGetAll(
		"playersByTid",
		PLAYER.UNDRAFTED,
	);
	const stale = prospects.filter(
		(p) =>
			p.preDraftCareer !== undefined &&
			((p.collegeStatsV ?? 1) < COLLEGE_STATS_VERSION_BASE ||
				// Sub-ratings turned on: stats made without them are remade once (with them, so they're marked the current version)
				(subRatingsOn() &&
					(p.collegeStatsV ?? 1) < COLLEGE_STATS_VERSION &&
					isValidSubArray((p.ratings.at(-1) as any).sub))),
	);
	const years = [...new Set(stale.map((p) => p.draft.year))].sort(
		(a, b) => a - b,
	);
	for (const draftYear of years) {
		await generateCollegeStats({
			draftYear,
			seed: classStatsSeed(prospects, draftYear),
			pids: stale.filter((p) => p.draft.year === draftYear).map((p) => p.pid),
			keepSeason: true,
			fillBlankColleges: true,
		});
	}
	return years;
};

// The seed a class's college stats were generated with (stored with its college season, otherwise the automatic seed)
const classStatsSeed = (prospects: Player[], draftYear: number) => {
	const counts = new Map<string, number>();
	for (const p of prospects) {
		if (p.draft.year === draftYear && p.collegeSeason?.season === draftYear) {
			const seed = p.collegeSeason.seed;
			counts.set(seed, (counts.get(seed) ?? 0) + 1);
		}
	}
	return (
		[...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ??
		`${g.get("lid")}-${draftYear}-auto`
	);
};

/**
 * Regenerate Ratings: remake the generated college/overseas stats of prospects whose ratings were rebuilt, so the pre-draft story (and
 * the scouting report's evidence that reads it) matches the new build. Deterministic, with the class's own seed, and the class's college
 * season (schedule, results, bracket) is kept. Only prospects with generated stats (a stored career) are touched, never imported rows.
 */
export const remakeCollegeStatsFor = async (
	draftYear: number,
	pids: number[],
) => {
	if (__SPORT !== "basketball" || pids.length === 0) {
		return 0;
	}
	const prospects = await getProspects(draftYear);
	const which = new Set(pids);
	const targets = prospects.filter(
		(p) => which.has(p.pid) && p.preDraftCareer !== undefined,
	);
	if (targets.length === 0) {
		return 0;
	}
	await generateCollegeStats({
		draftYear,
		seed: classStatsSeed(prospects, draftYear),
		pids: targets.map((p) => p.pid),
		keepSeason: true,
		fillBlankColleges: true,
	});
	return targets.length;
};

// Kept for callers of the old name
export const autoGenerateCollegeStats = processNewDraftClasses;

/**
 * The "all classes" button on Draft Scouting: college/overseas stats for every upcoming class, each with its own seed derived from the given one. onlyMissing keeps prospects who already have stats.
 */
export const generateCollegeStatsAllClasses = async ({
	seed,
	onlyMissing,
}: {
	seed: string;
	onlyMissing: boolean;
}) => {
	const prospects = await idb.cache.players.indexGetAll(
		"playersByTid",
		PLAYER.UNDRAFTED,
	);
	const years = [...new Set(prospects.map((p) => p.draft.year))].sort(
		(a, b) => a - b,
	);
	const classes = [];
	for (const draftYear of years) {
		classes.push({
			draftYear,
			...(await generateCollegeStats({
				draftYear,
				seed: `${seed}|${draftYear}`,
				onlyMissing,
			})),
		});
	}
	return { classes };
};
