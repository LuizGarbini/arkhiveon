import * as THREE from "three";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	createStudioOccluders,
	mountStudioTokenSilhouettes,
} from "./studio-token-silhouette";

// A câmera olha de frente e de cima: o que está em z maior fica na frente.
const toward = new THREE.Vector3(0, 1, 1).normalize();

function crate(x: number, z: number, height = 2) {
	const mesh = new THREE.Mesh(
		new THREE.BoxGeometry(1, height, 0.4),
		new THREE.MeshStandardMaterial(),
	);
	mesh.position.set(x, height / 2, z);
	return mesh;
}

function piece(x = 0, z = 0) {
	const group = new THREE.Group();
	const base = new THREE.Mesh(
		new THREE.CylinderGeometry(0.3, 0.3, 0.1),
		new THREE.MeshStandardMaterial(),
	);
	const bone = new THREE.Bone();
	const body = new THREE.SkinnedMesh(
		new THREE.BoxGeometry(0.4, 1, 0.4),
		new THREE.MeshStandardMaterial(),
	);
	body.add(bone);
	body.bind(new THREE.Skeleton([bone]));
	group.add(base, body);
	group.position.set(x, 0, z);
	return { group, base, body };
}

const ghosts = (root: THREE.Object3D) => {
	const found: boolean[] = [];
	root.traverse((node) => {
		if (node.name === "token-silhouette") found.push(node.visible);
	});
	return found;
};

describe("cenário que esconde peças", () => {
	it("reconhece só o que está entre a peça e a câmera", () => {
		const occluders = createStudioOccluders();
		occluders.scan(crate(0, 1));
		const at = (x: number, z: number) =>
			occluders.between(new THREE.Vector3(x, 0, z), 1, toward);
		expect(at(0, 0)).toBe(true);
		expect(at(0, 3)).toBe(false);
		expect(at(4, 0)).toBe(false);
	});

	it("ignora o piso e as próprias peças, e lê cada instância de um lote", () => {
		const occluders = createStudioOccluders();
		const scene = new THREE.Scene();
		const token = piece().group;
		token.userData.tokenId = "heroi";
		const batch = new THREE.InstancedMesh(
			new THREE.BoxGeometry(1, 2, 0.4),
			new THREE.MeshStandardMaterial(),
			2,
		);
		batch.setMatrixAt(0, new THREE.Matrix4().makeTranslation(5, 1, 1));
		batch.setMatrixAt(1, new THREE.Matrix4().makeTranslation(-5, 1, 1));
		scene.add(crate(0, 1, 0.1), token, batch);
		occluders.scan(scene);
		expect(occluders.count).toBe(2);
		expect(occluders.between(new THREE.Vector3(), 1, toward)).toBe(false);
		expect(occluders.between(new THREE.Vector3(5, 0, 0), 1, toward)).toBe(true);
		// Chamar de novo, quando a rocha chega, não repete o que já foi lido.
		occluders.scan(scene);
		expect(occluders.count).toBe(2);
	});

	it("cobre todo o giro de uma porta", () => {
		const occluders = createStudioOccluders();
		const hinge = new THREE.Group();
		const leaf = crate(0.5, 0);
		hinge.add(leaf);
		hinge.position.set(0, 0, 2);
		occluders.scan(hinge, new Set([hinge]));
		// Fechada, a folha vai para a direita. Aberta, pode ocupar este lado.
		expect(occluders.between(new THREE.Vector3(-0.8, 0, 1), 0.4, toward)).toBe(
			true,
		);
	});
});

