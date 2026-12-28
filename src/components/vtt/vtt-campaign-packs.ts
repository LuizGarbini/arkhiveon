import { READY_MAPS } from "@/components/vtt/vtt-ready-maps";
import type {
	CampaignPack,
	CampaignPackScene,
} from "@/lib/vtt/campaign-pack-create";

function house(
	id: string,
	name: string,
	beat: string,
	play: Pick<CampaignPackScene, "arrivalText" | "cast"> = {},
): CampaignPackScene {
	const map = READY_MAPS.find((item) => item.id === id);
	if (!map) throw new Error(`Mapa pronto desconhecido: ${id}`);
	return {
		id,
		name,
		beat,
		cover: map.cover,
		image: map.image,
		width: map.width,
		height: map.height,
		columns: map.columns,
		rows: map.rows,
		walls: map.walls,
		...play,
	};
}

/** Campanha feita só com os mapas do próprio Arkhiveon. */
const VIGILIA: CampaignPack = {
	id: "vigilia",
	name: "A Vigília Afogada",
	description:
		"Dez cenas em sequência, da estalagem na estrada até a ponte sobre a lava, com NPCs e inimigos já no lugar, frase de chegada em cada uma e quatro heróis prontos.",
	heroes: { tokens: ["paladina", "ladino", "bardo", "barbaro"], at: [9, 5] },
	scenes: [
		house(
			"estalagem",
			"1. A Estalagem do Anzol",
			"O grupo se conhece e ouve o pedido de ajuda da Vigília.",
			{
				arrivalText:
					"A lanterna do Anzol balança na chuva. Lá dentro, uma mensageira de capa molhada espera por quem aceite o serviço.",
				cast: [
					{ token: "taverneiro", name: "Mestre Anzol", at: [8, 2], hp: 9 },
					{
						token: "guarda",
						name: "Mensageira da Vigília",
						at: [5, 7],
						hp: 11,
					},
					{ token: "campones", name: "Pescador", at: [5, 10], hp: 4 },
					{ token: "erudita", name: "Irmã Coralina", at: [12, 7], hp: 6 },
					{
						token: "bandido",
						name: "Espião",
						at: [18, 9],
						hp: 11,
						enemy: true,
					},
				],
			},
		),
		house(
			"bosque-folhas",
			"2. Bosque das Folhas Mortas",
			"Emboscada na trilha; a árvore caída esconde quem vigia a estrada.",
			{
				arrivalText:
					"A trilha cruza o riacho por uma árvore caída. As folhas abafam os passos, os seus e os de mais alguém.",
				cast: [
					{ token: "campones", name: "Viajante ferido", at: [24, 13], hp: 4 },
					{
						token: "bandido",
						name: "Salteador",
						at: [20, 6],
						hp: 11,
						enemy: true,
					},
					{
						token: "bandido",
						name: "Salteador",
						at: [22, 8],
						hp: 11,
						enemy: true,
					},
					{
						token: "bandido",
						name: "Chefe dos salteadores",
						at: [5, 4],
						hp: 18,
						enemy: true,
					},
					{ token: "lobo", name: "Lobo", at: [6, 13], hp: 11, enemy: true },
					{ token: "lobo", name: "Lobo", at: [8, 15], hp: 11, enemy: true },
				],
			},
		),
		house(
			"torre",
			"3. A Torre de Vigia",
			"O posto avançado foi tomado. Lá dentro está o mapa da fortaleza.",
			{
				arrivalText:
					"A torre de vigia está sem luz. A porta bate com o vento e ninguém responde ao chamado.",
				cast: [
					{ token: "guarda", name: "Vigia sobrevivente", at: [5, 30], hp: 11 },
					{
						token: "cultista",
						name: "Cultista da Maré",
						at: [10, 21],
						hp: 9,
						enemy: true,
					},
					{
						token: "cultista",
						name: "Cultista da Maré",
						at: [9, 19],
						hp: 9,
						enemy: true,
					},
					{
						token: "zumbi",
						name: "Vigia afogado",
						at: [22, 18],
						hp: 22,
						enemy: true,
					},
					{
						token: "zumbi",
						name: "Vigia afogado",
						at: [27, 22],
						hp: 22,
						enemy: true,
					},
					{
						token: "carnical",
						name: "Carniçal",
						at: [25, 20],
						hp: 22,
						enemy: true,
					},
					{
						token: "cultista",
						name: "Arauto da Maré",
						at: [39, 20],
						hp: 18,
						enemy: true,
					},
				],
			},
		),
		house(
			"fortaleza-vigilia",
			"4. Fortaleza da Vigília",
			"O pátio nas falésias: dá para entrar pelo salão ou pelo reservatório.",
			{
				arrivalText:
					"As tochas do pátio ainda ardem, mas os vultos nas muralhas andam devagar demais para serem sentinelas.",
				cast: [
					{ token: "guarda", name: "Tenente Íris", at: [14, 16], hp: 16 },
					{
						token: "zumbi",
						name: "Vigia afogado",
						at: [10, 8],
						hp: 22,
						enemy: true,
					},
					{
						token: "zumbi",
						name: "Vigia afogado",
						at: [18, 9],
						hp: 22,
						enemy: true,
					},
					{
						token: "zumbi",
						name: "Vigia afogado",
						at: [14, 11],
						hp: 22,
						enemy: true,
					},
					{
						token: "esqueleto-arqueiro",
						name: "Besteiro afogado",
						at: [8, 6],
						hp: 13,
						enemy: true,
					},
					{
						token: "esqueleto-arqueiro",
						name: "Besteiro afogado",
						at: [21, 6],
						hp: 13,
						enemy: true,
					},
				],
			},
		),
		house(
			"salao-vigilia",
			"5. O Salão do Trono",
			"Quem senta no trono não é mais o comandante da Vigília.",
			{
				arrivalText:
					"O tapete vermelho leva até o trono. Quem está sentado nele não se levanta para receber vocês.",
				cast: [
					{ token: "nobre", name: "Intendente Valério", at: [27, 12], hp: 9 },
					{
						token: "espectro",
						name: "O Comandante Afogado",
						at: [14, 3],
						hp: 70,
						enemy: true,
					},
					{
						token: "esqueleto",
						name: "Guarda de honra",
						at: [12, 7],
						hp: 13,
						enemy: true,
					},
					{
						token: "esqueleto",
						name: "Guarda de honra",
						at: [17, 7],
						hp: 13,
						enemy: true,
					},
					{
						token: "zumbi",
						name: "Vigia afogado",
						at: [12, 11],
						hp: 22,
						enemy: true,
					},
					{
						token: "zumbi",
						name: "Vigia afogado",
						at: [17, 11],
						hp: 22,
						enemy: true,
					},
					{
						token: "cultista",
						name: "Cultista da Maré",
						at: [5, 9],
						hp: 9,
						enemy: true,
					},
				],
			},
		),
		house(
			"reservatorio-vigilia",
			"6. O Reservatório",
			"Passarelas sobre a água e as comportas que seguram a maré.",
			{
				arrivalText:
					"A água da cisterna está escura e alta demais. As correntes das comportas rangem sozinhas.",
				cast: [
					{
						token: "cultista",
						name: "Mestre das comportas",
						at: [12, 3],
						hp: 18,
						enemy: true,
					},
					{
						token: "cultista",
						name: "Cultista da Maré",
						at: [8, 6],
						hp: 9,
						enemy: true,
					},
					{
						token: "cultista",
						name: "Cultista da Maré",
						at: [8, 14],
						hp: 9,
						enemy: true,
					},
					{
						token: "zumbi",
						name: "Vigia afogado",
						at: [14, 10],
						hp: 22,
						enemy: true,
					},
					{
						token: "zumbi",
						name: "Vigia afogado",
						at: [20, 10],
						hp: 22,
						enemy: true,
					},
					{
						token: "kraken",
						name: "O que vive na cisterna",
						at: [16, 7],
						hp: 90,
						enemy: true,
					},
				],
			},
		),
		house(
			"cripta",
			"7. A Cripta dos Vigias",
			"Os antigos guardiões não descansam; aqui está a chave do observatório.",
			{
				arrivalText:
					"O ar da cripta é seco, apesar de tudo lá em cima. Os nomes nas lápides são todos de vigias.",
				cast: [
					{
						token: "esqueleto",
						name: "Vigia antigo",
						at: [4, 7],
						hp: 13,
						enemy: true,
					},
					{
						token: "esqueleto",
						name: "Vigia antigo",
						at: [6, 9],
						hp: 13,
						enemy: true,
					},
					{
						token: "fantasma",
						name: "Sentinela sem descanso",
						at: [10, 7],
						hp: 22,
						enemy: true,
					},
					{
						token: "esqueleto-arqueiro",
						name: "Arqueiro antigo",
						at: [14, 6],
						hp: 13,
						enemy: true,
					},
					{
						token: "esqueleto-arqueiro",
						name: "Arqueiro antigo",
						at: [18, 10],
						hp: 13,
						enemy: true,
					},
					{
						token: "mumia",
						name: "O Primeiro Vigia",
						at: [19, 7],
						hp: 58,
						enemy: true,
					},
				],
			},
		),
		house(
			"observatorio-mares",
			"8. Observatório das Marés",
			"Os instrumentos mostram de onde vem o que afoga a costa.",
			{
				arrivalText:
					"A esfera de bronze ainda gira no centro da sala. Alguém vem mantendo os instrumentos em ordem.",
				cast: [
					{ token: "erudita", name: "Astrônoma Selene", at: [11, 12], hp: 6 },
					{
						token: "cultista",
						name: "Cultista da Maré",
						at: [10, 5],
						hp: 9,
						enemy: true,
					},
					{
						token: "cultista",
						name: "Cultista da Maré",
						at: [20, 11],
						hp: 9,
						enemy: true,
					},
					{
						token: "fantasma",
						name: "Eco do último vigia",
						at: [19, 5],
						hp: 22,
						enemy: true,
					},
					{
						token: "espectro",
						name: "A Sombra da Maré",
						at: [15, 12],
						hp: 45,
						enemy: true,
					},
				],
			},
		),
		house(
			"oasis-aurora",
			"9. Oásis da Aurora",
			"A caravana que conhece o caminho para a montanha de fogo.",
			{
				arrivalText:
					"Depois de dias de areia, água de verdade. A caravana já montou as tendas e observa os recém-chegados.",
				cast: [
					{
						token: "mercadora",
						name: "Zahra, a caravaneira",
						at: [8, 8],
						hp: 8,
					},
					{ token: "campones", name: "Cameleiro", at: [7, 12], hp: 4 },
					{ token: "guarda", name: "Guarda da caravana", at: [13, 7], hp: 11 },
					{ token: "nobre", name: "Xeque Idris", at: [9, 6], hp: 9 },
					{
						token: "bandido",
						name: "Ladrão de água",
						at: [24, 16],
						hp: 11,
						enemy: true,
					},
					{
						token: "serpente",
						name: "Serpente das ruínas",
						at: [27, 12],
						hp: 11,
						enemy: true,
					},
				],
			},
		),
		house(
			"ponte-obsidiana",
			"10. A Ponte de Obsidiana",
			"O confronto final, sobre o rio de lava.",
			{
				arrivalText:
					"O calor distorce o ar. A ponte de pedra negra é o único caminho, e do outro lado alguém espera.",
				cast: [
					{
						token: "elemental-de-fogo",
						name: "Chama viva",
						at: [11, 8],
						hp: 30,
						enemy: true,
					},
					{
						token: "elemental-de-fogo",
						name: "Chama viva",
						at: [14, 9],
						hp: 30,
						enemy: true,
					},
					{
						token: "cultista",
						name: "Cultista da Maré",
						at: [21, 6],
						hp: 9,
						enemy: true,
					},
					{
						token: "cultista",
						name: "Cultista da Maré",
						at: [22, 12],
						hp: 9,
						enemy: true,
					},
					{
						token: "necromante",
						name: "O Arauto da Maré",
						at: [24, 9],
						hp: 40,
						enemy: true,
					},
					{
						token: "elemental-de-fogo",
						name: "O Coração da Montanha",
						at: [17, 9],
						hp: 90,
						enemy: true,
					},
				],
			},
		),
	],
};

