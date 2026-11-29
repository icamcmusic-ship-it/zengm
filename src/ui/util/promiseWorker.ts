import Bugsnag from "@bugsnag/browser";
import { PWBHost } from "promise-worker-bi";

const workerPath =
	__NODE_ENV === "production"
		? `/gen/worker-${window.bbgmVersion}.js`
		: "/gen/worker.js";
// Normally index.html already started the worker, so it loads in parallel with this script
const early = window.bbgmEarlyWorker;
delete window.bbgmEarlyWorker;
const worker =
	early?.worker ??
	(window.useSharedWorker
		? new SharedWorker(workerPath, { type: "module" })
		: new Worker(workerPath, { type: "module" }));

export const promiseWorker = new PWBHost(worker);

// Messages a dedicated worker sent before PWBHost was listening (a shared worker's port keeps them until PWBHost starts it). This runs synchronously after PWBHost added its listener, so these are handled before any later message.
if (early?.listener && worker instanceof Worker) {
	worker.removeEventListener("message", early.listener);
	for (const data of early.messages ?? []) {
		worker.dispatchEvent(new MessageEvent("message", { data }));
	}
}

promiseWorker.addEventListener("error", ({ error }) => {
	Bugsnag.notify(error);

	console.error("Error from worker:");
	console.error(error);
});

// As of Chrome 152 (and possibly somewhat earlier versions), Chrome seems to kill a shared worker processe if it's idle for like 30 minutes, while not doing anything to the main process in the tab (no freeze/discard). This leaves no visible error message, but makes the entire app non functional. This code listens for the worker being killed and schedules a reload for the next time the page becomes visible. In theory could reactivate the worker instead, but state could be in a weird place.
// This is also helpful in Safari which seems to restart workers in some situations, possibly when a tab is suspended/restored. promise-worker-bi 6.0.4 also emits a "close" event in that case.
promiseWorker.addEventListener("close", () => {
	if (document.visibilityState === "visible") {
		window.location.reload();
	} else {
		document.addEventListener("visibilitychange", () => {
			if (document.visibilityState === "visible") {
				window.location.reload();
			}
		});
	}
});
