import { buildCharacterFormDefaults } from "@/components/character-sheet/helpers";
import { buildNewCharacter } from "@/components/character-sheet/wizard/new-character";
import {
	READY_CHARACTERS,
	type ReadyCharacter,
	readyCharacterValues,
	readyWeapon,
	saves,
	trained,
} from "@/components/character-sheet/wizard/ready-characters";
import { readySpells } from "@/components/character-sheet/wizard/ready-spells";
import { createDefaultSheetLayout } from "@/lib/sheet-modules";
import type { Character } from "@/lib/store/types";
import type { TokenFigure } from "@/lib/vtt/token-figure";

/**
 * Herói pronto de uma aventura: o mestre cria as fichas junto com as cenas e
 * cada jogador pega uma. Regras do SRD 5.1 (CC-BY-4.0), texto do Arkhiveon.
 */
export type AdventureHero = {
	/** A miniatura da peça na mesa 3D. */
	figure: TokenFigure;
	/** Uma frase, para o cartão de quem escolhe. */
	pitch: string;
	character: ReadyCharacter;
};

/** Ficha de nível 1 pronta para `createCharacter`, com a vaga aberta. */
export function heroSheet(
	hero: AdventureHero,
): Partial<Omit<Character, "id" | "createdAt">> {
	const layout = createDefaultSheetLayout("dnd5e");
	return {
		...buildNewCharacter(
			{
				...buildCharacterFormDefaults(
					{ system: "dnd5e", sheetLayout: layout },
					{ forCreation: true },
				),
				...readyCharacterValues(hero.character),
			},
			{ system: "dnd5e", modules: layout.modules },
		),
		share: "table",
		seat: "open",
		pitch: hero.pitch,
		figure: hero.figure,
	};
}

const ready = (id: string) => {
	const character = READY_CHARACTERS.find((choice) => choice.id === id);
	if (!character) throw new Error(`Personagem pronto sem cadastro: ${id}`);
	return character;
};

/** Os quatro prontos do assistente, já em casa no porto. */
export const FAROL_HEROES: readonly AdventureHero[] = [
	{
		figure: "guard",
		pitch: "Guarda o cais há dez invernos e conhece cada barco pelo apito.",
		character: ready("marta"),
	},
	{
		figure: "scout",
		pitch: "Corre pelos telhados do porto e sabe quem paga quem.",
		character: ready("nilo"),
	},
	{
		figure: "mystic",
		pitch: "Abençoa os barcos que saem e reza pelos que não voltam.",
		character: ready("odila"),
	},
	{
		figure: "traveler",
		pitch: "Desenha a costa inteira e quer saber por que o farol apagou.",
		character: ready("teo"),
	},
];

const FIGHTER_NOTES =
	"Estilo de luta: Duelismo, +2 de dano com a arma numa mão só.\nRetomar o fôlego: uma vez por descanso curto, ação bônus, recupera 1d10 + 1 PV.";

