import {
	MathUtils,
	type Object3D,
	type OrthographicCamera,
	Vector3,
} from "three";

import { mobileAttackViewport } from "@/components/vtt/vtt-attack-viewport";
import type { StudioAttackFeedback } from "./studio-attack-aim";
import { STUDIO_CAMERA_FOCUS_MS } from "./studio-camera-angle";

type View = {
	target: Vector3;
	offset: Vector3;
	zoom: number;
};

// Uma magia pode levar 430 ms em voo depois do gesto. O tempo restante
// mantém o resultado e a mudança de PV à vista antes de devolver a câmera.
const returnAfter = STUDIO_CAMERA_FOCUS_MS + 1200;

function frameDuel(
	camera: OrthographicCamera,
	host: HTMLElement,
	from: View,
	attacker: Object3D,
	target: Object3D,
	maxZoom: number,
): View | undefined {
	const { clientWidth: width, clientHeight: height } = host;
	if (!width || !height) return;
	const visible = mobileAttackViewport(host, true);
	const room = visible?.height ?? height;
	const headroom = Math.min(50, room * 0.18);
	const bottom = Math.min(visible ? 20 : 58, room * 0.18);
	const pad = Math.min(76, width * 0.16);

	// Conservar o lado da mesa. Se um combatente esconder o outro, abrir
	// somente o ângulo necessário para separar as silhuetas na horizontal.
	const axis = target.position.clone().sub(attacker.position).setY(0);
	const distance = axis.length();
	if (distance < 0.001) return;
	axis.normalize();
	const forward = from.offset.clone().setY(0).normalize();
	if (!forward.lengthSq()) forward.z = 1;
	const across = axis.x * forward.z - axis.z * forward.x;
	const separation = Math.min(
		0.78,
		((attacker.scale.x + target.scale.x) * 0.65) / distance,
	);
	if (Math.abs(across) < separation) {
		const side = across < 0 ? -1 : 1;
		const along = Math.sign(axis.dot(forward)) * Math.sqrt(1 - separation ** 2);
		forward.set(
			axis.x * along - axis.z * side * separation,
			0,
			axis.z * along + axis.x * side * separation,
		);
	}

	const elevation = MathUtils.degToRad(28);
	const offset = forward
		.clone()
		.setY(Math.tan(elevation))
		.setLength(from.offset.length());
	const right = new Vector3(forward.z, 0, -forward.x);
	const up = offset.clone().cross(right).normalize();
	// Limites projetados de cada peça, incluindo bases grandes, desnível e
	// espaço para o nome do turno e o resultado do ataque.
	let left = Infinity,
		rightEdge = -Infinity,
		low = Infinity,
		high = -Infinity;
	for (const actor of [attacker, target]) {
		const x = actor.position.dot(right);
		const y = actor.position.dot(up);
		const radius = actor.scale.x * 0.62;
		left = Math.min(left, x - radius);
		rightEdge = Math.max(rightEdge, x + radius);
		low = Math.min(low, y - radius * Math.sin(elevation));
		high = Math.max(high, y + actor.scale.y * 1.85);
	}
	const pixelsPerUnit = Math.min(
		(width - 2 * pad) / (rightEdge - left),
		(room - headroom - bottom) / (high - low),
		(maxZoom * height) / (camera.top - camera.bottom),
	);
	if (!(pixelsPerUnit > 0)) return;
	const center = attacker.position.clone().lerp(target.position, 0.5);
	const shift = (visible?.offsetY ?? 0) + (headroom - bottom) / 2;
	center.addScaledVector(right, (left + rightEdge) / 2 - center.dot(right));
	center.addScaledVector(
		up,
		(low + high) / 2 - center.dot(up) + shift / pixelsPerUnit,
	);
	return {
		target: center,
		offset,
		zoom: (pixelsPerUnit * (camera.top - camera.bottom)) / height,
	};
}

export function createStudioActionCamera(
	camera: OrthographicCamera,
	pivot: Vector3,
	host: HTMLElement,
) {
	let shot:
		| {
				feedback: StudioAttackFeedback;
				start: number;
				before: View;
				action: View;
				rest: View;
				original: View;
				holding: boolean;
		  }
		| undefined;

	function snapshot() {
		return {
			target: pivot.clone(),
			offset: camera.position.clone().sub(pivot),
			zoom: camera.zoom,
		};
	}

	function place(from: View, to: View, t: number) {
		const amount = MathUtils.smoothstep(t, 0, 1);
		camera.zoom = MathUtils.lerp(from.zoom, to.zoom, amount);
		// Interpolar o centro no plano da tela evita um salto lateral no
		// fim de uma aproximação grande.
		pivot.lerpVectors(from.target, to.target, (to.zoom * amount) / camera.zoom);
		camera.position
			.lerpVectors(from.offset, to.offset, amount)
			.setLength(from.offset.length())
			.add(pivot);
		camera.lookAt(pivot);
		camera.updateProjectionMatrix();
	}

	return {
		get feedback() {
			return shot?.feedback;
		},
		get moving() {
			return Boolean(shot && !shot.holding);
		},
		start(
			feedback: StudioAttackFeedback,
			attacker: Object3D,
			target: Object3D,
			now: number,
			maxZoom: number,
			nextTurn?: Vector3,
		) {
			const before = snapshot();
			const rest = shot?.original ?? before;
			const action = frameDuel(camera, host, rest, attacker, target, maxZoom);
			if (!action) return false;
			shot = {
				feedback,
				start: now,
				before,
				action,
				original: rest,
				rest: nextTurn ? { ...rest, target: nextTurn.clone() } : rest,
				holding: false,
			};
			return true;
		},
		tick(now: number) {
			if (!shot) return false;
			const elapsed = now - shot.start;
			if (elapsed >= returnAfter) {
				const progress = (elapsed - returnAfter) / STUDIO_CAMERA_FOCUS_MS;
				place(shot.action, shot.rest, progress);
				shot.holding = false;
				if (progress >= 1) shot = undefined;
			} else {
				if (shot.holding) return false;
				place(shot.before, shot.action, elapsed / STUDIO_CAMERA_FOCUS_MS);
				shot.holding = elapsed >= STUDIO_CAMERA_FOCUS_MS;
			}
			return true;
		},
		cancelNextFocus() {
			if (shot) shot.rest = shot.original;
		},
		stop(restore: boolean) {
			if (!shot) return;
			if (restore) place(shot.rest, shot.rest, 1);
			shot = undefined;
		},
	};
}
