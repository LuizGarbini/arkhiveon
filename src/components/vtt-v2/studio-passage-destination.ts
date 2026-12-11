import { createCatalogMap, MAP_CATALOG } from "./map-catalog";
import type { MapDoor, StudioMap } from "./studio-model";

export function resolveStudioPassage(
	map: StudioMap,
	door: MapDoor,
	maps: readonly StudioMap[],
) {
	const { target } = door;
	const group = map.locationGroup ?? map.id;
	const existing =
		"mapId" in target
			? maps.find(({ id }) => id === target.mapId)
			: maps.find(
					(item) =>
						item.locationGroup === group && item.catalogId === target.template,
				);
	const entry =
		"template" in target
			? MAP_CATALOG.find(({ id }) => id === target.template)
			: undefined;
	const destination = existing ?? (entry && createCatalogMap(entry, group));
	if (!destination || destination.id === map.id) return null;

	const doors = destination.doors ?? [];
	const reciprocal = doors.find(({ target: back }) =>
		"mapId" in back
			? back.mapId === map.id
			: back.template === map.catalogId && destination.locationGroup === group,
	);
	if (reciprocal)
		return { destination, entrance: reciprocal.point, changed: !existing };

	const exit = !existing
		? doors.find(({ label }) => label.startsWith("Sair para "))
		: undefined;
	const back: MapDoor = {
		id: exit?.id ?? crypto.randomUUID(),
		label: `${exit ? "Sair" : "Voltar"} para ${map.name}`,
		point: exit?.point ?? destination.token,
		target: { mapId: map.id },
	};
	return {
		destination: {
			...destination,
			doors: exit
				? doors.map((item) => (item.id === exit.id ? back : item))
				: [...doors, back],
		},
		entrance: back.point,
		changed: true,
	};
}
