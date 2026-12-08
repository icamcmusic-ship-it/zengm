// @ts-nocheck
/* eslint-disable */
// Archetype review 2082 (League 1): the measurements behind docs/archetype-formulas.md §16, on generated leagues read as the
// game reads them. Each league is a new league (new-league defaults: Expanded Ratings, Sub-Ratings, traits) stored over
// several seasons with stickiness (storeArchetype, last season's label passed on), players developed a year between
// seasons. Per season: the label distribution, the most common labels, how many are bare position words, kept labels
// (31+ against younger), tentative labels (stored confidence under LOW_CONF), 2-Way share, and every lint contradiction.
// In the last season the league then plays ARCH_AUDIT_GAMES games in the game sim, and each kind of label word is checked
// against what its holders do: the stat per 36 minutes as a z within his position group (guards, wings, bigs), for
// players with ARCH_AUDIT_MIN+ minutes (the skill -> production check: a word's holders should average +0.5 z or more).
//   RUN_ARCH_AUDIT=out.json ARCH_AUDIT_SEEDS=1,2,3 ARCH_AUDIT_SEASONS=4 ARCH_AUDIT_GAMES=450 \
//     npx vitest --run --project basketball src/worker/core/player/archetypeAudit.script.test.ts
import "fake-indexeddb/auto";
import { writeFileSync } from "node:fs";
import { test } from "vitest";
import { LEAGUE_DATABASE_VERSION, PLAYER } from "../../../common/constants.ts";
import { defaultGameAttributes } from "../../../common/defaultGameAttributes.ts";
import { makeSeededRandom } from "../../../common/random.ts";
import { last } from "../../../common/utils.ts";
import { idb } from "../../db/index.ts";
import { league, player, team } from "../index.ts";
import { getDefaultSettings } from "../../views/newLeague.ts";
import { g, helpers } from "../../util/index.ts";
import GameSim from "../GameSim.basketball/index.ts";
import loadTeams from "../game/loadTeams.ts";
import {
	archetypeTraits,
	getLeagueNorms,
	ratingsForArchetype,
	storeArchetype,
} from "./archetype.ts";
import { archetypeById } from "../../../common/archetypes/index.ts";
import { labelContradictions } from "../../../common/archetypes/v2/lint.ts";
import { currentEntry } from "../../../common/archetypes/helpers.ts";
import { sub } from "../../../common/archetypes/v2/nouns.ts";

const OUT = process.env.RUN_ARCH_AUDIT;
const SEEDS = (process.env.ARCH_AUDIT_SEEDS ?? "1,2,3").split(",").map(Number);
const SEASONS = Number(process.env.ARCH_AUDIT_SEASONS ?? 4);
const GAMES = Number(process.env.ARCH_AUDIT_GAMES ?? 450);
const MIN_MIN = Number(process.env.ARCH_AUDIT_MIN ?? 300);
const LOW_CONF = 35;
const STATS = [
	"min",
	"fga",
	"tpa",
	"fta",
	"orb",
	"drb",
	"ast",
	"stl",
	"blk",
	"fgaAtRim",
	"fgaLowPost",
	"fgaMidRange",
];
// Each kind of word and the stat its holders should produce
const WORD_STATS: [string, RegExp, (s: any) => number][] = [
	[
		"3PT",
		/3PT|Sniper|(?<!Mid-Range |Elbow |Rebounding )Shooter|Sharpshoot|Spacer|Stretch|3 & D|3-and-D|Pick-and-Pop|Deadeye|Shooting(?! Big)/,
		(s) => s.tpa,
	],
	[
		"rebounding",
		/Glass|Rebound|Board|Crash|Paint Enforcer|Boxout|Interior Force/,
		(s) => s.orb + s.drb,
	],
	[
		"passing",
		/Playmak|Passer|\bPoint\b|Hub|Connector|Engine|Table Setter|Visionary|Floor General|Lead Guard|Dimer/,
		(s) => s.ast,
	],
	["post", /Post(?![ -]Defend)|Back-to-Basket|Hook-Shot/, (s) => s.fgaLowPost],
	[
		"mid-range",
		/Mid-Range|Pull-Up Artist|Elbow|Shotmaker|Maestro|Jump Shooter/,
		(s) => s.fgaMidRange,
	],
	[
		"finishing",
		/Finish|Slash|Lob|And-One|Driver|Dunk|Rim Run|Rim-Run|Paint Scorer|Rim Rocker/,
		(s) => s.fgaAtRim,
	],
	[
		"steals",
		/Ball Hawk|Ball-Hawk|Interceptor|Pest|Havoc|Pick-Pocket/,
		(s) => s.stl,
	],
	[
		"rim protection",
		/Rim Protector|Rim-Protect|Shot Blocker|Shot-Block|Anchor|Protector|Pogo|Shot-Eras/,
		(s) => s.blk,
	],
	["foul drawing", /Foul|And-One|FT Merchant|Free-Throw/, (s) => s.fta],
	["2-Way", /2-Way|Two-Way/, (s) => s.stl + s.blk],
	[
		"creation",
		/Handler|Creator|Shot-Creat|\bIso\b|Shifty|Shot Hunter|Bucket/,
		(s) => s.fga + s.ast,
	],
];
const GROUP = {
	PG: "guard",
	G: "guard",
	SG: "guard",
	GF: "wing",
	SF: "wing",
	F: "wing",
	PF: "big",
	FC: "big",
	C: "big",
};
const POS_ONLY = /^(Guard|Wing|Forward|Big)$/;

