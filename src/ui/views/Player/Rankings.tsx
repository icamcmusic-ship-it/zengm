// Player page "Rankings" (League extras, a Records Book option, see common/playerRankings.ts): where his career
// totals rank all-time and in each franchise, and his top single seasons
import { useState, type ReactNode } from "react";
import HideableSection from "../../components/HideableSection.tsx";
import { helpers } from "../../util/helpers.ts";
import type { PlayerRankingRow } from "../../../worker/util/playerRankingsData.ts";

const SHOW = 8;

const fmt = (v: number, d: number) =>
	d > 0 ? v.toFixed(d) : helpers.numberWithCommas(Math.round(v));

const rankText = (r: PlayerRankingRow) =>
	`${r.tied ? "T-" : ""}${helpers.ordinal(r.rank)}`;

export const rankingSentence = (r: PlayerRankingRow) => {
	const what = `${r.playoffs ? "playoff " : ""}${r.unit}`;
	if (r.scope === "league") {
		return r.rank === 1
			? `${r.tied ? "Tied for the a" : "A"}ll-time leader in ${what}`
			: `${rankText(r)} all-time in ${what}`;
	}
	if (r.scope === "franchise") {
		return r.rank === 1
			? `${r.tied ? "Tied for f" : "F"}ranchise leader in ${what} for the ${r.teamName}`
			: `${rankText(r)} in ${r.teamName} history in ${what}`;
	}
	if (r.scope === "frSeason") {
		return r.rank === 1
			? `${r.tied ? "Tied for the " : ""}${r.teamName} single-season record for ${what}`
			: `${rankText(r)}-most ${what} in a season in ${r.teamName} history`;
	}
	return r.rank === 1
		? `${r.tied ? "Tied for the s" : "S"}ingle-season record for ${what}`
		: `${rankText(r)}-most ${what} in a season`;
};

const statsUrl = (r: PlayerRankingRow) =>
	helpers.leagueUrl([
		"player_stats",
		(r.scope === "franchise" || r.scope === "frSeason") &&
		r.abbrev !== undefined
			? `${r.abbrev}_${r.tid}`
			: "all",
		r.scope === "season" || r.scope === "frSeason" ? r.season! : "career",
		"totals",
		r.playoffs ? "playoffs" : "regularSeason",
	]);

const Ranking = ({ r }: { r: PlayerRankingRow }) => {
	const sentence = rankingSentence(r);
	return (
		<li className="mb-1">
			<span
				className={`badge rounded-pill me-2 ${
					r.rank === 1 ? "bg-warning text-dark" : "bg-secondary"
				}`}
				style={{ minWidth: 42 }}
				title={`Top ${r.of} shown`}
			>
				#{r.rank}
			</span>
			<a href={statsUrl(r)}>{sentence}</a> ({fmt(r.v, r.d)}
			{r.scope === "season" || r.scope === "frSeason" ? `, ${r.season}` : null})
			{r.scope === "franchise" && r.abbrev !== undefined ? (
				<>
					{" "}
					<a
						className="text-body-secondary"
						href={helpers.leagueUrl(["team_history", `${r.abbrev}_${r.tid}`])}
					>
						history
					</a>
				</>
			) : null}
			{r.above && r.aboveName !== undefined ? (
				<span className="text-body-secondary">
					{" "}
					&middot; {fmt(r.above.v - r.v, r.d)} behind #{r.above.rank}{" "}
					<a href={helpers.leagueUrl(["player", r.above.pid])}>{r.aboveName}</a>
				</span>
			) : null}
		</li>
	);
};

// An all-time ranking with his ranks in the same stat for each franchise he's ranked with, on one line
type Line = { r: PlayerRankingRow; fr: PlayerRankingRow[] };

const franchisePart = (f: PlayerRankingRow) =>
	f.rank === 1
		? `${f.tied ? "tied for " : ""}${f.teamName} ${f.scope === "frSeason" ? "record" : "franchise leader"}`
		: `${rankText(f)} in ${f.teamName} history`;

