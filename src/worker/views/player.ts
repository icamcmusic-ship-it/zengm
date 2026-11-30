import { featureOn } from "../util/nativeFeatures.ts";
import { getPlayerRankings } from "../util/playerRankingsData.ts";
import { hofWatchFor, seasonFracs } from "../core/hallOfFame/watch.ts";
import { hofBallotOn } from "../core/hallOfFame/index.ts";
import { getPreDraftRank } from "../core/draft/preDraftRanks.ts";
import {
	getTraitViewContext,
	getTraitsForView,
} from "../util/playerTraitsView.ts";
import {
	PLAYER,
	PLAYER_STATS_TABLES,
	RATINGS,
	getPlayerStatsTableStats,
	PLAYER_SUMMARY,
	DEFAULT_JERSEY,
} from "../../common/constants.ts";
import { player } from "../core/index.ts";
import { isCollege } from "../core/college/isCollege.ts";
import { archetypeInfoForPlayer } from "../core/player/archetype.ts";
import { tieredBadgesForPlayer } from "../core/player/tieredBadges.ts";
import { idb } from "../db/index.ts";
import { playerValueIndex } from "../util/valueData.ts";
import { g, helpers } from "../util/index.ts";
import { COACH_ROLE_NAMES } from "../../common/staff.ts";
import type { Gm } from "../../common/types.ts";
import type {
	MenuItemHeader,
	MenuItemLink,
	Player,
	PlayerAwardBuiltIn,
	PlayerStatAttr,
	PlayerAwardSimple,
} from "../../common/types.ts";
import { defineView, keepType } from "../util/defineView.ts";
import { last, orderBy } from "../../common/utils.ts";
import {
	getPreDraftAwards,
	getPreDraftSchool,
	getPreDraftStats,
} from "../../common/preDraft.ts";
import { formatEventText } from "../util/formatEventText.ts";
import { upgradeFace } from "../util/face.ts";
import { choice } from "../../common/random.ts";
import { getTeamColors } from "../util/getTeamColors.ts";
import { getTeamInfoBySeason } from "../util/getTeamInfoBySeason.ts";
import { processPlayersHallOfFame } from "../util/processPlayersHallOfFame.ts";
import { getGroupPrefix } from "../core/awards/prefixes.ts";
import type { LeagueUrlParts } from "../../ui/router/types.ts";
import { getHealthInfo } from "../core/player/getHealthInfo.ts";
import { getExpectedReturnDayFinder } from "../core/player/injuryRecovery.ts";
import type { RouteParams } from "../../ui/router/types.ts";
import { ratingsKeysForView } from "../core/player/expandedRatings.ts";
import { getRealComps } from "../core/draft/realComps.ts";
import { playerFaceDisplay, playerFaceHistory } from "../util/faceAging.ts";
import {
	ADV_STAT_TYPES,
	careerAdv,
	mergeMatchupLog,
	type MatchupLog,
	isAdvStat,
	shotZones,
	sumAdv,
} from "../../common/advStats.ts";
import { getActiveSeasonSelector } from "../db/merged/players.ts";
import { getStashInfo } from "../core/draftStash/index.ts";
import { careerEndingsOn } from "../core/player/careerEndings.ts";
import {
	POST_CAREER_TEXT,
	RETIRE_REASON_TEXT,
} from "../../common/careerEndings.ts";

export const processInputs = (
	params: RouteParams<"player"> | RouteParams<"relatives">,
) => {
	return {
		pid: params.pid !== undefined ? Number.parseInt(params.pid) : undefined,
	};
};

export const getPlayerProfileStats = () => {
	const stats = new Set<PlayerStatAttr>();
	for (const info of Object.values(PLAYER_STATS_TABLES)) {
		for (const stat of getPlayerStatsTableStats(info.stats)) {
			stats.add(stat);
		}
	}

	return Array.from(stats);
};

// League leaders are not computed for the Advanced Tracking Stats (rates of very different volumes, and many of them)
export const getLeaderProfileStats = () =>
	getPlayerProfileStats().filter((stat) => !isAdvStat(stat));

export type PlayerAwardBuiltInWithPrefix = PlayerAwardBuiltIn & {
	groupPrefix?: string;
};

