// Not a real test: measures retirements over a long run (spectator default league, seeded). Skipped unless RET_RUN is set:
//
//   RET_RUN=1 RET_SEASONS=12 RET_OUT=/path/ret.jsonl node_modules/.bin/vitest run --project basketball src/worker/core/player/retirements.script.test.ts
import "fake-indexeddb/auto";
// @ts-expect-error node types are not in the web tsconfig
import { appendFileSync } from "node:fs";
import { assert, describe, test } from "vitest";
import {
	LEAGUE_DATABASE_VERSION,
	PHASE,
	PLAYER,
} from "../../../common/constants.ts";
import { defaultGameAttributes } from "../../../common/defaultGameAttributes.ts";
import { makeSeededRandom } from "../../../common/random.ts";
import { last } from "../../../common/utils.ts";
import {
	getContractExp,
	getCurrentContract,
} from "../../../common/contracts.ts";
import { draft, freeAgents, game, league, phase, season } from "../index.ts";
import { getDefaultSettings } from "../../views/newLeague.ts";
import { g, helpers, lock } from "../../util/index.ts";
import { idb } from "../../db/index.ts";
import { getKillCandidates } from "../phase/newPhaseDraft.ts";
import { getUnretireEligible } from "../phase/unretire.ts";

const env = (globalThis as any).process.env;
const out = (s: string) =>
	appendFileSync(env.RET_OUT ?? "/dev/stdout", s + "\n");
const SEASONS = Number(env.RET_SEASONS ?? 12);

