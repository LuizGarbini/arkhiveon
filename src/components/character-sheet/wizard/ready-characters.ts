import type { InventoryItem, InventoryWeaponStats } from "@/lib/store";
import type { CharacterFormValues } from "../types";
import { readySpells } from "./ready-spells";

/**
 * Personagens originais de nível 1 para jogar já. Só usam regras, raças e
 * magias presentes no SRD 5.1 (CC-BY-4.0); nomes e histórias são do Arkhiveon.
 */
export interface ReadyCharacter {
	id: string;
	/** Como a pessoa vai jogar, em uma frase. */
	style: string;
	role: string;
	values: Partial<CharacterFormValues>;
}

export function readyWeapon(
	name: string,
	weightLbs: number,
	stats: InventoryWeaponStats,
): InventoryItem {
	return {
		id: name,
		name,
		quantity: 1,
		weightLbs,
		location: "equipped",
		category: "weapon",
		weapon: stats,
	};
}

export const trained = (...skills: string[]) =>
	Object.fromEntries(skills.map((skill) => [skill, "proficient" as const]));
export const saves = (...abilities: string[]) =>
	Object.fromEntries(abilities.map((ability) => [ability, true]));

export const READY_CHARACTERS: ReadyCharacter[] = [
	{
		id: "marta",
		role: "Guerreira humana",
		style: "Fica na frente, aguenta golpes e protege o grupo.",
		values: {
			characterName: "Marta Cordame",
			race: "Humano",
			class: "Guerreiro",
			background: "Vigia do cais",
			level: 1,
			strength: 16,
			dexterity: 14,
			constitution: 15,
			intelligence: 9,
			wisdom: 13,
			charisma: 11,
			health: 12,
			healthMax: 12,
			armorClass: 18,
			initiative: 2,
			speed: 30,
			speedUnit: "ft",
			hitDice: "1d10",
			savingThrowProficiencies: saves("strength", "constitution"),
			skillProficiencies: trained(
				"athletics",
				"perception",
				"intimidation",
				"survival",
			),
			languages: "Comum e Anão",
			proficiencies:
				"Todas as armaduras, escudos, armas simples e marciais. Embarcações.",
			equipment:
				"Cota de malha (CA 16), escudo (+2), espada longa, duas machadinhas, pacote de explorador.",
			inventoryList: [
				readyWeapon("Espada longa", 3, {
					damageDice: "1d8",
					damageType: "slashing",
					range: "1,5 m",
					ability: "strength",
					versatileDice: "1d10",
					extraDamage: [
						{
							id: "duelismo",
							label: "Duelismo",
							amount: "2",
							type: "slashing",
						},
					],
				}),
			],
			personalityTraits: "Conta os barcos antes de dormir.",
			ideals: "Ninguém fica para trás.",
			bonds: "O apito que a mãe usava na neblina.",
			flaws: "Não sabe recusar um pedido de ajuda.",
			notes:
				"Estilo de luta: Duelismo, +2 de dano com a espada numa mão só.\nRetomar o fôlego: uma vez por descanso curto, ação bônus, recupera 1d10 + 1 PV.",
		},
	},
	{
		id: "nilo",
		role: "Ladino halfling",
		style: "Entra sem ser visto, abre o que está trancado e fala bem.",
		values: {
			characterName: "Nilo Passo-Leve",
			race: "Halfling pés-leves",
			class: "Ladino",
			background: "Mensageiro de telhado",
			level: 1,
			strength: 8,
			dexterity: 17,
			constitution: 13,
			intelligence: 12,
			wisdom: 10,
			charisma: 15,
			health: 9,
			healthMax: 9,
			armorClass: 14,
			initiative: 3,
			speed: 25,
			speedUnit: "ft",
			hitDice: "1d8",
			savingThrowProficiencies: saves("dexterity", "intelligence"),
			skillProficiencies: {
				...trained(
					"sleightOfHand",
					"perception",
					"deception",
					"acrobatics",
					"persuasion",
				),
				stealth: "expertise",
			},
			languages: "Comum, Halfling e Gíria dos ladrões",
			proficiencies:
				"Armaduras leves, armas simples, bestas de mão, espadas curtas e longas, rapieiras. Ferramentas de ladrão (especialização).",
			equipment:
				"Armadura de couro (CA 11 + Destreza), rapieira, arco curto com 20 flechas, ferramentas de ladrão, pacote de assaltante.",
			inventoryList: [
				readyWeapon("Rapieira", 2, {
					damageDice: "1d8",
					damageType: "piercing",
					range: "1,5 m",
					ability: "dexterity",
				}),
				readyWeapon("Arco curto", 2, {
					damageDice: "1d6",
					damageType: "piercing",
					range: "24/96 m",
					ability: "dexterity",
				}),
			],
			personalityTraits: "Assobia quando está com medo.",
			ideals: "Porta trancada é só uma pergunta.",
			bonds: "Deve um favor a quem o ensinou a ler.",
			flaws: "Guarda segredos que deveria contar.",
			notes:
				"Ataque furtivo: +1d6 de dano, uma vez por turno, com vantagem ou com um aliado ao lado do alvo.\nSortudo: ao tirar 1 no d20 de ataque, teste ou salvaguarda, role de novo.",
		},
	},
	{
		id: "odila",
		role: "Clériga anã",
		style: "Cura, protege e ainda segura a linha de frente.",
		values: {
			characterName: "Odila Pedra-Mansa",
			race: "Anão da colina",
			class: "Clérigo",
			subclass: "Domínio da Vida",
			background: "Acólito",
			level: 1,
			strength: 13,
			dexterity: 8,
			constitution: 16,
			intelligence: 10,
			wisdom: 16,
			charisma: 12,
			health: 12,
			healthMax: 12,
			armorClass: 18,
			initiative: -1,
			speed: 25,
			speedUnit: "ft",
			darkvisionDistance: 60,
			hitDice: "1d8",
			savingThrowProficiencies: saves("wisdom", "charisma"),
			skillProficiencies: trained("insight", "religion", "medicine", "history"),
			languages: "Comum, Anão, Celestial e Élfico",
			proficiencies:
				"Todas as armaduras, escudos, armas simples, machados e martelos de guerra. Ferramentas de pedreiro.",
			spellcastingClass: "Clérigo",
			spellAbility: "Sabedoria",
			spellSaveDc: 13,
			spellAttackBonus: 5,
			spellSlots: "Nv1: 2",
			spells:
				"Bênção e Curar Ferimentos vêm do domínio e estão sempre preparadas.",
			spellsList: readySpells(
				"Chama Sagrada",
				"Luz",
				"Orientação",
				"Bênção",
				"Curar Ferimentos",
				"Palavra Curativa",
				"Escudo da Fé",
				"Raio Guia",
				"Santuário",
			),
			equipment:
				"Cota de malha (CA 16), escudo com símbolo sagrado (+2), martelo de guerra, pacote de sacerdote.",
			inventoryList: [
				readyWeapon("Martelo de guerra", 2, {
					damageDice: "1d8",
					damageType: "bludgeoning",
					range: "1,5 m",
					ability: "strength",
					versatileDice: "1d10",
				}),
			],
			personalityTraits: "Oferece chá antes de qualquer conversa difícil.",
			ideals: "Curar também é ouvir.",
			bonds: "A capela pequena onde foi criada.",
			flaws: "Confia demais em quem pede perdão.",
			notes:
				"Discípula da Vida: magias de cura de 1º nível ou maior curam 2 + o nível da magia a mais.\nResistência a veneno.",
		},
	},
	{
		id: "teo",
		role: "Mago elfo",
		style: "Fica atrás, decide a luta com uma magia e decifra enigmas.",
		values: {
			characterName: "Téo Candeia",
			race: "Alto elfo",
			class: "Mago",
			background: "Copista de mapas",
			level: 1,
			strength: 8,
			dexterity: 16,
			constitution: 13,
			intelligence: 16,
			wisdom: 12,
			charisma: 10,
			health: 7,
			healthMax: 7,
			armorClass: 13,
			initiative: 3,
			speed: 30,
			speedUnit: "ft",
			darkvisionDistance: 60,
			hitDice: "1d6",
			savingThrowProficiencies: saves("intelligence", "wisdom"),
			skillProficiencies: trained(
				"arcana",
				"investigation",
				"history",
				"nature",
				"perception",
			),
			languages: "Comum, Élfico e Dracônico",
			proficiencies:
				"Adagas, dardos, fundas, bordões, bestas leves, espadas curtas e longas, arcos. Ferramentas de cartógrafo.",
			spellcastingClass: "Mago",
			spellAbility: "Inteligência",
			spellSaveDc: 13,
			spellAttackBonus: 5,
			spellSlots: "Nv1: 2",
			spells:
				"Preparadas: Mísseis Mágicos, Égide, Sono e Armadura Arcana. Detectar Magia e Compreender Idiomas ficam no grimório, para rituais.",
			spellsList: readySpells(
				"Raio de Fogo",
				"Mãos Mágicas",
				"Luz",
				"Prestidigitação Arcana",
				"Mísseis Mágicos",
				"Égide",
				"Sono",
				"Armadura Arcana",
				"Detectar Magia",
				"Compreender Idiomas",
			),
			equipment: "Adaga, grimório, bolsa de componentes, pacote de estudioso.",
			inventoryList: [
				readyWeapon("Adaga", 1, {
					damageDice: "1d4",
					damageType: "piercing",
					range: "6/18 m",
					ability: "dexterity",
				}),
			],
			personalityTraits: "Desenha o caminho de volta em qualquer papel.",
			ideals: "Todo mistério merece uma legenda.",
			bonds: "Um mapa com um lugar que não existe.",
			flaws: "Toca no que não devia tocar.",
			notes:
				"Recuperação arcana: uma vez por dia, num descanso curto, recupera 1 espaço de 1º nível.\nArmadura Arcana: a CA sobe para 16 por 8 horas.",
		},
	},
];

/** A mesma peça em duas fichas não pode dividir o id do inventário. */
export function readyCharacterValues({ values }: ReadyCharacter) {
	return {
		...structuredClone(values),
		inventoryList: values.inventoryList?.map((item) => ({
			...item,
			id: crypto.randomUUID(),
		})),
	};
}
