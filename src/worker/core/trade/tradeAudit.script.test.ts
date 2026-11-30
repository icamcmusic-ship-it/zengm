// Not a real test: measures AI-to-AI trade volume, timing, balance and realized outcomes in a spectator league. Skipped unless
// TRADE_AUDIT is set:
//
//   TRADE_AUDIT=1 TRADE_AUDIT_SEASONS=6 TRADE_AUDIT_OUT=/tmp/trades.json \
//     node_modules/.bin/vitest run --project basketball src/worker/core/trade/tradeAudit.script.test.ts
import "fake-indexeddb/auto";
// @ts-expect-error node types are not in the web tsconfig, but tests run in node
import { writeFileSync } from "node:fs";
import { assert, describe, test } from "vitest";
import { LEAGUE_DATABASE_VERSION, PHASE } from "../../../common/constants.ts";
import { defaultGameAttributes } from "../../../common/defaultGameAttributes.ts";
import { makeSeededRandom } from "../../../common/random.ts";
import { last } from "../../../common/utils.ts";
import { draft, freeAgents, game, league, phase, season } from "../index.ts";
import { getDefaultSettings } from "../../views/newLeague.ts";
import { g, helpers, lock } from "../../util/index.ts";
import { idb } from "../../db/index.ts";
import { aiTradeStats } from "./betweenAiTeams.ts";

const env = (globalThis as any).process.env;
const SEED = Number(env.TRADE_AUDIT_SEED ?? 1);
const SEASONS = Number(env.TRADE_AUDIT_SEASONS ?? 4);

