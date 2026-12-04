import bosqueCover from "./catalog-art/bosque-capa.webp";
import bosque from "./catalog-art/bosque-hd.webp";
import cottage from "./catalog-art/cottage.webp";
import cove from "./catalog-art/cove.webp";
import fortalezaCover from "./catalog-art/fortaleza-capa.webp";
import fortaleza from "./catalog-art/fortaleza-hd.webp";
import grove from "./catalog-art/grove.webp";
import laboratorioCover from "./catalog-art/laboratorio-capa.webp";
import laboratorio from "./catalog-art/laboratorio-hd.webp";
import manor from "./catalog-art/manor.webp";
import market from "./catalog-art/market.webp";
import oasisCover from "./catalog-art/oasis-capa.webp";
import oasis from "./catalog-art/oasis-hd.webp";
import pass from "./catalog-art/pass.webp";
import reservatorioCover from "./catalog-art/reservatorio-capa.webp";
import reservatorio from "./catalog-art/reservatorio-hd.webp";
import salaoCover from "./catalog-art/salao-capa.webp";
import salao from "./catalog-art/salao-hd.webp";
import volcanoCover from "./catalog-art/vulcao-capa.webp";
import volcano from "./catalog-art/vulcao-hd.webp";
import gothic from "./cidade-gotica.jpg";
import { sceneAmbience } from "./scene-presets";
import {
	EXAMPLE_EFFECTS,
	makeEffect,
	type Point,
	type SceneEffect,
} from "./scene-preview";
import { ASSETS, type AssetId } from "./studio-assets";
import {
	type MapDoor,
	makeCrypt,
	makeMap,
	makeProp,
	makeTavern,
	type StudioMap,
	type Surface,
} from "./studio-model";

export const MAP_CATEGORIES = [
	"Povoados",
	"Casas",
	"Comércio",
	"Natureza",
	"Masmorras",
] as const;
type Category = (typeof MAP_CATEGORIES)[number];
type Area = [
	left: number,
	top: number,
	right: number,
	bottom: number,
	material: Surface,
];
type Furniture = [
	asset: AssetId,
	col: number,
	row: number,
	angle?: number,
	size?: number,
];
type Entrance = [label: string, col: number, row: number, template: string];

type CatalogEntry = {
	id: string;
	name: string;
	category: Category;
	description: string;
	art?: string;
	cover?: string;
	resolution?: [width: number, height: number];
	build?: () => StudioMap;
	outside?: string;
	exitPoint?: Point;
	ambientEffects?: () => SceneEffect[];
	entrances?: Entrance[];
};

function cell(col: number, row: number, map: StudioMap): Point {
	return { x: (col + 0.5) / map.width, y: (row + 0.5) / map.height };
}

type Layout = {
	base?: Surface;
	areas?: Area[];
	rooms?: Area[];
	furniture?: Furniture[];
	lights?: [col: number, row: number][];
	doors?: [col: number, row: number][];
	spawn?: [col: number, row: number];
};

const nearEntrance = { x: 0.5, y: 0.92 };

function tileArea(
	map: StudioMap,
	[left, top, right, bottom, material]: Area,
	walls = false,
) {
	for (let y = top; y <= bottom; y++) {
		for (let x = left; x <= right; x++) {
			const boundary = x === left || x === right || y === top || y === bottom;
			map.tiles[`${x},${y}`] = walls && boundary ? "wall" : material;
		}
	}
}

function layout(
	name: string,
	category: Category,
	id: string,
	description: string,
	design: Layout,
	outside?: string,
	entrances?: Entrance[],
): CatalogEntry {
	return {
		id,
		name,
		category,
		description,
		outside,
		entrances,
		build: () => {
			const map = makeMap(name);
			map.grid = false;
			if (design.base) tileArea(map, [0, 0, 29, 19, design.base]);
			for (const area of design.areas ?? []) tileArea(map, area);
			for (const room of design.rooms ?? []) tileArea(map, room, true);
			for (const [x, y] of design.doors ?? []) map.tiles[`${x},${y}`] = "door";
			for (const [asset, x, y, angle = 0, size] of design.furniture ?? []) {
				const item = makeProp(
					ASSETS.find(({ id }) => id === asset) ?? ASSETS[0],
					cell(x, y, map),
				);
				map.props.push({ ...item, angle, size: size ?? item.size });
			}
			map.effects = (design.lights ?? []).map(([x, y]) =>
				makeEffect("lantern", [cell(x, y, map)]),
			);
			if (design.spawn) map.token = cell(...design.spawn, map);
			return map;
		},
	};
}

