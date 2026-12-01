// The fourth content round (docs/pbp-ideas.md, the "text only" ideas): the words for the situations the session reads off the events it
// already gets. Stops in a row, a long rebound that starts a break, offensive rebounds on one trip, free-throw streaks and pressure free
// throws, a hack-a stretch, a three-shot foul, live-ball and dead-ball turnovers, a careless stretch, transition looks (the trailer, the
// hit-ahead pass, numbers, nobody back), inbound sets, a designed play out of a timeout, cold-shooter returns, quarter highs, makes from
// one spot, a microwave scorer off the bench, a glue guy's pass, the shimmy, 20-20 and five-by-five nights, the halftime numbers, the
// closing lineup, wholesale substitutions, icing a shooter, fans leaving a blowout, the overtime and final framing, and the injured
// player's status. Like the rest of the layer it only words what happened, from the session's seeded generator: never a game result.
import { pickV } from "./variety.ts";
import type { Rng } from "./rng.ts";
import { aNum, bare, cap, poss } from "./types.ts";
import { ordinal } from "./color.ts";

const WORDS = [
	"zero",
	"one",
	"two",
	"three",
	"four",
	"five",
	"six",
	"seven",
	"eight",
	"nine",
	"ten",
];
export const numWord = (n: number) => WORDS[n] ?? String(n);
const ORD = ["", "first", "second", "third", "fourth", "fifth", "sixth"];
export const ordWord = (n: number) => ORD[n] ?? `${n}th`;

// ---- defense ----
export const stopsLine = (
	rng: Rng,
	n: number,
	defense: string,
	offense: string,
) =>
	pickV(rng, [
		`That's ${numWord(n)} straight stops for ${defense}.`,
		`${cap(numWord(n))} empty trips in a row for ${offense}.`,
		`${cap(defense)} have gotten ${numWord(n)} stops in a row.`,
		`${cap(offense)} come up empty again: ${numWord(n)} straight trips without a point.`,
		`${cap(numWord(n))} stops in a row now for ${defense}.`,
		`${cap(defense)} keep getting stops: that's ${numWord(n)} straight.`,
	]);

// ---- rebounding ----
// (a rebound text without its period, as rebText gives it)
export const longRebound = (rng: Rng, name: string) =>
	pickV(rng, [
		`Long rebound off the three; ${name} grabs it near the free-throw line, and they're off`,
		`The miss caroms long, ${name} runs it down and pushes`,
		`${name} tracks down the long rebound and starts the break`,
		`Long rebound, and ${name} has it in stride going the other way`,
		`The three comes off long, and ${name} grabs it on the run`,
		`${name} gathers the long carom and they're running`,
	]);

export const tripChances = (
	rng: Rng,
	name: string,
	chances: number,
	own: number,
	putback: boolean,
) =>
	putback && own >= 2
		? pickV(rng, [
				`${name} won't be denied: his own miss for the ${ordWord(own)} time on the trip, and he finally puts it in.`,
				`${name} keeps going back up until it drops: ${numWord(own)} offensive boards on the trip.`,
				`${name} gets his own miss again and finally scores: ${numWord(own)} offensive rebounds on one trip.`,
				`Relentless from ${name}: his own miss for the ${ordWord(own)} time, and this time it goes.`,
				`${name} just keeps going after it, and the ${ordWord(own + 1)} try drops.`,
				`${name} refuses to give it up: ${numWord(own)} offensive boards of his own, then the basket.`,
			])
		: pickV(rng, [
				`${cap(ordWord(chances))} chance on the trip, and finally it goes.`,
				`${cap(numWord(chances - 1))} offensive rebounds on the possession before it drops.`,
				`They kept the ball alive, and the ${ordWord(chances)} try is the one.`,
				`It took ${numWord(chances)} tries, but it goes.`,
				`They kept at it, and the ${ordWord(chances)} shot of the trip drops.`,
				`${cap(numWord(chances))} shots on the trip, and the last one falls.`,
			]);

export const orbCount = (rng: Rng, name: string, n: number) =>
	pickV(rng, [
		`That's ${poss(name)} ${ordinal(n)} offensive rebound.`,
		`${name} has ${n} offensive boards already.`,
		`${n} offensive rebounds now for ${name}.`,
		`${name} is at ${n} on the offensive glass.`,
		`Another one off the offensive glass for ${name}: ${n}.`,
		`${name} has gone and gotten ${n} of his team's misses.`,
	]);

