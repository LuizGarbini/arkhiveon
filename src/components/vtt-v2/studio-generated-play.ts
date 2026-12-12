import type {
	SceneDiscoveryContent,
	SceneDiscoveryDraft,
} from "@/lib/vtt/discovery-sync";
import type { StudioDraftEnemy, StudioDraftPlay } from "@/lib/vtt/studio-draft";
import { STUDIO_DISCOVERY_REACH } from "./studio-discovery";
import { isStudioRoomFloor, type StudioMap, tileAt } from "./studio-model";

type ClueContent = Omit<SceneDiscoveryContent, "radius_cells">;

export const cryptDescentClue = {
	asset: "holy-basin",
	content: {
		kind: "letter",
		label: "Pia do vestíbulo",
		hint: "A água escura esconde letras gravadas no fundo da pia.",
		skill: "Percepção",
		difficulty: 10,
		title: "Vigília do ossuário",
		body: "A escada atrás do santuário desce ao ossuário. Os vigias de baixo juraram guardar o selo mesmo depois da morte. Quem quiser entender o juramento deve procurar os nomes gravados no verso do altar inferior.",
	},
} as const satisfies { asset: string; content: ClueContent };

const preparedContent = {
	keep: {
		clueAsset: "chest",
		clue: {
			kind: "treasure",
			label: "Baú do capitão",
			hint: "O lacre militar foi cortado e selado outra vez.",
			skill: "Investigação",
			difficulty: 12,
			title: "Ordem de retirada",
			body: "A guarnição deve deixar o posto ao terceiro toque. Quem trouxer o selo de bronze deve ser recebido sem perguntas.",
			reward_name: "Selo de bronze da guarnição",
			reward_quantity: 1,
		},
		enemies: [
			{
				name: "Vigia do posto",
				figure: "guard",
				hp: 11,
				combat: { armorClass: 13, weaponName: "Lança", damageType: "piercing" },
			},
			{
				name: "Sargento da guarnição",
				figure: "guard",
				hp: 18,
				combat: {
					armorClass: 15,
					weaponName: "Espada",
					damageType: "slashing",
				},
			},
		],
	},
	crypt: {
		clueAsset: "altar",
		clue: {
			kind: "letter",
			label: "Inscrição do altar",
			hint: "Há nomes raspados no verso da pedra.",
			skill: "Investigação",
			difficulty: 12,
			title: "O último juramento",
			body: "A guarda do selo só termina quando alguém pronuncia os nomes esquecidos. O último nome, Erva, foi gravado mais fundo que os outros.",
		},
		enemies: [
			{
				name: "Sentinela do selo",
				figure: "guard",
				hp: 14,
				combat: {
					armorClass: 13,
					weaponName: "Lâmina antiga",
					damageType: "slashing",
				},
			},
			{
				name: "Acólita do juramento",
				figure: "mystic",
				hp: 9,
				combat: {
					armorClass: 11,
					weaponName: "Cajado",
					damageType: "bludgeoning",
				},
			},
		],
	},
} as const satisfies Record<
	"keep" | "crypt",
	{
		clueAsset: string;
		clue: ClueContent;
		enemies: readonly Omit<StudioDraftEnemy, "id" | "point">[];
	}
>;

export function studioEncounterClueAsset(theme: "keep" | "crypt") {
	return preparedContent[theme].clueAsset;
}

export function isStudioEnemySpace(map: StudioMap, point: StudioMap["token"]) {
	if (point.x < 0 || point.x >= 1 || point.y < 0 || point.y >= 1) return false;
	const cell = tileAt(point, map);
	if (!isStudioRoomFloor(map.tiles[`${cell.col},${cell.row}`])) return false;
	const overlaps = (other: StudioMap["token"], radius: number) =>
		Math.abs(point.x - other.x) * map.width < radius &&
		Math.abs(point.y - other.y) * map.height < radius;
	return (
		!overlaps(map.token, 0.5) &&
		!map.doors?.some((door) => overlaps(door.point, 0.5)) &&
		(!map.layers.objects ||
			!map.props.some(
				(prop) =>
					prop.visible &&
					prop.layer === "objects" &&
					overlaps(prop.point, 0.5 + prop.size / 2),
			))
	);
}

export function studioGeneratedClueObject(map: StudioMap) {
	const encounter = map.generatedEncounter;
	const generated =
		map.generatedClue?.kind === "crypt-descent" ? map.generatedClue : undefined;
	const source = encounter ? preparedContent[encounter.theme] : undefined;
	const propId = generated?.propId ?? encounter?.cluePropId;
	const asset = generated ? cryptDescentClue.asset : source?.clueAsset;
	const content = generated ? cryptDescentClue.content : source?.clue;
	if (!propId || !content) return undefined;

	const prop = map.props.find(
		({ id, asset: kind }) => id === propId && kind === asset,
	);
	if (!prop) return undefined;
	const override = map.generatedClueOverride;
	const fields: SceneDiscoveryContent = {
		...content,
		radius_cells: STUDIO_DISCOVERY_REACH,
		...(override?.propId === prop.id && override.content),
	};
	return { prop, fields };
}

export function studioGeneratedClue(map: StudioMap) {
	if (!map.layers.ground || !map.layers.objects) return undefined;
	const clue = studioGeneratedClueObject(map);
	if (!clue) return undefined;
	const { prop, fields } = clue;
	if (!prop.visible || prop.audience !== "everyone" || prop.layer !== "objects")
		return undefined;
	const cell = tileAt(prop.point, map);
	return isStudioRoomFloor(map.tiles[`${cell.col},${cell.row}`])
		? { ...fields, point: prop.point }
		: undefined;
}

export function studioGeneratedEnemies(map: StudioMap) {
	const encounter = map.generatedEncounter;
	if (!encounter || !map.layers.ground) return [];
	return preparedContent[encounter.theme].enemies.flatMap((enemy, index) => {
		const point = encounter.enemyPoints[index];
		return point && isStudioEnemySpace(map, point)
			? [{ ...enemy, point, id: `generated-enemy-${index}` }]
			: [];
	});
}

export function prepareStudioGeneratedPlay(
	map: StudioMap,
	sceneId: string,
): StudioDraftPlay | undefined {
	const clue = studioGeneratedClue(map);
	const discoveries: SceneDiscoveryDraft[] = [];
	if (clue) {
		const { point, ...fields } = clue;
		discoveries.push({
			...fields,
			id: crypto.randomUUID(),
			scene_id: sceneId,
			x_ratio: point.x,
			y_ratio: point.y,
		});
	}
	const enemies = studioGeneratedEnemies(map).map((enemy) => ({
		...enemy,
		id: crypto.randomUUID(),
	}));
	return discoveries.length || enemies.length
		? { discoveries, enemies }
		: undefined;
}
