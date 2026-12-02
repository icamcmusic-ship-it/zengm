// @ts-nocheck (diagnostic script)
// Whole-sim realism audit (docs/sim-audit.md): plays SIM_AUDIT_SEASONS whole seasons (regular season, playoffs, offseason) of new
// random leagues with the new-league defaults and writes one JSON line per season to SIM_AUDIT_OUT with what the audit compares with the
// NBA: league team stats (pace, ratings, shot zones, corner/above-the-break threes, play types, assisted shares), game flow (home edge,
// OT, margins, biggest leads and comebacks, quarter scoring, late fouling, timeouts, and-ones, technicals), box score extremes (40/50
// point games, triple-doubles, foul-outs, minutes), player distributions (usage, TS%, PER, BPM, scorers), injuries, team spread (win%
// SD, MOV per ovr point, playoff upsets) and rest (back-to-backs). Only observes: the hooks wrap GameSim methods and draw no random
// numbers. Run with
//   SIM_AUDIT=1 SIM_AUDIT_SEEDS=2 SIM_AUDIT_SEASONS=2 SIM_AUDIT_OUT=/tmp/audit.jsonl \
//     npx vitest run --project basketball --maxWorkers=1 <this file>
// SIM_AUDIT_SETTINGS='{"...":...}' adds settings on top of the new-league defaults.
import "fake-indexeddb/auto";
// @ts-expect-error node types are not in the web tsconfig, but tests run in node
import { appendFileSync } from "node:fs";
import { test } from "vitest";
import { LEAGUE_DATABASE_VERSION, PHASE } from "../../../common/constants.ts";
import {
	ADV,
	PLAY_TYPES,
	SHOT_ZONES,
	playTypeProfile,
	sumAdv,
} from "../../../common/advStats.ts";
import { defaultGameAttributes } from "../../../common/defaultGameAttributes.ts";
import { makeSeededRandom } from "../../../common/random.ts";
import { last } from "../../../common/utils.ts";
import { draft, freeAgents, game, league, phase, season } from "../index.ts";
import { idb } from "../../db/index.ts";
import { getDefaultSettings } from "../../views/newLeague.ts";
import { g, helpers, lock } from "../../util/index.ts";
import GameSim from "./index.ts";
import PlayByPlayLogger from "./PlayByPlayLogger.ts";
import { setNewLeagueSaltOverride } from "../../../common/leagueSalt.ts";
import * as simSettings from "./simSettings.ts";
import * as rpt from "./realisticPlayTypes.ts";
import * as rto from "./realisticTurnovers.ts";
import * as sz from "./shotZones.ts";
import * as sc from "./starClutch.ts";
import * as md from "./matchupDefense.ts";
import * as eg from "./endgame.ts";
import * as gf from "./gameFlow.ts";
import * as ssh from "./shotShare.ts";
import * as spc from "./spacingCreation.ts";
import * as sl from "./scheduleLoad.ts";

const env = (globalThis as any).process.env;
const ENABLED = !!env.SIM_AUDIT;

// SIM_AUDIT_CONST='{"SIM_FIX_THREE":{"intercept":0.36}}' changes the sim's constant objects in-process (for tuning): simSettings.ts and
// the PLAY_TYPES, TURNOVERS, SZ, STAR, CLUTCH, MATCHUP, ATTENTION, ENDGAME, SHOT_SHARE, SPACING, CREATION, LOAD objects and gameFlow's
if (env.SIM_AUDIT_CONST) {
	const mods = {
		...gf,
		...simSettings,
		...rpt,
		...rto,
		...sz,
		...sc,
		...md,
		...eg,
		...ssh,
		...spc,
		...sl,
	};
	for (const [k, v] of Object.entries(JSON.parse(env.SIM_AUDIT_CONST))) {
		if (!mods[k]) throw new Error(`No constant object ${k}`);
		Object.assign(mods[k], v);
	}
}

// ---- per-game capture ----
let cur: any;
let gameLog: any[] = [];

const elapsed = (sim: any) => {
	const q = sim.team[0].stat.ptsQtrs.length;
	const ql = sim.ga?.quarterLength ?? g.get("quarterLength");
	const np = g.get("numPeriods");
	if (q <= np) {
		return (q - 1) * ql * 60 + (ql * 60 - sim.t);
	}
	return np * ql * 60 + (q - np - 1) * 300 + (300 - sim.t);
};

