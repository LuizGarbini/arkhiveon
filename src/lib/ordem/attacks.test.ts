import { describe, expect, it } from "vitest";
import type { Character, OrdemWeaponStats } from "@/lib/store/types";
import { ordemAttacks, ordemWeaponsWithoutDamage } from "./attacks";
import { ordemCrises, ordemCrisisPatch, ordemCrisisTurns } from "./crisis";

const agent = (
	weapon?: OrdemWeaponStats,
	location = "equipped",
	extra: object = {},
) =>
	({
		system: "ordem",
		strength: 2,
		systemAttributes: { agility: 3 },
		customFields: { pericias: { Luta: 10, Pontaria: 5 } },
		inventoryList: [
			{
				id: "w",
				name: "Arma",
				category: "weapon",
				location,
				ordemWeapon: weapon,
			},
		],
		...extra,
	}) as unknown as Character;

describe("ataques de Ordem", () => {
	it("corpo a corpo: Luta com Força, que também entra no dano", () => {
		const [attack] = ordemAttacks(
			agent({
				damage: "1d8+1",
				mode: "melee",
				critRange: 19,
				critMultiplier: 3,
			}),
		);
		expect(attack).toMatchObject({
			pool: { count: 2, keep: "highest" },
			bonus: 10,
			damage: "1d8+3",
			critDamage: "3d8+3",
			critLabel: "19/x3",
		});
	});

	it("ágil, arremesso e disparo trocam perícia e atributo", () => {
		const attack = (mode: OrdemWeaponStats["mode"]) =>
			ordemAttacks(agent({ damage: "1d6", mode, attackBonus: 2 }))[0];
		expect(attack("agile")).toMatchObject({
			pool: { count: 3 },
			bonus: 12,
			damage: "1d6+3",
		});
		expect(attack("thrown")).toMatchObject({
			pool: { count: 3 },
			bonus: 7,
			damage: "1d6+2",
		});
		expect(attack("ranged")).toMatchObject({
			pool: { count: 3 },
			bonus: 7,
			damage: "1d6",
			critDamage: "2d6",
			critLabel: "x2",
		});
	});

	it("arma guardada não ataca; equipada sem dano é avisada", () => {
		expect(
			ordemAttacks(agent({ damage: "1d6", mode: "melee" }, "backpack")),
		).toEqual([]);
		expect(ordemAttacks(agent())).toEqual([]);
		expect(ordemWeaponsWithoutDamage(agent())).toEqual(["Arma"]);
	});
});

describe("morrendo e enlouquecendo", () => {
	it("dependem do PV e da Sanidade; ficha sem Sanidade máxima não conta", () => {
		const sane = agent(undefined, "equipped", { sanity: 5, sanityMax: 12 });
		const broken = { ...sane, sanity: 0 } as Character;
		expect(ordemCrises(sane, 10)).toEqual([]);
		expect(ordemCrises(sane, 0)).toEqual(["dying"]);
		expect(ordemCrises(broken, 0)).toEqual(["dying", "insane"]);
		expect(ordemCrises(broken, null)).toEqual(["insane"]);
		expect(ordemCrises({ ...broken, sanityMax: 0 } as Character, 3)).toEqual(
			[],
		);
	});

	it("conta até 3 sem apagar os outros campos", () => {
		const sheet = agent(undefined, "equipped", { systemFields: { nex: "40" } });
		const patch = ordemCrisisPatch(sheet, "dying", 9);
		expect(patch).toEqual({ systemFields: { nex: "40", turnosMorrendo: "3" } });
		expect(ordemCrisisTurns({ ...sheet, ...patch }, "dying")).toBe(3);
		expect(ordemCrisisTurns(sheet, "insane")).toBe(0);
	});
});
