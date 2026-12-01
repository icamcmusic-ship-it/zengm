// What the basketball play-by-play says at tip-off about where the teams stand and who is facing a former team (common/pbpFlavor/story.ts):
// each team's record, streak and league rank coming in, and, for each player, whether he has played for the other team. It rides along with
// the game's play-by-play events (and is stored with them, pbpFlavor/store.ts), so the live view and a stored game word it the same.
//
// Cosmetic only: nothing in the game sim reads it, and it is read from the cache once per day of games.
import { PHASE } from "../../common/constants.ts";
import { idb } from "../db/index.ts";
import g from "./g.ts";

// pbpGame, on the home team: for the home team and then the away team, [won, lost, streak (+ wins, - losses; 0 in the playoffs), rank by
// winning percentage (1 = best, tied teams share a rank), number of teams, neutral site (1)]. Never reorder: stored games use it (store.ts).
// Then, when there is any, PBP_STAKES_MARKER and the stakes (common/pbpFlavor/story.ts parseStakes): [home series wins, away series wins, wins
// needed (0: not a playoff series), home wins over the away team this regular season, away wins over the home team, a rematch of last
// season's playoffs (0 none, 1 a series, 2 the finals)]
export const PBP_STAKES_MARKER = 9102;
// Then, when any player is back from an injury tonight, PBP_RETURNS_MARKER, how many, and for each [pid, team games missed, body part
// (common/injuryBodyPart.ts INJURY_BODY_PARTS index)] (loadTeams.ts pbpReturn; story.ts parseReturns)
export const PBP_RETURNS_MARKER = 9103;
// Then PBP_SEASON_MARKER and, for the home team and then the away team: [clinched (0 nothing, 1 eliminated, 2 play-in, 3 playoffs, 4 a bye,
// 5 the top seed), regular season games left, hype (0-100)] as [clinch home, clinch away, left home, left away, hype home, hype away], then
// the playoff round (1 = the first round, 0 = not a playoff series) and the number of playoff rounds (common/pbpFlavor/content7.ts
// parseSeasonContext)
export const PBP_SEASON_MARKER = 9104;
const CLINCH_CODE: Record<string, number> = { o: 1, w: 2, x: 3, y: 4, z: 5 };

export const setPbpGameContext = async (
	schedule: readonly {
		homeTid: number;
		awayTid: number;
		finals?: boolean;
	}[],
	teams: Record<number, any>,
) => {
	if (__SPORT !== "basketball") {
		return;
	}
	const season = g.get("season");
	const playoffs = g.get("phase") >= PHASE.PLAYOFFS;
	let rows: {
		tid: number;
		won: number;
		lost: number;
		tied?: number;
		otl?: number;
		streak: number;
		clinchedPlayoffs?: string;
		hype?: number;
	}[] = [];
	try {
		rows = (await idb.cache.teamSeasons.indexGetAll("teamSeasonsBySeasonTid", [
			[season],
			[season, "Z"],
		])) as any;
	} catch (error) {
		// Never worth stopping a game for
		console.error(error);
	}
	const pct = (r: (typeof rows)[number]) => {
		const gp = r.won + r.lost + (r.tied ?? 0) + (r.otl ?? 0);
		return gp > 0 ? (r.won + 0.5 * (r.tied ?? 0)) / gp : 0.5;
	};
	const byTid = new Map(rows.map((r) => [r.tid, r]));
	const stakes = await loadStakes(season, playoffs);
	// the playoff round going on, and how many there are (content7: a series a minute from ending names what is at stake)
	let round = 0;
	let numRounds = 0;
	if (playoffs) {
		try {
			const ps = await idb.cache.playoffSeries.get(season);
			numRounds = g.get("numGamesPlayoffSeries", season).length;
			round = Math.max(0, (ps?.currentRound ?? -1) + 1);
		} catch (error) {
			console.error(error);
		}
	}
	const numGames = g.get("numGames");
	const seasonOf = (tid: number) => {
		const r = byTid.get(tid);
		const gp = r ? r.won + r.lost + (r.tied ?? 0) + (r.otl ?? 0) : numGames;
		return {
			clinch: CLINCH_CODE[r?.clinchedPlayoffs ?? ""] ?? 0,
			left: playoffs ? 0 : Math.max(0, Math.min(1000, numGames - gp)),
			hype: Math.max(0, Math.min(100, Math.round(100 * (r?.hype ?? 0.5)))),
		};
	};
	const active = rows;
	const contextOf = (tid: number, neutral: boolean): number[] | undefined => {
		const r = byTid.get(tid);
		if (!r || !Number.isFinite(r.won) || !Number.isFinite(r.lost)) {
			return undefined;
		}
		const p = pct(r);
		// (1 + the number of teams strictly ahead: tied teams share a rank)
		const rank = 1 + active.filter((o) => pct(o) > p).length;
		return [
			r.won,
			r.lost,
			// (a streak in the playoffs mixes in playoff games: left out)
			playoffs || !Number.isFinite(r.streak) ? 0 : r.streak,
			rank,
			active.length,
			neutral ? 1 : 0,
		];
	};
	for (const matchup of schedule) {
		const home = teams[matchup.homeTid];
		const away = teams[matchup.awayTid];
		if (!home || !away || matchup.homeTid < 0 || matchup.awayTid < 0) {
			continue;
		}
		const neutral =
			playoffs &&
			(g.get("neutralSite") === "playoffs" ||
				(g.get("neutralSite") === "finals" && !!matchup.finals));
		const a = contextOf(matchup.homeTid, neutral);
		const b = contextOf(matchup.awayTid, neutral);
		if (a && b) {
			home.pbpGame = [...a, ...b];
			const st = stakes(matchup.homeTid, matchup.awayTid);
			if (st) {
				home.pbpGame.push(PBP_STAKES_MARKER, ...st);
			}
			const returns: number[] = [];
			for (const t of [home, away]) {
				for (const p of t.player ?? []) {
					const r = p.pbpReturn;
					if (
						Array.isArray(r) &&
						typeof p.id === "number" &&
						Number.isInteger(r[0]) &&
						Number.isInteger(r[1]) &&
						r[1] >= 0
					) {
						returns.push(p.id, r[0], r[1]);
					}
				}
			}
			if (returns.length > 0) {
				home.pbpGame.push(PBP_RETURNS_MARKER, returns.length / 3, ...returns);
			}
			const sh = seasonOf(matchup.homeTid);
			const sa = seasonOf(matchup.awayTid);
			home.pbpGame.push(
				PBP_SEASON_MARKER,
				sh.clinch,
				sa.clinch,
				sh.left,
				sa.left,
				sh.hype,
				sa.hype,
				Math.min(1000, round),
				Math.min(1000, numRounds),
			);
		}
		// Who has played for the other team (loadTeams: pbpTids, the other teams of his regular season stats rows)
		for (const [t, other] of [
			[home, matchup.awayTid],
			[away, matchup.homeTid],
		] as const) {
			for (const p of t.player ?? []) {
				if (
					p.pbpRatings &&
					Array.isArray(p.pbpTids) &&
					p.pbpTids.includes(other)
				) {
					p.pbpRatings.former = 1;
				}
			}
		}
	}
};

