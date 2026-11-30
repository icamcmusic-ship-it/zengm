import { MoreLinks } from "../components/MoreLinks.tsx";
import { DataTable } from "../components/DataTable/index.tsx";
import type { DataTableRow } from "../components/DataTable/index.tsx";
import useTitleBar from "../hooks/useTitleBar.tsx";
import { helpers } from "../util/helpers.ts";
import { getCols } from "../../common/getCols.ts";
import type { View } from "../../common/types.ts";
import { wrappedPlayerNameLabels } from "../components/PlayerNameLabels.tsx";
import { wrappedContract } from "../components/contract.tsx";
import { SafeHtml } from "../components/SafeHtml.tsx";

const TradeValueChart = ({
	abbrev,
	challengeNoRatings,
	rows,
	strategy,
	tid,
	userTid,
}: View<"tradeValueChart">) => {
	useTitleBar({
		title: "Trade Value Chart",
		dropdown: {
			fields: [{ key: "team", options: { type: "teams" }, value: tid }],
			view: "tradeValueChart",
		},
	});

	const cols = getCols([
		"#",
		{
			title: "Asset",
			sortSequence: ["asc", "desc"],
			sortType: "string",
		},
		"Pos",
		{
			title: "Team",
			sortSequence: ["asc", "desc"],
			sortType: "string",
		},
		"Age",
		"Ovr",
		"Pot",
		"Contract",
		{
			title: "Value",
			desc: "Trade value to this team, relative to the most valuable asset (100). Trade value grows much faster than player value, so a star is worth several good players",
			sortSequence: ["desc", "asc"],
			sortType: "number",
		},
		{
			title: "Why",
			desc: "The terms behind the number, the same as the Why? explanation on the Trade page",
			sortSequence: [],
		},
	]);

	const tableRows: DataTableRow[] = rows.map((row) => {
		const teamCell = {
			value: (
				<a href={helpers.leagueUrl(["roster", `${row.abbrev}_${row.tid}`])}>
					{row.abbrev}
				</a>
			),
			sortValue: row.abbrev,
			searchValue: row.abbrev,
		};
		const why = {
			value: (
				<>
					{row.type === "player" && row.untouchable ? (
						<span className="badge bg-danger me-1">Untouchable</span>
					) : null}
					{row.own ? (
						<span className="badge bg-secondary me-1">Own</span>
					) : null}
					{row.terms.join(" ")}
				</>
			),
			searchValue: row.terms.join(" "),
		};
		const value = {
			value: row.index.toFixed(1),
			sortValue: row.tradeValue,
		};
		if (row.type === "player") {
			return {
				key: row.key,
				data: [
					row.rank,
					wrappedPlayerNameLabels({
						pid: row.pid,
						injury: row.injury,
						jerseyNumber: row.jerseyNumber,
						skills: row.ratings.skills,
						badges: row.ratings.badges,
						firstName: row.firstName,
						firstNameShort: row.firstNameShort,
						lastName: row.lastName,
					}),
					row.ratings.pos,
					teamCell,
					row.age,
					!challengeNoRatings ? row.ratings.ovr : null,
					!challengeNoRatings ? row.ratings.pot : null,
					wrappedContract(row),
					value,
					why,
				],
			};
		}
		return {
			key: row.key,
			data: [
				row.rank,
				{
					value: <SafeHtml dirty={row.desc} />,
					searchValue: row.desc,
					sortValue: row.desc,
				},
				null,
				teamCell,
				null,
				null,
				null,
				null,
				value,
				why,
			],
		};
	});

	return (
		<>
			<MoreLinks type="trade" page="trade_value_chart" />
			<p>
				Every player and first round pick, ranked by the trade value the{" "}
				<b>
					{abbrev}
					{strategy ? ` (${strategy})` : ""}
				</b>{" "}
				put on it: for another team's asset, what getting it is worth to them;
				for their own, what losing it costs them. It's the same math the AI uses
				to answer your trades
				{tid === userTid
					? ", here from your own team's point of view, without the extra margin AI teams ask of you"
					: ", including the margin AI teams ask of you"}
				. Pick another team in the menu above. See also the{" "}
				<a href={helpers.leagueUrl(["trade_market"])}>Trade Market</a>.
			</p>
			<DataTable
				cols={cols}
				defaultSort={[8, "desc"]}
				defaultStickyCols={window.mobile ? 0 : 2}
				name="TradeValueChart"
				pagination
				rows={tableRows}
			/>
		</>
	);
};

export default TradeValueChart;
