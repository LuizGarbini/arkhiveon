import { prepareStudioMapTable } from "./studio-map-table";
import type { StudioMap } from "./studio-model";
import { resolveStudioPassage } from "./studio-passage-destination";

/** Os mapas de uma partida na mesa de teste, preparados só quando visitados. */
export function prepareTableSession(
	map: StudioMap,
	activeMaps: readonly StudioMap[],
) {
	const maps = new Map(activeMaps.map((map) => [map.id, map]));
	maps.set(map.id, map);
	const initial = prepareStudioMapTable(map).catch(() => null);
	return { maps, initial, prepared: new Map([[map.id, initial]]) };
}

export type StudioTableSession = ReturnType<typeof prepareTableSession>;

export async function crossTablePassage(
	session: StudioTableSession,
	from: string,
	id: string,
) {
	const origin = session.maps.get(from);
	const door = origin?.doors?.find((door) => door.id === id);
	const connection =
		origin && door
			? resolveStudioPassage(origin, door, [...session.maps.values()])
			: null;
	if (!connection) return null;
	const { destination, entrance } = connection;
	const cached = connection.changed
		? null
		: await session.prepared.get(destination.id);
	const next = cached ?? (await prepareStudioMapTable(destination));
	session.prepared.set(destination.id, Promise.resolve(next));
	session.maps.set(destination.id, destination);
	return {
		scene: next,
		point: { x: entrance.x * next.width, y: entrance.y * next.height },
	};
}
