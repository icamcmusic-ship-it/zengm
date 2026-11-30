// All-Star selection extras (basketball, docs/allstar-ideas.md Applied): captains by fan vote, dunk contest invitations with
// stars declining, the commissioner's honorary pick, and after the selection the snubs, the storylines, the ballot returns, the
// news and the team hype bump. Seeded (weekendRandom), never the game's Math.random.
import type {
	AllStarPlayer,
	AllStars,
	AllStarSnub,
	AllStarStorylines,
	Conditions,
	Player,
} from "../../../common/types.ts";
import { orderBy } from "../../../common/utils.ts";
import { idb } from "../../db/index.ts";
import { g, helpers, logEvent } from "../../util/index.ts";
import { updatePlayerAwards } from "../awards/awardsByPlayer.ts";
import { league } from "../index.ts";
import { healthyByGameDay, weekendRandom } from "./weekend.ts";

const playerLink = (p: { pid: number; name: string }) =>
	`<a href="${helpers.leagueUrl(["player", p.pid])}">${p.name}</a>`;

const teamName = (tid: number) => {
	const t = g.get("teamInfoCache")[tid];
	return t ? `${t.region} ${t.name}` : "his team";
};

// Everyone named an All-Star this season (teams, the tournament's teams, the injured and undrafted)
export const namedAllStars = (allStars: AllStars) => {
	const seen = new Map<number, AllStarPlayer>();
	for (const p of [
		...allStars.teams.flat(),
		...allStars.remaining,
		...(allStars.tournament?.teams.flat() ?? []),
	]) {
		if (!seen.has(p.pid)) {
			seen.set(p.pid, p);
		}
	}
	return [...seen.values()];
};

// Draft format: the top fan vote-getter of each ballot (or the top two of one league-wide ballot) are the captains, moved to the
// front of remaining so create.ts gives them the first two spots
export const applyCaptainsByVote = (
	allStars: AllStars,
	healthyPids: Set<number>,
) => {
	const votes = allStars.votes;
	if (!votes || votes.length === 0) {
		return;
	}
	const eligible = votes.filter(
		(v) =>
			healthyPids.has(v.pid) &&
			allStars.remaining.some((p) => p.pid === v.pid && !p.injured),
	);
	const cids = [...new Set(eligible.map((v) => v.cid))].sort((a, b) => a - b);
	const captains: number[] = [];
	if (cids.length >= 2) {
		for (const cid of cids.slice(0, 2)) {
			const top = orderBy(
				eligible.filter((v) => v.cid === cid),
				["fanVotes", "pid"],
				["desc", "asc"],
			)[0];
			if (top) {
				captains.push(top.pid);
			}
		}
	} else {
		captains.push(
			...orderBy(eligible, ["fanVotes", "pid"], ["desc", "asc"])
				.slice(0, 2)
				.map((v) => v.pid),
		);
	}
	if (captains.length < 2) {
		return;
	}
	const front = captains.map((pid) =>
		allStars.remaining.find((p) => p.pid === pid)!,
	);
	allStars.remaining = [
		...front,
		...allStars.remaining.filter((p) => !captains.includes(p.pid)),
	];
};

// How likely an invited player says no to the dunk contest: stars rarely enter, the defending champion usually defends
export const DUNK_DECLINE = {
	star: 0.65,
	champion: 0.25,
	other: 0.1,
	// Top this many players in the league by value are stars
	numStars: 20,
};

// Dunk contest invitations: the best by the invitation score (create.ts dunkInvite, dunk rating first), last year's winner
// first; each invited player may decline (stars mostly do), and the next one is asked
export const pickDunkers = (
	activePlayers: Player[],
	season: number,
	prevWinner: number | undefined,
	num: number,
	invite: (p: Player, season: number) => number,
) => {
	const rand = weekendRandom(season, "dunkInvites");
	const stars = new Set(
		orderBy(activePlayers, ["value", "pid"], ["desc", "asc"])
			.slice(0, DUNK_DECLINE.numStars)
			.map((p) => p.pid),
	);
	const ordered = orderBy(
		activePlayers.filter((p) => p.injury.gamesRemaining === 0),
		[(p) => (p.pid === prevWinner ? 1 : 0), (p) => invite(p, season), "pid"],
		["desc", "desc", "asc"],
	);
	const dunkers: AllStarPlayer[] = [];
	const declined: AllStarPlayer[] = [];
	for (const p of ordered) {
		if (dunkers.length >= num) {
			break;
		}
		const entry = {
			pid: p.pid,
			tid: p.tid,
			name: `${p.firstName} ${p.lastName}`,
		};
		const prob =
			p.pid === prevWinner
				? DUNK_DECLINE.champion
				: stars.has(p.pid)
					? DUNK_DECLINE.star
					: DUNK_DECLINE.other;
		// Never run out of dunkers because of declines: the last ones always say yes
		const left = ordered.length - ordered.indexOf(p);
		if (left > num - dunkers.length && rand() < prob) {
			if (stars.has(p.pid) || p.pid === prevWinner) {
				declined.push(entry);
			}
			continue;
		}
		dunkers.push(entry);
	}
	return { dunkers, declined: declined.slice(0, 3) };
};

