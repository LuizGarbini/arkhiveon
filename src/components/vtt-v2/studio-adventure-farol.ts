import { FAROL_HEROES } from "@/lib/adventures/heroes";
import { drawAdventureMap } from "./studio-adventure-map";
import type { StudioAdventurePack } from "./studio-adventure-pack";
import type { StudioMap } from "./studio-model";

const CAIS = "farol-cais";
const ESTALAGEM = "farol-estalagem";
const GALERIAS = "farol-galerias";
const FAROL = "farol-torre";
const REACH = 1.65;

function cais(): StudioMap {
	const map = drawAdventureMap(CAIS, "Cais da Maré Morta", [38, 26], {
		style: "harbor",
		seed: 1871,
	});
	map.fill([0, 0], [37, 16], "pavers");
	map.fill([0, 17], [37, 25], "water");
	// Muretas do cais, abertas só nos dois píeres de madeira.
	map.fill([0, 17], [37, 17], "wall");
	map.fill([11, 17], [13, 22], "wood");
	map.fill([8, 21], [16, 22], "wood");
	map.fill([27, 17], [29, 23], "wood");
	map.building([2, 1], [13, 8], "wood", {
		doors: [[8, 8]],
		windows: [
			[4, 8],
			[11, 8],
			[13, 4],
		],
		roof: true,
	});
	map.building([22, 1], [34, 9], "floor", {
		doors: [
			[26, 9],
			[22, 5],
		],
		windows: [
			[30, 9],
			[34, 5],
		],
		roof: true,
	});

	// Armazém de Osório, com o interior aberto à visita.
	map.place("dock-pallet", [31.5, 2.7], { size: 1.7 });
	map.place("barrels", [32.5, 7], { size: 1.6 });
	map.place("cargo-scale", [24.2, 2.6], { size: 1.6 });
	const ledger = map.place("inventory-table", [28, 4.5], {
		size: 1.9,
		name: "Mesa do despachante",
	});
	map.effect("lantern", [[28, 1.45]], { intensity: 54 });
	map.effect("lantern", [[23, 8.45]], { intensity: 46 });

	// Mercado e beira d'água.
	map.place("stall", [17.2, 4], { size: 2.4 });
	map.place("fish-crates", [19.4, 6.6], { size: 1.5 });
	map.place("lobster-traps", [4, 14.6], { size: 1.6 });
	map.place("barrels", [35.6, 14.8], { size: 1.6 });
	map.place("mooring-rope", [15, 15.2], { size: 1.2 });
	map.place("stall", [18.6, 10.6], { size: 2.4, angle: 180 });
	map.place("fish-crates", [16, 11.4], { size: 1.5 });
	map.place("dock-pallet", [31.4, 13.6], { size: 1.8 });
	map.place("barrels", [5.4, 12], { size: 1.5 });
	map.place("cargo-cage", [26, 12.6], { size: 1.5 });
	map.place("mooring-rope", [9.2, 21.8], { size: 1.1 });
	map.place("lobster-traps", [15.6, 22], { size: 1.3 });
	const sail = map.place("folded-sail", [23.5, 14.8], {
		size: 1.7,
		name: "Vela dobrada",
	});
	map.place("boat", [5, 20], { size: 4.2, angle: 12 });
	map.place("boat", [20.6, 20.2], { size: 4.6, angle: 340 });
	map.place("boat", [33.2, 21.2], { size: 4.2, angle: 25 });
	for (const spot of [
		[1.2, 10],
		[15, 1.5],
		[20, 1.5],
		[36, 10],
		[8.4, 16.3],
		[19, 16.3],
		[33, 16.3],
		[8.3, 21.3],
		[15.7, 21.3],
		[29, 22.6],
	] as const)
		map.effect("lantern", [spot], { intensity: 62 });
	// A chegada é a primeira imagem de quem joga: o grupo todo fica na luz forte.
	map.effect("lantern", [[13.2, 18.8]], { intensity: 84 });
	map.effect(
		"rain",
		[
			[-0.5, -0.5],
			[37.5, -0.5],
			[37.5, 25.5],
			[-0.5, 25.5],
		],
		{ intensity: 46, speed: 60, name: "Chuva da maré" },
	);

	return map.build({
		start: [12, 20],
		finish: {
			style: "harbor",
			seed: 1871,
			wetArea: { left: 0, top: 0, right: 38, bottom: 26 },
		},
		ambiencePreset: "rain",
		arrivalText:
			"Chove de lado. O farol está apagado, e uma mulher encharcada acena do fim do píer.",
		ambientLight: "dim",
		locationGroup: CAIS,
		doors: [
			{
				id: "cais-estalagem",
				label: "Entrar na Estalagem do Anzol",
				point: map.at([8, 9]),
				target: { mapId: ESTALAGEM },
				playerVisible: true,
			},
			{
				id: "cais-galerias",
				label: "Descer pela grade do píer",
				point: map.at([28, 22]),
				target: { mapId: GALERIAS },
				playerVisible: true,
			},
			{
				id: "cais-farol",
				label: "Subir a trilha do farol",
				point: map.at([36, 12]),
				target: { mapId: FAROL },
				playerVisible: true,
			},
		],
		cast: [
			{
				id: "farol-tessa",
				name: "Tessa, a mensageira",
				side: "npc",
				visible: true,
				figure: "traveler",
				portrait: "arqueira",
				hp: 9,
				point: map.at([14, 14]),
				talk: {
					kind: "letter",
					label: "Falar com Tessa",
					hint: "Ela acena do fim do píer, encharcada, com uma bolsa de cartas contra o peito.",
					skill: "Conversa",
					difficulty: 1,
					radius_cells: 2.2,
					title: "O recado de Tessa",
					body: "“Abel Moura apagou o farol há três noites e não abre a porta para ninguém. A Boa Hora chega hoje com quarenta pessoas. E tem outra luz acesa nas galerias, perto da água. Não é nossa.” Ela olha para a vela dobrada junto ao cais. “Alguém escondeu um papel ali quando me viu chegar.”",
				},
			},
			{
				id: "farol-bento",
				name: "Bento, o peixeiro",
				side: "npc",
				visible: true,
				figure: "traveler",
				portrait: "campones",
				hp: 9,
				point: map.at([17, 6]),
				talk: {
					kind: "letter",
					label: "Perguntar a Bento",
					hint: "O peixeiro fecha a banca sem tirar os olhos do píer leste.",
					skill: "Conversa",
					difficulty: 1,
					radius_cells: 2,
					title: "O que Bento viu",
					body: "“Uma mulher de capa clara desce pela grade do píer leste toda noite, com uma lanterna coberta. O capitão Brandt paga a bebida dela na estalagem. O livro de cargas dele fica no armazém, aberto na mesa. Eu não disse nada.”",
				},
			},
		],
		objectDiscoveries: {
			[sail]: {
				kind: "letter",
				label: "Vela dobrada",
				hint: "Há um papel enfiado entre as dobras da lona, ainda seco.",
				skill: "Investigação",
				difficulty: 11,
				radius_cells: REACH,
				title: "Bilhete sem assinatura",
				body: "“Acenda às onze, na boca da galeria. Três lampejos curtos e um longo, igual ao farol. O barco vai confiar no sinal e encostar na pedra. O que o mar trouxer, dividimos.” No verso, uma marca de cera com um anzol.",
			},
			[ledger]: {
				kind: "letter",
				label: "Livro do despachante",
				hint: "Uma linha foi raspada e escrita de novo com outra tinta.",
				skill: "Investigação",
				difficulty: 13,
				radius_cells: REACH,
				title: "A carga da Boa Hora",
				body: "A Boa Hora traz remédios, sal e quarenta passageiros. Ao lado do valor do seguro, alguém anotou: “O. Brandt recebe se não chegar”.",
			},
		},
	});
}

