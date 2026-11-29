// Draw-time parts for the fork's face extras (face.fork, see common/faceAging.ts ForkFaceExtra and docs/native-features.md
// "Faces"): everything a stored facesjs face can't say by itself is drawn from derived parts, made once per combination and
// never listed in svgsIndex (so editors and facesjs' generate() never see them). The stored face keeps only facesjs ids and
// optional fork fields, so it still draws in plain facesjs (without the extras).
//
// - Head: cheekbone and jaw width (the head outline warped), the young face without a beard shadow, and the second
//   skin-detail layer (common/faceSkin.ts, fitted to the jaw like facial hair).
// - Hair: a hairline (widow's peak, rounded, M, high) and its recession over any style, and grey patterns (temples first,
//   salt and pepper). Both are copies of the style's own shapes in another fill, clipped to a fixed region, so the part's
//   bounding box (which facesjs centres and scales for fatness) doesn't change and nothing is drawn where the style has no
//   hair. Clip and pattern ids only hold geometry or constant colours, so sharing them between faces on a page is safe.
// - Eyes set wider or closer, ears set lower (an invisible point moves the box facesjs centres), brows thinning at the
//   outer end, ear lobe creases and ear hair, ears and nose a little larger in old age.
// - Body: neck width, shoulder slope and neck length, applied to the body and to the jersey alike so every jersey fits.
// - Facial hair: a grey stripe down the chin of a greying beard.
// - Expressions (smile, grimace, focused, stoic, laugh): display only, never stored.
import type { FaceConfig } from "facesjs";
import { svgs } from "facesjs";
import type { FaceWithExtra, ForkFaceExtra } from "./faceAging.ts";
import {
	cachedHeadProfile,
	FIT_REFERENCE_HEAD,
	fitFacialHairSvg,
	setHeadProfile,
} from "./faceFit.ts";
import {
	flatten,
	mapSegments,
	parsePath,
	segmentsToPath,
	subdivide,
	type Point,
} from "./facePath.ts";
import { hashFaceKey } from "./faceSeed.ts";
import {
	EXPRESSIONS,
	expressionFor,
	hairlineApplies,
	type Expression,
} from "./faceEvents.ts";
import { SKIN_DETAIL_SVG } from "./faceSkin.ts";

const table = svgs as unknown as Record<string, Record<string, string>>;

export type HairlineShape = "peak" | "round" | "straight" | "m" | "high";
export const HAIRLINE_SHAPES: readonly HairlineShape[] = [
	"straight",
	"round",
	"m",
	"peak",
	"high",
];
export type GreyPattern = "temples" | "salt";
export { EXPRESSIONS, expressionFor, type Expression };

const r2 = (x: number) => Math.round(x * 100) / 100;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

// A derived part: made once (svg() only runs the first time) and cached in facesjs' table
const derive = (
	feature: string,
	id: string,
	svg: () => string | undefined,
): string | undefined => {
	const parts = table[feature];
	if (!parts) {
		return undefined;
	}
	if (parts[id] === undefined) {
		const out = svg();
		if (out === undefined) {
			return undefined;
		}
		parts[id] = out;
	}
	return id;
};

const keyOf = (value: unknown) =>
	hashFaceKey(JSON.stringify(value)).toString(36);

