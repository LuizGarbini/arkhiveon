import * as THREE from "three";

export function studioMistEdge(
	contour: readonly THREE.Vector2[],
	cell: number,
) {
	const bounds = new THREE.Box2().setFromPoints([...contour]);
	const size = bounds.getSize(new THREE.Vector2());
	const fadeDistance = Math.min(cell * 0.72, size.x * 0.3, size.y * 0.3);
	if (!(fadeDistance > 0)) return null;

	const width = THREE.MathUtils.clamp(Math.ceil((size.x / cell) * 12), 8, 64);
	const height = THREE.MathUtils.clamp(Math.ceil((size.y / cell) * 12), 8, 64);
	const stepX = size.x / width;
	const stepY = size.y / height;
	const sampleRadius = Math.hypot(stepX, stepY) / 2;
	const edges = contour.map((start, index) => {
		const end = contour[(index + 1) % contour.length];
		const dx = end.x - start.x;
		const dy = end.y - start.y;
		return { start, dx, dy, lengthSquared: dx * dx + dy * dy };
	});
	const pixels = new Uint8Array(width * height);
	for (let row = 0; row < height; row++) {
		const y = bounds.min.y + (row + 0.5) * stepY;
		for (let col = 0; col < width; col++) {
			const x = bounds.min.x + (col + 0.5) * stepX;
			let nearest = Number.POSITIVE_INFINITY;
			for (const { start, dx, dy, lengthSquared } of edges) {
				const sx = x - start.x;
				const sy = y - start.y;
				const along = lengthSquared
					? THREE.MathUtils.clamp((sx * dx + sy * dy) / lengthSquared, 0, 1)
					: 0;
				nearest = Math.min(
					nearest,
					(sx - dx * along) ** 2 + (sy - dy * along) ** 2,
				);
			}
			pixels[row * width + col] = Math.round(
				255 *
					THREE.MathUtils.smoothstep(
						Math.sqrt(nearest) - sampleRadius,
						0,
						fadeDistance,
					),
			);
		}
	}

	// The triangles clip the effect. This small texture only softens their
	// outer contour, including reentrant corners, in a single shader sample.
	const texture = new THREE.DataTexture(pixels, width, height, THREE.RedFormat);
	texture.minFilter = texture.magFilter = THREE.LinearFilter;
	texture.needsUpdate = true;
	const uv = contour.flatMap(({ x, y }) => [
		(x - bounds.min.x) / size.x,
		(y - bounds.min.y) / size.y,
	]);
	return { texture, uv };
}
