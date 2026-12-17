import * as THREE from "three";
import { DEFAULT_CURSOR_COLOR } from "@/lib/vtt/cursor-color";
import {
	formatDistance,
	rulerPathPoints,
	rulerWaypoints,
} from "@/lib/vtt/ruler-path";
import type { VTTRulerMeasurement } from "@/lib/vtt/types";
import type { WallPoint } from "@/lib/vtt/walls";
import { insideCamera } from "./studio-pings";

export type StudioRuler = {
	id: string;
	measurement: VTTRulerMeasurement;
	color?: string;
	author?: string;
	history?: boolean;
};

const HEIGHT = 0.13;

function routeGeometry(
	points: readonly THREE.Vector3[],
	waypointCount: number,
	cell: number,
	dashed: boolean,
) {
	const vertices: number[] = [];
	const vertex = (x: number, z: number) => vertices.push(x, HEIGHT, z);

	for (let index = 1; index < points.length; index++) {
		const from = points[index - 1];
		const to = points[index];
		const dx = to.x - from.x;
		const dz = to.z - from.z;
		const length = Math.hypot(dx, dz);
		if (length === 0) continue;
		const width = cell * 0.045;
		const sideX = (-dz * width) / length;
		const sideZ = (dx * width) / length;
		const dashCount = dashed
			? Math.min(128, Math.max(1, Math.ceil(length / (cell * 0.42))))
			: 1;
		for (let dash = 0; dash < dashCount; dash++) {
			const start = dash / dashCount;
			const end = (dash + (dashed ? 0.64 : 1)) / dashCount;
			const x1 = from.x + dx * start;
			const z1 = from.z + dz * start;
			const x2 = from.x + dx * end;
			const z2 = from.z + dz * end;
			vertex(x1 + sideX, z1 + sideZ);
			vertex(x2 + sideX, z2 + sideZ);
			vertex(x2 - sideX, z2 - sideZ);
			vertex(x1 + sideX, z1 + sideZ);
			vertex(x2 - sideX, z2 - sideZ);
			vertex(x1 - sideX, z1 - sideZ);
		}
	}

	for (const [i, point] of points.entries()) {
		const radius = cell * (i < waypointCount ? 0.12 : 0.085);
		const steps = 12;
		for (let step = 0; step < steps; step++) {
			const angle = (step * Math.PI * 2) / steps;
			const next = ((step + 1) * Math.PI * 2) / steps;
			vertex(point.x, point.z);
			vertex(
				point.x + Math.cos(angle) * radius,
				point.z + Math.sin(angle) * radius,
			);
			vertex(
				point.x + Math.cos(next) * radius,
				point.z + Math.sin(next) * radius,
			);
		}
	}

	return new THREE.BufferGeometry().setAttribute(
		"position",
		new THREE.Float32BufferAttribute(vertices, 3),
	);
}

export function mountStudioRulers(
	scene: THREE.Scene,
	host: HTMLDivElement,
	camera: THREE.Camera,
	project: (point: WallPoint) => THREE.Vector3,
	cell: number,
) {
	const group = new THREE.Group();
	scene.add(group);
	const overlay = document.createElement("div");
	overlay.className =
		"pointer-events-none absolute inset-0 isolate overflow-hidden";
	overlay.setAttribute("aria-hidden", "true");
	host.append(overlay);

	const labels = new Map<
		string,
		{
			path: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
			anchor: THREE.Vector3;
			label: HTMLElement;
			source: StudioRuler;
		}
	>();
	const screen = new THREE.Vector3();

	function remove(id: string) {
		const entry = labels.get(id);
		if (!entry) return;
		entry.path.removeFromParent();
		entry.path.geometry.dispose();
		entry.path.material.dispose();
		entry.label.remove();
		labels.delete(id);
	}

	return {
		update(rulers: readonly StudioRuler[]) {
			const active = new Set(rulers.map(({ id }) => id));
			for (const id of labels.keys()) {
				if (!active.has(id)) remove(id);
			}
			for (const ruler of rulers) {
				const { measurement, color, author, id, history } = ruler;
				const previous = labels.get(id)?.source;
				if (
					previous?.measurement === measurement &&
					previous.color === color &&
					previous.author === author &&
					previous.history === history
				)
					continue;
				remove(id);
				if (
					!Number.isFinite(measurement.distance) ||
					typeof measurement.unit !== "string" ||
					(measurement.waypoints && !Array.isArray(measurement.waypoints))
				)
					continue;
				const points = rulerPathPoints(measurement);
				if (
					!points.every(
						(point) => Number.isFinite(point?.x) && Number.isFinite(point?.y),
					)
				)
					continue;
				const coordinates = points.map(project);
				const end = coordinates.at(-1);
				if (!end) continue;
				const tint = history
					? "hsl(265, 84%, 72%)"
					: color && /^#[0-9a-f]{6}$/i.test(color)
						? color
						: DEFAULT_CURSOR_COLOR;
				const path = new THREE.Mesh(
					routeGeometry(
						coordinates,
						rulerWaypoints(measurement).length,
						cell,
						Boolean(history),
					),
					new THREE.MeshBasicMaterial({
						color: tint,
						transparent: true,
						opacity: author ? 0.72 : 0.94,
						depthWrite: false,
						side: THREE.DoubleSide,
						toneMapped: false,
					}),
				);
				group.add(path);
				const label = document.createElement("span");
				label.className =
					"absolute w-max max-w-44 -translate-y-1/2 truncate rounded-md border border-border/70 bg-card/95 px-2 py-1 text-xs font-semibold tabular-nums text-foreground shadow-md";
				const distance = formatDistance(measurement.distance, measurement.unit);
				label.textContent = history ? `Movimento · ${distance}` : distance;
				if (author) {
					const name = document.createElement("bdi");
					name.className = "font-normal text-muted-foreground";
					name.textContent = author;
					label.append(" · ", name);
				}
				overlay.append(label);
				end.y = HEIGHT;
				labels.set(id, { anchor: end, label, path, source: ruler });
			}
		},
		paint() {
			for (const { anchor, label } of labels.values()) {
				screen.copy(anchor).project(camera);
				if (!insideCamera(screen)) {
					label.style.display = "none";
					continue;
				}
				label.style.display = "";
				label.style.left = `${(screen.x + 1) * 50}%`;
				label.style.top = `${(1 - screen.y) * 50}%`;
				label.style.transform =
					screen.x > 0.45
						? "translateX(calc(-100% - 10px))"
						: "translateX(10px)";
			}
		},
		dispose() {
			for (const id of labels.keys()) remove(id);
			group.removeFromParent();
			overlay.remove();
		},
	};
}
