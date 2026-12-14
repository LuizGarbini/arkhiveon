import * as THREE from "three";
import { AREA_EFFECTS } from "@/lib/vtt/area-impact";
import { distanceToSegment } from "@/lib/vtt/walls";
import { harborRandom } from "./harbor-layout";
import { LIVE_FOG_CUTOFF } from "./studio-fog-mask";

type WaveUniforms = {
	color: THREE.IUniform<THREE.Color>;
	origin: THREE.IUniform<THREE.Vector2>;
	radius: THREE.IUniform<number>;
	progress: THREE.IUniform<number>;
	element?: THREE.IUniform<number>;
	waveSpeed?: THREE.IUniform<number>;
	fogMask: THREE.IUniform<THREE.Texture | null>;
	clipFog: THREE.IUniform<boolean>;
};

function moteGeometry(
	ground: THREE.BufferGeometry,
	cellSize: number,
	boardTransform: THREE.Vector4,
) {
	const geometry = new THREE.InstancedBufferGeometry();
	geometry.setIndex([0, 1, 2, 0, 2, 3]);
	geometry.setAttribute(
		"position",
		new THREE.Float32BufferAttribute(
			[-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0],
			3,
		),
	);
	geometry.instanceCount = 0;
	const {
		index,
		attributes: { position, boardUv },
	} = ground;
	if (!index?.count || !position || !boardUv || !(cellSize > 0))
		return geometry;

	// A ShapeGeometry mantém o contorno na ordem dos vértices e os
	// triângulos no índice. Sorteamos pela área, sem concentrar luz em quinas.
	const vertices = Array.from(
		{ length: position.count },
		(_, i) => new THREE.Vector2(position.getX(i), position.getZ(i)),
	);
	const edges = vertices.map(({ x, y }, i) => {
		const end = vertices[(i + 1) % vertices.length];
		return { x1: x, y1: y, x2: end.x, y2: end.y };
	});
	const triangles = [];
	let area = 0;
	for (let i = 0; i < index.count; i += 3) {
		const a = vertices[index.getX(i)];
		const b = vertices[index.getX(i + 1)];
		const c = vertices[index.getX(i + 2)];
		const size =
			Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) / 2;
		if (!size) continue;
		area += size;
		triangles.push({ a, b, c, until: area });
	}
	if (!area) return geometry;
	const count = THREE.MathUtils.clamp(
		Math.ceil((3 * area) / (cellSize * cellSize)),
		4,
		72,
	);
	const random = harborRandom(319);
	const placement = [];
	const bounds = new THREE.Box2().setFromPoints(vertices);
	const uvBounds = new THREE.Box2().setFromPoints(
		vertices.map((_, i) => new THREE.Vector2(boardUv.getX(i), boardUv.getY(i))),
	);
	const uvScale = uvBounds
		.getSize(new THREE.Vector2())
		.divide(bounds.getSize(new THREE.Vector2()));
	const uvOffset = uvBounds.min
		.clone()
		.sub(bounds.min.clone().multiply(uvScale));
	let face = 0;
	const point = new THREE.Vector2();
	for (let i = 0; i < count; i++) {
		const sample = ((i + random()) / count) * area;
		while (sample > triangles[face].until) face++;
		const { a, b, c } = triangles[face];
		point.lerpVectors(a, b, random()).lerp(c, 1 - Math.sqrt(random()));
		const u = point.x * uvScale.x + uvOffset.x;
		const v = point.y * uvScale.y + uvOffset.y;
		if (u < 0 || u > 1 || v < 0 || v > 1) continue;
		// O halo inteiro cabe no polígono mesmo com a câmera inclinada.
		let radius = cellSize * (0.078 + random() * 0.063);
		for (const edge of edges)
			radius = Math.min(radius, distanceToSegment(point, edge));
		if (radius < cellSize * 0.018) continue;
		placement.push(point.x, point.y, radius, random());
	}
	geometry.setAttribute(
		"mote",
		new THREE.InstancedBufferAttribute(new Float32Array(placement), 4),
	);
	geometry.instanceCount = placement.length / 4;
	boardTransform.set(uvScale.x, uvScale.y, uvOffset.x, uvOffset.y);
	return geometry;
}

