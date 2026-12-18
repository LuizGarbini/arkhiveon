import { describe, expect, it } from "vitest";
import type { Character } from "@/lib/store/types";
import { rollAllInitiative } from "@/lib/vtt/combat";
import { ordemResourcePatch, ordemResources } from "./resources";
import {
	ORDEM_SKILLS,
	ordemInitiative,
	ordemInitiativeText,
	ordemSkillBonuses,
	withOrdemSkillBonus,
} from "./skills";

describe("perícias de Ordem", () => {
	it("tem as 28 perícias e lê número, texto e grau do C.R.I.S.", () => {
		expect(ORDEM_SKILLS).toHaveLength(28);
		const bonuses = ordemSkillBonuses({
			pericias: {
				Luta: 10,
				Percepção: "+5",
				tatica: "Veterano",
				"Profissão (Policial)": 5,
				Vontade: "lixo",
			},
		});
		expect(bonuses).toMatchObject({
			luta: 10,
			percepcao: 5,
			tatica: 10,
			profissao: 5,
			vontade: 0,
			crime: 0,
		});
	});

	it("editar troca o valor na mesma chave e preserva o resto", () => {
		expect(
			withOrdemSkillBonus(
				{ nex: 40, pericias: { Percepção: 5, Luta: 10 } },
				"percepcao",
				15,
			),
		).toEqual({ nex: 40, pericias: { Percepção: 15, Luta: 10 } });
		expect(withOrdemSkillBonus(undefined, "crime", 5)).toEqual({
			pericias: { crime: 5 },
		});
	});
});

describe("iniciativa de Ordem", () => {
	const agent = (agility: number, extra = {}) => ({
		system: "ordem",
		systemAttributes: { agility },
		initiative: 0,
		...extra,
	});

	it("mostra os dados e o bônus", () => {
		expect(
			ordemInitiativeText(
				agent(3, { customFields: { pericias: { Iniciativa: 5 } } }),
			),
		).toBe("3d20+5");
		expect(ordemInitiativeText(agent(0))).toBe("2d20 (menor)");
		// Sem bônus na perícia, vale o campo da ficha.
		expect(ordemInitiativeText(agent(1, { initiative: 2 }))).toBe("1d20+2");
		expect(ordemInitiativeText({ system: "dnd5e" })).toBeNull();
	});

	it("no combate vale o maior dado (ou o menor, com Agilidade 0)", () => {
		const roll = (agility: number) => {
			const faces = [4, 17, 9];
			let i = 0;
			const { pool, agility: dexterity } = ordemInitiative(agent(agility));
			return rollAllInitiative(
				[{ id: "a", tokenId: "t", initiative: null, dex: null, sortKey: 0 }],
				() => ({ pool, poolBonus: 5, dexterity }),
				() => (faces[i++] - 0.5) / 20,
			)[0];
		};
		expect(roll(3)).toMatchObject({ initiative: 22, dex: 3 });
		expect(roll(0)).toMatchObject({ initiative: 9, dex: 0 });
	});
});

describe("Sanidade e PE", () => {
	it("o PE do formulário vale mais que o da importação antiga", () => {
		const sheet = {
			sanity: 10,
			sanityMax: 12,
			effort: 3,
			effortMax: 20,
			systemFields: { pe: "8", peMax: "16" },
		} as unknown as Character;
		expect(ordemResources(sheet)).toEqual({
			sanity: { current: 10, max: 12 },
			effort: { current: 8, max: 16 },
		});
		expect(ordemResources({ ...sheet, systemFields: {} }).effort).toEqual({
			current: 3,
			max: 20,
		});
		expect(ordemResourcePatch(sheet, "sanity", 99)).toEqual({ sanity: 12 });
	});
});
