import {
	createCryptTable,
	createTavernTable,
	type StudioTableScene,
} from "./studio-table-model";

export const STUDIO_ADVENTURE_NAME = "O Sino sob a Água";
export const STUDIO_ADVENTURE_HOOK =
	"Uma entrega sumiu no cais. O último bilhete leva à despensa da estalagem, onde o chão vibra cada vez que o sino toca.";

export const STUDIO_ADVENTURE_GUIDE = [
	{
		title: "Abertura",
		text: "O estivador Nilo pede ao grupo que recupere uma caixa de bronze da última entrega. Ela foi levada à Estalagem da Lanterna Baixa. Ao entrar, descreva a lareira acesa e os copos vibrando ao toque de um sino distante.",
	},
	{
		title: "Estalagem da Lanterna Baixa",
		text: "O Capanga do Cais tenta comprar o silêncio do grupo. A Sentinela protege a despensa. Revele os dois tokens se houver confronto. No baú, Percepção CD 11 revela o bilhete que indica o alçapão. Se ninguém encontrar a carta, deixe o grupo ouvir a Sentinela arrastando os barris para abrir o acesso.",
	},
	{
		title: "Cripta de Salmoura",
		text: "O grupo chega ao vestíbulo. Do outro lado do portão, o Guardião protege a caixa e a Acólita mantém o sino tocando. Investigação CD 12 no sarcófago revela o nome do Guardião. Se o salão já estiver em combate, o grupo ainda pode falar com ele.",
	},
	{
		title: "Desfecho",
		text: "Ao ouvir o nome Aurel, o Guardião reconhece o próprio juramento e deixa o grupo levar a caixa. A Acólita pode fugir pela galeria ou se render. Se o grupo vencer pela força, a caixa fica junto do sino. De volta ao cais, Nilo paga 20 PO ao grupo e conta de quem era o lacre, se quiserem continuar a história.",
	},
] as const;

export function createStudioAdventure() {
	const tavern = createTavernTable();
	const crypt = createCryptTable();
	const chapters = [
		{
			...tavern,
			studioMapId: "sino-estalagem",
			passages: [
				{
					id: "alcapao",
					label: "Descer pelo alçapão",
					point: { x: 19.1 * tavern.cell, y: 6.4 * tavern.cell },
				},
			],
		},
		{
			...crypt,
			studioMapId: "sino-cripta",
			passages: [
				{
					id: "escada",
					label: "Subir para a despensa",
					point: { x: 4.5 * crypt.cell, y: 8 * crypt.cell },
				},
			],
		},
	] satisfies [StudioTableScene, StudioTableScene];
	return chapters;
}
