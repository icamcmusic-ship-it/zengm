// Game Simulation settings of the League extras that change how ratings work in the basketball sim (see docs/native-features.md,
// Game sim fixes). Everything here is only used with its setting on; with it off loadTeams and GameSim use the stock formulas and
// draw exactly the same random numbers.
import type { CompositeWeights } from "../../../common/types.ts";

// Game Sim Fixes (simFixes): composite weights that replace or add to the stock (or expanded) ones in loadTeams
export const SIM_FIX_COMPOSITE_WEIGHTS: CompositeWeights<string> = {
	// Inside scoring (ins) and mid-range shooting (fg) were the biggest usage weights, so a better post scorer or mid-range shooter
	// mostly just took more of the sim's least efficient shots. Usage leans less on them (and their makes lean more on them, below)
	usage: {
		ratings: ["ins", "dnk", "fg", "tp", "spd", "hgt", "drb", "oiq"],
		weights: [0.6, 1, 0.5, 1, 0.5, 0.5, 0.5, 0.5],
	},
	// How often he takes a mid-range jumper (stock: shootingMidRange, oiq -0.5, fg 1, stre 0.2). Mid-range shooting (fg) leads, so a
	// better mid-range shooter takes more of them (with the old 0.4 fg / -0.5 oiq, and the better shooters also taking more threes, the
	// best mid-range shooters took the smallest share of their shots from mid-range); offensive IQ still steers players away from it a
	// little. The constant keeps the league's mid-range rate the same. (Ratings audit 2 R3: fg 1 -> 0.6, the constant 51 -> 50.5: at 1 a
	// +10 fg raised how often he took them as much as their make, and the extra mid-range shots replaced better ones, so mid-range
	// shooting was worth nothing; its make slope is up instead, SIM_FIX_MID_RANGE)
	shootingMidRangeSelect: {
		ratings: [50.5, "fg", "stre", "oiq"],
		weights: [0.2, 0.6, 0.2, -0.25],
	},
	// How often he posts up (stock: shootingLowPost): inside scoring counts less here and more in the make below
	shootingLowPostSelect: {
		ratings: [30, "hgt", "stre", "spd", "ins", "oiq"],
		weights: [0.2, 1, 0.6, 0.2, 0.5, 0.4],
	},
	// How often he drives to the rim (stock: shootingAtRim, hgt 2, stre 0.3, dnk 0.3, oiq 0.2): height counts much less, quickness
	// and ball handling count, so quick guards with a handle get to the rim more. The constant keeps the league's at-rim share
	// about the same. The make still uses shootingAtRim
	shootingAtRimSelect: {
		ratings: [35, "hgt", "spd", "drb", "dnk", "oiq"],
		weights: [0.5, 0.8, 0.4, 0.4, 0.3, 0.2],
	},
	// Make probability of a mid-range jumper. Offensive IQ only decides how often (above), not whether it goes in
	shootingMidRangeMake: {
		ratings: ["fg", "stre"],
		weights: [1, 0.2],
	},
	// Make probability of a post-up: inside scoring matters more than in the stock shootingLowPost
	shootingLowPostMake: {
		ratings: ["hgt", "stre", "spd", "ins", "oiq"],
		weights: [0.8, 0.5, 0.2, 2, 0.4],
	},
	// Offensive fouls (SIM_FIX_OFF_FOUL): a strong, aggressive driver runs into more charges, a smart one fewer
	offFoulRisk: {
		ratings: [50, "stre", "dnk", "spd", "oiq"],
		weights: [1, 1, 0.5, 0.5, -1],
	},
	// ...and a smart, quick defender draws more of them
	drawingCharges: {
		ratings: ["diq", "spd", "stre"],
		weights: [2, 0.5, 0.5],
	},
};

// With Expanded Ratings, who commits the fouls reads perimeter and interior defense instead of defensive IQ (their average)
export const SIM_FIX_EXPANDED_COMPOSITE_WEIGHTS: CompositeWeights<string> = {
	fouling: {
		ratings: [50, "hgt", "pdef", "idef", "spd"],
		weights: [3, 1, -0.5, -0.5, -1],
	},
};