function dyson(
	id: string,
	name: string,
	beat: string,
	[width, height, columns, rows]: [number, number, number, number],
	play: Pick<CampaignPackScene, "arrivalText" | "cast"> = {},
): CampaignPackScene {
	return {
		id: `dyson-${id}`,
		name,
		beat,
		cover: `/vtt-maps/dyson/${id}-capa.webp`,
		image: `/vtt-maps/dyson/${id}.webp`,
		width,
		height,
		columns,
		rows,
		...play,
	};
}

/**
 * Mapas a nanquim de Dyson Logos, só os que ele liberou para uso comercial
 * (lista em dysonlogos.blog/maps/commercial-maps). Nomes e textos são nossos;
 * a origem de cada arquivo está em public/vtt-maps/dyson/CREDITOS.md.
 */
const DRAGAO: CampaignPack = {
	id: "caminho-do-dragao",
	name: "O Caminho do Dragão",
	description:
		"Dezessete cenas, da vila até o covil do dragão, com NPCs e inimigos já no lugar, frase de chegada em cada uma e quatro heróis prontos para os jogadores.",
	credit:
		"Cartografia de Dyson Logos (dysonlogos.blog), usada sob a licença comercial gratuita do autor.",
	heroes: {
		tokens: ["guerreiro", "arqueira", "mago", "cleriga"],
		at: [16, 12],
	},
	scenes: [
		dyson(
			"vila",
			"1. A Vila de Salgueiral",
			"Onde tudo começa: o moinho parou e alguém sumiu na estrada do rio.",
			[2560, 1360, 64, 34],
			{
				arrivalText:
					"A estrada desce até Salgueiral. O moinho está parado e há gente demais na praça para uma manhã de trabalho.",
				cast: [
					{ token: "campones", name: "Tobias, o moleiro", at: [30, 11], hp: 8 },
					{ token: "mercadora", name: "Dona Elvira", at: [35, 16], hp: 8 },
					{ token: "guarda", name: "Sargento Ramiro", at: [42, 13], hp: 16 },
					{ token: "taverneiro", name: "Baltasar", at: [20, 18], hp: 10 },
				],
			},
		),
		dyson(
			"estalagem",
			"2. A Estalagem do Carneiro",
			"Três andares; no porão há mais do que barris.",
			[1593, 2655, 27, 45],
			{
				arrivalText:
					"A Estalagem do Carneiro cheira a cerveja e lenha. As conversas baixam quando vocês entram.",
				cast: [
					{ token: "taverneiro", name: "Baltasar", at: [5, 22], hp: 10 },
					{ token: "nobre", name: "Dom Aurélio", at: [2, 6], hp: 9 },
					{
						token: "bandido",
						name: "Capanga",
						at: [13, 24],
						hp: 11,
						enemy: true,
					},
					{
						token: "bandido",
						name: "Capanga",
						at: [4, 38],
						hp: 11,
						enemy: true,
					},
					{
						token: "cultista",
						name: "O carcereiro",
						at: [11, 39],
						hp: 13,
						enemy: true,
					},
				],
			},
		),
		dyson(
			"vau",
			"3. O Vau das Irmãs",
			"A travessia do rio, vigiada de uma torre em ruínas.",
			[2584, 2204, 34, 29],
			{
				arrivalText:
					"O rio corre raso entre as pedras. Do outro lado, uma torre sem telhado vigia a travessia.",
				cast: [
					{
						token: "bandido",
						name: "Salteador",
						at: [27, 12],
						hp: 11,
						enemy: true,
					},
					{
						token: "bandido",
						name: "Salteador",
						at: [28, 14],
						hp: 11,
						enemy: true,
					},
					{ token: "lobo", name: "Lobo", at: [7, 14], hp: 11, enemy: true },
					{ token: "lobo", name: "Lobo", at: [10, 16], hp: 11, enemy: true },
				],
			},
		),
		dyson(
			"caverna-cachoeira",
			"4. A Caverna da Cachoeira",
			"Atrás da queda d'água, o esconderijo dos salteadores.",
			[2610, 1620, 29, 18],
			{
				arrivalText:
					"O barulho da cachoeira cobre os passos. Atrás da água, há luz de tocha.",
				cast: [
					{
						token: "bandido",
						name: "Salteador",
						at: [11, 7],
						hp: 11,
						enemy: true,
					},
					{
						token: "bandido",
						name: "Salteador",
						at: [12, 6],
						hp: 11,
						enemy: true,
					},
					{ token: "bandido", name: "Vigia", at: [24, 6], hp: 11, enemy: true },
					{
						token: "ogro",
						name: "Brutamontes",
						at: [24, 13],
						hp: 45,
						enemy: true,
					},
				],
			},
		),
		dyson(
			"gruta",
			"5. A Gruta do Dente",
			"Um covil no morro, com o riacho cortando a entrada.",
			[1672, 2584, 22, 34],
			{
				arrivalText:
					"A boca da gruta tem marcas de garra na pedra e ossos roídos na entrada.",
				cast: [
					{ token: "goblin", name: "Goblin", at: [7, 16], hp: 7, enemy: true },
					{ token: "goblin", name: "Goblin", at: [8, 17], hp: 7, enemy: true },
					{ token: "orc", name: "Orc", at: [12, 12], hp: 15, enemy: true },
					{
						token: "aranha-gigante",
						name: "Aranha da gruta",
						at: [16, 25],
						hp: 26,
						enemy: true,
					},
				],
			},
		),
		dyson(
			"toca",
			"6. A Toca dos Goblins",
			"Cavernas ligadas por rampas; fácil de entrar, difícil de sair.",
			[2600, 1820, 40, 28],
			{
				arrivalText:
					"Túneis baixos, fumaça de fogueira e risadinhas que param de repente.",
				cast: [
					{ token: "goblin", name: "Goblin", at: [4, 3], hp: 7, enemy: true },
					{ token: "goblin", name: "Goblin", at: [11, 7], hp: 7, enemy: true },
					{ token: "goblin", name: "Goblin", at: [17, 11], hp: 7, enemy: true },
					{ token: "goblin", name: "Goblin", at: [6, 19], hp: 7, enemy: true },
					{
						token: "orc",
						name: "Capataz orc",
						at: [31, 21],
						hp: 15,
						enemy: true,
					},
					{
						token: "ogro",
						name: "O chefe da toca",
						at: [25, 6],
						hp: 45,
						enemy: true,
					},
				],
			},
		),
		dyson(
			"ruinas-colina",
			"7. As Ruínas da Colina",
			"O velho forte no alto. Alguém acendeu fogo lá ontem à noite.",
			[2665, 1755, 41, 27],
			{
				arrivalText:
					"Do forte só restam paredes pela metade. No pátio, cinzas ainda mornas.",
				cast: [
					{
						token: "esqueleto",
						name: "Esqueleto",
						at: [24, 13],
						hp: 13,
						enemy: true,
					},
					{
						token: "esqueleto",
						name: "Esqueleto",
						at: [27, 15],
						hp: 13,
						enemy: true,
					},
					{
						token: "esqueleto",
						name: "Esqueleto",
						at: [30, 12],
						hp: 13,
						enemy: true,
					},
					{
						token: "cultista",
						name: "Cultista",
						at: [7, 17],
						hp: 9,
						enemy: true,
					},
				],
			},
		),
		dyson(
			"tumulo",
			"8. O Túmulo das Pedras",
			"Um círculo de pedras e a porta de um túmulo aberto há pouco.",
			[2100, 2000, 21, 20],
			{
				arrivalText:
					"Cinco pedras de pé em volta de uma fogueira apagada. A porta do túmulo está entreaberta.",
				cast: [
					{
						token: "cultista",
						name: "Cultista",
						at: [5, 15],
						hp: 9,
						enemy: true,
					},
					{
						token: "esqueleto",
						name: "Esqueleto",
						at: [4, 7],
						hp: 13,
						enemy: true,
					},
					{
						token: "esqueleto",
						name: "Esqueleto",
						at: [5, 8],
						hp: 13,
						enemy: true,
					},
					{ token: "zumbi", name: "Zumbi", at: [11, 5], hp: 22, enemy: true },
					{
						token: "carnical",
						name: "Carniçal",
						at: [16, 5],
						hp: 22,
						enemy: true,
					},
				],
			},
		),
		dyson(
			"moledro",
			"9. O Moledro do Rei Antigo",
			"Salões funerários, colunas e um poço que não deveria estar cheio.",
			[2170, 2590, 31, 37],
			{
				arrivalText:
					"O ar aqui dentro é frio e parado. Colunas somem no escuro, dos dois lados do salão.",
				cast: [
					{
						token: "esqueleto",
						name: "Esqueleto",
						at: [12, 16],
						hp: 13,
						enemy: true,
					},
					{
						token: "esqueleto",
						name: "Esqueleto",
						at: [14, 22],
						hp: 13,
						enemy: true,
					},
					{ token: "zumbi", name: "Zumbi", at: [19, 15], hp: 22, enemy: true },
					{ token: "zumbi", name: "Zumbi", at: [19, 24], hp: 22, enemy: true },
					{
						token: "carnical",
						name: "Carniçal",
						at: [24, 23],
						hp: 22,
						enemy: true,
					},
					{
						token: "mumia",
						name: "O Rei Antigo",
						at: [13, 29],
						hp: 58,
						enemy: true,
					},
				],
			},
		),
		dyson(
			"fortaleza-afundada",
			"10. A Fortaleza Afundada",
			"Metade castelo, metade caverna: o chão cedeu há muito tempo.",
			[2550, 1600, 51, 32],
			{
				arrivalText:
					"Metade da fortaleza afundou na rocha. Pela fenda no pátio sobe um vento úmido.",
				cast: [
					{ token: "orc", name: "Orc", at: [10, 10], hp: 15, enemy: true },
					{ token: "orc", name: "Orc", at: [12, 13], hp: 15, enemy: true },
					{ token: "ogro", name: "Ogro", at: [9, 16], hp: 59, enemy: true },
					{
						token: "aranha-gigante",
						name: "Aranha",
						at: [37, 24],
						hp: 26,
						enemy: true,
					},
					{
						token: "aranha-gigante",
						name: "Aranha",
						at: [41, 23],
						hp: 26,
						enemy: true,
					},
				],
			},
		),
		dyson(
			"masmorras",
			"11. As Masmorras sob a Torre",
			"Celas, depósitos e a escada que desce ainda mais.",
			[2592, 1656, 36, 23],
			{
				arrivalText:
					"Degraus gastos descem para corredores estreitos. Em algum lugar, uma corrente arrasta no chão.",
				cast: [
					{
						token: "cultista",
						name: "Cultista",
						at: [3, 12],
						hp: 9,
						enemy: true,
					},
					{
						token: "cultista",
						name: "Cultista",
						at: [3, 16],
						hp: 9,
						enemy: true,
					},
					{
						token: "esqueleto",
						name: "Esqueleto",
						at: [18, 4],
						hp: 13,
						enemy: true,
					},
					{
						token: "esqueleto",
						name: "Esqueleto",
						at: [19, 6],
						hp: 13,
						enemy: true,
					},
					{ token: "zumbi", name: "Zumbi", at: [25, 16], hp: 22, enemy: true },
					{
						token: "necromante",
						name: "O Evocador",
						at: [28, 5],
						hp: 40,
						enemy: true,
					},
				],
			},
		),
		dyson(
			"esgotos",
			"12. Os Esgotos da Rua Velha",
			"Por baixo da cidade, um caminho até o templo.",
			[2656, 2158, 32, 26],
			{
				arrivalText:
					"A água escura corre devagar pelos canais. Os ratos não fogem da luz.",
				cast: [
					{
						token: "rato-gigante",
						name: "Rato gigante",
						at: [5, 10],
						hp: 7,
						enemy: true,
					},
					{
						token: "rato-gigante",
						name: "Rato gigante",
						at: [6, 18],
						hp: 7,
						enemy: true,
					},
					{
						token: "rato-gigante",
						name: "Rato gigante",
						at: [13, 9],
						hp: 7,
						enemy: true,
					},
					{
						token: "bandido",
						name: "Contrabandista",
						at: [14, 10],
						hp: 11,
						enemy: true,
					},
					{
						token: "carnical",
						name: "Carniçal",
						at: [9, 19],
						hp: 22,
						enemy: true,
					},
				],
			},
		),
		dyson(
			"templo-caido",
			"13. O Templo Caído",
			"O teto desabou sobre a nave; as celas dos monges estão intactas.",
			[2592, 2511, 32, 31],
			{
				arrivalText:
					"O teto da nave desabou sobre os bancos. Alguém varreu o entulho do altar há pouco tempo.",
				cast: [
					{
						token: "cultista",
						name: "Cultista",
						at: [7, 10],
						hp: 9,
						enemy: true,
					},
					{
						token: "cultista",
						name: "Cultista",
						at: [9, 12],
						hp: 9,
						enemy: true,
					},
					{
						token: "fantasma",
						name: "Monge sem descanso",
						at: [17, 16],
						hp: 22,
						enemy: true,
					},
					{
						token: "espectro",
						name: "Espectro",
						at: [14, 10],
						hp: 45,
						enemy: true,
					},
					{
						token: "sacerdotisa",
						name: "A Guardiã do altar",
						at: [8, 23],
						hp: 27,
						enemy: true,
					},
				],
			},
		),
		dyson(
			"templo-aguas",
			"14. O Templo das Águas Cinzentas",
			"Um lago subterrâneo e o altar na margem.",
			[2200, 1800, 22, 18],
			{
				arrivalText:
					"O túnel se abre num lago subterrâneo de água cinzenta. Na outra margem, degraus e portas de pedra.",
				cast: [
					{
						token: "serpente",
						name: "Serpente do lago",
						at: [7, 7],
						hp: 30,
						enemy: true,
					},
					{
						token: "cultista",
						name: "Cultista",
						at: [3, 14],
						hp: 9,
						enemy: true,
					},
					{
						token: "cultista",
						name: "Cultista",
						at: [9, 14],
						hp: 9,
						enemy: true,
					},
					{
						token: "sacerdotisa",
						name: "Sacerdotisa das Águas",
						at: [11, 15],
						hp: 27,
						enemy: true,
					},
				],
			},
		),
		dyson(
			"templo-colunas",
			"15. O Templo das Colunas",
			"O grande salão, e a serpente de pedra que guarda o tesouro.",
			[2592, 1863, 32, 23],
			{
				arrivalText:
					"Fileiras de colunas entalhadas com escamas. O eco devolve cada passo com atraso.",
				cast: [
					{
						token: "cultista",
						name: "Cultista",
						at: [5, 17],
						hp: 9,
						enemy: true,
					},
					{
						token: "cultista",
						name: "Cultista",
						at: [10, 15],
						hp: 9,
						enemy: true,
					},
					{
						token: "cultista",
						name: "Cultista",
						at: [14, 15],
						hp: 9,
						enemy: true,
					},
					{
						token: "necromante",
						name: "O Sumo Sacerdote",
						at: [24, 6],
						hp: 40,
						enemy: true,
					},
					{
						token: "serpente",
						name: "A Serpente de Pedra",
						at: [5, 6],
						hp: 60,
						enemy: true,
					},
				],
			},
		),
		dyson(
			"santuario",
			"16. O Santuário do Dragão",
			"A longa galeria de estátuas que leva ao covil.",
			[2592, 2511, 32, 31],
			{
				arrivalText:
					"Uma galeria longa, ladeada de estátuas de dragão, sobe até uma porta escura na rocha.",
				cast: [
					{
						token: "cultista",
						name: "Cultista",
						at: [9, 23],
						hp: 9,
						enemy: true,
					},
					{
						token: "esqueleto-arqueiro",
						name: "Sentinela",
						at: [13, 19],
						hp: 13,
						enemy: true,
					},
					{
						token: "esqueleto-arqueiro",
						name: "Sentinela",
						at: [17, 15],
						hp: 13,
						enemy: true,
					},
					{
						token: "espectro",
						name: "O Vigia da porta",
						at: [26, 5],
						hp: 45,
						enemy: true,
					},
				],
			},
		),
		dyson(
			"templo-dragao",
			"17. O Templo do Dragão",
			"O confronto final, na caverna sob o templo.",
			[2632, 1904, 47, 34],
			{
				arrivalText:
					"O calor chega antes da luz. No fundo da caverna, algo enorme respira devagar.",
				cast: [
					{
						token: "goblin",
						name: "Servo do dragão",
						at: [15, 22],
						hp: 7,
						enemy: true,
					},
					{
						token: "goblin",
						name: "Servo do dragão",
						at: [27, 25],
						hp: 7,
						enemy: true,
					},
					{
						token: "cultista",
						name: "Cultista",
						at: [32, 8],
						hp: 9,
						enemy: true,
					},
					{
						token: "cultista",
						name: "Cultista",
						at: [34, 8],
						hp: 9,
						enemy: true,
					},
					{
						token: "necromante",
						name: "A Voz do Dragão",
						at: [27, 23],
						hp: 40,
						enemy: true,
					},
					{
						token: "dragao",
						name: "O Dragão",
						at: [11, 8],
						hp: 120,
						enemy: true,
					},
				],
			},
		),
	],
};

