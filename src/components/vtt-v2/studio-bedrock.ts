import * as THREE from "three";
import { harborRandom } from "./harbor-layout";
import { rockNoise } from "./studio-cavern-wall";
import type { StudioGroundField } from "./studio-ground-field";
import { studioInteriorGrain } from "./studio-interior-textures";
import type { StudioCutawayWall } from "./studio-wall-cutaway";

const shoulder = 2.1;
const rubbleLimit = 260;

type Surroundings = "rock" | "earth" | "cavern";

const palette = {
	rock: { hue: 0.58, saturation: 0.05, near: 0.4, far: 0.21 },
	cavern: { hue: 0.1, saturation: 0.06, near: 0.36, far: 0.16 },
	earth: { hue: 0.085, saturation: 0.17, near: 0.33, far: 0.17 },
} satisfies Record<
	Surroundings,
	{ hue: number; saturation: number; near: number; far: number }
>;

/**
 * Terreno em volta das salas. Ele nasce no pé das paredes, quebra em degraus de
 * pedra e cai para o escuro antes da borda do mapa. É opaco em profundidade, então
 * a névoa do mestre cobre a rocha como cobre as paredes.
 */
export function mountStudioBedrock(
	scene: THREE.Scene,
	field: StudioGroundField,
	surroundings: Surroundings,
	exposure = 1,
	/** Altura, em casas, da rocha junto à parede. Grutas são escavadas no maciço. */
	rise = 0,
) {
	const { grid, unit, origin } = field;
	// O maciço das grutas fica à altura da parede e precisa de mais recorte.
	const step = rise ? 3 : 2;
	const reach = rise ? 2.8 : shoulder;
	const columns = Math.floor((grid.columns / grid.density) * step);
	const rows = Math.floor((grid.rows / grid.density) * step);
	const random = harborRandom(columns * 7919 + rows * 104729 + 17);
	const noise = Float32Array.from(
		{ length: (columns + 1) * (rows + 1) },
		random,
	);
	const at = (col: number, row: number) => row * (columns + 1) + col;
	const positions: number[] = [];
	const uv: number[] = [];
	const colors: number[] = [];
	const visible = new Float32Array((columns + 1) * (rows + 1));
	const buried = new Uint8Array(visible.length);
	const color = new THREE.Color();
	const tone = palette[surroundings];
	const drop = surroundings === "earth" ? 0.22 : 0.95;
	for (let row = 0; row <= rows; row++) {
		for (let col = 0; col <= columns; col++) {
			const index = at(col, row);
			const gridCol = Math.min(
				grid.columns - 1,
				Math.round((col / step) * grid.density),
			);
			const gridRow = Math.min(
				grid.rows - 1,
				Math.round((row / step) * grid.density),
			);
			const sample = gridRow * grid.columns + gridCol;
			const gap = grid.distance[sample];
			buried[index] = grid.inside[sample] && gap > 0.5 ? 1 : 0;
			const border = Math.min(col, row, columns - col, rows - row) / step;
			const grit = noise[index];
			const away = THREE.MathUtils.smoothstep(gap + grit * 0.35, 0.3, reach);
			visible[index] =
				(1 -
					THREE.MathUtils.smoothstep(
						gap + grit * 0.4,
						rise ? 1.5 : 1.15,
						reach,
					)) *
				THREE.MathUtils.smoothstep(border, 0, 0.7);
			// Degraus irregulares dão silhueta de rocha cortada, sem ultrapassar o piso.
			const ledge = Math.round(away * 3 + grit * 0.8) / 3;
			const u = col / step;
			const v = row / step;
			const crag = rise
				? rockNoise(u * 0.6, 7, v * 0.6) + rockNoise(u * 1.9, 13, v * 1.9) * 0.6
				: 0;
			const height = grid.inside[sample]
				? -0.14
				: rise
					? rise *
							THREE.MathUtils.smoothstep(gap, 0.05, 0.4) *
							(1 + crag * 0.62 + (grit - 0.5) * 0.14) -
						Math.round(
							THREE.MathUtils.smoothstep(gap + crag * 0.5, 1.1, reach) * 4,
						) *
							0.45
					: -0.045 - drop * ledge * away - grit * 0.07;
			const jitter = gap > 0.45 && border > 0.2 ? 0.62 / step : 0;
			positions.push(
				origin.x + (col / step + (grit - 0.5) * jitter) * unit,
				height * unit,
				origin.z +
					(row / step + (noise[(index * 7) % noise.length] - 0.5) * jitter) *
						unit,
			);
			uv.push(col / step / 2.3, row / step / 2.3);
			color.setHSL(
				tone.hue + (grit - 0.5) * 0.04,
				tone.saturation,
				THREE.MathUtils.lerp(tone.near, tone.far, away) *
					(0.82 + grit * 0.36 + crag * 0.3),
				THREE.SRGBColorSpace,
			);
			colors.push(color.r, color.g, color.b, visible[index]);
		}
	}
	const indices: number[] = [];
	for (let row = 0; row < rows; row++) {
		for (let col = 0; col < columns; col++) {
			const corners = [
				at(col, row),
				at(col, row + 1),
				at(col + 1, row + 1),
				at(col + 1, row),
			];
			if (
				corners.every((index) => buried[index]) ||
				corners.every((index) => visible[index] === 0)
			)
				continue;
			const [a, b, c, d] = corners;
			if ((col + row) % 2) indices.push(a, b, d, b, c, d);
			else indices.push(a, b, c, a, c, d);
		}
	}
	if (!indices.length) return;
	const geometry = new THREE.BufferGeometry()
		.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
		.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
		.setAttribute("color", new THREE.Float32BufferAttribute(colors, 4))
		.setIndex(indices);
	geometry.computeVertexNormals();
	const grain = studioInteriorGrain("stone");
	grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
	const material = new THREE.MeshStandardMaterial({
		map: grain,
		vertexColors: true,
		transparent: true,
		flatShading: true,
		roughness: 1,
	});
	material.color.setScalar(exposure);
	field.bind(material, "terrain");
	const rock = new THREE.Mesh(geometry, material);
	rock.name = "studio-bedrock";
	rock.receiveShadow = true;
	rock.renderOrder = -2;
	rock.raycast = () => {};
	scene.add(rock);

	// Entulho encostado nas paredes pelo lado de fora. Quebra a linha reta do pé
	// e dá escala, sem ocupar casa em que alguém possa andar.
	const rubble: THREE.Matrix4[] = [];
	const pose = new THREE.Object3D();
	const attempts = Math.min(6000, columns * rows);
	// No maciço alto o entulho ficaria enterrado.
	const limit = rise
		? 0
		: surroundings === "rock"
			? rubbleLimit
			: rubbleLimit / 3;
	for (let attempt = 0; attempt < attempts; attempt++) {
		if (rubble.length >= limit) break;
		const col = random() * (grid.columns - 1);
		const row = random() * (grid.rows - 1);
		const sample = Math.round(row) * grid.columns + Math.round(col);
		const gap = grid.distance[sample];
		if (grid.inside[sample] || gap < 0.3 || gap > 1.35) continue;
		const size = (0.1 + random() ** 2.4 * 0.36) * (1.25 - gap * 0.45) * unit;
		pose.position.set(
			origin.x + (col / grid.density) * unit,
			(-0.05 - gap * 0.12) * unit + size * 0.2,
			origin.z + (row / grid.density) * unit,
		);
		pose.rotation.set(random() * 3, random() * 6, random() * 3);
		pose.scale.set(size * (0.8 + random() * 0.7), size * 0.8, size);
		pose.updateMatrix();
		rubble.push(pose.matrix.clone());
	}
	const boulder = new THREE.IcosahedronGeometry(0.62, 0);
	const debris = new THREE.MeshStandardMaterial({
		color: new THREE.Color().setHSL(
			tone.hue,
			tone.saturation,
			tone.near * 0.94,
			THREE.SRGBColorSpace,
		),
		map: grain,
		flatShading: true,
		roughness: 1,
	});
	debris.color.multiplyScalar(exposure);
	field.bind(debris, "terrain");
	const stones = new THREE.InstancedMesh(boulder, debris, rubble.length);
	stones.name = "studio-rubble";
	for (const [index, matrix] of rubble.entries())
		stones.setMatrixAt(index, matrix);
	stones.castShadow = stones.receiveShadow = true;
	stones.raycast = () => {};
	if (rubble.length) scene.add(stones);
	const position = geometry.getAttribute("position");
	return {
		/** A rocha em volta baixa junto com a parede que esconderia alguém. */
		follow(walls: readonly StudioCutawayWall[]) {
			if (!rise) return;
			const factors = new Float32Array(position.count).fill(1);
			const local = new THREE.Vector3();
			for (const wall of walls) {
				if (wall.kind) continue;
				const near: number[] = [];
				for (let index = 0; index < position.count; index++) {
					if (positions[index * 3 + 1] <= 0) continue;
					local
						.fromArray(positions, index * 3)
						.sub(wall.center)
						.applyAxisAngle(THREE.Object3D.DEFAULT_UP, -wall.angle);
					const beyond = Math.max(0, Math.abs(local.x) - wall.width / 2);
					if (Math.hypot(beyond, local.z) < unit * reach) near.push(index);
				}
				const apply = wall.applyHeight.bind(wall);
				let previous = 1;
				wall.applyHeight = (factor) => {
					apply(factor);
					for (const index of near) {
						factors[index] *= factor / previous;
						position.setY(
							index,
							positions[index * 3 + 1] * Math.max(0.05, factors[index]),
						);
					}
					previous = factor;
					position.needsUpdate = true;
				};
			}
		},
		dispose() {
			rock.removeFromParent();
			stones.removeFromParent();
			stones.dispose();
			boulder.dispose();
			debris.dispose();
			geometry.dispose();
			material.dispose();
			grain.dispose();
		},
	};
}
