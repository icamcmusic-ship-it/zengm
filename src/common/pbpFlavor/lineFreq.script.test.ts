// @ts-nocheck (diagnostic script)
/* eslint-disable no-undef */
// Dumps every play-by-play line of simulated games with names, teams and numbers normalized (P, T, #), one sentence per line after the game seed and a tab, so the most
// repeated sentences can be counted (sort | uniq -c | sort -rn). Run with
// PBP_FREQ=<out file> npx vitest --run --project basketball src/common/pbpFlavor/lineFreq.script.test.ts (PBP_FREQ_GAMES, default 100)
import { test } from "vitest";
import { writeFileSync } from "node:fs";
import processLiveGameEvents from "../../ui/util/processLiveGameEvents.basketball.tsx";
import {
	makeLiveBoxScore,
	nodeToText,
	simulateGame,
} from "../../worker/core/GameSim.basketball/simLiveGameForTests.ts";

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

test.runIf(process.env.PBP_FREQ)(
	"line frequencies",
	async () => {
		const N = Number(process.env.PBP_FREQ_GAMES ?? 100);
		const out = [];
		for (let seed = 1; seed <= N; seed++) {
			const { result, events } = await simulateGame(seed, {
				realisticPossessions: true,
				smartEndgame: true,
				advStats: true,
				realisticPlayTypes: true,
				spacingCreation: true,
				matchupDefense: true,
			});
			const box = makeLiveBoxScore(result, seed);
			const parts = new Set();
			for (const t of box.teams) {
				for (const p of t.players) {
					const w = p.name.split(" ");
					for (let i = 0; i < w.length; i++) {
						parts.add(w.slice(i).join(" "));
					}
					parts.add(w[0]);
				}
			}
			const sorted = [...parts]
				.filter((x) => x.length > 2)
				.sort((a, b) => b.length - a.length);
			const re = new RegExp(`(${sorted.map(esc).join("|")})('s|')?`, "g");
			let overtimes = 0;
			let quarters = [];
			while (events.length > 0) {
				const o = processLiveGameEvents({
					events,
					boxScore: box,
					overtimes,
					quarters,
				});
				overtimes = o.overtimes;
				quarters = o.quarters;
				if (o.text !== undefined) {
					const all = nodeToText(o.text)
						.replace(re, "P")
						.replace(/\b(Celtics|Mavericks|Boston|Dallas)\b/g, "T")
						.replace(/\d+(\.\d+)?/g, "#");
					for (const line of all.split("\n")) {
						for (const s of line.split(/(?<=[.!?])\s+(?=[A-Z])/)) {
							out.push(`${seed}\t${s}`);
						}
					}
				}
			}
		}
		writeFileSync(process.env.PBP_FREQ, out.join("\n") + "\n");
	},
	3_600_000,
);
