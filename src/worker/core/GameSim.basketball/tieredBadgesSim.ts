// 2K Badges in the game sim (the twoKBadges League Extra, "2K Badge Effects in Sim"; the badges themselves are always on, see
// docs/native-features.md, 2K Badges). Only a player's earned badges (at most MAX_BADGES) count. Small, bounded effects on top of the
// stock synergy: each badge moves one kind of event a little (a make probability, a block, a rebound, a free throw, a steal), scaled
// by tier (Hall of Fame = the full effect), and a shot's total badge effect is capped. Each effect is then centered by a league
// calibration constant (BADGE_CAL, measured with threeGradient.script.test.ts and BADGE_DIAG over many leagues) so league averages
// stay the same: since tiers are league percentiles, the average badge effect per event is the same in every league. Off (or no player
// with badges): nothing here is used, no random numbers are drawn either way.
import {
	TIERED_BADGES,
	TIERED_BADGE_INDEX,
} from "../../../common/tieredBadges/definitions.ts";
import { BADGE_CAL, TIER_SCALE } from "../../../common/tieredBadges/effects.ts";

// The tier scale and the league calibration live with the popup's effect texts (common/tieredBadges/effects.ts), so the UI can show
// the effects net of calibration; re-exported here for the sim and its scripts
export { BADGE_CAL, TIER_SCALE };

const I = TIERED_BADGE_INDEX as Record<string, number>;
export const BI = {
	acrobat: I.acrobat!,
	posterizer: I.posterizer!,
	postControl: I.postControl!,
	fearlessFinisher: I.fearlessFinisher!,
	riseUp: I.riseUp!,
	putbackBoss: I.putbackBoss!,
	catchShoot: I.catchShoot!,
	deadeye: I.deadeye!,
	limitlessRange: I.limitlessRange!,
	midRangeMaestro: I.midRangeMaestro!,
	freeThrowAce: I.freeThrowAce!,
	dimer: I.dimer!,
	handles: I.handles!,
	ballSecurity: I.ballSecurity!,
	rimProtector: I.rimProtector!,
	glove: I.glove!,
	clamps: I.clamps!,
	postLockdown: I.postLockdown!,
	boxoutBeast: I.boxoutBeast!,
	reboundChaser: I.reboundChaser!,
	// The second set
	hookSpecialist: I.hookSpecialist!,
	floatGame: I.floatGame!,
	giantSlayer: I.giantSlayer!,
	spotUpSniper: I.spotUpSniper!,
	cornerSpecialist: I.cornerSpecialist!,
	agent3: I.agent3!,
	tipInSpecialist: I.tipInSpecialist!,
	setShotSpecialist: I.setShotSpecialist!,
	unpluckable: I.unpluckable!,
	interceptor: I.interceptor!,
	challenger: I.challenger!,
	anchor: I.anchor!,
	hustleRebounder: I.hustleRebounder!,
	// The third set (badges that had no sim effect)
	chargeTaker: I.chargeTaker!,
	whistleProof: I.whistleProof!,
	clutchGene: I.clutchGene!,
	ironLungs: I.ironLungs!,
	workhorse: I.workhorse!,
	worm: I.worm!,
	paintPatroller: I.paintPatroller!,
	// The fourth set (the rest: every badge now has an effect)
	layupMixmaster: I.layupMixmaster!,
	slithery: I.slithery!,
	masher: I.masher!,
	transitionThreat: I.transitionThreat!,
	pickAndPop: I.pickAndPop!,
	spaceCreator: I.spaceCreator!,
	shotCreator: I.shotCreator!,
	bailOut: I.bailOut!,
	ankleBreaker: I.ankleBreaker!,
	needleThreader: I.needleThreader!,
	floorGeneral: I.floorGeneral!,
	lobCityPasser: I.lobCityPasser!,
	postPlaymaker: I.postPlaymaker!,
	quickFirstStep: I.quickFirstStep!,
	pickDodger: I.pickDodger!,
	offBallPest: I.offBallPest!,
	switchblade: I.switchblade!,
	outletPasser: I.outletPasser!,
	pogoStick: I.pogoStick!,
	brickWall: I.brickWall!,
	fastTwitch: I.fastTwitch!,
	lateralQuickness: I.lateralQuickness!,
	bulldozer: I.bulldozer!,
	pterodactyl: I.pterodactyl!,
	relentless: I.relentless!,
	steadyHand: I.steadyHand!,
	coachOnTheFloor: I.coachOnTheFloor!,
	bigStage: I.bigStage!,
	// The fifth set (situations no badge read)
	rollFinisher: I.rollFinisher!,
	backdoorCutter: I.backdoorCutter!,
	postSpin: I.postSpin!,
	mismatchExpert: I.mismatchExpert!,
	bodyControl: I.bodyControl!,
	difficultShots: I.difficultShots!,
	trailer: I.trailer!,
	ripThrough: I.ripThrough!,
	handoffHub: I.handoffHub!,
	gravity: I.gravity!,
	clutchStopper: I.clutchStopper!,
	chaseDown: I.chaseDown!,
	menace: I.menace!,
	verticality: I.verticality!,
	transitionStopper: I.transitionStopper!,
	looseBallHound: I.looseBallHound!,
	ironMan: I.ironMan!,
	iceWater: I.iceWater!,
};

