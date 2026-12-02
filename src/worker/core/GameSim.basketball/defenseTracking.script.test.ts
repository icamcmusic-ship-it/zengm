// @ts-nocheck (diagnostic script)
// Defense and stat-tracking audit (docs/audit-defense-tracking.md): plays DT_SEASONS seasons of a new random league (new-league
// defaults) and writes one JSON line per season with stat invariants (box scores vs season rows vs team rows, tracking sums), whether
// defensive ratings move the defended FG% / rim FG% / on-off DRtg, DPOY vs tracking, and NaN / zero-minute rows. Only observes. Run with
//   DT=1 DT_SEED=1 DT_SEASONS=2 DT_OUT=/tmp/dt.jsonl npx vitest run --project basketball --maxWorkers=1 <this file>
import "fake-indexeddb/auto";
// @ts-expect-error node types
import { appendFileSync } from "node:fs";
import { test } from "vitest";
import {
	LEAGUE_DATABASE_VERSION,
	PHASE,
	PLAYER,
} from "../../../common/constants.ts";
import {
	ADV,
	ADV_LEN,
	PLAY_TYPES,
	PT_FGA,
	PT_FIELDS,
} from "../../../common/advStats.ts";
import { defaultGameAttributes } from "../../../common/defaultGameAttributes.ts";
import { makeSeededRandom } from "../../../common/random.ts";
import { last } from "../../../common/utils.ts";
import { draft, freeAgents, game, league, phase, season } from "../index.ts";
import { idb } from "../../db/index.ts";
import { getDefaultSettings } from "../../views/newLeague.ts";
import { g, helpers, lock } from "../../util/index.ts";
import { setNewLeagueSaltOverride } from "../../../common/leagueSalt.ts";

const env = (globalThis as any).process.env;
const BOX = [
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
	"pm",
	"gs",
];
const r = (x, d = 3) => Math.round(x * 10 ** d) / 10 ** d;
const corr = (xs, ys) => {
	const n = xs.length;
	if (n < 3) return null;
	const mx = xs.reduce((a, b) => a + b, 0) / n;
	const my = ys.reduce((a, b) => a + b, 0) / n;
	let sxy = 0;
	let sxx = 0;
	let syy = 0;
	for (let i = 0; i < n; i++) {
		sxy += (xs[i] - mx) * (ys[i] - my);
		sxx += (xs[i] - mx) ** 2;
		syy += (ys[i] - my) ** 2;
	}
	return { r: r(sxy / Math.sqrt(sxx * syy)), slope: r(sxy / sxx, 5), n };
};

