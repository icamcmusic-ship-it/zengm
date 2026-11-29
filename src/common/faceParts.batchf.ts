// The fork's face style expansion, batch F (docs/face-ideas.md, see docs/native-features.md "Faces"): heads, eyes, brows,
// noses, mouths, hair and facial hair. Original SVG in facesjs' 400x600 face coordinates and colour placeholders (nothing
// copied from facesjs), registered through common/faceParts.ts after batch E. Eyes, brows, noses and mouths use local
// coordinates (facesjs centres their bounding box on a fixed point and mirrors eyes and brows for the right side).
//
// Facial hair is fitted to each head's jaw at draw time (common/faceFit.ts), which only reads paths made of M L H V C S Z,
// so facial hair here uses no arcs, quadratics or circles. Skin details (the second skin layer) are in faceSkin.ts.
import { BANDS, lobedCap, range, SILHOUETTE } from "./faceParts.hair.ts";
import { head } from "./faceParts.native.ts";
import type { StylePart } from "./faceParts.styles.ts";

const HAIR = 'fill="$[hairColor]" stroke="#000" stroke-width="4"';
const HAIR3 = 'fill="$[hairColor]" stroke="#000" stroke-width="3"';
const BEARD = 'fill="$[hairColor]" stroke="#000" stroke-width="2"';
const SHADE = 'fill="none" stroke="#000" stroke-linecap="round"';

const r1 = (x: number) => Math.round(x * 10) / 10;

// A circle as a path (not for facial hair, see the top)
const circ = (cx: number, cy: number, r: number) =>
	`M${r1(cx - r)} ${r1(cy)}a${r} ${r} 0 1 0 ${r1(2 * r)} 0a${r} ${r} 0 1 0 ${r1(-2 * r)} 0Z`;

// Faded sides from y = from down to the sideburns, clipped to short hair's outline (bands, as the other fades). The clip
// only holds geometry, the same for every face with the part, so the shared id is safe.
const fade = (id: string, from: number, strength = 1) => {
	const step = (304 - from) / BANDS.length;
	const bands = BANDS.map(
		(o, i) =>
			`<path fill-opacity="${Math.round(o * strength * 100) / 100}" d="M40 ${Math.round(from + i * step)}h320v${Math.ceil(step) + 1}H40Z"/>`,
	).join("");
	return `<clipPath id="fk-f-${id}"><path d="${SILHOUETTE}"/></clipPath><g clip-path="url(#fk-f-${id})" fill="$[hairColor]"><path fill-opacity="${Math.min(0.85, BANDS[0]! * strength + 0.1)}" d="M40 88h320v${from - 88}H40Z"/>${bands}</g>`;
};

// A skin fade: almost bare low on the sides (only the two lightest bands)
const skinFade = (id: string, from: number) => {
	const step = (304 - from) / 3;
	const bands = [0.32, 0.14, 0.05]
		.map(
			(o, i) =>
				`<path fill-opacity="${o}" d="M40 ${Math.round(from + i * step)}h320v${Math.ceil(step) + 1}H40Z"/>`,
		)
		.join("");
	return `<clipPath id="fk-f-${id}"><path d="${SILHOUETTE}"/></clipPath><g clip-path="url(#fk-f-${id})" fill="$[hairColor]">${bands}</g>`;
};

// Shine on slick or gelled hair
const shine = (d: string) =>
	`<path fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="4" stroke-linecap="round" d="${d}"/>`;

// A braid along a path (black edge, hair colour, plait bars)
const plait = (d: string, w: number) =>
	`<path fill="none" stroke="#000" stroke-width="${w + 4}" stroke-linecap="round" stroke-linejoin="round" d="${d}"/><path fill="none" stroke="$[hairColor]" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" d="${d}"/><path fill="none" stroke="#000" stroke-opacity=".4" stroke-width="${w - 2}" stroke-dasharray="3 7" d="${d}"/>`;
