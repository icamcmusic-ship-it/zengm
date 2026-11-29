// Per-game download, CSV option: the box score, the play-by-play, the shot chart and the lineups as CSV files (zipped by the UI). Pure:
// reads the file the worker built (worker/util/gameExport) plus the play-by-play lines the UI adds.
import { toCSV } from "../playerExport.ts";

const BOX_KEYS = [
	"gs",
	"min",
	"pts",
	"fg",
	"fga",
	"tp",
	"tpa",
	"ft",
	"fta",
	"orb",
	"drb",
	"ast",
	"tov",
	"stl",
	"blk",
	"ba",
	"pf",
	"pm",
] as const;

type Team = { tid: number; abbrev: string };

const teamAbbrev = (teams: Team[], t: number | undefined) =>
	t === undefined ? "" : (teams[t]?.abbrev ?? "");

const minutes = (sec: number) => Math.round((sec / 60) * 10) / 10;

export const gameExportCsvFiles = (file: {
	teams: Team[];
	game: { teams: { tid: number; players: Record<string, any>[] }[] };
	playByPlay?: {
		lines?: {
			period: number;
			clock?: string;
			team?: string;
			text: string;
			score: Record<string, number>;
		}[];
	} | null;
	teamContext?: {
		lineups?: { groups?: any[] | null; onOff?: any[] | null } | null;
	}[];
	playerContext?: {
		pid: number;
		name: string;
		t: number;
		shotChart?: any[] | null;
	}[];
	starters?: {
		starters: { pid: number; name: string; pos: string | null }[];
	}[];
	streaks?: {
		teams: {
			t: number;
			result: string;
			before: string;
			after: string;
			venue: string | null;
			venueBefore: string | null;
			venueAfter: string | null;
		}[];
		players: {
			pid: number;
			name: string;
			t: number;
			streaks: {
				name: string;
				before: number;
				after: number;
				ended: boolean;
			}[];
			featLedgerRunning?: { name: string; n: number }[];
		}[];
	};
	awardRaces?: {
		races: {
			award: string;
			name: string;
			leaders: { rank: number; name: string; score: number | null }[];
		}[];
		players: {
			pid: number;
			races: {
				award: string;
				name: string;
				rank: number;
				score: number | null;
			}[];
		}[];
	} | null;
	shotZones?: {
		teams: {
			t: number;
			zones: Record<string, { fga: number; fgm: number; pts: number }>;
		}[];
		players: {
			pid: number;
			t: number;
			zones: Record<string, { fga: number; fgm: number; pts: number }>;
		}[];
	} | null;
}) => {
	const { teams } = file;
	const names = new Map<number, string>();
	for (const t of file.game.teams) {
		for (const p of t.players) {
			names.set(p.pid, p.name);
		}
	}
	const nameOf = (pid: number | null | undefined) =>
		pid === null || pid === undefined ? "" : (names.get(pid) ?? String(pid));

	const files: { name: string; text: string }[] = [];

	// Box score: one row per player
	const keys = BOX_KEYS.filter((k) =>
		file.game.teams.some((t) => t.players.some((p) => p[k] !== undefined)),
	);
	// (starter: added at the end so the earlier columns keep their places)
	const box: unknown[][] = [["team", "pid", "name", "pos", ...keys, "starter"]];
	for (const [i, t] of file.game.teams.entries()) {
		for (const p of t.players) {
			box.push([
				teamAbbrev(teams, i),
				p.pid,
				p.name,
				p.pos,
				...keys.map((k) =>
					k === "min" && typeof p.min === "number"
						? Math.round(p.min * 10) / 10
						: p[k],
				),
				(p.gs ?? 0) > 0 ? 1 : 0,
			]);
		}
	}
	files.push({ name: "box_score.csv", text: toCSV(box) });

	// Play-by-play
	const lines = file.playByPlay?.lines;
	if (lines && lines.length > 0) {
		const home = teams[0]?.abbrev ?? "";
		const away = teams[1]?.abbrev ?? "";
		const rows: unknown[][] = [
			["period", "clock", "team", `score_${home}`, `score_${away}`, "text"],
		];
		for (const l of lines) {
			rows.push([
				l.period,
				l.clock ?? "",
				l.team ?? "",
				l.score[home] ?? "",
				l.score[away] ?? "",
				l.text,
			]);
		}
		files.push({ name: "play_by_play.csv", text: toCSV(rows) });
	}

	// Shot chart
	const shots = (file.playerContext ?? []).flatMap((p) =>
		(p.shotChart ?? []).map((s) => ({ ...s, pid: p.pid, t: p.t })),
	);
	if (shots.length > 0) {
		shots.sort((a, b) => a.n - b.n);
		const rows: unknown[][] = [
			[
				"n",
				"period",
				"clock",
				"team",
				"pid",
				"name",
				"zone",
				"sub_zone",
				"play_type",
				"pts",
				"made",
				"blocked",
				"assisted",
				"assister",
				"transition",
				"putback",
				"poss_sec",
				"xfg",
				"contest",
				"defender",
				"score_home",
				"score_away",
			],
		];
		for (const s of shots) {
			rows.push([
				s.n,
				s.period,
				s.clock,
				teamAbbrev(teams, s.t),
				s.pid,
				nameOf(s.pid),
				s.zoneName,
				s.subZone ?? "",
				s.playType ?? "",
				s.pts,
				s.made ? 1 : 0,
				s.blocked ? 1 : 0,
				s.assisted ? 1 : 0,
				nameOf(s.pidAst),
				s.transition ? 1 : 0,
				s.putback ? 1 : 0,
				s.possSec ?? "",
				s.xfg ?? "",
				s.contest ?? "",
				nameOf(s.defender),
				s.score?.[0],
				s.score?.[1],
			]);
		}
		files.push({ name: "shot_chart.csv", text: toCSV(rows) });
	}

	// Lineups: five-man groups, and each player's on/off
	const groups: unknown[][] = [
		[
			"team",
			"players",
			"min",
			"pts_for",
			"pts_against",
			"plus_minus",
			"poss",
			"net_rtg",
		],
	];
	const onOff: unknown[][] = [
		[
			"team",
			"pid",
			"name",
			"on_min",
			"on_plus_minus",
			"on_net_rtg",
			"off_min",
			"off_plus_minus",
			"off_net_rtg",
			"net_diff",
		],
	];
	for (const [i, tc] of (file.teamContext ?? []).entries()) {
		for (const l of tc.lineups?.groups ?? []) {
			groups.push([
				teamAbbrev(teams, i),
				(l.pids as number[]).map(nameOf).join(" / "),
				l.min,
				l.ptsFor,
				l.ptsAgainst,
				l.pm,
				l.poss,
				l.netRtg ?? "",
			]);
		}
		for (const o of tc.lineups?.onOff ?? []) {
			onOff.push([
				teamAbbrev(teams, i),
				o.pid,
				nameOf(o.pid),
				minutes(o.on.sec),
				o.on.pm,
				o.on.netRtg ?? "",
				minutes(o.off.sec),
				o.off.pm,
				o.off.netRtg ?? "",
				o.netDiff ?? "",
			]);
		}
	}
	if (groups.length > 1) {
		files.push(
			{ name: "lineups.csv", text: toCSV(groups) },
			{ name: "on_off.csv", text: toCSV(onOff) },
		);
	}

	// Starters
	if (file.starters) {
		const rows: unknown[][] = [["team", "slot", "pid", "name", "pos"]];
		for (const [i, t] of file.starters.entries()) {
			for (const [k, p] of t.starters.entries()) {
				rows.push([teamAbbrev(teams, i), k + 1, p.pid, p.name, p.pos ?? ""]);
			}
		}
		files.push({ name: "starters.csv", text: toCSV(rows) });
	}

	// Streaks: teams, then players
	if (file.streaks) {
		const rows: unknown[][] = [
			[
				"team",
				"result",
				"streak_before",
				"streak_after",
				"venue",
				"venue_streak_before",
				"venue_streak_after",
			],
		];
		for (const t of file.streaks.teams) {
			rows.push([
				teamAbbrev(teams, t.t),
				t.result,
				t.before,
				t.after,
				t.venue ?? "",
				t.venueBefore ?? "",
				t.venueAfter ?? "",
			]);
		}
		files.push({ name: "team_streaks.csv", text: toCSV(rows) });
		const prow: unknown[][] = [
			["team", "pid", "name", "streak", "before", "after", "ended", "source"],
		];
		for (const p of file.streaks.players) {
			for (const s of p.streaks) {
				prow.push([
					teamAbbrev(teams, p.t),
					p.pid,
					p.name,
					s.name,
					s.before,
					s.after,
					s.ended ? 1 : 0,
					"season",
				]);
			}
			for (const s of p.featLedgerRunning ?? []) {
				prow.push([
					teamAbbrev(teams, p.t),
					p.pid,
					p.name,
					s.name,
					"",
					s.n,
					0,
					"career (as of export)",
				]);
			}
		}
		files.push({ name: "player_streaks.csv", text: toCSV(prow) });
	}

	// Award races: this game's players in a top 10, then each race's leaders
	if (file.awardRaces) {
		const rows: unknown[][] = [
			["pid", "name", "award", "award_name", "rank", "score"],
		];
		for (const p of file.awardRaces.players) {
			for (const r of p.races) {
				rows.push([
					p.pid,
					nameOf(p.pid),
					r.award,
					r.name,
					r.rank,
					r.score ?? "",
				]);
			}
		}
		files.push({ name: "award_races.csv", text: toCSV(rows) });
		const lrows: unknown[][] = [
			["award", "award_name", "rank", "name", "score"],
		];
		for (const r of file.awardRaces.races) {
			for (const l of r.leaders) {
				lrows.push([r.award, r.name, l.rank, l.name, l.score ?? ""]);
			}
		}
		files.push({ name: "award_race_leaders.csv", text: toCSV(lrows) });
	}

	// Shot zones
	if (file.shotZones) {
		const rows: unknown[][] = [
			["team", "pid", "name", "zone", "fga", "fgm", "pts"],
		];
		const add = (
			t: number,
			pid: number | null,
			zones: Record<string, { fga: number; fgm: number; pts: number }>,
		) => {
			for (const [z, v] of Object.entries(zones)) {
				rows.push([
					teamAbbrev(teams, t),
					pid ?? "",
					pid === null ? "TEAM" : nameOf(pid),
					z,
					v.fga,
					v.fgm,
					v.pts,
				]);
			}
		};
		for (const t of file.shotZones.teams) {
			add(t.t, null, t.zones);
		}
		for (const p of file.shotZones.players) {
			add(p.t, p.pid, p.zones);
		}
		files.push({ name: "shot_zones.csv", text: toCSV(rows) });
	}

	return files;
};
