// The face ideas (docs/face-ideas.md, docs/native-features.md "Faces"): batch F parts, the skin layer, the face extras drawn
// by common/faceExtras.ts, and the generation and aging rules that hand them out.
import {
	faceToSvgString,
	generate,
	svgs,
	svgsIndex,
	type FaceConfig,
} from "facesjs";
import { describe, expect, test, vi } from "vitest";
import {
	agedFields,
	applyAgingFields,
	extractAgingFields,
	faceForSeason,
	TEEN_MUSTACHE,
	type FaceAging,
	type FaceWithExtra,
} from "./faceAging.ts";
import {
	facialHairTier,
	HAIR_NEIGHBOURS,
	playoffBeard,
	growsPlayoffBeard,
	expressionFor,
} from "./faceEvents.ts";
import { applyExpression, buildIds } from "./faceExtras.ts";
import { parsePath } from "./facePath.ts";
import { BATCH_F_PARTS } from "./faceParts.batchf.ts";
import { builtinFacePartIds, registerForkFaceParts } from "./faceParts.ts";
import { prepareFaceForDisplay } from "./faceRender.ts";
import { SKIN_DETAILS, SKIN_DETAIL_IDS } from "./faceSkin.ts";
import {
	eraWeight,
	familyFace,
	FAMILY_FACE_INHERIT,
	HAIR_STYLES,
	SHADOW_FACIAL_HAIR,
	styleFace,
	textureShares,
} from "./faceStyles.ts";
import { makeSeededRandom } from "./random.ts";

const makeFace = (
	seed: number,
	race?: "white" | "black" | "asian" | "brown",
) => {
	const original = Math.random;
	Math.random = makeSeededRandom(seed);
	try {
		return generate(undefined, { gender: "male", race }) as FaceWithExtra;
	} finally {
		Math.random = original;
	}
};

registerForkFaceParts();
const facialHairIds = (svgsIndex as any).facialHair as string[];
const table = svgs as unknown as Record<string, Record<string, string>>;

describe("batch F parts and the skin layer", () => {
	test("append-only fork ids, registered, none a facesjs id", () => {
		for (const part of [...BATCH_F_PARTS, ...SKIN_DETAILS]) {
			expect(part.id.startsWith("fork-")).toBe(true);
			expect(builtinFacePartIds(part.feature)).not.toContain(part.id);
			expect(table[part.feature]![part.id]).toBe(part.svg);
		}
	});

	test("facial hair, heads and skin details use only path commands the jaw fit reads", () => {
		for (const part of [...BATCH_F_PARTS, ...SKIN_DETAILS]) {
			if (
				part.feature !== "facialHair" &&
				part.feature !== "head" &&
				part.feature !== "miscLine"
			) {
				continue;
			}
			expect(part.svg).not.toContain("clip-path");
			for (const m of part.svg.matchAll(/\sd="([^"]+)"/g)) {
				expect(parsePath(m[1]!), part.id).toBeDefined();
			}
		}
	});

	test("every new hair style is generated for some texture and has style-event neighbours", () => {
		const generated = new Set(HAIR_STYLES.map((s) => s.id));
		for (const part of BATCH_F_PARTS.filter((p) => p.feature === "hair")) {
			expect(generated.has(part.id), part.id).toBe(true);
			const style = HAIR_STYLES.find((s) => s.id === part.id)!;
			const key = style.hairBg ? `${part.id}+${style.hairBg}` : part.id;
			expect(HAIR_NEIGHBOURS[key], key).toBeDefined();
			for (const near of HAIR_NEIGHBOURS[key]!.near) {
				expect(
					HAIR_NEIGHBOURS[near] ?? HAIR_NEIGHBOURS[near.split("+")[0]!],
					`${key} -> ${near}`,
				).toBeDefined();
			}
		}
	});

	test("hair is centred, with and without a hairline or grey pattern drawn over it", () => {
		const centres = (face: FaceConfig) =>
			[
				...faceToSvgString(prepareFaceForDisplay(face)).matchAll(
					/<g transform="scale\(([\d.]+) 1\) translate\(([\d.e-]+) 0\)">/g,
				),
			]
				.filter(([, s]) => Number(s) < 1)
				.map(([, s, tx]) => (Number(s) * Number(tx)) / (1 - Number(s)));
		for (const part of BATCH_F_PARTS.filter((p) => p.feature === "hair")) {
			for (const fork of [
				undefined,
				{ hl: "m" as const, hr: 2 },
				{ gp: "temples" as const, gt: 0.6 },
				{ gp: "salt" as const, gt: 0.6 },
			]) {
				const face = makeFace(3);
				face.fatness = 0.4;
				face.hair.id = part.id;
				face.fork = fork;
				for (const c of centres(face)) {
					expect(Math.abs(c - 200), part.id).toBeLessThan(0.5);
				}
			}
		}
	});

	test("every skin detail draws over the head on every head, fitted to the jaw", () => {
		for (const head of [
			"head1",
			"head2",
			"head17",
			"fork-head-long",
			"fork-head-round",
		]) {
			const face = makeFace(5);
			face.head.id = head;
			face.fork = { skin: [...SKIN_DETAIL_IDS] };
			const shown = prepareFaceForDisplay(face, { fitFacialHair: true });
			expect(shown.head.id).not.toBe(head);
			const svg = table.head![shown.head.id]!;
			expect(svg.startsWith(table.head![head]!)).toBe(true);
			expect(faceToSvgString(shown)).toContain("<svg");
		}
	});
});

