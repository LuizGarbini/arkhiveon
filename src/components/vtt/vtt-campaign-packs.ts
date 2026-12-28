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
		"Dezessete mapas clássicos a nanquim, da vila até o covil do dragão: estalagem, cavernas, ruínas, túmulos, masmorras e templos.",
	credit:
		"Cartografia de Dyson Logos (dysonlogos.blog), usada sob a licença comercial gratuita do autor.",
	scenes: [
		dyson(
			"vila",
			"1. A Vila de Salgueiral",
			"Onde tudo começa: o moinho parou e alguém sumiu na estrada do rio.",
			[2560, 1360, 64, 34],
		),
		dyson(
			"estalagem",
			"2. A Estalagem do Carneiro",
			"Três andares; no porão há mais do que barris.",
			[1593, 2655, 27, 45],
		),
		dyson(
			"vau",
			"3. O Vau das Irmãs",
			"A travessia do rio, vigiada de uma torre em ruínas.",
			[2584, 2204, 34, 29],
		),
		dyson(
			"caverna-cachoeira",
			"4. A Caverna da Cachoeira",
			"Atrás da queda d'água, o esconderijo dos salteadores.",
			[2610, 1620, 29, 18],
		),
		dyson(
			"gruta",
			"5. A Gruta do Dente",
			"Um covil no morro, com o riacho cortando a entrada.",
			[1672, 2584, 22, 34],
		),
		dyson(
			"toca",
			"6. A Toca dos Goblins",
			"Cavernas ligadas por rampas; fácil de entrar, difícil de sair.",
			[2600, 1820, 40, 28],
		),
		dyson(
			"ruinas-colina",
			"7. As Ruínas da Colina",
			"O velho forte no alto. Alguém acendeu fogo lá ontem à noite.",
			[2665, 1755, 41, 27],
		),
		dyson(
			"tumulo",
			"8. O Túmulo das Pedras",
			"Um círculo de pedras e a porta de um túmulo aberto há pouco.",
			[2100, 2000, 21, 20],
		),
		dyson(
			"moledro",
			"9. O Moledro do Rei Antigo",
			"Salões funerários, colunas e um poço que não deveria estar cheio.",
			[2170, 2590, 31, 37],
		),
		dyson(
			"fortaleza-afundada",
			"10. A Fortaleza Afundada",
			"Metade castelo, metade caverna: o chão cedeu há muito tempo.",
			[2550, 1600, 51, 32],
		),
		dyson(
			"masmorras",
			"11. As Masmorras sob a Torre",
			"Celas, depósitos e a escada que desce ainda mais.",
			[2592, 1656, 36, 23],
		),
		dyson(
			"esgotos",
			"12. Os Esgotos da Rua Velha",
			"Por baixo da cidade, um caminho até o templo.",
			[2656, 2158, 32, 26],
		),
		dyson(
			"templo-caido",
			"13. O Templo Caído",
			"O teto desabou sobre a nave; as celas dos monges estão intactas.",
			[2592, 2511, 32, 31],
		),
		dyson(
			"templo-aguas",
			"14. O Templo das Águas Cinzentas",
			"Um lago subterrâneo e o altar na margem.",
			[2200, 1800, 22, 18],
		),
		dyson(
			"templo-colunas",
			"15. O Templo das Colunas",
			"O grande salão, e a serpente de pedra que guarda o tesouro.",
			[2592, 1863, 32, 23],
		),
		dyson(
			"santuario",
			"16. O Santuário do Dragão",
			"A longa galeria de estátuas que leva ao covil.",
			[2592, 2511, 32, 31],
		),
		dyson(
			"templo-dragao",
			"17. O Templo do Dragão",
			"O confronto final, na caverna sob o templo.",
			[2632, 1904, 47, 34],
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
