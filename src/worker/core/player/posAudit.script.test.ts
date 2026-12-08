// @ts-nocheck
/* eslint-disable */
// Archetype and position review (ExportPlayers2, 2050): the position measurements behind docs/native-features.md
// "Improved positions" (posaudit). A headless spectator league (all AI teams, new-league defaults) played for whole seasons
// with the full engine (games, playoffs, draft, re-signing, free agency), so playmaking is read from assist and usage rates
// as the game reads it. Per season, among players with POS_AUDIT_MIN+ regular-season minutes (rotation players): position
// shares, mean listed height by position, tall guards (6'6"+, 6'8"+), guards' share, position against role stats per 36
// minutes (assists for PG, threes for SG and wings, rebounds and blocks for bigs), the positions of the best-scoring guards,
// the All-League teams' positions (as the game fills them), and position changes from last season.
//   RUN_POS_AUDIT=out.jsonl POS_AUDIT_SEED=1 POS_AUDIT_SEASONS=4 \
//     npx vitest --run --project basketball src/worker/core/player/posAudit.script.test.ts
import "fake-indexeddb/auto";
import { appendFileSync } from "node:fs";
import { test } from "vitest";
import { LEAGUE_DATABASE_VERSION, PHASE } from "../../../common/constants.ts";
import { defaultGameAttributes } from "../../../common/defaultGameAttributes.ts";
import { makeSeededRandom } from "../../../common/random.ts";
import { last } from "../../../common/utils.ts";
import { idb } from "../../db/index.ts";
import { draft, freeAgents, game, league, phase, season } from "../index.ts";
import { getDefaultSettings } from "../../views/newLeague.ts";
import { g, helpers } from "../../util/index.ts";
import { processAwards } from "../awards/processAwards.ts";
import {
	positionFor,
	positionStats,
} from "../../../common/archetypes/position.ts";
import { leagueLeadStatKnots, leaguePlayStatKnots } from "./playStatKnots.ts";

const OUT = process.env.RUN_POS_AUDIT;
const SEED = Number(process.env.POS_AUDIT_SEED ?? 1);
const SEASONS = Number(process.env.POS_AUDIT_SEASONS ?? 4);
const MIN_MIN = Number(process.env.POS_AUDIT_MIN ?? 500);
// sgpos: POS_AUDIT_DUMP=file also writes every rostered player's position inputs (this season's ratings, listed height, last
// season's assist and usage rates as the preseason read them) and this season's role stats, for offline fits
const DUMP = process.env.POS_AUDIT_DUMP;
const POS = ["PG", "G", "SG", "GF", "SF", "F", "PF", "FC", "C"];
const GUARDS = new Set(["PG", "G", "SG"]);
const BIGS = new Set(["PF", "FC", "C"]);
const log = (tag, o) => {
	const line = `${tag} ${JSON.stringify(o)}`;
	console.log(line.slice(0, 2000));
	appendFileSync(OUT, `${line}\n`);
};
const r1 = (x) => Math.round(x * 10) / 10;
const r2 = (x) => Math.round(x * 100) / 100;