// The commissioner's honorary pick (allStarHonorary): the most decorated healthy player aged 35+ with 5+ All-Star selections
// who wasn't picked, added to a team (his conference's, East vs West) with an All-Star award and a news item
export const HONORARY_MIN_AGE = 35;
export const HONORARY_MIN_SELECTIONS = 5;

export const pickHonorary = async (
	allStars: AllStars,
	candidates: { pid: number; tid: number; name: string }[],
	conditions: Conditions,
) => {
	const season = g.get("season");
	const named = new Set(namedAllStars(allStars).map((p) => p.pid));
	let best: { p: Player; n: number } | undefined;
	for (const c of candidates) {
		if (named.has(c.pid)) {
			continue;
		}
		const p = await idb.cache.players.get(c.pid);
		if (!p || p.tid < 0 || !healthyByGameDay(p)) {
			continue;
		}
		const age = season - p.born.year;
		const n = p.awards.filter((a) => a.type === "All-Star").length;
		if (age < HONORARY_MIN_AGE || n < HONORARY_MIN_SELECTIONS) {
			continue;
		}
		if (!best || n > best.n || (n === best.n && p.value > best.p.value)) {
			best = { p, n };
		}
	}
	if (!best) {
		return;
	}
	const p = best.p;
	const entry: AllStarPlayer = {
		pid: p.pid,
		tid: p.tid,
		name: `${p.firstName} ${p.lastName}`,
		honorary: true,
	};

	if (allStars.tournament) {
		const smallest = orderBy(
			allStars.tournament.teams.map((t, i) => ({ i, n: t.length })),
			["n", "i"],
			["asc", "asc"],
		)[0]!;
		allStars.tournament.teams[smallest.i]!.push(entry);
	} else if (allStars.type === "draft" && !allStars.finalized) {
		allStars.remaining.push(entry);
	} else {
		let side: 0 | 1 =
			allStars.teams[0].length <= allStars.teams[1].length ? 0 : 1;
		if (allStars.type === "byConf") {
			const t = await idb.cache.teams.get(p.tid);
			const confs = orderBy(g.get("confs"), "cid", "asc");
			if (t && confs[1]?.cid === t.cid) {
				side = 1;
			} else if (t && confs[0]?.cid === t.cid) {
				side = 0;
			}
		} else if (allStars.type === "usaWorld") {
			side = helpers.getCountry(p.born.loc) === "USA" ? 0 : 1;
		}
		allStars.teams[side].push(entry);
	}

	await updatePlayerAwards({
		awardsToDelete: [],
		awardsToSave: [{ ...entry, award: { type: "All-Star" } }],
		logEventInfo: { conditions },
		season,
	});
	logEvent(
		{
			type: "info",
			text: `The commissioner named ${playerLink(entry)} an honorary All-Star, his ${helpers.ordinal(best.n + 1)} selection, at ${season - p.born.year}.`,
			pids: [p.pid],
			tids: [p.tid],
			showNotification: false,
			score: 10,
		},
		conditions,
	);
};

type Candidate = {
	pid: number;
	tid: number;
	name: string;
	injury: { gamesRemaining: number };
	stats: { ewa?: number; ws?: number; gp?: number; pts?: number };
};

// The best healthy players left off: by value (2.5 x EWA + WS) among players who've played 40% of their team's games, the
// top SNUBS_PER_BALLOT of each conference (East vs West) or of the league, within the top SNUB_MAX_RANK
export const SNUBS_PER_BALLOT = 3;
export const SNUB_MAX_RANK = 30;

