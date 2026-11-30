import { assert, test } from "vitest";
import { blockText, rebText } from "./phrases.ts";
import { Rng } from "./rng.ts";
import { RATING_KEYS, type FPlayer, type Ratings } from "./types.ts";

// Content round 6: flashy wordings weighted by ratings (never for a player below the bar), and a block by the shooter's own defender never
// worded as help-side

const ratings = (v: number, over: Partial<Ratings> = {}): Ratings => {
	const R: any = {};
	for (const k of RATING_KEYS) {
		R[k] = v;
	}
	return { ...R, ...over };
};
const player = (R: Ratings, pos = "C"): FPlayer => ({
	pid: 1,
	name: "Joe Smith",
	pos,
	t: 0,
	R,
});

const SKY =
	/skies|high-points|one hand|climbs the ladder|plucks it at the peak|rises above the rim|out-jumps|over the pack|goes up over everyone|vacuums|swallows|rips down/;

test("sky-high rebounds: never for a weak leaper, sometimes for a great one, plain lines most of the time", () => {
	const lo = player(ratings(35));
	const hi = player(ratings(85));
	let nLo = 0;
	let nHi = 0;
	const N = 4000;
	for (let i = 0; i < N; i++) {
		const off = i % 3 === 0;
		if (SKY.test(rebText(new Rng(7, i), lo, off, false, false, undefined))) {
			nLo += 1;
		}
		if (SKY.test(rebText(new Rng(7, i), hi, off, false, false, undefined))) {
			nHi += 1;
		}
	}
	assert.strictEqual(nLo, 0);
	assert.isAbove(nHi / N, 0.03);
	assert.isBelow(nHi / N, 0.3);
});

test("a block by the shooter's own defender is never help-side; a help block often is", () => {
	const b = player(ratings(70));
	const HELP = /help|weak side|rotates|comes across|back line/;
	let onBall = 0;
	let help = 0;
	for (let i = 0; i < 2000; i++) {
		if (HELP.test(blockText(new Rng(3, i), b, false, false, { help: false }))) {
			onBall += 1;
		}
		if (HELP.test(blockText(new Rng(3, i), b, false, false, { help: true }))) {
			help += 1;
		}
	}
	assert.strictEqual(onBall, 0);
	assert.isAbove(help, 400);
});
