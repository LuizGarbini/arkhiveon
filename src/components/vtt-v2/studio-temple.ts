import { harborRandom } from "./harbor-layout";
import { EFFECTS } from "./scene-preview";
import { ASSETS, type AssetId } from "./studio-assets";
import type { DungeonRoomCount } from "./studio-dungeon";
import { defaultLayers, type StudioMap, type Tiles } from "./studio-model";

export function createTempleDraft(
	count: DungeonRoomCount,
	seed: number,
): StudioMap {
	const random = harborRandom(seed);
	const range = (limit: number) => Math.floor(random() * limit);
	const wing = 5 + range(3);
	const aisle = 11 + range(2) * 2;
	const leftWall = wing + 2;
	const rightWall = leftWall + aisle + 1;
	const axis = (leftWall + rightWall) / 2;
	const naveTop = 9;
	const chapelPairs = (count - 2) / 2;
	const chapelDepth = 6;
	const naveBottom = naveTop + chapelPairs * chapelDepth + 5;
	const width = rightWall + wing + 3;
	const height = naveBottom + 3;
	const tiles: Tiles = {};
	const apseHalfWidth = 4 + range(2);

	function room(left: number, top: number, right: number, bottom: number) {
		for (let row = top; row <= bottom; row++)
			for (let col = left; col <= right; col++)
				tiles[`${col},${row}`] =
					col === left || col === right || row === top || row === bottom
						? "wall"
						: "floor";
	}
	const point = (col: number, row: number) => ({
		x: (col + 0.5) / width,
		y: (row + 0.5) / height,
	});
	const map: StudioMap = {
		id: "temple-preview",
		name: "Templo da Primeira Luz",
		width,
		height,
		tiles,
		props: [],
		effects: [],
		finish: { style: "harbor", seed },
		layers: defaultLayers,
		grid: true,
		token: point(axis, naveBottom - 2),
	};

	function place(
		id: AssetId,
		col: number,
		row: number,
		size: number,
		angle = 0,
	) {
		const asset = ASSETS.find((item) => item.id === id);
		if (!asset) return;
		map.props.push({
			id: `temple-object-${map.props.length}`,
			asset: id,
			name: asset.name,
			point: point(col, row),
			size,
			angle,
			layer: "objects",
			audience: "everyone",
			visible: true,
		});
	}
	function lamp(col: number, row: number, intensity: number) {
		map.effects.push({
			id: `temple-light-${map.effects.length}`,
			name: EFFECTS.lantern.label,
			kind: "lantern",
			points: [point(col, row)],
			layer: EFFECTS.lantern.layer,
			audience: "everyone",
			visible: true,
			intensity,
			speed: 39,
		});
	}

	room(leftWall, naveTop, rightWall, naveBottom);
	room(axis - apseHalfWidth, 2, axis + apseHalfWidth, naveTop);
	tiles[`${axis},${naveTop}`] = "door";
	tiles[`${axis},${naveBottom}`] = "door";
	place("temple-mosaic", axis, naveTop + 3, 4.8);
	place("marble-shrine", axis, 4.5, 3.7);
	place("holy-basin", axis - 2.5, naveBottom - 2.2, 1.65, 180);
	for (const side of [-1, 1]) {
		lamp(axis + side * (apseHalfWidth - 1.55), 2.48, 67);
		place("pillar", axis + side * 3.25, naveTop + 2, 1.4);
		lamp(axis + side * 3, naveBottom - 0.48, 51);
		for (let row = naveTop + 6; row <= naveBottom - 4; row += 2)
			place("pew", axis + side * 3.15, row, 3.2);

		for (let index = 0; index < chapelPairs; index++) {
			const top = naveTop + 1 + index * chapelDepth;
			const bottom = top + chapelDepth;
			const outside = side === -1 ? 2 : width - 3;
			const inside = side === -1 ? leftWall : rightWall;
			room(Math.min(outside, inside), top, Math.max(outside, inside), bottom);
			tiles[`${inside},${top + 2 + range(2)}`] = "door";
			const shrine = (index + (side === -1 ? 0 : 1)) % 3;
			const prop = (["sarcophagus", "altar", "table"] as const)[shrine];
			const chapelCenter = (inside + outside) / 2;
			place(prop, chapelCenter, top + 1.7, 2.2, shrine === 0 ? 90 : 0);
			place(
				shrine === 2 ? "chest" : "holy-basin",
				outside - side * 1.3,
				bottom - 1.4,
				1.5,
			);
			lamp(outside - side * 0.48, top + 3, 54);
			lamp(inside - side * 0.48, top + 4, 50);
		}
	}
	return map;
}
