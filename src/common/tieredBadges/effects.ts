// 2K Badges: what each badge does in the game sim, in plain words, for the badge popup (ui/components/SkillsBlock.tsx). The numbers are
// the Hall of Fame tier effects of GameSim.basketball/tieredBadgesSim.ts (BADGE_SIM), scaled per tier by TIER_SCALE; effects.test.ts
// checks they match. Every badge has an entry (the last 28 since the fourth set, the fifth set's 18 from the start; compute.ts simRelevant still puts badges with an entry
// first within a tier when the cap and the limit of 6 choose, which now ties for all of them).
// The tier scale and the league calibration (BADGE_CAL) are defined here, once, and used by the sim, so the popup can show each
// effect net of the calibration (badgeNetEffect).

// Effect scale of a tier: Bronze ... Legend (Hall of Fame = 1). The sim's (tieredBadgesSim.ts imports it)
export const TIER_SCALE = [0, 0.3, 0.55, 0.8, 1, 1.15] as const;

// League calibration of the sim (subtracted from every event, or divided out of a relative one, see tieredBadgesSim.ts). Measured: the
// mean raw effect per event, pooled over new random leagues with the 2026 preset (threeGradient.script.test.ts with BADGE_DIAG;
// all re-measured with the fifth set wired: seeds 1-8, 1 season each, pooled by events; Big Stage over every shot, as a stand-in for
// playoff shots, since the script plays regular seasons). The fifth set moved most of them: its own effects (Roll Finisher, Gravity,
// Backdoor Cutter at the rim; Trailer and Difficult Shots on jumpers; Menace on turnovers; Verticality on fouls drawn; Body Control on
// charges; Transition Stopper on fast breaks; Clutch Stopper on clutch shots), and 18 more badges competing for the 6 slots and the
// badge points, so the older badges are held a little less often
export const BADGE_CAL = {
	threePointer: 0.001,
	midRange: 0.0008,
	atRim: 0.0011,
	lowPost: 0.0016,
	putBack: 0.0007,
	ft: 0.0011,
	blk: 1.0144,
	drb: -0.0003,
	stl: 1.0081,
	tov: 1.001,
	andOne: 1.0002,
	// Relative: offensive foul chance on drives and post-ups (Charge Taker, the defender; Body Control, the driver)
	offFoul: 0.9995,
	// Relative: energy drain on the court per player-minute update (Iron Lungs, Workhorse)
	energy: 1.0016,
	// Clutch make effect (Clutch Gene, minus his man's Clutch Stopper), per clutch-time shot, before the clutch weight (halved with the
	// effect, ratings audit T4; the two cancel on average since the fifth set)
	clutch: 0,
	// Relative: the shooting foul on a missed shot at the rim (Quick First Step; the defense's Verticality)
	foulDrawn: 0.9953,
	// Relative: the transition chance after a defensive rebound (Outlet Passer, the rebounding team's best on the floor; the other team's
	// Transition Stopper)
	transition: 1.003,
	// Big Stage make effect, per shot (measured over every shot, as a stand-in for playoff shots)
	bigStage: 0.0004,
	// (the fifth set) Relative: the shooting foul on a missed post-up (Post Spin Technician) and on a missed jumper (Rip Through)
	foulPost: 1.0031,
	foulJumper: 1.0029,
	// Relative: the injury rate per player and possession on the court (Iron Man)
	injury: 0.9976,
};
export type BadgeCalKey = keyof typeof BADGE_CAL;

export type BadgeEffect = {
	// What it changes, e.g. "his make chance on assisted threes"
	what: string;
	// Size at Hall of Fame tier
	size: number;
	// "pts": percentage points of a probability; "rel": a relative change (0.12 = 12% more or fewer)
	unit: "pts" | "rel";
	// Direction for the reader ("+" more / higher, "-" fewer / lower)
	sign: "+" | "-";
	// The league calibration of the event it changes (for an effect on several kinds of shots, the main one; none: a pick weight, which
	// only changes who, not how many)
	cal?: BadgeCalKey;
	// The calibrated event is the complement of the one described (an offensive rebound chance: the sim calibrates the defensive one)
	calFlip?: boolean;
	// A team effect: it changes his team's (or the opponents') events while he is on the floor (best on the floor, or his share of the
	// floor's mean), not his own
	team?: boolean;
};

