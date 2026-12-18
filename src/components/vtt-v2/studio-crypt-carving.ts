import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Relevo em casas, com a face interna da parede voltada para +Z.
// O agrupamento por cor de vértice mantém um único desenho para todas as arcadas.
const limestone = "hsl(38, 18%, 69%)";
const slate = "hsl(214, 14%, 33%)";
const recess = "hsl(211, 14%, 26%)";
const bronze = "hsl(33, 54%, 57%)";
const verdigris = "hsl(172, 31%, 38%)";

function carving() {
	const parts: THREE.BufferGeometry[] = [];
	function add(
		shape: THREE.BufferGeometry,
		tint: string,
		x: number,
		y: number,
		z: number,
		angle = 0,
	) {
		const part = shape.index ? shape.toNonIndexed() : shape;
		if (part !== shape) shape.dispose();
		part.rotateZ(angle).translate(x, y, z);
		const count = part.getAttribute("position").count;
		const colors = new Float32Array(count * 3);
		const color = new THREE.Color(tint);
		for (let i = 0; i < count; i++) color.toArray(colors, i * 3);
		part.setAttribute("color", new THREE.BufferAttribute(colors, 3));
		parts.push(part);
	}
	function finish() {
		const result = mergeGeometries(parts);
		for (const part of parts) part.dispose();
		return result;
	}
	return { add, finish };
}

function relief(shape: THREE.Shape, depth: number) {
	return new THREE.ExtrudeGeometry(shape, {
		bevelEnabled: false,
		curveSegments: 5,
		depth,
	});
}

function lancet(span: number, spring: number, crown: number) {
	const shape = new THREE.Shape();
	shape.moveTo(-span, 0.46);
	shape.lineTo(-span, spring);
	shape.quadraticCurveTo(-span, spring + 0.18, 0, crown);
	shape.quadraticCurveTo(span, spring + 0.18, span, spring);
	shape.lineTo(span, 0.46);
	shape.closePath();
	return shape;
}

export function cryptLancets(simple: boolean) {
	const { add, finish } = carving();
	const ledge = (
		w: number,
		h: number,
		d: number,
		y: number,
		color: string,
		x = 0,
	) => {
		add(new THREE.BoxGeometry(w, h, d), color, x, y, d / 2 - 0.014);
	};
	ledge(1.37, 0.08, 0.09, 0.417, slate);
	ledge(1.48, 0.054, 0.128, 0.478, limestone);
	ledge(1.4, 0.026, 0.132, 0.447, bronze);
	for (const x of [-0.32, 0.32]) {
		add(relief(lancet(0.325, 0.925, 1.41), 0.054), slate, x, 0, -0.026);
		add(relief(lancet(0.241, 0.918, 1.273), 0.013), recess, x, 0, 0.024);
		// Aduelas em duas ogivas, com uma junta de sombra entre as pedras.
		for (const side of [-1, 1]) {
			const arc = (span: number, tip: number, t: number) =>
				new THREE.Vector2(
					side * span * (1 - t * t),
					0.93 + 0.36 * t + (tip - 1.29) * t * t,
				);
			for (let i = 0; i < 4; i++) {
				const a = i * 0.25 + 0.008,
					b = (i + 1) * 0.25 - 0.008;
				const block = new THREE.Shape([
					arc(0.325, 1.41, a),
					arc(0.325, 1.41, b),
					arc(0.249, 1.28, b),
					arc(0.249, 1.28, a),
				]);
				add(
					relief(block, i === 3 ? 0.071 : 0.058),
					i % 2 ? limestone : "hsl(36, 13%, 55%)",
					x,
					0,
					0.019,
				);
			}
		}
		add(
			new THREE.BoxGeometry(0.095, 0.095, 0.077),
			bronze,
			x,
			1.34,
			0.073,
			Math.PI / 4,
		);
		add(
			new THREE.BoxGeometry(0.046, 0.046, 0.023),
			verdigris,
			x,
			1.34,
			0.112,
			Math.PI / 4,
		);
		add(
			new THREE.TorusGeometry(0.11, 0.018, 4, simple ? 8 : 14),
			verdigris,
			x,
			0.936,
			0.056,
		);
		if (simple) {
			add(
				new THREE.BoxGeometry(0.096, 0.096, 0.042),
				bronze,
				x,
				0.936,
				0.064,
				Math.PI / 4,
			);
		} else
			for (let i = 0; i < 4; i++) {
				const a = (i * Math.PI) / 2;
				add(
					new THREE.TorusGeometry(0.043, 0.012, 4, 9),
					bronze,
					x + 0.053 * Math.cos(a),
					0.936 + 0.053 * Math.sin(a),
					0.063,
				);
			}
		for (const dx of [-0.134, 0, 0.134]) {
			add(
				new THREE.BoxGeometry(0.022, 0.296, 0.032),
				slate,
				x + dx,
				0.663,
				0.05,
			);
		}
	}
	for (const x of [-0.64, 0, 0.64]) {
		for (const [y, w, h] of [
			[0.54, 0.154, 0.068],
			[0.591, 0.123, 0.034],
			[0.881, 0.122, 0.035],
			[0.93, 0.155, 0.064],
		]) {
			ledge(w, h, 0.124, y, limestone, x);
		}
		add(
			new THREE.CylinderGeometry(0.043, 0.051, 0.277, 8),
			slate,
			x,
			0.737,
			0.064,
		);
		if (!simple)
			for (const y of [0.622, 0.846])
				add(
					new THREE.CylinderGeometry(0.053, 0.053, 0.026, 8),
					bronze,
					x,
					y,
					0.065,
				);
	}
	return finish();
}

