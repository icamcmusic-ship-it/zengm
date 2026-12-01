// @ts-nocheck (diagnostic script)
/* eslint-disable no-undef */
// Like lineFreq.script.test.ts, with the kind of event each sentence came from (the event type; "<type>:note" for the quieter second line),
// for the variant inventory of docs/pbp-ideas.md (round 7): distinct sentences and within-game repeats by kind. Output: game seed, kind,
// sentence, tab separated, names, teams and numbers normalized (P, T, #). Run with
// PBP_INV=<out file> npx vitest --run --project basketball src/common/pbpFlavor/inventory.script.test.ts (PBP_INV_GAMES, default 300)
import { test } from "vitest";
import { writeFileSync } from "node:fs";
import processLiveGameEvents from "../../ui/util/processLiveGameEvents.basketball.tsx";
import {
	makeLiveBoxScore,
	nodeToText,
	simulateGame,
} from "../../worker/core/GameSim.basketball/simLiveGameForTests.ts";

const esc = (s) => s.replace(/[$()*+.?[\\\]^{|}]/g, String.raw`\$&`);

test.runIf(process.env.PBP_INV)(
	"variant inventory",
	async () => {
		const N = Number(process.env.PBP_INV_GAMES ?? 300);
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
					const type = o.event?.type ?? "?";
					const lines = nodeToText(o.text)
						.replace(re, "P")
						.replace(/\b(Celtics|Mavericks|Boston|Dallas)\b/g, "T")
						.replace(/\d+(\.\d+)?/g, "#")
						.split("\n");
					for (const [i, line] of lines.entries()) {
						const kind =
							i === lines.length - 1 && i > 0 ? `${type}:note` : type;
						for (const s of line.split(/(?<=[!.?])\s+(?=[A-Z])/)) {
							out.push(`${seed}\t${kind}\t${s}`);
						}
					}
				}
			}
		}
		writeFileSync(process.env.PBP_INV, out.join("\n") + "\n");
	},
	3_600_000,
);