export const BADGE_EFFECTS: Record<string, BadgeEffect[]> = {
	catchShoot: [
		{
			what: "his make chance on assisted threes",
			size: 0.012,
			unit: "pts",
			sign: "+",
			cal: "threePointer",
		},
	],
	deadeye: [
		{
			what: "his make chance on self-created threes and mid-range jumpers",
			size: 0.01,
			unit: "pts",
			sign: "+",
			cal: "threePointer",
		},
	],
	limitlessRange: [
		{
			what: "his make chance on every three",
			size: 0.003,
			unit: "pts",
			sign: "+",
			cal: "threePointer",
		},
	],
	midRangeMaestro: [
		{
			what: "his make chance on mid-range jumpers",
			size: 0.015,
			unit: "pts",
			sign: "+",
			cal: "midRange",
		},
	],
	acrobat: [
		{
			what: "his make chance on finesse finishes at the rim",
			size: 0.014,
			unit: "pts",
			sign: "+",
			cal: "atRim",
		},
	],
	posterizer: [
		{
			what: "his make chance on power finishes at the rim",
			size: 0.012,
			unit: "pts",
			sign: "+",
			cal: "atRim",
		},
	],
	postControl: [
		{
			what: "his make chance on post-ups",
			size: 0.022,
			unit: "pts",
			sign: "+",
			cal: "lowPost",
		},
	],
	putbackBoss: [
		{
			what: "his make chance on putbacks and tip-ins",
			size: 0.03,
			unit: "pts",
			sign: "+",
			cal: "putBack",
		},
		{
			what: "his team's offensive rebound chance (if he is the best Putback Boss on the floor)",
			size: 0.012,
			unit: "pts",
			sign: "+",
			cal: "drb",
			calFlip: true,
			team: true,
		},
		{
			what: "how often an offensive rebound goes to him",
			size: 0.25,
			unit: "rel",
			sign: "+",
		},
	],
	riseUp: [
		{
			what: "his make chance on putbacks",
			size: 0.012,
			unit: "pts",
			sign: "+",
			cal: "putBack",
		},
	],
	fearlessFinisher: [
		{
			what: "his and-one chance at the rim",
			size: 0.2,
			unit: "rel",
			sign: "+",
			cal: "andOne",
		},
	],
	freeThrowAce: [
		{
			what: "his free throw percentage",
			size: 0.025,
			unit: "pts",
			sign: "+",
			cal: "ft",
		},
	],
	dimer: [
		{
			what: "the make chance of shots he assists",
			size: 0.012,
			unit: "pts",
			sign: "+",
			cal: "threePointer",
		},
	],
	// (turnover effects are the mean over the five on the floor, so his own share is a fifth of the badge's effect)
	handles: [
		{
			what: "his team's turnovers (his share of the floor's mean)",
			size: 0.005,
			unit: "rel",
			sign: "-",
			cal: "tov",
			team: true,
		},
	],
	ballSecurity: [
		{
			what: "his team's turnovers (his share of the floor's mean)",
			size: 0.01,
			unit: "rel",
			sign: "-",
			cal: "tov",
			team: true,
		},
	],
	clamps: [
		{
			what: "the make chance of jumpers by the man he guards",
			size: 0.02,
			unit: "pts",
			sign: "-",
			cal: "threePointer",
		},
	],
	rimProtector: [
		{
			what: "opponents' make chance at the rim and on putbacks (if he is the best Rim Protector on the floor)",
			size: 0.016,
			unit: "pts",
			sign: "-",
			cal: "atRim",
			team: true,
		},
		{
			what: "his team's block chance near the basket (the same)",
			size: 0.12,
			unit: "rel",
			sign: "+",
			cal: "blk",
			team: true,
		},
	],
	postLockdown: [
		{
			what: "the make chance of post-ups against him",
			size: 0.02,
			unit: "pts",
			sign: "-",
			cal: "lowPost",
		},
	],
	glove: [
		{
			what: "his team's steal chance (if he is the best Glove on the floor)",
			size: 0.06,
			unit: "rel",
			sign: "+",
			cal: "stl",
			team: true,
		},
	],
	boxoutBeast: [
		{
			what: "his team's defensive rebound chance (if he is the best Boxout Beast on the floor)",
			size: 0.012,
			unit: "pts",
			sign: "+",
			cal: "drb",
			team: true,
		},
		{
			what: "how often a defensive rebound goes to him",
			size: 0.25,
			unit: "rel",
			sign: "+",
		},
	],
	reboundChaser: [
		{
			what: "his team's rebound chance on both ends (if he is the best Rebound Chaser on the floor)",
			size: 0.006,
			unit: "pts",
			sign: "+",
			cal: "drb",
			team: true,
		},
		{
			what: "how often the rebound goes to him",
			size: 0.25,
			unit: "rel",
			sign: "+",
		},
	],
	hookSpecialist: [
		{
			what: "his make chance on post-ups (jump hooks)",
			size: 0.012,
			unit: "pts",
			sign: "+",
			cal: "lowPost",
		},
	],
	floatGame: [
		{
			what: "his make chance on floaters and runners",
			size: 0.008,
			unit: "pts",
			sign: "+",
			cal: "atRim",
		},
	],
	giantSlayer: [
		{
			what: "his make chance at the rim as a small finisher",
			size: 0.01,
			unit: "pts",
			sign: "+",
			cal: "atRim",
		},
	],
	spotUpSniper: [
		{
			what: "his make chance on assisted mid-range jumpers",
			size: 0.012,
			unit: "pts",
			sign: "+",
			cal: "midRange",
		},
	],
	cornerSpecialist: [
		{
			what: "his make chance on assisted threes",
			size: 0.006,
			unit: "pts",
			sign: "+",
			cal: "threePointer",
		},
	],
	agent3: [
		{
			what: "his make chance on every three",
			size: 0.004,
			unit: "pts",
			sign: "+",
			cal: "threePointer",
		},
	],
	tipInSpecialist: [
		{
			what: "his make chance on putbacks and tip-ins",
			size: 0.012,
			unit: "pts",
			sign: "+",
			cal: "putBack",
		},
	],
	setShotSpecialist: [
		{
			what: "his free throw percentage",
			size: 0.012,
			unit: "pts",
			sign: "+",
			cal: "ft",
		},
	],
	unpluckable: [
		{
			what: "his team's turnovers (his share of the floor's mean)",
			size: 0.006,
			unit: "rel",
			sign: "-",
			cal: "tov",
			team: true,
		},
	],
	interceptor: [
		{
			what: "his team's steal chance (if he is the best Interceptor on the floor)",
			size: 0.05,
			unit: "rel",
			sign: "+",
			cal: "stl",
			team: true,
		},
	],
	challenger: [
		{
			what: "opponents' make chance on jumpers (his share of the floor's mean)",
			size: 0.0016,
			unit: "pts",
			sign: "-",
			cal: "threePointer",
			team: true,
		},
	],
	anchor: [
		{
			what: "opponents' make chance at the rim (if he is the best Anchor on the floor)",
			size: 0.006,
			unit: "pts",
			sign: "-",
			cal: "atRim",
			team: true,
		},
	],
	hustleRebounder: [
		{
			what: "his team's offensive rebound chance (if he is the best Hustle Rebounder on the floor)",
			size: 0.006,
			unit: "pts",
			sign: "+",
			cal: "drb",
			calFlip: true,
			team: true,
		},
	],
	// The third set
	chargeTaker: [
		{
			what: "the chance that a drive or post-up by the man he guards ends in a charge he draws",
			size: 0.25,
			unit: "rel",
			sign: "+",
			cal: "offFoul",
		},
	],
	whistleProof: [
		{
			what: "how often his team's defensive fouls are called on him",
			size: 0.3,
			unit: "rel",
			sign: "-",
		},
	],
	clutchGene: [
		{
			what: "his make chance in the clutch (the last minutes of a close game)",
			size: 0.01,
			unit: "pts",
			sign: "+",
			cal: "clutch",
		},
	],
	ironLungs: [
		{
			what: "how fast he tires on the floor",
			size: 0.06,
			unit: "rel",
			sign: "-",
			cal: "energy",
		},
	],
	workhorse: [
		{
			what: "how fast he tires on the floor",
			size: 0.04,
			unit: "rel",
			sign: "-",
			cal: "energy",
		},
	],
	worm: [
		{
			what: "how often an offensive rebound goes to him",
			size: 0.2,
			unit: "rel",
			sign: "+",
		},
	],
	paintPatroller: [
		{
			what: "how often a block goes to him",
			size: 0.25,
			unit: "rel",
			sign: "+",
		},
	],
	// The fourth set (every badge left without an effect)
	layupMixmaster: [
		{
			what: "his make chance on his own drives to the rim (unassisted)",
			size: 0.01,
			unit: "pts",
			sign: "+",
			cal: "atRim",
		},
	],
	slithery: [
		{
			what: "the chance his shots inside are blocked",
			size: 0.15,
			unit: "rel",
			sign: "-",
			cal: "blk",
		},
	],
	masher: [
		{
			what: "his make chance at the rim and on post-ups",
			size: 0.008,
			unit: "pts",
			sign: "+",
			cal: "atRim",
		},
	],
	transitionThreat: [
		{
			what: "his make chance at the rim in transition",
			size: 0.025,
			unit: "pts",
			sign: "+",
			cal: "atRim",
		},
	],
	pickAndPop: [
		{
			what: "his make chance on assisted jumpers (threes and mid-range)",
			size: 0.008,
			unit: "pts",
			sign: "+",
			cal: "threePointer",
		},
	],
	spaceCreator: [
		{
			what: "his make chance on self-created threes (half that on mid-range pull-ups)",
			size: 0.008,
			unit: "pts",
			sign: "+",
			cal: "threePointer",
		},
	],
	shotCreator: [
		{
			what: "his make chance on self-created mid-range jumpers",
			size: 0.012,
			unit: "pts",
			sign: "+",
			cal: "midRange",
		},
	],
	bailOut: [
		{
			what: "his team's turnovers (his share of the floor's mean)",
			size: 0.006,
			unit: "rel",
			sign: "-",
			cal: "tov",
			team: true,
		},
	],
	ankleBreaker: [
		{
			what: "his make chance on every unassisted shot he creates himself",
			size: 0.006,
			unit: "pts",
			sign: "+",
			cal: "threePointer",
		},
	],
	needleThreader: [
		{
			what: "opponents' steal chance (his share of the floor's mean)",
			size: 0.01,
			unit: "rel",
			sign: "-",
			cal: "stl",
			team: true,
		},
	],
	floorGeneral: [
		{
			what: "his team's make chance on every shot (if he is the best Floor General on the floor)",
			size: 0.004,
			unit: "pts",
			sign: "+",
			cal: "threePointer",
			team: true,
		},
	],
	lobCityPasser: [
		{
			what: "the make chance of shots at the rim he assists (lobs)",
			size: 0.015,
			unit: "pts",
			sign: "+",
			cal: "atRim",
		},
	],
	postPlaymaker: [
		{
			what: "the make chance of jumpers he assists (kick-outs)",
			size: 0.008,
			unit: "pts",
			sign: "+",
			cal: "threePointer",
		},
	],
	quickFirstStep: [
		{
			what: "his chance of drawing a shooting foul on a missed shot at the rim",
			size: 0.15,
			unit: "rel",
			sign: "+",
			cal: "foulDrawn",
		},
	],
	pickDodger: [
		{
			what: "the make chance of pull-up jumpers by the man he guards",
			size: 0.012,
			unit: "pts",
			sign: "-",
			cal: "threePointer",
		},
	],
	offBallPest: [
		{
			what: "the make chance of catch-and-shoot jumpers by the man he guards",
			size: 0.012,
			unit: "pts",
			sign: "-",
			cal: "threePointer",
		},
	],
	switchblade: [
		{
			what: "the make chance of every shot by the man he guards",
			size: 0.005,
			unit: "pts",
			sign: "-",
			cal: "threePointer",
		},
	],
	outletPasser: [
		{
			what: "his team's fast-break chance after a defensive rebound (if he is the best Outlet Passer on the floor)",
			size: 0.2,
			unit: "rel",
			sign: "+",
			cal: "transition",
			team: true,
		},
	],
	pogoStick: [
		{
			what: "how often a rebound goes to him (both ends)",
			size: 0.15,
			unit: "rel",
			sign: "+",
		},
	],
	brickWall: [
		{
			what: "how fast opponents tire on the floor (if he is the best Brick Wall on the floor)",
			size: 0.04,
			unit: "rel",
			sign: "+",
			cal: "energy",
			team: true,
		},
	],
	fastTwitch: [
		{
			what: "his make chance on putbacks and tip-ins",
			size: 0.012,
			unit: "pts",
			sign: "+",
			cal: "putBack",
		},
	],
	lateralQuickness: [
		{
			what: "the make chance of drives to the rim by the man he guards",
			size: 0.012,
			unit: "pts",
			sign: "-",
			cal: "atRim",
		},
	],
	bulldozer: [
		{
			what: "his and-one chance at the rim",
			size: 0.12,
			unit: "rel",
			sign: "+",
			cal: "andOne",
		},
	],
	pterodactyl: [
		{
			what: "his team's block chance on every shot (if he is the best Pterodactyl on the floor)",
			size: 0.06,
			unit: "rel",
			sign: "+",
			cal: "blk",
			team: true,
		},
	],
	relentless: [
		{
			what: "his make chance per 10% of fatigue (he gets back part of the fatigue penalty)",
			size: 0.015,
			unit: "pts",
			sign: "+",
			cal: "threePointer",
		},
	],
	steadyHand: [
		{
			what: "his make chance late in the shot clock (6 seconds or less)",
			size: 0.015,
			unit: "pts",
			sign: "+",
			cal: "threePointer",
		},
	],
	coachOnTheFloor: [
		{
			what: "opponents' make chance on every shot (if he is the best Coach on the Floor on the floor)",
			size: 0.004,
			unit: "pts",
			sign: "-",
			cal: "threePointer",
			team: true,
		},
	],
	bigStage: [
		{
			what: "his make chance in playoff games",
			size: 0.012,
			unit: "pts",
			sign: "+",
			cal: "bigStage",
		},
	],
	// The fifth set (situations no badge read)
	rollFinisher: [
		{
			what: "his make chance on assisted finishes at the rim that are not cuts (the roll, the lob)",
			size: 0.012,
			unit: "pts",
			sign: "+",
			cal: "atRim",
		},
	],
	backdoorCutter: [
		{
			what: "his make chance on cuts to the rim (with Shot Zones on)",
			size: 0.02,
			unit: "pts",
			sign: "+",
			cal: "atRim",
		},
	],
	postSpin: [
		{
			what: "his chance of drawing a shooting foul on a missed post-up",
			size: 0.2,
			unit: "rel",
			sign: "+",
			cal: "foulPost",
		},
	],
	mismatchExpert: [
		{
			what: "his make chance on post-ups against a smaller man and drives past a slower one (with Matchup Defense on)",
			size: 0.015,
			unit: "pts",
			sign: "+",
			cal: "lowPost",
		},
	],
	bodyControl: [
		{
			what: "the chance his drives and post-ups end in a charge",
			size: 0.3,
			unit: "rel",
			sign: "-",
			cal: "offFoul",
		},
	],
	difficultShots: [
		{
			what: "his make chance on heavily contested shots",
			size: 0.02,
			unit: "pts",
			sign: "+",
			cal: "threePointer",
		},
	],
	trailer: [
		{
			what: "his make chance on threes in transition",
			size: 0.02,
			unit: "pts",
			sign: "+",
			cal: "threePointer",
		},
	],
	ripThrough: [
		{
			what: "his chance of drawing a shooting foul on a missed jumper",
			size: 0.2,
			unit: "rel",
			sign: "+",
			cal: "foulJumper",
		},
	],
	handoffHub: [
		{
			what: "the make chance of shots he assists with a handoff or re-screen (the shooter creates the rest himself)",
			size: 0.012,
			unit: "pts",
			sign: "+",
			cal: "atRim",
		},
	],
	gravity: [
		{
			what: "his teammates' make chance on drives and post-ups (if he is the best Gravity among them on the floor)",
			size: 0.006,
			unit: "pts",
			sign: "+",
			cal: "atRim",
			team: true,
		},
	],
	clutchStopper: [
		{
			what: "the make chance of the man he guards in the clutch (the last minutes of a close game)",
			size: 0.015,
			unit: "pts",
			sign: "-",
			cal: "clutch",
		},
	],
	chaseDown: [
		{
			what: "his team's block chance in transition (if he is the best Chase-Down Artist on the floor)",
			size: 0.25,
			unit: "rel",
			sign: "+",
			cal: "blk",
			team: true,
		},
	],
	menace: [
		{
			what: "opponents' turnovers (if he is the best Menace on the floor)",
			size: 0.04,
			unit: "rel",
			sign: "+",
			cal: "tov",
			team: true,
		},
	],
	verticality: [
		{
			what: "opponents' shooting fouls and and-ones at the rim (if he is the best Verticality on the floor)",
			size: 0.12,
			unit: "rel",
			sign: "-",
			cal: "foulDrawn",
			team: true,
		},
	],
	transitionStopper: [
		{
			what: "opponents' fast-break chance after they rebound his team's miss (if he is the best Transition Stopper on the floor)",
			size: 0.15,
			unit: "rel",
			sign: "-",
			cal: "transition",
			team: true,
		},
	],
	looseBallHound: [
		{
			what: "his team's chance to recover a blocked shot still in play (if he is the best Loose Ball Hound on the floor)",
			size: 0.04,
			unit: "pts",
			sign: "+",
			cal: "drb",
			team: true,
		},
	],
	ironMan: [
		{
			what: "his injury rate in games",
			size: 0.25,
			unit: "rel",
			sign: "-",
			cal: "injury",
		},
	],
	iceWater: [
		{
			what: "his free throw percentage in the clutch",
			size: 0.03,
			unit: "pts",
			sign: "+",
			cal: "ft",
		},
	],
};

