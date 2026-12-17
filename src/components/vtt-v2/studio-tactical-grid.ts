import * as THREE from "three";
import {
	flatHexCenters,
	getFlatHexCorners,
	getPointyHexCorners,
	pointyHexCenters,
	squareGridLines,
} from "@/lib/vtt/grid-math";
import type { VTTGridType } from "@/lib/vtt/types";
import type { WallPoint } from "@/lib/vtt/walls";

export type StudioTacticalGrid = {
	type: VTTGridType;
	size: number;
	origin: WallPoint;
	color: string;
	opacity: number;
};

export function studioGridVertices(
	width: number,
	height: number,
	grid: StudioTacticalGrid,
	project: (point: WallPoint) => THREE.Vector3,
) {
	const vertices: number[] = [];
	if (grid.type === "none" || grid.size <= 0 || grid.opacity <= 0)
		return vertices;
	const line = (a: WallPoint, b: WallPoint) => {
		const start = project(a);
		const end = project(b);
		const y = 0.04;
		vertices.push(start.x, y, start.z, end.x, y, end.z);
	};
	if (grid.type === "square") {
		const { xs, ys } = squareGridLines(width, height, grid.size, grid.origin);
		for (const x of xs) line({ x, y: 0 }, { x, y: height });
		for (const y of ys) line({ x: 0, y }, { x: width, y });
	} else {
		const pointy = grid.type === "hex_pointy";
		const centers = pointy ? pointyHexCenters : flatHexCenters;
		const corners = pointy ? getPointyHexCorners : getFlatHexCorners;
		for (const center of centers(width, height, grid.size, grid.origin)) {
			const points = corners(center.x, center.y, grid.size / 2);
			for (let i = 0; i < points.length; i++) {
				line(points[i], points[(i + 1) % points.length]);
			}
		}
	}
	return vertices;
}

export function mountStudioTacticalGrid(
	scene: THREE.Scene,
	width: number,
	height: number,
	project: (point: WallPoint) => THREE.Vector3,
) {
	const from = project({ x: 0, y: 0 });
	const to = project({ x: width, y: height });
	const material = new THREE.LineBasicMaterial({
		transparent: true,
		depthWrite: false,
		toneMapped: false,
		clippingPlanes: [
			new THREE.Plane(new THREE.Vector3(1, 0, 0), -from.x),
			new THREE.Plane(new THREE.Vector3(-1, 0, 0), to.x),
			new THREE.Plane(new THREE.Vector3(0, 0, 1), -from.z),
			new THREE.Plane(new THREE.Vector3(0, 0, -1), to.z),
		],
	});
	const lines = new THREE.LineSegments(new THREE.BufferGeometry(), material);
	lines.visible = false;
	scene.add(lines);
	let previous: StudioTacticalGrid | undefined;
	return {
		update(grid: StudioTacticalGrid | undefined, tactical: boolean) {
			lines.visible = Boolean(
				tactical && grid && grid.type !== "none" && grid.opacity > 0,
			);
			if (!lines.visible || !grid || grid === previous) return;
			previous = grid;
			const geometry = new THREE.BufferGeometry();
			geometry.setAttribute(
				"position",
				new THREE.Float32BufferAttribute(
					studioGridVertices(width, height, grid, project),
					3,
				),
			);
			lines.geometry.dispose();
			lines.geometry = geometry;
			material.color.set(grid.color);
			material.opacity = THREE.MathUtils.clamp(grid.opacity, 0, 1);
		},
		dispose() {
			lines.geometry.dispose();
			material.dispose();
			lines.removeFromParent();
		},
	};
}
