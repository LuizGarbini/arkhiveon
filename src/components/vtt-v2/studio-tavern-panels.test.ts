import * as THREE from "three";
import { expect, it, vi } from "vitest";
import { batchTavernPanels } from "./studio-tavern-panels";

function walls() {
	const root = new THREE.Group();
	const box = new THREE.BoxGeometry();
	const timber = new THREE.MeshStandardMaterial();
	const plaster = new THREE.MeshStandardMaterial();
	const panels = [new THREE.Group(), new THREE.Group()];
	for (const [i, panel] of panels.entries()) {
		panel.position.set(4 * i, i + 0.5, 2);
		panel.rotation.y = i ? -Math.PI / 2 : Math.PI / 6;
		const brace = new THREE.Mesh(box, timber);
		brace.castShadow = brace.receiveShadow = true;
		brace.position.set(0.25, 1.1, 0.1);
		brace.rotation.z = Math.PI / 5;
		brace.scale.set(2.2, 0.15, 0.25);
		const infill = new THREE.Mesh(box, plaster);
		infill.position.y = 1;
		infill.scale.set(2, 2, 0.2);
		panel.add(brace, infill);
		root.add(panel);
	}
	return { root, panels, box, timber, plaster };
}

function wallBatches(root: THREE.Group) {
	const batches = root.children.filter(
		(item) => item instanceof THREE.InstancedMesh,
	);
	expect(batches.map((mesh) => mesh.count)).toEqual([2, 2]);
	return batches;
}

it("agrupa apenas as peças opacas diretas das paredes e preserva as portas", () => {
	const { root, panels, box, timber, plaster } = walls();
	const door = panels[0].clone();
	root.add(door);
	const glass = new THREE.MeshStandardMaterial({ transparent: true });
	for (const panel of panels) {
		const hinge = new THREE.Group();
		hinge.add(new THREE.Mesh(box, timber));
		panel.add(new THREE.Mesh(box, glass), hinge);
	}

	const handle = batchTavernPanels(root, panels);
	const batches = wallBatches(root);
	expect(batches[0].material).toBe(timber);
	expect(batches[1].material).toBe(plaster);
	expect(batches[0].castShadow && batches[0].receiveShadow).toBe(true);
	for (const panel of panels) {
		expect(panel.children).toHaveLength(2);
		expect(panel.children[0]).toMatchObject({ material: glass });
		expect(panel.children[1].children).toHaveLength(1);
	}
	handle.setHeight(door, 0.22);
	expect(door.scale.y).toBe(1);
	expect(door.children).toHaveLength(2);
	handle.dispose();
});

it("recolhe cada parede a partir da base sem deslocar as diagonais ou a parede vizinha", () => {
	const { root, panels } = walls();
	const original = root.clone();
	const handle = batchTavernPanels(root, panels);
	const batches = wallBatches(root);
	const world = new THREE.Matrix4();
	for (const group of [root, original]) {
		group.position.set(1, 2, 3);
		group.rotation.y = 0.4;
	}
	function checkTransforms() {
		root.updateMatrixWorld(true);
		original.updateMatrixWorld(true);
		for (const [part, mesh] of batches.entries()) {
			for (const [index, panel] of original.children.entries()) {
				mesh.getMatrixAt(index, world);
				world.premultiply(mesh.matrixWorld);
				const expected = panel.children[part].matrixWorld;
				for (const [i, value] of expected.elements.entries())
					expect(world.elements[i]).toBeCloseTo(value, 5);
			}
		}
	}
	checkTransforms();
	for (const scale of [0.22, 0.67, 1]) {
		handle.setHeight(panels[1], scale);
		original.children[1].scale.y = scale;
		checkTransforms();
	}
	handle.dispose();
});

it("libera os lotes uma vez sem descartar recursos compartilhados com a sala", () => {
	const { root, panels, box, timber } = walls();
	const handle = batchTavernPanels(root, panels);
	const batches = wallBatches(root);
	const releases = batches.map((mesh) => vi.spyOn(mesh, "dispose"));
	const geometry = vi.spyOn(box, "dispose");
	const material = vi.spyOn(timber, "dispose");
	handle.dispose();
	handle.dispose();
	expect(root.children).toEqual(panels);
	for (const release of releases) expect(release).toHaveBeenCalledOnce();
	expect(geometry).not.toHaveBeenCalled();
	expect(material).not.toHaveBeenCalled();
});
