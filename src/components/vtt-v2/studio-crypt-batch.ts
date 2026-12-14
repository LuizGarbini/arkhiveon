import * as THREE from "three";

// Só recebe peças fixas marcadas pela montagem. Uma porta, tampa ou arandela
// movida por código não necessariamente tem um AnimationClip na árvore.
function localTransform(environment: THREE.Group, item: THREE.Mesh) {
	if (
		item.constructor !== THREE.Mesh ||
		item.children.length ||
		item.morphTargetInfluences ||
		item.raycast !== THREE.Mesh.prototype.raycast ||
		item.customDepthMaterial ||
		item.customDistanceMaterial
	)
		return null;

	// Calcula diretamente na referência do cenário para manter precisão mesmo
	// se o tabuleiro estiver longe da origem ou mudar de posição após a montagem.
	const matrix = new THREE.Matrix4();
	for (
		let part: THREE.Object3D | null = item;
		part !== environment;
		part = part.parent
	) {
		if (!part || !part.visible || part.animations.length) return null;
		if (part !== item && (!(part instanceof THREE.Group) || part.renderOrder))
			return null;
		if (part.matrixAutoUpdate) part.updateMatrix();
		matrix.premultiply(part.matrix);
	}
	// InstancedMesh não aceita escalas espelhadas.
	return matrix.determinant() > 0 ? matrix : null;
}

export function batchCryptFixtures(
	environment: THREE.Group,
	fixtures: readonly THREE.Mesh[],
	pillars: readonly THREE.Group[] = [],
) {
	const groups = new Map<
		string,
		{ item: THREE.Mesh; matrix: THREE.Matrix4 }[]
	>();
	for (const item of new Set(fixtures)) {
		if (Array.isArray(item.material) || item.material.transparent) continue;
		const matrix = localTransform(environment, item);
		if (!matrix) continue;
		const key = [
			item.geometry.uuid,
			item.material.uuid,
			item.castShadow,
			item.receiveShadow,
			item.layers.mask,
			item.renderOrder,
			item.frustumCulled,
		].join("/");
		const group = groups.get(key);
		if (group) group.push({ item, matrix });
		else groups.set(key, [{ item, matrix }]);
	}

	const groupedPillars = new Map<
		THREE.Object3D,
		{
			batch: THREE.InstancedMesh;
			index: number;
			matrix: THREE.Matrix4;
		}[]
	>();
	for (const pillar of pillars) groupedPillars.set(pillar, []);
	const batches: THREE.InstancedMesh[] = [];
	for (const group of groups.values()) {
		if (group.length < 2) continue;
		const source = group[0].item;
		const batch = new THREE.InstancedMesh(
			source.geometry,
			source.material,
			group.length,
		);
		batch.name = "crypt-fixtures";
		batch.castShadow = source.castShadow;
		batch.receiveShadow = source.receiveShadow;
		batch.layers.mask = source.layers.mask;
		batch.renderOrder = source.renderOrder;
		batch.frustumCulled = source.frustumCulled;
		group.forEach(({ item, matrix }, index) => {
			batch.setMatrixAt(index, matrix);
			const pillar = item.parent && groupedPillars.get(item.parent);
			if (pillar) {
				pillar.push({ batch, index, matrix });
				batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
			}
			item.removeFromParent();
		});
		// Preserve os limites da altura original mesmo se o primeiro quadro
		// da câmera já começar com um pilar recolhido.
		if (batch.instanceMatrix.usage === THREE.DynamicDrawUsage)
			batch.computeBoundingSphere();
		environment.add(batch);
		batches.push(batch);
	}

	const scaled = new THREE.Matrix4();
	return {
		setPillarHeight(pillar: THREE.Group, factor: number) {
			const pieces = groupedPillars.get(pillar);
			if (!pieces) return;
			// As peças únicas permanecem no grupo. As instâncias ficam no
			// sistema de coordenadas da sala e encolhem a partir da base.
			pillar.scale.y = factor;
			for (const { batch, index, matrix } of pieces) {
				scaled.makeScale(1, factor, 1).multiply(matrix);
				scaled.elements[13] += pillar.position.y * (1 - factor);
				batch.setMatrixAt(index, scaled);
				batch.instanceMatrix.needsUpdate = true;
			}
		},
		dispose() {
			groupedPillars.clear();
			for (const batch of batches) {
				batch.removeFromParent();
				// O cenário conserva a propriedade da geometria e do material.
				batch.dispose();
			}
			batches.length = 0;
		},
	};
}
