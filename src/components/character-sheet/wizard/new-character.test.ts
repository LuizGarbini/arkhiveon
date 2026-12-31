import { describe, expect, it } from "vitest";
import { buildCharacterFormDefaults } from "../helpers";
import type { CharacterFormValues } from "../types";
import { buildNewCharacter } from "./new-character";

function agent(overrides: Partial<CharacterFormValues>) {
	const values = buildCharacterFormDefaults(
		{ system: "ordem", ...overrides },
		{ forCreation: true },
	);
	// `forCreation` esvazia os números; devolve o que a pessoa digitou.
	Object.assign(values, overrides);
	return buildNewCharacter(values, { system: "ordem", modules: [] });
}

const attributes = (vigor: number, presence: number, agility: number) => ({
	strength: 1,
	systemAttributes: { agility, intellect: 1, presence, vigor },
});

describe("ficha nova de Ordem Paranormal", () => {
	it("combatente em NEX 5% começa com os recursos do livro", () => {
		const saved = agent({
			class: "combatente",
			level: 1,
			...attributes(2, 1, 3),
		});
		expect(saved).toMatchObject({
			health: 22,
			healthMax: 22,
			sanity: 12,
			sanityMax: 12,
			effort: 3,
			effortMax: 3,
			armorClass: 13,
		});
		expect(saved.systemFields).toMatchObject({ pe: "3", peMax: "3" });
	});

	it("ocultista em NEX 15% soma os ganhos por nível", () => {
		const saved = agent({
			class: "ocultista",
			level: 3,
			...attributes(1, 3, 1),
		});
		// PV 12+1 e +2+1 por nível; SAN 20 e +5; PE 4+3 e +4+3.
		expect(saved).toMatchObject({
			healthMax: 19,
			sanityMax: 30,
			effortMax: 21,
		});
	});

	it("o que foi digitado não é recalculado", () => {
		const saved = agent({
			class: "especialista",
			level: 1,
			...attributes(1, 1, 1),
			healthMax: 30,
			sanityMax: 9,
			armorClass: 17,
			systemFields: { peMax: "8" },
		});
		expect(saved).toMatchObject({
			health: 30,
			healthMax: 30,
			sanityMax: 9,
			armorClass: 17,
		});
		expect(saved.systemFields).toEqual({ peMax: "8" });
		expect(saved.effortMax).toBeUndefined();
	});

	it("sem classe conhecida só a Defesa é calculada", () => {
		const saved = agent({ class: "", ...attributes(1, 1, 2) });
		expect(saved).toMatchObject({
			healthMax: 10,
			sanityMax: 0,
			armorClass: 12,
		});
		expect(saved.effortMax).toBeUndefined();
	});

	it("outros sistemas não mudam", () => {
		const values = buildCharacterFormDefaults(
			{ system: "coc" },
			{ forCreation: true },
		);
		const saved = buildNewCharacter(values, { system: "coc", modules: [] });
		expect(saved).toMatchObject({ healthMax: 10, armorClass: 0, sanityMax: 0 });
	});
});
