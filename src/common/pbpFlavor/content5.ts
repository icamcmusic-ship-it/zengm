// The fifth content round (docs/pbp-ideas.md): the stakes of the game (a playoff series score with Game 7s, elimination and closeout games,
// the regular season series, a rematch of last season's playoffs), stored with the game (worker/util/pbpGameContext.ts, story.ts
// parseStakes); the clutch-time framing; a defender who keeps drawing charges; All-Star Game color; and more ways to word the lead
// changing hands late, a run, a drought and a hot hand. Like the rest of the layer it only words what happened, from the session's seeded
// generator: never a game result.
import { pickV } from "./variety.ts";
import type { Rng } from "./rng.ts";
import { cap } from "./types.ts";
import type { Stakes } from "./story.ts";
import { ordWord } from "./content4.ts";

// ---- the stakes at the tip ----
// teams: [home, away] as said mid-sentence ("the Celtics"); playoffs: a playoff game
export const stakesTip = (
	rng: Rng,
	teams: [string, string],
	st: Stakes,
	playoffs: boolean,
): string | undefined => {
	const out: string[] = [];
	if (playoffs && st.series) {
		const [a, b] = st.series.won;
		const toWin = st.series.toWin;
		const game = a + b + 1;
		if (a === toWin - 1 && b === toWin - 1) {
			out.push(
				pickV(rng, [
					`Game ${game}. Winner moves on, loser goes home.`,
					`It all comes down to this: Game ${game}.`,
					`Game ${game}, the two best words in sports.`,
					`Tied ${a}-${b}, and one game to settle it.`,
					`A winner-take-all Game ${game} tonight.`,
					`One game for the series: Game ${game}.`,
					`Everything on the line in Game ${game}.`,
				]),
			);
		} else if (a === toWin - 1 || b === toWin - 1) {
			const up: 0 | 1 = a > b ? 0 : 1;
			const down: 0 | 1 = up === 0 ? 1 : 0;
			const hi = Math.max(a, b);
			const lo = Math.min(a, b);
			out.push(
				pickV(rng, [
					`Game ${game}: ${teams[up]} lead ${hi}-${lo} and can close it out tonight.`,
					`An elimination game for ${teams[down]}, down ${lo}-${hi} in the series.`,
					`${cap(teams[down])} face elimination, trailing ${hi}-${lo}.`,
					`${cap(teams[up])} are one win away, up ${hi}-${lo}.`,
					`${cap(teams[up])} can finish the series tonight, up ${hi}-${lo}.`,
					`Win or go home for ${teams[down]}, down ${lo}-${hi}.`,
					`${cap(teams[down])} need a win to keep their season going.`,
				]),
			);
		} else if (a === b) {
			out.push(
				a === 0
					? pickV(rng, [
							`Game 1 of the series.`,
							`The series opens tonight.`,
							`Game 1, and everything starts fresh.`,
							`The series gets underway tonight.`,
							`Game 1: the first step in a long series.`,
							`It all starts tonight with Game 1.`,
						])
					: pickV(rng, [
							`Game ${game}, with the series tied ${a}-${b}.`,
							`All square at ${a}-${b}; Game ${game} tonight.`,
							`The series is tied ${a}-${b} going into Game ${game}.`,
							`Game ${game}, and nobody has the upper hand yet: ${a}-${b}.`,
							`${a} wins apiece, and Game ${game} tonight.`,
							`Even at ${a}-${b}, the series goes to Game ${game}.`,
						]),
			);
		} else {
			const up: 0 | 1 = a > b ? 0 : 1;
			const hi = Math.max(a, b);
			const lo = Math.min(a, b);
			out.push(
				pickV(rng, [
					`Game ${game}: ${teams[up]} lead the series ${hi}-${lo}.`,
					`${cap(teams[up])} are up ${hi}-${lo} in the series coming into Game ${game}.`,
					`${cap(teams[up === 0 ? 1 : 0])} trail ${lo}-${hi} and need this one.`,
					`${cap(teams[up])} have the ${hi}-${lo} edge going into Game ${game}.`,
					`Game ${game}, ${teams[up]} up ${hi}-${lo}.`,
					`${cap(teams[up === 0 ? 1 : 0])} are down ${lo}-${hi} in the series.`,
				]),
			);
		}
	}
	if (st.rematch > 0 && (playoffs || rng.random() < 0.5)) {
		out.push(
			st.rematch === 2
				? pickV(rng, [
						`A rematch of last year's Finals.`,
						`These two met in the Finals last year.`,
						`A Finals rematch from a year ago.`,
						`Last year's Finals opponents meet again.`,
						`These teams played for the title last season.`,
						`The last Finals matchup, back again.`,
					])
				: pickV(rng, [
						`These teams met in the playoffs last season.`,
						`A rematch of a playoff series from last season.`,
						`They saw each other in last year's playoffs.`,
						`A playoff rematch from a year ago.`,
						`These teams have playoff history from last season.`,
						`Last spring these two met in the playoffs.`,
					]),
		);
	}
	if (!playoffs) {
		const [h, a] = st.h2h;
		const n = h + a;
		if (n > 0) {
			const meet = n === 1 ? "their only meeting" : `${n} meetings`;
			if (h === a) {
				out.push(
					pickV(rng, [
						`They have split the season series ${h}-${a} so far.`,
						`The season series is even at ${h}-${a}.`,
						`${h} wins each in the season series.`,
						`They have split the meetings so far, ${h}-${a}.`,
						`Neither team has the edge this season: ${h}-${a}.`,
						`It's ${h}-${a} between them this year.`,
					]),
				);
			} else {
				const w: 0 | 1 = h > a ? 0 : 1;
				const hi = Math.max(h, a);
				const lo = Math.min(h, a);
				out.push(
					lo === 0
						? pickV(rng, [
								n === 1
									? `${cap(teams[w])} won ${meet} earlier this season.`
									: `${cap(teams[w])} have won all ${meet} this season.`,
								`${cap(teams[w])} are ${hi}-0 against them this season.`,
								`${cap(teams[w])} have had their number this year: they are ${hi}-0.`,
								`${cap(teams[w])} lead the season series ${hi}-0.`,
								`${cap(teams[w])} are up ${hi}-0 in the season series.`,
								`${cap(teams[w])} are unbeaten against them this season, ${hi}-0.`,
							])
						: pickV(rng, [
								`${cap(teams[w])} lead the season series ${hi}-${lo}.`,
								`${cap(teams[w])} have taken ${hi} of the ${n} meetings this year.`,
								`It's ${hi}-${lo} ${teams[w]} in the season series.`,
								`${cap(teams[w])} have the edge this year, ${hi}-${lo}.`,
								`${cap(teams[w])} have won ${hi} of ${n} this season.`,
								`The season series favors ${teams[w]}, ${hi}-${lo}.`,
							]),
				);
			}
		}
	}
	return out.length > 0 ? out.join(" ") : undefined;
};

