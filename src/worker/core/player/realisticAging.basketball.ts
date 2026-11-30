import type { RatingKey } from "../../../common/types.basketball.ts";

// Realistic Aging (realisticAging setting): the realized mean yearly change of every rating by age (rating points a year, before coaching,
// traits and the random spread around it). developSeason.basketball.ts turns a target into each rating's age modifier, allowing for the
// base change's noise mean and each rating's random scale (uniform 0.4-1.4, mean 0.9), and rounds the result stochastically, so the
// league's mean change at an age is about the target (where a rating's change limits clip it, e.g. free throws' and shooting's -3 in the
// early-mid 30s, it realizes up to ~0.3 less steeply, as it always did; measured by src/test/ovrFit/aging.script.test.ts and the progression audit,
// docs/audit-progression.md). See docs/native-features.md.
//
// Until progression audit item 2 (2026-11) the targets were "before the floor": every rating was floored after its change, which cost
// ~0.5 a rating a year, so the realized changes were ~0.4 below the table (skills +0.1 at 26-28 for a +0.4 target). The tables were
// re-centred on the old realized changes (ages 29+ unchanged in expectation) and reshaped at 23-28: 23-25 still grow (the old 23->24
// cliff came from endurance's and IQ's young growth stopping at once), skills really grow +0.4 at 26-28 and athleticism fades from 26 a
// little at a time, so ovr peaks at 26-27.
//
// Shape, from NBA aging research: basketball IQ and free throws keep improving into the late 20s (peak ~28-31), shooting holds into the
// early 30s, speed and jumping start a gentle decline in the late 20s that gets steeper after 32 (a little steeper for big men), strength
// holds until ~30, endurance until ~30.

type Target = {
	// Ages 19 to 40 (19-22 are placeholders: those ages use the stock formulas, see STOCK_UNTIL)
	byAge: readonly number[];
	// Extra realized yearly change after 30 for a center's height, scaled from 0 at a wing's
	bigExtra?: number;
};

// Young players develop like before (draft prospects and random players are generated with this too, so draft classes don't change)
export const STOCK_UNTIL = 22;

// [last age, value] steps from 19 to 40
const steps = (...pieces: [number, number][]) => {
	const out: number[] = [];
	for (let age = 19; age <= 40; age++) {
		out.push(
			pieces.find(([maxAge]) => age <= maxAge)?.[1] ?? pieces.at(-1)![1],
		);
	}
	return out;
};

// 35-38 include the veteran ease (a little less decline, so useful veterans stay at a role player's level a few seasons longer, like the
// NBA's 36-39 year olds)
const shooting = steps(
	[24, 0.4],
	[25, 0.3],
	[28, 0.4],
	[31, -0.65],
	[33, -1.85],
	[34, -2],
	[35, -1.3],
	[37, -2],
	[38, -2.4],
	[40, -2.9],
);
const iq = steps(
	[23, 1.3],
	[24, 0.7],
	[25, 0.4],
	[26, 0.3],
	[27, 0.15],
	[28, 0.1],
	[29, -0.15],
	[31, -1],
	[33, -1.85],
	[34, -2],
	[35, -1.3],
	[37, -2],
	[38, -2.4],
	[40, -2.9],
);
const skill = steps(
	[24, 0.4],
	[25, 0.3],
	[28, 0.4],
	[31, -1],
	[33, -1.85],
	[34, -1.75],
	[35, -1.65],
	[37, -1.5],
	[38, -1.8],
	[40, -2.4],
);

export const REALISTIC_AGING_TARGETS: Record<
	Exclude<RatingKey, "hgt">,
	Target
> = {
	stre: {
		byAge: steps(
			[25, 0.3],
			[26, 0.2],
			[27, 0],
			[28, -0.4],
			[30, -1],
			[32, -2.25],
			[33, -3.1],
			[34, -2.9],
			[35, -3.1],
			[37, -2.9],
			[38, -3.3],
			[40, -3.8],
		),
	},
	// Speed and jumping: their change limits ([-12, 2]) clip young players' big gains but not their drops, so their 23-25 entries sit
	// ~0.6-0.8 above the realized change (about 0 at 23-25)
	spd: {
		byAge: steps(
			[25, 0.6],
			[26, -0.2],
			[27, -0.5],
			[28, -1.3],
			[29, -2.25],
			[31, -3.45],
			[33, -4.5],
			[34, -5.2],
			[35, -4.4],
			[37, -4.3],
			[38, -4.6],
			[40, -5.2],
		),
		bigExtra: -0.65,
	},
	jmp: {
		byAge: steps(
			[24, 0.6],
			[25, 0.3],
			[26, -0.5],
			[27, -1],
			[28, -1.6],
			[29, -2.45],
			[31, -3.65],
			[33, -4.6],
			[34, -5.4],
			[35, -4.7],
			[37, -4.5],
			[38, -4.9],
			[40, -5.4],
		),
		bigExtra: -0.65,
	},
	endu: {
		// Endurance's young growth (stock: +4.5 a year to 23) tapers off over 23-26 instead of stopping at 24
		byAge: steps(
			[23, 2.3],
			[24, 1],
			[25, 0.3],
			[26, 0.2],
			[27, 0],
			[28, -0.2],
			[29, -0.45],
			[30, -1.1],
			[33, -2.7],
			[34, -3.3],
			[35, -2.6],
			[37, -3.3],
			[38, -3.6],
			[40, -4.2],
		),
	},
	ins: { byAge: shooting },
	dnk: {
		byAge: steps(
			[24, 0.4],
			[25, 0.3],
			[26, 0.3],
			[27, 0.2],
			[28, 0],
			[29, -1.15],
			[31, -2.15],
			[33, -2.9],
			[34, -3.4],
			[35, -2.6],
			[37, -2.5],
			[38, -2.8],
			[40, -3.4],
		),
	},
	ft: {
		byAge: steps(
			[24, 0.4],
			[25, 0.3],
			[26, 0.4],
			[28, 0.3],
			[29, -0.1],
			[31, -0.85],
			[34, -1.45],
			[35, -1.2],
			[37, -1],
			[38, -1.4],
			[40, -1.9],
		),
	},
	fg: { byAge: shooting },
	tp: { byAge: shooting },
	oiq: { byAge: iq },
	diq: { byAge: iq },
	drb: { byAge: skill },
	pss: { byAge: skill },
	reb: {
		byAge: steps(
			[23, 0.4],
			[24, 0.3],
			[25, 0.2],
			[26, 0.2],
			[27, 0],
			[28, -0.1],
			[29, -0.4],
			[31, -0.9],
			[34, -1.45],
			[35, -1.2],
			[37, -1],
			[38, -1.4],
			[40, -1.9],
		),
	},
};

// Tuning knobs for the realized-target conversion (developSeason.basketball.ts). Mean of each rating's random scale uniform(0.4, 1.4)
export const RATING_SCALE_MEAN = 0.9;
