import * as THREE from "three";

const DURATION_MS = 190;
const SPARK_COUNT = 7;

type Hit = {
	effect: THREE.Group;
	arc: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
	sparks: THREE.InstancedMesh<
		THREE.OctahedronGeometry,
		THREE.MeshBasicMaterial
	>;
	body: { visual: THREE.Object3D; rest: THREE.Vector3 }[];
	angle: number;
	started: number;
};

function impactArc() {
	const segments = 22;
	const points: number[] = [];
	const indices: number[] = [];
	for (let index = 0; index <= segments; index++) {
		const ratio = index / segments;
		const angle = (ratio - 0.5) * Math.PI * 0.92;
		const taper = Math.sin(Math.PI * ratio) ** 0.75;
		for (const radius of [0.57 - taper * 0.14, 0.57 + taper * 0.06]) {
			const x = Math.cos(angle) * radius;
			const z = Math.sin(angle) * radius;
			points.push(x, 0.44 + z * 0.4, z);
		}
		if (index < segments) {
			const start = index * 2;
			indices.push(
				start,
				start + 1,
				start + 2,
				start + 1,
				start + 3,
				start + 2,
			);
		}
	}
	return new THREE.BufferGeometry()
		.setAttribute("position", new THREE.Float32BufferAttribute(points, 3))
		.setIndex(indices);
}

export function mountStudioTokenHit() {
	const active = new Map<string, Hit>();
	const transform = new THREE.Object3D();
	let arcGeometry: THREE.BufferGeometry | undefined;
	let sparkGeometry: THREE.OctahedronGeometry | undefined;

	function stop(id: string) {
		const hit = active.get(id);
		if (!hit) return;
		for (const { visual, rest } of hit.body) visual.position.copy(rest);
		hit.effect.removeFromParent();
		hit.arc.material.dispose();
		hit.sparks.dispose();
		hit.sparks.material.dispose();
		active.delete(id);
	}

	function pose(hit: Hit, progress: number) {
		const recoil = 0.14 * (1 - progress) ** 2;
		for (const { visual, rest } of hit.body) {
			visual.position.set(
				rest.x - Math.cos(hit.angle) * recoil,
				rest.y + 0.09 * (1 - progress) * Math.sin(Math.PI * progress),
				rest.z + Math.sin(hit.angle) * recoil,
			);
		}
		hit.effect.rotation.y = hit.angle;
		hit.arc.rotation.y = -0.35 + 0.72 * progress;
		hit.arc.scale.setScalar(0.86 + 0.41 * progress);
		hit.arc.material.opacity = 0.94 * (1 - progress) ** 1.25;
		hit.sparks.material.opacity = 0.98 * (1 - progress);
		for (let index = 0; index < SPARK_COUNT; index++) {
			const angle = -1.32 + (index / (SPARK_COUNT - 1)) * 2.64;
			const radius = 0.31 + progress * (0.47 + (index % 3) * 0.19);
			transform.position.set(
				Math.cos(angle) * radius,
				0.36 + progress * (0.33 + (index % 2) * 0.28) - progress ** 2 * 0.13,
				Math.sin(angle) * radius,
			);
			transform.scale.set(0.66 + progress * 0.45, 0.6, 0.54);
			transform.rotation.set(progress * 2, angle, -0.45);
			transform.updateMatrix();
			hit.sparks.setMatrixAt(index, transform.matrix);
		}
		hit.sparks.instanceMatrix.needsUpdate = true;
	}

	return {
		strike(
			id: string,
			token: THREE.Group,
			temporaryOnly: boolean,
			now: number,
		) {
			stop(id);
			arcGeometry ??= impactArc();
			sparkGeometry ??= new THREE.OctahedronGeometry(0.07);
			const arc = new THREE.Mesh(
				arcGeometry,
				new THREE.MeshBasicMaterial({
					color: temporaryOnly ? "hsl(183, 88%, 73%)" : "hsl(24, 95%, 67%)",
					side: THREE.DoubleSide,
					depthWrite: false,
					transparent: true,
					toneMapped: false,
				}),
			);
			arc.raycast = () => {};
			const sparks = new THREE.InstancedMesh(
				sparkGeometry,
				new THREE.MeshBasicMaterial({
					color: temporaryOnly ? "hsl(171, 91%, 87%)" : "hsl(49, 96%, 83%)",
					depthWrite: false,
					transparent: true,
					toneMapped: false,
				}),
				SPARK_COUNT,
			);
			sparks.frustumCulled = false;
			sparks.raycast = () => {};
			sparks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
			const effect = new THREE.Group();
			effect.name = "token-hit";
			const body = token.children
				.filter(
					({ name }) => name === "token-body" || name === "token-portrait",
				)
				.map((visual) => ({ visual, rest: visual.position.clone() }));
			const angle = ((now % 11) / 11) * Math.PI * 2;
			const hit = { effect, arc, sparks, body, angle, started: now };
			effect.add(arc, sparks);
			token.add(effect);
			active.set(id, hit);
			pose(hit, 0);
		},
		stop,
		tick(now: number) {
			for (const [id, hit] of active) {
				const progress = Math.max(0, (now - hit.started) / DURATION_MS);
				if (progress >= 1) stop(id);
				else pose(hit, progress);
			}
		},
		get animating() {
			return active.size > 0;
		},
		dispose() {
			for (const id of active.keys()) stop(id);
			arcGeometry?.dispose();
			sparkGeometry?.dispose();
		},
	};
}
