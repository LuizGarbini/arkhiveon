import { harborRandom } from "./harbor-layout";
import { EFFECTS, type SceneEffect } from "./scene-preview";
import { ASSETS, type AssetId } from "./studio-assets";
import type { DungeonRoomCount } from "./studio-dungeon";
import {
	furnishingDensity,
	type StudioDensity,
} from "./studio-generator-options";
import { createHouseDraft, type HouseRoomPlan } from "./studio-house";
import { createInnDraft } from "./studio-inn";
import {
	type Cell,
	defaultLayers,
	type StudioMap,
	type Surface,
	type Tiles,
	tileAt,
} from "./studio-model";
import {
	findStudioRoom,
	furnishStudioRoom,
	type RoomFurnishing,
	studioRoomLabel,
} from "./studio-room-furnishing";

export const CANAL_WEATHER = {
	clear: "Tempo limpo",
	drizzle: "Garoa no cais",
	mist: "Bruma do canal",
} as const;

export type CanalWeather = keyof typeof CANAL_WEATHER;

export const CANAL_COURSES = {
	straight: "Reto",
	bend: "Em curva",
	meander: "Em S",
} as const;

export type CanalCourse = keyof typeof CANAL_COURSES;

type CanalBuilding = {
	name: string;
	purpose: RoomFurnishing;
	inn?: true;
	rooms?: HouseRoomPlan;
};

const westBuildings: readonly CanalBuilding[] = [
	{ name: "Estalagem das Duas Pontes", purpose: "innHall", inn: true },
	{ name: "Casa da Ponte Velha", purpose: "innBedroom" },
	{ name: "Casa dos Barqueiros", purpose: "innPantry" },
	{
		name: "Posto da Guarda do Cais",
		purpose: "guard",
		rooms: {
			front: "guard",
			service: "command",
			rearLeft: "barracks",
			rearRight: "innPantry",
		},
	},
];

const eastBuildings: readonly CanalBuilding[] = [
	{
		name: "Ferraria da Ponte",
		purpose: "smithy",
		rooms: {
			front: "smithy",
			frontSurface: "pavers",
			service: "innPantry",
			rearLeft: "innBedroom",
			rearRight: "guard",
		},
	},
	{
		name: "Biblioteca da Margem",
		purpose: "library",
		rooms: {
			front: "library",
			service: "command",
			rearLeft: "arcaneLab",
			rearRight: "library",
		},
	},
	{
		name: "Quartel das Pontes",
		purpose: "guard",
		rooms: {
			front: "guard",
			service: "command",
			rearLeft: "barracks",
			rearRight: "barracks",
		},
	},
	{
		name: "Tesouraria do Canal",
		purpose: "vault",
		rooms: {
			front: "guard",
			service: "command",
			rearLeft: "vault",
			rearRight: "vault",
		},
	},
];

export function createCanalDraft(
	count: DungeonRoomCount,
	seed: number,
	weather: CanalWeather = "clear",
	course: CanalCourse = "straight",
	density?: StudioDensity,
): StudioMap {
	return createCanalPlan(count, seed, weather, course, density).map;
}

export function createCanalDistrict(
	count: DungeonRoomCount,
	seed: number,
	id: string,
	weather: CanalWeather = "clear",
	course: CanalCourse = "straight",
	density?: StudioDensity,
) {
	const { map, entries } = createCanalPlan(
		count,
		seed,
		weather,
		course,
		density,
	);
	const doors: NonNullable<StudioMap["doors"]> = [];
	const interiors = entries.map(
		({ point, building: { name, inn, rooms } }, index) => {
			const variation = (seed + Math.imul(index + 1, 0x9e3779b9)) >>> 0;
			const draft = inn
				? createInnDraft(4, variation, density)
				: createHouseDraft(4, variation, rooms, density);
			const interiorId = [id, "interior", index].join("-");
			doors.push({
				id: [interiorId, "entrar"].join("-"),
				label: `Entrar: ${name}`,
				playerVisible: true,
				point,
				target: { mapId: interiorId },
			});
			return {
				...draft,
				id: interiorId,
				name,
				locationGroup: id,
				ambiencePreset: "hearth" as const,
				doors: [
					{
						id: [interiorId, "sair"].join("-"),
						label: "Voltar ao bairro",
						playerVisible: true,
						point: draft.token,
						target: { mapId: id },
					},
				],
			};
		},
	);
	return { map: { ...map, id, locationGroup: id, doors }, interiors };
}

