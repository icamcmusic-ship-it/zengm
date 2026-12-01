// @ts-nocheck (diagnostic script)
/* eslint-disable no-undef */
// How often the round 7 lines (content7.ts) come up per game, over simulated games: the ones read from the events alone, and with a season
// context (worker/util/pbpGameContext.ts marker 9104), a rested player and career totals near a milestone added to the init event the way
// the game sends them, and a playoff closeout game for the series line. Run with
// PBP_C7=<out file> npx vitest --run --project basketball src/common/pbpFlavor/content7Measure.script.test.ts (PBP_C7_GAMES, default 300)
import { test } from "vitest";
import { writeFileSync } from "node:fs";
import {
	describeGame,
	simulateGame,
} from "../../worker/core/GameSim.basketball/simLiveGameForTests.ts";
import { makeCareer } from "./career.ts";

test.runIf(process.env.PBP_C7)(
	"content7 frequencies",
	async () => {
		const N = Number(process.env.PBP_C7_GAMES ?? 300);
		const counts = { plain: {}, context: {}, playoffs: {} };
		const samples = {};
		for (let seed = 1; seed <= N; seed++) {
			const { events } = await simulateGame(seed, {
				realisticPossessions: true,
				realisticPlayTypes: true,
				matchupDefense: true,
				simFixes: true,
			});
			const init = events[0];
			const run = (which, initEvent, context) => {
				const { out, session } = describeGame(seed, initEvent, events, context);
				for (const c of session.c7Calls()) {
					counts[which][c.kind] = (counts[which][c.kind] ?? 0) + 1;
					const o = out.find((x) => x.idx === c.idx);
					const list = (samples[c.kind] ??= []);
					if (list.length < 4 && o?.r.note) {
						list.push(o.r.note);
					}
				}
			};
			run("plain", init);
			// the context the game sends: records (12 numbers), then the season marker; a rested player; careers near a milestone
			const ctx = structuredClone(init);
			const clinch = [seed % 6, (seed * 7) % 6];
			const hype = [(seed * 37) % 101, (seed * 53) % 101];
			ctx.boxScore[0].pbpGame = [
				40,
				30,
				2,
				8,
				30,
				0,
				38,
				32,
				-1,
				10,
				30,
				0,
				9104,
				clinch[0],
				clinch[1],
				8,
				9,
				hype[0],
				hype[1],
				0,
				4,
			];
			ctx.boxScore[seed % 2].player.at(-1).pbpRatings.rst = 1;
			for (const [i, p] of ctx.boxScore[(seed + 1) % 2].player
				.slice(0, 2)
				.entries()) {
				p.pbpCareer = makeCareer({
					gp: 400,
					gpSeason: 50,
					age: 28,
					total:
						i === 0
							? { pts: 10000 - 4 - (seed % 25) }
							: { trb: 5000 - 1 - (seed % 8) },
				});
			}
			run("context", ctx);
			// a playoff game, the home team up 3-2 in a best-of-seven, the third round of four
			const po = structuredClone(init);
			po.boxScore[0].pbpGame = [
				40, 30, 0, 8, 30, 0, 38, 32, 0, 10, 30, 0, 9102, 3, 2, 4, 0, 0, 0, 9104,
				3, 3, 0, 0, 80, 70, 3, 4,
			];
			run("playoffs", po, { playoffs: true });
		}
		const lines = [];
		for (const which of ["plain", "context", "playoffs"]) {
			lines.push(`== ${which} (${N} games)`);
			for (const [k, v] of Object.entries(counts[which]).sort(
				(a, b) => b[1] - a[1],
			)) {
				lines.push(`${k}\t${(v / N).toFixed(3)} per game\t(${v})`);
			}
		}
		lines.push("== samples");
		for (const [k, v] of Object.entries(samples)) {
			for (const s of v) {
				lines.push(`${k}\t${s}`);
			}
		}
		writeFileSync(process.env.PBP_C7, lines.join("\n") + "\n");
	},
	3_600_000,
);