// Effects at Hall of Fame tier (make probability points unless noted)
export const BADGE_SIM = {
	// Assisted threes
	catchShoot: 0.012,
	// Self-created threes and mid-range jumpers
	deadeye: 0.01,
	// Every three
	limitlessRange: 0.003,
	midRangeMaestro: 0.015,
	// At the rim (finesse) / at the rim (power)
	acrobat: 0.014,
	posterizer: 0.012,
	postControl: 0.022,
	// Putbacks and tip-ins
	putbackBoss: 0.03,
	riseUp: 0.012,
	// The passer of an assisted shot
	dimer: 0.012,
	// His defender on a jumper (or, without matchups, the defense's average)
	clamps: 0.02,
	// The best rim protector on the floor, on shots at the rim and putbacks
	rimProtector: 0.016,
	// Post-ups
	postLockdown: 0.02,
	// Free throw probability
	freeThrowAce: 0.025,
	// Relative: and-one chance at the rim
	fearlessFinisher: 0.2,
	// Relative: block chance on shots at the rim, in the post and putbacks (best rim protector on the floor)
	rimProtectorBlk: 0.12,
	// Defensive rebound probability: the defense's best Boxout Beast / Rebound Chaser against the offense's best Putback Boss / Rebound
	// Chaser
	boxoutBeast: 0.012,
	reboundChaser: 0.006,
	putbackBossOrb: 0.012,
	// Relative: who gets a rebound (pick weight)
	rebWeight: 0.25,
	// Relative: steal chance (the defense's best Glove) and turnovers (the offense's ball handlers' Handles and Ball Security, mean
	// of the floor)
	glove: 0.06,
	ballSecurity: 0.05,
	// The second set (smaller: most players with one of these also have one of the above)
	// Post-ups (jump hooks)
	hookSpecialist: 0.012,
	// At the rim: floaters and runners / a small finisher
	floatGame: 0.008,
	giantSlayer: 0.01,
	// Assisted mid-range jumpers
	spotUpSniper: 0.012,
	// Assisted threes
	cornerSpecialist: 0.006,
	// Every three
	agent3: 0.004,
	// Putbacks and tip-ins (it was tip-ins only, +0.02, and so never applied: see shotMakeEffect)
	tipInSpecialist: 0.012,
	// Free throw probability
	setShotSpecialist: 0.012,
	// Relative: turnovers (mean of the floor) and steals (best on the floor)
	unpluckable: 0.03,
	interceptor: 0.05,
	// The defense's average on jumpers
	challenger: 0.008,
	// The best Anchor on the floor, on shots at the rim
	anchor: 0.006,
	// Defensive rebound probability: the offense's best Hustle Rebounder
	hustleRebounder: 0.006,
	// The third set
	// Relative: the chance that a drive or post-up by the man he guards is an offensive foul (a charge he draws)
	chargeTaker: 0.25,
	// Relative: who commits a defensive foul (pick weight, fewer: only who, not how many)
	whistleProof: 0.3,
	// His make probability in clutch time (scaled by the clutch weight of the moment, playerTraits clutchSituationWeight). 0.01 and inside
	// the cap (was 0.02 outside it): it reads the clutch trait, whose own clutch-time make bonus already pays for it (ratings audit T4)
	clutchGene: 0.01,
	// Relative: his energy drain on the court (fewer)
	ironLungs: 0.06,
	workhorse: 0.04,
	// Relative: who gets an offensive rebound (pick weight)
	worm: 0.2,
	// Relative: who gets a block, and who is the name dunked on at the rim (pick weight)
	paintPatroller: 0.25,
	// The fourth set (the rest; small and mostly in narrow situations: most holders already have one of the above)
	// At the rim: his unassisted, self-created finishes
	layupMixmaster: 0.01,
	// Relative: the block chance on his shots inside (fewer)
	slithery: 0.15,
	// At the rim and post-ups
	masher: 0.008,
	// At the rim in transition
	transitionThreat: 0.025,
	// Assisted jumpers (threes and mid-range)
	pickAndPop: 0.008,
	// Self-created threes (half on mid-range)
	spaceCreator: 0.008,
	// Self-created mid-range jumpers
	shotCreator: 0.012,
	// Relative: turnovers (mean of the floor, fewer)
	bailOut: 0.03,
	// His unassisted, self-created shots of every kind (not putbacks)
	ankleBreaker: 0.006,
	// Relative: the opponents' steal chance (mean of the offense's floor, fewer)
	needleThreader: 0.05,
	// His team's make chance on every shot (the offense's best on the floor)
	floorGeneral: 0.004,
	// The passer of an assisted shot at the rim (lobs)
	lobCityPasser: 0.015,
	// The passer of an assisted jumper (kick-outs)
	postPlaymaker: 0.008,
	// Relative: his shooting fouls drawn on missed shots at the rim
	quickFirstStep: 0.15,
	// His defender: unassisted (off the screen) jumpers / assisted jumpers (or, without matchups, the defense's average)
	pickDodger: 0.012,
	offBallPest: 0.012,
	// His defender: every shot (or the defense's average)
	switchblade: 0.005,
	// Relative: his team's transition chance after a defensive rebound (the best on the floor)
	outletPasser: 0.2,
	// Relative: who gets a rebound, both ends (pick weight)
	pogoStick: 0.15,
	// Relative: the opponents' energy drain on the court (the best Brick Wall on the floor)
	brickWall: 0.04,
	// Putbacks and tip-ins
	fastTwitch: 0.012,
	// His defender: unassisted, self-created shots at the rim (drives), or the defense's average
	lateralQuickness: 0.012,
	// Relative: and-one chance at the rim
	bulldozer: 0.12,
	// Relative: block chance on every shot (the defense's best on the floor)
	pterodactyl: 0.06,
	// His make probability per unit of fatigue (1 - the shot's fatigue factor): he gets back part of the fatigue penalty
	relentless: 0.15,
	// His make probability late in the shot clock (shotClockLate seconds or less left; not putbacks)
	steadyHand: 0.015,
	shotClockLate: 6,
	// The opponents' make chance on every shot (the defense's best on the floor)
	coachOnTheFloor: 0.004,
	// His make probability in playoff games (not in the cap, centered like Clutch Gene)
	bigStage: 0.012,
	// The fifth set: each in a situation the sim models that no other badge reads (a holder of one mostly holds others, so small)
	// His assisted finishes at the rim that are not cuts (the roll, the lob: with Shot Zones off, every assisted finish)
	rollFinisher: 0.012,
	// His cuts (Shot Zones' cut sub-zone, so only with Shot Zones on)
	backdoorCutter: 0.02,
	// Relative: his shooting fouls drawn on missed post-ups
	postSpin: 0.2,
	// His make on post-ups against a smaller man and on his own drives past a slower one (Matchup Defense's size and speed mismatches)
	mismatchExpert: 0.015,
	// Relative: the chance his drives and post-ups end in a charge (fewer)
	bodyControl: 0.3,
	// His make on heavily contested shots (Game flow's contest levels)
	difficultShots: 0.02,
	// His threes in transition
	trailer: 0.02,
	// Relative: his shooting fouls drawn on missed jumpers
	ripThrough: 0.2,
	// The passer of an assisted shot the shooter created himself (the handoff or re-screen into his drive or pull-up)
	handoffHub: 0.012,
	// His teammates' make on drives and post-ups (the best Gravity among the four others on the floor)
	gravity: 0.006,
	// His man's make in clutch time (times the clutch weight, like Clutch Gene; or, without matchups, the defense's average)
	clutchStopper: 0.015,
	// Relative: the block chance on every shot in transition (the defense's best on the floor)
	chaseDown: 0.25,
	// Relative: the opponents' turnovers (the defense's best on the floor; with the offense's turnover badges and traits, within
	// TOV_STACK_CAP)
	menace: 0.04,
	// Relative: the opponents' shooting fouls on missed shots at the rim and their and-ones (the defense's best on the floor, fewer)
	verticality: 0.12,
	// Relative: the opponents' fast-break chance after their defensive rebound (the best on the floor of the team that missed, fewer)
	transitionStopper: 0.15,
	// A blocked ball still in play: his team's chance to recover it (the best on the floor, either end)
	looseBallHound: 0.04,
	// Relative: his injury rate in games (fewer)
	ironMan: 0.25,
	// His free throw probability in clutch time (times the clutch weight)
	iceWater: 0.03,
	// A shot's total badge make effect is at most this, either way
	cap: 0.045,
	// A shot's player traits plus badges make effect (his form, shot discipline, clutch, big game, competitiveness, screens, and every
	// badge) is at most this, either way: a perfect-trait star with Clutch Gene in a playoff clutch possession stacked up to +0.24
	// (ratings audit T4)
	traitBadgeCap: 0.08,
};