function createCanalPlan(
	count: DungeonRoomCount,
	seed: number,
	weather: CanalWeather,
	course: CanalCourse,
	density: StudioDensity | undefined,
) {
	const random = harborRandom(seed);
	const range = (limit: number) => Math.floor(random() * limit);
	const waterLeft = 16 + range(2);
	const waterRight = waterLeft + 5 + range(3);
	const leftBank = waterLeft - 1;
	const rightBank = waterRight + 1;
	const span = 9 + range(2);
	const perBank = count / 2;
	const width = waterRight + 17;
	const height = perBank * span + 4;
	const bridges = [4 + range(2), height - 6 - range(2)];
	const direction = seed & 1 ? 1 : -1;
	const riverOffset = Array.from({ length: height }, (_, row) => {
		if (course === "straight") return 0;
		// Keep the water aligned across all three rows of each bridge.
		const bridgeRows = bridges.reduce(
			(total, bridge) => total + Math.min(2, Math.max(0, row - (bridge - 1))),
			0,
		);
		const phase =
			((row - bridgeRows) / (height - 1 - bridges.length * 2)) * Math.PI;
		return Math.round(
			direction *
				(course === "bend" ? 3 * Math.sin(phase) : 2 * Math.sin(phase * 2)),
		);
	});
	const offsetAt = (row: number) =>
		riverOffset[Math.max(0, Math.min(height - 1, Math.floor(row + 0.5)))];
	const wetArea = {
		left: leftBank - 4,
		right: rightBank + 5,
		top: 0,
		bottom: height,
	};
	const tiles: Tiles = {};
	const normalized = (col: number, row: number) => ({
		x: (col + 0.5) / width,
		y: (row + 0.5) / height,
	});
	const map: StudioMap = {
		id: "canal-preview",
		name: "Bairro das Duas Pontes",
		ambiencePreset: weather === "drizzle" ? "rain" : "shore",
		width,
		height,
		tiles,
		props: [],
		roofs: [],
		bridges: bridges.map((row) => ({
			point: normalized((waterLeft + waterRight) / 2 + offsetAt(row), row),
			width: waterRight - waterLeft + 2.6,
			depth: 3,
			angle: 0,
		})),
		effects: [],
		finish: {
			style: "harbor",
			seed,
			...(weather === "drizzle" && { wetArea }),
		},
		layers: defaultLayers,
		grid: true,
		token: normalized(leftBank - 2, height - 2),
	};

	for (let row = 0; row < height; row++) {
		const crossing = bridges.some((bridge) => Math.abs(row - bridge) <= 1);
		const offset = offsetAt(row);
		const before = offsetAt(row - 1);
		const quayStart = Math.min(offset, before);
		const quayEnd = Math.max(offset, before);
		for (let col = leftBank - 5; col <= rightBank + 5; col++) {
			const quay =
				(col >= leftBank + quayStart && col <= leftBank + quayEnd) ||
				(col >= rightBank + quayStart && col <= rightBank + quayEnd);
			const canal = col >= waterLeft + offset && col <= waterRight + offset;
			tiles[`${col},${row}`] = crossing
				? "pavers"
				: quay
					? "wall"
					: canal
						? "water"
						: "pavers";
		}
	}

	const rooms: { center: Cell; building: CanalBuilding }[] = [];
	const entries: { point: StudioMap["token"]; building: CanalBuilding }[] = [];
	for (const margin of [-1, 1]) {
		const bank = margin < 0 ? leftBank : rightBank;
		const buildings = margin < 0 ? westBuildings : eastBuildings;
		for (const [index, building] of buildings.slice(0, perBank).entries()) {
			const frontage = bank + margin * (5 + range(2));
			const rear = frontage + margin * (6 + range(3));
			const left = Math.min(frontage, rear);
			const right = Math.max(frontage, rear);
			const top = 2 + index * span + range(2);
			const bottom = 2 + (index + 1) * span - 2;
			const floor: Surface =
				building.purpose === "innHall" || building.purpose === "innBedroom"
					? "wood"
					: "floor";
			for (let row = top; row <= bottom; row++) {
				for (let col = left; col <= right; col++) {
					const edge =
						col === left || col === right || row === top || row === bottom;
					tiles[`${col},${row}`] = edge ? "wall" : floor;
				}
			}
			const spanX = right - left + 1;
			const spanY = bottom - top + 1;
			const turn = spanX > spanY;
			map.roofs?.push({
				point: normalized((left + right) / 2, (top + bottom) / 2),
				width: (turn ? spanY : spanX) + 0.25,
				depth: (turn ? spanX : spanY) + 0.25,
				angle: turn ? 90 : 0,
			});
			const entrance = top + 2 + range(2);
			tiles[`${frontage},${entrance}`] = "door";
			tiles[`${frontage},${bottom - 1}`] = "window";
			tiles[`${rear},${top + 2}`] = "window";
			entries.push({
				point: normalized(frontage - margin, entrance),
				building,
			});
			rooms.push({
				center: { col: Math.floor((left + right) / 2), row: entrance },
				building,
			});
		}
		// A calçada continua nos becos e dá acesso ao lado de trás das casas.
		for (let row = 1; row < height - 1; row++)
			for (let distance = 6; distance <= 14; distance++)
				tiles[`${bank + margin * distance},${row}`] ??= "pavers";
	}
	map.roomLabels = [];
	for (const [index, { center, building }] of rooms.entries()) {
		const room = findStudioRoom(map, center);
		if (!room) continue;
		map.roomLabels.push(
			studioRoomLabel(map, center, building.purpose, building.name),
		);
		const interior = furnishStudioRoom(
			map,
			room,
			building.purpose,
			seed + index * 977,
			furnishingDensity(density),
		);
		map.props.push(...interior.props);
		map.effects.push(...interior.effects);
	}

	function place(
		assetId: AssetId,
		col: number,
		row: number,
		size: number,
		angle: number,
	) {
		const asset = ASSETS.find(({ id }) => id === assetId);
		if (!asset) return;
		map.props.push({
			id: `canal-prop-${map.props.length}`,
			asset: asset.id,
			name: asset.name,
			point: normalized(col, row),
			size,
			angle,
			layer: "objects",
			audience: "everyone",
			visible: true,
		});
	}
	const mooring = Math.floor(height / 2);
	place(
		"boat",
		waterLeft + offsetAt(mooring - 1.2) + 0.65,
		mooring - 1.2,
		3.1,
		15,
	);
	place(
		"boat",
		waterRight + offsetAt(mooring + 2.1) - 0.65,
		mooring + 2.1,
		2.8,
		345,
	);
	for (const margin of [-1, 1]) {
		const spot = mooring + (margin < 0 ? -0.35 : 1.35);
		const row = density ? Math.round(spot) : spot;
		const offset = offsetAt(row);
		if (margin * offset > 1) continue;
		const bank = margin < 0 ? leftBank : rightBank;
		// Girados e soltos da borda, os barris prendiam uma casa do cais. Só os
		// códigos antigos ainda os montam assim.
		if (density) {
			// Na curva do canal, a mureta do cais toma mais de uma casa.
			const step = [1, 2, 3].find((near) =>
				[near, near + 1].every((distance) =>
					[-1, 0, 1].every(
						(delta) =>
							tiles[`${bank + offset + margin * distance},${row + delta}`] ===
							"pavers",
					),
				),
			);
			if (step)
				place(
					"barrels",
					bank + offset + margin * (step + 0.4),
					row,
					1.7,
					margin < 0 ? 90 : 270,
				);
		} else
			place(
				"barrels",
				bank + offset + margin * 1.8,
				row,
				1.7,
				margin < 0 ? 45 : 245,
			);
	}
	// Reserve the strip next to the water and leave doors and bridge approaches open.
	for (const margin of [-1, 1]) {
		const bank = margin < 0 ? leftBank : rightBank;
		const quayCol = bank + margin * 3;
		const marketRows = Array.from(
			{ length: height - 4 },
			(_, index) => index + 2,
		);
		const frontage = entries.map(({ point }) => tileAt(point, map));
		const used = [
			...map.props.map(({ point }) => point),
			...(density ? [map.token] : []),
		].map((point) => tileAt(point, map));
		const placement = marketRows.find(
			(row) =>
				bridges.every((bridge) => Math.abs(bridge - row) > 2) &&
				Math.abs(row - mooring) > 2 &&
				margin * offsetAt(row) <= 0 &&
				[-1, 0, 1].every(
					(delta) => tiles[`${quayCol},${row + delta}`] === "pavers",
				) &&
				frontage.every(
					({ col, row: doorRow }) =>
						Math.abs(col - quayCol) > 3 || Math.abs(doorRow - row) > 2,
				) &&
				used.every(
					({ col, row: itemRow }) =>
						Math.abs(col - quayCol) > 2 || Math.abs(itemRow - row) > 2,
				),
		);
		if (placement !== undefined)
			place("stall", quayCol, placement, 2.35, margin < 0 ? 270 : 90);

		const storage = [mooring - 2, mooring + 3].find(
			(row) =>
				bridges.every((bridge) => Math.abs(bridge - row) > 2) &&
				margin * offsetAt(row) <= 0 &&
				tiles[`${quayCol},${row}`] === "pavers" &&
				(placement === undefined || Math.abs(row - placement) >= 3) &&
				frontage.every(
					({ col, row: doorRow }) =>
						Math.abs(col - quayCol) > 3 || Math.abs(doorRow - row) > 1,
				) &&
				used.every(
					({ col, row: itemRow }) =>
						Math.abs(col - quayCol) > 1 || Math.abs(itemRow - row) > 1,
				),
		);
		if (storage !== undefined)
			place("fish-crates", quayCol, storage, 1.3, margin < 0 ? 0 : 180);
	}
	for (const bridge of bridges) {
		for (const margin of [-1, 1]) {
			const bank = (margin < 0 ? leftBank : rightBank) + offsetAt(bridge + 2);
			map.effects.push({
				id: `canal-light-${bridge}-${margin}`,
				kind: "lantern",
				name: EFFECTS.lantern.label,
				layer: "objects",
				points: [normalized(bank + margin * 0.52, bridge + 2)],
				audience: "everyone",
				visible: true,
				intensity: 65,
				speed: 42,
			});
		}
	}
	function addWeather(
		kind: "rain" | "mist",
		name: string,
		points: SceneEffect["points"],
		intensity: number,
		speed: number,
	) {
		map.effects.push({
			id: ["canal", kind].join("-"),
			kind,
			name,
			layer: "overhead",
			audience: "everyone",
			visible: true,
			points,
			intensity,
			speed,
		});
	}

	if (weather === "drizzle") {
		// The widest waterfront strip that stays clear of every building.
		const west = wetArea.left / width;
		const east = wetArea.right / width;
		addWeather(
			"rain",
			"Garoa sobre o cais e as pontes",
			[
				{ x: west, y: 0 },
				{ x: east, y: 0 },
				{ x: east, y: 1 },
				{ x: west, y: 1 },
			],
			52,
			60,
		);
	}
	if (weather !== "clear") {
		const west = (leftBank - 1) / width;
		const east = (rightBank + 2) / width;
		const mistRows = Array.from({ length: height + 1 }, (_, row) => row).filter(
			(row) =>
				row === 0 || row === height || offsetAt(row) !== offsetAt(row - 1),
		);
		addWeather(
			"mist",
			"Bruma sobre a água",
			course === "straight"
				? [
						{ x: west, y: 0 },
						{ x: east, y: 0 },
						{ x: east, y: 0.48 },
						{ x: east - 0.02, y: 1 },
						{ x: west, y: 1 },
						{ x: west + 0.025, y: 0.54 },
					]
				: [
						...mistRows.map((row) => ({
							x: east + offsetAt(row) / width,
							y: row / height,
						})),
						...[...mistRows].reverse().map((row) => ({
							x: west + offsetAt(row) / width,
							y: row / height,
						})),
					],
			weather === "mist" ? 57 : 25,
			28,
		);
	}
	return { map, entries };
}
