import * as THREE from "three";
import { harborRandom } from "./harbor-layout";
import { CRYPT_SLAB_BEVEL } from "./studio-crypt-ashlar";

const brass = new THREE.Color("hsl(37, 47%, 59%)");
const ivory = new THREE.Color("hsl(39, 25%, 67%)");
const jade = new THREE.Color("hsl(172, 37%, 45%)");
const slate = new THREE.Color("hsl(219, 17%, 27%)");

// O desenho fica na escala da mesa. Oito pétalas de malaquita e os frisos
// do caminho entre a porta da galeria e o altar.
function motif(x: number, z: number) {
	const r = Math.hypot(x, z);
	if (r < 1.86) {
		const octant = Math.PI / 4;
		const a = Math.abs(
			((Math.atan2(z, x) + Math.PI + octant / 2) % octant) - octant / 2,
		);
		const along = r * Math.cos(a),
			across = r * Math.sin(a);
		const rim = along + across * 0.59;
		if (rim > 1.8) return;
		if (rim > 1.74 || Math.abs(rim - 1.54) < 0.033) return brass;
		if (rim > 1.57) return across < 0.095 || across > 0.43 ? jade : slate;
		if (r < 0.19) return ivory;
		if (r < 0.28) return brass;
		const petal = Math.abs(along - 0.875) / 0.595 + across / 0.275;
		if (petal < 0.78) return across < 0.038 ? ivory : jade;
		if (petal < 1.03) return brass;
		if (Math.abs(r - 1.215) + Math.abs(a - octant / 2) * 1.5 < 0.145)
			return ivory;
		return slate;
	}
	if (x < -4.8 || x > 3.9) return;
	const seam = Math.abs(Math.abs(z) - 0.84);
	if (seam > 0.162) return;
	if (seam > 0.113) return brass;
	if (seam + Math.abs((Math.abs(x + 0.21) % 0.42) - 0.21) < 0.108) return ivory;
	return slate;
}

type Slab = { point: THREE.Vector3; size: THREE.Vector3 };

export function cryptInlay(
	slabs: readonly Slab[],
	origin: THREE.Vector3,
	unit: number,
) {
	const random = harborRandom(1945);
	const positions: number[] = [],
		colors: number[] = [],
		uv: number[] = [],
		indices: number[] = [];
	const tint = new THREE.Color();
	for (const { point, size } of slabs) {
		const x = (point.x - origin.x) / unit,
			z = (point.z - origin.z) / unit;
		const width = size.x / unit,
			depth = size.z / unit;
		if (Math.abs(x) > 4.8 + width / 2 || Math.abs(z) > 1.86 + depth / 2)
			continue;
		const columns = Math.ceil(width / 0.052),
			rows = Math.ceil(depth / 0.052);
		// As pastilhas terminam antes dos chanfros de cada laje.
		const flat = 1 - 2 * CRYPT_SLAB_BEVEL;
		const dx = (flat * width) / columns,
			dz = (flat * depth) / rows;
		const top = point.y + size.y / 2 + 0.0015 * unit;
		for (let row = 0; row < rows; row++)
			for (let col = 0; col < columns; col++) {
				const u = x + (col + 0.5 - columns * 0.5) * dx;
				const v = z + (row + 0.5 - rows * 0.5) * dz;
				const stone = motif(u, v);
				if (!stone || random() < 0.057) continue;
				const first = positions.length / 3;
				tint.copy(stone).multiplyScalar(0.72 + random() * 0.57);
				const gap = 0.41 + random() * 0.075;
				for (const [cx, cz] of corners) {
					const a = u + cx * dx * gap,
						b = v + cz * dz * gap;
					positions.push(origin.x + a * unit, top, origin.z + b * unit);
					uv.push(0.5 + (a - x) / width, 0.5 + (b - z) / depth);
					colors.push(tint.r, tint.g, tint.b);
				}
				indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
			}
	}
	const geometry = new THREE.BufferGeometry()
		.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
		.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3))
		.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
		.setIndex(indices);
	geometry.computeVertexNormals();
	return geometry;
}

const corners = [
	[-1, -1],
	[-1, 1],
	[1, 1],
	[1, -1],
] as const;
