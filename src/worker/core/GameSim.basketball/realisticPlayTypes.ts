// Realistic Play Types (the realisticPlayTypes League extra, see docs/native-features.md): moves the sim's play-type mix (as Advanced
// Tracking Stats classifies it) toward the NBA's. Fewer post-ups (the post draw is scaled down, the shots go to drives and pull-ups),
// more self-created possessions for ball handlers (a shooter who can create is sometimes his own creator: pick-and-roll ball handler and
// isolation), more putbacks by the offensive rebounder, a little more transition. It needs the realistic possession model and Spacing &
// Shot Creation (on for new leagues); without them, or with the setting off, nothing here is used and no random number is drawn.
// The league totals stay the same: the make and assist constants re-center them.
export const PLAY_TYPES = {
	// Multiplier on the post-up draw of the two-point shot selection
	post: 0.4,
	// Multiplier on the mid-range draw of self-created shots (pull-ups)
	selfMid: 1.15,
	// Chance that a shooter who is not the creator creates for himself: slope * (his creation composite - min), capped at max
	selfSlope: 1.7,
	selfMin: 0.25,
	selfMax: 0.8,
	// Offensive rebounds: chance of a quick shot (stock 0.34), and the chance that the quick shot is the rebounder's putback
	orbQuick: 0.62,
	orbRebounder: 0.85,
	// Multiplier on the at-rim draw of shots created by someone else (fewer cuts)
	otherRim: 0.6,
	// Multiplier on the half-court search time (the quicker putbacks and transition would otherwise raise the pace)
	halfCourt: 1.06,
	// Multiplier on the transition chances
	transition: 1.2,
	// Multipliers on the three-point draw and the two-point make probability, and on the assisted probability (keep league totals)
	three: 1.11,
	// pt2: the three-point draw of self-created shots (pull-ups) and of shots created by someone else (catch-and-shoot)
	selfThree: 1,
	otherThree: 1,
	// (sim audit 3 #1: -0.042 -> -0.04, re-centered after the play-type deltas below)
	// (sim audit 3, second pass: -0.04 -> -0.053, re-centered after the shot-diet changes moved mid-range shots to the rim)
	make2: -0.053,
	// Sim audit rec 4: the make by play context on top of make2 (it was flat on every two, so cuts were worth 1.03 points a play vs the
	// NBA's ~1.28, post-ups 0.72 vs ~0.97, putbacks 1.34 vs ~1.08): a finish off a pass (cut, lob, roll man), a transition finish (the
	// larger of the two), a post-up, and a putback (on top of nothing: putbacks didn't get make2)
	// (sim audit 3 #6: putbacks were still the best play at 1.24 PPP, post-ups the worst at 0.87, cuts 1.19: rim assisted 0.07 -> 0.13,
	// post 0.06 -> 0.16, putback -0.10 -> -0.22)
	makeRimAssisted: 0.13,
	makeTransition: 0.05,
	makePost: 0.16,
	makePutBack: -0.22,
	// Multiplier on the shooting-foul chance of two-point shots (fewer post-ups and more pull-ups would draw fewer free throws)
	foul2: 1.18,
	ast: 1.6,
	// Extra multiplier on the assisted chance of self-created twos (a handoff or re-screen into the drive; the classifier keeps them the
	// handler's play), so league assists stay where they were
	astSelfTwo: 1.55,
	// pt2: multiplier on the assisted chance of self-created threes (more of a creator's threes are his own pull-ups, so the
	// catch-and-shoot share of threes is NBA-like)
	astSelfThree: 0.92,
	// Power on the creation composite when picking who set up a self-created two (the creator's pass uses CREATION_POWER)
	astSelfPower: 2,
};
