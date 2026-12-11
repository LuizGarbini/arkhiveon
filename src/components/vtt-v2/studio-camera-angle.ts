import { Vector3 } from "three";

export type StudioCameraMode = "orbit" | "tactical";

// O OrbitControls usa o eixo Y para orientar a câmera. Manter um deslocamento
// mínimo no eixo Z evita perder a direção da planta no polo.
export function studioTacticalOffset(distance: number) {
	return new Vector3(0, 1, 0.0001).setLength(distance);
}

const FOCUS_DURATION_MS = 190;

/** Translada câmera e alvo juntos, preservando o ângulo e a distância de órbita. */
export function createStudioCameraPan(position: Vector3, target: Vector3) {
	const from = new Vector3();
	const destination = new Vector3();
	const next = new Vector3();
	const delta = new Vector3();
	let started: number | null = null;

	function translate(point: Vector3) {
		position.add(delta.subVectors(point, target));
		target.copy(point);
	}

	return {
		get active() {
			return started !== null;
		},
		focus(point: Vector3, time: number, animate: boolean) {
			started = null;
			if (target.distanceToSquared(point) < 1e-8) return false;
			if (!animate) {
				translate(point);
				return true;
			}
			from.copy(target);
			destination.copy(point);
			started = time;
			return false;
		},
		tick(time: number) {
			if (started === null) return false;
			const progress = Math.min(
				1,
				Math.max(0, (time - started) / FOCUS_DURATION_MS),
			);
			const eased = progress * progress * (3 - 2 * progress);
			translate(next.lerpVectors(from, destination, eased));
			if (progress === 1) started = null;
			return true;
		},
		cancel() {
			started = null;
		},
	};
}
