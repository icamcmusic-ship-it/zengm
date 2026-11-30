// League extras: built-in unretirements (the "Unretirements" feature, settings in common/nativeFeatures.ts). Once a season, at the start
// of free agency, with the chosen chance, ONE retired player comes back as a free agent: someone who retired at the minimum age or older,
// one to UNRETIRE_MAX_YEARS_AWAY seasons ago, is no older than UNRETIRE_MAX_AGE now and isn't in the Hall of Fame. Better players are
// likelier to be the one. His ratings age through the seasons he was away (like a real player's comeback), then get a random boost.
import { PHASE, PLAYER } from "../../../common/constants.ts";
import type { Player } from "../../../common/types.ts";
import { idb } from "../../db/index.ts";
import { g, helpers, logEvent } from "../../util/index.ts";
import { featureOn, featureOption } from "../../util/nativeFeatures.ts";
import player from "../player/index.ts";
import { clearHofBallotOnUnretire } from "../hallOfFame/index.ts";

// Basketball ratings that can be raised (hgt never changes)
export const UNRETIRE_RATING_KEYS = [
	"stre",
	"spd",
	"jmp",
	"endu",
	"ins",
	"dnk",
	"ft",
	"fg",
	"tp",
	"oiq",
	"diq",
	"drb",
	"pss",
	"reb",
] as const;

export type UnretireConfig = {
	// Percent per season, 0-100
	chance: number;
	minRetireAge: number;
	boostMin: number;
	boostMax: number;
};

export const getUnretireConfig = (): UnretireConfig => {
	const boostA = featureOption<number>("unretireBoostMin");
	const boostB = featureOption<number>("unretireBoostMax");
	return {
		chance: featureOption<number>("unretireChance"),
		minRetireAge: featureOption<number>("unretireMinAge"),
		boostMin: Math.min(boostA, boostB),
		boostMax: Math.max(boostA, boostB),
	};
};

// A comeback is from a recent retirement (one to three seasons away) by someone not too old to play
export const UNRETIRE_MAX_YEARS_AWAY = 3;
export const UNRETIRE_MAX_AGE = 40;

type MinimalPlayer = Pick<
	Player,
	"tid" | "diedYear" | "born" | "retiredYear" | "ratings"
> & {
	hof?: 1;
	unretired?: number;
	unretiredByScript?: boolean;
};

export const isUnretireEligible = (
	p: MinimalPlayer,
	minRetireAge: number,
	season: number = g.get("season"),
) => {
	if (p.tid !== PLAYER.RETIRED) {
		return false;
	}
	// A Hall of Famer stays retired (with the ballot off he's inducted when he retires)
	if (p.hof) {
		return false;
	}
	if (p.diedYear !== undefined && p.diedYear !== null) {
		return false;
	}
	// Each player comes back at most once (also honors the flag of the old console script)
	if (p.unretired !== undefined || p.unretiredByScript) {
		return false;
	}
	if (
		!p.born ||
		typeof p.born.year !== "number" ||
		!Number.isFinite(p.retiredYear)
	) {
		return false;
	}
	if (!p.ratings || p.ratings.length === 0) {
		return false;
	}
	const yearsAway = season - p.retiredYear;
	if (yearsAway < 1 || yearsAway > UNRETIRE_MAX_YEARS_AWAY) {
		return false;
	}
	if (season - p.born.year > UNRETIRE_MAX_AGE) {
		return false;
	}
	return p.retiredYear - p.born.year >= minRetireAge;
};

// Raise ratings one point at a time until ovrFn reaches the target. Strong ratings are favoured (a good player gets
// better at what he is good at), but weak ones can move too.
export const boostRatingsTo = (
	ratings: Record<string, number>,
	targetOvr: number,
	ovrFn: (ratings: any) => number,
	rand: () => number = Math.random,
) => {
	let guard = 0;
	while (ovrFn(ratings) < targetOvr && guard++ < 2000) {
		const open = UNRETIRE_RATING_KEYS.filter((k) => ratings[k]! < 100);
		if (open.length === 0) {
			break;
		}
		const weights = open.map((k) => 20 + ratings[k]!);
		let r = rand() * weights.reduce((a, b) => a + b, 0);
		let pick = open.at(-1)!;
		for (let i = 0; i < open.length; i++) {
			r -= weights[i]!;
			if (r <= 0) {
				pick = open[i]!;
				break;
			}
		}
		ratings[pick] = ratings[pick]! + 1;
	}
	return ratings;
};

/**
 * Any comeback (this feature, God Mode, a real player's scheduled comeback): he's no longer retired (retiredYear Infinity), off the Hall
 * of Fame ballot, his retirement reason, post-career job and farewell season are gone, a jersey ceremony still to come is off, and a
 * number a team already retired for him goes back into circulation. Returns those numbers, as "#23 (BOS)".
 */
export const clearRetirementOnComeback = async (p: Player) => {
	p.retiredYear = Infinity;
	clearHofBallotOnUnretire(p);
	delete p.retireReason;
	delete p.postCareer;
	delete p.lastSeason;
	delete p.pendingJerseys;
	const unretiredNumbers: string[] = [];
	for (const t of await idb.cache.teams.getAll()) {
		const rows = t.retiredJerseyNumbers?.filter((row) => row.pid === p.pid);
		if (rows && rows.length > 0) {
			t.retiredJerseyNumbers = t.retiredJerseyNumbers!.filter(
				(row) => row.pid !== p.pid,
			);
			await idb.cache.teams.put(t);
			unretiredNumbers.push(
				...rows.map((row) => `#${row.number} (${t.abbrev})`),
			);
		}
	}
	return unretiredNumbers;
};

