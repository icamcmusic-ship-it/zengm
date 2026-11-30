import { FoulMarks } from "./FoulMarks.basketball.tsx";
import { ResponsiveTableWrapper } from "./ResponsiveTableWrapper.tsx";
import { SafeHtml } from "../components/SafeHtml.tsx";
import { helpers } from "../util/helpers.ts";
import { getCols } from "../../common/getCols.ts";
import { sortByStats, StatsHeader } from "./BoxScore.football.tsx";
import { useBoxScoreSortBys } from "./useBoxScoreSortBys.ts";
import { teamsInDisplayOrder } from "../util/boxScoreDisplayOrder.ts";
import { useState } from "react";

// Defense audit: each player's defense line (dg, written with Advanced Tracking Stats: plays guarded, DFGA, DFGM, points allowed, on-ball
// blocks, help blocks, charges drawn, deflections, the player he guarded most)
const DefenseTable = ({ t, opp }: { t: any; opp: any }) => {
	const names = new Map<number, string>();
	for (const p of opp.players) {
		names.set(p.pid, p.name);
	}
	const players = t.players.filter((p: any) => p.min > 0);
	return (
		<ResponsiveTableWrapper>
			<table className="table table-striped table-borderless table-sm table-hover">
				<thead>
					<tr>
						<th>Name</th>
						<th title="The player he guarded on the most plays">
							Guarded most
						</th>
						<th title="Plays he guarded (his man's shots, fouled shots and turnovers)">
							Plays
						</th>
						<th title="Opponents' field goals with him as the closest defender">
							DFG
						</th>
						<th title="Defended field goal percentage">DFG%</th>
						<th title="Points scored on the plays he guarded">Pts</th>
						<th title="Steals">Stl</th>
						<th title="Blocks of his own man's shots">OnBlk</th>
						<th title="Blocks as the help defender">HelpBlk</th>
						<th title="Charges drawn">Chg</th>
						<th title="Deflections">Defl</th>
					</tr>
				</thead>
				<tbody>
					{players.map((p: any) => {
						const dg: number[] = p.dg ?? [];
						return (
							<tr key={p.pid}>
								<td>{p.name}</td>
								<td>
									{dg[8] !== undefined && dg[8] >= 0
										? (names.get(dg[8]) ?? "")
										: ""}
								</td>
								<td>{dg[0] ?? 0}</td>
								<td>
									{dg[2] ?? 0}-{dg[1] ?? 0}
								</td>
								<td>
									{dg[1]
										? `${helpers.roundStat((100 * (dg[2] ?? 0)) / dg[1], "fgp")}%`
										: ""}
								</td>
								<td>{dg[3] ?? 0}</td>
								<td>{p.stl}</td>
								<td>{dg[4] ?? 0}</td>
								<td>{dg[5] ?? 0}</td>
								<td>{dg[6] ?? 0}</td>
								<td>{dg[7] ?? 0}</td>
							</tr>
						);
					})}
				</tbody>
			</table>
		</ResponsiveTableWrapper>
	);
};

const StatsTable = ({
	Row,
	exhibition,
	forceRowUpdate,
	liveGameInProgress,
	numPlayersOnCourt,
	season,
	t,
}: {
	Row: any;
	exhibition?: boolean;
	forceRowUpdate: boolean;
	liveGameInProgress: boolean;
	numPlayersOnCourt: number;
	season: number;
	t: any;
}) => {
	const stats = [
		"min",
		"fg",
		"tp",
		"ft",
		"orb",
		"trb",
		"ast",
		"tov",
		"stl",
		"blk",
		"ba",
		"pf",
		"pts",
		"pm",
		"gmsc",
	];
	const cols = getCols(
		stats.map((stat) => `stat:${stat}`),
		{
			"stat:fg": {
				desc: "Field Goals",
			},
			"stat:tp": {
				desc: "Three Pointers",
			},
			"stat:ft": {
				desc: "Free Throws",
			},
		},
	);

	const { onClick, sortBys } = useBoxScoreSortBys({ cols });

	// This is used for two purposes - keeping injured/DNP at the bottom while sorting, and also sorting in general for live sim (was too hard to account for this stuff in default sort from backend)
	const playersActiveOrPlayed = [];
	const playersInjuredOrDNP = [];
	for (const p of t.players) {
		let addToHealthy;
		if (liveGameInProgress) {
			addToHealthy =
				p.injury.gamesRemaining === 0 || p.min > 0 || p.injury.playingThrough;
		} else {
			addToHealthy = p.min > 0;
		}

		if (addToHealthy) {
			playersActiveOrPlayed.push(p);
		} else {
			playersInjuredOrDNP.push(p);
		}
	}

	if (sortBys.length > 0) {
		playersActiveOrPlayed.sort(
			sortByStats(stats, undefined, sortBys, (p, stat) => {
				if (stat === "trb") {
					return p.orb + p.drb;
				}

				if (stat === "gmsc") {
					return helpers.gameScore(p);
				}

				if (stat === "fg" || stat === "ft" || stat === "tp") {
					// Sort by FGM, FGM/FGA (+1 for divide by 0 and so 100% doesn't roll over), and # attempts (lower is better)
					return (
						p[stat] +
						p[stat] / (p[`${stat}a`] + 1) +
						(1000 - p[`${stat}a`]) / 1000
					);
				}

				return p[stat];
			}),
		);
	}

	const allStarGame = t.tid === -1 || t.tid === -2;
	const players = [...playersActiveOrPlayed, ...playersInjuredOrDNP];

	return (
		<ResponsiveTableWrapper>
			<table className="table table-striped table-borderless table-sm table-hover">
				<thead>
					<tr>
						<th>Name</th>
						{typeof t.players[0].abbrev === "string" ? <th>Team</th> : null}
						<th>Pos</th>
						<StatsHeader
							cols={cols}
							onClick={onClick}
							sortBys={sortBys}
							sortable={t.players.length > 1}
						/>
					</tr>
				</thead>
				<tbody>
					{players.map((p, i) => (
						<Row
							allStarGame={allStarGame}
							key={p.pid}
							exhibition={exhibition}
							lastStarter={sortBys.length === 0 && i + 1 === numPlayersOnCourt}
							liveGameInProgress={liveGameInProgress}
							p={p}
							forceUpdate={forceRowUpdate}
							season={season}
						/>
					))}
				</tbody>
				<tfoot>
					<tr>
						<th>Total</th>
						<th />
						{typeof t.players[0].abbrev === "string" ? <th /> : null}
						<th>{Number.isInteger(t.min) ? t.min : t.min.toFixed(1)}</th>
						<th>
							{t.fg}-{t.fga}
						</th>
						<th>
							{t.tp}-{t.tpa}
						</th>
						<th>
							{t.ft}-{t.fta}
						</th>
						<th>{t.orb}</th>
						<th>{t.drb + t.orb}</th>
						<th>{t.ast}</th>
						<th>{t.tov}</th>
						<th>{t.stl}</th>
						<th>{t.blk}</th>
						<th>{t.ba}</th>
						<th>
							{t.pf}
							<FoulMarks tf={t.tf} ff={t.ff} />
						</th>
						<th>{t.pts}</th>
						<th />
						<th />
					</tr>
					<tr>
						<th>Percentages</th>
						<th />
						{typeof t.players[0].abbrev === "string" ? <th /> : null}
						<th />
						<th>{helpers.roundStat((100 * t.fg) / t.fga, "fgp")}%</th>
						<th>{helpers.roundStat((100 * t.tp) / t.tpa, "tpp")}%</th>
						<th>{helpers.roundStat((100 * t.ft) / t.fta, "ftp")}%</th>
						<th />
						<th />
						<th />
						<th />
						<th />
						<th />
						<th />
						<th />
						<th />
						<th />
						<th />
					</tr>
				</tfoot>
			</table>
		</ResponsiveTableWrapper>
	);
};

