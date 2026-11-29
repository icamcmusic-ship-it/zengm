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
	]);

// ---- rebounding ----
// (a rebound text without its period, as rebText gives it)
export const longRebound = (rng: Rng, name: string) =>
	pickV(rng, [
		`Long rebound off the three; ${name} grabs it near the free-throw line, and they're off`,
		`The miss caroms long, ${name} runs it down and pushes`,
		`${name} tracks down the long rebound and starts the break`,
		`Long rebound, and ${name} has it in stride going the other way`,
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
			])
		: pickV(rng, [
				`${cap(ordWord(chances))} chance on the trip, and finally it goes.`,
				`${cap(numWord(chances - 1))} offensive rebounds on the possession before it drops.`,
				`They kept the ball alive, and the ${ordWord(chances)} try is the one.`,
			]);

export const orbCount = (rng: Rng, name: string, n: number) =>
	pickV(rng, [
		`That's ${poss(name)} ${ordinal(n)} offensive rebound.`,
		`${name} has ${n} offensive boards already.`,
		`${n} offensive rebounds now for ${name}.`,
	]);

// ---- free throws and fouls ----
export const ftStreak = (rng: Rng, name: string, n: number) =>
	pickV(rng, [
		`${name} has made ${n} straight from the line tonight.`,
		`That's ${n} free throws in a row for ${name}.`,
		`${name} hasn't missed at the line in a while: ${n} straight.`,
	]);

export const ftStreakEnded = (rng: Rng, name: string, n: number) =>
	pickV(rng, [
		`That ends a run of ${n} straight makes at the line for ${name}.`,
		`${poss(name)} streak of ${n} straight free throws is over.`,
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
				])
			: m === 0
				? "Two shots to break the tie."
				: m === -1
					? "Two shots to take the lead."
					: m === -2
						? "Two shots to tie it."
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
					])
				: pickV(rng, [
						" The crowd is doing everything it can to rattle him.",
						" The noise is deafening behind the basket.",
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
			])
		: pickV(rng, [
				`They send ${name} to the line on purpose; he's not a good free-throw shooter.`,
				`They'll take their chances with ${name} at the line.`,
			]);

export const threeShotFoul = (rng: Rng, fouler: string, shooter: string) =>
	pickV(rng, [
		`Never jump at a shooter: ${fouler} bites, and ${shooter} goes to the line for three.`,
		`You can't foul a jump shooter. ${fouler} gets too close, and ${shooter} gets three free throws.`,
		`${fouler} flies at ${shooter} and catches him: three shots.`,
	]);

export const flopAside = (rng: Rng, fouler: string) =>
	pickV(rng, [
		`${fouler} went down looking for the charge, but he was still moving.`,
		`${fouler} wanted a charge; the officials saw a block.`,
	]);

// ---- turnovers ----
export const liveBall = (rng: Rng, offense: string) =>
	pickV(rng, [
		`Live-ball turnover, and ${offense} make them pay.`,
		`Points off the steal for ${offense}.`,
		`That's what a live-ball turnover costs you.`,
	]);

export const deadBall = (rng: Rng, team: string) =>
	pickV(rng, [
		`A dead-ball turnover at least, so ${team} can set their defense.`,
		`At least it's a dead ball: ${team} get back and set up.`,
	]);

export const tovStreak = (rng: Rng, name: string, n: number, mins: number) =>
	pickV(rng, [
		`That's ${numWord(n)} giveaways in ${mins <= 1 ? "about a minute" : `${mins} minutes`} for ${name}.`,
		`A careless stretch for ${name}: ${numWord(n)} turnovers in ${mins <= 1 ? "about a minute" : `${mins} minutes`}.`,
	]);

export const collision = (rng: Rng) =>
	pickV(rng, [
		"Collision in the lane, and the whistle goes against the offense. ",
		"Bodies on the floor in the paint. Here's the call: ",
		"A big collision in the lane, and down they both go. ",
	]);

// ---- transition (sentences that go before the shot) ----
export const trailer = (rng: Rng, name: string) =>
	pickV(rng, [
		`${name} trails the play and spots up.`,
		`The trailer, ${name}, sets up behind the play.`,
		`${name} comes up the floor late as the trailer.`,
	]);

export const hitAhead = (rng: Rng, passer: string, name: string) =>
	pickV(rng, [
		`${passer} hits it ahead to ${name}.`,
		`${passer} throws it ahead, and ${name} has it in stride.`,
		`${passer} pushes it ahead to ${name}, who doesn't need a dribble.`,
	]);

export const numbers = (rng: Rng, offense: string) =>
	pickV(rng, [
		"It's a 3-on-1 the other way.",
		`${cap(offense)} have numbers.`,
		"They're off, with numbers.",
	]);

export const nobodyBack = (rng: Rng, defense: string) =>
	pickV(rng, [
		`Nobody gets back for ${defense}.`,
		`${cap(defense)} are slow getting back, and it costs them.`,
		`Not a soul back for ${defense}.`,
	]);

export const sprintBack = (rng: Rng, d: string) =>
	pickV(rng, [
		`${d} sprints the floor and turns a layup into a contested miss.`,
		`Great hustle back from ${d} to contest it.`,
		`${d} gets back just in time to bother the shot.`,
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
				...(pass
					? [
							`${cap(offense)} run their baseline out-of-bounds set for ${name}.`,
						]
					: []),
			])
		: pickV(rng, [
				`${cap(offense)} set up on the sideline out-of-bounds play.`,
				`A sideline inbound play for ${offense}.`,
				...(pass ? [`Sideline out-of-bounds set for ${name}.`] : []),
			]);

