import * as THREE from "three";
import { harborRandom } from "./harbor-layout";
import type { StudioCutawayWall } from "./studio-wall-cutaway";

type Segment = {
	start: THREE.Vector3;
	axis: THREE.Vector3;
	center: THREE.Vector3;
	angle: number;
	length: number;
};

function rockGeometry() {
	const random = harborRandom(71519);
	const levels = [0, 0.24, 0.56, 0.82, 1];
	const radii = [0.56, 0.57, 0.53, 0.45, 0.35];
	const sides = 9;
	const rings = levels.map((height, row) =>
		Array.from({ length: sides }, (_, index) => {
			const angle = (index / sides) * Math.PI * 2 + (random() - 0.5) * 0.15;
			const radius = radii[row] * (0.83 + random() * 0.37);
			return new THREE.Vector3(
				Math.cos(angle) * radius + row * 0.018,
				height - (row === 0 ? 0 : random() * 0.19),
				Math.sin(angle) * radius + Math.sin(row * 1.6) * 0.07,
			);
		}),
	);
	const positions: number[] = [];
	const uv: number[] = [];
	function triangle(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) {
		for (const v of [a, b, c]) {
			positions.push(v.x, v.y, v.z);
			uv.push(v.x * 0.61 + v.z * 0.49 + 0.5, v.y * 0.7 + v.z * 0.24);
		}
	}
	for (let row = 0; row < levels.length - 1; row++)
		for (let i = 0; i < sides; i++) {
			const next = (i + 1) % sides;
			const [low, high] = [rings[row], rings[row + 1]];
			triangle(low[i], high[i], high[next]);
			triangle(low[i], high[next], low[next]);
		}
	const top = rings[levels.length - 1];
	const crown = new THREE.Vector3(0.09, 1.015, -0.04);
	for (let i = 0; i < sides; i++) triangle(top[i], crown, top[(i + 1) % sides]);
	const geometry = new THREE.BufferGeometry()
		.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
		.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
	geometry.computeVertexNormals();
	return geometry;
}

type Rock = {
	point: THREE.Vector3;
	angle: number;
	size: THREE.Vector3;
	color: THREE.Color;
};

function lattice(x: number, y: number, z: number) {
	const hash =
		Math.imul(x, 374761393) ^
		Math.imul(y, 668265263) ^
		Math.imul(z, 1274126177);
	const mixed = Math.imul(hash ^ (hash >>> 13), 1103515245);
	return ((mixed ^ (mixed >>> 16)) >>> 0) / 4294967295 - 0.5;
}