const BoxScore = ({
	boxScore,
	Row,
	forceRowUpdate,
}: {
	boxScore: any;
	Row: unknown;
	forceRowUpdate: boolean;
}) => {
	// Historical games will have boxScore.won.name and boxScore.lost.name so use that for ordering, but live games
	// won't. This is hacky, because the existence of this property is just a historical coincidence, and maybe it'll
	// change in the future.
	const liveGameSim = boxScore.won?.name === undefined;
	const liveGameInProgress = liveGameSim && !boxScore.gameOver;
	const [view, setView] = useState<"box" | "defense">("box");
	const hasDefense = boxScore.teams.some((t: any) =>
		t.players.some((p: any) => p.dg),
	);
	const teams = teamsInDisplayOrder(boxScore.teams as [any, any]);

	return (
		<>
			{hasDefense ? (
				<div className="btn-group btn-group-sm mb-2" role="group">
					<button
						type="button"
						className={`btn ${view === "box" ? "btn-primary" : "btn-secondary"}`}
						onClick={() => {
							setView("box");
						}}
					>
						Box score
					</button>
					<button
						type="button"
						className={`btn ${view === "defense" ? "btn-primary" : "btn-secondary"}`}
						onClick={() => {
							setView("defense");
						}}
					>
						Defense
					</button>
				</div>
			) : null}
			{teams.map((t, i) => {
				return (
					<div
						key={t.abbrev}
						className="mb-3"
						id={i === 0 ? "scroll-team-1" : "scroll-team-2"}
						style={{
							scrollMarginTop: 76,
						}}
					>
						<h2>
							{t.tid >= 0 ? (
								<a
									href={helpers.leagueUrl([
										"roster",
										`${t.abbrev}_${t.tid}`,
										boxScore.season,
									])}
								>
									{t.season !== undefined ? `${t.season} ` : null}
									{t.region} {t.name}
								</a>
							) : (
								<>
									{t.season !== undefined ? `${t.season} ` : null}
									{t.region} {t.name}
								</>
							)}
						</h2>
						{view === "defense" && hasDefense ? (
							<DefenseTable t={t} opp={teams[i === 0 ? 1 : 0]} />
						) : (
							<StatsTable
								Row={Row}
								exhibition={boxScore.exhibition}
								forceRowUpdate={forceRowUpdate}
								liveGameInProgress={liveGameInProgress}
								numPlayersOnCourt={boxScore.numPlayersOnCourt ?? 5}
								season={boxScore.season}
								t={t}
							/>
						)}
						{typeof t.tmo === "number" ? (
							<div className="text-body-secondary small">
								Timeouts used: {t.tmo}
							</div>
						) : null}
					</div>
				);
			})}
			{boxScore.gameOver !== false &&
			boxScore.clutchPlays &&
			boxScore.clutchPlays.length > 0
				? boxScore.clutchPlays.map((text: string, i: number) => (
						<p key={i}>
							<SafeHtml dirty={text} />
						</p>
					))
				: null}
		</>
	);
};

export default BoxScore;
