import { describe, expect, it } from "vitest";
import type { InventoryItem, Item } from "@/lib/store/types";
import {
	articleFor,
	computeArmorClass,
	computeInitiative,
	explainAttack,
	explainDamage,
	proseText,
} from "./combat-stats";
import {
	attunedCount,
	buildEquipmentReport,
	computeAbilityScores,
	computeEffectiveStats,
	computePassivePerception,
	computeSavesBonus,
	computeSpeed,
	computeWeaponItemBonuses,
	defaultSlotFor,
	describeAbilityBonus,
	describeItemEffects,
	describeSpellOrigin,
	effectiveScores,
	equipEntryInSlot,
	equipNewItemInSlot,
	estimateHealthMax,
	isTwoHanded,
	itemSlotOf,
	MAX_ATTUNED_ITEMS,
	resolveSlots,
	setAttunement,
	slotsForItem,
	unequipEntry,
	withoutEquipment,
} from "./equipment";
import { describeLinkCandidate, resolveLinkedEntries } from "./item-links";
import {
	byId,
	longsword,
	ringOfAlertness,
	shield,
	studdedLeather,
	thalia,
} from "./thalia.fixture";
import { buildWeaponAttack, getEquippedWeaponAttacks } from "./weapon-damage";

function make(id: string, data: Partial<Item>): Item {
	return { ...ringOfAlertness, id, name: id, bonuses: undefined, ...data };
}

const gauntlets = make("it-gauntlets", {
	name: "Luvas de Poder de Ogro",
	type: "Item Maravilhoso",
	slot: "hands",
	requiresAttunement: true,
	abilityBonuses: [{ id: "a1", ability: "strength", mode: "set", value: 19 }],
});
const amulet = make("it-amulet", {
	name: "Amuleto da Saúde",
	type: "Amuleto",
	requiresAttunement: true,
	abilityBonuses: [
		{ id: "a2", ability: "constitution", mode: "set", value: 19 },
	],
});
const belt = make("it-belt", {
	name: "Cinto do Gigante",
	type: "Item Maravilhoso",
	slot: "cloak",
	abilityBonuses: [{ id: "a3", ability: "strength", mode: "add", value: 2 }],
});
const boots = make("it-boots", {
	name: "Botas da Velocidade",
	type: "Item Maravilhoso",
	slot: "feet",
	bonuses: [
		{ id: "s1", target: "speed", value: 3 },
		{ id: "s2", target: "speed", value: 6, when: "ao correr" },
	],
});
const protRing = make("it-prot", {
	name: "Anel da Proteção",
	type: "Anel",
	requiresAttunement: true,
	bonuses: [
		{ id: "p1", target: "ac", value: 1 },
		{ id: "p2", target: "saves", value: 1 },
	],
});
const secondRing = make("it-ring2", { name: "Anel de Saltar", type: "Anel" });
const dexGloves = make("it-dexgloves", {
	name: "Luvas da Destreza",
	type: "Item Maravilhoso",
	slot: "hands",
	abilityBonuses: [{ id: "d1", ability: "dexterity", mode: "add", value: 2 }],
});

function entry(
	item: Item,
	location: InventoryItem["location"] = "equipped",
	extra: Partial<InventoryItem> = {},
): InventoryItem {
	return {
		id: `inv-${item.id}`,
		name: item.name,
		quantity: 1,
		weightLbs: 0,
		location,
		campaignItemId: item.id,
		...(item.requiresAttunement ? { isAttuned: true } : {}),
		...extra,
	};
}

function linkedOf(items: Item[], entries: InventoryItem[]) {
	return resolveLinkedEntries(entries, byId(...items));
}

describe("slot do item", () => {
	it("deduz da categoria quando o cadastro não diz", () => {
		expect(itemSlotOf(longsword)).toBe("weapon");
		expect(itemSlotOf(studdedLeather)).toBe("armor");
		expect(itemSlotOf(shield)).toBe("shield");
		expect(itemSlotOf(ringOfAlertness)).toBe("ring");
		expect(itemSlotOf(amulet)).toBe("neck");
	});

	it("o slot escolhido no cadastro vale mais que a categoria", () => {
		expect(itemSlotOf(gauntlets)).toBe("hands");
		expect(itemSlotOf({ ...studdedLeather, slot: "cloak" })).toBe("cloak");
	});

	it("item sem categoria nem slot não cabe em lugar nenhum", () => {
		const wonder = make("w", { type: "Item Maravilhoso" });
		expect(itemSlotOf(wonder)).toBeUndefined();
		expect(slotsForItem(wonder)).toEqual([]);
	});

	it("anel cabe nos quatro anéis, escudo só na mão secundária", () => {
		expect(slotsForItem(ringOfAlertness)).toEqual([
			"ring1",
			"ring2",
			"ring3",
			"ring4",
		]);
		expect(slotsForItem(shield)).toEqual(["offHand"]);
		expect(slotsForItem(longsword)).toEqual(["mainHand", "offHand"]);
	});

	it("brinco, bracelete, cinto e braçadeiras vão para o próprio slot", () => {
		expect(itemSlotOf({ type: "Brinco" })).toBe("earring");
		expect(itemSlotOf({ type: "earring" })).toBe("earring");
		expect(itemSlotOf({ type: "Bracelete" })).toBe("bracelet");
		expect(itemSlotOf({ type: "Cinto" })).toBe("belt");
		expect(itemSlotOf({ type: "Braçadeiras" })).toBe("bracers");
		expect(itemSlotOf({ type: "bracadeira" })).toBe("bracers");
		expect(itemSlotOf({ type: "Braçadeira" })).toBe("bracers");
		expect(itemSlotOf({ type: "Brincos" })).toBe("earring");
		expect(itemSlotOf({ type: "brincos" })).toBe("earring");
		expect(slotsForItem({ type: "Brinco" })).toEqual(["earring"]);
		expect(slotsForItem({ type: "Brincos" })).toEqual(["earring"]);
		expect(slotsForItem({ type: "Bracelete" })).toEqual(["bracelet"]);
		expect(slotsForItem({ type: "Cinto" })).toEqual(["belt"]);
		expect(slotsForItem({ type: "Braçadeira" })).toEqual(["bracers"]);
	});

	it("Braçadeira, Brincos, Bracelete e Cinto equipados ocupam o slot sem escolha manual", () => {
		const bracers = make("slot-type-bracers", {
			name: "Braçadeiras da Defesa",
			type: "Braçadeira",
			slot: undefined,
		});
		const earrings = make("slot-type-earrings", {
			name: "Argolas da Corte",
			type: "Brincos",
			slot: undefined,
		});
		const bracelet = make("slot-type-bracelet", {
			name: "Bracelete Ágil",
			type: "Bracelete",
			slot: undefined,
		});
		const wornBelt = make("slot-type-belt", {
			name: "Cinto do Gigante",
			type: "Cinto",
			slot: undefined,
		});
		const placed = resolveSlots(
			linkedOf(
				[bracers, earrings, bracelet, wornBelt],
				[entry(bracers), entry(earrings), entry(bracelet), entry(wornBelt)],
			),
		);
		expect(placed.bySlot.get("bracers")?.item.name).toBe(
			"Braçadeiras da Defesa",
		);
		expect(placed.bySlot.get("earring")?.item.name).toBe("Argolas da Corte");
		expect(placed.bySlot.get("bracelet")?.item.name).toBe("Bracelete Ágil");
		expect(placed.bySlot.get("belt")?.item.name).toBe("Cinto do Gigante");
		expect(placed.unslotted).toEqual([]);
	});
});