describe("silhueta das peças", () => {
	let camera: THREE.OrthographicCamera;
	let silhouettes: ReturnType<typeof mountStudioTokenSilhouettes>;
	const clear = () => false;

	beforeEach(() => {
		camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 100);
		camera.position.set(0, 20, 20);
		camera.lookAt(0, 0, 0);
		camera.updateMatrixWorld();
		silhouettes = mountStudioTokenSilhouettes(new THREE.Color("white"), camera);
		silhouettes.occluders.scan(crate(0, 1));
		silhouettes.resize(400, 400);
	});

	it("só gasta desenho com a peça que pode estar escondida", () => {
		const behind = piece();
		const open = piece(3);
		silhouettes.add("atras", behind);
		silhouettes.add("livre", open);
		silhouettes.aim(toward, clear);
		expect(ghosts(behind.group)).toEqual([true, true, true]);
		expect(ghosts(open.group)).toEqual([false, false, false]);
	});

	it("nunca revela quem está sob a névoa ou saiu da cena", () => {
		const token = piece();
		silhouettes.add("inimigo", token);
		silhouettes.aim(toward, () => true);
		expect(ghosts(token.group)).not.toContain(true);

		silhouettes.forgetFog();
		silhouettes.aim(toward, clear);
		expect(ghosts(token.group)).toContain(true);

		// A névoa volta: o quadro seguinte já não tem silhueta.
		silhouettes.forgetFog();
		silhouettes.aim(toward, () => true);
		expect(ghosts(token.group)).not.toContain(true);

		silhouettes.forgetFog();
		token.group.visible = false;
		silhouettes.aim(toward, clear);
		expect(ghosts(token.group)).not.toContain(true);
	});

	it("apaga a silhueta assim que a peça anda para dentro da névoa", () => {
		const token = piece(-0.3);
		silhouettes.add("inimigo", token);
		const covered = vi.fn(({ x }: THREE.Vector3) => x > 0);
		silhouettes.aim(toward, covered);
		expect(ghosts(token.group)).toContain(true);
		// Girar a câmera com a peça parada não consulta a névoa outra vez.
		silhouettes.aim(toward, covered);
		expect(covered).toHaveBeenCalledTimes(1);

		token.group.position.x = 0.3;
		silhouettes.aim(toward, covered);
		expect(ghosts(token.group)).not.toContain(true);
	});

	it("esconde também o retrato de quem está sob a névoa", () => {
		const token = piece();
		const portrait = new THREE.Sprite(new THREE.SpriteMaterial());
		token.group.add(portrait);
		silhouettes.add("retrato", token);
		silhouettes.aim(toward, () => true);
		silhouettes.setPortrait("retrato", portrait);
		expect(portrait.children[0].visible).toBe(false);
		silhouettes.forgetFog();
		silhouettes.aim(toward, clear);
		expect(portrait.children[0].visible).toBe(true);
	});

	it("aceita um toque ao lado só para peça escondida e à vista do jogador", () => {
		const token = piece();
		const open = piece(3);
		silhouettes.add("atras", token);
		silhouettes.add("livre", open);
		const spot = (group: THREE.Group, side: number) => {
			const point = group.position.clone().setY(0.5).project(camera);
			return { x: (point.x + 1) * 200 + side, y: (1 - point.y) * 200 };
		};
		const any = () => true;
		silhouettes.aim(toward, clear);
		expect(silhouettes.pick(spot(token.group, 18), true, any)).toBe("atras");
		expect(silhouettes.pick(spot(token.group, 18), false, any)).toBeUndefined();
		expect(silhouettes.pick(spot(token.group, 30), true, any)).toBeUndefined();
		expect(silhouettes.pick(spot(open.group, 18), true, any)).toBeUndefined();
		expect(
			silhouettes.pick(spot(token.group, 0), true, () => false),
		).toBeUndefined();

		silhouettes.forgetFog();
		silhouettes.aim(toward, () => true);
		expect(silhouettes.pick(spot(token.group, 0), true, any)).toBeUndefined();
	});

	it("retira as malhas ao remover a peça", () => {
		const token = piece();
		silhouettes.add("a", token);
		silhouettes.remove("a");
		expect(ghosts(token.group)).toEqual([]);
	});
});
