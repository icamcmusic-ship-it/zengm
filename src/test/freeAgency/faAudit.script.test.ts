// Not a real test: a headless spectator league (all AI teams, default settings so the new-league extras are on) that logs free
// agency and contract measurements for docs/audit-free-agency.md. Skipped unless FA_AUDIT is set:
//
//   FA_AUDIT=1 FA_AUDIT_SEASONS=6 FA_AUDIT_SEED=1 \
//     node_modules/.bin/vitest run --project basketball src/test/freeAgency/faAudit.script.test.ts
import "fake-indexeddb/auto";
// @ts-expect-error node types are not in the web tsconfig, but tests run in node
import fs from "node:fs";
import { describe, test } from "vitest";
import {
	LEAGUE_DATABASE_VERSION,
	PHASE,
	PLAYER,
} from "../../common/constants.ts";
import { defaultGameAttributes } from "../../common/defaultGameAttributes.ts";
import { makeSeededRandom } from "../../common/random.ts";
import { last } from "../../common/utils.ts";
import { getCurrentContract } from "../../common/contracts.ts";
import {
	getContractSummaryOrThrow,
	getOwedContracts,
} from "../../worker/core/contract/index.ts";

const S = (p: any) => getContractSummaryOrThrow(p);
import {
	draft,
	freeAgents,
	game,
	league,
	phase,
	season,
	team,
} from "../../worker/core/index.ts";
import { idb } from "../../worker/db/index.ts";
import { resignDiag } from "../../worker/core/phase/newPhaseResignPlayers.ts";
import { getPlayerMaxContract } from "../../worker/core/freeAgents/faRealism.ts";
import { getDefaultSettings } from "../../worker/views/newLeague.ts";
import { g, helpers } from "../../worker/util/index.ts";

const env = (globalThis as any).process.env;
const fs = (globalThis as any).process.getBuiltinModule("node:fs");
const SEASONS = Number(env.FA_AUDIT_SEASONS ?? 6);
const SEED = Number(env.FA_AUDIT_SEED ?? 1);
// FA_AUDIT_OUT: also append each line to this file, so a run killed part way keeps what it logged
const log = (tag: string, o: unknown) => {
	const line = `${tag} ${JSON.stringify(o)}`;
	console.log(line);
	if (env.FA_AUDIT_OUT) {
		fs.appendFileSync(env.FA_AUDIT_OUT, `${line}\n`);
	}
};
const q = (xs: number[], f: number) => {
	const s = xs.toSorted((a, b) => a - b);
	return s.length
		? Math.round(s[Math.min(s.length - 1, Math.floor(f * s.length))]!)
		: null;
};
const median = (xs: number[]) =>
	xs.length
		? +xs.toSorted((a, b) => a - b)[Math.floor(xs.length / 2)]!.toFixed(2)
		: null;

const payrolls = async () => {
	const out: number[] = [];
	for (const t of await idb.cache.teams.getAll()) {
		if (!t.disabled) {
			out.push(await team.getPayroll(t.tid));
		}
	}
	return out;
};

const invariants = async (label: string) => {
	const all = await idb.cache.players.getAll();
	const s = g.get("season");
	const bad: Record<string, number> = {
		negSalary: 0,
		expPast: 0,
		rosterOver: 0,
		rosterUnder: 0,
	};
	const counts = new Map<number, number>();
	for (const p of all) {
		if (p.tid < PLAYER.FREE_AGENT) {
			continue;
		}
		if (S(p).amount <= 0) {
			bad.negSalary! += 1;
		}
		if (p.tid >= 0 && S(p).exp < s) {
			bad.expPast! += 1;
		}
		if (p.tid >= 0) {
			counts.set(p.tid, (counts.get(p.tid) ?? 0) + 1);
		}
	}
	for (const n of counts.values()) {
		if (n > g.get("maxRosterSize")) {
			bad.rosterOver! += 1;
		}
		if (n < g.get("minRosterSize")) {
			bad.rosterUnder! += 1;
		}
	}
	let owedN = 0;
	let owedSum = 0;
	let owedBad = 0;
	let twoTeams = 0;
	for (const t of await idb.cache.teams.getAll()) {
		for (const { contract } of await getOwedContracts(t.tid)) {
			owedN += 1;
			owedSum += contract.amounts.reduce((a, x) => a + x, 0);
			if (contract.amounts.some((x) => x < 0)) {
				owedBad += 1;
			}
		}
	}
	// A player with more than one contract that is current (not ended early) and covers this season
	for (const p of all) {
		const cur = p.contracts.filter(
			(c) =>
				!c.endedEarly &&
				c.start + c.amounts.length - 1 >= s &&
				c.start <= s + 1,
		);
		if (cur.length > 1 && p.tid >= 0) {
			twoTeams += 1;
		}
	}
	log(`INV ${label}`, {
		season: s,
		phase: g.get("phase"),
		...bad,
		owedContracts: owedN,
		owedTotal: Math.round(owedSum),
		owedNegative: owedBad,
		multipleLiveContracts: twoTeams,
	});
};

