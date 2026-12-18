import * as THREE from "three";
import { expect, it, vi } from "vitest";
import { batchCryptFixtures } from "./studio-crypt-batch";

function fixtures(count: number) {
	const root = new THREE.Group();
	const geometry = new THREE.BoxGeometry();
	const material = new THREE.MeshStandardMaterial();
	const meshes = Array.from({ length: count }, (_, i) => {
		const mesh = new THREE.Mesh(geometry, material);
		mesh.position.set(i % 10, 0, Math.floor(i / 10));
		root.add(mesh);
		return mesh;
	});
	return { root, geometry, material, meshes };
}

it("desenha as peças repetidas em um lote e preserva recorte, sombras e interseções", () => {
	const { root, geometry, material, meshes } = fixtures(100);
	for (const mesh of meshes) {
		mesh.castShadow = mesh.receiveShadow = true;
		mesh.layers.set(2);
		mesh.renderOrder = 1;
	}
	const handle = batchCryptFixtures(root, [...meshes, meshes[0]]);
	expect(root.children).toHaveLength(1);
	const batch = root.children[0];
	if (!(batch instanceof THREE.InstancedMesh)) throw Error("Lote ausente");
	expect(batch.count).toBe(100);
	expect(batch.geometry).toBe(geometry);
	expect(batch.material).toBe(material);
	expect(batch.castShadow).toBe(true);
	expect(batch.receiveShadow).toBe(true);
	expect(batch.renderOrder).toBe(1);
	root.updateMatrixWorld(true);
	const ray = new THREE.Raycaster(
		new THREE.Vector3(9, 5, 9),
		new THREE.Vector3(0, -1, 0),
	);
	expect(ray.intersectObject(root)).toHaveLength(0);
	ray.layers.set(2);
	const hit = ray.intersectObject(root)[0];
	expect(hit.instanceId).toBe(99);
	expect(hit.distance).toBeCloseTo(4.5);
	const releaseBatch = vi.spyOn(batch, "dispose");
	const releaseGeometry = vi.spyOn(geometry, "dispose");
	const releaseMaterial = vi.spyOn(material, "dispose");
	handle.dispose();
	handle.dispose();
	expect(releaseBatch).toHaveBeenCalledOnce();
	expect(root.children).toHaveLength(0);
	expect(releaseGeometry).not.toHaveBeenCalled();
	expect(releaseMaterial).not.toHaveBeenCalled();
});

it("mantém o encaixe de peças em grupos girados ao mover o cenário depois da montagem", () => {
	const { root, meshes } = fixtures(2);
	const base = new THREE.Group();
	const top = new THREE.Group();
	root.add(base);
	base.add(top);
	top.add(meshes[1]);
	base.position.set(4, 1, 7);
	base.rotation.y = -Math.PI / 2;
	top.rotation.z = Math.PI / 4;
	top.position.y = 1.5;
	meshes[1].scale.set(0.4, 1.5, 0.2);
	meshes[1].rotation.x = 0.3;
	root.position.set(1, 3, 7);
	root.scale.setScalar(3);
	const reference = root.clone();
	const handle = batchCryptFixtures(root, meshes);
	for (const scene of [root, reference]) {
		scene.position.set(-3, 1, 4);
		scene.rotation.y = 0.22;
		scene.updateMatrixWorld(true);
	}
	const batch = root.getObjectByName("crypt-fixtures");
	if (!(batch instanceof THREE.InstancedMesh)) throw Error("Lote ausente");
	const world = new THREE.Matrix4();
	batch.getMatrixAt(1, world);
	world.premultiply(batch.matrixWorld);
	const expected = reference.children[1].children[0].children[0].matrixWorld;
	for (const [index, value] of expected.elements.entries())
		expect(world.elements[index]).toBeCloseTo(value, 5);
	handle.dispose();
});

it("não mistura materiais, geometrias ou estados de sombra e mantém objetos únicos", () => {
	const { root, geometry, material, meshes } = fixtures(10);
	meshes[2].material = meshes[3].material = material.clone();
	meshes[4].geometry = meshes[5].geometry = geometry.clone();
	meshes[6].castShadow = meshes[7].castShadow = true;
	meshes[8].receiveShadow = true;
	const handle = batchCryptFixtures(root, meshes.slice(0, 9));
	const batches = root.children.filter(
		(item) => item instanceof THREE.InstancedMesh,
	);
	expect(batches.map((part) => part.count)).toEqual([2, 2, 2, 2]);
	expect(batches[1].material).toBe(meshes[2].material);
	expect(batches[2].geometry).toBe(meshes[4].geometry);
	expect(batches[3].castShadow).toBe(true);
	handle.dispose();
	expect(root.children).toEqual([meshes[8], meshes[9]]);
});

it("conserva a hierarquia de partes animadas, invisíveis, externas e com picking próprio", () => {
	const { root, meshes } = fixtures(10);
	const [hinge, clapper, frame, hidden, mirror, custom, external, animated] =
		meshes;
	const moving = new THREE.Group();
	moving.animations.push(new THREE.AnimationClip());
	moving.add(hinge, clapper);
	root.add(moving);
	frame.add(new THREE.Group());
	hidden.visible = false;
	mirror.scale.x = -1;
	custom.raycast = () => {};
	const outside = new THREE.Group();
	outside.add(external);
	animated.animations.push(new THREE.AnimationClip());
	const handle = batchCryptFixtures(root, meshes);
	const batch = root.getObjectByName("crypt-fixtures");
	if (!(batch instanceof THREE.InstancedMesh)) throw Error("Lote ausente");
	expect(batch.count).toBe(2);
	expect(moving.children).toEqual([hinge, clapper]);
	expect(external.parent).toBe(outside);
	for (const part of [frame, hidden, mirror, custom, animated])
		expect(part.parent).toBe(root);
	handle.dispose();
});
