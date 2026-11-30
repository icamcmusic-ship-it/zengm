// The living retired players of the loaded league (pids), so the yearly death check (phase/newPhaseDraft.ts getKillCandidates) reads
// only them instead of every player who ever retired (dead ones are never removed, so that list only grows). Built from one full read
// the first time it's needed in a session, then kept up to date: retire() adds, deaths and comebacks drop out when they are read.
// Records are always read fresh and checked, so a stale pid here is harmless.
import { g } from "../../util/index.ts";

let living: { lid: number; pids: Set<number> } | undefined;

const lid = () => {
	try {
		return g.get("lid");
	} catch {
		return undefined;
	}
};

export const getLivingRetired = () => {
	const current = lid();
	return living && living.lid === current ? living.pids : undefined;
};

export const setLivingRetired = (pids: Iterable<number>) => {
	const current = lid();
	if (current === undefined) {
		return;
	}
	living = { lid: current, pids: new Set(pids) };
};

export const noteRetired = (pid: number | undefined) => {
	if (pid !== undefined) {
		getLivingRetired()?.add(pid);
	}
};

export const resetLivingRetired = () => {
	living = undefined;
};
