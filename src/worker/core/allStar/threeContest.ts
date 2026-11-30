import type {
	AllStars,
	Conditions,
	ThreeResult,
} from "../../../common/types.ts";
import { idb } from "../../db/index.ts";
import { g } from "../../util/index.ts";
import { updatePlayerAwards } from "../awards/awardsByPlayer.ts";
import { getNextRoundType } from "./contest.ts";
import { threeTalent } from "./weekend.ts";
import {
	NUM_BALLS_PER_RACK,
	NUM_RACKS,
	NUM_STARRY,
	threeResultScore,
} from "../../../common/threeContestScore.ts";

type Three = NonNullable<AllStars["three"]>;

const doneRacks = (racks: ThreeResult["racks"]) =>
	racks.length === NUM_RACKS &&
	racks.every((rack) => rack.length === NUM_BALLS_PER_RACK);

// All five racks, and the starry balls when the shooter has them (allStarThreeMoneyRack)
const doneRoundShots = (result: ThreeResult) =>
	doneRacks(result.racks) &&
	(result.starry === undefined || result.starry.length >= NUM_STARRY);

// The deep starry balls (6 feet behind the line) go in less often
const STARRY_PENALTY = 18;

// The money-ball rack a shooter picks: a corner most of the time (the shortest three), else a wing or the top of the key
const chooseMoneyRack = () => {
	const r = Math.random();
	return r < 0.35 ? 0 : r < 0.7 ? 4 : r < 0.8 ? 1 : r < 0.9 ? 3 : 2;
};

// Return undefined means contest is over or another round needs to be added
const getNextShooterIndex = (three: Three) => {
	const currentRound = three.rounds.at(-1)!;

	// Another shot/score in the current round needed?
	const lastResult = currentRound.results.at(-1);
	if (lastResult && !doneRoundShots(lastResult)) {
		return lastResult.index;
	}

	const numShootersThisRound = currentRound.indexes.length;

	// Round is over
	if (currentRound.results.length >= numShootersThisRound) {
		return undefined;
	}

	// Next shooter up
	return currentRound.indexes[currentRound.results.length];
};

export const getRoundResults = (round: Three["rounds"][number]) => {
	const resultsByIndex: Record<
		number,
		{
			index: number;
			score: number;
		}
	> = {};

	for (const index of round.indexes) {
		resultsByIndex[index] = {
			index,
			score: 0,
		};
	}

	for (const result of round.results) {
		resultsByIndex[result.index]!.score += threeResultScore(result);
	}

	return Object.values(resultsByIndex);
};

// Increase exponent to lower scores and make them more spread out
const getShotOutcome = (rating: number) =>
	Math.random() < 0.2 + 0.7 * (rating / 100) ** 1.5;

export const simNextThreeEvent = async (
	conditions: Conditions,
): Promise<"event" | "rack" | "player" | "round" | "all"> => {
	let type: "event" | "rack" | "player" | "round" | "all" = "event";

	const allStars = await idb.cache.allStars.get(g.get("season"));
	const three = allStars?.three;
	if (!three) {
		throw new Error("No three-point contest found");
	}

	if (three.winner !== undefined) {
		// Already over
		type = "all";
		return type;
	}

	// Figure out current dunker
	const nextShooterIndex = getNextShooterIndex(three);
	if (nextShooterIndex !== undefined) {
		const currentRound = three.rounds.at(-1)!;
		const lastResult = currentRound.results.at(-1)!;

		// Each call should take a shot or label a result as done
		if (lastResult && doneRoundShots(lastResult)) {
			// Player over, prep next player
			if (currentRound.results.length < currentRound.indexes.length) {
				currentRound.results.push({
					index: nextShooterIndex,
					racks: [[]],
				});
			}
		} else {
			// New shot attempt
			const p = await idb.cache.players.get(
				three.players[nextShooterIndex]!.pid,
			);

			// The money-ball rack, picked before his first shot
			if (
				three.moneyBall &&
				lastResult.moneyRack === undefined &&
				lastResult.racks.length === 1 &&
				lastResult.racks[0]!.length === 0
			) {
				lastResult.moneyRack = chooseMoneyRack();
			}
			const starry = three.moneyBall && doneRacks(lastResult.racks);

			let success;
			if (!p) {
				// Can happen if player was deleted before starting sim
				success = false;
			} else {
				// Catch-and-shoot shooting from a rack (three-point rating, catch-and-shoot and its sub-ratings when there)
				const rating = Math.min(100, Math.max(0, threeTalent(p)));

				success = getShotOutcome(
					starry ? Math.max(0, rating - STARRY_PENALTY) : rating,
				);
			}

			if (starry) {
				lastResult.starry ??= [];
				lastResult.starry.push(success);
				type = lastResult.starry.length >= NUM_STARRY ? "player" : "event";
			} else {
				lastResult.racks.at(-1)!.push(success);
			}

			if (!starry && lastResult.racks.at(-1)!.length === NUM_BALLS_PER_RACK) {
				if (lastResult.racks.length < NUM_RACKS) {
					lastResult.racks.push([]);
					type = "rack";
				} else {
					// The starry balls are still to come with the money-ball rack
					type = three.moneyBall ? "rack" : "player";
				}
			}

			// Don't set done even if all shots are done, do it on next call
		}
	} else {
		// Index undefined means a round just ended. Do we need another normal round? Another tiebreaker round? Or is the contest over?

		const { indexesForNextRound, indexesForNextTiebreaker, outcome } =
			getNextRoundType(three);

		if (outcome === "normalRound") {
			type = "round";

			three.rounds.push({
				indexes: indexesForNextRound,
				results: [
					{
						index: indexesForNextRound[0]!,
						racks: [[]],
					},
				],
			});
		} else if (outcome === "tiebreakerRound") {
			type = "round";

			three.rounds.push({
				indexes: indexesForNextTiebreaker,
				results: [
					{
						index: indexesForNextTiebreaker[0]!,
						racks: [[]],
					},
				],
				tiebreaker: true,
			});
		} else {
			type = "all";

			three.winner = indexesForNextRound[0];

			const p = three.players[three.winner!]!;

			const awardsByPlayer = [
				{
					pid: p.pid,
					tid: p.tid,
					name: p.name,
					award: { type: "Three-Point Contest Winner" },
				},
			];

			await updatePlayerAwards({
				awardsToDelete: [],
				awardsToSave: awardsByPlayer,
				logEventInfo: {
					conditions,
				},
				season: g.get("season"),
			});
		}
	}

	await idb.cache.allStars.put(allStars);

	return type;
};
