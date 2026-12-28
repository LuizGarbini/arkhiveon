import { READY_MAPS } from "@/components/vtt/vtt-ready-maps";
import type {
	CampaignPack,
	CampaignPackScene,
} from "@/lib/vtt/campaign-pack-create";

function house(id: string, name: string, beat: string): CampaignPackScene {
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
	};
}

/** Campanha feita só com os mapas do próprio Arkhiveon. */
const VIGILIA: CampaignPack = {
	id: "vigilia",
	name: "A Vigília Afogada",
	description:
		"Dez lugares em sequência, da estalagem na estrada até a ponte sobre a lava. Use como campanha curta ou tire as cenas que quiser.",
	scenes: [
		house(
			"estalagem",
			"1. A Estalagem do Anzol",
			"O grupo se conhece e ouve o pedido de ajuda da Vigília.",
		),
		house(
			"bosque-folhas",
			"2. Bosque das Folhas Mortas",
			"Emboscada na trilha; a árvore caída esconde quem vigia a estrada.",
		),
		house(
			"torre",
			"3. A Torre de Vigia",
			"O posto avançado foi tomado. Lá dentro está o mapa da fortaleza.",
		),
		house(
			"fortaleza-vigilia",
			"4. Fortaleza da Vigília",
			"O pátio nas falésias: dá para entrar pelo salão ou pelo reservatório.",
		),
		house(
			"salao-vigilia",
			"5. O Salão do Trono",
			"Quem senta no trono não é mais o comandante da Vigília.",
		),
		house(
			"reservatorio-vigilia",
			"6. O Reservatório",
			"Passarelas sobre a água e as comportas que seguram a maré.",
		),
		house(
			"cripta",
			"7. A Cripta dos Vigias",
			"Os antigos guardiões não descansam; aqui está a chave do observatório.",
		),
		house(
			"observatorio-mares",
			"8. Observatório das Marés",
			"Os instrumentos mostram de onde vem o que afoga a costa.",
		),
		house(
			"oasis-aurora",
			"9. Oásis da Aurora",
			"A caravana que conhece o caminho para a montanha de fogo.",
		),
		house(
			"ponte-obsidiana",
			"10. A Ponte de Obsidiana",
			"O confronto final, sobre o rio de lava.",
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
					{ token: "taverneiro", name: "Baltasar", at: [22, 22], hp: 10 },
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
						at: [14, 26],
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
						at: [12, 37],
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
					{ token: "lobo", name: "Lobo", at: [8, 13], hp: 11, enemy: true },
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
						at: [13, 8],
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
					{ token: "goblin", name: "Goblin", at: [5, 4], hp: 7, enemy: true },
					{ token: "goblin", name: "Goblin", at: [11, 7], hp: 7, enemy: true },
					{ token: "goblin", name: "Goblin", at: [15, 11], hp: 7, enemy: true },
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
						at: [3, 7],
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
						at: [15, 6],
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
						at: [17, 3],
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
						at: [6, 12],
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
						at: [12, 7],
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
						at: [16, 9],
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
						token: "necromante",
						name: "O Sumo Sacerdote",
						at: [22, 7],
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
		"Vinte e três lugares avulsos para encaixar em qualquer história: vilas, lojas, um solar, castelo, torres, criptas e cavernas. Várias folhas trazem todos os andares lado a lado.",
	credit: DRAGAO.credit,
	scenes: [
		dyson(
			"vila-murada",
			"A Vila Murada",
			"Paliçada, ponte e um moinho do outro lado do rio.",
			[2596, 1888, 44, 32],
		),
		dyson(
			"forte-montanha",
			"O Forte da Montanha",
			"Um povoado encaixado no desfiladeiro, atrás da muralha.",
			[2665, 2080, 41, 32],
		),
		dyson(
			"taverna-grande",
			"A Taverna do Sapo",
			"Salão, quartos no andar de cima e adega.",
			[2592, 1680, 54, 35],
		),
		dyson(
			"armazem",
			"O Armazém",
			"Loja de secos e molhados, com telhado, térreo e sobrado.",
			[2668, 1380, 29, 15],
		),
		dyson(
			"boticario",
			"O Boticário",
			"Balcão de ervas, quarto no alto e um porão escavado.",
			[2100, 1600, 21, 16],
		),
		dyson(
			"ferraria",
			"A Ferraria",
			"Forja no térreo, casa em cima e sótão.",
			[2376, 2728, 27, 31],
		),
		dyson(
			"solar",
			"O Solar",
			"A casa do nobre, com três andares e a torre.",
			[1475, 2655, 25, 45],
		),
		dyson(
			"poroes-solar",
			"Os Porões do Solar",
			"O que a família guarda debaixo da casa.",
			[1898, 2628, 26, 36],
		),
		dyson(
			"circulo-pedras",
			"O Círculo de Pedras",
			"Menires no alto de um rochedo cercado de água.",
			[2576, 2208, 28, 24],
		),
		dyson(
			"caverna-lago",
			"A Caverna do Lago",
			"Dois lagos subterrâneos e uma escada talhada na pedra.",
			[2673, 2511, 33, 31],
		),
		dyson(
			"ruinas-torres",
			"As Ruínas das Torres",
			"Torres caídas em volta de um pátio; cada uma tem seu porão.",
			[1674, 2592, 31, 48],
		),
		dyson(
			"cripta-sumidouro",
			"A Cripta do Sumidouro",
			"O chão cedeu e abriu caminho para a cripta.",
			[1464, 2623, 24, 43],
		),
		dyson(
			"tumba-descida",
			"A Tumba da Descida",
			"Uma rampa em espiral até os salões funerários.",
			[2580, 1548, 30, 18],
		),
		dyson(
			"sepulcro",
			"O Sepulcro Profundo",
			"Três níveis de túneis até a câmara do fundo.",
			[1776, 2590, 24, 35],
		),
		dyson(
			"castelo-patio",
			"O Castelo: pátio",
			"A fortaleza no alto do penhasco.",
			[1672, 2584, 22, 34],
		),
		dyson(
			"castelo-andares",
			"O Castelo: andares de cima",
			"Torres, aposentos e o caminho das muralhas.",
			[1672, 2584, 22, 34],
		),
		dyson(
			"castelo-masmorras",
			"O Castelo: masmorras",
			"Celas e passagens debaixo do pátio.",
			[1672, 2584, 22, 34],
		),
		dyson(
			"torre-grifo",
			"A Torre do Grifo",
			"Seis andares, do portão ao ninho no topo.",
			[1968, 2624, 24, 32],
		),
		dyson(
			"torre-grifo-masmorras",
			"A Torre do Grifo: masmorras",
			"Seis níveis descendo sob a torre.",
			[1968, 2624, 24, 32],
		),
		dyson(
			"torre-arconte",
			"A Torre do Arconte",
			"Uma torre de seis lados e as salas escavadas ao redor.",
			[2590, 1776, 35, 24],
		),
		dyson(
			"templo-andares",
			"O Templo: andares de cima",
			"Galerias, celas e o terraço sobre o grande salão.",
			[2592, 2511, 32, 31],
		),
		dyson(
			"forte-goblin",
			"O Forte Tomado",
			"Ruína na montanha, com subsolo, térreo e andar de cima.",
			[2448, 2601, 48, 51],
		),
		dyson(
			"covil-garra",
			"O Covil da Garra",
			"Um labirinto de salas para o confronto com o chefe.",
			[2125, 2635, 25, 31],
		),
	],
};

export const CAMPAIGN_PACKS: readonly CampaignPack[] = [VIGILIA, DRAGAO, ATLAS];
