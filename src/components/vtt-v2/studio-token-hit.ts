import * as THREE from "three";
import type { StudioAttackOutcome } from "./studio-attack-aim";

import { impactRibbon } from "./studio-impact-ribbon";

export const STUDIO_TOKEN_HIT_MS = 190;
const SPARK_COUNT = 7;

const impactColors = {
	damage: ["hsl(24, 95%, 67%)", "hsl(49, 96%, 83%)"],
	hit: ["hsl(40, 90%, 78%)", "hsl(48, 96%, 88%)"],
	critical: ["hsl(265, 92%, 76%)", "hsl(284, 98%, 88%)"],
	miss: ["hsl(211, 33%, 74%)", "hsl(211, 33%, 74%)"],
} as const;

type AttackImpact = {
	outcome: StudioAttackOutcome;
	attacker: THREE.Object3D;
	canShow: () => boolean;
	react?: (progress: number, angle: number) => void;
};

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
	kind: keyof typeof impactColors;
	canShow?: () => boolean;
	react?: AttackImpact["react"];
};

export function mountStudioTokenHit() {
	const active = new Map<string, Hit>();
	const transform = new THREE.Object3D();
	const ribbons = new Map<StudioAttackOutcome, THREE.BufferGeometry>();
	let sparkGeometry: THREE.OctahedronGeometry | undefined;

	function stop(id: string) {
		const hit = active.get(id);
		if (!hit) return;
		for (const { visual, rest } of hit.body) visual.position.copy(rest);
		hit.react?.(1, hit.angle);
		hit.effect.removeFromParent();
		hit.arc.material.dispose();
		hit.sparks.dispose();
		hit.sparks.material.dispose();
		active.delete(id);
	}

	function pose(hit: Hit, progress: number) {
		hit.react?.(progress, hit.angle);
		const recoil = 0.14 * (1 - progress) ** 2;
		for (const { visual, rest } of hit.body) {
			visual.position.set(
				rest.x - Math.cos(hit.angle) * recoil,
				rest.y + 0.09 * (1 - progress) * Math.sin(Math.PI * progress),
				rest.z + Math.sin(hit.angle) * recoil,
			);
		}
		hit.effect.rotation.y = hit.angle;
		const missed = hit.kind === "miss";
		const critical = hit.kind === "critical";
		hit.arc.rotation.y = -0.35 + 0.72 * progress;
		hit.arc.position.set(
			missed ? 0.42 - progress * 0.96 : 0,
			0,
			missed ? 0.88 : 0,
		);
		hit.arc.scale.setScalar(
			(critical ? 1.16 : missed ? 1 : 0.91) * (0.86 + 0.41 * progress),
		);
		hit.arc.material.opacity = (missed ? 0.62 : 0.94) * (1 - progress) ** 1.25;
		hit.sparks.material.opacity = 0.98 * (1 - progress);
		for (let index = 0; index < hit.sparks.count; index++) {
			const angle = -1.32 + (index / (SPARK_COUNT - 1)) * 2.64;
			const radius =
				0.31 + progress * (0.47 + (index % 3) * 0.19) * (critical ? 1.5 : 1);
			transform.position.set(
				Math.cos(angle) * radius,
				0.36 + progress * (0.33 + (index % 2) * 0.28) - progress ** 2 * 0.13,
				Math.sin(angle) * radius,
			);
			const length = (1 - progress) * (0.85 + (index % 3) * 0.29);
			transform.scale.set(length, 0.19, 0.22);
			transform.rotation.set(
				0,
				-angle,
				0.3 + (index % 2) * 0.45 - progress * 0.55,
				"YXZ",
			);
			transform.updateMatrix();
			hit.sparks.setMatrixAt(index, transform.matrix);
		}
		hit.sparks.instanceMatrix.needsUpdate = true;
	}

	return {
		strike(id: string, token: THREE.Group, now: number, attack?: AttackImpact) {
			stop(id);
			if (attack && !attack.canShow()) return;
			const kind = attack?.outcome ?? "damage";
			const [arcColor, sparkColor] = impactColors[kind];
			const style = kind === "damage" ? "hit" : kind;
			let arcGeometry = ribbons.get(style);
			if (!arcGeometry) {
				arcGeometry = impactRibbon(style === "critical", style === "miss");
				ribbons.set(style, arcGeometry);
			}
			sparkGeometry ??= new THREE.OctahedronGeometry(0.07);
			const arc = new THREE.Mesh(
				arcGeometry,
				new THREE.MeshBasicMaterial({
					color: arcColor,
					vertexColors: true,
					forceSinglePass: true,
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
					color: sparkColor,
					depthWrite: false,
					transparent: true,
					toneMapped: false,
				}),
				kind === "miss" ? 0 : SPARK_COUNT,
			);
			sparks.frustumCulled = false;
			sparks.raycast = () => {};
			sparks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
			const effect = new THREE.Group();
			effect.name = "token-hit";
			// Só perda real de PV desloca o corpo da miniatura.
			const body = attack
				? []
				: token.children
						.filter(
							({ name }) => name === "token-body" || name === "token-portrait",
						)
						.map((visual) => ({ visual, rest: visual.position.clone() }));
			const angle = attack
				? Math.atan2(
						token.position.z - attack.attacker.position.z,
						attack.attacker.position.x - token.position.x,
					)
				: ((now % 11) / 11) * Math.PI * 2;
			const hit: Hit = {
				effect,
				arc,
				sparks,
				body,
				angle,
				kind,
				started: now,
				canShow: attack?.canShow,
				react: attack?.react,
			};
			effect.add(arc, sparks);
			token.add(effect);
			active.set(id, hit);
			pose(hit, 0);
		},
		stop,
		tick(now: number) {
			for (const [id, hit] of active) {
				const progress = Math.max(0, (now - hit.started) / STUDIO_TOKEN_HIT_MS);
				if (progress >= 1 || hit.canShow?.() === false) stop(id);
				else pose(hit, progress);
			}
		},
		get animating() {
			return active.size > 0;
		},
		dispose() {
			for (const id of active.keys()) stop(id);
			for (const geometry of ribbons.values()) geometry.dispose();
			ribbons.clear();
			sparkGeometry?.dispose();
		},
	};
}
