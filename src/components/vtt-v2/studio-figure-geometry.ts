import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

import type { TokenFigure } from "@/lib/vtt/token-figure";

type Point = [number, number, number];

export const STUDIO_FIGURE_JOINTS = [
	{ name: "root", position: [0, 0, 0] },
	{ name: "left-leg", position: [-0.071, 0.29, 0] },
	{ name: "right-leg", position: [0.071, 0.29, 0] },
	{ name: "left-arm", position: [-0.143, 0.467, 0.015] },
	{ name: "right-arm", position: [0.143, 0.467, 0.015] },
] as const;

const palettes = {
	traveler: ["hsl(225, 24%, 32%)", "hsl(224, 19%, 19%)", "hsl(30, 30%, 38%)"],
	scout: ["hsl(164, 36%, 32%)", "hsl(166, 28%, 20%)", "hsl(24, 62%, 44%)"],
	guard: ["hsl(215, 18%, 45%)", "hsl(218, 19%, 24%)", "hsl(11, 58%, 38%)"],
	mystic: ["hsl(276, 31%, 35%)", "hsl(278, 25%, 22%)", "hsl(169, 58%, 56%)"],
} satisfies Record<TokenFigure, readonly [string, string, string]>;

export function createStudioFigureGeometry(figure: TokenFigure) {
	const [cloth, folds, accent] = palettes[figure];
	const steel = "hsl(210, 17%, 65%)";
	const brass = "hsl(37, 59%, 58%)";
	const leather = "hsl(25, 32%, 22%)";
	const face = "hsl(26, 32%, 57%)";
	const parts: THREE.BufferGeometry[] = [];

	function part(
		geometry: THREE.BufferGeometry,
		tint: string,
		position: Point,
		scale: Point,
		rotation: Point = [0, 0, 0],
		joint = 0,
	) {
		geometry.scale(...scale);
		geometry.rotateX(rotation[0]).rotateY(rotation[1]).rotateZ(rotation[2]);
		geometry.translate(...position);
		const vertices = geometry.getAttribute("position");
		const color = new THREE.Color(tint);
		const colors = new Float32Array(vertices.count * 3);
		const joints = new Uint16Array(vertices.count * 4);
		const weights = new Float32Array(vertices.count * 4);
		for (let i = 0; i < vertices.count; i++) {
			const shade = THREE.MathUtils.lerp(
				0.73,
				1.04,
				THREE.MathUtils.clamp(vertices.getY(i) / 0.78, 0, 1),
			);
			colors.set([color.r * shade, color.g * shade, color.b * shade], i * 3);
			joints[i * 4] = joint;
			weights[i * 4] = 1;
		}
		geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
		geometry.setAttribute("skinIndex", new THREE.BufferAttribute(joints, 4));
		geometry.setAttribute("skinWeight", new THREE.BufferAttribute(weights, 4));
		const plain = geometry.index ? geometry.toNonIndexed() : geometry;
		if (plain !== geometry) geometry.dispose();
		parts.push(plain);
	}

	const box = (
		tint: string,
		position: Point,
		scale: Point,
		rotation?: Point,
		joint?: number,
	) => part(new THREE.BoxGeometry(), tint, position, scale, rotation, joint);
	const oval = (
		tint: string,
		position: Point,
		scale: Point,
		rotation?: Point,
		joint?: number,
	) =>
		part(
			new THREE.SphereGeometry(1, 10, 7),
			tint,
			position,
			scale,
			rotation,
			joint,
		);
	const cylinder = (
		tint: string,
		position: Point,
		scale: Point,
		top = 0.78,
		arc = Math.PI * 2,
		rotation?: Point,
		joint?: number,
	) =>
		part(
			new THREE.CylinderGeometry(top, 1, 1, 12, 1, false, 0, arc),
			tint,
			position,
			scale,
			rotation,
			joint,
		);

	for (const side of [-1, 1]) {
		const leg = side < 0 ? 1 : 2;
		const robed = figure === "mystic";
		oval(
			leather,
			[side * 0.071, 0.045, 0.032],
			[0.061, 0.043, 0.106],
			undefined,
			robed ? 0 : leg,
		);
		if (!robed) {
			cylinder(
				folds,
				[side * 0.071, 0.18, 0],
				[0.065, 0.22, 0.067],
				0.82,
				undefined,
				undefined,
				leg,
			);
			if (figure === "guard")
				oval(
					steel,
					[side * 0.071, 0.176, 0.044],
					[0.052, 0.09, 0.032],
					undefined,
					leg,
				);
		}
	}
	if (figure === "mystic") {
		cylinder(cloth, [0, 0.181, -0.01], [0.181, 0.29, 0.142], 0.56);
		cylinder(accent, [0, 0.054, -0.01], [0.183, 0.014, 0.145], 0.97);
	} else if (figure !== "guard") {
		cylinder(folds, [0, 0.326, -0.044], [0.185, 0.41, 0.15], 0.67, Math.PI, [
			0,
			Math.PI / 2,
			0,
		]);
	}
	cylinder(cloth, [0, 0.397, 0.005], [0.116, 0.235, 0.102], 1.36);
	cylinder(leather, [0, 0.32, 0.008], [0.122, 0.038, 0.105], 0.96);
	box(brass, [0.018, 0.32, 0.115], [0.038, 0.032, 0.019]);
	for (const side of [-1, 1]) {
		const arm = side < 0 ? 3 : 4;
		oval(
			figure === "guard" ? steel : cloth,
			[side * 0.143, 0.467, 0.015],
			[0.069, 0.066, 0.066],
			undefined,
			arm,
		);
		oval(
			folds,
			[side * 0.163, 0.377, 0.051],
			[0.047, 0.1, 0.054],
			[0.36, 0, side * 0.2],
			arm,
		);
		oval(
			leather,
			[side * 0.178, 0.331, 0.095],
			[0.037, 0.043, 0.036],
			undefined,
			arm,
		);
	}
	oval(leather, [0, 0.547, 0.02], [0.067, 0.049, 0.059]);
	if (figure === "guard") {
		oval(steel, [0, 0.621, 0.008], [0.103, 0.128, 0.092]);
		box(folds, [0, 0.626, 0.086], [0.137, 0.027, 0.033]);
		box(steel, [0, 0.614, 0.112], [0.019, 0.063, 0.026]);
		box(accent, [0, 0.734, -0.026], [0.037, 0.048, 0.09]);
		const profile = new THREE.Shape();
		profile.moveTo(-0.112, 0.11);
		profile.lineTo(0.112, 0.11);
		profile.lineTo(0.108, 0.022);
		profile.quadraticCurveTo(0.096, -0.095, 0, -0.152);
		profile.quadraticCurveTo(-0.096, -0.095, -0.108, 0.022);
		profile.closePath();
		part(
			new THREE.ExtrudeGeometry(profile, {
				depth: 0.021,
				bevelEnabled: false,
				curveSegments: 5,
			}),
			brass,
			[-0.169, 0.344, 0.153],
			[1, 1, 1],
			[0, -0.24, -0.12],
			3,
		);
		part(
			new THREE.ExtrudeGeometry(profile, {
				depth: 0.012,
				bevelEnabled: false,
				curveSegments: 5,
			}),
			accent,
			[-0.169, 0.344, 0.173],
			[0.87, 0.88, 1],
			[0, -0.24, -0.12],
			3,
		);
		oval(steel, [-0.169, 0.351, 0.196], [0.037, 0.05, 0.023], undefined, 3);
		box(
			steel,
			[0.208, 0.496, 0.116],
			[0.035, 0.345, 0.022],
			[0.12, 0, -0.16],
			4,
		);
		box(brass, [0.188, 0.358, 0.106], [0.108, 0.022, 0.035], [0, 0, -0.16], 4);
	} else {
		oval(folds, [0, 0.623, -0.014], [0.104, 0.129, 0.098]);
		oval(leather, [0, 0.612, 0.061], [0.071, 0.076, 0.045]);
		oval(face, [0, 0.612, 0.093], [0.055, 0.057, 0.028]);
		oval(cloth, [0, 0.687, 0.02], [0.097, 0.058, 0.093], [-0.33, 0, 0]);
		oval(accent, [0, 0.543, 0.047], [0.112, 0.029, 0.081]);
	}
	if (figure === "scout") {
		const bow = new THREE.CatmullRomCurve3([
			new THREE.Vector3(-0.213, 0.165, 0.114),
			new THREE.Vector3(-0.239, 0.234, 0.181),
			new THREE.Vector3(-0.19, 0.333, 0.176),
			new THREE.Vector3(-0.234, 0.44, 0.165),
			new THREE.Vector3(-0.202, 0.514, 0.109),
		]);
		part(
			new THREE.TubeGeometry(bow, 14, 0.018, 6, false),
			brass,
			[0, 0, 0],
			[1, 1, 1],
			undefined,
			3,
		);
		box(steel, [-0.208, 0.337, 0.112], [0.006, 0.35, 0.006], undefined, 3);
		cylinder(
			leather,
			[0.091, 0.423, -0.113],
			[0.045, 0.27, 0.046],
			1,
			Math.PI * 2,
			[0.18, 0, -0.29],
		);
		box(brass, [0.129, 0.565, -0.088], [0.047, 0.076, 0.017], [0, 0, -0.29]);
	} else if (figure === "mystic") {
		cylinder(
			leather,
			[-0.205, 0.369, 0.096],
			[0.025, 0.71, 0.025],
			0.86,
			Math.PI * 2,
			[0, 0, -0.1],
			3,
		);
		cylinder(
			brass,
			[-0.167, 0.722, 0.097],
			[0.043, 0.032, 0.043],
			undefined,
			undefined,
			undefined,
			3,
		);
		part(
			new THREE.OctahedronGeometry(1),
			accent,
			[-0.163, 0.756, 0.097],
			[0.038, 0.049, 0.038],
			[0, 0.25, 0.1],
			3,
		);
		box(
			brass,
			[0.154, 0.348, 0.128],
			[0.099, 0.117, 0.036],
			[-0.25, 0.24, -0.2],
			4,
		);
	} else if (figure === "traveler") {
		oval(leather, [0, 0.389, -0.105], [0.116, 0.112, 0.053]);
	}
	const result = mergeGeometries(parts);
	for (const geometry of parts) geometry.dispose();
	if (!result) throw new Error("Não foi possível montar a miniatura.");
	return result;
}