function estalagem(): StudioMap {
	const map = drawAdventureMap(ESTALAGEM, "Estalagem do Anzol", [24, 18], {
		style: "stonework",
		seed: 412,
	});
	map.building([1, 1], [15, 16], "wood", {
		doors: [[8, 16]],
		windows: [
			[4, 16],
			[12, 16],
			[1, 9],
		],
	});
	map.building([15, 1], [22, 8], "floor", {
		doors: [[15, 5]],
		windows: [[22, 4]],
	});
	map.building([15, 8], [22, 16], "wood", {
		doors: [[15, 12]],
		windows: [[22, 12]],
	});

	map.place("hearth", [8, 2.3], { size: 2.2 });
	map.place("dining", [5, 6.5], { size: 2.2 });
	map.place("dining", [11.5, 7], { size: 2.2 });
	map.place("table", [4.6, 12], { size: 1.9 });
	map.place("rug", [8, 10], { size: 2.6 });
	map.place("barrels", [2.6, 14.4], { size: 1.5 });
	map.place("bookcase", [13.5, 2.2], { size: 1.5 });
	// Cozinha.
	map.place("bread-oven", [19.5, 2.3], { size: 1.9 });
	map.place("kneading-table", [19, 5.6], { size: 1.7 });
	map.place("flour-sacks", [21, 6.9], { size: 1.2 });
	// Quarto do faroleiro, que Abel deixou há três noites.
	map.place("bed", [20.6, 10.2], { size: 1.8 });
	const trunk = map.place("chest", [17, 14.6], {
		size: 1.2,
		name: "Baú do faroleiro",
	});
	map.place("table", [20, 14], { size: 1.6 });
	for (const spot of [
		[1.55, 5],
		[1.55, 12],
		[14.45, 9],
		[18.5, 1.55],
		[18.5, 8.6],
	] as const)
		map.effect("lantern", [spot], { intensity: 60 });

	return map.build({
		start: [8, 14.5],
		ambiencePreset: "hearth",
		arrivalText:
			"Calor, cheiro de sopa e vozes que baixam quando a porta se abre.",
		ambientLight: "bright",
		locationGroup: CAIS,
		doors: [
			{
				id: "estalagem-cais",
				label: "Voltar ao cais",
				point: map.at([8, 15]),
				target: { mapId: CAIS },
				playerVisible: true,
			},
		],
		cast: [
			{
				id: "farol-quiteria",
				name: "Quitéria, a estalajadeira",
				side: "npc",
				visible: true,
				figure: "mystic",
				portrait: "mercadora",
				hp: 9,
				point: map.at([8, 5]),
				talk: {
					kind: "letter",
					label: "Falar com Quitéria",
					hint: "Ela conta os copos em voz baixa e olha a janela a cada trovão.",
					skill: "Conversa",
					difficulty: 1,
					radius_cells: 2.2,
					title: "O pedido de Quitéria",
					body: "“Meu filho é o piloto da Boa Hora. Acendam aquele farol antes da meia-noite, custe o que custar.” Ela põe uma chave sobre o balcão. “É do quarto de Abel. Ele deixou um baú. Se apagou a luz, teve um motivo.”",
				},
			},
			{
				id: "farol-brandt",
				name: "Capitão Osório Brandt",
				side: "npc",
				visible: true,
				figure: "guard",
				portrait: "guerreiro",
				hp: 18,
				point: map.at([13, 9]),
				talk: {
					kind: "letter",
					label: "Pressionar o capitão Brandt",
					hint: "Ele sorri demais. A ponta da bota bate no chão em três toques curtos e um longo.",
					skill: "Persuasão",
					difficulty: 13,
					radius_cells: 2.2,
					title: "A confissão pela metade",
					body: "“Eu só precisava que o barco atrasasse. Foi Irene quem falou em pedras. Ela deixa a lanterna acesa nas galerias e sobe até a torre para vigiar o faroleiro.” Brandt oferece 50 PO para o grupo esperar até o amanhecer.",
				},
			},
		],
		objectDiscoveries: {
			[trunk]: {
				kind: "treasure",
				label: "Baú do faroleiro",
				hint: "A chave de Quitéria serve. Dentro, sob um casaco, algo embrulhado em oleado.",
				skill: "Investigação",
				difficulty: 10,
				radius_cells: REACH,
				title: "O caderno de Abel",
				body: "“Há um segundo sinal, idêntico ao meu. Com os dois acesos, o piloto não sabe qual seguir. Se eu apagar o farol, ele fica ao largo e espera. Apagar o falso primeiro, acender o meu depois.”",
				reward_name: "Lente sobressalente do farol",
				reward_quantity: 1,
			},
		},
	});
}

