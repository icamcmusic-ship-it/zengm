// Skin details for the fork's second skin-detail layer (face.fork.skin, docs/native-features.md "Faces"): freckles, spots,
// moles, vitiligo, acne marks, rosacea, lines, under-eye darkness, scars and face-shape shading. Original SVG in facesjs'
// 400x600 face coordinates.
//
// They are drawn with the head (common/faceExtras.ts appends them to a derived head part), so they sit under the eye, smile
// and misc lines, the facial hair and the eyes, and scale with the head for fatness. Like facial hair they are fitted to the
// head's jaw (common/faceFit.ts), so a double chin or a cleft follows a long or short chin: every path here is made of
// M L H V C S Z only (dots are zero-length lines with round caps). Each detail is also registered as a miscLine part (ids
// "fork-skin-..."), so the Face Style Gallery and Customize Player list it; random mixing never picks one (special).
import type { StylePart } from "./faceParts.styles.ts";

const r1 = (x: number) => Math.round(x * 10) / 10;

// A fixed pseudo-random sequence (geometry only, the same for every face)
const lcg = (seed: number) => {
	let s = seed;
	return () => {
		s = (s * 1103515245 + 12345) % 2147483648;
		return s / 2147483648;
	};
};

// Round dots (zero-length lines with round caps)
const dots = (points: readonly [number, number][]) =>
	points.map(([x, y]) => `M${r1(x)} ${r1(y)}h0`).join("");

// n points scattered in an ellipse, mirrored on both cheeks when mirror
const scatter = (
	seed: number,
	n: number,
	cx: number,
	cy: number,
	rx: number,
	ry: number,
	mirror = true,
) => {
	const rand = lcg(seed);
	const out: [number, number][] = [];
	for (let i = 0; i < n; i++) {
		const t = rand() * Math.PI * 2;
		const r = Math.sqrt(rand());
		const x = cx + Math.cos(t) * r * rx;
		const y = cy + Math.sin(t) * r * ry;
		out.push([x, y]);
		if (mirror) {
			out.push([400 - x + (rand() - 0.5) * 6, y + (rand() - 0.5) * 6]);
		}
	}
	return out;
};

const FRECKLE = "#7b3f22";
const freckles = (n: number, size: number, opacity: number, seed: number) =>
	`<path fill="none" stroke="${FRECKLE}" stroke-opacity="${opacity}" stroke-linecap="round" stroke-width="${size}" d="${dots(
		[
			...scatter(seed, n, 128, 362, 34, 22),
			...scatter(seed + 7, Math.ceil(n / 3), 200, 352, 16, 10, false),
		],
	)}"/>`;

const LINE = 'fill="none" stroke="#000" stroke-linecap="round"';
const SCAR = 'fill="none" stroke="#e9c3b4" stroke-linecap="round"';

// A soft patch: a few stacked translucent copies, each a little smaller, so the edge fades
const softPatch = (d: (k: number) => string, fill: string, opacity: number) =>
	[1, 0.82, 0.64]
		.map(
			(k) =>
				`<path fill="${fill}" fill-opacity="${r1(opacity * 10) / 10}" d="${d(k)}"/>`,
		)
		.join("");

// An ellipse as four cubics (no arcs: the jaw fit reads only M L H V C S Z)
const ellipse = (cx: number, cy: number, rx: number, ry: number) => {
	const k = 0.5523;
	return `M${r1(cx - rx)} ${r1(cy)}C${r1(cx - rx)} ${r1(cy - ry * k)} ${r1(cx - rx * k)} ${r1(cy - ry)} ${r1(cx)} ${r1(cy - ry)}C${r1(cx + rx * k)} ${r1(cy - ry)} ${r1(cx + rx)} ${r1(cy - ry * k)} ${r1(cx + rx)} ${r1(cy)}C${r1(cx + rx)} ${r1(cy + ry * k)} ${r1(cx + rx * k)} ${r1(cy + ry)} ${r1(cx)} ${r1(cy + ry)}C${r1(cx - rx * k)} ${r1(cy + ry)} ${r1(cx - rx)} ${r1(cy + ry * k)} ${r1(cx - rx)} ${r1(cy)}Z`;
};

// An irregular blob round a point (vitiligo, sun spots): an ellipse with its points nudged by a fixed sequence
const blob = (cx: number, cy: number, rx: number, ry: number, seed: number) => {
	const rand = lcg(seed);
	const n = 7;
	const pts: [number, number][] = [];
	for (let i = 0; i < n; i++) {
		const t = (i / n) * Math.PI * 2;
		const w = 0.75 + rand() * 0.45;
		pts.push([cx + Math.cos(t) * rx * w, cy + Math.sin(t) * ry * w]);
	}
	let d = `M${r1(pts[0]![0])} ${r1(pts[0]![1])}`;
	for (let i = 0; i < n; i++) {
		const p0 = pts[(i + n - 1) % n]!;
		const p1 = pts[i]!;
		const p2 = pts[(i + 1) % n]!;
		const p3 = pts[(i + 2) % n]!;
		// Catmull-Rom to cubic
		const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
		const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
		d += `C${r1(c1[0]!)} ${r1(c1[1]!)} ${r1(c2[0]!)} ${r1(c2[1]!)} ${r1(p2[0])} ${r1(p2[1])}`;
	}
	return `${d}Z`;
};