/**
 * An effect at a tier, net of the league calibration: his event against a league-average one (signed: a probability shift in points for
 * "pts", a relative change for "rel"). The sim adds the raw effect and then re-centers every event (subtracts BADGE_CAL, or divides by
 * it), so this is what he does to that event compared with an average player. Pick weights (no cal) are not re-centered.
 */
export const badgeNetEffect = (effect: BadgeEffect, tier: number) => {
	const raw =
		(effect.sign === "-" ? -1 : 1) * effect.size * (TIER_SCALE[tier as 0] ?? 1);
	const cal = effect.cal === undefined ? undefined : BADGE_CAL[effect.cal];
	if (effect.unit === "pts") {
		return effect.calFlip ? raw + (cal ?? 0) : raw - (cal ?? 0);
	}
	return (1 + raw) / (cal ?? 1) - 1;
};

/** "+1.2 percentage points" / "−5%" for an effect at a tier, net of the league calibration (badgeNetEffect). */
export const formatBadgeEffect = (effect: BadgeEffect, tier: number) => {
	const x = badgeNetEffect(effect, tier);
	const sign = x < 0 ? "−" : "+";
	if (effect.unit === "pts") {
		return `${sign}${(100 * Math.abs(x)).toFixed(1)} percentage points`;
	}
	return `${sign}${Math.round(100 * Math.abs(x))}%`;
};

/** A badge's game effects at a tier, one line each ("+1.2 percentage points to his make chance on ..."), his own first, then his team's. */
export const badgeEffectLines = (key: string, tier: number) => {
	const effects = BADGE_EFFECTS[key] ?? [];
	return [
		...effects.filter((e) => !e.team),
		...effects.filter((e) => e.team),
	].map((e) => `${formatBadgeEffect(e, tier)} to ${e.what}`);
};
