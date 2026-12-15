import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

import type { TokenFigure } from "@/lib/vtt/token-figure";

import {
	type CreatureFigure,
	isCreature,
	sculptCreature,
} from "./studio-creature-sculpt";

type Point = [number, number, number];

export const STUDIO_FIGURE_JOINTS = [
	{ name: "root", position: [0, 0, 0] },
	{ name: "left-leg", position: [-0.071, 0.29, 0] },
	{ name: "right-leg", position: [0.071, 0.29, 0] },
	{ name: "left-arm", position: [-0.143, 0.467, 0.015] },
	{ name: "right-arm", position: [0.143, 0.467, 0.015] },
	{ name: "chest", position: [0, 0.31, 0] },
] as const;
const chestIndex = STUDIO_FIGURE_JOINTS.findIndex(
	({ name }) => name === "chest",
);

export const STUDIO_FIGURE_HAND = [0.178, 0.331, 0.095] as const;

const palettes = {
	traveler: ["hsl(219, 43%, 45%)", "hsl(224, 19%, 19%)", "hsl(31, 68%, 57%)"],
	scout: ["hsl(157, 45%, 39%)", "hsl(166, 28%, 20%)", "hsl(24, 70%, 53%)"],
	guard: ["hsl(215, 18%, 45%)", "hsl(218, 19%, 24%)", "hsl(6, 68%, 47%)"],
	mystic: ["hsl(276, 40%, 45%)", "hsl(278, 25%, 22%)", "hsl(169, 58%, 56%)"],
} satisfies Record<
	Exclude<TokenFigure, CreatureFigure>,
	readonly [string, string, string]
>;

// O perfil varia ao redor do corpo para que as dobras tenham volume
// também quando a câmera está diretamente sobre o tabuleiro.
function vestment(figure: TokenFigure) {
	const robe = figure === "mystic",
		mantle = figure === "traveler";
	const segments = 32;
	const shape = new THREE.CylinderGeometry(1, 1, 1, segments, 4, true);
	const positions = shape.getAttribute("position");
	for (let i = 0; i < positions.count; i++) {
		const x = positions.getX(i),
			z = positions.getZ(i);
		const t = 0.5 - positions.getY(i);
		const angle = Math.atan2(x, z);
		const pleat =
			1 + t * (Math.cos(angle * 8) * 0.075 + Math.cos(angle * 4) * 0.025);
		const radius = robe
			? 0.103 + 0.092 * t
			: mantle
				? 0.105 + 0.127 * Math.sqrt(t)
				: 0.092 + 0.09 * t;
		const hem = robe
			? 0.042
			: mantle
				? 0.345 + 0.064 * Math.abs(x)
				: 0.29 - 0.074 * x + 0.05 * z;
		const y = THREE.MathUtils.lerp(robe ? 0.312 : 0.565, hem, t);
		positions.setXYZ(
			i,
			x * radius * pleat,
			y,
			z * radius * 0.83 * pleat - 0.018 * t,
		);
	}
	shape.computeVertexNormals();
	return shape;
}

