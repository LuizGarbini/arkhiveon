import * as THREE from "three";
import type { CreatureSculpt } from "./studio-creature-sculpt";

type Point = [number, number, number];

const ink = "hsl(227, 39%, 12%)";
const shell = "hsl(211, 52%, 21%)";
const peacock = "hsl(195, 63%, 28%)";
const jade = "hsl(173, 49%, 40%)";
const glint = "hsl(162, 63%, 65%)";

// Cada anel descreve z, altura do centro, raios horizontal e vertical
// e a abertura da metade da ampulheta vermelha sobre a carapaça.
const abdomen = [
	[-0.345, 0.273, 0, 0, 0.06],
	[-0.326, 0.289, 0.071, 0.075, 0.13],
	[-0.285, 0.295, 0.115, 0.112, 0.67],
	[-0.268, 0.294, 0.126, 0.121, 0.61],
	[-0.26, 0.293, 0.12, 0.116, 0.54],
	[-0.249, 0.292, 0.137, 0.133, 0.46],
	[-0.199, 0.285, 0.154, 0.145, 0.18],
	[-0.179, 0.279, 0.156, 0.146, 0.11],
	[-0.169, 0.278, 0.147, 0.137, 0.14],
	[-0.157, 0.276, 0.155, 0.146, 0.21],
	[-0.101, 0.258, 0.137, 0.128, 0.59],
	[-0.086, 0.252, 0.127, 0.118, 0.64],
	[-0.073, 0.245, 0.108, 0.103, 0.41],
	[-0.038, 0.232, 0.073, 0.071, 0.08],
	[-0.012, 0.216, 0, 0, 0.04],
] as const;

function sculptAbdomen(part: CreatureSculpt["part"]) {
	// As bordas da marca acompanham os anéis da carapaça sem sobrepor superfícies.
	function strip(
		tint: string,
		steps: number,
		start: number | null,
		end: number | null,
		side: number,
	) {
		const patch = new THREE.PlaneGeometry(1, 1, steps, abdomen.length - 1);
		const vertices = patch.getAttribute("position");
		for (const [row, [z, center, width, height, mark]] of abdomen.entries()) {
			for (let col = 0; col <= steps; col++) {
				const t = (side === 1 ? col : steps - col) / steps;
				const angle = THREE.MathUtils.lerp(start ?? mark, end ?? mark, t);
				vertices.setXYZ(
					row * (steps + 1) + col,
					side * width * Math.sin(angle),
					center + height * Math.cos(angle),
					z,
				);
			}
		}
		patch.computeVertexNormals();
		part(patch, tint, [0, 0, 0], [1, 1, 1]);
	}

	for (const side of [-1, 1]) {
		strip("hsl(355, 89%, 56%)", 3, 0, null, side);
		strip(shell, 3, null, 0.86, side);
		strip(jade, 1, 0.86, 1.01, side);
		strip(peacock, 3, 1.01, 1.72, side);
		strip(ink, 5, 1.72, Math.PI, side);
	}
}

// Implantação, dobra, joelho, tornozelo e apoio, de trás para a frente.
const legs: [Point, Point, Point, Point, Point][] = [
	[
		[0.067, 0.2, -0.018],
		[0.158, 0.196, -0.084],
		[0.23, 0.354, -0.292],
		[0.193, 0.097, -0.258],
		[0.137, 0.013, -0.216],
	],
	[
		[0.078, 0.2, 0.026],
		[0.173, 0.193, -0.005],
		[0.349, 0.314, -0.108],
		[0.284, 0.088, -0.106],
		[0.239, 0.013, -0.081],
	],
	[
		[0.078, 0.2, 0.078],
		[0.175, 0.202, 0.102],
		[0.35, 0.3, 0.137],
		[0.282, 0.081, 0.114],
		[0.24, 0.013, 0.088],
	],
	[
		[0.067, 0.2, 0.121],
		[0.156, 0.21, 0.188],
		[0.245, 0.366, 0.305],
		[0.198, 0.092, 0.254],
		[0.14, 0.013, 0.214],
	],
];

