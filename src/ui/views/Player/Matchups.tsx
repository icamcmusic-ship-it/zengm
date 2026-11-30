import HideableSection from "../../components/HideableSection.tsx";
import { helpers } from "../../util/helpers.ts";

// Defense audit: the players he guarded most in his latest season with Advanced Tracking Stats (the defensive matchup log)
export const Matchups = ({
	matchupLog,
}: {
	matchupLog:
		| {
				season: number;
				rows: {
					pid: number;
					name: string;
					plays: number;
					fga: number;
					fgm: number;
					pts: number;
				}[];
		  }
		| undefined;
}) => {
	if (!matchupLog || matchupLog.rows.length === 0) {
		return null;
	}
	return (
		<HideableSection
			title="Defensive matchups"
			description={`The players he guarded most in ${matchupLog.season} (regular season): plays guarded (shots, fouled shots and turnovers of his man), their field goals against him and points scored.`}
		>
			<div className="table-responsive" style={{ maxWidth: 560 }}>
				<table className="table table-sm table-striped mb-3">
					<thead>
						<tr>
							<th>Guarded</th>
							<th className="text-end">Plays</th>
							<th className="text-end">FG</th>
							<th className="text-end">FG%</th>
							<th className="text-end">Pts</th>
							<th className="text-end">Pts/play</th>
						</tr>
					</thead>
					<tbody>
						{matchupLog.rows.map((row) => (
							<tr key={row.pid}>
								<td>
									<a href={helpers.leagueUrl(["player", row.pid])}>
										{row.name}
									</a>
								</td>
								<td className="text-end">{row.plays}</td>
								<td className="text-end">
									{row.fgm}-{row.fga}
								</td>
								<td className="text-end">
									{row.fga > 0
										? `${helpers.roundStat((100 * row.fgm) / row.fga, "fgp")}%`
										: ""}
								</td>
								<td className="text-end">{row.pts}</td>
								<td className="text-end">
									{row.plays > 0 ? (row.pts / row.plays).toFixed(2) : ""}
								</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
		</HideableSection>
	);
};
