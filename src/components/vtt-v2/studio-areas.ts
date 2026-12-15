import * as THREE from "three";
import type { WallPoint } from "@/lib/vtt/walls";

export type StudioArea = {
	id: string;
	points: readonly WallPoint[];
	color: string;
	preview: boolean;
};

function outlineGeometry(points: readonly THREE.Vector3[], halfWidth: number) {
	const positions: number[] = [];
	const uv: number[] = [];
	const indices: number[] = [];
	const prev = new THREE.Vector3();
	const next = new THREE.Vector3();
	const normal = new THREE.Vector3();
	const miter = new THREE.Vector3();
	let length = 0;
	for (let i = 0; i <= points.length; i++) {
		const index = i % points.length;
		const point = points[index];
		const before = points[(index + points.length - 1) % points.length];
		const after = points[(index + 1) % points.length];
		prev.subVectors(point, before).normalize();
		next.subVectors(after, point).normalize();
		normal.set(-next.z, 0, next.x);
		miter.set(-prev.z + normal.x, 0, prev.x + normal.z).normalize();
		if (miter.lengthSq() === 0) miter.copy(normal);
		miter.multiplyScalar(halfWidth / Math.max(0.45, miter.dot(normal)));
		if (i > 0) length += point.distanceTo(before);
		positions.push(
			point.x + miter.x,
			0,
			point.z + miter.z,
			point.x - miter.x,
			0,
			point.z - miter.z,
		);
		uv.push(length, 0, length, 1);
		if (i > 0) {
			const a = (i - 1) * 2;
			indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
		}
	}
	return new THREE.BufferGeometry()
		.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
		.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
		.setIndex(indices);
}

export function mountStudioAreas(
	scene: THREE.Scene,
	project: (point: WallPoint) => THREE.Vector3,
	cell: number,
) {
	const areaLayer = new THREE.Group();
	areaLayer.name = "studio-spell-areas";
	scene.add(areaLayer);
	const objects = new Map<
		string,
		{
			source: StudioArea;
			mesh: THREE.Mesh<THREE.ShapeGeometry, THREE.MeshBasicMaterial>;
			outline: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
			pulseAt?: number;
		}
	>();
	const pulsing = new Set<string>();
	let initialized = false;

	function remove(id: string) {
		const entry = objects.get(id);
		if (!entry) return;
		entry.mesh.removeFromParent();
		entry.mesh.geometry.dispose();
		entry.mesh.material.dispose();
		entry.outline.removeFromParent();
		entry.outline.geometry.dispose();
		entry.outline.material.dispose();
		objects.delete(id);
		pulsing.delete(id);
	}

	function update(
		areas: readonly StudioArea[],
		now: number,
		reducedMotion: boolean,
	) {
		const activeIds = new Set(areas.map(({ id }) => id));
		for (const id of objects.keys()) {
			if (!activeIds.has(id)) remove(id);
		}
		for (const area of areas) {
			const existing = objects.get(area.id);
			if (existing?.source === area) continue;
			remove(area.id);
			const coordinates = area.points
				.filter((point, i, points) => {
					const previous = points[(i + points.length - 1) % points.length];
					return point.x !== previous.x || point.y !== previous.y;
				})
				.map(project);
			if (coordinates.length < 3) continue;
			const points = coordinates.map(({ x, z }) => new THREE.Vector2(x, -z));
			const meshGeometry = new THREE.ShapeGeometry(new THREE.Shape(points));
			if (!meshGeometry.index?.count) {
				meshGeometry.dispose();
				continue;
			}
			meshGeometry.rotateX(-Math.PI / 2);
			const color = new THREE.Color(area.color);
			const mesh = new THREE.Mesh(
				meshGeometry,
				new THREE.MeshBasicMaterial({
					color,
					transparent: true,
					opacity: area.preview ? 0.18 : 0.23,
					depthWrite: false,
					side: THREE.DoubleSide,
					toneMapped: false,
				}),
			);
			mesh.position.y = 0.14;
			const outline = new THREE.Mesh(
				outlineGeometry(
					coordinates,
					// Largo o bastante para continuar visível na câmera geral do celular,
					// onde uma casa ocupa uns 10 px.
					THREE.MathUtils.clamp(cell * 0.06, 0.02, 0.1),
				),
				new THREE.ShaderMaterial({
					transparent: true,
					depthWrite: false,
					side: THREE.DoubleSide,
					toneMapped: false,
					uniforms: {
						color: { value: color },
						opacity: { value: area.preview ? 0.76 : 0.96 },
						dash: { value: area.preview ? cell * 0.42 : 0 },
					},
					vertexShader: `
						varying vec2 outlineUV;
						void main() {
							outlineUV = uv;
							gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
						}
					`,
					fragmentShader: `
						uniform vec3 color;
						uniform float opacity;
						uniform float dash;
						varying vec2 outlineUV;
						void main() {
							if (dash > 0.0 && fract(outlineUV.x / dash) > 0.62) discard;
							float edge = 1.0 - smoothstep(0.22, 0.50, abs(outlineUV.y - 0.5));
							gl_FragColor = vec4(color, edge * opacity);
							#include <colorspace_fragment>
						}
					`,
				}),
			);
			outline.name = "studio-spell-outline";
			outline.position.y = 0.15;
			areaLayer.add(mesh, outline);
			const isNew = !existing || existing.source.preview;
			const pulseAt =
				!reducedMotion && !area.preview
					? (existing?.pulseAt ?? (initialized && isNew ? now : undefined))
					: undefined;
			objects.set(area.id, { source: area, mesh, outline, pulseAt });
			if (pulseAt !== undefined) pulsing.add(area.id);
		}
		initialized = true;
	}

	function tick(now: number) {
		for (const id of pulsing) {
			const entry = objects.get(id);
			if (entry?.pulseAt === undefined) continue;
			const progress = THREE.MathUtils.clamp((now - entry.pulseAt) / 190, 0, 1);
			const glow = (1 - progress) ** 2;
			entry.mesh.material.opacity = 0.23 + glow * 0.25;
			if (progress === 1) {
				entry.pulseAt = undefined;
				pulsing.delete(id);
			}
		}
	}

	return {
		update,
		tick,
		get animating() {
			return pulsing.size > 0;
		},
		dispose() {
			for (const id of objects.keys()) remove(id);
			areaLayer.removeFromParent();
		},
	};
}