// Make probability = intercept + slope * composite. Stock: mid-range 0.42 + 0.32 c, post 0.34 + 0.32 c. Steeper slopes so the skill
// matters more, intercepts so the league percentages stay the same
// (Ratings audit 2 R3: slope 0.5 -> 0.6 and intercept 0.327 -> 0.272 (the same league mid-range FG%), so a good
// mid-range shooter is efficient rather than only busier)
export const SIM_FIX_MID_RANGE = { intercept: 0.272, slope: 0.6 };
// Post-ups: slope 0.6 (was 0.5, ratings audit R4) so an elite post scorer is efficient enough to feed, the intercept cut to keep the
// league's post FG%
export const SIM_FIX_LOW_POST = { intercept: 0.193, slope: 0.6 };
// Mid-range shot choice on self-created, late-clock (lateClock seconds or less) and late-game isolation shots: the mid-range weight x
// 1 + k (mid-range make - three-point composite - center), within ±max (GameSim midSelfTilt). center is about the league's mean gap
// on those shots, so the league's mid-range rate stays put
export const SIM_FIX_MID_SELF = { k: 2, max: 0.4, center: 0, lateClock: 6 };
// Three-pointers: the stock make squashed the composite above 0.55 to two thirds (and Matchup Defense's knee kept a quarter of what was
// left above 0.68 of that), so a 90 three-point shooter made barely more than a 65. The make reads the composite unsquashed, with the help
// defense's knee (ATTENTION.makeExcess above knee) only for the very best
export const SIM_FIX_THREE = { intercept: 0.352, slope: 0.3, knee: 0.85 };

// Transition possessions (realistic possession model) lean toward the rim and away from post-ups
export const SIM_FIX_TRANSITION = { rim: 1.6, post: 0.3 };

// Shot type choice among twos (getShotInfo): proportional selection, p_i = w_i / sum(w), from deterministic weights (one random draw).
// - mid/rim/post: the constant on each weight, calibrated so the league's mid-range / rim / post shares are about those of the old
//   winner-take-max race (with its three random numbers)
// - multMin/multMax: the product of a shot's situational multipliers (coach, play types, emphasis, spacing, matchups, transition, sag...)
//   is clamped to this range, so stacked multipliers can't push a shot type to (almost) never or always
// - baseFloor: the rating + synergy term of a weight can't go below this (a bad synergy made rim and post weights negative, and then
//   mid-range always won)
// - forceThree*: end-of-game forced threes (when trailing by 3-10 late) fade out for a shooter whose three-point composite is below
//   forceThreeFull, and are never forced below forceThreeNone, unless it's a heave (under 2 seconds)
// - trailBy2*: trailing by 1-2 late, the shot leans away from threes and toward the rim
// - threeVsMid*: the three-point draw × 1 + threeVsMid × (three-point composite - mid-range make composite), within ±threeVsMidMax: a
//   better mid-range than three-point shooter pulls up from inside the line more, a better three-point shooter steps out
// - threeKnee/threeExcess/threeScale: the three-point draw (the product of all its factors) keeps only threeExcess of the part above
//   threeKnee, times threeScale (so the league's 3PA rate stays put). Its factors stack (three-point composite, Hunt threes, spacing,
//   kick-outs, play types...), and the best shooters took up to 20 threes a game, three quarters of their shots
export const SIM_FIX_SHOT_CHOICE = {
	mid: 0.93,
	rim: 1.03,
	post: 0.36,
	multMin: 0.4,
	multMax: 2.5,
	baseFloor: 0.02,
	forceThreeNone: 0.25,
	forceThreeFull: 0.35,
	trailBy2Seconds: 10,
	// (sim audit 3, second pass: 0.6 / 1.5 -> 0.4 / 2, down 2 at the end NBA teams go for the tie most of the time)
	trailBy2Three: 0.4,
	trailBy2Rim: 2,
	threeKnee: 0.4,
	threeExcess: 0.12,
	// (offense audit S1: a catch-and-shoot three keeps more of the part above the knee; threeScale re-fit)
	threeExcessCS: 0.3,
	// (sim audit 3 #7: the five's lowest-usage player's catch-and-shoot draw keeps half; no 3PA rate reached .75)
	// (second pass: 0.5 -> 0.8, the best 3PA rate was ~.71)
	threeExcessSpot: 0.8,
	threeScale: 1.18,
	// (offense audit S3: the mid-range weight reads (select composite / midRef) ^ midPow, × midRef; mid re-fit)
	midRef: 0.5,
	midPow: 2,
	// (sim audit 3 #7: below midRef the power is midPowLow, so a rim-runner's mid-range share falls toward the NBA's 2-8%)
	// (second pass: 3 -> 4.5, rim-runners' mid-range share .05-.22)
	midPowLow: 4.5,
	threeVsMid: 1.5,
	threeVsMidMax: 0.25,
};