describe("bônus nos slots novos", () => {
	const earring = make("slot-ear", {
		name: "Brinco da Persuasão",
		type: "Brinco",
		slot: "earring",
		requiresAttunement: false,
		abilityBonuses: [{ id: "e", ability: "charisma", mode: "add", value: 2 }],
	});
	const bracelet = make("slot-brace", {
		name: "Bracelete Ágil",
		type: "Bracelete",
		slot: "bracelet",
		requiresAttunement: false,
		abilityBonuses: [{ id: "b", ability: "dexterity", mode: "add", value: 1 }],
	});
	const wornBelt = make("slot-belt", {
		name: "Cinto do Gigante do Fogo",
		type: "Cinto",
		slot: "belt",
		requiresAttunement: false,
		abilityBonuses: [{ id: "c", ability: "strength", mode: "add", value: 2 }],
	});
	const bracers = make("slot-bracers", {
		name: "Braçadeiras da Defesa",
		type: "Braçadeiras",
		slot: "bracers",
		requiresAttunement: false,
		abilityBonuses: [
			{ id: "d", ability: "constitution", mode: "add", value: 1 },
		],
	});
	const ring3 = make("slot-ring3", {
		name: "Anel do Terceiro Dedo",
		type: "Anel",
		requiresAttunement: false,
		bonuses: [{ id: "ac", target: "ac", value: 1 }],
	});
	const ring4 = make("slot-ring4", {
		name: "Anel do Quarto Dedo",
		type: "Anel",
		requiresAttunement: false,
		bonuses: [{ id: "sv", target: "saves", value: 1 }],
	});

	it("soma o que está equipado em brinco, bracelete, cinto, braçadeiras, anel 3 e anel 4", () => {
		const pieces = [earring, bracelet, wornBelt, bracers, ring3, ring4];
		const inventory = [
			entry(earring, "equipped", { slot: "earring" }),
			entry(bracelet, "equipped", { slot: "bracelet" }),
			entry(wornBelt, "equipped", { slot: "belt" }),
			entry(bracers, "equipped", { slot: "bracers" }),
			entry(ring3, "equipped", { slot: "ring3" }),
			entry(ring4, "equipped", { slot: "ring4" }),
		];
		const stats = computeEffectiveStats(
			{
				...thalia,
				strength: 10,
				dexterity: 10,
				constitution: 10,
				charisma: 10,
				armorClass: 10,
				inventoryList: inventory,
			},
			byId(...pieces),
		);
		const { bySlot } = resolveSlots(stats.linked);
		expect(bySlot.get("earring")?.item.id).toBe(earring.id);
		expect(bySlot.get("bracelet")?.item.id).toBe(bracelet.id);
		expect(bySlot.get("belt")?.item.id).toBe(wornBelt.id);
		expect(bySlot.get("bracers")?.item.id).toBe(bracers.id);
		expect(bySlot.get("ring3")?.item.id).toBe(ring3.id);
		expect(bySlot.get("ring4")?.item.id).toBe(ring4.id);
		expect(stats.abilities.charisma.total).toBe(12);
		expect(stats.abilities.dexterity.total).toBe(11);
		expect(stats.abilities.strength.total).toBe(12);
		expect(stats.abilities.constitution.total).toBe(11);
		expect(stats.ac.total).toBe(11);
		expect(stats.saves.total).toBe(1);
	});

	it("ficha antiga, sem os slots novos, continua somando o que já vestia", () => {
		const linked = linkedOf(
			[gauntlets, amulet],
			[entry(gauntlets), entry(amulet)],
		);
		const { bySlot } = resolveSlots(linked);
		expect(bySlot.get("hands")?.item.id).toBe(gauntlets.id);
		expect(bySlot.get("neck")?.item.id).toBe(amulet.id);
		expect(bySlot.has("earring")).toBe(false);
		expect(bySlot.has("bracelet")).toBe(false);
		expect(bySlot.has("belt")).toBe(false);
		expect(bySlot.has("bracers")).toBe(false);
		expect(bySlot.has("ring3")).toBe(false);
		expect(bySlot.has("ring4")).toBe(false);
		const stats = computeAbilityScores(
			{ ...thalia, strength: 14, constitution: 14 },
			linked,
		);
		expect(stats.strength.total).toBe(19);
		expect(stats.constitution.total).toBe(19);
	});
});

describe("resolveSlots", () => {
	it("respeita o slot gravado", () => {
		const items = [ringOfAlertness, secondRing];
		const linked = linkedOf(items, [
			entry(ringOfAlertness, "equipped", { slot: "ring2" }),
			entry(secondRing, "equipped", { slot: "ring1" }),
		]);
		const { bySlot } = resolveSlots(linked);
		expect(bySlot.get("ring2")?.item.id).toBe(ringOfAlertness.id);
		expect(bySlot.get("ring1")?.item.id).toBe(secondRing.id);
	});

	it("ficha antiga (sem slot) é encaixada no primeiro livre, sem sobrepor", () => {
		const linked = linkedOf(
			[longsword, shield, ringOfAlertness, secondRing],
			[
				entry(shield),
				entry(longsword),
				entry(ringOfAlertness),
				entry(secondRing),
			],
		);
		const { bySlot, unslotted } = resolveSlots(linked);
		expect(bySlot.get("offHand")?.item.id).toBe(shield.id);
		expect(bySlot.get("mainHand")?.item.id).toBe(longsword.id);
		expect(bySlot.get("ring1")?.item.id).toBe(ringOfAlertness.id);
		expect(bySlot.get("ring2")?.item.id).toBe(secondRing.id);
		expect(unslotted).toEqual([]);
	});

	it("o terceiro e o quarto anel sem slot gravado ocupam Anel 3 e Anel 4", () => {
		const third = make("it-ring3", { name: "Anel 3", type: "Anel" });
		const fourth = make("it-ring4", { name: "Anel 4", type: "Anel" });
		const fifth = make("it-ring5", { name: "Anel extra", type: "Anel" });
		const linked = linkedOf(
			[ringOfAlertness, secondRing, third, fourth, fifth],
			[
				entry(ringOfAlertness),
				entry(secondRing),
				entry(third),
				entry(fourth),
				entry(fifth),
			],
		);
		const { bySlot, unslotted } = resolveSlots(linked);
		expect(bySlot.get("ring3")?.item.id).toBe(third.id);
		expect(bySlot.get("ring4")?.item.id).toBe(fourth.id);
		expect(unslotted.map((l) => l.item.id)).toEqual([fifth.id]);
	});

	it("o que não cabe em nenhum slot vai para 'unslotted'", () => {
		const wonder = make("w", { type: "Item Maravilhoso" });
		const linked = linkedOf([wonder], [entry(wonder)]);
		expect(resolveSlots(linked).unslotted).toHaveLength(1);
	});

	it("slot gravado que não combina com o item é ignorado", () => {
		const linked = linkedOf(
			[shield],
			[entry(shield, "equipped", { slot: "head" })],
		);
		expect(resolveSlots(linked).bySlot.get("offHand")?.item.id).toBe(shield.id);
	});

	it("mochila não ocupa slot", () => {
		const linked = linkedOf([longsword], [entry(longsword, "backpack")]);
		expect(resolveSlots(linked).bySlot.size).toBe(0);
	});
});

