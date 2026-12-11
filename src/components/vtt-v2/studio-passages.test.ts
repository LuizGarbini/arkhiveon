import { expect, it } from "vitest";
import { createCryptLevels } from "./studio-dungeon";
import { resizeStudioMap } from "./studio-model";
import {
	positionStudioPassage,
	studioPassagesWithProp,
} from "./studio-passages";

function landing() {
	const [map] = createCryptLevels(4, 159, ["upper", "lower"]);
	const door = map.doors?.[0];
	const prop = map.props.find(({ asset }) => asset === "stone-stair");
	if (!door || !prop) throw new Error("A cripta não tem escada");
	return { map, door, prop };
}

it("move o acesso junto da escada e mantém o destino original", () => {
	const { map, door, prop } = landing();
	const point = { x: prop.point.x - 0.01, y: prop.point.y - 0.02 };
	const [updated] = studioPassagesWithProp(map, prop, { ...prop, point }) ?? [];
	expect(updated.target).toEqual(door.target);
	expect(updated.point.x).toBeCloseTo(door.point.x - 0.01);
	expect(updated.point.y).toBeCloseTo(door.point.y - 0.02);
});

it("gira e escala a chegada em casas do mapa, inclusive após ampliar o cenário", () => {
	const { map, prop } = landing();
	const enlarged = resizeStudioMap(map, map.width + 8, map.height + 4, {
		col: 4,
		row: 3,
	});
	if (!enlarged) throw new Error("A cripta não pôde ser ampliada");
	const projected = enlarged.props.find(({ id }) => id === prop.id);
	if (!projected) throw new Error("A escada sumiu da cripta");
	const [updated] =
		studioPassagesWithProp(enlarged, projected, {
			...projected,
			angle: projected.angle + 90,
			size: projected.size * 2,
		}) ?? [];
	expect((projected.point.x - updated.point.x) * enlarged.width).toBeCloseTo(
		3.1,
	);
	expect(updated.point.y).toBeCloseTo(projected.point.y);
});

it("reconhece criptas antigas e mantém um acesso que foi reposicionado manualmente", () => {
	const { map, door, prop } = landing();
	const { anchor: _oldAnchor, ...legacy } = door;
	const legacyMap = { ...map, doors: [legacy] };
	const moved = { ...prop, point: { x: 0.5, y: 0.5 } };
	const [linked] = studioPassagesWithProp(legacyMap, prop, moved) ?? [];
	expect(linked.anchor?.propId).toBe(prop.id);
	const manual = positionStudioPassage(legacyMap, door.id, { x: 0.2, y: 0.2 });
	expect(studioPassagesWithProp(manual, prop, moved)).toEqual(manual.doors);
	expect(studioPassagesWithProp(map, prop, null)).toEqual([
		{ ...door, anchor: null },
	]);
});