// Rest at the breaks between periods (energy, 0-1, recovered by every player on the roster): quarter breaks and halftime. A bench
// minute recovers 0.094, so these are like about half a minute and a minute and a half on the bench
export const SIM_FIX_BREAK_REST = { quarter: 0.04, halftime: 0.12 };

// The trailing team's boost (perfFactor = 1 - X tanh(diff / 60)), stock 0.2
export const SIM_FIX_PERF_FACTOR = 0.1;

// Team strength gap: every shot's make probability - k × (the shooting team's predicted margin - its opponent's), the predicted
// margins from team ovr's formula (team/ovr.basketball.ts, before its 0-100 scale) over each team's healthy players at tip-off, from
// their true ovrs. The fork's sim features (traits, spacing, rotations, coaching systems, star calibration, these fixes ...) each
// added a little to how much a better roster wins by, together ~0.54 points of margin per team ovr point in single games (the
// formula assumes 0.3), so the league's win% SD was ~.17 (NBA ~.15). With k = 0.0023 it is ~0.32 per point in single games and
// win% SD ~.15 over a league's first five seasons (src/test/parity). Who scores within a team is unchanged (a star's shot share and
// his edge over his teammates), and the league averages too (the two teams' deltas cancel). Mutable only so the parity scripts can
// sweep it
// (sim audit rec 2: 0.0023 -> 0.0015 with the score effects, the trailing stars kept in and the stars' attention by ovr gap, which
// together flattened the team spread: win% SD .15, MOV SD ~5)
// (sim audit 3 #4: 0.0015 -> 0.0016 (0.0019 with the star changes below gave win% SD .137), after coaching C1 and the top-tail calibration widened the team spread again)
// (second pass: 0.0016 -> 0.0021 with the stars' attention gapK 0.14 -> 0.09)
export const SIM_FIX_STRENGTH_GAP = { k: 0.0021 };

// Injury rate multiplier from strength and endurance: exp(-K (avg(stre, endu) - center) / 10), centered on the minutes-weighted
// league average so the league injury rate stays the same
export const SIM_FIX_INJURY_K = 0.08;
export const SIM_FIX_INJURY_CENTER = 51.4;
export const simFixInjuryFactor = (stre: number, endu: number) =>
	Math.exp(
		(-SIM_FIX_INJURY_K * ((stre + endu) / 2 - SIM_FIX_INJURY_CENTER)) / 10,
	);

const merged = new WeakMap<object, CompositeWeights<string>>();
const mergedExpanded = new WeakMap<object, CompositeWeights<string>>();

// The composite weights the sim uses with Game Sim Fixes on, on top of the stock or expanded ones
export const simFixCompositeWeights = (
	base: CompositeWeights<string>,
	expanded: boolean,
) => {
	const cache = expanded ? mergedExpanded : merged;
	let out = cache.get(base);
	if (!out) {
		out = {
			...base,
			...SIM_FIX_COMPOSITE_WEIGHTS,
			...(expanded ? SIM_FIX_EXPANDED_COMPOSITE_WEIGHTS : {}),
		};
		cache.set(base, out);
	}
	return out;
};

