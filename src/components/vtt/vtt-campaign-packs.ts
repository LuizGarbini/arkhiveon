import { READY_MAPS } from "@/components/vtt/vtt-ready-maps";
import type {
	CampaignPack,
	CampaignPackScene,
} from "@/lib/vtt/campaign-pack-create";

function houseCover(id: string): string {
	return READY_MAPS.find((item) => item.id === id)?.cover ?? "";
}

function house(
	id: string,
	name: string,
	beat: string,
	play: Pick<CampaignPackScene, "arrivalText" | "hook" | "cast"> = {},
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
	levels: [1, 4],
	tagline: "A fortaleza da costa parou de responder. A maré, não.",
	cover: houseCover("fortaleza-vigilia"),
	synopsis: [
		"Há três noites a Fortaleza da Vigília não acende o farol. Uma mensageira encharcada chega à Estalagem do Anzol com uma carta do comandante e uma bolsa de moedas para quem for ver o que aconteceu.",
		"A estrada passa por um bosque de salteadores e por uma torre de vigia tomada. Na fortaleza, os próprios vigias guardam o pátio, afogados e de pé. Para dar descanso a eles é preciso fechar as comportas do reservatório e enfrentar quem senta no trono.",
		"A cripta e o observatório revelam de onde vem a maré que não recua: uma montanha de fogo além do deserto, onde o culto termina o seu ritual sobre uma ponte de pedra negra.",
	],
	heroes: { tokens: ["paladina", "ladino", "bardo", "barbaro"], at: [9, 5] },
	scenes: [
		house(
			"estalagem",
			"1. A Estalagem do Anzol",
			"O grupo se conhece e ouve o pedido de ajuda da Vigília.",
			{
				arrivalText:
					"A lanterna do Anzol balança na chuva. Lá dentro, uma mensageira de capa molhada espera por quem aceite o serviço.",
				hook: "A mensageira paga 50 moedas adiantadas. O espião no quarto de hóspedes ouviu tudo e parte de madrugada para avisar os salteadores do bosque.",
				cast: [
					{
						token: "taverneiro",
						name: "Mestre Anzol",
						about:
							"Dono da estalagem, ex-vigia. Sabe os atalhos da costa e desconfia do hóspede do quarto dos fundos.",
						at: [8, 2],
						hp: 9,
					},
					{
						token: "guarda",
						name: "Mensageira da Vigília",
						about:
							"Chegou a cavalo com uma carta do comandante: a fortaleza parou de responder há três noites. Procura quem vá ver o que houve.",
						at: [5, 7],
						hp: 11,
					},
					{
						token: "campones",
						name: "Pescador",
						about:
							"Jura que a maré subiu duas vezes na mesma noite. Ninguém acredita nele.",
						at: [5, 10],
						hp: 4,
					},
					{
						token: "erudita",
						name: "Irmã Coralina",
						about:
							"Estudiosa das marés. Reconhece o símbolo dos Cultistas da Maré se alguém lhe mostrar um.",
						at: [12, 7],
						hp: 6,
					},
					{
						token: "bandido",
						name: "Espião",
						about:
							"Vendido aos salteadores. Foge pela janela se for descoberto.",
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
				hook: "O viajante ferido é isca: os salteadores atacam quando o grupo para para ajudar. O chefe carrega uma moeda com o símbolo da maré.",
				cast: [
					{
						token: "campones",
						name: "Viajante ferido",
						about:
							"Mercador assaltado de verdade, mas deixado ali de propósito. Conta quantos são se for tratado.",
						at: [24, 13],
						hp: 4,
					},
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
						about:
							"Recebe ouro dos cultistas para fechar a estrada. Rende-se se perder metade do bando.",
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
				hook: "O mapa da fortaleza está no baú do quartel. O Arauto afoga os vigias na lagoa da caverna e eles voltam como servos.",
				cast: [
					{
						token: "guarda",
						name: "Vigia sobrevivente",
						about:
							'Escondeu-se no depósito quando os cultistas chegaram. Sabe a senha do portão da fortaleza: "a maré vira".',
						at: [5, 30],
						hp: 11,
					},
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
						about:
							"Sacerdote do culto. Acredita que a costa deve ser devolvida ao mar.",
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
				hook: "A porta grande leva ao Salão do Trono; a escada da direita, ao Reservatório. Os afogados não saem do pátio.",
				cast: [
					{
						token: "guarda",
						name: "Tenente Íris",
						about:
							"Última oficial viva. Segura a ponte sozinha e pede que alguém feche as comportas antes da próxima maré.",
						at: [14, 16],
						hp: 16,
					},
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
				hook: "O comandante foi o primeiro a ser afogado. Só pode ser destruído de vez depois que as comportas forem fechadas no Reservatório.",
				cast: [
					{
						token: "nobre",
						name: "Intendente Valério",
						about:
							"Trancou-se no gabinete. Entregou a fortaleza por medo e tem as chaves do reservatório.",
						at: [27, 12],
						hp: 9,
					},
					{
						token: "espectro",
						name: "O Comandante Afogado",
						about:
							"Ainda dá ordens aos mortos. Reconhece o brasão da Vigília e hesita diante dele.",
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
				hook: "Fechar as duas comportas leva três rodadas em cada guincho. A criatura acorda no primeiro rangido.",
				cast: [
					{
						token: "cultista",
						name: "Mestre das comportas",
						about:
							"Cultista que mantém as comportas abertas. Carrega a manivela.",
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
						about: "Veio com a maré. Ataca quem pisar nas passarelas baixas.",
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
				hook: "A chave do observatório está no sarcófago do Primeiro Vigia. Ele a entrega a quem jurar manter a vigília.",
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
						about:
							"Fundador da ordem. Não é inimigo de quem vem em nome da Vigília: testa a coragem do grupo antes de lutar.",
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
				hook: "Os instrumentos apontam para a montanha de fogo além do deserto: é de lá que o culto puxa a maré.",
				cast: [
					{
						token: "erudita",
						name: "Astrônoma Selene",
						about:
							"Manteve o observatório funcionando sozinha. Sabe ler as cartas de maré e indica o caminho do oásis.",
						at: [11, 12],
						hp: 6,
					},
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
						about:
							"O que sobrou do último vigia do observatório. Guarda a esfera de bronze.",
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
				hook: "A caravana leva o grupo até a montanha em troca de proteção. O ladrão de água trabalha para o culto e envenena o poço à noite.",
				cast: [
					{
						token: "mercadora",
						name: "Zahra, a caravaneira",
						about:
							"Conhece a única trilha até a montanha. Cobra caro, mas cumpre.",
						at: [8, 8],
						hp: 8,
					},
					{ token: "campones", name: "Cameleiro", at: [7, 12], hp: 4 },
					{ token: "guarda", name: "Guarda da caravana", at: [13, 7], hp: 11 },
					{
						token: "nobre",
						name: "Xeque Idris",
						about:
							"Senhor do oásis. Só autoriza a partida se o poço estiver seguro.",
						at: [9, 6],
						hp: 9,
					},
					{
						token: "bandido",
						name: "Ladrão de água",
						about: "Agente do culto disfarçado de cameleiro.",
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
				hook: "O Arauto termina o ritual em cinco rodadas. Derrubar o Coração da Montanha na lava encerra a maré de vez.",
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
						about:
							"O líder do culto. Oferece poupar a costa se o grupo recuar; está mentindo.",
						at: [24, 9],
						hp: 40,
						enemy: true,
					},
					{
						token: "elemental-de-fogo",
						name: "O Coração da Montanha",
						about:
							"Espírito de fogo acorrentado pelo culto. Libertado em vez de destruído, vira-se contra o Arauto.",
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
	play: Pick<CampaignPackScene, "arrivalText" | "hook" | "cast"> = {},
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
	levels: [1, 5],
	tagline:
		"Um menino some na estrada do rio. O rastro termina debaixo da montanha.",
	cover: "/vtt-maps/dyson/templo-dragao-capa.webp",
	synopsis: [
		"O moinho de Salgueiral parou porque o filho do moleiro sumiu. Quem levou o menino bebe na estalagem da vila, cobra pedágio no vau e se esconde atrás de uma cachoeira.",
		"As cartas dos salteadores apontam para mais longe: goblins expulsos da própria toca, ruínas na colina, um rei sepultado que jurou guardar um caminho. Cada lugar entrega a chave do seguinte.",
		"Debaixo da fortaleza afundada, um culto mantém três templos e um dragão acorrentado. A última cena decide se ele morre, foge ou é solto.",
	],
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
				hook: "O moleiro Tobias viu homens levarem o filho pela estrada do rio. Baltasar sabe que eles bebem na estalagem dele.",
				cast: [
					{
						token: "campones",
						name: "Tobias, o moleiro",
						about:
							"O filho sumiu há dois dias na estrada do rio. Oferece tudo o que tem.",
						at: [30, 11],
						hp: 8,
					},
					{
						token: "mercadora",
						name: "Dona Elvira",
						about:
							"Vende de tudo e ouve de tudo. Sabe que os salteadores pagam com moedas antigas.",
						at: [35, 16],
						hp: 8,
					},
					{
						token: "guarda",
						name: "Sargento Ramiro",
						about:
							"Tem três guardas e nenhuma vontade de sair da vila. Empresta cavalos.",
						at: [42, 13],
						hp: 16,
					},
					{
						token: "taverneiro",
						name: "Baltasar",
						about:
							"Dono da Estalagem do Carneiro. Tem medo dos capangas que ocupam o porão.",
						at: [20, 18],
						hp: 10,
					},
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
				hook: "O filho do moleiro está preso no porão. Dom Aurélio paga os capangas.",
				cast: [
					{
						token: "taverneiro",
						name: "Baltasar",
						about:
							"Dono da Estalagem do Carneiro. Tem medo dos capangas que ocupam o porão.",
						at: [5, 22],
						hp: 10,
					},
					{
						token: "nobre",
						name: "Dom Aurélio",
						about:
							"Nobre endividado. Vende gente da vila aos cultistas do dragão.",
						at: [2, 6],
						hp: 9,
					},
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
						about: "Cultista. Tem a chave da cela e um mapa do vau.",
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
				hook: "Os salteadores cobram pedágio. Rendidos, contam do esconderijo atrás da cachoeira.",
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
				hook: "No quarto do fundo há cartas de Dom Aurélio e um medalhão com um dragão.",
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
						about: "Ogro contratado. Larga a luta por comida ou ouro.",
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
				hook: "Os goblins fugiram da toca por medo do chefe novo. Trocam o caminho seguro por paz.",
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
				hook: "O chefe guarda a pedra-chave das ruínas da colina.",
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
						about:
							"Ogro que tomou a tribo. Os goblins o traem se virem chance.",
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
				hook: "O cultista vigia a entrada do túmulo. A pedra-chave abre a laje do pátio.",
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
				hook: "As cinco pedras marcam a ordem dos selos do moledro.",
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
				hook: "O Rei Antigo jurou guardar o caminho do dragão. A coroa dele abre a fortaleza afundada.",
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
						about:
							"Rei sepultado com seu juramento. Deixa passar quem provar que quer destruir o dragão, não servi-lo.",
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
				hook: "A fenda do pátio desce para as masmorras. Os orcs servem ao culto por medo.",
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
				hook: "O Evocador mantém prisioneiros da vila para o sacrifício. O diário dele descreve os três templos.",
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
						about: "Mago do culto. Covarde: negocia a própria vida.",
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
				hook: "Os contrabandistas conhecem uma saída que evita o templo caído.",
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
				hook: "A Guardiã ainda serve ao deus antigo, não ao dragão. Pode virar aliada.",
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
						about: "Repete a última oração. Descansa se alguém a completar.",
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
						about:
							"Última sacerdotisa do templo. Odeia o culto, mas não confia em estranhos.",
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
				hook: "A serpente obedece a quem usa o medalhão do dragão.",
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
						about:
							"Prepara a água do ritual. Sem ela, o Sumo Sacerdote perde uma proteção.",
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
				hook: "A Serpente de Pedra só desperta se alguém tocar o altar.",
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
						about:
							"Chefe do culto na superfície. Carrega a chave do santuário.",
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
				hook: "A porta só abre para quem carrega a coroa do Rei Antigo ou a chave do Sumo Sacerdote.",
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
						about: "Espírito preso à porta. Pergunta o nome de quem entra.",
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
				hook: "O dragão está preso por três correntes e a Voz quer soltá-lo. Se o grupo as quebrar, ele foge em vez de lutar até a morte.",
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
						about: "Fala pelo dragão e acredita ser a escolhida. Não se rende.",
						at: [27, 23],
						hp: 40,
						enemy: true,
					},
					{
						token: "dragao",
						name: "O Dragão",
						about:
							"Velho, preso e furioso. Negocia a liberdade se estiver perdendo.",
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
	tagline:
		"Lugares prontos para qualquer história, cada um com seus moradores e um gancho.",
	cover: "/vtt-maps/dyson/castelo-patio-capa.webp",
	synopsis: [
		"Vinte e três lugares sem ordem fixa: vilas, uma taverna, lojas, um solar e seus porões, um castelo inteiro, torres, criptas e cavernas. Use um por sessão ou encaixe na sua campanha.",
		"Cada lugar chega com quem mora ou espreita ali e com um gancho para o mestre: um segredo, um pedido ou um problema pronto para virar aventura.",
	],
	scenes: [
		dyson(
			"vila-murada",
			"A Vila Murada",
			"Paliçada, ponte e um moinho do outro lado do rio.",
			[2596, 1888, 44, 32],
			{
				arrivalText:
					"A paliçada é nova, a ponte é velha. Os guardas do portão querem saber o que traz vocês aqui.",
				hook: "Alguém está cortando as cordas do sino de alarme à noite.",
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
				hook: "O castelão proibiu a passagem pelo desfiladeiro e não diz por quê.",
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
				hook: "O contrabandista esconde na adega uma carga que não é dele.",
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
				hook: "A dona compra sem perguntar a origem. Paga bem por mapas.",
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
				hook: "A boticária não sabe quem mora no porão. A velha fazia os remédios antes dela.",
				cast: [
					{ token: "erudita", name: "A boticária", at: [3, 10], hp: 6 },
					{ token: "campones", name: "Doente", at: [5, 11], hp: 4 },
					{
						token: "bruxa-ancia",
						name: "A velha do porão",
						about:
							"Fazia os remédios da vila antes da boticária. Troca favores por segredos.",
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
				hook: "O ferreiro recebeu uma encomenda de cem pontas de flecha de prata.",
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
				hook: "A dama da torre aparece para quem dorme na casa. Quer que achem o retrato dela.",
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
						about:
							"Morreu esperando alguém. Só é hostil com quem mexe no quarto dela.",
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
				hook: "O hóspede do porão é o fundador da família. Os criados o alimentam.",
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
						about:
							"O fundador da família, vivo há séculos. Educado até sentir fome.",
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
				hook: "O ritual termina à meia-noite. Derrubar uma tocha o interrompe por uma rodada.",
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
						about:
							"Conduz o ritual das pedras. Acredita estar protegendo a região.",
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
				hook: "O degrau submerso leva a um salão seco. A serpente o guarda.",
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
				hook: "Cada porão guarda um pedaço do selo do castelão.",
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
				hook: "O Sepultado quer apenas que fechem o buraco de novo.",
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
						about: "Guardião da cripta. Quer silêncio, não vingança.",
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
				hook: "Quem desce pela direita em vez da esquerda evita os arqueiros.",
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
						about:
							"Enterrado no fim da descida. Acorda se o caixão for tocado.",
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
				hook: "O Rei Sepultado oferece um desejo em troca de um corpo vivo.",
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
						about:
							"Feiticeiro que não aceitou morrer. Negocia antes de atacar.",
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
				hook: "A castelã precisa de gente de fora para um serviço que a guarda não pode saber.",
				cast: [
					{ token: "guarda", name: "Guarda", at: [12, 17], hp: 11 },
					{ token: "guarda", name: "Guarda", at: [15, 13], hp: 11 },
					{ token: "ferreiro", name: "Mestre de armas", at: [11, 15], hp: 12 },
					{ token: "campones", name: "Cavalariço", at: [14, 18], hp: 4 },
					{ token: "sacerdotisa", name: "Capelã", at: [17, 10], hp: 10 },
					{
						token: "nobre",
						name: "A castelã",
						about: "Governa o castelo de fato. Desconfia do capitão da guarda.",
						at: [12, 21],
						hp: 9,
					},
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
				hook: "O senhor do castelo não sai dos aposentos há um mês.",
				cast: [
					{ token: "guarda", name: "Sentinela da torre", at: [9, 3], hp: 11 },
					{
						token: "guarda",
						name: "Sentinela da muralha",
						at: [18, 8],
						hp: 11,
					},
					{
						token: "nobre",
						name: "O senhor do castelo",
						about: "Doente ou coisa pior. Recebe pouca gente e só à noite.",
						at: [12, 13],
						hp: 9,
					},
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
				hook: "O prisioneiro diz ser o verdadeiro senhor do castelo.",
				cast: [
					{
						token: "campones",
						name: "Prisioneiro",
						about:
							"Jura ser o verdadeiro senhor do castelo. Tem a mesma cicatriz do retrato no salão.",
						at: [11, 22],
						hp: 4,
					},
					{
						token: "ogro",
						name: "O carcereiro",
						about:
							"Ogro que guarda as celas. Obedece a quem tiver o anel do senhor do castelo.",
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
				hook: "O mago paga por penas do grifo, que só o senhor da torre pode autorizar.",
				cast: [
					{ token: "guarda", name: "Guarda da torre", at: [15, 25], hp: 11 },
					{ token: "guarda", name: "Guarda da torre", at: [15, 26], hp: 11 },
					{ token: "erudita", name: "Bibliotecária", at: [3, 18], hp: 6 },
					{
						token: "nobre",
						name: "O senhor da torre",
						about: "Cria o grifo desde filhote. Não vende, não empresta.",
						at: [15, 13],
						hp: 9,
					},
					{ token: "taverneiro", name: "Cozinheiro", at: [3, 8], hp: 9 },
					{
						token: "mago",
						name: "O mago da torre",
						about:
							"Hóspede da torre. Paga bem por penas, garras e ovos de grifo.",
						at: [11, 5],
						hp: 14,
					},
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
				hook: "A Rainha das Aranhas guarda o ovo roubado do grifo.",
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
						about:
							"Fez ninho no último patamar. Inteligente: troca o ovo por uma saída.",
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
				hook: "O Arconte convida o grupo para jantar antes de qualquer luta.",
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
						about:
							"Senhor da torre de seis lados. Hospitaleiro, curioso e sem nenhuma pressa.",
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
				hook: "A Abadessa pede discrição: um relicário sumiu do salão.",
				cast: [
					{ token: "guarda", name: "Guardião do templo", at: [20, 8], hp: 11 },
					{ token: "guarda", name: "Guardião do templo", at: [28, 8], hp: 11 },
					{
						token: "sacerdotisa",
						name: "A Abadessa",
						about:
							"Dirige o templo. Suspeita de alguém de dentro pelo sumiço do relicário.",
						at: [24, 4],
						hp: 10,
					},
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
				hook: "O chefe aceita tributo. Os goblins do subsolo querem outro chefe.",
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
						about: "Ogro que mantém os goblins na linha. Aceita tributo.",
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
				hook: "O Garra só se transforma se for ferido. Antes disso, parece um homem comum.",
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
						about: "Chefe do bando. Parece um homem comum até ser ferido.",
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
