// Career Endings (League extras, basketball): retirement news with a reason and a career line, farewell seasons announced in the
// preseason, a veteran free agent's "last dance", jersey retirement ceremonies a few seasons after he retires, and post-career paths
// (TV analyst, team ambassador, scout). Plus, for every basketball league with Career Aging (core): unsigned veterans who retire at the
// end of free agency instead of sitting out a season. Pure rules and texts are in common/careerEndings.ts.
import { PHASE, PLAYER } from "../../../common/constants.ts";
import {
	careerSummaryText,
	farewellAnnounceChance,
	isMajorRetirement,
	isNotableRetirement,
	lastDanceContractMult,
	lastDanceMood,
	pickPostCareer,
	POST_CAREER_TEXT,
	reasonPhrase,
	RETIRE_REASON_TEXT,
	type CareerSummary,
	type RetireReason,
} from "../../../common/careerEndings.ts";
import {
	getContractExp,
	getCurrentContract,
} from "../../../common/contracts.ts";
import { countAwardsWon } from "../../../common/awards.ts";
import { getProStats } from "../../../common/preDraft.ts";
import { Rng } from "../../../common/ratingsBuilds/rng.ts";
import type { Conditions, Player } from "../../../common/types.ts";
import { idb } from "../../db/index.ts";
import { g, helpers, logEvent } from "../../util/index.ts";
import { featureOn } from "../../util/nativeFeatures.ts";
import { careerAgingOn } from "./careerAging.ts";
import { retireJerseyNumber } from "./checkJerseyNumberRetirement.ts";
import retire from "./retire.ts";

export const careerEndingsOn = () =>
	__SPORT === "basketball" && featureOn("careerEndings");

const nameLink = (p: Pick<Player, "pid" | "firstName" | "lastName">) =>
	`<a href="${helpers.leagueUrl(["player", p.pid])}">${p.firstName} ${p.lastName}</a>`;

const pr = (word: "he" | "He" | "his" | "His") =>
	helpers.pronoun(g.get("gender"), word);

const count = (p: Pick<Player, "awards">, type: string) =>
	countAwardsWon(p.awards, type);

export const careerSummary = (
	p: Pick<
		Player,
		| "firstName"
		| "lastName"
		| "born"
		| "stats"
		| "draft"
		| "awards"
		| "hof"
		| "contracts"
		| "tid"
	>,
	season: number = g.get("season"),
): CareerSummary => {
	const seasons = new Set<number>();
	for (const row of getProStats(p)) {
		if (!row.playoffs && (row.gp ?? 0) > 0 && row.tid >= 0) {
			seasons.add(row.season);
		}
	}
	let moneyLeft: CareerSummary["moneyLeft"];
	if (p.tid >= 0) {
		const contract = getCurrentContract(p as Player);
		if (contract) {
			const exp = getContractExp(contract);
			if (exp > season) {
				let amount = 0;
				for (let s = season + 1; s <= exp; s++) {
					amount += contract.amounts[s - contract.start] ?? 0;
				}
				moneyLeft = { amount, seasons: exp - season };
			}
		}
	}
	return {
		name: `${p.firstName} ${p.lastName}`,
		age: season - p.born.year,
		seasons: seasons.size,
		allStars: count(p, "All-Star"),
		titles: count(p, "Won Championship"),
		mvps: count(p, "Most Valuable Player"),
		hof: !!p.hof,
		moneyLeft,
	};
};

/**
 * The retirement event (retire.ts): with Career Endings, the reason and a career line, a higher score for a notable career and a pop-up
 * for a big one (or a notable one on the user's team). Without it, the stock line.
 */
