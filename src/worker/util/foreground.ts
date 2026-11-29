// Background warm-ups (pageWarm.ts, the archetype warm-ups) give way to what the user is waiting for. The worker is one thread, so
// a warm-up that only yields with setTimeout(0) still runs a slice of its work between every two steps of a page load (each read
// from the database is a step), and a page with many steps was slowed down many times over (seconds, in a big league). So while
// the UI has a request in progress (a page loading, a button's action), and for a moment after, warm-ups wait at their yield points.
//
// A request that waits for a warm-up's own result (deduped with it) would then wait forever, so it calls withForegroundWaiting,
// which lets warm-ups run while it waits.

let active = 0;
let lastEnd = 0;
let waiting = 0;

// After a request, wait this long before resuming background work: a page load is often followed right away by more requests
const QUIET_MS = 300;

const POLL_MS = 50;

export const foregroundStart = () => {
	active += 1;
};

export const foregroundEnd = () => {
	active = Math.max(0, active - 1);
	lastEnd = performance.now();
};

export const isForegroundBusy = () =>
	waiting === 0 && (active > 0 || performance.now() - lastEnd < QUIET_MS);

// For background work only (never in anything a request awaits, or it would wait for itself): let the worker answer other
// messages, then wait until no request is in progress
export const yieldToForeground = async () => {
	await new Promise((resolve) => setTimeout(resolve, 0));
	while (isForegroundBusy()) {
		await new Promise((resolve) => setTimeout(resolve, POLL_MS));
	}
};

// A request waiting for work a warm-up started
export const withForegroundWaiting = async <T>(promise: Promise<T>) => {
	waiting += 1;
	try {
		return await promise;
	} finally {
		waiting -= 1;
	}
};