test.skipIf(!OUT)(
	"archetype audit 2082 measurements",
	async () => {
		const report = { seasons: [], production: [] };
		const prodRows = [];
		for (const seed of SEEDS) {
			Math.random = makeSeededRandom(seed);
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
					lid: 200 + seed,
					name: `audit ${seed}`,
					setLeagueCreationStatus: () => {},
					settings: getDefaultSettings() as any,
					shuffleRosters: false,
					startingSeasonFromInput: "2025",
					teamsFromInput: helpers.addPopRank(helpers.getTeamsDefault()),
					tid: 0,
				},
			);
			await league.loadGameAttributes();
			for (let s = 0; s < SEASONS; s++) {
				const players = await idb.cache.players.indexGetAll("playersByTid", [
					PLAYER.FREE_AGENT,
					Infinity,
				]);
				if (s > 0) {
					g.setWithoutSavingToDB("season", g.get("season") + 1);
					for (const p of players) {
						player.addRatingsRow(p);
						await player.develop(p, 1);
						await player.updateValues(p);
					}
				}
				const norms = await getLeagueNorms(true);
				const counts = {};
				const st = {
					n: 0,
					kept: 0,
					keptOld: 0,
					old: 0,
					keptYoung: 0,
					young: 0,
					tentative: 0,
					twoWay: 0,
					posOnly: 0,
					posEnd: 0,
					ballHandler: 0,
					stopperLowPdef: 0,
					stoppers: 0,
					sniperLowTp: 0,
					staleAthletic: 0,
					twoWayLowPdef: 0,
					// the ExportPlayers2 (2050) review's checks
					rebounder: 0,
					generic: 0,
					barePoint: 0,
					mobilityLowFeet: 0,
					hawkLowStl: 0,
					hawks: 0,
					defLowPdef: 0,
					twoWayLowRating: 0,
					wingOnBig: 0,
					twoGuardOnPG: 0,
					catalog: 0,
					vetStopper: 0,
					posCounts: {},
				};
				const bad = [];
				const ex = {};
				for (const p of players) {
					storeArchetype(p, norms);
					const e = currentEntry(p.archetypes);
					const name = e ? archetypeById(e.id)?.name : undefined;
					if (!name) continue;
					const row = last(p.ratings);
					const age = g.get("season") - p.born.year;
					counts[name] = (counts[name] ?? 0) + 1;
					st.n++;
					const kept = e.why?.variant === "kept from last season";
					if (kept) st.kept++;
					if (s > 0) {
						if (age >= 31) {
							st.old++;
							if (kept) st.keptOld++;
						} else {
							st.young++;
							if (kept) st.keptYoung++;
						}
					}
					if (e.conf !== undefined && e.conf < LOW_CONF) st.tentative++;
					if (process.env.ARCH_AUDIT_DUMP)
						(report.dump ??= []).push({
							seed,
							s,
							name,
							conf: e.conf,
							age,
							ovr: row.ovr,
							pos: row.pos,
							why: e.why,
						});
					if (/2-Way|Two-Way/.test(name)) st.twoWay++;
					if (POS_ONLY.test(name)) st.posOnly++;
					if (name === "Ball Handler")
						(st.ballHandler++,
							(ex.ballHandler ??= []).push(
								`${row.pos} ${row.ovr} ${JSON.stringify(e.why?.skills)} ${JSON.stringify(e.why?.pct)} ${e.why?.runnerUp?.name}`,
							));
					if (/ (Guard|Wing|Forward|Big)$/.test(name)) st.posEnd++;
					const rr = ratingsForArchetype(p);
					const pdef = rr.pdef ?? rr.diq;
					if (/Stopper|Point-of-Attack/.test(name)) {
						st.stoppers++;
						if (pdef < 60) st.stopperLowPdef++;
					}
					if (/Sniper/.test(name) && rr.tp < 85) st.sniperLowTp++;
					st.posCounts[row.pos] = (st.posCounts[row.pos] ?? 0) + 1;
					if (name === "Rebounder")
						(st.rebounder++,
							(ex.rebounder ??= []).push(
								`${row.pos} ${row.ovr} ${JSON.stringify(e.why?.skills)} ${JSON.stringify(e.why?.pct)} ${e.why?.runnerUp?.name}`,
							));
					if (
						/Swiss-Army|Glue Forward|Glue Big|Jack-Of-All|Raw Athlete/.test(
							name,
						)
					)
						st.generic++;
					if (name === "Point") st.barePoint++;
					if (name === "Veteran Stopper") st.vetStopper++;
					const feet = Math.max(
						sub(rr, "lat") ?? rr.spd,
						sub(rr, "sls") ?? rr.spd,
					);
					if (
						/Switch|Roaming|Roamer|Stopper|Hawk|Cutter|Attacker|Rim-Running|Rim Runner/.test(
							name,
						) &&
						feet < 40
					)
						st.mobilityLowFeet++;
					if (/Hawk|Interceptor|Pick-Pocket/.test(name)) {
						st.hawks++;
						if ((sub(rr, "stl") ?? rr.diq) < 65) st.hawkLowStl++;
					}
					if (
						GROUP[row.pos] !== "big" &&
						/(?<!Post-|Help |Post )Defend|Defensive|Stopper|Lockdown|3 & D|3-and-D|Switchable|Pest|Hawk/.test(
							name,
						) &&
						pdef < 60
					)
						(st.defLowPdef++,
							(ex.defLowPdef ??= []).push(`${name} ${row.pos} pdef ${pdef}`));
					if (
						/2-Way|Two-Way/.test(name) &&
						(GROUP[row.pos] === "big" ? (rr.idef ?? rr.diq) : pdef) < 70
					)
						st.twoWayLowRating++;
					if (/\bWing\b/.test(name) && GROUP[row.pos] === "big") st.wingOnBig++;
					if (/Two Guard/.test(name) && row.pos === "PG") st.twoGuardOnPG++;
					if (
						/^(Limitless Sniper|Complete Shooter|Table Setter|Two-Way Post Anchor|Board Eater)$/.test(
							name,
						)
					)
						st.catalog++;
					if (
						/Downhill|Cutter|\bRoll|Lob|Rim Rocker|Rim-Rocking|Rim Runner|Rim-Running|Relocation|Movement/.test(
							name,
						) &&
						rr.spd < 50 &&
						rr.jmp < 50
					)
						st.staleAthletic++;
					if (
						/2-Way|Two-Way/.test(name) &&
						GROUP[row.pos] !== "big" &&
						pdef < 65
					)
						st.twoWayLowPdef++;
					const probs = labelContradictions({
						name,
						r: ratingsForArchetype(p),
						pos: row.pos,
						rq: norms.nq,
						shownTraits: archetypeTraits(p, row.season),
					});
					if (probs.length > 0) {
						bad.push(
							`${name} (${row.pos}, ovr ${row.ovr}): ${probs.join("; ")}`,
						);
					}
					if (s === SEASONS - 1 && p.tid >= 0) {
						prodRows.push({
							seed,
							pid: p.pid,
							pos: row.pos,
							group: GROUP[row.pos],
							name,
							sure: e.conf === undefined || e.conf >= LOW_CONF,
							conf: e.conf,
							ovr: row.ovr,
							r: ratingsForArchetype(p),
							st: Object.fromEntries(STATS.map((k) => [k, 0])),
						});
					}
				}
				const top = Object.entries(counts)
					.sort((a, b) => b[1] - a[1])
					.slice(0, 12);
				report.seasons.push({
					seed,
					season: s,
					...st,
					distinct: Object.keys(counts).length,
					lint: bad.length,
					lintEx: bad.slice(0, 20),
					ex,
					top,
					counts,
				});
				console.log(
					seed,
					s,
					JSON.stringify(st),
					"distinct",
					Object.keys(counts).length,
					"lint",
					bad.length,
					top.slice(0, 5),
				);
			}
			// (the last season's team rows: the seasons above only moved the season number)
			for (const t of await idb.cache.teams.getAll()) {
				const prev = await idb.cache.teamSeasons.indexGet(
					"teamSeasonsByTidSeason",
					[t.tid, g.get("season") - 1],
				);
				if (
					!(await idb.cache.teamSeasons.indexGet("teamSeasonsByTidSeason", [
						t.tid,
						g.get("season"),
					]))
				) {
					await idb.cache.teamSeasons.add(team.genSeasonRow(t, prev));
					await idb.cache.teamStats.add(team.genStatsRow(t.tid));
				}
			}
			// the last season played: GAMES games, each team about 2 GAMES / 30
			const byPid = new Map(
				prodRows.filter((x) => x.seed === seed).map((x) => [x.pid, x]),
			);
			const tids = [
				...new Set(
					(
						await idb.cache.players.indexGetAll("playersByTid", [0, Infinity])
					).map((p) => p.tid),
				),
			].sort((a, b) => a - b);
			const nt = tids.length;
			for (let i = 0; i < GAMES; i++) {
				const a = tids[i % nt];
				const b = tids[((i % nt) + 1 + (Math.floor(i / nt) % (nt - 1))) % nt];
				const teams = await loadTeams([a, b], {});
				const pair = i % 2 === 0 ? [teams[a], teams[b]] : [teams[b], teams[a]];
				const sim = new GameSim({
					gid: seed * 100000 + i,
					teams: pair,
					baseInjuryRate: 0,
					doPlayByPlay: false,
					homeCourtFactor: 1,
					allStarGame: false,
					neutralSite: false,
				});
				const res = sim.run();
				for (const ti of [0, 1]) {
					for (const pl of res.team[ti].player) {
						const row = byPid.get(pl.id);
						if (!row) continue;
						for (const k of STATS) row.st[k] += pl.stat[k] ?? 0;
					}
				}
			}
			console.log("games done", seed);
		}
		// production: per 36 minutes, z within position group
		const used = prodRows.filter((x) => x.st.min >= MIN_MIN);
		for (const [kind, re, f] of WORD_STATS) {
			const zs = [];
			const zsSure = [];
			const zsGood = [];
			for (const grp of ["guard", "wing", "big"]) {
				const rows = used.filter((x) => x.group === grp);
				const vals = rows.map((x) => (36 * f(x.st)) / x.st.min);
				const m = vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length);
				const sd =
					Math.sqrt(
						vals.reduce((a, b) => a + (b - m) ** 2, 0) /
							Math.max(1, vals.length - 1),
					) || 1;
				rows.forEach((x, i) => {
					if (re.test(x.name)) {
						zs.push((vals[i] - m) / sd);
						if (x.sure) zsSure.push((vals[i] - m) / sd);
						if ((x.conf ?? 0) >= 55) zsGood.push((vals[i] - m) / sd);
					}
				});
			}
			const mean = zs.reduce((a, b) => a + b, 0) / Math.max(1, zs.length);
			report.production.push({
				kind,
				holders: zs.length,
				meanZ: Math.round(mean * 100) / 100,
				aboveHalf: Math.round(
					(100 * zs.filter((z) => z >= 0.5).length) / Math.max(1, zs.length),
				),
				aboveMedian: Math.round(
					(100 * zs.filter((z) => z > 0).length) / Math.max(1, zs.length),
				),
				sureHolders: zsSure.length,
				goodHolders: zsGood.length,
				goodMeanZ:
					Math.round(
						(100 * zsGood.reduce((a, b) => a + b, 0)) /
							Math.max(1, zsGood.length),
					) / 100,
				sureMeanZ:
					Math.round(
						(100 * zsSure.reduce((a, b) => a + b, 0)) /
							Math.max(1, zsSure.length),
					) / 100,
			});
		}
		report.playersWithMinutes = used.length;
		if (process.env.ARCH_AUDIT_DUMP) report.prodRows = used;
		console.log(JSON.stringify(report.production));
		writeFileSync(OUT, JSON.stringify(report, null, 1));
	},
	6_000_000,
);