// The stakes of each matchup: the playoff series score, the regular season series and a rematch of last season's playoffs. Read once per
// day of games; nothing here is worth stopping a game for
const loadStakes = async (season: number, playoffs: boolean) => {
	const key = (a: number, b: number) => `${a},${b}`;
	const series = new Map<string, [number, number, number]>();
	const h2h = new Map<string, number>();
	const rematch = new Map<string, number>();
	try {
		if (playoffs) {
			const ps = await idb.cache.playoffSeries.get(season);
			const numGames = g.get("numGamesPlayoffSeries", season);
			const round = ps?.currentRound ?? -1;
			const toWin = Math.ceil((numGames[round] ?? 7) / 2);
			for (const m of ps?.series[round] ?? []) {
				if (m.away && toWin > 1) {
					series.set(key(m.home.tid, m.away.tid), [
						m.home.won,
						m.away.won,
						toWin,
					]);
					series.set(key(m.away.tid, m.home.tid), [
						m.away.won,
						m.home.won,
						toWin,
					]);
				}
			}
		}
		const last = await idb.merged.playoffSeries.get(season - 1);
		const rounds = last?.series ?? [];
		for (const [round, matchups] of rounds.entries()) {
			for (const m of matchups) {
				if (m.away) {
					const v = round === rounds.length - 1 ? 2 : 1;
					rematch.set(key(m.home.tid, m.away.tid), v);
					rematch.set(key(m.away.tid, m.home.tid), v);
				}
			}
		}
		for (const gm of await idb.cache.games.getAll()) {
			if (gm.season === season && !gm.playoffs && gm.won.pts !== gm.lost.pts) {
				const k = key(gm.won.tid, gm.lost.tid);
				h2h.set(k, (h2h.get(k) ?? 0) + 1);
			}
		}
	} catch (error) {
		console.error(error);
	}
	return (home: number, away: number): number[] | undefined => {
		const s = series.get(key(home, away));
		const w0 = h2h.get(key(home, away)) ?? 0;
		const w1 = h2h.get(key(away, home)) ?? 0;
		const r = rematch.get(key(home, away)) ?? 0;
		if (!s && w0 + w1 === 0 && r === 0) {
			return undefined;
		}
		return [s?.[0] ?? 0, s?.[1] ?? 0, s?.[2] ?? 0, w0, w1, r];
	};
};