// Rosácea de oito pétalas, alinhada ao selo do santuário da cripta.
export function cryptRose() {
	const frame = carving();
	const glass = carving();
	const circle = (radius: number, depth: number) =>
		new THREE.CylinderGeometry(radius, radius, depth, 40).rotateX(Math.PI / 2);
	frame.add(circle(0.575, 0.073), slate, 0, 0, 0);
	frame.add(circle(0.49, 0.06), recess, 0, 0, 0.024);
	for (const [r, w, z, tint] of [
		[0.552, 0.045, 0.047, limestone],
		[0.486, 0.019, 0.071, bronze],
		[0.416, 0.018, 0.077, verdigris],
		[0.117, 0.019, 0.09, bronze],
		[0.219, 0.0065, 0.084, bronze],
		[0.336, 0.006, 0.084, verdigris],
	] as const) {
		frame.add(new THREE.TorusGeometry(r, w, 7, 48), tint, 0, 0, z);
	}
	for (let i = 0; i < 8; i++) {
		const angle = (i * Math.PI) / 4;
		const petal = new THREE.Shape();
		petal.moveTo(0.116, 0);
		petal.bezierCurveTo(0.226, 0.124, 0.315, 0.13, 0.406, 0);
		petal.bezierCurveTo(0.315, -0.13, 0.226, -0.124, 0.116, 0);
		glass.add(
			relief(petal, 0.015),
			i % 2 ? "hsl(187, 78%, 43%)" : "hsl(174, 60%, 56%)",
			0,
			0,
			0.054,
			angle,
		);
		const ray = new THREE.Shape([
			new THREE.Vector2(0.146, 0),
			new THREE.Vector2(0.277, 0.044),
			new THREE.Vector2(0.38, 0),
			new THREE.Vector2(0.277, -0.044),
		]);
		glass.add(
			relief(ray, 0.012),
			i % 2 ? "hsl(171, 75%, 78%)" : "hsl(196, 82%, 72%)",
			0,
			0,
			0.07,
			angle,
		);
		const half = angle + Math.PI / 8;
		frame.add(
			new THREE.BoxGeometry(0.31, 0.022, 0.041),
			bronze,
			0.269 * Math.cos(half),
			0.269 * Math.sin(half),
			0.076,
			half,
		);
		frame.add(
			new THREE.BoxGeometry(0.093, 0.093, 0.063),
			bronze,
			0.546 * Math.cos(angle),
			0.546 * Math.sin(angle),
			0.081,
			angle + Math.PI / 4,
		);
		glass.add(
			new THREE.OctahedronGeometry(0.038),
			"hsl(43, 89%, 71%)",
			0.454 * Math.cos(half),
			0.454 * Math.sin(half),
			0.072,
		);
	}
	glass.add(
		new THREE.IcosahedronGeometry(0.095, 0),
		"hsl(47, 94%, 80%)",
		0,
		0,
		0.083,
	);
	const panes = glass.finish();
	// Um veio contínuo atravessa todas as peças de vidro, inclusive as facetas.
	const position = panes.getAttribute("position"),
		uv = panes.getAttribute("uv");
	for (let i = 0; i < position.count; i++)
		uv.setXY(i, position.getX(i) + 0.5, position.getY(i) + 0.5);
	return { frame: frame.finish(), glass: panes };
}
