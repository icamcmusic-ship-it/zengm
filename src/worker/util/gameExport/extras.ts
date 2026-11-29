// Per-game download, extra sections (schema 3): each team's starters, team and player streaks going into and out of the game, and where
// the game's players stand in the current award races (the Award Races scoring, worker/core/awards/getAwardCandidates.ts). Read only.
import { PHASE } from "../../../common/constants.ts";
import { STREAK_NAMES, type LedgerState } from "../../../common/featLedger.ts";
import type { Game } from "../../../common/types.ts";
import { getAwardCandidates } from "../../core/awards/getAwardCandidates.ts";
import g from "../g.ts";
import helpers from "../helpers.ts";
import { featureOn } from "../nativeFeatures.ts";
import {
	isBefore,
	resultFor,
	sideOf,
	type SeasonContext,
	type Unavailable,
} from "./pregame.ts";

const n = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : 0);

// ---- starters ----

export const buildStarters = (game: Game) =>
	([0, 1] as const).map((i) => {
		const players = game.teams[i].players as any[];
		const starters = players.filter((p) => n(p.gs) > 0);
		return {
			tid: game.teams[i].tid,
			t: i,
			starters: starters.map((p) => ({
				pid: p.pid as number,
				name: p.name as string,
				pos: (p.pos as string | undefined) ?? null,
			})),
			bench: players
				.filter((p) => n(p.gs) === 0)
				.map((p) => ({
					pid: p.pid as number,
					name: p.name as string,
					pos: (p.pos as string | undefined) ?? null,
					played: n(p.min) > 0,
				})),
		};
	});

// ---- streaks ----

const streakText = (s: number) =>
	s === 0 ? "" : `${s > 0 ? "W" : "L"}${Math.abs(s)}`;

// Signed streak (+ wins, - losses) at the end of a list of results, oldest first; a tie ends it
const runningStreak = (results: string[]) => {
	let streak = 0;
	for (const r of results.toReversed()) {
		const w = r === "W" ? 1 : r === "T" ? 0 : -1;
		if (w === 0 || (streak !== 0 && Math.sign(streak) !== w)) {
			break;
		}
		streak += w;
	}
	return streak;
};

// The player streaks the file counts (this season, regular season or this postseason, games he played). td / dd / p30 are the Feat
// Rarity & Streaks kinds (their cutoffs scaled for overtime like the feats); the others are counted only here
const PLAYER_STREAKS = {
	dd: STREAK_NAMES.dd,
	td: STREAK_NAMES.td,
	p30: STREAK_NAMES.p30,
	p20: "20-point games",
	p10: "double-figure scoring games",
	tp: "games with a made three",
} as const;
type PlayerStreakKind = keyof typeof PLAYER_STREAKS;

const playerHits = (p: any, factor: number) => {
	const at = (x: number) => factor * x;
	const pts = n(p.pts);
	const tens = [pts, n(p.orb) + n(p.drb), n(p.ast), n(p.stl), n(p.blk)].filter(
		(x) => x >= at(10),
	).length;
	return {
		dd: tens >= 2,
		td: tens >= 3,
		p30: pts >= at(30),
		p20: pts >= at(20),
		p10: pts >= at(10),
		tp: n(p.tp) >= 1,
	} satisfies Record<PlayerStreakKind, boolean>;
};