describe("atributos efetivos", () => {
	const sheet = { ...thalia, strength: 14, constitution: 14 };

	it("'fixa em' sobe o atributo (FOR 14 → 19)", () => {
		const stats = computeAbilityScores(
			sheet,
			linkedOf([gauntlets], [entry(gauntlets)]),
		);
		expect(stats.strength.total).toBe(19);
		expect(stats.strength.base).toBe(14);
		expect(stats.strength.delta).toBe(5);
		expect(stats.strength.parts.map((p) => p.kind)).toEqual(["base", "set"]);
	});

	it("'fixa em' não rebaixa quem já tem mais", () => {
		const strong = { ...thalia, strength: 21 };
		const stats = computeAbilityScores(
			strong,
			linkedOf([gauntlets], [entry(gauntlets)]),
		);
		expect(stats.strength.total).toBe(21);
		expect(stats.strength.parts).toHaveLength(1);
	});

	it("com duas fixas vale a maior", () => {
		const weak = make("g2", {
			slot: "head",
			abilityBonuses: [
				{ id: "x", ability: "strength", mode: "set", value: 17 },
			],
		});
		const stats = computeAbilityScores(
			sheet,
			linkedOf([gauntlets, weak], [entry(gauntlets), entry(weak)]),
		);
		expect(stats.strength.total).toBe(19);
	});

	it("soma depois de fixar: fixa 19, +2 do cinto = 21", () => {
		const stats = computeAbilityScores(
			sheet,
			linkedOf([gauntlets, belt], [entry(gauntlets), entry(belt)]),
		);
		expect(stats.strength.total).toBe(21);
		expect(stats.strength.parts.map((p) => p.kind)).toEqual([
			"base",
			"set",
			"add",
		]);
	});

	it("nunca passa de 30", () => {
		const huge = make("h", {
			slot: "head",
			abilityBonuses: [
				{ id: "x", ability: "strength", mode: "add", value: 20 },
			],
		});
		const stats = computeAbilityScores(sheet, linkedOf([huge], [entry(huge)]));
		expect(stats.strength.total).toBe(30);
	});

	it("item na mochila não conta", () => {
		const stats = computeAbilityScores(
			sheet,
			linkedOf([gauntlets], [entry(gauntlets, "backpack")]),
		);
		expect(stats.strength.total).toBe(14);
	});

	it("item que exige sintonização só conta sintonizado", () => {
		const stats = computeAbilityScores(
			sheet,
			linkedOf(
				[gauntlets],
				[entry(gauntlets, "equipped", { isAttuned: false })],
			),
		);
		expect(stats.strength.total).toBe(14);
	});

	it("ficha sem atributo salvo usa 10 como base", () => {
		const stats = computeAbilityScores({}, []);
		expect(stats.wisdom.total).toBe(10);
		expect(stats.wisdom.delta).toBe(0);
	});

	it("ignora bônus com atributo ou modo inválido", () => {
		const bad = make("bad", {
			slot: "head",
			abilityBonuses: [
				// biome-ignore lint/suspicious/noExplicitAny: dado corrompido de propósito
				{ id: "1", ability: "luck" as any, mode: "add", value: 5 },
				// biome-ignore lint/suspicious/noExplicitAny: dado corrompido de propósito
				{ id: "2", ability: "strength", mode: "mult" as any, value: 5 },
				{ id: "3", ability: "strength", mode: "add", value: Number.NaN },
			],
		});
		const stats = computeAbilityScores(sheet, linkedOf([bad], [entry(bad)]));
		expect(stats.strength.total).toBe(14);
	});

	it("effectiveScores devolve os seis totais", () => {
		const stats = computeAbilityScores(
			sheet,
			linkedOf([gauntlets, amulet], [entry(gauntlets), entry(amulet)]),
		);
		const scores = effectiveScores(stats);
		expect(scores.strength).toBe(19);
		expect(scores.constitution).toBe(19);
		expect(scores.dexterity).toBe(sheet.dexterity);
	});
});

describe("efeito dos atributos nas contas de combate", () => {
	it("o acerto da arma usa a Força com itens", () => {
		const longsword1 = longsword;
		const linked = linkedOf(
			[longsword1, gauntlets],
			[entry(longsword1, "equipped", { proficient: true }), entry(gauntlets)],
		);
		const stats = computeAbilityScores({ ...thalia, strength: 14 }, linked);
		const resolved = [
			{
				id: "w",
				name: "Espada",
				quantity: 1,
				weightLbs: 0,
				location: "equipped" as const,
				category: "weapon" as const,
				weapon: {
					damageDice: "1d8",
					damageType: "slashing" as const,
					ability: "strength" as const,
					magicBonus: 1,
					proficient: true,
					extraDamage: [],
				},
			},
		];
		const withItems = getEquippedWeaponAttacks(
			resolved,
			effectiveScores(stats),
			3,
		)[0];
		const without = getEquippedWeaponAttacks(resolved, { strength: 14 }, 3)[0];
		// FOR 14 (+2) → 19 (+4): +2 no acerto e +2 no dano.
		expect(withItems.attackBonus - without.attackBonus).toBe(2);
		expect(
			buildWeaponAttack(resolved[0], { strength: 19 }, 3).attackBonus,
		).toBe(withItems.attackBonus);
	});

	it("a CA sem armadura acompanha a Destreza dos itens", () => {
		const sheet = { ...thalia, dexterity: 12, armorClass: 11 };
		const linked = linkedOf([dexGloves], [entry(dexGloves)]);
		const stats = computeAbilityScores(sheet, linked);
		// DES 12 (+1) → 14 (+2): a CA digitada ganha +1.
		const ac = computeArmorClass(sheet, linked, stats.dexterity.total);
		expect(ac.total).toBe(12);
		expect(ac.source).toBe("items");
		expect(computeArmorClass(sheet, linked).total).toBe(11);
	});

	it("a CA com armadura usa a Destreza com itens (respeitando o teto)", () => {
		const sheet = { ...thalia, dexterity: 12 };
		const medium = {
			...studdedLeather,
			armor: {
				baseAc: 14,
				dexMode: "max2" as const,
				armorCategory: "medium" as const,
			},
		};
		const linked = linkedOf(
			[medium, dexGloves],
			[entry(medium), entry(dexGloves)],
		);
		const stats = computeAbilityScores(sheet, linked);
		expect(computeArmorClass(sheet, linked, stats.dexterity.total).total).toBe(
			16,
		);
	});

	it("a iniciativa sobe com a Destreza dos itens e mantém o ajuste da ficha", () => {
		// ficha: DES 12 (+1) e iniciativa digitada +3 (ajuste de +2)
		const sheet = { ...thalia, dexterity: 12, initiative: 3 };
		const linked = linkedOf([dexGloves], [entry(dexGloves)]);
		const stats = computeAbilityScores(sheet, linked);
		const init = computeInitiative(sheet, linked, stats.dexterity.total);
		expect(init.total).toBe(4);
		expect(init.source).toBe("items");
		expect(computeInitiative(sheet, linked).total).toBe(3);
	});

	it("sem item que mexa em Destreza, CA e iniciativa seguem o valor da ficha", () => {
		const linked = linkedOf([gauntlets], [entry(gauntlets)]);
		const stats = computeAbilityScores(thalia, linked);
		expect(
			computeArmorClass(thalia, linked, stats.dexterity.total).source,
		).toBe("manual");
		expect(
			computeInitiative(thalia, linked, stats.dexterity.total).source,
		).toBe("manual");
	});
});