// Offensive fouls (charges): on a drive or post-up, chance = base * (1 + k (offFoulRisk - 0.5)) * (1 + k (drawingCharges - 0.5)),
// for the shooter's offFoulRisk and his defender's drawingCharges composites (SIM_FIX_COMPOSITE_WEIGHTS). About 1 per team game
export const SIM_FIX_OFF_FOUL = { base: 0.025, k: 1.5 };

// Offensive rebound chance after a missed last free throw, relative to after a missed shot (NBA: ~13% vs ~25%)
export const SIM_FIX_FT_ORB = 0.5;

// Blocks out of bounds: this share of blocks goes out of bounds off the blocker, so the offense keeps the ball (with what was left of
// the shot clock, at least a second: a blocked shot didn't hit the rim, so the clock isn't reset). A blocked ball that stays in play is
// usually the defense's: the offense's rebound chance is times orbFactor. The offensive rebounds the blocks no longer give are put back
// on the other missed shots (their offensive rebound chance times orbOther), so the league's offensive rebounds stay where they were
export const SIM_FIX_BLOCK = { oob: 0.18, orbFactor: 0.85, orbOther: 1.035 };

// Minor in-game injuries (knocks): on top of the real injuries, a player on the court is shaken up at rate times the injury rate (the same
// random number as the injury check, so the real injuries and their rate are unchanged). He goes to the bench and is evaluated after
// minMin-maxMin minutes of game clock: cleared to return (returnProb, then the coach brings him back at a dead ball) or out for the rest of
// the game. Either way it is not an injury after the game (no games missed)
export const SIM_FIX_KNOCK = {
	rate: 1.2,
	returnProb: 0.75,
	minMin: 2,
	maxMin: 10,
};

// Left-handed shooters (common/shootingHand.ts, cached as p.lefty in loadTeams): defenders see fewer of them, so a lefty's at-rim and
// post makes get a small unfamiliarity bonus (make, added to the make probability), mostly gone against a left-handed defender (sameHand
// keeps that fraction), and he drives a little more (drive, on the at-rim weight). Both are offset over everyone in the game by the
// share of lefties in it, so the league's at-rim/post rates and percentages stay the same
export const SIM_FIX_LEFTY = { make: 0.012, sameHand: 0.3, drive: 1.04 };

// ---- Game flow (Game Sim Fixes, gameFlow.ts). Default engine mechanics of the core sim features; with simFixes off none of this runs ----

// Contest levels (Game Sim Fixes with Matchup Defense): every jump shot, drive and post-up is open, contested or heavily contested. One
// random number per shot picks the level from a score z (positive = tighter): the shooter's defender (his perimeter or interior defense,
// tired defenders give more room), the help behind him (helpZ, below), the floor spacing, the shot clock (late-clock shots are rushed),
// catch-and-shoot vs pull-up, transition and end-of-quarter heaves. Each level has its own make change (centered, so the league's
// percentages stay put at the base shares) and block multiplier.
// - base: [open, heavily contested] shares at z = 0, by shot type (three, mid-range, at the rim, post-up); the rest is contested
// - k: how far z moves the shares (log-odds per unit of z)
// - make: make probability change of [open, contested, heavy], by shot type; blk and foul: block and shooting foul multipliers of each
//   level (all centered on the base shares in gameFlow.ts contestTables; the fouls then × foulScale and the makes + makeOffset, which
//   keep the league's free throw attempts and FG% where they were)
// - the z terms: defender (per unit of his defensive composite above defRef, by shot type), help (per unit of the defense's help z,
//   by shot type: a pack-the-paint or zone help defense leaves threes more open), spacing (per unit of spacingAround), late (shot clock
//   at 0, ramping in over the last lateSeconds), pullUp / catchShoot (jumpers), transition, rushed (end-of-period heave), rimProtector
//   (at the rim and in the post, per unit of the defense's rim protection z), center (by shot type, the league mean of the rest)
export const SIM_FIX_CONTEST = {
	base: [
		[0.4, 0.1],
		[0.27, 0.2],
		[0.26, 0.33],
		[0.14, 0.38],
	],
	k: 1,
	make: [
		[0.03, -0.006, -0.06],
		[0.04, -0.006, -0.065],
		[0.07, 0, -0.085],
		[0.05, 0, -0.06],
	],
	blk: [0.4, 1, 1.6],
	foul: [0.85, 1, 1.15],
	foulScale: 1.01,
	makeOffset: -0.003,
	defender: [1.5, 3, 2.5, 3],
	defRef: [0.5, 0.5, 0.5, 0.5],
	help: [0.15, 0.25, 0.5, 0.4],
	rimProtector: [0, 0, 0.6, 0.4],
	spacing: 8,
	late: 1.2,
	lateSeconds: 6,
	pullUp: [0.15, 0.35],
	catchShoot: [-0.2, -0.2],
	transition: -0.8,
	rushed: 1,
	center: [-0.65, -0.38, -0.61, -0.36],
};

