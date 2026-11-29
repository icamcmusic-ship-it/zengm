// @ts-nocheck (node-only script, like src/test/ratingInflation/pop.script.test.ts)
/* eslint-disable */
// Marginal value of each rating in the real GameSim, the input of the Sim-Calibrated Ovr fit (fit.script.test.ts, docs/native-features.md).
// Every game, every player on both teams gets an independent +-10 (Rademacher) perturbation of every rating (ovr/valueNoPot NOT
// recomputed, so the rotation is unchanged except through endurance/fatigue). Team exposure X_r = sum_p (delta_pr / 10) * (min_p / 36),
// i.e. "one 36-minute player +10". OLS: margin_A ~ home + (X_A - X_B); ptsA ~ X_A (offense) + X_B (defense). Also records ovr vs +/-.
// RA_MODE=off|on  RA_ROSTERS  RA_GAMES (per roster)  RA_OUT (full output with player records)  RA_FIT_OUT (the trimmed file the fit
// reads, default src/test/ovrFit/marginal-<mode>.json). RA_SIM=defaults (default: the new-league game sim extras on) | off (stock sim). Measured with ovrV2 off, so the rotation is the stock one:
//   RA_MODE=off RA_ROSTERS=16 RA_GAMES=1000 node_modules/.bin/vitest run --project basketball src/test/ovrFit/marginal.script.test.ts
// RA_GROUPS=1: separate slopes for guards (hgt < 40), wings (40-54) and bigs (55+). RA_TRAITS=1: the trait study instead (docs/ratings-audit.md
// M2): player traits on, every player gets trait seeds, and each game his 23 trait seeds are perturbed by +-10/12 (+-10 score points)
// instead of his ratings; the slopes are per +10 trait score (written to RA_FIT_OUT, default marginal-traits.json, not read by the fit).
// RA_FULL=1 (ratings audit 2): the ratings study in the whole game as a league plays it: player traits on (every player gets trait seeds,
// fixed, not perturbed) and 2K badges assigned from the base ratings (player.updateTieredBadges, fixed for the roster, with their sim
// effects on), so trait x rating and badge x rating interactions and the traits + badges make cap are in the measurement. RA_BADGES=1
// adds the badges alone (traits off), and with RA_TRAITS=1 the trait study is played with badges assigned. Ratings audit 2 P1: RA_FULL
// is the default (the input of the ovr fit is the whole game); RA_FULL=0 for the bare sim. With expanded ratings fg and tp are perturbed
// with csh/dsh moving with them (csh + dsh = fg + tp) plus a separate catch-and-shoot lean (RA_TIED=0: each rating alone, as before).
// RA_INJURIES=1 plays the games with in-game injuries (durability, strength and endurance's injury effect).
// Also prints corr(ovr, +/- per 48) over player records with 500+ minutes, for the stored ovr and the current ovr v2 formula.
import { test } from "vitest";
import { writeFileSync } from "node:fs";
import GameSim from "../../worker/core/GameSim.basketball/index.ts";
import loadTeams from "../../worker/core/game/loadTeams.ts";
import { g, helpers } from "../../worker/util/index.ts";
import { withSeededRandom } from "../../worker/core/GameSim.basketball/simLiveGameForTests.ts";
import { team } from "../../worker/core/index.ts";
import createRandomPlayers from "../../worker/core/league/create/createRandomPlayers.ts";
import { resetCache, resetG } from "../helpers.ts";
import { DEFAULT_LEVEL } from "../../common/budgetLevels.ts";
import { last, range } from "../../common/utils.ts";
import { idb } from "../../worker/db/index.ts";
import { nativeFeatureNewLeagueDefaults } from "../../common/nativeFeatures.ts";
import {
	TRAIT_KEYS,
	generateTraitSeeds,
	seedKey,
	SEED_SD,
} from "../../common/playerTraits/index.ts";
import { OVR_V2_WEIGHTS } from "../../worker/core/player/ovrWeights.basketball.ts";
import { SUB_DEFS } from "../../common/subRatings.ts";
import { updateTieredBadges } from "../../worker/core/player/tieredBadges.ts";

