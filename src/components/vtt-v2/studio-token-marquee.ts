import type { Camera, Vector3 } from "three";
import { tokensInsideRect } from "@/lib/vtt/token-selection";
import { insideCamera } from "./studio-pings";

export function studioMarqueeHits(
	camera: Camera,
	anchors: Iterable<{ id: string; center: Vector3 }>,
	rect: {
		x0: number;
		y0: number;
		x1: number;
		y1: number;
		width: number;
		height: number;
	},
) {
	camera.updateMatrixWorld();
	const projected = [];
	for (const { id, center } of anchors) {
		const point = center.clone().project(camera);
		if (!insideCamera(point)) continue;
		projected.push({
			id,
			x: ((point.x + 1) * rect.width) / 2,
			y: ((1 - point.y) * rect.height) / 2,
		});
	}
	return tokensInsideRect(projected, rect);
}
