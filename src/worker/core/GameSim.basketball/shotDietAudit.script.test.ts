// @ts-nocheck (diagnostic script)
// Offense / shot diet audit (docs/audit-sim-offense.md): plays SDA_SEASONS seasons of a new random league with the new-league defaults
// and writes, per regular season, (1) box score invariants over every stored game, (2) per-player shot diets (zone shares, assisted rate,
// self-created share, catch-and-shoot vs pull-up) grouped by archetype, the extremes and the data-source consistency (zones, diet and
// C&S/pull-up counts vs FGA), and (3) the spread of the learned zone tendencies (zt). Only reads stored games and players. Run with
//   SDA=1 SDA_SEED=2 SDA_SEASONS=2 SDA_OUT=/tmp/sda.jsonl npx vitest run --project basketball --maxWorkers=1 <this file>
// SDA_SETTINGS='{"...":...}' adds settings on top of the new-league defaults.
import "fake-indexeddb/auto";
// @ts-expect-error node types are not in the web tsconfig
import { appendFileSync } from "node:fs";
import { test } from "vitest";
import { LEAGUE_DATABASE_VERSION, PHASE } from "../../../common/constants.ts";
import { ADV, SHOT_ZONES, shotDiet } from "../../../common/advStats.ts";
import { defaultGameAttributes } from "../../../common/defaultGameAttributes.ts";
import { makeSeededRandom } from "../../../common/random.ts";
import { last } from "../../../common/utils.ts";
import { draft, freeAgents, game, league, phase, season } from "../index.ts";
import { idb } from "../../db/index.ts";
import { getDefaultSettings } from "../../views/newLeague.ts";
import { g, helpers, lock } from "../../util/index.ts";
import { setNewLeagueSaltOverride } from "../../../common/leagueSalt.ts";

const env = (globalThis as any).process.env;
const r = (x, d = 3) => Math.round(x * 10 ** d) / 10 ** d;
const share = (a, b) => (b > 0 ? a / b : 0);

const KEYS = [
	"pts",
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
	"pf",
];

const checkGames = async (s) => {
	const games = await idb.cache.games.getAll(); // (the cache has every game of the current season)
	const bad = {};
	const flag = (k, ex) => {
		bad[k] ??= { n: 0, ex: [] };
		bad[k].n++;
		if (bad[k].ex.length < 3) bad[k].ex.push(ex);
	};
	let n = 0;
	let ot = 0;
	let otChains = 0;
	const ql = g.get("quarterLength");
	const np = g.get("numPeriods");
	const foulOut = g.get("foulsNeededToFoulOut");
	for (const gm of games) {
		if (gm.season !== s) continue;
		n++;
		if (gm.overtimes > 0) ot++;
		if (gm.overtimes > 1) otChains++;
		if (gm.teams[0].pts === gm.teams[1].pts) flag("tie", gm.gid);
		for (const t of gm.teams) {
			for (const k of KEYS) {
				let sum = 0;
				for (const p of t.players) {
					sum += p[k] ?? 0;
					if ((p[k] ?? 0) < 0) flag(`neg_${k}`, gm.gid);
				}
				if (Math.abs(sum - (t[k] ?? 0)) > 1e-6)
					flag(`sum_${k}`, { gid: gm.gid, sum, team: t[k] });
			}
			if (2 * t.fg + t.tp + t.ft !== t.pts) flag("pts_formula", gm.gid);
			const q = t.ptsQtrs.reduce((a, b) => a + b, 0);
			if (q !== t.pts) flag("ptsQtrs", { gid: gm.gid, q, pts: t.pts });
			let min = 0;
			for (const p of t.players) min += p.min;
			const exp = np * ql * 5 + gm.overtimes * 5 * 5;
			if (Math.abs(min - exp) > 0.6)
				flag("minutes", { gid: gm.gid, min: r(min, 2), exp, ot: gm.overtimes });
			for (const p of t.players) {
				if (p.fg > p.fga || p.tp > p.tpa || p.ft > p.fta || p.tp > p.fg)
					flag("made>att", gm.gid);
				if (p.pf > foulOut) flag("pf>limit", { gid: gm.gid, pf: p.pf });
				if (p.min > np * ql + 5 * gm.overtimes + 0.01) flag("min>game", gm.gid);
				if (p.fgaAtRim + p.fgaMidRange + p.fgaLowPost + p.tpa !== p.fga)
					flag("zones!=fga", { gid: gm.gid, pid: p.pid });
			}
		}
	}
	return {
		games: n,
		otPct: r((100 * ot) / n, 2),
		multiOT: otChains,
		violations: bad,
	};
};