const village = "vila-ponte";
const harbor = "porto-lua";
const abbey = "abadia";
const plaza = "mercado";
const fortress = "fortaleza-vigilia";

const fullSceneArt = {
	volcano: [volcano, volcanoCover],
	fortaleza: [fortaleza, fortalezaCover],
	salao: [salao, salaoCover],
	reservatorio: [reservatorio, reservatorioCover],
	bosque: [bosque, bosqueCover],
	oasis: [oasis, oasisCover],
	laboratorio: [laboratorio, laboratorioCover],
};

function illustrated(
	image: keyof typeof fullSceneArt,
	entry: Omit<CatalogEntry, "art" | "cover" | "resolution">,
): CatalogEntry {
	const [art, cover] = fullSceneArt[image];
	return { ...entry, art, cover, resolution: [1536, 1024] };
}

export const MAP_CATALOG: CatalogEntry[] = [
	illustrated("volcano", {
		id: "ponte-obsidiana",
		name: "Ponte de Obsidiana",
		category: "Masmorras",
		description:
			"Uma ponte sobre um rio de lava corrente, com brasas subindo pela caverna.",
		ambientEffects: sceneAmbience.volcano,
	}),
	illustrated("fortaleza", {
		id: fortress,
		name: "Fortaleza da Vigília",
		category: "Povoados",
		description:
			"Pátio nas falésias com entradas para o salão e o reservatório.",
		entrances: [
			["Salão do Trono", 14.5, 3, "salao-vigilia"],
			["Reservatório da Fortaleza", 23.5, 9, "reservatorio-vigilia"],
		],
	}),
	illustrated("salao", {
		id: "salao-vigilia",
		name: "Salão do Trono",
		category: "Casas",
		description: "Nave de pedra, aposentos laterais e um trono ao fundo.",
		outside: fortress,
	}),
	illustrated("reservatorio", {
		id: "reservatorio-vigilia",
		name: "Reservatório da Fortaleza",
		category: "Masmorras",
		description: "Uma cisterna antiga com passarelas, arcos e comportas.",
		outside: fortress,
		exitPoint: { x: 0.9, y: 0.19 },
		ambientEffects: sceneAmbience.reservoir,
	}),
	illustrated("bosque", {
		id: "bosque-folhas",
		name: "Bosque das Folhas Mortas",
		category: "Natureza",
		description: "Trilhas de outono, chuva e uma árvore caída sobre o riacho.",
		ambientEffects: sceneAmbience.fall,
	}),
	illustrated("oasis", {
		id: "oasis-aurora",
		name: "Oásis da Aurora",
		category: "Natureza",
		description: "Piscinas turquesa, ruínas e tendas de uma rota de caravanas.",
	}),
	illustrated("laboratorio", {
		id: "observatorio-mar",
		name: "Observatório das Marés",
		category: "Masmorras",
		description:
			"Uma câmara circular com instrumentos e aposentos de estudiosos.",
	}),
	layout(
		"Vila da Ponte Velha",
		"Povoados",
		village,
		"Seis portas abrem casas, oficinas e a taverna da vila.",
		{
			base: "grass",
			areas: [
				[0, 8, 29, 10, "dirt"],
				[12, 0, 16, 19, "dirt"],
				[25, 0, 29, 19, "water"],
				[24, 8, 29, 10, "wood"],
				[11, 6, 17, 12, "floor"],
			],
			rooms: [
				[2, 2, 9, 6, "wood"],
				[11, 1, 17, 4, "wood"],
				[19, 2, 23, 6, "wood"],
				[2, 12, 9, 17, "wood"],
				[11, 14, 17, 18, "wood"],
				[19, 12, 23, 17, "floor"],
			],
			doors: [
				[6, 6],
				[14, 4],
				[21, 6],
				[6, 12],
				[14, 14],
				[21, 12],
			],
			furniture: [
				["well", 12, 11],
				["tree", 1, 2],
				["tree", 10, 19],
				["tree", 23, 0],
				["rocks", 24, 4],
				["stall", 16, 11],
			],
			lights: [
				[4, 8],
				[21, 9],
			],
			spawn: [0, 9],
		},
		undefined,
		[
			["Casa do lenhador", 6, 6, "lenhador"],
			["Taverna da Estrada", 14, 4, "taverna"],
			["Botica", 21, 6, "botica"],
			["Casa de família", 6, 12, "familia"],
			["Oficina do ferreiro", 14, 14, "ferreiro"],
			["Capela", 21, 12, "capela"],
		],
	),
	{
		id: plaza,
		name: "Praça das Bandeiras",
		category: "Povoados",
		description: "Mercado central com acesso à mansão e ao armazém.",
		art: market,
		entrances: [
			["Mansão do mercador", 23, 6, "mansao"],
			["Armazém", 4, 10, "armazem"],
		],
	},
	{
		id: "gotica",
		name: "Cidade Gótica",
		category: "Povoados",
		description: "Becos, canal com correnteza e arandelas nas margens.",
		art: gothic,
		build: () => ({
			...makeMap("Cidade Gótica"),
			background: gothic,
			grid: false,
			effects: EXAMPLE_EFFECTS,
			token: { x: 0.31, y: 0.49 },
		}),
		entrances: [
			["Casa da vigia", 8, 9, "vigia"],
			["Biblioteca", 22, 11, "biblioteca"],
		],
	},
	layout(
		"Porto da Lua Baixa",
		"Povoados",
		harbor,
		"Cais de madeira, oficina naval, alfândega e passagem para a enseada.",
		{
			base: "water",
			areas: [
				[0, 0, 12, 19, "floor"],
				[13, 3, 26, 5, "wood"],
				[13, 12, 24, 15, "wood"],
				[17, 6, 19, 11, "wood"],
			],
			rooms: [
				[2, 1, 10, 6, "wood"],
				[2, 12, 10, 18, "floor"],
			],
			doors: [
				[7, 6],
				[7, 12],
			],
			furniture: [
				["boat", 22, 2, 90],
				["boat", 21, 16, -90],
				["barrels", 13, 13],
				["barrels", 16, 4],
				["chest", 16, 14],
				["rocks", 25, 17],
			],
			lights: [
				[12, 4],
				[18, 13],
			],
			spawn: [12, 8],
		},
		undefined,
		[
			["Oficina naval", 7, 6, "naval"],
			["Alfândega", 7, 12, "alfandega"],
			["Enseada dos contrabandistas", 25, 13, "enseada"],
		],
	),
	layout(
		"Pátio da Abadia",
		"Povoados",
		abbey,
		"Claustro com caminhos para a biblioteca, o santuário e a cripta.",
		{
			base: "grass",
			areas: [
				[5, 3, 24, 16, "floor"],
				[11, 6, 18, 13, "grass"],
				[13, 13, 16, 19, "floor"],
			],
			rooms: [
				[6, 0, 12, 4, "floor"],
				[18, 0, 24, 4, "floor"],
				[20, 12, 27, 16, "floor"],
			],
			doors: [
				[9, 4],
				[21, 4],
				[23, 12],
			],
			furniture: [
				["well", 14, 9],
				["tree", 11, 11],
				["tree", 18, 6],
				["pew", 8, 8],
				["pew", 21, 8],
			],
			lights: [
				[8, 13],
				[21, 10],
			],
			spawn: [14, 18],
		},
		undefined,
		[
			["Biblioteca", 9, 4, "biblioteca"],
			["Santuário", 21, 4, "santuario"],
			["Cripta dos Ancestrais", 23, 12, "cripta"],
		],
	),
	{
		id: "bruxa",
		name: "Cabana da feiticeira",
		category: "Casas",
		description: "Interior ilustrado, jardim e bancada de poções.",
		art: cottage,
		outside: "trilha",
	},
	{
		id: "mansao",
		name: "Mansão do mercador",
		category: "Casas",
		description: "Vestíbulo, quartos e salas em planta aberta.",
		art: manor,
		outside: plaza,
	},
	layout(
		"Casa do lenhador",
		"Casas",
		"lenhador",
		"Cabana com quarto, cozinha e bancada de ferramentas.",
		{
			base: "grass",
			areas: [[13, 16, 15, 19, "dirt"]],
			rooms: [
				[5, 3, 24, 16, "wood"],
				[5, 3, 13, 10, "wood"],
			],
			doors: [
				[13, 7],
				[14, 16],
			],
			furniture: [
				["bed", 8, 6],
				["chest", 10, 8],
				["workbench", 8, 13],
				["hearth", 20, 5],
				["dining", 18, 10],
				["rug", 15, 13],
			],
			lights: [
				[20, 6],
				[10, 5],
			],
			spawn: [14, 15],
		},
		village,
	),
	layout(
		"Casa de família",
		"Casas",
		"familia",
		"Dois quartos, cozinha, sala de jantar e jardim.",
		{
			base: "grass",
			areas: [[11, 12, 18, 19, "dirt"]],
			rooms: [
				[4, 2, 25, 15, "wood"],
				[4, 2, 13, 8, "wood"],
				[17, 2, 25, 8, "wood"],
				[4, 8, 12, 15, "floor"],
			],
			doors: [
				[9, 8],
				[20, 8],
				[12, 11],
				[15, 15],
			],
			furniture: [
				["double-bed", 7, 5],
				["bed", 20, 5],
				["chest", 23, 5],
				["hearth", 7, 12],
				["dining", 17, 11],
				["rug", 21, 12],
				["tree", 26, 17],
			],
			lights: [
				[7, 11],
				[20, 10],
			],
			spawn: [15, 14],
		},
		village,
	),
	layout(
		"Casa da vigia",
		"Casas",
		"vigia",
		"Quarto apertado e sala de observação com vista para o canal.",
		{
			areas: [
				[21, 0, 29, 19, "water"],
				[18, 8, 24, 10, "wood"],
			],
			rooms: [
				[6, 4, 20, 16, "wood"],
				[6, 4, 12, 10, "wood"],
				[16, 4, 20, 8, "floor"],
			],
			doors: [
				[10, 10],
				[18, 8],
				[20, 9],
				[13, 16],
			],
			furniture: [
				["bed", 8, 7],
				["workbench", 18, 6],
				["bookcase", 8, 12],
				["barrels", 18, 13],
				["dining", 14, 11],
			],
			lights: [[17, 9]],
			spawn: [13, 15],
		},
		"gotica",
	),
	layout(
		"Chalé da Montanha",
		"Casas",
		"chale",
		"Abrigo de trilha, dormitório coletivo e lareira.",
		{
			areas: [[11, 14, 17, 19, "dirt"]],
			rooms: [
				[4, 4, 24, 15, "wood"],
				[4, 4, 10, 15, "wood"],
			],
			doors: [
				[10, 11],
				[14, 15],
			],
			furniture: [
				["bed", 6, 6],
				["bed", 6, 10],
				["bed", 8, 13, 90],
				["hearth", 20, 6],
				["dining", 17, 10],
				["rug", 14, 8],
				["barrels", 22, 13],
				["rocks", 4, 17],
			],
			lights: [[20, 7]],
			spawn: [14, 14],
		},
		"desfiladeiro",
	),
	{
		id: "taverna",
		name: "Taverna da Estrada",
		category: "Comércio",
		description: "Salão com mesas de refeições, luz e adega acessível.",
		build: makeTavern,
		outside: village,
		entrances: [["Adega", 20, 6, "adega"]],
	},
	layout(
		"Botica da Erva Prateada",
		"Comércio",
		"botica",
		"Balcão, estoque de ervas e laboratório no fundo.",
		{
			rooms: [
				[5, 3, 24, 16, "wood"],
				[15, 3, 24, 9, "floor"],
			],
			doors: [
				[18, 9],
				[14, 16],
			],
			furniture: [
				["alchemy", 19, 6],
				["bookcase", 22, 6],
				["workbench", 10, 7],
				["ferns", 8, 12],
				["ferns", 20, 13],
				["bookcase", 8, 5],
				["chest", 15, 11],
			],
			lights: [
				[19, 7],
				[10, 8],
			],
			spawn: [14, 15],
		},
		village,
	),
	layout(
		"Ferraria do Prego Negro",
		"Comércio",
		"ferreiro",
		"Forja, bancada de reparos, bigorna e quintal.",
		{
			base: "dirt",
			areas: [
				[0, 0, 5, 19, "grass"],
				[23, 0, 29, 19, "grass"],
			],
			rooms: [
				[6, 3, 22, 15, "floor"],
				[14, 3, 22, 8, "wood"],
			],
			doors: [
				[18, 8],
				[14, 15],
			],
			furniture: [
				["hearth", 8, 6],
				["anvil", 11, 9],
				["workbench", 15, 11],
				["barrels", 19, 5],
				["chest", 20, 12],
				["rocks", 7, 17],
			],
			lights: [
				[8, 7],
				[13, 10],
			],
			spawn: [14, 14],
		},
		village,
	),
	layout(
		"Armazém das Bandeiras",
		"Comércio",
		"armazem",
		"Depósito com corredores de carga e escritório.",
		{
			rooms: [
				[3, 3, 26, 16, "wood"],
				[20, 3, 26, 9, "floor"],
			],
			doors: [
				[22, 9],
				[14, 16],
			],
			furniture: [
				["barrels", 7, 6],
				["barrels", 7, 12],
				["barrels", 13, 6],
				["barrels", 17, 10],
				["chest", 23, 6],
				["workbench", 21, 12],
				["chest", 8, 14],
			],
			lights: [[12, 9]],
			spawn: [14, 15],
		},
		plaza,
	),
	layout(
		"Oficina Naval",
		"Comércio",
		"naval",
		"Estaleiro pequeno com barcos, bancadas e saída para o cais.",
		{
			base: "water",
			areas: [
				[0, 2, 26, 17, "wood"],
				[20, 7, 29, 9, "wood"],
			],
			rooms: [
				[2, 2, 19, 17, "wood"],
				[2, 2, 10, 8, "floor"],
			],
			doors: [
				[10, 6],
				[19, 8],
			],
			furniture: [
				["boat", 23, 13],
				["boat", 25, 5, 90],
				["workbench", 9, 12],
				["workbench", 13, 4],
				["barrels", 5, 5],
				["barrels", 17, 13],
			],
			lights: [[11, 10]],
			spawn: [18, 8],
		},
		harbor,
	),
	layout(
		"Alfândega das Docas",
		"Comércio",
		"alfandega",
		"Recepção, escritório e sala de inspeção de carga.",
		{
			rooms: [
				[4, 3, 25, 16, "floor"],
				[4, 3, 12, 10, "wood"],
				[17, 3, 25, 10, "floor"],
			],
			doors: [
				[10, 10],
				[21, 10],
				[14, 16],
			],
			furniture: [
				["bookcase", 7, 5],
				["workbench", 9, 7],
				["chest", 20, 6],
				["barrels", 23, 6],
				["pew", 10, 13],
				["dining", 18, 13],
			],
			lights: [
				[8, 9],
				[21, 12],
			],
			spawn: [14, 15],
		},
		harbor,
	),
	layout(
		"Trilha dos Pinheiros",
		"Natureza",
		"trilha",
		"Caminho sinuoso, acampamento e passagem para a cabana.",
		{
			base: "grass",
			areas: [
				[0, 11, 8, 13, "dirt"],
				[8, 8, 11, 13, "dirt"],
				[11, 7, 21, 9, "dirt"],
				[20, 7, 23, 14, "dirt"],
				[23, 12, 29, 14, "dirt"],
				[14, 3, 19, 6, "dirt"],
			],
			furniture: [
				["tree", 3, 4],
				["tree", 8, 16],
				["tree", 15, 16],
				["tree", 24, 3],
				["tree", 24, 17],
				["ferns", 6, 9],
				["rocks", 12, 4],
				["campfire", 16, 5],
				["rocks", 21, 11],
			],
			lights: [[16, 5]],
			spawn: [1, 12],
		},
		undefined,
		[
			["Cabana da feiticeira", 27, 13, "bruxa"],
			["Clareira do Círculo Antigo", 17, 6, "clareira"],
		],
	),
	{
		id: "clareira",
		name: "Clareira do Círculo Antigo",
		category: "Natureza",
		description: "Bosque ilustrado com menires e uma trilha entre as árvores.",
		art: grove,
		outside: "trilha",
	},
	{
		id: "enseada",
		name: "Enseada dos Contrabandistas",
		category: "Natureza",
		description:
			"Gruta costeira ilustrada, com passarelas sobre águas profundas.",
		art: cove,
		outside: harbor,
	},
	{
		id: "desfiladeiro",
		name: "Desfiladeiro da Vigília",
		category: "Natureza",
		description: "Passo alpino nevado com acesso ao chalé.",
		art: pass,
		ambientEffects: sceneAmbience.snow,
		entrances: [["Chalé da Montanha", 8, 10, "chale"]],
	},
	layout(
		"Acampamento do Rio",
		"Natureza",
		"acampamento",
		"Bancos de areia, travessia de madeira e fogueira.",
		{
			base: "grass",
			areas: [
				[0, 5, 10, 8, "water"],
				[9, 5, 13, 11, "water"],
				[12, 9, 20, 12, "water"],
				[19, 9, 22, 15, "water"],
				[21, 13, 29, 16, "water"],
				[16, 8, 17, 14, "wood"],
				[9, 13, 15, 17, "dirt"],
			],
			furniture: [
				["campfire", 12, 15],
				["tree", 3, 3],
				["tree", 4, 14],
				["tree", 24, 6],
				["tree", 27, 18],
				["rocks", 19, 14],
				["boat", 24, 15],
				["pew", 10, 15],
			],
			lights: [[12, 15]],
			spawn: [2, 17],
		},
	),
	layout(
		"Capela da Ponte",
		"Masmorras",
		"capela",
		"Nave de pedra, bancos e acesso às catacumbas.",
		{
			rooms: [
				[6, 3, 23, 16, "floor"],
				[11, 1, 18, 6, "floor"],
			],
			doors: [
				[14, 6],
				[14, 16],
			],
			furniture: [
				["altar", 14, 4],
				["pew", 10, 9],
				["pew", 18, 9],
				["pew", 10, 12],
				["pew", 18, 12],
				["rug", 14, 10],
			],
			lights: [
				[9, 7],
				[20, 7],
			],
			spawn: [14, 15],
		},
		village,
		[["Catacumbas", 16, 5, "catacumbas"]],
	),
	layout(
		"Biblioteca das Candeias",
		"Comércio",
		"biblioteca",
		"Salão de leitura, arquivo e estantes altas.",
		{
			rooms: [
				[4, 3, 25, 16, "wood"],
				[18, 3, 25, 10, "floor"],
			],
			doors: [
				[20, 10],
				[14, 16],
			],
			furniture: [
				["bookcase", 7, 6],
				["bookcase", 11, 6],
				["bookcase", 15, 6],
				["bookcase", 22, 6],
				["dining", 10, 11],
				["dining", 15, 11],
				["rug", 18, 13],
				["chest", 22, 8],
			],
			lights: [
				[12, 9],
				[22, 11],
			],
			spawn: [14, 15],
		},
		abbey,
	),
	layout(
		"Santuário das Lanternas",
		"Masmorras",
		"santuario",
		"Recinto ritual com pátio, colunas e altar iluminado.",
		{
			areas: [[9, 1, 20, 19, "floor"]],
			rooms: [
				[4, 3, 25, 16, "floor"],
				[10, 3, 19, 8, "floor"],
			],
			doors: [
				[14, 8],
				[14, 16],
			],
			furniture: [
				["altar", 14, 5],
				["pillar", 8, 8],
				["pillar", 21, 8],
				["pillar", 8, 13],
				["pillar", 21, 13],
				["rug", 14, 12],
				["arch", 14, 15],
			],
			lights: [
				[9, 11],
				[19, 11],
				[14, 5],
			],
			spawn: [14, 18],
		},
		abbey,
	),
	{
		id: "cripta",
		name: "Cripta dos Ancestrais",
		category: "Masmorras",
		description: "Duas câmaras sepulcrais ligadas por um corredor estreito.",
		build: makeCrypt,
		outside: abbey,
	},
	layout(
		"Catacumbas da Ponte",
		"Masmorras",
		"catacumbas",
		"Galerias funerárias com nichos, alcovas e ossuário.",
		{
			areas: [
				[12, 0, 16, 19, "floor"],
				[3, 8, 26, 10, "floor"],
			],
			rooms: [
				[3, 2, 11, 8, "floor"],
				[18, 2, 26, 8, "floor"],
				[5, 11, 11, 17, "floor"],
				[18, 11, 25, 17, "floor"],
			],
			doors: [
				[8, 8],
				[22, 8],
				[9, 11],
				[22, 11],
			],
			furniture: [
				["sarcophagus", 7, 5, 90],
				["altar", 22, 5],
				["sarcophagus", 8, 14],
				["sarcophagus", 22, 14],
				["pillar", 14, 7],
				["chest", 24, 15],
			],
			lights: [
				[14, 12],
				[14, 4],
			],
			spawn: [14, 1],
		},
		"capela",
	),
	layout(
		"Adega da Estrada",
		"Masmorras",
		"adega",
		"Porão com barris, depósito fechado e passagem estreita.",
		{
			areas: [[12, 13, 16, 19, "floor"]],
			rooms: [
				[3, 2, 26, 14, "floor"],
				[18, 2, 26, 9, "wood"],
			],
			doors: [
				[21, 9],
				[14, 14],
			],
			furniture: [
				["barrels", 6, 5],
				["barrels", 6, 10],
				["barrels", 12, 5],
				["barrels", 12, 10],
				["chest", 22, 5],
				["pew", 24, 11],
			],
			lights: [
				[12, 8],
				[24, 7],
			],
			spawn: [14, 18],
		},
		"taverna",
	),
	layout(
		"Mina da Veia Cinzenta",
		"Masmorras",
		"mina",
		"Três câmaras de mineração, lago subterrâneo e túneis.",
		{
			areas: [
				[0, 8, 28, 11, "dirt"],
				[6, 2, 11, 16, "dirt"],
				[18, 5, 24, 15, "dirt"],
				[19, 12, 29, 19, "water"],
			],
			rooms: [
				[2, 1, 10, 7, "floor"],
				[12, 6, 18, 13, "wood"],
				[20, 2, 27, 8, "floor"],
			],
			doors: [
				[8, 7],
				[12, 9],
				[18, 9],
				[23, 8],
			],
			furniture: [
				["rocks", 6, 4],
				["rocks", 24, 5],
				["rocks", 9, 14],
				["barrels", 15, 8],
				["workbench", 15, 11],
				["boat", 23, 14],
			],
			lights: [
				[7, 9],
				[21, 10],
			],
			spawn: [0, 9],
		},
	),
];

