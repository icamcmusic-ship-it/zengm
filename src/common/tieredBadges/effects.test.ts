// The badge popup's effect text (effects.ts) matches the game sim's numbers (tieredBadgesSim.ts)
import { assert, test } from "vitest";
import {
	BADGE_CAL as SIM_CAL,
	BADGE_SIM,
	type BadgeShotType,
	SIT_CUT,
	SIT_HEAVY,
	SIT_LATE_CLOCK,
	SIT_MISMATCH,
	SIT_TRANSITION,
	shotMakeEffect,
	TIER_SCALE as SIM_TIER_SCALE,
} from "../../worker/core/GameSim.basketball/tieredBadgesSim.ts";
import {
	BADGE_CAL,
	BADGE_EFFECTS,
	TIER_SCALE,
	badgeNetEffect,
	formatBadgeEffect,
} from "./effects.ts";
import {
	TIERED_BADGES,
	TIERED_BADGES_BY_KEY,
	TIERED_BADGE_INDEX,
} from "./definitions.ts";

test("the sim uses the shared tier scale and calibration (one constant each)", () => {
	assert.strictEqual(SIM_TIER_SCALE, TIER_SCALE);
	assert.strictEqual(SIM_CAL, BADGE_CAL);
});

test("every effect's size comes from BADGE_SIM", () => {
	const sim = BADGE_SIM as Record<string, number>;
	// Effects whose number is a different BADGE_SIM key, or a share of one (turnovers and Challenger: the mean over the 5 on the floor)
	const expected: Record<string, number[]> = {
		putbackBoss: [sim.putbackBoss!, sim.putbackBossOrb!, sim.rebWeight!],
		rimProtector: [sim.rimProtector!, sim.rimProtectorBlk!],
		boxoutBeast: [sim.boxoutBeast!, sim.rebWeight!],
		reboundChaser: [sim.reboundChaser!, sim.rebWeight!],
		handles: [(0.5 * sim.ballSecurity!) / 5],
		ballSecurity: [sim.ballSecurity! / 5],
		unpluckable: [sim.unpluckable! / 5],
		challenger: [sim.challenger! / 5],
		bailOut: [sim.bailOut! / 5],
		needleThreader: [sim.needleThreader! / 5],
		// (per 10% of fatigue)
		relentless: [sim.relentless! * 0.1],
	};
	// Every badge has an effect
	for (const key of Object.keys(TIERED_BADGES_BY_KEY)) {
		assert.isDefined(BADGE_EFFECTS[key], key);
	}
	for (const [key, effects] of Object.entries(BADGE_EFFECTS)) {
		assert.isDefined(TIERED_BADGES_BY_KEY[key], key);
		const sizes = expected[key] ?? [sim[key]!];
		assert.strictEqual(effects.length, sizes.length, key);
		effects.forEach((e, i) => {
			assert.closeTo(e.size, sizes[i]!, 1e-9, `${key} ${i}`);
			if (e.cal !== undefined) {
				assert.isDefined(BADGE_CAL[e.cal], `${key} ${i}`);
			}
		});
	}
});

test("net of the league calibration", () => {
	// Points: the raw effect minus the event's calibration
	const cs = BADGE_EFFECTS.catchShoot![0]!;
	assert.closeTo(badgeNetEffect(cs, 4), 0.012 - BADGE_CAL.threePointer, 1e-12);
	assert.closeTo(
		badgeNetEffect(cs, 2),
		0.012 * TIER_SCALE[2] - BADGE_CAL.threePointer,
		1e-12,
	);
	// A defensive (minus) effect
	const clamps = BADGE_EFFECTS.clamps![0]!;
	assert.closeTo(
		badgeNetEffect(clamps, 4),
		-0.02 - BADGE_CAL.threePointer,
		1e-12,
	);
	// Relative: divided by the event's mean multiplier
	const glove = BADGE_EFFECTS.glove![0]!;
	assert.closeTo(badgeNetEffect(glove, 4), 1.06 / BADGE_CAL.stl - 1, 1e-12);
	// An offensive rebound effect: the sim calibrates the defensive rebound, its complement
	const pbOrb = BADGE_EFFECTS.putbackBoss![1]!;
	assert.closeTo(badgeNetEffect(pbOrb, 4), 0.012 + BADGE_CAL.drb, 1e-12);
	// A pick weight: not re-centered
	const ws = BADGE_EFFECTS.whistleProof![0]!;
	assert.closeTo(badgeNetEffect(ws, 4), -0.3, 1e-12);
});

