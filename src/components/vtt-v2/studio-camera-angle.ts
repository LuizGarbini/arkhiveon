import { Vector3 } from "three";

export type StudioCameraMode = "orbit" | "tactical";

// O OrbitControls usa o eixo Y para orientar a câmera. Manter um deslocamento
// mínimo no eixo Z evita perder a direção da planta no polo.
export function studioTacticalOffset(distance: number) {
	return new Vector3(0, 1, 0.0001).setLength(distance);
}
