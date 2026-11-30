import { Fragment } from "react";
import { isTabOfSamePage } from "../util/pageTabs.ts";
import { isUrlFeatureOn, useFeatureSwitches } from "../util/nativeFeatures.ts";
import {
	NO_LOTTERY_DRAFT_TYPES,
	REAL_PLAYERS_INFO,
} from "../../common/constants.ts";
import type { DraftType, PlayerStatType } from "../../common/types.ts";
import { helpers } from "../util/helpers.ts";
import { useLocal } from "../util/local.ts";
import { bySport } from "../../common/sportFunctions.ts";
import type { LeagueUrlParts } from "../router/types.ts";
import { urlHiddenInCollege } from "../util/collegeMode.ts";

export const MoreLinks = (
	props: (
		| {
				type: "team";
				tid: number;
				season?: number;
		  }
		| {
				type: "draft";
				draftType: DraftType | "dummy" | undefined;
				tid?: number;
				season?: number;
		  }
		| {
				type: "playerRatings";
				season?: number;
		  }
		| {
				type: "playerStats";
				season?: number;
				statType?: string;
		  }
		| {
				type: "teamStats";
				season: number;
		  }
		| {
				type: "freeAgents";
		  }
		| {
				type: "league";
		  }
		| {
				type: "importExport";
		  }
		| {
				type: "awards";
				season?: number;
		  }
		| {
				type: "schedule";
		  }
		| {
				type: "globalSettings";
		  }
		| {
				type: "leaders";
				playoffs: "playoffs" | "regularSeason" | "combined";
				season: number | "career" | "all";
				statType: PlayerStatType;
		  }
		| {
				type: "playerNotes";
		  }
		| {
				type: "trade";
		  }
		| {
				type: "finances";
		  }
	) & {
		page: string;
		keepSelfLink?: boolean;
	},
) => {
	const { keepSelfLink, page } = props;

	const { godMode, season: currentSeason } = useLocal(["godMode", "season"]);

	// Re-render when a League extras switch changes, so links to disabled features drop out
	useFeatureSwitches();

	let links: {
		url: string | Readonly<LeagueUrlParts>;
		name: string;
		className?: string;
	}[];
	if (props.type === "team") {
		const { season, tid } = props;
		const team = helpers.getTeamUrlPart(tid);

		links = [
			{
				url: ["roster", team, season],
				name: "Roster",
			},
			{
				url: ["team_finances", team],
				name: "Finances",
			},
			...(__SPORT === "basketball"
				? [{ url: ["staff", team] as const, name: "Coaching Staff" }]
				: []),
			{
				url: ["game_log", team, season],
				name: "Game Log",
			},
			{ url: ["draft_picks", team], name: "Draft Picks" },
			{
				url: ["team_history", team],
				name: "History",
			},
			{
				url:
					season !== undefined && season !== currentSeason
						? ["head2head", team, season]
						: ["head2head", team],
				name: "Head-to-Head",
			},
			{
				url: ["schedule", team],
				name: "Schedule",
			},
			{
				url: ["transactions", team, season],
				name: "Transactions",
			},
			{
				url: ["news", team, season],
				name: "News Feed",
			},
		];

		if (
			bySport({
				baseball: true,
				basketball: false,
				football: true,
				hockey: true,
			})
		) {
			if (__SPORT === "baseball") {
				links.unshift(
					{
						url: ["depth", "L", team],
						name: "Batting Order",
					},
					{
						url: ["depth", "D", team],
						name: "Defense",
					},
					{
						url: ["depth", "P", team],
						name: "Pitching",
					},
				);
			} else {
				links.unshift({
					url: [
						"depth",
						bySport({
							baseball: "",
							basketball: "",
							football: "QB",
							hockey: "F",
						}),
						team,
					],
					name: bySport({
						baseball: "",
						basketball: "",
						football: "Depth Chart",
						hockey: "Lines",
					}),
				});
			}
		}

		// Native pages built from this league's own records (basketball only)
		if (__SPORT === "basketball") {
			const y = season ?? currentSeason;
			links.push(
				{ url: ["newspaper", team, y], name: "Newspaper (team edition)" },
				{ url: ["wrapped", "team", y, team], name: "Wrapped" },
				{
					url:
						season === undefined
							? ["storylines", "team", team]
							: ["storylines", "team", team, season],
					name: "Storylines",
				},
				{ url: ["trade_grader", "team", team], name: "Trade Report Card" },
			);
		}

		if (page === "team_history") {
			links.push({
				url: [
					"player_stats",
					team,
					"career",
					bySport({
						baseball: "batting",
						football: "passing",
						basketball: "totals",
						hockey: "skater",
					}),
				],
				name: "Franchise Leaders",
			});
		}
	} else if (props.type === "draft") {
		const { draftType, season, tid } = props;
		const team = tid === undefined ? undefined : helpers.getTeamUrlPart(tid);

		links = [
			// { url: ["draft"], name: "Draft", },
			{
				url: ["draft_scouting"],
				name:
					draftType === "freeAgents" ? "Upcoming Prospects" : "Draft Scouting",
			},
			{
				url: ["draft_board"],
				name: "Draft Board",
			},
			{
				url: team === undefined ? ["draft_picks"] : ["draft_picks", team],
				name: "Draft Picks",
			},
			{
				url: ["draft_lottery", season],
				name: NO_LOTTERY_DRAFT_TYPES.has(draftType as any)
					? "Draft Order"
					: "Draft Lottery",
			},
			{
				url: ["draft_history", season],
				name:
					draftType === "freeAgents" ? "Prospects History" : "Draft History",
			},
			{
				url:
					team === undefined
						? ["draft_team_history"]
						: ["draft_team_history", team],
				name: "Team History",
			},
			{
				url: ["notes", "draftPick"],
				name: "Draft Pick Notes",
			},
		];
		if (__SPORT === "basketball") {
			links.push(
				{ url: ["frivolities", "redraft"], name: "Redraft" },
				{ url: ["frivolities", "pick_value"], name: "Pick Value" },
			);
		}
	} else if (props.type === "awards") {
		const { season } = props;

		links = [
			{
				url: ["award_races", season],
				name: "Award Races",
			},
			{
				url: ["award_history"],
				name: "Award History",
			},
			{
				url: ["award_settings"],
				name: "Award Settings",
			},
		];

		if (__SPORT === "basketball") {
			const y = season ?? currentSeason;
			links.push(
				{ url: ["award_vote", season], name: "Award Vote" },
				{ url: ["newspaper", "all", y], name: "Newspaper" },
				{ url: ["wrapped", "season", y], name: "Wrapped" },
				{ url: ["storylines", "all", "all", y], name: "Storylines" },
			);
		}

		if (godMode) {
			links.push({
				url: ["edit_award_winners", season],
				name: "Edit Award Winners",
				className: "god-mode",
			});
		}
	} else if (props.type === "playerRatings") {
		const { season } = props;

		links = [
			{
				url:
					season === undefined
						? ["player_ratings"]
						: ["player_ratings", season],
				name: "Main Ratings",
			},
			{
				url:
					season === undefined
						? ["player_rating_dists"]
						: ["player_rating_dists", season],
				name: "Rating Distributions",
			},
		];
		if (__SPORT === "basketball") {
			links.push(
				{ url: ["archetypes"], name: "Archetypes" },
				{ url: ["frivolities", "skill_badges"], name: "Skill Badges" },
				{
					url:
						season === undefined
							? ["development_report"]
							: ["development_report", season],
					name: "Development Report",
				},
			);
		}
	} else if (props.type === "playerStats") {
		const { season, statType } = props;
		links = [
			{
				url: ["player_stat_dists", season],
				name: "Stat Distributions",
			},
		];
		if (__SPORT === "basketball") {
			links.push({ url: ["milestones"], name: "Milestones" });
		}

		if (season === undefined || page !== "player_stats") {
			links.unshift({
				url: ["player_stats", season],
				name: page === "player_stats" ? "Per Game" : "Main Stats",
			});
		} else {
			links.unshift({
				url: [
					"player_stats",
					"all",
					"career",
					__SPORT === "basketball" || statType === undefined
						? "totals"
						: statType,
				],
				name: "Career Totals",
			});
		}
	} else if (props.type === "teamStats") {
		const { season } = props;

		links = [
			{
				url: ["team_stats", season],
				name: "Main Stats",
			},
			{
				url: ["team_stat_dists", season],
				name: "Stat Distributions",
			},
			{ url: ["league_stats"], name: "League Stats" },
		];
	} else if (props.type === "freeAgents") {
		links = [
			{
				url: ["free_agents"],
				name: "Current Free Agents",
			},
			{
				url: ["upcoming_free_agents"],
				name: "Upcoming Free Agents",
			},
		];
	} else if (props.type === "league") {
		links = [
			{ url: ["league_stats"], name: "League Stats" },
			{ url: ["head2head_all"], name: "Head-to-Head" },
			{ url: ["history_all"], name: "League History" },
			{ url: ["team_records"], name: "Team Records" },
			{ url: ["awards_records"], name: "Awards Records" },
			{
				url: ["all_star", "history"],
				name: "All-Star History",
			},
			{ url: ["season_preview"], name: "Season Previews" },
			{ url: ["notes", "teamSeason"], name: "Team Notes" },
			{ url: ["league_finances"], name: "League Finances" },
		];

		if (__SPORT === "basketball") {
			links.push(
				{ url: ["timeline"], name: "Timeline" },
				{ url: ["records_book"], name: "Records Book" },
				{ url: ["rivalries"], name: "Rivalries" },
				{ url: ["league_achievements"], name: "League Achievements" },
				{ url: ["coaches"], name: "Coaches" },
				{ url: ["front_offices"], name: "Front Offices" },
				{ url: ["frivolities", "economics"], name: "Economics" },
				{ url: ["frivolities", "home_court"], name: "Home Court" },
				{ url: ["newspaper"], name: "Newspaper" },
				{ url: ["wrapped"], name: "Wrapped" },
				{ url: ["storylines"], name: "Storylines" },
			);
		}
	} else if (props.type === "importExport") {
		links = [
			{ url: ["import_players"], name: "Import Players" },
			...(REAL_PLAYERS_INFO
				? [
						{
							url: ["import_players_real"] as const,
							name: "Import Real Players",
						},
					]
				: []),
			{ url: ["export_players"], name: "Export Players" },
			{ url: ["export_league"], name: "Export League" },
		];
	} else if (props.type === "schedule") {
		links = [{ url: ["schedule"], name: "Team Schedule" }];
		if (__SPORT === "basketball") {
			links.push(
				{ url: ["hype"], name: "Games to Watch" },
				{ url: ["best_games"], name: "Best Games" },
			);
		}
	} else if (props.type === "globalSettings") {
		links = [
			{ url: "/settings", name: "Global Settings" },
			{ url: "/settings/default", name: "Default New League Settings" },
			...(window.mobile
				? []
				: [{ url: "/settings/keyboard", name: "Keyboard Shortcuts" }]),
		];
	} else if (props.type === "leaders") {
		const { playoffs, season, statType } = props;

		const defaultStat = bySport({
			baseball: "ba",
			basketball: "pts",
			football: "pssYds",
			hockey: "g",
		});

		links = [
			{
				url: ["leaders", season, statType, playoffs],
				name: "League Leaders",
			},
			{
				url: ["leaders_years", defaultStat, statType, playoffs],
				name: "Yearly Leaders",
			},
			{
				url: ["leaders_progressive", defaultStat, statType, playoffs],
				name: "Progressive Leaders",
			},
			{
				url: [
					"player_stats",
					"all",
					season,
					bySport({
						baseball: "batting",
						football: "passing",
						basketball: statType,
						hockey: "skater",
					}),
					playoffs,
				],
				name: "Player Stats",
			},
		];
	} else if (props.type === "playerNotes") {
		links = [
			{ url: ["notes", "player"], name: "Player Notes" },
			{ url: ["watch_list"], name: "Watch List" },
		];
	} else if (props.type === "trade") {
		links = [
			{ url: ["trade"], name: "Trade" },
			{ url: ["trading_block"], name: "Trading Block" },
			{ url: ["trade_offers"], name: "Trade Offers" },
			{ url: ["trade_proposals"], name: "Trade Proposals" },
			{ url: ["trade_market"], name: "Trade Market" },
			{ url: ["trade_value_chart"], name: "Trade Value Chart" },
			{ url: ["saved_trades"], name: "Saved Trades" },
			{ url: ["transactions", "all"], name: "Transactions" },
			{ url: ["rumors"], name: "Rumors" },
		];
		if (__SPORT === "basketball") {
			links.push({ url: ["trade_grader"], name: "Trade Grader" });
		}
	} else if (props.type === "finances") {
		links = [{ url: ["league_finances"], name: "League Finances" }];
		if (__SPORT === "basketball") {
			links.push(
				{ url: ["contract_value"], name: "Contract Value" },
				{ url: ["frivolities", "economics"], name: "Economics" },
				{ url: ["frivolities", "home_court"], name: "Home Court" },
			);
		}
	} else {
		throw new Error("Invalid MoreLinks type");
	}

	const shownLinks = links
		.filter(({ url }) => isUrlFeatureOn(url))
		// College mode: no finances, draft picks, trades, ...
		.filter(({ url }) => !urlHiddenInCollege(url))
		// Other tabs of this page are in its tab bar
		.filter(({ url }) => !isTabOfSamePage(url, page))
		.filter(({ url }) => {
			if (keepSelfLink) {
				return true;
			}
			const key = typeof url === "string" ? url : url[0];
			const fullKey = typeof url === "string" ? url : url.join("/");
			return key !== page && fullKey !== page;
		});

	if (shownLinks.length === 0) {
		return null;
	}

	return (
		<p>
			More:{" "}
			{shownLinks.map(({ className, url, name }, i) => {
				return (
					<Fragment key={url[0] + String(i)}>
						{i > 0 ? " | " : null}
						<a
							className={className}
							href={typeof url === "string" ? url : helpers.leagueUrl(url)}
						>
							{name}
						</a>
					</Fragment>
				);
			})}
		</p>
	);
};