test("formatting", () => {
	assert.strictEqual(
		formatBadgeEffect(BADGE_EFFECTS.catchShoot![0]!, 4),
		`+${(100 * (0.012 - BADGE_CAL.threePointer)).toFixed(1)} percentage points`,
	);
	assert.strictEqual(
		formatBadgeEffect(BADGE_EFFECTS.glove![0]!, 1),
		`+${Math.round(100 * ((1 + 0.06 * 0.3) / BADGE_CAL.stl - 1))}%`,
	);
	assert.strictEqual(
		formatBadgeEffect(BADGE_EFFECTS.whistleProof![0]!, 4),
		"−30%",
	);
});

test("the fourth set's shot effects apply only in their situation", () => {
	const n = TIERED_BADGES.length;
	// A Hall of Fame holder of one badge
	const holder = (key: string) => {
		const bt: number[] = new Array(n).fill(0);
		bt[TIERED_BADGE_INDEX[key]!] = 4;
		return { bt };
	};
	const none = { bt: new Array(n).fill(0) as number[] };
	const floor = [none, none, none, none, none];
	type P = { bt: number[] };
	const fx = (
		type: BadgeShotType,
		shooter: P,
		o: {
			passer?: P;
			defender?: P;
			offense?: P[];
			defense?: P[];
			selfCreated?: boolean;
			situation?: number;
			fatigue?: number;
		} = {},
	) =>
		shotMakeEffect(
			type,
			shooter,
			o.passer,
			o.defender,
			o.defense ?? floor,
			o.offense ?? floor,
			o.selfCreated ?? false,
			o.situation ?? 0,
			o.fatigue ?? 1,
		);
	const k = BADGE_SIM;
	// Transition Threat: at the rim in transition only
	assert.closeTo(
		fx("atRim", holder("transitionThreat"), { situation: SIT_TRANSITION }),
		k.transitionThreat,
		1e-12,
	);
	assert.strictEqual(fx("atRim", holder("transitionThreat")), 0);
	// Steady Hand: late in the shot clock, not on putbacks
	assert.closeTo(
		fx("midRange", holder("steadyHand"), { situation: SIT_LATE_CLOCK }),
		k.steadyHand,
		1e-12,
	);
	assert.strictEqual(
		fx("putBack", holder("steadyHand"), { situation: SIT_LATE_CLOCK }),
		0,
	);
	// Shot Creator: self-created mid-range only
	assert.closeTo(
		fx("midRange", holder("shotCreator"), { selfCreated: true }),
		k.shotCreator,
		1e-12,
	);
	assert.strictEqual(
		fx("midRange", holder("shotCreator"), { passer: none }),
		0,
	);
	// Lob City Passer: assisted shots at the rim
	assert.closeTo(
		fx("atRim", none, { passer: holder("lobCityPasser") }),
		k.lobCityPasser,
		1e-12,
	);
	// Off-Ball Pest: his man's assisted jumpers; Pick Dodger: his man's pull-ups
	assert.closeTo(
		fx("threePointer", none, {
			passer: none,
			defender: holder("offBallPest"),
		}),
		-k.offBallPest,
		1e-12,
	);
	assert.closeTo(
		fx("threePointer", none, {
			selfCreated: true,
			defender: holder("pickDodger"),
		}),
		-k.pickDodger,
		1e-12,
	);
	// Floor General / Coach on the Floor: the best on the floor, every shot
	assert.closeTo(
		fx("lowPost", none, {
			offense: [holder("floorGeneral"), none, none, none, none],
		}),
		k.floorGeneral,
		1e-12,
	);
	assert.closeTo(
		fx("putBack", none, {
			defense: [none, holder("coachOnTheFloor"), none, none, none],
		}),
		-k.coachOnTheFloor,
		1e-12,
	);
	// Relentless: in proportion to his fatigue
	assert.closeTo(
		fx("atRim", holder("relentless"), { fatigue: 0.9 }),
		k.relentless * 0.1,
		1e-12,
	);
	assert.strictEqual(fx("atRim", holder("relentless")), 0);
	// Tip-In Specialist: on putbacks too
	assert.closeTo(
		fx("putBack", holder("tipInSpecialist")),
		k.tipInSpecialist,
		1e-12,
	);
});