// ---- free throws and fouls ----
export const ftStreak = (rng: Rng, name: string, n: number) =>
	pickV(rng, [
		`${name} has made ${n} straight from the line tonight.`,
		`That's ${n} free throws in a row for ${name}.`,
		`${name} hasn't missed at the line in a while: ${n} straight.`,
		`${name} has hit ${n} in a row at the line.`,
		`${name} keeps knocking them down at the stripe: ${n} in a row.`,
		`${name} keeps it going at the line: ${n} straight.`,
	]);

export const ftStreakEnded = (rng: Rng, name: string, n: number) =>
	pickV(rng, [
		`That ends a run of ${n} straight makes at the line for ${name}.`,
		`${poss(name)} streak of ${n} straight free throws is over.`,
		`${name} finally misses at the line after ${n} straight.`,
		`The streak at the line ends at ${n} for ${name}.`,
		`${n} in a row, and then a miss for ${name}.`,
		`${name} had made ${n} straight free throws. Not this one.`,
	]);

// m: the shooting team's margin before the trip. home: the shooter's team is at home (undefined: not known)
export const pressureFt = (
	rng: Rng,
	m: number,
	home: boolean | undefined,
): string | undefined => {
	const what =
		m >= 1
			? pickV(rng, [
					"Two shots to put it away.",
					"Two free throws that could ice it.",
					"Two shots to make it a two-possession game.",
					"A chance to stretch the lead from the line.",
					"Two free throws with the game on the line.",
					"Two shots that could all but end it.",
				])
			: m === 0
				? pickV(rng, [
						"Two shots to break the tie.",
						"A tie game, and two free throws coming.",
						"Two shots with the score level.",
						"Two free throws to go in front.",
						"Two shots to take the lead in a tie game.",
						"The tie can be broken at the line.",
					])
				: m === -1
					? pickV(rng, [
							"Two shots to take the lead.",
							"Down one, two shots to go ahead.",
							"Two free throws, and a chance to go in front.",
							"Make both and they lead.",
							"Two shots to flip the lead.",
							"One makes it a tie, two make it a lead.",
						])
					: m === -2
						? pickV(rng, [
								"Two shots to tie it.",
								"Down two, two shots to tie.",
								"Two free throws to pull even.",
								"Make both and it's tied.",
								"Two shots to level the score.",
								"Two free throws to erase the deficit.",
							])
						: undefined;
	if (!what) {
		return undefined;
	}
	const crowd =
		home === undefined
			? ""
			: home
				? pickV(rng, [
						" The building is roaring.",
						" The home crowd is on its feet.",
						" The noise is deafening.",
						" The fans are on their feet.",
						" The arena is rocking.",
						" Every fan in the building is standing.",
					])
				: pickV(rng, [
						" The crowd is doing everything it can to rattle him.",
						" The noise is deafening behind the basket.",
						" The fans behind the basket are waving everything they have.",
						" Boos rain down as he steps to the line.",
						" The home crowd is screaming at him.",
						" The arena is as loud as it has been all night.",
					]);
	return what + crowd;
};

export const hackA = (
	rng: Rng,
	name: string,
	ft: number | undefined,
	fta: number | undefined,
) =>
	fta !== undefined && ft !== undefined && fta >= 4
		? pickV(rng, [
				`They'll live with ${name} at the line: he's ${ft}-of-${fta} tonight.`,
				`They send ${name} to the line on purpose; he's ${ft}-of-${fta} from there tonight.`,
				`Hack-a-${name}: he's ${ft}-of-${fta} at the line tonight.`,
				`The foul is on purpose. ${name} is ${ft}-for-${fta} on free throws.`,
				`${ft}-of-${fta} tonight: they'll put ${name} at the line.`,
				`They'd rather see ${name} at the line, where he's ${ft}-of-${fta}.`,
			])
		: pickV(rng, [
				`They send ${name} to the line on purpose; he's not a good free-throw shooter.`,
				`They'll take their chances with ${name} at the line.`,
				`A deliberate foul: they want ${name} shooting free throws.`,
				`Hack-a-${name}: they'll make him earn it at the line.`,
				`They grab ${name} on purpose. Free throws aren't his strength.`,
				`The foul is intentional: ${name} at the line is the matchup they want.`,
			]);

