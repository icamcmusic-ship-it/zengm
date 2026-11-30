import { useState, type ReactNode } from "react";
import clsx from "clsx";
import useTitleBar from "../hooks/useTitleBar.tsx";
import { PlayerPicture } from "../components/PlayerPicture.tsx";
import { DataTable } from "../components/DataTable/index.tsx";
import type { Col, DataTableRow } from "../components/DataTable/index.tsx";
import { helpers } from "../util/helpers.ts";
import type { CoachRatings, View } from "../../common/types.ts";
import { COACH_RATING_NAMES } from "../../common/staff.ts";
import {
	COACH_ROLE_INFO,
	ratingColor,
	roleNoun,
} from "../../common/staffText.ts";
import {
	CoachPortrait,
	GradeBadge,
	HotSeatBadge,
	RatingBars,
	Term,
	formatSalary,
} from "../components/CoachUi.tsx";

const TX_TEXT = {
	hired: "Hired by",
	fired: "Fired by",
	reSigned: "Re-signed with",
	left: "Contract expired, left",
	retired: "Retired from",
};

const playoffText = (roundsWon: number, numRounds: number) => {
	if (roundsWon < 0) {
		return "Missed playoffs";
	}
	if (numRounds > 0 && roundsWon >= numRounds) {
		return "League champion";
	}
	return roundsWon === 0
		? "Made playoffs"
		: `Won ${roundsWon} playoff round${roundsWon > 1 ? "s" : ""}`;
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

const winPct = (won: number, lost: number) =>
	won + lost > 0 ? helpers.roundWinp(won / (won + lost)) : "";

const numCol = (title: string, desc?: string): Col => ({
	title,
	desc,
	sortSequence: ["desc", "asc"],
	sortType: "number",
});

// A titled block inside a tab
const Section = ({
	children,
	testId,
	title,
}: {
	children: ReactNode;
	testId?: string;
	title: ReactNode;
}) => (
	<section className="mb-4" data-testid={testId}>
		<h2 className="fs-5 border-bottom pb-1 mb-2">{title}</h2>
		{children}
	</section>
);

// One label/value line of a definition list that wraps on phones
const Fact = ({
	label,
	children,
}: {
	label: ReactNode;
	children: ReactNode;
}) => (
	<div className="d-flex gap-2 py-1 border-bottom">
		<div className="text-body-secondary flex-shrink-0" style={{ width: 150 }}>
			{label}
		</div>
		<div style={{ minWidth: 0 }}>{children}</div>
	</div>
);

const Empty = ({ children }: { children: ReactNode }) => (
	<p className="text-body-secondary fst-italic">{children}</p>
);

type TabKey = "overview" | "record" | "players" | "tree";

const Coach = ({
	awards,
	coach: c,
	colors,
	playerPid,
	playerThen,
	relationships,
	stats,
	transactions,
	tree,
}: View<"coach">) => {
	useTitleBar({ title: c.name });
	const [tab, setTab] = useState<TabKey>("overview");

	const sys = c.systems;
	const isHead = c.tid >= 0 && c.role === "head";
	const statusText =
		c.tid >= 0
			? c.roleName
			: c.retiredYear !== undefined
				? `Retired (${c.retiredYear})`
				: "Free agent";

	// His three best ratings, as compact badges in the header
	const topRatings = (Object.keys(c.ratings) as (keyof CoachRatings)[])
		.filter((key) => c.ratings[key] !== undefined)
		.sort((a, b) => c.ratings[b]! - c.ratings[a]!)
		.slice(0, 3);

	// What he does for his team (his job), or the job he suits best if he has none
	const impact =
		c.tid >= 0
			? sys
				? COACH_ROLE_INFO[c.role].doesSystems
				: COACH_ROLE_INFO[c.role].does
			: `Best suited to be a ${roleNoun(c.bestRole)}.`;

	const tabs: { key: TabKey; title: string; count?: number }[] = [
		{ key: "overview", title: "Ratings & style" },
		{ key: "record", title: "Record & history", count: stats.length },
		{
			key: "players",
			title: "Players",
			count: relationships?.length,
		},
		{ key: "tree", title: "Coaching tree" },
	];

	const seasonCols: Col[] = [
		numCol("Season"),
		{ title: "Team" },
		{ title: "Job" },
		numCol("W", "Wins"),
		numCol("L", "Losses"),
		numCol("%", "Winning percentage"),
		{ title: "Playoffs" },
	];
	const seasonRows: DataTableRow[] = stats.map((row) => ({
		key: row.season,
		data: [
			row.season,
			{
				value: (
					<a
						href={helpers.leagueUrl([
							"roster",
							`${row.abbrev}_${row.tid}`,
							row.season,
						])}
					>
						{row.abbrev}
					</a>
				),
				sortValue: row.abbrev,
				searchValue: row.abbrev,
			},
			row.roleName,
			row.won,
			row.lost,
			winPct(row.won, row.lost),
			{
				value: playoffText(row.playoffRoundsWon, row.numPlayoffRounds),
				sortValue: row.playoffRoundsWon,
			},
		],
	}));

	const relCols: Col[] = [
		{ title: "Player" },
		{ title: "Team" },
		numCol("Bond", "How close he and the player are"),
		numCol("Yrs", "Seasons together"),
		numCol("Last", "Last season together (blank: still together)"),
	];
	const relRows: DataTableRow[] = (relationships ?? []).map((r) => ({
		key: r.pid,
		data: [
			{
				value: <a href={helpers.leagueUrl(["player", r.pid])}>{r.name}</a>,
				sortValue: r.name,
				searchValue: r.name,
			},
			r.abbrev ?? "",
			{
				value: (
					<span
						className={
							r.v >= 0.3
								? "text-success"
								: r.v <= -0.15
									? "text-danger"
									: undefined
						}
					>
						{r.label}
					</span>
				),
				sortValue: r.v,
				searchValue: r.label,
			},
			r.seasons,
			r.current ? "" : r.last,
		],
	}));

	const assistantCols: Col[] = [
		{ title: "Coach" },
		{ title: "Job" },
		numCol("Yrs", "Seasons under him"),
		{ title: "Became HC", desc: "Later became a head coach" },
	];
	const assistantRows: DataTableRow[] = (tree?.assistants ?? []).map((a) => ({
		key: a.cid,
		data: [
			{
				value: <a href={helpers.leagueUrl(["coach", a.cid])}>{a.name}</a>,
				sortValue: a.name,
				searchValue: a.name,
			},
			a.job,
			a.seasons,
			a.becameHead ? "Yes" : "",
		],
	}));

	return (
		<>
			{/* Header: who he is, his job and the numbers that matter most */}
			<div
				className="card mb-3"
				// Below the Download CSV menu on phones, where beside it is too narrow
				style={window.mobile ? { clear: "both" } : undefined}
			>
				<div className="card-body d-flex gap-3">
					<CoachPortrait
						face={c.face}
						colors={colors}
						age={c.age}
						player={c.faceAsPlayer}
						seed={c.cid}
						width={window.mobile ? 64 : 100}
					/>
					<div style={{ flex: "1 1 0", minWidth: 0 }}>
						<div className="fs-5">
							<b>{statusText}</b>
							{c.tid >= 0 && c.abbrev ? (
								<>
									{" "}
									·{" "}
									<a
										href={helpers.leagueUrl(["staff", `${c.abbrev}_${c.tid}`])}
									>
										{c.abbrev}
									</a>
								</>
							) : null}
						</div>
						<div className="text-body-secondary">
							Age {c.age} · born in {c.born.loc}
							{c.tid >= 0 ? (
								<>
									{" "}
									· {formatSalary(c.contract.amount)}/yr thru {c.contract.exp}
								</>
							) : null}
						</div>
						{playerPid !== undefined ? (
							<a
								className="btn btn-sm btn-light-bordered my-1"
								href={helpers.leagueUrl(["player", playerPid])}
							>
								Player profile
							</a>
						) : null}
						<div className="d-flex flex-wrap align-items-center gap-1 mt-2">
							<span className="me-1">
								<Term term="ovr">Overall at his job</Term>{" "}
								<b className="fs-5">{c.ovr}</b>
							</span>
							<GradeBadge value={c.ovr} />
							{topRatings.map((key) => (
								<span
									key={key}
									className={`badge rounded-pill text-bg-${ratingColor(c.ratings[key]!)}`}
									title={`One of his best ratings: ${COACH_RATING_NAMES[key]}`}
								>
									{COACH_RATING_NAMES[key]} {c.ratings[key]}
								</span>
							))}
						</div>
						{sys ? (
							<div className="d-flex flex-wrap align-items-center gap-1 mt-1">
								<span className="badge text-bg-secondary">
									Rep {sys.reputation} · {sys.reputationText}
								</span>
								{sys.hotSeatText ? (
									<HotSeatBadge text={sys.hotSeatText} />
								) : null}
								<span>
									{sys.offense} / {sys.defense}
								</span>
							</div>
						) : null}
						<div className="mt-2">
							{c.headSeasons > 0 ? (
								<b>
									Head coach: {c.headWon}-{c.headLost} (
									{winPct(c.headWon, c.headLost)}) in{" "}
									{plural(c.headSeasons, "season")}
									{c.titles > 0 ? `, ${plural(c.titles, "title")}` : ""}
									{awards.length > 0
										? `, ${plural(awards.length, "award")}`
										: ""}
									.{" "}
								</b>
							) : null}
							<span className="text-body-secondary small">{impact}</span>
						</div>
						{isHead && c.abbrev ? (
							<a
								className="d-inline-block mt-1"
								href={helpers.leagueUrl([
									"coach_notes",
									`${c.abbrev}_${c.tid}`,
								])}
							>
								Coach's notes »
							</a>
						) : null}
					</div>
				</div>
			</div>

			<ul
				className="nav nav-tabs mb-3 flex-nowrap overflow-auto"
				role="tablist"
			>
				{tabs.map((t) => (
					<li className="nav-item" key={t.key} role="presentation">
						<button
							type="button"
							role="tab"
							aria-selected={tab === t.key}
							className={clsx("nav-link text-nowrap", {
								active: tab === t.key,
							})}
							onClick={() => {
								setTab(t.key);
							}}
						>
							{t.title}
							{t.count ? (
								<span className="badge text-bg-secondary ms-1">{t.count}</span>
							) : null}
						</button>
					</li>
				))}
			</ul>

			{/* Every tab is rendered (hidden when not active), so the CSV menu and links into a section still find it */}
			<div className={clsx({ "d-none": tab !== "overview" })}>
				<div className="row">
					<div className="col-lg-6">
						<Section title={<Term term="ratings">Ratings</Term>}>
							<p className="small text-body-secondary mb-1">
								Hover or tap a rating's name to see what it does.
							</p>
							<div style={{ maxWidth: 480 }}>
								<RatingBars ratings={c.ratings} help />
							</div>
						</Section>
					</div>
					<div className="col-lg-6">
						<Section title="Style & systems" testId="coach-systems">
							<Fact label="Style">{c.styleText}</Fact>
							{sys ? (
								<>
									<Fact label={<Term term="systems">Offense</Term>}>
										<b>{sys.offense}</b>
									</Fact>
									<Fact label="Defense">
										<b>{sys.defense}</b>
									</Fact>
									<Fact label={<Term term="philosophy" />}>
										{sys.philosophy}
									</Fact>
									<Fact label={<Term term="personality" />}>
										{sys.personality}
									</Fact>
									<Fact label="Background">{sys.background}</Fact>
									<Fact label="Game management">{sys.mgmt}</Fact>
									<Fact label={<Term term="adaptability" />}>{sys.adapt}</Fact>
									<Fact label={<Term term="reputation" />}>
										{sys.reputation} ({sys.reputationText})
									</Fact>
									{sys.hotSeatText ? (
										<Fact label={<Term term="hotSeat" />}>
											<HotSeatBadge text={sys.hotSeatText} />
										</Fact>
									) : null}
									{sys.familiarity !== undefined && isHead ? (
										<Fact label="System familiarity">
											<span title="How familiar his systems were to the team when he took over (the previous coach ran them, the two share a coaching tree, assistants who worked under him or his mentor). Familiar systems start further along and install faster.">
												{sys.familiarity}% with his team
											</span>
										</Fact>
									) : null}
									{sys.mentor ? (
										<Fact label={<Term term="tree">Mentor</Term>}>
											<a href={helpers.leagueUrl(["coach", sys.mentor.cid])}>
												{sys.mentor.name}
											</a>
											{sys.inherited.length > 0 ? (
												<div className="small" data-testid="coach-inherited">
													Carried from {sys.mentor.name}:{" "}
													{sys.inherited.join(", ")}
												</div>
											) : null}
										</Fact>
									) : null}
								</>
							) : null}
						</Section>
						{sys?.decisions ? (
							<details className="mb-4" data-testid="coach-decisions">
								<summary className="fw-bold">Game-day decisions</summary>
								<ul className="mb-0 mt-1">
									<li>{sys.decisions.starters}</li>
									<li>{sys.decisions.loyalty}</li>
									<li>{sys.decisions.foulTrouble}</li>
									<li>{sys.decisions.injuries}</li>
									<li>{sys.decisions.rest}</li>
								</ul>
							</details>
						) : null}
					</div>
				</div>
			</div>

			<div className={clsx({ "d-none": tab !== "record" })}>
				<Section title="Seasons">
					{stats.length === 0 ? (
						<Empty>
							No completed seasons yet. A row is added for each season he
							finishes on a staff.
						</Empty>
					) : (
						<DataTable
							cols={seasonCols}
							defaultSort={[0, "desc"]}
							hideAllControls
							nonfluid
							name="Coach:Seasons"
							rows={seasonRows}
							small
							striped
						/>
					)}
				</Section>
				<div className="row">
					<div className="col-md-6">
						<Section title="Awards">
							{awards.length === 0 ? (
								<Empty>
									No awards yet (Coach of the Year goes to head coaches).
								</Empty>
							) : (
								<ul className="list-unstyled mb-0">
									{awards.map((a) => (
										<li key={`${a.season}-${a.type}`}>
											<span className="text-body-secondary me-2">
												{a.season}
											</span>
											{a.type}
										</li>
									))}
								</ul>
							)}
						</Section>
					</div>
					<div className="col-md-6">
						<Section title="Transactions">
							{transactions.length === 0 ? (
								<Empty>No hirings, firings or contract moves recorded.</Empty>
							) : (
								<ul className="list-unstyled mb-0">
									{transactions.map((tx, i) => (
										<li key={i}>
											<span className="text-body-secondary me-2">
												{tx.season}
											</span>
											{TX_TEXT[tx.type]} {tx.abbrev} ({tx.roleName})
										</li>
									))}
								</ul>
							)}
						</Section>
					</div>
				</div>
			</div>

			<div className={clsx({ "d-none": tab !== "players" })}>
				<Section title="Player relationships" testId="coach-relationships">
					<p className="text-body-secondary small mb-2">
						Built over the seasons together: playing time against the player's
						role, his development, personalities and winning. A close bond lifts
						the player's mood (and his wish to re-sign) and his development plan
						a little; a strained one does the opposite.
					</p>
					{relationships === undefined ? (
						<Empty>Player–coach relationships are off in this league.</Empty>
					) : relationships.length === 0 ? (
						<Empty>
							No relationships yet. They form with the players he coaches as a
							head coach, season by season.
						</Empty>
					) : (
						<DataTable
							cols={relCols}
							defaultSort={[2, "desc"]}
							defaultStickyCols={window.mobile ? 0 : 1}
							hideAllControls
							nonfluid
							name="Coach:Relationships"
							rows={relRows}
							small
							striped
						/>
					)}
				</Section>
			</div>

			<div className={clsx({ "d-none": tab !== "tree" })}>
				{!tree && !playerThen ? (
					<Empty>
						Coaching careers and trees are recorded with Coaching Staff Depth,
						which is off in this league.
					</Empty>
				) : null}
				{tree ? (
					<div data-testid="coach-tree">
						<Section title="Career">
							<p className="mb-1">
								{tree.exPlayer !== undefined ? (
									<>
										A former{" "}
										<a href={helpers.leagueUrl(["player", tree.exPlayer])}>
											player
										</a>
										,{" "}
									</>
								) : null}
								{(() => {
									const text = tree.start
										? tree.initial
											? `with the league since its first season (${tree.start})`
											: `started as ${tree.start.toLowerCase()} (${tree.startSeason})`
										: "career start not recorded";
									return tree.exPlayer !== undefined
										? text
										: helpers.upperCaseFirstLetter(text);
								})()}
								.
							</p>
							{tree.promotions.length > 0 ? (
								<ul className="mb-0">
									{tree.promotions.map((pr) => (
										<li key={pr.season}>
											{pr.season}: {pr.fromName} → {pr.toName}
											{pr.abbrev ? ` (${pr.abbrev})` : ""}
										</li>
									))}
								</ul>
							) : null}
						</Section>
						<Section title={<Term term="tree">Mentors and protégés</Term>}>
							<p className="mb-1">
								<span className="text-body-secondary">Mentors: </span>
								{tree.up.length > 0
									? tree.up.map((m, i) => (
											<span key={m.cid}>
												{i > 0 ? " ← " : ""}
												<a href={helpers.leagueUrl(["coach", m.cid])}>
													{m.name}
												</a>
											</span>
										))
									: "none (he did not come up as an assistant under a head coach)"}
							</p>
							<div className="text-body-secondary">
								Head coaches from his tree:
							</div>
							{tree.down.length > 0 ? (
								<ul className="mb-0">
									{tree.down.map((d) => (
										<li key={d.cid} style={{ marginLeft: (d.depth - 1) * 16 }}>
											<a href={helpers.leagueUrl(["coach", d.cid])}>{d.name}</a>{" "}
											({d.role}
											{d.abbrev ? `, ${d.abbrev}` : ""})
										</li>
									))}
								</ul>
							) : (
								<Empty>
									None yet. Assistants who later become head coaches show up
									here.
								</Empty>
							)}
						</Section>
						<Section title="Assistants under him">
							{assistantRows.length > 0 ? (
								<DataTable
									cols={assistantCols}
									defaultSort={[2, "desc"]}
									hideAllControls
									nonfluid
									name="Coach:Assistants"
									rows={assistantRows}
									small
									striped
								/>
							) : (
								<Empty>
									No assistants have worked under him as head coach.
								</Empty>
							)}
						</Section>
					</div>
				) : null}
				{playerThen ? (
					<Section title="Then and now" testId="coach-then-and-now">
						<div className="d-flex flex-wrap gap-4 align-items-end">
							<figure className="mb-0 text-center">
								<div style={{ width: 100, height: 150 }}>
									<PlayerPicture
										face={playerThen.face}
										colors={playerThen.colors}
										jersey={playerThen.jersey}
									/>
								</div>
								<figcaption className="small">
									<a href={helpers.leagueUrl(["player", playerThen.pid])}>
										Player
									</a>
									, {playerThen.season}
								</figcaption>
							</figure>
							<figure className="mb-0 text-center">
								<CoachPortrait
									face={c.face}
									colors={colors}
									age={c.age}
									player={c.faceAsPlayer}
									seed={c.cid}
									width={100}
								/>
								<figcaption className="small">Coach, now</figcaption>
							</figure>
						</div>
					</Section>
				) : null}
			</div>
		</>
	);
};

export default Coach;
