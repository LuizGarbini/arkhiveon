import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const archBase = 0.76;
const archRise = 0.24;

function extrude(outline: readonly THREE.Vector2[], depth: number) {
	return new THREE.ExtrudeGeometry(new THREE.Shape([...outline]), {
		depth,
		bevelEnabled: false,
	}).translate(0, 0, -depth / 2);
}

function block(
	x: number,
	y: number,
	z: number,
	w: number,
	h: number,
	d: number,
) {
	const box = new THREE.BoxGeometry();
	const geometry = box.toNonIndexed().scale(w, h, d).translate(x, y, z);
	box.dispose();
	return geometry;
}

function merge(parts: THREE.BufferGeometry[]) {
	const geometry = mergeGeometries(parts);
	for (const part of parts) part.dispose();
	return geometry;
}

export function createStudioDoorGeometry(style?: "crypt" | "timber") {
	const crypt = style === "crypt";
	const timber = style === "timber";
	function archTop(x: number) {
		return timber
			? 1
			: archBase + archRise * Math.sqrt(Math.max(0, 1 - (x * 2) ** 2));
	}

	function panel(left: number, right: number, depth: number, inset: number) {
		const outline = [
			new THREE.Vector2(left, 0.025),
			new THREE.Vector2(right, 0.025),
		];
		for (let index = 8; index >= 0; index--) {
			const x = THREE.MathUtils.lerp(left, right, index / 8);
			outline.push(new THREE.Vector2(x, archTop(x) - inset));
		}
		return extrude(outline, depth);
	}

	const core = panel(-0.489, 0.489, 0.38, 0.023);
	const planks = merge(
		Array.from({ length: 6 }, (_, index) => {
			const left = index / 6 - 0.5;
			return panel(left + 0.009, left + 1 / 6 - 0.009, 0.51, 0.017);
		}),
	);

	function archPoint(angle: number, outside: boolean) {
		return new THREE.Vector2(
			Math.cos(angle) * (outside ? 0.615 : 0.5),
			archBase + Math.sin(angle) * (outside ? 0.315 : archRise),
		);
	}

	const wedges = timber
		? [block(0, 1.043, 0, 1.23, 0.114, 1.17)]
		: Array.from({ length: 9 }, (_, index) => {
				const from = (index * Math.PI) / 9 + 0.01;
				const to = ((index + 1) * Math.PI) / 9 - 0.01;
				const outline: THREE.Vector2[] = [];
				for (let step = 0; step <= 4; step++)
					outline.push(
						archPoint(THREE.MathUtils.lerp(from, to, step / 4), true),
					);
				for (let step = 4; step >= 0; step--)
					outline.push(
						archPoint(THREE.MathUtils.lerp(from, to, step / 4), false),
					);
				return extrude(outline, 1.06);
			});
	const jambs = timber
		? [-1, 1].map((side) => block(side * 0.553, 0.505, 0, 0.12, 1.01, 1.12))
		: [-1, 1].flatMap((side) =>
				Array.from({ length: 3 }, (_, row) =>
					block(
						side * 0.5575,
						((row + 0.5) * archBase) / 3,
						0,
						0.115,
						(archBase * 0.98) / 3,
						row === 0 ? 1.11 : 1.03,
					),
				),
			);
	const carvings = crypt
		? [
				...[-1, 1].flatMap((side) => [
					block(side * 0.555, 0.12, 0, 0.136, 0.046, 1.31),
					block(side * 0.555, 0.728, 0, 0.142, 0.052, 1.27),
				]),
				extrude(
					[
						new THREE.Vector2(-0.079, 0.983),
						new THREE.Vector2(0.079, 0.983),
						new THREE.Vector2(0.117, 1.073),
						new THREE.Vector2(0, 1.137),
						new THREE.Vector2(-0.117, 1.073),
					],
					1.33,
				),
			]
		: [];
	const frame = merge([...wedges, ...jambs, ...carvings]);
	const bands = [0.27, 0.68].map((y) => block(-0.01, y, 0, 0.95, 0.036, 0.62));
	const handles = [-1, 1].flatMap((side) => {
		const torus = new THREE.TorusGeometry(1, 0.21, 6, 12);
		const ring = torus
			.toNonIndexed()
			.scale(0.04, 0.032, 0.15)
			.translate(0.32, 0.47, side * 0.36);
		torus.dispose();
		return [block(0.32, 0.49, side * 0.27, 0.09, 0.105, 0.091), ring];
	});
	const braces = crypt
		? [-1, 1].flatMap((side) => [
				block(side * 0.235, 0.472, 0, 0.025, 0.678, 0.65),
				...[0.27, 0.68].map((height) =>
					block(side * 0.235, height, 0, 0.036, 0.047, 0.77),
				),
			])
		: [];
	return {
		core,
		planks,
		frame,
		hardware: merge([...bands, ...handles, ...braces]),
	};
}

export function createStudioWindowGeometry() {
	const frame = merge([
		block(0, 0.225, 0, 1, 0.45, 0.92),
		block(0, 0.962, 0, 1, 0.136, 1.04),
		block(0, 0.45, 0, 1.05, 0.076, 1.4),
		...[-1, 1].map((side) => block(side * 0.455, 0.69, 0, 0.09, 0.49, 1.04)),
	]);
	const planks = merge([
		block(0, 0, 0, 0.956, 0.95, 0.35),
		...[-0.333, 0, 0.333].map((x) => block(x, 0, 0, 0.3, 0.98, 0.5)),
	]);
	const hinges = merge(
		[-0.31, 0.31].map((y) => block(0, y, 0, 0.98, 0.096, 0.64)),
	);
	return { frame, planks, hinges };
}