// Diagnostics: sums and counts of the raw effects (calibration)
export const BADGE_DIAG = {
	on: false,
	sum: {} as Record<string, number>,
	n: {} as Record<string, number>,
};
export const badgeDiag = (key: string, x: number) => {
	BADGE_DIAG.sum[key] = (BADGE_DIAG.sum[key] ?? 0) + x;
	BADGE_DIAG.n[key] = (BADGE_DIAG.n[key] ?? 0) + 1;
};

type WithTiers = { bt?: readonly number[] };

// Diagnostics: the net badge make effect (after calibration) on the shots of each badge's holders, by shot type ("h:<badge>:<type>")
export const badgeHolderDiag = (key: string, p: WithTiers, net: number) => {
	if (!p.bt) {
		return;
	}
	for (let i = 0; i < p.bt.length; i++) {
		if (p.bt[i]! > 0) {
			badgeDiag(`h:${TIERED_BADGES[i]!.key}:${key}`, net);
		}
	}
};

/** His effect scale for a badge (0 without it). */
export const tierScale = (p: WithTiers | undefined, i: number) =>
	p?.bt ? TIER_SCALE[p.bt[i]! as 0] : 0;

/** The best scale for a badge among some players. */
export const maxScale = (players: readonly WithTiers[], i: number) => {
	let best = 0;
	for (const p of players) {
		const s = tierScale(p, i);
		if (s > best) {
			best = s;
		}
	}
	return best;
};