test.skipIf(!env.DT)(
	"defense/tracking audit",
	{ timeout: 6 * 3600 * 1000 },
	async () => {
		const seed = Number(env.DT_SEED ?? 1);
		const numSeasons = Number(env.DT_SEASONS ?? 2);
		const out = (obj) => {
			const line = JSON.stringify(obj);
			console.log(line);
			if (env.DT_OUT) appendFileSync(env.DT_OUT, `${line}\n`);
		};
		Math.random = makeSeededRandom(seed);
		setNewLeagueSaltOverride(() => 1000 + seed);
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
				lid: 0,
				name: `dt${seed}`,
				setLeagueCreationStatus: () => {},
				settings: { ...getDefaultSettings(), spectator: true },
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
			let guard = 0;
			while (
				g.get("phase") === PHASE.REGULAR_SEASON ||
				g.get("phase") === PHASE.AFTER_TRADE_DEADLINE
			) {
				await game.play(await season.getDaysLeftSchedule(), {});
				if (++guard > 50) throw new Error("stuck");
			}
			guard = 0;
			while (g.get("phase") === PHASE.PLAYOFFS) {
				await game.play(100, {});
				if (++guard > 50) throw new Error("stuck");
			}
			const res: any = { seed, season: s, issues: [] };
			const issue = (x) => {
				if (res.issues.length < 60) res.issues.push(x);
			};

			// ---- box scores vs season rows ----
			const gamesMap = new Map();
			const dbGames = await idb.league
				.transaction("games")
				.store.index("season")
				.getAll(s);
			for (const gm of dbGames) gamesMap.set(gm.gid, gm);
			for (const gm of await idb.cache.games.getAll()) {
				if (gm.season === s) gamesMap.set(gm.gid, gm);
			}
			const games = [...gamesMap.values()];
			res.games = games.length;
			const boxSum = new Map(); // `${pid}|${tid}|${po}` -> sums
			let allStarGames = 0;
			for (const gm of games) {
				if (gm.teams[0].tid < 0) {
					allStarGames++;
					continue;
				}
				const po = gm.playoffs ? 1 : 0;
				for (const t of gm.teams) {
					for (const p of t.players) {
						const key = `${p.pid}|${t.tid}|${po}`;
						let a = boxSum.get(key);
						if (!a) {
							a = { gp: 0 };
							for (const k of BOX) a[k] = 0;
							boxSum.set(key, a);
						}
						if (p.min > 0) a.gp += 1;
						for (const k of BOX) a[k] += p[k] ?? 0;
					}
				}
			}
			res.allStarGames = allStarGames;

			const players = await idb.cache.players.getAll();
			const retired = await idb.league
				.transaction("players")
				.store.index("tid")
				.getAll(-3);
			const seenPid = new Set(players.map((x) => x.pid));
			const allP = [...players, ...retired.filter((x) => !seenPid.has(x.pid))];
			res.dupRetired = retired.length - (allP.length - players.length);
			let rows = 0;
			let mismatch = {};
			let zeroMinRows = 0;
			let zeroGpRows = 0;
			let nanFields = {};
			let tradedPlayers = 0;
			const playerRows = [];
			for (const p of allP) {
				const seasonRows = p.stats.filter((ps) => ps.season === s);
				if (
					new Set(seasonRows.filter((x) => !x.playoffs).map((x) => x.tid))
						.size > 1
				)
					tradedPlayers++;
				for (const ps of seasonRows) {
					rows++;
					if (ps.min === 0) zeroMinRows++;
					if (ps.gp === 0) zeroGpRows++;
					for (const [k, v] of Object.entries(ps)) {
						if (typeof v === "number" && !Number.isFinite(v)) {
							nanFields[k] = (nanFields[k] ?? 0) + 1;
						}
					}
					const b = boxSum.get(`${p.pid}|${ps.tid}|${ps.playoffs ? 1 : 0}`);
					if (b) {
						for (const k of [...BOX, "gp"]) {
							const diff = Math.abs((ps[k] ?? 0) - b[k]);
							if (diff > (k === "min" ? 0.01 : 0)) {
								mismatch[k] = (mismatch[k] ?? 0) + 1;
								if ((mismatch[k] ?? 0) <= 2)
									issue(
										`box!=row ${k} pid ${p.pid} tid ${ps.tid} po ${ps.playoffs} row ${ps[k]} box ${b[k]}`,
									);
							}
						}
					} else if (ps.gp > 0 && ps.tid !== PLAYER.DOES_NOT_EXIST) {
						// (pre-draft college rows, tid PLAYER.DOES_NOT_EXIST (-7), have no box scores: not missing ones)
						mismatch.noBox = (mismatch.noBox ?? 0) + 1;
						if (mismatch.noBox <= 3)
							issue(
								`noBox pid ${p.pid} tid ${ps.tid} po ${ps.playoffs} gp ${ps.gp} min ${ps.min} ptid ${p.tid}`,
							);
					}
					if (ps.adv && ps.adv.length !== ADV_LEN) {
						issue(`adv length ${ps.adv.length} != ${ADV_LEN}`);
					}
					// adv internal sums
					if (ps.adv && !ps.playoffs && ps.min > 0) {
						const a = ps.adv;
						let ptFga = 0;
						for (let k = 0; k < PLAY_TYPES.length; k++)
							ptFga += a[k * PT_FIELDS + PT_FGA] ?? 0;
						let szFga = 0;
						for (let k = 0; k < 9; k++) szFga += a[ADV.szFga + k] ?? 0;
						let ctFga = 0;
						for (let k = 0; k < 9; k++) ctFga += a[ADV.ctFga + k] ?? 0;
						playerRows.push({ p, ps, ptFga, szFga, ctFga });
					}
				}
			}
			res.rows = rows;
			res.zeroMinRows = zeroMinRows;
			res.zeroGpRows = zeroGpRows;
			res.nanFields = nanFields;
			res.boxMismatch = mismatch;
			res.tradedPlayers = tradedPlayers;

			// tracking sums vs fga (fga includes blocked)
			let ptDiff = 0;
			let szDiff = 0;
			let ctDiff = 0;
			let sumFga = 0;
			let sumPt = 0;
			let sumSz = 0;
			let sumCt = 0;
			for (const x of playerRows) {
				sumFga += x.ps.fga;
				sumPt += x.ptFga;
				sumSz += x.szFga;
				sumCt += x.ctFga;
				if (x.ptFga !== x.ps.fga) ptDiff++;
				if (x.szFga !== x.ps.fga) szDiff++;
				if (x.ctFga !== x.ps.fga) ctDiff++;
			}
			res.trackSums = { sumFga, sumPt, sumSz, sumCt, ptDiff, szDiff, ctDiff };

			// ---- team rows vs player sums ----
			const tstats = (await idb.cache.teamStats.getAll()).filter(
				(ts) => ts.season === s,
			);
			const teamMis = {};
			for (const ts of tstats) {
				const sums = {};
				for (const p of allP)
					for (const ps of p.stats)
						if (
							ps.season === s &&
							ps.tid === ts.tid &&
							!!ps.playoffs === !!ts.playoffs
						)
							for (const k of BOX) sums[k] = (sums[k] ?? 0) + (ps[k] ?? 0);
				for (const k of BOX) {
					if (k === "pm" || k === "gs" || k === "ba") continue;
					if (Math.abs((ts[k] ?? 0) - sums[k]) > (k === "min" ? 0.5 : 0)) {
						teamMis[k] = (teamMis[k] ?? 0) + 1;
						if (teamMis[k] <= 2)
							issue(
								`team!=sum ${k} tid ${ts.tid} po ${ts.playoffs} team ${ts[k]} sum ${sums[k]}`,
							);
					}
				}
			}
			res.teamMismatch = teamMis;
			const regT = tstats.filter((ts) => !ts.playoffs);
			const tp = regT.reduce((a, ts) => a + ts.pts, 0);
			const tposs = regT.reduce((a, ts) => a + (ts.poss ?? 0), 0);
			const tgp = regT.reduce((a, ts) => a + ts.gp, 0);
			res.teamRatings = {
				ptsPerG: r(tp / tgp, 1),
				possPerG: r(tposs / tgp, 1),
				ortg: r((100 * tp) / tposs, 1),
				pfPerG: r(regT.reduce((a, ts) => a + ts.pf, 0) / tgp, 2),
				blkPerG: r(regT.reduce((a, ts) => a + ts.blk, 0) / tgp, 2),
				stlPerG: r(regT.reduce((a, ts) => a + ts.stl, 0) / tgp, 2),
			};
			// (defense audit #6: league points per 100 real possessions (tracking) and per 100 by the box-score estimate, and the
			// minutes-weighted player DRtg)
			{
				let real = 0;
				let est = 0;
				for (const ts of regT) {
					real += ts.adv?.t?.[0] ?? 0;
					est +=
						0.5 *
						(ts.fga +
							0.4 * ts.fta -
							1.07 * (ts.orb / (ts.orb + ts.oppDrb)) * (ts.fga - ts.fg) +
							ts.tov +
							(ts.oppFga +
								0.4 * ts.oppFta -
								1.07 *
									(ts.oppOrb / (ts.oppOrb + ts.drb)) *
									(ts.oppFga - ts.oppFg) +
								ts.oppTov));
				}
				let wsum = 0;
				let w = 0;
				for (const p of allP)
					for (const ps of p.stats)
						if (ps.season === s && !ps.playoffs && ps.min > 0 && ps.drtg > 0) {
							wsum += ps.min * ps.drtg;
							w += ps.min;
						}
				res.drtgCheck = {
					ptsPer100Real: real > 0 ? r((100 * tp) / real, 1) : null,
					ptsPer100Est: r((100 * tp) / est, 1),
					playerDrtgWeighted: r(wsum / w, 1),
				};
			}
			// defended attempts vs opponent fga
			let dfga = 0;
			let dfgm = 0;
			let rimDfga = 0;
			let con = 0;
			for (const x of playerRows) {
				const a = x.ps.adv;
				dfga += a[ADV.dfga2] + a[ADV.dfga3];
				dfgm += a[ADV.dfgm2] + a[ADV.dfgm3];
				rimDfga += a[ADV.rimDfga];
				con += a[ADV.con2] + a[ADV.con3];
			}
			res.defSums = { dfga, dfgm, rimDfga, con, fga: sumFga };

			// ---- defense: ratings vs measured effects (regular season, 1000+ min) ----
			let L2a = 0,
				L2m = 0,
				L3a = 0,
				L3m = 0,
				LRa = 0,
				LRm = 0;
			for (const x of playerRows) {
				const a = x.ps.adv;
				L2a += a[ADV.dfga2];
				L2m += a[ADV.dfgm2];
				L3a += a[ADV.dfga3];
				L3m += a[ADV.dfgm3];
				LRa += a[ADV.rimDfga];
				LRm += a[ADV.rimDfgm];
			}
			const l2 = L2m / L2a;
			const l3 = L3m / L3a;
			const lr = LRm / LRa;
			res.league = { dfg2: r(l2), dfg3: r(l3), rimDfg: r(lr) };
			const D = [];
			for (const x of playerRows) {
				const { p, ps } = x;
				if (ps.min < 1000) continue;
				const a = ps.adv;
				const ra = p.ratings.find((rr) => rr.season === s) ?? p.ratings.at(-1);
				const d2 = a[ADV.dfga2];
				const d3 = a[ADV.dfga3];
				const exp = (d2 * l2 + d3 * l3) / (d2 + d3);
				const act = (a[ADV.dfgm2] + a[ADV.dfgm3]) / (d2 + d3);
				const onPoss = a[ADV.possAgainst];
				const offPoss = a[ADV.tmPossAgainst] - onPoss;
				const onD = (100 * a[ADV.ptsAgainst]) / onPoss;
				const offD =
					offPoss > 0
						? (100 * (a[ADV.tmPtsAgainst] - a[ADV.ptsAgainst])) / offPoss
						: NaN;
				D.push({
					pid: p.pid,
					pos: ra.pos,
					hgt: ra.hgt,
					pdef: ra.pdef ?? ra.diq,
					idef: ra.idef ?? ra.diq,
					diq: ra.diq,
					ovr: ra.ovr,
					min: ps.min,
					dfga: d2 + d3,
					dfgVsExp: 100 * (exp - act),
					rimDfga: a[ADV.rimDfga],
					rimVs:
						a[ADV.rimDfga] > 0
							? 100 * (lr - a[ADV.rimDfgm] / a[ADV.rimDfga])
							: NaN,
					onOffDrtg: Number.isFinite(offD) ? onD - offD : NaN,
					stl36: (36 * ps.stl) / ps.min,
					blk36: (36 * ps.blk) / ps.min,
					pf36: (36 * ps.pf) / ps.min,
					dfga36: (36 * (d2 + d3)) / ps.min,
					drtg: ps.drtg,
					dws: ps.dws,
					dbpm: ps.dbpm,
					// (defense audit "Applied": the new fields)
					dfgVsX:
						a[ADV.dXfgN] > 0
							? (100 * (a[ADV.dXfg] / 1000 - a[ADV.dXfgM])) / a[ADV.dXfgN]
							: NaN,
					rimHelpA: a[ADV.rimHelpFga],
					rimVsX:
						a[ADV.rimXfgN] >= 100
							? (100 * (a[ADV.rimXfg] / 1000 - a[ADV.rimXfgM])) / a[ADV.rimXfgN]
							: NaN,
					rimHelpVs:
						a[ADV.rimHelpFga] >= 50
							? 100 * (lr - a[ADV.rimHelpFgm] / a[ADV.rimHelpFga])
							: NaN,
					dPpp: a[ADV.dPoss] > 0 ? a[ADV.dPts] / a[ADV.dPoss] : NaN,
					dDiff: a[ADV.dPoss] > 0 ? a[ADV.dDiff] / (10 * a[ADV.dPoss]) : NaN,
					chgG: a[ADV.chg] / ps.gp,
					deflG: a[ADV.defl] / ps.gp,
					looseG: a[ADV.loose] / ps.gp,
					blkOn: a[ADV.blkOn],
					blkHelp: a[ADV.blkHelp],
				});
			}
			const pick = (f, k, filt = (d) => Number.isFinite(d[k])) => {
				const dd = D.filter(filt);
				return corr(
					dd.map((d) => d[f]),
					dd.map((d) => d[k]),
				);
			};
			res.defN = D.length;
			res.defCorr = {};
			for (const f of ["pdef", "idef", "diq", "hgt"])
				for (const k of [
					"dfgVsExp",
					"rimVs",
					"onOffDrtg",
					"stl36",
					"blk36",
					"pf36",
					"dfga36",
					"drtg",
					"dws",
					"dbpm",
				])
					res.defCorr[`${f}~${k}`] = pick(f, k);
			// SD of dfgVsExp vs binomial noise
			const sd = (xs) => {
				const m = xs.reduce((a, b) => a + b, 0) / xs.length;
				return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length);
			};
			const dv = D.map((d) => d.dfgVsExp);
			const noise = D.map((d) => 100 * Math.sqrt((0.46 * 0.54) / d.dfga));
			res.dfgSpread = {
				sd: r(sd(dv), 2),
				noiseRms: r(
					Math.sqrt(noise.reduce((a, b) => a + b * b, 0) / noise.length),
					2,
				),
			};
			// top/bottom pdef quintile
			const byP = [...D].sort((a, b) => b.pdef - a.pdef);
			const q = Math.floor(byP.length / 5);
			const avg = (xs, k) => r(xs.reduce((a, b) => a + b[k], 0) / xs.length, 2);
			res.pdefQuint = {
				top: {
					pdef: avg(byP.slice(0, q), "pdef"),
					dfgVsExp: avg(byP.slice(0, q), "dfgVsExp"),
					stl36: avg(byP.slice(0, q), "stl36"),
				},
				bot: {
					pdef: avg(byP.slice(-q), "pdef"),
					dfgVsExp: avg(byP.slice(-q), "dfgVsExp"),
					stl36: avg(byP.slice(-q), "stl36"),
				},
			};
			const byI = [...D].sort((a, b) => b.idef - a.idef);
			const rimFilt = byI.filter((d) => d.rimDfga >= 100);
			const qi = Math.floor(rimFilt.length / 5);
			res.idefQuint =
				qi > 0
					? {
							top: {
								idef: avg(rimFilt.slice(0, qi), "idef"),
								rimVs: avg(rimFilt.slice(0, qi), "rimVs"),
								// (sim audit 3, second pass: vs the shot's expected FG% without him, + = better)
								rimVsX: avg(
									rimFilt.slice(0, qi).filter((d) => Number.isFinite(d.rimVsX)),
									"rimVsX",
								),
								blk36: avg(rimFilt.slice(0, qi), "blk36"),
							},
							bot: {
								idef: avg(rimFilt.slice(-qi), "idef"),
								rimVs: avg(rimFilt.slice(-qi), "rimVs"),
								// (sim audit 3, second pass: vs the shot's expected FG% without him, + = better)
								rimVsX: avg(
									rimFilt.slice(-qi).filter((d) => Number.isFinite(d.rimVsX)),
									"rimVsX",
								),
								blk36: avg(rimFilt.slice(-qi), "blk36"),
							},
							n: rimFilt.length,
						}
					: null;
			// position buckets
			const posB = {};
			for (const d of D) {
				const b = ["PG", "SG", "G"].includes(d.pos)
					? "G"
					: ["PF", "FC", "C"].includes(d.pos)
						? "B"
						: "W";
				posB[b] ??= {
					n: 0,
					stl36: 0,
					blk36: 0,
					pf36: 0,
					dfga36: 0,
					rimDfga: 0,
					dfgVsExp: 0,
				};
				const o = posB[b];
				o.n++;
				o.stl36 += d.stl36;
				o.blk36 += d.blk36;
				o.pf36 += d.pf36;
				o.dfga36 += d.dfga36;
				o.dfgVsExp += d.dfgVsExp;
			}
			for (const o of Object.values(posB))
				for (const k of Object.keys(o)) if (k !== "n") o[k] = r(o[k] / o.n, 2);
			res.posBuckets = posB;
			// (defense audit "Applied": shot-quality-adjusted DFG%, help rim protection, hustle, play types guarded, matchup difficulty)
			{
				const fin = (k) => D.filter((d) => Number.isFinite(d[k]));
				const topBot = (k, by, filt = fin(k)) => {
					const sorted = [...filt].sort((a, b) => b[by] - a[by]);
					const n = Math.floor(sorted.length / 5);
					return n > 0
						? [
								avg(sorted.slice(0, n), k),
								avg(sorted.slice(-n), k),
								sorted.length,
							]
						: null;
				};
				const lg = (k) => {
					const v = D.map((d) => d[k]).sort((a, b) => b - a);
					return [r(v[0], 2), r(v[4], 2)];
				};
				let blkOn = 0;
				let blkHelp = 0;
				for (const d of D) {
					blkOn += d.blkOn;
					blkHelp += d.blkHelp;
				}
				res.newDef = {
					pdefDfgVsX: topBot("dfgVsX", "pdef"),
					idefDfgVsX: topBot("dfgVsX", "idef"),
					hgtDfgVsX: topBot("dfgVsX", "hgt"),
					corr: {
						"pdef~dfgVsX": pick("pdef", "dfgVsX"),
						"hgt~dfgVsX": pick("hgt", "dfgVsX"),
						"idef~rimVs": pick("idef", "rimVs"),
						"idef~rimHelpVs": pick("idef", "rimHelpVs"),
						"idef~rimVsX": pick("idef", "rimVsX"),
						"pdef~dPpp": pick("pdef", "dPpp"),
						"ovr~dDiff": pick("ovr", "dDiff"),
					},
					idefRimVs: topBot(
						"rimVs",
						"idef",
						fin("rimVs").filter((d) => d.rimDfga >= 100),
					),
					idefRimHelpVs: topBot("rimHelpVs", "idef"),
					idefRimVsX: topBot("rimVsX", "idef"),
					hgtRimVsX: topBot("rimVsX", "hgt"),
					pdefDDiff: topBot("dDiff", "pdef"),
					dPppSpread: topBot("dPpp", "pdef"),
					blkHelpShare: r(blkHelp / Math.max(1, blkOn + blkHelp), 3),
				};
				res.hustle = {
					chgLeaders: lg("chgG"),
					deflLeaders: lg("deflG"),
					looseLeaders: lg("looseG"),
					deflMean: avg(D, "deflG"),
					chgMean: avg(D, "chgG"),
				};
			}

			// ---- leaders, extremes, PER etc ----
			const reg = playerRows.map((x) => x.ps).filter((ps) => ps.min >= 500);
			const ext = (k) => {
				const v = reg.map((ps) => ps[k]).filter((x) => typeof x === "number");
				v.sort((a, b) => a - b);
				return v.length
					? [r(v[0], 1), r(v[Math.floor(v.length / 2)], 1), r(v.at(-1), 1)]
					: null;
			};
			res.advRanges = {};
			for (const k of [
				"per",
				"ewa",
				"ws",
				"dws",
				"ows",
				"ws48",
				"bpm",
				"dbpm",
				"obpm",
				"vorp",
				"ortg",
				"drtg",
				"usgp",
				"tsp",
				"pm100",
				"onOff100",
				"stlp",
				"blkp",
				"drbp",
			])
				res.advRanges[k] = ext(k);
			const all = playerRows.map((x) => x.ps);
			const lead = (k) => {
				const v = all
					.filter((ps) => ps.gp >= 58)
					.map((ps) => ps[k] / ps.gp)
					.sort((a, b) => b - a);
				return [
					r(v[0], 2),
					r(v[4], 2),
					v.filter((x) => x >= (k === "stl" ? 2 : 2.5)).length,
				];
			};
			res.leaders = { stl: lead("stl"), blk: lead("blk") };

			// ---- DPOY ---- (awards are decided at the end of the playoffs; read through the cache, else the database)
			const awards =
				(await idb.cache.awards.get(s)) ??
				(await idb.league.transaction("awards").store.get(s));
			if (awards?.dpoy) {
				const dp = awards.dpoy;
				const d = D.find((x) => x.pid === dp.pid);
				const rankBy = (k, asc = false) => {
					const sorted = [...D]
						.filter((x) => Number.isFinite(x[k]))
						.sort((a, b) => (asc ? a[k] - b[k] : b[k] - a[k]));
					return sorted.findIndex((x) => x.pid === dp.pid) + 1;
				};
				res.dpoy = d
					? {
							pos: d.pos,
							pdef: d.pdef,
							idef: d.idef,
							blk36: r(d.blk36, 2),
							stl36: r(d.stl36, 2),
							dfgVsExp: r(d.dfgVsExp, 2),
							rankDfgVsExp: rankBy("dfgVsExp"),
							rankOnOffDrtg: rankBy("onOffDrtg", true),
							rankDiq: rankBy("diq"),
							rankIdef: rankBy("idef"),
							rankPdef: rankBy("pdef"),
							n: D.length,
						}
					: { pid: dp.pid, missing: true };
				const defTeams = awards.allDefensive ?? [];
				res.allDefPos = defTeams.flatMap((t) => t.players.map((x) => x.pos));
			}

			// storage: size of player stats
			const totalStatsBytes = allP.reduce(
				(a, p) => a + JSON.stringify(p.stats).length,
				0,
			);
			res.storage = {
				players: allP.length,
				statsKB: r(totalStatsBytes / 1024, 0),
				perRowB: r(
					totalStatsBytes /
						Math.max(
							1,
							allP.reduce((a, p) => a + p.stats.length, 0),
						),
					0,
				),
			};
			out(res);
			if (i === numSeasons - 1) break;
			await phase.newPhase(PHASE.DRAFT, {});
			await draft.runPicks({ type: "untilEnd" }, {});
			await phase.newPhase(PHASE.RESIGN_PLAYERS, {});
			await phase.newPhase(PHASE.FREE_AGENCY, {});
			guard = 0;
			while (g.get("phase") === PHASE.FREE_AGENCY) {
				await freeAgents.play(30, {});
				if (++guard > 10) throw new Error("stuck");
			}
		}
		// careers: sum of season rows vs format's career (only invariants we can check cheaply): retired players keep adv?
		const retired = await idb.league
			.transaction("players")
			.store.index("tid")
			.getAll(-3);
		let withAdv = 0;
		let lostAdv = 0;
		for (const p of retired) {
			const has = p.stats.some((ps) => ps.adv) || !!p.advCareer;
			if (has) withAdv++;
			else if (p.stats.some((ps) => ps.min > 0 && ps.season >= 2025)) lostAdv++;
		}
		out({ seed, retiredCheck: { n: retired.length, withAdv, lostAdv } });
	},
);