const playerDiets = async (s) => {
	const players = await idb.cache.players.getAll();
	const rows = [];
	for (const p of players) {
		const st = p.stats.filter(
			(x) => x.season === s && !x.playoffs && x.tid >= 0,
		); // (not pre-draft/college rows)
		if (!st.length) continue;
		const sum = (k) => st.reduce((a, x) => a + (x[k] ?? 0), 0);
		const fga = sum("fga");
		if (fga < 300) continue;
		const adv = new Array(300).fill(0);
		for (const x of st) if (x.adv) x.adv.forEach((v, i) => (adv[i] += v));
		if (env.SDA_DEBUG && !st.some((x) => x.adv)) {
			appendFileSync(
				env.SDA_DEBUG,
				`NOADV ${JSON.stringify({ pid: p.pid, tid: p.tid, rows: st.map((x) => ({ tid: x.tid, gp: x.gp, keys: Object.keys(x).length })), archetypes: p.archetypes?.length, draft: p.draft?.year, ratings: p.ratings.length })}\n`,
			);
		}
		const szTot = SHOT_ZONES.reduce((a, _z, i) => a + adv[ADV.szFga + i], 0);
		const z = Object.fromEntries(
			SHOT_ZONES.map((zz, i) => [zz.key, adv[ADV.szFga + i]]),
		);
		const tpa = sum("tpa");
		const fg = sum("fg");
		const astM =
			adv[ADV.astRim] + adv[ADV.astShort] + adv[ADV.astLong] + adv[ADV.ast3];
		const unM =
			adv[ADV.unRim] + adv[ADV.unShort] + adv[ADV.unLong] + adv[ADV.un3];
		const diet = shotDiet(adv);
		const rt = p.ratings.find((x) => x.season === s) ?? last(p.ratings);
		const rtNext = last(p.ratings);
		const arch =
			(p.archetypes ?? []).find((a) => a.season === s)?.id ??
			last(p.archetypes ?? [])?.id;
		rows.push({
			arch,
			pos: rt.pos,
			hgt: rt.hgt,
			tp: rt.tp,
			ovr: rt.ovr,
			zt: rt.zt,
			fga,
			tpa,
			threeRate: share(tpa, fga),
			rimRate: share(sum("fgaAtRim"), fga),
			midRate: share(sum("fgaMidRange"), fga),
			postRate: share(sum("fgaLowPost"), fga),
			cornerOf3: share(z.corner3, z.corner3 + z.ab3),
			dunkOfFga: share(z.dunk, szTot),
			putbackOfFga: share(z.putback, szTot),
			astRate: share(astM, astM + unM),
			astMcheck: astM + unM - fg,
			ast3: share(adv[ADV.ast3], adv[ADV.ast3] + adv[ADV.un3]),
			astRim: share(adv[ADV.astRim], adv[ADV.astRim] + adv[ADV.unRim]),
			csOf3: share(adv[ADV.cs3a], adv[ADV.cs3a] + adv[ADV.pu3a]),
			cs3aMinusTpa: adv[ADV.cs3a] + adv[ADV.pu3a] - tpa,
			szMinusFga: szTot - fga,
			sdMinusFga: (diet?.total ?? 0) - fga,
			dietPerFga: share(diet?.total ?? 0, fga),
			selfCreated: diet
				? diet.sources.find((x) => x.key === "sdCreated").pct
				: 0,
			usgProxy: share(fga + 0.44 * sum("fta") + sum("tov"), sum("min")),
			fgaPer36: share(36 * fga, sum("min")),
		});
	}
	return rows;
};