const CombinedRanking = ({ line }: { line: Line }) => {
	const { r, fr } = line;
	return (
		<li className="mb-1">
			<span
				className={`badge rounded-pill me-2 ${
					r.rank === 1 ? "bg-warning text-dark" : "bg-secondary"
				}`}
				style={{ minWidth: 42 }}
				title={`Top ${r.of} shown`}
			>
				#{r.rank}
			</span>
			<a href={statsUrl(r)}>{rankingSentence(r)}</a>
			{fr.map((f, i) => (
				<span key={f.tid}>
					{i === 0 ? " and " : i === fr.length - 1 ? " and " : ", "}
					<a href={statsUrl(f)}>{franchisePart(f)}</a>
				</span>
			))}{" "}
			({fmt(r.v, r.d)}
			{r.scope === "season" ? `, ${r.season}` : null})
			{r.above && r.aboveName !== undefined ? (
				<span className="text-body-secondary">
					{" "}
					&middot; {fmt(r.above.v - r.v, r.d)} behind #{r.above.rank}{" "}
					<a href={helpers.leagueUrl(["player", r.above.pid])}>{r.aboveName}</a>
				</span>
			) : null}
		</li>
	);
};

// Best (lowest) rank first; Array.sort is stable, so ties keep the worker's order
const byRank = (a: PlayerRankingRow, b: PlayerRankingRow) =>
	a.rank - b.rank || Number(a.tied) - Number(b.tied);

const RankingGroup = <T,>({
	title,
	items,
	render,
}: {
	title: string;
	items: T[];
	render: (item: T) => ReactNode;
}) => {
	const [all, setAll] = useState(false);
	const shown = all ? items : items.slice(0, SHOW);
	return (
		<div className="mb-3">
			<h3 className="mb-2">{title}</h3>
			<ul className="list-unstyled mb-2">{shown.map(render)}</ul>
			{items.length > SHOW ? (
				<button
					className="btn btn-light-bordered btn-sm"
					onClick={() => {
						setAll(!all);
					}}
				>
					{all ? "Show fewer" : `Show all ${items.length}`}
				</button>
			) : null}
		</div>
	);
};

const rowKey = (r: PlayerRankingRow) =>
	`${r.scope}|${r.tid ?? ""}|${r.season ?? ""}|${r.stat}|${r.playoffs}`;

export const Rankings = ({
	rankings,
}: {
	rankings: PlayerRankingRow[] | undefined;
}) => {
	if (!rankings || rankings.length === 0) {
		return null;
	}

	const statKey = (r: PlayerRankingRow) => `${r.stat}|${r.playoffs}`;
	const franchiseByStat = new Map<string, PlayerRankingRow[]>();
	for (const r of rankings) {
		if (r.scope === "franchise") {
			const k = statKey(r);
			franchiseByStat.set(k, [...(franchiseByStat.get(k) ?? []), r]);
		}
	}
	const used = new Set<PlayerRankingRow>();
	const lines: Line[] = rankings
		.filter((r) => r.scope === "league")
		.sort(byRank)
		.map((r) => {
			const fr = (franchiseByStat.get(statKey(r)) ?? []).sort(byRank);
			for (const f of fr) {
				used.add(f);
			}
			return { r, fr };
		});
	const franchise = rankings
		.filter((r) => r.scope === "franchise" && !used.has(r))
		.sort(byRank);
	// Single seasons: a league-wide top season with its franchise rank on one line, then franchise-only top seasons
	const usedFs = new Set<PlayerRankingRow>();
	const seasonLines: Line[] = rankings
		.filter((r) => r.scope === "season")
		.sort(byRank)
		.map((r) => {
			// A season row has no tid: match the franchise rows of that stat and season
			const fr = rankings
				.filter(
					(f) =>
						f.scope === "frSeason" &&
						f.stat === r.stat &&
						f.season === r.season,
				)
				.sort(byRank);
			for (const f of fr) {
				usedFs.add(f);
			}
			return { r, fr };
		});
	const frSeasonOnly = rankings
		.filter((r) => r.scope === "frSeason" && !usedFs.has(r))
		.sort(byRank);
	const seasons: Line[] = [
		...seasonLines,
		...frSeasonOnly.map((r) => ({ r, fr: [] })),
	];

	return (
		<HideableSection
			title="Rankings"
			description="All-time and franchise rankings of his career totals, and his top seasons"
		>
			{lines.length > 0 ? (
				<RankingGroup
					title="All-time"
					items={lines}
					render={(line) => (
						<CombinedRanking key={rowKey(line.r)} line={line} />
					)}
				/>
			) : null}
			{franchise.length > 0 ? (
				<RankingGroup
					title="Franchise"
					items={franchise}
					render={(r) => <Ranking key={rowKey(r)} r={r} />}
				/>
			) : null}
			{seasons.length > 0 ? (
				<RankingGroup
					title="Single season"
					items={seasons}
					render={(line) =>
						line.fr.length > 0 ? (
							<CombinedRanking key={rowKey(line.r)} line={line} />
						) : (
							<Ranking key={rowKey(line.r)} r={line.r} />
						)
					}
				/>
			) : null}
		</HideableSection>
	);
};
