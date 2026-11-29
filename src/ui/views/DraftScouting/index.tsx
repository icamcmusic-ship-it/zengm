import {
	startTransition,
	useEffect,
	useState,
	useSyncExternalStore,
} from "react";
import { toWorker } from "../../util/toWorker.ts";
import { useFeatureOn } from "../../util/nativeFeatures.ts";
import DraftClass from "./DraftClass.tsx";
import { LinkedCollege } from "./LinkedCollege.tsx";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import type { View } from "../../../common/types.ts";
import { MoreLinks } from "../../components/MoreLinks.tsx";
import { useLocal } from "../../util/local.ts";
import { helpers } from "../../util/helpers.ts";
import { AllClassesPanel } from "../../components/RegenerateRatings/AllClassesPanel.tsx";
import { RegenerateRatingsButton } from "../../components/RegenerateRatings/RegenerateRatingsButton.tsx";

// Bootstrap's xxl breakpoint: the classes of a page are side by side from here on, tabs below it
const XXL_QUERY = "(min-width: 1400px)";
const subscribeXxl = (callback: () => void) => {
	if (typeof window.matchMedia !== "function") {
		return () => {};
	}
	const mediaQueryList = window.matchMedia(XXL_QUERY);
	mediaQueryList.addEventListener("change", callback);
	return () => {
		mediaQueryList.removeEventListener("change", callback);
	};
};
const getXxl = () =>
	typeof window.matchMedia === "function" &&
	window.matchMedia(XXL_QUERY).matches;
const useIsXxl = () => useSyncExternalStore(subscribeXxl, getXxl);

type SeasonInfo = View<"draftScouting">["seasons"][number];

