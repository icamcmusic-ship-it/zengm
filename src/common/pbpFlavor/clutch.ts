import { formatClock } from "../formatClock.ts";
import { Rng } from "./rng.ts";

// Flavor wording for game-winning / game-tying / game-saving plays (event log, news feed, player feats, box score notes). Built only from
// the sim's own clutch-play record (ClutchMeta), so it works with play-by-play logging off, and seeded by gid + the play's index like the
// rest of the flavor engine, so the same game always reads the same. Never touches Math.random.

export type ClutchShotType =
	| "atRim"
	| "tipIn"
	| "putBack"
	| "lowPost"
	| "midRange"
	| "threePointer"
	| "ft";

export type ClutchPlayerRef = { pid: number; name: string };

export type ClutchMeta =
	| {
			kind: "winner" | "tying" | "forceOT";
			player: ClutchPlayerRef;
			shot: ClutchShotType;
			// How the final points came, when free throws finished it: "and1" = and-one after a made 2 (three-point play), "and1Three" = after a 3
			finish?: "and1" | "and1Three" | "twoFt" | "threeFt";
			time: number;
			elam: boolean;
			ast?: ClutchPlayerRef;
			def?: ClutchPlayerRef;
			// forceOT: "double" etc. (empty for the first overtime); tying: whether it forced a shootout
			otLabel?: string;
			shootout?: boolean;
	  }
	| {
			kind: "defense";
			play: "blk" | "stl" | "tov";
			player: ClutchPlayerRef;
			opp: ClutchPlayerRef;
			// Shot type that was blocked
			shot?: ClutchShotType;
			time: number;
			// Defensive team's lead when the play happened (0 = tied)
			lead: number;
	  }
	| {
			kind: "shootout";
			player: ClutchPlayerRef;
			opp: ClutchPlayerRef;
			// [winner, loser] makes and attempts (missing in games played before they were recorded)
			made?: [number, number];
			att?: [number, number];
	  };

type Link = (p: ClutchPlayerRef) => string;

const KIND_CODE = { winner: 1, tying: 2, forceOT: 3, defense: 4, shootout: 5 };

const clockPhrase = (rng: Rng, time: number, ft: boolean) => {
	if (time <= 0) {
		return ft
			? "with no time on the clock"
			: rng.pick([
					"at the buzzer",
					"as time expires",
					"at the horn",
					"with the clock hitting zero",
					"as the buzzer sounds",
					"just before the horn",
				]);
	}
	const c = formatClock(time);
	return rng.pick([
		`with ${c} seconds left`,
		`with ${c} seconds remaining`,
		`with ${c} left on the clock`,
		`with just ${c} seconds to go`,
		`with ${c} to play`,
		`with only ${c} seconds on the clock`,
	]);
};

const shotPhrase = (
	rng: Rng,
	shot: ClutchShotType,
	link: Link,
	def: ClutchPlayerRef | undefined,
) => {
	switch (shot) {
		case "threePointer":
			return rng.pick([
				"buries a step-back three",
				"drills a three from the wing",
				"splashes a corner three",
				"knocks down a pull-up three",
				"hits a deep three",
				"rises over the contest and buries a three",
			]);
		case "midRange":
			return rng.pick([
				"hits a pull-up jumper",
				"drains a fadeaway jumper",
				"knocks down a mid-range jumper",
				"rises up for a jumper from the elbow",
				"stops on a dime and drains the pull-up",
				"knocks down a jumper from the baseline",
				"rises over the defense for a jumper",
			]);
		case "lowPost":
			return rng.pick([
				"scores on a turnaround in the post",
				"banks in a hook shot",
				"spins baseline and scores",
				"backs down his man and scores",
				"drops in a jump hook",
				"powers up for a basket on the block",
			]);
		case "atRim": {
			const base = rng.pick([
				"finishes at the rim",
				"drives for a layup",
				"throws down a dunk",
				"scoops in a layup",
				"lays it in off the glass",
				"converts a layup in traffic",
			]);
			return def ? `${base} over ${link(def)}` : base;
		}
		case "tipIn":
			return rng.pick([
				"tips it in",
				"taps in the miss",
				"gets a fingertip on it and tips it home",
				"taps it back in",
				"tips in the rebound",
				"keeps it alive and tips it in",
			]);
		case "putBack":
			return rng.pick([
				"puts back the miss",
				"cleans up the miss",
				"grabs the offensive rebound and puts it back",
				"follows the miss and scores",
				"scores on the putback",
				"gets the rebound and lays it back in",
			]);
		case "ft":
			return rng.pick([
				"sinks the free throw",
				"hits the free throw",
				"makes the free throw",
				"knocks down the free throw",
				"converts at the line",
				"drops in the free throw",
			]);
	}
};

