import { FORJA_HEROES } from "@/lib/adventures/heroes";
import { drawAdventureMap } from "./studio-adventure-map";
import type { StudioAdventurePack } from "./studio-adventure-pack";
import type { StudioMap } from "./studio-model";

const MINA = "forja-mina";
const FORNALHA = "forja-fornalha";

function mina(): StudioMap {
	const map = drawAdventureMap(MINA, "Mina do Martelo Calado", [32, 24], {
		style: "cavern",
		seed: 51,
	});
	map.hollow([6, 17], 4.6, 4);
	map.fill([9, 14], [14, 16], "floor");
	map.hollow([17, 12], 5.4, 5);
	map.fill([20, 7], [25, 9], "floor");
	map.hollow([25.5, 7], 4.4, 4.2);
	map.fill([17, 16], [19, 20], "floor");
	map.hollow([19, 19.6], 4, 2.6);
	map.enclose();

	const bench = map.place("workbench", [13.8, 10], {
		size: 1.7,
		name: "Bancada da mestra Ilka",
	});
	map.place("iron-ingots", [20.6, 10.4], { size: 1.3 });
	map.place("coal-bucket", [15, 15], { size: 1 });
	const beam = map.place("woodpile", [22.4, 7.4], {
		size: 1.4,
		name: "Escora trincada",
	});
	map.place("rocks", [4, 19], { size: 1.4 });
	const crate = map.place("chest", [21, 19.6], {
		size: 1.2,
		name: "Caixa de ferramentas",
	});
	for (const spot of [
		[6, 13.5],
		[12, 13.4],
		[17, 7.4],
		[25, 3.4],
		[16, 19],
	] as const)
		map.effect("lantern", [spot], { intensity: 56 });

	return map.build({
		start: [6, 17],
		ambiencePreset: "cave",
		arrivalText:
			"Poeira de ferro no ar. O martelo bate na pedra e não faz som.",
		ambientLight: "dark",
		rockWalls: true,
		locationGroup: MINA,
		doors: [
			{
				id: "mina-fornalha",
				label: "Seguir o calor até a fornalha",
				point: map.at([27, 7]),
				target: { mapId: FORNALHA },
				playerVisible: true,
			},
		],
		cast: [
			{
				id: "forja-dorna",
				name: "Dorna, a aprendiz",
				side: "npc",
				visible: true,
				figure: "traveler",
				portrait: "erudita",
				hp: 9,
				point: map.at([8, 16]),
				talk: {
					kind: "letter",
					label: "Falar com Dorna",
					hint: "Ela segura um martelo que não faz som quando toca a pedra.",
					skill: "Conversa",
					difficulty: 1,
					radius_cells: 2.2,
					title: "O martelo mudo",
					body: "“A mestra Ilka desceu ontem para apagar a fornalha e não voltou. Desde então, nenhum martelo da vila faz som. Ela dizia que o fogo estava ouvindo.”",
				},
			},
		],
		objectDiscoveries: {
			[bench]: {
				kind: "letter",
				label: "Bancada da mestra Ilka",
				hint: "Riscos a giz cobrem a madeira, refeitos muitas vezes.",
				skill: "Investigação",
				difficulty: 11,
				radius_cells: 1.65,
				title: "Anotações de Ilka",
				body: "“O draco não guarda a fornalha. Ele guarda o som. Cada golpe que roubou está no fogo. Devolver a primeira nota basta: três batidas lentas na bigorna.”",
			},
			[beam]: {
				kind: "trap",
				label: "Escora trincada",
				hint: "Pó fino escorre do teto a cada passo.",
				skill: "Percepção",
				difficulty: 12,
				radius_cells: 2.2,
				title: "Escora firme de novo",
				body: "O grupo calça a escora com um lingote. O teto para de ranger e a passagem fica segura.",
				trap_consequence: "A escora cede e parte do teto desaba no corredor.",
				trap_damage: 3,
			},
			[crate]: {
				kind: "treasure",
				label: "Caixa de ferramentas",
				hint: "O trinco está quente.",
				skill: "Investigação",
				difficulty: 0,
				radius_cells: 1.65,
				title: "Ferramentas da mestra",
				body: "Entre limas e tenazes há um frasco com líquido azul que não esquenta.",
				reward_name: "Frasco de água-fria",
				reward_quantity: 1,
			},
		},
	});
}