export const getPlayer = async <
	SeasonRange extends [number, number] | undefined = undefined,
>(
	pRaw: Player,
	seasonRange?: SeasonRange,
) => {
	const stats = getPlayerProfileStats();

	const p = await player.format(pRaw, {
		attrs: [
			"pid",
			"name",
			"tid",
			"abbrev",
			"age",
			"ageAtDeath",
			"hgt",
			"weight",
			"born",
			"diedYear",
			"contract",
			"draft",
			"face",
			"injury",
			"injuries",
			"salaries",
			"salariesTotal",
			"awards",
			"imgURL",
			"watch",
			"college",
			"classYear",
			"recruit",
			"collegeExit",
			"relatives",
			"untradable",
			"jerseyNumber",
			"experience",
			"note",
			"srID",
		],
		ratings: [
			"season",
			"abbrev",
			"tid",
			"age",
			"ovr",
			"pot",
			...ratingsKeysForView(RATINGS),
			"skills",
			"badges",
			"pos",
			"injuryIndex",
			// Sub-ratings (basketball, the subRatings setting; undefined otherwise)
			"sub",
			// Development breakdown (basketball; undefined on old rows)
			"devParts",
		],
		stats: ["season", "tid", "abbrev", "age", "jerseyNumber", ...stats],
		seasonType: ["regularSeason", "playoffs", "combined"],
		showRookies: true,
		fuzz: true,
		mergeStats: "totAndTeams",
		seasonRange,
	});

	if (!p) {
		return;
	}

	// Pre-draft (college) rows are not part of the main stats or the career totals, so get them separately. See common/preDraft.ts
	const preDraftRaw = getPreDraftStats(pRaw).filter((row) => !row.playoffs);
	let preDraftStats: ((typeof p.stats)[number] & { teamName: string })[] = [];
	if (preDraftRaw.length > 0) {
		const preDraft = await player.format(pRaw, {
			stats: ["season", "tid", "abbrev", "age", "jerseyNumber", ...stats],
			seasonType: "regularSeason",
			preDraftStats: "only",
			mergeStats: "none",
		});

		// Rows come back in the same order as p.stats, so the school name (which is not a stat) can be matched up by index
		if (preDraft && preDraft.stats.length === preDraftRaw.length) {
			preDraftStats = preDraft.stats.map((row, i) => ({
				...row,
				teamName: preDraftRaw[i]!.teamName ?? getPreDraftSchool(pRaw),
			})) as any;
		}
	}
	// College mode: NIT games, kept apart from the national tournament's postseason stats
	let nitStats: {
		season: number;
		abbrev: string;
		tid: number;
		gp: number;
		min: number;
		pts: number;
		trb: number;
		ast: number;
		stl: number;
		blk: number;
		fgp: number;
		tpp: number;
		ftp: number;
	}[] = [];
	if (isCollege() && (pRaw.nitStats?.length ?? 0) > 0) {
		const nit = await player.format(
			{ ...pRaw, stats: pRaw.nitStats! },
			{
				stats: [
					"season",
					"tid",
					"abbrev",
					"gp",
					"min",
					"pts",
					"trb",
					"ast",
					"stl",
					"blk",
					"fgp",
					"tpp",
					"ftp",
				],
				seasonType: "playoffs",
				mergeStats: "none",
			},
		);
		nitStats = ((nit?.stats ?? []) as typeof nitStats).filter(
			(row) => (row.gp ?? 0) > 0,
		);
	}
	const earlierHonors = getPreDraftAwards(pRaw).map((award) => ({
		season: award.season,
		type: award.type!,
	}));

	return {
		...p,

		// Set by "Regenerate ratings"
		build: pRaw.ratingsBuild?.name,

		// Derived from his ratings, stored at each preseason (basketball)
		archetype: await archetypeInfoForPlayer(pRaw),

		// 2K Badges (League Extra): his tiered badges this season, by category (no numbers under the no visible ratings challenge)
		tieredBadges: await tieredBadgesForPlayer(
			pRaw,
			!!g.get("challengeNoRatings") && pRaw.tid !== PLAYER.RETIRED,
		),

		// Filter out rows with no games played
		stats: p.stats.filter((row) => (row.gp ?? 0) > 0),

		preDraftStats: preDraftStats.filter((row) => (row.gp ?? 0) > 0),
		earlierHonors,
		nitStats,

		// His team's college season in his draft year (conference tournaments, March Madness)
		collegeSeason: featureOn("collegeSeason")
			? pRaw.collegeSeason?.summary
			: undefined,

		// Injury history by body part, and the injuryDepth setting's state (see core/player/injuryDepth.ts)
		healthInfo: {
			...getHealthInfo(pRaw),
			// Injury outlook: when he's expected back, from the schedule
			returnDay:
				pRaw.injury.gamesRemaining > 0
					? (await getExpectedReturnDayFinder())(
							pRaw.tid,
							pRaw.injury.gamesRemaining,
						)
					: undefined,
		},

		// Frozen Pre-draft Ranks setting: his rank on the scouts' list when his class's draft started, and the overall pick he went at
		preDraftRankInfo: await preDraftRankInfo(pRaw),

		// Real Player Comps (draft prospects only): the closest real NBA players to his ratings as the scouts see them
		realComps: (await getRealComps([pRaw])).get(pRaw.pid),

		// Handle prefixing awards
		awards: p.awards.map(
			(award): PlayerAwardSimple | PlayerAwardBuiltInWithPrefix => {
				if (award.type === undefined && award.group) {
					const { group, ...awardWithoutGroup } = award;
					return {
						...awardWithoutGroup,
						groupPrefix: getGroupPrefix(award, award.season),
					};
				}

				return award;
			},
		),
	};
};

