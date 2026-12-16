import * as THREE from "three";
import type { VTTWall, WallPoint } from "@/lib/vtt/walls";
import type { StudioLightBounds } from "./studio-light-pool";

/** Alcance, em casas, da distância guardada no canal vermelho. */
export const GROUND_FIELD_REACH = 3;

export type StudioGroundGrid = {
	columns: number;
	rows: number;
	/** Texels por casa. */
	density: number;
	/** Distância até a parede mais próxima, em casas, limitada ao alcance. */
	distance: Float32Array;
	/** 1 dentro do recinto fechado pelas paredes, 0 do lado de fora. */
	inside: Uint8Array;
	enclosed: boolean;
};

/**
 * Lê o recinto direto das paredes da cena. Uma enchente parte da borda do mapa
 * e para nas paredes, portas e janelas. O que ela não alcança é interior.
 * Corredores em circuito cercam um vão sem piso. Quando a cena informa o piso,
 * esse vão volta a ser exterior, e pátio ou rua com piso contam como recinto.
 */
export function buildStudioGroundGrid(
	walls: readonly VTTWall[],
	{ width, top, bottom }: StudioLightBounds,
	cell: number,
	floor?: readonly { col: number; row: number }[],
	/** Numa gruta, a casa de parede pintada atrás do paredão é rocha, não piso. */
	carved = false,
): StudioGroundGrid | undefined {
	const depth = bottom - top;
	if (!(width > 0 && depth > 0 && cell > 0)) return;
	const density = Math.min(12, (768 * cell) / Math.max(width, depth));
	const columns = Math.ceil((width / cell) * density);
	const rows = Math.ceil((depth / cell) * density);
	const distance = new Float32Array(columns * rows).fill(GROUND_FIELD_REACH);
	const barrier = new Uint8Array(columns * rows);
	const reach = GROUND_FIELD_REACH * density;
	for (const wall of walls) {
		const ax = (wall.x1 / cell) * density;
		const ay = ((wall.y1 - top) / cell) * density;
		const dx = (wall.x2 / cell) * density - ax;
		const dy = ((wall.y2 - top) / cell) * density - ay;
		const span = dx * dx + dy * dy;
		if (!Number.isFinite(span) || span === 0) continue;
		// O vão da porta conduz a passagem e não recebe sombra de rodapé.
		const margin = wall.kind === "door" ? 1 : reach;
		const fromCol = Math.max(0, Math.floor(Math.min(ax, ax + dx) - margin));
		const toCol = Math.min(columns, Math.ceil(Math.max(ax, ax + dx) + margin));
		const fromRow = Math.max(0, Math.floor(Math.min(ay, ay + dy) - margin));
		const toRow = Math.min(rows, Math.ceil(Math.max(ay, ay + dy) + margin));
		for (let row = fromRow; row < toRow; row++) {
			for (let col = fromCol; col < toCol; col++) {
				const x = col + 0.5 - ax;
				const y = row + 0.5 - ay;
				const t = Math.min(1, Math.max(0, (x * dx + y * dy) / span));
				const gap = Math.hypot(x - dx * t, y - dy * t);
				const index = row * columns + col;
				// Meio texel na diagonal fecha também as paredes inclinadas.
				if (gap <= 0.75) barrier[index] = 1;
				if (wall.kind !== "door")
					distance[index] = Math.min(distance[index], gap / density);
			}
		}
	}

	const inside = new Uint8Array(columns * rows).fill(1);
	const queue: number[] = [];
	const visit = (col: number, row: number) => {
		if (col < 0 || row < 0 || col >= columns || row >= rows) return;
		const index = row * columns + col;
		if (!inside[index] || barrier[index]) return;
		inside[index] = 0;
		queue.push(index);
	};
	for (let col = 0; col < columns; col++) {
		visit(col, 0);
		visit(col, rows - 1);
	}
	for (let row = 0; row < rows; row++) {
		visit(0, row);
		visit(columns - 1, row);
	}
	for (let index = queue.pop(); index !== undefined; index = queue.pop()) {
		const col = index % columns;
		const row = Math.floor(index / columns);
		visit(col - 1, row);
		visit(col + 1, row);
		visit(col, row - 1);
		visit(col, row + 1);
	}
	if (floor?.length) {
		const paved = new Set(floor.map(({ col, row }) => `${col},${row}`));
		const seen = new Uint8Array(inside.length);
		for (let start = 0; start < inside.length; start++) {
			if (!inside[start] || barrier[start] || seen[start]) continue;
			const pocket = [start];
			seen[start] = 1;
			let floored = 0;
			let deep = 0;
			for (const index of pocket) {
				const col = index % columns;
				const row = Math.floor(index / columns);
				// Junto ao paredão a casa pintada pode ser parede. Vale o miolo.
				if (!carved || distance[index] >= 1.1) {
					deep++;
					if (
						paved.has(
							`${Math.floor((col + 0.5) / density)},${Math.floor((row + 0.5) / density)}`,
						)
					)
						floored++;
				}
				for (const next of [
					col > 0 ? index - 1 : -1,
					col < columns - 1 ? index + 1 : -1,
					index - columns,
					index + columns,
				]) {
					if (next < 0 || next >= inside.length) continue;
					if (!inside[next] || barrier[next] || seen[next]) continue;
					seen[next] = 1;
					pocket.push(next);
				}
			}
			if (deep > 0 && floored <= (carved ? deep / 2 : 0))
				for (const index of pocket) inside[index] = 0;
		}
		for (let index = 0; index < inside.length; index++) {
			if (inside[index] || barrier[index]) continue;
			if (carved && distance[index] < 1.1) continue;
			const col = Math.floor(((index % columns) + 0.5) / density);
			const row = Math.floor((Math.floor(index / columns) + 0.5) / density);
			if (paved.has(`${col},${row}`)) inside[index] = 1;
		}
	}
	return {
		columns,
		rows,
		density,
		distance,
		inside,
		enclosed: inside.some((value, index) => value === 1 && !barrier[index]),
	};
}