export const threeShotFoul = (rng: Rng, fouler: string, shooter: string) =>
	pickV(rng, [
		`Never jump at a shooter: ${fouler} bites, and ${shooter} goes to the line for three.`,
		`You can't foul a jump shooter. ${fouler} gets too close, and ${shooter} gets three free throws.`,
		`${fouler} flies at ${shooter} and catches him: three shots.`,
		`${fouler} gets into ${poss(shooter)} landing space. Three free throws.`,
		`A foul on the three-point try: ${fouler} makes contact, and ${shooter} gets three.`,
		`${fouler} closes out too hard on ${shooter}: three shots.`,
	]);

export const flopAside = (rng: Rng, fouler: string) =>
	pickV(rng, [
		`${fouler} went down looking for the charge, but he was still moving.`,
		`${fouler} wanted a charge; the officials saw a block.`,
		`${fouler} flops, but the call goes against him.`,
		`${fouler} hits the floor hoping for a charge. Blocking foul.`,
		`No charge for ${fouler}: his feet weren't set.`,
		`${fouler} sold it, but the officials didn't buy it.`,
	]);

// ---- turnovers ----
export const liveBall = (rng: Rng, offense: string) =>
	pickV(rng, [
		`Live-ball turnover, and ${offense} make them pay.`,
		`Points off the steal for ${offense}.`,
		`That's what a live-ball turnover costs you.`,
		`The steal turns straight into points for ${offense}.`,
		`${cap(offense)} cash in on the live-ball turnover.`,
		`Live-ball turnovers hurt, and that one did.`,
	]);

export const deadBall = (rng: Rng, team: string) =>
	pickV(rng, [
		`A dead-ball turnover at least, so ${team} can set their defense.`,
		`At least it's a dead ball: ${team} get back and set up.`,
		`Dead ball, so ${team} can at least get their defense set.`,
		`No fast break off that one: ${team} have time to get back.`,
		`It goes out of bounds, so ${team} can set up.`,
		`A dead-ball giveaway: ${team} can get matched up.`,
	]);

export const tovStreak = (rng: Rng, name: string, n: number, mins: number) =>
	pickV(rng, [
		`That's ${numWord(n)} giveaways in ${mins <= 1 ? "about a minute" : `${mins} minutes`} for ${name}.`,
		`A careless stretch for ${name}: ${numWord(n)} turnovers in ${mins <= 1 ? "about a minute" : `${mins} minutes`}.`,
		`${name} has given it away ${numWord(n)} times in ${mins <= 1 ? "about a minute" : `${mins} minutes`}.`,
		`${name} is being loose with the ball: ${numWord(n)} turnovers in ${mins <= 1 ? "about a minute" : `${mins} minutes`}.`,
		`${name}: ${numWord(n)} turnovers in ${mins <= 1 ? "about a minute" : `${mins} minutes`}. He needs to slow down.`,
		`The ball keeps getting away from ${name}: ${numWord(n)} giveaways in ${mins <= 1 ? "about a minute" : `${mins} minutes`}.`,
	]);

export const collision = (rng: Rng) =>
	pickV(rng, [
		"Collision in the lane, and the whistle goes against the offense. ",
		"Bodies on the floor in the paint. Here's the call: ",
		"A big collision in the lane, and down they both go. ",
		"Contact in the paint, and a whistle. The call: ",
		"They meet at the restricted area, and the official signals: ",
		"A collision under the basket. The ruling: ",
	]);

// ---- transition (sentences that go before the shot) ----
export const trailer = (rng: Rng, name: string) =>
	pickV(rng, [
		`${name} trails the play and spots up.`,
		`The trailer, ${name}, sets up behind the play.`,
		`${name} comes up the floor late as the trailer.`,
		`${name} trails the break and finds a spot.`,
		`${name} is the trailer, arriving late behind the play.`,
		`Late up the floor comes ${name}, trailing the play.`,
	]);

export const hitAhead = (rng: Rng, passer: string, name: string) =>
	pickV(rng, [
		`${passer} hits it ahead to ${name}.`,
		`${passer} throws it ahead, and ${name} has it in stride.`,
		`${passer} pushes it ahead to ${name}, who doesn't need a dribble.`,
		`${passer} gets it ahead to ${name} with one pass.`,
		`A long pass ahead from ${passer} finds ${name}.`,
		`${passer} looks ahead and hits ${name} in stride.`,
	]);

