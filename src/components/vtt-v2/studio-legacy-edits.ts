import {
	createDungeonDraft,
	DUNGEON_ROOM_COUNTS,
	type DungeonTheme,
} from "./studio-dungeon";
import type { MapFinish } from "./studio-finish";
import type { MapProp, StudioMap } from "./studio-model";

type Item = Pick<MapProp, "id" | "preserveFurnishing">;
type Place = { x: number; y: number; details: readonly number[] };

function placesOf(map: StudioMap, origin: MapFinish["origin"]) {
	const at = ({ x, y }: { x: number; y: number }) => ({
		x: x * map.width - (origin?.col ?? 0),
		y: y * map.height - (origin?.row ?? 0),
	});
	return new Map<string, Place>([
		...map.props.map(({ id, point, size, angle }) => {
			return [id, { ...at(point), details: [size, angle] }] as const;
		}),
		...map.effects.map(({ id, points, intensity, speed }) => {
			return [id, { ...at(points[0]), details: [intensity, speed] }] as const;
		}),
	]);
}

const samePlace = (a: Place, b: Place) =>
	Math.abs(a.x - b.x) < 0.001 &&
	Math.abs(a.y - b.y) < 0.001 &&
	a.details.every((value, index) => Math.abs(value - b.details[index]) < 0.001);

/**
 * Templo, gruta e forja salvos antes da rearrumação não marcavam a peça que a
 * pessoa moveu ou girou. A semente refaz a planta original, e a diferença
 * mostra o que é ajuste dela.
 */
export function markLegacyEdits(map: StudioMap): StudioMap {
	const legacy = (item: Item) =>
		!item.preserveFurnishing && /^(temple|cavern|volcano)-/.test(item.id);
	const first = [...map.props, ...map.effects].find(legacy);
	const seed = map.finish?.seed;
	if (!first || seed === undefined) return map;
	const theme = first.id.split("-")[0] as DungeonTheme;
	const places = placesOf(map, map.finish?.origin);
	const [best] = DUNGEON_ROOM_COUNTS.map((count) => {
		const original = placesOf(
			createDungeonDraft(theme, count, seed),
			undefined,
		);
		const shared = [...places].filter(([id]) => original.has(id));
		const same = shared.filter(([id, place]) => {
			const other = original.get(id);
			return other && samePlace(place, other);
		});
		return { original, shared: shared.length, same: same.length };
	}).sort((a, b) => b.same - a.same);
	// Com outra semente no acabamento, a planta refeita não serve de comparação.
	if (best.same * 2 < best.shared) return map;
	const mark = <T extends Item>(item: T): T => {
		const place = places.get(item.id);
		const original = best.original.get(item.id);
		return legacy(item) && place && original && !samePlace(place, original)
			? { ...item, preserveFurnishing: true }
			: item;
	};
	const props = map.props.map(mark);
	const effects = map.effects.map(mark);
	const changed =
		props.some((item, index) => item !== map.props[index]) ||
		effects.some((item, index) => item !== map.effects[index]);
	return changed ? { ...map, props, effects } : map;
}