// ---- the stakes late: an elimination game or a Game 7 in the last minutes, once ----
export const stakesLate = (
	rng: Rng,
	st: Stakes,
	teams: [string, string],
	margin: number,
): string | undefined => {
	if (!st.series) {
		return undefined;
	}
	const [a, b] = st.series.won;
	const toWin = st.series.toWin;
	const state = margin === 0 ? "it's tied" : `it's a ${margin}-point game`;
	if (a === toWin - 1 && b === toWin - 1) {
		return pickV(rng, [
			`Game ${a + b + 1}, and ${state} down the stretch.`,
			`A season on the line for both teams, and ${state}.`,
			`Win or go home for both of them, and ${state}.`,
			`One game for the series, and ${state} late.`,
			`Everything on the line, and ${state}.`,
			`Both seasons riding on the next few minutes, and ${state}.`,
		]);
	}
	if (a === toWin - 1 || b === toWin - 1) {
		const down: 0 | 1 = a > b ? 1 : 0;
		return pickV(rng, [
			`${cap(teams[down])} are a few minutes from elimination, and ${state}.`,
			`Season on the line for ${teams[down]}, and ${state}.`,
			`${cap(teams[down])} have to have it, and ${state}.`,
			`Win or go home for ${teams[down]}, and ${state}.`,
			`${cap(teams[down])} are fighting for their season, and ${state}.`,
			`It's do-or-die for ${teams[down]}, and ${state}.`,
		]);
	}
	return undefined;
};