const floors = new Set([
	"crypt-floor",
	"crypt-inlay",
	"studio-crypt-floor",
	"studio-timber-floor",
	"studio-timber-sills",
	"tavern-oak-floor",
]);
const walls3D = new Set([
	"crypt-walls",
	"studio-masonry",
	"studio-wall-mortar",
]);
const cliffs = new Set(["studio-cavern-rock", "studio-cavern-boulders"]);

type FieldRole = "plan" | "floor" | "wall" | "cliff" | "object" | "terrain";

const fieldVertex = /* glsl */ `
	#include <project_vertex>
	vec4 groundPosition = vec4(transformed, 1.0);
	#ifdef USE_INSTANCING
		groundPosition = instanceMatrix * groundPosition;
	#endif
	groundPosition = modelMatrix * groundPosition;
	vGround = vec3((groundPosition.xz - groundRect.xy) * groundRect.zw, groundPosition.y / groundCell);
`;

const sampleField = /* glsl */ `
	#include <normal_fragment_maps>
	vec2 groundField = texture2D(groundMap, vGround.xy).rg;
	float groundGap = groundField.r * ${GROUND_FIELD_REACH.toFixed(1)};
	float groundInside = smoothstep(0.3, 0.7, groundField.g);
	// A inclinação vem da face, não da normal suavizada. Assim o chanfro de cada
	// bloco não passa por capa da parede.
	vec3 groundFace = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
	float groundUp = abs(inverseTransformDirection(groundFace, viewMatrix).y);
`;

// O encontro com a parede escurece e esfria. O centro, por onde se anda,
// fica mais claro e conduz o olhar entre as portas.
const floorShading = /* glsl */ `
	float seam = exp(-max(0.0, groundGap - 0.13) * 4.4);
	float tread = smoothstep(0.35, 1.7, groundGap);
	diffuseColor.rgb *= (0.86 + 0.24 * tread) * mix(vec3(1.0), vec3(0.25, 0.27, 0.32), seam);
`;

