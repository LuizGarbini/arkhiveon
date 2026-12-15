import * as THREE from "three";

import type { CreatureSculpt } from "./studio-creature-sculpt";

type Point = [number, number, number];

// Cada fileira da mandíbula define a distância, a altura e os dois raios.
// Os polos fecham o focinho e a articulação junto à nuca.
function jaw(rows: [number, number, number, number][]) {
	const shape = new THREE.SphereGeometry(1, 8, rows.length - 1);
	const position = shape.getAttribute("position");
	for (let i = 0; i < position.count; i++) {
		const [z, y, width, height] = rows[Math.floor(i / 9)];
		const a = ((i % 9) * Math.PI) / 4;
		position.setXYZ(i, -width * Math.cos(a), y - height * Math.sin(a), z);
	}
	shape.computeVertexNormals();
	return shape;
}

function tail() {
	const path = new THREE.CatmullRomCurve3([
		new THREE.Vector3(0, 0.277, -0.095),
		new THREE.Vector3(-0.04, 0.201, -0.211),
		new THREE.Vector3(-0.057, 0.12, -0.312),
		new THREE.Vector3(0.039, 0.079, -0.365),
		new THREE.Vector3(0.177, 0.094, -0.361),
		new THREE.Vector3(0.247, 0.149, -0.316),
	]);
	const shape = new THREE.TubeGeometry(path, 16, 1, 7, false);
	const position = shape.getAttribute("position");
	const point = new THREE.Vector3();
	for (let i = 0; i <= 16; i++) {
		const t = i / 16;
		const center = path.getPointAt(t);
		const radius = 0.016 + 0.081 * (1 - t) ** 1.6;
		for (let j = 0; j < 8; j++) {
			const index = 8 * i + j;
			point.fromBufferAttribute(position, index).lerp(center, 1 - radius);
			position.setXYZ(index, point.x, point.y, point.z);
		}
	}
	shape.computeVertexNormals();
	return shape;
}

// Leques vincados entre os dedos da asa. Vértices separados nas duas
// faces preservam as normais ao olhar de baixo ou sobre o tabuleiro.
function web(origin: Point, ...rim: Point[]) {
	const vertices: number[] = [];
	for (let i = 1; i < rim.length; i++) {
		const a = rim[i - 1],
			b = rim[i];
		vertices.push(...origin, ...a, ...b, ...origin, ...b, ...a);
	}
	const shape = new THREE.BufferGeometry();
	shape.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
	shape.setAttribute(
		"uv",
		new THREE.BufferAttribute(new Float32Array((vertices.length / 3) * 2), 2),
	);
	shape.computeVertexNormals();
	return shape;
}