export const FORJA_HEROES: readonly AdventureHero[] = [
	{
		figure: "guard",
		pitch: "Aprendeu a martelar com a mestra Ilka e quer trazê-la de volta.",
		character: {
			id: "bruna",
			role: "Guerreira humana",
			style: "Fica na frente, aguenta golpes e protege o grupo.",
			values: {
				characterName: "Bruna Malho",
				race: "Humano",
				class: "Guerreiro",
				background: "Aprendiz da forja",
				level: 1,
				strength: 16,
				dexterity: 12,
				constitution: 15,
				intelligence: 10,
				wisdom: 13,
				charisma: 9,
				health: 12,
				healthMax: 12,
				armorClass: 18,
				initiative: 1,
				speed: 30,
				speedUnit: "ft",
				hitDice: "1d10",
				savingThrowProficiencies: saves("strength", "constitution"),
				skillProficiencies: trained("athletics", "intimidation", "perception"),
				languages: "Comum e Anão",
				proficiencies:
					"Todas as armaduras, escudos, armas simples e marciais. Ferramentas de ferreiro.",
				equipment:
					"Cota de malha (CA 16), escudo (+2), martelo de guerra, duas azagaias, pacote de explorador.",
				inventoryList: [
					readyWeapon("Martelo de guerra", 2, {
						damageDice: "1d8",
						damageType: "bludgeoning",
						range: "1,5 m",
						ability: "strength",
						versatileDice: "1d10",
						extraDamage: [
							{
								id: "duelismo",
								label: "Duelismo",
								amount: "2",
								type: "bludgeoning",
							},
						],
					}),
					readyWeapon("Azagaia", 2, {
						damageDice: "1d6",
						damageType: "piercing",
						range: "9/36 m",
						ability: "strength",
					}),
				],
				personalityTraits: "Resolve tudo no braço e depois pede desculpa.",
				ideals: "O trabalho bem feito fala por si.",
				bonds: "O martelo que Ilka deixou na bancada.",
				flaws: "Não aceita que alguém faça o serviço por ela.",
				notes: FIGHTER_NOTES,
			},
		},
	},
	{
		figure: "scout",
		pitch: "Entra onde ninguém cabe e sai antes do teto cair.",
		character: {
			id: "pipo",
			role: "Ladino halfling",
			style: "Entra sem ser visto, desarma armadilhas e acha o caminho.",
			values: {
				characterName: "Pipo Tanoeiro",
				race: "Halfling pés-leves",
				class: "Ladino",
				background: "Mineiro de túnel estreito",
				level: 1,
				strength: 8,
				dexterity: 17,
				constitution: 14,
				intelligence: 12,
				wisdom: 12,
				charisma: 11,
				health: 10,
				healthMax: 10,
				armorClass: 14,
				initiative: 3,
				speed: 25,
				speedUnit: "ft",
				hitDice: "1d8",
				savingThrowProficiencies: saves("dexterity", "intelligence"),
				skillProficiencies: {
					...trained("acrobatics", "investigation", "perception", "athletics"),
					stealth: "expertise",
				},
				languages: "Comum, Halfling e Gíria dos ladrões",
				proficiencies:
					"Armaduras leves, armas simples, bestas de mão, espadas curtas e longas, rapieiras. Ferramentas de ladrão (especialização).",
				equipment:
					"Armadura de couro (CA 11 + Destreza), espada curta, funda, ferramentas de ladrão, lanterna furta-fogo, pacote de explorador.",
				inventoryList: [
					readyWeapon("Espada curta", 2, {
						damageDice: "1d6",
						damageType: "piercing",
						range: "1,5 m",
						ability: "dexterity",
					}),
					readyWeapon("Funda", 0, {
						damageDice: "1d4",
						damageType: "bludgeoning",
						range: "9/36 m",
						ability: "dexterity",
					}),
				],
				personalityTraits: "Assobia baixinho quando está com medo.",
				ideals: "Todo túnel tem uma saída.",
				bonds: "Os irmãos dele ainda trabalham na mina.",
				flaws: "Mexe no que não devia só para saber como funciona.",
				notes:
					"Ataque furtivo: +1d6 de dano, uma vez por turno, com vantagem ou com um aliado ao lado do alvo.\nSortudo: ao tirar 1 no d20 de ataque, teste ou salvaguarda, role de novo.",
			},
		},
	},
	{
		figure: "mystic",
		pitch: "Toca o sino em toda festa e todo enterro. Agora ele não soa.",
		character: {
			id: "dorna",
			role: "Clériga anã",
			style: "Cura, protege e ainda segura a linha de frente.",
			values: {
				characterName: "Dorna Pedraviva",
				race: "Anão da colina",
				class: "Clérigo",
				subclass: "Domínio da Vida",
				background: "Guardiã do sino",
				level: 1,
				strength: 14,
				dexterity: 8,
				constitution: 15,
				intelligence: 10,
				wisdom: 16,
				charisma: 12,
				health: 11,
				healthMax: 11,
				armorClass: 18,
				initiative: -1,
				speed: 25,
				speedUnit: "ft",
				darkvisionDistance: 60,
				hitDice: "1d8",
				savingThrowProficiencies: saves("wisdom", "charisma"),
				skillProficiencies: trained(
					"insight",
					"religion",
					"medicine",
					"history",
				),
				languages: "Comum e Anão",
				proficiencies:
					"Todas as armaduras, escudos, armas simples, machados e martelos de guerra. Ferramentas de ferreiro.",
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
					"Santuário",
				),
				equipment:
					"Cota de malha (CA 16), escudo com símbolo sagrado (+2), maça, pacote de sacerdote.",
				inventoryList: [
					readyWeapon("Maça", 4, {
						damageDice: "1d6",
						damageType: "bludgeoning",
						range: "1,5 m",
						ability: "strength",
					}),
				],
				personalityTraits: "Canta enquanto trabalha, mesmo desafinada.",
				ideals: "Uma vila só existe enquanto se escuta.",
				bonds: "O sino da vila foi fundido pela avó dela.",
				flaws: "Teimosa como a rocha.",
				notes:
					"Discípula da Vida: magias de cura de 1º nível ou maior curam 2 + o nível da magia a mais.\nAnã da colina: +1 PV por nível. Resistência a veneno.",
			},
		},
	},
	{
		figure: "traveler",
		pitch: "Veio estudar as runas da forja e ficou preso no silêncio.",
		character: {
			id: "elian",
			role: "Mago elfo",
			style: "Fica atrás, decide a luta com uma magia e lê as runas.",
			values: {
				characterName: "Elian Faísca",
				race: "Alto elfo",
				class: "Mago",
				background: "Estudioso de runas",
				level: 1,
				strength: 8,
				dexterity: 15,
				constitution: 14,
				intelligence: 16,
				wisdom: 12,
				charisma: 10,
				health: 8,
				healthMax: 8,
				armorClass: 12,
				initiative: 2,
				speed: 30,
				speedUnit: "ft",
				darkvisionDistance: 60,
				hitDice: "1d6",
				savingThrowProficiencies: saves("intelligence", "wisdom"),
				skillProficiencies: trained(
					"arcana",
					"history",
					"investigation",
					"insight",
					"perception",
				),
				languages: "Comum, Élfico e Anão",
				proficiencies:
					"Adagas, dardos, fundas, bordões, bestas leves, espadas curtas e longas, arcos.",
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
				equipment: "Bordão, adaga, grimório, foco arcano, pacote de estudioso.",
				inventoryList: [
					readyWeapon("Bordão", 4, {
						damageDice: "1d6",
						damageType: "bludgeoning",
						range: "1,5 m",
						ability: "strength",
						versatileDice: "1d8",
					}),
					readyWeapon("Adaga", 1, {
						damageDice: "1d4",
						damageType: "piercing",
						range: "6/18 m",
						ability: "dexterity",
					}),
				],
				personalityTraits: "Fala com objetos como se pudessem responder.",
				ideals: "Todo segredo é só uma pergunta sem resposta ainda.",
				bonds: "Uma runa queimada na palma da mão esquerda.",
				flaws: "Esquece de comer quando está curioso.",
				notes:
					"Recuperação arcana: uma vez por dia, num descanso curto, recupera 1 espaço de 1º nível.\nArmadura Arcana: a CA sobe para 15 por 8 horas.\nElfo: vantagem contra ser enfeitiçado; magia não o faz dormir.",
			},
		},
	},
];
