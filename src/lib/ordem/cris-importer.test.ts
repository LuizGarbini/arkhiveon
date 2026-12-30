import { describe, expect, it } from "vitest";
import { characterAttributeScore } from "@/core/rules/ability-scores";
import { enabledSheetModules } from "@/lib/sheet-modules";
import type { Character } from "@/lib/store/types";
import { calculatePV, nexToLevel } from "./calculations";
import { parseCrisCharacterJson } from "./cris-importer";

const KEYS = ["agility", "strength", "intellect", "presence", "vigor"];

describe("parseCrisCharacterJson", () => {
	const sheet = parseCrisCharacterJson({
		nome: "Teste",
		nex: 40,
		classe: "Combatente",
		trilha: "Aniquilador",
		origem: "Policial",
		atributos: { agi: 3, for: 2, int: 0, pre: 1, vig: 2 },
		pericias: { Luta: 10 },
		rituais: [{ nome: "Cicatrização", circulo: 1, elemento: "Sangue" }],
		inventario: [{ nome: "Pistola", categoria: 1, espacos: 1 }],
	});

	it("grava os atributos onde a ficha lê, inclusive o 0", () => {
		expect(KEYS.map((key) => characterAttributeScore(sheet, key))).toEqual([
			3, 2, 0, 1, 2,
		]);
	});

	it("leva NEX, trilha, defesa, rituais, itens e perícias", () => {
		expect(sheet.systemFields).toMatchObject({
			nex: "40",
			trilha: "Aniquilador",
			origem: "Policial",
			defesa: "13",
		});
		expect(sheet.armorClass).toBe(13);
		expect(sheet.spellsList?.[0]).toMatchObject({
			name: "Cicatrização",
			school: "Sangue",
		});
		expect(sheet.inventoryList?.[0]?.name).toBe("Pistola");
		expect(sheet.inventoryList?.[0]?.spaces).toBe(1);
		expect(sheet.notes).toContain("Luta: 10");
	});

	it("a ficha de Ordem mostra o bloco de rituais", () => {
		const kinds = enabledSheetModules(sheet as Character).map((m) => m.kind);
		expect(kinds).toContain("magic");
	});

	it("aceita um arquivo sem listas", () => {
		const empty = parseCrisCharacterJson({});
		expect(empty.spellsList).toEqual([]);
		expect(empty.inventoryList).toEqual([]);
	});
});

it("NEX 99% é o 20º nível", () => {
	expect([5, 50, 95, 99].map(nexToLevel)).toEqual([1, 10, 19, 20]);
	expect(calculatePV("combatente", 2, 99)).toBe(136);
});