// Every path "d" of an SVG mapped through a point function (curves cut first so they bend with the map). Paths with commands
// the path toolkit doesn't read (arcs) are left alone.
const PATH_D = /(<path\b[^>]*?\sd=")([^"]+)(")/g;
export const warpSvg = (svg: string, f: (p: Point) => Point) =>
	svg.replace(PATH_D, (whole, start: string, d: string, end: string) => {
		const segments = parsePath(d);
		return segments
			? `${start}${segmentsToPath(mapSegments(subdivide(segments, 12), f))}${end}`
			: whole;
	});

// Bounding box of a part's paths (undefined if none can be read)
const bboxCache = new Map<
	string,
	[number, number, number, number] | undefined
>();
export const partBBox = (svg: string) => {
	if (bboxCache.has(svg)) {
		return bboxCache.get(svg);
	}
	let box: [number, number, number, number] | undefined;
	for (const m of svg.matchAll(PATH_D)) {
		const segments = parsePath(m[2]!);
		if (!segments) {
			continue;
		}
		for (const line of flatten(segments, 8)) {
			for (const [x, y] of line) {
				box = box
					? [
							Math.min(box[0], x),
							Math.min(box[1], y),
							Math.max(box[2], x),
							Math.max(box[3], y),
						]
					: [x, y, x, y];
			}
		}
	}
	bboxCache.set(svg, box);
	return box;
};

// ---------------------------------------------------------------------------------------------------------------------
// Head: cheekbone and jaw width, beard shadow, skin layer

// Width factor of the head at a row: the top never changes (every hair is drawn for it), the cheeks from the eyes down, the
// jaw from the mouth down
const shapeWarp =
	([cheek, jaw]: readonly [number, number]) =>
	([x, y]: Point): Point => {
		let f = 1;
		if (y > 290) {
			const t1 = clamp((y - 290) / 80, 0, 1);
			const t2 = clamp((y - 380) / 70, 0, 1);
			f = 1 + (cheek - 1) * t1 * (1 - t2) + (jaw - 1) * t2;
		}
		return [200 + (x - 200) * f, y];
	};

const profileOf = (headId: string) =>
	cachedHeadProfile(headId, table.head?.[headId]);

// A warped head's profile: the base head's, each row scaled by the warp's factor at that row (the warp only moves points
// sideways, by a factor of the row)
const warpedProfile = (baseId: string, shape: readonly [number, number]) => {
	const base = profileOf(baseId);
	if (!base) {
		return undefined;
	}
	const warp = shapeWarp(shape);
	const factor = (i: number) => warp([201, 300 + i])[0] - 200;
	return {
		chin: base.chin,
		left: base.left.map((w, i) => w * factor(i)),
		right: base.right.map((w, i) => w * factor(i)),
	};
};

// The head with its shape, without the beard shadow (young), and (separately, see withSkinLayer) the skin details
const withHeadShape = (face: FaceConfig, extra: ForkFaceExtra): FaceConfig => {
	const shape = extra.shape;
	const noShadow = extra.nf === 1;
	if (!shape && !noShadow) {
		return face;
	}
	const base = face.head.id;
	const derivedHead = `${base}~s${keyOf([shape, noShadow])}`;
	const id = derive("head", derivedHead, () => {
		let svg = table.head?.[base];
		if (svg === undefined) {
			return undefined;
		}
		if (noShadow) {
			// facesjs fills both the scalp and the lower face from head.shave: keep the scalp (a buzzed head), drop the beard
			// shadow
			svg = svg.replaceAll("$[faceShave]", "rgba(0,0,0,0)");
		}
		setHeadProfile(
			derivedHead,
			shape ? warpedProfile(base, shape) : profileOf(base),
		);
		return shape ? warpSvg(svg, shapeWarp(shape)) : svg;
	});
	return id === undefined ? face : { ...face, head: { ...face.head, id } };
};

// Skin details over the head (after the facial hair was fitted to the head's outline, which reads the head's first path)
const withSkinLayer = (face: FaceConfig, skin: readonly string[]) => {
	const details = skin.filter((id) => SKIN_DETAIL_SVG[id] !== undefined);
	if (details.length === 0) {
		return face;
	}
	const base = face.head.id;
	const skinHead = `${base}~k${keyOf(details)}`;
	const id = derive("head", skinHead, () => {
		// The outline is the base head's
		setHeadProfile(skinHead, profileOf(base));
		const svg = table.head?.[base];
		const ref = profileOf(FIT_REFERENCE_HEAD);
		const to = profileOf(base);
		if (svg === undefined) {
			return undefined;
		}
		const layer = details.map((d) => SKIN_DETAIL_SVG[d]).join("");
		const fitted =
			ref && to
				? fitFacialHairSvg(layer, ref, to).replace(
						'<path fill="none" d="M0 300H400"/>',
						"",
					)
				: layer;
		return `${svg}${fitted}`;
	});
	return id === undefined ? face : { ...face, head: { ...face.head, id } };
};

// ---------------------------------------------------------------------------------------------------------------------
// Hair: hairline and grey patterns

// The left temple notch of a receding hairline: from the side up to an apex and back down to the old hairline
const notch = (apexX: number, apexY: number, innerX: number) =>
	`M84 230L84 214C86 ${apexY + 12} ${apexX - 20} ${apexY} ${apexX} ${apexY}C${apexX + 16} ${apexY} ${innerX - 6} ${Math.min(200, apexY + 24)} ${innerX} 212L${innerX} 230Z`;

// The region of hair taken away by a hairline shape and recession stage (left half; mirrored for the right)
const hairlineRegion = (shape: HairlineShape | undefined, stage: number) => {
	const left: string[] = [];
	const middle: string[] = [];
	if (shape === "round") {
		left.push(notch(102, 198, 124));
	} else if (shape === "m") {
		left.push(notch(108, 190, 140));
	} else if (shape === "peak") {
		middle.push(
			"M96 232L96 200C120 190 160 188 186 192L200 214L214 192C240 188 280 190 304 200L304 232Z",
		);
	} else if (shape === "high") {
		middle.push("M90 232L90 202C130 186 270 186 310 202L310 232Z");
	}
	if (stage >= 1) {
		left.push(
			stage === 1
				? notch(116, 178, 150)
				: stage === 2
					? notch(126, 150, 166)
					: notch(140, 124, 180),
		);
	}
	if (stage >= 3) {
		middle.push("M130 232L130 194C164 178 236 178 270 194L270 232Z");
	}
	if (left.length === 0 && middle.length === 0) {
		return undefined;
	}
	const l = left.join("");
	return { left: l, middle: middle.join("") };
};

// A copy of the style's own shapes in one flat fill (no outlines, no transparency)
// solidOnly: without the faded (clipped) parts; cover: outlines drawn in the fill too, so the copy hides the original's
const flatCopy = (
	svg: string,
	fill: string,
	solidOnly = false,
	cover = false,
) =>
	(solidOnly ? svg.replace(/<g clip-path="[^"]*"[^>]*>.*?<\/g>/g, "") : svg)
		// facesjs' newer parts colour some shapes with a style attribute instead
		.replace(/\sstyle="([^"]*)"/g, (_, style: string) =>
			/fill:\s*none/.test(style) ? ' fill="none"' : ` fill="${fill}"`,
		)
		// Not the scalp under braids (skin-coloured): it isn't hair
		.replace(/<path [^>]*fill="\$\[skinColor\]"[^>]*\/>/g, "")
		.replace(/\s(fill|stroke)-opacity="[^"]*"/g, "")
		.replace(/\sopacity="[^"]*"/g, "")
		.replace(/\sstroke="[^"]*"/g, ` stroke="${cover ? fill : "none"}"`)
		.replace(/\sfill="(?!none")[^"]*"/g, ` fill="${fill}"`);