export function createStudioFigureGeometry(figure: TokenFigure) {
	const creature = isCreature(figure);
	const steel = "hsl(210, 17%, 65%)";
	const brass = "hsl(37, 59%, 58%)";
	const leather = "hsl(25, 32%, 22%)";
	const face = "hsl(26, 32%, 57%)";
	const parts: THREE.BufferGeometry[] = [];
	const bright = "hsl(46, 63%, 76%)";
	const shadow = "hsl(221, 24%, 10%)";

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
		const normals = geometry.getAttribute("normal");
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
			const edge = Math.max(0, normals.getY(i));
			const light = shade * (1 + edge * 0.32);
			colors.set([color.r * light, color.g * light, color.b * light], i * 3);
			// A roupa acompanha a cintura gradualmente. Braços e pernas mantêm
			// seus próprios pivôs e os acessórios seguem a mão sem deformar.
			const chest =
				!creature && joint === 0
					? THREE.MathUtils.smoothstep(vertices.getY(i), 0.31, 0.445)
					: 0;
			joints[i * 4] = joint;
			weights[i * 4] = 1 - chest;
			if (chest > 0) {
				joints[i * 4 + 1] = chestIndex;
				weights[i * 4 + 1] = chest;
			}
		}
		geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
		geometry.setAttribute("skinIndex", new THREE.BufferAttribute(joints, 4));
		geometry.setAttribute("skinWeight", new THREE.BufferAttribute(weights, 4));
		const plain = geometry.index ? geometry.toNonIndexed() : geometry;
		if (plain !== geometry) geometry.dispose();
		parts.push(plain);
	}

	if (creature) {
		sculptCreature(figure, part);
		return finishFigure(parts);
	}
	const [cloth, folds, accent] = palettes[figure];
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
			new THREE.SphereGeometry(1, 9, 6),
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

	const gem = (
		color: string,
		x: number,
		y: number,
		z: number,
		r: number,
		joint = 0,
	) => {
		part(
			new THREE.OctahedronGeometry(1),
			color,
			[x, y, z],
			[r, r * 1.36, r * 0.7],
			[0, Math.PI / 4, 0],
			joint,
		);
	};
	const band = (
		color: string,
		position: Point,
		width: number,
		height: number,
		depth: number,
		joint = 0,
	) => {
		part(
			new THREE.CylinderGeometry(0.96, 1, 1, 12, 1, true),
			color,
			position,
			[width, height, depth],
			undefined,
			joint,
		);
	};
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
			band(
				figure === "guard" ? brass : leather,
				[side * 0.071, 0.11, 0],
				0.069,
				0.027,
				0.072,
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
	if (figure !== "guard") {
		const fabric = vestment(figure);
		part(fabric, cloth, [0, 0, 0], [1, 1, 1]);
	} else {
		cylinder(folds, [0, 0.286, 0.003], [0.154, 0.081, 0.126], 0.8);
		band(brass, [0, 0.259, 0.003], 0.157, 0.014, 0.128);
		box(accent, [0, 0.234, 0.124], [0.094, 0.162, 0.013]);
		gem(bright, 0, 0.201, 0.135, 0.018);
	}
	cylinder(cloth, [0, 0.397, 0.005], [0.116, 0.235, 0.102], 1.36);
	cylinder(leather, [0, 0.32, 0.008], [0.135, 0.038, 0.118], 0.96);
	box(brass, [0, 0.32, 0.13], [0.038, 0.032, 0.019]);
	for (const side of [-1, 1]) {
		const arm = side < 0 ? 3 : 4;
		oval(
			figure === "guard" ? steel : cloth,
			[side * 0.143, 0.467, 0.015],
			figure === "guard" ? [0.095, 0.079, 0.098] : [0.069, 0.066, 0.066],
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
		if (figure === "guard") {
			band(brass, [side * 0.147, 0.455, 0.015], 0.098, 0.018, 0.101, arm);
			band(folds, [side * 0.147, 0.431, 0.015], 0.091, 0.029, 0.095, arm);
		}
		band(
			figure === "guard" ? steel : brass,
			[side * 0.166, 0.376, 0.06],
			0.05,
			0.026,
			0.057,
			arm,
		);
		oval(
			leather,
			[
				side * STUDIO_FIGURE_HAND[0],
				STUDIO_FIGURE_HAND[1],
				STUDIO_FIGURE_HAND[2],
			],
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
		band(brass, [0, 0.66, 0.007], 0.105, 0.015, 0.097);
		band(folds, [0, 0.553, 0.004], 0.102, 0.027, 0.094);
		cylinder(steel, [0, 0.46, 0], [0.139, 0.11, 0.122], 1.18);
		band(brass, [0, 0.419, 0.003], 0.147, 0.018, 0.129);
		box(accent, [0, 0.466, 0.138], [0.063, 0.109, 0.015]);
		gem(bright, 0, 0.47, 0.15, 0.022);
		oval(brass, [0, 0.713, 0.002], [0.036, 0.055, 0.083]);
		oval(accent, [0, 0.767, -0.034], [0.035, 0.046, 0.129], [0.13, 0, 0]);
		oval(accent, [0, 0.724, -0.14], [0.03, 0.085, 0.044], [-0.48, 0, 0]);
		oval(
			"hsl(10, 74%, 61%)",
			[0, 0.794, -0.038],
			[0.019, 0.024, 0.112],
			[0.16, 0, 0],
		);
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
		if (figure === "scout")
			oval(cloth, [0, 0.687, 0.02], [0.097, 0.058, 0.093], [-0.33, 0, 0]);
		oval(accent, [0, 0.543, 0.047], [0.112, 0.029, 0.081]);
		for (const side of [-1, 1]) {
			box(
				shadow,
				[0.026 * side, 0.62, 0.118],
				[0.017, 0.012, 0.006],
				[0, side * 0.27, 0],
			);
			box(
				leather,
				[0.026 * side, 0.637, 0.116],
				[0.032, 0.009, 0.006],
				[0, side * 0.27, side * 0.09],
			);
		}
		gem(brass, 0, 0.505, 0.146, 0.032);
		gem(accent, 0, 0.506, 0.163, 0.017);
	}
	if (figure === "scout") {
		oval(folds, [0, 0.58, 0.101], [0.071, 0.033, 0.032]);
		oval(cloth, [0.026, 0.72, -0.079], [0.07, 0.056, 0.119], [-0.48, -0.23, 0]);
		oval(
			accent,
			[0.076, 0.731, -0.132],
			[0.017, 0.096, 0.044],
			[0.74, -0.18, -0.48],
		);
		box(leather, [0.003, 0.419, 0.15], [0.029, 0.269, 0.017], [0.15, 0, -0.77]);
		box(brass, [0.06, 0.48, 0.166], [0.046, 0.026, 0.02], [0, 0, -0.77]);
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
		// O capuz curva para trás só no topo para manter o diadema contínuo.
		const hood = new THREE.CylinderGeometry(0.025, 1, 1, 16, 4);
		const hoodVertices = hood.getAttribute("position");
		for (let i = 0; i < hoodVertices.count; i++) {
			const height = hoodVertices.getY(i) + 0.5;
			hoodVertices.setZ(i, hoodVertices.getZ(i) - 0.94 * height * height);
		}
		hood.computeVertexNormals();
		part(hood, cloth, [0, 0.754, -0.006], [0.12, 0.158, 0.117]);
		band(brass, [0, 0.681, -0.005], 0.126, 0.024, 0.124);
		gem(accent, 0, 0.678, 0.123, 0.026);
		band(accent, [0, 0.074, -0.017], 0.205, 0.021, 0.17);
		for (const side of [-1, 1]) {
			box(
				brass,
				[side * 0.051, 0.194, 0.121],
				[0.012, 0.268, 0.014],
				[-0.18, 0, side * 0.109],
			);
			box(
				accent,
				[side * 0.033, 0.411, 0.133],
				[0.014, 0.162, 0.013],
				[0.1, 0, -side * 0.17],
			);
		}
		gem(bright, 0, 0.193, 0.141, 0.032);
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
		const angle: Point = [-0.25, 0.24, -0.2];
		box(bright, [0.154, 0.348, 0.128], [0.108, 0.135, 0.031], angle, 4);
		box(brass, [0.159, 0.351, 0.146], [0.121, 0.144, 0.014], angle, 4);
		box(folds, [0.161, 0.353, 0.154], [0.097, 0.119, 0.012], angle, 4);
		gem(accent, 0.165, 0.355, 0.164, 0.021, 4);
	} else if (figure === "traveler") {
		cylinder(
			folds,
			[0, 0.68, -0.004],
			[0.205, 0.026, 0.177],
			0.97,
			Math.PI * 2,
			[-0.07, 0, 0.12],
		);
		cylinder(
			cloth,
			[0, 0.736, -0.003],
			[0.12, 0.106, 0.112],
			0.65,
			Math.PI * 2,
			[-0.06, 0, 0.12],
		);
		band(accent, [0, 0.712, -0.003], 0.118, 0.022, 0.11);
		oval(
			bright,
			[0.139, 0.764, -0.01],
			[0.022, 0.086, 0.03],
			[-0.2, 0.12, -0.6],
		);
		gem(brass, 0.107, 0.704, 0.049, 0.027);
		box(
			leather,
			[-0.029, 0.462, 0.149],
			[0.044, 0.244, 0.02],
			[-0.24, 0, 0.68],
		);
		box(leather, [-0.12, 0.299, 0.104], [0.114, 0.124, 0.075], [0, -0.48, 0.1]);
		gem(brass, -0.138, 0.312, 0.141, 0.017);
		oval(leather, [0, 0.389, -0.15], [0.119, 0.124, 0.084]);
		cylinder(
			accent,
			[0, 0.465, -0.196],
			[0.042, 0.253, 0.041],
			1,
			Math.PI * 2,
			[0, 0, Math.PI / 2],
		);
	}
	return finishFigure(parts);
}

function finishFigure(parts: THREE.BufferGeometry[]) {
	const result = mergeGeometries(parts);
	for (const geometry of parts) geometry.dispose();
	if (!result) throw new Error("Não foi possível montar a miniatura.");
	return result;
}