// An unassisted game-winner or tying shot in the last seconds: the floor cleared for him (End-of-Game Intelligence's late-game isolations)
const isoShotPhrase = (
	rng: Rng,
	shot: ClutchShotType,
	link: Link,
	def: ClutchPlayerRef | undefined,
) => {
	switch (shot) {
		case "threePointer":
			return rng.pick([
				"clears out, sizes up his man and buries a step-back three",
				"goes one-on-one at the top of the key and drills a step-back three",
				"isolates on the wing and knocks down a pull-up three",
				"waves off the screen and hits a step-back three",
				"isolates up top and buries a pull-up three",
				"takes his man one-on-one and splashes a step-back three",
			]);
		case "midRange":
			return rng.pick([
				"clears out, sizes up his man and drains a step-back jumper",
				"goes one-on-one and hits a jab-step jumper",
				"isolates at the elbow and knocks down a fadeaway",
				"waves everyone away and rises up for a pull-up jumper",
				"isolates on the wing and drains a pull-up jumper",
				"sizes up his man at the elbow and hits a fadeaway",
			]);
		case "atRim": {
			const base = rng.pick([
				"clears out and drives for a layup",
				"isolates at the top of the key and gets all the way to the rim",
				"goes one-on-one and attacks the basket for a layup",
				"clears out, sizes up his man and drives for a layup",
				"isolates on the wing and drives to the rim for a layup",
				"waves everyone away and gets to the rim",
			]);
			return def ? `${base} over ${link(def)}` : base;
		}
		default:
			return shotPhrase(rng, shot, link, def);
	}
};

