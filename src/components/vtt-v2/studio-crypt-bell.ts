import * as THREE from "three";
import {
	CRYPT_BELL_STRIKE_SECONDS,
	cryptBellPhase,
} from "@/lib/vtt/crypt-bell-cue";
import type { StudioFurniture } from "@/lib/vtt/studio-furniture";
import type { WallPoint } from "@/lib/vtt/walls";
import { studioInteriorGrain } from "./studio-interior-textures";

const frameWidth = 2.05;

function createBellModel() {
	const mount = new THREE.Group();
	mount.name = "crypt-bell";

	const frame = new THREE.BoxGeometry(1, 1, 1);
	const grain = studioInteriorGrain("stone");
	const stone = new THREE.MeshStandardMaterial({
		color: "hsl(38, 13%, 40%)",
		map: grain,
		bumpMap: grain,
		bumpScale: 0.035,
		roughness: 0.92,
	});
	const iron = new THREE.MeshStandardMaterial({
		color: "hsl(229, 11%, 23%)",
		metalness: 0.62,
		roughness: 0.53,
	});
	const bronze = new THREE.MeshStandardMaterial({
		vertexColors: true,
		metalness: 0.49,
		roughness: 0.51,
	});
	const polished = new THREE.MeshStandardMaterial({
		color: "hsl(37, 60%, 54%)",
		metalness: 0.55,
		roughness: 0.39,
	});

	type Support = [number, number, number, number, number, number, number?];
	const masonry: Support[] = [[0, 2.29, -0.25, frameWidth, 0.2, 0.41]];
	const fittings: Support[] = [[0, 2.18, -0.12, 0.42, 0.13, 0.3]];
	for (const side of [-1, 1]) {
		const x = side * 0.84;
		masonry.push(
			[x, 0.14, -0.27, 0.34, 0.25, 0.39],
			[x, 2.15, -0.27, 0.35, 0.16, 0.4],
		);
		for (let i = 0; i < 5; i++) {
			const offset = Math.sin(i * 3.8 + side) * 0.018;
			masonry.push([
				x + offset,
				0.43 + i * 0.365,
				-0.27,
				0.246 - offset,
				0.348,
				0.28,
			]);
		}
		fittings.push([side * 0.69, 2.08, -0.19, 0.09, 0.43, 0.12, -side * 0.68]);
	}
	const transform = new THREE.Object3D();
	const tint = new THREE.Color();
	const supports = [
		{ parts: masonry, material: stone },
		{ parts: fittings, material: iron },
	].map(({ parts, material }) => {
		const batch = new THREE.InstancedMesh(frame, material, parts.length);
		batch.castShadow = true;
		batch.receiveShadow = true;
		for (const [index, [x, y, z, sx, sy, sz, angle = 0]] of parts.entries()) {
			transform.position.set(x, y, z);
			transform.scale.set(sx, sy, sz);
			transform.rotation.z = angle;
			transform.updateMatrix();
			batch.setMatrixAt(index, transform.matrix);
			if (material === stone) {
				tint.setScalar(0.8 + ((index * 7) % 5) * 0.047);
				batch.setColorAt(index, tint);
			}
		}
		mount.add(batch);
		return batch;
	});

	function addPart(
		parent: THREE.Group,
		geometry: THREE.BufferGeometry,
		material: THREE.Material,
		height: number,
	) {
		const part = new THREE.Mesh(geometry, material);
		part.position.y = height;
		part.receiveShadow = true;
		parent.add(part);
		return part;
	}

	const pendulum = new THREE.Group();
	pendulum.name = "crypt-bell-pendulum";
	pendulum.position.set(0, 2.16, -0.09);
	mount.add(pendulum);
	const profile = [
		[0, -0.19],
		[0.17, -0.21],
		[0.24, -0.35],
		[0.31, -0.62],
		[0.41, -0.75],
		[0.46, -0.8],
		[0.49, -0.81],
		[0.53, -0.8],
		[0.53, -0.76],
		[0.46, -0.69],
		[0.38, -0.54],
		[0.31, -0.31],
		[0.23, -0.17],
		[0.15, -0.13],
		[0.12, -0.08],
		[0, -0.08],
	].map(([radius, height]) => new THREE.Vector2(radius, height));
	const shell = new THREE.LatheGeometry(profile, 48);
	const positions = shell.getAttribute("position");
	const colors = new Float32Array(positions.count * 3);
	const castColor = new THREE.Color("hsl(36, 55%, 39%)");
	const patina = new THREE.Color("hsl(166, 36%, 31%)");
	for (let i = 0; i < positions.count; i++) {
		const x = positions.getX(i);
		const z = positions.getZ(i);
		const y = positions.getY(i);
		const streak =
			Math.sin(31 * x + 17 * z) * 0.27 + Math.cos(15 * y - 13 * z) * 0.28;
		const oxidized = THREE.MathUtils.smoothstep(streak - y * 0.25, 0.11, 0.61);
		tint
			.copy(castColor)
			.lerp(patina, oxidized)
			.multiplyScalar(0.88 + streak * 0.22);
		tint.toArray(colors, i * 3);
	}
	shell.setAttribute("color", new THREE.BufferAttribute(colors, 3));
	addPart(pendulum, shell, bronze, 0).name = "crypt-bell-shell";

	const lip = new THREE.TorusGeometry(0.51, 0.018, 6, 48);
	const crown = new THREE.TorusGeometry(0.2, 0.014, 6, 32);
	for (const [geometry, height] of [
		[lip, -0.773],
		[crown, -0.185],
	] as const) {
		addPart(pendulum, geometry, polished, height).rotation.x = -Math.PI / 2;
	}

	const clapper = new THREE.Group();
	clapper.name = "crypt-bell-clapper";
	clapper.position.y = -0.22;
	pendulum.add(clapper);
	const rod = new THREE.CylinderGeometry(0.021, 0.026, 0.61, 8);
	const weight = new THREE.SphereGeometry(0.082, 12, 8);
	addPart(clapper, rod, iron, -0.29);
	addPart(clapper, weight, iron, -0.61);

	return {
		root: mount,
		dispose() {
			mount.removeFromParent();
			for (const resource of [
				...supports,
				frame,
				grain,
				shell,
				lip,
				crown,
				rod,
				weight,
				stone,
				iron,
				bronze,
				polished,
			])
				resource.dispose();
		},
	};
}