export function sculptDrake({ part, oval, gem, limb }: CreatureSculpt) {
	const hide = "hsl(4, 74%, 44%)";
	const scarlet = "hsl(9, 85%, 55%)";
	const oxblood = "hsl(351, 66%, 28%)";
	const coal = "hsl(342, 34%, 13%)";
	const brass = "hsl(28, 81%, 51%)";
	const gold = "hsl(41, 95%, 62%)";
	const bone = "hsl(42, 76%, 83%)";
	const fire = "hsl(52, 100%, 89%)";
	const neck = 5;

	oval(oxblood, [0, 0.277, -0.063], [0.137, 0.118, 0.163], [-0.35, 0, 0]);
	oval(hide, [0, 0.338, 0.014], [0.147, 0.137, 0.17], [-0.47, 0, 0]);
	oval(brass, [0, 0.304, 0.091], [0.097, 0.129, 0.088], [0.57, 0, 0]);
	part(tail(), hide, [0, 0, 0], [1, 1, 1]);
	gem(brass, [0.25, 0.155, -0.314], [0.04, 0.081, 0.025], [0.61, 0, -0.63]);
	gem(gold, [0.261, 0.17, -0.313], [0.026, 0.068, 0.022], [0.44, 0, -0.48]);

	// Crista descendente da base do pescoço à curva da cauda.
	for (const [x, y, z, r] of [
		[0, 0.444, 0.002, 0.046],
		[0, 0.421, -0.069, 0.041],
		[-0.008, 0.366, -0.135, 0.036],
		[-0.025, 0.287, -0.19, 0.03],
		[-0.049, 0.215, -0.244, 0.025],
		[-0.057, 0.152, -0.304, 0.021],
		[-0.015, 0.111, -0.35, 0.016],
	]) {
		limb(brass, [x, y, z], [x, y + 2 * r, z - 1.55 * r], r, 0, 0, 5);
	}

	limb(hide, [0, 0.364, 0.054], [0, 0.536, 0.113], 0.112, 0.073, neck);
	oval(scarlet, [0, 0.529, 0.139], [0.079, 0.082, 0.105], [-0.4, 0, 0], neck);
	for (let i = 0; i < 4; i++) {
		gem(
			i % 2 ? brass : gold,
			[0, 0.371 + 0.039 * i, 0.161 + 0.012 * i],
			[0.091 - 0.008 * i, 0.052, 0.033],
			[-0.35, 0, 0],
			neck,
		);
	}
	limb(brass, [0, 0.506, 0.073], [0, 0.61, -0.031], 0.041, 0, neck);
	limb(gold, [0, 0.566, 0.124], [0, 0.69, 0.025], 0.045, 0, neck);

	part(
		jaw([
			[0.41, 0.542, 0, 0],
			[0.391, 0.549, 0.056, 0.032],
			[0.348, 0.55, 0.068, 0.04],
			[0.304, 0.559, 0.062, 0.047],
			[0.248, 0.57, 0.099, 0.078],
			[0.184, 0.575, 0.096, 0.078],
			[0.117, 0.566, 0, 0],
		]),
		scarlet,
		[0, 0, 0],
		[1, 1, 1],
		undefined,
		neck,
	);
	part(
		jaw([
			[0.392, 0.473, 0, 0],
			[0.365, 0.47, 0.053, 0.015],
			[0.303, 0.468, 0.056, 0.023],
			[0.226, 0.495, 0.076, 0.032],
			[0.159, 0.501, 0, 0],
		]),
		hide,
		[0, 0, 0],
		[1, 1, 1],
		undefined,
		neck,
	);
	oval(coal, [0, 0.501, 0.278], [0.058, 0.034, 0.079], undefined, neck);
	gem(gold, [0, 0.491, 0.327], [0.052, 0.021, 0.068], [0.11, 0, 0], neck);
	gem(brass, [0, 0.642, 0.219], [0.032, 0.049, 0.084], [-0.52, 0, 0], neck);

	for (const s of [-1, 1]) {
		const leg = s < 0 ? 1 : 2;
		const wing = s < 0 ? 3 : 4;
		const p = (x: number, y: number, z: number): Point => [s * x, y, z];

		// Coxas e jarretes dobrados, três garras apoiadas em cada pé.
		oval(
			hide,
			p(0.132, 0.226, 0.006),
			[0.078, 0.117, 0.084],
			[-0.59, 0, s * 0.37],
			leg,
		);
		const knee = p(0.16, 0.18, 0.055);
		const hock = p(0.179, 0.116, -0.052);
		limb(oxblood, knee, hock, 0.057, 0.037, leg);
		limb(oxblood, hock, p(0.18, 0.046, 0.023), 0.04, 0.033, leg);
		limb(bone, hock, p(0.201, 0.139, -0.131), 0.023, 0, leg, 5);
		gem(
			scarlet,
			p(0.166, 0.188, 0.093),
			[0.056, 0.068, 0.043],
			[0, 0, s * 0.31],
			leg,
		);
		oval(
			oxblood,
			p(0.178, 0.046, 0.053),
			[0.066, 0.033, 0.083],
			undefined,
			leg,
		);
		for (const toe of [-1, 0, 1]) {
			const reach = toe ? 0.136 : 0.163;
			const knuckle = p(0.178 + toe * 0.045, 0.039, reach - 0.027);
			limb(
				hide,
				p(0.178 + toe * 0.026, 0.045, 0.063),
				knuckle,
				0.029,
				0.022,
				leg,
				5,
			);
			limb(
				bone,
				knuckle,
				p(0.178 + toe * 0.063, 0.014, reach + 0.023),
				0.019,
				0,
				leg,
				5,
			);
		}

		const shoulder = p(0.08, 0.39, 0);
		const elbow = p(0.171, 0.486, -0.059);
		const wrist = p(0.299, 0.688, 0.093);
		const knuckle = p(0.396, 0.694, -0.035);
		const tip = p(0.426, 0.635, -0.187);
		const middle = p(0.339, 0.378, -0.289);
		const little = p(0.218, 0.26, -0.236);
		const flank = p(0.092, 0.277, -0.122);
		part(
			web(wrist, knuckle, tip, p(0.36, 0.547, -0.159), middle),
			gold,
			[0, 0, 0],
			[1, 1, 1],
			undefined,
			wing,
		);
		part(
			web(wrist, middle, p(0.27, 0.418, -0.17), little),
			brass,
			[0, 0, 0],
			[1, 1, 1],
			undefined,
			wing,
		);
		part(
			web(wrist, little, p(0.184, 0.362, -0.13), flank, elbow),
			gold,
			[0, 0, 0],
			[1, 1, 1],
			undefined,
			wing,
		);
		part(
			web(elbow, flank, shoulder),
			brass,
			[0, 0, 0],
			[1, 1, 1],
			undefined,
			wing,
		);

		limb(hide, shoulder, elbow, 0.053, 0.038, wing);
		limb(scarlet, elbow, wrist, 0.039, 0.027, wing);
		limb(hide, wrist, knuckle, 0.029, 0.019, wing);
		limb(oxblood, knuckle, tip, 0.02, 0.004, wing);
		limb(oxblood, wrist, middle, 0.02, 0.004, wing);
		limb(hide, wrist, little, 0.019, 0.004, wing);
		limb(oxblood, wrist, flank, 0.017, 0.011, wing);
		gem(oxblood, wrist, [0.04, 0.049, 0.042], undefined, wing);
		limb(bone, wrist, p(0.314, 0.764, 0.154), 0.025, 0, wing);

		// Chifres recurvados e leque de espinhos sobre as maçãs do rosto.
		const horn = p(0.107, 0.688, 0.126);
		const bend = p(0.133, 0.711, 0.074);
		limb(coal, p(0.059, 0.607, 0.204), horn, 0.046, 0.032, neck);
		limb(brass, horn, bend, 0.033, 0.024, neck);
		limb(bone, bend, p(0.137, 0.797, 0.032), 0.025, 0, neck);
		limb(
			hide,
			p(0.07, 0.559, 0.212),
			p(0.183, 0.625, 0.121),
			0.045,
			0,
			neck,
			5,
		);
		limb(
			oxblood,
			p(0.065, 0.533, 0.224),
			p(0.164, 0.495, 0.164),
			0.037,
			0,
			neck,
			5,
		);
		gem(
			hide,
			p(0.085, 0.543, 0.233),
			[0.035, 0.054, 0.066],
			[0.34, -s * 0.49, 0],
			neck,
		);
		const slant: Point = [0.34, -s * 0.55, 0];
		gem(coal, p(0.076, 0.591, 0.262), [0.025, 0.032, 0.057], slant, neck);
		oval(fire, p(0.084, 0.594, 0.27), [0.015, 0.012, 0.033], slant, neck);
		gem(coal, p(0.097, 0.594, 0.277), [0.004, 0.013, 0.005], slant, neck);
		limb(
			hide,
			p(0.046, 0.59, 0.298),
			p(0.115, 0.647, 0.215),
			0.02,
			0.012,
			neck,
			5,
		);
		gem(
			coal,
			p(0.036, 0.574, 0.381),
			[0.011, 0.008, 0.018],
			[0.34, 0, s * 0.38],
			neck,
		);
		limb(
			bone,
			p(0.044, 0.534, 0.37),
			p(0.041, 0.473, 0.359),
			0.013,
			0,
			neck,
			5,
		);
		limb(bone, p(0.052, 0.528, 0.329), p(0.05, 0.491, 0.318), 0.01, 0, neck, 5);
	}
}
