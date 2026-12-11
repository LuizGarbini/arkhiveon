import { CurvePath, LineCurve3, type Vector3 } from "three";
import type { WallPoint } from "@/lib/vtt/walls";

export function studioTokenTravel(
	path: readonly WallPoint[] | undefined,
	position: Vector3,
	destination: Vector3,
	previousDestination: Vector3 | undefined,
	project: (point: WallPoint) => Vector3,
	cell: number,
) {
	if (!path || path.length < 3) return null;
	const points = path.map((point) => project(point).setY(destination.y));
	const start = points[0];
	const end = points[points.length - 1];
	if (!end.equals(destination)) return null;

	// A mensagem pode chegar depois da posição do banco. Só usa a rota se a
	// miniatura ainda estiver na origem ou estiver terminando o passo até ela.
	const tolerance = Math.min(cell * 0.15, start.distanceTo(end) * 0.4);
	const atStart = position.distanceTo(start) <= tolerance;
	if (!atStart && !previousDestination?.equals(start)) return null;

	const curve = new CurvePath<Vector3>();
	for (let index = 1; index < points.length; index++) {
		if (!points[index - 1].equals(points[index]))
			curve.add(new LineCurve3(points[index - 1], points[index]));
	}
	const length = curve.getLength();
	if (!(length > 0) || !Number.isFinite(length)) return null;
	return {
		curve,
		duration: Math.min(1300, Math.max(320, (length / cell) * 110)),
	};
}