// Clip regions and patterns use rects, not paths: facesjs' string renderer measures every path of a part for its bounding
// box (a browser leaves clip paths and patterns out), and rects are left out by both

// Temples: grey from the sides, fading out toward the middle (a gradient of one constant colour, so its shared id is safe)
// and only from just above the ears up past the temples
const TEMPLE_GRADIENT =
	'<linearGradient id="fk-x-tg" gradientUnits="userSpaceOnUse" x1="40" y1="0" x2="360" y2="0"><stop offset="0" stop-color="#d2d3d6"/><stop offset=".1" stop-color="#d2d3d6" stop-opacity=".9"/><stop offset=".25" stop-color="#d2d3d6" stop-opacity="0"/><stop offset=".75" stop-color="#d2d3d6" stop-opacity="0"/><stop offset=".9" stop-color="#d2d3d6" stop-opacity=".9"/><stop offset="1" stop-color="#d2d3d6"/></linearGradient><linearGradient id="fk-x-tv" gradientUnits="userSpaceOnUse" x1="0" y1="150" x2="0" y2="215"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></linearGradient><mask id="fk-x-tc" maskUnits="userSpaceOnUse" x="0" y="0" width="400" height="600"><rect x="0" y="0" width="400" height="600" fill="url(#fk-x-tv)"/></mask>';