function galerias(): StudioMap {
	const map = drawAdventureMap(GALERIAS, "Galerias inundadas", [44, 30], {
		style: "cavern",
		seed: 77,
	});
	// Entrada, rota norte (passarela) e rota sul (armadilha), que se
	// reencontram na boca da galeria.
	map.hollow([5, 15], 4.4, 4);
	map.fill([8, 13], [13, 15], "floor");
	map.hollow([18, 8], 7, 5.2);
	map.fill([11, 8], [14, 14], "floor");
	map.hollow([16, 22], 5.6, 4.4);
	map.fill([10, 15], [13, 21], "floor");
	map.fill([21, 21], [28, 23], "floor");
	map.fill([24, 7], [30, 9], "floor");
	map.hollow([34, 10], 5.4, 5);
	map.hollow([32, 21.5], 5, 4.2);
	map.fill([33, 14], [35, 18], "floor");
	// A câmara dos contrabandistas só aparece para quem procura.
	map.fill([2, 24], [6, 27], "floor");
	map.fill([7, 24], [12, 24], "floor");
	// Água alta na rota norte, cortada por uma passarela de uma casa.
	map.hollow([18, 8], 4.6, 3.4, "water");
	map.fill([11, 8], [26, 8], "wood");
	map.hollow([35.5, 8.4], 2, 1.6, "water");
	map.enclose();
	map.fill([10, 24], [10, 24], "door");

	const crate = map.place("cargo-cage", [17.5, 24.2], {
		size: 1.4,
		name: "Engradado pendurado",
	});
	const loot = map.place("chest", [3.5, 25.6], {
		size: 1.2,
		name: "Arca dos contrabandistas",
	});
	map.place("barrels", [5.4, 26.4], { size: 1.3 });
	const trace = map.place("rocks", [12.6, 21.6], {
		size: 1.2,
		name: "Pedras fora do lugar",
	});
	map.place("rocks", [31, 6.8], { size: 1.5 });
	map.place("mooring-rope", [30.4, 24], { size: 1.2 });
	map.place("campfire", [34, 22], { size: 1.5, name: "Fogareiro de Irene" });
	map.effect("lantern", [[34, 22]], {
		name: "Sinal falso",
		intensity: 88,
		playerToggle: true,
	});
	map.place("barrels", [35.2, 19.4], { size: 1.4 });
	for (const spot of [
		[4, 11.6],
		[13, 12.2],
		[18, 18.4],
		[27, 6.55],
		[34, 5.5],
		[29, 18.6],
	] as const)
		map.effect("lantern", [spot], { intensity: 52 });
	map.effect(
		"mist",
		[
			[13, 5],
			[23, 5],
			[23, 11],
			[13, 11],
		],
		{ intensity: 30, speed: 20, name: "Névoa da maré" },
	);

	return map.build({
		start: [5, 15],
		bridges: [{ point: map.at([18, 8]), width: 10.4, depth: 1.7, angle: 0 }],
		rockWalls: true,
		ambiencePreset: "cave",
		arrivalText: "A maré respira entre as pedras. A névoa cobre os tornozelos.",
		ambientLight: "dark",
		locationGroup: CAIS,
		doors: [
			{
				id: "galerias-cais",
				label: "Subir de volta ao cais",
				point: map.at([3, 14]),
				target: { mapId: CAIS },
				playerVisible: true,
			},
			{
				id: "galerias-farol",
				label: "Subir a escada do faroleiro",
				point: map.at([36, 13]),
				target: { mapId: FAROL },
				playerVisible: true,
			},
		],
		cast: [
			{
				id: "farol-vigia",
				name: "Vigia da galeria",
				side: "enemy",
				figure: "guard",
				portrait: "guarda",
				hp: 11,
				point: map.at([30, 22]),
				combat: {
					armorClass: 12,
					weaponName: "Gancho de carga",
					damageType: "piercing",
				},
			},
			{
				id: "farol-aranha",
				name: "Aranha das frestas",
				side: "enemy",
				figure: "spider",
				portrait: "aranha-gigante",
				hp: 9,
				point: map.at([32, 19]),
				combat: {
					armorClass: 12,
					weaponName: "Presas venenosas",
					damageType: "poison",
				},
			},
		],
		objectDiscoveries: {
			[crate]: {
				kind: "trap",
				label: "Engradado pendurado",
				hint: "A corda que segura o engradado passa rente ao chão, na altura do tornozelo.",
				skill: "Percepção",
				difficulty: 12,
				radius_cells: 2.4,
				title: "Corda desarmada",
				body: "O grupo solta a corda devagar e o engradado desce sem barulho. Dentro dele há óleo de lanterna, do mesmo tipo usado no farol.",
				trap_consequence:
					"A corda estala. O engradado cai, espalha ferragens e o barulho corre pela galeria.",
				trap_damage: 4,
			},
			[trace]: {
				kind: "letter",
				label: "Pedras fora do lugar",
				hint: "As pedras têm marcas de mãos molhadas. Um vento frio sai por trás delas.",
				skill: "Percepção",
				difficulty: 12,
				radius_cells: REACH,
				title: "Passagem dos contrabandistas",
				body: "Atrás das pedras há uma porta baixa, pintada da cor da rocha. Ela leva a um depósito que não aparece em nenhum mapa do porto.",
			},
			[loot]: {
				kind: "treasure",
				label: "Arca dos contrabandistas",
				hint: "O fecho está aberto. Alguém saiu com pressa.",
				skill: "Investigação",
				difficulty: 0,
				radius_cells: REACH,
				title: "O pagamento de Brandt",
				body: "Um saco de moedas com o selo do anzol e um recibo: “Adiantamento pela Boa Hora. O resto, quando ela bater”.",
				reward_name: "Bolsa com 40 PO",
				reward_quantity: 1,
			},
		},
	});
}