/** The best scale for a badge among some players other than one (his teammates on the floor). */
export const maxOtherScale = (
	players: readonly WithTiers[],
	other: WithTiers,
	i: number,
) => {
	let best = 0;
	for (const p of players) {
		if (p !== other) {
			const s = tierScale(p, i);
			if (s > best) {
				best = s;
			}
		}
	}
	return best;
};

/** The mean scale for a badge among some players. */
export const meanScale = (players: readonly WithTiers[], i: number) => {
	if (players.length === 0) {
		return 0;
	}
	let sum = 0;
	for (const p of players) {
		sum += tierScale(p, i);
	}
	return sum / players.length;
};

// A shot's situation for shotMakeEffect (bits)
export const SIT_TRANSITION = 1;
export const SIT_LATE_CLOCK = 2;
// (the fifth set) A cut (Shot Zones), a heavily contested shot (Game flow), a size or speed mismatch in his favor (Matchup Defense)
export const SIT_CUT = 4;
export const SIT_HEAVY = 8;
export const SIT_MISMATCH = 16;

export type BadgeShotType =
	| "threePointer"
	| "midRange"
	| "atRim"
	| "lowPost"
	| "putBack"
	| "tipIn";

/**
 * The raw badge effect on a shot's make probability (before calibration), capped. shooter, passer (assisted), defender (his man, if
 * matchups are on), the defense and the offense on the floor, whether he created it himself, its situation (SIT_* bits) and his
 * fatigue factor on the shot (1 = fresh), and the clutch weight of the moment (Clutch Gene, 0 outside clutch time). No allocations:
 * called once per shot.
 */
