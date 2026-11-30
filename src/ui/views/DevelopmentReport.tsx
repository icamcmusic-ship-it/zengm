import useTitleBar from "../hooks/useTitleBar.tsx";
import { helpers } from "../util/helpers.ts";
import type { View } from "../../common/types.ts";

// League development report (basketball): the season's mean ovr change per player and its parts (the development breakdown each
// player's ratings row stores, see the tooltip on ovr in a player's ratings table), by team and by age
const PARTS: [string, string][] = [
	["base", "Age & dev."],
	["coach", "Coaching"],
	["mentor", "Mentor"],
	["traits", "Work ethic"],
	["minutes", "Minutes"],
	["aging", "Career aging"],
	["injury", "Injuries"],
];

const fmt = (x: number) => (x > 0 ? `+${x.toFixed(1)}` : x.toFixed(1));

type Row = View<"developmentReport">["league"];

const ReportTable = ({
	rows,
	first,
	userTid,
	season,
}: {
	rows: Row[];
	first: string;
	userTid?: number;
	season: number;
}) => (
	<div className="table-responsive">
		<table className="table table-sm table-striped table-hover w-auto">
			<thead>
				<tr>
					<th>{first}</th>
					<th className="text-end">Players</th>
					<th className="text-end">Ovr change</th>
					{PARTS.map(([key, label]) => (
						<th key={key} className="text-end">
							{label}
						</th>
					))}
				</tr>
			</thead>
			<tbody>
				{rows.map((row) => (
					<tr
						key={row.key}
						className={
							row.tid !== undefined && row.tid === userTid
								? "table-info"
								: undefined
						}
					>
						<td>
							{row.tid !== undefined ? (
								<a href={helpers.leagueUrl(["roster", `${row.tid}`, season])}>
									{row.label}
								</a>
							) : (
								row.label
							)}
						</td>
						<td className="text-end">{row.n}</td>
						<td className="text-end fw-bold">{fmt(row.total)}</td>
						{PARTS.map(([key]) => (
							<td key={key} className="text-end">
								{fmt((row.parts as Record<string, number>)[key] ?? 0)}
							</td>
						))}
					</tr>
				))}
			</tbody>
		</table>
	</div>
);

const DevelopmentReport = ({
	ages,
	league,
	season,
	teams,
	userTid,
}: View<"developmentReport">) => {
	useTitleBar({
		title: "Development Report",
		dropdown: {
			fields: [{ key: "season", options: { type: "seasons" }, value: season }],
			view: "developmentReport",
		},
	});

	if (league.n === 0) {
		return (
			<p>
				No development breakdown for this season yet: it's recorded when players
				develop in the preseason (and for ratings lost to injuries during the
				season).
			</p>
		);
	}

	return (
		<>
			<p>
				How much players' ovr changed this season, and why: the mean per player
				of the development breakdown every player's ratings row stores (hover
				over his ovr in his ratings table to see his own). "Age & dev." is age
				and random development; coaching includes the coaching budget or staff
				and their plans; mentor, work ethic, minutes and career aging are only
				there with Player Traits and Career Aging on. Every part but age and
				injuries is balanced over the league, so they show who develops, not how
				much the league does.
			</p>
			<h2>By team</h2>
			<ReportTable
				rows={[league, ...teams]}
				first="Team"
				userTid={userTid}
				season={season}
			/>
			<h2>By age</h2>
			<ReportTable rows={ages} first="Age" season={season} />
		</>
	);
};

export default DevelopmentReport;