const summarize = (rows) => {
	const by = {};
	for (const x of rows) (by[x.arch ?? "none"] ??= []).push(x);
	const mean = (a, k) =>
		r(a.reduce((acc, x) => acc + (x[k] ?? 0), 0) / a.length);
	const F = [
		"dietPerFga",
		"threeRate",
		"rimRate",
		"midRate",
		"postRate",
		"cornerOf3",
		"dunkOfFga",
		"putbackOfFga",
		"astRate",
		"ast3",
		"astRim",
		"csOf3",
		"selfCreated",
		"fgaPer36",
	];
	const byArch = {};
	for (const [k, a] of Object.entries(by)) {
		if (a.length < 3) continue;
		byArch[k] = { n: a.length };
		for (const f of F) byArch[k][f] = mean(a, f);
	}
	const byPos = {};
	for (const pos of ["PG", "SG", "G", "GF", "SF", "F", "PF", "FC", "C"]) {
		const a = rows.filter((x) => x.pos === pos);
		if (a.length < 3) continue;
		byPos[pos] = { n: a.length };
		for (const f of F) byPos[pos][f] = mean(a, f);
	}
	const mm = (k) => ({
		maxAbs: Math.max(...rows.map((x) => Math.abs(x[k]))),
		playersOff: rows.filter((x) => Math.abs(x[k]) > 0.5).length,
	});
	const zts = rows.filter((x) => x.zt).map((x) => x.zt);
	const ztStats = zts.length
		? [0, 1, 2, 3].map((i) => {
				const v = zts.map((zz) => zz[i]);
				return {
					min: Math.min(...v),
					max: Math.max(...v),
					mean: r(v.reduce((a, b) => a + b, 0) / v.length),
					atCap: v.filter((x) => x >= 1.179 || x <= 0.851).length,
				};
			})
		: null;
	const pick = (x) => ({
		arch: x.arch,
		pos: x.pos,
		hgt: x.hgt,
		tp: x.tp,
		three: r(x.threeRate, 2),
		rim: r(x.rimRate, 2),
		mid: r(x.midRate, 2),
		cs: r(x.csOf3, 2),
		ast: r(x.astRate, 2),
		self: r(x.selfCreated, 2),
		usg: r(x.usgProxy, 2),
	});
	const bigs = rows.filter((x) => x.hgt >= 62);
	const dist = (k) => {
		const v = rows.map((x) => x[k]).sort((a, b) => a - b);
		const q = (p) => r(v[Math.floor(p * (v.length - 1))]);
		return {
			p5: q(0.05),
			p25: q(0.25),
			p50: q(0.5),
			p75: q(0.75),
			p95: q(0.95),
		};
	};
	return {
		n: rows.length,
		byArch,
		byPos,
		mismatch: {
			zonesVsFga: mm("szMinusFga"),
			dietVsFga: mm("sdMinusFga"),
			csPuVsTpa: mm("cs3aMinusTpa"),
			astUnVsFg: mm("astMcheck"),
		},
		ztStats,
		ztN: zts.length,
		top3Big: [...bigs]
			.sort((a, b) => b.threeRate - a.threeRate)
			.slice(0, 5)
			.map(pick),
		topRimBig: [...bigs]
			.sort((a, b) => b.rimRate - a.rimRate)
			.slice(0, 5)
			.map(pick),
		topUsg: [...rows]
			.sort((a, b) => b.usgProxy - a.usgProxy)
			.slice(0, 8)
			.map(pick),
		top3: [...rows]
			.sort((a, b) => b.threeRate - a.threeRate)
			.slice(0, 5)
			.map(pick),
		dist: Object.fromEntries(
			[
				"threeRate",
				"rimRate",
				"midRate",
				"postRate",
				"cornerOf3",
				"astRate",
				"ast3",
				"csOf3",
				"selfCreated",
			].map((k) => [k, dist(k)]),
		),
	};
};

test.skipIf(!env.SDA)(
	"shot diet audit",
	{ timeout: 24 * 3600 * 1000 },
	async () => {
		const seed = Number(env.SDA_SEED ?? 2);
		const numSeasons = Number(env.SDA_SEASONS ?? 2);
		const out = (o) => {
			const l = JSON.stringify(o);
			console.log(l);
			if (env.SDA_OUT) appendFileSync(env.SDA_OUT, `${l}\n`);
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
				name: "sda",
				setLeagueCreationStatus: () => {},
				settings: {
					...getDefaultSettings(),
					spectator: true,
					...JSON.parse(env.SDA_SETTINGS ?? "{}"),
				},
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
			const t0 = Date.now();
			let guard = 0;
			while (
				g.get("phase") === PHASE.REGULAR_SEASON ||
				g.get("phase") === PHASE.AFTER_TRADE_DEADLINE
			) {
				await game.play(await season.getDaysLeftSchedule(), {});
				if (++guard > 50) throw new Error("stuck");
			}
			const regMs = Date.now() - t0;
			out({
				seed,
				season: s,
				regSeasonMs: regMs,
				invariants: await checkGames(s),
				diets: summarize(await playerDiets(s)),
			});
			guard = 0;
			while (g.get("phase") === PHASE.PLAYOFFS) {
				await game.play(100, {});
				if (++guard > 50) throw new Error("stuck in playoffs");
			}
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
	},
);
