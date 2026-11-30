// Not a real test: measures how many coaches, assistants and GMs are former players over a long run (common/exPlayerCareer.ts). Plays
// a new default league (spectator mode) with a seeded Math.random and prints one line per season. Skipped unless EXP_RUN is set:
//
//   EXP_RUN=1 EXP_SEASONS=15 node_modules/.bin/vitest run --project basketball src/worker/core/staffDepth/exPlayers.script.test.ts
import "fake-indexeddb/auto";
// @ts-expect-error node types are not in the web tsconfig
import { appendFileSync } from "node:fs";
import { assert, describe, test } from "vitest";
const out = (s: string) =>
	appendFileSync(
		(globalThis as any).process.env.EXP_OUT ?? "/dev/stdout",
		s + "\n",
	);
import { LEAGUE_DATABASE_VERSION, PHASE } from "../../../common/constants.ts";
import { defaultGameAttributes } from "../../../common/defaultGameAttributes.ts";
import { HOMETOWN_SEASONS } from "../../../common/exPlayerCareer.ts";
import { makeSeededRandom } from "../../../common/random.ts";
import { last } from "../../../common/utils.ts";
import { draft, freeAgents, game, league, phase, season } from "../index.ts";
import { exPlayerGmCandidates, pickExPlayerGm } from "../gm/index.ts";
import { getDefaultSettings } from "../../views/newLeague.ts";
import { g, helpers, lock } from "../../util/index.ts";
import { idb } from "../../db/index.ts";

const env = (globalThis as any).process.env;
const SEASONS = Number(env.EXP_SEASONS ?? 12);

describe.skipIf(!env.EXP_RUN)("ex-player staff measurement", () => {
	test("league", { timeout: 24 * 60 * 60 * 1000 }, async () => {
		Date.now = () => 1_700_000_000_000;
		Math.random = makeSeededRandom(Number(env.EXP_SEED ?? 1));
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
				name: "exp",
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
		const playUntil = async (done: () => boolean) => {
			for (let i = 0; i < 400 && !done(); i++) {
				await lock.set("gameSim", false);
				await game.play(Math.max(1, await season.getDaysLeftSchedule()), {});
			}
			assert(done(), "loop guard");
		};
		let gmHires = 0;
		let exGmHires = 0;
		let exGmHome = 0;
		const seenGm = new Set<number>();
		for (let i = 0; i < SEASONS; i++) {
			if (g.get("phase") !== PHASE.REGULAR_SEASON) {
				await phase.newPhase(PHASE.REGULAR_SEASON, {});
			}
			await playUntil(() => g.get("phase") === PHASE.PLAYOFFS);
			await playUntil(() => g.get("phase") > PHASE.PLAYOFFS);
			await phase.newPhase(PHASE.DRAFT, {});
			await draft.runPicks({ type: "untilEnd" }, {});
			await phase.newPhase(PHASE.RESIGN_PLAYERS, {});
			await phase.newPhase(PHASE.FREE_AGENCY, {});
			await freeAgents.play(g.get("daysLeft"), {});
			if (g.get("phase") !== PHASE.PRESEASON) {
				await phase.newPhase(PHASE.PRESEASON, {});
			}
			const coaches = (await idb.cache.coaches.getAll()).filter(
				(c) => c.tid >= 0,
			);
			const heads = coaches.filter((c) => c.role === "head");
			const asst = coaches.filter((c) => c.role !== "head");
			const pool = (await idb.cache.coaches.getAll()).filter(
				(c) => c.tid === -1,
			);
			const teams = await idb.cache.teams.getAll();
			for (const t of teams) {
				if (t.gm && !seenGm.has(t.gm.gmid)) {
					seenGm.add(t.gm.gmid);
					if (!t.gm.tenures.at(-1)?.initial) {
						gmHires += 1;
						if (t.gm.exPlayer !== undefined) {
							exGmHires += 1;
							const p = await idb.merged.players.get(t.gm.exPlayer);
							const n = p
								? new Set(
										p.stats
											.filter(
												(s) =>
													!s.playoffs &&
													s.tid === t.tid &&
													(s.min ?? 0) >= 1000,
											)
											.map((s) => s.season),
									).size
								: 0;
							if (n >= HOMETOWN_SEASONS) {
								exGmHome += 1;
							}
						}
					}
				}
			}
			const gms = teams.filter((t) => t.gm);
			const cands = await exPlayerGmCandidates(teams, g.get("season"));
			out(
				JSON.stringify({
					season: g.get("season"),
					heads: `${heads.filter((c) => c.tree?.exPlayer !== undefined).length}/${heads.length}`,
					assistants: `${asst.filter((c) => c.tree?.exPlayer !== undefined).length}/${asst.length}`,
					poolEx: `${pool.filter((c) => c.tree?.exPlayer !== undefined).length}/${pool.length}`,
					gms: `${gms.filter((t) => t.gm!.exPlayer !== undefined).length}/${gms.length}`,
					gmHires,
					exGmHires,
					exGmHome,
					gmCandidates: cands.length,
				}),
			);
		}
		// Monte Carlo of the per-vacancy chance with today's candidates, overall and for a team that has a hometown candidate
		const teams = await idb.cache.teams.getAll();
		const cands = await exPlayerGmCandidates(teams, g.get("season"));
		let rng = makeSeededRandom(7);
		let any = 0;
		let home = 0;
		const N = 20000;
		for (let k = 0; k < N; k++) {
			const tid = k % 30;
			const x = pickExPlayerGm(cands, tid, rng);
			if (x) {
				any += 1;
				if ((x.career.productive[tid] ?? 0) >= HOMETOWN_SEASONS) {
					home += 1;
				}
			}
		}
		rng = makeSeededRandom(8);
		out(
			JSON.stringify({
				candidates: cands.length,
				hometownCandidates: cands.filter((c) =>
					Object.values(c.career.productive).some((n) => n >= HOMETOWN_SEASONS),
				).length,
				perVacancy: any / N,
				hometownShareOfExHires: any > 0 ? home / any : 0,
			}),
		);
	});
});