export const numbers = (rng: Rng, offense: string) =>
	pickV(rng, [
		"It's a 3-on-1 the other way.",
		`${cap(offense)} have numbers.`,
		"They're off, with numbers.",
		`${cap(offense)} have a numbers advantage the other way.`,
		`It's ${offense} with numbers on the break.`,
		`Numbers for ${offense} going the other way.`,
	]);

export const nobodyBack = (rng: Rng, defense: string) =>
	pickV(rng, [
		`Nobody gets back for ${defense}.`,
		`${cap(defense)} are slow getting back, and it costs them.`,
		`Not a soul back for ${defense}.`,
		`${cap(defense)} don't get back in time.`,
		`Nobody back for ${defense}, and it's easy.`,
		`${cap(defense)} are caught watching, and nobody gets back.`,
	]);

export const sprintBack = (rng: Rng, d: string) =>
	pickV(rng, [
		`${d} sprints the floor and turns a layup into a contested miss.`,
		`Great hustle back from ${d} to contest it.`,
		`${d} gets back just in time to bother the shot.`,
		`${d} runs it down and gets a hand up.`,
		`${d} hustles back and contests.`,
		`A sprint back from ${d} makes it a tough look.`,
	]);

// ---- sets out of a dead ball ----
export const inboundSet = (
	rng: Rng,
	offense: string,
	name: string,
	baseline: boolean,
	pass: boolean,
) =>
	baseline
		? pickV(rng, [
				`${cap(offense)} run a box set on the baseline inbound.`,
				`Baseline out-of-bounds play for ${offense}.`,
				`${cap(offense)} line up for a baseline inbound play.`,
				`${cap(offense)} have a play drawn up from under the basket.`,
				`An out-of-bounds set under the basket for ${offense}.`,
				`${cap(offense)} break out of a stack on the baseline inbound.`,
				...(pass
					? [
							`${cap(offense)} run their baseline out-of-bounds set for ${name}.`,
						]
					: []),
			])
		: pickV(rng, [
				`${cap(offense)} set up on the sideline out-of-bounds play.`,
				`A sideline inbound play for ${offense}.`,
				`${cap(offense)} run a play off the sideline inbound.`,
				`Sideline out of bounds, and ${offense} have a set ready.`,
				`${cap(offense)} go to a sideline out-of-bounds play.`,
				`A set play from the side for ${offense}.`,
				...(pass ? [`Sideline out-of-bounds set for ${name}.`] : []),
			]);

export const atoLead = (rng: Rng) =>
	pickV(rng, [
		"Out of the timeout: ",
		"Out of the timeout: ",
		"A designed look out of the timeout: ",
		"The play drawn up in the huddle: ",
		"Coming out of the timeout, a set play: ",
		"Right out of the huddle: ",
		"After the timeout, a called play: ",
		"The set they drew up in the timeout: ",
	]);

export const advanceLead = (rng: Rng) =>
	pickV(rng, [
		"They advance it to the frontcourt after the timeout: ",
		"Inbounding from the frontcourt after the timeout, ",
		"Advanced to the frontcourt after the timeout, ",
		"With the ball moved up after the timeout, ",
		"From the frontcourt out of the timeout, ",
		"After advancing it with the timeout, ",
	]);

export const twoForOneLead = (rng: Rng) =>
	pickV(rng, [
		"Going for the two-for-one, ",
		"Going for the two-for-one, ",
		"Hurrying it up to get the two-for-one, ",
		"Pushing for the two-for-one, ",
		"Looking to squeeze in two possessions, ",
		"With a two-for-one in mind, ",
	]);

export const lastShotLead = (rng: Rng) =>
	pickV(rng, [
		"Holding for the last shot, ",
		"Holding for the last shot, ",
		"After dribbling the clock down for the last shot, ",
		"Milking the clock for the last shot of the period, ",
		"Running down the clock for one shot, ",
		"Playing for the final shot, ",
	]);

// ---- players ----
export const coldEnds = (rng: Rng, name: string, k: number) =>
	pickV(rng, [
		`${name} ends a streak of ${k} straight misses.`,
		`${name} had missed his last ${k}. Finally one drops.`,
		`That snaps ${poss(name)} skid of ${k} straight misses.`,
		`${name} finally gets one to go after ${k} straight misses.`,
		`${k} misses in a row, and then that one for ${name}.`,
		`The drought is over for ${name}: he had missed ${k} straight.`,
	]);