const DraftScouting = ({
	allSeasons,
	canLink,
	fantasyDraft,
	linkedCollege,
	pageSize,
	seasons,
	scoutingStatus,
}: View<"draftScouting">) => {
	const regeneratorOn = useFeatureOn("ratingsRegenerator");
	const [selectedOffset, setSelectedOffset] = useState(0);
	const collegeStatsOn = useFeatureOn("collegeStats");
	const draftBoardOn = useFeatureOn("draftBoard");
	const { challengeNoRatings, draftType, godMode } = useLocal([
		"challengeNoRatings",
		"draftType",
		"godMode",
	]);

	const noDraft = draftType === "freeAgents";

	useTitleBar({ title: !noDraft ? "Draft Scouting" : "Upcoming Prospects" });

	const [page, setPage] = useState(0);
	const [regeneratingAll, setRegeneratingAll] = useState(false);

	if (allSeasons.length <= pageSize && page !== 0) {
		setPage(0);
	}

	const pagination = allSeasons.length > pageSize;
	const maxPage = Math.ceil(allSeasons.length / pageSize) - 1;
	const enablePrevious = pagination && page > 0;
	const enableNext = pagination && page < maxPage;

	// The worker sends the first page's classes; another page's are asked for when it is shown, and again whenever the page's
	// data is updated (`seasons` is new then)
	const [otherPage, setOtherPage] = useState<
		{ page: number; seasons: SeasonInfo[] } | undefined
	>();
	useEffect(() => {
		if (page === 0) {
			return;
		}
		let cancelled = false;
		const indexStart = page * pageSize;
		(async () => {
			const result = await toWorker(
				"main",
				"draftScoutingSeasons",
				allSeasons.slice(indexStart, indexStart + pageSize),
			);
			if (!cancelled) {
				setOtherPage({ page, seasons: result });
			}
		})();
		return () => {
			cancelled = true;
		};
	}, [allSeasons, page, pageSize, seasons]);

	let seasonsToDisplay: SeasonInfo[] | undefined;
	if (page === 0) {
		seasonsToDisplay = seasons;
	} else if (otherPage?.page === page) {
		seasonsToDisplay = otherPage.seasons;
	}

	const activeOffset =
		seasonsToDisplay && selectedOffset < seasonsToDisplay.length
			? selectedOffset
			: 0;

	// Each class is a big table, so only the ones that can be seen are rendered: narrower than xxl only the selected tab's class
	// (and the ones selected before, so they keep their state), at xxl the selected one first and the others right after it
	// has been shown
	const isXxl = useIsXxl();
	const activeSeason = seasonsToDisplay?.[activeOffset]?.season;
	const [mounted, setMounted] = useState<ReadonlySet<number>>(() => new Set());
	const [allMounted, setAllMounted] = useState(false);
	if (activeSeason !== undefined && !mounted.has(activeSeason)) {
		setMounted(new Set([...mounted, activeSeason]));
	}
	useEffect(() => {
		if (!isXxl || allMounted) {
			return;
		}
		const timeoutId = setTimeout(() => {
			startTransition(() => {
				setAllMounted(true);
			});
		}, 0);
		return () => {
			clearTimeout(timeoutId);
		};
	}, [allMounted, isXxl]);

	return (
		<>
			<MoreLinks type="draft" page="draft_scouting" draftType={draftType} />

			<p>
				The ratings shown are your scouts' projections for what the players'
				ratings will be when they enter the {!noDraft ? "draft" : "league"}. The
				further in the future, the more uncertainty there is in their estimates.
			</p>

			{scoutingStatus ? (
				<p>
					<b>Scouting points:</b> {scoutingStatus.remaining} of{" "}
					{scoutingStatus.total} left this season (from your scouting budget).
					Assign a scout (1 point) or attend a workout (3 points) to narrow a
					prospect's ratings.
					{draftBoardOn ? (
						<>
							{" "}
							Rank prospects on your{" "}
							<a href={helpers.leagueUrl(["draft_board"])}>Draft Board</a>.
						</>
					) : null}
				</p>
			) : null}

			{canLink ? <LinkedCollege linkedCollege={linkedCollege} /> : null}

			{godMode && !fantasyDraft && allSeasons.length > 1 ? (
				<div className="mb-3">
					<button
						className="btn btn-outline-god-mode"
						disabled={regeneratingAll}
						onClick={async () => {
							setRegeneratingAll(true);
							try {
								await toWorker("main", "regenerateAllDraftClasses", allSeasons);
							} finally {
								setRegeneratingAll(false);
							}
						}}
					>
						{regeneratingAll ? "Regenerating…" : "Regenerate all classes"}
					</button>
				</div>
			) : null}
			{regeneratorOn ? <RegenerateRatingsButton seasons={allSeasons} /> : null}
			{!fantasyDraft && (regeneratorOn || collegeStatsOn) ? (
				<AllClassesPanel
					seasons={allSeasons}
					showStats={collegeStatsOn}
					showRatings={regeneratorOn}
				/>
			) : null}

			{pagination ? (
				<div className="d-flex flex-row-reverse">
					<div className="btn-group">
						<button
							className="btn btn-light-bordered"
							disabled={!enablePrevious}
							onClick={() => {
								setPage((page) => page - 1);
							}}
						>
							Previous
						</button>
						<button
							className="btn btn-light-bordered"
							disabled={!enableNext}
							onClick={() => {
								setPage((page) => page + 1);
							}}
						>
							Next
						</button>
					</div>
				</div>
			) : null}

			{seasonsToDisplay === undefined ? (
				<p className="text-body-secondary">Loading…</p>
			) : (
				<>
					{seasonsToDisplay.length > 1 ? (
						<ul className="nav nav-tabs mb-3 d-xxl-none">
							{seasonsToDisplay.map((info, offset) => (
								<li className="nav-item" key={info.season}>
									<button
										type="button"
										className={`nav-link${offset === activeOffset ? " active" : ""}`}
										onClick={() => {
											setSelectedOffset(offset);
										}}
									>
										{info.season}
									</button>
								</li>
							))}
						</ul>
					) : null}

					<div className="row">
						{seasonsToDisplay.map((info, offset) => {
							// Narrower than xxl, the classes are tabs (each table needs the full width); side by side above that
							return (
								<div
									key={info.season}
									className={`col-xxl-4${offset === activeOffset ? "" : " d-none d-xxl-block"}`}
								>
									{offset === activeOffset ||
									mounted.has(info.season) ||
									(isXxl && allMounted) ? (
										<DraftClass
											challengeNoRatings={challengeNoRatings}
											fantasyDraft={fantasyDraft}
											frozenRanks={info.frozenRanks}
											godMode={godMode}
											numWithCollegeStats={info.numWithCollegeStats}
											offset={offset}
											players={info.players}
											season={info.season}
											shape={info.shape}
											scoutingRemaining={scoutingStatus?.remaining}
										/>
									) : null}
								</div>
							);
						})}
					</div>
				</>
			)}
		</>
	);
};

export default DraftScouting;
