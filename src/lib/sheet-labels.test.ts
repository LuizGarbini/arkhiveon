import { describe, expect, it } from "vitest";
import { armorLabel, levelLabel, sheetSummaryLine } from "./sheet-labels";

describe("rótulos da ficha por sistema", () => {
	it("D&D continua com CA e Nível", () => {
		expect(armorLabel("dnd5e")).toBe("CA");
		expect(armorLabel(undefined)).toBe("CA");
		expect(
			sheetSummaryLine({
				system: "dnd5e",
				race: "Humana",
				class: "Guerreiro",
				level: 3,
			}),
		).toBe("Humana · Guerreiro · Nível 3");
	});

	it("Ordem Paranormal fala em Defesa e NEX", () => {
		expect(armorLabel("ordem")).toBe("Defesa");
		expect(levelLabel({ system: "ordem", level: 1 })).toBe("NEX 5%");
		expect(levelLabel({ system: "ordem", level: 20 })).toBe("NEX 99%");
		expect(
			sheetSummaryLine({
				system: "ordem",
				race: "Acadêmico",
				class: "combatente",
				level: 3,
			}),
		).toBe("Acadêmico · Combatente · NEX 15%");
	});

	it("Tormenta 20 fala em Defesa e mantém Nível", () => {
		expect(armorLabel("tormenta20")).toBe("Defesa");
		expect(levelLabel({ system: "tormenta20", level: 2 })).toBe("Nível 2");
	});

	it("campos vazios não deixam separador sobrando", () => {
		expect(sheetSummaryLine({ system: "ordem" })).toBe("");
		expect(sheetSummaryLine({ system: "dnd5e", class: "Maga" })).toBe("Maga");
		expect(levelLabel({ system: "dnd5e", level: 0 })).toBeNull();
	});
});
