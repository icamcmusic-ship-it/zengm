// Three-point contest scoring, shared by the worker, the page and the newspaper. Five racks of five balls: 1 point a ball, the
// last ball of each rack a 2-point money ball. With the money-ball rack (allStarThreeMoneyRack, the NBA since 2014) the
// shooter's chosen rack is all money balls, and two deep "starry" balls (the NBA since 2020) are worth 3 each: 40 points max.
import type { ThreeResult } from "./types.ts";

export const NUM_RACKS = 5;
export const NUM_BALLS_PER_RACK = 5;
export const NUM_STARRY = 2;
export const STARRY_POINTS = 3;

export const isMoneyBall = (
	result: Pick<ThreeResult, "moneyRack">,
	rack: number,
	ball: number,
) => ball === NUM_BALLS_PER_RACK - 1 || result.moneyRack === rack;

export const ballValue = (
	result: Pick<ThreeResult, "moneyRack">,
	rack: number,
	ball: number,
) => (isMoneyBall(result, rack, ball) ? 2 : 1);

export const threeResultScore = (
	result: Pick<ThreeResult, "racks" | "moneyRack" | "starry">,
) => {
	let score = 0;
	for (const [i, rack] of result.racks.entries()) {
		for (const [j, made] of rack.entries()) {
			if (made) {
				score += ballValue(result, i, j);
			}
		}
	}
	for (const made of result.starry ?? []) {
		if (made) {
			score += STARRY_POINTS;
		}
	}
	return score;
};

// The most a shooter can score: 30 classic, 40 with the money-ball rack and the starry balls
export const maxThreeScore = (moneyBall: boolean) =>
	moneyBall
		? NUM_RACKS * NUM_BALLS_PER_RACK +
			NUM_RACKS +
			(NUM_BALLS_PER_RACK - 1) +
			NUM_STARRY * STARRY_POINTS
		: NUM_RACKS * NUM_BALLS_PER_RACK + NUM_RACKS;