test.skipIf(!OUT)(
	"position audit",
	async () => {
		Math.random = makeSeededRandom(SEED);
		const settings = getDefaultSettings();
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
				lid: 300 + SEED,
				name: `posAudit${SEED}`,
				setLeagueCreationStatus: () => {},
				settings,
				shuffleRosters: false,
				startingSeasonFromInput: "2025",
				teamsFromInput: helpers.addPopRank(helpers.getTeamsDefault()),
				tid: 0,
			},
		);
		await league.loadGameAttributes();
		const lastPos = new Map();
		for (let i = 0; i < SEASONS; i++) {
			const s = g.get("season");
			await phase.newPhase(PHASE.REGULAR_SEASON, {});
			while ((await season.getDaysLeftSchedule()) > 0) {
				await game.play(await season.getDaysLeftSchedule(), {});
			}
			if (DUMP) {
				appendFileSync(
					DUMP,
					`${JSON.stringify({ seed: SEED, season: s, knots: await leaguePlayStatKnots(s), leadKnots: await leagueLeadStatKnots(s) })}\n`,
				);
			}
			const rows = [];
			let changed = 0;
			let returning = 0;
			for (const p of await idb.cache.players.indexGetAll("playersByTid", [
				0,
				Infinity,
			])) {
				const rt = p.ratings.findLast((r) => r.season === s) ?? last(p.ratings);
				const prev = lastPos.get(p.pid);
				if (prev !== undefined) {
					returning++;
					if (prev !== rt.pos) changed++;
				}
				const sts = p.stats.filter(
					(r) => r.season === s && !r.playoffs && r.min > 0,
				);
				const sum = (k) => sts.reduce((a, r) => a + (r[k] ?? 0), 0);
				const min = sum("min");
				const wavg = (k) =>
					min > 0 ? sts.reduce((a, r) => a + (r[k] ?? 0) * r.min, 0) / min : 0;
				rows.push({
					pid: p.pid,
					pos: rt.pos,
					hgt: p.hgt,
					ovr: rt.ovr,
					drb: rt.drb,
					pss: rt.pss,
					min,
					gp: sum("gp"),
					pts: sum("fg") * 2 + sum("tp") + sum("ft"),
					ast: sum("ast"),
					tpa: sum("tpa"),
					trb: sum("orb") + sum("drb"),
					blk: sum("blk"),
					astp: wavg("astp"),
					usgp: wavg("usgp"),
				});
				if (DUMP) {
					const keys = [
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
						"wng",
						"pdef",
						"idef",
						"oreb",
						"dreb",
						"bsc",
					];
					const prevRt = p.ratings.findLast((r) => r.season === s - 1);
					appendFileSync(
						DUMP,
						`${JSON.stringify({
							seed: SEED,
							season: s,
							pid: p.pid,
							pos: rt.pos,
							prevPos: prevRt?.pos,
							listed: p.hgt,
							r: Object.fromEntries(keys.map((k) => [k, rt[k]])),
							pr: prevRt
								? Object.fromEntries(keys.map((k) => [k, prevRt[k]]))
								: undefined,
							st: positionStats(
								p.stats.filter((x) => x.season < s),
								s,
							),
							pst: positionStats(
								p.stats.filter((x) => x.season < s - 1),
								s - 1,
							),
							min,
							gp: sum("gp"),
							pts: sum("fg") * 2 + sum("tp") + sum("ft"),
							ast: sum("ast"),
							tpa: sum("tpa"),
							astp: wavg("astp"),
							usgp: wavg("usgp"),
							// this season's ratings rows' positions (more than one: re-developed in season, an injury), and the
							// position the preseason would give him as the game reads it
							rowsPos: p.ratings
								.filter((r) => r.season === s)
								.map((r) => r.pos),
							game: prevRt
								? positionFor(rt, true, prevRt.pos, {
										stats: p.stats.filter((x) => x.season < s),
										previousRatings: prevRt,
										statKnots: await leaguePlayStatKnots(s),
										leadKnots: await leagueLeadStatKnots(s),
										listedInches: p.hgt,
									})
								: undefined,
						})}\n`,
					);
				}
			}
			for (const p of await idb.cache.players.getAll()) {
				const rt = last(p.ratings);
				if (rt) lastPos.set(p.pid, rt.pos);
			}
			const rot = rows.filter((x) => x.min >= MIN_MIN);
			const by = {};
			for (const pos of POS) {
				const xs = rot.filter((x) => x.pos === pos);
				const per36 = (k) =>
					xs.length === 0
						? null
						: r2(
								(36 * xs.reduce((a, x) => a + x[k], 0)) /
									Math.max(
										1,
										xs.reduce((a, x) => a + x.min, 0),
									),
							);
				by[pos] = {
					n: xs.length,
					share: r1((100 * xs.length) / Math.max(1, rot.length)),
					inches: xs.length
						? r2(xs.reduce((a, x) => a + x.hgt, 0) / xs.length)
						: null,
					ast36: per36("ast"),
					tpa36: per36("tpa"),
					trb36: per36("trb"),
					blk36: per36("blk"),
					pts36: per36("pts"),
				};
			}
			const guards = rot.filter((x) => GUARDS.has(x.pos));
			const allGuards = rows.filter((x) => GUARDS.has(x.pos));
			// the best-scoring guards (points per game, 20+ games): their positions; and the best three-point shooters by volume
			const scorers = guards
				.filter((x) => x.gp >= 20)
				.sort((a, b) => b.pts / b.gp - a.pts / a.gp)
				.slice(0, 20);
			const posCount = (xs) =>
				Object.fromEntries(
					POS.map((p) => [p, xs.filter((x) => x.pos === p).length]),
				);
			// All-League, as the game fills it (the league's own award settings)
			const { realizedAwards } = await processAwards({
				awards: g.get("awards").filter((a) => a.statRange === undefined),
				extraStatRanges: [],
				extraStats: [],
				numPlayersPerIndividualAward: 5,
				season: s,
				statOverridesByMatchup: undefined,
			});
			const all = realizedAwards.flat().find((a) => a.shortName === "ALL");
			const posOf = new Map(rows.map((x) => [x.pid, x]));
			const allTeams = all
				? all.winner.map((t) => t.map((w) => posOf.get(w.pid)?.pos ?? "?"))
				: [];
			log("SEASON", {
				seed: SEED,
				season: s,
				i,
				rotation: rot.length,
				rostered: rows.length,
				guardShare: r1((100 * guards.length) / Math.max(1, rot.length)),
				bigShare: r1(
					(100 * rot.filter((x) => BIGS.has(x.pos)).length) /
						Math.max(1, rot.length),
				),
				tallGuards78: guards.filter((x) => x.hgt >= 78).length,
				tallGuards80: guards.filter((x) => x.hgt >= 80).length,
				tallGuards78All: allGuards.filter((x) => x.hgt >= 78).length,
				guardsAll: allGuards.length,
				tallGuardShare: r1(
					(100 * guards.filter((x) => x.hgt >= 78).length) /
						Math.max(1, guards.length),
				),
				tallNonHandlers: guards.filter(
					(x) => x.hgt >= 78 && x.pss < 50 && x.drb < 50,
				).length,
				shortBigs: rot.filter((x) => BIGS.has(x.pos) && x.hgt <= 79).length,
				tallWings: rot.filter(
					(x) => ["GF", "SF", "F"].includes(x.pos) && x.hgt >= 84,
				).length,
				changed,
				returning,
				by,
				topScoringGuards: posCount(scorers),
				allLeague: allTeams,
				allLeagueCounts: posCount(allTeams.flat().map((pos) => ({ pos }))),
			});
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
			if (i === SEASONS - 1) break;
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
		}
	},
	6 * 60 * 60 * 1000,
);