export function createCatalogMap(entry: CatalogEntry, locationGroup?: string) {
	const map = entry.build?.() ?? {
		...makeMap(
			entry.name,
			entry.resolution ? 30 : 24,
			entry.resolution ? 20 : 24,
		),
		background: entry.art,
		grid: false,
	};
	if (entry.ambientEffects) map.effects = entry.ambientEffects();
	map.catalogId = entry.id;
	map.locationGroup = locationGroup ?? map.id;
	const doors = (entry.entrances ?? []).map(
		([label, x, y, template]): MapDoor => ({
			id: crypto.randomUUID(),
			label,
			point: { x: (x + 0.5) / 30, y: (y + 0.5) / 20 },
			target: { template },
		}),
	);
	if (entry.outside) {
		const outside = MAP_CATALOG.find(({ id }) => id === entry.outside)?.name;
		doors.push({
			id: crypto.randomUUID(),
			label: `Sair para ${outside}`,
			point: entry.exitPoint ?? (entry.build ? map.token : nearEntrance),
			target: { template: entry.outside },
		});
	}
	if (entry.id === "taverna")
		map.effects = [makeEffect("lantern", [{ x: 0.55, y: 0.32 }])];
	if (entry.id === "cripta")
		map.effects = [
			{
				...makeEffect("lantern", [{ x: 0.15, y: 0.36 }]),
				name: "Luz da entrada",
			},
			{
				...makeEffect("lantern", [{ x: 0.82, y: 0.58 }]),
				name: "Luz do altar",
			},
		];
	return { ...map, doors };
}