describe.skipIf(!env.FA_AUDIT)("free agency audit", () => {
	test("seasons", { timeout: 6 * 60 * 60 * 1000 }, async () => {
		Math.random = makeSeededRandom(SEED);
		const settings: any = getDefaultSettings();
		settings.spectator = true;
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
				name: `faAudit${SEED}`,
				setLeagueCreationStatus: () => {},
				settings,
				shuffleRosters: false,
				startingSeasonFromInput: "2025",
				teamsFromInput: helpers.addPopRank(helpers.getTeamsDefault()),
				tid: 0,
			},
		);
		await league.loadGameAttributes();
		const cap = g.get("salaryCap");
		log("SETTINGS", {
			cap,
			tax: g.get("luxuryPayroll"),
			min: g.get("minContract"),
			max: g.get("maxContract"),
			minPayroll: g.get("minPayroll"),
		});

		// Expiring players from the last offseason, to check who is still with his team on opening day (restricted free agents
		// matched or on their qualifying offer count as kept)
		let lastExp: Map<number, { tid: number; rank: number }> | undefined;
		for (let i = 0; i < SEASONS; i++) {
			const s = g.get("season");
			await phase.newPhase(PHASE.REGULAR_SEASON, {});
			if (lastExp) {
				const grp = (r: number) =>
					r < 30 ? "top30" : r < 100 ? "31-100" : r < 250 ? "101-250" : "251+";
				const out: Record<string, { n: number; kept: number }> = {};
				for (const [pid, e] of lastExp) {
					const p = await idb.cache.players.get(pid);
					if (!p) {
						continue;
					}
					const k = grp(e.rank);
					out[k] ??= { n: 0, kept: 0 };
					out[k].n += 1;
					if (p.tid === e.tid) {
						out[k].kept += 1;
					}
				}
				log("RETAINED_AT_OPENING", {
					season: s,
					byRank: Object.fromEntries(
						Object.entries(out).map(([k, v]) => [
							k,
							{ n: v.n, rate: +(v.kept / v.n).toFixed(2) },
						]),
					),
				});
			}
			{
				const all = await idb.cache.players.getAll();
				const onTeams = all.filter((p) => p.tid >= 0);
				const fas = all
					.filter((p) => p.tid === PLAYER.FREE_AGENT)
					.sort((a, b) => last(b.ratings).ovr - last(a.ratings).ovr);
				const ovrs = onTeams
					.map((p) => last(p.ratings).ovr)
					.sort((a, b) => b - a);
				const top150 = ovrs[149]!;
				const pr = await payrolls();
				const c = (p: any): any => getCurrentContract(p) ?? {};
				const sals = onTeams.map((p) => S(p).amount).sort((a, b) => b - a);
				const salTotal = sals.reduce((a, x) => a + x, 0);
				const top10pctShare = +(
					sals
						.slice(0, Math.round(sals.length / 10))
						.reduce((a, x) => a + x, 0) / salTotal
				).toFixed(3);
				const rosterCounts = new Map<number, number>();
				for (const p of onTeams) {
					if ((p as any).twoWay) {
						continue;
					}
					rosterCounts.set(p.tid, (rosterCounts.get(p.tid) ?? 0) + 1);
				}
				const rosterSizes = [...rosterCounts.values()];
				log("OPENING", {
					top10pctPayrollShare: top10pctShare,
					rosterSize: {
						min: Math.min(...rosterSizes),
						max: Math.max(...rosterSizes),
						over15: rosterSizes.filter((n) => n > g.get("maxRosterSize"))
							.length,
					},
					twoWay: onTeams.filter((p) => (p as any).twoWay).length,
					season: s,
					unsignedFA: fas.length,
					unsignedFAovrGteTop150: fas.filter(
						(p) => last(p.ratings).ovr >= top150,
					).length,
					top150Ovr: top150,
					bestUnsigned: fas.slice(0, 3).map((p) => ({
						ovr: last(p.ratings).ovr,
						age: s - p.born.year,
						ask: S(p).amount,
					})),
					payroll: {
						p10: q(pr, 0.1),
						p50: q(pr, 0.5),
						p90: q(pr, 0.9),
						max: q(pr, 1),
						min: q(pr, 0),
						overCap: pr.filter((x) => x > cap).length,
						overTax: pr.filter((x) => x > g.get("luxuryPayroll")).length,
						underMinPayroll: pr.filter((x) => x < g.get("minPayroll")).length,
					},
					maxContracts: onTeams.filter(
						(p) => S(p).amount >= 0.99 * g.get("maxContract"),
					).length,
					atOwnMax: onTeams.filter(
						(p) =>
							!S(p).rookie &&
							S(p).amount >= 0.97 * getPlayerMaxContract(p as any, true),
					).length,
					over25pctCap: onTeams.filter((p) => S(p).amount >= 0.25 * cap).length,
					minContracts: onTeams.filter(
						(p) =>
							!(p as any).twoWay && S(p).amount <= 1.01 * g.get("minContract"),
					).length,
					rookie: onTeams.filter((p) => S(p).rookie).length,
					optionKeys: [
						...new Set(
							onTeams
								.filter((p) => c(p).option !== undefined)
								.map((p) => JSON.stringify(c(p).option)),
						),
					].slice(0, 5),
					anyOption: onTeams.filter((p) => c(p).option !== undefined).length,
					partialGuarantee: onTeams.filter((p) => c(p).guaranteed !== undefined)
						.length,
					extended: onTeams.filter((p) => (c(p).extensions ?? []).length > 0)
						.length,
					holdouts: onTeams.filter((p) => (p as any).holdout).length,
					tradeRequests: onTeams.filter((p) => (p as any).tradeRequest).length,
				});
				await invariants("opening");
			}
			while ((await season.getDaysLeftSchedule()) > 0) {
				await game.play(Math.min(14, await season.getDaysLeftSchedule()), {});
			}
			{
				const all = await idb.cache.players.getAll();
				const rows: any[] = [];
				for (const p of all) {
					if (p.tid < 0) {
						continue;
					}
					const st = p.stats.filter((r) => r.season === s && !r.playoffs);
					if (!st.length) {
						continue;
					}
					rows.push({
						age: s - p.born.year,
						ovr: last(p.ratings).ovr,
						amt: S(p).amount,
						rookie: !!S(p).rookie,
						ws: st.reduce((a, r: any) => a + (r.ows ?? 0) + (r.dws ?? 0), 0),
						vorp: st.reduce((a, r: any) => a + (r.vorp ?? 0), 0),
						min: st.reduce((a, r: any) => a + (r.min ?? 0), 0),
					});
				}
				const bucket = (f: (r: any) => string) => {
					const m = new Map<string, any[]>();
					for (const r of rows) {
						m.set(f(r), [...(m.get(f(r)) ?? []), r]);
					}
					return Object.fromEntries(
						[...m].sort().map(([k, rs]) => {
							const sal = rs.reduce((a, r) => a + r.amt, 0);
							const ws = rs.reduce((a, r) => a + r.ws, 0);
							const vorp = rs.reduce((a, r) => a + r.vorp, 0);
							return [
								k,
								{
									n: rs.length,
									avgSal: Math.round(sal / rs.length),
									salPerWS: ws > 0 ? Math.round(sal / ws) : null,
									avgWS: +(ws / rs.length).toFixed(2),
									avgVORP: +(vorp / rs.length).toFixed(2),
								},
							];
						}),
					);
				};
				// Correlation salary vs WS among veterans
				const vets = rows.filter((r) => !r.rookie && r.min > 300);
				const mean = (xs: number[]) =>
					xs.reduce((a, x) => a + x, 0) / xs.length;
				const ma = mean(vets.map((r) => r.amt));
				const mw = mean(vets.map((r) => r.ws));
				const cov = mean(vets.map((r) => (r.amt - ma) * (r.ws - mw)));
				const sa = Math.sqrt(mean(vets.map((r) => (r.amt - ma) ** 2)));
				const sw = Math.sqrt(mean(vets.map((r) => (r.ws - mw) ** 2)));
				log("VALUE", {
					season: s,
					byAge: bucket((r) =>
						r.age <= 22
							? "a<=22"
							: r.age <= 25
								? "a23-25"
								: r.age <= 28
									? "a26-28"
									: r.age <= 31
										? "a29-31"
										: "a32+",
					),
					byOvr: bucket((r) =>
						r.ovr >= 65
							? "o65+"
							: r.ovr >= 58
								? "o58-64"
								: r.ovr >= 52
									? "o52-57"
									: r.ovr >= 46
										? "o46-51"
										: "o<46",
					),
					byType: bucket((r) => (r.rookie ? "rookie" : "vet")),
					corrSalWSvets: +(cov / (sa * sw)).toFixed(2),
					badBig: rows.filter(
						(r) => r.amt >= 0.2 * cap && r.ws < 2 && r.min > 500,
					).length,
					bigTotal: rows.filter((r) => r.amt >= 0.2 * cap).length,
					bargains: rows.filter((r) => r.amt <= 0.05 * cap && r.ws >= 6).length,
				});
			}
			while (
				g.get("phase") === PHASE.REGULAR_SEASON ||
				g.get("phase") === PHASE.AFTER_TRADE_DEADLINE ||
				g.get("phase") === PHASE.PLAYOFFS
			) {
				await game.play(
					g.get("phase") === PHASE.PLAYOFFS
						? 100
						: await season.getDaysLeftSchedule(),
					{},
				);
			}
			await phase.newPhase(PHASE.DRAFT, {});
			await draft.runPicks({ type: "untilEnd" }, {});
			// Expiring contracts, snapshot before the re-signing phase starts (the AI decides as it starts)
			const allR = await idb.cache.players.getAll();
			const ranked = allR
				.filter((p) => p.tid >= 0)
				.sort((a, b) => b.value - a.value);
			const rank = new Map(ranked.map((p, j) => [p.pid, j]));
			const expInfo = new Map(
				allR
					.filter((p) => p.tid >= 0 && S(p).exp <= s && !(p as any).twoWay)
					.map((p) => [
						p.pid,
						{
							tid: p.tid,
							rank: rank.get(p.pid)!,
							amt: S(p).amount,
							rookie: !!S(p).rookie,
						},
					]),
			);
			for (const key of Object.keys(resignDiag)) {
				delete resignDiag[key];
			}
			lastExp = new Map(
				[...expInfo].map(([pid, e]) => [pid, { tid: e.tid, rank: e.rank }]),
			);
			const tR = performance.now();
			await phase.newPhase(PHASE.RESIGN_PLAYERS, {});
			const tResignStart = performance.now() - tR;
			const t0 = performance.now();
			await phase.newPhase(PHASE.FREE_AGENCY, {});
			const tFaStart = performance.now() - t0;
			{
				const now = await idb.cache.players.getAll();
				const byPid = new Map(now.map((p) => [p.pid, p]));
				const grp = (r: number) =>
					r < 30 ? "top30" : r < 100 ? "31-100" : r < 250 ? "101-250" : "251+";
				const rs: Record<string, any> = {};
				for (const [pid, e] of expInfo) {
					const p = byPid.get(pid);
					if (!p) {
						continue;
					}
					const k = grp(e.rank);
					rs[k] ??= {
						n: 0,
						re: 0,
						rookieN: 0,
						rookieRe: 0,
						raise: [],
						len: [],
					};
					rs[k].n++;
					if (e.rookie) {
						rs[k].rookieN++;
					}
					if (p.tid === e.tid) {
						rs[k].re++;
						if (e.rookie) {
							rs[k].rookieRe++;
						}
						rs[k].raise.push(S(p).amount / Math.max(1, e.amt));
						rs[k].len.push(S(p).exp - s);
					}
				}
				const pr = await payrolls();
				const fas = now
					.filter((p) => p.tid === PLAYER.FREE_AGENT)
					.sort((a, b) => b.value - a.value);
				log("FA_START", {
					season: s,
					resignPhaseStartMs: Math.round(tResignStart),
					resignDiag: { ...resignDiag },
					faPhaseStartMs: Math.round(tFaStart),
					resign: Object.fromEntries(
						Object.entries(rs).map(([k, v]) => [
							k,
							{
								n: v.n,
								rate: +(v.re / v.n).toFixed(2),
								rookieN: v.rookieN,
								rookieRate: v.rookieN
									? +(v.rookieRe / v.rookieN).toFixed(2)
									: null,
								medRaise: median(v.raise),
								medLen: median(v.len),
							},
						]),
					),
					capSpace: {
						teamsUnderCap: pr.filter((x) => x < cap).length,
						teamsWith10pct: pr.filter((x) => x < 0.9 * cap).length,
						totalSpace: Math.round(
							pr.reduce((a, x) => a + Math.max(0, cap - x), 0),
						),
						overTax: pr.filter((x) => x > g.get("luxuryPayroll")).length,
					},
					faPool: fas.length,
					top10: fas.slice(0, 10).map((p) => ({
						ovr: last(p.ratings).ovr,
						age: s + 1 - p.born.year,
						ask: S(p).amount,
						len: S(p).exp - s,
					})),
				});
			}
			const fasStart = (
				await idb.cache.players.indexGetAll("playersByTid", PLAYER.FREE_AGENT)
			)
				.sort((a, b) => b.value - a.value)
				.slice(0, 20);
			const watch = new Map(
				fasStart.map((p) => [
					p.pid,
					{ ask0: S(p).amount, day: -1, amt: 0, len: 0, tid: -1 },
				]),
			);
			let day = 0;
			const dayMs: number[] = [];
			while (g.get("phase") === PHASE.FREE_AGENCY) {
				const t1 = performance.now();
				await freeAgents.play(1, {});
				dayMs.push(performance.now() - t1);
				day++;
				for (const [pid, w] of watch) {
					if (w.day >= 0) {
						continue;
					}
					const p = await idb.cache.players.get(pid);
					if (p && p.tid >= 0) {
						Object.assign(w, {
							day,
							amt: S(p).amount,
							len: S(p).exp - s,
							tid: p.tid,
						});
					}
				}
				if (day > 40) {
					throw new Error("stuck");
				}
			}
			const ws = [...watch.values()];
			const signedW = ws.filter((w) => w.day > 0);
			log("FA_DAYS", {
				season: s,
				days: day,
				dayMsMed: q(dayMs, 0.5),
				dayMsMax: q(dayMs, 1),
				lastDayMs: Math.round(dayMs.at(-1) ?? 0),
				dayMsTotal: Math.round(dayMs.reduce((a, x) => a + x, 0)),
				top20: {
					signedDay1: ws.filter((w) => w.day === 1).length,
					signedBy5: ws.filter((w) => w.day >= 1 && w.day <= 5).length,
					unsigned: ws.filter((w) => w.day < 0).length,
					medPaidVsAsk0: median(signedW.map((w) => w.amt / w.ask0)),
					lens: signedW.map((w) => w.len),
					late: ws
						.filter((w) => w.day > 5)
						.map((w) => ({ day: w.day, ratio: +(w.amt / w.ask0).toFixed(2) })),
				},
			});
			const lens = new Map<number, number>();
			for (const p of await idb.cache.players.getAll()) {
				if (p.tid >= 0 && S(p).exp > s) {
					const l = S(p).exp - s;
					lens.set(l, (lens.get(l) ?? 0) + 1);
				}
			}
			log("YEARS_LEFT_AT_PRESEASON", {
				season: s,
				lens: Object.fromEntries([...lens].sort((a, b) => a[0] - b[0])),
			});
			// New veteran deals this offseason (re-signed or free agent, not rookie scale) by age: count and length
			{
				const byAge: Record<string, number[]> = {};
				let maxTier = 0;
				for (const p of await idb.cache.players.getAll()) {
					const cur = getCurrentContract(p);
					if (
						p.tid < 0 ||
						!cur ||
						cur.start !== s + 1 ||
						cur.type === "rookie"
					) {
						continue;
					}
					const age = s + 1 - p.born.year;
					const k =
						age <= 25
							? "a<=25"
							: age <= 29
								? "a26-29"
								: age <= 32
									? "a30-32"
									: age <= 35
										? "a33-35"
										: "a36+";
					(byAge[k] ??= []).push(cur.amounts.length);
					if (cur.amounts[0]! >= 0.25 * cap) {
						maxTier += 1;
					}
				}
				log("NEW_DEALS_BY_AGE", {
					season: s,
					newDealsAt25pctCap: maxTier,
					byAge: Object.fromEntries(
						Object.entries(byAge)
							.sort()
							.map(([k, xs]) => [
								k,
								{
									n: xs.length,
									avgYears: +(
										xs.reduce((a, x) => a + x, 0) / xs.length
									).toFixed(2),
									max: Math.max(...xs),
									n4plus: xs.filter((x) => x >= 4).length,
								},
							]),
					),
				});
			}
			await invariants("preseason");
		}
	});
});