/** Ruído no espaço do mapa. Trechos vizinhos recebem o mesmo valor na emenda. */
export function rockNoise(x: number, y: number, z: number) {
	const [ix, iy, iz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
	const smooth = (value: number) => value * value * (3 - 2 * value);
	const [tx, ty, tz] = [smooth(x - ix), smooth(y - iy), smooth(z - iz)];
	const { lerp } = THREE.MathUtils;
	const layer = (dz: number) =>
		lerp(
			lerp(lattice(ix, iy, iz + dz), lattice(ix + 1, iy, iz + dz), tx),
			lerp(lattice(ix, iy + 1, iz + dz), lattice(ix + 1, iy + 1, iz + dz), tx),
			ty,
		);
	return lerp(layer(0), layer(1), tz);
}

// Corte do paredão, do pé de um lado ao pé do outro: afastamento e altura.
const profile = [
	[-0.4, -0.04],
	[-0.38, 0.17],
	[-0.35, 0.36],
	[-0.34, 0.55],
	[-0.31, 0.74],
	[-0.24, 0.9],
	[-0.09, 1],
	[0.09, 1],
	[0.24, 0.9],
	[0.31, 0.74],
	[0.34, 0.55],
	[0.35, 0.36],
	[0.38, 0.17],
	[0.4, -0.04],
] as const;

/**
 * Paredão de gruta. Cada parede vira um trecho de rocha contínua, deslocado por
 * um ruído comum a todo o mapa. Por isso as emendas somem nas curvas, e cada
 * trecho ainda pode baixar sozinho para revelar quem está atrás.
 */
export function createStudioCavernWalls(
	root: THREE.Group,
	material: THREE.MeshStandardMaterial,
	unit: number,
) {
	const random = harborRandom(70981);
	const rocks: Rock[] = [];
	const positions: number[] = [];
	const colors: number[] = [];
	const uv: number[] = [];
	const indices: number[] = [];
	const surface = material.clone();
	surface.vertexColors = true;
	surface.flatShading = true;
	let cliff: THREE.Mesh<THREE.BufferGeometry> | undefined;
	let batch: THREE.InstancedMesh | undefined;
	const color = new THREE.Color();

	function extrude({ start, axis, length }: Segment) {
		const first = positions.length / 3;
		// As pontas avançam sobre o trecho vizinho e fecham os cantos.
		const overlap = unit * 0.17;
		const rings = Math.max(
			3,
			Math.ceil((length + overlap * 2) / (unit * 0.21)),
		);
		const across = new THREE.Vector3(-axis.z, 0, axis.x);
		for (let ring = 0; ring <= rings; ring++) {
			const along = -overlap + ((length + overlap * 2) * ring) / rings;
			const x = start.x + axis.x * along;
			const z = start.z + axis.z * along;
			const [u, w] = [x / unit, z / unit];
			const crest =
				1.36 +
				rockNoise(u * 0.55, 3, w * 0.55) * 0.75 +
				rockNoise(u * 2.1, 9, w * 2.1) * 0.34;
			// Engrossar junto às pontas arredonda os cantos em esquadro da grade.
			const corner = Math.max(0, Math.min(along, length - along)) / unit;
			const swell = 1 + 0.55 * Math.exp(-corner * corner * 5);
			const drift = rockNoise(u * 0.43, 31, w * 0.43) * 0.3;
			const end = ring === 0 || ring === rings ? 0.82 : 1;
			for (const [offset, level] of profile) {
				const y = level * crest;
				const side = Math.sign(offset);
				const px = u + across.x * offset;
				const pz = w + across.z * offset;
				// Camadas quase horizontais avançam e recuam, como rocha assentada.
				const bed = y * 4.1 + rockNoise(px * 0.8, y, pz * 0.8) * 1.5;
				const strata = THREE.MathUtils.smoothstep(
					Math.abs((bed - Math.floor(bed)) * 2 - 1),
					0.15,
					0.8,
				);
				const rough =
					rockNoise(px * 1.15, y * 1.1, pz * 1.15) * 0.34 +
					rockNoise(px * 3.3, y * 3, pz * 3.3) * 0.17 -
					strata * 0.075;
				const reach =
					(offset * swell +
						drift +
						side * rough * Math.min(1, level * 3 + 0.35)) *
					end;
				const lift =
					level > 0.8 ? rockNoise(px * 2.7, 21, pz * 2.7) * 0.28 * level : 0;
				positions.push(
					x + across.x * reach * unit,
					(y + lift) * end * unit,
					z + across.z * reach * unit,
				);
				uv.push(along / unit / 2.2, (y + Math.abs(offset)) / 2.2);
				const vein = rockNoise(px * 0.45, y * 0.9 + 40, pz * 0.45) + 0.5;
				const moss =
					THREE.MathUtils.smoothstep(level, 0.7, 1) *
					THREE.MathUtils.smoothstep(
						rockNoise(px * 0.7 + 50, 5, pz * 0.7),
						0.1,
						0.34,
					);
				color.setHSL(
					THREE.MathUtils.lerp(0.09, 0.07, vein),
					0.05 + vein * 0.06,
					(0.37 + level * 0.13 + vein * 0.1) * (1 - strata * 0.34),
					THREE.SRGBColorSpace,
				);
				colors.push(
					color.r * (1 - moss * 0.3),
					color.g * (1 - moss * 0.06),
					color.b * (1 - moss * 0.45),
				);
			}
		}
		const span = profile.length;
		for (let ring = 0; ring < rings; ring++)
			for (let step = 0; step < span - 1; step++) {
				const a = first + ring * span + step;
				const b = a + span;
				// Alternar a diagonal quebra o padrão de fitas.
				if ((ring + step) % 2) indices.push(a, a + 1, b, a + 1, b + 1, b);
				else indices.push(a, a + 1, b + 1, a, b + 1, b);
			}
		for (const ring of [0, rings])
			for (let step = 1; step < span - 1; step++) {
				const base = first + ring * span;
				if (ring) indices.push(base, base + step, base + step + 1);
				else indices.push(base, base + step + 1, base + step);
			}
		return [first, positions.length / 3] as const;
	}

	return {
		add(segment: Segment): StudioCutawayWall {
			const [first, end] = extrude(segment);
			const across = new THREE.Vector3(-segment.axis.z, 0, segment.axis.x);
			// Blocos caídos no pé. Ficam fora do recorte: são baixos demais para cobrir
			// uma miniatura.
			const boulders = Math.floor(segment.length / unit / 1.6 + random());
			for (let index = 0; index < boulders; index++) {
				const size = unit * (0.16 + random() ** 2 * 0.34);
				rocks.push({
					point: segment.start
						.clone()
						.addScaledVector(segment.axis, segment.length * random())
						.addScaledVector(
							across,
							unit * (0.36 + random() * 0.1) * (random() < 0.5 ? -1 : 1),
						),
					angle: random() * Math.PI,
					size: new THREE.Vector3(size * 1.2, size * 0.75, size),
					color: new THREE.Color().setHSL(
						0.09,
						0.06,
						0.27 + random() * 0.12,
						THREE.SRGBColorSpace,
					),
				});
			}
			return {
				center: segment.center,
				angle: segment.angle,
				width: segment.length,
				height: unit * 1.7,
				depth: unit * 0.78,
				applyHeight(factor) {
					const target = cliff?.geometry.getAttribute("position");
					if (!target) return;
					for (let index = first; index < end; index++)
						target.setY(index, positions[index * 3 + 1] * factor);
					target.needsUpdate = true;
				},
			};
		},
		finish() {
			if (!indices.length) return;
			const geometry = new THREE.BufferGeometry()
				.setAttribute(
					"position",
					new THREE.Float32BufferAttribute(positions, 3),
				)
				.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
				.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3))
				.setIndex(indices);
			geometry.computeVertexNormals();
			cliff = new THREE.Mesh(geometry, surface);
			cliff.name = "studio-cavern-rock";
			cliff.castShadow = cliff.receiveShadow = true;
			root.add(cliff);
			if (!rocks.length) return;
			batch = new THREE.InstancedMesh(rockGeometry(), material, rocks.length);
			batch.name = "studio-cavern-boulders";
			batch.castShadow = batch.receiveShadow = true;
			const pose = new THREE.Object3D();
			for (const [index, rock] of rocks.entries()) {
				pose.position.copy(rock.point);
				pose.rotation.y = rock.angle;
				pose.scale.copy(rock.size);
				pose.updateMatrix();
				batch.setMatrixAt(index, pose.matrix);
				batch.setColorAt(index, rock.color);
			}
			root.add(batch);
		},
		dispose() {
			surface.dispose();
			cliff?.geometry.dispose();
			batch?.geometry.dispose();
			batch?.dispose();
		},
	};
}
