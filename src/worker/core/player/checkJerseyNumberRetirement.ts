import { bySport } from "../../../common/sportFunctions.ts";
import type { Conditions, Player, Team } from "../../../common/types.ts";
import { featureOn } from "../../util/nativeFeatures.ts";
import { Rng } from "../../../common/ratingsBuilds/rng.ts";
import { maxBy, orderBy } from "../../../common/utils.ts";
import { idb } from "../../db/index.ts";
import { g, local, logEvent, helpers } from "../../util/index.ts";
import { getThreshold } from "./madeHof.football.ts";
import { getProStats } from "../../../common/preDraft.ts";

// Career Endings: seasons after he retires that a team holds his jersey ceremony (1-3, seeded by league, pid and team)
export const ceremonySeason = (pid: number, tid: number, retiredYear: number) =>
	retiredYear +
	1 +
	Math.floor(new Rng(`jersey|${g.get("lid")}|${pid}|${tid}`).random() * 3);

// Higher in basketball, because real player leagues have a lot
const MAX_RETIRED_JERSEY_NUMBERS_PER_AI_TEAM =
	__SPORT === "basketball" ? 30 : 12;

// Just the stats used here, so this works with a row from p.stats or a processed stats row. Missing stats (like in historical data, or a custom league file) are treated as 0
export const getValueStatsRow = (
	ps: Partial<
		Record<
			| "war"
			| "dws"
			| "ows"
			| "ewa"
			| "av"
			| "evG"
			| "ppG"
			| "shG"
			| "evA"
			| "ppA"
			| "shA"
			| "ops"
			| "dps"
			| "gps",
			number
		>
	>,
) => {
	const value = bySport({
		baseball: ps.war ?? 0,
		basketball: ((ps.dws ?? 0) + (ps.ows ?? 0) + (ps.ewa ?? 0)) / 2,
		football: ps.av ?? 0,
		hockey: (() => {
			const g = (ps.evG ?? 0) + (ps.ppG ?? 0) + (ps.shG ?? 0);
			const a = (ps.evA ?? 0) + (ps.ppA ?? 0) + (ps.shA ?? 0);
			return (g + a) / 25 + (ps.ops ?? 0) + (ps.dps ?? 0) + 0.6 * (ps.gps ?? 0);
		})(),
	});

	if (Number.isNaN(value)) {
		// Could happen in a custom league file with missing stats
		return 0;
	}

	return value;
};

// Ideally p should be a Player object, but a processed player object works too if it's in the right format
export const getBestPos = (
	p: {
		ratings: {
			pos: string;
			season: number;
		}[];
		// tid is only needed if the tid parameter is defined. The rest are value stats for each sport
		stats: {
			season: number;
			tid?: number;
			war?: number;
			ewa?: number;
			av?: number;
			ps?: number;
			ops?: number;
			dps?: number;
			gps?: number;
		}[];
	},
	tid: number | undefined,
): string => {
	const posBySeason: Record<number, string> = {};

	for (const row of p.ratings) {
		if (row.pos !== undefined && row.season !== undefined) {
			posBySeason[row.season] = row.pos;
		}
	}

	const posByEWA: Record<string, number> = {};
	for (const ps of getProStats(p)) {
		if (ps.tid === tid || tid === undefined) {
			const ewa =
				bySport({
					baseball: ps.war,
					basketball: ps.ewa,
					football: ps.av,

					// ps is only in processed stats rows, not in Player objects
					hockey: ps.ps ?? (ps.ops ?? 0) + (ps.dps ?? 0) + (ps.gps ?? 0),
				}) ?? 0;
			const pos = posBySeason[ps.season];
			if (pos !== undefined) {
				//console.log(ps.pos, ps)
				if (posByEWA[pos] === undefined) {
					posByEWA[pos] = ewa;
				} else {
					posByEWA[pos] += ewa;
				}
			}
		}
	}

	return (
		maxBy(Object.entries(posByEWA), ([, ewa]) => ewa)?.[0] ??
		p.ratings.at(-1)?.pos ??
		"?"
	);
};

// const posCounts = {};

// score over 1 means eligible to be retired by AI
export const getScore = (p: Player, tid: number) => {
	let value = 0;
	for (const ps of getProStats(p)) {
		if (ps.tid === tid) {
			value += getValueStatsRow(ps);
		}
	}

	const threshold = bySport({
		baseball: 40,
		basketball: 80,
		football: (() => {
			const mostCommonPosition = getBestPos(p, tid);

			let threshold = getThreshold(mostCommonPosition);
			if (threshold > 80) {
				threshold = 80;
			}
			if (mostCommonPosition === "WR" || mostCommonPosition === "TE") {
				threshold -= 12;
			} else if (mostCommonPosition === "LB") {
				threshold -= 5;
			} else if (mostCommonPosition === "CB") {
				threshold += 4;
			}

			return threshold;
		})(),
		hockey: 80,
	});

	const score =
		value /
		(helpers.gameAndSeasonLengthScaleFactor() * g.get("hofFactor") * threshold);

	return score;
};

