import * as THREE from "three";

/** Retorna os dados geométricos base de um D10 perfeito (Trapezoedro Pentagonal) */
function createD10GeometryData() {
	const R = 1.35; // Raio
	const H = 1.15; // Altura
	const cos36 = Math.cos(Math.PI / 5);
	const h = (H * (1 - cos36)) / (1 + cos36); // Altura exata para as faces (kites) serem perfeitamente planas

	const equator: THREE.Vector3[] = [];
	for (let i = 0; i < 10; i++) {
		const angle = (i * Math.PI) / 5;
		const y = i % 2 === 0 ? -h : h;
		equator.push(
			new THREE.Vector3(R * Math.cos(angle), y, R * Math.sin(angle)),
		);
	}
	const top = new THREE.Vector3(0, H, 0);
	const bot = new THREE.Vector3(0, -H, 0);

	return { R, H, h, equator, top, bot };
}

/** Gera a geometria real de um D10 (Trapezoedro Pentagonal) como uma única malha sólida */
export function createD10Geometry() {
	const { equator, top, bot } = createD10GeometryData();
	const vertices = [];
	const indices = [];

	for (let i = 0; i < 10; i++) {
		vertices.push(equator[i].x, equator[i].y, equator[i].z);
	}
	vertices.push(top.x, top.y, top.z); // idx 10
	vertices.push(bot.x, bot.y, bot.z); // idx 11

	const topIdx = 10;
	const botIdx = 11;

	// Faces Superiores (5 kites, 10 triângulos)
	for (let i = 0; i < 5; i++) {
		const eMid = i * 2;
		const eLeft = (i * 2 + 9) % 10;
		const eRight = (i * 2 + 1) % 10;
		indices.push(topIdx, eMid, eLeft);
		indices.push(topIdx, eRight, eMid);
	}

	// Faces Inferiores (5 kites, 10 triângulos)
	for (let i = 0; i < 5; i++) {
		const eMid = (i * 2 + 1) % 10;
		const eLeft = (i * 2) % 10;
		const eRight = (i * 2 + 2) % 10;
		indices.push(botIdx, eLeft, eMid);
		indices.push(botIdx, eMid, eRight);
	}

	const geom = new THREE.BufferGeometry();
	geom.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
	geom.setIndex(indices);
	geom.computeVertexNormals();
	return geom;
}

/** Calcula o centro e a normal corretos para as texturas na face (kite) correspondente do D10 */
export function getD10FaceData(f: number, isTop: boolean) {
	const { equator, top, bot } = createD10GeometryData();
	let eLeft: THREE.Vector3;
	let eMid: THREE.Vector3;
	let eRight: THREE.Vector3;
	let tip: THREE.Vector3;

	if (isTop) {
		eMid = equator[f * 2];
		eLeft = equator[(f * 2 + 9) % 10];
		eRight = equator[(f * 2 + 1) % 10];
		tip = top;
	} else {
		eMid = equator[(f * 2 + 1) % 10];
		eLeft = equator[(f * 2) % 10];
		eRight = equator[(f * 2 + 2) % 10];
		tip = bot;
	}

	// Centro da face kite (média exata dos 4 vértices coplanares)
	const center = new THREE.Vector3()
		.add(tip)
		.add(eLeft)
		.add(eMid)
		.add(eRight)
		.multiplyScalar(0.25);

	// Normal (produto vetorial das diagonais do kite aponta sempre para fora, com ajuste de sinal)
	const diag1 = new THREE.Vector3().subVectors(eRight, eLeft);
	const diag2 = new THREE.Vector3().subVectors(eMid, tip);
	const normal = new THREE.Vector3().crossVectors(diag1, diag2).normalize();

	if (isTop && normal.y < 0) normal.negate();
	if (!isTop && normal.y > 0) normal.negate();

	return { center, normal, tip };
}
