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
				]),
			);
		} else if (a === b) {
			out.push(
				a === 0
					? pickV(rng, [
							`Game 1 of the series.`,
							`The series opens tonight.`,
							`Game 1, and everything starts fresh.`,
						])
					: pickV(rng, [
							`Game ${game}, with the series tied ${a}-${b}.`,
							`All square at ${a}-${b}; Game ${game} tonight.`,
							`The series is tied ${a}-${b} going into Game ${game}.`,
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
					])
				: pickV(rng, [
						`These teams met in the playoffs last season.`,
						`A rematch of a playoff series from last season.`,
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
							])
						: pickV(rng, [
								`${cap(teams[w])} lead the season series ${hi}-${lo}.`,
								`${cap(teams[w])} have taken ${hi} of the ${n} meetings this year.`,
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
		]);
	}
	if (a === toWin - 1 || b === toWin - 1) {
		const down: 0 | 1 = a > b ? 1 : 0;
		return pickV(rng, [
			`${cap(teams[down])} are a few minutes from elimination, and ${state}.`,
			`Season on the line for ${teams[down]}, and ${state}.`,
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
			]);
		}
		return pickV(rng, [
			`${cap(teams[w])} win the series ${hi}-${lo}.`,
			`${cap(teams[w])} close it out and take the series ${hi}-${lo}.`,
			`That ends the series: ${teams[w]} move on, ${hi}-${lo}.`,
		]);
	}
	if (won[0] === toWin - 1 && won[1] === toWin - 1) {
		return pickV(rng, [
			`${cap(teams[w])} force a Game ${won[0] + won[1] + 1}.`,
			`We're going to a Game ${won[0] + won[1] + 1}.`,
		]);
	}
	if (won[w] === won[l]) {
		return pickV(rng, [
			`${cap(teams[w])} even the series at ${hi}-${lo}.`,
			`The series is tied ${hi}-${lo}.`,
		]);
	}
	if (won[w] > won[l]) {
		return pickV(rng, [
			`${cap(teams[w])} take a ${hi}-${lo} series lead.`,
			`${cap(teams[w])} lead the series ${hi}-${lo}.`,
		]);
	}
	return pickV(rng, [
		`${cap(teams[w])} stay alive, down ${hi}-${lo}.`,
		`${cap(teams[w])} cut the series deficit to ${hi}-${lo}.`,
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
			])
		: pickV(rng, [
				`Clutch time: under five minutes left, and it's a ${margin}-point game.`,
				`We're into crunch time, ${leader} up ${margin}.`,
				`Inside the last five minutes, ${leader} by ${margin}. Every possession matters now.`,
				`Down the stretch we go: ${leader} by ${margin}.`,
			]);

// ---- a defender who keeps drawing charges (his second and later of the game) ----
export const chargeCount = (rng: Rng, name: string, n: number) =>
	pickV(rng, [
		`That's the ${ordWord(n)} offensive foul ${name} has drawn tonight.`,
		`${name} has drawn ${n} offensive fouls now. He has been a wall in the lane.`,
		`Offensive foul number ${n} drawn by ${name} tonight.`,
		`${name} keeps sliding over and planting his feet: ${n} offensive fouls drawn.`,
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
			])
		: kind === "three"
			? pickV(rng, [
					"All-Star rules: if you're open from 30 feet, you shoot it.",
					"Plenty of room to fire in this one: the closeouts are optional.",
					"Another three in an All-Star Game that's raining them.",
				])
			: pickV(rng, [
					"The defense is very much optional tonight.",
					"Smiles all around on both benches.",
					"An All-Star Game pace: up and down, no one in a hurry to get back.",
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
