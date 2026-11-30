// Legends game (the allStarLegends setting, basketball): retired league greats (the Hall of Fame and the most decorated recent
// retirees, alive and 55 or younger), two teams of five to eight, the night before the All-Star Game. Text only: a short box
// score from each legend's career averages, faded by his age and seeded noise (weekendRandom), no game sim, nothing written
// to the players.
import type {
	AllStarMiniBoxPlayer,
	AllStarPlayer,
	AllStars,
	Conditions,
	Player,
} from "../../../common/types.ts";
import { orderBy } from "../../../common/utils.ts";
import { idb } from "../../db/index.ts";
import { g, logEvent } from "../../util/index.ts";
import { weekendRandom } from "./weekend.ts";

export const LEGENDS_PER_TEAM = 6;
export const LEGENDS_MAX_AGE = 55;
// Retirees from this many seasons back are considered (besides the Hall of Fame)
const LEGENDS_RECENT_SEASONS = 15;

const career = (p: Player) => {
	let gp = 0;
	let pts = 0;
	let trb = 0;
	let ast = 0;
	let value = 0;
	for (const row of p.stats) {
		if (!row.playoffs) {
			gp += row.gp ?? 0;
			pts += row.pts ?? 0;
			trb += (row.orb ?? 0) + (row.drb ?? 0);
			ast += row.ast ?? 0;
			value += (row.ows ?? 0) + (row.dws ?? 0);
		}
	}
	return {
		gp,
		ppg: gp > 0 ? pts / gp : 0,
		rpg: gp > 0 ? trb / gp : 0,
		apg: gp > 0 ? ast / gp : 0,
		value,
	};
};

export const pickLegends = async (
	season: number,
): Promise<AllStars["legends"]> => {
	const byPid = new Map<number, Player>();
	for (const p of await idb.merged.players.getAll({ hof: true })) {
		byPid.set(p.pid, p);
	}
	for (let y = season - 1; y >= season - LEGENDS_RECENT_SEASONS; y--) {
		for (const p of await idb.merged.players.getAll({ retiredYear: y })) {
			byPid.set(p.pid, p);
		}
	}
	const pool = [...byPid.values()].filter(
		(p) =>
			p.diedYear === undefined &&
			season - p.born.year <= LEGENDS_MAX_AGE &&
			career(p).gp >= 100,
	);
	const score = (p: Player) =>
		(p.hof ? 20 : 0) +
		3 * p.awards.filter((a) => a.type === "All-Star").length +
		0.1 * career(p).value;
	const best = orderBy(pool, [score, "pid"], ["desc", "asc"]).slice(
		0,
		2 * LEGENDS_PER_TEAM,
	);
	if (best.length < 2 * Math.min(5, g.get("numPlayersOnCourt"))) {
		return undefined;
	}
	const teams: [AllStarPlayer[], AllStarPlayer[]] = [[], []];
	const snake = [0, 1, 1, 0] as const;
	for (const [i, p] of best.entries()) {
		teams[snake[i % 4]!].push({
			pid: p.pid,
			tid: p.tid,
			name: `${p.firstName} ${p.lastName}`,
		});
	}
	const captain = (t: AllStarPlayer[]) => t[0]!.name.split(" ").at(-1);
	return {
		teamNames: [`Team ${captain(teams[0])}`, `Team ${captain(teams[1])}`],
		teams,
	};
};

export const simLegends = async (conditions: Conditions) => {
	const season = g.get("season");
	const allStars = await idb.cache.allStars.get(season);
	const legends = allStars?.legends;
	if (!allStars || !legends || legends.game) {
		return;
	}
	const rand = weekendRandom(season, "legends");
	const gauss = () => {
		const u = Math.max(1e-12, rand());
		return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
	};
	const players: [AllStarMiniBoxPlayer[], AllStarMiniBoxPlayer[]] = [[], []];
	for (const i of [0, 1] as const) {
		for (const entry of legends.teams[i]) {
			const p = await idb.merged.players.get(entry.pid);
			if (!p) {
				continue;
			}
			const c = career(p);
			const age = season - p.born.year;
			// Out of shape: a 40-year-old is about two thirds of what he was
			const fade = Math.max(0.3, 1 - 0.035 * Math.max(0, age - 30));
			const min = Math.round((16 + 6 * rand()) * 10) / 10;
			const pts = Math.max(
				0,
				Math.round(c.ppg * fade * (min / 30) * 1.4 + 3 * gauss()),
			);
			const tp = Math.min(Math.floor(pts / 3), Math.round(2 * rand() + 1));
			const fg = Math.max(0, Math.round((pts - 3 * tp) / 2) + tp);
			const fga = fg + Math.round(fg * (0.6 + 0.6 * rand()) + 1);
			const tpa = tp + Math.round(2 + 2 * rand());
			players[i].push({
				pid: entry.pid,
				tid: entry.tid,
				name: entry.name,
				min,
				pts: 2 * (fg - tp) + 3 * tp,
				trb: Math.max(0, Math.round(c.rpg * fade * (min / 30) + gauss())),
				ast: Math.max(0, Math.round(c.apg * fade * (min / 30) + gauss())),
				stl: Math.round(rand()),
				blk: Math.round(0.6 * rand()),
				fg,
				fga,
				tp,
				tpa,
				ft: 0,
				fta: 0,
				rim: Math.round((fg - tp) * 0.4),
			});
		}
		players[i].sort((a, b) => b.pts - a.pts);
	}
	const score: [number, number] = [
		players[0].reduce((a, p) => a + p.pts, 0),
		players[1].reduce((a, p) => a + p.pts, 0),
	];
	if (score[0] === score[1]) {
		// A last-second three decides it
		const w = rand() < 0.5 ? 0 : 1;
		const p = players[w][0];
		if (p) {
			p.pts += 3;
			p.tp += 1;
			p.tpa += 1;
			p.fg += 1;
			p.fga += 1;
			score[w] += 3;
		}
	}
	const w = score[0] > score[1] ? 0 : 1;
	const mvp = players[w][0];
	legends.game = {
		teamNames: legends.teamNames,
		score,
		overtimes: 0,
		players,
		mvp: mvp ? { pid: mvp.pid, tid: mvp.tid, name: mvp.name } : undefined,
	};
	await idb.cache.allStars.put(allStars);
	if (mvp) {
		logEvent(
			{
				type: "info",
				text: `Legends game: ${legends.teamNames[0]} ${score[0]}, ${legends.teamNames[1]} ${score[1]}. ${mvp.name} led the way with ${mvp.pts} points.`,
				pids: [mvp.pid],
				tids: [],
				showNotification: false,
				score: 0,
			},
			conditions,
		);
	}
};
