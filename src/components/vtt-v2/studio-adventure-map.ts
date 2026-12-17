import { EFFECTS, type EffectKind, type SceneEffect } from "./scene-preview";
import { ASSETS, type AssetId } from "./studio-assets";
import type { FinishStyle } from "./studio-finish";
import {
	defaultLayers,
	isStudioRoomFloor,
	type MapProp,
	type StudioMap,
	type Surface,
	type Tiles,
} from "./studio-model";

type Spot = readonly [col: number, row: number];

/**
 * Desenha o mapa de uma aventura por casas. Os ids saem da ordem do desenho,
 * então o mesmo código sempre produz o mesmo mapa.
 */
export function drawAdventureMap(
	id: string,
	name: string,
	[width, height]: readonly [number, number],
	finish: { style: FinishStyle; seed: number },
) {
	const tiles: Tiles = {};
	const props: MapProp[] = [];
	const effects: SceneEffect[] = [];
	const roofs: NonNullable<StudioMap["roofs"]> = [];

	/** O centro de uma casa, nas coordenadas do mapa. */
	const at = ([col, row]: Spot) => ({
		x: (col + 0.5) / width,
		y: (row + 0.5) / height,
	});
	const set = (col: number, row: number, surface: Surface) => {
		if (col >= 0 && row >= 0 && col < width && row < height)
			tiles[`${col},${row}`] = surface;
	};

	function fill([left, top]: Spot, [right, bottom]: Spot, surface: Surface) {
		for (let row = top; row <= bottom; row++)
			for (let col = left; col <= right; col++) set(col, row, surface);
	}

	/** Uma construção: paredes em volta, piso dentro e, se pedir, telhado. */
	function building(
		from: Spot,
		to: Spot,
		surface: Surface,
		{
			doors = [],
			windows = [],
			roof = false,
		}: {
			doors?: readonly Spot[];
			windows?: readonly Spot[];
			roof?: boolean;
		} = {},
	) {
		fill(from, to, "wall");
		fill([from[0] + 1, from[1] + 1], [to[0] - 1, to[1] - 1], surface);
		for (const [col, row] of doors) set(col, row, "door");
		for (const [col, row] of windows) set(col, row, "window");
		if (!roof) return;
		const across = to[0] - from[0] + 1;
		const along = to[1] - from[1] + 1;
		const turn = across > along;
		roofs.push({
			point: at([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]),
			width: (turn ? along : across) + 0.25,
			depth: (turn ? across : along) + 0.25,
			angle: turn ? 90 : 0,
		});
	}

	/** Um vão arredondado, com a borda irregular das cavernas. */
	function hollow(
		[col, row]: Spot,
		radiusX: number,
		radiusY: number,
		surface: Surface = "floor",
	) {
		for (let y = Math.floor(row - radiusY); y <= row + radiusY; y++)
			for (let x = Math.floor(col - radiusX); x <= col + radiusX; x++) {
				const wave = 0.09 * Math.sin(x * 2.1 + y * 1.3 + finish.seed);
				if (Math.hypot((x - col) / radiusX, (y - row) / radiusY) <= 1 + wave)
					set(x, y, surface);
			}
	}

	/** Fecha com parede toda casa vazia encostada no piso ou na água. */
	function enclose() {
		const open = Object.entries(tiles).filter(
			([, tile]) => isStudioRoomFloor(tile) || tile === "water",
		);
		for (const [key] of open) {
			const [col, row] = key.split(",").map(Number);
			for (let dy = -1; dy <= 1; dy++)
				for (let dx = -1; dx <= 1; dx++)
					if (!tiles[`${col + dx},${row + dy}`])
						set(col + dx, row + dy, "wall");
		}
	}

	function place(
		assetId: AssetId,
		spot: Spot,
		{
			size,
			angle = 0,
			name,
		}: Partial<Pick<MapProp, "size" | "angle" | "name">> = {},
	) {
		const asset = ASSETS.find(({ id }) => id === assetId);
		if (!asset) throw new Error(`Objeto desconhecido: ${assetId}`);
		const prop: MapProp = {
			id: `${id}-objeto-${props.length}`,
			asset: asset.id,
			name: name ?? asset.name,
			point: at(spot),
			size: size ?? asset.size,
			angle,
			layer: "objects",
			audience: "everyone",
			visible: true,
		};
		props.push(prop);
		return prop.id;
	}

	function effect(
		kind: EffectKind,
		spots: readonly Spot[],
		options: Partial<
			Pick<
				SceneEffect,
				| "name"
				| "intensity"
				| "speed"
				| "lightLevel"
				| "lightRadiusCells"
				| "playerToggle"
			>
		> = {},
	) {
		effects.push({
			id: `${id}-efeito-${effects.length}`,
			kind,
			name: EFFECTS[kind].label,
			layer: EFFECTS[kind].layer,
			points: spots.map(at),
			intensity: 58,
			speed: 42,
			visible: true,
			audience: "everyone",
			...options,
		});
	}

	function build(
		details: Omit<
			Partial<StudioMap>,
			"id" | "name" | "width" | "height" | "tiles" | "props" | "effects"
		> & { start: Spot },
	): StudioMap {
		const { start, ...rest } = details;
		const token = at(start);
		return {
			id,
			name,
			width,
			height,
			tiles,
			props,
			effects,
			roofs,
			finish,
			layers: defaultLayers,
			grid: true,
			token,
			entryPoint: token,
			...rest,
		};
	}

	return { at, set, fill, building, hollow, enclose, place, effect, build };
}