function fornalha(): StudioMap {
	const map = drawAdventureMap(FORNALHA, "Fornalha que Escuta", [30, 24], {
		style: "cavern",
		seed: 88,
	});
	map.hollow([15, 11.5], 11.5, 8.6);
	map.fill([13, 19], [16, 21], "floor");
	map.enclose();
	map.effect(
		"lava",
		[
			[6.5, 8],
			[9.5, 6.4],
			[12, 7.6],
			[12.4, 10.4],
			[10, 12.2],
			[7, 11],
		],
		{ intensity: 72, speed: 34, name: "Poça de lava" },
	);
	map.effect(
		"embers",
		[
			[5, 5],
			[25, 5],
			[25, 17],
			[5, 17],
		],
		{ intensity: 34, speed: 30, name: "Fagulhas" },
	);
	map.place("blacksmith-forge", [18.5, 5.4], { size: 2.4 });
	const anvil = map.place("anvil", [17.5, 9.4], {
		size: 1.5,
		name: "Bigorna da primeira nota",
	});
	map.place("iron-ingots", [22.6, 8.4], { size: 1.3 });
	map.place("hot-basalt", [9.6, 15.2], { size: 1.6 });
	map.place("pumice-pile", [21.8, 15], { size: 1.5 });
	map.place("pillar", [13.6, 14.6], { size: 1.3 });
	for (const spot of [
		[14.5, 3.4],
		[24.6, 10.6],
		[12, 18.6],
	] as const)
		map.effect("lantern", [spot], { intensity: 58 });

	return map.build({
		start: [14.5, 19],
		ambiencePreset: "tension",
		arrivalText: "O calor encosta no rosto. Algo respira junto da fornalha.",
		ambientLight: "dim",
		rockWalls: true,
		locationGroup: MINA,
		doors: [
			{
				id: "fornalha-mina",
				label: "Voltar à mina",
				point: map.at([14.5, 20]),
				target: { mapId: MINA },
				playerVisible: true,
			},
		],
		cast: [
			{
				id: "forja-ilka",
				name: "Mestra Ilka",
				side: "npc",
				visible: true,
				figure: "mystic",
				portrait: "cleriga",
				hp: 9,
				point: map.at([23, 12]),
				talk: {
					kind: "letter",
					label: "Falar com Ilka",
					hint: "Ela mexe a boca, mas nenhuma voz sai. Aponta para a bigorna.",
					skill: "Intuição",
					difficulty: 10,
					radius_cells: 2.2,
					title: "O que Ilka tenta dizer",
					body: "Três dedos erguidos, um de cada vez, bem devagar. Depois a palma aberta para o draco: sem armas.",
				},
			},
			{
				id: "forja-draco",
				name: "Draco de brasas",
				side: "enemy",
				figure: "drake",
				portrait: "dragao",
				hp: 22,
				point: map.at([16, 7]),
				combat: {
					armorClass: 14,
					weaponName: "Garras em brasa",
					damageType: "fire",
				},
			},
		],
		objectDiscoveries: {
			[anvil]: {
				kind: "letter",
				label: "Bigorna da primeira nota",
				hint: "O draco vira a cabeça quando alguém se aproxima do metal.",
				skill: "Atuação",
				difficulty: 13,
				radius_cells: 1.8,
				title: "A primeira nota",
				body: "O som volta de uma vez: o dos golpes, o das vozes, o dos sinos da vila. O draco deita a cabeça, satisfeito, e o fogo baixa até caber numa lanterna.",
			},
		},
	});
}

export const FORJA_ADVENTURE: StudioAdventurePack = {
	heroes: FORJA_HEROES,
	format: "arkhiveon-aventura",
	version: 1,
	id: "forja-que-escuta",
	title: "A Forja que Escuta",
	hook: "Nenhum martelo da vila faz mais som. A mestra ferreira desceu para descobrir o motivo e não voltou.",
	language: "pt-BR",
	environment: "Mina e forja subterrânea",
	levels: "1 a 3",
	players: "2 a 4",
	minutes: [15, 25],
	authors: ["Arkhiveon"],
	license: "Conteúdo original do Arkhiveon",
	guide: [
		{
			title: "A verdade da história",
			text: "Um draco jovem aprendeu a guardar sons no fogo da fornalha. Ele não é cruel. Só quer ouvir. Devolver a primeira nota, com três batidas lentas na bigorna, encerra o feitiço sem luta.",
		},
		{
			title: "Mina do Martelo Calado",
			text: "Dorna espera na entrada. A bancada explica a solução (Investigação CD 11). Uma escora trincada ameaça cair no corredor da fornalha (Percepção CD 12, 3 de dano). Se o grupo não ler as anotações, Ilka ainda pode mostrar o caminho por gestos.",
		},
		{
			title: "Fornalha que Escuta",
			text: "O draco observa e só ataca quem se aproxima com arma na mão. A bigorna pede Atuação CD 13. O pilar e a pedra-pomes dão cobertura. Revele o draco quando o grupo entrar no salão.",
		},
		{
			title: "Desfecho",
			text: "Com a nota devolvida, o draco aceita uma lanterna como casa e pode virar aliado. Se for vencido, o som volta aos poucos e Ilka lamenta a perda. A vila paga 30 PO ou forja uma arma simples para cada um.",
		},
	],
	story: {
		setbacks: [
			{
				label: "Bigorna da primeira nota",
				text: "As batidas saem depressa demais. O draco abre as asas e o fogo sobe atrás dele. Ele não vai ouvir de novo enquanto houver medo na sala.",
			},
		],
		truces: ["Bigorna da primeira nota"],
		endings: [
			{
				id: "primeira-nota",
				title: "A vila volta a soar",
				text: "Na subida, vocês ouvem antes de ver: um martelo, depois outro, depois todos. Alguém bate numa panela só para ter certeza.\n\nO draco viaja dentro de uma lanterna, com os olhos semicerrados, e escuta cada passo. Ilka ri alto pela primeira vez em dois dias e pendura a lanterna acima da bigorna. “Aprendiz nova”, ela diz a Dorna. “Essa presta atenção.”",
				when: { found: ["Bigorna da primeira nota"] },
			},
			{
				id: "brasas-frias",
				title: "O som volta aos poucos",
				text: "O fogo baixa com o draco. No caminho de volta, o primeiro som é o dos próprios passos. Os martelos só voltam ao amanhecer, um de cada vez.\n\nIlka guarda uma escama morna no avental. “Ele só queria ouvir”, ela diz. A vila paga o combinado e agradece. Ela demora um pouco mais para falar com vocês.",
				when: { defeated: ["Draco de brasas"] },
			},
		],
	},
	maps: () => [mina(), fornalha()],
};
