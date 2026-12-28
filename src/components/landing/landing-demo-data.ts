/**
 * Dados fictícios da demonstração interativa da landing ("Crônicas de
 * Vellmora"). Nada aqui é salvo: a demo guarda o estado só em memória.
 */

export type DemoHero = {
	id: string;
	name: string;
	role: string;
	level: number;
	hp: number;
	max: number;
};

export type DemoQuest = {
	id: string;
	title: string;
	main: boolean;
	note: string;
	giver: string;
	place: string;
	reward: string;
	done: boolean;
};

export type DemoSession = {
	id: string;
	number: number;
	title: string;
	date: string;
	summary: string;
	draft?: boolean;
};

export type DemoEntity = { name: string; tag: string; note: string };

export const DEMO_PARTY: DemoHero[] = [
	{
		id: "lyra",
		name: "Lyra Ventoleste",
		role: "Maga · Elfa",
		level: 7,
		hp: 38,
		max: 44,
	},
	{
		id: "borin",
		name: "Borin Pedrafunda",
		role: "Guerreiro · Anão",
		level: 7,
		hp: 21,
		max: 71,
	},
	{
		id: "sael",
		name: "Sael",
		role: "Ladina · Tiefling",
		level: 6,
		hp: 40,
		max: 45,
	},
	{
		id: "tomas",
		name: "Irmão Tomás",
		role: "Clérigo · Humano",
		level: 7,
		hp: 52,
		max: 58,
	},
];

export const DEMO_QUESTS: DemoQuest[] = [
	{
		id: "selo",
		title: "O selo partido de Vellmora",
		main: true,
		note: "A Arquivista sabe onde está a segunda metade do selo.",
		giver: "Arquivista Hel",
		place: "Biblioteca Submersa",
		reward: "800 po",
		done: false,
	},
	{
		id: "porto",
		title: "Contrabando no Porto Cinzento",
		main: false,
		note: "Um navio sem bandeira atraca toda lua nova.",
		giver: "Capitã Ravena",
		place: "Porto Cinzento",
		reward: "250 po",
		done: false,
	},
	{
		id: "barao",
		title: "A dívida do Barão Aldric",
		main: false,
		note: "O barão tem três dias para pagar a Guilda.",
		giver: "Guilda das Moedas",
		place: "Alto Vellmora",
		reward: "Um favor da Guilda",
		done: false,
	},
	{
		id: "lobos",
		title: "Os lobos da estrada velha",
		main: false,
		note: "A caravana chegou inteira a Vellmora.",
		giver: "Mercador Ostrin",
		place: "Estrada Velha",
		reward: "120 po",
		done: true,
	},
];

export const DEMO_SESSIONS: DemoSession[] = [
	{
		id: "s12",
		number: 12,
		title: "A biblioteca que respira",
		date: "14/12 · 4h",
		summary:
			"O grupo desceu às galerias alagadas e encontrou a Arquivista presa entre as estantes.",
	},
	{
		id: "s11",
		number: 11,
		title: "Fumaça no Porto Cinzento",
		date: "07/12 · 3h30",
		summary:
			"Sael seguiu o navio negro até um armazém que não aparece em nenhum mapa.",
	},
	{
		id: "s10",
		number: 10,
		title: "O preço do barão",
		date: "30/11 · 4h",
		summary:
			"Um jantar tenso no Alto Vellmora terminou com uma dívida que não é do grupo.",
	},
];

export const DEMO_WORLD = {
	npcs: [
		{
			name: "Arquivista Hel",
			tag: "Aliada",
			note: "Guarda a Biblioteca Submersa há trezentos anos.",
		},
		{
			name: "Capitã Ravena",
			tag: "Contato",
			note: "Comanda a guarda do porto e não confia em ninguém.",
		},
		{
			name: "Barão Aldric",
			tag: "Nobre",
			note: "Simpático demais para quem deve tanto.",
		},
		{
			name: "O Homem sem Sombra",
			tag: "Ameaça",
			note: "Aparece sempre que o selo brilha.",
		},
		{
			name: "Mercador Ostrin",
			tag: "Comerciante",
			note: "Vende de tudo, inclusive informação.",
		},
	],
	factions: [
		{
			name: "Guilda das Moedas",
			tag: "Comércio",
			note: "Controla os empréstimos de Vellmora.",
		},
		{
			name: "Ordem do Selo",
			tag: "Religiosa",
			note: "Juraram manter o selo inteiro. Falharam.",
		},
		{
			name: "Maré Negra",
			tag: "Criminosa",
			note: "Contrabandistas do Porto Cinzento.",
		},
	],
	items: [
		{
			name: "Metade do Selo",
			tag: "Artefato",
			note: "Morna ao toque. Sussurra perto de água.",
		},
		{
			name: "Machado de Borin",
			tag: "Arma",
			note: "Herança do clã Pedrafunda.",
		},
		{
			name: "Livro sem título",
			tag: "Mistério",
			note: "As páginas mudam quando ninguém olha.",
		},
		{ name: "Poção de cura maior", tag: "Consumível", note: "Restam 2." },
	],
	locations: [
		{
			name: "Biblioteca Submersa",
			tag: "Masmorra",
			note: "Galerias alagadas sob o templo antigo.",
		},
		{
			name: "Porto Cinzento",
			tag: "Distrito",
			note: "Neblina o ano inteiro e muitos ouvidos.",
		},
		{
			name: "Alto Vellmora",
			tag: "Distrito",
			note: "Onde moram os nobres e as dívidas.",
		},
		{
			name: "Estrada Velha",
			tag: "Rota",
			note: "Liga Vellmora às minas do norte.",
		},
	],
	lore: [
		{
			name: "A Quebra do Selo",
			tag: "História",
			note: "Há trezentos anos, o selo prendeu algo sob a cidade.",
		},
		{
			name: "Os Três Juramentos",
			tag: "Religião",
			note: "As regras que a Ordem do Selo jurou seguir.",
		},
		{
			name: "Calendário do Degelo",
			tag: "Mundo",
			note: "O ano começa quando o rio volta a correr.",
		},
	],
} satisfies Record<string, DemoEntity[]>;

export type DemoWorldKey = keyof typeof DEMO_WORLD;