export function createArcaneMotes(
	ground: THREE.BufferGeometry,
	uniforms: WaveUniforms,
	cellSize: number,
) {
	const boardTransform = new THREE.Vector4();
	const geometry = moteGeometry(ground, cellSize, boardTransform);
	const material = new THREE.ShaderMaterial({
		transparent: true,
		blending: THREE.AdditiveBlending,
		depthWrite: false,
		toneMapped: false,
		uniforms: {
			element: { value: 0 },
			waveSpeed: { value: AREA_EFFECTS.arcane.speed },
			...uniforms,
			cellSize: { value: cellSize },
			boardTransform: { value: boardTransform },
		},
		vertexShader: `
			attribute vec4 mote;
			uniform vec2 origin;
			uniform float radius, progress, cellSize, waveSpeed;
			uniform int element;
			uniform vec4 boardTransform;
			varying vec2 localPoint, anchorUV, mapUV;
			varying float intensity;
			void main() {
				float arrival = length(mote.xy - origin) / (radius * waveSpeed);
				float lifetime = element == 3 ? 0.31 : mix(0.26, 0.43, mote.w);
				float age = clamp((progress - arrival) / lifetime, 0.0, 1.0);
				intensity = smoothstep(0.0, 0.13, age) * (1.0 - smoothstep(0.21, 1.0, age));
				intensity *= 1.0 - smoothstep(0.83, 1.0, progress);
				float rise = cellSize * mix(0.2, 0.67, mote.w) * age * (2.0 - age);
				if (element == 1) rise *= (0.64+age*1.21);
				if (element == 2) rise *= 0.56;
				if (element == 3) rise *= 0.38;
				vec4 center = modelViewMatrix * vec4(mote.x, rise, mote.y, 1.0);
				// Um losango voltado para a câmera também permanece legível na vista de cima.
				float angle = element == 1 ? 0.45*sin(4.0*age + 6.28*mote.w)
					: element == 2 ? (mote.w-0.5)*1.8 : element == 3 ? 6.28*mote.w : 0.0;
				localPoint = mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * position.xy;
				vec2 offset = position.xy * mote.z * (1.0 - 0.4 * age);
				vec2 delta = vec2(dot(modelViewMatrix[0].xy, offset), dot(modelViewMatrix[2].xy, offset));
				anchorUV = mote.xy * boardTransform.xy + boardTransform.zw;
				mapUV = anchorUV + delta * boardTransform.xy;
				center.xy += offset;
				gl_Position = projectionMatrix * center;
			}
		`,
		fragmentShader: `
			uniform int element;
			uniform vec3 color;
			uniform sampler2D fogMask;
			uniform bool clipFog;
			varying vec2 localPoint, anchorUV, mapUV;
			varying float intensity;
			void main() {
				float r = length(localPoint);
				if (r >= 1.0 || intensity <= 0.0) discard;
				if (any(lessThan(mapUV, vec2(0.0))) || any(greaterThan(mapUV, vec2(1.0)))) discard;
				float reveal = clipFog ? 1.0 - max(texture2D(fogMask, anchorUV).a, texture2D(fogMask, mapUV).a) : 1.0;
				if (1.0 - reveal >= ${LIVE_FOG_CUTOFF}) discard;
				vec2 p = abs(localPoint);
				float cut = p.x * 2.5 + p.y;
				if (element == 1) cut = length(vec2(2.15*p.x,p.y)) + localPoint.y*0.22;
				if (element == 2) cut = max(p.x*2.5 + localPoint.y*0.49,-localPoint.y*1.33);
				if (element == 3) cut = min(p.x,p.y)*6.5 + max(p.x,p.y)*0.72;
				float core = 1.0 - smoothstep(0.13, element == 2 ? 0.47 : 0.79, cut);
				float halo = (1.0 - r) * (1.0 - r);
				gl_FragColor = vec4(mix(color, vec3(1.0), core), intensity * reveal * min(1.0, core + 0.62 * halo));
				#include <colorspace_fragment>
			}
		`,
	});
	const mesh = new THREE.Mesh(geometry, material);
	mesh.name = "studio-arcane-motes";
	mesh.visible = geometry.instanceCount > 0;
	mesh.frustumCulled = false;
	mesh.raycast = () => {};
	return mesh;
}