// Help defense (Game Sim Fixes with Matchup Defense, gameFlow.ts): how well each five rotates behind the man on the ball.
// - A player's help value: diq × defensive IQ / 100 + lat × lateral quickness / 100 (his speed without sub-ratings) + idef × his
//   interior defense composite. A five's help: (1 - weakest) × its mean + weakest × its worst (one weak help defender is a hole)
// - helpZ = (help - ref) / scale, within ±max: more help, more contested shots (SIM_FIX_CONTEST.help) and fewer drives (rimSel)
// - Rim protection: the five's best interior defense composite, z = (best - rimRef) / rimScale within ±max: contests at the rim and in
//   the post (SIM_FIX_CONTEST.rimProtector) and deters drives (deter)
// - Schemes: Pack the Paint and Zone sag (more help inside, by schemeInside, and threes more open, by schemeThree on the three's z)
// - The drive weight is × 1 - rimSel × helpZ - deter × rimZ, within [selMin, selMax], / selNorm (its league mean)
// - Switching: a switching defense still feels post mismatches (no switch relief on them), and on switchExposure of a big's
//   possessions the smallest defender ends up on him (a post mismatch the offense hunts); his post-ups against a switch go in
//   switchMake more per unit of that mismatch (relative to the largest)
export const SIM_FIX_HELP = {
	diq: 0.45,
	lat: 0.25,
	idef: 0.3,
	weakest: 0.4,
	ref: 0.48,
	scale: 0.05,
	max: 2,
	rimRef: 0.63,
	rimScale: 0.08,
	schemeInside: { pack: 0.6, zone: 0.4 } as Record<string, number>,
	schemeThree: { pack: -0.35, zone: -0.25 } as Record<string, number>,
	rimSel: 0.06,
	deter: 0.06,
	selMin: 0.75,
	selMax: 1.25,
	selNorm: 0.99,
	switchExposure: 0.35,
	switchMake: 0.02,
};