const templeGrey = (svg: string, amount: number) =>
	`${TEMPLE_GRADIENT}<g mask="url(#fk-x-tc)" opacity="${amount}">${flatCopy(svg, "url(#fk-x-tg)")}</g>`;
// Salt and pepper: light and dark flecks
const SALT_PATTERN =
	'<pattern id="fk-x-salt" width="9" height="9" patternUnits="userSpaceOnUse"><rect fill="#e4e4e6" x="1" y="1" width="2.4" height="2.4"/><rect fill="#e4e4e6" x="5.5" y="5" width="2" height="2"/><rect fill="#9a9a9e" x="5" y="1" width="1.6" height="1.6"/></pattern>';

const withHairOverlays = (
	face: FaceConfig,
	extra: ForkFaceExtra,
	originalHairId: string,
): FaceConfig => {
	const base = face.hair.id;
	const stage = extra.hr ?? 0;
	const region =
		hairlineApplies(originalHairId) && (extra.hl || stage > 0)
			? hairlineRegion(extra.hl, stage)
			: undefined;
	const grey =
		extra.gp && (extra.gt ?? 0) >= 0.02
			? { pattern: extra.gp, amount: r2(clamp(extra.gt!, 0, 1)) }
			: undefined;
	if (!region && !grey) {
		return face;
	}
	const id = derive("hair", `${base}~h${keyOf([region, grey])}`, () => {
		const svg = table.hair?.[base];
		if (svg === undefined) {
			return undefined;
		}
		let out = svg;
		if (grey) {
			out +=
				grey.pattern === "temples"
					? templeGrey(svg, grey.amount)
					: `${SALT_PATTERN}<g opacity="${grey.amount}">${flatCopy(svg, "url(#fk-x-salt)")}</g>`;
		}
		if (region) {
			const rid = `fk-x-hl${keyOf(region)}`;
			const paths = (lift: string) =>
				[
					`<path${lift ? ` transform="${lift}"` : ""} d="${region.left}"/>`,
					`<path transform="${lift ? `${lift} ` : ""}matrix(-1 0 0 1 400 0)" d="${region.left}"/>`,
					region.middle
						? `<path${lift ? ` transform="${lift}"` : ""} d="${region.middle}"/>`
						: "",
				]
					.filter((p) => !p.includes('d=""'))
					.join("");
			// The new hairline's edge: the same region raised 3 px, in black, under the skin-coloured region
			out += `<clipPath id="${rid}">${paths("")}</clipPath><clipPath id="${rid}r">${paths("translate(0 -3)")}</clipPath><g clip-path="url(#${rid}r)">${flatCopy(svg, "#000", true)}</g><g clip-path="url(#${rid})">${flatCopy(svg, "$[skinColor]", false, true)}</g>`;
		}
		return out;
	});
	if (id === undefined) {
		return face;
	}
	return { ...face, hair: { ...face.hair, id } };
};

// ---------------------------------------------------------------------------------------------------------------------
// Eyes, ears, brows, nose

// Moves a centred part by dx, dy: an invisible point stretches the bounding box facesjs centres on its spot
const withOffset = (
	face: FaceConfig,
	feature: "eye" | "ear",
	dx: number,
	dy: number,
): FaceConfig => {
	const part = face[feature] as { id: string };
	if (!part || (dx === 0 && dy === 0)) {
		return face;
	}
	const id = derive(feature, `${part.id}~o${r2(dx)}_${r2(dy)}`, () => {
		const svg = table[feature]?.[part.id];
		const box = svg === undefined ? undefined : partBBox(svg);
		if (svg === undefined || !box) {
			return undefined;
		}
		// The visible part moves by (dx, dy) when the box grows by 2dx, 2dy on the other side
		const x =
			dx < 0
				? box[2] - 2 * dx
				: dx > 0
					? box[0] - 2 * dx
					: (box[0] + box[2]) / 2;
		const y =
			dy > 0
				? box[1] - 2 * dy
				: dy < 0
					? box[3] - 2 * dy
					: (box[1] + box[3]) / 2;
		return `${svg}<path fill="none" d="M${r2(x)} ${r2(y)}h0"/>`;
	});
	return id === undefined ? face : { ...face, [feature]: { ...part, id } };
};

