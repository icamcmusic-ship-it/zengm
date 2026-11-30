// AI GM personalities: shared formatting for the Front Offices page and the team page
import {
	gmHotSeatLabel,
	gmStyleLabels,
	gmTraitBands,
} from "../../common/gmPersonality.ts";
import { getGmBehaviors, type GmBehavior } from "../core/gm/profile.ts";
import type { Gm, Team } from "../../common/types.ts";
import { gmEnabled, seasonsWithTeam, userOwnsTeam } from "../core/gm/index.ts";
import { idb } from "../db/index.ts";
import { g } from "../util/index.ts";
import { GM_FINANCE_STYLES } from "../../common/gmFinance.ts";
import { gmFinanceStyleOf } from "../core/gm/finance.ts";
import { EXEC_OF_THE_YEAR } from "../../common/coachExecAwards.ts";

const financeInfo = (gm: Gm) => {
	const style = gmFinanceStyleOf(gm);
	if (!style) {
		return;
	}
	const info = GM_FINANCE_STYLES[style];
	return { style, name: info.name, description: info.description };
};

const abbrev = (tid: number) => g.get("teamInfoCache")[tid]?.abbrev ?? "";

const isTitle = (season: number, playoffRoundsWon: number) =>
	playoffRoundsWon >= 0 &&
	playoffRoundsWon >= g.get("numGamesPlayoffSeries", season).length;

// No Visible Ratings challenge: expected wins come from the roster ratings, so they're not sent
export const gmExpHidden = () => !!g.get("challengeNoRatings");

// behavior: his track record (getGmBehaviors), computed for him alone when not given
export const formatGm = async (gm: Gm, tid?: number, behavior?: GmBehavior) => {
	const noRatings = gmExpHidden();
	const tenure = gm.tenures.at(-1);
	const current = tid !== undefined ? seasonsWithTeam(gm, tid) : [];
	const sum = (rows: Gm["seasons"], key: "won" | "lost") =>
		rows.reduce((total, row) => total + row[key], 0);

	// This season so far, while it's being played
	let seasonWon: number | undefined;
	let seasonLost: number | undefined;
	if (tid !== undefined && gm.expWon !== undefined) {
		const ts = await idb.cache.teamSeasons.indexGet("teamSeasonsBySeasonTid", [
			g.get("season"),
			tid,
		]);
		if (ts) {
			seasonWon = ts.won;
			seasonLost = ts.lost;
		}
	}

	const aboveExp = current.reduce(
		(total, row) =>
			total +
			(row.expWon !== undefined ? row.won - row.expWon : 0) *
				(82 / Math.max(1, row.numGames)),
		0,
	);

	return {
		gmid: gm.gmid,
		name: `${gm.firstName} ${gm.lastName}`,
		exPlayer: gm.exPlayer,
		age: g.get("season") - gm.born.year,
		born: gm.born,
		face: gm.face,
		// Leanings as bands, the exact numbers only in God Mode (so the user cannot shop each asset to the one GM who values it most)
		traits: g.get("godMode") ? gm.traits : undefined,
		traitBands: gmTraitBands(gm.traits),
		behavior: behavior ?? (await getGmBehaviors([gm])).get(gm.gmid)!,
		styleLabels: gmStyleLabels(gm.traits),
		// AI GM finance styles, undefined when off
		finance: financeInfo(gm),
		since: tenure?.start,
		tenureSeasons: current.length,
		won: sum(current, "won"),
		lost: sum(current, "lost"),
		aboveExp: noRatings ? undefined : Math.round(aboveExp * 10) / 10,
		playoffs: current.filter((row) => row.playoffRoundsWon >= 0).length,
		titles: current.filter((row) => isTitle(row.season, row.playoffRoundsWon))
			.length,
		// A retired GM's season rows are folded into gm.career
		careerWon: sum(gm.seasons, "won") + (gm.career?.won ?? 0),
		careerLost: sum(gm.seasons, "lost") + (gm.career?.lost ?? 0),
		careerTitles:
			gm.seasons.filter((row) => isTitle(row.season, row.playoffRoundsWon))
				.length + (gm.career?.titles ?? 0),
		// Coach & Executive of the Year: seasons he won Executive of the Year
		execAwards: (gm.awards ?? [])
			.filter((a) => a.type === EXEC_OF_THE_YEAR)
			.map((a) => a.season)
			.sort((a, b) => a - b),
		expWon: noRatings ? undefined : gm.expWon,
		seasonWon,
		seasonLost,
		hotSeat: gm.hotSeat,
		hotSeatLabel: gmHotSeatLabel(gm.hotSeat),
		previousTeams: [
			...new Set(
				gm.tenures
					.filter((x) => x.end !== undefined && x.tid !== tid)
					.map((x) => abbrev(x.tid)),
			),
		],
		lastTeam:
			tenure?.end !== undefined
				? { tid: tenure.tid, abbrev: abbrev(tenure.tid), end: tenure.end }
				: undefined,
		retiredYear: gm.retiredYear,
	};
};

export type FormattedGm = Awaited<ReturnType<typeof formatGm>>;

// For the team page: the GM, "you", or nothing when the setting is off
export const getTeamGmInfo = async (
	t: Team | undefined,
): Promise<
	| { type: "off" }
	| { type: "user" }
	| { type: "none" }
	| { type: "gm"; gm: FormattedGm }
> => {
	if (!gmEnabled() || !t) {
		return { type: "off" };
	}
	if (userOwnsTeam(t.tid)) {
		return { type: "user" };
	}
	if (!t.gm) {
		return { type: "none" };
	}
	return { type: "gm", gm: await formatGm(t.gm, t.tid) };
};
