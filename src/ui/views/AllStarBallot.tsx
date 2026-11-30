import { useState } from "react";
import useTitleBar from "../hooks/useTitleBar.tsx";
import { helpers } from "../util/helpers.ts";
import type { AllStarVoteRow, View } from "../../common/types.ts";

const selectedLabel = {
	starter: "Starter",
	reserve: "Reserve",
	replacement: "Injury replacement",
};

const ordinal = ["First", "Second", "Third"];

const BallotTables = ({
	abbrevs,
	confNames,
	rows,
	showAll,
}: {
	abbrevs: Record<number, string>;
	confNames: Record<number, string>;
	rows: AllStarVoteRow[];
	showAll: boolean;
}) => {
	const cids = [...new Set(rows.map((r) => r.cid))].sort((a, b) => a - b);
	return (
		<div className="row">
			{cids.map((cid) => {
				const ballot = rows
					.filter((r) => r.cid === cid)
					.toSorted((a, b) => b.fanVotes - a.fanVotes);
				const shown = showAll ? ballot : ballot.slice(0, 10);
				return (
					<div className="col-xl-6" key={cid}>
						<h3>{cid >= 0 ? (confNames[cid] ?? "Conference") : "League"}</h3>
						<div className="table-responsive">
							<table className="table table-sm table-striped table-hover">
								<thead>
									<tr>
										<th>#</th>
										<th>Name</th>
										<th>Court</th>
										<th>Fan votes</th>
										<th title="Players' rank">Players</th>
										<th title="Media rank">Media</th>
										{ballot.some((r) => r.selected) ? <th>Selected</th> : null}
									</tr>
								</thead>
								<tbody>
									{shown.map((row, i) => (
										<tr key={row.pid}>
											<td>{i + 1}</td>
											<td>
												<a href={helpers.leagueUrl(["player", row.pid])}>
													{row.name}
												</a>{" "}
												<span className="text-body-secondary">
													{abbrevs[row.tid] ?? ""}
												</span>
											</td>
											<td>
												{row.court === "backcourt" ? "Backcourt" : "Frontcourt"}
											</td>
											<td>{helpers.numberWithCommas(row.fanVotes)}</td>
											<td>{row.playerRank}</td>
											<td>{row.mediaRank}</td>
											{ballot.some((r) => r.selected) ? (
												<td>
													{row.selected ? selectedLabel[row.selected] : null}
												</td>
											) : null}
										</tr>
									))}
								</tbody>
							</table>
						</div>
					</div>
				);
			})}
		</div>
	);
};

const AllStarBallot = ({
	abbrevs,
	allStarVote,
	confNames,
	finalVotes,
	returns,
	season,
}: View<"allStarBallot">) => {
	useTitleBar({
		title: "All-Star Ballot",
		dropdown: {
			fields: [{ key: "season", options: { type: "seasons" }, value: season }],
			view: "allStarBallot",
		},
	});

	const tabs = [
		...returns.map((r) => ({
			key: `r${r.num}`,
			label: `${ordinal[r.num - 1] ?? "Latest"} returns`,
			rows: r.rows,
			note: `After ${r.gp} games`,
		})),
		...(finalVotes
			? [
					{
						key: "final",
						label: "Final vote",
						rows: finalVotes,
						note: "The vote that picked the All-Stars",
					},
				]
			: []),
	];
	const [tab, setTab] = useState<string | undefined>(undefined);
	const [showAll, setShowAll] = useState(false);
	const current = tabs.find((t) => t.key === tab) ?? tabs.at(-1);

	if (!current) {
		return (
			<p>
				{allStarVote
					? "No ballot returns yet. The first returns come out about 60% of the way to the All-Star break."
					: "The All-Star vote is off in this league (Settings → All-Star)."}
			</p>
		);
	}

	return (
		<>
			<p>
				Fans vote for the starters (50%), with players and media (25% each).
				Returns are announced three times before the break.{" "}
				<a href={helpers.leagueUrl(["all_star", "weekend", season])}>
					All-Star Weekend
				</a>
			</p>
			<ul className="nav nav-tabs mb-3">
				{tabs.map((t) => (
					<li className="nav-item" key={t.key}>
						<button
							type="button"
							className={`nav-link${t.key === current.key ? " active" : ""}`}
							onClick={() => setTab(t.key)}
						>
							{t.label}
						</button>
					</li>
				))}
			</ul>
			<p className="text-body-secondary">
				{current.note}.{" "}
				<button
					type="button"
					className="btn btn-link p-0 align-baseline"
					onClick={() => setShowAll(!showAll)}
				>
					{showAll ? "Show top 10" : "Show all"}
				</button>
			</p>
			<BallotTables
				abbrevs={abbrevs}
				confNames={confNames}
				rows={current.rows}
				showAll={showAll}
			/>
		</>
	);
};

export default AllStarBallot;
