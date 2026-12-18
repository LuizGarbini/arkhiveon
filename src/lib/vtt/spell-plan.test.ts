import { describe, expect, it } from "vitest";
import type { Character } from "@/lib/store/types";
import { areaCells, spellPlan } from "./spell-plan";

const character = {
	system: "dnd5e",
	level: 5,
	wisdom: 16,
	spellAbility: "wisdom",
} as unknown as Character;
const plan = (
	name: string,
	level: number,
	description: string,
	slotLevel: number | null = level || null,
) =>
	spellPlan({
		spell: { name, level, description },
		slotLevel,
		character,
		dc: 14,
		attack: 6,
	});

describe("continuação da magia", () => {
	it("área, teste, metade e círculo maior", () => {
		const text =
			"Cada criatura em uma esfera com raio de 6 metros [20-foot-radius sphere] faz uma salvaguarda de Destreza. Sofre 8d6 pontos de dano ígneo, ou metade do dano se passar.\nEm Círculos Superiores. O dano aumenta em 1d6 para cada círculo do espaço acima do 3º.";
		expect(plan("Bola de Fogo", 3, text)).toMatchObject({
			area: { kind: "sphere", meters: 6 },
			save: { ability: "dexterity", dc: 14 },
			damage: { formula: "8d6", onSuccess: "half" },
		});
		expect(plan("Bola de Fogo", 3, text, 5).damage?.formula).toBe("10d6");
	});
	it("cura soma o modificador de conjuração", () => {
		const text =
			"Uma criatura que você tocar recupera uma quantidade de pontos de vida igual a 1d8 + o modificador da sua habilidade de conjuração.\nEm Círculos Superiores. A cura aumenta em 1d8 para cada círculo do espaço acima do 1º.";
		expect(plan("Curar Ferimentos", 1, text).heal).toBe("1d8+3");
		expect(plan("Curar Ferimentos", 1, text, 2).heal).toBe("2d8+3");
		expect(plan("Curar Ferimentos", 1, text).damage).toBeUndefined();
	});
	it("truque cresce com o nível do personagem e dano não vira cura", () => {
		const text =
			"O alvo deve passar em uma salvaguarda de Destreza ou sofrer 1d8 pontos de dano radiante. O dano aumenta em 1d8 quando você alcança o 5º nível (2d8), 11º nível (3d8) e 17º nível (4d8).";
		expect(plan("Chama Sagrada", 0, text)).toMatchObject({
			save: { ability: "dexterity" },
			damage: { formula: "2d8", onSuccess: "none" },
		});
	});
	it("cone e linha; texto sem números não inventa nada", () => {
		expect(plan("Cone", 1, "em um cone de 4,5 metros").area).toEqual({
			kind: "cone60",
			meters: 4.5,
		});
		expect(plan("Luz", 0, "O objeto emite luz plena.")).toEqual({
			name: "Luz",
			area: undefined,
		});
	});
	it("converte o tamanho para a escala da cena", () => {
		expect(areaCells(6, { gridScaleDistance: 1.5, gridScaleUnit: "m" })).toBe(
			4,
		);
		expect(areaCells(6, { gridScaleDistance: 5, gridScaleUnit: "ft" })).toBe(4);
	});
});
