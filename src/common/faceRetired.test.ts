import { generate, svgsIndex } from "facesjs";
import { describe, expect, test } from "vitest";
import { HAIR_NEIGHBOURS } from "./faceEvents.ts";
import {
	agedFields,
	applyAgingFields,
	extractAgingFields,
} from "./faceAging.ts";
import { FORK_FACE_PARTS, registerForkFaceParts } from "./faceParts.ts";
import { prepareFaceForDisplay } from "./faceRender.ts";
import { RETIRED_FACE_PARTS, migrateRetiredFaceParts } from "./faceRetired.ts";
import { HAIR_STYLES, styleFace } from "./faceStyles.ts";

const retiredHair = Object.keys(RETIRED_FACE_PARTS.hair);

describe("retired face parts", () => {
	registerForkFaceParts();

	test("fork-buzz is retired to short-fade", () => {
		expect(RETIRED_FACE_PARTS.hair["fork-buzz"]).toBe("short-fade");
	});

	test("never registered, generated, offered or a style-event target", () => {
		const hairIds = (svgsIndex as any).hair as string[];
		const neighbours = Object.entries(HAIR_NEIGHBOURS).flatMap(
			([key, node]) => [key, ...node.near],
		);
		for (const id of retiredHair) {
			expect(hairIds).not.toContain(id);
			expect(FORK_FACE_PARTS.map((part) => part.id)).not.toContain(id);
			expect(HAIR_STYLES.map((style) => style.id)).not.toContain(id);
			expect(neighbours.some((key) => key.split("+").includes(id))).toBe(false);
		}
		for (let i = 0; i < 300; i++) {
			const face = generate(undefined, { gender: "male" });
			styleFace(face, {
				age: 22,
				facialHairIds: (svgsIndex as any).facialHair,
			});
			expect(retiredHair).not.toContain(face.hair.id);
		}
	});

	test("stored faces and aging bases migrate", () => {
		const face = generate(undefined, { gender: "male" });
		face.hair.id = "fork-buzz";
		expect(migrateRetiredFaceParts(face).hair.id).toBe("short-fade");
		expect(face.hair.id).toBe("fork-buzz");
		expect(prepareFaceForDisplay(face).hair.id).toBe("short-fade");
		const fields = { ...extractAgingFields(face), hi: "fork-buzz" };
		expect(extractAgingFields(face).hi).toBe("short-fade");
		expect(applyAgingFields(face, fields).hair.id).toBe("short-fade");
		for (const age of [20, 30, 45]) {
			const aged = agedFields(fields, { seed: 7, age, born: 2000 });
			expect(aged.hi).not.toBe("fork-buzz");
		}
		const clean = generate(undefined, { gender: "male" });
		clean.hair.id = "short";
		expect(migrateRetiredFaceParts(clean)).toBe(clean);
	});
});
