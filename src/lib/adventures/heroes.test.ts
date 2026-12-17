import { describe, expect, it } from "vitest";
import { FAROL_HEROES, FORJA_HEROES, heroSheet } from "./heroes";

describe.each([
	["Farol", FAROL_HEROES],
	["Forja", FORJA_HEROES],
])("heróis prontos de %s", (_, heroes) => {
	it("quatro fichas de nível 1, uma de cada papel", () => {
		expect(heroes).toHaveLength(4);
		expect(new Set(heroes.map(({ figure }) => figure)).size).toBe(4);
		for (const hero of heroes) {
			const sheet = heroSheet(hero);
			expect(sheet.system).toBe("dnd5e");
			expect(sheet.level).toBe(1);
			expect(sheet.seat).toBe("open");
			expect(sheet.share).toBe("table");
			expect(sheet.figure).toBe(hero.figure);
			expect(sheet.pitch).toBe(hero.pitch);
			expect(sheet.healthMax).toBeGreaterThan(0);
			expect(sheet.characterName).toBe(hero.character.values.characterName);
		}
	});

	it("cada ficha tem peças com ids próprios", () => {
		const [a, b] = [heroSheet(heroes[0]), heroSheet(heroes[0])];
		const ids = (sheet: typeof a) =>
			(sheet.inventoryList ?? []).map(({ id }) => id);
		expect(ids(a).length).toBeGreaterThan(0);
		expect(ids(a)).not.toEqual(ids(b));
	});
});

it("as duas aventuras não repetem nomes", () => {
	const names = [...FAROL_HEROES, ...FORJA_HEROES].map(
		({ character }) => character.values.characterName,
	);
	expect(new Set(names).size).toBe(8);
});
