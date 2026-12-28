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

export const CAMPAIGN_PACKS: readonly CampaignPack[] = [VIGILIA, DRAGAO];