export const quarterHigh = (
	rng: Rng,
	name: string,
	pts: number,
	which: string,
) =>
	pickV(rng, [
		`${pts} in the ${which} alone for ${name}.`,
		`${name} has ${pts} in the ${which} by himself.`,
		`${name} has ${pts} points in the ${which}.`,
		`${pts} for ${name} in the ${which} alone.`,
		`${name} is putting up a big ${which}: ${pts} already.`,
		`It's been ${poss(name)} ${which}: ${pts} points.`,
	]);

export const spotMakes = (
	rng: Rng,
	name: string,
	n: number,
	zone: "mid" | "post",
) =>
	zone === "mid"
		? pickV(rng, [
				`That's ${poss(name)} ${ordWord(n)} make from midrange tonight.`,
				`${name} keeps cashing in from midrange: ${numWord(n)} tonight.`,
				`${cap(numWord(n))} makes from midrange for ${name}.`,
				`${name} is comfortable in the midrange: that's ${numWord(n)}.`,
				`Another midrange make for ${name}, his ${ordWord(n)}.`,
				`${name} has found his spot in the midrange: ${numWord(n)} makes there.`,
			])
		: pickV(rng, [
				`${cap(numWord(n))} baskets on the block for ${name} tonight.`,
				`${name} is living on the block: that's ${numWord(n)} post buckets.`,
				`Another post basket for ${name}, his ${ordWord(n)}.`,
				`${name} keeps scoring on the block: ${numWord(n)} tonight.`,
				`${cap(numWord(n))} post buckets now for ${name}.`,
				`${name} has been unstoppable on the block: ${numWord(n)} baskets there.`,
			]);

export const microwave = (rng: Rng, name: string, pts: number, mins: number) =>
	pickV(rng, [
		`Instant offense off the bench: ${pts} points in ${mins <= 1 ? "about a minute" : `${mins} minutes`} for ${name}.`,
		`${name} has been a microwave since he checked in: ${pts} points already.`,
		`${pts} quick points off the bench for ${name}.`,
		`${name} came in ready to score: ${pts} already.`,
		`A big lift off the bench: ${name} has ${pts} since checking in.`,
		`${name} has heated up in a hurry: ${pts} points off the bench.`,
	]);

export const glueGuy = (rng: Rng, name: string) =>
	pickV(rng, [
		`Glue-guy stuff from ${name}: the right pass at the right time.`,
		`${name} doesn't need the ball to help; he makes the simple play.`,
		`${name} makes the extra pass, the kind of play that never shows up in the highlights.`,
		`The right read from ${name}: he moves it on to the open man.`,
		`${name} keeps the ball moving. Smart basketball.`,
		`Unselfish play by ${name}, who gives up a decent shot for a better one.`,
	]);

export const shimmy = (rng: Rng, name: string) =>
	pickV(rng, [
		`${name} hits the three and shimmies back up the floor.`,
		`${name} gives a little shimmy on the way back.`,
		`${name} lets the shoulders do the talking after that three.`,
		`A shimmy from ${name} as he backpedals.`,
		`${name} has some fun with that one: a shimmy back up the floor.`,
		`The shoulders go after that three from ${name}.`,
	]);

export const twentyTwenty = (rng: Rng, name: string, a: string, b: string) =>
	pickV(rng, [
		`A 20-20 night for ${name}: ${a} and ${b}.`,
		`${name} has a 20-20: ${a} and ${b}.`,
		`20-20 for ${name}: ${a} and ${b}.`,
		`A rare 20-20 for ${name}: ${a} and ${b}.`,
		`${name} gets to 20-20: ${a} and ${b}.`,
		`${a} and ${b} for ${name}: a 20-20 game.`,
	]);

export const fiveByFive = (rng: Rng, name: string) =>
	pickV(rng, [
		`A five-by-five for ${name}: at least 5 points, rebounds, assists, steals and blocks.`,
		`${name} fills every column: a five-by-five.`,
		`A five-by-five for ${name}: at least 5 in every column.`,
		`${name} has a five-by-five: 5 or more points, rebounds, assists, steals and blocks.`,
		`A rare five-by-five from ${name}.`,
		`${name} does a little of everything: a five-by-five.`,
	]);