("M58 306H48c0-150 52-212 152-212s152 62 152 212h-10c-2-14-10-28-18-34-6-14-6-48-14-64-34-8-72-10-110-10s-76 2-110 10c-8 16-8 50-14 64-8 6-16 20-18 34Z");
// A top that stops at the temples (short sides faded under it)
const TOP =
	"M70 222c-4-82 46-128 130-128s134 46 130 128c-10-8-16-18-22-28-34-8-70-10-108-10s-74 2-108 10c-6 10-12 20-22 28Z";

// The picked-out afro: small round lobes over a wide dome, back along the hairline
const afroOutline = () => {
	const pts: [number, number][] = [];
	const n = 26;
	for (let i = 0; i <= n; i++) {
		const t = Math.PI * (1.08 - (1.16 * i) / n);
		pts.push([200 + 176 * Math.cos(t), 160 - 140 * Math.sin(t)]);
	}
	let d = `M${r1(pts[0]![0])} ${r1(pts[0]![1])}`;
	for (const [x, y] of pts.slice(1)) {
		d += `A10 10 0 0 1 ${r1(x)} ${r1(y)}`;
	}
	return `${d}C350 250 346 232 336 222C304 206 254 198 200 198S96 206 64 222C54 232 50 250 ${r1(pts[0]![0])} ${r1(pts[0]![1])}Z`;
};