if (ENABLED) {
	const origRun = GameSim.prototype.run;
	GameSim.prototype.run = function (...args) {
		cur = {
			sim: this,
			margins: [] as number[], // team 0 minus team 1 after each score
			times: [] as number[],
			lateFoulsTrailing: 0, // fouls by the trailing team, final 60 s of the 4th/OT, down 1-6
			lateFtaLeader: 0,
			andOnes: 0,
			ev: {} as Record<string, number>,
			lateTimeouts: 0, // timeouts in the last 2 minutes of the 4th/OT
			close60: false, // within 6 with 60 s or less left in the 4th/OT at some point (coaching audit E1: rates per close game)
			fgByZone: {},
		};
		const out = origRun.apply(this, args);
		const t0 = out.team[0];
		const t1 = out.team[1];
		let maxLead0 = 0;
		let maxLead1 = 0;
		let leadChanges = 0;
		let prevSign = 0;
		let endQ3 = 0;
		const q3End = 3 * g.get("quarterLength") * 60;
		for (let i = 0; i < cur.margins.length; i++) {
			const m = cur.margins[i];
			if (m > maxLead0) maxLead0 = m;
			if (-m > maxLead1) maxLead1 = -m;
			const sg = Math.sign(m);
			if (sg !== 0 && prevSign !== 0 && sg !== prevSign) leadChanges += 1;
			if (sg !== 0) prevSign = sg;
			if (cur.times[i] <= q3End) endQ3 = m;
		}
		const players = [0, 1].map((t) =>
			out.team[t].player
				.filter((p) => p.stat.min > 0)
				.map((p) => ({
					pid: p.id,
					min: p.stat.min,
					pts: p.stat.pts,
					trb: p.stat.orb + p.stat.drb,
					ast: p.stat.ast,
					stl: p.stat.stl,
					blk: p.stat.blk,
					pf: p.stat.pf,
					tf: p.stat.tf ?? 0,
					ff: p.stat.ff ?? 0,
					gs: p.stat.gs,
					inj: p.newInjury ? 1 : 0,
				})),
		);
		gameLog.push({
			day: out.day,
			tids: [t0.id, t1.id],
			neutral: !!out.neutralSite,
			pts: [t0.stat.pts, t1.stat.pts],
			q: [t0.stat.ptsQtrs, t1.stat.ptsQtrs],
			ot: out.overtimes,
			ovr: [t0.ovr, t1.ovr],
			fta: [t0.stat.fta, t1.stat.fta],
			pf: [t0.stat.pf, t1.stat.pf],
			maxLead: [maxLead0, maxLead1],
			leadChanges,
			endQ3,
			lateFoulsTrailing: cur.lateFoulsTrailing,
			lateTimeouts: cur.lateTimeouts,
			close60: cur.close60,
			andOnes: cur.andOnes,
			ev: cur.ev,
			players,
			clutchPlays: (out.clutchPlays ?? []).map(
				(c) => c.type ?? c.text?.slice(0, 20),
			),
			allStar: t0.id < 0,
		});
		cur = undefined;
		return out;
	};

	const origRecord = GameSim.prototype.recordStat;
	GameSim.prototype.recordStat = function (t, p, s, amt = 1) {
		const r = origRecord.call(this, t, p, s, amt);
		if (cur && cur.sim === this) {
			if (
				!cur.close60 &&
				this.t <= 60 &&
				this.team[0].stat.ptsQtrs.length >= g.get("numPeriods") &&
				Math.abs(this.team[0].stat.pts - this.team[1].stat.pts) <= 6
			) {
				cur.close60 = true;
			}
			if (s === "pts") {
				cur.margins.push(this.team[0].stat.pts - this.team[1].stat.pts);
				cur.times.push(elapsed(this));
			} else if (s === "pf") {
				const q = this.team[0].stat.ptsQtrs.length;
				if (q >= g.get("numPeriods") && this.t <= 60) {
					const myPts = this.team[t].stat.pts;
					const oppPts = this.team[t === 0 ? 1 : 0].stat.pts;
					const down = oppPts - myPts;
					if (down >= 1 && down <= 6) cur.lateFoulsTrailing += 1;
				}
			}
		}
		return r;
	};

	const origFg = GameSim.prototype.doFg;
	GameSim.prototype.doFg = function (p, passer, type, andOne = false) {
		if (cur && cur.sim === this && andOne) cur.andOnes += 1;
		return origFg.call(this, p, passer, type, andOne);
	};

	const origLog = PlayByPlayLogger.prototype.logEvent;
	PlayByPlayLogger.prototype.logEvent = function (event) {
		if (cur) {
			const type = event.type;
			cur.ev[type] = (cur.ev[type] ?? 0) + 1;
			if (type === "timeout") {
				const sim = cur.sim;
				const q = sim.team[0].stat.ptsQtrs.length;
				if (q >= g.get("numPeriods") && sim.t <= 120) cur.lateTimeouts += 1;
			}
		}
		return origLog.call(this, event);
	};
}

