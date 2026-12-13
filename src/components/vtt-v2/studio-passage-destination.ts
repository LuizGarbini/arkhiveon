import { createCatalogMap, MAP_CATALOG } from "./map-catalog";
import { createHouseDraft } from "./studio-house";
import { createInnDraft } from "./studio-inn";
import { type MapDoor, type StudioMap, validStudioEntry } from "./studio-model";
import { createTempleDraft } from "./studio-temple";

export const STUDIO_INTERIORS = {
	house: { label: "Casa", build: createHouseDraft },
	inn: { label: "Estalagem", build: createInnDraft },
	temple: { label: "Templo", build: createTempleDraft },
} as const;
export type StudioInteriorKind = keyof typeof STUDIO_INTERIORS;

export function createStudioInterior(
	source: StudioMap,
	kind: StudioInteriorKind,
	name: string,
	playerVisible: boolean,
): StudioMap {
	const seed = crypto.getRandomValues(new Uint32Array(1))[0];
	const draft = STUDIO_INTERIORS[kind].build(4, seed);
	return {
		...draft,
		id: crypto.randomUUID(),
		name: name.trim() || draft.name,
		locationGroup: source.locationGroup ?? source.id,
		...(validStudioEntry(draft, draft.token) && { entryPoint: draft.token }),
		doors: [
			{
				id: crypto.randomUUID(),
				label: "Voltar para fora",
				point: draft.token,
				target: { mapId: source.id },
				playerVisible,
			},
		],
	};
}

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