function torre(): StudioMap {
	const map = drawAdventureMap(FAROL, "Farol da Maré Morta", [32, 30], {
		style: "harbor",
		seed: 909,
	});
	// Uma ilha de pedra no meio do mar, com a torre redonda e a casa ao sul.
	map.fill([0, 0], [31, 29], "water");
	map.hollow([14.5, 14], 14, 13.6, "pavers");
	const ring = 9.4;
	for (let row = 1; row <= 20; row++)
		for (let col = 4; col <= 25; col++) {
			const away = Math.hypot(col - 14.5, (row - 10.5) * 1.04);
			if (away <= ring) map.set(col, row, away > ring - 1.1 ? "wall" : "floor");
		}
	map.set(23, 10, "door");
	map.building([9, 19], [20, 26], "wood", {
		doors: [
			[14, 19],
			[14, 26],
		],
		windows: [
			[9, 22],
			[20, 22],
		],
		roof: true,
	});
	map.fill([14, 18], [14, 18], "floor");
	// A chegada pelo mar, entre a casa e a trilha.
	map.fill([8, 27], [21, 27], "pavers");
	map.fill([13, 28], [15, 29], "wood");

	const lamp = map.place("iron-brazier", [14.5, 10.5], {
		size: 2.2,
		name: "Lâmpada do farol",
	});
	for (const spot of [
		[10, 7],
		[19, 7],
		[10, 14],
		[19, 14],
	] as const)
		map.place("pillar", spot, { size: 1.3 });
	map.place("barrels", [7.4, 10.5], { size: 1.4, name: "Óleo do farol" });
	map.place("workbench", [14.5, 3.6], { size: 1.8 });
	map.place("bed", [18.5, 24], { size: 1.7 });
	map.place("table", [11.4, 23.4], { size: 1.7 });
	map.place("bookcase", [18.6, 20.6], { size: 1.3 });
	for (const spot of [
		[9.5, 21],
		[19.5, 24.9],
		[7.4, 6],
		[21.6, 6],
		[7.4, 15],
		[21.6, 15],
		[14.5, 2.4],
	] as const)
		map.effect("lantern", [spot], { intensity: 50 });
	map.effect("lantern", [[14.5, 10.5]], {
		name: "Luz do farol",
		intensity: 100,
		lightLevel: "dark",
		lightRadiusCells: 9,
		playerToggle: true,
	});

	map.place("boat", [29.6, 20], { size: 4, angle: 18 });
	map.place("rocks", [4.6, 21], { size: 1.8 });
	map.place("rocks", [24, 22.4], { size: 1.6 });
	map.effect("lantern", [[16.6, 26.4]], { intensity: 62 });
	map.effect("lantern", [[25, 12]], { intensity: 58 });
	map.effect(
		"rain",
		[
			[-0.5, -0.5],
			[31.5, -0.5],
			[31.5, 29.5],
			[-0.5, 29.5],
		],
		{ intensity: 46, speed: 64, name: "Chuva da maré" },
	);

	return map.build({
		start: [14, 27],
		finish: {
			style: "harbor",
			seed: 909,
			wetArea: { left: 0, top: 0, right: 32, bottom: 30 },
		},
		ambiencePreset: "tension",
		arrivalText:
			"O vento assobia nas frestas da torre. Lá no alto, nenhuma luz.",
		ambientLight: "dim",
		locationGroup: CAIS,
		doors: [
			{
				id: "farol-cais",
				label: "Descer a trilha até o cais",
				point: map.at([12, 27]),
				target: { mapId: CAIS },
				playerVisible: true,
			},
			{
				id: "farol-galerias",
				label: "Descer para as galerias",
				point: map.at([25, 10]),
				target: { mapId: GALERIAS },
				playerVisible: true,
			},
		],
		cast: [
			{
				id: "farol-abel",
				name: "Abel Moura, o faroleiro",
				side: "npc",
				visible: true,
				figure: "traveler",
				portrait: "taverneiro",
				hp: 9,
				point: map.at([12, 21]),
				talk: {
					kind: "letter",
					label: "Falar com Abel",
					hint: "Ele segura um atiçador com as duas mãos e não dorme há três noites.",
					skill: "Conversa",
					difficulty: 1,
					radius_cells: 2.2,
					title: "A escolha de Abel",
					body: "“O sinal dela ainda brilha nas galerias? Então apaguem antes. Com duas luzes iguais, o piloto vai ter de adivinhar. Irene subiu faz uma hora, com um marujo, e tirou a lente da lâmpada. Se ela quebrar a lente, usem a sobressalente do meu baú. Depois a luz é de vocês.”",
				},
			},
			{
				id: "farol-irene",
				name: "Irene, a sinaleira",
				side: "enemy",
				figure: "mystic",
				portrait: "sacerdotisa",
				hp: 18,
				point: map.at([14, 6]),
				combat: {
					armorClass: 13,
					weaponName: "Lanterna de ferro",
					damageType: "fire",
				},
			},
			{
				id: "farol-marujo",
				name: "Marujo do Anzol",
				side: "enemy",
				figure: "guard",
				portrait: "bandido",
				hp: 13,
				point: map.at([18, 10]),
				combat: {
					armorClass: 13,
					weaponName: "Sabre curto",
					damageType: "slashing",
				},
			},
		],
		objectDiscoveries: {
			[lamp]: {
				kind: "letter",
				label: "Lâmpada do farol",
				hint: "Irene ergue a lente sobre o parapeito. Um passo em falso e o vidro cai. Ainda dá para conversar.",
				skill: "Persuasão",
				difficulty: 14,
				radius_cells: 2.6,
				title: "A lente sobre o mar",
				body: "Irene baixa a lente. “Brandt disse que o barco viria vazio. Quarenta pessoas? Ele mentiu para mim também.” Ela entrega a lista de pagamentos e aceita ficar até o porto ouvir a história. O farol pode ser aceso.",
			},
		},
	});
}