export const buildStreaks = (ctx: SeasonContext, unavailable: Unavailable) => {
	const { game } = ctx;
	const otlOn = !!g.get("otl", game.season);
	const playoffs = !!game.playoffs;
	const neutral = !!game.neutralSite;

	const teams = ([0, 1] as const).map((i) => {
		const tid = game.teams[i].tid;
		const sameType = ctx.priorByTeam[i].filter(
			(x) => !!x.playoffs === playoffs,
		);
		const results = sameType.map((x) => resultFor(x, sideOf(x, tid)!, otlOn));
		const res = resultFor(game, i, otlOn);
		// Home games (side 0, not at a neutral site) or road games
		const venue = neutral ? null : i === 0 ? "home" : "road";
		const venueResults = sameType
			.filter((x) => {
				if (x.neutralSite) {
					return false;
				}
				return (sideOf(x, tid) === 0) === (venue === "home");
			})
			.map((x) => resultFor(x, sideOf(x, tid)!, otlOn));
		const before = runningStreak(results);
		const after = runningStreak([...results, res]);
		const venueBefore = venue ? runningStreak(venueResults) : 0;
		const venueAfter = venue ? runningStreak([...venueResults, res]) : 0;
		return {
			tid,
			t: i,
			result: res,
			before: streakText(before),
			after: streakText(after),
			venue,
			venueBefore: venue ? streakText(venueBefore) : null,
			venueAfter: venue ? streakText(venueAfter) : null,
		};
	});

	// Players: each counted streak through his games this season of the same type, before and after this game
	const seasonSameType = ctx.seasonGames
		.filter(
			(x) =>
				!!x.playoffs === playoffs &&
				x.gid !== game.gid &&
				x.teams[0].tid >= 0 &&
				isBefore(x, game),
		)
		.sort((a, b) => (isBefore(a, b) ? -1 : 1));
	const players = [];
	for (const i of [0, 1] as const) {
		for (const line of game.teams[i].players as any[]) {
			if (n(line.min) <= 0 || game.teams[i].tid < 0) {
				continue;
			}
			const pid = line.pid as number;
			const run: Record<PlayerStreakKind, number> = {
				dd: 0,
				td: 0,
				p30: 0,
				p20: 0,
				p10: 0,
				tp: 0,
			};
			for (const x of seasonSameType) {
				const p = x.teams
					.flatMap((t) => t.players as any[])
					.find((q) => q.pid === pid);
				if (!p || n(p.min) <= 0) {
					continue;
				}
				const hits = playerHits(
					p,
					helpers.featScaleFactor(x.overtimes, playoffs),
				);
				for (const k of Object.keys(run) as PlayerStreakKind[]) {
					run[k] = hits[k] ? run[k] + 1 : 0;
				}
			}
			const hits = playerHits(
				line,
				helpers.featScaleFactor(game.overtimes, playoffs),
			);
			const streaks = [];
			for (const k of Object.keys(run) as PlayerStreakKind[]) {
				const before = run[k];
				const after = hits[k] ? before + 1 : 0;
				// Notable: a streak of 2+ going on, or one of 2+ that this game ended
				if (after >= 2 || before >= 2) {
					streaks.push({
						kind: k,
						name: PLAYER_STREAKS[k],
						before,
						after,
						ended: after === 0,
					});
				}
			}
			// Feat Rarity & Streaks' running streaks (careers, regular season), read now
			let ledger = null;
			if (__SPORT === "basketball" && featureOn("featRarity")) {
				const state = Object.hasOwn(g, "featLedger")
					? (g.get("featLedger" as any) as LedgerState | undefined)
					: undefined;
				const running = state?.running?.[String(pid)];
				if (running) {
					ledger = Object.entries(running)
						.filter(([, v]) => v && v.n >= 2)
						.map(([kind, v]) => ({
							kind,
							name: STREAK_NAMES[kind as keyof typeof STREAK_NAMES],
							n: v!.n,
							fromSeason: v!.from,
						}));
				}
			}
			if (streaks.length > 0 || (ledger && ledger.length > 0)) {
				players.push({
					pid,
					name: line.name as string,
					t: i,
					streaks,
					...(ledger && ledger.length > 0 ? { featLedgerRunning: ledger } : {}),
				});
			}
		}
	}
	if (!(__SPORT === "basketball" && featureOn("featRarity"))) {
		unavailable.push({
			path: "streaks.players[].featLedgerRunning",
			reason:
				"Feat Rarity & Streaks is off (or not basketball), so there are no career-long running streaks to read.",
		});
	}
	if (ctx.allStar) {
		unavailable.push({
			path: "streaks",
			reason: "All-Star Game: no team streaks; player streaks skip it.",
		});
	}
	return { teams: ctx.allStar ? [] : teams, players };
};

// ---- award races ----

const AWARD_RACE_TOP = 10;

export const buildAwardRaces = async (
	game: Game,
	pids: Set<number>,
	unavailable: Unavailable,
) => {
	const skip = (reason: string) => {
		unavailable.push({ path: "awardRaces", reason });
		return null;
	};
	if (game.season !== g.get("season")) {
		return skip(
			"Award races are read live for the current season; this game is from an earlier one (see Award History).",
		);
	}
	if (
		g.get("phase") > PHASE.PLAYOFFS ||
		g.get("phase") < PHASE.REGULAR_SEASON
	) {
		return skip("The season's awards are already given (see Award History).");
	}
	let candidates;
	try {
		candidates = (await getAwardCandidates(game.season)).awardCandidates.flat();
	} catch (error) {
		console.error(error);
		return skip("The award races could not be worked out.");
	}
	const races = [];
	const players = new Map<
		number,
		{ award: string; name: string; rank: number; score: number | null }[]
	>();
	for (const award of candidates) {
		if (award.numTeams !== undefined || award.statRange !== undefined) {
			continue;
		}
		const top = award.players.slice(0, AWARD_RACE_TOP);
		if (top.length === 0) {
			continue;
		}
		const score = (p: (typeof top)[number]) => {
			const s = p.currentStats.score;
			return typeof s === "number" && Number.isFinite(s)
				? Math.round(s * 100) / 100
				: null;
		};
		races.push({
			award: award.shortName,
			name: award.name,
			leaders: top.slice(0, 3).map((p, k) => ({
				rank: k + 1,
				pid: p.pid,
				name: `${p.firstName} ${p.lastName}`,
				tid: p.tid,
				score: score(p),
			})),
		});
		for (const [k, p] of top.entries()) {
			if (pids.has(p.pid)) {
				const list = players.get(p.pid) ?? [];
				list.push({
					award: award.shortName,
					name: award.name,
					rank: k + 1,
					score: score(p),
				});
				players.set(p.pid, list);
			}
		}
	}
	return {
		asOf: "export" as const,
		season: game.season,
		top: AWARD_RACE_TOP,
		races,
		players: [...players.entries()].map(([pid, list]) => ({
			pid,
			races: list,
		})),
	};
};

