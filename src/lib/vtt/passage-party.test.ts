import { expect, it } from "vitest";
import { passageParty } from "./passage-party";
import type { VTTToken } from "./types";

const token = (id: string, over: Partial<VTTToken> = {}): VTTToken => ({
	id,
	sceneId: "cais",
	name: id,
	layer: "token",
	x: 0,
	y: 0,
	sizeCells: 1,
	rotation: 0,
	elevation: 0,
	conditions: [],
	auras: [],
	visionRange: 6,
	isLocked: false,
	isHidden: false,
	controlledBy: [],
	...over,
});

it("leva personagens e peças de jogadores, e deixa aliados e inimigos", () => {
	const party = passageParty(
		[
			token("odila", { characterId: "c1" }),
			token("tessa"),
			token("irene", { characterId: "c9", hasIndependentSheet: true }),
			token("lobo", { controlledBy: ["bento"] }),
			token("travada", { characterId: "c3", isLocked: true }),
			token("oculta", { characterId: "c4", isHidden: true }),
			token("longe", { characterId: "c5", sceneId: "torre" }),
		],
		"cais",
		"bento",
	);
	expect(party).toEqual({ ids: ["lobo", "odila"], locked: ["travada"] });
});

it("não passa do limite da travessia", () => {
	const many = Array.from({ length: 20 }, (_, index) =>
		token(`h${index}`, { characterId: `c${index}` }),
	);
	expect(passageParty(many, "cais").ids).toHaveLength(16);
});
