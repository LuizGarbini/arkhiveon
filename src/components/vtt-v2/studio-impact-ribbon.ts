import * as THREE from "three";

// Deslocamento, intensidade linear e opacidade. A borda herda a cor do impacto.
const blade = [
	[-0.14, 0.7, 0],
	[-0.045, 0.9, 0.52],
	[0.025, 1, 0.94],
	[0.063, 2.6, 1],
	[0.083, 1.8, 0.88],
	[0.14, 1, 0],
] as const;
const splitEdge = [
	...blade,
	[0.157, 1, 0],
	[0.185, 2.2, 0.85],
	[0.217, 1, 0],
] as const;

export function impactRibbon(
	critical: boolean,
	missed: boolean,
): THREE.BufferGeometry {
	const profile = critical && !missed ? splitEdge : blade;
	const steps = missed ? 12 : 18;
	const positions: number[] = [];
	const colors: number[] = [];
	const indices: number[] = [];

	for (let i = 0; i <= steps; i++) {
		const t = i / steps;
		const angle = (t - 0.5) * Math.PI * 0.9;
		const bow = Math.sin(Math.PI * t);
		const width = bow ** 0.68 * (1.27 - 0.66 * t) * (missed ? 0.56 : 1);
		const row = positions.length / 3;
		const tip = i === 0 || i === steps;
		for (const [offset, light, alpha] of profile) {
			const d = tip ? 0 : width * offset;
			// O acerto curva para +X e o erro segue a tangente em -X.
			const x = missed ? 1.1 * (t - 0.5) : Math.cos(angle) * (0.56 + d);
			const z = missed ? 0.14 * bow + d : Math.sin(angle) * (0.56 + d);
			const y = missed ? 0.34 + 0.2 * t : 0.44 + 0.38 * z;
			positions.push(x, y + 0.09 * bow + 0.48 * d, z);
			const gain = missed ? Math.min(light, 1.4) : light;
			colors.push(gain, gain, gain, tip ? 0 : alpha * (1 - t ** 3));
			if (tip) break;
		}

		// Uma ponta por extremidade evita triângulos de área zero.
		if (i === 0) continue;
		for (let j = 0; j < profile.length - 1; j++) {
			const a = row - profile.length + j;
			const b = row + j;
			if (i === 1) indices.push(0, b + 1, b);
			else if (i === steps) indices.push(a, a + 1, row);
			else indices.push(a, a + 1, b, b, a + 1, b + 1);
		}
	}

	return new THREE.BufferGeometry()
		.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
		.setAttribute("color", new THREE.Float32BufferAttribute(colors, 4))
		.setIndex(indices);
}