// ---- the stakes at the final horn ----
// w: the winner (0 home, 1 away)
export const stakesFinal = (
	rng: Rng,
	st: Stakes,
	teams: [string, string],
	w: 0 | 1,
): string | undefined => {
	if (!st.series) {
		return undefined;
	}
	const won: [number, number] = [...st.series.won];
	won[w] += 1;
	const toWin = st.series.toWin;
	const l: 0 | 1 = w === 0 ? 1 : 0;
	const hi = Math.max(won[0], won[1]);
	const lo = Math.min(won[0], won[1]);
	if (won[w] >= toWin) {
		if (won[l] === 0 && toWin >= 3) {
			return pickV(rng, [
				`${cap(teams[w])} complete the sweep, ${hi}-0.`,
				`A sweep: ${teams[w]} take the series ${hi}-0.`,
				`${cap(teams[w])} sweep the series.`,
				`${hi} straight wins: ${teams[w]} sweep.`,
				`No games dropped: ${teams[w]} sweep it ${hi}-0.`,
				`${cap(teams[w])} finish off the sweep.`,
			]);
		}
		return pickV(rng, [
			`${cap(teams[w])} win the series ${hi}-${lo}.`,
			`${cap(teams[w])} close it out and take the series ${hi}-${lo}.`,
			`That ends the series: ${teams[w]} move on, ${hi}-${lo}.`,
			`${cap(teams[w])} are moving on after a ${hi}-${lo} series win.`,
			`Series over: ${teams[w]} win it ${hi}-${lo}.`,
			`${cap(teams[w])} take care of business and the series, ${hi}-${lo}.`,
		]);
	}
	if (won[0] === toWin - 1 && won[1] === toWin - 1) {
		return pickV(rng, [
			`${cap(teams[w])} force a Game ${won[0] + won[1] + 1}.`,
			`We're going to a Game ${won[0] + won[1] + 1}.`,
			`There will be a Game ${won[0] + won[1] + 1}.`,
			`${cap(teams[w])} stay alive and force Game ${won[0] + won[1] + 1}.`,
			`The series goes the distance: Game ${won[0] + won[1] + 1} is next.`,
			`A Game ${won[0] + won[1] + 1} to decide it, thanks to ${teams[w]}.`,
		]);
	}
	if (won[w] === won[l]) {
		return pickV(rng, [
			`${cap(teams[w])} even the series at ${hi}-${lo}.`,
			`The series is tied ${hi}-${lo}.`,
			`${cap(teams[w])} pull even in the series, ${hi}-${lo}.`,
			`All square in the series now: ${hi}-${lo}.`,
			`${cap(teams[w])} tie it up at ${hi}-${lo}.`,
			`It's a new series: ${hi}-${lo}.`,
		]);
	}
	if (won[w] > won[l]) {
		return pickV(rng, [
			`${cap(teams[w])} take a ${hi}-${lo} series lead.`,
			`${cap(teams[w])} lead the series ${hi}-${lo}.`,
			`${cap(teams[w])} are up ${hi}-${lo} in the series now.`,
			`${cap(teams[w])} move ahead ${hi}-${lo} in the series.`,
			`That puts ${teams[w]} up ${hi}-${lo}.`,
			`${cap(teams[w])} have the series lead, ${hi}-${lo}.`,
		]);
	}
	return pickV(rng, [
		`${cap(teams[w])} stay alive, down ${hi}-${lo}.`,
		`${cap(teams[w])} cut the series deficit to ${hi}-${lo}.`,
		`${cap(teams[w])} live to play another day; it's ${hi}-${lo}.`,
		`Not done yet: ${teams[w]} trail ${hi}-${lo}.`,
		`${cap(teams[w])} avoid elimination. The series is ${hi}-${lo}.`,
		`${cap(teams[w])} extend the series, down ${hi}-${lo}.`,
	]);
};

// ---- clutch time: the first basket in the last five minutes of a close game (once a game) ----
export const clutchFrame = (rng: Rng, margin: number, leader: string) =>
	margin === 0
		? pickV(rng, [
				"Under five minutes to go, and it's all even. Welcome to clutch time.",
				"Clutch time, and nobody has the lead.",
				"Inside the last five minutes, dead even.",
				"Crunch time, and we're tied.",
				"A tie game with under five minutes left. Here we go.",
				"Even with five minutes to go: this one is going down to the wire.",
				"Clutch time, all square.",
			])
		: pickV(rng, [
				`Clutch time: under five minutes left, and it's a ${margin}-point game.`,
				`We're into crunch time, ${leader} up ${margin}.`,
				`Inside the last five minutes, ${leader} by ${margin}. Every possession matters now.`,
				`Down the stretch we go: ${leader} by ${margin}.`,
				`Under five minutes, and ${leader} lead by just ${margin}.`,
				`It's ${leader} by ${margin} as we hit clutch time.`,
				`Crunch time: ${leader} up ${margin}, and nothing is safe.`,
			]);