const shading: Record<FieldRole, string> = {
	floor: floorShading,
	// O piso pintado na planta é quase preto. Levante as sombras do desenho para a
	// tocha ter o que iluminar, sem estourar o calçamento claro.
	plan: /* glsl */ `
		diffuseColor.rgb = 1.3 * pow(diffuseColor.rgb, vec3(0.66));
		${floorShading}
	`,
	// A face interna prende a sombra no pé. A externa some na rocha e deixa a
	// atenção na sala. A capa clara desenha o contorno do recinto.
	wall: /* glsl */ `
		float cap = smoothstep(0.82, 0.95, groundUp) * step(0.12, vGround.z);
		float foot = 1.0 - smoothstep(0.0, 0.5, vGround.z);
		float inner = 1.0 - 0.56 * foot * foot;
		float outer = mix(0.2, 0.52, smoothstep(0.0, 1.6, vGround.z));
		diffuseColor.rgb *= mix(mix(outer, inner, groundInside), 1.24, cap);
	`,
	// O paredão se confunde com o maciço. Só o pé, do lado de dentro, prende sombra.
	cliff: /* glsl */ `
		float foot = 1.0 - smoothstep(0.0, 0.75, vGround.z);
		diffuseColor.rgb *= mix(1.0 - 0.62 * foot * foot * groundInside, 1.18, smoothstep(0.6, 0.95, groundUp) * step(0.5, vGround.z));
	`,
	// A rocha só escurece no encontro com a parede. O recinto corta a luz interna.
	terrain: /* glsl */ `
		diffuseColor.rgb *= 1.0 - 0.6 * exp(-groundGap * 2.6);
	`,
	object: /* glsl */ `
		float foot = 1.0 - smoothstep(0.0, 0.34, vGround.z);
		diffuseColor.rgb *= 1.0 - 0.5 * foot * foot * (1.0 - smoothstep(0.5, 0.9, groundUp));
	`,
};

const pointLightCall =
	"getPointLightInfo( pointLight, geometryPosition, directLight );";

const shade = "RE_Direct( directLight,";

/**
 * As tochas não têm mapa de sombra. O recinto impede que iluminem o lado de fora.
 * Uma luz que não alcança o ponto também não passa pelo cálculo do material.
 */
export function enclosePointLights(chunk: string) {
	const call = chunk.indexOf(pointLightCall);
	const use = chunk.indexOf(shade, call);
	if (call < 0 || use < 0) return chunk;
	return `${chunk.slice(0, use)}if ( directLight.visible && groundInside > 0.0 ) ${chunk.slice(use)}`.replace(
		pointLightCall,
		`${pointLightCall}\n\t\tdirectLight.color *= groundInside;`,
	);
}

export type StudioSceneryMesh = THREE.Mesh<
	THREE.BufferGeometry,
	THREE.MeshStandardMaterial
>;

/** Peças opacas já montadas. Chame antes das miniaturas, que ficam de fora. */
export function studioScenery(scene: THREE.Scene) {
	const scenery: StudioSceneryMesh[] = [];
	scene.traverse((node) => {
		if (
			node instanceof THREE.Mesh &&
			node.material instanceof THREE.MeshStandardMaterial &&
			!node.material.transparent
		)
			scenery.push(node);
	});
	return scenery;
}