export type UnretireResult = {
	pid: number;
	name: string;
	age: number;
	oldOvr: number;
	newOvr: number;
	yearsAway: number;
};

// Why he's back, for the news
const comebackMotive = (p: Player) => {
	const he = helpers.pronoun(g.get("gender"), "he");
	const his = helpers.pronoun(g.get("gender"), "his");
	if (p.retireReason === "injury" || p.retireReason === "medical") {
		return `${he} says ${his} body has finally healed`;
	}
	if (!p.awards.some((a) => a.type === "Won Championship")) {
		return `${he} wants one more shot at the ring that eluded ${helpers.pronoun(g.get("gender"), "him")}`;
	}
	return `${he} says ${he} still has something left`;
};

const unretirePlayer = async (
	p: Player,
	config: UnretireConfig,
): Promise<UnretireResult> => {
	const oldOvr = p.ratings.at(-1)!.ovr;
	const season = g.get("season");
	const yearsAway = Math.max(0, season - p.retiredYear);
	const boost = helpers.bound(
		Math.floor(
			config.boostMin + Math.random() * (config.boostMax - config.boostMin + 1),
		),
		config.boostMin,
		config.boostMax,
	);

	// He aged while he was away: one developed ratings row per season up to this one (as for a real player's scheduled comeback), so
	// his history stays intact
	const diff = season - p.ratings.at(-1)!.season;
	for (let i = 0; i < diff; i++) {
		player.addRatingsRow(p);
		// addRatingsRow always adds the current season
		p.ratings.at(-1)!.season -= diff - i - 1;
		await player.develop(p, 1);
	}
	const row = p.ratings.at(-1)! as { locked?: boolean; ovr: number };
	row.locked = false;
	boostRatingsTo(
		row as unknown as Record<string, number>,
		Math.min(100, row.ovr + boost),
		player.ovr as (ratings: any) => number,
	);

	// Recompute ovr, pot, pos and skills as the game does (0 seasons of development)
	await player.develop(p, 0);
	await player.updateValues(p);

	const motive = comebackMotive(p);
	p.unretired = season;
	const unretiredNumbers = await clearRetirementOnComeback(p);
	player.addToFreeAgents(p, {});
	await idb.cache.players.put(p);

	const name = `${p.firstName} ${p.lastName}`;
	const newOvr = p.ratings.at(-1)!.ovr;
	const age = season - p.born.year;
	await logEvent({
		type: "freeAgent",
		text: `<a href="${helpers.leagueUrl(["player", p.pid])}">${name}</a> (${age}) has come out of retirement after ${yearsAway} ${yearsAway === 1 ? "season" : "seasons"} away and is now a free agent: ${motive}.${unretiredNumbers.length > 0 ? ` ${helpers.pronoun(g.get("gender"), "His")} retired ${unretiredNumbers.join(", ")} is back in circulation.` : ""}`,
		showNotification: true,
		pids: [p.pid],
		tids: [PLAYER.FREE_AGENT],
		score: 20,
	});

	return {
		pid: p.pid,
		name,
		age,
		oldOvr,
		newOvr,
		yearsAway,
	};
};

// The pool: only the last UNRETIRE_MAX_YEARS_AWAY seasons of retirements (one indexed read per season), not every player who ever
// retired. The order is by retirement year, then the index order.
export const getUnretireEligible = async (
	minRetireAge: number,
	season: number = g.get("season"),
) => {
	const pool: Player[] = [];
	for (let y = season - UNRETIRE_MAX_YEARS_AWAY; y <= season - 1; y++) {
		for (const p of await idb.merged.players.getAll({ retiredYear: y })) {
			if (isUnretireEligible(p, minRetireAge, season)) {
				pool.push(p);
			}
		}
	}
	return pool;
};

// Better players are likelier to come back (weight by last ovr above 30)
export const pickWeighted = (pool: Player[], u: number) => {
	const weights = pool.map((p) =>
		Math.max(1, (p.ratings.at(-1)?.ovr ?? 40) - 30),
	);
	let x = u * weights.reduce((a, b) => a + b, 0);
	for (let i = 0; i < pool.length; i++) {
		x -= weights[i]!;
		if (x < 0) {
			return pool[i]!;
		}
	}
	return pool.at(-1)!;
};

// One roll. force skips the dice (for tests and the console).
export const rollUnretirement = async ({
	force = false,
}: { force?: boolean } = {}): Promise<UnretireResult | undefined> => {
	const config = getUnretireConfig();
	if (!force && Math.random() * 100 >= config.chance) {
		return undefined;
	}
	const pool = await getUnretireEligible(config.minRetireAge);
	if (pool.length === 0) {
		return undefined;
	}
	const p = pickWeighted(pool, Math.random());
	return unretirePlayer(p, config);
};

// Phase hook: one roll per season, at the start of free agency
export const unretireAtPhase = async (phase: number) => {
	if (phase !== PHASE.FREE_AGENCY || !featureOn("unretire")) {
		return;
	}
	try {
		await rollUnretirement();
	} catch (error) {
		console.error("Unretirement failed", error);
	}
};
