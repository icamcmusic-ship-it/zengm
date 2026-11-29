// @ts-nocheck (diagnostic script)
/* eslint-disable no-undef */
// How often each line type of the fourth content round (content4.ts and the named sets in actions.ts) shows up in simulated games, per
// game and per made basket, with sample lines; and the isolation and named-set shares of made baskets, to check the new lines did not
// crowd out the old ones. Run with
// PBP_C4=1 npx vitest --run --project basketball src/common/pbpFlavor/content4Measure.script.test.ts (PBP_C4_GAMES, default 200;
// PBP_C4_OUT=<file>)
import { test } from "vitest";
import { writeFileSync } from "node:fs";
import processLiveGameEvents from "../../ui/util/processLiveGameEvents.basketball.tsx";
import {
	makeLiveBoxScore,
	nodeToText,
	simulateGame,
} from "../../worker/core/GameSim.basketball/simLiveGameForTests.ts";

const ISO_TEXT =
	/isolat|clears? out|clear to one side|one-on-one|on an island|sizes up|floor empties|spaces to the corners|spread the floor for|waves everyone away|jab-steps at|go to work|empty side|iso\b/i;
const SET_WORDS =
	/pick-and-roll|horns|backdoor|screen|post|handoff|drive-and-kick|double team|spain|zone|switch/i;