// Asymmetric eyes: one eye a few px lower. facesjs draws both eyes from one part (mirrored), so both are drawn here into
// the eye line slot (under the eyes' own slot, placed exactly as facesjs places eyes: the part's box centred on (140, 310)
// and (260, 310), turned by the eye angle, the right one mirrored) and the eye slot draws nothing
const EYE_SPOTS: readonly [number, number][] = [
	[140, 310],
	[260, 310],
];
const withAsymmetricEyes = (
	face: FaceConfig,
	drop: number,
	spacing: number,
): FaceConfig => {
	const eye = face.eye.id;
	const line = face.eyeLine?.id ?? "none";
	const angle = face.eye.angle ?? 0;
	const lineId = derive(
		"eyeLine",
		`${line}~ea${keyOf([eye, angle, drop, spacing])}`,
		() => {
			const svg = table.eye?.[eye];
			const box = svg === undefined ? undefined : partBBox(svg);
			if (svg === undefined || !box) {
				return undefined;
			}
			const cx = (box[0] + box[2]) / 2;
			const cy = (box[1] + box[3]) / 2;
			const eyes = EYE_SPOTS.map(([x, y], i) => {
				// The left eye moves out by the spacing (left), the right one too (right); one of them lower
				const px = x + (i === 0 ? -spacing : spacing);
				const py = y + (drop > 0 ? (i === 1 ? drop : 0) : i === 0 ? -drop : 0);
				const turn = (i === 0 ? 1 : -1) * angle;
				const mirror =
					i === 1
						? ` translate(${r2(cx)} 0) scale(-1 1) translate(${r2(-cx)} 0)`
						: "";
				return `<g transform="translate(${r2(px - cx)} ${r2(py - cy)}) rotate(${turn} ${r2(cx)} ${r2(cy)})${mirror}">${svg}</g>`;
			}).join("");
			return `${table.eyeLine?.[line] ?? ""}${eyes}`;
		},
	);
	const blank = derive("eye", "fork-eye~blank", () => "");
	if (lineId === undefined || blank === undefined) {
		return face;
	}
	return {
		...face,
		eyeLine: { ...face.eyeLine, id: lineId },
		eye: { ...face.eye, id: blank },
	};
};

// Brows thinning at the outer third with age: the outer end covered in the skin colour (stage 1-3)
const withBrowThinning = (face: FaceConfig, stage: number): FaceConfig => {
	const base = face.eyebrow.id;
	if (stage <= 0) {
		return face;
	}
	const id = derive("eyebrow", `${base}~t${stage}`, () => {
		const svg = table.eyebrow?.[base];
		const box = svg === undefined ? undefined : partBBox(svg);
		if (svg === undefined || !box) {
			return undefined;
		}
		// Left brow: the outer end is on the left
		const w = box[2] - box[0];
		const cut = box[0] + w * (0.18 + 0.08 * stage);
		const cid = `fk-x-bt${keyOf([base, stage])}`;
		return `${svg}<clipPath id="${cid}"><path d="M${r2(box[0] - 10)} ${r2(box[1] - 10)}H${r2(cut)}V${r2(box[3] + 10)}H${r2(box[0] - 10)}Z"/></clipPath><g clip-path="url(#${cid})" opacity="${r2(0.35 + 0.15 * stage)}">${flatCopy(svg, "$[skinColor]")}</g>`;
	});
	return id === undefined
		? face
		: { ...face, eyebrow: { ...face.eyebrow, id } };
};