// ---- a defender who keeps drawing charges (his second and later of the game) ----
export const chargeCount = (rng: Rng, name: string, n: number) =>
	pickV(rng, [
		`That's the ${ordWord(n)} offensive foul ${name} has drawn tonight.`,
		`${name} has drawn ${n} offensive fouls now. He has been a wall in the lane.`,
		`Offensive foul number ${n} drawn by ${name} tonight.`,
		`${name} keeps sliding over and planting his feet: ${n} offensive fouls drawn.`,
		`Another offensive foul drawn by ${name}: that's ${n}.`,
		`${name} draws another one: ${n} offensive fouls drawn tonight.`,
		`${n} offensive fouls drawn by ${name}. Nobody wants to drive at him now.`,
	]);

// ---- the All-Star Game ----
export const allStarLine = (
	rng: Rng,
	kind: "dunk" | "three" | "other",
): string =>
	kind === "dunk"
		? pickV(rng, [
				"Nobody is getting in the way of that in an All-Star Game.",
				"The All-Star defense steps aside and enjoys the show.",
				"The other All-Stars on the bench are filming that one on their phones.",
				"That's what the fans came to the All-Star Game to see.",
				"An All-Star Game dunk, and the defense just watches.",
				"The All-Stars on the bench are up and waving towels.",
				"Nobody even jumps to contest. It's the All-Star Game.",
				"Style points in the All-Star Game: the fans love it.",
				"That will be on every highlight show from the All-Star Game.",
				"The defenders get out of the way and enjoy it.",
			])
		: kind === "three"
			? pickV(rng, [
					"All-Star rules: if you're open from 30 feet, you shoot it.",
					"Plenty of room to fire in this one: the closeouts are optional.",
					"Another three in an All-Star Game that's raining them.",
					"Nobody closes out in the All-Star Game.",
					"Threes from everywhere in this one.",
					"The All-Star shooters are having a contest of their own.",
					"A three from well beyond the line, and nobody bothers to contest.",
					"Bombs away in the All-Star Game.",
					"The defense waves at it as it goes by.",
				])
			: pickV(rng, [
					"The defense is very much optional tonight.",
					"Smiles all around on both benches.",
					"An All-Star Game pace: up and down, no one in a hurry to get back.",
					"Plenty of laughing out there.",
					"Nobody is taking a charge in this one.",
					"The All-Stars are having fun with it.",
					"Exhibition basketball at its finest.",
					"Not much defense, but plenty of entertainment.",
					"The players are mugging for the cameras.",
				]);

// ---- the lead changing hands late (no clutch call already made) ----
export const takeLead = (rng: Rng, team: string, a: number, b: number) =>
	pickV(rng, [
		`${cap(team)} take the lead.`,
		`${cap(team)} move in front, ${a}-${b}.`,
		`That puts ${team} ahead.`,
		`${cap(team)} have the lead now.`,
		`And ${team} are on top, ${a}-${b}.`,
		`${cap(team)} grab the lead.`,
	]);

export const backInFront = (rng: Rng, team: string, a: number, b: number) =>
	pickV(rng, [
		`${cap(team)} go back in front, ${a}-${b}.`,
		`${cap(team)} retake the lead, ${a}-${b}.`,
		`The lead swings back to ${team}, ${a}-${b}.`,
		`${cap(team)} are back on top.`,
		`${cap(team)} regain the lead, ${a}-${b}.`,
		`Back in front go ${team}, ${a}-${b}.`,
	]);

export const tiesIt = (rng: Rng, pts: number) =>
	pickV(rng, [
		`That ties it at ${pts}.`,
		`All square at ${pts}.`,
		`We're tied at ${pts}.`,
		`Dead even at ${pts}.`,
		`Level at ${pts}.`,
		`And it's ${pts}-all.`,
	]);