// Sub-ratings move with their base rating: a player +10 in a rating is +10 in its sub-ratings too (they develop together, and with
// Sub-Ratings in Sim a composite reads base + w (sub - base), so perturbing the base alone measured almost nothing for ratings whose subs
// replace them, like dnk in the drive make: ratings audit, after). With expanded ratings, the defense and rebounding subs follow pdef/idef
// and oreb/dreb (anchorToExpanded), not diq/reb.
const subsOf = (expanded: boolean): Record<string, number[]> => {
	const out: Record<string, number[]> = {};
	const add = (key: string, sub: string) => {
		const i = SUB_DEFS.findIndex((d) => d.key === sub);
		if (i >= 0) {
			(out[key] ??= []).push(i);
		}
	};
	for (const d of SUB_DEFS) {
		if (expanded && (d.base === "diq" || d.base === "reb")) {
			continue;
		}
		add(d.base, d.key);
	}
	if (expanded) {
		add("pdef", "pdf");
		add("pdef", "stl");
		add("idef", "idf");
		add("idef", "blk");
		add("oreb", "orb");
		add("dreb", "drd");
	}
	return out;
};

// League extras the games are played with: every new-league default that is on (the whole current game sim: realistic possessions,
// sim fixes, positional composites, rotations, spacing and shot creation, matchup defense, shot share, star and clutch, play types,
// realistic turnovers, offensive emphasis, load and fatigue, coaching systems, ...). Player traits stay off in the ratings study
// (RA_TRAITS=1 is the trait study), ovr v2 off (the stock rotation, so ovr doesn't steer who plays), no play-by-play. (Until the
// ratings audit this was six settings: realistic possessions, technical fouls, perimeter defense, sim fixes, positional composites,
// realistic rotations; docs/ratings-audit.md M1.)
const NOT_SIM_SETTINGS = new Set(["playerTraits", "ovrV2", "storePlayByPlay"]);
const SIM_SETTINGS = Object.entries(
	nativeFeatureNewLeagueDefaults() as Record<string, unknown>,
)
	.filter(([key, value]) => value === true && !NOT_SIM_SETTINGS.has(key))
	.map(([key]) => key);
const simDefaults = (env_: any) => (env_.RA_SIM ?? "defaults") === "defaults";

const env = (globalThis as any).process?.env ?? {};
const simDefaultsOn = simDefaults(env);
const NUM_TEAMS = 30;

const STOCK = [
	"hgt",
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
];
const EXP = ["wng", "pdef", "idef", "oreb", "dreb", "csh", "dsh", "bsc"];

const genLeague = async (expandedGen: boolean) => {
	resetG();
	// (generated as a new league generates them: sub-ratings, their wider shapes, ...; then the expanded ratings setting of the mode)
	if (simDefaultsOn) {
		for (const key of SIM_SETTINGS) {
			g.setWithoutSavingToDB(key as any, true);
		}
	}
	g.setWithoutSavingToDB("expandedRatings", expandedGen);
	await resetCache({});
	const players: any[] = await createRandomPlayers({
		activeTids: range(NUM_TEAMS),
		onlyFreeAgents: false,
		scoutingLevel: DEFAULT_LEVEL,
		teams: range(NUM_TEAMS).map((tid) => ({ tid })),
	});
	for (const p of players) {
		const r = last(p.ratings) as { ovr: number };
		p.valueNoPot = r.ovr;
		p.valueNoPotFuzz = r.ovr;
		p.value = r.ovr;
		p.valueFuzz = r.ovr;
		if (
			p.tid >= 0 &&
			p.contractDemand &&
			!Number.isFinite(p.contractDemand.exp)
		) {
			p.contractDemand = {
				...p.contractDemand,
				exp: g.get("season") + 1,
				temp: undefined,
			};
		}
	}
	for (const tid of range(NUM_TEAMS)) {
		const roster = players
			.filter((p) => p.tid === tid)
			.sort((a, b) => b.valueNoPot - a.valueNoPot);
		for (const [i, p] of roster.entries()) {
			p.rosterOrder = i;
		}
	}
	const teamsDefault = helpers.getTeamsDefault().slice(0, NUM_TEAMS);
	await resetCache({
		players,
		teams: teamsDefault.map(team.generate),
		teamSeasons: teamsDefault.map((t) => team.genSeasonRow(t)),
		teamStats: teamsDefault.map((t) => team.genStatsRow(t.tid)),
	});
};