// ---- expectations vs result ----

export const buildExpectations = (
	game: Game,
	strength: { spread: number; homeWinProb: number },
) => {
	const margin = n(game.teams[0].pts) - n(game.teams[1].pts);
	const favored = strength.spread > 0 ? 0 : strength.spread < 0 ? 1 : null;
	const winner = margin > 0 ? 0 : margin < 0 ? 1 : null;
	return {
		predictedWinner:
			favored === null ? null : { t: favored, tid: game.teams[favored].tid },
		predictedHomeMargin: strength.spread,
		homeWinProb: strength.homeWinProb,
		actualHomeMargin: margin,
		winner: winner === null ? null : { t: winner, tid: game.teams[winner].tid },
		favoriteWon:
			favored === null || winner === null ? null : favored === winner,
		// Home margin minus the predicted one: + the home team beat the line
		vsSpread: Math.round((margin - strength.spread) * 10) / 10,
		recordsAfter: ([0, 1] as const).map((i) => {
			const t = game.teams[i] as any;
			return {
				t: i,
				tid: t.tid as number,
				record: `${n(t.won)}-${n(t.lost)}${n(t.tied) > 0 ? `-${n(t.tied)}` : ""}${n(t.otl) > 0 ? `-${n(t.otl)}` : ""}`,
			};
		}),
	};
};

// ---- timeouts (from the stored play-by-play events) ----

export const buildTimeouts = (events: any[] | undefined) => {
	if (!events) {
		return null;
	}
	let period = 1;
	const list: {
		t: number;
		period: number;
		clockSec: number | null;
		left: number | null;
	}[] = [];
	for (const e of events) {
		if (e.type === "period" || e.type === "overtime") {
			period = typeof e.period === "number" ? e.period : period + 1;
		} else if (e.type === "timeout") {
			list.push({
				t: e.t,
				period,
				clockSec: typeof e.clock === "number" ? Math.round(e.clock) : null,
				left: typeof e.numLeft === "number" ? e.numLeft : null,
			});
		}
	}
	return ([0, 1] as const).map((t) => ({
		t,
		count: list.filter((x) => x.t === t).length,
		timeouts: list.filter((x) => x.t === t),
	}));
};

// ---- shot zones (rim, paint, mid-range, corner 3, above-break 3) from the shot chart ----

type ZoneGroup = "rim" | "paint" | "mid" | "corner3" | "ab3" | "three";
const SUB_TO_GROUP: Record<string, ZoneGroup> = {
	Dunk: "rim",
	Layup: "rim",
	"Cut / lob": "rim",
	"Putback / tip": "rim",
	"Post-up": "paint",
	"Short mid / floater": "paint",
	"Long two": "mid",
	"Corner three": "corner3",
	"Above-the-break three": "ab3",
};
const zoneOf = (s: any): ZoneGroup => {
	if (s.subZone && SUB_TO_GROUP[s.subZone]) {
		return SUB_TO_GROUP[s.subZone]!;
	}
	// (without Shot Zones the threes aren't split into corner and above the break)
	switch (s.zone) {
		case "rim":
		case "tip":
		case "putback":
			return "rim";
		case "post":
			return "paint";
		case "mid":
			return "mid";
		default:
			return "three";
	}
};

const zoneTable = (shots: any[]) => {
	const out: Partial<
		Record<ZoneGroup, { fga: number; fgm: number; pts: number }>
	> = {};
	for (const s of shots) {
		const z = zoneOf(s);
		const row = (out[z] ??= { fga: 0, fgm: 0, pts: 0 });
		row.fga += 1;
		if (s.made) {
			row.fgm += 1;
			row.pts += n(s.pts);
		}
	}
	return out;
};

export const buildShotZones = (
	playerContext: { pid: number; t: number; shotChart: any[] | null }[],
) => {
	if (!playerContext.some((p) => p.shotChart)) {
		return null;
	}
	return {
		teams: ([0, 1] as const).map((t) => ({
			t,
			zones: zoneTable(
				playerContext
					.filter((p) => p.t === t)
					.flatMap((p) => p.shotChart ?? []),
			),
		})),
		players: playerContext
			.filter((p) => (p.shotChart?.length ?? 0) > 0)
			.map((p) => ({ pid: p.pid, t: p.t, zones: zoneTable(p.shotChart!) })),
	};
};

// ---- the final shots of each team (its last 3 field goal attempts) ----

export const buildFinalShots = (
	shots:
		| {
				t: number;
				pid: number;
				period: number;
				clock: string;
				made: boolean;
				pts: number;
		  }[]
		| undefined,
	names: Map<number, string>,
) =>
	shots
		? ([0, 1] as const).map((t) => ({
				t,
				shots: shots
					.filter((s) => s.t === t)
					.slice(-3)
					.map((s) => ({
						pid: s.pid,
						name: names.get(s.pid) ?? null,
						period: s.period,
						clock: s.clock,
						pts: s.pts,
						made: s.made,
					})),
			}))
		: null;
