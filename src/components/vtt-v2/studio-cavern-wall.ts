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
	width: number;
	height: number;
	depth: number;
	color: THREE.Color;
};

export function createStudioCavernWalls(
	root: THREE.Group,
	material: THREE.MeshStandardMaterial,
	unit: number,
) {
	const random = harborRandom(70981);
	const rocks: Rock[] = [];
	const transform = new THREE.Object3D();
	let batch: THREE.InstancedMesh | undefined;

	return {
		add(segment: Segment): StudioCutawayWall {
			const first = rocks.length;
			const count = Math.max(1, Math.ceil(segment.length / (unit * 0.76)));
			const step = segment.length / count;
			const axisNormal = new THREE.Vector3(-segment.axis.z, 0, segment.axis.x);
			for (let index = 0; index < count; index++) {
				const center = segment.start
					.clone()
					.addScaledVector(segment.axis, step * (index + 0.5));
				const moss = random() > 0.73;
				const tone = new THREE.Color().setHSL(
					moss ? 0.22 : 0.6,
					moss ? 0.19 : 0.075,
					0.285 + random() * 0.15,
					THREE.SRGBColorSpace,
				);
				rocks.push({
					point: center,
					angle: segment.angle + (random() - 0.5) * 0.29,
					width: step * (1.24 + random() * 0.24),
					height: unit * (1.2 + random() * 0.51),
					depth: unit * (0.52 + random() * 0.26),
					color: tone,
				});
				if (random() < 0.61) {
					const side = random() < 0.5 ? -1 : 1;
					rocks.push({
						point: center
							.clone()
							.addScaledVector(axisNormal, unit * 0.29 * side),
						angle: random() * Math.PI,
						width: unit * (0.27 + random() * 0.35),
						height: unit * (0.18 + random() * 0.34),
						depth: unit * 0.62,
						color: tone.clone().multiplyScalar(0.72),
					});
				}
			}
			const end = rocks.length;
			return {
				center: segment.center,
				angle: segment.angle,
				width: segment.length,
				height: unit * 1.7,
				depth: unit * 0.78,
				applyHeight(factor) {
					if (!batch) return;
					for (let index = first; index < end; index++) {
						const rock = rocks[index];
						transform.position.copy(rock.point);
						transform.rotation.y = rock.angle;
						transform.scale.set(rock.width, rock.height * factor, rock.depth);
						transform.updateMatrix();
						batch.setMatrixAt(index, transform.matrix);
					}
					batch.instanceMatrix.needsUpdate = true;
				},
			};
		},
		finish() {
			if (!rocks.length) return;
			const geometry = rockGeometry();
			batch = new THREE.InstancedMesh(geometry, material, rocks.length);
			batch.name = "studio-cavern-rock";
			batch.castShadow = batch.receiveShadow = true;
			batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
			for (const [index, rock] of rocks.entries())
				batch.setColorAt(index, rock.color);
			root.add(batch);
		},
		dispose() {
			batch?.geometry.dispose();
			batch?.dispose();
		},
	};
}