export const BATCH_F_PARTS: readonly StylePart[] = [
	// ---------------------------------------------------------------------------------------------------------------
	// Hair
	{
		// 360 waves, cut low, with a hard part on the left
		feature: "hair",
		id: "fork-waves-part",
		svg: `${fade("waves-part", 222, 0.85)}<path ${HAIR} d="M68 222c-4-84 46-130 132-130s136 46 132 130c-30-16-74-30-132-30S98 206 68 222Z"/><path ${SHADE} stroke-width="2" stroke-opacity=".5" d="${range(
			0,
			4,
			1,
		)
			.map((i) => {
				const y = 112 + i * 18;
				const w = 56 + i * 18;
				return `M${200 - w} ${y + 10}c${w * 0.3}-14 ${w * 0.6}-14 ${w} 0s${w * 0.7} 14 ${w} 0`;
			})
			.join(
				"",
			)}"/><path fill="none" stroke="$[skinColor]" stroke-width="4" stroke-linecap="round" d="M132 196c-6-24-4-50 8-74"/>`,
	},
	{
		// Taper with a sponge-twist top: little coils over a faded side
		feature: "hair",
		id: "fork-sponge-twists",
		svg: `${fade("sponge-twists", 214, 0.8)}<path ${HAIR} d="${TOP}"/><g fill="$[hairColor]" stroke="#000" stroke-width="1.6">${[
			...range(108, 292, 23).map((x) => [x, 182 + Math.abs(x - 200) * 0.06]),
			...range(118, 282, 23).map((x) => [
				x + 11,
				158 + Math.abs(x - 200) * 0.12,
			]),
			...range(132, 268, 23).map((x) => [x, 134 + Math.abs(x - 200) * 0.18]),
			...range(150, 250, 25).map((x) => [
				x + 12,
				112 + Math.abs(x - 200) * 0.2,
			]),
		]
			.map(([x, y]) => `<path d="${circ(x!, y!, 8)}"/>`)
			.join(
				"",
			)}</g><path ${SHADE} stroke-width="1.4" stroke-opacity=".5" d="${range(
			108,
			292,
			23,
		)
			.map((x) => `M${x - 3} ${182 + Math.abs(x - 200) * 0.06}l4 -3`)
			.join("")}"/>`,
	},
	{
		// Mini (two-strand) twists, the first step on the way to locs
		feature: "hair",
		id: "fork-two-strand-twists",
		svg: `${fade("two-strand", 208, 0.75)}${lobedCap({ topY: 86, sideY: 222, fringeY: 202, width: 138, topLobes: 18, fringeLobes: 16, lobe: 6 })}<path ${SHADE} stroke-width="1.3" stroke-opacity=".45" d="${range(
			112,
			288,
			11,
		)
			.map((x) => {
				const y = 206 - (1 - ((x - 200) / 140) ** 2) * 4;
				return `M${x} ${r1(y - 6)}l5 -6m-5 -6l5 -6m-5 -6l5 -6`;
			})
			.join("")}"/>`,
	},
	{
		// Starter locs grown out: longer, heavier coils hanging to the brow line
		feature: "hair",
		id: "fork-locs-budding",
		svg: `${fade("locs-budding", 220, 0.7)}${lobedCap({ topY: 82, sideY: 236, fringeY: 214, width: 146, topLobes: 15, fringeLobes: 13, lobe: 9 })}<path ${SHADE} stroke-width="2" stroke-opacity=".45" d="${range(
			96,
			304,
			16,
		)
			.map((x) => `M${x} ${218 - (1 - ((x - 200) / 150) ** 2) * 8}v-34`)
			.join("")}"/>`,
	},
	{
		// Curtain bangs: middle-parted fringe falling to the brows and flicking out over the temples (straight, young)
		feature: "hair",
		id: "fork-curtain-bangs",
		svg: `<path ${HAIR} d="M58 306H48C42 160 90 92 200 92S358 160 352 306H342C338 270 330 248 314 236C300 250 280 258 262 256C246 246 226 216 204 168H196C174 216 154 246 138 256C120 258 100 250 86 236C70 248 62 270 58 306Z"/><path ${SHADE} stroke-width="2" stroke-opacity=".5" d="M200 170C214 140 252 124 300 140M200 170C186 140 148 124 100 140M218 196C236 226 262 242 292 244M182 196C164 226 138 242 108 244M248 220C268 236 290 240 312 234M152 220C132 236 110 240 88 234"/>`,
	},
	{
		// Buzz cut with a sharp line-up (squared temples), any texture
		feature: "hair",
		id: "fork-buzz-lineup",
		svg: `<path fill="$[hairColor]" fill-opacity=".72" stroke="#000" stroke-opacity=".7" stroke-width="2" d="M60 300H52C50 170 96 100 200 100S350 170 348 300H340C338 278 334 262 328 252V212C286 202 244 200 200 200S114 202 72 212V252C66 262 62 278 60 300Z"/><path fill="none" stroke="#000" stroke-opacity=".55" stroke-width="1.5" d="M72 212C114 202 156 200 200 200S286 202 328 212"/>`,
	},
	{
		// Crew cut with a side part: a short top, a hard part on the left, tapered sides
		feature: "hair",
		id: "fork-crew-part",
		svg: `${fade("crew-part", 214, 0.7)}<path ${HAIR} d="M74 216c-4-80 44-124 126-124s130 44 126 124c-12-10-20-20-26-30-30-6-62-8-100-8s-70 2-100 8c-6 10-14 20-26 30Z"/><path fill="none" stroke="$[skinColor]" stroke-width="3.5" stroke-linecap="round" d="M138 182c-4-28 2-56 18-80"/><path ${SHADE} stroke-width="1.5" stroke-opacity=".45" d="M160 160c20-26 60-40 110-30M166 180c26-24 66-32 120-20"/>`,
	},
	{
		// Ivy League: a crew cut long enough on top to sweep to the side
		feature: "hair",
		id: "fork-ivy-league",
		svg: `${fade("ivy-league", 214, 0.75)}<path ${HAIR} d="M72 222c-6-84 42-132 128-132 70 0 124 34 128 100 2 14 2 24 0 32-10-8-16-18-22-28-30-8-64-12-98-14-26 6-52 6-74 0-22 2-40 6-50 12-4 10-6 20-12 30Z"/><path ${SHADE} stroke-width="2" stroke-opacity=".5" d="M128 188c26-30 80-46 168-30M150 160c30-22 80-30 140-18M118 178c10-30 34-54 70-66"/>`,
	},
	{
		// Slicked side part (1950s-60s): a deep part, combed flat, with shine
		feature: "hair",
		id: "fork-slick-part",
		svg: `<path ${HAIR} d="M58 304H48C44 168 90 92 200 92S356 168 352 304H342C340 270 334 246 322 232C318 214 314 200 306 192C268 186 232 186 200 188L144 198C122 196 104 196 94 196C86 204 82 218 78 232C66 246 60 270 58 304Z"/><path fill="none" stroke="#000" stroke-width="2.5" stroke-linecap="round" d="M144 198C138 166 140 130 150 100"/><path ${SHADE} stroke-width="1.5" stroke-opacity=".5" d="M158 190C200 150 260 130 330 170M156 170C200 132 254 116 318 140M154 150C196 116 240 104 290 112M128 196C114 170 108 150 110 124"/>${shine("M176 156C210 132 250 124 290 132")}`,
	},
	{
		// Short spiky gelled (2000s): a short cap with many small wet spikes
		feature: "hair",
		id: "fork-gelled-spikes",
		svg: `${fade("gelled-spikes", 222, 0.8)}<path ${HAIR} stroke-linejoin="round" d="M70 222C66 180 72 150 86 132L92 108L108 122L118 92L134 110L146 80L162 104L176 74L190 100L204 70L216 98L232 74L244 102L260 82L270 110L288 94L292 124L310 116L312 144C326 162 332 190 330 222C320 214 312 204 306 194C272 186 238 184 200 184S128 186 94 194C88 204 80 214 70 222Z"/><path fill="#fff" fill-opacity=".35" d="M118 92L122 112L130 108ZM176 74L178 98L184 96ZM232 74L230 96L236 98ZM288 94L284 114L290 116Z"/><path ${SHADE} stroke-width="1.5" stroke-opacity=".4" d="M130 170L142 140M170 168L178 132M210 168L214 128M250 170L248 136M286 176L280 146"/>`,
	},
	{
		// 1970s shag: layered, feathered over the ears and the forehead (with fork-shag-back behind)
		feature: "hair",
		id: "fork-shag",
		svg: `<path ${HAIR} stroke-linejoin="round" d="M56 360L40 340L46 310C34 190 86 90 200 90S366 190 354 310L360 340L344 360L338 330L330 350L320 320C316 280 310 250 300 232L286 248L280 222L262 236L256 208L238 224L230 196L214 214L200 188L186 214L170 196L162 224L144 208L138 236L120 222L114 248L100 232C90 250 84 280 80 320L70 350L62 330Z"/><path ${SHADE} stroke-width="2" stroke-opacity=".45" d="M110 150C140 118 170 110 200 110M290 150C260 118 230 110 200 110M84 250C92 220 104 200 120 186M316 250C308 220 296 200 280 186M150 200C156 176 170 160 190 150M250 200C244 176 230 160 210 150"/>`,
	},
	{
		feature: "hairBg",
		id: "fork-shag-back",
		svg: `<path ${HAIR} stroke-linejoin="round" d="M44 300C40 360 46 410 64 430L76 412L88 434L100 410L110 428C100 400 96 360 98 300ZM356 300C360 360 354 410 336 430L324 412L312 434L300 410L290 428C300 400 304 360 302 300Z"/>`,
	},
	{
		// 1970s afro picked out round and high, with a soft lobed edge
		feature: "hair",
		id: "fork-afro-pick",
		svg: `<path ${HAIR} d="${afroOutline()}"/><path ${SHADE} stroke-width="1.6" stroke-opacity=".35" d="${range(
			0,
			46,
			1,
		)
			.map((i) => {
				const t = (i * 137.5 * Math.PI) / 180;
				const rr = 20 + ((i * 53) % 140);
				const x = 200 + Math.cos(t) * rr * 1.05;
				const y = 116 + Math.sin(t) * rr * 0.55;
				return `M${r1(x)} ${r1(y)}c1-3 3-4 5-4`;
			})
			.join("")}"/>`,
	},
	{
		// Cornrows straight back, gathered into a ponytail at the crown (the tie shows over the top)
		feature: "hair",
		id: "fork-cornrows-ponytail",
		svg: `${fade("cornrows-ponytail", 214, 0.5)}<clipPath id="fk-f-cr-pt"><path d="${SILHOUETTE}"/></clipPath><g clip-path="url(#fk-f-cr-pt)">${[
			...range(104, 296, 24).map(
				(x) =>
					`M${x} ${206 + Math.abs(x - 200) * 0.12}C${x + (200 - x) * 0.05} 160 ${200 + (x - 200) * 0.45} 112 ${200 + (x - 200) * 0.08} 84`,
			),
			"M70 262C70 180 110 120 180 90",
			"M330 262C330 180 290 120 220 90",
		]
			.map((d) => plait(d, 11))
			.join(
				"",
			)}</g><path fill="none" stroke="#000" stroke-width="3" d="M48 306c0-150 52-212 152-212s152 62 152 212"/><path ${HAIR3} d="M184 84C184 72 216 72 216 84V92C216 98 184 98 184 92Z"/>`,
	},
	{
		// Caesar with a fade (straight or curly): a short brushed-forward top with a blunt fringe
		feature: "hair",
		id: "fork-caesar-fade",
		svg: `${fade("caesar-fade", 206, 0.75)}<path fill="$[hairColor]" fill-opacity=".9" stroke="#000" stroke-width="3" d="M84 208C80 132 124 96 200 96S320 132 316 208C276 202 238 200 200 200S124 202 84 208Z"/><path ${SHADE} stroke-width="1.5" stroke-opacity=".4" d="${range(
			100,
			300,
			14,
		)
			.map((x) => `M${x} 206l1 -9`)
			.join("")}M130 140C160 122 240 122 270 140"/>`,
	},
	{
		// Textured crop over a skin fade (common in Europe): messy short top, short choppy fringe
		feature: "hair",
		id: "fork-textured-crop",
		svg: `${skinFade("textured-crop", 200)}<path ${HAIR} stroke-linejoin="round" d="M88 204C80 130 124 92 200 92S320 130 312 204L300 196L292 208L280 194L270 208L258 194L248 210L236 196L226 212L214 198L204 214L192 198L182 212L170 196L160 210L148 194L136 208L124 194L112 206L100 194Z"/><path ${SHADE} stroke-width="2" stroke-opacity=".45" d="M120 150L140 132M160 130L174 116M200 124L214 110M240 132L252 120M276 152L290 140M136 176L150 160M180 170L190 154M226 172L236 156M262 178L274 164"/>`,
	},
	{
		// Locs gathered into a bun on top
		feature: "hair",
		id: "fork-locs-bun",
		svg: `${fade("locs-bun", 216, 0.6)}<path ${HAIR} d="M70 220C66 140 120 96 200 96S334 140 330 220C320 210 312 200 304 192C272 186 236 184 200 184S128 186 96 192C88 200 80 210 70 220Z"/><path ${SHADE} stroke-width="2.5" stroke-opacity=".55" d="${range(
			96,
			304,
			16,
		)
			.map(
				(x) =>
					`M${x} ${196 - (1 - ((x - 200) / 110) ** 2) * 10}C${x + (200 - x) * 0.2} 150 ${200 + (x - 200) * 0.25} 110 ${200 + (x - 200) * 0.1} 80`,
			)
			.join(
				"",
			)}"/>${lobedCap({ topY: 28, sideY: 74, fringeY: 84, width: 40, topLobes: 9, fringeLobes: 6, lobe: 7 })}`,
	},
	{
		// Undercut on curly hair: a loose curly top over shaved sides
		feature: "hair",
		id: "fork-curly-undercut",
		svg: `<clipPath id="fk-f-curly-undercut"><path d="${SILHOUETTE}"/></clipPath><g clip-path="url(#fk-f-curly-undercut)" fill="$[hairColor]"><path fill-opacity=".22" d="M40 88h320v220H40Z"/></g>${lobedCap({ topY: 70, sideY: 196, fringeY: 210, width: 132, topLobes: 13, fringeLobes: 10, lobe: 14 })}`,
	},

	// ---------------------------------------------------------------------------------------------------------------
	// Facial hair (plain paths: the jaw fit reads them)
	{
		// Chin curtain: a beard along the jaw and under the chin, no mustache (rare)
		feature: "facialHair",
		id: "fork-chin-curtain",
		rarity: "rare",
		svg: `<path ${BEARD} fill-rule="evenodd" d="M52 300H62C64 370 84 426 120 458C146 480 172 488 200 488S254 480 280 458C316 426 336 370 338 300H348C352 400 330 470 292 500C264 520 234 526 200 526S136 520 108 500C70 470 48 400 52 300Z"/>`,
	},
	{
		// Balbo: a floating mustache over a chin beard that reaches along the jaw a little
		feature: "facialHair",
		id: "fork-balbo",
		rarity: "uncommon",
		svg: `<path ${BEARD} d="M146 428C160 414 184 410 200 418C216 410 240 414 254 428C238 434 218 430 200 432C182 430 162 434 146 428Z"/><path ${BEARD} d="M128 470C140 462 156 460 170 462C180 470 190 474 200 474S220 470 230 462C244 460 260 462 272 470C266 494 238 512 200 512S134 494 128 470Z"/><path ${BEARD} d="M188 456C192 452 208 452 212 456L208 468L192 468Z"/>`,
	},
	{
		// Friendly mutton chops: full sideburns down the cheeks joined by a mustache, clean chin
		feature: "facialHair",
		id: "fork-mutton-friendly",
		rarity: "rare",
		svg: `<path ${BEARD} d="M52 300H74C78 340 88 376 108 400C128 414 150 416 170 420C186 416 194 414 200 418C206 414 214 416 230 420C250 416 272 414 292 400C312 376 322 340 326 300H348C350 380 336 430 300 444C276 450 258 444 240 436C226 432 214 432 200 434C186 432 174 432 160 436C142 444 124 450 100 444C64 430 50 380 52 300Z"/>`,
	},
	{
		// A patchy teenage mustache (17-21)
		feature: "facialHair",
		id: "fork-teen-stache",
		svg: `<path fill="$[hairColor]" fill-opacity=".38" d="M150 428C162 418 182 414 200 420C218 414 238 418 250 428C236 430 220 428 200 430C180 428 164 430 150 428Z"/><path fill="$[hairColor]" fill-opacity=".25" d="M186 478C192 474 208 474 214 478C210 484 190 484 186 478Z"/>`,
	},
	{
		// Neck beard with a stubble line on the cheeks
		feature: "facialHair",
		id: "fork-neckbeard-stubble",
		rarity: "rare",
		svg: `<path fill="$[hairColor]" fill-opacity=".3" d="M56 320C60 400 100 470 200 480C300 470 340 400 344 320C336 364 318 400 290 412C266 420 242 402 200 402S134 420 110 412C82 400 64 364 56 320Z"/><path ${BEARD} d="M92 452C120 486 160 500 200 500S280 486 308 452C312 486 296 526 260 546C240 556 220 560 200 560S160 556 140 546C104 526 88 486 92 452Z"/>`,
	},
	{
		// A long beard with a braid at the end (rare)
		feature: "facialHair",
		id: "fork-braided-beard",
		rarity: "rare",
		svg: `<path ${BEARD} fill-rule="evenodd" d="M52 300H62C64 350 78 388 102 400C130 412 152 400 200 400S270 412 298 400C322 388 336 350 338 300H348C352 400 338 470 300 506C276 528 246 536 224 538L218 560H182L176 538C154 536 124 528 100 506C62 470 48 400 52 300ZM166 444C166 426 234 426 234 444S166 462 166 444Z"/><path ${BEARD} d="M186 556H214L218 572L210 584L214 598L200 610L186 598L190 584L182 572Z"/><path ${BEARD} d="M144 428C158 410 184 406 200 414C216 406 242 410 256 428C240 434 218 430 200 432C182 430 160 434 144 428Z"/><path fill="none" stroke="#000" stroke-width="1.5" stroke-linecap="round" stroke-opacity=".45" d="M130 486C140 506 150 520 166 530M270 486C260 506 250 520 234 530M186 566L214 578M186 590L214 600"/>`,
	},
	{
		// Groomed short boxed beard with a hard, straight cheek line
		feature: "facialHair",
		id: "fork-boxed-hard",
		svg: `<path ${BEARD} fill-rule="evenodd" d="M54 300H64C66 330 70 356 78 372L118 392C140 400 170 398 200 398S260 400 282 392L322 372C330 356 334 330 336 300H346C348 400 330 460 296 488C270 506 236 512 200 512S130 506 104 488C70 460 52 400 54 300ZM166 444C166 428 234 428 234 444S166 460 166 444Z"/><path ${BEARD} d="M148 426C162 410 186 406 200 414C214 406 238 410 252 426C238 432 216 428 200 430C184 428 162 432 148 426Z"/>`,
	},

	// ---------------------------------------------------------------------------------------------------------------
	// Eyes (left eye, outer corner on the left)
	{
		// Epicanthic fold: a fold over the inner corner (distinct from the monolid's flat lid)
		feature: "eye",
		id: "fork-eye-epicanthic",
		svg: `<path fill="#fff" stroke="#000" stroke-width="4" d="M4 20C16 12 30 8 44 8C60 8 74 14 84 24C72 30 58 32 44 32S16 28 4 20Z"/><path d="${circ(44, 20, 9)}"/><path fill="#fff" d="${circ(47, 17, 2.3)}"/><path ${SHADE} stroke-width="5" d="M3 19C16 9 30 5 44 5C60 5 74 11 85 21"/><path ${SHADE} stroke-width="2.5" d="M70 10C78 14 84 20 86 28"/>`,
	},
	{
		// Heavy upper lid (sleepy, older)
		feature: "eye",
		id: "fork-eye-heavy-lid",
		svg: `<path fill="#fff" stroke="#000" stroke-width="4" d="M4 24C16 18 30 16 44 16S72 18 82 24C72 32 58 36 44 36S14 32 4 24Z"/><path d="M34 18H54C56 24 56 30 52 34H36C32 30 32 24 34 18Z"/><path fill="$[skinColor]" stroke="#000" stroke-width="4" d="M2 24C14 12 30 8 44 8S72 12 84 24C72 20 58 18 44 18S14 20 2 24Z"/><path ${SHADE} stroke-width="2.5" stroke-opacity=".6" d="M8 12C20 4 36 2 52 4"/>`,
	},
	{
		// Closed-eye laugh: tightly shut, crinkled at the outer corner
		feature: "eye",
		id: "fork-eye-laugh",
		rarity: "rare",
		svg: `<path ${SHADE} stroke-width="6" d="M10 26C22 16 34 12 46 12S70 16 80 26"/><path ${SHADE} stroke-width="2.5" stroke-opacity=".6" d="M2 14L10 18M0 24L9 24M2 34L10 30"/>`,
	},

	// ---------------------------------------------------------------------------------------------------------------
	// Brows (left brow, inner end on the right)
	{
		// High-arched but straight across the inner half
		feature: "eyebrow",
		id: "fork-brow-high-arch",
		svg: `<path fill="$[hairColor]" stroke="#000" d="M3 30C10 16 20 6 32 4C40 3 46 8 52 12H80C84 14 84 20 80 22H50C44 20 40 16 34 15C24 15 14 24 8 34C4 35 2 33 3 30Z"/>`,
	},

	// ---------------------------------------------------------------------------------------------------------------
	// Noses
	{
		// Broken and set: a flattened, slightly bent bridge (boxers, bigs)
		feature: "nose",
		id: "fork-nose-broken",
		svg: `<path ${SHADE} stroke-width="4" d="M26 0C26 10 22 18 24 26C26 34 32 38 32 48C32 56 30 62 32 68"/><path ${SHADE} stroke-width="2.5" stroke-opacity=".5" d="M18 26C22 30 28 30 32 26"/><path ${SHADE} stroke-width="4" d="M10 66C2 78 10 88 22 86M54 66C62 78 54 88 42 86M24 86C28 90 36 90 40 86"/>`,
	},
	{
		// Wide alar base with the nostrils showing
		feature: "nose",
		id: "fork-nose-nostrils",
		svg: `<path ${SHADE} stroke-width="3.5" d="M30 0C30 20 32 36 34 46"/><path ${SHADE} stroke-width="4" d="M10 52C0 62 4 78 18 80C26 82 30 78 36 78S46 82 54 80C68 78 72 62 62 52"/><path fill="#000" fill-opacity=".55" d="M18 70C22 66 28 68 30 72C26 76 20 75 18 70ZM54 70C50 66 44 68 42 72C46 76 52 75 54 70Z"/>`,
	},
	{
		// Long, narrow, aquiline (a gentle hook)
		feature: "nose",
		id: "fork-nose-aquiline",
		svg: `<path ${SHADE} stroke-width="4" d="M20 0C22 16 30 26 34 40C38 54 40 66 38 76C36 82 30 84 24 82"/><path ${SHADE} stroke-width="3.5" d="M10 76C12 82 18 84 22 82M48 74C48 80 44 84 40 84"/>`,
	},

	// ---------------------------------------------------------------------------------------------------------------
	// Mouths
	{
		feature: "mouth",
		id: "fork-mouth-full",
		svg: `<path fill="#000" fill-opacity=".2" stroke="#000" stroke-width="2.5" d="M6 14C16 4 30 0 40 4C44 2 48 2 52 4C62 0 76 4 86 14C76 30 60 36 46 36S16 30 6 14Z"/><path ${SHADE} stroke-width="3.5" d="M6 14C26 18 66 18 86 14"/>`,
	},
	{
		// Thin upper lip over a fuller lower lip
		feature: "mouth",
		id: "fork-mouth-thin-upper",
		svg: `<path ${SHADE} stroke-width="4" d="M4 10C24 6 64 6 84 10"/><path fill="#000" fill-opacity=".14" d="M16 14C30 26 58 26 72 14C58 20 30 20 16 14Z"/><path ${SHADE} stroke-width="2" stroke-opacity=".6" d="M26 22C36 26 52 26 62 22"/>`,
	},
	{
		feature: "mouth",
		id: "fork-mouth-wide",
		svg: `<path ${SHADE} stroke-width="4" d="M2 8C30 14 90 14 118 8"/><path ${SHADE} stroke-width="2" stroke-opacity=".6" d="M40 22C52 26 68 26 80 22"/>`,
	},
	{
		// Overbite: the top teeth over the lower lip
		feature: "mouth",
		id: "fork-mouth-overbite",
		svg: `<path ${SHADE} stroke-width="4" d="M4 8C26 4 66 4 88 8"/><path fill="#fff" stroke="#000" stroke-width="2.5" d="M30 8H62L60 18C52 20 40 20 32 18Z"/><path ${SHADE} stroke-width="1.5" stroke-opacity=".5" d="M46 9V19"/><path ${SHADE} stroke-width="2.5" stroke-opacity=".7" d="M22 22C36 28 56 28 70 22"/>`,
	},
	{
		// A grin with a tooth missing (rare: contact sports)
		feature: "mouth",
		id: "fork-mouth-missing-tooth",
		rarity: "rare",
		svg: `<path fill="#fff" stroke="#000" stroke-width="5" stroke-linejoin="round" d="M4 4C30 12 70 12 96 4C92 24 74 34 50 34S8 24 4 4Z"/><path fill="#3a1414" d="M56 9H66V24H56Z"/><path ${SHADE} stroke-width="1.6" stroke-opacity=".5" d="M28 8V22M42 9V26M74 9V24"/>`,
	},

	// ---------------------------------------------------------------------------------------------------------------
	// Heads (the shared facesjs top, a new jaw)
	// Round: wide, full cheeks and a short round chin
	head(
		"fork-head-round",
		"C350 384 334 446 292 474C264 492 234 494 200 494S136 492 108 474C66 446 50 384 50 300",
	),
	// Pear: the jaw wider than the cheeks
	head(
		"fork-head-pear",
		"C350 360 350 420 336 456C312 494 260 502 200 502S88 494 64 456C50 420 50 360 50 300",
	),
	// Long narrow oval
	head(
		"fork-head-oval",
		"C348 396 310 472 254 500C232 510 168 510 146 500C90 472 52 396 50 300",
	),
];