function animateBell(root: THREE.Group) {
	const pendulum = root.getObjectByName("crypt-bell-pendulum");
	const clapper = root.getObjectByName("crypt-bell-clapper");
	if (!pendulum || !clapper) throw new Error("Sino incompleto.");
	return (seconds: number) => {
		const elapsed = cryptBellPhase(seconds);
		const motion = Math.max(0, 1 - elapsed / 3.2) ** 2;
		const angle = elapsed * (Math.PI / 2 / CRYPT_BELL_STRIKE_SECONDS);
		pendulum.rotation.z = Math.sin(angle) * motion * 0.2;
		clapper.rotation.z = Math.sin(angle - elapsed * 1.1) * motion * 0.39;
		return Math.abs(pendulum.rotation.z) * 0.85;
	};
}

export function mountStudioCryptBell(altar: THREE.Group, cell: number) {
	const model = createBellModel();
	model.root.scale.setScalar(cell);
	altar.add(model.root);
	return { dispose: model.dispose, update: animateBell(model.root) };
}

export function mountStudioMapBells(
	scene: THREE.Scene,
	furniture: readonly StudioFurniture[],
	project: (point: WallPoint) => THREE.Vector3,
	worldScale: number,
) {
	const bells = furniture.filter(({ kind }) => kind === "crypt-bell");
	if (!bells.length) return null;
	const model = createBellModel();
	const entries = bells.map(({ point, size, angle }) => {
		const width = size * worldScale;
		const root = model.root.clone(true);
		root.scale.setScalar(width / frameWidth);
		root.rotation.y = -THREE.MathUtils.degToRad(angle);
		root.position.copy(project(point));
		scene.add(root);
		const center = root.position
			.clone()
			.add(new THREE.Vector3(0, width * 0.56, 0));
		return {
			root,
			bounds: new THREE.Sphere(center, width * 0.85),
			update: animateBell(root),
		};
	});
	let visible = entries;

	return {
		setView(frustum: THREE.Frustum) {
			visible = entries.filter(({ bounds }) =>
				frustum.intersectsSphere(bounds),
			);
		},
		get animating() {
			return visible.length > 0;
		},
		tick(seconds: number) {
			for (const { update } of visible) update(seconds);
		},
		dispose() {
			for (const { root } of entries) {
				root.removeFromParent();
				for (const object of root.children)
					if (object instanceof THREE.InstancedMesh) object.dispose();
			}
			model.dispose();
		},
	};
}