export const C4_TYPES: [string, RegExp][] = [
	["Chicago action", /Chicago action/],
	["zipper", /zipper screen/],
	["floppy", /run floppy/],
	["Iverson cut", /Iverson cut/],
	["pistol", /pistol action/],
	["ghost screen", /ghosts the screen/],
	["short roll", /short roll/],
	["extra pass (hockey assist)", /makes the extra pass\./],
	["decoy / gravity", /Everybody's eyes on|is the one left open/],
	[
		"PnR coverage",
		/drop their big on the screen|blitz .* off the screen|go under the screen from|switch the screen from/,
	],
	["drag screen", /Drag screen from/],
	["reset", /first action goes nowhere/],
	[
		"zone by name",
		/(2-3|3-2|1-3-1) zone\.|middle of the (2-3|3-2|1-3-1)\.|gap in the (2-3|3-2|1-3-1)\./,
	],
	["iso: mismatch hunt", /calls for the switch, gets|hunts the mismatch/],
	["iso: elbow", /isolates at the elbow/],
	["iso: wing post", /an isolation on the block/],
	[
		"ATO designed",
		/designed look out of the timeout|drawn up in the huddle|out of the timeout, a set play/i,
	],
	[
		"advance after timeout",
		/advance it to the frontcourt after|Inbounding from the frontcourt after/,
	],
	[
		"SLOB/BLOB",
		/box set on the baseline|out-of-bounds (play|set)|sideline inbound play|sideline out-of-bounds/i,
	],
	[
		"trailer",
		/trails the play and spots up\.|The trailer, .* sets up behind|comes up the floor late as the trailer/,
	],
	[
		"hit-ahead",
		/hits it ahead to [^.]*\.|throws it ahead, and|pushes it ahead to .* doesn't need a dribble/,
	],
	["3-on-1 / numbers", /3-on-1 the other|have numbers\.|off, with numbers/],
	["nobody back", /Nobody gets back|slow getting back|Not a soul back/],
	[
		"sprint back",
		/sprints the floor and turns|hustle back from|gets back just in time/,
	],
	[
		"stops",
		/straight stops|empty trips in a row|stops in a row|straight trips without a point/,
	],
	[
		"collision",
		/Collision in the lane|Bodies on the floor in the paint|big collision in the lane/,
	],
	[
		"long rebound",
		/Long rebound off the three;|caroms long, |tracks down the long rebound and starts|Long rebound, and .* in stride/,
	],
	["team rebound hand", /Off an? \w+ hand, out of bounds/],
	[
		"trip chances",
		/chance on the trip|offensive rebounds on the possession|try is the one|won't be denied|keeps going back up/,
	],
	[
		"ORB count",
		/(st|nd|rd|th) offensive rebound\.|offensive boards already|offensive rebounds now for/,
	],
	[
		"FT streak",
		/straight from the line tonight|free throws in a row for|hasn't missed at the line/,
	],
	[
		"FT streak ended",
		/straight makes at the line|straight free throws is over/,
	],
	["pressure FTs", /Two shots to|Two free throws that could ice/],
	[
		"hack-a",
		/to the line on purpose|live with .* at the line|take their chances with/,
	],
	[
		"three-shot foul",
		/jump at a shooter|foul a jump shooter|catches him: three shots/,
	],
	["flop aside", /looking for the charge, but|wanted a charge; the officials/],
	[
		"live-ball",
		/Live-ball turnover|Points off the steal|live-ball turnover costs/,
	],
	["dead-ball", /dead-ball turnover at least|At least it's a dead ball/],
	["turnover streak", /giveaways in|A careless stretch for/],
	["wild pass", /into the third row looking|into the stands and out of bounds/],
	[
		"two-for-one variants",
		/Hurrying it up to get the two-for-one|Pushing for the two-for-one/,
	],
	["last-shot variants", /dribbling the clock down|Milking the clock/],
	["comeback final", /point comeback|were down \d+ and won/],
	["buzzer final", /Decided at the buzzer|Won on the final shot/],
	[
		"OT framing",
		/Free basketball|Bonus basketball|Double overtime|second overtime|Triple overtime|won't be part of it|have both fouled out|players have fouled out already/,
	],
	["exits", /heading for the exits|seats are emptying/],
	[
		"halftime numbers",
		/At the half:|assists on \d+ baskets at the half|from three at the half|threes in the first half/,
	],
	[
		"bench dunk/charge",
		/bench is on its feet after that (dunk|charge)|Towels are waving on the (Celtics|Mavericks)|bench erupts|celebrate the charge|mobbed by the bench/,
	],
	["shimmy", /shimmies|little shimmy/],
	["personal run", /points, all from/],
	["quarter high", /alone for|by himself\./],
	[
		"spot makes",
		/make from midrange tonight|from midrange: |baskets on the block for|living on the block/,
	],
	["cold ends", /straight misses\.|had missed his last/],
	["microwave", /Instant offense off the bench|has been a microwave/],
	["glue guy", /Glue-guy stuff|makes the simple play/],
	["wholesale subs", /Wholesale changes|hockey-line change/],
	[
		"closing five",
		/starting five back out there|closing lineup is on the floor/,
	],
	[
		"ice the shooter",
		/to ice .* before the free throws|make .* think about it/,
	],
	["20-20", /20-20/],
	["five-by-five", /five-by-five/],
	[
		"ISO after board lead (should be 0)",
		/^(Off the offensive board|On the second chance|Second-chance points|Given a second look|After the offensive rebound|With another chance)[^.]*(isolat|clears? out|clear to one side|one-on-one|on an island|sizes up|floor empties|spaces to the corners|spread the floor for|waves everyone away|jab-steps at|go to work)/,
	],
	[
		"injury status",
		/gone back to the locker room|he's in the locker room|street clothes|out of uniform/,
	],
];

test.runIf(process.env.PBP_C4)(
	"content4 line frequencies",
	async () => {
		const N = Number(process.env.PBP_C4_GAMES ?? 200);
		const counts = new Map(C4_TYPES.map(([k]) => [k, 0]));
		const samples = new Map(C4_TYPES.map(([k]) => [k, []]));
		let madeLines = 0;
		let isoLines = 0;
		let setLines = 0;
		let lines = 0;
		let isoAfterBoard = 0;
		for (let seed = 1; seed <= N; seed++) {
			const { result, events } = await simulateGame(seed, {
				realisticPossessions: true,
				smartEndgame: true,
				advStats: true,
				realisticPlayTypes: true,
				spacingCreation: true,
			});
			// (half the games get coaching systems in the game context, every defense in turn: the coverage and zone lines need one)
			const init = events.find((e) => e.boxScore);
			if (init && seed % 2 === 0) {
				const d = (seed / 2) % 6;
				init.boxScore[0].pbpGame = [
					10,
					5,
					0,
					5,
					30,
					0,
					9,
					6,
					0,
					8,
					30,
					0,
					9101,
					0,
					d,
					1,
					(d + 3) % 6,
				];
			}
			const box = makeLiveBoxScore(result, seed);
			let overtimes = 0;
			let quarters = [];
			let prev = [0, 0];
			while (events.length > 0) {
				const out = processLiveGameEvents({
					events,
					boxScore: box,
					overtimes,
					quarters,
				});
				overtimes = out.overtimes;
				quarters = out.quarters;
				const sc = [box.teams[0].pts, box.teams[1].pts];
				if (out.text !== undefined) {
					const all = nodeToText(out.text);
					lines++;
					for (const [k, re] of C4_TYPES) {
						if (re.test(all)) {
							counts.set(k, counts.get(k) + 1);
							const s = samples.get(k);
							if (s.length < 4 && (seed + lines) % 3 === 0) {
								s.push(all.replaceAll("\n", " // "));
							}
						}
					}
					const d0 = sc[0] - prev[0];
					const d1 = sc[1] - prev[1];
					if ((d0 === 2 || d0 === 3 || d1 === 2 || d1 === 3) && d0 * d1 === 0) {
						const text = all.split("\n")[0];
						madeLines++;
						if (ISO_TEXT.test(text)) {
							isoLines++;
							if (
								/^(Off the offensive board|On the second chance|Second-chance points|Given a second look|After the offensive rebound)/.test(
									text,
								)
							) {
								isoAfterBoard++;
							}
						} else if (SET_WORDS.test(text)) {
							setLines++;
						}
					}
				}
				prev = sc;
			}
		}
		const pct = (a, b) => ((100 * a) / Math.max(1, b)).toFixed(2) + "%";
		const rows = C4_TYPES.map(
			([k]) =>
				`${k.padEnd(28)} ${String(counts.get(k)).padStart(6)}  ${(counts.get(k) / N).toFixed(2).padStart(6)}/game\n` +
				samples
					.get(k)
					.map((x) => `      | ${x}`)
					.join("\n"),
		);
		writeFileSync(
			process.env.PBP_C4_OUT ?? "/dev/stdout",
			[
				`games ${N}, lines ${lines}, made FG lines ${madeLines}`,
				`isolation ${pct(isoLines, madeLines)} of made FG lines; other named sets ${pct(setLines, madeLines)}; isolation after an offensive-board lead-in ${isoAfterBoard}`,
				...rows,
			].join("\n") + "\n",
		);
	},
	3_600_000,
);