// ---- helpers ----
const r = (x: number, d = 1) => Math.round(x * 10 ** d) / 10 ** d;
const mean = (xs: number[]) =>
	xs.length === 0 ? Number.NaN : xs.reduce((a, b) => a + b, 0) / xs.length;
const sd = (xs: number[]) => {
	const m = mean(xs);
	return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
};
const pct = (xs: number[], q: number) => {
	const s = [...xs].sort((a, b) => a - b);
	return s[Math.min(s.length - 1, Math.floor(q * s.length))];
};
const slope = (xs: number[], ys: number[]) => {
	const mx = mean(xs);
	const my = mean(ys);
	let num = 0;
	let den = 0;
	for (let i = 0; i < xs.length; i++) {
		num += (xs[i] - mx) * (ys[i] - my);
		den += (xs[i] - mx) ** 2;
	}
	return num / den;
};
const corr = (xs: number[], ys: number[]) => (slope(xs, ys) * sd(xs)) / sd(ys);

const summarizeGames = (games: any[]) => {
	const n = games.length;
	const nonNeutral = games.filter((gm) => !gm.neutral);
	const margins = games.map((gm) => Math.abs(gm.pts[0] - gm.pts[1]));
	const totals = games.map((gm) => gm.pts[0] + gm.pts[1]);
	const teamPts = games.flatMap((gm) => gm.pts);
	// Comebacks: the winner's biggest deficit
	const winnerDeficit = games.map((gm) => {
		const w = gm.pts[0] > gm.pts[1] ? 0 : 1;
		return gm.maxLead[1 - w];
	});
	const q3Lead = games.filter((gm) => Math.abs(gm.endQ3) >= 1);
	const q3LeaderWon = q3Lead.filter(
		(gm) => Math.sign(gm.endQ3) === Math.sign(gm.pts[0] - gm.pts[1]),
	).length;
	const q3Lead15 = games.filter((gm) => Math.abs(gm.endQ3) >= 15);
	const q3Lead15Won = q3Lead15.filter(
		(gm) => Math.sign(gm.endQ3) === Math.sign(gm.pts[0] - gm.pts[1]),
	).length;
	const qtrPts = [0, 1, 2, 3].map((qi) =>
		r(mean(games.flatMap((gm) => [gm.q[0][qi], gm.q[1][qi]])), 2),
	);
	const ev: Record<string, number> = {};
	for (const gm of games) {
		for (const [k, v] of Object.entries(gm.ev)) ev[k] = (ev[k] ?? 0) + v;
	}
	const perGame = (k: string) => r((ev[k] ?? 0) / n, 3);
	// Box score extremes
	let g40 = 0;
	let g50 = 0;
	let g60 = 0;
	let g30 = 0;
	let td = 0;
	let dd = 0;
	let foulOuts = 0;
	let fiveFouls = 0;
	let min40 = 0;
	let min45 = 0;
	const tdSum = [0, 0, 0, 0, 0]; // pts, reb, ast, TDs without 10 reb, without 10 ast
	let min45Reg = 0; // (in games without overtime)
	let tfs = 0;
	let ffs = 0;
	let reb20 = 0;
	let ast15 = 0;
	let blk5 = 0;
	let stl5 = 0;
	let injuries = 0;
	let maxMin = 0;
	let maxPts = 0;
	const usedPlayers: number[] = [];
	const starterMin: number[] = [];
	const benchMin: number[] = [];
	const minRanks: number[][] = [[], [], [], [], [], [], [], [], [], []];
	const ptsTop: number[] = []; // team's top scorer pts
	for (const gm of games) {
		for (const ps of gm.players) {
			usedPlayers.push(ps.filter((p) => p.min > 0.5).length);
			let s = 0;
			let b = 0;
			for (const p of ps) {
				if (p.pts >= 30) g30 += 1;
				if (p.pts >= 40) g40 += 1;
				if (p.pts >= 50) g50 += 1;
				if (p.pts >= 60) g60 += 1;
				const tens = [p.pts, p.trb, p.ast, p.stl, p.blk].filter(
					(x) => x >= 10,
				).length;
				if (tens >= 3) {
					td += 1;
					tdSum[0] += p.pts;
					tdSum[1] += p.trb;
					tdSum[2] += p.ast;
					if (p.trb < 10) tdSum[3] += 1;
					if (p.ast < 10) tdSum[4] += 1;
				}
				if (tens >= 2) dd += 1;
				if (p.pf >= 6) foulOuts += 1;
				if (p.pf >= 5) fiveFouls += 1;
				if (p.min >= 40) min40 += 1;
				if (p.min >= 45) min45 += 1;
				if (p.min >= 45 && !gm.ot) min45Reg += 1;
				if (p.trb >= 20) reb20 += 1;
				if (p.ast >= 15) ast15 += 1;
				if (p.blk >= 5) blk5 += 1;
				if (p.stl >= 5) stl5 += 1;
				tfs += p.tf;
				ffs += p.ff;
				injuries += p.inj;
				if (p.min > maxMin) maxMin = p.min;
				if (p.pts > maxPts) maxPts = p.pts;
				if (p.gs) s += p.min;
				else b += p.min;
			}
			const regLen = gm.ot === 0;
			if (regLen) {
				starterMin.push(s / 5);
				benchMin.push(b);
				const sorted = ps.map((p) => p.min).sort((a, b) => b - a);
				for (let i = 0; i < 10; i++) minRanks[i].push(sorted[i] ?? 0);
			}
			ptsTop.push(Math.max(...ps.map((p) => p.pts)));
		}
	}
	const teamGames = 2 * n;
	return {
		games: n,
		homeWinPct: r(
			(100 * nonNeutral.filter((gm) => gm.pts[0] > gm.pts[1]).length) /
				nonNeutral.length,
		),
		homeMargin: r(mean(nonNeutral.map((gm) => gm.pts[0] - gm.pts[1])), 2),
		otPct: r((100 * games.filter((gm) => gm.ot > 0).length) / n, 2),
		ot2Pct: r((100 * games.filter((gm) => gm.ot > 1).length) / n, 2),
		marginMean: r(mean(margins), 2),
		marginSd: r(sd(games.map((gm) => gm.pts[0] - gm.pts[1])), 2),
		le3Pct: r((100 * margins.filter((m) => m <= 3).length) / n, 1),
		le5Pct: r((100 * margins.filter((m) => m <= 5).length) / n, 1),
		ge10Pct: r((100 * margins.filter((m) => m >= 10).length) / n, 1),
		ge20Pct: r((100 * margins.filter((m) => m >= 20).length) / n, 1),
		ge30Pct: r((100 * margins.filter((m) => m >= 30).length) / n, 1),
		totalMean: r(mean(totals), 1),
		totalSd: r(sd(totals), 2),
		teamPtsSd: r(sd(teamPts), 2),
		teamPtsP5: pct(teamPts, 0.05),
		teamPtsP95: pct(teamPts, 0.95),
		teamPtsMax: Math.max(...teamPts),
		teamPtsMin: Math.min(...teamPts),
		maxLeadMean: r(mean(games.map((gm) => Math.max(...gm.maxLead))), 2),
		leadChanges: r(mean(games.map((gm) => gm.leadChanges)), 2),
		winnerTrailed10: r(
			(100 * winnerDeficit.filter((d) => d >= 10).length) / n,
			1,
		),
		winnerTrailed15: r(
			(100 * winnerDeficit.filter((d) => d >= 15).length) / n,
			1,
		),
		winnerTrailed20: r(
			(100 * winnerDeficit.filter((d) => d >= 20).length) / n,
			2,
		),
		q3LeaderWinPct: r((100 * q3LeaderWon) / q3Lead.length, 1),
		q3Lead15WinPct: r((100 * q3Lead15Won) / Math.max(1, q3Lead15.length), 1),
		q3Lead15Games: q3Lead15.length,
		qtrPts,
		lateFoulsTrailingPerGame: r(
			mean(games.map((gm) => gm.lateFoulsTrailing)),
			3,
		),
		lateTimeoutsPerGame: r(mean(games.map((gm) => gm.lateTimeouts)), 3),
		closeGamePct: r(
			(100 * games.filter((gm) => gm.close60).length) / games.length,
			1,
		),
		lateFoulsPerCloseGame: r(
			mean(games.filter((gm) => gm.close60).map((gm) => gm.lateFoulsTrailing)),
			3,
		),
		lateTimeoutsPerCloseGame: r(
			mean(games.filter((gm) => gm.close60).map((gm) => gm.lateTimeouts)),
			3,
		),
		andOnesPerTeamGame: r(
			games.reduce((a, gm) => a + gm.andOnes, 0) / teamGames,
			2,
		),
		evPerGame: Object.fromEntries(
			[
				"timeout",
				"techFoul",
				"tech",
				"flagrantFoul",
				"ejection",
				"foulOut",
				"injury",
				"knock",
				"offFoul",
				"pfNonShooting",
				"pfBonus",
				"pfAndOne",
				"jumpBall",
			].map((k) => [k, perGame(k)]),
		),
		clutchPlaysPerGame: r(
			games.reduce((a, gm) => a + gm.clutchPlays.length, 0) / n,
			3,
		),
		box: {
			pts30PerTeamGame: r(g30 / teamGames, 3),
			pts40PerSeason: r((g40 / n) * 1230, 1),
			pts50PerSeason: r((g50 / n) * 1230, 1),
			pts60PerSeason: r((g60 / n) * 1230, 2),
			tripleDoublesPerSeason: r((td / n) * 1230, 1),
			doubleDoublesPerTeamGame: r(dd / teamGames, 2),
			foulOutsPerSeason: r((foulOuts / n) * 1230, 1),
			fiveFoulPerTeamGame: r(fiveFouls / teamGames, 3),
			min40PerTeamGame: r(min40 / teamGames, 3),
			min45PerSeason: r((min45 / n) * 1230, 1),
			min45RegPerSeason: r((min45Reg / n) * 1230, 1),
			tdMean: tdSum.map((x) => r(x / Math.max(1, td), 2)),
			reb20PerSeason: r((reb20 / n) * 1230, 1),
			ast15PerSeason: r((ast15 / n) * 1230, 1),
			blk5PerSeason: r((blk5 / n) * 1230, 1),
			stl5PerSeason: r((stl5 / n) * 1230, 1),
			techsPerGame: r(tfs / n, 3),
			flagrantsPerGame: r(ffs / n, 4),
			injuriesPerTeamGame: r(injuries / teamGames, 3),
			maxMin: r(maxMin, 1),
			maxPts,
			playersUsed: r(mean(usedPlayers), 2),
			starterMpg: r(mean(starterMin), 2),
			benchMinPerTeamGame: r(mean(benchMin), 1),
			minByRank: minRanks.map((xs) => r(mean(xs), 1)),
			teamTopScorerPts: r(mean(ptsTop), 2),
		},
	};
};

