import { CurvePath, LineCurve3, MathUtils, type Vector3 } from "three";
import type { WallPoint } from "@/lib/vtt/walls";

function turnToward(from: number, to: number, weight: number) {
	const turn = to - from;
	return from + Math.atan2(Math.sin(turn), Math.cos(turn)) * weight;
}

export function travelFacing(
	start: number,
	direction: number,
	facing: number | undefined,
	elapsed: number,
	duration: number,
) {
	const windowMs = Math.min(75, duration / 2);
	const heading = turnToward(
		start,
		direction,
		MathUtils.smoothstep(elapsed, 0, windowMs),
	);
	if (facing === undefined || !Number.isFinite(facing)) return heading;
	return turnToward(
		heading,
		MathUtils.degToRad(180 - facing),
		MathUtils.smoothstep(elapsed, duration - windowMs, duration),
	);
}

type StudioTravel = {
	curve: CurvePath<Vector3>;
	duration: number;
	heading: (progress: number) => number;
	remaining: (progress: number) => Vector3[];
};

export function studioTokenTravel(
	path: readonly WallPoint[] | undefined,
	position: Vector3,
	destination: Vector3,
	previousDestination: Vector3 | undefined,
	project: (point: WallPoint) => Vector3,
	cell: number,
	previous?: { travel: StudioTravel; progress: number },
): StudioTravel | null {
	if (!(cell > 0)) return null;
	// Clientes antigos omitem a rota em trechos retos. Se a peça ainda
	// está fazendo uma curva, esse trecho começa no destino anterior.
	const resume =
		previous && previousDestination && previousDestination.y === destination.y;
	const points =
		path?.map((point) => project(point).setY(destination.y)) ??
		(resume ? [previousDestination, destination] : []);
	if (points.length < 2) return null;
	const start = points[0];
	const end = points[points.length - 1];
	if (!end.equals(destination)) return null;

	// A mensagem pode chegar depois da posição do banco. Só usa a rota se a
	// miniatura ainda estiver na origem ou estiver terminando o passo até ela.
	const tolerance = Math.min(cell * 0.15, start.distanceTo(end) * 0.4);
	const atStart = position.distanceTo(start) <= tolerance;
	if (!atStart && !previousDestination?.equals(start)) return null;

	// Se chegou uma nova ordem antes de concluir a anterior, ainda faltam
	// os vértices até a origem da nova rota. Manter todos evita cortar cantos.
	if (!position.equals(start)) {
		const pending =
			previousDestination?.equals(start) && previous
				? previous.travel.remaining(previous.progress)
				: [];
		points.unshift(position.clone(), ...pending);
	}

	const curve = new CurvePath<Vector3>();
	const headings: number[] = [];
	const ends: Vector3[] = [];
	for (let index = 1; index < points.length; index++) {
		const a = points[index - 1];
		const b = points[index];
		if (a.equals(b)) continue;
		curve.add(new LineCurve3(a, b));
		headings.push(Math.atan2(b.x - a.x, b.z - a.z));
		ends.push(b);
	}
	const distances = curve.getCurveLengths();
	const length = curve.getLength();
	if (!(length > 0) || !Number.isFinite(length)) return null;
	return {
		curve,
		duration: Math.min(
			1300,
			Math.max(points.length === 2 ? 160 : 320, (length / cell) * 150),
		),
		remaining(progress) {
			return ends.filter((_, i) => distances[i] > progress * length);
		},
		// Apenas a orientação antecipa a curva. A base continua na rota aceita.
		heading(progress) {
			const distance = length * progress;
			for (let i = 0; i < headings.length - 1; i++) {
				const corner = distances[i];
				const span = Math.min(
					cell * 0.38,
					(corner - (distances[i - 1] ?? 0)) / 2,
					(distances[i + 1] - corner) / 2,
				);
				if (distance < corner - span) return headings[i];
				if (distance <= corner + span)
					return turnToward(
						headings[i],
						headings[i + 1],
						MathUtils.smoothstep(distance, corner - span, corner + span),
					);
			}
			return headings[headings.length - 1];
		},
	};
}
