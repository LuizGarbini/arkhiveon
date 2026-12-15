import * as THREE from "three";
import { CLOAK_JOINT } from "./studio-figure-rig";
import type { Point, SculptTools } from "./studio-sculpt";

// Cada faixa descreve um corte horizontal da roupa, dos pés para a cabeça.
type Course = [
	y: number,
	radiusX: number,
	radiusZ: number,
	x?: number,
	z?: number,
];

export function tailor({ part }: SculptTools) {
	function profile(
		color: string,
		rows: Course[],
		joint = 0,
		sides = 10,
		pleats = 0,
	) {
		const coords: number[] = [];
		const paint: number[] = [];
		const indices: number[] = [];
		for (const [j, [y, rx, rz, x = 0, z = 0]] of rows.entries()) {
			for (let i = 0; i < sides; i++) {
				const a = (i * Math.PI * 2) / sides;
				const fold = Math.cos(7 * a + j * 0.28) * pleats;
				const scale = 1 + fold;
				coords.push(
					x + rx * scale * Math.sin(a),
					y,
					z + rz * scale * Math.cos(a),
				);
				const light = 1 + fold * 2.8;
				paint.push(light, light, light);
				if (j > 0) {
					const a = (j - 1) * sides + i,
						b = (j - 1) * sides + ((i + 1) % sides);
					indices.push(a, b, a + sides, b, b + sides, a + sides);
				}
			}
		}
		const end = (rows.length - 1) * sides;
		for (let j = 1; j < sides - 1; j++)
			indices.push(0, j + 1, j, end, end + j, end + j + 1);
		const mesh = new THREE.BufferGeometry();
		mesh.setAttribute("position", new THREE.Float32BufferAttribute(coords, 3));
		mesh.setAttribute("color", new THREE.Float32BufferAttribute(paint, 3));
		mesh.setIndex(indices);
		mesh.computeVertexNormals();
		part(mesh, color, [0, 0, 0], [1, 1, 1], undefined, joint);
	}

	// Tecido com frente aberta. As pregas acompanham a torção desde o
	// broche até a bainha. A face interna fica visível entre as pernas.
	function cloak(color: string, trim: string, length: number, drift: number) {
		const segments = 30;
		const coords: number[] = [],
			indices: number[] = [],
			paint: number[] = [];
		const hem = new THREE.Color(trim);
		const dye = new THREE.Color(color);
		const seams = [0, 0.09, 0.28, 0.64, 0.92, 0.96, 1];
		for (const [j, t] of seams.entries()) {
			for (let i = 0; i <= segments; i++) {
				const side = (2 * i) / segments - 1;
				const a = side * (1.7 - t * 0.35);
				const crease = 0.5 + 0.5 * Math.cos(20 * side - 0.8 * t);
				const depth =
					(0.087 + 0.098 * t + 0.014 * Math.sin(t * 3)) *
					(0.923 + 0.189 * crease);
				const curve = 1 - side * side;
				const x =
					drift * t * t +
					Math.sin(a) *
						(0.096 + 0.053 * Math.sin(Math.PI * Math.sqrt(t)) + 0.104 * t);
				const y =
					0.525 -
					length * t +
					(0.068 * side * side + 0.021 * crease - 0.016 * side) * t -
					0.022 * Math.abs(side);
				const z =
					-0.013 - 0.06 * t - 0.029 * t * t * curve - depth * Math.cos(a);
				coords.push(x, y, z);
				const c = j === 5 || i === 0 || i === segments ? hem : dye;
				const light = (0.48 + 0.91 * crease) * (1 - 0.23 * t);
				paint.push(light * c.r, light * c.g, light * c.b);
				if (i && j) {
					const k = coords.length / 3 - 1;
					indices.push(
						k - segments - 2,
						k - segments - 1,
						k - 1,
						k - 1,
						k - segments - 1,
						k,
					);
				}
			}
		}
		const outside = new THREE.BufferGeometry();
		outside.setAttribute(
			"position",
			new THREE.Float32BufferAttribute(coords, 3),
		);
		outside.setAttribute("color", new THREE.Float32BufferAttribute(paint, 3));
		outside.setIndex(indices);
		outside.computeVertexNormals();
		const lining = outside.clone();
		lining.setIndex(indices.reverse());
		lining.computeVertexNormals();
		part(
			outside,
			"hsl(0, 0%, 100%)",
			[0, 0, 0],
			[1, 1, 1],
			undefined,
			CLOAK_JOINT,
		);
		part(
			lining,
			"hsl(225, 15%, 61%)",
			[0, 0, 0],
			[1, 1, 1],
			undefined,
			CLOAK_JOINT,
		);
	}

	// Correias e bordados seguem o volume da roupa.
	function strap(tint: string, path: Point[], width: number, joint = 0) {
		const points: number[] = [],
			indices: number[] = [];
		for (const [i, [x, y, z]] of path.entries()) {
			const prev = path[Math.max(0, i - 1)],
				next = path[Math.min(i + 1, path.length - 1)];
			const dx = next[0] - prev[0],
				dy = next[1] - prev[1];
			const k = width / (2 * Math.hypot(dx, dy));
			points.push(x - k * dy, y + k * dx, z, x + k * dy, y - k * dx, z);
			if (i)
				indices.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i, 2 * i - 1, 2 * i + 1);
		}
		const shape = new THREE.BufferGeometry();
		shape.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
		shape.setIndex(indices);
		shape.computeVertexNormals();
		part(shape, tint, [0, 0, 0], [1, 1, 1], undefined, joint);
	}
	return { profile, cloak, strap };
}
