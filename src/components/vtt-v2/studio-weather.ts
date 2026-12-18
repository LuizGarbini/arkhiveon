import * as THREE from "three";
import type { StudioWeatherKind } from "@/lib/vtt/studio-surface-effects";
import { harborRandom } from "./harbor-layout";

const weather = {
	rain: {
		height: 4.8,
		velocity: 1.45,
		density: 3.2,
		tint: "hsl(206, 52%, 75%)",
	},
	snow: {
		height: 4.3,
		velocity: 0.28,
		density: 2.2,
		tint: "hsl(209, 42%, 92%)",
	},
	embers: {
		height: 2.0,
		velocity: 0.65,
		density: 3.8,
		tint: "hsl(29, 96%, 66%)",
	},
} satisfies Record<
	StudioWeatherKind,
	{
		height: number;
		velocity: number;
		density: number;
		tint: string;
	}
>;

const vertexShader = `
	attribute vec4 particle;
	attribute vec2 wind;
	uniform float time;
	uniform float cell;
	uniform float ceiling;
	uniform float velocity;
	uniform float pixelRatio;
	varying float opacity;

	void main() {
		float cycle = fract(particle.x + time * velocity * mix(0.72, 1.36, particle.y));
		float travel = 1.0 - cycle;
		#ifdef EMBERS
			travel = cycle;
		#endif
		vec3 center = position;
		center.y += travel * ceiling;
		center.xz += wind * (0.09 + 0.08 * sin(cycle * 6.28318 + particle.z));
		#ifdef RAIN
			center.xz += wind * particle.w * 0.13;
			center.y += particle.w * cell * mix(0.19, 0.42, particle.y);
		#endif
		gl_Position = projectionMatrix * modelViewMatrix * vec4(center, 1.0);
		gl_PointSize = pixelRatio * mix(2.4, 4.8, particle.y);
		opacity = smoothstep(0.0, 0.14, cycle) * (1.0 - smoothstep(0.77, 1.0, cycle));
		opacity *= mix(0.39, 0.9, particle.y);
		#ifdef RAIN
			opacity *= 1.0 - particle.w * 0.93;
		#endif
		#ifdef EMBERS
			opacity *= 0.72 + 0.28 * sin(18.0 * time + particle.z);
		#endif
	}
`;

const fragmentShader = `
	uniform vec3 tint;
	varying float opacity;
	void main() {
		float shape = 1.0;
		#ifndef RAIN
			float radius = length(gl_PointCoord - 0.5) * 2.0;
			shape = 1.0 - smoothstep(0.12, 0.98, radius);
		#endif
		gl_FragColor = vec4(tint, opacity * shape);
		#include <tonemapping_fragment>
		#include <colorspace_fragment>
	}
`;

export function makeStudioWeather(
	id: string,
	kind: StudioWeatherKind,
	contour: readonly THREE.Vector2[],
	triangles: readonly number[][],
	strength: number,
	cell: number,
	pixelRatio: number,
) {
	const style = weather[kind];
	let area = 0;
	const faces = triangles.map(([a, b, c]) => {
		const start = contour[a];
		const end = contour[b];
		const tip = contour[c];
		const doubleArea = Math.abs(
			(end.x - start.x) * (tip.y - start.y) -
				(tip.x - start.x) * (end.y - start.y),
		);
		area += doubleArea / 2;
		return {
			start,
			end,
			tip,
			cumulativeArea: area,
			altitudeStart: doubleArea / (end.distanceTo(tip) || 1),
			altitudeEnd: doubleArea / (start.distanceTo(tip) || 1),
			altitudeTip: doubleArea / (start.distanceTo(end) || 1),
		};
	});
	if (area <= 0) return null;

	let seed = 2166136261;
	for (const char of id) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
	const random = harborRandom(seed);
	const count = Math.min(
		420,
		Math.max(1, Math.ceil((area / (cell * cell)) * style.density * strength)),
	);
	const ceiling = cell * style.height;
	const positions: number[] = [];
	const particle: number[] = [];
	const winds: number[] = [];
	const bounds = new THREE.Box3();
	const rain = kind === "rain";
	for (let i = 0; i < count; i++) {
		const sample = random() * area;
		const { start, end, tip, altitudeStart, altitudeEnd, altitudeTip } =
			faces.find(({ cumulativeArea }) => cumulativeArea > sample) ??
			faces[faces.length - 1];
		const sqrt = Math.sqrt(random());
		const endWeight = sqrt * (1 - random());
		const tipWeight = sqrt - endWeight;
		const startWeight = 1 - sqrt;
		const x = start.x * startWeight + end.x * endWeight + tip.x * tipWeight;
		const z = -(start.y * startWeight + end.y * endWeight + tip.y * tipWeight);
		// Bound the common wind direction by the particle's distance to its triangle edges.
		const edgeDistance = Math.min(
			startWeight * altitudeStart,
			endWeight * altitudeEnd,
			tipWeight * altitudeTip,
		);
		const windX = Math.min(cell * 1.6, edgeDistance * 2.8);
		const windZ = -0.45 * windX;
		const age = random();
		const size = random();
		const phase = random() * Math.PI * 2;
		positions.push(x, 0.08, z);
		particle.push(age, size, phase, 0);
		winds.push(windX, windZ);
		if (rain) {
			positions.push(x, 0.08, z);
			particle.push(age, size, phase, 1);
			winds.push(windX, windZ);
		}
	}
	for (const { x, y } of contour) {
		bounds.expandByPoint(new THREE.Vector3(x, 0.08, -y));
		bounds.expandByPoint(
			new THREE.Vector3(x, 0.08 + ceiling + (rain ? cell * 0.42 : 0), -y),
		);
	}
	const geometry = new THREE.BufferGeometry()
		.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
		.setAttribute("particle", new THREE.Float32BufferAttribute(particle, 4))
		.setAttribute("wind", new THREE.Float32BufferAttribute(winds, 2));
	geometry.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere());
	const material = new THREE.ShaderMaterial({
		defines: rain ? { RAIN: 1 } : kind === "embers" ? { EMBERS: 1 } : {},
		vertexShader,
		fragmentShader,
		transparent: true,
		depthWrite: false,
		blending: kind === "embers" ? THREE.AdditiveBlending : THREE.NormalBlending,
		uniforms: {
			time: { value: 0 },
			cell: { value: cell },
			ceiling: { value: ceiling },
			velocity: { value: style.velocity },
			pixelRatio: { value: pixelRatio },
			tint: { value: new THREE.Color(style.tint) },
		},
	});
	const particles = rain
		? new THREE.LineSegments(geometry, material)
		: new THREE.Points(geometry, material);
	particles.name = `studio-effect-${id}`;
	particles.renderOrder = 3;
	return particles;
}
