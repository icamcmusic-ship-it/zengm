// Team style events (worker/util/faceAging.ts teamStyleEvents): a cap on teammates sharing a hair style, and teammates
// copying a star's look the season after a title
import { generate, type FaceConfig } from "facesjs";
import { beforeEach, describe, expect, test } from "vitest";
import { agedFields, extractAgingFields } from "../../common/faceAging.ts";
import { makeSeededRandom } from "../../common/random.ts";
import { resetG } from "../../test/helpers.ts";
import {
	COPY_STAR_MAX,
	freshFaceAging,
	TEAM_STYLE_CAP,
	teamStyleEvents,
} from "./faceAging.ts";
import g from "./g.ts";

const makeFace = (seed: number): FaceConfig => {
	const original = Math.random;
	Math.random = makeSeededRandom(seed);
	try {
		return generate(undefined, { gender: "male", race: "white" });
	} finally {
		Math.random = original;
	}
};

const makePlayer = (pid: number, tid: number, hair: string, value = 50) => {
	const face = makeFace(pid);
	face.hair.id = hair;
	face.hairBg.id = "none";
	return {
		pid,
		tid,
		value,
		born: { year: g.get("season") - 25, loc: "" },
		face,
		imgURL: "",
		stats: [] as any[],
		weight: 210,
		faceAging: freshFaceAging(face),
	};
};

const OPTIONS = {
	speed: "normal" as const,
	hairLoss: false,
	graying: true,
	styleEvents: true,
};

beforeEach(() => {
	resetG();
});

const hairNow = (p: ReturnType<typeof makePlayer>, season: number) =>
	agedFields(
		p.faceAging.b,
		{
			seed: p.pid,
			born: p.born.year,
			age: season - p.born.year,
			texture: "straight",
			external: (p.faceAging as any).x,
		},
		OPTIONS,
	).hi;

describe("team style events", () => {
	test("no more than TEAM_STYLE_CAP teammates share a hair style", () => {
		const season = g.get("season");
		const players = [...Array(8).keys()].map((i) =>
			makePlayer(100 + i, 0, "crop"),
		);
		const changed = teamStyleEvents(players as any, season, OPTIONS, undefined);
		expect(changed.length).toBeGreaterThan(0);
		const counts = new Map<string, number>();
		for (const p of players) {
			const hi = hairNow(p, season);
			counts.set(hi, (counts.get(hi) ?? 0) + 1);
		}
		// The ones the style events didn't move already: at most the cap still in a crop
		expect(counts.get("crop") ?? 0).toBeLessThanOrEqual(TEAM_STYLE_CAP);
		// Stored as outside events for this season only, his base (signature look) untouched
		for (const p of changed) {
			expect(Object.keys((p.faceAging as any).x)).toEqual([String(season)]);
			expect(p.faceAging!.b).toEqual(extractAgingFields(p.face));
		}
	});

	test("a teammate or two copy the champion's star, never more than COPY_STAR_MAX, and only that season", () => {
		const season = g.get("season");
		let copies = 0;
		for (let team = 0; team < 30; team++) {
			const star = makePlayer(1000 + team * 20, team, "fork-pompadour", 90);
			const roster = [
				star,
				...[...Array(12).keys()].map((i) =>
					makePlayer(1001 + team * 20 + i, team, i % 2 ? "short" : "parted"),
				),
			];
			teamStyleEvents(roster as any, season, OPTIONS, team);
			const copied = roster.filter(
				(p) =>
					p !== star && (p.faceAging as any).x?.[season] === "fork-pompadour",
			);
			expect(copied.length).toBeLessThanOrEqual(COPY_STAR_MAX);
			copies += copied.length;
			// Not the champion: nobody copies (two teammates, so no style is over the cap either)
			const other = roster
				.slice(0, 3)
				.map((p) => ({ ...p, faceAging: { ...p.faceAging, x: undefined } }));
			teamStyleEvents(other as any, season, OPTIONS, team + 1000);
			expect(
				other.some(
					(p) => (p.faceAging as any).x?.[season] === "fork-pompadour",
				),
			).toBe(false);
		}
		expect(copies).toBeGreaterThan(5);
	});
});