// OLS via normal equations, returns coef and SE
const ols = (X: number[][], y: number[]) => {
	const n = X.length;
	const k = X[0]!.length;
	const XtX = range(k).map(() => new Array(k).fill(0));
	const Xty = new Array(k).fill(0);
	for (let i = 0; i < n; i++) {
		const xi = X[i]!;
		for (let a = 0; a < k; a++) {
			Xty[a] += xi[a]! * y[i]!;
			for (let b = 0; b < k; b++) {
				XtX[a]![b] += xi[a]! * xi[b]!;
			}
		}
	}
	// invert XtX (Gauss-Jordan)
	const M = XtX.map((row, i) => [
		...row,
		...range(k).map((j) => (i === j ? 1 : 0)),
	]);
	for (let c = 0; c < k; c++) {
		let piv = c;
		for (let r = c + 1; r < k; r++) {
			if (Math.abs(M[r]![c]!) > Math.abs(M[piv]![c]!)) piv = r;
		}
		[M[c], M[piv]] = [M[piv]!, M[c]!];
		const d = M[c]![c]!;
		for (let j = 0; j < 2 * k; j++) M[c]![j]! /= d;
		for (let r = 0; r < k; r++) {
			if (r !== c) {
				const f = M[r]![c]!;
				for (let j = 0; j < 2 * k; j++) M[r]![j]! -= f * M[c]![j]!;
			}
		}
	}
	const inv = M.map((row) => row.slice(k));
	const beta = inv.map((row) => row.reduce((s, v, j) => s + v * Xty[j]!, 0));
	let sse = 0;
	let sst = 0;
	const ybar = y.reduce((s, v) => s + v, 0) / n;
	for (let i = 0; i < n; i++) {
		const pred = X[i]!.reduce((s, v, j) => s + v * beta[j]!, 0);
		sse += (y[i]! - pred) ** 2;
		sst += (y[i]! - ybar) ** 2;
	}
	const s2 = sse / (n - k);
	const se = inv.map((row, i) => Math.sqrt(s2 * row[i]!));
	return { beta, se, r2: 1 - sse / sst };
};