describe("deslocamento e salvaguardas", () => {
	it("soma o deslocamento e ignora o que tem condição", () => {
		const speed = computeSpeed({ speed: 9 }, linkedOf([boots], [entry(boots)]));
		expect(speed.base).toBe(9);
		expect(speed.total).toBe(12);
		expect(speed.parts).toEqual([{ label: boots.name, value: 3 }]);
	});

	it("bota na mochila não soma", () => {
		const speed = computeSpeed(
			{ speed: 9 },
			linkedOf([boots], [entry(boots, "backpack")]),
		);
		expect(speed.total).toBe(9);
	});

	it("soma salvaguardas só de item sintonizado", () => {
		const on = computeSavesBonus(linkedOf([protRing], [entry(protRing)]));
		expect(on.total).toBe(1);
		const off = computeSavesBonus(
			linkedOf([protRing], [entry(protRing, "equipped", { isAttuned: false })]),
		);
		expect(off.total).toBe(0);
	});
});

describe("PV estimado", () => {
	it("CON 14 → 19 em nível 7: +2 por nível", () => {
		expect(
			estimateHealthMax({
				healthMax: 58,
				level: 7,
				baseCon: 14,
				effectiveCon: 19,
			}),
		).toEqual({ from: 58, to: 72, perLevel: 2 });
	});

	it("sem mudança de modificador não há estimativa", () => {
		expect(
			estimateHealthMax({
				healthMax: 58,
				level: 7,
				baseCon: 14,
				effectiveCon: 15,
			}),
		).toBeNull();
	});

	it("sem PV máximo salvo não estima", () => {
		expect(
			estimateHealthMax({
				healthMax: 0,
				level: 3,
				baseCon: 10,
				effectiveCon: 18,
			}),
		).toBeNull();
	});

	it("nunca cai abaixo de 1 PV por nível", () => {
		const r = estimateHealthMax({
			healthMax: 10,
			level: 5,
			baseCon: 16,
			effectiveCon: 4,
		});
		expect(r?.to).toBe(5);
	});
});

describe("equipar e desequipar", () => {
	const items = [
		longsword,
		shield,
		ringOfAlertness,
		secondRing,
		gauntlets,
		protRing,
	];
	const map = byId(...items);

	it("equipa uma entrada da mochila no slot e grava o slot", () => {
		const inv = [entry(longsword, "backpack")];
		const { inventory, displaced } = equipEntryInSlot(
			inv,
			map,
			`inv-${longsword.id}`,
			"mainHand",
		);
		expect(inventory[0]).toMatchObject({
			location: "equipped",
			slot: "mainHand",
		});
		expect(displaced).toBeUndefined();
	});

	it("troca: quem estava no slot volta para a mochila, sem slot", () => {
		const inv = [
			entry(ringOfAlertness, "equipped", { slot: "ring1" }),
			entry(secondRing, "backpack"),
		];
		const out = equipEntryInSlot(inv, map, `inv-${secondRing.id}`, "ring1");
		const old = out.inventory.find((e) => e.id === `inv-${ringOfAlertness.id}`);
		expect(old?.location).toBe("backpack");
		expect(old?.slot).toBeUndefined();
		expect(out.displaced?.id).toBe(`inv-${ringOfAlertness.id}`);
		const next = out.inventory.find((e) => e.id === `inv-${secondRing.id}`);
		expect(next).toMatchObject({ location: "equipped", slot: "ring1" });
	});

	it("não equipa em slot que o item não comporta", () => {
		const inv = [entry(shield, "backpack")];
		const out = equipEntryInSlot(inv, map, `inv-${shield.id}`, "head");
		expect(out.inventory).toEqual(inv);
	});

	it("entrada inexistente não muda nada", () => {
		const inv = [entry(longsword, "backpack")];
		expect(equipEntryInSlot(inv, map, "nada", "mainHand").inventory).toEqual(
			inv,
		);
	});

	it("item novo da campanha vira entrada vinculada já equipada", () => {
		const out = equipNewItemInSlot([], map, shield, "offHand", {
			newId: () => "novo",
		});
		expect(out.inventory).toHaveLength(1);
		expect(out.inventory[0]).toMatchObject({
			id: "novo",
			campaignItemId: shield.id,
			location: "equipped",
			slot: "offHand",
		});
	});

	it("item novo em slot errado não cria nada", () => {
		expect(equipNewItemInSlot([], map, shield, "head").inventory).toEqual([]);
	});

	it("desequipar leva para a mochila e limpa o slot", () => {
		const inv = [entry(longsword, "equipped", { slot: "mainHand" })];
		const [out] = unequipEntry(inv, `inv-${longsword.id}`);
		expect(out.location).toBe("backpack");
		expect(out.slot).toBeUndefined();
	});

	it("não muta o inventário recebido", () => {
		const inv = [entry(longsword, "backpack")];
		const snapshot = structuredClone(inv);
		equipEntryInSlot(inv, map, `inv-${longsword.id}`, "mainHand");
		unequipEntry(inv, `inv-${longsword.id}`);
		expect(inv).toEqual(snapshot);
	});
});

const greatsword = make("greatsword", {
	name: "Espadão da Aurora",
	type: "Arma",
	requiresAttunement: false,
	weapon: {
		damageDice: "2d6",
		damageType: "slashing",
		magicBonus: 1,
		ability: "strength",
		weaponCategory: "martial",
		properties: ["two_handed", "heavy"],
		customProperties: [],
		extraDamage: [],
	},
});
const dagger = make("dagger", {
	name: "Adaga",
	type: "Arma",
	requiresAttunement: false,
	weapon: {
		damageDice: "1d4",
		damageType: "piercing",
		ability: "dexterity",
		weaponCategory: "simple",
		properties: ["light", "finesse"],
		customProperties: [],
		extraDamage: [],
	},
});
const bracers = make("bracers", {
	name: "Braçadeiras do Duelista",
	type: "Item Maravilhoso",
	slot: "hands",
	requiresAttunement: false,
	bonuses: [
		{ id: "x1", target: "attack", value: 1 },
		{ id: "x2", target: "damage", value: 2 },
		{ id: "x3", target: "damage", value: 5, when: "contra mortos-vivos" },
	],
});