// Runs, momentum and timeouts (Game Sim Fixes with End-of-Game Intelligence, gameFlow.ts):
// - A run against a team: the most the other team has outscored it by over the scoring since the last timeout (or the start of the
//   period) while it scored at most maxOwn (8-0, 10-2: net 8). Its coach stops a run of net or more with a timeout: net - dial × his
//   timeout trigger dial (coaching systems, -1 saves them ... 1 quick) - mgmt × his game management ((mgmt - 50) / 25), rounded, within
//   [minNet, maxNet], spare less in the period before the final one while he has more timeouts than he can take into it. Never in the
//   final period's last ENDGAME.noRunTimeoutSeconds, in overtime, or in garbage time
// - Momentum: a team on a run (net momStart or more) makes its shots momBump × min(1, (net - momStart) / momSpan) more often, fading
//   by momDecay per possession since its last basket; any timeout ends every run. momOffset comes off every shot so the league's
//   percentages stay the same
// - Timeouts by the league's rules: the run-stopping (early) timeouts scale with the number of periods (ENDGAME.earlyTimeouts ×
//   numPeriods / 4, rounded, at least 1). Rest timeouts: in the final period's last restSeconds, within restMargin, a team whose five's
//   average energy is below restEnergy uses one of its early timeouts (a breather) at a dead ball with the ball
export const SIM_FIX_RUNS = {
	net: 8,
	maxOwn: 2,
	dial: 1.5,
	mgmt: 0.5,
	minNet: 6,
	maxNet: 11,
	spare: 2,
	momStart: 5,
	momSpan: 5,
	momBump: 0.015,
	momDecay: 0.75,
	momOffset: 0,
	restSeconds: 360,
	restMargin: 8,
	restEnergy: 0.8,
	// Sim audit 3 #10 (timeouts were 6.7 a game vs the NBA's ~11-12): mandatory ("media") timeouts, at the first dead ball after each of
	// these marks (seconds left in a regulation period, for a 12-minute one) unless a timeout was taken since the mark, and in the first
	// and third periods also after mediaMarkOdd. Charged to no team's allowance; a breather for both fives like any timeout (the team
	// with the ball is credited in the box score)
	mediaMarks: [420, 180],
	mediaMarkOdd: 540,
};

// Coaching adjustments at the breaks (Game Sim Fixes with coaching systems, gameFlow.ts): at halftime (weight 1) and the other breaks
// between periods (weight quarter) each head coach looks at the box score so far. skill = ((mgmt - 50) + (adapt - 50)) / 50 within ±1
// (his game management and adaptability), amount = weight × adapt / 100: adaptable coaches change more, good ones change the right
// way (a below-average one's scheme tweak backfires).
// - Minutes (Realistic Rotations): a hot hand (hotFga+ shots, hotEff+ points per shot, hotPts+ points) gets up to hotMin more minutes
//   in his plan, a cold one (coldFga+ shots at coldEff or less) up to coldMin fewer, × amount × (1 + skill) / 2; the rest of the
//   rotation gives or takes the difference. Each player's plan moves at most maxShift from tip-off
// - Matchups: the opponent's top scorer so far (focusPts+ points, focusShare+ of his team's) draws the best fitting defender: his threat
//   counts 1 + focus × amount × (1 + skill) / 2 in the assignment
// - Scheme tweak: the zone (three, mid-range, rim, post) where the opponent scored the most above pps (league points per shot) × its
//   attempts, if zoneMin+ points: the opponent goes there sel × amount × (1 + skill) / 2 less often, and its shots there change by
//   -make × amount × skill (better coaches take it away, poor ones open something else up)
export const SIM_FIX_ADJUST = {
	quarter: 0.4,
	hotFga: 5,
	hotEff: 1.3,
	hotPts: 10,
	hotMin: 4,
	coldFga: 6,
	coldEff: 0.75,
	coldMin: 3,
	maxShift: 5,
	focusPts: 12,
	focusShare: 0.25,
	focus: 0.8,
	pps: [1.12, 0.84, 1.28, 0.86],
	zoneMin: 5,
	sel: 0.15,
	make: 0.012,
};

