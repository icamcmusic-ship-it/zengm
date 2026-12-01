// archetype review 2082: the evidence follows the label's skills (a pair name's full name and skills; a big's 2-Way cites rim
// protection), and an elite word names the elite tier of its own skill
import { assert, test } from "vitest";
import { SUB_DEFS } from "../../subRatings.ts";
import type { ArchetypeRatings } from "../types.ts";
import { labelEvidence } from "./evidence.ts";
import { namePromises, nounsOfName, type NounKey } from "./nouns.ts";

const r: ArchetypeRatings = {
	hgt: 64,
	stre: 63,
	spd: 17,
	jmp: 10,
	endu: 50,
	ins: 50,
	dnk: 64,
	ft: 50,
	fg: 39,
	tp: 29,
	oiq: 60,
	diq: 70,
	drb: 61,
	pss: 44,
	reb: 68,
	pdef: 36,
	idef: 62,
	sub: SUB_DEFS.map((d) =>
		d.key === "blk" ? 88 : d.key === "idf" ? 80 : d.key === "fns" ? 75 : 50,
	),
} as ArchetypeRatings;

test("a pair name reads the evidence of its two skills", () => {
	const full = "Glass-Cleaning Finesse Technician";
	const ev = labelEvidence("Paint Enforcer", r, {
		fullName: full,
		nouns: nounsOfName(full)?.nouns ?? [],
		group: "big",
	});
	assert.isTrue(
		ev.some((l) => /Rebound/.test(l)),
		ev.join(" | "),
	);
	assert.isTrue(
		ev.some((l) => /Dunk/.test(l)),
		ev.join(" | "),
	);
});

test("a big's 2-Way cites rim protection, a guard's perimeter defense", () => {
	const big = labelEvidence("2-Way Hub Center", r, { group: "big" });
	const line = big.find((l) => l.startsWith("2-Way"));
	assert.match(line ?? "", /Blocks 88/);
	assert.notMatch(line ?? "", /Per\. D/);
	const guard = labelEvidence("2-Way Shot Creator", r, { group: "guard" });
	assert.match(guard.find((l) => l.startsWith("2-Way")) ?? "", /Per\. D/);
});

test("an elite word checks the skill it names, not any elite skill", () => {
	const ctx = (elite: NounKey[]) => ({
		cleared: new Set<NounKey>(),
		top3: new Set<NounKey>(),
		pct: () => 0.9,
		eliteOvr: true,
		mobile: true,
		ovr: 70,
		upside: false,
		eliteOf: (k: NounKey) => elite.includes(k),
	});
	// (elite steals do not make a Sniper)
	assert.isNotEmpty(namePromises("Relocation Sniper", ctx(["steal"])));
	assert.isEmpty(
		namePromises("Relocation Sniper", ctx(["three"])).filter((x) =>
			/elite/.test(x),
		),
	);
	// (the Great tier's Sharpshooter is no elite word)
	assert.isEmpty(
		namePromises("Pull-Up Sharpshooter", ctx([])).filter((x) =>
			/elite/.test(x),
		),
	);
});