// ---- the game around it ----
export const halftimeLeaders = (
	rng: Rng,
	name: string,
	pts: number,
	reb: number,
	team: string,
	pct: number | undefined,
) => {
	const shoot = pct === undefined ? "" : `, ${team} shooting ${pct} percent`;
	return pickV(rng, [
		`At the half: ${name} ${pts} and ${reb}${shoot}.`,
		`Halftime numbers: ${name} has ${pts} points and ${reb} rebounds${shoot}.`,
		`Through two quarters, ${name} leads the way with ${pts} and ${reb}${shoot}.`,
		`The first-half leader: ${name}, ${pts} points and ${reb} boards${shoot}.`,
		`${name} has ${pts} and ${reb} at the break${shoot}.`,
		`At the break, ${name} is the story: ${pts} points, ${reb} rebounds${shoot}.`,
	]);
};

export const assistsAtHalf = (
	rng: Rng,
	ast: number,
	fg: number,
	team: string,
) =>
	pickV(rng, [
		`${ast} assists on ${fg} baskets at the half for ${team}.`,
		`${cap(team)} have assisted on ${ast} of their ${fg} baskets in the first half.`,
		`The ball is moving for ${team}: ${ast} assists on ${fg} field goals at the half.`,
		`${ast} of ${poss(bare(team))} ${fg} first-half baskets were assisted.`,
		`Unselfish half for ${team}: ${ast} assists, ${fg} baskets.`,
		`${cap(team)} have ${ast} assists on ${fg} makes at the break.`,
	]);

export const threesAtHalf = (rng: Rng, tp: number, tpa: number, team: string) =>
	pickV(rng, [
		`${cap(team)} are ${tp}-of-${tpa} from three at the half.`,
		`${cap(team)} have made ${tp} of ${tpa} threes in the first half.`,
		`${tp}-for-${tpa} from deep in the first half for ${team}.`,
		`${cap(team)} went ${tp}-of-${tpa} from three in the half.`,
		`From three at the break, ${team} are ${tp}-of-${tpa}.`,
		`${cap(team)} have ${tp} threes in the first half, on ${tpa} attempts.`,
	]);

export const wholesale = (rng: Rng, n: number, team: string) =>
	pickV(rng, [
		`Wholesale changes: ${numWord(n)} new ${bare(team)}.`,
		`A hockey-line change for ${team}: ${numWord(n)} fresh players.`,
		`${cap(numWord(n))} new players at once for ${team}.`,
		`${cap(team)} change ${numWord(n)} at once.`,
		`A whole new group for ${team}: ${numWord(n)} subs.`,
		`${cap(team)} make a line change: ${numWord(n)} in, ${numWord(n)} out.`,
	]);

export const closingFive = (rng: Rng, team: string) =>
	pickV(rng, [
		`${cap(team)} have their starting five back out there to close it.`,
		`${cap(poss(team))} closing lineup is on the floor: the starters.`,
		`The starters are back for ${team} to finish it.`,
		`${cap(team)} go with their starting five down the stretch.`,
		`${cap(team)} will close with the starters.`,
		`The first unit is back on the floor for ${team} for the finish.`,
	]);

export const iceShooter = (rng: Rng, name: string) =>
	pickV(rng, [
		`Timeout to ice ${name} before the free throws.`,
		`They'll make ${name} think about it before he shoots.`,
		`A timeout to make ${name} wait at the line.`,
		`They'll let ${name} think about those free throws.`,
		`Icing the shooter: ${name} has to wait.`,
		`A timeout before ${name} shoots. Let him think about it.`,
	]);

export const exits = (rng: Rng, mins: number) =>
	pickV(rng, [
		`Fans are heading for the exits with ${numWord(mins)} minutes left.`,
		`The seats are emptying out with ${numWord(mins)} minutes to play.`,
		`With ${numWord(mins)} minutes left, the fans start filing out.`,
		`People are heading to the parking lot with ${numWord(mins)} minutes left.`,
		`The crowd is thinning out with ${numWord(mins)} minutes to go.`,
		`Plenty of empty seats now, with ${numWord(mins)} minutes left.`,
	]);