const preDraftRankInfo = async (pRaw: Player) => {
	if (isCollege()) {
		return undefined;
	}
	const rank = await getPreDraftRank(pRaw);
	if (!rank) {
		return undefined;
	}
	return {
		r: rank.r,
		src: rank.src,
		overall:
			pRaw.draft.round > 0
				? (pRaw.draft.round - 1) * Math.max(1, g.get("numActiveTeams")) +
					pRaw.draft.pick
				: undefined,
	};
};

export const getCommon = async (
	pid: number | undefined,
	season: number | undefined,
	view:
		| "player"
		| "player_game_log"
		| "player_pre_draft"
		| "player_traits"
		| "player_scouting",
) => {
	if (pid === undefined) {
		// https://stackoverflow.com/a/59923262/786644
		const returnValue = {
			type: "error" as const,
			errorMessage: "Player not found.",
		};
		return returnValue;
	}

	const pRaw = await idb.merged.players.get(pid);

	if (!pRaw) {
		// https://stackoverflow.com/a/59923262/786644
		const returnValue = {
			type: "error" as const,
			errorMessage: "Player not found.",
		};
		return returnValue;
	}

	await upgradeFace(pRaw);

	const pWithoutMood = await getPlayer(pRaw);

	if (!pWithoutMood) {
		// https://stackoverflow.com/a/59923262/786644
		const returnValue = {
			type: "error" as const,
			errorMessage: "Player not found.",
		};
		return returnValue;
	}

	const p = {
		...pWithoutMood,
		// (no mood for a stashed player: he has no contract to be happy with until he is brought over)
		mood:
			pWithoutMood.tid !== PLAYER.RETIRED && pWithoutMood.tid !== PLAYER.STASHED
				? await player.moodInfos(pRaw)
				: undefined,
	};

	// Account for extra free agent demands
	if (p.mood && p.tid === PLAYER.FREE_AGENT) {
		p.contract.amount = p.mood.user.contractAmount / 1000;
	}

	const willingToSign = !!(p.mood && p.mood.user && p.mood.user.willing);

	const retired = p.tid === PLAYER.RETIRED;

	let teamName = "";
	if (p.tid >= 0) {
		teamName = `${g.get("teamInfoCache")[p.tid]?.region} ${
			g.get("teamInfoCache")[p.tid]?.name
		}`;
	} else if (p.tid === PLAYER.FREE_AGENT) {
		// College: the only free agents are players in the transfer portal
		teamName = isCollege() ? "Transfer Portal" : "Free Agent";
	} else if (
		p.tid === PLAYER.UNDRAFTED ||
		p.tid === PLAYER.UNDRAFTED_FANTASY_TEMP
	) {
		teamName = "Draft Prospect";
	} else if (p.tid === PLAYER.RETIRED) {
		teamName = "Retired";
	} else if (p.tid === PLAYER.STASHED && pRaw.stash) {
		const info = g.get("teamInfoCache")[pRaw.stash.tid];
		teamName = `Stashed overseas (${info?.region} ${info?.name} rights)`;
	}

	const teams = await idb.cache.teams.getAll();

	const jerseyNumberInfos: {
		number: string;
		start: number;
		end: number;
		t?: {
			tid: number;
			colors: [string, string, string];
			jersey?: string;
			name: string;
			region: string;
		};
		retiredIndex: number;
	}[] = [];
	let prevKey: string = "";
	for (const ps of p.stats) {
		const jerseyNumber = ps.jerseyNumber;
		if (jerseyNumber === undefined || ps.gp === 0 || ps.tid === PLAYER.TOT) {
			continue;
		}

		const ts = await getTeamInfoBySeason(ps.tid, ps.season);
		let t;
		if (ts && ts.colors && ts.name !== undefined && ts.region !== undefined) {
			t = {
				tid: ps.tid,
				colors: ts.colors,
				jersey: ts.jersey,
				name: ts.name,
				region: ts.region,
			};
		}

		// Don't include jersey in key, because it's not visible in the jersey number display
		const key = JSON.stringify([
			jerseyNumber,
			t?.tid,
			t?.colors?.map((x) => x.toUpperCase()),
			t?.name,
			t?.region,
		]);

		if (key === prevKey) {
			const prev = jerseyNumberInfos.at(-1)!;
			prev.end = ps.season;
		} else {
			const t2 = teams[ps.tid];
			const retiredIndex =
				t2?.retiredJerseyNumbers?.findIndex(
					(info) => info.pid === pid && info.number === jerseyNumber,
				) ?? -1;

			jerseyNumberInfos.push({
				number: jerseyNumber,
				start: ps.season,
				end: ps.season,
				t,
				retiredIndex,
			});
		}

		prevKey = key;
	}

	let teamColors;
	let teamJersey;
	let bestPos;
	if (p.tid === PLAYER.RETIRED) {
		const info = processPlayersHallOfFame([p])[0]!;
		const legacyTid = info.legacyTid;
		bestPos = info.bestPos;

		// Randomly pick a season that he played on this team, and use that for colors
		const teamJerseyNumberInfos = jerseyNumberInfos.filter(
			(info) => info.t && info.t.tid === legacyTid,
		);
		if (teamJerseyNumberInfos.length > 0) {
			const info = choice(teamJerseyNumberInfos);
			if (info.t) {
				teamColors = info.t.colors;
				teamJersey = info.t.jersey;
			}
		}
	} else {
		bestPos = last(p.ratings).pos;
	}
	if (teamColors === undefined) {
		teamColors = await getTeamColors(p.tid);
	}
	if (teamJersey === undefined) {
		teamJersey = (await idb.cache.teams.get(p.tid))?.jersey ?? DEFAULT_JERSEY;
	}

	// Quick links to other players...
	let customMenu: MenuItemHeader | undefined;
	let customMenuInfo:
		| {
				title: string;
				players: Player[];
		  }
		| undefined;
	if (p.tid >= 0) {
		// ...on same team

		customMenuInfo = {
			title: "Roster",
			players: await idb.cache.players.indexGetAll("playersByTid", p.tid),
		};
	} else if (p.tid === PLAYER.FREE_AGENT) {
		// ...also free agents

		customMenuInfo = {
			title: "Free Agents",
			players: await idb.cache.players.indexGetAll("playersByTid", p.tid),
		};
	} else if (p.tid === PLAYER.UNDRAFTED) {
		// ...in same draft class

		customMenuInfo = {
			title: "Draft Class",
			players: (
				await idb.cache.players.indexGetAll("playersByTid", p.tid)
			).filter((p2) => p2.draft.year === p.draft.year),
		};
	}

	if (customMenuInfo) {
		const children: MenuItemLink[] = orderBy(
			customMenuInfo.players,
			"value",
			"desc",
		).map((p2) => {
			const ratings = last(p2.ratings);

			const age = g.get("season") - p2.born.year;

			let description = `${age}yo`;

			if (!g.get("challengeNoRatings")) {
				const ovr = player.fuzzRating(ratings.ovr, ratings.fuzz);
				const pot = player.fuzzRating(ratings.pot, ratings.fuzz);

				description += `, ${ovr}/${pot}`;
			}

			const path: LeagueUrlParts =
				view === "player_game_log"
					? ["player_game_log", p2.pid, season]
					: view === "player_pre_draft"
						? ["player_pre_draft", p2.pid]
						: view === "player_traits"
							? ["player_traits", p2.pid]
							: view === "player_scouting"
								? ["player_scouting", p2.pid]
								: ["player", p2.pid];

			return {
				type: "link",
				league: true,
				path,
				text: `${ratings.pos} ${p2.firstName} ${p2.lastName} (${description})`,
			};
		});

		customMenu = {
			type: "header",
			long: customMenuInfo.title,
			short: customMenuInfo.title,
			league: true,
			children,
		};
	}

	const statSummary = Object.values(PLAYER_SUMMARY);

	let statTables;
	if (__SPORT === "baseball" && (bestPos === "SP" || bestPos === "RP")) {
		// Primarily a pitcher, so show pitching stats first - keep in sync with playerGameLog.ts
		statTables = Object.keys(PLAYER_STATS_TABLES).map((type) => {
			if (type === "pitching") {
				return PLAYER_STATS_TABLES.batting!;
			}

			if (type === "batting") {
				return PLAYER_STATS_TABLES.pitching!;
			}

			return PLAYER_STATS_TABLES[type]!;
		});
	} else {
		statTables = Object.values(PLAYER_STATS_TABLES);
	}

	// Advanced Tracking Stats: their tables only for a player with tracking stats
	if (
		__SPORT === "basketball" &&
		!pRaw.advCareer &&
		!pRaw.stats.some((row) => row.adv)
	) {
		const advTables = new Set(
			ADV_STAT_TYPES.map((key) => PLAYER_STATS_TABLES[key]),
		);
		statTables = statTables.filter((table) => !advTables.has(table));
	}

	let teamURL;
	if (p.tid >= 0) {
		teamURL = helpers.leagueUrl(["roster", `${p.abbrev}_${p.tid}`]);
	} else if (p.tid === PLAYER.FREE_AGENT) {
		teamURL = helpers.leagueUrl([
			isCollege() ? "college_portal" : "free_agents",
		]);
	} else if (
		p.tid === PLAYER.UNDRAFTED ||
		p.tid === PLAYER.UNDRAFTED_FANTASY_TEMP
	) {
		teamURL = helpers.leagueUrl(["draft_scouting"]);
	} else if (p.tid === PLAYER.STASHED && pRaw.stash) {
		const abbrev = g.get("teamInfoCache")[pRaw.stash.tid]?.abbrev;
		teamURL = helpers.leagueUrl(["roster", `${abbrev}_${pRaw.stash.tid}`]);
	}

	if (season !== undefined) {
		// Age/experience
		if (p.stats.length > 0) {
			const offset = season - g.get("season");
			p.age = Math.max(0, p.age + offset);
			const offset2 = season - p.stats.at(-1)!.season;
			p.experience = Math.max(0, p.experience + offset2);

			// Jersey number
			const stats = p.stats.findLast(
				(row) => row.season === season && !row.playoffs && row.tid >= 0,
			);
			if (stats) {
				if (stats.jerseyNumber !== undefined) {
					p.jerseyNumber = stats.jerseyNumber;
				}

				const info = await getTeamInfoBySeason(stats.tid, stats.season);
				if (info) {
					teamName = `${info.region} ${info.name}`;
					teamColors = info.colors;
					teamJersey = info.jersey;
				}

				teamURL = helpers.leagueUrl([
					"roster",
					`${stats.abbrev}_${stats.tid}`,
					season,
				]);
			}
		}
	}

	let randomDebutsForeverPids;
	if (g.get("randomDebutsForever") !== undefined && p.srID !== undefined) {
		randomDebutsForeverPids = [];
		for await (const { value: p2 } of idb.league
			.transaction("players")
			.store.index("srID")
			.iterate(p.srID)) {
			randomDebutsForeverPids.push(p2.pid);
		}

		// No point showing if there are no other versions
		if (randomDebutsForeverPids.length === 1) {
			randomDebutsForeverPids = undefined;
		}
	}

	return {
		type: "normal" as const,
		bestPos,
		customMenu,
		jerseyNumberInfos,
		pRaw,
		pid,
		player: p,
		randomDebutsForeverPids,
		retired,
		// Draft-and-stash: his rights while he plays abroad, or the Stash option for a user's draft pick
		stashInfo: await getStashInfo(pRaw),
		statSummary,
		statTables,
		teamColors,
		teamJersey,
		teamName,
		teamURL,
		willingToSign,
	};
};