test.skipIf(!env.RA_MODE)(
	"marginal rating values",
	async () => {
		const expanded = env.RA_MODE === "on";
		const traitStudy = Boolean(env.RA_TRAITS);
		// (RA_FULL: traits on and fixed in the ratings study; RA_FULL or RA_BADGES: 2K badges assigned. Ratings audit 2 P1: the whole game
		// is the standard study, RA_FULL=0 for the bare sim)
		const fullGame = (env.RA_FULL ?? "1") !== "0" && !traitStudy;
		const withBadges =
			((env.RA_FULL ?? "1") !== "0" && !traitStudy) || Boolean(env.RA_BADGES);
		const ratingKeys = expanded ? [...STOCK, ...EXP] : STOCK;
		// Ratings audit 2 P1: with expanded ratings, csh + dsh = fg + tp for every real player, so fg and tp are perturbed with csh and
		// dsh moving half as much each (the invariant), and the catch-and-shoot lean (csh up, dsh down) is its own perturbation "lean".
		// The fit's per-rating slopes are recovered from these three (below). RA_TIED=0: every rating on its own as before
		const tied = expanded && !traitStudy && (env.RA_TIED ?? "1") !== "0";
		const keys = traitStudy
			? [...TRAIT_KEYS]
			: tied
				? [...ratingKeys.filter((k) => k !== "csh" && k !== "dsh"), "lean"]
				: ratingKeys;
		const SUBS = subsOf(expanded);
		const GROUPS = env.RA_GROUPS ? ["G", "W", "B"] : [""];
		const grpOf = (h: number) =>
			!env.RA_GROUPS ? "" : h < 40 ? "G" : h < 55 ? "W" : "B";
		const feats = GROUPS.flatMap((gr) => keys.map((k) => [k, gr] as const));
		const numRosters = Number(env.RA_ROSTERS ?? 10);
		const gamesPerRoster = Number(env.RA_GAMES ?? 300);
		const AMP = 10;

		const rowsMargin: number[][] = [];
		const yMargin: number[] = [];
		const yWin: number[] = [];
		const rowsOff: number[][] = [];
		const yPtsPer100: number[] = [];
		// team-level predictors without perturbation info: diff of team ovr (loadTeams) and min-weighted player ovr
		const teamOvrRows: number[][] = [];
		const minOvrRows: number[][] = [];
		// player records: pid key -> ratings, ovr, sum pm, min
		const playerRec = new Map<
			string,
			{
				r: Record<string, number>;
				ovr: number;
				pos: string;
				min: number;
				pm: number;
				gp: number;
			}
		>();
		let possTotal = 0;
		let teamGames = 0;
		const t0 = Date.now();

		for (let ro = 0; ro < numRosters; ro++) {
			await withSeededRandom(
				9001 + ro * 7919 + (expanded ? 1 : 0),
				async () => {
					await genLeague(expanded);
					g.setWithoutSavingToDB("expandedRatings", expanded);
					g.setWithoutSavingToDB("playerTraits", traitStudy || fullGame);
					g.setWithoutSavingToDB("playerTraitsSeed", 12345);
					g.setWithoutSavingToDB("ovrV2", false);
					// Game sim settings: the new-league defaults (RA_SIM=defaults, the default) or the stock sim (RA_SIM=off)
					for (const key of SIM_SETTINGS) {
						g.setWithoutSavingToDB(
							key as any,
							simDefaultsOn
								? (nativeFeatureNewLeagueDefaults() as any)[key] === true
								: false,
						);
					}
					g.setWithoutSavingToDB("storePlayByPlay", false);
					const players = await idb.cache.players.getAll();
					// (ratings, for the player records and groups; trait seeds in the trait study)
					const base = new Map<number, Record<string, number>>();
					const baseSeeds = new Map<number, Record<string, number>>();
					for (const p of players) {
						const r = last(p.ratings) as any;
						base.set(
							p.pid,
							Object.fromEntries(ratingKeys.map((k) => [k, r[k]])),
						);
						if (traitStudy || fullGame) {
							p.traits = generateTraitSeeds(12345, p.pid);
							baseSeeds.set(p.pid, { ...p.traits });
						}
					}
					if (withBadges) {
						g.setWithoutSavingToDB("featureTwoKBadges" as any, true);
						await updateTieredBadges();
						if (ro === 0) {
							(globalThis as any).process.stdout.write(
								`2K badges: ${players.filter((p) => (p.badges2k ?? []).length > 0).length} of ${players.length} players have an entry\n`,
							);
						}
					}
					for (let i = 0; i < gamesPerRoster; i++) {
						const a = i % NUM_TEAMS;
						const b =
							(a + 1 + (Math.floor(i / NUM_TEAMS) % (NUM_TEAMS - 1))) %
							NUM_TEAMS;
						// perturb
						const deltas = new Map<number, Record<string, number>>();
						const subBase = new Map<number, number[]>();
						for (const p of players) {
							if (p.tid !== a && p.tid !== b) continue;
							const r = last(p.ratings) as any;
							const b0 = base.get(p.pid)!;
							const d: Record<string, number> = {};
							if (traitStudy) {
								// +-10 score points: +-10/SEED_SD on the seed (a new object, so the sim's trait effects are worked out again)
								const s0 = baseSeeds.get(p.pid)!;
								const next: Record<string, number> = { ...s0 };
								for (const k of keys) {
									const sign = Math.random() < 0.5 ? -1 : 1;
									next[seedKey(k as any)] =
										s0[seedKey(k as any)]! + (sign * AMP) / SEED_SD;
									d[k] = sign * AMP;
								}
								p.traits = next as any;
								deltas.set(p.pid, d);
								continue;
							}
							const sub0 = Array.isArray(r.sub) ? r.sub : undefined;
							const sub = sub0 ? [...sub0] : undefined;
							for (const k of keys) {
								if (k === "lean") {
									const s = Math.random() < 0.5 ? -AMP / 2 : AMP / 2;
									r.csh = helpers.bound(r.csh + s, 0, 100);
									r.dsh = helpers.bound(r.dsh - s, 0, 100);
									d[k] = 2 * s;
									continue;
								}
								const v = helpers.bound(
									b0[k]! + (Math.random() < 0.5 ? -AMP : AMP),
									0,
									100,
								);
								d[k] = v - b0[k]!;
								r[k] = v;
								if (tied && (k === "fg" || k === "tp")) {
									r.csh = helpers.bound(r.csh + d[k]! / 2, 0, 100);
									r.dsh = helpers.bound(r.dsh + d[k]! / 2, 0, 100);
								}
								if (sub) {
									for (const i of SUBS[k] ?? []) {
										sub[i] = helpers.bound(sub[i]! + d[k]!, 0, 100);
									}
								}
							}
							if (sub0) {
								r.sub = sub;
								subBase.set(p.pid, sub0);
							}
							deltas.set(p.pid, d);
						}
						const teams = await loadTeams([a, b], {});
						const pair: [any, any] =
							i % 2 === 0 ? [teams[a]!, teams[b]!] : [teams[b]!, teams[a]!];
						const ovrDiff = pair[0].ovr - pair[1].ovr;
						const sim = new GameSim({
							gid: ro * 100000 + i,
							teams: pair,
							baseInjuryRate: env.RA_INJURIES ? g.get("injuryRate") : 0,
							doPlayByPlay: false,
							homeCourtFactor: 1,
							allStarGame: false,
							neutralSite: false,
						});
						const res = sim.run();
						// restore
						for (const p of players) {
							if (!deltas.has(p.pid)) continue;
							if (traitStudy) {
								p.traits = { ...baseSeeds.get(p.pid)! } as any;
								continue;
							}
							const r = last(p.ratings) as any;
							const b0 = base.get(p.pid)!;
							for (const k of ratingKeys) r[k] = b0[k];
							if (subBase.has(p.pid)) r.sub = subBase.get(p.pid);
						}
						const X: number[][] = [[], []];
						const minOvr = [0, 0];
						for (const ti of [0, 1]) {
							const tm = res.team[ti];
							for (const [k, gr] of feats) {
								let s = 0;
								for (const pl of tm.player) {
									const d = deltas.get(pl.id);
									if (d && grpOf(base.get(pl.id)!.hgt!) === gr)
										s += (d[k]! / 10) * (pl.stat.min / 36);
								}
								X[ti]!.push(s);
							}
							let mw = 0;
							for (const pl of tm.player) {
								const p = players.find((pp) => pp.pid === pl.id)!;
								const ovr = (last(p.ratings) as any).ovr;
								mw += ovr * pl.stat.min;
								const key = `${ro}|${pl.id}`;
								let rec = playerRec.get(key);
								if (!rec) {
									rec = {
										r: { ...base.get(pl.id)! },
										ovr,
										pos: (last(p.ratings) as any).pos,
										min: 0,
										pm: 0,
										gp: 0,
									};
									playerRec.set(key, rec);
								}
								rec.min += pl.stat.min;
								rec.pm += pl.stat.pm;
								if (pl.stat.min > 0) rec.gp += 1;
							}
							minOvr[ti] = mw / 240;
						}
						const m = res.team[0].stat.pts - res.team[1].stat.pts;
						rowsMargin.push([1, ...X[0]!.map((v, j) => v - X[1]![j]!)]);
						yMargin.push(m);
						yWin.push(m > 0 ? 1 : 0);
						teamOvrRows.push([1, ovrDiff]);
						minOvrRows.push([1, minOvr[0]! - minOvr[1]!]);
						const poss =
							(res.team[0].stat.fga +
								0.44 * res.team[0].stat.fta -
								res.team[0].stat.orb +
								res.team[0].stat.tov +
								res.team[1].stat.fga +
								0.44 * res.team[1].stat.fta -
								res.team[1].stat.orb +
								res.team[1].stat.tov) /
							2;
						possTotal += poss;
						teamGames += 1;
						for (const ti of [0, 1]) {
							rowsOff.push([1, ti === 0 ? 1 : 0, ...X[ti]!, ...X[1 - ti]!]);
							yPtsPer100.push((100 * res.team[ti].stat.pts) / poss);
						}
					}
				},
			);
			(globalThis as any).process.stdout.write(
				`roster ${ro} done, ${((Date.now() - t0) / 1000).toFixed(0)}s\n`,
			);
		}
		const fit = ols(rowsMargin, yMargin);
		const fitW = ols(rowsMargin, yWin);
		const fitO = ols(rowsOff, yPtsPer100);
		const k = feats.length;
		const out: any = {
			mode: env.RA_MODE,
			games: yMargin.length,
			possPerGame: possTotal / teamGames,
			r2: fit.r2,
			home: fit.beta[0],
			ratings: feats.map(([key0, gr], j) => ({
				key: key0 + (gr ? "_" + gr : ""),
				margin: fit.beta[j + 1],
				marginSE: fit.se[j + 1],
				winp: fitW.beta[j + 1],
				winpSE: fitW.se[j + 1],
				off100: fitO.beta[j + 2],
				off100SE: fitO.se[j + 2],
				def100: -fitO.beta[j + 2 + k]!,
				def100SE: fitO.se[j + 2 + k],
			})),
			teamOvrFit: ols(teamOvrRows, yMargin),
			minOvrFit: ols(minOvrRows, yMargin),
			players: [...playerRec.values()].filter((r) => r.min >= 500),
		};
		// Ovr vs on-court +/- per 48 (player records with 500+ minutes): the stored ovr, and the current ovr v2 formula on his ratings
		const recs = out.players;
		const corr = (xs: number[], ys: number[]) => {
			const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
			const my = ys.reduce((a, b) => a + b, 0) / ys.length;
			let sxy = 0;
			let sxx = 0;
			let syy = 0;
			for (let i = 0; i < xs.length; i++) {
				sxy += (xs[i]! - mx) * (ys[i]! - my);
				sxx += (xs[i]! - mx) ** 2;
				syy += (ys[i]! - my) ** 2;
			}
			return sxy / Math.sqrt(sxx * syy);
		};
		const v2 = expanded ? OVR_V2_WEIGHTS.expanded : OVR_V2_WEIGHTS.stock;
		const pm48 = recs.map((rec: any) => (48 * rec.pm) / rec.min);
		const ovrV2Now = recs.map((rec: any) =>
			Object.entries(v2.weights).reduce(
				(acc, [k, w]) => acc + (w as number) * (rec.r[k] ?? 0),
				v2.intercept,
			),
		);
		out.ovrCorr = {
			n: recs.length,
			stored: corr(
				recs.map((rec: any) => rec.ovr),
				pm48,
			),
			v2: corr(ovrV2Now, pm48),
		};
		(globalThis as any).process.stdout.write(
			`corr(ovr, +/- per 48), ${out.ovrCorr.n} player records: stored ovr ${out.ovrCorr.stored.toFixed(3)}, current ovr v2 formula ${out.ovrCorr.v2.toFixed(3)}\n`,
		);
		if (env.RA_OUT) {
			writeFileSync(env.RA_OUT, JSON.stringify(out));
		}
		// (RA_TIED: the measured values are fg and tp with csh/dsh moving with them, and the lean. The fit reads one slope per rating, so
		// they are written as per-rating slopes that give the same values for every move a real player can make: with the lean L >= 0,
		// csh 2L, dsh 0, fg = fg_tied - L, tp = tp_tied - L (L < 0: dsh -2L, csh 0, fg/tp + L). The tied values are kept as fgTied,
		// tpTied, lean)
		let fitRatings = out.ratings.map((r: any) => ({
			key: r.key,
			margin: r.margin,
			marginSE: r.marginSE,
		}));
		if (tied && !env.RA_GROUPS) {
			const at = (k: string) => fitRatings.find((x: any) => x.key === k)!;
			const L = at("lean");
			const fgT = at("fg");
			const tpT = at("tp");
			const se2 = (a: number, b: number) => Math.sqrt(a * a + b * b);
			const pos = L.margin >= 0;
			fitRatings = [
				...fitRatings
					.filter((x: any) => x.key !== "lean")
					.map((x: any) =>
						x.key === "fg" || x.key === "tp"
							? {
									key: x.key,
									margin: x.margin + (pos ? -L.margin : L.margin),
									marginSE: se2(x.marginSE, L.marginSE),
								}
							: x,
					),
				{
					key: "csh",
					margin: pos ? 2 * L.margin : 0,
					marginSE: 2 * L.marginSE,
				},
				{
					key: "dsh",
					margin: pos ? 0 : -2 * L.margin,
					marginSE: 2 * L.marginSE,
				},
				{ key: "fgTied", margin: fgT.margin, marginSE: fgT.marginSE },
				{ key: "tpTied", margin: tpT.margin, marginSE: tpT.marginSE },
				{ key: "lean", margin: L.margin, marginSE: L.marginSE },
			];
		}
		const trimmed = {
			mode: out.mode,
			sim: simDefaultsOn ? "new-league defaults" : "stock",
			...(fullGame ? { full: true } : {}),
			...(tied ? { tied: true } : {}),
			games: out.games,
			ratings: fitRatings.map((r: any) => ({
				key: r.key,
				margin: Number(r.margin.toFixed(4)),
				marginSE: Number(r.marginSE.toFixed(4)),
			})),
		};
		writeFileSync(
			env.RA_FIT_OUT ??
				(traitStudy
					? "src/test/ovrFit/marginal-traits.json"
					: `src/test/ovrFit/marginal-${env.RA_MODE}.json`),
			JSON.stringify(trimmed, null, "\t") + "\n",
		);
		(globalThis as any).process.stdout.write(
			out.ratings
				.map(
					(r: any) =>
						`${r.key}\t${r.margin.toFixed(3)}±${r.marginSE.toFixed(3)}\tO ${r.off100.toFixed(3)}\tD ${r.def100.toFixed(3)}\tW ${(100 * r.winp).toFixed(2)}%`,
				)
				.join("\n") +
				`\nR2 ${fit.r2.toFixed(3)} teamOvr r2 ${out.teamOvrFit.r2.toFixed(3)} slope ${out.teamOvrFit.beta[1].toFixed(3)}\n`,
		);
	},
	24 * 3600 * 1000,
);