const restSplit = (games: any[]) => {
	// Back-to-backs: a team's game the day after its last one
	const lastDay = new Map<number, number>();
	const res = { b2b: [0, 0], rested: [0, 0], b2bVsRested: [0, 0] };
	for (const gm of [...games].sort((a, b) => a.day - b.day)) {
		const b2b = gm.tids.map((tid) => lastDay.get(tid) === gm.day - 1);
		for (let t = 0; t < 2; t++) {
			const won = gm.pts[t] > gm.pts[1 - t] ? 1 : 0;
			if (b2b[t]) {
				res.b2b[0] += won;
				res.b2b[1] += 1;
			} else {
				res.rested[0] += won;
				res.rested[1] += 1;
			}
			if (b2b[t] && !b2b[1 - t]) {
				res.b2bVsRested[0] += won;
				res.b2bVsRested[1] += 1;
			}
		}
		for (const tid of gm.tids) lastDay.set(tid, gm.day);
	}
	return {
		b2bWinPct: r((100 * res.b2b[0]) / res.b2b[1], 1),
		b2bGamesPerTeam: r(res.b2b[1] / 30, 1),
		b2bVsRestedWinPct: r((100 * res.b2bVsRested[0]) / res.b2bVsRested[1], 1),
		b2bVsRestedN: res.b2bVsRested[1],
	};
};