const advSeasonsForPlayer = (pRaw: Player) => {
	if (__SPORT !== "basketball") {
		return [];
	}
	// Only the seasons that still have data: a retired player's are folded into his career total (Keep Career Tracking for Retired
	// Players), which the career option includes
	const rows = pRaw.stats.filter((row) => row.adv && !row.playoffs);
	const career = careerAdv(pRaw.advCareer, rows, "regularSeason");
	if (!career) {
		return [];
	}
	const seasons = [...new Set(rows.map((row) => row.season))];
	return [
		...seasons.map((season) => ({
			season: season as number | "career",
			adv: sumAdv(rows.filter((row) => row.season === season))!,
		})),
		{ season: "career" as const, adv: career },
	];
};

// Defense audit: his defensive matchup log for his latest regular season with one (all his teams), the players he guarded most with
// what they did against him
const matchupLogForPlayer = async (pRaw: Player) => {
	if (__SPORT !== "basketball") {
		return undefined;
	}
	const withLog = pRaw.stats.filter((row) => row.dm && !row.playoffs);
	const season = withLog.at(-1)?.season;
	if (season === undefined) {
		return undefined;
	}
	let log: MatchupLog | undefined;
	for (const row of withLog) {
		if (row.season === season) {
			log = mergeMatchupLog(log, row.dm);
		}
	}
	const entries = Object.entries(log ?? {})
		.map(([pid, row]) => ({
			pid: Number(pid),
			plays: row[0] ?? 0,
			fga: row[1] ?? 0,
			fgm: row[2] ?? 0,
			pts: row[3] ?? 0,
		}))
		.sort((a, b) => b.plays - a.plays)
		.slice(0, 10);
	const rows = [];
	for (const entry of entries) {
		const p = await idb.merged.players.get(entry.pid);
		rows.push({
			...entry,
			name: p ? `${p.firstName} ${p.lastName}` : `Player ${entry.pid}`,
		});
	}
	return { season, rows };
};

