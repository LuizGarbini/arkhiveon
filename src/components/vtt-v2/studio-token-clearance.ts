import type { Object3D, OrthographicCamera, SkinnedMesh } from "three";

// Altura acima da base no plano da tela, em unidades da miniatura.
// A projeção vertical desaparece no zênite. O raio do corpo continua
// visível e o retrato, por ser um sprite, conserva o diâmetro inteiro.
export function tokenClearance(group: Object3D, camera: OrthographicCamera) {
	const up = Math.abs(camera.matrixWorld.elements[5]);
	const depth = Math.sqrt(Math.max(0, 1 - up * up));
	const portrait = group.children.find(({ name }) => name === "token-portrait");
	if (portrait?.visible)
		return portrait.position.y * up + portrait.scale.y * 0.5;
	const body = group.children.find(({ name }) => name === "token-body") as
		| SkinnedMesh
		| undefined;
	const bounds = body?.geometry?.boundingBox;
	if (!body || !bounds) return Math.max(1.02 * up, 0.42 * depth);
	const height = body.position.y + bounds.max.y;
	const extent = Math.max(
		0.38,
		Math.abs(bounds.min.x),
		bounds.max.x,
		Math.abs(bounds.min.z),
		bounds.max.z,
	);
	return height * up + extent * depth;
}
