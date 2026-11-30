// Mock draft accuracy (docs/audit-draft.md UI/UX): when the draft starts, the consensus Mock Draft is run once and each prospect's mock
// slot is stored on him (p.mockPick); after the draft the Mock Draft page shows, per class, how many of the mock's top picks went in
// exactly that slot or within 3. With the AI drafting on its own boards (aiScouting.ts) this measures how far the consensus can be
// trusted, instead of how much true value leaked into it. Nothing here draws from the game's random numbers except the mock run itself.
import { PHASE } from "../../../common/constants.ts";
import type { Player } from "../../../common/types.ts";
import { idb } from "../../db/index.ts";
import { g } from "../../util/index.ts";
import { featureOn } from "../../util/nativeFeatures.ts";
import { getMockDraft } from "./mockDraftData.ts";

// The part of the mock that is scored (the lottery, as mock drafts are usually judged)
export const MOCK_ACCURACY_TOP = 14;
export const MOCK_ACCURACY_NEAR = 3;
const MAX_CLASSES = 10;

export const mockAccuracyOn = () =>
	__SPORT === "basketball" && featureOn("mockDraft");

export const afterNewPhase = async (phase: number) => {
	if (phase !== PHASE.DRAFT || !mockAccuracyOn()) {
		return;
	}
	const season = g.get("season");
	const mock = await getMockDraft().catch(() => undefined);
	if (!mock || !("picks" in mock) || !mock.picks) {
		return;
	}
	for (const pick of mock.picks) {
		const p = await idb.cache.players.get(pick.pid);
		if (p) {
			p.mockPick = { s: season, o: pick.overall };
			await idb.cache.players.put(p);
		}
	}
};

export type MockAccuracyRow = {
	season: number;
	scored: number;
	exact: number;
	near: number;
	// Mean |actual - mock| over the scored picks
	meanMiss: number;
};

// Pure: one class's score, from its drafted players (overall pick from round/pick and the teams per round)
export const scoreMockClass = (
	players: Pick<Player, "draft" | "mockPick">[],
	season: number,
	numTeams: number,
): MockAccuracyRow | undefined => {
	let scored = 0;
	let exact = 0;
	let near = 0;
	let miss = 0;
	for (const p of players) {
		const mock = p.mockPick;
		if (!mock || mock.s !== season || mock.o > MOCK_ACCURACY_TOP) {
			continue;
		}
		scored += 1;
		if (p.draft.year !== season || p.draft.round <= 0) {
			// Went undrafted (or the class was imported): a full miss
			miss += 2 * numTeams;
			continue;
		}
		const overall = (p.draft.round - 1) * numTeams + p.draft.pick;
		const d = Math.abs(overall - mock.o);
		miss += d;
		if (d === 0) {
			exact += 1;
		}
		if (d <= MOCK_ACCURACY_NEAR) {
			near += 1;
		}
	}
	if (scored === 0) {
		return undefined;
	}
	return { season, scored, exact, near, meanMiss: miss / scored };
};

export const getMockAccuracy = async (): Promise<MockAccuracyRow[]> => {
	if (!mockAccuracyOn()) {
		return [];
	}
	const lastDraft =
		g.get("phase") > PHASE.DRAFT ? g.get("season") : g.get("season") - 1;
	const rows: MockAccuracyRow[] = [];
	for (
		let season = lastDraft;
		season > lastDraft - MAX_CLASSES && season >= g.get("startingSeason");
		season--
	) {
		const players = await idb.merged.players.getAll({ draftYear: season });
		const row = scoreMockClass(players, season, g.get("numActiveTeams"));
		if (row) {
			rows.push(row);
		}
	}
	return rows;
};