// Shot Zones: the league's and each position's zone totals (adv arrays, regular season) for a season. Past seasons don't change, so they
// are cached
const shotZoneRefCache = new Map<
	string,
	{ league: number[]; byPos: Record<string, number[]> }
>();
const shotZoneRefsForSeason = async (season: number) => {
	const key = `${g.get("lid")}|${season}`;
	const cached = shotZoneRefCache.get(key);
	if (cached) {
		return cached;
	}
	const players = await idb.merged.players.getAll(
		getActiveSeasonSelector(season),
	);
	const leagueRows = [];
	const posRows: Record<string, { adv?: number[] }[]> = {};
	for (const p of players) {
		const rows = p.stats.filter(
			(row) => row.season === season && !row.playoffs && row.adv,
		);
		if (rows.length === 0) {
			continue;
		}
		const pos = (
			p.ratings.findLast((r) => r.season <= season) ?? p.ratings.at(-1)
		)?.pos;
		leagueRows.push(...rows);
		if (pos) {
			(posRows[pos] ??= []).push(...rows);
		}
	}
	const out = {
		league: sumAdv(leagueRows) ?? [],
		byPos: Object.fromEntries(
			Object.entries(posRows).map(([pos, rows]) => [pos, sumAdv(rows) ?? []]),
		),
	};
	if (season < g.get("season")) {
		shotZoneRefCache.set(key, out);
	}
	return out;
};

