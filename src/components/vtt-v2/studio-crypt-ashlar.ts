import * as THREE from "three";

export const CRYPT_SLAB_BEVEL = 0.06;

/** Bloco unitário chanfrado para a alvenaria instanciada da cripta. */
export function createCryptAshlar(bevel: number): THREE.BufferGeometry {
	const inner =
		0.5 -
		THREE.MathUtils.clamp(
			Number.isFinite(bevel) ? bevel : CRYPT_SLAB_BEVEL,
			0.0001,
			0.4999,
		);
	const positions: number[] = [];
	const normals: number[] = [];
	const uv: number[] = [];
	const indices: number[] = [];

	function quad(a: number, b: number, c: number, d: number) {
		indices.push(a, b, c, a, c, d);
	}

	// O produto u × v aponta para fora. A orientação da ardósia em cada
	// face segue BoxGeometry, inclusive no verso e na base do bloco.
	function face(out: THREE.Vector3, u: THREE.Vector3) {
		const v = new THREE.Vector3().crossVectors(out, u);
		function vertex(x: number, y: number) {
			const index = positions.length / 3;
			const onX = Math.abs(x) === 0.5;
			const onY = Math.abs(y) === 0.5;
			const point = out
				.clone()
				.multiplyScalar(onX || onY ? inner : 0.5)
				.addScaledVector(u, x)
				.addScaledVector(v, y);
			positions.push(point.x, point.y, point.z);
			// A normal vem da face que toca este vértice. A interpolação
			// suaviza o chanfro sem arredondar o plano central da pedra.
			const normal = onX
				? u.clone().multiplyScalar(Math.sign(x))
				: onY
					? v.clone().multiplyScalar(Math.sign(y))
					: out;
			normals.push(normal.x, normal.y, normal.z);
			uv.push(0.5 + x, 0.5 + y);
			return index;
		}
		const a = vertex(-inner, -inner);
		const b = vertex(inner, -inner);
		const c = vertex(inner, inner);
		const d = vertex(-inner, inner);
		quad(a, b, c, d);

		// A frente e o verso cobrem as quinas verticais. Topo e base
		// cobrem as bordas horizontais e os cantos, sem emendas na vista de cima.
		if (out.x) return;
		const leftA = vertex(-0.5, -inner);
		const leftD = vertex(-0.5, inner);
		const rightB = vertex(0.5, -inner);
		const rightC = vertex(0.5, inner);
		quad(leftA, a, d, leftD);
		quad(b, rightB, rightC, c);
		if (!out.y) return;
		const lowA = vertex(-inner, -0.5);
		const lowB = vertex(inner, -0.5);
		const highC = vertex(inner, 0.5);
		const highD = vertex(-inner, 0.5);
		quad(lowA, lowB, b, a);
		quad(d, c, highC, highD);
		indices.push(leftA, lowA, a);
		indices.push(lowB, rightB, b);
		indices.push(rightC, highC, c);
		indices.push(highD, leftD, d);
	}

	for (const side of [-1, 1]) {
		face(new THREE.Vector3(side, 0, 0), new THREE.Vector3(0, 0, -side));
		face(new THREE.Vector3(0, side, 0), new THREE.Vector3(1, 0, 0));
		face(new THREE.Vector3(0, 0, side), new THREE.Vector3(side, 0, 0));
	}
	return new THREE.BufferGeometry()
		.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
		.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3))
		.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
		.setIndex(indices);
}
