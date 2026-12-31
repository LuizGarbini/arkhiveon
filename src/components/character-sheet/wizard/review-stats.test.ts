import { describe, expect, it } from "vitest";
import { computeEffectiveStats } from "@/core/rules";
import type { Character, Item } from "@/lib/store";
import { SYSTEM_CONFIG } from "@/lib/systems";
import { buildCharacterFormDefaults } from "../helpers";
import type { CharacterFormValues } from "../types";
import { buildNewCharacter } from "./new-character";
import { buildReviewAbilities, buildReviewStats } from "./review-stats";

function review(overrides: Partial<CharacterFormValues>, items: Item[] = []) {
	const system = overrides.system ?? "dnd5e";
	const config = SYSTEM_CONFIG[system];
	const values = buildCharacterFormDefaults(overrides, { forCreation: true });
	// `forCreation` esvazia os números; devolve o que a pessoa digitou.
	Object.assign(values, overrides);
	const character: Character = {
		...buildNewCharacter(values, { system, modules: [] }),
		id: "x",
		createdAt: 0,
	};
	const stats = computeEffectiveStats(
		character,
		new Map(items.map((item) => [item.id, item])),
	);
	const rows = buildReviewStats(values, character, stats, config);
	return {
		row: (id: string) => rows.find((r) => r.id === id),
		abilities: buildReviewAbilities(values, stats, config),
	};
}

describe("números da revisão", () => {
	it("ladino de nível 3: informa o que foi digitado e calcula o resto", () => {
		const { row, abilities } = review({
			class: "Ladino",
			level: 3,
			dexterity: 16,
			healthMax: 21,
			armorClass: 14,
			initiative: 3,
		});
		expect(row("health")).toMatchObject({
			value: "21 / 21",
			source: "informed",
		});
		expect(row("armorClass")).toMatchObject({
			value: "14",
			source: "informed",
		});
		expect(row("initiative")).toMatchObject({
			value: "+3",
			source: "informed",
		});
		expect(row("proficiency")).toMatchObject({
			value: "+2",
			source: "calculated",
			origin: "Vem do nível 3.",
		});
		expect(row("spellDc")).toMatchObject({ value: "—", source: "missing" });
		expect(row("spellDc")?.origin).toContain("Ficha sem magia");
		expect(abilities.find((a) => a.key === "dexterity")).toMatchObject({
			modifier: "+3",
			assumed: false,
		});
		expect(abilities.find((a) => a.key === "strength")).toMatchObject({
			score: 10,
			modifier: "+0",
			assumed: true,
		});
	});

	it("conjurador: a CD digitada aparece como informada, nunca calculada", () => {
		const { row } = review({
			level: 5,
			spellcastingClass: "Mago",
			spellSaveDc: 15,
			spellAttackBonus: 7,
		});
		expect(row("spellDc")).toMatchObject({ value: "15", source: "informed" });
		expect(row("spellAttack")).toMatchObject({
			value: "+7",
			source: "informed",
		});
		expect(row("proficiency")?.value).toBe("+3");
	});

	it("conjurador sem CD: diz que falta, sem inventar número", () => {
		const { row } = review({ spellcastingClass: "Mago", intelligence: 18 });
		expect(row("spellDc")).toMatchObject({ value: "—", source: "missing" });
		expect(row("spellDc")?.origin).toContain("não calcula");
	});

	it("PV e CA vazios mostram o que será salvo", () => {
		const { row } = review({ dexterity: 14 });
		expect(row("health")).toMatchObject({
			value: "10 / 10",
			source: "default",
		});
		expect(row("armorClass")).toMatchObject({
			value: "12",
			source: "calculated",
		});
		expect(row("armorClass")?.origin).toContain("10 mais a Destreza (+2)");
		expect(review({}).row("armorClass")?.value).toBe("10");
		expect(review({ armorClass: 0 }).row("armorClass")?.value).toBe("0");
		expect(review({ system: "coc" }).row("armorClass")?.value).toBe("—");
	});

	it("agente de Ordem: PV e Defesa vazios saem da classe e dos atributos", () => {
		const { row } = review({
			system: "ordem",
			class: "combatente",
			level: 1,
			strength: 1,
			systemAttributes: { agility: 2, intellect: 1, presence: 1, vigor: 3 },
		});
		expect(row("health")).toMatchObject({
			value: "23 / 23",
			source: "calculated",
		});
		expect(row("health")?.origin).toContain("classe, do Vigor e do NEX");
		expect(row("armorClass")).toMatchObject({
			value: "12",
			source: "calculated",
		});
		// Sem classe escolhida o PV continua no padrão, e a Defesa já é calculada.
		const blank = review({ system: "ordem" });
		expect(blank.row("health")).toMatchObject({ source: "default" });
		expect(blank.row("armorClass")?.value).toBe("11");
	});

	it("talento Robusto e armadura equipada entram pela conta da ficha", () => {
		const armor = {
			id: "couro",
			name: "Couro",
			armor: { armorCategory: "light", baseAc: 11, dexMode: "full" },
		} as unknown as Item;
		const { row } = review(
			{
				level: 4,
				dexterity: 14,
				healthMax: 30,
				featsList: [{ id: "f", name: "Robusto" }] as never,
				inventoryList: [
					{
						id: "e",
						name: "Couro",
						quantity: 1,
						weightLbs: 1,
						location: "equipped",
						campaignItemId: "couro",
					},
				] as never,
			},
			[armor],
		);
		expect(row("health")).toMatchObject({
			value: "30 / 38",
			source: "calculated",
		});
		expect(row("armorClass")).toMatchObject({
			value: "13",
			source: "calculated",
		});
	});

	it("outro sistema não recebe campos nem contas de D&D", () => {
		const { row, abilities } = review({ system: "ordem", armorClass: 15 });
		expect(row("armorClass")?.origin).toContain("não calcula a defesa");
		expect(row("proficiency")).toBeUndefined();
		expect(row("spellDc")).toBeUndefined();
		expect(abilities).toEqual([]);
	});
});