export const clutchFlavorText = (
	meta: ClutchMeta,
	gid: number,
	index: number,
	link: Link,
) => {
	const rng = new Rng(gid, 9100 + index * 17 + KIND_CODE[meta.kind]);
	const who = link(meta.player);

	if (meta.kind === "shootout") {
		const line =
			meta.made && meta.att
				? `, ${meta.made[0]} of ${meta.att[0]} to ${meta.made[1]} of ${meta.att[1]},`
				: "";
		return `${who} ${rng.pick([
			"outduels",
			"beats",
			"outshoots",
			"gets the better of",
			"tops",
			"edges",
		])} ${link(meta.opp)}${line} in a shootout`;
	}

	if (meta.kind === "defense") {
		let action;
		if (meta.play === "blk") {
			const s = meta.shot;
			action =
				s === "threePointer"
					? rng.pick([
							`blocks ${link(meta.opp)}'s three-point try`,
							`gets a hand on ${link(meta.opp)}'s three`,
							`blocks the three-point attempt of ${link(meta.opp)}`,
							`gets a piece of ${link(meta.opp)}'s three`,
							`swats away ${link(meta.opp)}'s three`,
							`rejects ${link(meta.opp)}'s three-pointer`,
						])
					: s === "atRim" || s === "tipIn" || s === "putBack"
						? rng.pick([
								`blocks ${link(meta.opp)} at the rim`,
								`swats ${link(meta.opp)}'s layup`,
								`rejects ${link(meta.opp)} at the basket`,
								`sends back ${link(meta.opp)}'s shot at the rim`,
								`denies ${link(meta.opp)} at the rim`,
								`stuffs ${link(meta.opp)} at the basket`,
							])
						: rng.pick([
								`blocks ${link(meta.opp)}'s jumper`,
								`rejects ${link(meta.opp)}'s shot`,
								`gets a piece of ${link(meta.opp)}'s jumper`,
								`swats ${link(meta.opp)}'s jumper`,
								`blocks the shot of ${link(meta.opp)}`,
								`gets a hand on ${link(meta.opp)}'s jumper`,
							]);
		} else if (meta.play === "stl") {
			action = rng.pick([
				`picks ${link(meta.opp)}'s pocket`,
				`strips ${link(meta.opp)}`,
				`steals the ball from ${link(meta.opp)}`,
				`takes the ball away from ${link(meta.opp)}`,
				`comes up with a steal from ${link(meta.opp)}`,
				`swipes it from ${link(meta.opp)}`,
			]);
		} else {
			action = rng.pick([
				`forces ${link(meta.opp)} into a turnover`,
				`pressures ${link(meta.opp)} into a turnover`,
				`forces a turnover from ${link(meta.opp)}`,
				`gets ${link(meta.opp)} to cough it up`,
				`harasses ${link(meta.opp)} into a giveaway`,
				`forces ${link(meta.opp)} to give it up`,
			]);
		}
		const end =
			meta.lead > 0
				? rng.pick([
						"to preserve the win",
						"to protect the lead",
						"to seal it",
						"to lock up the win",
						"to hold on",
						"to secure the victory",
					])
				: rng.pick([
						"in a tie game to set up the win",
						"with the score tied to save the game",
						"with the game tied to give his team the last word",
						"in a tie game to keep the win within reach",
						"with the score even to set up the winner",
						"in a tie game, and his team takes it from there",
					]);
		return `${who} ${action} ${clockPhrase(rng, meta.time, false)} ${end}`;
	}

	let action;
	if (meta.finish === "and1") {
		action = rng.pick([
			"converts the three-point play",
			"completes the and-one",
			"scores through the foul and makes the free throw",
			"finishes the and-one",
			"scores and adds the free throw",
			"turns it into a three-point play",
		]);
	} else if (meta.finish === "and1Three") {
		action = rng.pick([
			"completes the four-point play",
			"hits the three, draws the foul and makes the free throw",
			"turns it into a four-point play",
			"finishes the four-point play",
			"converts a four-point play",
			"buries a three through contact and adds the free throw",
		]);
	} else if (meta.finish === "twoFt") {
		action = rng.pick([
			"sinks both free throws",
			"hits a pair of free throws",
			"makes both free throws",
			"knocks down two free throws",
			"goes 2-for-2 at the line",
			"converts both at the line",
		]);
	} else if (meta.finish === "threeFt") {
		action = rng.pick([
			"sinks all three free throws",
			"makes all three free throws",
			"goes 3-for-3 at the line",
			"knocks down three straight free throws",
			"hits all three at the line",
			"converts all three free throws",
		]);
	} else if (
		!meta.ast &&
		(meta.elam || meta.time <= 24) &&
		(meta.shot === "threePointer" ||
			meta.shot === "midRange" ||
			meta.shot === "atRim") &&
		rng.random() < 0.65
	) {
		action = isoShotPhrase(rng, meta.shot, link, meta.def);
	} else {
		action = shotPhrase(rng, meta.shot, link, meta.def);
		if (meta.ast) {
			action += rng.pick([
				`, set up by ${link(meta.ast)},`,
				` off a feed from ${link(meta.ast)}`,
				` on a pass from ${link(meta.ast)}`,
				`, assisted by ${link(meta.ast)},`,
				` after a pass from ${link(meta.ast)}`,
				`, found by ${link(meta.ast)},`,
			]);
		}
	}

	const clock = meta.elam
		? ""
		: ` ${clockPhrase(rng, meta.time, meta.shot === "ft")}`;

	let end;
	if (meta.kind === "winner") {
		end = rng.pick([
			"to win it",
			"to win the game",
			"for the win",
			"for the game-winner",
			"to give his team the win",
			"for the victory",
		]);
	} else if (meta.kind === "forceOT") {
		const ot = meta.otLabel ? `${meta.otLabel} overtime` : "overtime";
		end = rng.pick([
			`to force ${ot}`,
			`to send it to ${ot}`,
			`to send the game to ${ot}`,
			`and we're headed to ${ot}`,
			`to extend the game into ${ot}`,
			`to set up ${ot}`,
		]);
	} else {
		end = meta.shootout
			? rng.pick([
					"to force a shootout",
					"to send it to a shootout",
					"to set up a shootout",
					"to take it to a shootout",
					"and it's going to a shootout",
					"to force the shootout",
				])
			: rng.pick([
					"to tie it",
					"to tie the game",
					"to even it up",
					"to knot the score",
					"to pull even",
					"to level it",
				]);
	}

	return `${who} ${action}${clock} ${end}`;
};