describe.skipIf(!env.TRADE_AUDIT)("trade audit measurement", () => {
	test("league", { timeout: 24 * 60 * 60 * 1000 }, async () => {
		Date.now = () => 1_700_000_000_000;
		Math.random = makeSeededRandom(SEED);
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
				lid: SEED,
				name: `trade${SEED}`,
				setLeagueCreationStatus: () => {},
				settings: getDefaultSettings() as any,
				shuffleRosters: false,
				startingSeasonFromInput: "2025",
				teamsFromInput: helpers.addPopRank(helpers.getTeamsDefault()),
				tid: 0,
			},
		);
		await league.loadGameAttributes();
		await league.setGameAttributes({ spectator: true });

		const trades: any[] = [];
		const seen = new Set<number>();
		const invariantErrors: string[] = [];
		let dayIdx = 0;
		const collect = async (where: string) => {
			const events: any[] = await idb.cache.events.getAll();
			for (const e of events) {
				if (e.type !== "trade" || seen.has(e.eid)) {
					continue;
				}
				seen.add(e.eid);
				const side: any[] = [];
				for (let i = 0; i < e.tids.length; i++) {
					const tid = e.tids[i];
					const ts = await idb.cache.teamSeasons.indexGet(
						"teamSeasonsByTidSeason",
						[tid, g.get("season")],
					);
					const t = await idb.cache.teams.get(tid);
					const got: any[] = [];
					for (const a of e.teams[i].assets) {
						if ("pid" in a) {
							const p = await idb.cache.players.get(a.pid);
							got.push({
								pid: a.pid,
								value: p?.value,
								valueNoPot: p?.valueNoPot,
								age: p ? g.get("season") - p.born.year : undefined,
								amount: a.contract.amount,
								exp: a.contract.exp,
								injury: p?.injury?.gamesRemaining ?? 0,
							});
						} else {
							got.push({
								dpid: a.dpid,
								season: a.season,
								round: a.round,
								cond: a.condition,
								swap: a.swap,
							});
						}
					}
					const roster = (
						await idb.cache.players.indexGetAll("playersByTid", tid)
					).length;
					if (
						roster > g.get("maxRosterSize") &&
						g.get("phase") >= PHASE.REGULAR_SEASON &&
						g.get("phase") <= PHASE.PLAYOFFS
					) {
						invariantErrors.push(`roster ${roster} tid ${tid} eid ${e.eid}`);
					}
					side.push({
						tid,
						strategy: t?.strategy,
						winp: ts && ts.won + ts.lost > 0 ? helpers.calcWinp(ts) : null,
						got,
					});
				}
				trades.push({
					eid: e.eid,
					season: e.season,
					phase: e.phase,
					where,
					day: dayIdx,
					note: e.note,
					side,
				});
			}
		};

		const playUntil = async (done: () => boolean, perDay: boolean) => {
			for (let i = 0; i < 400 && !done(); i++) {
				await lock.set("gameSim", false);
				const phaseBefore = g.get("phase");
				await game.play(
					perDay ? 1 : Math.max(1, await season.getDaysLeftSchedule()),
					{},
				);
				dayIdx += 1;
				if (
					phaseBefore === PHASE.REGULAR_SEASON &&
					g.get("phase") === PHASE.AFTER_TRADE_DEADLINE
				) {
					deadlines.at(-1).deadlineDay = dayIdx;
				}
				await collect("rs");
			}
			assert(done(), "loop guard");
		};
		const deadlines: any[] = [];
		const writeOut = async () => {
			// Realized outcome: WS / VORP each received player produced for the receiving team in the next three seasons
			for (const tr of trades) {
				const eff = tr.phase > PHASE.PLAYOFFS ? tr.season + 1 : tr.season;
				for (const sd of tr.side) {
					for (const a of sd.got) {
						if (a.pid === undefined) {
							const dp = await idb.cache.draftPicks.get(a.dpid);
							a.dpNow = dp
								? { tid: dp.tid, originalTid: dp.originalTid }
								: "used";
							continue;
						}
						const p =
							(await idb.cache.players.get(a.pid)) ??
							(await idb.league.get("players", a.pid));
						let ws = 0;
						let vorp = 0;
						for (const ps of (p as any)?.stats ?? []) {
							if (ps.playoffs || ps.season < eff || ps.season > eff + 2) {
								continue;
							}
							if (ps.tid !== sd.tid) {
								continue;
							}
							ws += (ps.ows ?? 0) + (ps.dws ?? 0);
							vorp += ps.vorp ?? 0;
						}
						a.ws3 = ws;
						a.vorp3 = vorp;
					}
				}
			}
			const out = env.TRADE_AUDIT_OUT ?? "/tmp/trades.json";
			writeFileSync(
				out,
				JSON.stringify({
					deadlines,
					invariantErrors,
					trades,
					attemptStats: { ...aiTradeStats },
					endSeason: g.get("season"),
				}),
			);
		};
		for (let s = 0; s < SEASONS; s++) {
			await phase.newPhase(PHASE.REGULAR_SEASON, {});
			dayIdx = 0;
			const days = await season.getDaysLeftSchedule();
			// The "star" line: the 25th best player's value at the start of the regular season
			const values = (
				await idb.cache.players.indexGetAll("playersByTid", [0, Infinity])
			)
				.map((p) => p.value)
				.sort((a, b) => b - a);
			deadlines.push({
				season: g.get("season"),
				days,
				tradeDeadline: g.get("tradeDeadline"),
				top25: values[24],
				top10: values[9],
			});
			await playUntil(() => g.get("phase") === PHASE.PLAYOFFS, true);
			await playUntil(() => g.get("phase") > PHASE.PLAYOFFS, false);
			await phase.newPhase(PHASE.DRAFT, {});
			await draft.runPicks({ type: "untilEnd" }, {});
			await collect("draft");
			await phase.newPhase(PHASE.RESIGN_PLAYERS, {});
			await collect("resign");
			await phase.newPhase(PHASE.FREE_AGENCY, {});
			await freeAgents.play(g.get("daysLeft"), {});
			await collect("fa");
			if (g.get("phase") !== PHASE.PRESEASON) {
				await phase.newPhase(PHASE.PRESEASON, {});
			}
			await collect("pre");
			await writeOut();
		}
		console.log("TRADE_AUDIT done", trades.length, invariantErrors.length);
	});
});