// Shot Zones: references for the player's most recent seasons with zone data (his position that season too)
const shotZoneRefsForPlayer = async (
	pRaw: Player,
	advSeasons: { season: number | "career"; adv: number[] }[],
) => {
	if (__SPORT !== "basketball") {
		return [];
	}
	const seasons = advSeasons
		.filter((row) => row.season !== "career" && shotZones(row.adv))
		.map((row) => row.season as number)
		.slice(-3);
	const out = [];
	for (const season of seasons) {
		const refs = await shotZoneRefsForSeason(season);
		const pos = (
			pRaw.ratings.findLast((r) => r.season <= season) ?? pRaw.ratings.at(-1)
		)?.pos;
		out.push({
			season,
			pos,
			league: refs.league,
			posAdv: pos !== undefined ? refs.byPos[pos] : undefined,
		});
	}
	return out;
};

// Retired players don't change, so no need to update them except on playerMovement
const keepPrevOutput = {
	retired: keepType<boolean>(),
};

export default defineView({
	id: "player",
	processInputs,
	keepPrevOutput,
	load: async ({ inputs, updateEvents, prevInputs, prevOutput }) => {
		if (
			updateEvents.has("firstRun") ||
			updateEvents.has("playerMovement") ||
			!prevOutput.retired ||
			prevInputs?.pid !== inputs.pid
		) {
			const topStuff = await getCommon(inputs.pid, undefined, "player");

			if (topStuff.type === "error") {
				// https://stackoverflow.com/a/59923262/786644
				const returnValue = {
					errorMessage: topStuff.errorMessage,
				};
				return returnValue;
			}

			const p = topStuff.player;

			const eventsAll = orderBy(
				[
					...(await idb.merged.events.getAll({ pid: topStuff.pid })),
					...(p.draft.dpid !== undefined
						? await idb.merged.events.getAll({ dpid: p.draft.dpid })
						: []),
				],
				"eid",
				"asc",
			);
			const feats = eventsAll
				.filter((event) => event.type === "playerFeat")
				.map((event) => {
					return {
						eid: event.eid,
						season: event.season,
						text: helpers.correctLinkLid(g.get("lid"), event.text as any),
					};
				});
			const eventsFiltered = eventsAll.filter((event) => {
				// undefined is a temporary workaround for bug from commit 999b9342d9a3dc0e8f337696e0e6e664e7b496a4
				return !(
					event.type === "award" ||
					event.type === "injured" ||
					event.type === "healed" ||
					event.type === "hallOfFame" ||
					event.type === "playerFeat" ||
					event.type === "tragedy" ||
					event.type === undefined
				);
			});

			const events = [];
			for (const event of eventsFiltered) {
				events.push({
					eid: event.eid,
					text: await formatEventText(event),
					season: event.season,
				});
			}

			const leaders = await player.getLeaders(topStuff.pRaw);

			// Contract value index by season, when it's quick to get (basketball only)
			const valueIndex = featureOn("contractValue")
				? await playerValueIndex(topStuff.pid)
				: undefined;

			// Basketball player traits (estimates only, for prospects and rookies), undefined if the setting is off
			const playerTraits = getTraitsForView(
				topStuff.pRaw,
				await getTraitViewContext(),
			);

			// The raw player stays in the worker: it has things the user isn't supposed to see, like the seeds that give away hidden traits
			const { pRaw: _pRaw, ...topStuffForUI } = topStuff;

			// League Extras "Face Aging": his face in each season it changed (generated faces only)
			const faceHistory =
				featureOn("faceAging") && !topStuff.pRaw.imgURL
					? await playerFaceHistory(topStuff.pRaw)
					: { entries: [] };

			// Advanced Tracking Stats: his summed records by regular season (all teams) and for his career, for the profile section
			const advSeasons = advSeasonsForPlayer(topStuff.pRaw);
			const shotZoneRefs = await shotZoneRefsForPlayer(
				topStuff.pRaw,
				advSeasons,
			);
			const matchupLog = await matchupLogForPlayer(topStuff.pRaw);

			// League extras (Records Book option): all-time and franchise rankings of his totals, from the kept lists
			const rankings = await getPlayerRankings(topStuff.pRaw);

			// Hall of Fame Watch line: his score, projection and chance (basketball, pro leagues, players who have played)
			const hofWatchRaw =
				__SPORT === "basketball" &&
				!isCollege() &&
				topStuff.pRaw.tid !== PLAYER.UNDRAFTED
					? hofWatchFor(topStuff.pRaw, await seasonFracs())
					: undefined;
			const hofWatch = hofWatchRaw
				? { ...hofWatchRaw, ballotOn: hofBallotOn() }
				: undefined;

			// Display-only face changes: playoff beard, expression (never stored)
			const faceDisplay = await playerFaceDisplay(topStuff.pRaw);

			// His post-playing career: coach and GM pages (former players who became coaches or general managers)
			const pid = topStuff.pRaw.pid;
			const exCoach = (await idb.cache.coaches.getAll()).find(
				(c) => c.tree?.exPlayer === pid,
			);
			let exGm: Gm | undefined;
			for (const t of await idb.cache.teams.getAll()) {
				for (const gm of [...(t.gm ? [t.gm] : []), ...(t.formerGms ?? [])]) {
					if (gm.exPlayer === pid) {
						exGm = gm;
					}
				}
			}
			const abbrevOf = (tid: number) =>
				g.get("teamInfoCache")[tid]?.abbrev ?? "?";
			// Stints by season: consecutive seasons in the same job merged
			const roles: { start: number; end?: number; text: string }[] = [];
			for (const row of (exCoach?.stats ?? []).toSorted(
				(a, b) => a.season - b.season,
			)) {
				const text = `${COACH_ROLE_NAMES[row.role]}, ${abbrevOf(row.tid)}`;
				const prev = roles.at(-1);
				if (prev && prev.text === text && prev.end === row.season - 1) {
					prev.end = row.season;
				} else {
					roles.push({ start: row.season, end: row.season, text });
				}
			}
			if (exCoach && exCoach.tid >= 0) {
				const text = `${COACH_ROLE_NAMES[exCoach.role]}, ${abbrevOf(exCoach.tid)}`;
				const prev = roles.at(-1);
				if (prev?.text === text) {
					prev.end = undefined;
				} else {
					roles.push({ start: g.get("season"), text });
				}
			}
			for (const tenure of exGm?.tenures ?? []) {
				roles.push({
					start: tenure.start,
					end: tenure.end,
					text: `General manager, ${abbrevOf(tenure.tid)}`,
				});
			}
			// Career Endings: TV analyst, team ambassador or scout, why he retired, and an announced final season
			const raw = topStuff.pRaw;
			const endings = careerEndingsOn();
			if (endings && raw.postCareer && raw.tid === PLAYER.RETIRED) {
				const pc = raw.postCareer;
				const abbrev = pc.tid !== undefined ? abbrevOf(pc.tid) : undefined;
				roles.push({
					start: pc.start,
					text: `${POST_CAREER_TEXT[pc.path]}${abbrev ? `, ${abbrev}` : ""}`,
				});
				roles.sort((a, b) => a.start - b.start);
			}
			const reasonText =
				raw.tid === PLAYER.RETIRED && raw.retireReason
					? RETIRE_REASON_TEXT[raw.retireReason]
					: undefined;
			const postCareer = {
				cid: exCoach?.cid,
				gmid: exGm?.gmid,
				retired:
					raw.tid === PLAYER.RETIRED && Number.isFinite(raw.retiredYear)
						? `Retired ${raw.retiredYear} at ${raw.retiredYear - raw.born.year}${reasonText ? ` (${reasonText})` : ""}`
						: undefined,
				finalSeason:
					endings &&
					raw.tid !== PLAYER.RETIRED &&
					raw.lastSeason !== undefined &&
					raw.lastSeason.season >= g.get("season")
						? raw.lastSeason.season
						: undefined,
				roles: roles.map(
					(r) =>
						`${r.start}${r.end === r.start ? "" : `-${r.end ?? ""}`} ${r.text}`,
				),
			};

			return {
				...topStuffForUI,
				postCareer,
				faceDisplay,
				rankings,
				hofWatch,
				advSeasons,
				shotZoneRefs,
				matchupLog,
				// His season-by-season tracking was folded into the career total when he retired
				advCareerFolded:
					__SPORT === "basketball" && topStuff.pRaw.advCareer !== undefined,
				faceHistory,
				playerTraits,
				events,
				feats,
				leaders,
				ratings: ratingsKeysForView(RATINGS),
				valueIndex,
			};
		}
	},
});
