import type { AssetId } from "./studio-assets";
import type { StudioMap } from "./studio-model";
import { type FloorPoint, keyOf, type StudioRoom } from "./studio-room-space";

const slotPattern =
	/^furnished-(\d+)-(\d+)-(\d+)-(\d+)-(object|light)-(\d+)(?:-replacement)?$/;
// Templo, gruta e forja usavam ids próprios. Mapas salvos e códigos antigos
// ainda os trazem.
const themedPattern =
	/^(?:temple|cavern|volcano)-(?:object|light|prop|effect)-\d+$/;

export function isGeneratedFurnishing(id: string) {
	return slotPattern.test(id) || themedPattern.test(id);
}

export const furnishingPrefix = (room: StudioRoom) =>
	`furnished-${room.left}-${room.top}-${room.right}-${room.bottom}`;

/** O número do lugar que a peça ocupa na lista de móveis da sala. */
export function furnishingSlot(id: string, kind: "object" | "light") {
	const match = slotPattern.exec(id);
	return match?.[5] === kind ? Number(match[6]) : undefined;
}

export function isInStudioRoom(
	map: Pick<StudioMap, "width" | "height">,
	room: StudioRoom,
	{ x, y }: FloorPoint,
) {
	return room.inside.has(
		keyOf({ col: Math.floor(x * map.width), row: Math.floor(y * map.height) }),
	);
}

/** Peças de pistas, passagens e descobertas, que o gerador nunca troca. */
export function linkedFurnishingIds(map: StudioMap) {
	return new Set([
		...(map.doors ?? []).map(({ anchor }) => anchor?.propId),
		map.generatedClue?.propId,
		...Object.keys(map.objectDiscoveries ?? {}),
		map.generatedEncounter?.cluePropId,
	]);
}

/** Uma peça levada para fora da sala de origem já tinha liberado o lugar dela:
 * apagá-la depois não diz nada sobre nenhuma das duas salas. */
function leftItsRoom(
	map: StudioMap,
	{ id, preserveFurnishing }: { id: string; preserveFurnishing?: true },
	point: FloorPoint,
) {
	const bounds = slotPattern.exec(id)?.slice(1, 5).map(Number);
	if (!preserveFurnishing || !bounds) return false;
	const [left, top, right, bottom] = bounds;
	const inside = (col: number, row: number) =>
		col >= left && col < right + 1 && row >= top && row < bottom + 1;
	const x = point.x * map.width;
	const y = point.y * map.height;
	// O mapa pode ter crescido para a esquerda ou para cima depois da mobília.
	const origin = map.finish?.origin;
	return !(inside(x, y) || (origin && inside(x - origin.col, y - origin.row)));
}

/** Tira uma peça do mapa. Se foi o gerador que a criou, anota a remoção para
 * ela não voltar quando a sala for rearrumada. */
export function removeStudioItem(map: StudioMap, id: string): StudioMap {
	const prop = map.props.find((item) => item.id === id);
	const effect = map.effects.find((item) => item.id === id);
	const point = prop?.point ?? effect?.points[0];
	const asset =
		prop?.asset ?? (effect?.kind === "lantern" ? "lantern" : undefined);
	const item = prop ?? effect;
	const remember =
		item &&
		asset &&
		point &&
		isGeneratedFurnishing(id) &&
		!leftItsRoom(map, item, point);
	return {
		...map,
		props: map.props.filter((other) => other.id !== id),
		effects: map.effects.filter((other) => other.id !== id),
		...(remember && {
			removedFurnishings: [
				...(map.removedFurnishings ?? []),
				{ id, asset, point },
			],
		}),
	};
}

export function removedFurnishings(map: StudioMap, room: StudioRoom) {
	return (map.removedFurnishings ?? []).filter(({ point }) =>
		isInStudioRoom(map, room, point),
	);
}

/** Esquece o que foi apagado na sala, para a próxima arrumação repor tudo. */
export function forgetRemovedFurnishings(
	map: StudioMap,
	room: StudioRoom,
): StudioMap {
	const removed = removedFurnishings(map, room);
	if (!removed.length) return map;
	const rest = map.removedFurnishings?.filter(
		(record) => !removed.includes(record),
	);
	return { ...map, removedFurnishings: rest?.length ? rest : undefined };
}

/**
 * Os lugares da lista que devem ficar vazios: o que a pessoa apagou e o que já
 * está na sala com um id antigo, que não diz o número do lugar. O mesmo lugar
 * tem preferência; depois, o último lugar em uso com o mesmo tipo de peça.
 */
export function closedFurnishingSlots(
	map: StudioMap,
	room: StudioRoom,
	kind: "object" | "light",
	assets: readonly (AssetId | "lantern")[],
	inUse: (index: number) => boolean = () => true,
) {
	const closed = new Set<number>();
	const loose: string[] = [];
	for (const { id, asset } of removedFurnishings(map, room)) {
		if ((asset === "lantern") !== (kind === "light")) continue;
		const slot = furnishingSlot(id, kind);
		if (slot !== undefined && assets[slot] === asset && !closed.has(slot))
			closed.add(slot);
		else loose.push(asset);
	}
	if (kind === "object")
		for (const { id, asset, point } of map.props)
			if (themedPattern.test(id) && isInStudioRoom(map, room, point))
				loose.push(asset);
	for (const asset of loose) {
		let slot = assets.length - 1;
		while (
			slot >= 0 &&
			(assets[slot] !== asset || closed.has(slot) || !inUse(slot))
		)
			slot--;
		if (slot >= 0) closed.add(slot);
	}
	return closed;
}

/** O id do móvel novo de um lugar, ou `null` quando o lugar já tem dono. */
export function furnishingSlotId(
	map: StudioMap,
	room: StudioRoom,
	index: number,
	asset: AssetId,
) {
	const slotId = `${furnishingPrefix(room)}-object-${index}`;
	const existing = map.props.find(({ id }) => id === slotId);
	if (!existing) return slotId;
	// Uma peça mantida guarda o próprio id. O móvel novo usa outro quando ela é
	// de outro tipo ou foi levada para fora da sala.
	const keptElsewhere =
		(existing.preserveFurnishing || linkedFurnishingIds(map).has(slotId)) &&
		(existing.asset !== asset || !isInStudioRoom(map, room, existing.point));
	const id = `${slotId}-replacement`;
	return keptElsewhere && !map.props.some((prop) => prop.id === id) ? id : null;
}