describe("arma de duas mãos", () => {
	const map = byId(greatsword, shield, dagger, longsword);

	it("só cabe na mão principal", () => {
		expect(isTwoHanded(greatsword)).toBe(true);
		expect(isTwoHanded(longsword)).toBe(false);
		expect(slotsForItem(greatsword)).toEqual(["mainHand"]);
		expect(slotsForItem(longsword)).toEqual(["mainHand", "offHand"]);
	});

	it("equipar o espadão tira o escudo e a arma que estavam nas mãos", () => {
		const inv = [
			entry(longsword, "equipped", { slot: "mainHand" }),
			entry(shield, "equipped", { slot: "offHand" }),
			entry(greatsword, "backpack"),
		];
		const out = equipEntryInSlot(inv, map, `inv-${greatsword.id}`, "mainHand");
		expect(out.displacedAll.map((e) => e.id).sort()).toEqual(
			[`inv-${longsword.id}`, `inv-${shield.id}`].sort(),
		);
		for (const id of [`inv-${longsword.id}`, `inv-${shield.id}`]) {
			const e = out.inventory.find((x) => x.id === id);
			expect(e).toMatchObject({ location: "backpack" });
			expect(e?.slot).toBeUndefined();
		}
		expect(
			out.inventory.find((e) => e.id === `inv-${greatsword.id}`),
		).toMatchObject({ location: "equipped", slot: "mainHand" });
	});

	it("equipar escudo com o espadão nas mãos devolve o espadão", () => {
		const inv = [
			entry(greatsword, "equipped", { slot: "mainHand" }),
			entry(shield, "backpack"),
		];
		const out = equipEntryInSlot(inv, map, `inv-${shield.id}`, "offHand");
		expect(out.displacedAll.map((e) => e.id)).toEqual([`inv-${greatsword.id}`]);
		expect(
			out.inventory.find((e) => e.id === `inv-${shield.id}`),
		).toMatchObject({
			location: "equipped",
			slot: "offHand",
		});
	});

	it("não deixa pôr o espadão na mão secundária", () => {
		const inv = [entry(greatsword, "backpack")];
		const out = equipEntryInSlot(inv, map, `inv-${greatsword.id}`, "offHand");
		expect(out.inventory).toEqual(inv);
	});

	it("sem conflito não tira ninguém", () => {
		const inv = [entry(greatsword, "backpack")];
		const out = equipEntryInSlot(inv, map, `inv-${greatsword.id}`, "mainHand");
		expect(out.displacedAll).toEqual([]);
	});

	it("o boneco mostra a mão secundária bloqueada", () => {
		const linked = linkedOf(
			[greatsword],
			[entry(greatsword, "equipped", { slot: "mainHand" })],
		);
		const slots = resolveSlots(linked);
		expect(slots.twoHanded?.item.id).toBe(greatsword.id);
		expect(slots.bySlot.has("offHand")).toBe(false);
	});

	it("ficha antiga com espadão + escudo: o escudo fica de fora e não soma CA", () => {
		const sheet = { ...thalia, armorClass: 11 } as typeof thalia;
		const withBoth = computeEffectiveStats(
			{
				...sheet,
				inventoryList: [
					entry(greatsword, "equipped"),
					entry(shield, "equipped"),
				],
			},
			map,
		);
		expect(withBoth.blockedByTwoHanded.map((l) => l.item.id)).toEqual([
			shield.id,
		]);
		expect(withBoth.ac.total).toBe(11);
		const withShieldOnly = computeEffectiveStats(
			{ ...sheet, inventoryList: [entry(shield, "equipped")] },
			map,
		);
		expect(withShieldOnly.ac.total).toBe(13);
	});

	it("uma arma de uma mão com escudo convive normalmente", () => {
		const linked = linkedOf(
			[longsword, shield],
			[
				entry(longsword, "equipped", { slot: "mainHand" }),
				entry(shield, "equipped", { slot: "offHand" }),
			],
		);
		const slots = resolveSlots(linked);
		expect(slots.blockedByTwoHanded).toEqual([]);
		expect(slots.bySlot.size).toBe(2);
	});

	it("o espadão e o escudo não se bloqueiam fora das mãos", () => {
		// só o espadão equipado: nada bloqueado
		const linked = linkedOf(
			[greatsword],
			[entry(greatsword, "equipped", { slot: "mainHand" })],
		);
		expect(resolveSlots(linked).blockedByTwoHanded).toEqual([]);
	});
});

describe("bônus de acerto e dano dos itens", () => {
	const sheet = { ...thalia, strength: 14, system: "dnd5e" } as typeof thalia;
	const weaponEntry = (id: string) => ({
		id,
		name: "Espada",
		quantity: 1,
		weightLbs: 0,
		location: "equipped" as const,
		category: "weapon" as const,
		weapon: {
			damageDice: "1d8",
			damageType: "slashing" as const,
			ability: "strength" as const,
			proficient: true,
			extraDamage: [],
		},
	});

	it("soma acerto e dano de itens equipados, ignorando os condicionais", () => {
		const bonuses = computeWeaponItemBonuses(
			linkedOf([bracers], [entry(bracers)]),
		);
		expect(bonuses.attack).toEqual([{ label: bracers.name, value: 1 }]);
		expect(bonuses.damage).toEqual([{ label: bracers.name, value: 2 }]);
	});

	it("item na mochila não soma", () => {
		const bonuses = computeWeaponItemBonuses(
			linkedOf([bracers], [entry(bracers, "backpack")]),
		);
		expect(bonuses).toEqual({ attack: [], damage: [] });
	});

	it("entra no acerto e no dano da arma, com a origem na conta", () => {
		const stats = computeEffectiveStats(
			{
				...sheet,
				inventoryList: [entry(bracers, "equipped", { slot: "hands" })],
			},
			byId(bracers),
		);
		const attack = buildWeaponAttack(
			weaponEntry("w1"),
			stats.scores,
			3,
			stats.weaponBonuses,
		);
		// prof 3 + FOR 14 (+2) + braçadeiras +1 = +6 ; dano 1d8 + 2 + 2 = 1d8+4
		expect(attack.attackBonus).toBe(6);
		expect(attack.formula).toBe("1d8+4");
		expect(attack.attackParts.at(-1)).toMatchObject({
			label: bracers.name,
			value: 1,
			source: "item",
		});
		expect(attack.damageParts.at(-1)).toMatchObject({
			origin: "item",
			flat: 2,
		});
	});

	it("sem itens o ataque é o mesmo de antes", () => {
		const bare = buildWeaponAttack(weaponEntry("w1"), { strength: 14 }, 3);
		expect(bare.attackBonus).toBe(5);
		expect(bare.formula).toBe("1d8+2");
	});

	it("a explicação cita o item que deu o bônus", () => {
		const attack = buildWeaponAttack(weaponEntry("w1"), { strength: 14 }, 3, {
			attack: [{ label: "Braçadeiras do Duelista", value: 1 }],
			damage: [{ label: "Braçadeiras do Duelista", value: 2 }],
		});
		expect(proseText(explainAttack(attack).sentence)).toContain(
			"as Braçadeiras do Duelista dão +1",
		);
		expect(proseText(explainDamage(attack).sentence)).toContain(
			"as Braçadeiras do Duelista dão +2",
		);
	});

	it("o artigo e o verbo concordam com nomes no plural", () => {
		expect(articleFor("Botas da Velocidade")).toBe("as");
		expect(articleFor("Óculos de Visão")).toBe("os");
		expect(articleFor("Anel da Proteção")).toBe("o");
		expect(articleFor("Espada Longa")).toBe("a");
	});

	it("espadão de duas mãos com FOR de itens: acerto e dano sobem juntos", () => {
		const inv = [
			entry(greatsword, "equipped", { slot: "mainHand" }),
			entry(gauntlets, "equipped", { slot: "hands" }),
		];
		const stats = computeEffectiveStats(
			{ ...sheet, inventoryList: inv },
			byId(greatsword, gauntlets),
		);
		const resolved = [
			{
				...weaponEntry("g"),
				weapon: {
					...weaponEntry("g").weapon,
					damageDice: "2d6",
					magicBonus: 1,
				},
			},
		];
		const attack = buildWeaponAttack(resolved[0], stats.scores, 3);
		// FOR 19 (+4): prof 3 + 4 + mágica 1 = +8 ; dano 2d6+5
		expect(attack.attackBonus).toBe(8);
		expect(attack.formula).toBe("2d6+5");
	});
});

describe("percepção passiva", () => {
	const sheet = { proficiencyBonus: 3, level: 7 } as typeof thalia;

	it("10 + modificador de SAB, sem proficiência", () => {
		expect(computePassivePerception(sheet, 14)).toBe(12);
	});

	it("soma a proficiência, e dobra com especialização", () => {
		const prof = {
			...sheet,
			skillProficiencies: { perception: "proficient" },
		} as typeof thalia;
		const expert = {
			...sheet,
			skillProficiencies: { perception: "expertise" },
		} as typeof thalia;
		expect(computePassivePerception(prof, 14)).toBe(15);
		expect(computePassivePerception(expert, 14)).toBe(18);
	});

	it("usa a Sabedoria dos itens: SAB 11 → 19 muda o passivo", () => {
		expect(computePassivePerception(sheet, 11)).toBe(10);
		expect(computePassivePerception(sheet, 19)).toBe(14);
	});

	it("sem bônus de proficiência salvo, calcula pelo nível", () => {
		const noPb = {
			level: 9,
			skillProficiencies: { perception: "proficient" },
		} as unknown as typeof thalia;
		// nível 9 → +4
		expect(computePassivePerception(noPb, 10)).toBe(14);
	});
});

