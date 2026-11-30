import { createElement, type ComponentType } from "react";

// A page component loaded on demand (its own JS chunk), so the UI bundle doesn't parse and run every page's code at startup.
// viewManager calls preload() while the worker computes the page's data, so by the time the page renders the component is there
// and nothing suspends; if it still isn't (a render outside viewManager), the thrown promise suspends to the nearest Suspense.
export type LazyView = ComponentType<any> & {
	preload: () => Promise<void>;
};

export const lazyView = (
	load: () => Promise<{ default: ComponentType<any> }>,
): LazyView => {
	let Loaded: ComponentType<any> | undefined;
	let promise: Promise<void> | undefined;
	const preload = () => {
		if (!promise) {
			promise = load().then(
				(m) => {
					Loaded = m.default;
				},
				(err) => {
					// Let a later navigation try again (a chunk can fail to load on a flaky connection)
					promise = undefined;
					throw err;
				},
			);
		}
		return promise;
	};
	const View = (props: any) => {
		if (!Loaded) {
			throw preload();
		}
		return createElement(Loaded, props);
	};
	View.preload = preload;
	return View;
};
