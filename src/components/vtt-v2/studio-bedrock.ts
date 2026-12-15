import * as THREE from "three";
import { harborRandom } from "./harbor-layout";
import type { StudioGroundField } from "./studio-ground-field";
import { studioInteriorGrain } from "./studio-interior-textures";

const step = 2;
const shoulder = 2.1;
const rubbleLimit = 260;

type Surroundings = "rock" | "earth";

const palette = {
	rock: { hue: 0.58, saturation: 0.05, near: 0.4, far: 0.21 },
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
	const drop = surroundings === "rock" ? 0.95 : 0.22;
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
			const away = THREE.MathUtils.smoothstep(gap + grit * 0.35, 0.3, shoulder);
			visible[index] =
				(1 - THREE.MathUtils.smoothstep(gap + grit * 0.4, 1.15, shoulder)) *
				THREE.MathUtils.smoothstep(border, 0, 0.7);
			// Degraus irregulares dão silhueta de rocha cortada, sem ultrapassar o piso.
			const ledge = Math.round(away * 3 + grit * 0.8) / 3;
			const height = grid.inside[sample]
				? -0.14
				: -0.045 -
					drop * ledge * away -
					grit * 0.07 +
					rise *
						THREE.MathUtils.smoothstep(gap, 0.1, 0.55) *
						(1 - away * 0.6) *
						(0.72 + grit * 0.5);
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
				THREE.MathUtils.lerp(tone.near, tone.far, away) * (0.82 + grit * 0.36),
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
	const limit = surroundings === "rock" ? rubbleLimit : rubbleLimit / 3;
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
			(-0.05 - gap * 0.12 + rise * 0.8 * Math.min(1, gap * 1.6)) * unit +
				size * 0.2,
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
	return {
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
