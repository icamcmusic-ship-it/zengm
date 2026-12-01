// @ts-nocheck (diagnostic script)
/* eslint-disable no-undef */
// How often the flashy wordings come up for players who have the ratings for them and for players who don't, over simulated games: for each
// kind, the share of the plays it could word (made rim shots for a poster, assisted baskets for a no-look pass, made threes for a logo three,
// blocks for a chase-down, rebounds for a sky-high one) by the rating that gates it, high (65+) vs low (<50). Run with
// PBP_RARE=<out file> npx vitest --run --project basketball src/common/pbpFlavor/rareMeasure.script.test.ts (PBP_RARE_GAMES, default 300)
import { test } from "vitest";
import { writeFileSync } from "node:fs";
import {
	describeGame,
	simulateGame,
} from "../../worker/core/GameSim.basketball/simLiveGameForTests.ts";

const KINDS = [
	{
		k: "poster",
		re: /posteriz|dunks all over|on \S+.*'s head|in the face of|climbs over|tomahawks it home right over/,
		of: (e) => /^fgAtRim/.test(e.type),
		who: (e) => e.pid,
		r: (R) => Math.min(R.dnk, R.jmp),
	},
	{
		k: "flair dunk (windmill/360/between the legs/behind the back)",
		re: /windmill|360|between the legs for the dunk|behind the back in midair/,
		of: (e) => /^fgAtRim/.test(e.type),
		who: (e) => e.pid,
		r: (R) => Math.min(R.dnk, R.jmp),
	},
	// (round 7: the alley-oop, the and-one finished through the contact, the full-court outlet, the windmill on its own)
	{
		k: "alley-oop",
		re: /alley-oop/,
		of: (e) => /^fgAtRim/.test(e.type) && typeof e.pidAst === "number",
		who: (e) => e.pid,
		r: (R) => R.jmp,
	},
	{
		k: "and-one through contact (hang/twist/double-pump)",
		re: /hangs in the air, absorbs|twists through the contact|double-pumps through the foul/,
		of: (e) => /^fgAtRimAndOne/.test(e.type),
		who: (e) => e.pid,
		r: (R) => Math.min(R.drb, Math.max(R.jmp, R.spd)),
	},
	{
		k: "windmill",
		re: /windmill/,
		of: (e) => /^fgAtRim/.test(e.type),
		who: (e) => e.pid,
		r: (R) => Math.min(R.dnk, R.jmp),
	},
	{
		k: "full-court outlet",
		re: /baseball pass|three-quarter-court outlet|length of the floor|full-court strike|covers the whole floor/,
		of: (e) => typeof e.pidAst === "number",
		who: (e) => e.pidAst,
		r: (R) => R.pss,
	},
	{
		k: "no-look / behind-the-back pass",
		re: /no-look|behind-the-back|behind-the-head|wraparound/,
		of: (e) => typeof e.pidAst === "number",
		who: (e) => e.pidAst,
		r: (R) => R.pss,
	},
	{
		k: "logo / 30+ foot three",
		re: /logo|30 feet|35 feet|way downtown|30-footer/,
		of: (e) => /^tp/.test(e.type),
		who: (e) => e.pid,
		r: (R) => R.tp,
	},
	{
		k: "ankle-breaker",
		re: /ankles|stumbles to the floor/,
		of: (e) => /^fg|^tp/.test(e.type),
		who: (e) => e.pid,
		r: (R) => R.drb,
	},
	{
		k: "chase-down block",
		re: /chase-down|from behind|runs him down|tracks him down/,
		of: (e) => /^blk/.test(e.type),
		who: (e) => e.pid,
		r: (R) => Math.min(R.spd, R.jmp),
		next: true,
	},
	{
		k: "sky-high rebound",
		re: /skies|high-points|climbs the ladder|plucks it at the peak|rises above the rim|out-jumps|over the pack/,
		of: (e) => e.type === "drb" || e.type === "orb",
		who: (e) => e.pid,
		r: (R) => R.jmp,
	},
];

test.runIf(process.env.PBP_RARE)(
	"rare lines by skill",
	async () => {
		const N = Number(process.env.PBP_RARE_GAMES ?? 300);
		const acc = KINDS.map(() => ({ hi: [0, 0], lo: [0, 0] }));
		for (let seed = 1; seed <= N; seed++) {
			const { events } = await simulateGame(seed, {
				realisticPossessions: true,
				realisticPlayTypes: true,
				matchupDefense: true,
				simFixes: true,
			});
			const R = new Map();
			for (const t of events[0].boxScore) {
				for (const p of t.player) {
					R.set(p.id, p.pbpRatings);
				}
			}
			const { out } = describeGame(seed, events[0], events);
			const byIdx = new Map(out.map((o) => [o.idx, o]));
			// (the event behind each worded line, in the same order describeGame counts them)
			let idx = 0;
			const evs = [];
			for (const e of events) {
				if (e.type === "init" || e.type === "stat") {
					continue;
				}
				idx += 1;
				evs.push([idx, e]);
			}
			for (const [i, [idx2, e]] of evs.entries()) {
				for (const [j, K] of KINDS.entries()) {
					if (!K.of(e)) {
						continue;
					}
					const pid = K.who(e);
					const rr = R.get(pid);
					if (!rr) {
						continue;
					}
					const v = K.r(rr);
					const g = v >= 65 ? "hi" : v < 50 ? "lo" : undefined;
					if (!g) {
						continue;
					}
					// a block is worded on the miss that follows it
					let o = byIdx.get(idx2);
					if (K.next) {
						o = undefined;
						for (let x = i; x < Math.min(evs.length, i + 3); x++) {
							o ??= byIdx.get(evs[x][0]);
						}
					}
					const text = o?.r.text ?? "";
					acc[j][g][1] += 1;
					if (K.re.test(text)) {
						acc[j][g][0] += 1;
					}
				}
			}
		}
		const pct = ([a, b]) =>
			b === 0 ? "n/a" : `${((100 * a) / b).toFixed(2)}% (${a}/${b})`;
		writeFileSync(
			process.env.PBP_RARE,
			KINDS.map(
				(K, j) => `${K.k}\thigh: ${pct(acc[j].hi)}\tlow: ${pct(acc[j].lo)}`,
			).join("\n") + "\n",
		);
	},
	3_600_000,
);
