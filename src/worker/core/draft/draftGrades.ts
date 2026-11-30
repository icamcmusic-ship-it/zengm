// Draft grades (docs/audit-draft.md new feature 7): the morning after the draft the media grade each team's haul against the consensus
// big board (value where it took a player the consensus had higher, a reach where lower, weighted toward the early picks), and three
// drafts later they grade the same class again against how it turned out (the class re-ranked by value, as on the Redraft page). Both
// are computed from what the players carry (p.outletRanks.c, the consensus rank stored when the draft started, and p.draft), so nothing
// new is stored. News only, no random numbers.
import { PHASE } from "../../../common/constants.ts";
import type { Player } from "../../../common/types.ts";
import { idb } from "../../db/index.ts";
import { g, helpers, logEvent } from "../../util/index.ts";
import { draftOutletsOn } from "../draftOutlets/index.ts";

export const REGRADE_YEARS = 3;
const GRADES = ["A", "B", "C", "D", "F"] as const;
// Share of teams per grade, best first
const GRADE_SHARES = [0.15, 0.25, 0.3, 0.2, 0.1];
// Cap on one pick's value/reach (slots)
const MAX_DIFF = 30;

export type DraftGrade = (typeof GRADES)[number];

export type HaulPick = { tid: number; overall: number; rank: number };

/**
 * Grade every team's haul: per pick, (overall - rank) slots of value (positive: he was ranked higher than where he went), capped, and
 * weighted by 1/sqrt(overall) so the early picks matter most. Teams are graded on the curve (GRADE_SHARES). Pure.
 */
export const gradeHauls = (picks: HaulPick[]) => {
	const scores = new Map<number, number>();
	for (const pick of picks) {
		const diff = Math.max(
			-MAX_DIFF,
			Math.min(MAX_DIFF, pick.overall - pick.rank),
		);
		scores.set(
			pick.tid,
			(scores.get(pick.tid) ?? 0) + diff / Math.sqrt(Math.max(1, pick.overall)),
		);
	}
	const sorted = [...scores].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
	const out = new Map<number, { score: number; grade: DraftGrade }>();
	const n = sorted.length;
	let cum = 0;
	let g2 = 0;
	for (const [i, [tid, score]] of sorted.entries()) {
		while (
			g2 < GRADES.length - 1 &&
			i >= Math.round((cum + GRADE_SHARES[g2]!) * n)
		) {
			cum += GRADE_SHARES[g2]!;
			g2 += 1;
		}
		out.set(tid, { score, grade: GRADES[g2]! });
	}
	return out;
};

const overallOf = (p: Player, numTeams: number) =>
	(p.draft.round - 1) * numTeams + p.draft.pick;

const teamLink = (tid: number, season: number) => {
	const t = g.get("teamInfoCache")[tid];
	return t
		? `<a href="${helpers.leagueUrl(["roster", `${t.abbrev}_${tid}`, season])}">${t.abbrev}</a>`
		: "???";
};

const gradeLine = (
	grades: Map<number, { grade: DraftGrade }>,
	season: number,
) =>
	GRADES.map((grade) => {
		const tids = [...grades]
			.filter(([, x]) => x.grade === grade)
			.map(([tid]) => teamLink(tid, season));
		return tids.length > 0 ? `${grade}: ${tids.join(", ")}` : undefined;
	})
		.filter((x) => x !== undefined)
		.join("; ");

const classDrafted = async (season: number) =>
	(await idb.merged.players.getAll({ draftYear: season })).filter(
		(p) => p.draft.year === season && p.draft.round > 0 && p.draft.tid >= 0,
	);

export const afterNewPhase = async (phase: number) => {
	if (
		phase !== PHASE.AFTER_DRAFT ||
		__SPORT !== "basketball" ||
		!draftOutletsOn()
	) {
		return;
	}
	const season = g.get("season");
	const numTeams = g.get("numActiveTeams");
	const userTids = g.get("userTids");

	// The morning after: against the consensus big board when the draft started
	const drafted = await classDrafted(season);
	const withRank = drafted.filter((p) => p.outletRanks?.s === season);
	if (withRank.length > 0) {
		const offBoard = withRank.length + 10;
		const grades = gradeHauls(
			withRank.map((p) => ({
				tid: p.draft.tid,
				overall: overallOf(p, numTeams),
				rank: p.outletRanks!.c > 0 ? p.outletRanks!.c : offBoard,
			})),
		);
		const user = userTids.find((tid) => grades.has(tid));
		await logEvent({
			type: "draft",
			text: `<a href="${helpers.leagueUrl(["draft_history", season])}">${season} draft grades</a>, against the consensus big board: ${gradeLine(grades, season)}.`,
			tids: user !== undefined ? [user] : [],
			pids: [],
			score: 10,
			showNotification: user !== undefined,
		});
	}

	// Three drafts later: the same class against how it turned out (re-ranked by value now, like the Redraft page)
	const old = season - REGRADE_YEARS;
	if (old >= g.get("startingSeason")) {
		const oldClass = await classDrafted(old);
		if (oldClass.length >= numTeams) {
			const byValue = [...oldClass].sort((a, b) => b.value - a.value);
			const redraft = new Map(byValue.map((p, i) => [p.pid, i + 1]));
			const grades = gradeHauls(
				oldClass.map((p) => ({
					tid: p.draft.tid,
					overall: overallOf(p, numTeams),
					rank: redraft.get(p.pid)!,
				})),
			);
			const steal = byValue.find((p) => overallOf(p, numTeams) > numTeams);
			const user = userTids.find((tid) => grades.has(tid));
			await logEvent({
				type: "draft",
				text: `The <a href="${helpers.leagueUrl(["frivolities", "redraft", old])}">${old} draft, regraded</a> ${REGRADE_YEARS} years later by how it turned out: ${gradeLine(grades, old)}.${steal ? ` Steal of the draft: <a href="${helpers.leagueUrl(["player", steal.pid])}">${steal.firstName} ${steal.lastName}</a>, a ${helpers.ordinal(steal.draft.round)} round pick (No. ${overallOf(steal, numTeams)}), now No. ${redraft.get(steal.pid)} in a redraft.` : ""}`,
				tids: user !== undefined ? [user] : [],
				pids: steal ? [steal.pid] : [],
				score: 10,
				showNotification: false,
			});
		}
	}
};