export const atoLead = (rng: Rng) =>
	pickV(rng, [
		"Out of the timeout: ",
		"Out of the timeout: ",
		"A designed look out of the timeout: ",
		"The play drawn up in the huddle: ",
		"Coming out of the timeout, a set play: ",
	]);

export const advanceLead = (rng: Rng) =>
	pickV(rng, [
		"They advance it to the frontcourt after the timeout: ",
		"Inbounding from the frontcourt after the timeout, ",
	]);

export const twoForOneLead = (rng: Rng) =>
	pickV(rng, [
		"Going for the two-for-one, ",
		"Going for the two-for-one, ",
		"Hurrying it up to get the two-for-one, ",
		"Pushing for the two-for-one, ",
	]);

export const lastShotLead = (rng: Rng) =>
	pickV(rng, [
		"Holding for the last shot, ",
		"Holding for the last shot, ",
		"After dribbling the clock down for the last shot, ",
		"Milking the clock for the last shot of the period, ",
	]);

// ---- players ----
export const coldEnds = (rng: Rng, name: string, k: number) =>
	pickV(rng, [
		`${name} ends a streak of ${k} straight misses.`,
		`${name} had missed his last ${k}. Finally one drops.`,
		`That snaps ${poss(name)} skid of ${k} straight misses.`,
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
			])
		: pickV(rng, [
				`${cap(numWord(n))} baskets on the block for ${name} tonight.`,
				`${name} is living on the block: that's ${numWord(n)} post buckets.`,
			]);

export const microwave = (rng: Rng, name: string, pts: number, mins: number) =>
	pickV(rng, [
		`Instant offense off the bench: ${pts} points in ${mins <= 1 ? "about a minute" : `${mins} minutes`} for ${name}.`,
		`${name} has been a microwave since he checked in: ${pts} points already.`,
	]);

export const glueGuy = (rng: Rng, name: string) =>
	pickV(rng, [
		`Glue-guy stuff from ${name}: the right pass at the right time.`,
		`${name} doesn't need the ball to help; he makes the simple play.`,
	]);

export const shimmy = (rng: Rng, name: string) =>
	pickV(rng, [
		`${name} hits the three and shimmies back up the floor.`,
		`${name} gives a little shimmy on the way back.`,
	]);

export const twentyTwenty = (rng: Rng, name: string, a: string, b: string) =>
	pickV(rng, [
		`A 20-20 night for ${name}: ${a} and ${b}.`,
		`${name} has a 20-20: ${a} and ${b}.`,
	]);

export const fiveByFive = (rng: Rng, name: string) =>
	pickV(rng, [
		`A five-by-five for ${name}: at least 5 points, rebounds, assists, steals and blocks.`,
		`${name} fills every column: a five-by-five.`,
	]);

// ---- the game around it ----
export const halftimeLeaders = (
	name: string,
	pts: number,
	reb: number,
	team: string,
	pct: number | undefined,
) =>
	`At the half: ${name} ${pts} and ${reb}${pct === undefined ? "" : `, ${team} shooting ${pct} percent`}.`;

export const assistsAtHalf = (ast: number, fg: number, team: string) =>
	`${ast} assists on ${fg} baskets at the half for ${team}.`;

export const threesAtHalf = (rng: Rng, tp: number, tpa: number, team: string) =>
	pickV(rng, [
		`${cap(team)} are ${tp}-of-${tpa} from three at the half.`,
		`${cap(team)} have made ${tp} of ${tpa} threes in the first half.`,
	]);

export const wholesale = (rng: Rng, n: number, team: string) =>
	pickV(rng, [
		`Wholesale changes: ${numWord(n)} new ${bare(team)}.`,
		`A hockey-line change for ${team}: ${numWord(n)} fresh players.`,
	]);

export const closingFive = (rng: Rng, team: string) =>
	pickV(rng, [
		`${cap(team)} have their starting five back out there to close it.`,
		`${cap(poss(team))} closing lineup is on the floor: the starters.`,
	]);

export const iceShooter = (rng: Rng, name: string) =>
	pickV(rng, [
		`Timeout to ice ${name} before the free throws.`,
		`They'll make ${name} think about it before he shoots.`,
	]);

export const exits = (rng: Rng, mins: number) =>
	pickV(rng, [
		`Fans are heading for the exits with ${numWord(mins)} minutes left.`,
		`The seats are emptying out with ${numWord(mins)} minutes to play.`,
	]);

// n: which overtime is starting
export const overtimeFrame = (rng: Rng, n: number) =>
	n === 1
		? pickV(rng, ["Free basketball!", "Bonus basketball, folks."])
		: n === 2
			? pickV(rng, ["Double overtime!", "We're headed to a second overtime."])
			: n === 3
				? "Triple overtime!"
				: `Overtime number ${n}!`;

export const fouledOutNote = (names: string[]) =>
	names.length === 1
		? `${names[0]} has fouled out and won't be part of it.`
		: names.length === 2
			? `${names[0]} and ${names[1]} have both fouled out.`
			: `${cap(numWord(names.length))} players have fouled out already.`;

export const comebackFinal = (rng: Rng, team: string, deficit: number) =>
	pickV(rng, [
		`${cap(team)} finish off ${aNum(deficit)} ${deficit}-point comeback.`,
		`${cap(team)} were down ${deficit} and won it.`,
	]);

export const buzzerFinal = (rng: Rng) =>
	pickV(rng, ["Decided at the buzzer.", "Won on the final shot."]);

export const hurtStatus = (rng: Rng, name: string, later: boolean) =>
	later
		? pickV(rng, [
				`${name} is back on the bench in street clothes.`,
				`${name} is on the bench now, out of uniform.`,
			])
		: pickV(rng, [
				`${name} has gone back to the locker room.`,
				`No sign of ${name}: he's in the locker room.`,
			]);
