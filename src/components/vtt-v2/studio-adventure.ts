import {
	createCryptTable,
	createTavernTable,
	type StudioTableScene,
} from "./studio-table-model";

export const STUDIO_ADVENTURE_NAME = "O Sino sob a Água";
export const STUDIO_ADVENTURE_HOOK =
	"Uma entrega sumiu no cais. O último bilhete leva à despensa da estalagem, onde o chão vibra cada vez que o sino toca.";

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
