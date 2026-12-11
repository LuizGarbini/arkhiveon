import { Box3, MathUtils, Matrix4, Ray, Vector3 } from "three";

export type StudioCutawayWall = {
	center: Vector3;
	angle: number;
	width: number;
	height: number;
	depth: number;
	applyHeight: (scale: number) => void;
	isVisible?: () => boolean;
};

const loweredHeight = 0.22;
const transitionTime = 180;

export function createStudioWallCutaway(walls: readonly StudioCutawayWall[]) {
	const panels = walls.map((wall) => {
		const { center, angle, width, height, depth } = wall;
		return {
			wall,
			inverse: new Matrix4().makeRotationY(angle).setPosition(center).invert(),
			bounds: new Box3(
				new Vector3(-width / 2, 0, -depth / 2),
				new Vector3(width / 2, height, depth / 2),
			),
			current: 1,
			target: 1,
			from: 1,
			started: null as number | null,
		};
	});
	const ray = new Ray();
	const localRay = new Ray();
	let animating = false;

	return {
		aim(towardCamera: Vector3, targets: readonly Vector3[]) {
			for (const panel of panels) {
				const blocked =
					panel.wall.isVisible?.() !== false &&
					targets.some((point) => {
						ray.set(point, towardCamera);
						return localRay
							.copy(ray)
							.applyMatrix4(panel.inverse)
							.intersectsBox(panel.bounds);
					});
				const target = blocked ? loweredHeight : 1;
				if (target === panel.target) continue;
				panel.target = target;
				panel.from = panel.current;
				panel.started = null;
				animating = true;
			}
		},
		tick(time: number, reducedMotion: boolean) {
			if (!animating) return false;
			animating = false;
			let changed = false;
			for (const panel of panels) {
				if (panel.current === panel.target) continue;
				panel.started ??= time;
				const progress = reducedMotion
					? 1
					: MathUtils.clamp((time - panel.started) / transitionTime, 0, 1);
				const height =
					progress === 1
						? panel.target
						: MathUtils.lerp(
								panel.from,
								panel.target,
								MathUtils.smoothstep(progress, 0, 1),
							);
				if (height !== panel.current) {
					panel.current = height;
					panel.wall.applyHeight(height);
					changed = true;
				}
				animating ||= progress < 1;
			}
			return changed;
		},
		get animating() {
			return animating;
		},
	};
}