export const shotMakeEffect = (
	type: BadgeShotType,
	shooter: WithTiers,
	passer: WithTiers | undefined,
	defender: WithTiers | undefined,
	defense: readonly WithTiers[],
	offense: readonly WithTiers[],
	selfCreated: boolean,
	situation: number,
	fatigue: number,
	clutchWeight = 0,
) => {
	const k = BADGE_SIM;
	// Unassisted and his own creation (the pull-up, the drive)
	const own = passer === undefined && selfCreated;
	const jumper = type === "threePointer" || type === "midRange";
	let x = 0;
	if (type === "threePointer") {
		x += k.limitlessRange * tierScale(shooter, BI.limitlessRange);
		if (situation & SIT_TRANSITION) {
			x += k.trailer * tierScale(shooter, BI.trailer);
		}
		x += k.agent3 * tierScale(shooter, BI.agent3);
		x += passer
			? k.catchShoot * tierScale(shooter, BI.catchShoot) +
				k.cornerSpecialist * tierScale(shooter, BI.cornerSpecialist) +
				k.pickAndPop * tierScale(shooter, BI.pickAndPop)
			: selfCreated
				? k.deadeye * tierScale(shooter, BI.deadeye) +
					k.spaceCreator * tierScale(shooter, BI.spaceCreator)
				: 0;
	} else if (type === "midRange") {
		x += k.midRangeMaestro * tierScale(shooter, BI.midRangeMaestro);
		if (passer) {
			x += k.spotUpSniper * tierScale(shooter, BI.spotUpSniper);
			x += k.pickAndPop * tierScale(shooter, BI.pickAndPop);
		} else if (selfCreated) {
			x += k.deadeye * 0.5 * tierScale(shooter, BI.deadeye);
			x += k.spaceCreator * 0.5 * tierScale(shooter, BI.spaceCreator);
			x += k.shotCreator * tierScale(shooter, BI.shotCreator);
		}
	} else if (type === "atRim") {
		x += k.acrobat * tierScale(shooter, BI.acrobat);
		x += k.posterizer * tierScale(shooter, BI.posterizer);
		x += k.floatGame * tierScale(shooter, BI.floatGame);
		x += k.giantSlayer * tierScale(shooter, BI.giantSlayer);
		x += k.masher * tierScale(shooter, BI.masher);
		if (own) {
			x += k.layupMixmaster * tierScale(shooter, BI.layupMixmaster);
			x -=
				k.lateralQuickness *
				(defender
					? tierScale(defender, BI.lateralQuickness)
					: meanScale(defense, BI.lateralQuickness));
		}
		if (situation & SIT_TRANSITION) {
			x += k.transitionThreat * tierScale(shooter, BI.transitionThreat);
		}
		if (situation & SIT_CUT) {
			x += k.backdoorCutter * tierScale(shooter, BI.backdoorCutter);
		} else if (passer) {
			x += k.rollFinisher * tierScale(shooter, BI.rollFinisher);
		}
		x += k.gravity * maxOtherScale(offense, shooter, BI.gravity);
		x -= k.rimProtector * maxScale(defense, BI.rimProtector);
		x -= k.anchor * maxScale(defense, BI.anchor);
	} else if (type === "lowPost") {
		x += k.postControl * tierScale(shooter, BI.postControl);
		x += k.hookSpecialist * tierScale(shooter, BI.hookSpecialist);
		x += k.masher * tierScale(shooter, BI.masher);
		x += k.gravity * maxOtherScale(offense, shooter, BI.gravity);
		x -=
			k.postLockdown *
			(defender
				? tierScale(defender, BI.postLockdown)
				: maxScale(defense, BI.postLockdown) * 0.5);
	} else {
		// Putbacks and tip-ins
		x += k.putbackBoss * tierScale(shooter, BI.putbackBoss);
		x += k.riseUp * tierScale(shooter, BI.riseUp);
		x += k.fastTwitch * tierScale(shooter, BI.fastTwitch);
		// (on putbacks too: a tip-in proper, "tipIn", is only the out-of-bounds tip play, which no badge changes, so before this it never
		// applied)
		x += k.tipInSpecialist * tierScale(shooter, BI.tipInSpecialist);
		x -= k.rimProtector * maxScale(defense, BI.rimProtector);
	}
	if (jumper) {
		x -=
			k.clamps *
			(defender
				? tierScale(defender, BI.clamps)
				: meanScale(defense, BI.clamps));
		x -= k.challenger * meanScale(defense, BI.challenger);
		// Off the catch (denied) / off his own pull-up (the screen navigated)
		if (passer) {
			x -=
				k.offBallPest *
				(defender
					? tierScale(defender, BI.offBallPest)
					: meanScale(defense, BI.offBallPest));
		} else if (selfCreated) {
			x -=
				k.pickDodger *
				(defender
					? tierScale(defender, BI.pickDodger)
					: meanScale(defense, BI.pickDodger));
		}
	}
	if (type !== "putBack" && type !== "tipIn") {
		if (own) {
			x += k.ankleBreaker * tierScale(shooter, BI.ankleBreaker);
		}
		if (situation & SIT_LATE_CLOCK) {
			x += k.steadyHand * tierScale(shooter, BI.steadyHand);
		}
		if (situation & SIT_HEAVY) {
			x += k.difficultShots * tierScale(shooter, BI.difficultShots);
		}
		if (situation & SIT_MISMATCH) {
			x += k.mismatchExpert * tierScale(shooter, BI.mismatchExpert);
		}
	}
	x -=
		k.switchblade *
		(defender
			? tierScale(defender, BI.switchblade)
			: meanScale(defense, BI.switchblade));
	x += k.floorGeneral * maxScale(offense, BI.floorGeneral);
	x -= k.coachOnTheFloor * maxScale(defense, BI.coachOnTheFloor);
	if (fatigue < 1) {
		x += k.relentless * (1 - fatigue) * tierScale(shooter, BI.relentless);
	}
	if (clutchWeight > 0) {
		x += clutchWeight * clutchRaw(shooter, defender, defense);
	}
	if (passer) {
		x += k.dimer * tierScale(passer, BI.dimer);
		// (a pass into a shot he created himself: the handoff, the re-screen)
		if (selfCreated) {
			x += k.handoffHub * tierScale(passer, BI.handoffHub);
		}
		if (type === "atRim") {
			x += k.lobCityPasser * tierScale(passer, BI.lobCityPasser);
		} else if (jumper) {
			x += k.postPlaymaker * tierScale(passer, BI.postPlaymaker);
		}
	}
	return x > k.cap ? k.cap : x < -k.cap ? -k.cap : x;
};

/**
 * The raw clutch-time make effect of a shot before the clutch weight: the shooter's Clutch Gene minus his man's Clutch Stopper (or,
 * without matchups, the defense's average). Its league mean per clutch shot is BADGE_CAL.clutch.
 */
export const clutchRaw = (
	shooter: WithTiers,
	defender: WithTiers | undefined,
	defense: readonly WithTiers[],
) =>
	BADGE_SIM.clutchGene * tierScale(shooter, BI.clutchGene) -
	BADGE_SIM.clutchStopper *
		(defender
			? tierScale(defender, BI.clutchStopper)
			: meanScale(defense, BI.clutchStopper));

export const calKey = (type: BadgeShotType) =>
	type === "tipIn" ? "putBack" : type;