// n: which overtime is starting
export const overtimeFrame = (rng: Rng, n: number) =>
	n === 1
		? pickV(rng, [
				"Free basketball!",
				"Bonus basketball, folks.",
				"Tied at the end of regulation: overtime!",
				"Overtime!",
				"Nobody could win it in regulation, so we play on.",
				"Extra time, and the fans are loving it.",
			])
		: n === 2
			? pickV(rng, [
					"Double overtime!",
					"We're headed to a second overtime.",
					"Two overtimes now!",
					"Still tied: a second overtime.",
					"Another overtime! That's two.",
					"Neither team will blink: double overtime.",
				])
			: n === 3
				? pickV(rng, [
						"Triple overtime!",
						"A third overtime!",
						"Three overtimes! Nobody wants this to end.",
						"Triple overtime, and nobody has any legs left.",
						"Still tied. We're going to a third overtime.",
						"Overtime number three!",
					])
				: pickV(rng, [
						`Overtime number ${n}!`,
						`${cap(aNum(n))} ${ordinal(n)} overtime!`,
						`${cap(numWord(n))} overtimes! This one is historic.`,
						`Still going: overtime number ${n}.`,
						`We're on to ${aNum(n)} ${ordinal(n)} overtime.`,
						`${cap(ordinal(n))} overtime, and both teams are running on fumes.`,
					]);

export const fouledOutNote = (rng: Rng, names: string[]) =>
	names.length === 1
		? pickV(rng, [
				`${names[0]} has fouled out and won't be part of it.`,
				`They'll have to do it without ${names[0]}, who has fouled out.`,
				`${names[0]} watches from the bench: fouled out.`,
				`No ${names[0]} in the extra period: he fouled out.`,
				`${names[0]} is out of fouls and out of this one.`,
				`One player who won't be in it: ${names[0]}, fouled out.`,
			])
		: names.length === 2
			? pickV(rng, [
					`${names[0]} and ${names[1]} have both fouled out.`,
					`Two players have fouled out: ${names[0]} and ${names[1]}.`,
					`${names[0]} and ${names[1]} are both out on fouls.`,
					`Neither ${names[0]} nor ${names[1]} will be out there: both fouled out.`,
					`Fouls have taken ${names[0]} and ${names[1]} out of it.`,
					`${names[0]} and ${names[1]} are on the bench with their last fouls used up.`,
				])
			: pickV(rng, [
					`${cap(numWord(names.length))} players have fouled out already.`,
					`${cap(numWord(names.length))} players are gone on fouls.`,
					`Fouls have claimed ${numWord(names.length)} players so far.`,
					`${cap(numWord(names.length))} players have fouled out of this one.`,
					`That's ${numWord(names.length)} players out on fouls.`,
					`The foul trouble has cost ${numWord(names.length)} players already.`,
				]);

export const comebackFinal = (rng: Rng, team: string, deficit: number) =>
	pickV(rng, [
		`${cap(team)} finish off ${aNum(deficit)} ${deficit}-point comeback.`,
		`${cap(team)} were down ${deficit} and won it.`,
		`${cap(team)} come all the way back from ${deficit} down.`,
		`From ${deficit} points down to the win for ${team}.`,
		`${cap(team)} erased ${aNum(deficit)} ${deficit}-point deficit to win it.`,
		`${cap(aNum(deficit))} ${deficit}-point comeback, and ${team} get the win.`,
	]);

export const buzzerFinal = (rng: Rng) =>
	pickV(rng, [
		"Decided at the buzzer.",
		"Won on the final shot.",
		"It came down to the last shot.",
		"Settled at the horn.",
		"Decided on the game's final play.",
		"Right down to the final horn.",
	]);

export const hurtStatus = (rng: Rng, name: string, later: boolean) =>
	later
		? pickV(rng, [
				`${name} is back on the bench in street clothes.`,
				`${name} is on the bench now, out of uniform.`,
				`${name} is back, but in street clothes.`,
				`${name} has returned to the bench in a warmup.`,
				`${name} watches the rest of it from the bench in street clothes.`,
				`${name} is on the bench, done for the night.`,
			])
		: pickV(rng, [
				`${name} has gone back to the locker room.`,
				`No sign of ${name}: he's in the locker room.`,
				`${name} has headed back to the locker room.`,
				`${name} is getting looked at in the locker room.`,
				`${name} went straight to the locker room.`,
				`${name} is in the back being evaluated.`,
			]);
