// @ts-nocheck (diagnostic script)
/* eslint-disable no-undef */
// How often a made field goal reads as an isolation in the play-by-play, next to the share the Advanced Tracking classifier calls
// isolation, and how often the late-game isolations read as such. Run with
// ISO_MEASURE=1 npx vitest --run --project basketball src/common/pbpFlavor/isoMeasure.script.test.ts (ISO_MEASURE_GAMES, default 40; ISO_MEASURE_OUT=<file>; ISO_CURVE=floor,pow tries
// other ISO_CREATOR_REALISTIC values)
import { test } from "vitest";
import { writeFileSync } from "node:fs";
import processLiveGameEvents from "../../ui/util/processLiveGameEvents.basketball.tsx";
import {
	makeLiveBoxScore,
	nodeToText,
	simulateGame,
} from "../../worker/core/GameSim.basketball/simLiveGameForTests.ts";
import {
	AdvTracker,
	ISO_CREATOR_REALISTIC,
} from "../../worker/core/GameSim.basketball/advTracking.ts";
import { PT_INDEX } from "../advStats.ts";

const ISO_TEXT =
	/isolat|clears? out|clear to one side|one-on-one|on an island|sizes up|floor empties|spaces to the corners|spread the floor for|waves everyone away|jab-steps at|go to work|empty side|iso\b/i;

const SET_WORDS =
	/pick-and-roll|Horns|backdoor|screen|post|handoff|drive-and-kick|double team|Spain|zone|switch/i;

test.runIf(process.env.ISO_MEASURE)(
	"isolation in the text vs the tracker",
	async () => {
		const N = Number(process.env.ISO_MEASURE_GAMES ?? 40);
		if (process.env.ISO_CURVE) {
			const [floor, pow] = process.env.ISO_CURVE.split(",").map(Number);
			Object.assign(ISO_CREATOR_REALISTIC, { floor, pow });
		}
		const rec = [];
		const shot0 = AdvTracker.prototype.shot;
		const done0 = AdvTracker.prototype.shotDone;
		AdvTracker.prototype.shot = function (...a) {
			const r = shot0.apply(this, a);
			rec.push({
				pt: this.cur.pt,
				pid: a[0].id,
				c: this.role(a[0]).creator,
				rp: this.realisticPlayTypes,
			});
			return r;
		};
		AdvTracker.prototype.shotDone = function (made, ...a) {
			if (rec.length > 0 && rec.at(-1).made === undefined) {
				rec.at(-1).made = made;
			}
			return done0.call(this, made, ...a);
		};
		const ISO = PT_INDEX.iso;
		let madeLines = 0;
		let isoLines = 0;
		let setLines = 0;
		let late = 0;
		let lateIso = 0;
		const samples = [];
		const lateMiss = [];
		const byPid = new Map();
		for (let seed = 1; seed <= N; seed++) {
			const start = rec.length;
			const { result, events } = await simulateGame(seed, {
				realisticPossessions: true,
				smartEndgame: true,
				advStats: true,
				realisticPlayTypes: true,
				spacingCreation: true,
			});
			const box = makeLiveBoxScore(result, seed);
			let overtimes = 0;
			let quarters = [];
			let prev = [0, 0];
			while (events.length > 0) {
				const out = processLiveGameEvents({
					events,
					boxScore: box,
					overtimes,
					quarters,
				});
				overtimes = out.overtimes;
				quarters = out.quarters;
				const sc = [box.teams[0].pts, box.teams[1].pts];
				const d0 = sc[0] - prev[0];
				const d1 = sc[1] - prev[1];
				if (
					out.text !== undefined &&
					(d0 === 2 || d0 === 3 || d1 === 2 || d1 === 3) &&
					d0 * d1 === 0
				) {
					const text = nodeToText(out.text).split("\n")[0];
					madeLines++;
					const iso = ISO_TEXT.test(text);
					if (iso) {
						isoLines++;
						if (samples.length < 25 && seed % 3 === 0) {
							samples.push(text);
						}
					} else if (SET_WORDS.test(text)) {
						setLines++;
					}
					const t = d0 > 0 ? 0 : 1;
					const margin = prev[t] - prev[1 - t];
					const tm = String(box.time ?? "9:99");
					const secs = tm.includes(":")
						? Number(tm.split(":")[0]) * 60 + Number(tm.split(":")[1])
						: Number(tm);
					const fin = quarters.length >= 4;
					if (
						fin &&
						secs <= 24 &&
						margin <= 0 &&
						margin >= -3 &&
						!/transition|break|putback|tip|alley|lob|assist|feeds|finds|dishes|AST\)|hook|backs down|block|post|drop-step|turnaround/i.test(
							text,
						)
					) {
						late++;
						if (iso) {
							lateIso++;
						} else if (lateMiss.length < 15) {
							lateMiss.push(`${tm} ${margin}: ${text}`);
						}
					}
				}
				prev = sc;
			}
			for (const r of rec.slice(start)) {
				const k = seed * 1000 + r.pid;
				const e = byPid.get(k) ?? { n: 0, iso: 0, c: r.c };
				e.n++;
				if (r.pt === ISO) {
					e.iso++;
				}
				byPid.set(k, e);
			}
		}
		AdvTracker.prototype.shot = shot0;
		AdvTracker.prototype.shotDone = done0;
		const shots = rec.length;
		const isoShots = rec.filter((r) => r.pt === ISO).length;
		const made = rec.filter((r) => r.made);
		const isoMade = made.filter((r) => r.pt === ISO).length;
		const heavy = [...byPid.values()].filter((e) => e.n >= 18);
		const hn = heavy.reduce((a, e) => a + e.n, 0);
		const hi = heavy.reduce((a, e) => a + e.iso, 0);
		// by creator rating (the classifier's 0-1 creator role), shots of player-games with 15+ shots
		const bands = [0, 0.4, 0.6, 0.75, 0.9, 1.01]
			.slice(0, -1)
			.map((lo, i, arr) => {
				const hi2 = [0.4, 0.6, 0.75, 0.9, 1.01][i];
				const es = [...byPid.values()].filter(
					(e) => e.n >= 15 && e.c >= lo && e.c < hi2,
				);
				const n = es.reduce((a, e) => a + e.n, 0);
				const k = es.reduce((a, e) => a + e.iso, 0);
				return `creator ${lo}-${hi2}: ${es.length} player-games, isolation ${((100 * k) / Math.max(1, n)).toFixed(1)}%`;
			});
		void bands;
		const pct = (a, b) => ((100 * a) / Math.max(1, b)).toFixed(1) + "%";
		writeFileSync(
			process.env.ISO_MEASURE_OUT ?? "/dev/stdout",
			[
				`games ${N}, realistic play types ${rec.filter((r) => r.rp).length}/${rec.length}`,
				`tracker: isolation ${pct(isoShots, shots)} of shots, ${pct(isoMade, made.length)} of made FGs`,
				`text: ${pct(isoLines, madeLines)} of made FG lines read as isolation (${isoLines}/${madeLines}); other named sets ${pct(setLines, madeLines)}`,
				`late-game (final period, <=24s, tie/down 1-3, unassisted half-court): ${pct(lateIso, late)} read as isolation (${lateIso}/${late})`,
				`18+ shot player-games: ${heavy.length}, isolation ${pct(hi, hn)} of their shots`,
				...bands,
				...samples.map((x) => "  | " + x),
				"late-game lines not read as isolation:",
				...lateMiss.map((x) => "  | " + x),
			].join("\n") + "\n",
		);
	},
	3_600_000,
);
