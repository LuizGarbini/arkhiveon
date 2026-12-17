import * as THREE from "three";
import { blockingWalls, type VTTWall, type WallPoint } from "@/lib/vtt/walls";
import type { StudioGroundField } from "./studio-ground-field";
import {
	clipStudioLightPool,
	createStudioLightPool,
} from "./studio-light-pool";
import type { StudioTableScene } from "./studio-table-model";

const daylight = "hsl(204, 74%, 72%)";
const ritual = "hsl(172, 72%, 46%)";

export type StudioLandmark = WallPoint & {
	kind: "exit" | "danger";
	/** Alcance em casas. */
	reach: number;
};

type Gateway = { id: string; center: WallPoint; outward: WallPoint };

/** Portas com um recinto de um lado e o exterior do outro são saídas. */
export function studioGateways(
	walls: readonly VTTWall[],
	isInside: (point: WallPoint) => boolean,
	cell: number,
): Gateway[] {
	return walls.flatMap((wall) => {
		const { id, kind, x1, y1, x2, y2 } = wall;
		const length = Math.hypot(x2 - x1, y2 - y1);
		if (kind !== "door" || !length) return [];
		const center = { x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
		const normal = { x: (y2 - y1) / length, y: (x1 - x2) / length };
		const beside = (side: number) =>
			isInside({
				x: center.x + normal.x * cell * 0.8 * side,
				y: center.y + normal.y * cell * 0.8 * side,
			});
		const front = beside(1);
		if (front === beside(-1)) return [];
		const side = front ? -1 : 1;
		return [
			{ id, center, outward: { x: normal.x * side, y: normal.y * side } },
		];
	});
}

/**
 * A saída recebe luz do dia e o altar, luz ritual. As duas saem dos objetos e
 * das paredes da planta, então acompanham qualquer semente ou edição.
 */
export function studioLandmarks(
	{ furniture, cell }: Pick<StudioTableScene, "furniture" | "cell">,
	gateways: readonly Gateway[],
): StudioLandmark[] {
	const landmarks: StudioLandmark[] = [];
	for (const { kind, point } of furniture ?? []) {
		if (kind === "stone-stair")
			landmarks.push({ ...point, kind: "exit", reach: 3.4 });
		else if (kind === "crypt-bell")
			landmarks.push({ ...point, kind: "danger", reach: 5 });
	}
	for (const { center, outward } of gateways)
		landmarks.push({
			x: center.x - outward.x * cell * 0.6,
			y: center.y - outward.y * cell * 0.6,
			kind: "exit",
			reach: 2.6,
		});
	return landmarks;
}

export function mountStudioLandmarks(
	scene: THREE.Scene,
	table: StudioTableScene,
	field: StudioGroundField,
	project: (point: WallPoint) => THREE.Vector3,
	litStone = false,
) {
	const { grid, unit } = field;
	const isInside = ({ x, y }: WallPoint) => {
		const col = Math.floor((x / table.cell) * grid.density);
		const row = Math.floor(((y - table.top) / table.cell) * grid.density);
		return (
			col >= 0 &&
			row >= 0 &&
			col < grid.columns &&
			row < grid.rows &&
			grid.inside[row * grid.columns + col] === 1
		);
	};
	const gateways = studioGateways(table.walls, isInside, table.cell);
	const root = new THREE.Group();
	root.name = "studio-landmarks";
	scene.add(root);
	const pools = studioLandmarks(table, gateways).map((landmark) => {
		const pool = createStudioLightPool(
			project(landmark),
			new THREE.Color(landmark.kind === "exit" ? daylight : ritual),
			landmark.reach * unit,
			landmark.kind === "exit" ? 0.62 : 0.5,
		);
		pool.name = `studio-landmark-${landmark.kind}`;
		pool.raycast = () => {};
		root.add(pool);
		return { landmark, pool };
	});

	// Só a primeira saída e o primeiro altar também acendem a pedra em volta. O
	// custo de cada luz aparece em todos os pixels da cena.
	if (litStone)
		for (const kind of ["exit", "danger"] as const) {
			const pool = pools.find(({ landmark }) => landmark.kind === kind);
			if (!pool) continue;
			const light = new THREE.PointLight(
				kind === "exit" ? daylight : ritual,
				(kind === "exit" ? 9 : 6) * unit * unit,
				(kind === "exit" ? 3.4 : 3.8) * unit,
				2,
			);
			light.position.copy(project(pool.landmark)).setY(1.5 * unit);
			root.add(light);
		}

	const step = new THREE.BoxGeometry();
	const stone = new THREE.MeshStandardMaterial({
		color: "hsl(205, 13%, 47%)",
		emissive: "hsl(204, 52%, 14%)",
		roughness: 0.95,
	});
	const steps = new THREE.InstancedMesh(step, stone, gateways.length * 3);
	steps.name = "studio-gateway-steps";
	steps.receiveShadow = true;
	steps.raycast = () => {};
	const pose = new THREE.Object3D();
	gateways.forEach(({ center, outward }, index) => {
		for (let tread = 0; tread < 3; tread++) {
			const away = table.cell * (0.5 + tread * 0.3);
			pose.position
				.copy(
					project({
						x: center.x + outward.x * away,
						y: center.y + outward.y * away,
					}),
				)
				.setY((-0.03 - tread * 0.055) * unit);
			pose.rotation.y = Math.atan2(outward.x, outward.y);
			pose.scale.set((1.35 + tread * 0.28) * unit, 0.1 * unit, 0.34 * unit);
			pose.updateMatrix();
			steps.setMatrixAt(index * 3 + tread, pose.matrix);
		}
	});
	if (gateways.length) root.add(steps);

	return {
		updateWalls(walls: readonly VTTWall[]) {
			const blockers = blockingWalls(walls);
			for (const { landmark, pool } of pools)
				clipStudioLightPool(
					pool,
					{ ...landmark, radius: landmark.reach * table.cell },
					blockers,
					table,
					project,
					0.05,
				);
		},
		dispose() {
			root.removeFromParent();
			for (const { pool } of pools) {
				pool.geometry.dispose();
				pool.material.dispose();
			}
			steps.dispose();
			step.dispose();
			stone.dispose();
		},
	};
}