test("the fifth set's shot effects apply only in their situation", () => {
	const n = TIERED_BADGES.length;
	const holder = (key: string) => {
		const bt: number[] = new Array(n).fill(0);
		bt[TIERED_BADGE_INDEX[key]!] = 4;
		return { bt };
	};
	const none = { bt: new Array(n).fill(0) as number[] };
	const floor = [none, none, none, none, none];
	type P = { bt: number[] };
	const fx = (
		type: BadgeShotType,
		shooter: P,
		o: {
			passer?: P;
			defender?: P;
			offense?: P[];
			defense?: P[];
			selfCreated?: boolean;
			situation?: number;
			clutch?: number;
		} = {},
	) =>
		shotMakeEffect(
			type,
			shooter,
			o.passer,
			o.defender,
			o.defense ?? floor,
			o.offense ?? floor,
			o.selfCreated ?? false,
			o.situation ?? 0,
			1,
			o.clutch ?? 0,
		);
	const k = BADGE_SIM;
	// Roll Finisher: assisted finishes at the rim, not cuts; Backdoor Cutter: cuts only
	const roll = holder("rollFinisher");
	assert.closeTo(fx("atRim", roll, { passer: none }), k.rollFinisher, 1e-12);
	assert.strictEqual(fx("atRim", roll), 0);
	assert.strictEqual(
		fx("atRim", roll, { passer: none, situation: SIT_CUT }),
		0,
	);
	const cut = holder("backdoorCutter");
	assert.closeTo(
		fx("atRim", cut, { passer: none, situation: SIT_CUT }),
		k.backdoorCutter,
		1e-12,
	);
	assert.strictEqual(fx("atRim", cut, { passer: none }), 0);
	// Difficult Shots: heavily contested shots, not putbacks
	const diff = holder("difficultShots");
	assert.closeTo(
		fx("midRange", diff, { situation: SIT_HEAVY }),
		k.difficultShots,
		1e-12,
	);
	assert.strictEqual(fx("midRange", diff), 0);
	assert.strictEqual(fx("putBack", diff, { situation: SIT_HEAVY }), 0);
	// Mismatch Expert: only with a mismatch in his favor
	const mm = holder("mismatchExpert");
	assert.closeTo(
		fx("lowPost", mm, { situation: SIT_MISMATCH }),
		k.mismatchExpert,
		1e-12,
	);
	assert.strictEqual(fx("lowPost", mm), 0);
	// Trailer: threes in transition only
	const tr = holder("trailer");
	assert.closeTo(
		fx("threePointer", tr, { situation: SIT_TRANSITION }),
		k.trailer,
		1e-12,
	);
	assert.strictEqual(fx("threePointer", tr), 0);
	assert.strictEqual(fx("atRim", tr, { situation: SIT_TRANSITION }), 0);
	// Handoff Hub: the passer of a shot the shooter created himself
	const ho = holder("handoffHub");
	assert.closeTo(
		fx("midRange", none, { passer: ho, selfCreated: true }),
		k.handoffHub,
		1e-12,
	);
	assert.strictEqual(fx("midRange", none, { passer: ho }), 0);
	// Gravity: a teammate's drives and post-ups, never his own, never jumpers
	const grav = holder("gravity");
	const withGrav = [grav, none, none, none, none];
	assert.closeTo(fx("atRim", none, { offense: withGrav }), k.gravity, 1e-12);
	assert.closeTo(fx("lowPost", none, { offense: withGrav }), k.gravity, 1e-12);
	assert.strictEqual(fx("atRim", grav, { offense: withGrav }), 0);
	assert.strictEqual(fx("threePointer", none, { offense: withGrav }), 0);
	// Clutch Stopper: his man, by the clutch weight
	const cs = holder("clutchStopper");
	assert.closeTo(
		fx("threePointer", none, { defender: cs, clutch: 0.5 }),
		-0.5 * k.clutchStopper,
		1e-12,
	);
	assert.strictEqual(fx("threePointer", none, { defender: cs }), 0);
});