export const FAROL_ADVENTURE: StudioAdventurePack = {
	heroes: FAROL_HEROES,
	format: "arkhiveon-aventura",
	version: 1,
	id: "farol-da-mare-morta",
	title: "O Farol da Maré Morta",
	hook: "O faroleiro apagou a luz de propósito, e um navio com quarenta pessoas chega esta noite. Há um segundo sinal aceso, perto das pedras.",
	language: "pt-BR",
	environment: "Porto, caverna e farol",
	levels: "1 a 3",
	players: "3 a 5",
	minutes: [30, 45],
	authors: ["Arkhiveon"],
	license: "Conteúdo original do Arkhiveon",
	guide: [
		{
			title: "A verdade da história",
			text: "Irene acende uma lanterna falsa na boca das galerias para jogar a Boa Hora contra as pedras. Osório Brandt, dono do armazém, paga por isso para receber o seguro. Abel apagou o farol porque, com dois sinais iguais, o piloto escolheria errado. O grupo decide entre salvar o navio já ou prender os culpados primeiro.",
		},
		{
			title: "Cais da Maré Morta",
			text: "Comece no píer, na chuva, com Tessa acenando. A vela dobrada guarda o bilhete (Investigação CD 11). Se o teste falhar, Bento conta o que viu e a história segue. O livro do despachante, no armazém, liga Brandt ao seguro (CD 13). Permita nova tentativa se o grupo mudar de abordagem. Conversas com CD 1 não precisam de dado.",
		},
		{
			title: "Estalagem do Anzol",
			text: "Quitéria quer o farol aceso a qualquer custo, porque o filho dela pilota o navio. Brandt quer que todos esperem. O baú de Abel guarda a lente sobressalente e explica por que ele apagou a luz. Entregue as cartas a um jogador ou ao grupo, como preferir.",
		},
		{
			title: "Galerias inundadas",
			text: "Ao norte, uma passarela estreita sobre a água. Ao sul, um caminho largo com uma armadilha (Percepção CD 12, 4 de dano). As duas rotas chegam ao fogareiro, guardado pelo vigia e pela aranha. É ali que o “Sinal falso” brilha, e o grupo pode apagá-lo. Pedras fora do lugar escondem o depósito dos contrabandistas. Quem passar em silêncio pela passarela encontra o vigia de costas.",
		},
		{
			title: "Farol da Maré Morta",
			text: "Abel espera na casa. Na torre, Irene e um marujo seguram a lente. Os pilares dão cobertura. Persuasão CD 14 encerra o confronto sem luta, e a conversa fica mais fácil se o grupo mostrar o bilhete ou o recibo de Brandt (CD 10). Se a conversa falhar, ela chama o marujo. Se a lente quebrar na briga, a sobressalente do baú serve. Revele os dois tokens se houver combate. A “Luz do farol” começa apagada. Acenda quando o grupo decidir.",
		},
		{
			title: "Desfechos",
			text: "Farol aceso com o sinal falso ainda vivo: o piloto adivinha, o navio raspa nas pedras, todos sobrevivem e a carga se perde. Sinal falso apagado primeiro: a Boa Hora entra em segurança. Se Irene foi convencida ou vencida, os culpados respondem diante do porto inteiro. Senão, ela foge e pode voltar noutra aventura. Se a meia-noite chegar sem decisão, Abel acende o farol sozinho. Quitéria paga 60 PO ao grupo.",
		},
	],
	story: {
		secretDoors: [
			{ mapId: GALERIAS, cell: [10, 24], foundBy: "Pedras fora do lugar" },
		],
		setbacks: [
			{
				label: "Lâmpada do farol",
				text: "Irene recua com a lente contra o peito e assobia para o marujo. “Vocês também vieram me comprar.” A conversa acabou. Vença os dois ou acenda a luz e deixe que ela fuja.",
			},
		],
		truces: ["Lâmpada do farol"],
		endings: [
			{
				id: "porto-inteiro",
				title: "O porto inteiro viu",
				text: "Com o sinal falso apagado, só uma luz chama a Boa Hora. Ela entra devagar, de casco inteiro, e quarenta pessoas descem no píer na chuva.\n\nIrene desce a trilha com vocês e lê em voz alta a lista de pagamentos. O nome de Brandt aparece três vezes. Quando ele procura a porta da estalagem, Quitéria já passou a tranca.\n\nAbel volta a dormir. A conta do jantar, naquela noite, ninguém deixa vocês pagarem.",
				when: {
					lit: ["Luz do farol"],
					unlit: ["Sinal falso"],
					found: ["Lâmpada do farol"],
				},
			},
			{
				id: "luz-tomada",
				title: "A luz tomada de volta",
				text: "A luz gira sobre o mar e nenhuma outra responde. A Boa Hora encontra o canal e encosta em segurança.\n\nIrene é levada ao cais de mãos atadas. Não diz quem pagou, mas traz no bolso a lista de pagamentos, e o porto sabe ler. Brandt é encontrado no armazém, raspando a mesma linha do livro.\n\nAbel põe a lente no lugar e pergunta, baixinho, se precisava ser assim.",
				when: {
					lit: ["Luz do farol"],
					unlit: ["Sinal falso"],
					defeated: ["Irene, a sinaleira"],
				},
			},
			{
				id: "barco-seguro",
				title: "Um barco a salvo, um bote a menos",
				text: "A Boa Hora vê uma única luz e entra em segurança. Quitéria abraça o filho antes que ele largue o leme.\n\nNo meio da festa, alguém nota que falta um bote no píer leste. Irene se foi no escuro, e Brandt jura que nunca ouviu esse nome. Vocês salvaram quarenta pessoas. A história dos dois ainda não terminou.",
				when: { lit: ["Luz do farol"], unlit: ["Sinal falso"] },
			},
			{
				id: "duas-luzes",
				title: "Duas luzes iguais",
				text: "O farol acende, mas nas galerias a outra luz continua a piscar no mesmo ritmo. O piloto tem de adivinhar, e quase acerta.\n\nA Boa Hora raspa nas pedras. O porto inteiro entra na água até a cintura, e todos chegam à praia, tremendo e vivos. Os remédios e o sal ficam com o mar, e o seguro de Brandt será pago.\n\nAbel conta as pessoas duas vezes. “Da próxima”, ele diz, “apaguem a outra primeiro.”",
				when: { lit: ["Luz do farol"] },
			},
		],
	},
	maps: () => [cais(), estalagem(), galerias(), torre()],
	lesson: [
		{
			id: "andar",
			title: "Suba o píer",
			text: "Toque no chão para andar. A Batedora desvia sozinha do que estiver no caminho.",
			goal: { kind: "walk", at: [12.5, 16.5] },
		},
		{
			id: "conversar",
			title: "Fale com Tessa",
			text: "Ela acena no cais. Toque nela, e a Batedora vai até lá ouvir o recado.",
			goal: { kind: "discovery", label: "Falar com Tessa" },
		},
		{
			id: "investigar",
			title: "Investigue a vela dobrada",
			text: "Role o dado na tela ou digite o total do seu dado de verdade. Falhar não encerra a busca.",
			goal: { kind: "discovery", label: "Vela dobrada" },
		},
		{
			id: "atravessar",
			title: "Entre na estalagem",
			text: "Toque na passagem para ir até ela e toque de novo para atravessar.",
			goal: { kind: "passage", id: "cais-estalagem" },
		},
	],
};
