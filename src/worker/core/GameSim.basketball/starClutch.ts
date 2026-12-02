// Star & Clutch Calibration (the starClutchCal setting of the League extras, see docs/native-features.md). Needs Matchup Defense. Off: none
// of this runs and no random numbers change. Constants only; the sim code is in GameSim (pickShooter, doShot, the clutch hooks)

// Defensive attention by load. Matchup Defense already caps a shooter's share of his five's shot weight above 0.30 and makes his shots
// harder above 0.32 (ATTENTION in matchupDefense.ts), which only the most extreme usage reaches; the multi-season test leagues still had
// the league-leading PER at 34 (NBA 31-32) and BPM at 15 (NBA 11-13), from efficiency: the top players' true shooting was .09-.12 above
// the league's (NBA about .06), with their two-pointers +.10 and threes +.04 over the league. In the NBA a player's shots get harder as
// the defense keys on him. Now each shot loses make * (the shooter's share of the shot draw - ref) above ref, and every shot of that
// five gets back give * the expected loss of the five (the sum over its players of share * loss), since the help comes off the others: a
// five's expected make probability is about unchanged, so team scoring stays put, and the extra difficulty is on its main options.
// No random numbers are added
export const STAR = {
	ref: 0.21,
	make: 0.7,
	// ...times this on a jumper (three or mid-range): the defense keys on his drives and post-ups. With the full penalty on his threes
	// (and the share of the shot draw going with the three-point rating), the better a high-volume shooter was the worse his 3P% got.
	// Every three gets threeCal and every mid-range jumper midCal, so the league's 3P% and mid-range FG% stay put (the five's give-back
	// below still counts the full penalty)
	makeJumper: 0.3,
	// (second pass: -0.0555 / -0.045 -> -0.063 / -0.05 with gapK 0.09)
	threeCal: -0.063,
	midCal: -0.05,
	give: 1,
	// Sim audit rec 5 (superstar ceiling): the attention penalty × 1 + gapK × (his ovr - the defense's mean ovr on the court - gapRef),
	// at least 1, so a player far better than the five guarding him draws more of the defense (gapK 0.05: double the attention at gapRef +
	// 20 ovr). The five's give-back counts it, so team scoring stays put. (Sim audit 3 #2: 0.05 -> 0.14, the attention grows faster
	// above the gap: 40-point games ~230 a season vs the NBA's ~110-140, PER leader ~35)
	// (second pass: 0.14 -> 0.09 with the hot-night term below, which takes the 40-point nights instead)
	gapK: 0.09,
	gapRef: 5,
	// (sim audit 3, second pass) a hot night: every shot of a player with more than hotFrom points in the game loses hotMake ×
	// min(1, (pts - hotFrom) / hotSpan), so 40-point nights get rarer without taking volume from the stars' usual nights
	hotFrom: 28,
	hotSpan: 12,
	hotMake: 0.1,
	// ...and with the Shot Share Model his weight in the shooter draw × 1 - hotUsage × the same ramp
	hotUsage: 0.5,
};

export const starGapMult = (ovr: number, defOvr: number) => {
	const x = ovr - defOvr - STAR.gapRef;
	return x > 0 ? 1 + STAR.gapK * x : 1;
};

// Clutch time (the last 5 minutes of the final period or overtime, within 5). The test leagues had clutch FG% above the full game's
// (.468 vs .459; NBA about 4 points below), stars' usage going down in clutch time (25.6 vs 26.5; NBA up) and clutch +/- totals of
// +-110 to 130 (NBA leaders about +60 to +90): the winner of a close game outscored the loser by more in clutch time than in the NBA,
// partly through trailing teams fouling down 4-6 with up to a minute left, so the leader's free throws counted while the trailer's
// answers (starting 6+ down) did not
export const CLUTCH = {
	// Multiplier on the powers of the shooter and creator draws
	usage: 1.3,
	// Change to the make probability of every shot
	make: -0.035,
	// A team down 4 to 6 fouls on purpose inside foulAlways seconds, and 30% of the time inside foulSometimes (stock 35 and 60; scaled by
	// the coach's game management with Coaching Systems)
	foulAlways: 24,
	foulSometimes: 40,
};