describe("slot padrão e ficha sem equipamento", () => {
	it("sugere o primeiro slot livre; ocupados, o primeiro (troca)", () => {
		const linkedOne = linkedOf(
			[ringOfAlertness],
			[entry(ringOfAlertness, "equipped", { slot: "ring1" })],
		);
		expect(defaultSlotFor(secondRing, linkedOne)).toBe("ring2");
		const both = linkedOf(
			[ringOfAlertness, protRing],
			[
				entry(ringOfAlertness, "equipped", { slot: "ring1" }),
				entry(protRing, "equipped", { slot: "ring2" }),
			],
		);
		expect(defaultSlotFor(secondRing, both)).toBe("ring3");
		const third = make("it-ring3", { type: "Anel" });
		const fourth = make("it-ring4", { type: "Anel" });
		const full = linkedOf(
			[ringOfAlertness, protRing, third, fourth],
			[
				entry(ringOfAlertness, "equipped", { slot: "ring1" }),
				entry(protRing, "equipped", { slot: "ring2" }),
				entry(third, "equipped", { slot: "ring3" }),
				entry(fourth, "equipped", { slot: "ring4" }),
			],
		);
		expect(defaultSlotFor(secondRing, full)).toBe("ring1");
		expect(
			defaultSlotFor(make("w", { type: "Item Maravilhoso" }), []),
		).toBeUndefined();
	});

	it("withoutEquipment põe tudo na mochila sem mexer no resto", () => {
		const inv = [
			entry(longsword, "equipped", { slot: "mainHand" }),
			entry(shield, "mount_stash"),
		];
		const out = withoutEquipment(inv);
		expect(out[0]).toMatchObject({ location: "backpack" });
		expect(out[0].slot).toBeUndefined();
		expect(out[1].location).toBe("mount_stash");
		expect(inv[0].location).toBe("equipped");
	});

	it("o 'sem itens' devolve os números salvos da ficha", () => {
		const sheet = { ...thalia, strength: 14, system: "dnd5e" } as typeof thalia;
		const inventoryList = [entry(gauntlets, "equipped", { slot: "hands" })];
		const map = byId(gauntlets);
		const withItems = computeEffectiveStats({ ...sheet, inventoryList }, map);
		const bare = computeEffectiveStats(
			{ ...sheet, inventoryList: withoutEquipment(inventoryList) },
			map,
		);
		expect(withItems.abilities.strength.total).toBe(19);
		expect(bare.abilities.strength.total).toBe(14);
	});

	it("fora do D&D 5e os itens não mudam nada", () => {
		const other = { ...thalia, system: "ordem", strength: 14 } as typeof thalia;
		const stats = computeEffectiveStats(
			{ ...other, inventoryList: [entry(gauntlets)] },
			byId(gauntlets),
		);
		expect(stats.abilities.strength.total).toBe(14);
		expect(stats.linked).toEqual([]);
	});
});

describe("sintonização (limite de 3)", () => {
	const a1 = make("at1", { type: "Anel", requiresAttunement: true });
	const a2 = make("at2", { type: "Amuleto", requiresAttunement: true });
	const a3 = make("at3", { slot: "hands", requiresAttunement: true });
	const a4 = make("at4", { slot: "head", requiresAttunement: true });
	const map = byId(a1, a2, a3, a4);

	it("conta só equipados e sintonizados", () => {
		const linked = linkedOf(
			[a1, a2, a3],
			[
				entry(a1),
				entry(a2, "backpack"),
				entry(a3, "equipped", { isAttuned: false }),
			],
		);
		expect(attunedCount(linked)).toBe(1);
	});

	it("o quarto item equipa, mas sem sintonizar", () => {
		const inv = [
			entry(a1, "equipped", { slot: "ring1" }),
			entry(a2, "equipped", { slot: "neck" }),
			entry(a3, "equipped", { slot: "hands" }),
			entry(a4, "backpack", { isAttuned: true }),
		];
		expect(attunedCount(linkedOf([a1, a2, a3, a4], inv))).toBe(
			MAX_ATTUNED_ITEMS,
		);
		const out = equipEntryInSlot(inv, map, `inv-${a4.id}`, "head");
		expect(out.attunementFull).toBe(true);
		const fourth = out.inventory.find((e) => e.id === `inv-${a4.id}`);
		expect(fourth).toMatchObject({ location: "equipped", isAttuned: false });
	});

	it("usa a quarta vaga ao equipar quando o limite é 4", () => {
		const inv = [
			entry(a1, "equipped", { slot: "ring1" }),
			entry(a2, "equipped", { slot: "neck" }),
			entry(a3, "equipped", { slot: "hands" }),
			entry(a4, "backpack"),
		];
		const out = equipEntryInSlot(inv, map, `inv-${a4.id}`, "head", 4);
		expect(out.attunementFull).toBe(false);
		expect(out.inventory.find((e) => e.id === `inv-${a4.id}`)).toMatchObject({
			location: "equipped",
			isAttuned: true,
		});
	});

	it("trocar um sintonizado por outro mantém a vaga", () => {
		const inv = [
			entry(a1, "equipped", { slot: "ring1" }),
			entry(a2, "equipped", { slot: "neck" }),
			entry(a3, "equipped", { slot: "hands" }),
			entry(a4, "backpack", { isAttuned: true }),
		];
		// a4 vai para "hands" no lugar de a3: a vaga de a3 é liberada.
		const swapped = { ...a4, slot: "hands" as const };
		const out = equipEntryInSlot(
			inv,
			byId(a1, a2, a3, swapped),
			`inv-${a4.id}`,
			"hands",
		);
		expect(out.attunementFull).toBe(false);
		expect(out.inventory.find((e) => e.id === `inv-${a4.id}`)?.isAttuned).toBe(
			true,
		);
	});
});

describe("liga e desliga a sintonia", () => {
	const items = [ringOfAlertness, gauntlets, amulet, protRing, shield];
	const map = byId(...items);
	const full = () => [
		entry(gauntlets, "equipped", { slot: "hands" }),
		entry(amulet, "equipped", { slot: "neck" }),
		entry(protRing, "equipped", { slot: "ring1" }),
		entry(ringOfAlertness, "equipped", { slot: "ring2", isAttuned: false }),
	];

	it("com 3 sintonizados, o quarto não consegue sintonizar", () => {
		const inv = full();
		const out = setAttunement(inv, map, `inv-${ringOfAlertness.id}`, true);
		expect(out.ok).toBe(false);
		expect(out.inventory).toEqual(inv);
	});

	it("liga a sintonia manual quando a ficha tem mais vagas", () => {
		const out = setAttunement(
			full(),
			map,
			`inv-${ringOfAlertness.id}`,
			true,
			4,
		);
		expect(out.ok).toBe(true);
		expect(attunedCount(resolveLinkedEntries(out.inventory, map))).toBe(4);
	});

	it("tirar a sintonia de um libera a vaga para o outro", () => {
		const released = setAttunement(full(), map, `inv-${amulet.id}`, false);
		expect(released.ok).toBe(true);
		const out = setAttunement(
			released.inventory,
			map,
			`inv-${ringOfAlertness.id}`,
			true,
		);
		expect(out.ok).toBe(true);
		expect(
			out.inventory.find((e) => e.id === `inv-${ringOfAlertness.id}`)
				?.isAttuned,
		).toBe(true);
	});

	it("item que não exige sintonização não muda", () => {
		const inv = [entry(shield, "equipped", { slot: "offHand" })];
		expect(setAttunement(inv, map, `inv-${shield.id}`, true).ok).toBe(false);
	});

	it("não sintoniza o que está na mochila", () => {
		const inv = [entry(protRing, "backpack", { isAttuned: false })];
		expect(setAttunement(inv, map, `inv-${protRing.id}`, true).ok).toBe(false);
	});

	it("não muta o inventário recebido", () => {
		const inv = full();
		const snapshot = structuredClone(inv);
		setAttunement(inv, map, `inv-${amulet.id}`, false);
		expect(inv).toEqual(snapshot);
	});
});