// Ear details with age: a lobe crease and, for older staff, a little hair at the opening
const withEarDetails = (
	face: FaceConfig,
	crease: boolean,
	hair: boolean,
): FaceConfig => {
	if (!crease && !hair) {
		return face;
	}
	const base = face.ear.id;
	const id = derive("ear", `${base}~d${crease ? 1 : 0}${hair ? 1 : 0}`, () => {
		const svg = table.ear?.[base];
		const box = svg === undefined ? undefined : partBBox(svg);
		if (svg === undefined || !box) {
			return undefined;
		}
		const [x0, y0, x1, y1] = box;
		const w = x1 - x0;
		const h = y1 - y0;
		let out = svg;
		if (crease) {
			out += `<path fill="none" stroke="#000" stroke-opacity=".5" stroke-width="2" stroke-linecap="round" d="M${r2(x0 + w * 0.3)} ${r2(y1 - h * 0.22)}l${r2(w * 0.18)} ${r2(h * 0.08)}"/>`;
		}
		if (hair) {
			const cx = x0 + w * 0.62;
			const cy = y0 + h * 0.5;
			out += `<path fill="none" stroke="$[hairColor]" stroke-width="1.6" stroke-linecap="round" d="M${r2(cx)} ${r2(cy)}l6 -3M${r2(cx)} ${r2(cy + 4)}l7 0M${r2(cx)} ${r2(cy + 8)}l6 3"/>`;
		}
		return out;
	});
	return id === undefined ? face : { ...face, ear: { ...face.ear, id } };
};

// ---------------------------------------------------------------------------------------------------------------------
// Body and jersey

// Neck width (factor), shoulder slope (px lower at the shoulder ends; negative: squarer) and neck length (px the shoulders
// sit lower). Applied to the body and the jersey alike.
const buildWarp =
	([neck, slope, long]: readonly [number, number, number]) =>
	([x, y]: Point): Point => {
		const dx = Math.abs(x - 200);
		let x2 = x;
		if (y < 580) {
			const bump = clamp((110 - dx) / 40, 0, 1);
			x2 = 200 + (x - 200) * (1 + (neck - 1) * bump);
		}
		const lower = long * clamp((y - 440) / 60, 0, 1);
		const drop =
			slope * clamp((dx - 70) / 120, 0, 1) * clamp((y - 440) / 60, 0, 1);
		return [x2, y + lower + drop];
	};

// Whether every path of a part can be warped (no arcs, no transformed groups), so the body and jersey move together
const warpable = (svg: string) =>
	!/transform=/.test(svg) &&
	[...svg.matchAll(PATH_D)].every((m) => parsePath(m[2]!) !== undefined);

export const buildKey = (extra: ForkFaceExtra | undefined) =>
	extra?.build &&
	(extra.build[0] !== 1 || extra.build[1] !== 0 || extra.build[2] !== 0)
		? extra.build
		: undefined;

// The body and jersey ids to draw for a face's build (the jersey comes from the team at display time)
// Old age: the cords of the neck show between the chin and the collar
const NECK_CORDS =
	'<path fill="none" stroke="#000" stroke-opacity=".3" stroke-width="2.5" stroke-linecap="round" d="M178 498C180 522 186 544 193 566M222 498C220 522 214 544 207 566"/>';

export const buildIds = (
	face: FaceConfig,
	jerseyId: string,
): { body: string; jersey: string } => {
	const extra = (face as FaceWithExtra).fork;
	const build = buildKey(extra);
	const cords = (extra?.ag ?? 0) >= 1;
	const body = face.body.id;
	const bodySvg = table.body?.[body];
	if ((!build && !cords) || bodySvg === undefined) {
		return { body, jersey: jerseyId };
	}
	if (!build) {
		return {
			body:
				derive("body", `${body}~nc`, () => `${bodySvg}${NECK_CORDS}`) ?? body,
			jersey: jerseyId,
		};
	}
	const jerseySvg = table.jersey?.[jerseyId];
	if (jerseySvg === undefined || !warpable(bodySvg) || !warpable(jerseySvg)) {
		return { body, jersey: jerseyId };
	}
	const key = `~b${keyOf(build)}`;
	const warp = buildWarp(build);
	const b = derive("body", `${body}${key}${cords ? "~nc" : ""}`, () =>
		warpSvg(`${bodySvg}${cords ? NECK_CORDS : ""}`, warp),
	);
	const j = derive("jersey", `${jerseyId}${key}`, () =>
		warpSvg(jerseySvg, warp),
	);
	return { body: b ?? body, jersey: j ?? jerseyId };
};

