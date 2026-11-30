import { draft, league } from "../index.ts";
import { idb } from "../../db/index.ts";
import { g } from "../../util/index.ts";
import type { Conditions, PhaseReturn } from "../../../common/types.ts";
import * as college from "../college/index.ts";
import { aiStashAfterDraft } from "../draftStash/index.ts";
import { aiSignUndrafted } from "../draft/udfa.ts";

const newPhaseAfterDraft = async (
	conditions: Conditions,
): Promise<PhaseReturn> => {
	// College mode: this phase is the transfer portal
	if (college.isCollege()) {
		return college.newPhaseTransferPortal(conditions);
	}

	// In case some weird situation results in games still in the schedule, clear them
	await idb.cache.schedule.clear();

	await draft.genPicks({
		afterDraft: true,
	});

	// Delete any old draft picks
	const draftPicks = await idb.cache.draftPicks.getAll();
	for (const dp of draftPicks) {
		if (typeof dp.season !== "number" || dp.season <= g.get("season")) {
			await idb.cache.draftPicks.delete(dp.dpid);
		}
	}

	// Draft-and-stash: AI teams stash the picks who aren't ready yet
	await aiStashAfterDraft();

	// Undrafted Free Agent Signings: AI teams with room invite one of the best undrafted prospects to camp (no-op when off)
	await aiSignUndrafted();

	// Already set in afterPicks, but do again just to be sure
	await league.setGameAttributes({
		numDraftPicksCurrent: undefined,
	});

	return {
		updateEvents: ["playerMovement"],
	};
};

export default newPhaseAfterDraft;
