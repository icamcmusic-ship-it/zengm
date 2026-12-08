// @ts-nocheck
/* eslint-disable */
// realpg: positions in a real-players league, against the real players' listed positions (bios.pos). A headless spectator
// real-players league (new-league defaults, all AI teams) is created for REAL_POS_SEASON and played for REAL_POS_SEASONS
// whole seasons with the full engine; at creation and after each season's draft and free agency (at the next preseason, when
// positions are re-read), the rostered players' position shares, the shares of the real players among them against their
// listed positions, and the notable listed point guards who read something else.
//   RUN_REAL_POS_AUDIT=out.jsonl REAL_POS_SEASON=2025 REAL_POS_SEASONS=2 REAL_POS_STATS=allActiveHOF \
//     npx vitest --run --project basketball src/worker/core/player/realPosAudit.script.test.ts
import "fake-indexeddb/auto";
import { appendFileSync } from "node:fs";
import { test } from "vitest";
import { LEAGUE_DATABASE_VERSION, PHASE } from "../../../common/constants.ts";
import { defaultGameAttributes } from "../../../common/defaultGameAttributes.ts";
import { makeSeededRandom } from "../../../common/random.ts";
import { last } from "../../../common/utils.ts";
import { idb } from "../../db/index.ts";
import {
	draft,
	freeAgents,
	game,
	league,
	phase,
	realRosters,
	season,
} from "../index.ts";
import { getDefaultSettings } from "../../views/newLeague.ts";
import { g } from "../../util/index.ts";
import loadDataBasketball from "../realRosters/loadData.basketball.ts";

const OUT = process.env.RUN_REAL_POS_AUDIT;
const START = Number(process.env.REAL_POS_SEASON ?? 2025);
const SEASONS = Number(process.env.REAL_POS_SEASONS ?? 2);
const STATS = process.env.REAL_POS_STATS ?? "allActiveHOF";
const SEED = Number(process.env.REAL_POS_SEED ?? 1);
const POS = ["PG", "G", "SG", "GF", "SF", "F", "PF", "FC", "C"];
const log = (tag, o) => {
	const line = `${tag} ${JSON.stringify(o)}`;
	console.log(line.slice(0, 4000));
	appendFileSync(OUT, `${line}\n`);
};
// (the test fetch maps real-player-data only; the stats file is real-player-stats.basketball.json too)
const baseFetch = globalThis.fetch;
globalThis.fetch = (url) =>
	baseFetch(
		typeof url === "string" && url.endsWith("real-player-stats.json")
			? url.replace(".json", ".basketball.json")
			: url,
	);
const r1 = (x) => Math.round(x * 10) / 10;