export const retireJerseyNumber = async ({
	number,
	p,
	score,
	tid,
	ceremony,
	showNotification = false,
	conditions,
}: {
	number: string;
	p: Player;
	score: number;
	tid: number;
	// Career Endings: retired in a ceremony seasons after he retired (player/careerEndings.ts)
	ceremony?: boolean;
	showNotification?: boolean;
	conditions?: Conditions;
}) => {
	const t = await idb.cache.teams.get(tid);
	if (!t) {
		return;
	}

	if (!t.retiredJerseyNumbers) {
		t.retiredJerseyNumbers = [];
	}

	// If too many retired jerseys, delete them until we have a free space
	while (
		t.retiredJerseyNumbers.length >
		MAX_RETIRED_JERSEY_NUMBERS_PER_AI_TEAM - 1
	) {
		const sorted: NonNullable<Team["retiredJerseyNumbers"]> = orderBy(
			t.retiredJerseyNumbers,
			"score",
			"asc",
		);
		const worstRetiredJersey = sorted[0]!;

		if (
			worstRetiredJersey.score !== undefined &&
			worstRetiredJersey.score > score
		) {
			return;
		}

		t.retiredJerseyNumbers = t.retiredJerseyNumbers.filter(
			(row) => row !== worstRetiredJersey,
		);
	}

	const seasonRetired = g.get("season");

	// Last season player played for team
	const seasonTeamInfo =
		getProStats(p).findLast((row) => row.tid === t.tid)?.season ??
		seasonRetired;

	t.retiredJerseyNumbers.push({
		number,
		seasonRetired,
		seasonTeamInfo,
		pid: p.pid,
		text: "",
		score,
	});

	/*if (!posCounts[mostCommonPosition]) {
		posCounts[mostCommonPosition] = 0;
	}
	posCounts[mostCommonPosition]++;
	console.log(posCounts);*/

	await idb.cache.teams.put(t);

	const name = `<a href="${helpers.leagueUrl([
		"player",
		p.pid,
	])}">${p.firstName} ${p.lastName}</a>`;
	const yearsAway = seasonRetired - p.retiredYear;
	logEvent(
		{
			type: "retiredJersey",
			text: ceremony
				? `The ${t.region} ${t.name} retired ${name}'s #${number} in a ceremony at their home opener, ${yearsAway} ${yearsAway === 1 ? "season" : "seasons"} after ${helpers.pronoun(g.get("gender"), "his")} last game. ${helpers.pronoun(g.get("gender"), "His")} banner now hangs in the rafters.`
				: `The ${t.region} ${t.name} retired ${name}'s #${number}.`,
			showNotification,
			pids: [p.pid],
			tids: [t.tid],
			score: 20,
		},
		conditions,
	);
};

const checkJerseyNumberRetirement = async (p: Player) => {
	if (!g.get("aiJerseyRetirement")) {
		return;
	}

	// Find team he played the most with
	const scoresByTid = new Map<number, number>();

	for (const ps of getProStats(p)) {
		if (!scoresByTid.has(ps.tid)) {
			scoresByTid.set(ps.tid, getScore(p, ps.tid));
		}
	}

	if (scoresByTid.size === 0) {
		return;
	}

	for (const [tid, score] of scoresByTid) {
		if (score <= 1) {
			continue;
		}

		let number;

		// Figure out most common jersey number
		const valuesByJerseyNumber = new Map<string, number>();
		for (const ps of getProStats(p)) {
			if (ps.tid !== tid || ps.jerseyNumber === undefined) {
				continue;
			}
			const value = getValueStatsRow(ps);
			const prevValue = valuesByJerseyNumber.get(ps.jerseyNumber) ?? 0;
			valuesByJerseyNumber.set(ps.jerseyNumber, prevValue + value);
		}

		if (valuesByJerseyNumber.size === 0) {
			return;
		}

		let maxValue = -Infinity;
		for (const [jerseyNumber, value] of valuesByJerseyNumber) {
			if (value > maxValue) {
				maxValue = value;
				number = jerseyNumber;
			}
		}

		if (number === undefined) {
			continue;
		}

		// Only for AI teams!
		if (
			g.get("userTids").includes(tid) &&
			!local.autoPlayUntil &&
			!g.get("spectator")
		) {
			continue;
		}

		// Career Endings: the ceremony comes one to three seasons later (player/careerEndings.ts), and not at all if he comes back. A
		// player who died gets his straight away
		if (
			__SPORT === "basketball" &&
			featureOn("careerEndings") &&
			p.diedYear === undefined
		) {
			if (!p.pendingJerseys) {
				p.pendingJerseys = [];
			}
			p.pendingJerseys.push({
				tid,
				number,
				score,
				season: ceremonySeason(p.pid, tid, g.get("season")),
			});
			continue;
		}

		await retireJerseyNumber({
			number,
			p,
			score,
			tid,
		});
	}
};

export default checkJerseyNumberRetirement;