export function createStudioGroundField(
	walls: readonly VTTWall[],
	bounds: StudioLightBounds,
	project: (point: WallPoint) => THREE.Vector3,
	cell: number,
	floor?: readonly { col: number; row: number }[],
	carved = false,
) {
	const grid = buildStudioGroundGrid(walls, bounds, cell, floor, carved);
	if (!grid?.enclosed) return;
	const { columns, rows, distance, inside } = grid;
	const pixels = new Uint8Array(columns * rows * 4);
	for (let index = 0; index < distance.length; index++) {
		pixels[index * 4] = Math.round(
			(distance[index] / GROUND_FIELD_REACH) * 255,
		);
		pixels[index * 4 + 1] = inside[index] * 255;
		pixels[index * 4 + 3] = 255;
	}
	const texture = new THREE.DataTexture(
		pixels,
		columns,
		rows,
		THREE.RGBAFormat,
	);
	texture.name = "studio-ground-field";
	texture.magFilter = texture.minFilter = THREE.LinearFilter;
	texture.needsUpdate = true;
	const origin = project({ x: 0, y: bounds.top });
	const extent = project({ x: bounds.width, y: bounds.bottom }).sub(origin);
	const unit = (extent.x * cell) / bounds.width;
	const rect = new THREE.Vector4(
		origin.x,
		origin.z,
		1 / extent.x,
		1 / extent.z,
	);
	const materials = new WeakSet<THREE.MeshStandardMaterial>();
	let left = columns,
		right = 0,
		near = rows,
		far = 0;
	for (let index = 0; index < inside.length; index++) {
		if (!inside[index]) continue;
		const col = index % columns;
		const row = Math.floor(index / columns);
		left = Math.min(left, col);
		right = Math.max(right, col + 1);
		near = Math.min(near, row);
		far = Math.max(far, row + 1);
	}
	const world = (col: number, row: number) =>
		new THREE.Vector3(
			origin.x + (col / grid.density) * unit,
			0,
			origin.z + (row / grid.density) * unit,
		);
	return {
		grid,
		unit,
		origin,
		texture,
		rect,
		/** Retângulo do mundo que contém todas as salas fechadas. */
		enclosure: new THREE.Box3(world(left, near), world(right, far)),
		/** Pontos de piso e de topo de parede que cercam as salas. */
		outline(wallHeight: number) {
			const points: THREE.Vector3[] = [];
			const stride = Math.max(1, Math.round(grid.density));
			for (let row = 0; row < rows; row += stride)
				for (let col = 0; col < columns; col += stride) {
					if (!inside[row * columns + col]) continue;
					for (const [dx, dz] of [
						[0, 0],
						[stride, 0],
						[0, stride],
						[stride, stride],
					]) {
						const point = world(col + dx, row + dz);
						points.push(point, point.clone().setY(wallHeight * unit));
					}
				}
			return points;
		},
		bind(material: THREE.MeshStandardMaterial, role: FieldRole) {
			if (materials.has(material)) return;
			materials.add(material);
			const previous = material.onBeforeCompile;
			const key = material.customProgramCacheKey();
			material.customProgramCacheKey = () => `${key}-studio-ground-${role}`;
			material.onBeforeCompile = (shader, renderer) => {
				previous.call(material, shader, renderer);
				shader.uniforms.groundMap = { value: texture };
				shader.uniforms.groundRect = { value: rect };
				shader.uniforms.groundCell = { value: unit };
				shader.vertexShader = /* glsl */ `
					uniform vec4 groundRect;
					uniform float groundCell;
					varying vec3 vGround;
					${shader.vertexShader.replace("#include <project_vertex>", fieldVertex)}
				`;
				shader.fragmentShader = /* glsl */ `
					uniform sampler2D groundMap;
					varying vec3 vGround;
					${shader.fragmentShader
						.replace(
							"#include <normal_fragment_maps>",
							`${sampleField}${shading[role]}`,
						)
						.replace(
							"#include <lights_fragment_begin>",
							// Lá fora nenhuma luz de sala chega. Pular o cálculo inteiro
							// paga a área extra que a rocha ocupa na tela.
							role === "terrain"
								? THREE.ShaderChunk.lights_fragment_begin.replace(
										"#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )",
										"#if 0",
									)
								: enclosePointLights(THREE.ShaderChunk.lights_fragment_begin),
						)}
				`;
			};
			material.needsUpdate = true;
		},
		bindScenery(scenery: readonly StudioSceneryMesh[]) {
			for (const node of scenery)
				this.bind(
					node.material,
					node.name === "studio-floor"
						? "plan"
						: floors.has(node.name)
							? "floor"
							: walls3D.has(node.name)
								? "wall"
								: cliffs.has(node.name)
									? "cliff"
									: "object",
				);
		},
		dispose() {
			texture.dispose();
		},
	};
}

export type StudioGroundField = NonNullable<
	ReturnType<typeof createStudioGroundField>
>;
