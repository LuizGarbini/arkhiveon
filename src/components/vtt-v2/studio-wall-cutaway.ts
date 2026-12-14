import {
	Box3,
	type Camera,
	MathUtils,
	Matrix4,
	type Object3D,
	Ray,
	Vector3,
} from "three";

export type StudioCutawayWall = {
	center: Vector3;
	angle: number;
	width: number;
	height: number;
	depth: number;
	kind?: "door" | "window" | "pillar";
	applyHeight: (scale: number) => void;
	isVisible?: () => boolean;
};

const loweredHeight = 0.22;
const transitionTime = 180;

export function studioCutawayTargets(
	camera: Camera,
	tokens: Iterable<Object3D>,
	covered: (point: Vector3) => boolean,
) {
	const targets: Vector3[] = [];
	const anchor = new Vector3();
	const projected = new Vector3();
	for (const token of tokens) {
		if (!token.visible) continue;
		anchor.copy(token.position);
		anchor.y += 0.15 * token.scale.y;
		projected.copy(anchor).project(camera);
		// A margem mantém o recorte estável enquanto parte da miniatura sai pela borda.
		if (
			Math.abs(projected.x) > 1.08 ||
			Math.abs(projected.y) > 1.08 ||
			Math.abs(projected.z) > 1 ||
			covered(anchor)
		)
			continue;
		targets.push(anchor.clone());
	}
	return targets;
}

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
	const localMount = new Vector3();
	let animating = false;

	return {
		aim(towardCamera: Vector3, targets: readonly Vector3[], lowWalls = false) {
			for (const panel of panels) {
				const blocked =
					panel.wall.isVisible?.() !== false &&
					(lowWalls
						? !panel.wall.kind || panel.wall.kind === "pillar"
						: targets.some((point) => {
								ray.set(point, towardCamera);
								return localRay
									.copy(ray)
									.applyMatrix4(panel.inverse)
									.intersectsBox(panel.bounds);
							}));
				// Um pilar pode coincidir com o centro da miniatura na vista alta.
				const floor = panel.wall.kind === "pillar" ? 0.05 : loweredHeight;
				const target = blocked ? floor : 1;
				if (target === panel.target) continue;
				panel.target = target;
				panel.from = panel.current;
				panel.started = null;
				animating = true;
			}
		},
		wallMount(point: Vector3, reach: number) {
			let closest: (typeof panels)[number] | undefined;
			let distance = reach;
			for (const panel of panels) {
				if (panel.wall.kind) continue;
				localMount.copy(point).applyMatrix4(panel.inverse);
				if (Math.abs(localMount.x) > panel.wall.width / 2) continue;
				const gap = Math.abs(localMount.z);
				if (gap > distance) continue;
				distance = gap;
				closest = panel;
			}
			const panel = closest;
			return panel ? () => panel.wall.height * panel.current : undefined;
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
