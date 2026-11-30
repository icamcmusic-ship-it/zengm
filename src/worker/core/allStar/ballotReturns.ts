// Ballot returns (allStarVote, basketball): before the All-Star break, the vote is counted three times on the stats so far (at
// 60%, 75% and 90% of the games before the break), each with a news item for the leaders. The returns are kept in the game
// attribute allStarBallotReturns until the All-Stars are picked, then move to the season's AllStars object
// (selectionExtras.ts). The All-Star page "Ballot" (/all_star/ballot) shows them. Seeded per return (weekendRandom), never
// the game's Math.random.
import { PHASE } from "../../../common/constants.ts";
import type {
	AllStarBallotReturn,
	AllStarVoteRow,
	Conditions,
} from "../../../common/types.ts";
import { orderBy } from "../../../common/utils.ts";
import { idb } from "../../db/index.ts";
import { g, helpers, logEvent } from "../../util/index.ts";
import { season as seasonCore } from "../index.ts";
import { buildBallots, getAllStarCandidates } from "./create.ts";
import { castVotes } from "./vote.ts";
import { weekendRandom } from "./weekend.ts";

// Share of the games before the break at which each return is announced
export const BALLOT_RETURN_MARKS = [0.6, 0.75, 0.9];
// Rows kept per court per ballot
const ROWS_PER_COURT = 10;

const ordinalWord = ["first", "second", "third"];

// After a day of games: announce the next ballot return if it's due. Returns the new return, if any
export const updateBallotReturns = async (
	conditions: Conditions,
): Promise<AllStarBallotReturn | undefined> => {
	if (
		__SPORT !== "basketball" ||
		!g.get("allStarVote") ||
		g.get("phase") !== PHASE.REGULAR_SEASON
	) {
		return;
	}
	const season = g.get("season");
	const schedule = await seasonCore.getSchedule();
	const asgIndex = schedule.findIndex(
		(game) => game.homeTid === -1 && game.awayTid === -2,
	);
	if (asgIndex <= 0) {
		return;
	}

	// Games played now and at the break, by the team with the most games
	const teamSeasons = await idb.cache.teamSeasons.indexGetAll(
		"teamSeasonsBySeasonTid",
		[[season], [season, "Z"]],
	);
	const left = new Map<number, number>();
	for (const game of schedule.slice(0, asgIndex)) {
		for (const tid of [game.homeTid, game.awayTid]) {
			left.set(tid, (left.get(tid) ?? 0) + 1);
		}
	}
	let gp = 0;
	let gpAtBreak = 0;
	for (const ts of teamSeasons) {
		const teamGp = ts.won + ts.lost + (ts.tied ?? 0) + (ts.otl ?? 0);
		gp = Math.max(gp, teamGp);
		gpAtBreak = Math.max(gpAtBreak, teamGp + (left.get(ts.tid) ?? 0));
	}
	if (gpAtBreak < 10) {
		return;
	}

	const existing = (g.get("allStarBallotReturns") ?? []).filter(
		(r) => r.season === season,
	);
	const due = BALLOT_RETURN_MARKS.filter((m) => gp >= m * gpAtBreak).length;
	if (existing.length >= due) {
		return;
	}
	const num = existing.length + 1;

	const confs = g.get("confs");
	const built = await buildBallots(
		await getAllStarCandidates(),
		g.get("allStarNum"),
		confs.length,
	);
	if (!built) {
		return;
	}
	const rows: AllStarVoteRow[] = [];
	const leaders: AllStarVoteRow[] = [];
	const rand = weekendRandom(season, `ballot${num}`);
	for (const ballot of built.ballots) {
		const voteRows = castVotes(ballot.rows, rand, {
			format: g.get("allStarVoteFormat"),
			teamSuccess: g.get("allStarTeamSuccess"),
		});
		for (const court of ["backcourt", "frontcourt"] as const) {
			rows.push(
				...orderBy(
					voteRows.filter((r) => r.court === court),
					["score", "pid"],
					["asc", "asc"],
				).slice(0, ROWS_PER_COURT),
			);
		}
		const leader = orderBy(voteRows, ["fanVotes", "pid"], ["desc", "asc"])[0];
		if (leader) {
			leaders.push(leader);
		}
	}
	const ret: AllStarBallotReturn = { season, num, gp, rows };
	const { default: setGameAttributes } =
		await import("../league/setGameAttributes.ts");
	await setGameAttributes({ allStarBallotReturns: [...existing, ret] });

	const confName = (cid: number) =>
		confs.find((c) => c.cid === cid)?.name ?? "the league";
	const userTids = g.get("userTids");
	for (const leader of leaders) {
		logEvent(
			{
				type: "info",
				text: `<a href="${helpers.leagueUrl(["player", leader.pid])}">${leader.name}</a> leads ${built.byConf ? `the ${confName(leader.cid)}` : "the league"} in the ${ordinalWord[num - 1] ?? "latest"} All-Star ballot returns with ${helpers.numberWithCommas(leader.fanVotes)} fan votes. <a href="${helpers.leagueUrl(["all_star", "ballot"])}">See the ballot.</a>`,
				pids: [leader.pid],
				tids: [leader.tid],
				showNotification: userTids.includes(leader.tid),
				score: 0,
			},
			conditions,
		);
	}
	return ret;
};