describe("texto dos efeitos", () => {
	it("a lista de itens da campanha mostra atributos e bônus gerais", () => {
		expect(describeLinkCandidate(gauntlets)).toBe(
			"Item Maravilhoso · FOR → 19 · sintonização",
		);
		expect(describeLinkCandidate(boots)).toBe(
			"Item Maravilhoso · +3 Deslocamento · +6 Deslocamento · sintonização",
		);
		expect(describeLinkCandidate(protRing)).toBe(
			"Anel · +1 CA · +1 Salvaguardas · sintonização",
		);
	});

	it("descreve fixa e soma", () => {
		expect(
			describeAbilityBonus({
				id: "1",
				ability: "strength",
				mode: "set",
				value: 19,
			}),
		).toBe("FOR → 19");
		expect(
			describeAbilityBonus({
				id: "1",
				ability: "dexterity",
				mode: "add",
				value: 2,
			}),
		).toBe("DES +2");
	});

	it("lista atributos, CA e bônus gerais do item", () => {
		const chips = describeItemEffects(protRing);
		expect(chips).toEqual([
			{ label: "CA", value: "+1" },
			{ label: "Salvag.", value: "+1" },
		]);
		expect(describeItemEffects(gauntlets)).toEqual([
			{ label: "FOR", value: "→ 19" },
		]);
		expect(describeItemEffects(shield)).toEqual([{ label: "CA", value: "+2" }]);
	});
});

describe("capa vinculada no slot cloak", () => {
	const dante = {
		...thalia,
		characterName: "Dante Diavolo",
		armorClass: 28,
		dexterity: 14,
		initiative: 2,
		speed: 9,
	};

	function cloak(bonuses: NonNullable<Item["bonuses"]> | null): Item {
		const base = make("it-cape", {
			name: "Capa do Vento",
			type: "Capa",
			slot: "cloak",
			requiresAttunement: false,
			armor: undefined,
			abilityBonuses: undefined,
			bonuses: undefined,
		});
		if (bonuses === null) {
			return {
				...base,
				bonuses: null,
				armor: null,
				abilityBonuses: null,
			} as unknown as Item;
		}
		return { ...base, bonuses };
	}

	function sheet(item: Item, location: InventoryItem["location"] = "equipped") {
		return computeEffectiveStats(
			{
				...dante,
				inventoryList: [
					entry(
						item,
						location,
						location === "equipped" ? { slot: "cloak" } : {},
					),
				],
			},
			byId(item),
		);
	}

	it("capa equipada no slot cloak com bônus de CA +3 soma na CA da ficha", () => {
		const item = cloak([{ id: "ac", target: "ac", value: 3 }]);
		const stats = sheet(item);
		expect(resolveSlots(stats.linked).bySlot.get("cloak")?.item.name).toBe(
			"Capa do Vento",
		);
		expect(stats.ac.total).toBe(dante.armorClass + 3);
		expect(stats.ac.source).toBe("items");
		expect(stats.ac.parts).toContainEqual({
			kind: "bonus",
			label: "Capa do Vento",
			value: 3,
		});
	});

	it("capa equipada no slot cloak com bônus de iniciativa soma na iniciativa", () => {
		const stats = sheet(cloak([{ id: "in", target: "initiative", value: 2 }]));
		expect(stats.initiative.total).toBe(dante.initiative + 2);
		expect(stats.initiative.source).toBe("items");
		expect(stats.initiative.parts).toContainEqual({
			kind: "bonus",
			label: "Capa do Vento",
			value: 2,
		});
	});

	it("capa equipada no slot cloak com bônus de deslocamento soma no deslocamento", () => {
		const stats = sheet(cloak([{ id: "sp", target: "speed", value: 3 }]));
		expect(stats.speed).toEqual({
			base: 9,
			total: 12,
			parts: [{ label: "Capa do Vento", value: 3 }],
		});
	});

	it("capa equipada sem bonuses mantém CA, iniciativa e deslocamento manuais", () => {
		const stats = sheet(cloak(null));
		expect(resolveSlots(stats.linked).bySlot.get("cloak")?.item.name).toBe(
			"Capa do Vento",
		);
		expect(stats.ac).toMatchObject({ source: "manual", total: 28, parts: [] });
		expect(stats.initiative).toMatchObject({ source: "manual", total: 2 });
		expect(stats.speed).toEqual({ base: 9, total: 9, parts: [] });
	});

	it("a mesma capa na mochila não soma", () => {
		const item = cloak([
			{ id: "ac", target: "ac", value: 3 },
			{ id: "in", target: "initiative", value: 2 },
			{ id: "sp", target: "speed", value: 3 },
		]);
		const stats = sheet(item, "backpack");
		expect(resolveSlots(stats.linked).bySlot.has("cloak")).toBe(false);
		expect(stats.ac).toMatchObject({ source: "manual", total: 28 });
		expect(stats.initiative.source).toBe("manual");
		expect(stats.speed.total).toBe(9);
	});
});

