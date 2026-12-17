import * as THREE from "three";
import { batchCryptFixtures } from "./studio-crypt-batch";

export function batchTavernPanels(
	root: THREE.Group,
	panels: readonly THREE.Group[],
) {
	// Como os pilares, os painéis têm a origem no piso e giram em torno de Y.
	// Só as peças diretas entram nos lotes, sem percorrer partes articuladas.
	const pieces = panels.flatMap((panel) =>
		panel.children.filter((child) => child instanceof THREE.Mesh),
	);
	const start = root.children.length;
	const batch = batchCryptFixtures(root, pieces, panels);
	for (const mesh of root.children.slice(start))
		mesh.name = "tavern-wall-panels";

	return {
		setHeight: batch.setPillarHeight,
		dispose: batch.dispose,
	};
}
