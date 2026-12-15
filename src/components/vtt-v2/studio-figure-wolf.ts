import * as THREE from "three";

import type { CreatureSculpt } from "./studio-creature-sculpt";

type Section = [x: number, y: number, z: number, width: number, depth: number];

export function sculptWolf({ part, oval, gem, limb }: CreatureSculpt) {
	const shadow = "hsl(221, 45%, 13%)";
	const slate = "hsl(216, 39%, 33%)";
	const blue = "hsl(208, 36%, 52%)";
	const silver = "hsl(202, 42%, 73%)";
	const frost = "hsl(192, 65%, 87%)";
	const snow = "hsl(185, 52%, 96%)";
	const ice = "hsl(187, 94%, 59%)";
	const head = 5;

	// Cortes elípticos da extremidade positiva para a negativa. Deslocar
	// cada centro mantém o contorno contínuo nas curvas da cauda e das patas.
	function profile(
		tint: string,
		joint: number,
		axis: "y" | "z",
		sections: Section[],
	) {
		const sides = 10;
		const shape = new THREE.SphereGeometry(1, sides, sections.length - 1);
		const points = shape.getAttribute("position");
		sections.forEach(([x, y, z, width, depth], row) => {
			for (let i = 0; i <= sides; i++) {
				const angle = (2 * Math.PI * i) / sides;
				const offset = Math.sin(angle) * depth;
				points.setXYZ(
					row * (sides + 1) + i,
					x - Math.cos(angle) * width,
					axis === "z" ? y - offset : y,
					axis === "z" ? z : z + offset,
				);
			}
		});
		shape.computeVertexNormals();
		part(shape, tint, [0, 0, 0], [1, 1, 1], undefined, joint);
	}

	// Peito profundo, ventre recolhido e uma faixa escura sobre o dorso.
	profile(blue, 0, "z", [
		[0, 0.301, 0.231, 0, 0],
		[0, 0.309, 0.159, 0.108, 0.131],
		[0, 0.305, 0.079, 0.114, 0.135],
		[0, 0.311, -0.027, 0.091, 0.098],
		[0, 0.323, -0.095, 0.078, 0.078],
		[0, 0.311, -0.17, 0.098, 0.096],
		[0, 0.306, -0.22, 0.072, 0.073],
		[0, 0.311, -0.253, 0, 0],
	]);
	profile(slate, 0, "z", [
		[0, 0.414, 0.113, 0, 0],
		[0, 0.393, 0.021, 0.073, 0.049],
		[0, 0.375, -0.069, 0.053, 0.04],
		[0, 0.37, -0.166, 0.068, 0.045],
		[0, 0.328, -0.237, 0, 0],
	]);

	// A ponta clara fica de lado para aparecer mesmo por trás da garupa.
	profile(blue, 0, "y", [
		[0, 0.377, -0.205, 0, 0],
		[0, 0.335, -0.246, 0.043, 0.064],
		[0.015, 0.276, -0.311, 0.055, 0.066],
		[0.041, 0.208, -0.345, 0.069, 0.068],
		[0.091, 0.153, -0.358, 0.071, 0.055],
		[0.149, 0.125, -0.358, 0.055, 0.038],
		[0.18, 0.103, -0.347, 0, 0],
	]);
	gem(slate, [0.017, 0.272, -0.362], [0.04, 0.092, 0.026], [0.42, 0, 0.35]);
	gem(silver, [0.066, 0.193, -0.389], [0.037, 0.072, 0.029], [0.15, 0, 0.73]);
	gem(frost, [0.162, 0.125, -0.353], [0.105, 0.052, 0.055], [0, -0.39, 0.11]);
	gem(silver, [0.152, 0.154, -0.365], [0.085, 0.03, 0.039], [0, -0.29, 0.31]);

	for (const side of [-1, 1]) {
		const rear = side < 0 ? 1 : 2;
		const front = rear + 2;
		const hip = side * 0.075;
		const shoulder = side * 0.083;
		const backFoot = -0.198 + side * 0.021;
		const foreFoot = 0.166 - side * 0.024;

		// A coxa avança até o joelho e recua até o jarrete.
		profile(blue, rear, "y", [
			[hip, 0.389, -0.157, 0, 0],
			[hip, 0.329, -0.163, 0.058, 0.079],
			[hip, 0.266, -0.146, 0.063, 0.084],
			[hip, 0.208, -0.111, 0.049, 0.058],
			[hip, 0.178, -0.138, 0.037, 0.046],
			[hip, 0.126, backFoot - 0.023, 0.031, 0.034],
			[hip, 0.103, backFoot - 0.02, 0, 0],
		]);
		gem(
			silver,
			[hip * 1.55, 0.288, -0.176],
			[0.026, 0.071, 0.046],
			[0.53, 0, 0],
			rear,
		);
		oval(
			frost,
			[hip, 0.119, backFoot - 0.02],
			[0.031, 0.033, 0.035],
			undefined,
			rear,
		);
		limb(
			frost,
			[hip, 0.124, backFoot - 0.023],
			[hip, 0.044, backFoot],
			0.029,
			0.021,
			rear,
		);
		profile(silver, front, "y", [
			[shoulder, 0.401, 0.131, 0, 0],
			[shoulder, 0.315, 0.145, 0.06, 0.072],
			[shoulder, 0.241, 0.119, 0.049, 0.059],
			[shoulder, 0.202, 0.103, 0.039, 0.042],
			[shoulder, 0.129, foreFoot - 0.014, 0.028, 0.032],
			[shoulder, 0.097, foreFoot, 0, 0],
		]);
		oval(
			frost,
			[shoulder, 0.134, foreFoot - 0.018],
			[0.031, 0.038, 0.033],
			[0.46, 0, 0],
			front,
		);
		limb(
			frost,
			[shoulder, 0.135, foreFoot - 0.015],
			[shoulder, 0.047, foreFoot],
			0.029,
			0.023,
			front,
		);
		gem(
			blue,
			[shoulder * 1.42, 0.238, 0.1],
			[0.029, 0.074, 0.047],
			[0.51, 0, 0],
			front,
		);

		for (const [joint, x, z] of [
			[front, shoulder, foreFoot],
			[rear, hip, backFoot],
		]) {
			oval(
				frost,
				[x, 0.042, z + 0.013],
				[0.041, 0.029, 0.053],
				undefined,
				joint,
			);
			for (const toe of [-1, 0, 1]) {
				const tip = z + 0.049 - 0.008 * Math.abs(toe);
				oval(
					snow,
					[x + toe * 0.022, 0.031, tip],
					[0.018, 0.018, 0.026],
					undefined,
					joint,
				);
				gem(
					slate,
					[x + toe * 0.022, 0.024, tip + 0.021],
					[0.008, 0.009, 0.017],
					undefined,
					joint,
				);
			}
		}
	}

	profile(silver, head, "y", [
		[0, 0.508, 0.212, 0, 0],
		[0, 0.452, 0.164, 0.113, 0.107],
		[0, 0.385, 0.13, 0.131, 0.123],
		[0, 0.303, 0.136, 0.112, 0.111],
		[0, 0.233, 0.175, 0, 0],
	]);
	gem(frost, [0, 0.324, 0.216], [0.1, 0.133, 0.053], [0.23, 0, 0], head);
	gem(snow, [0, 0.319, 0.242], [0.06, 0.095, 0.033], [0.25, 0, 0], head);
	for (const side of [-1, 1]) {
		// Mechas sobrepostas, orientadas para trás e para fora.
		gem(
			slate,
			[side * 0.079, 0.409, 0.084],
			[0.057, 0.065, 0.126],
			[-0.32, side * -0.49, 0],
			head,
		);
		gem(
			blue,
			[side * 0.098, 0.369, 0.118],
			[0.07, 0.076, 0.131],
			[0.11, side * -0.57, 0],
			head,
		);
		gem(
			frost,
			[side * 0.108, 0.395, 0.146],
			[0.046, 0.057, 0.115],
			[0.31, side * -0.54, 0],
			head,
		);
		gem(
			silver,
			[side * 0.088, 0.322, 0.162],
			[0.048, 0.069, 0.11],
			[-0.51, side * -0.55, 0],
			head,
		);
		gem(
			ice,
			[side * 0.054, 0.461, 0.11],
			[0.028, 0.042, 0.098],
			[0.49, side * -0.27, 0],
			head,
		);
	}
	gem(frost, [0, 0.466, 0.092], [0.041, 0.047, 0.119], [0.43, 0, 0], head);

	// Crânio achatado nas têmporas, focinho longo e maxilar aberto.
	profile(blue, head, "z", [
		[0, 0.415, 0.34, 0, 0],
		[0, 0.427, 0.311, 0.066, 0.059],
		[0, 0.432, 0.263, 0.103, 0.087],
		[0, 0.429, 0.205, 0.103, 0.089],
		[0, 0.424, 0.157, 0.071, 0.066],
		[0, 0.399, 0.125, 0, 0],
	]);
	profile(frost, head, "z", [
		[0, 0.403, 0.411, 0, 0],
		[0, 0.4, 0.388, 0.042, 0.027],
		[0, 0.407, 0.331, 0.055, 0.036],
		[0, 0.413, 0.284, 0.069, 0.048],
		[0, 0.409, 0.25, 0, 0],
	]);
	oval(shadow, [0, 0.371, 0.34], [0.05, 0.029, 0.06], [0.12, 0, 0], head);
	oval(silver, [0, 0.348, 0.33], [0.049, 0.022, 0.072], [0.22, 0, 0], head);
	oval(
		"hsl(343, 47%, 45%)",
		[0, 0.354, 0.364],
		[0.026, 0.009, 0.031],
		[0.21, 0, 0],
		head,
	);
	oval(shadow, [0, 0.407, 0.399], [0.037, 0.023, 0.023], undefined, head);
	gem(slate, [0, 0.423, 0.407], [0.022, 0.008, 0.01], undefined, head);
	gem(frost, [0, 0.484, 0.277], [0.03, 0.031, 0.067], [0.76, 0, 0], head);
	for (const side of [-1, 1]) {
		const ear = side * 0.073;
		profile(slate, head, "y", [
			[side * 0.106, 0.593, 0.182, 0, 0],
			[side * 0.094, 0.555, 0.193, 0.022, 0.019],
			[ear, 0.491, 0.215, 0.045, 0.038],
			[side * 0.06, 0.454, 0.222, 0, 0],
		]);
		gem(
			silver,
			[side * 0.083, 0.526, 0.217],
			[0.031, 0.064, 0.02],
			[-0.32, 0, side * -0.35],
			head,
		);
		gem(
			shadow,
			[side * 0.08, 0.522, 0.229],
			[0.022, 0.047, 0.012],
			[-0.34, 0, side * -0.35],
			head,
		);
		gem(
			frost,
			[side * 0.084, 0.407, 0.259],
			[0.053, 0.045, 0.102],
			[-0.28, side * -0.68, 0],
			head,
		);
		gem(
			snow,
			[side * 0.072, 0.393, 0.271],
			[0.041, 0.039, 0.088],
			[-0.49, side * -0.62, 0],
			head,
		);
		const tilt: [number, number, number] = [-0.22, side * 0.51, side * 0.36];
		oval(
			shadow,
			[side * 0.055, 0.447, 0.314],
			[0.04, 0.022, 0.017],
			tilt,
			head,
		);
		oval(ice, [side * 0.06, 0.448, 0.326], [0.024, 0.012, 0.009], tilt, head);
		gem(snow, [side * 0.059, 0.45, 0.333], [0.006, 0.009, 0.005], tilt, head);
		gem(slate, [side * 0.063, 0.469, 0.3], [0.058, 0.02, 0.025], tilt, head);
		limb(
			snow,
			[side * 0.035, 0.387, 0.383],
			[side * 0.031, 0.348, 0.38],
			0.012,
			0.001,
			head,
			6,
		);
		limb(
			frost,
			[side * 0.043, 0.362, 0.348],
			[side * 0.045, 0.381, 0.354],
			0.008,
			0.001,
			head,
			5,
		);
	}
}