export const logRetirement = (
	p: Player,
	reason: RetireReason | undefined,
	summary: CareerSummary | undefined,
	conditions: Conditions,
) => {
	if (!summary) {
		logEvent(
			{
				type: "retired",
				text: `${nameLink(p)} retired.`,
				showNotification: false,
				pids: [p.pid],
				tids: [p.tid],
				score: p.tid >= 0 ? 10 : 0,
			},
			conditions,
		);
		return;
	}
	const notable = isNotableRetirement(summary);
	const major = isMajorRetirement(summary);
	const userTeam = g.get("userTids").includes(p.tid);
	const parts: string[] = [];
	if (summary.seasons > 0 && (notable || p.tid >= 0)) {
		parts.push(
			`${nameLink(p)} retired ${careerSummaryText(summary)}${reason === "overseas" ? "" : "."}`,
		);
	} else {
		parts.push(
			`${nameLink(p)} retired${reason === "overseas" ? "" : ` at ${summary.age}.`}`,
		);
	}
	if (reason === "overseas") {
		parts[0] = parts[0]!.replace(" retired", " left the league");
		parts[0] += ` to play overseas.`;
	} else {
		const phrase = reasonPhrase(reason, pr("He"), pr("his"));
		if (phrase) {
			parts.push(phrase);
		}
	}
	if (summary.moneyLeft && summary.moneyLeft.amount > 0) {
		parts.push(
			`${pr("He")} walks away from ${helpers.formatCurrency(summary.moneyLeft.amount / 1000, "M")} over ${summary.moneyLeft.seasons} ${summary.moneyLeft.seasons === 1 ? "season" : "seasons"} left on ${pr("his")} contract.`,
		);
	}
	logEvent(
		{
			type: "retired",
			text: parts.join(" "),
			showNotification: major || (notable && userTeam),
			pids: [p.pid],
			tids: [p.tid],
			score: major ? 20 : notable ? 15 : p.tid >= 0 ? 10 : 0,
		},
		conditions,
	);
};

// ---- Post-career paths ----------------------------------------------------------

/**
 * Decided once, when he retires, seeded by league and pid (no game randomness): TV analyst, team ambassador of the team he played most
 * of his productive seasons for, or scout for it. Coaching and front office jobs are separate (common/exPlayerCareer.ts).
 */
export const assignPostCareer = (p: Player) => {
	const season = g.get("season");
	const productive = new Map<number, number>();
	const seasons = new Set<number>();
	const minByKey = new Map<string, { tid: number; min: number }>();
	for (const row of getProStats(p)) {
		if (row.playoffs || row.tid < 0) {
			continue;
		}
		seasons.add(row.season);
		const key = `${row.season}|${row.tid}`;
		const x = minByKey.get(key) ?? { tid: row.tid, min: 0 };
		x.min += row.min ?? 0;
		minByKey.set(key, x);
	}
	for (const x of minByKey.values()) {
		if (x.min >= 1000) {
			productive.set(x.tid, (productive.get(x.tid) ?? 0) + 1);
		}
	}
	let homeTid: number | undefined;
	let homeSeasons = 0;
	for (const [tid, n] of productive) {
		if (n > homeSeasons) {
			homeTid = tid;
			homeSeasons = n;
		}
	}
	const r = p.ratings.at(-1) as { oiq?: number; diq?: number } | undefined;
	const rng = new Rng(`postCareer|${g.get("lid")}|${p.pid}`);
	const path = pickPostCareer(
		{
			retiredYear: season,
			ageAtRetire: season - p.born.year,
			proSeasons: seasons.size,
			allStars: count(p, "All-Star"),
			titles: count(p, "Won Championship"),
			hof: !!p.hof,
			oiq: r?.oiq ?? 50,
			diq: r?.diq ?? 50,
			homeTid,
			homeSeasons,
			loyal: p.moodTraits.includes("L"),
			fame: p.moodTraits.includes("F"),
		},
		rng.random(),
		rng.random(),
	);
	if (path) {
		p.postCareer = path;
	} else {
		delete p.postCareer;
	}
};

export const postCareerText = (
	postCareer: NonNullable<Player["postCareer"]>,
) => {
	const abbrev =
		postCareer.tid !== undefined
			? g.get("teamInfoCache")[postCareer.tid]?.abbrev
			: undefined;
	return `${postCareer.start}- ${POST_CAREER_TEXT[postCareer.path]}${abbrev ? `, ${abbrev}` : ""}`;
};

// News when a notable former player starts his new job (preseason)
const announcePostCareers = async (conditions: Conditions) => {
	const season = g.get("season");
	for (let y = season - 3; y <= season - 1; y++) {
		for (const p of await idb.merged.players.getAll({ retiredYear: y })) {
			if (
				p.tid !== PLAYER.RETIRED ||
				p.postCareer?.start !== season ||
				p.diedYear !== undefined
			) {
				continue;
			}
			const summary = careerSummary(p, p.retiredYear);
			if (!isNotableRetirement(summary)) {
				continue;
			}
			const t =
				p.postCareer.tid !== undefined
					? g.get("teamInfoCache")[p.postCareer.tid]
					: undefined;
			const job =
				p.postCareer.path === "media"
					? "joins a national broadcast as a TV analyst"
					: p.postCareer.path === "ambassador"
						? `returns to the ${t?.region ?? ""} ${t?.name ?? ""} as a team ambassador`
						: `joins the ${t?.region ?? ""} ${t?.name ?? ""} as a scout`;
			logEvent(
				{
					type: "retired",
					text: `Former ${isMajorRetirement(summary) ? "star" : "player"} ${nameLink(p)} ${job}.`,
					showNotification: false,
					pids: [p.pid],
					tids: p.postCareer.tid !== undefined ? [p.postCareer.tid] : [],
					score: isMajorRetirement(summary) ? 15 : 5,
				},
				conditions,
			);
		}
	}
};

