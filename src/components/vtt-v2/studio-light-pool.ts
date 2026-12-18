import * as THREE from "three";
import { lightFootprint } from "@/lib/vtt/light-zones";
import type { VTTWall, WallPoint } from "@/lib/vtt/walls";

export type StudioLightBounds = { width: number; top: number; bottom: number };

export function createStudioLightPool(
	center: THREE.Vector3,
	color: THREE.Color,
	radius: number,
	brightness: number,
) {
	const material = new THREE.ShaderMaterial({
		uniforms: {
			center: { value: center },
			radius: { value: radius },
			color: { value: color },
			brightness: { value: brightness },
		},
		vertexShader: `
			varying vec3 floorPoint;
			void main() {
				vec4 p = modelMatrix * vec4(position, 1.0);
				floorPoint = p.xyz;
				gl_Position = projectionMatrix * viewMatrix * p;
			}
		`,
		fragmentShader: `
			uniform vec3 center;
			uniform float radius;
			uniform vec3 color;
			uniform float brightness;
			varying vec3 floorPoint;
			void main() {
				float d = length(floorPoint.xz - center.xz) / radius;
				float falloff = pow(max(0.0, 1.0 - d), 2.15);
				gl_FragColor = vec4(color, falloff * brightness);
				#include <colorspace_fragment>
			}
		`,
		transparent: true,
		blending: THREE.AdditiveBlending,
		depthWrite: false,
		side: THREE.DoubleSide,
	});
	return new THREE.Mesh(new THREE.BufferGeometry(), material);
}

export function clipStudioLightPool(
	floor: ReturnType<typeof createStudioLightPool>,
	source: WallPoint & { radius: number },
	walls: readonly VTTWall[],
	bounds: StudioLightBounds,
	project: (point: WallPoint) => THREE.Vector3,
	height = 0.105,
) {
	const edge = lightFootprint(source, walls, bounds).map(project);
	const center = project(source);
	const positions = [];
	for (const [index, a] of edge.entries()) {
		const b = edge[(index + 1) % edge.length];
		positions.push(
			center.x,
			height,
			center.z,
			a.x,
			height,
			a.z,
			b.x,
			height,
			b.z,
		);
	}
	floor.geometry.dispose();
	floor.geometry = new THREE.BufferGeometry().setAttribute(
		"position",
		new THREE.Float32BufferAttribute(positions, 3),
	);
}