export const computeSnubs = (
	candidates: Candidate[],
	named: Set<number>,
	cidByTid: Map<number, number>,
	teamGpByTid: Map<number, number>,
	byConf: boolean,
): AllStarSnub[] => {
	const value = (c: Candidate) => 2.5 * (c.stats.ewa ?? 0) + (c.stats.ws ?? 0);
	const qualified = candidates.filter(
		(c) => (c.stats.gp ?? 0) >= 0.4 * (teamGpByTid.get(c.tid) ?? 0),
	);
	const ranked = orderBy(qualified, [value, "pid"], ["desc", "asc"]);
	const snubs: AllStarSnub[] = [];
	const countByCid = new Map<number, number>();
	for (const [i, c] of ranked.entries()) {
		if (i >= SNUB_MAX_RANK) {
			break;
		}
		if (named.has(c.pid) || !healthyByGameDay(c)) {
			continue;
		}
		const cid = byConf ? (cidByTid.get(c.tid) ?? -1) : -1;
		const n = countByCid.get(cid) ?? 0;
		if (n >= SNUBS_PER_BALLOT) {
			continue;
		}
		countByCid.set(cid, n + 1);
		snubs.push({
			pid: c.pid,
			tid: c.tid,
			name: c.name,
			cid,
			valueRank: i + 1,
			ppg: Math.round((c.stats.pts ?? 0) * 10) / 10,
		});
	}
	return snubs;
};

// A snub that makes the news: in the top this many by value
export const SNUB_NEWS_MAX_RANK = 15;

