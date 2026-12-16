import * as THREE from "three";
import { FX_LIMITS, MAX_CASTS } from "@/lib/vtt/spell-fx/budget";
import { drawSpellFx, fxDuration } from "@/lib/vtt/spell-fx/registry";
import type { ActiveSpell } from "@/lib/vtt/spell-fx/store";
import type {
	FxBlobLook,
	FxPen,
	FxPoint,
	FxScene,
	SpellFx,
} from "@/lib/vtt/spell-fx/types";
import { fogClip } from "./studio-spell-flight";

export type StudioSpellCast = Pick<
	ActiveSpell,
	| "id"
	| "casterTokenId"
	| "targetTokenIds"
	| "fx"
	| "tone"
	| "projectiles"
	| "startedAt"
>;
export type StudioSpellFx = {
	id: string;
	fx: SpellFx;
	scene: FxScene;
	startedAt: number;
};

const MAX_BLOBS = FX_LIMITS.blobs;
const MAX_GROUND = FX_LIMITS.grounds;
const MAX_STROKE_POINTS = FX_LIMITS.strokeVertices;
const MAX_FACE_VERTICES = FX_LIMITS.faceVertices;
/** Altura, em casas, até onde um traço conta como risco no chão. */
const UNDER = 0.1;
const LOOKS: Record<FxBlobLook, number> = {
	soft: 0,
	spark: 1,
	fire: 2,
	mist: 3,
	void: 4,
	flame: 5,
};

const noiseChunk = `
	float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
	float grain(vec2 p) {
		vec2 i = floor(p), f = fract(p);
		f = f * f * (3.0 - 2.0 * f);
		return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
	}
	float billow(vec2 p) { return grain(p) * 0.55 + grain(p * 2.1 + 7.0) * 0.3 + grain(p * 4.3 + 3.0) * 0.15; }
`;
// As cores do registro são as da tela. Com névoa a mesa desenha antes num alvo
// linear: sem esta volta a magia sairia lavada.
const inkChunk = `
	vec3 linearInk(vec3 c) {
		c = clamp(c, 0.0, 1.0);
		return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
	}
`;
const worldVertex = `
	varying vec2 boardPoint;
	uniform float cell;
	vec3 eyeAxis() { return vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]); }
	vec4 onBoard(vec3 world) {
		boardPoint = world.xz;
		return projectionMatrix * viewMatrix * vec4(world, 1.0);
	}
`;

function dynamic(size: number, count: number) {
	return new THREE.BufferAttribute(
		new Float32Array(size * count),
		size,
	).setUsage(THREE.DynamicDrawUsage);
}
function instanced(size: number, count: number) {
	return new THREE.InstancedBufferAttribute(
		new Float32Array(size * count),
		size,
	).setUsage(THREE.DynamicDrawUsage);
}

/**
 * Pena 3D: cinco malhas fixas recebem tudo o que os efeitos desenham. Nenhuma
 * geometria nasce por magia, e `dispose` devolve a memória de todas.
 */