// ---- Jersey retirement ceremonies ------------------------------------------------

// Start of the regular season: teams retire the jerseys whose ceremony is this season, if he's still retired
const runJerseyCeremonies = async (conditions: Conditions) => {
	const season = g.get("season");
	for (let y = season - 3; y <= season - 1; y++) {
		for (const p of await idb.merged.players.getAll({ retiredYear: y })) {
			if (!p.pendingJerseys || p.pendingJerseys.length === 0) {
				continue;
			}
			if (p.tid !== PLAYER.RETIRED) {
				delete p.pendingJerseys;
				await idb.cache.players.put(p);
				continue;
			}
			const due = p.pendingJerseys.filter((row) => row.season <= season);
			if (due.length === 0) {
				continue;
			}
			p.pendingJerseys = p.pendingJerseys.filter((row) => row.season > season);
			if (p.pendingJerseys.length === 0) {
				delete p.pendingJerseys;
			}
			const major = isMajorRetirement(careerSummary(p, p.retiredYear));
			for (const row of due) {
				await retireJerseyNumber({
					number: row.number,
					p,
					score: row.score,
					tid: row.tid,
					ceremony: true,
					showNotification: major,
					conditions,
				});
			}
			await idb.cache.players.put(p);
		}
	}
};

// ---- Farewell seasons and the last dance ----------------------------------------

const contractExp = (p: Player) => {
	const contract = getCurrentContract(p);
	return contract ? getContractExp(contract) : undefined;
};

// Preseason: a rostered veteran in the last season of his contract may announce it will be his last
const announceFarewellSeasons = async (conditions: Conditions) => {
	const season = g.get("season");
	const players = await idb.cache.players.indexGetAll("playersByTid", [
		0,
		Infinity,
	]);
	for (const p of players) {
		const age = season - p.born.year;
		if (age < 35 || p.lastSeason !== undefined || p.real) {
			continue;
		}
		if (contractExp(p) !== season) {
			continue;
		}
		const ovr = p.ratings.at(-1)!.ovr;
		const maxOvr = Math.max(...p.ratings.map((row) => row.ovr));
		const allStars = count(p, "All-Star");
		const chance = farewellAnnounceChance({ age, ovr, maxOvr, allStars });
		const rng = new Rng(`farewell|${g.get("lid")}|${p.pid}|${season}`);
		if (rng.random() >= chance) {
			continue;
		}
		p.lastSeason = { season, announced: season };
		await idb.cache.players.put(p);
		const summary = careerSummary(p, season);
		const major = isMajorRetirement(summary);
		const t = g.get("teamInfoCache")[p.tid];
		logEvent(
			{
				type: "retired",
				text: `${nameLink(p)} (${age}) announced that the ${season} season will be ${pr("his")} last${summary.seasons > 0 ? `, ${pr("his")} ${helpers.ordinal(summary.seasons + 1)} in the league` : ""}. Expect a farewell tour around the league${t ? `, and a send-off at ${pr("his")} last home game with the ${t.region} ${t.name}` : ""}.`,
				showNotification: major || g.get("userTids").includes(p.tid),
				pids: [p.pid],
				tids: [p.tid],
				score: major ? 20 : isNotableRetirement(summary) ? 15 : 10,
			},
			conditions,
		);
	}
};

// Start of free agency: a useful veteran free agent coming off a contract may say he'll play one more season, for a contender
const announceLastDances = async (conditions: Conditions) => {
	const season = g.get("season");
	const players = await idb.cache.players.indexGetAll(
		"playersByTid",
		PLAYER.FREE_AGENT,
	);
	for (const p of players) {
		const age = season - p.born.year;
		if (
			age < 34 ||
			p.yearsFreeAgent > 0 ||
			p.lastSeason !== undefined ||
			p.real ||
			p.ratings.at(-1)!.ovr < 45
		) {
			continue;
		}
		const playedThisSeason = p.stats.some(
			(row) => row.season === season && !row.playoffs && row.tid >= 0,
		);
		if (!playedThisSeason) {
			continue;
		}
		const rng = new Rng(`lastDance|${g.get("lid")}|${p.pid}|${season}`);
		if (rng.random() >= 0.2 + 0.05 * (age - 34)) {
			continue;
		}
		p.lastSeason = { season: season + 1, announced: season };
		await idb.cache.players.put(p);
		const summary = careerSummary(p, season);
		logEvent(
			{
				type: "retired",
				text: `${nameLink(p)} (${age}) says ${pr("he")} will play one more season, ${pr("his")} last, and wants it to be with a contender. ${pr("He")}'ll take less money to get there.`,
				showNotification: isMajorRetirement(summary),
				pids: [p.pid],
				tids: [PLAYER.FREE_AGENT],
				score: isMajorRetirement(summary)
					? 20
					: isNotableRetirement(summary)
						? 15
						: 10,
			},
			conditions,
		);
	}
};

