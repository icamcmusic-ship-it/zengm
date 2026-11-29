import DOMPurify from "dompurify";
DOMPurify.setConfig({ ADD_ATTR: ["target"] });

// Sanitizing parses the HTML, which adds up on pages with hundreds of news items or feats, and the same strings come back on every
// visit and refresh, so results are kept (the output only depends on the input and the fixed config)
const MAX_CACHE = 5000;
const cache = new Map<string, string>();

export const sanitize = (dirty: string) => {
	const cached = cache.get(dirty);
	if (cached !== undefined) {
		return cached;
	}

	// https://developer.mozilla.org/en-US/docs/Web/API/HTML_Sanitizer_API - Chrome 146, Firefox 150, Safari ?
	const clean = DOMPurify.sanitize(dirty);
	if (cache.size >= MAX_CACHE) {
		cache.clear();
	}
	cache.set(dirty, clean);
	return clean;
};
