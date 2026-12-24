import { describe, expect, it } from "vitest";
import { characterAttributeScore } from "./ability-scores";

const KEYS = [
	"strength",
	"dexterity",
	"constitution",
	"intelligence",
	"wisdom",
	"charisma",
] as const;

describe("characterAttributeScore", () => {
	it("ficha antiga com tudo 0 → 10 (como a ficha exibe)", () => {
		const old = Object.fromEntries(KEYS.map((k) => [k, 0]));
		for (const k of KEYS) expect(characterAttributeScore(old, k)).toBe(10);
	});

	it("ausente, null, vazio ou inválido → 10", () => {
		const c = { strength: null, dexterity: "", constitution: "abc" };
		expect(characterAttributeScore(c, "strength")).toBe(10);
		expect(characterAttributeScore(c, "dexterity")).toBe(10);
		expect(characterAttributeScore(c, "constitution")).toBe(10);
		expect(characterAttributeScore({}, "wisdom")).toBe(10);
	});

	it("ficha nova devolve cada valor distinto", () => {
		const c = {
			strength: 8,
			dexterity: 14,
			constitution: 12,
			intelligence: 18,
			wisdom: 10,
			charisma: 3,
		};
		expect(KEYS.map((k) => characterAttributeScore(c, k))).toEqual([
			8, 14, 12, 18, 10, 3,
		]);
	});

	it("string numérica vira número", () => {
		expect(characterAttributeScore({ strength: "15" }, "strength")).toBe(15);
	});

	it("chaves padrão extras e systemAttributes", () => {
		expect(characterAttributeScore({ power: 65 }, "power")).toBe(65);
		expect(
			characterAttributeScore({ systemAttributes: { agility: 7 } }, "agility"),
		).toBe(7);
		expect(
			characterAttributeScore({ systemAttributes: { agility: 0 } }, "agility"),
		).toBe(10);
		expect(characterAttributeScore({}, "agility")).toBe(10);
	});
});

describe("characterAttributeScore em Ordem Paranormal", () => {
	const score = (fields: object, key = "agility") =>
		characterAttributeScore({ system: "ordem", ...fields }, key);

	it("0 é válido e o padrão é 1", () => {
		expect(score({ systemAttributes: { agility: 0 } })).toBe(0);
		expect(score({ strength: 0 }, "strength")).toBe(0);
		expect(score({})).toBe(1);
	});

	it("valores da escala antiga não contam", () => {
		expect(score({ strength: 10 }, "strength")).toBe(1);
		expect(score({ systemAttributes: { agility: 55 } })).toBe(1);
	});

	it("recupera atributos de fichas importadas antes", () => {
		const atributos = { agi: 3, for: 4 };
		expect(score({ customFields: { atributos } })).toBe(3);
		expect(
			score({ strength: 10, systemFields: { atributos } }, "strength"),
		).toBe(4);
	});
});