// ---------------------------------------------------------------------------------------------------------------------
// Facial hair: grey chin stripe

const withChinStripe = (face: FaceConfig): FaceConfig => {
	const base = face.facialHair.id;
	const id = derive("facialHair", `${base}~cs`, () => {
		const svg = table.facialHair?.[base];
		if (svg === undefined) {
			return undefined;
		}
		return `${svg}<clipPath id="fk-x-cs"><path d="M193 458C196 474 194 494 190 522H210C206 494 204 474 207 458Z"/></clipPath><g clip-path="url(#fk-x-cs)" opacity=".5">${flatCopy(svg, "#dcdcde")}</g>`;
	});
	return id === undefined
		? face
		: { ...face, facialHair: { ...face.facialHair, id } };
};

// ---------------------------------------------------------------------------------------------------------------------
// Expressions (display only, never stored)

export const applyExpression = (
	face: FaceConfig,
	expression: Expression | undefined,
): FaceConfig => {
	if (expression === undefined) {
		return face;
	}
	const mouth = (id: string) => ({ ...face.mouth, id, flip: false });
	switch (expression) {
		case "smile":
			return { ...face, mouth: mouth("smile-closed") };
		case "laugh":
			return {
				...face,
				mouth: mouth("smile"),
				eye: { ...face.eye, id: "fork-eye-laugh", angle: 0 },
			};
		case "grimace":
			return {
				...face,
				mouth: mouth("fork-mouth-gritted"),
				eyebrow: {
					...face.eyebrow,
					angle: clamp((face.eyebrow.angle ?? 0) - 8, -15, 20),
				},
			};
		case "focused":
			return {
				...face,
				mouth: mouth("straight"),
				eyebrow: {
					...face.eyebrow,
					angle: clamp((face.eyebrow.angle ?? 0) + 6, -15, 20),
				},
			};
		case "stoic":
			return { ...face, mouth: mouth("closed") };
	}
};

// ---------------------------------------------------------------------------------------------------------------------

// All the extras of a face, in draw order (called from faceRender.prepareFaceForDisplay after the beard and dye colours).
// fit: the facial hair fitting step, run on the shaped head before the skin layer is added.
export const applyFaceExtras = (
	face: FaceConfig,
	extra: ForkFaceExtra | undefined,
	{
		originalHairId,
		fit,
	}: {
		originalHairId: string;
		fit: (face: FaceConfig) => FaceConfig;
	},
): FaceConfig => {
	if (!extra) {
		return fit(face);
	}
	let out = withHeadShape(face, extra);
	if (extra.cs === 1 && out.facialHair && out.facialHair.id !== "none") {
		out = withChinStripe(out);
	}
	out = fit(out);
	if (extra.skin && extra.skin.length > 0) {
		out = withSkinLayer(out, extra.skin);
	}
	if (out.hair && out.hair.id !== "none") {
		out = withHairOverlays(out, extra, originalHairId);
	}
	const ag = extra.ag ?? 0;
	if (extra.ea) {
		out = withAsymmetricEyes(out, extra.ea, extra.eyes ?? 0);
	} else if (extra.eyes) {
		out = withOffset(out, "eye", -extra.eyes, 0);
	}
	if (extra.ear) {
		out = withOffset(out, "ear", 0, extra.ear);
	}
	if (ag > 0) {
		out = withBrowThinning(out, ag);
		out = withEarDetails(out, true, extra.eh === 1);
		out = {
			...out,
			nose: { ...out.nose, size: r2((out.nose.size ?? 1) * (1 + 0.04 * ag)) },
			ear: { ...out.ear, size: r2((out.ear.size ?? 1) * (1 + 0.05 * ag)) },
		};
	}
	return out;
};