test.skipIf(!ENABLED)(
	"sim audit",
	{ timeout: 24 * 60 * 60 * 1000 },
	async () => {
		const seeds = (env.SIM_AUDIT_SEEDS ?? "2").split(",").map(Number);
		const numSeasons = Number(env.SIM_AUDIT_SEASONS ?? 2);
		const extra = JSON.parse(env.SIM_AUDIT_SETTINGS ?? "{}");
		const out = (obj) => {
			const line = JSON.stringify(obj);
			console.log(line);
			if (env.SIM_AUDIT_OUT) appendFileSync(env.SIM_AUDIT_OUT, `${line}\n`);
		};
		let lid = 0;
		for (const seed of seeds) {
			Math.random = makeSeededRandom(seed);
			// (sim audit rec 8: each seed its own league salt, so League Eras walks a different path in each league, as in real leagues;
			// the test setup's salt 0 gave every test league the same era path. SIM_AUDIT_SALT0=1 keeps salt 0)
			if (!env.SIM_AUDIT_SALT0) {
				setNewLeagueSaltOverride(() => 1000 + seed);
			}
			const settings: any = {
				...getDefaultSettings(),
				spectator: true,
				...extra,
			};
			await league.createStream(
				{},
				{
					confs: last(defaultGameAttributes.confs).value,
					divs: last(defaultGameAttributes.divs).value,
					fromFile: {
						gameAttributes: undefined,
						hasRookieContracts: true,
						maxGid: undefined,
						startingSeason: undefined,
						teams: undefined,
						version: LEAGUE_DATABASE_VERSION,
					},
					getLeagueOptions: undefined,
					keptKeys: new Set(),
					lid: lid++,
					name: `audit${seed}`,
					setLeagueCreationStatus: () => {},
					settings,
					shuffleRosters: false,
					startingSeasonFromInput: "2025",
					teamsFromInput: helpers.addPopRank(helpers.getTeamsDefault()),
					tid: 0,
				},
			);
			await league.loadGameAttributes();
			for (let i = 0; i < numSeasons; i++) {
				const s = g.get("season");
				await phase.newPhase(PHASE.REGULAR_SEASON, {});
				await lock.set("gameSim", false);
				gameLog = [];
				let guard = 0;
				while (
					g.get("phase") === PHASE.REGULAR_SEASON ||
					g.get("phase") === PHASE.AFTER_TRADE_DEADLINE
				) {
					await game.play(await season.getDaysLeftSchedule(), {});
					if (++guard > 50) throw new Error("stuck");
				}
				const reg = gameLog.filter((gm) => !gm.allStar);
				gameLog = [];
				guard = 0;
				while (g.get("phase") === PHASE.PLAYOFFS) {
					await game.play(100, {});
					if (++guard > 50) throw new Error("stuck in playoffs");
				}
				const po = gameLog.filter((gm) => !gm.allStar);
				gameLog = [];

				// League team stats
				const tstats = (await idb.cache.teamStats.getAll()).filter(
					(ts) => ts.season === s && !ts.playoffs,
				);
				const sum: Record<string, number> = {};
				const keys = [
					"gp",
					"min",
					"fg",
					"fga",
					"tp",
					"tpa",
					"ft",
					"fta",
					"orb",
					"drb",
					"ast",
					"tov",
					"stl",
					"blk",
					"ba",
					"pf",
					"pts",
					"oppPts",
					"fgAtRim",
					"fgaAtRim",
					"fgLowPost",
					"fgaLowPost",
					"fgMidRange",
					"fgaMidRange",
					"oppOrb",
					"oppDrb",
				];
				for (const ts of tstats) {
					for (const k of keys) sum[k] = (sum[k] ?? 0) + (ts[k] ?? 0);
				}
				const gp = sum.gp;
				const poss = sum.fga + 0.44 * sum.fta - sum.orb + sum.tov;
				const teamAdv = sumAdv(tstats.filter((ts) => ts.adv?.p) as any);
				const league_ = {
					pts: r(sum.pts / gp, 2),
					pace: r((poss / gp) * (240 / (sum.min / gp)), 2),
					ortg: r((100 * sum.pts) / poss, 2),
					fgPct: r((100 * sum.fg) / sum.fga, 2),
					efg: r((100 * (sum.fg + 0.5 * sum.tp)) / sum.fga, 2),
					ts: r((100 * sum.pts) / (2 * (sum.fga + 0.44 * sum.fta)), 2),
					fga: r(sum.fga / gp, 2),
					tpa: r(sum.tpa / gp, 2),
					tpaRate: r((100 * sum.tpa) / sum.fga, 2),
					tpPct: r((100 * sum.tp) / sum.tpa, 2),
					twoPct: r((100 * (sum.fg - sum.tp)) / (sum.fga - sum.tpa), 2),
					fta: r(sum.fta / gp, 2),
					ftaRate: r(sum.fta / sum.fga, 3),
					ftPct: r((100 * sum.ft) / sum.fta, 2),
					tovPct: r((100 * sum.tov) / poss, 2),
					tov: r(sum.tov / gp, 2),
					orbPct: r((100 * sum.orb) / (sum.orb + sum.oppDrb), 2),
					orb: r(sum.orb / gp, 2),
					drb: r(sum.drb / gp, 2),
					ast: r(sum.ast / gp, 2),
					astPctOfFg: r((100 * sum.ast) / sum.fg, 2),
					stl: r(sum.stl / gp, 2),
					blk: r(sum.blk / gp, 2),
					pf: r(sum.pf / gp, 2),
					zones: {
						rimShare: r((100 * sum.fgaAtRim) / sum.fga, 1),
						rimPct: r((100 * sum.fgAtRim) / sum.fgaAtRim, 1),
						postShare: r((100 * sum.fgaLowPost) / sum.fga, 1),
						postPct: r((100 * sum.fgLowPost) / sum.fgaLowPost, 1),
						midShare: r((100 * sum.fgaMidRange) / sum.fga, 1),
						midPct: r((100 * sum.fgMidRange) / sum.fgaMidRange, 1),
					},
				};

				// Player rows: zones, play types, assisted shares (adv), distributions
				const players = await idb.cache.players.getAll();
				const rows = [];
				const injuries = [];
				for (const p of players) {
					for (const row of p.stats) {
						if (row.season === s && !row.playoffs && row.tid >= 0) {
							rows.push({ row, p });
						}
					}
					for (const inj of p.injuries ?? []) {
						if (inj.season === s) injuries.push(inj);
					}
				}
				const advTot = sumAdv(rows.map((x) => x.row).filter((row) => row.adv));
				let subZones;
				let playTypes;
				let assisted;
				if (advTot) {
					const fgaZ = SHOT_ZONES.map((z, i) => advTot[ADV.szFga + i] ?? 0);
					const fgmZ = SHOT_ZONES.map((z, i) => advTot[ADV.szFgm + i] ?? 0);
					const totZ = fgaZ.reduce((a, b) => a + b, 0);
					subZones = Object.fromEntries(
						SHOT_ZONES.map((z, i) => [
							z.key,
							[r((100 * fgaZ[i]) / totZ, 1), r((100 * fgmZ[i]) / fgaZ[i], 1)],
						]),
					);
					const prof = playTypeProfile(advTot);
					playTypes = Object.fromEntries(
						prof.types.map((t) => [
							t.key,
							[r(t.freq ?? 0, 1), r(t.ppp ?? 0, 3)],
						]),
					);
					const a = (k) => advTot[ADV[k]] ?? 0;
					assisted = {
						rim: r((100 * a("astRim")) / (a("astRim") + a("unRim")), 1),
						short: r((100 * a("astShort")) / (a("astShort") + a("unShort")), 1),
						long: r((100 * a("astLong")) / (a("astLong") + a("unLong")), 1),
						three: r((100 * a("ast3")) / (a("ast3") + a("un3")), 1),
						cs3Share: r((100 * a("cs3a")) / (a("cs3a") + a("pu3a")), 1),
						cs3Pct: r((100 * a("cs3m")) / a("cs3a"), 1),
						pu3Pct: r((100 * a("pu3m")) / a("pu3a"), 1),
					};
				}

				// Distributions (players with 500+ min / scorers)
				const teamTot = new Map(tstats.map((ts) => [ts.tid, ts]));
				const qual = rows.filter((x) => x.row.min >= 500);
				const usg = [];
				const tsArr = [];
				const per = [];
				const bpm = [];
				const ppg = [];
				for (const { row } of rows) {
					if (row.gp >= 58 && row.min > 0) ppg.push(row.pts / row.gp);
				}
				for (const { row } of qual) {
					const tm = teamTot.get(row.tid);
					if (!tm) continue;
					usg.push(
						(100 * (row.fga + 0.44 * row.fta + row.tov) * (tm.min / 5)) /
							(row.min * (tm.fga + 0.44 * tm.fta + tm.tov)),
					);
					if (row.fga + row.fta > 0) {
						tsArr.push((100 * row.pts) / (2 * (row.fga + 0.44 * row.fta)));
					}
					per.push(row.per);
					bpm.push((row.obpm ?? 0) + (row.dbpm ?? 0));
				}
				const dist = (xs) => ({
					n: xs.length,
					mean: r(mean(xs), 2),
					sd: r(sd(xs), 2),
					p10: r(pct(xs, 0.1), 1),
					p50: r(pct(xs, 0.5), 1),
					p90: r(pct(xs, 0.9), 1),
					max: r(Math.max(...xs), 1),
				});
				const ppgSorted = [...ppg].sort((a, b) => b - a);
				const mpgRows = rows.filter((x) => x.row.gp >= 40);
				const mpgs = mpgRows.map((x) => x.row.min / x.row.gp);
				const gpDist = rows.filter((x) => x.row.gs >= 41);

				// Injuries
				const injLen = injuries.map((inj) => inj.games ?? 0);
				const byType = new Map();
				for (const inj of injuries) {
					const k = inj.type;
					const e = byType.get(k) ?? [0, 0];
					e[0] += 1;
					e[1] += inj.games ?? 0;
					byType.set(k, e);
				}
				const topTypes = [...byType]
					.sort((a, b) => b[1][0] - a[1][0])
					.slice(0, 8)
					.map(([k, v]) => [k, v[0], r(v[1] / v[0], 1)]);
				const missed = injuries.reduce((a, inj) => a + (inj.missed ?? 0), 0);

				// Teams: win% spread, MOV vs ovr, playoff upsets
				const tseasons = (await idb.cache.teamSeasons.getAll()).filter(
					(ts) => ts.season === s,
				);
				const winp = tseasons.map((ts) => ts.won / (ts.won + ts.lost));
				const ovrs = [];
				const movs = [];
				for (const ts of tseasons) {
					const st = teamTot.get(ts.tid);
					if (!st || ts.ovrStart === undefined) continue;
					ovrs.push(ts.ovrStart);
					movs.push((st.pts - st.oppPts) / st.gp);
				}
				const ps = await idb.cache.playoffSeries.get(s);
				let series = 0;
				let upsets = 0;
				let sweeps = 0;
				let seven = 0;
				let finalsTop2 = 0;
				const champSeed = [];
				if (ps) {
					for (const round of ps.series) {
						for (const sr of round) {
							if (!sr.away) continue;
							series += 1;
							const homeWon = sr.home.won > sr.away.won;
							const better = sr.home.seed <= sr.away.seed ? "home" : "away";
							const winner = homeWon ? "home" : "away";
							if (sr.home.seed !== sr.away.seed && winner !== better)
								upsets += 1;
							const lo = Math.min(sr.home.won, sr.away.won);
							if (lo === 0) sweeps += 1;
							if (sr.home.won + sr.away.won === 7) seven += 1;
						}
					}
					const fin = last(ps.series)?.[0];
					if (fin?.away) {
						const w = fin.home.won > fin.away.won ? fin.home : fin.away;
						champSeed.push(w.seed);
					}
				}

				out({
					seed,
					season: s,
					i,
					league: league_,
					// The game sim tendency settings this season (League Eras moves them between seasons)
					style: Object.fromEntries(
						[
							"pace",
							"threePointTendencyFactor",
							"foulRateFactor",
							"orbFactor",
							"turnoverFactor",
							"twoPointAccuracyFactor",
						].map((k) => [k, g.get(k)]),
					),
					subZones,
					playTypes,
					assisted,
					games: summarizeGames(reg),
					playoffGames:
						po.length > 0
							? {
									n: po.length,
									homeWinPct: r(
										(100 * po.filter((gm) => gm.pts[0] > gm.pts[1]).length) /
											po.length,
										1,
									),
									pts: r(mean(po.flatMap((gm) => gm.pts)), 2),
									marginMean: r(
										mean(po.map((gm) => Math.abs(gm.pts[0] - gm.pts[1]))),
										2,
									),
									starterMpg: summarizeGames(po).box.starterMpg,
									minByRank: summarizeGames(po).box.minByRank,
								}
							: undefined,
					rest: restSplit(reg),
					dist: {
						usg: dist(usg),
						ts: dist(tsArr),
						per: dist(per),
						bpm: dist(bpm),
						top10ppg: ppgSorted.slice(0, 10).map((x) => r(x, 1)),
						ppg30: ppg.filter((x) => x >= 30).length,
						ppg25: ppg.filter((x) => x >= 25).length,
						ppg20: ppg.filter((x) => x >= 20).length,
						mpg34: mpgs.filter((x) => x >= 34).length,
						mpg36: mpgs.filter((x) => x >= 36).length,
						mpgMax: r(Math.max(...mpgs), 1),
						per25: per.filter((x) => x >= 25).length,
						per30: per.filter((x) => x >= 30).length,
						bpm8: bpm.filter((x) => x >= 8).length,
						corrUsgTs: r(corr(usg, tsArr), 3),
						starters41: gpDist.length,
					},
					injuries: {
						count: injuries.length,
						perTeam: r(injuries.length / 30, 1),
						meanLen: r(mean(injLen), 1),
						medianLen: pct(injLen, 0.5),
						ge10: injLen.filter((x) => x >= 10).length,
						ge40: injLen.filter((x) => x >= 40).length,
						missedPerTeam: r(missed / 30, 1),
						topTypes,
					},
					teams: {
						winpSd: r(sd(winp), 4),
						maxW: Math.max(...tseasons.map((ts) => ts.won)),
						minW: Math.min(...tseasons.map((ts) => ts.won)),
						w60: tseasons.filter((ts) => ts.won >= 60).length,
						w20: tseasons.filter((ts) => ts.won <= 20).length,
						movSd: r(sd(movs), 2),
						movPerOvr: r(slope(ovrs, movs), 3),
						corrOvrMov: r(corr(ovrs, movs), 3),
						ovrSd: r(sd(ovrs), 2),
					},
					playoffs: {
						series,
						upsets,
						upsetPct: r((100 * upsets) / Math.max(1, series), 1),
						sweeps,
						seven,
						champSeed,
					},
				});
				console.log(`seed ${seed} season ${s} done`);
				if (i === numSeasons - 1) break;
				await phase.newPhase(PHASE.DRAFT, {});
				await draft.runPicks({ type: "untilEnd" }, {});
				await phase.newPhase(PHASE.RESIGN_PLAYERS, {});
				await phase.newPhase(PHASE.FREE_AGENCY, {});
				guard = 0;
				while (g.get("phase") === PHASE.FREE_AGENCY) {
					await freeAgents.play(30, {});
					if (++guard > 10) throw new Error("stuck in free agency");
				}
			}
		}
	},
);