export function mountStudioSpellFx(
	scene: THREE.Scene,
	cell: number,
	size?: { width: number; depth: number },
) {
	const uniforms = {
		cell: { value: cell },
		boardSize: { value: new THREE.Vector2(size?.width ?? 0, size?.depth ?? 0) },
		clipFog: { value: false },
		fogMask: { value: null as THREE.Texture | null },
	};
	// Cor pré-multiplicada: cada fragmento escolhe quanto soma luz e quanto
	// cobre o que está atrás. Fumaça e chama usam o mesmo material.
	const shared = {
		uniforms,
		transparent: true,
		depthWrite: false,
		toneMapped: false,
		side: THREE.DoubleSide,
		blending: THREE.CustomBlending,
		blendSrc: THREE.OneFactor,
		blendDst: THREE.OneMinusSrcAlphaFactor,
	} satisfies THREE.ShaderMaterialParameters;

	const quad = new THREE.PlaneGeometry(2, 2);
	const blobPlace = instanced(4, MAX_BLOBS);
	const blobColor = instanced(4, MAX_BLOBS);
	const blobLook = instanced(3, MAX_BLOBS);
	const blobs = new THREE.InstancedBufferGeometry();
	blobs.index = quad.index;
	blobs.setAttribute("position", quad.getAttribute("position"));
	blobs.setAttribute("place", blobPlace);
	blobs.setAttribute("tint", blobColor);
	blobs.setAttribute("look", blobLook);
	const blobMaterial = new THREE.ShaderMaterial({
		...shared,
		vertexShader: `
			${worldVertex}
			attribute vec4 place, tint;
			attribute vec3 look;
			varying vec2 local;
			varying vec4 ink;
			varying vec3 kind;
			void main() {
				local = position.xy;
				ink = tint;
				kind = look;
				vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
				vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
				vec3 middle = place.xyz * cell;
				vec3 world = middle + (right * position.x + up * position.y) * place.w * cell;
				boardPoint = world.xz;
				gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
				// O piso cortaria a mancha ao meio: só a profundidade vem para a frente.
				vec4 front = projectionMatrix * viewMatrix * vec4(world + eyeAxis() * place.w * cell, 1.0);
				gl_Position.z = front.z / front.w * gl_Position.w;
			}
		`,
		fragmentShader: `
			${fogClip}
			${inkChunk}
			${noiseChunk}
			varying vec2 local;
			varying vec4 ink;
			varying vec3 kind;
			void main() {
				clipSpell();
				float r = length(local);
				if (r >= 1.0) discard;
				float age = kind.y;
				vec3 color = ink.rgb;
				float a, cover;
				if (kind.x < 0.5) {
					a = pow(1.0 - r, 2.2) * ink.a;
					cover = 0.12;
				} else if (kind.x < 1.5) {
					float core = 1.0 - smoothstep(0.12, 0.42, r);
					a = max(core, pow(1.0 - r, 3.0) * 0.7) * ink.a;
					color = mix(color, vec3(1.0, 0.99, 0.94), core * 0.7);
					cover = 0.4;
				} else if (kind.x < 2.5) {
					// A labareda é comida por dentro: some em farrapos, não em fade.
					vec2 p = local * 1.9 + kind.z * 41.0 - vec2(0.0, age * 1.3);
					float body = billow(p) + (1.0 - r) * 0.85 - 0.42;
					float edge = mix(0.02, 0.62, age);
					float flame = smoothstep(edge, edge + 0.26, body) * (1.0 - smoothstep(0.75, 1.0, r));
					float heat = clamp(body * 1.15 - age * 1.1, 0.0, 1.0);
					color = mix(color * vec3(0.5, 0.22, 0.16), color, smoothstep(0.0, 0.32, heat));
					color = mix(color, vec3(1.0, 0.9, 0.6), smoothstep(0.38, 0.95, heat));
					a = flame * ink.a;
					cover = 0.82;
				} else if (kind.x > 4.5) {
					// Língua: base redonda, ponta que chicoteia e buracos que sobem.
					float y = local.y * 0.5 + 0.5;
					float x = local.x + (grain(vec2(kind.z * 43.0, y * 2.6 - age * 3.2)) - 0.5) * 1.1 * y;
					float wide = 0.6 * pow(max(0.0, 1.0 - y), 0.7) * sqrt(smoothstep(0.0, 0.3, y)) + 0.001;
					float body = 1.0 - abs(x) / wide + (billow(vec2(x * 2.4 + kind.z * 29.0, y * 2.6 - age * 3.6)) - 0.5) * 1.3;
					float flame = smoothstep(0.02, 0.3, body);
					float heat = clamp(body * (1.15 - y * 0.95), 0.0, 1.0);
					color = mix(color * vec3(0.62, 0.3, 0.2), color, smoothstep(0.05, 0.4, heat));
					color = mix(color, vec3(1.0, 0.92, 0.62), smoothstep(0.42, 0.85, heat));
					a = flame * ink.a;
					cover = 0.8;
				} else if (kind.x > 3.5) {
					// Bola de breu: borda roída que se mexe e um fio de luz em volta.
					float turn = atan(local.y, local.x);
					float rag = grain(vec2(turn * 2.2 + kind.z * 17.0, age * 5.0)) * 0.16;
					float body = 1.0 - smoothstep(0.74 - rag, 0.9 - rag, r);
					float rim = smoothstep(0.5 - rag, 0.8 - rag, r) * (1.0 - smoothstep(0.8 - rag, 1.0 - rag * 0.5, r));
					color = mix(vec3(0.012, 0.01, 0.022), color, rim * 0.75);
					a = max(body, rim * 0.6) * ink.a;
					cover = 1.0;
				} else {
					vec2 p = local * 1.5 + kind.z * 37.0 + vec2(age * 0.6, -age * 0.4);
					a = smoothstep(0.1, 0.85, billow(p) + 0.62 * (1.0 - r) - 0.15) * pow(1.0 - r, 0.85) * ink.a;
					cover = 0.9;
				}
				gl_FragColor = vec4(linearInk(color), 1.0);
				#include <colorspace_fragment>
				gl_FragColor = vec4(gl_FragColor.rgb * a, a * cover);
			}
		`,
	});

	const groundPlace = instanced(4, MAX_GROUND);
	const groundColor = instanced(4, MAX_GROUND);
	const groundSector = instanced(3, MAX_GROUND);
	const grounds = new THREE.InstancedBufferGeometry();
	grounds.index = quad.index;
	grounds.setAttribute("position", quad.getAttribute("position"));
	grounds.setAttribute("place", groundPlace);
	grounds.setAttribute("tint", groundColor);
	grounds.setAttribute("sector", groundSector);
	const groundMaterial = new THREE.ShaderMaterial({
		...shared,
		polygonOffset: true,
		polygonOffsetFactor: -1,
		polygonOffsetUnits: -1,
		vertexShader: `
			${worldVertex}
			attribute vec4 place, tint;
			attribute vec3 sector;
			varying vec2 local;
			varying vec4 ink;
			varying vec4 shape;
			void main() {
				// place: x, z, raio de dentro, raio de fora (em casas).
				local = position.xy * place.w;
				ink = tint;
				shape = vec4(place.zw, sector.xy);
				if (sector.z > 0.5) shape.x = -1.0;
				gl_Position = onBoard(vec3((place.x + local.x) * cell, 0.13, (place.y + local.y) * cell));
			}
		`,
		fragmentShader: `
			${fogClip}
			${inkChunk}
			${noiseChunk}
			varying vec2 local;
			varying vec4 ink;
			varying vec4 shape;
			void main() {
				clipSpell();
				float r = length(local);
				float outer = shape.y;
				float aa = max(fwidth(r), 0.004);
				bool shade = shape.x < 0.0;
				float inner = max(0.0, shape.x);
				float a = 1.0 - smoothstep(outer - aa, outer, r);
				float thin = inner / outer;
				if (inner > 0.0) a *= smoothstep(inner - aa, inner, r);
				float sweep = 1.0;
				if (shape.w < 3.1) {
					float turn = atan(local.y, local.x) - shape.z;
					turn = abs(atan(sin(turn), cos(turn)));
					sweep = 1.0 - smoothstep(shape.w - 0.045, shape.w, turn);
				}
				if (shade) {
					float rag = billow(local * 2.4);
					a = smoothstep(0.0, 0.55, (1.0 - r / outer) + rag * 0.55 - 0.34);
				} else if (thin < 0.6) {
					a *= shape.w < 3.1
						? 0.45 + 0.55 * billow(local * 3.0)
						: 1.0 - smoothstep(0.25, 1.0, r / outer);
				} else {
					float mid = (r - inner) / max(0.001, outer - inner);
					a *= 0.55 + 0.45 * mid;
				}
				a *= sweep * ink.a;
				if (a < 0.003) discard;
				gl_FragColor = vec4(linearInk(ink.rgb), 1.0);
				#include <colorspace_fragment>
				gl_FragColor = vec4(gl_FragColor.rgb * a, a * (shade ? 1.0 : 0.3));
			}
		`,
	});
	const strokes = new THREE.BufferGeometry();
	const strokePosition = dynamic(3, MAX_STROKE_POINTS);
	const strokeTangent = dynamic(3, MAX_STROKE_POINTS);
	const strokeSide = dynamic(3, MAX_STROKE_POINTS);
	const strokeColor = dynamic(4, MAX_STROKE_POINTS);
	const strokeIndex = new THREE.BufferAttribute(
		new Uint16Array(MAX_STROKE_POINTS * 3),
		1,
	).setUsage(THREE.DynamicDrawUsage);
	strokes.setAttribute("position", strokePosition);
	strokes.setAttribute("tangentDir", strokeTangent);
	strokes.setAttribute("side", strokeSide);
	strokes.setAttribute("tint", strokeColor);
	strokes.setIndex(strokeIndex);
	// Mesmos vértices, outra lista de triângulos: o traço rente ao chão desenha
	// antes do fogo e da fumaça, como na planta, e não por cima deles.
	const underIndex = new THREE.BufferAttribute(
		new Uint16Array(MAX_STROKE_POINTS * 3),
		1,
	).setUsage(THREE.DynamicDrawUsage);
	const unders = new THREE.BufferGeometry();
	for (const name of ["position", "tangentDir", "side", "tint"])
		unders.setAttribute(name, strokes.getAttribute(name));
	unders.setIndex(underIndex);
	const strokeMaterial = new THREE.ShaderMaterial({
		...shared,
		vertexShader: `
			${worldVertex}
			attribute vec3 tangentDir;
			attribute vec3 side;
			attribute vec4 tint;
			varying float across;
			varying float solid;
			varying vec4 ink;
			void main() {
				across = side.x;
				solid = side.z;
				ink = tint;
				vec3 eye = eyeAxis();
				vec3 normal = cross(eye, tangentDir);
				normal = length(normal) < 0.001 ? vec3(1,0,0) : normalize(normal);
				vec3 world = position * cell + normal * side.x * side.y * cell;
				gl_Position = onBoard(world);
				gl_Position.z -= 0.002 * gl_Position.w;
			}
		`,
		fragmentShader: `
			${fogClip}
			${inkChunk}
			varying float across;
			varying float solid;
			varying vec4 ink;
			void main() {
				clipSpell();
				float d = abs(across);
				if (solid > 0.5) {
					float body = (1.0 - smoothstep(0.7, 1.0, d)) * ink.a;
					gl_FragColor = vec4(linearInk(ink.rgb * (1.0 - 0.45 * d * d)), 1.0);
					#include <colorspace_fragment>
					gl_FragColor = vec4(gl_FragColor.rgb * body, body);
					return;
				}
				float core = 1.0 - smoothstep(0.0, 0.55, d);
				float a = (1.0 - smoothstep(0.35, 1.0, d)) * ink.a;
				vec3 color = mix(ink.rgb, vec3(1.0), core * 0.34);
				gl_FragColor = vec4(linearInk(color), 1.0);
				#include <colorspace_fragment>
				gl_FragColor = vec4(gl_FragColor.rgb * a, a * 0.42);
			}
		`,
	});

	const faces = new THREE.BufferGeometry();
	const facePosition = dynamic(3, MAX_FACE_VERTICES);
	const faceColor = dynamic(4, MAX_FACE_VERTICES);
	const faceRim = dynamic(2, MAX_FACE_VERTICES);
	faces.setAttribute("position", facePosition);
	faces.setAttribute("tint", faceColor);
	faces.setAttribute("rim", faceRim);
	const faceMaterial = new THREE.ShaderMaterial({
		...shared,
		vertexShader: `
			${worldVertex}
			attribute vec4 tint;
			attribute vec2 rim;
			varying vec4 ink;
			varying vec2 border;
			void main() {
				ink = tint;
				border = rim;
				gl_Position = onBoard(position * cell);
			}
		`,
		fragmentShader: `
			${fogClip}
			${inkChunk}
			varying vec4 ink;
			varying vec2 border;
			void main() {
				clipSpell();
				float line = 1.0 - smoothstep(0.0, max(0.1, fwidth(border.x) * 1.6), border.x);
				float a = min(1.0, ink.a * (1.0 + line * border.y * 0.9));
				vec3 color = mix(ink.rgb * (0.72 + 0.28 * border.x), vec3(1.0), line * border.y * 0.6);
				gl_FragColor = vec4(linearInk(color), 1.0);
				#include <colorspace_fragment>
				gl_FragColor = vec4(gl_FragColor.rgb * a, a * 0.78);
			}
		`,
	});

	const meshes = [
		new THREE.Mesh(grounds, groundMaterial),
		new THREE.Mesh(unders, strokeMaterial),
		new THREE.Mesh(faces, faceMaterial),
		new THREE.Mesh(blobs, blobMaterial),
		new THREE.Mesh(strokes, strokeMaterial),
	];
	const group = new THREE.Group();
	group.name = "studio-spell-fx";
	for (const [order, mesh] of meshes.entries()) {
		mesh.frustumCulled = false;
		mesh.raycast = () => {};
		mesh.renderOrder = 4 + order;
		group.add(mesh);
	}
	group.visible = false;
	scene.add(group);

	let blobCount = 0;
	let groundCount = 0;
	let strokePoints = 0;
	let strokeTriangles = 0;
	let underTriangles = 0;
	let faceVertices = 0;

	const pen: FxPen = {
		blob(at, radius, color, alpha, look = "soft", age = 0, seed = 0) {
			if (alpha <= 0.004 || radius <= 0 || blobCount >= MAX_BLOBS) return;
			blobPlace.setXYZW(blobCount, at[0], at[1], at[2], radius);
			blobColor.setXYZW(
				blobCount,
				color[0],
				color[1],
				color[2],
				Math.min(1, alpha),
			);
			blobLook.setXYZ(blobCount, LOOKS[look], age, seed);
			blobCount++;
		},
		ground(at, inner, outer, color, alpha, options) {
			if (alpha <= 0.004 || outer <= 0 || groundCount >= MAX_GROUND) return;
			groundPlace.setXYZW(groundCount, at[0], at[2], Math.max(0, inner), outer);
			groundColor.setXYZW(
				groundCount,
				color[0],
				color[1],
				color[2],
				Math.min(1, alpha),
			);
			groundSector.setXYZ(
				groundCount,
				options?.angle ?? 0,
				options?.spread ?? 4,
				options?.shade ? 1 : 0,
			);
			groundCount++;
		},
		stroke(points, from, to, color, alpha, matte) {
			const total = points.length;
			if (
				alpha <= 0.004 ||
				total < 2 ||
				strokePoints + total * 2 > MAX_STROKE_POINTS
			)
				return;
			const first = strokePoints;
			const under = points.every((point) => point[1] <= UNDER);
			for (let i = 0; i < total; i++) {
				const point = points[i];
				const a = points[Math.max(0, i - 1)];
				const b = points[Math.min(total - 1, i + 1)];
				const width = from + (to - from) * (i / (total - 1));
				for (const side of [-1, 1]) {
					strokePosition.setXYZ(strokePoints, point[0], point[1], point[2]);
					strokeTangent.setXYZ(
						strokePoints,
						b[0] - a[0],
						b[1] - a[1],
						b[2] - a[2],
					);
					strokeSide.setXYZ(strokePoints, side, width, matte ? 1 : 0);
					strokeColor.setXYZW(
						strokePoints,
						color[0],
						color[1],
						color[2],
						Math.min(1, alpha),
					);
					strokePoints++;
				}
				if (i === 0) continue;
				const v = first + i * 2;
				for (const index of [v - 2, v - 1, v, v, v - 1, v + 1])
					if (under) underIndex.setX(underTriangles++, index);
					else strokeIndex.setX(strokeTriangles++, index);
			}
		},
		face(points, color, alpha, edge = 0) {
			const total = points.length;
			if (
				alpha <= 0.004 ||
				total < 3 ||
				faceVertices + total * 3 > MAX_FACE_VERTICES
			)
				return;
			const middle: [number, number, number] = [0, 0, 0];
			for (const point of points)
				for (let axis = 0; axis < 3; axis++)
					middle[axis] += point[axis] / total;
			const push = (point: FxPoint, rim: number) => {
				facePosition.setXYZ(faceVertices, point[0], point[1], point[2]);
				faceColor.setXYZW(faceVertices, color[0], color[1], color[2], alpha);
				faceRim.setXY(faceVertices, rim, edge);
				faceVertices++;
			};
			for (let i = 0; i < total; i++) {
				push(middle, 1);
				push(points[i], 0);
				push(points[(i + 1) % total], 0);
			}
		},
	};

	function upload(attribute: THREE.BufferAttribute, count: number) {
		attribute.clearUpdateRanges();
		if (count > 0) {
			attribute.addUpdateRange(0, count * attribute.itemSize);
			attribute.needsUpdate = true;
		}
	}

	let playing: StudioSpellFx[] = [];
	function paint(now: number, reduced: boolean) {
		blobCount = groundCount = strokePoints = faceVertices = 0;
		strokeTriangles = underTriangles = 0;
		for (const { fx, scene: place, startedAt } of playing)
			drawSpellFx(pen, fx, place, now - startedAt, reduced);
		for (const attribute of [blobPlace, blobColor, blobLook])
			upload(attribute, blobCount);
		for (const attribute of [groundPlace, groundColor, groundSector])
			upload(attribute, groundCount);
		for (const attribute of [
			strokePosition,
			strokeTangent,
			strokeSide,
			strokeColor,
		])
			upload(attribute, strokePoints);
		upload(strokeIndex, strokeTriangles);
		upload(underIndex, underTriangles);
		for (const attribute of [facePosition, faceColor, faceRim])
			upload(attribute, faceVertices);
		blobs.instanceCount = blobCount;
		grounds.instanceCount = groundCount;
		strokes.setDrawRange(0, strokeTriangles);
		unders.setDrawRange(0, underTriangles);
		faces.setDrawRange(0, faceVertices);
		const counts = [
			groundCount,
			underTriangles,
			faceVertices,
			blobCount,
			strokeTriangles,
		];
		for (const [i, mesh] of meshes.entries()) mesh.visible = counts[i] > 0;
		group.visible = counts.some(Boolean);
	}

	return {
		setFogMask(texture: THREE.Texture | null) {
			uniforms.clipFog.value = texture !== null;
			uniforms.fogMask.value = texture;
		},
		play(cast: StudioSpellFx) {
			// Uma chuva de conjurações não acumula: ficam as quatro mais novas.
			playing = [...playing.filter(({ id }) => id !== cast.id), cast].slice(
				-MAX_CASTS,
			);
		},
		stop() {
			playing = [];
			group.visible = false;
		},
		tick(now: number, reduced = false) {
			if (!playing.length) return;
			playing = playing.filter(
				({ fx, scene: place, startedAt }) =>
					now - startedAt < fxDuration(fx, place, reduced),
			);
			paint(now, reduced);
		},
		get animating() {
			return playing.length > 0;
		},
		dispose() {
			playing = [];
			group.removeFromParent();
			quad.dispose();
			for (const mesh of meshes) {
				mesh.geometry.dispose();
				mesh.material.dispose();
			}
		},
	};
}