// Fatigue and minutes (Game Sim Fixes, gameFlow.ts):
// - Tired legs show on defense first: a player's defensive composites (and his part of a shot's contest) take def × the stock fatigue
//   penalty x = 1 - fatigue, his offense (ball handling, passing, rebounding and his own shots) off × it, each shifted so it is the stock
//   one at the league's average x0 (x0Shot for the shooter's own fatigue, with Load, Fatigue & Venue's curve): a fresher player than
//   average defends a little better than before, a tired one a lot worse, while his offense fades less. The league's scoring stays put
// - The second night of a back-to-back (or the third game in four nights) starts everyone at 1 - b2bEnergy energy, and a long trip
//   (Load, Fatigue & Venue's travel) the visitors at 1 - travelEnergy × min(1, km / LOAD.travelKm)
// - Minutes by the score (Realistic Rotations): in the second half the minutes plan of the top starRanks players by value (half as much
//   for the next two) is × 1 + close when the margin is within closeMargin, × 1 - blowout × min(1, (margin - blowoutFrom) / blowoutSpan)
//   when it is lopsided (before garbage time takes over)
export const SIM_FIX_FATIGUE = {
	def: 1.4,
	off: 0.7,
	x0: 0.058,
	x0Shot: 0.05,
	// (coaching audit L4: 0.04 before, when b2b teams won 45.8-46.2% (NBA ~43-44))
	b2bEnergy: 0.08,
	travelEnergy: 0.02,
	starRanks: 3,
	close: 0.08,
	closeMargin: 6,
	blowout: 0.1,
	blowoutFrom: 14,
	blowoutSpan: 10,
};

// Garbage time (Game Sim Fixes with Realistic Rotations): with the regulation time left R (minutes, scaled to a 48-minute game) at
// most window, a lead of base + perMin × R or more (31 with 12 minutes left, 22 with 6, 18 with 3, 15 in the last minute) starts it;
// it ends only if the lead falls exit below that line (so the starters aren't sent back in to pad their stats). In garbage time the five
// best players by value sit (× starter on their substitution value), the next three play less (× rotation), the deep bench plays (× bench
// for players ranked 9th or lower by value), both defenses let up (their defensive composites × effort), and no team calls a timeout
// to stop a run. Not in overtime or an Elam ending
export const SIM_FIX_GARBAGE = {
	window: 12,
	base: 14,
	perMin: 1.4,
	exit: 8,
	starter: 0.02,
	rotation: 0.6,
	// (sim audit 3, second pass: bench 1.6 -> 0.7 and rotation 0.35 -> 0.6, 10.8 players used a game vs the NBA's ~10-10.5)
	bench: 0.7,
	effort: 0.97,
	// Playoffs (coaching audit L2): the line is this many points higher and garbage time only starts inside the last playoffWindow minutes
	playoffExtra: 4,
	playoffWindow: 8,
};

// Fouls (sim audit rec 3: foul-outs were about three times the NBA's, ~290 a season vs ~100, because every foul went to a draw on the
// fouling composite of the five, whoever the play was on):
// - defender: the chance that a shooting foul (a missed shot fouled, an and-one) is his own defender's (Matchup Defense's assignment),
//   else the usual draw. Times careful below when the defender is in foul trouble
// - at4/at5: a player with foulsNeededToFoulOut - 2 (4 of 6) or - 1 (5) fouls plays careful: × these on any foul he could be charged with
//   (on top of the period's foul-trouble factor)
// (coaching audit L3: at4 0.4 before, 0.45-0.48 five-foul players per team game, NBA ~0.35)
export const SIM_FIX_FOULS = { defender: 0.6, at4: 0.3, at5: 0.2 };

// Score effects (sim audit rec 2): a team leading by more than from points eases up and the trailing team presses: the leader's make
// probability - make × min(1, (lead - from) / span), the trailer's + the same (in the second half and overtime). And the minutes-by-score
// rule (SIM_FIX_FATIGUE.blowout) only rests the leading team's stars: the trailing team keeps its stars on plan until garbage time
export const SIM_FIX_SCORE = { from: 3, span: 10, make: 0.035 };

// And-ones (sim audit rec 7: ~3.4 a team game vs the NBA's ~1.5-2): with Game Sim Fixes the and-one chance of a made drive or putback
// is × rim, of a post-up × post, and the free throws come back as two-shot fouls on misses (probMissAndFoul × missFoul at the rim and in
// the post), so free throws per shot stay about the same
export const SIM_FIX_AND_ONE = { rim: 0.38, post: 0.4, missFoul: 1.2 };

