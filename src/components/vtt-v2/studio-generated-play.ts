import type {
	SceneDiscoveryContent,
	SceneDiscoveryDraft,
} from "@/lib/vtt/discovery-sync";
import type { StudioDraftEnemy, StudioDraftPlay } from "@/lib/vtt/studio-draft";
import { CREATURE_FIGURES, type CreatureFigure } from "@/lib/vtt/token-figure";
import { STUDIO_DISCOVERY_REACH } from "./studio-discovery";
import {
	type Cell,
	isStudioRoomFloor,
	type MapProp,
	type StudioCastMember,
	type StudioMap,
	tileAt,
	validStudioEntry,
} from "./studio-model";
import { findStudioRoom } from "./studio-room-furnishing";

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
	if (!(point.x >= 0 && point.x < 1 && point.y >= 0 && point.y < 1))
		return false;
	const cell = tileAt(point, map);
	if (!isStudioRoomFloor(map.tiles[`${cell.col},${cell.row}`])) return false;
	const overlaps = (other: StudioMap["token"], radius: number) =>
		Math.abs(point.x - other.x) * map.width < radius &&
		Math.abs(point.y - other.y) * map.height < radius;
	return (
		!overlaps(map.token, 0.5) &&
		(!map.entryPoint || !overlaps(map.entryPoint, 0.5)) &&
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

export function canPublishStudioDiscovery(map: StudioMap, prop: MapProp) {
	return (
		map.layers.ground &&
		map.layers.objects &&
		prop.visible &&
		prop.audience === "everyone" &&
		prop.layer === "objects" &&
		validStudioEntry(map, prop.point)
	);
}

export function studioGeneratedClue(map: StudioMap) {
	const clue = studioGeneratedClueObject(map);
	if (!clue || !canPublishStudioDiscovery(map, clue.prop)) return undefined;
	return { ...clue.fields, point: clue.prop.point };
}

type Room = NonNullable<ReturnType<typeof findStudioRoom>>;
type Point = StudioMap["token"];

function centerOf(map: StudioMap, { col, row }: Cell) {
	return { x: (col + 0.5) / map.width, y: (row + 0.5) / map.height };
}

function gridDistance(map: StudioMap, a: Point, b: Point) {
	return Math.hypot((a.x - b.x) * map.width, (a.y - b.y) * map.height);
}

function floorKey(map: StudioMap, point: Point) {
	const { col, row } = tileAt(point, map);
	return `${col},${row}`;
}

function freeRoomTiles(map: StudioMap, room: Room) {
	return room.cells.flatMap((cell) => {
		const point = centerOf(map, cell);
		return !room.entrances.has(floorKey(map, point)) &&
			isStudioEnemySpace(map, point)
			? [point]
			: [];
	});
}

export function initialStudioEncounterPoints(
	map: StudioMap,
	room: Room,
	center: Point,
	clue?: Point,
) {
	const entrances = room.cells
		.filter((cell) => room.entrances.has(`${cell.col},${cell.row}`))
		.map((cell) => centerOf(map, cell));
	const candidates = freeRoomTiles(map, room);
	const guardScore = (point: Point) =>
		entrances.length
			? Math.abs(
					Math.min(
						...entrances.map((entry) => gridDistance(map, point, entry)),
					) - 2,
				) +
				gridDistance(map, point, center) * 0.12
			: gridDistance(map, point, center);
	const [guard] = candidates.sort((a, b) => guardScore(a) - guardScore(b));
	if (!guard) return [];
	const remaining = candidates.filter((point) => point !== guard);
	const scoreSupport = (point: Point) =>
		gridDistance(map, point, clue ?? center) +
		Math.max(0, 2 - gridDistance(map, point, guard)) * 2;
	const [support] = remaining.sort((a, b) => scoreSupport(a) - scoreSupport(b));
	return support ? [guard, support] : [guard];
}

function roomAt(map: StudioMap, point: Point | undefined) {
	if (!point || !(point.x >= 0 && point.x < 1 && point.y >= 0 && point.y < 1))
		return null;
	return findStudioRoom(map, tileAt(point, map));
}

// Adversários originais de exemplo. O mesmo perfil alimenta a mesa de
// teste e a ficha independente que o mestre recebe na campanha.
const creatureStats = {
	wolf: {
		hp: 13,
		combat: {
			armorClass: 12,
			weaponName: "Mordida gélida",
			damageType: "cold",
		},
	},
	spider: {
		hp: 11,
		combat: {
			armorClass: 12,
			weaponName: "Presas venenosas",
			damageType: "poison",
		},
	},
	drake: {
		hp: 19,
		combat: {
			armorClass: 14,
			weaponName: "Garras em brasa",
			damageType: "fire",
		},
	},
} as const satisfies Record<
	CreatureFigure,
	Pick<StudioDraftEnemy, "hp" | "combat">
>;

export const encounterCreatures = CREATURE_FIGURES.map(({ id, label }) => ({
	name: label,
	figure: id,
	...creatureStats[id],
}));

export function changeStudioOpponent(
	map: StudioMap,
	index: number,
	figure: CreatureFigure | null,
): StudioMap {
	const encounter = map.generatedEncounter;
	if (
		!encounter ||
		!map.layers.ground ||
		!preparedContent[encounter.theme].enemies[index] ||
		!Number.isInteger(index)
	)
		return map;
	if ((encounter.creatures?.[index] ?? null) === figure) return map;
	const creatures = { ...encounter.creatures };
	if (figure) creatures[index] = figure;
	else delete creatures[index];
	return {
		...map,
		generatedEncounter: {
			...encounter,
			creatures: Object.keys(creatures).length ? creatures : undefined,
		},
	};
}

export function studioEncounterPositions(map: StudioMap) {
	const encounter = map.generatedEncounter;
	if (!encounter || !map.layers.ground) return [];
	const templates = preparedContent[encounter.theme].enemies;
	const occupied = new Set<string>();
	const slots = templates.map((original, index) => {
		const override = encounter.creatures?.[index];
		const creature = encounterCreatures.find(
			(entry) => entry.figure === override,
		);
		const enemy = creature ?? original;
		const saved = encounter.enemyPoints[index];
		const valid =
			saved &&
			isStudioEnemySpace(map, saved) &&
			!occupied.has(floorKey(map, saved));
		if (valid) occupied.add(floorKey(map, saved));
		return {
			...enemy,
			original,
			creature: creature?.figure,
			id: `generated-enemy-${index}`,
			index,
			saved,
			point: valid ? saved : undefined,
			relocated: false,
		};
	});
	if (slots.every(({ point }) => point)) return slots;

	const cluePoint = map.props.find(
		({ id }) => id === encounter.cluePropId,
	)?.point;
	const encounterRoom =
		roomAt(map, encounter.roomAnchor) ??
		roomAt(map, cluePoint) ??
		roomAt(map, slots.find(({ point }) => point)?.point);
	const encounterTiles = encounterRoom ? freeRoomTiles(map, encounterRoom) : [];
	return slots.map((slot) => {
		if (slot.point) return slot;
		const room = roomAt(map, slot.saved);
		const origin = slot.saved ?? encounter.roomAnchor ?? cluePoint ?? map.token;
		const available = (room ? freeRoomTiles(map, room) : encounterTiles).filter(
			(point) => !occupied.has(floorKey(map, point)),
		);
		const [point] = available.sort(
			(a, b) => gridDistance(map, a, origin) - gridDistance(map, b, origin),
		);
		if (point) occupied.add(floorKey(map, point));
		return { ...slot, point, relocated: Boolean(point) };
	});
}

export function positionStudioEncounterEnemy(
	map: StudioMap,
	index: number,
	target: Point,
) {
	const encounter = map.generatedEncounter;
	if (!encounter || !map.layers.ground) return null;
	const slots = studioEncounterPositions(map);
	if (!(target.x >= 0 && target.x < 1 && target.y >= 0 && target.y < 1))
		return null;
	const point = centerOf(map, tileAt(target, map));
	if (
		!slots[index] ||
		!isStudioEnemySpace(map, point) ||
		slots.some(
			(slot) =>
				slot.index !== index &&
				slot.point &&
				floorKey(map, slot.point) === floorKey(map, point),
		)
	)
		return null;
	const enemyPoints = slots.map((slot) =>
		slot.index === index ? point : (slot.saved ?? slot.point ?? map.token),
	);
	return { ...map, generatedEncounter: { ...encounter, enemyPoints } };
}

export function studioGeneratedEnemies(map: StudioMap) {
	const generated = studioEncounterPositions(map).flatMap(
		({ id, point, name, figure, hp, combat }) =>
			point ? [{ id, point, name, figure, hp, combat }] : [],
	);
	const cast = studioMapCast(map, "enemy").flatMap(
		({ id, point, name, figure, portrait, hp, combat }) =>
			combat ? [{ id, point, name, figure, portrait, hp, combat }] : [],
	);
	return [...generated, ...cast];
}

export function studioMapCast(map: StudioMap, side: StudioCastMember["side"]) {
	return map.layers.ground
		? (map.cast ?? []).filter(
				(member) => member.side === side && validStudioEntry(map, member.point),
			)
		: [];
}

export function studioMapDiscoveries(map: StudioMap) {
	const discoveries: {
		id: string;
		fields: SceneDiscoveryContent;
		point: Point;
		spoken?: boolean;
	}[] = [];
	const generated = studioGeneratedClueObject(map);
	if (generated && canPublishStudioDiscovery(map, generated.prop)) {
		discoveries.push({
			id: generated.prop.id,
			fields: generated.fields,
			point: generated.prop.point,
		});
	}
	if (map.objectDiscoveries) {
		for (const prop of map.props) {
			if (prop.id === generated?.prop.id) continue;
			const fields = map.objectDiscoveries[prop.id];
			if (fields && canPublishStudioDiscovery(map, prop)) {
				discoveries.push({ id: prop.id, fields, point: prop.point });
			}
		}
	}
	for (const { id, talk, point } of studioMapCast(map, "npc"))
		if (talk) discoveries.push({ id, fields: talk, point, spoken: true });
	return discoveries;
}

export function prepareStudioGeneratedPlay(
	map: StudioMap,
	sceneId: string,
): StudioDraftPlay | undefined {
	const discoveries: SceneDiscoveryDraft[] = studioMapDiscoveries(map).map(
		({ fields, point }) => ({
			...fields,
			id: crypto.randomUUID(),
			scene_id: sceneId,
			x_ratio: point.x,
			y_ratio: point.y,
		}),
	);
	const people = studioMapCast(map, "npc").map(
		({ name, point, figure, portrait, hp, combat, visible }) => ({
			name,
			point,
			figure,
			portrait,
			hp,
			combat,
			...(visible && { visible }),
		}),
	);
	const enemies = [...studioGeneratedEnemies(map), ...people].map((enemy) => ({
		...enemy,
		id: crypto.randomUUID(),
	}));
	return discoveries.length || enemies.length
		? { discoveries, enemies }
		: undefined;
}