// His announced final season is still to come or under way (mood and contract demands)
export const inLastDance = (p: Pick<Player, "lastSeason">) => {
	if (!p.lastSeason || !careerEndingsOn()) {
		return false;
	}
	const season = g.get("season");
	return p.lastSeason.announced <= season && p.lastSeason.season >= season;
};

// Mood: the team performance item counts for more (a ring), as a custom item. Undefined when it doesn't apply
export const lastDanceMoodItem = (
	p: Pick<Player, "lastSeason">,
	teamPerformance: number,
) => {
	if (!inLastDance(p)) {
		return undefined;
	}
	const amount = lastDanceMood(teamPerformance);
	if (amount === 0) {
		return undefined;
	}
	return {
		amount,
		text:
			amount > 0
				? "Last dance: wants to finish his career chasing a ring here"
				: "Last dance: doesn't want to spend his final season on a loser",
	};
};

export const lastDanceContract = (
	p: Pick<Player, "lastSeason">,
	teamPerformance: number,
) => (inLastDance(p) ? lastDanceContractMult(teamPerformance) : 1);

// ---- Unsigned veterans at the end of free agency (Career Aging, every basketball league) --------------------------------

// Chance a veteran free agent who played this season and is still unsigned when free agency ends retires now (before the season
// rolls over, so his retirement year is the season he last played) instead of sitting out a season
export const unsignedVeteranRetireChance = (age: number, ovr: number) => {
	if (age < 35) {
		return 0;
	}
	const byAge = age >= 39 ? 0.85 : [0.25, 0.35, 0.45, 0.6][age - 35]!;
	return ovr >= 48 ? byAge / 2 : byAge;
};

/**
 * Called by newPhasePreseason after the last free agent signings and before the season changes.
 */
export const retireUnsignedVeterans = async (conditions: Conditions) => {
	if (__SPORT !== "basketball" || !careerAgingOn()) {
		return;
	}
	const season = g.get("season");
	const players = await idb.cache.players.indexGetAll(
		"playersByTid",
		PLAYER.FREE_AGENT,
	);
	const endings = careerEndingsOn();
	for (const p of players) {
		const age = season - p.born.year;
		if (p.real) {
			continue;
		}
		// Announced one last season, and nobody signed him
		let retireNow = endings && p.lastSeason?.season === season + 1;
		if (!retireNow) {
			const playedThisSeason = p.stats.some(
				(row) => row.season === season && !row.playoffs && row.tid >= 0,
			);
			if (!playedThisSeason) {
				continue;
			}
			const chance = unsignedVeteranRetireChance(age, p.ratings.at(-1)!.ovr);
			if (chance === 0) {
				continue;
			}
			const rng = new Rng(`unsignedVet|${g.get("lid")}|${p.pid}|${season}`);
			retireNow = rng.random() < chance;
		}
		if (retireNow) {
			await retire(p, conditions, { reason: "unsigned" });
			await idb.cache.players.put(p);
		}
	}
};

// ---- Phase hook ------------------------------------------------------------------

export const careerEndingsAtPhase = async (
	phase: number,
	conditions: Conditions,
) => {
	if (!careerEndingsOn()) {
		return;
	}
	try {
		if (phase === PHASE.PRESEASON) {
			await announceFarewellSeasons(conditions);
			await announcePostCareers(conditions);
		} else if (phase === PHASE.REGULAR_SEASON) {
			await runJerseyCeremonies(conditions);
		} else if (phase === PHASE.FREE_AGENCY) {
			await announceLastDances(conditions);
		}
	} catch (error) {
		console.error("Career Endings failed", error);
	}
};

export const retireReasonText = (reason: RetireReason | undefined) =>
	reason ? RETIRE_REASON_TEXT[reason] : undefined;
