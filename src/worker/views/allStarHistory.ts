import { idb } from "../db/index.ts";
import { g, helpers } from "../util/index.ts";
import type { AllStars } from "../../common/types.ts";
import { defineView } from "../util/defineView.ts";

const addAbbrevAndCount = <
	T extends {
		tid: number;
	},
>(
	obj: T,
) => {
	return { ...obj, abbrev: g.get("teamInfoCache")[obj.tid]!.abbrev, count: 0 };
};

const augment = (allAllStars: AllStars[]) => {
	const augmented = allAllStars.map((row) => {
		return {
			gid: row.gid,
			mvp: row.mvp ? addAbbrevAndCount(row.mvp) : undefined,
			overtimes: row.overtimes,
			score: row.score,
			sPts: row.sPts,
			season: row.season,
			teamNames: row.teamNames,
			// (a tournament's teams are empty until its semifinals are played)
			captain1: row.teams[0][0]
				? addAbbrevAndCount(row.teams[0][0])
				: undefined,
			captain2: row.teams[1][0]
				? addAbbrevAndCount(row.teams[1][0])
				: undefined,
			dunk:
				row.dunk?.winner !== undefined
					? addAbbrevAndCount(row.dunk.players[row.dunk.winner]!)
					: undefined,
			three:
				row.three?.winner !== undefined
					? addAbbrevAndCount(row.three.players[row.three.winner]!)
					: undefined,
			type: row.type ?? "draft",
		};
	});

	const counts: Record<
		"captain" | "mvp" | "dunk" | "three",
		Record<number, number>
	> = {
		captain: {},
		mvp: {},
		dunk: {},
		three: {},
	};
	const keys = helpers.keys(counts);

	const updateCount = (
		key: "captain1" | "captain2" | "mvp" | "dunk" | "three",
		row: (typeof augmented)[number],
	) => {
		const object = row[key];
		if (!object) {
			return;
		}

		const pid = object.pid;

		const countKey = key === "captain1" || key === "captain2" ? "captain" : key;
		counts[countKey][pid] ??= 0;
		counts[countKey][pid] += 1;

		object.count = counts[countKey][pid];
	};

	for (const row of augmented) {
		for (const key of keys) {
			if (key === "captain") {
				updateCount("captain1", row);
				updateCount("captain2", row);
			} else {
				updateCount(key, row);
			}
		}
	}

	return augmented;
};

export default defineView({
	id: "allStarHistory",
	load: async ({ updateEvents }) => {
		if (updateEvents.has("firstRun") || updateEvents.has("gameSim")) {
			const allAllStars = await idb.merged.allStars.getAll();

			// Leaderboards: most All-Star selections, and the longest run of consecutive ones
			const leaders: {
				pid: number;
				name: string;
				count: number;
				streak: number;
				streakEnd: number;
			}[] = [];
			for (const p of await idb.merged.players.getAll({
				activeAndRetired: true,
			})) {
				const seasons = [
					...new Set(
						p.awards.filter((a) => a.type === "All-Star").map((a) => a.season),
					),
				].sort((a, b) => a - b);
				if (seasons.length < 2) {
					continue;
				}
				let streak = 1;
				let best = 1;
				let bestEnd = seasons[0]!;
				for (let i = 1; i < seasons.length; i++) {
					streak = seasons[i] === seasons[i - 1]! + 1 ? streak + 1 : 1;
					if (streak > best) {
						best = streak;
						bestEnd = seasons[i]!;
					}
				}
				leaders.push({
					pid: p.pid,
					name: `${p.firstName} ${p.lastName}`,
					count: seasons.length,
					streak: best,
					streakEnd: bestEnd,
				});
			}
			const mostSelections = leaders
				.toSorted((a, b) => b.count - a.count || a.pid - b.pid)
				.slice(0, 10);
			const mostConsecutive = leaders
				.toSorted((a, b) => b.streak - a.streak || a.pid - b.pid)
				.slice(0, 10);

			return {
				allAllStars: augment(allAllStars),
				mostSelections,
				mostConsecutive,
			};
		}
	},
});