export function sculptSpider({ part, oval, gem, limb }: CreatureSculpt) {
	sculptAbdomen(part);
	oval(ink, [0, 0.205, 0.049], [0.126, 0.089, 0.137]);
	oval(shell, [0, 0.251, 0.045], [0.117, 0.071, 0.13]);
	gem(peacock, [0, 0.314, 0.049], [0.05, 0.022, 0.096]);

	const head = 5;
	oval(ink, [0, 0.216, 0.196], [0.116, 0.088, 0.099], undefined, head);
	oval(shell, [0, 0.257, 0.184], [0.109, 0.062, 0.084], undefined, head);
	const eye = "hsl(67, 96%, 79%)";
	const ivory = "hsl(47, 52%, 79%)";

	for (const side of [-1, 1]) {
		const mirror = ([x, y, z]: Point): Point => [side * x, y, z];
		for (const [i, points] of legs.entries()) {
			// As patas ímpares e pares do mesmo lado caminham em contrafase.
			const joint = (side < 0 ? 1 : 2) + (i % 2) * 2;
			const [hip, bend, knee, ankle, foot] = points.map(mirror);
			const cuff: Point = [
				THREE.MathUtils.lerp(knee[0], ankle[0], 0.26),
				THREE.MathUtils.lerp(knee[1], ankle[1], 0.26),
				THREE.MathUtils.lerp(knee[2], ankle[2], 0.26),
			];
			limb(ink, hip, bend, 0.032, 0.023, joint, 6);
			limb(shell, bend, knee, 0.026, 0.018, joint, 6);
			limb(peacock, knee, cuff, 0.029, 0.021, joint, 6);
			limb(ink, cuff, ankle, 0.021, 0.012, joint, 6);
			limb(shell, ankle, foot, 0.014, 0, joint, 6);
			gem(peacock, bend, [0.034, 0.032, 0.035], undefined, joint);
			gem(jade, knee, [0.037, 0.046, 0.036], [0, 0, -side * 0.32], joint);
			gem(jade, ankle, [0.017, 0.021, 0.017], undefined, joint);
			const [x, y, z] = knee;
			limb(
				glint,
				[x, y + 0.023, z],
				[x + side * 0.031, y + 0.069, z * 1.1],
				0.013,
				0,
				joint,
				5,
			);
			gem(
				peacock,
				[side * 0.076, 0.288, hip[2]],
				[0.065, 0.022, 0.037],
				[0, side * 0.39, -side * 0.53],
			);
		}

		// O par central acompanha a face. Os olhos menores sobem até a coroa.
		oval(
			eye,
			mirror([0.034, 0.244, 0.278]),
			[0.023, 0.025, 0.022],
			undefined,
			head,
		);
		gem(
			"hsl(50, 100%, 97%)",
			mirror([0.029, 0.255, 0.296]),
			[0.009, 0.01, 0.006],
			undefined,
			head,
		);
		gem(
			eye,
			mirror([0.074, 0.252, 0.256]),
			[0.015, 0.017, 0.016],
			undefined,
			head,
		);
		gem(
			eye,
			mirror([0.093, 0.256, 0.226]),
			[0.012, 0.013, 0.013],
			undefined,
			head,
		);
		gem(
			eye,
			mirror([0.069, 0.295, 0.204]),
			[0.012, 0.013, 0.014],
			undefined,
			head,
		);
		gem(
			jade,
			mirror([0.049, 0.282, 0.249]),
			[0.057, 0.014, 0.022],
			[0, side * 0.39, side * 0.29],
			head,
		);

		oval(
			peacock,
			mirror([0.05, 0.183, 0.27]),
			[0.039, 0.046, 0.044],
			undefined,
			head,
		);
		const gum = mirror([0.055, 0.175, 0.292]);
		const curve = mirror([0.062, 0.142, 0.323]);
		const hook = mirror([0.045, 0.114, 0.339]);
		limb("hsl(39, 36%, 56%)", gum, curve, 0.022, 0.017, head);
		limb(ivory, curve, hook, 0.017, 0.011, head);
		limb(ivory, hook, mirror([0.014, 0.108, 0.323]), 0.011, 0, head);
	}
}