const ATLAS: CampaignPack = {
	id: "atlas-de-lugares",
	name: "Atlas de Lugares",
	description:
		"Vinte e três lugares avulsos para encaixar em qualquer história: vilas, lojas, um solar, castelo, torres, criptas e cavernas. Várias folhas trazem todos os andares lado a lado. Cada lugar já vem com seus moradores ou seus monstros.",
	credit: DRAGAO.credit,
	scenes: [
		dyson(
			"vila-murada",
			"A Vila Murada",
			"Paliçada, ponte e um moinho do outro lado do rio.",
			[2596, 1888, 44, 32],
			{
				arrivalText:
					"A paliçada é nova, a ponte é velha. Os guardas do portão querem saber o que traz vocês aqui.",
				cast: [
					{ token: "guarda", name: "Guarda do portão", at: [5, 16], hp: 11 },
					{ token: "taverneiro", name: "Taverneiro", at: [12, 18], hp: 9 },
					{ token: "mercadora", name: "Mercadora", at: [15, 13], hp: 6 },
					{ token: "ferreiro", name: "Ferreiro", at: [19, 10], hp: 12 },
					{ token: "sacerdotisa", name: "Sacerdotisa", at: [21, 22], hp: 10 },
					{ token: "campones", name: "Moleiro", at: [27, 22], hp: 4 },
				],
			},
		),
		dyson(
			"forte-montanha",
			"O Forte da Montanha",
			"Um povoado encaixado no desfiladeiro, atrás da muralha.",
			[2665, 2080, 41, 32],
			{
				arrivalText:
					"A muralha fecha o desfiladeiro de lado a lado. Atrás dela, a fumaça de umas poucas chaminés.",
				cast: [
					{ token: "guarda", name: "Sentinela", at: [16, 11], hp: 11 },
					{ token: "guarda", name: "Sentinela", at: [27, 11], hp: 11 },
					{ token: "nobre", name: "O Castelão", at: [25, 6], hp: 9 },
					{ token: "campones", name: "Pastor", at: [22, 17], hp: 4 },
					{ token: "mercadora", name: "Tropeira", at: [25, 21], hp: 6 },
				],
			},
		),
		dyson(
			"taverna-grande",
			"A Taverna do Sapo",
			"Salão, quartos no andar de cima e adega.",
			[2592, 1680, 54, 35],
			{
				arrivalText:
					"Fumaça, música e cheiro de ensopado. Ninguém aqui parece ter pressa de ir embora.",
				cast: [
					{ token: "taverneiro", name: "O dono do Sapo", at: [11, 4], hp: 9 },
					{ token: "bardo", name: "Menestrel", at: [13, 9], hp: 18 },
					{ token: "campones", name: "Freguês", at: [9, 12], hp: 4 },
					{ token: "mercadora", name: "Viajante", at: [17, 12], hp: 6 },
					{ token: "guarda", name: "Guarda de folga", at: [22, 13], hp: 11 },
					{
						token: "bandido",
						name: "Contrabandista",
						at: [8, 29],
						hp: 11,
						enemy: true,
					},
					{
						token: "rato-gigante",
						name: "Rato da adega",
						at: [20, 29],
						hp: 7,
						enemy: true,
					},
					{
						token: "rato-gigante",
						name: "Rato da adega",
						at: [21, 28],
						hp: 7,
						enemy: true,
					},
				],
			},
		),
		dyson(
			"armazem",
			"O Armazém",
			"Loja de secos e molhados, com telhado, térreo e sobrado.",
			[2668, 1380, 29, 15],
			{
				arrivalText:
					"Prateleiras até o teto e um sino na porta. A dona levanta os olhos do livro de contas.",
				cast: [
					{ token: "mercadora", name: "A dona do armazém", at: [12, 5], hp: 6 },
					{ token: "campones", name: "Freguês", at: [12, 8], hp: 4 },
					{
						token: "rato-gigante",
						name: "Rato do depósito",
						at: [14, 11],
						hp: 7,
						enemy: true,
					},
				],
			},
		),
		dyson(
			"boticario",
			"O Boticário",
			"Balcão de ervas, quarto no alto e um porão escavado.",
			[2100, 1600, 21, 16],
			{
				arrivalText:
					"Ervas penduradas, frascos sem rótulo e um cheiro doce que não vem de nenhum deles.",
				cast: [
					{ token: "erudita", name: "A boticária", at: [3, 10], hp: 6 },
					{ token: "campones", name: "Doente", at: [5, 11], hp: 4 },
					{
						token: "bruxa-ancia",
						name: "A velha do porão",
						at: [13, 11],
						hp: 50,
						enemy: true,
					},
				],
			},
		),
		dyson(
			"ferraria",
			"A Ferraria",
			"Forja no térreo, casa em cima e sótão.",
			[2376, 2728, 27, 31],
			{
				arrivalText:
					"O martelo para quando vocês entram. O ferreiro enxuga as mãos e espera o pedido.",
				cast: [
					{ token: "ferreiro", name: "O ferreiro", at: [20, 11], hp: 12 },
					{ token: "campones", name: "Aprendiz", at: [16, 8], hp: 4 },
					{ token: "guarda", name: "Freguês armado", at: [20, 7], hp: 11 },
					{
						token: "mercadora",
						name: "A mulher do ferreiro",
						at: [7, 17],
						hp: 6,
					},
				],
			},
		),
		dyson(
			"solar",
			"O Solar",
			"A casa do nobre, com três andares e a torre.",
			[1475, 2655, 25, 45],
			{
				arrivalText:
					"O mordomo abre a porta antes da batida. O senhor da casa recebe no salão.",
				cast: [
					{ token: "taverneiro", name: "O mordomo", at: [9, 20], hp: 9 },
					{ token: "nobre", name: "O senhor do solar", at: [16, 20], hp: 9 },
					{ token: "guarda", name: "Guarda da casa", at: [11, 24], hp: 11 },
					{ token: "guarda", name: "Guarda da casa", at: [13, 24], hp: 11 },
					{ token: "erudita", name: "A preceptora", at: [7, 6], hp: 6 },
					{ token: "nobre", name: "A herdeira", at: [11, 33], hp: 9 },
					{
						token: "fantasma",
						name: "A dama da torre",
						at: [6, 38],
						hp: 22,
						enemy: true,
					},
				],
			},
		),
		dyson(
			"poroes-solar",
			"Os Porões do Solar",
			"O que a família guarda debaixo da casa.",
			[1898, 2628, 26, 36],
			{
				arrivalText:
					"A escada da adega continua descendo depois dos barris. A família nunca fala desta parte da casa.",
				cast: [
					{
						token: "rato-gigante",
						name: "Rato",
						at: [11, 4],
						hp: 7,
						enemy: true,
					},
					{
						token: "rato-gigante",
						name: "Rato",
						at: [12, 6],
						hp: 7,
						enemy: true,
					},
					{
						token: "cultista",
						name: "Criado fiel",
						at: [20, 8],
						hp: 9,
						enemy: true,
					},
					{
						token: "bandido",
						name: "Contrabandista",
						at: [11, 17],
						hp: 11,
						enemy: true,
					},
					{
						token: "esqueleto",
						name: "Esqueleto",
						at: [5, 21],
						hp: 13,
						enemy: true,
					},
					{
						token: "carnical",
						name: "Carniçal",
						at: [15, 32],
						hp: 22,
						enemy: true,
					},
					{
						token: "vampiro",
						name: "O hóspede do porão",
						at: [21, 31],
						hp: 60,
						enemy: true,
					},
				],
			},
		),
		dyson(
			"circulo-pedras",
			"O Círculo de Pedras",
			"Menires no alto de um rochedo cercado de água.",
			[2576, 2208, 28, 24],
			{
				arrivalText:
					"Os menires são mais velhos que a estrada. Hoje há tochas acesas entre eles.",
				cast: [
					{
						token: "cultista",
						name: "Cultista",
						at: [10, 10],
						hp: 9,
						enemy: true,
					},
					{
						token: "cultista",
						name: "Cultista",
						at: [14, 10],
						hp: 9,
						enemy: true,
					},
					{
						token: "cultista",
						name: "Cultista",
						at: [10, 14],
						hp: 9,
						enemy: true,
					},
					{
						token: "cultista",
						name: "Cultista",
						at: [14, 14],
						hp: 9,
						enemy: true,
					},
					{
						token: "bruxa-ancia",
						name: "A Anciã do Círculo",
						at: [12, 11],
						hp: 50,
						enemy: true,
					},
					{ token: "lobo", name: "Lobo", at: [5, 21], hp: 11, enemy: true },
					{ token: "lobo", name: "Lobo", at: [23, 21], hp: 11, enemy: true },
				],
			},
		),
		dyson(
			"caverna-lago",
			"A Caverna do Lago",
			"Dois lagos subterrâneos e uma escada talhada na pedra.",
			[2673, 2511, 33, 31],
			{
				arrivalText:
					"A água do lago é parada como vidro. Um degrau talhado some debaixo dela.",
				cast: [
					{ token: "goblin", name: "Goblin", at: [3, 3], hp: 7, enemy: true },
					{ token: "goblin", name: "Goblin", at: [12, 2], hp: 7, enemy: true },
					{ token: "orc", name: "Orc", at: [26, 11], hp: 15, enemy: true },
					{
						token: "aranha-gigante",
						name: "Aranha da caverna",
						at: [22, 22],
						hp: 26,
						enemy: true,
					},
					{
						token: "rato-gigante",
						name: "Rato gigante",
						at: [4, 22],
						hp: 7,
						enemy: true,
					},
					{
						token: "rato-gigante",
						name: "Rato gigante",
						at: [11, 26],
						hp: 7,
						enemy: true,
					},
					{
						token: "serpente",
						name: "Serpente do lago",
						at: [12, 15],
						hp: 30,
						enemy: true,
					},
				],
			},
		),
		dyson(
			"ruinas-torres",
			"As Ruínas das Torres",
			"Torres caídas em volta de um pátio; cada uma tem seu porão.",
			[1674, 2592, 31, 48],
			{
				arrivalText:
					"Das torres sobraram as bases, e cada base tem um alçapão. Alguém acampou no pátio há pouco.",
				cast: [
					{
						token: "bandido",
						name: "Saqueador",
						at: [9, 4],
						hp: 11,
						enemy: true,
					},
					{
						token: "bandido",
						name: "Saqueador",
						at: [11, 6],
						hp: 11,
						enemy: true,
					},
					{
						token: "esqueleto",
						name: "Esqueleto",
						at: [9, 27],
						hp: 13,
						enemy: true,
					},
					{
						token: "esqueleto",
						name: "Esqueleto",
						at: [11, 27],
						hp: 13,
						enemy: true,
					},
					{
						token: "fantasma",
						name: "O último castelão",
						at: [22, 20],
						hp: 22,
						enemy: true,
					},
					{
						token: "cultista",
						name: "Cultista",
						at: [21, 42],
						hp: 9,
						enemy: true,
					},
				],
			},
		),
		dyson(
			"cripta-sumidouro",
			"A Cripta do Sumidouro",
			"O chão cedeu e abriu caminho para a cripta.",
			[1464, 2623, 24, 43],
			{
				arrivalText:
					"O chão do campo cedeu e abriu um buraco redondo. Lá no fundo, lajes trabalhadas.",
				cast: [
					{
						token: "esqueleto",
						name: "Esqueleto",
						at: [7, 16],
						hp: 13,
						enemy: true,
					},
					{
						token: "esqueleto",
						name: "Esqueleto",
						at: [7, 19],
						hp: 13,
						enemy: true,
					},
					{ token: "zumbi", name: "Zumbi", at: [15, 20], hp: 22, enemy: true },
					{
						token: "carnical",
						name: "Carniçal",
						at: [17, 15],
						hp: 22,
						enemy: true,
					},
					{
						token: "fantasma",
						name: "Fantasma",
						at: [4, 27],
						hp: 22,
						enemy: true,
					},
					{
						token: "mumia",
						name: "O Sepultado",
						at: [16, 36],
						hp: 58,
						enemy: true,
					},
				],
			},
		),
		dyson(
			"tumba-descida",
			"A Tumba da Descida",
			"Uma rampa em espiral até os salões funerários.",
			[2580, 1548, 30, 18],
			{
				arrivalText:
					"A rampa desce em espiral, sempre para a esquerda. As tochas das paredes nunca foram acesas.",
				cast: [
					{
						token: "esqueleto",
						name: "Esqueleto",
						at: [18, 2],
						hp: 13,
						enemy: true,
					},
					{
						token: "esqueleto",
						name: "Esqueleto",
						at: [22, 2],
						hp: 13,
						enemy: true,
					},
					{ token: "zumbi", name: "Zumbi", at: [27, 5], hp: 22, enemy: true },
					{
						token: "esqueleto-arqueiro",
						name: "Arqueiro",
						at: [22, 13],
						hp: 13,
						enemy: true,
					},
					{
						token: "esqueleto-arqueiro",
						name: "Arqueiro",
						at: [26, 13],
						hp: 13,
						enemy: true,
					},
					{
						token: "carnical",
						name: "Carniçal",
						at: [12, 15],
						hp: 22,
						enemy: true,
					},
					{
						token: "mumia",
						name: "O Senhor da Tumba",
						at: [24, 9],
						hp: 58,
						enemy: true,
					},
				],
			},
		),
		dyson(
			"sepulcro",
			"O Sepulcro Profundo",
			"Três níveis de túneis até a câmara do fundo.",
			[1776, 2590, 24, 35],
			{
				arrivalText:
					"Três lances de túnel, cada um mais frio que o anterior. O último termina numa porta de pedra.",
				cast: [
					{
						token: "fantasma",
						name: "Fantasma",
						at: [10, 8],
						hp: 22,
						enemy: true,
					},
					{
						token: "carnical",
						name: "Carniçal",
						at: [13, 22],
						hp: 22,
						enemy: true,
					},
					{
						token: "carnical",
						name: "Carniçal",
						at: [12, 22],
						hp: 22,
						enemy: true,
					},
					{
						token: "esqueleto",
						name: "Esqueleto",
						at: [9, 29],
						hp: 13,
						enemy: true,
					},
					{
						token: "esqueleto",
						name: "Esqueleto",
						at: [12, 31],
						hp: 13,
						enemy: true,
					},
					{
						token: "lich",
						name: "O Rei Sepultado",
						at: [16, 29],
						hp: 90,
						enemy: true,
					},
				],
			},
		),
		dyson(
			"castelo-patio",
			"O Castelo: pátio",
			"A fortaleza no alto do penhasco.",
			[1672, 2584, 22, 34],
			{
				arrivalText:
					"O portão se fecha atrás de vocês. No pátio, a rotina do castelo segue sob os olhos da guarda.",
				cast: [
					{ token: "guarda", name: "Guarda", at: [12, 17], hp: 11 },
					{ token: "guarda", name: "Guarda", at: [15, 13], hp: 11 },
					{ token: "ferreiro", name: "Mestre de armas", at: [11, 15], hp: 12 },
					{ token: "campones", name: "Cavalariço", at: [14, 18], hp: 4 },
					{ token: "sacerdotisa", name: "Capelã", at: [17, 10], hp: 10 },
					{ token: "nobre", name: "A castelã", at: [12, 21], hp: 9 },
				],
			},
		),
		dyson(
			"castelo-andares",
			"O Castelo: andares de cima",
			"Torres, aposentos e o caminho das muralhas.",
			[1672, 2584, 22, 34],
			{
				arrivalText:
					"A escada em caracol sai nos aposentos. Daqui se vê o pátio inteiro, e quem entra nele.",
				cast: [
					{ token: "guarda", name: "Sentinela da torre", at: [9, 3], hp: 11 },
					{
						token: "guarda",
						name: "Sentinela da muralha",
						at: [18, 8],
						hp: 11,
					},
					{ token: "nobre", name: "O senhor do castelo", at: [12, 13], hp: 9 },
					{ token: "erudita", name: "Escriba", at: [9, 25], hp: 6 },
					{ token: "taverneiro", name: "Camareiro", at: [15, 28], hp: 9 },
				],
			},
		),
		dyson(
			"castelo-masmorras",
			"O Castelo: masmorras",
			"Celas e passagens debaixo do pátio.",
			[1672, 2584, 22, 34],
			{
				arrivalText:
					"Debaixo do pátio, o barulho do castelo some. Só goteiras e uma chave girando longe.",
				cast: [
					{ token: "campones", name: "Prisioneiro", at: [11, 22], hp: 4 },
					{
						token: "ogro",
						name: "O carcereiro",
						at: [6, 21],
						hp: 45,
						enemy: true,
					},
					{
						token: "esqueleto",
						name: "Esqueleto",
						at: [11, 5],
						hp: 13,
						enemy: true,
					},
					{
						token: "esqueleto",
						name: "Esqueleto",
						at: [11, 8],
						hp: 13,
						enemy: true,
					},
					{ token: "zumbi", name: "Zumbi", at: [3, 31], hp: 22, enemy: true },
					{
						token: "rato-gigante",
						name: "Rato gigante",
						at: [11, 31],
						hp: 7,
						enemy: true,
					},
				],
			},
		),
		dyson(
			"torre-grifo",
			"A Torre do Grifo",
			"Seis andares, do portão ao ninho no topo.",
			[1968, 2624, 24, 32],
			{
				arrivalText:
					"A torre se ergue sozinha sobre o rochedo. Lá no alto, alguma coisa grande bate as asas.",
				cast: [
					{ token: "guarda", name: "Guarda da torre", at: [15, 25], hp: 11 },
					{ token: "guarda", name: "Guarda da torre", at: [15, 26], hp: 11 },
					{ token: "erudita", name: "Bibliotecária", at: [3, 18], hp: 6 },
					{ token: "nobre", name: "O senhor da torre", at: [15, 13], hp: 9 },
					{ token: "taverneiro", name: "Cozinheiro", at: [3, 8], hp: 9 },
					{ token: "mago", name: "O mago da torre", at: [11, 5], hp: 14 },
				],
			},
		),
		dyson(
			"torre-grifo-masmorras",
			"A Torre do Grifo: masmorras",
			"Seis níveis descendo sob a torre.",
			[1968, 2624, 24, 32],
			{
				arrivalText:
					"A escada continua para baixo, bem além do que uma torre precisa. Seis patamares, ao que parece.",
				cast: [
					{
						token: "rato-gigante",
						name: "Rato gigante",
						at: [7, 3],
						hp: 7,
						enemy: true,
					},
					{ token: "goblin", name: "Goblin", at: [13, 4], hp: 7, enemy: true },
					{ token: "goblin", name: "Goblin", at: [16, 4], hp: 7, enemy: true },
					{ token: "orc", name: "Orc", at: [3, 11], hp: 15, enemy: true },
					{ token: "orc", name: "Orc", at: [7, 12], hp: 15, enemy: true },
					{ token: "ogro", name: "Ogro", at: [15, 16], hp: 45, enemy: true },
					{
						token: "esqueleto",
						name: "Esqueleto",
						at: [6, 24],
						hp: 13,
						enemy: true,
					},
					{
						token: "esqueleto",
						name: "Esqueleto",
						at: [10, 24],
						hp: 13,
						enemy: true,
					},
					{
						token: "rainha-das-aranhas",
						name: "A Rainha das Aranhas",
						at: [21, 26],
						hp: 80,
						enemy: true,
					},
				],
			},
		),
		dyson(
			"torre-arconte",
			"A Torre do Arconte",
			"Uma torre de seis lados e as salas escavadas ao redor.",
			[2590, 1776, 35, 24],
			{
				arrivalText:
					"Seis lados, nenhuma janela. A porta está aberta, como se a visita fosse esperada.",
				cast: [
					{
						token: "esqueleto",
						name: "Esqueleto",
						at: [4, 15],
						hp: 13,
						enemy: true,
					},
					{
						token: "esqueleto",
						name: "Esqueleto",
						at: [8, 13],
						hp: 13,
						enemy: true,
					},
					{ token: "zumbi", name: "Zumbi", at: [12, 18], hp: 22, enemy: true },
					{ token: "zumbi", name: "Zumbi", at: [15, 17], hp: 22, enemy: true },
					{
						token: "espectro",
						name: "Espectro",
						at: [21, 11],
						hp: 45,
						enemy: true,
					},
					{
						token: "cultista",
						name: "Acólito",
						at: [29, 5],
						hp: 9,
						enemy: true,
					},
					{
						token: "cultista",
						name: "Acólito",
						at: [31, 5],
						hp: 9,
						enemy: true,
					},
					{
						token: "necromante",
						name: "O Arconte",
						at: [30, 3],
						hp: 40,
						enemy: true,
					},
				],
			},
		),
		dyson(
			"templo-andares",
			"O Templo: andares de cima",
			"Galerias, celas e o terraço sobre o grande salão.",
			[2592, 2511, 32, 31],
			{
				arrivalText:
					"As galerias de cima são silenciosas. O incenso sobe do grande salão lá embaixo.",
				cast: [
					{ token: "guarda", name: "Guardião do templo", at: [20, 8], hp: 11 },
					{ token: "guarda", name: "Guardião do templo", at: [28, 8], hp: 11 },
					{ token: "sacerdotisa", name: "A Abadessa", at: [24, 4], hp: 10 },
					{ token: "erudita", name: "Monge copista", at: [22, 14], hp: 6 },
					{ token: "campones", name: "Noviço", at: [13, 18], hp: 4 },
					{ token: "nobre", name: "Peregrino", at: [20, 26], hp: 9 },
				],
			},
		),
		dyson(
			"forte-goblin",
			"O Forte Tomado",
			"Ruína na montanha, com subsolo, térreo e andar de cima.",
			[2448, 2601, 48, 51],
			{
				arrivalText:
					"Bandeiras de trapo no alto da ruína e fumaça de fogueira. O forte tem dono novo.",
				cast: [
					{ token: "goblin", name: "Goblin", at: [18, 34], hp: 7, enemy: true },
					{ token: "goblin", name: "Goblin", at: [23, 41], hp: 7, enemy: true },
					{ token: "goblin", name: "Goblin", at: [19, 43], hp: 7, enemy: true },
					{ token: "goblin", name: "Goblin", at: [43, 43], hp: 7, enemy: true },
					{ token: "orc", name: "Orc", at: [25, 43], hp: 15, enemy: true },
					{
						token: "lobo",
						name: "Lobo de guarda",
						at: [4, 38],
						hp: 11,
						enemy: true,
					},
					{
						token: "aranha-gigante",
						name: "Aranha do subsolo",
						at: [8, 43],
						hp: 26,
						enemy: true,
					},
					{
						token: "ogro",
						name: "O chefe do forte",
						at: [36, 34],
						hp: 59,
						enemy: true,
					},
				],
			},
		),
		dyson(
			"covil-garra",
			"O Covil da Garra",
			"Um labirinto de salas para o confronto com o chefe.",
			[2125, 2635, 25, 31],
			{
				arrivalText:
					"Corredores estreitos que dobram sem aviso. Marcas de três garras em cada porta.",
				cast: [
					{ token: "goblin", name: "Capanga", at: [3, 7], hp: 7, enemy: true },
					{ token: "goblin", name: "Capanga", at: [11, 3], hp: 7, enemy: true },
					{ token: "goblin", name: "Capanga", at: [18, 4], hp: 7, enemy: true },
					{ token: "goblin", name: "Capanga", at: [8, 18], hp: 7, enemy: true },
					{ token: "goblin", name: "Capanga", at: [8, 23], hp: 7, enemy: true },
					{ token: "orc", name: "Capataz", at: [3, 22], hp: 15, enemy: true },
					{ token: "orc", name: "Capataz", at: [12, 21], hp: 15, enemy: true },
					{
						token: "ogro",
						name: "Guarda-costas",
						at: [2, 27],
						hp: 45,
						enemy: true,
					},
					{
						token: "lobisomem",
						name: "O Garra",
						at: [20, 10],
						hp: 70,
						enemy: true,
					},
				],
			},
		),
	],
};

export const CAMPAIGN_PACKS: readonly CampaignPack[] = [VIGILIA, DRAGAO, ATLAS];
