import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { getCharacterPresetUrl } from "./character-presets";

const CLASSES = [
	"Guerreiro",
	"Maga (wizard)",
	"Ladino",
	"Clérigo",
	"Vampiro",
	"Detetive",
	"classe que ninguém previu",
	"",
];

describe("getCharacterPresetUrl", () => {
	it("escolhe o retrato pela classe e cai no guerreiro sem classe conhecida", () => {
		expect(getCharacterPresetUrl("Guerreiro")).toBe("/presets/warrior.webp");
		expect(getCharacterPresetUrl("Wizard")).toBe("/presets/mage.webp");
		expect(getCharacterPresetUrl("ladino")).toBe("/presets/rogue.webp");
		expect(getCharacterPresetUrl("Clérigo")).toBe("/presets/cleric.webp");
		expect(getCharacterPresetUrl("Necromancer")).toBe("/presets/vampire.webp");
		expect(getCharacterPresetUrl("Detetive")).toBe("/presets/detective.webp");
		expect(getCharacterPresetUrl("")).toBe("/presets/warrior.webp");
	});

	it("aponta para um arquivo que existe, e o PNG antigo continua lá", () => {
		for (const charClass of CLASSES) {
			const url = getCharacterPresetUrl(charClass);
			const file = join(process.cwd(), "public", url);
			expect(existsSync(file), url).toBe(true);
			const legacy = file.replace(/\.webp$/, ".png");
			expect(existsSync(legacy), legacy).toBe(true);
			expect(statSync(file).size).toBeLessThan(statSync(legacy).size / 2);
		}
	});
});