describe.skipIf(!env.RET_RUN)("retirement measurement", () => {
	test("league", { timeout: 24 * 60 * 60 * 1000 }, async () => {
		Date.now = () => 1_700_000_000_000;
		Math.random = makeSeededRandom(Number(env.RET_SEED ?? 1));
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
				lid: 1,
				name: "ret",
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
		if (env.RET_UNRETIRE) {
			// Unretirements on, every season, to measure who comes back
			await league.setGameAttributes({
				featureUnretire: true,
				unretireChance: 100,
			} as any);
		}
		const playUntil = async (done: () => boolean) => {
			for (let i = 0; i < 400 && !done(); i++) {
				await lock.set("gameSim", false);
				await game.play(Math.max(1, await season.getDaysLeftSchedule()), {});
			}
			assert(done(), "loop guard");
		};
		for (let i = 0; i < SEASONS; i++) {
			if (g.get("phase") !== PHASE.REGULAR_SEASON) {
				await phase.newPhase(PHASE.REGULAR_SEASON, {});
			}
			await playUntil(() => g.get("phase") === PHASE.PLAYOFFS);
			const s = g.get("season");
			const before = (
				await idb.cache.players.indexGetAll("playersByTid", [
					PLAYER.FREE_AGENT,
					Infinity,
				])
			).map((p) => ({
				pid: p.pid,
				tid: p.tid,
				age: s - p.born.year,
				ovr: last(p.ratings).ovr,
				value: Math.round(p.value),
				pos: last(p.ratings).pos,
				exp: (() => {
					const c = getCurrentContract(p);
					return c ? getContractExp(c) : -1;
				})(),
				amount: getCurrentContract(p)?.amounts.at(-1) ?? 0,
				inj: p.injury.gamesRemaining,
				yfa: p.yearsFreeAgent,
				draftYear: p.draft.year,
				min: Math.round(
					p.stats
						.filter((r: any) => r.season === s && !r.playoffs)
						.reduce((a: number, r: any) => a + (r.min ?? 0), 0),
				),
				gpSeasons: new Set(
					p.stats
						.filter((r: any) => !r.playoffs && r.gp > 0)
						.map((r: any) => r.season),
				).size,
			}));
			const ranked = before
				.filter((x) => x.tid >= 0)
				.toSorted((a, b) => b.ovr - a.ovr);
			const rank = new Map(ranked.map((x, j) => [x.pid, j + 1]));
			await playUntil(() => g.get("phase") > PHASE.PLAYOFFS);
			const t0 = performance.now();
			const dbRetired = await idb.league
				.transaction("players")
				.store.index("tid")
				.getAll(PLAYER.RETIRED);
			const merged = new Map<number, any>(
				dbRetired.map((p: any) => [p.pid, p]),
			);
			for (const p of await idb.cache.players.getAll()) {
				if (p.tid === PLAYER.RETIRED) {
					merged.set(p.pid, p);
				} else {
					merged.delete(p.pid);
				}
			}
			const retiredAll: any[] = [...merged.values()];
			const scanMs = performance.now() - t0;
			const t1 = performance.now();
			const killCandidates = (await getKillCandidates(s)).length;
			const killScanMs = performance.now() - t1;
			const t2 = performance.now();
			const unretirePool = (await (getUnretireEligible as any)(30)).length;
			const unretireScanMs = performance.now() - t2;
			const byPid = new Map(retiredAll.map((p) => [p.pid, p]));
			const beforePids = new Set(before.map((x) => x.pid));
			const retirees = before
				.filter(
					(x) =>
						byPid.get(x.pid)?.retiredYear === s &&
						byPid.get(x.pid)?.diedYear === undefined,
				)
				.map((x) => ({
					...x,
					rank: rank.get(x.pid),
					reason: byPid.get(x.pid)?.retireReason,
				}));
			const died = before.filter(
				(x) => byPid.get(x.pid)?.diedYear === s,
			).length;
			let badStats = 0;
			let badTid = 0;
			let badContract = 0;
			let retiredDeaths = 0;
			let hof = 0;
			let hofThis = 0;
			let unretired = 0;
			for (const p of retiredAll) {
				if (p.tid !== PLAYER.RETIRED) {
					badTid++;
				}
				if (p.stats.some((r: any) => r.season > p.retiredYear)) {
					badStats++;
				}
				const lc = p.contracts.at(-1);
				if (lc && !lc.endedEarly && getContractExp(lc) > p.retiredYear) {
					badContract++;
				}
				if (p.diedYear === s && !beforePids.has(p.pid)) {
					retiredDeaths++;
				}
				if (p.hof) {
					hof++;
				}
				if (
					p.awards.some(
						(a: any) =>
							a.season === s && a.type === "Inducted into the Hall of Fame",
					)
				) {
					hofThis++;
				}
				if ((p as any).unretired !== undefined) {
					unretired++;
				}
			}
			out(
				JSON.stringify({
					season: s,
					active: before.length,
					signed: ranked.length,
					signed34plus: ranked.filter((x) => x.age >= 34).length,
					signed38plus: ranked.filter((x) => x.age >= 38).length,
					maxAge: Math.max(...before.map((x) => x.age)),
					faLong: before.filter((x) => x.tid < 0 && x.yfa >= 1).length,
					fa: before.length - ranked.length,
					retiredTotal: retiredAll.length,
					scanMs: Math.round(scanMs),
					killScanMs: Math.round(killScanMs),
					killCandidates,
					unretireScanMs: Math.round(unretireScanMs),
					unretirePool,
					died,
					retiredDeaths,
					hof,
					hofThis,
					unretired,
					badStats,
					badTid,
					badContract,
					retirees,
				}),
			);
			await phase.newPhase(PHASE.DRAFT, {});
			await draft.runPicks({ type: "untilEnd" }, {});
			await phase.newPhase(PHASE.RESIGN_PLAYERS, {});
			await phase.newPhase(PHASE.FREE_AGENCY, {});
			await freeAgents.play(g.get("daysLeft"), {});
			if (g.get("phase") !== PHASE.PRESEASON) {
				await phase.newPhase(PHASE.PRESEASON, {});
			}
			// Offseason (after the preseason starts): retirements after the draft (expiring veterans, re-signing, FA, unsigned veterans before
			// the season), the pool for next season, and comebacks
			{
				const all = await idb.cache.players.getAll();
				const active = all.filter((p) => p.tid >= PLAYER.FREE_AGENT);
				const fas = active.filter((p) => p.tid === PLAYER.FREE_AGENT);
				const counted = new Set(retirees.map((x) => x.pid));
				const allByPid = new Map(all.map((p) => [p.pid, p]));
				const offRetirees = [];
				for (const x of before) {
					if (counted.has(x.pid)) {
						continue;
					}
					const p: any =
						allByPid.get(x.pid) ?? (await idb.league.get("players", x.pid));
					if (p && p.tid === PLAYER.RETIRED && p.retiredYear === s) {
						offRetirees.push({ ...x, reason: p.retireReason });
					}
				}
				const comebacks = all
					.filter((p) => (p as any).unretired === s)
					.map((p) => ({
						pid: p.pid,
						age: s - p.born.year,
						ovr: last(p.ratings).ovr,
						tid: p.tid,
						hof: p.hof,
						jersey: p.stats.at(-1)?.jerseyNumber,
					}));
				out(
					JSON.stringify({
						offseason: s,
						active: active.length,
						fa: fas.length,
						faUnder26: fas.filter((p) => s - p.born.year < 26).length,
						faUnder26Long: fas.filter(
							(p) => s - p.born.year < 26 && p.yearsFreeAgent >= 1,
						).length,
						faLong: fas.filter((p) => p.yearsFreeAgent >= 1).length,
						offRetirees,
						comebacks,
					}),
				);
			}
		}
	});
});