describe("generation", () => {
	test("deterministic, no random numbers drawn, extras only on new faces' fork field", () => {
		const a = makeFace(21);
		const b = structuredClone(a);
		const spy = vi.spyOn(Math, "random");
		const options = {
			age: 23,
			facialHairIds,
			season: 2025,
			country: "Spain",
			height: 80,
			weight: 230,
		};
		styleFace(a, options);
		styleFace(b, options);
		expect(a).toEqual(b);
		expect(spy).not.toHaveBeenCalled();
		spy.mockRestore();
		expect(a.fork?.hl).toBeDefined();
		expect(a.fork?.gp).toBeDefined();
	});

	test("hair textures are never certain from skin colour or country", () => {
		for (const skin of ["#5c3937", "#f0c5a3", "#bb876f", "#f2d6cb"]) {
			for (const country of [
				undefined,
				"Nigeria",
				"China",
				"Brazil",
				"Italy",
			]) {
				const shares = textureShares(skin, country);
				expect(shares.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
				for (const share of shares) {
					expect(share).toBeGreaterThan(0);
					expect(share).toBeLessThan(0.99);
				}
			}
		}
		// Regions tilt the odds
		expect(textureShares("#bb876f", "Brazil")[1]).toBeGreaterThan(
			textureShares("#bb876f")[1],
		);
		expect(textureShares("#f0c5a3", "China")[2]).toBeGreaterThan(
			textureShares("#f0c5a3")[2],
		);
	});

	test("era curves: every style possible in every era, more likely in its own", () => {
		expect(eraWeight("afro", 1975)).toBeGreaterThan(eraWeight("afro", 2025));
		expect(eraWeight("fork-two-strand-twists", 2025)).toBeGreaterThan(
			eraWeight("fork-two-strand-twists", 1975),
		);
		expect(eraWeight("fork-low-fade", 1960)).toBeGreaterThan(0);
		expect(eraWeight("short", 1960)).toBe(1);
		expect(eraWeight("afro", undefined)).toBe(1);
	});

	test("a beard shadow is rarely a young player's own style", () => {
		let young = 0;
		let old = 0;
		for (let i = 0; i < 1500; i++) {
			const y = styleFace(makeFace(100 + i), { age: 19, facialHairIds });
			const o = styleFace(makeFace(100 + i), { age: 30, facialHairIds });
			young += SHADOW_FACIAL_HAIR.has(y.facialHair.id) ? 1 : 0;
			old += SHADOW_FACIAL_HAIR.has(o.facialHair.id) ? 1 : 0;
		}
		expect(young).toBeLessThan(old * 0.5);
	});

	test("family resemblance: the extras run in the family, about FAMILY_FACE_INHERIT each", () => {
		let sameShape = 0;
		let strangerShape = 0;
		let sameHairline = 0;
		const n = 600;
		for (let i = 0; i < n; i++) {
			const father = styleFace(makeFace(500 + i, "white"), {
				age: 45,
				facialHairIds,
			}) as FaceWithExtra;
			const son = familyFace(makeFace(9000 + i, "white"), father, {
				age: 20,
				facialHairIds,
			}) as FaceWithExtra;
			const stranger = styleFace(makeFace(20000 + i, "white"), {
				age: 20,
				facialHairIds,
			}) as FaceWithExtra;
			sameShape +=
				JSON.stringify(son.fork?.shape) === JSON.stringify(father.fork?.shape)
					? 1
					: 0;
			strangerShape +=
				JSON.stringify(stranger.fork?.shape) ===
				JSON.stringify(father.fork?.shape)
					? 1
					: 0;
			sameHairline += son.fork?.hl === father.fork?.hl ? 1 : 0;
			// Moles and scars are his own; freckles may run in the family
			for (const id of son.fork?.skin ?? []) {
				expect(id.startsWith("fork-skin-")).toBe(true);
			}
		}
		expect(sameShape / n).toBeGreaterThan(FAMILY_FACE_INHERIT - 0.1);
		expect(strangerShape / n).toBeLessThan(0.3);
		expect(sameHairline / n).toBeGreaterThan(FAMILY_FACE_INHERIT - 0.05);
	});

	test("twins: the same face apart from hair and facial hair", () => {
		for (let i = 0; i < 40; i++) {
			const brother = styleFace(makeFace(700 + i), {
				age: 22,
				facialHairIds,
			}) as FaceWithExtra;
			const twin = familyFace(makeFace(800 + i), brother, {
				age: 22,
				facialHairIds,
				twin: true,
			}) as FaceWithExtra;
			for (const key of [
				"head",
				"eye",
				"eyebrow",
				"nose",
				"ear",
				"mouth",
				"body",
			] as const) {
				expect(twin[key]).toEqual(brother[key]);
			}
			expect(twin.fatness).toBe(brother.fatness);
			expect(twin.fork?.shape).toEqual(brother.fork?.shape);
			expect(twin.fork?.hl).toEqual(brother.fork?.hl);
		}
	});
});

describe("display only: expressions and playoff beards", () => {
	test("an expression is drawn, never stored", () => {
		const face = styleFace(makeFace(31), { age: 25, facialHairIds });
		const before = JSON.stringify(face);
		for (const expression of [
			"smile",
			"grimace",
			"focused",
			"stoic",
			"laugh",
		] as const) {
			const shown = prepareFaceForDisplay(face, { expression });
			expect(shown).not.toBe(face);
			expect(applyExpression(face, expression)).not.toBe(face);
		}
		expect(JSON.stringify(face)).toBe(before);
		expect(extractAgingFields(face)).toEqual(
			extractAgingFields(JSON.parse(before)),
		);
		expect(expressionFor({ injured: true, winStreak: 9 })).toBe("grimace");
		expect(expressionFor({ winStreak: 5 })).toBe("smile");
		expect(expressionFor({ award: true })).toBe("smile");
		expect(expressionFor({ winStreak: 2 })).toBeUndefined();
	});

	test("playoff beard: fuller round by round, shaved once the run is over, untouched otherwise", () => {
		const growers = [...Array(200).keys()].filter((pid) =>
			growsPlayoffBeard(pid),
		);
		const others = [...Array(200).keys()].filter(
			(pid) => !growsPlayoffBeard(pid),
		);
		expect(growers.length).toBeGreaterThan(40);
		expect(others.length).toBeGreaterThan(40);
		for (const pid of growers.slice(0, 20)) {
			let tier = 0;
			for (const rounds of [1, 2, 3, 4]) {
				const fh = playoffBeard("none", pid, { kind: "playing", rounds });
				expect(facialHairTier(fh)).toBeGreaterThanOrEqual(tier);
				tier = facialHairTier(fh);
			}
			expect(tier).toBe(4);
			expect(playoffBeard("none", pid, { kind: "done" })).toBe("none");
			expect(playoffBeard("fork-stubble", pid, { kind: "done" })).toBe("none");
			// His own beard stays
			expect(playoffBeard("beard2", pid, { kind: "playing", rounds: 3 })).toBe(
				"beard2",
			);
			expect(playoffBeard("beard2", pid, { kind: "done" })).toBe("beard2");
			expect(playoffBeard("goatee1", pid, undefined)).toBe("goatee1");
		}
		for (const pid of others.slice(0, 20)) {
			expect(playoffBeard("none", pid, { kind: "playing", rounds: 4 })).toBe(
				"none",
			);
		}
	});
});

// Hair loss alone (no style events changing the style first)
const NO_EVENTS = {
	speed: "normal" as const,
	hairLoss: true,
	graying: true,
	styleEvents: false,
};

describe("aging: the face ideas", () => {
	const ctx = (face: FaceWithExtra, seed: number, age: number) => ({
		seed,
		born: 2000,
		age,
		skin: face.body.color,
		hairline: face.fork?.hl,
		greyPattern: face.fork?.gp,
	});

	test("no beard shadow before his late 20s; a teenage mustache only from 17 to 21", () => {
		for (let seed = 0; seed < 400; seed++) {
			const face = styleFace(makeFace(seed), { age: 22, facialHairIds });
			face.facialHair.id =
				seed % 2 === 0 ? "fork-stubble" : "fork-heavy-stubble";
			face.head.shave = "rgba(0,0,0,0.15)";
			const base = extractAgingFields(face);
			for (const age of [18, 20, 22, 23]) {
				const f = agedFields(base, ctx(face, seed, age));
				expect(SHADOW_FACIAL_HAIR.has(f.fh), `${seed} ${age} ${f.fh}`).toBe(
					false,
				);
				expect(f.nf).toBe(1);
			}
			const f30 = agedFields(base, ctx(face, seed, 30));
			expect(f30.nf).toBe(0);
			for (const age of [22, 30, 40]) {
				expect(agedFields(base, ctx(face, seed, age)).fh).not.toBe(
					TEEN_MUSTACHE,
				);
			}
		}
	});

	test("a new face's hairline recedes over his own style; an older face keeps the receding hair styles", () => {
		let layered = 0;
		let swapped = 0;
		for (let seed = 0; seed < 300; seed++) {
			const face = makeFace(seed, "white");
			face.hair.id = "short";
			face.fork = { hl: "straight" };
			const base = extractAgingFields(face);
			const f = agedFields(base, ctx(face, seed, 34), NO_EVENTS);
			if (f.hr! > 0) {
				layered += 1;
				expect(f.hi).toBe("short");
			}
			// Without a hairline of its own (a face from before), the style is swapped as before
			const old = { ...face, fork: undefined };
			const g = agedFields(
				extractAgingFields(old),
				{ ...ctx(old, seed, 34), hairline: undefined },
				NO_EVENTS,
			);
			expect(g.hr).toBe(0);
			if (g.hi !== "short") {
				swapped += 1;
			}
		}
		expect(layered).toBeGreaterThan(30);
		expect(swapped).toBeGreaterThan(30);
	});

	test("grey patterns go temples or salt and pepper first, then all grey; skin details accrue with age", () => {
		const face = makeFace(41, "white");
		face.hair.color = "#272421";
		face.fork = { gp: "temples" };
		const seen = new Set<string>();
		let lastAg = 0;
		for (let age = 25; age <= 85; age += 3) {
			const f = agedFields(extractAgingFields(face), ctx(face, 41, age));
			for (const id of f.sk!.split(" ").filter(Boolean)) {
				seen.add(id);
			}
			expect(f.ag!).toBeGreaterThanOrEqual(lastAg);
			lastAg = f.ag!;
		}
		expect(seen.has("fork-skin-eye-bags")).toBe(true);
		expect(seen.has("fork-skin-jowls")).toBe(true);
		expect(lastAg).toBeGreaterThan(0);
		const mid = agedFields(extractAgingFields(face), ctx(face, 41, 50));
		expect(mid.gt).toBeGreaterThan(0);
	});

	test("existing faces: stable on load, old snapshots rebuild without the new fields", () => {
		// A face and aging state stored before the face ideas (no fork extras, no new keys in its base or snapshots)
		const face = makeFace(51);
		const oldFields = extractAgingFields(face);
		for (const key of ["sk", "hr", "gt", "nf", "ag", "eh", "cs"] as const) {
			delete oldFields[key];
		}
		const aging: FaceAging = {
			b: oldFields,
			h: { 2020: { ...oldFields }, 2021: { ft: 0.5 } },
			s: 2021,
		};
		// Applying the old fields adds nothing to the face
		const applied = applyAgingFields(face, oldFields);
		expect((applied as FaceWithExtra).fork).toBeUndefined();
		// A past season from old snapshots: no extras either, even if today's face has some
		const today = applyAgingFields(face, { sk: "fork-skin-eye-bags", ag: 1 });
		const past = faceForSeason(today, aging, 2020) as FaceWithExtra;
		expect(past.fork?.skin).toBeUndefined();
		expect(past.fork?.ag).toBeUndefined();
		// Drawing a face without fork extras is the same as before (no derived parts)
		const shown = prepareFaceForDisplay(face);
		expect(shown.head.id).toBe(face.head.id);
		expect(shown.hair.id).toBe(face.hair.id);
		expect(shown.eye.id).toBe(face.eye.id);
	});

	test("retired parts are still migrated with the face extras on", () => {
		const face = makeFace(61) as FaceWithExtra;
		face.hair.id = "fork-buzz";
		face.fork = { hl: "m", hr: 2, gp: "salt", gt: 0.5 };
		const shown = prepareFaceForDisplay(face);
		expect(shown.hair.id.startsWith("short-fade")).toBe(true);
		expect(extractAgingFields(face).hi).toBe("short-fade");
	});

	test("the body and jersey are warped alike, or neither", () => {
		const face = makeFace(71) as FaceWithExtra;
		face.fork = { build: [1.15, 8, 10] };
		for (const jersey of (svgsIndex as any).jersey as string[]) {
			const ids = buildIds(face, jersey);
			expect(ids.body === face.body.id).toBe(ids.jersey === jersey);
		}
		expect(buildIds(face, "jersey").jersey).not.toBe("jersey");
	});
});