const skin = (id: string, svg: string, rarity?: StylePart["rarity"]) =>
	({
		feature: "miscLine",
		id: `fork-skin-${id}`,
		special: true,
		...(rarity ? { rarity } : {}),
		svg,
	}) as StylePart;

export const SKIN_DETAILS: readonly StylePart[] = [
	// Freckles, three densities (light skin, more likely with red or blond hair)
	skin("freckles-light", freckles(9, 3, 0.3, 11)),
	skin("freckles-medium", freckles(18, 3, 0.35, 23)),
	skin("freckles-heavy", freckles(32, 3.2, 0.4, 37)),
	// Sun spots (age, light skin): a few soft brown spots on the temples and cheeks
	skin(
		"sun-spots",
		`<g fill="#8a5a3a" fill-opacity=".2">${[
			[96, 296, 7, 5, 1],
			[300, 284, 6, 5, 2],
			[118, 392, 6, 5, 3],
			[292, 380, 5, 4, 4],
			[240, 226, 6, 4, 5],
		]
			.map(([x, y, rx, ry, s]) => `<path d="${blob(x!, y!, rx!, ry!, s!)}"/>`)
			.join("")}</g>`,
	),
	// Liver spots (old age): more, darker, on the forehead and temples too
	skin(
		"liver-spots",
		`<g fill="#6b4026" fill-opacity=".28">${[
			[92, 290, 8, 6, 1],
			[306, 280, 7, 6, 2],
			[150, 222, 7, 5, 6],
			[248, 214, 9, 6, 5],
			[112, 386, 6, 5, 3],
			[296, 392, 7, 5, 4],
			[204, 240, 5, 4, 7],
		]
			.map(([x, y, rx, ry, s]) => `<path d="${blob(x!, y!, rx!, ry!, s!)}"/>`)
			.join("")}</g>`,
	),
	// Moles in other spots than the older fork-mole (cheek at 252, 402)
	skin(
		"mole-cheek",
		`<path ${LINE} stroke="#3b2418" stroke-opacity=".8" stroke-width="7" d="M128 392h0"/>`,
	),
	skin(
		"mole-lip",
		`<path ${LINE} stroke="#3b2418" stroke-opacity=".8" stroke-width="6" d="M232 422h0"/>`,
	),
	skin(
		"mole-chin",
		`<path ${LINE} stroke="#3b2418" stroke-opacity=".75" stroke-width="6" d="M178 482h0"/>`,
	),
	skin(
		"mole-temple",
		`<path ${LINE} stroke="#3b2418" stroke-opacity=".75" stroke-width="6" d="M290 300h0"/>`,
	),
	// Vitiligo (rare): soft depigmented patches round the eyes or the mouth, organic shapes, no outline
	skin(
		"vitiligo-eyes",
		softPatch(
			(k) =>
				`${blob(134, 316, 40 * k, 26 * k, 3)}${blob(270, 304, 30 * k, 22 * k, 8)}`,
			"#f7e7dc",
			0.28,
		),
		"rare",
	),
	skin(
		"vitiligo-mouth",
		softPatch((k) => `${blob(206, 448, 44 * k, 26 * k, 5)}`, "#f7e7dc", 0.28),
		"rare",
	),
	// Acne marks after acne clears: small pits on the cheeks
	skin(
		"acne-marks",
		`<path fill="none" stroke="#5a2a1a" stroke-opacity=".18" stroke-linecap="round" stroke-width="4" d="${dots(scatter(41, 9, 122, 380, 26, 22))}"/><path fill="none" stroke="#fff" stroke-opacity=".12" stroke-linecap="round" stroke-width="2" d="${dots(scatter(42, 6, 124, 378, 24, 20))}"/>`,
	),
	// Rosacea (light skin, older): a diffuse flush across the nose and the middle of the cheeks
	skin(
		"rosacea",
		softPatch(
			(k) =>
				`${ellipse(140, 376, 34 * k, 20 * k)}${ellipse(260, 376, 34 * k, 20 * k)}${ellipse(200, 368, 18 * k, 22 * k)}`,
			"#c8504a",
			0.09,
		),
	),
	// Frown lines between the brows
	skin(
		"frown-lines",
		`<path ${LINE} stroke-opacity=".45" stroke-width="2.5" d="M192 278C190 288 190 296 192 304M208 278C210 288 210 296 208 304"/>`,
	),
	// Deep nasolabial folds (shadow beside the smile line)
	skin(
		"nasolabial",
		`<path fill="#000" fill-opacity=".1" d="M150 384C136 404 132 426 140 452C146 430 150 408 160 390ZM250 384C264 404 268 426 260 452C254 430 250 408 240 390Z"/><path ${LINE} stroke-opacity=".4" stroke-width="2.5" d="M152 386C140 404 136 426 142 448M248 386C260 404 264 426 258 448"/>`,
	),
	// Under-eye darkness (after heavy seasons, long injuries; subtle)
	skin(
		"under-eye-dark",
		`<path fill="#3a1d2e" fill-opacity=".13" d="M106 326C120 340 158 342 174 328C164 348 118 350 106 326ZM294 326C280 340 242 342 226 328C236 348 282 350 294 326Z"/>`,
	),
	// Eye bags (age)
	skin(
		"eye-bags",
		`<path fill="#000" fill-opacity=".07" d="M108 328C122 346 160 346 172 330C166 352 116 354 108 328ZM292 328C278 346 240 346 228 330C234 352 284 354 292 328Z"/><path ${LINE} stroke-opacity=".38" stroke-width="2" d="M114 338C128 350 156 350 168 338M286 338C272 350 244 350 232 338"/>`,
	),
	// Scars: a cut through the brow (after a facial laceration), on the cheek, on the chin
	skin(
		"scar-brow",
		`<path ${SCAR} stroke-width="3.5" d="M262 250L274 292"/><path ${LINE} stroke-opacity=".25" stroke-width="1" d="M260 250L272 292"/>`,
	),
	skin(
		"scar-cheek",
		`<path ${SCAR} stroke-width="3" d="M108 362C114 372 120 380 130 386"/><path ${LINE} stroke-opacity=".22" stroke-width="1" d="M107 364C113 374 119 382 129 388"/>`,
	),
	skin(
		"scar-chin",
		`<path ${SCAR} stroke-width="3" d="M210 476L224 492"/><path ${LINE} stroke-opacity=".22" stroke-width="1" d="M209 478L223 494"/>`,
	),
	// Face shape: hollow cheeks (lean players), high cheekbones, a heavy brow ridge, a cleft chin, a double chin, jowls
	skin(
		"hollow-cheeks",
		`<path fill="#000" fill-opacity=".09" d="M80 360C92 392 104 418 122 436C114 408 108 384 108 364C98 366 88 364 80 360ZM320 360C308 392 296 418 278 436C286 408 292 384 292 364C302 366 312 364 320 360Z"/>`,
	),
	skin(
		"cheekbones",
		`<path fill="#000" fill-opacity=".08" d="M78 348C96 366 116 374 138 374C120 380 98 378 84 370ZM322 348C304 366 284 374 262 374C280 380 302 378 316 370Z"/><path fill="#fff" fill-opacity=".1" d="M96 340C110 350 126 354 140 352C128 344 112 340 96 340ZM304 340C290 350 274 354 260 352C272 344 288 340 304 340Z"/>`,
	),
	skin(
		"brow-ridge",
		`<path fill="#000" fill-opacity=".08" d="M98 262C130 250 170 254 196 268C170 262 130 262 98 272ZM302 262C270 250 230 254 204 268C230 262 270 262 302 272Z"/><path ${LINE} stroke-opacity=".3" stroke-width="2" d="M104 254C134 244 168 248 192 260M296 254C266 244 232 248 208 260"/>`,
	),
	skin(
		"cleft-chin",
		`<path ${LINE} stroke-opacity=".45" stroke-width="2.5" d="M200 484C198 490 198 494 200 498"/>`,
	),
	skin(
		"double-chin",
		`<path ${LINE} stroke-opacity=".4" stroke-width="2.5" d="M160 486C176 494 224 494 240 486"/><path fill="#000" fill-opacity=".06" d="M150 478C170 492 230 492 250 478C240 496 160 496 150 478Z"/>`,
	),
	skin(
		"jowls",
		`<path ${LINE} stroke-opacity=".35" stroke-width="2.5" d="M104 440C112 458 124 470 136 476M296 440C288 458 276 470 264 476"/><path fill="#000" fill-opacity=".06" d="M96 432C104 456 120 474 140 482C120 466 108 452 104 432ZM304 432C296 456 280 474 260 482C280 466 292 452 296 432Z"/>`,
	),
	// Old age: deeper lines round the mouth (marionette lines)
	skin(
		"marionette",
		`<path ${LINE} stroke-opacity=".35" stroke-width="2" d="M160 452C156 464 156 474 160 484M240 452C244 464 244 474 240 484"/>`,
	),
];

export const SKIN_DETAIL_IDS = SKIN_DETAILS.map((part) => part.id);
export const SKIN_DETAIL_SVG: Record<string, string> = Object.fromEntries(
	SKIN_DETAILS.map((part) => [part.id, part.svg]),
);