export const finishSelection = async (
	allStars: AllStars,
	candidates: Candidate[],
	conditions: Conditions,
) => {
	const season = g.get("season");
	const named = namedAllStars(allStars);
	const namedPids = new Set(named.map((p) => p.pid));

	const teams = await idb.cache.teams.getAll();
	const cidByTid = new Map(teams.map((t) => [t.tid, t.cid]));
	const teamSeasons = await idb.cache.teamSeasons.indexGetAll(
		"teamSeasonsBySeasonTid",
		[[season], [season, "Z"]],
	);
	const teamGpByTid = new Map(
		teamSeasons.map((ts) => [
			ts.tid,
			ts.won + ts.lost + (ts.tied ?? 0) + (ts.otl ?? 0),
		]),
	);
	const maxTeamGp = Math.max(0, ...teamGpByTid.values());

	// Snubs (only once teams have played some games)
	if (maxTeamGp >= 10) {
		allStars.snubs = computeSnubs(
			candidates,
			namedPids,
			cidByTid,
			teamGpByTid,
			allStars.type === "byConf" && g.get("confs").length === 2,
		);
	}

	// Storylines
	const storylines: AllStarStorylines = {
		firstTimers: [],
		bigThrees: [],
		numTeamsWithNone: 0,
	};
	const pidsByTid = new Map<number, number[]>();
	for (const entry of named) {
		const p = await idb.cache.players.get(entry.pid);
		if (!p) {
			continue;
		}
		const tid = p.tid >= 0 ? p.tid : entry.tid;
		pidsByTid.set(tid, [...(pidsByTid.get(tid) ?? []), entry.pid]);
		const count = p.awards.filter((a) => a.type === "All-Star").length;
		const base = { pid: p.pid, tid, name: entry.name };
		if (count === 1) {
			storylines.firstTimers.push(base);
		}
		const age = season - p.born.year;
		if (!storylines.oldest || age > storylines.oldest.age) {
			storylines.oldest = { ...base, age };
		}
		if (!storylines.youngest || age < storylines.youngest.age) {
			storylines.youngest = { ...base, age };
		}
		if (!storylines.mostSelections || count > storylines.mostSelections.count) {
			storylines.mostSelections = { ...base, count };
		}
	}
	for (const [tid, pids] of pidsByTid) {
		if (pids.length >= 3) {
			storylines.bigThrees.push({ tid, pids });
		}
	}
	const activeTids = teams.filter((t) => !t.disabled).map((t) => t.tid);
	const without = activeTids.filter((tid) => !pidsByTid.has(tid));
	storylines.numTeamsWithNone = without.length;
	let bestWithout: { tid: number; winp: number } | undefined;
	for (const ts of teamSeasons) {
		const gp = teamGpByTid.get(ts.tid) ?? 0;
		if (!without.includes(ts.tid) || gp < 10) {
			continue;
		}
		const winp = (ts.won + 0.5 * (ts.tied ?? 0)) / gp;
		if (!bestWithout || winp > bestWithout.winp) {
			bestWithout = { tid: ts.tid, winp };
		}
	}
	if (bestWithout && bestWithout.winp >= 0.6) {
		storylines.bestTeamWithNone = bestWithout;
	}
	allStars.storylines = storylines;

	// The ballot returns announced before the break move to the All-Star object
	const returns = g.get("allStarBallotReturns");
	if (returns && returns.length > 0) {
		allStars.ballotReturns = returns.filter((r) => r.season === season);
		await league.setGameAttributes({ allStarBallotReturns: undefined });
	}

	// News: snubs, replacements, storylines
	const userTids = g.get("userTids");
	for (const snub of allStars.snubs ?? []) {
		if (snub.valueRank > SNUB_NEWS_MAX_RANK) {
			continue;
		}
		logEvent(
			{
				type: "info",
				text: `${playerLink(snub)} of the ${teamName(snub.tid)} was snubbed from the All-Star team despite ${snub.ppg} points per game.`,
				pids: [snub.pid],
				tids: [snub.tid],
				showNotification: userTids.includes(snub.tid),
				score: 10,
			},
			conditions,
		);
	}
	const nameOf = new Map(named.map((p) => [p.pid, p]));
	for (const p of named) {
		if (p.replacing === undefined) {
			continue;
		}
		const out = nameOf.get(p.replacing);
		logEvent(
			{
				type: "info",
				text: `The commissioner named ${playerLink(p)} to the All-Star team${out ? `, replacing the injured ${playerLink(out)}` : " as an injury replacement"}.`,
				pids: out ? [p.pid, out.pid] : [p.pid],
				tids: [p.tid],
				showNotification: userTids.includes(p.tid),
				score: 0,
			},
			conditions,
		);
	}
	if (storylines.firstTimers.length > 0) {
		const shown = storylines.firstTimers.slice(0, 6);
		logEvent(
			{
				type: "info",
				text: `First-time All-Stars: ${shown.map(playerLink).join(", ")}${storylines.firstTimers.length > shown.length ? ` and ${storylines.firstTimers.length - shown.length} more` : ""}.`,
				pids: shown.map((p) => p.pid),
				tids: [...new Set(shown.map((p) => p.tid))],
				showNotification: false,
				score: 0,
			},
			conditions,
		);
	}
	for (const big of storylines.bigThrees) {
		logEvent(
			{
				type: "info",
				text: `The ${teamName(big.tid)} have ${big.pids.length} All-Stars this season: ${big.pids.map((pid) => playerLink(nameOf.get(pid)!)).join(", ")}.`,
				pids: big.pids,
				tids: [big.tid],
				showNotification: userTids.includes(big.tid),
				score: 10,
			},
			conditions,
		);
	}
	if (storylines.bestTeamWithNone) {
		const { tid, winp } = storylines.bestTeamWithNone;
		logEvent(
			{
				type: "info",
				text: `The ${teamName(tid)} (${helpers.roundWinp(winp)}) have no All-Star despite their record.`,
				tids: [tid],
				showNotification: userTids.includes(tid),
				score: 0,
			},
			conditions,
		);
	}
};

// Team hype per All-Star (allStarCareerEffects)
export const ALL_STAR_HYPE = 0.01;

// Team hype: a small bump per All-Star (allStarCareerEffects), once, on All-Star weekend (not at the pick, so picking again
// from the same league gives the same All-Stars)
export const applyAllStarHype = async () => {
	const season = g.get("season");
	const allStars = await idb.cache.allStars.get(season);
	if (!allStars || allStars.hypeApplied || !g.get("allStarCareerEffects")) {
		return;
	}
	const countByTid = new Map<number, number>();
	for (const p of namedAllStars(allStars)) {
		if (p.tid >= 0) {
			countByTid.set(p.tid, (countByTid.get(p.tid) ?? 0) + 1);
		}
	}
	for (const [tid, n] of countByTid) {
		const ts = await idb.cache.teamSeasons.indexGet("teamSeasonsBySeasonTid", [
			season,
			tid,
		]);
		if (ts) {
			ts.hype = helpers.bound(ts.hype + ALL_STAR_HYPE * n, 0, 1);
			await idb.cache.teamSeasons.put(ts);
		}
	}
	allStars.hypeApplied = true;
	await idb.cache.allStars.put(allStars);
};
