import { MathUtils, type OrthographicCamera, Vector3 } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

export type StudioCameraMode = "orbit" | "tactical";

export function createStudioOrbit(
	camera: OrthographicCamera,
	canvas: HTMLElement,
) {
	const orbit = new OrbitControls(camera, canvas);
	orbit.zoomToCursor = true;
	orbit.maxPolarAngle = Math.PI / 2.55;
	stillAfterPinch(orbit, canvas);
	return orbit;
}

// Como na planta: depois da pinça, o dedo que sobra não gira nem arrasta. O
// OrbitControls recomeçaria ali um gesto de um dedo, e a câmera dava um tranco.
function stillAfterPinch(orbit: OrbitControls, canvas: HTMLElement) {
	const fingers = new Set<number>();
	const lift = (event: PointerEvent) => {
		if (!fingers.delete(event.pointerId) || fingers.size !== 1) return;
		const one = orbit.touches.ONE;
		orbit.touches.ONE = null;
		setTimeout(() => {
			orbit.touches.ONE ??= one;
		});
	};
	canvas.addEventListener(
		"pointerdown",
		(event) => {
			if (event.pointerType !== "touch") return;
			if (event.isPrimary) fingers.clear();
			fingers.add(event.pointerId);
		},
		true,
	);
	canvas.addEventListener("pointerup", lift, true);
	canvas.addEventListener("pointercancel", lift, true);
}

// O OrbitControls usa o eixo Y para orientar a câmera. Manter um deslocamento
// mínimo no eixo Z evita perder a direção da planta no polo.
export function studioTacticalOffset(distance: number) {
	return new Vector3(0, 1, 0.0001).setLength(distance);
}

export const STUDIO_CAMERA_FOCUS_MS = 190;

/** Translada câmera e alvo juntos, preservando o ângulo e a distância de órbita. */
export function createStudioCameraPan(
	position: Vector3,
	target: Vector3,
	lens?: { read: () => number; write: (zoom: number) => void },
) {
	const from = new Vector3();
	const destination = new Vector3();
	const next = new Vector3();
	const delta = new Vector3();
	let started: number | null = null;
	let fromZoom = 1;
	let toZoom = 1;

	function translate(point: Vector3) {
		position.add(delta.subVectors(point, target));
		target.copy(point);
	}

	return {
		get active() {
			return started !== null;
		},
		focus(point: Vector3, time: number, animate: boolean, zoom?: number) {
			started = null;
			fromZoom = lens?.read() ?? 1;
			toZoom = lens ? (zoom ?? fromZoom) : fromZoom;
			if (target.distanceToSquared(point) < 1e-8 && fromZoom === toZoom)
				return false;
			if (!animate) {
				translate(point);
				if (fromZoom !== toZoom) lens?.write(toZoom);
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
				Math.max(0, (time - started) / STUDIO_CAMERA_FOCUS_MS),
			);
			const eased = progress * progress * (3 - 2 * progress);
			translate(next.lerpVectors(from, destination, eased));
			if (fromZoom !== toZoom)
				lens?.write(MathUtils.lerp(fromZoom, toZoom, eased));
			if (progress === 1) started = null;
			return true;
		},
		cancel() {
			started = null;
		},
	};
}