// Defense audit (docs/audit-defense-tracking.md "Applied"), with Game Sim Fixes and Matchup Defense:
// - stealOnBall / blockOnBall: the share of a steal's (block's) credit weight that goes to the ball handler's own defender (the shot's rim
//   protector at the rim, else the shooter's defender); only who is credited changes, the same random number is drawn
// - stealCap: the steal credit's soft cap (STEAL_WEIGHT_SOFT_CAP, 1.6 without Game Sim Fixes)
// - blockCap / blockExcess: the block credit's soft cap (a weight above blockCap × the five's mean keeps blockExcess of the excess), like
//   the steal's (Game Sim Fixes alone)
// - rimHelp / rimHelpCenter / protSlack: at the rim the protector's interior defense moves the make (on the
//   team-defense scale, × 0.25 like the rest), his composite minus rimHelpCenter (the league's mean protector); the drive's own
//   defender protects the rim when his
//   interior defense is within protSlack of the best on the floor
// - deflTov / deflPass: tracking only (hustle stats, no random number): the share of non-steal turnovers and of passes into shots
//   credited as deflections to the defender of the ball handler or passer
// Sim audit 3 #8: the share of the rim protector's value (loadTeams' simRimProt) from an idef-led composite, the rest from the interior
// defense composite (Game Sim Fixes)
export const RIM_PROT_BLEND = 0.8;

export const DEFENSE_AUDIT = {
	stealOnBall: 0.4,
	blockOnBall: 0.25,
	stealCap: 1.4,
	// (sim audit 3, second pass) the in-game fade of the steal credit (see GameSim.ratingArray)
	stlGameFrom: 2,
	stlGameDecay: 0.6,
	// ... and the rebound credit (both ends) once he has rebGameFrom rebounds (20-rebound games, triple-doubles)
	rebGameFrom: 13,
	rebGameDecay: 0.92,
	// (sim audit 3 #10: 3 -> 4, blocks spread back a little to the leaders; 5-block games were ~70 a season)
	blockCap: 4,
	blockExcess: 0.4,
	// The rebound credit's soft cap (sim audit 3 #10), as blockCap
	rebCap: 1.4,
	rebExcess: 0.5,
	rimHelp: 1.5,
	rimHelpCenter: 0.553,
	protSlack: 0.05,
	deflTov: 0.35,
	deflPass: 0.06,
};

// Offense audit S2 (Game Sim Fixes): by the shooter's creation rank in the five (0 = best creator), the self-creation chance (Realistic
// Play Types) and the assist chance of a self-created shot and of the others' shots. The lead creator creates most of his own shots
// and few of those are assisted; the fourth and fifth (mostly bigs and spot-up players) rarely create and are assisted more
export const SIM_FIX_CREATION_RANK = {
	self: [1.3, 1.0, 0.75, 0.45, 0.35],
	astSelf: [0.65, 0.85, 0.95, 1.0, 1.0],
	astOther: [0.8, 0.9, 0.95, 1.0, 1.05],
	// (sim audit 3 #2: assists piled up on the lead creator, 135 15-assist games a season vs the NBA's ~35-60) the chance that the pass
	// into an assisted shot is credited to the creator of the possession when he is the five's lead creator; otherwise the assist goes
	// to a teammate by the flatter self-created-two draw (PLAY_TYPES.astSelfPower), which can still be him
	leadPasserKeep: 0.5,
	// (sim audit 3, second pass) an assist goes to a passer with more than astGameFrom assists in this game astGameDecay ^ (the
	// excess) as often, else to a teammate by the flatter draw (triple-doubles ~200 and 15-assist games ~70 a season vs the NBA's
	// ~120-150 and ~35-60): GameSim.drawAssist
	astGameFrom: 8,
	astGameDecay: 0.85,
	// ...and both his assist and his rebound credit × tdGameDecay per unit of the smaller of his rebounds and assists above
	// tdGameFrom: the triple-doubles were stars' 27 / 13.5 / 11.6 nights, ~210 a season
	tdGameFrom: 5,
	tdGameDecay: 0.85,
};