describe("bônus de CD e ataque de magia", () => {
	const flask = make("flask", {
		name: "Frasco de Sangue",
		type: "Item Maravilhoso",
		slot: "neck",
		requiresAttunement: true,
		bonuses: [{ id: "dc", target: "spellSaveDc", value: 3 }],
	});
	const wand = make("wand", {
		name: "Varinha de Marfim",
		type: "Item Maravilhoso",
		slot: "bracelet",
		requiresAttunement: false,
		bonuses: [{ id: "at", target: "spellAttack", value: 1 }],
	});
	const wardedShield = make("ward", {
		name: "Escudo Arcano",
		type: "Escudo",
		slot: "shield",
		requiresAttunement: false,
		armor: { baseAc: 2, dexMode: "none", armorCategory: "shield" },
		bonuses: [{ id: "sa", target: "spellAttack", value: 2 }],
	});

	function caster(
		items: Item[],
		inventory: InventoryItem[],
		extra: Partial<typeof thalia> = {},
	) {
		return computeEffectiveStats(
			{
				...thalia,
				spellSaveDc: 14,
				spellAttackBonus: 6,
				inventoryList: inventory,
				...extra,
			},
			byId(...items),
		);
	}

	it("item equipado e sintonizado soma na CD e no ataque", () => {
		const sheet = {
			...thalia,
			spellSaveDc: 14,
			spellAttackBonus: 6,
			inventoryList: [
				entry(flask, "equipped", { slot: "neck" }),
				entry(wand, "equipped", { slot: "bracelet" }),
			],
		};
		const stats = computeEffectiveStats(sheet, byId(flask, wand));
		expect(stats.spellDc).toEqual({
			base: 14,
			total: 17,
			parts: [{ label: "Frasco de Sangue", value: 3 }],
		});
		expect(stats.spellAttack).toEqual({
			base: 6,
			total: 7,
			parts: [{ label: "Varinha de Marfim", value: 1 }],
		});
		expect(sheet.spellSaveDc).toBe(14);
		expect(sheet.spellAttackBonus).toBe(6);
	});

	it("exige sintonia e não sintonizado não soma; sintonizado soma", () => {
		const off = caster(
			[flask],
			[entry(flask, "equipped", { slot: "neck", isAttuned: false })],
		);
		expect(off.spellDc.total).toBe(14);
		expect(off.spellDc.parts).toEqual([]);
		const on = caster(
			[flask],
			[entry(flask, "equipped", { slot: "neck", isAttuned: true })],
		);
		expect(on.spellDc.total).toBe(17);
		expect(on.spellDc.parts).toEqual([{ label: "Frasco de Sangue", value: 3 }]);
	});

	it("bônus com quando preenchido não soma", () => {
		const conditional = make("cond", {
			name: "Anel do Eclipse",
			type: "Anel",
			requiresAttunement: false,
			bonuses: [
				{
					id: "w",
					target: "spellSaveDc",
					value: 5,
					when: "contra mortos-vivos",
				},
				{ id: "ok", target: "spellAttack", value: 1 },
			],
		});
		const stats = caster(
			[conditional],
			[entry(conditional, "equipped", { slot: "ring1" })],
		);
		expect(stats.spellDc.parts).toEqual([]);
		expect(stats.spellDc.total).toBe(14);
		expect(stats.spellAttack.parts).toEqual([
			{ label: "Anel do Eclipse", value: 1 },
		]);
	});

	it("dois itens viram dois chips", () => {
		const second = make("flask-2", {
			name: "Frasco de Luz",
			type: "Item Maravilhoso",
			slot: "belt",
			requiresAttunement: false,
			bonuses: [{ id: "dc2", target: "spellSaveDc", value: 1 }],
		});
		const stats = caster(
			[flask, second],
			[
				entry(flask, "equipped", { slot: "neck" }),
				entry(second, "equipped", { slot: "belt" }),
			],
		);
		expect(stats.spellDc.parts).toEqual([
			{ label: "Frasco de Sangue", value: 3 },
			{ label: "Frasco de Luz", value: 1 },
		]);
		expect(stats.spellDc.total).toBe(18);
	});

	it("desequipado e mochila não somam", () => {
		const bag = caster(
			[flask],
			[entry(flask, "backpack", { isAttuned: true })],
		);
		expect(bag.spellDc.total).toBe(14);
		expect(bag.spellDc.parts).toEqual([]);
		const stowed = caster(
			[wand],
			[entry(wand, "equipped", { slot: "bracelet", location: "backpack" })],
		);
		expect(stowed.spellAttack.parts).toEqual([]);
	});

	it("zero é ignorado e negativo soma", () => {
		const mixed = make("mixed", {
			name: "Pingente",
			type: "Amuleto",
			slot: "neck",
			requiresAttunement: false,
			bonuses: [
				{ id: "z", target: "spellSaveDc", value: 0 },
				{ id: "n", target: "spellAttack", value: -2 },
			],
		});
		const stats = caster([mixed], [entry(mixed, "equipped", { slot: "neck" })]);
		expect(stats.spellDc.parts).toEqual([]);
		expect(stats.spellDc.total).toBe(14);
		expect(stats.spellAttack).toEqual({
			base: 6,
			total: 4,
			parts: [{ label: "Pingente", value: -2 }],
		});
	});

	it("manual 0 mais bônus fica só com o item, e a base da ficha não muda", () => {
		const sheet = {
			...thalia,
			spellSaveDc: 0,
			spellAttackBonus: 0,
			inventoryList: [entry(flask, "equipped", { slot: "neck" })],
		};
		const stats = computeEffectiveStats(sheet, byId(flask));
		expect(stats.spellDc).toEqual({
			base: 0,
			total: 3,
			parts: [{ label: "Frasco de Sangue", value: 3 }],
		});
		expect(sheet.spellSaveDc).toBe(0);
		expect(sheet.spellAttackBonus).toBe(0);
	});

	it("arma de duas mãos tira o bônus de quem ficou sem a mão secundária", () => {
		const stats = caster(
			[greatsword, wardedShield, flask],
			[
				entry(greatsword, "equipped", { slot: "mainHand" }),
				entry(wardedShield, "equipped", { slot: "offHand" }),
				entry(flask, "equipped", { slot: "neck" }),
			],
		);
		expect(stats.blockedByTwoHanded.map((link) => link.item.id)).toEqual([
			wardedShield.id,
		]);
		expect(stats.spellAttack.parts).toEqual([]);
		expect(stats.spellAttack.total).toBe(6);
		expect(stats.spellDc.total).toBe(17);
		const shieldOnly = caster(
			[wardedShield],
			[entry(wardedShield, "equipped", { slot: "offHand" })],
		);
		expect(shieldOnly.spellAttack.total).toBe(8);
		expect(shieldOnly.spellAttack.parts).toEqual([
			{ label: "Escudo Arcano", value: 2 },
		]);
	});

	it("fora do D&D 5e o manual vale e não há chip", () => {
		const stats = caster(
			[flask],
			[entry(flask, "equipped", { slot: "neck" })],
			{ system: "generic" },
		);
		expect(stats.spellDc).toEqual({ base: 14, total: 14, parts: [] });
		expect(stats.spellAttack).toEqual({ base: 6, total: 6, parts: [] });
	});

	it("o relatório do PDF traz a CD e o ataque já com os itens", () => {
		const sheet = {
			...thalia,
			spellSaveDc: 14,
			spellAttackBonus: 6,
			inventoryList: [
				entry(flask, "equipped", { slot: "neck" }),
				entry(wand, "equipped", { slot: "bracelet" }),
			],
		};
		const report = buildEquipmentReport(sheet, byId(flask, wand));
		expect(report?.spellDc).toBe(17);
		expect(report?.spellAttack).toBe(7);
		expect(sheet.spellSaveDc).toBe(14);
		expect(sheet.spellAttackBonus).toBe(6);
	});

	it("descreve CD magia e ataque de magia no chip e na lista", () => {
		expect(describeItemEffects(flask)).toEqual([
			{ label: "CD magia", value: "+3" },
		]);
		expect(describeItemEffects(wand)).toEqual([
			{ label: "Atq. magia", value: "+1" },
		]);
		expect(describeLinkCandidate(flask)).toBe(
			"Item Maravilhoso · +3 CD de magia · sintonização",
		);
		expect(describeLinkCandidate(wand)).toBe(
			"Item Maravilhoso · +1 Ataque de magia",
		);
		expect(
			describeSpellOrigin("dc", { label: "Frasco de Sangue", value: 3 }),
		).toEqual({
			text: "CD · Frasco de Sangue +3",
			label: "CD de magia Frasco de Sangue +3",
			prefix: "CD ·",
			name: "Frasco de Sangue",
			modifier: "+3",
		});
		expect(
			describeSpellOrigin("attack", { label: "Varinha", value: 1 }),
		).toEqual({
			text: "Ataque · Varinha +1",
			label: "Ataque de magia Varinha +1",
			prefix: "Ataque ·",
			name: "Varinha",
			modifier: "+1",
		});
	});
});