test.skipIf(!OUT)(
	"real-players league position audit",
	async () => {
		Math.random = makeSeededRandom(SEED);
		const data = await loadDataBasketball();
		const getLeagueOptions = {
			type: "real",
			season: START,
			phase: PHASE.PRESEASON,
			randomDebuts: false,
			randomDebutsKeepCurrent: false,
			realDraftRatings: "rookie",
			realStats: STATS,
			includePlayers: true,
		};
		const realLeague = await realRosters.getLeague(getLeagueOptions);
		const settings = getDefaultSettings();
		settings.spectator = true;
		settings.realStats = STATS;
		await league.createStream(realLeague, {
			confs:
				realLeague.gameAttributes?.confs ??
				last(defaultGameAttributes.confs).value,
			divs:
				realLeague.gameAttributes?.divs ??
				last(defaultGameAttributes.divs).value,
			fromFile: {
				gameAttributes: realLeague.gameAttributes,
				hasRookieContracts: true,
				maxGid: undefined,
				startingSeason: realLeague.startingSeason,
				teams: realLeague.teams,
				version: LEAGUE_DATABASE_VERSION,
			},
			getLeagueOptions,
			keptKeys: new Set([
				...Object.keys(realLeague),
				"startingSeason",
				"version",
			]),
			lid: 400 + START - 2000,
			name: `realPosAudit${START}`,
			setLeagueCreationStatus: () => {},
			settings,
			shuffleRosters: false,
			startingSeasonFromInput: String(realLeague.startingSeason),
			teamsFromInput: realLeague.teams,
			tid: 0,
		});
		await league.loadGameAttributes();

		const snapshot = async (label) => {
			const s = g.get("season");
			const players = await idb.cache.players.indexGetAll("playersByTid", [
				0,
				Infinity,
			]);
			const count = {};
			const realCount = {};
			const listedCount = {};
			const confusion = {};
			const pgMisses = [];
			let real = 0;
			let customPos = 0;
			for (const p of players) {
				const rt = last(p.ratings);
				count[rt.pos] = (count[rt.pos] ?? 0) + 1;
				if (typeof p.pos === "string") customPos++;
				const bio = p.srID ? data.bios[p.srID] : undefined;
				if (!bio) continue;
				real++;
				realCount[rt.pos] = (realCount[rt.pos] ?? 0) + 1;
				listedCount[bio.pos] = (listedCount[bio.pos] ?? 0) + 1;
				confusion[bio.pos] ??= {};
				confusion[bio.pos][rt.pos] = (confusion[bio.pos][rt.pos] ?? 0) + 1;
				if (bio.pos === "PG" && rt.pos !== "PG") {
					const st = p.stats.filter(
						(x) =>
							!x.playoffs &&
							(x.season === s - 1 || x.season === s - 2) &&
							x.min > 0,
					);
					const min = st.reduce((a, x) => a + x.min, 0);
					const w = (k) =>
						min > 0 ? st.reduce((a, x) => a + x[k] * x.min, 0) / min : null;
					pgMisses.push({
						name: p.firstName + " " + p.lastName,
						pos: rt.pos,
						ovr: rt.ovr,
						min: Math.round(min),
						astp: w("astp") === null ? null : r1(w("astp")),
						usgp: w("usgp") === null ? null : r1(w("usgp")),
						pss: rt.pss,
						drb: rt.drb,
					});
				}
			}
			const share = (c, n) =>
				Object.fromEntries(
					POS.map((p) => [p, r1((100 * (c[p] ?? 0)) / Math.max(1, n))]),
				);
			pgMisses.sort((a, b) => b.ovr - a.ovr);
			log("SNAP", {
				start: START,
				stats: STATS,
				label,
				season: s,
				rostered: players.length,
				real,
				customPos,
				shares: share(count, players.length),
				realShares: share(realCount, real),
				listedShares: share(listedCount, real),
				listedPG: confusion.PG,
				pgMisses: pgMisses.slice(0, 25),
				pgMissCount: pgMisses.length,
			});
		};

		await snapshot("creation");
		for (let i = 0; i < SEASONS; i++) {
			await phase.newPhase(PHASE.REGULAR_SEASON, {});
			while ((await season.getDaysLeftSchedule()) > 0) {
				await game.play(await season.getDaysLeftSchedule(), {});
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
			// (a real expansion draft, scheduled in the real data, needs the user: stop there)
			if (
				g.get("expansionDraft").phase === "protection" ||
				g.get("expansionDraft").phase === "draft"
			) {
				break;
			}
			await phase.newPhase(PHASE.DRAFT, {});
			await draft.runPicks({ type: "untilEnd" }, {});
			await phase.newPhase(PHASE.RESIGN_PLAYERS, {});
			await phase.newPhase(PHASE.FREE_AGENCY, {});
			let day = 0;
			while (g.get("phase") === PHASE.FREE_AGENCY) {
				await freeAgents.play(1, {});
				day++;
				if (day > 40) throw new Error("stuck");
			}
			if (g.get("phase") !== PHASE.PRESEASON) {
				await phase.newPhase(PHASE.PRESEASON, {});
			}
			await snapshot(`preseason ${i + 1}`);
		}
	},
	6 * 60 * 60 * 1000,
);
