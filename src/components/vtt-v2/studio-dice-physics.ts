import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { harborRandom } from "./harbor-layout";
import type { TrayDie } from "./studio-dice-model";
import {
	diceGeometry,
	diceRadius,
	faceLabel,
	type PhysicalFace,
	physicalFaces,
} from "./studio-dice-shape";

const defaultBounds = { halfLength: 5.8, halfWidth: 3.2 };

const STEP = 1 / 120;
const MAX_STEPS = 600;

type Pose = {
	position: { x: number; y: number; z: number };
	rotation: { x: number; y: number; z: number; w: number };
};

export type TrayTrajectory = {
	frames: Pose[][];
	faces: { index: number; alignment: number; label: string }[];
	contacts: { floor: boolean; rail: boolean; dice: boolean };
};

let initialization: Promise<void> | undefined;

function sampleBody(body: RAPIER.RigidBody): Pose {
	const { x, y, z } = body.translation();
	const { x: qx, y: qy, z: qz, w } = body.rotation();
	return { position: { x, y, z }, rotation: { x: qx, y: qy, z: qz, w } };
}

function findUpFace(
	pose: Pose,
	faces: PhysicalFace[],
	sides: TrayDie["sides"],
) {
	const { x, y, z, w } = pose.rotation;
	const orientation = new THREE.Quaternion(x, y, z, w).invert();
	const localUp = new THREE.Vector3(0, sides === 4 ? -1 : 1, 0).applyQuaternion(
		orientation,
	);
	let index = 0;
	let alignment = -1;
	faces.forEach(({ normal }, face) => {
		const dot = normal.dot(localUp);
		if (dot > alignment) {
			index = face;
			alignment = dot;
		}
	});
	return { index, alignment };
}

function quiet(body: RAPIER.RigidBody) {
	const speed = body.linvel();
	const rotation = body.angvel();
	return (
		Math.hypot(speed.x, speed.y, speed.z) < 0.13 &&
		Math.hypot(rotation.x, rotation.y, rotation.z) < 0.25
	);
}

function simulate(
	dice: readonly TrayDie[],
	seed: number,
	{ halfLength, halfWidth }: typeof defaultBounds,
): TrayTrajectory | null {
	const world = new RAPIER.World({ x: 0, y: -21, z: 0 });
	const queue = new RAPIER.EventQueue(true);
	const random = harborRandom(seed);
	world.timestep = STEP;
	const contacts = { floor: false, rail: false, dice: false };
	const surfaces = new Map<number, keyof typeof contacts>();
	try {
		function surface(
			half: [number, number, number],
			center: [number, number, number],
			tag: "floor" | "rail",
		) {
			const collider = world.createCollider(
				RAPIER.ColliderDesc.cuboid(...half)
					.setTranslation(...center)
					.setFriction(tag === "floor" ? 0.72 : 0.48)
					.setRestitution(tag === "floor" ? 0.36 : 0.53),
			);
			surfaces.set(collider.handle, tag);
		}
		surface([halfLength, 0.18, halfWidth], [0, -0.18, 0], "floor");
		for (const side of [-1, 1]) {
			surface(
				[0.15, 1.9, halfWidth + 0.3],
				[side * (halfLength + 0.15), 1.38, 0],
				"rail",
			);
			surface(
				[halfLength + 0.3, 1.9, 0.15],
				[0, 1.38, side * (halfWidth + 0.15)],
				"rail",
			);
		}

		const radius = diceRadius(dice.length);
		const entries = dice.map((die, index) => {
			const laneCount = Math.min(dice.length, 4);
			const lane = ((index % 4) - (laneCount - 1) / 2) * radius * 2.16;
			const row = Math.floor(index / 4);
			const geometry = diceGeometry(die.sides, radius);
			const faces = physicalFaces(geometry);
			const shape = RAPIER.ColliderDesc.convexHull(
				new Float32Array(geometry.attributes.position.array),
			);
			geometry.dispose();
			if (!shape || faces.length !== die.sides)
				throw new Error("Geometria de dado inválida");
			const initial = new THREE.Quaternion().setFromEuler(
				new THREE.Euler(random() * 6, random() * 6, random() * 6),
			);
			const body = world.createRigidBody(
				RAPIER.RigidBodyDesc.dynamic()
					.setTranslation(
						-halfLength + 0.85 + row * 1.62,
						1.55 + random() * 0.55 + row * 0.3,
						lane,
					)
					.setRotation(initial)
					.setLinvel(
						16 +
							random() * 4 +
							Math.max(0, halfLength - defaultBounds.halfLength) * 1.8,
						-0.4 - random() * 0.6,
						-lane * 2.3 + (random() - 0.5),
					)
					.setAngvel({
						x: (random() - 0.5) * 17,
						y: (random() - 0.5) * 12,
						z: -10 - random() * 7,
					})
					.setLinearDamping(0.27)
					.setAngularDamping(0.37)
					.setCcdEnabled(true),
			);
			const collider = world.createCollider(
				shape
					.setFriction(0.57)
					.setRestitution(0.42)
					.setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
				body,
			);
			surfaces.set(collider.handle, "dice");
			return { body, faces, die };
		});

		const snapshot = () => entries.map(({ body }) => sampleBody(body));
		const frames = [snapshot()];
		let calm = 0;
		for (let tick = 1; tick <= MAX_STEPS; tick++) {
			world.step(queue);
			queue.drainCollisionEvents((first, second, started) => {
				if (!started) return;
				const a = surfaces.get(first);
				const b = surfaces.get(second);
				if (a && b && (a === "dice" || b === "dice"))
					contacts[a === "dice" ? b : a] = true;
			});
			if (tick % 2 === 0) frames.push(snapshot());
			if (tick < 95) continue;
			calm = entries.every(({ body }) => quiet(body)) ? calm + 1 : 0;
			if (calm < 18) continue;
			const poses = snapshot();
			const faces = entries.map(({ die, faces: shapeFaces }, index) => ({
				...findUpFace(poses[index], shapeFaces, die.sides),
				label: faceLabel(die, die.landed),
			}));
			if (
				faces.every(
					({ alignment }, i) =>
						alignment > 0.98 && poses[i].position.y < radius + 0.18,
				)
			) {
				frames.push(poses);
				return { frames, faces, contacts };
			}
		}
		return null;
	} finally {
		queue.free();
		world.free();
	}
}

export async function simulateDiceTray(
	dice: readonly TrayDie[],
	seed: number,
	bounds = defaultBounds,
) {
	if (!dice.length) return null;
	initialization ??= RAPIER.init().catch((error: unknown) => {
		initialization = undefined;
		throw error;
	});
	await initialization;
	for (let attempt = 0; attempt < 4; attempt++) {
		const trajectory = simulate(dice, seed + attempt * 173, bounds);
		if (trajectory) return trajectory;
	}
	return null;
}
