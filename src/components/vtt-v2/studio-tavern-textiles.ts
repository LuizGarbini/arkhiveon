import * as THREE from "three";
import { harborRandom } from "./harbor-layout";

const width = 480;
const height = 868;
const fringe = 24;

// Índices dos fios. O desgaste muda a luminosidade depois da tecelagem.
const inks = [
	[20, 24, 44],
	[28, 42, 71],
	[37, 57, 94],
	[53, 79, 112],
	[92, 121, 146],
	[122, 82, 56],
	[165, 117, 70],
	[196, 148, 90],
	[222, 184, 124],
];
const [night, navy, indigo, blue, slate, bronze, ochre, gold, flax] = [
	...inks.keys(),
];

function rosette(x: number, y: number, size: number) {
	const radius = Math.sqrt(x * x + y * y) / size;
	if (radius < 0.14) return flax;
	if (radius < 0.25) return bronze;
	const petal = Math.cos(Math.atan2(y, x) * 8);
	if (radius < 0.71 + 0.29 * petal) return petal > 0.94 ? ochre : gold;
	if (radius < 0.91 + 0.05 * petal) return blue;
	return navy;
}

function border(x: number, y: number, inset: number) {
	if (inset < 4) return night;
	if (inset < 7) return ochre;
	if (inset < 16) return navy;
	if (inset < 20) return gold;
	if (inset < 24) return blue;

	if (x > 151 && y > 321) return rosette(x - 189, y - 359, 34);

	// Duas meadas entrelaçadas com pequenos losangos entre os cruzamentos.
	const longitudinal = x > 151;
	const position = longitudinal ? y : x;
	const pitch = longitudinal ? 37 : 39;
	const crossing = Math.abs(Math.cos((position * Math.PI) / pitch));
	const distance = Math.abs(inset - 38);
	const end = position - pitch * (longitudinal ? 8.5 : 3.5);
	if (Math.abs(end) + distance < 6) return gold;
	if (end > 0) return navy;
	if (Math.abs(distance - crossing * 9) < 2.4) return ochre;
	if (distance + (1 - crossing) * 17 < 4) return gold;
	return navy;
}

function compass(x: number, y: number, radius: number) {
	// Dobra cada oitavo da rosa dos ventos sobre um eixo local.
	const axis = Math.max(x, y);
	const side = Math.min(x, y);
	const diagonal = side > axis * Math.tan(Math.PI / 8);
	const along = diagonal ? (axis + side) * Math.SQRT1_2 : axis;
	const across = diagonal ? (axis - side) * Math.SQRT1_2 : side;
	const edge =
		(diagonal ? 134 : 159) - along - across * (diagonal ? 2.1 : 2.85);
	if (radius < 40) return rosette(x, y, 39);
	if (radius < 44) return flax;
	if (radius < 50) return night;
	if (radius < 55) return ochre;
	if (edge > 0) {
		if (edge < 10) return gold;
		if (edge < 19 || across < 1.6) return night;
		if (edge < 27) return bronze;
		const lit = x > y !== diagonal;
		if (diagonal) return lit ? blue : slate;
		return lit ? ochre : flax;
	}
	if (radius < 104) return indigo;
	if (radius < 108) return ochre;
	if (radius < 123) return Math.cos(Math.atan2(y, x) * 64) > 0.5 ? slate : navy;
	if (radius < 127) return bronze;
	return null;
}

function flourish(x: number, y: number) {
	// Flor-de-lis central e ramos em espiral nas duas pontas.
	const stem = y - 224;
	if (Math.abs(stem) < 5 && x < 23) return flax;
	if (x < 4 && Math.abs(stem) < 55) return ochre;
	if (stem < 0 && Math.abs(stem + 27) + x * 1.4 < 22)
		return x < 1 ? ochre : gold;
	const leaf = Math.abs(y - 276) + x * 2.35;
	if (leaf < 47) return x < 2 || leaf > 40 ? ochre : gold;
	const offset = Math.abs(stem);
	const curl = Math.sqrt((x - 25) ** 2 + (offset - 18) ** 2);
	if (
		x < 45 &&
		offset < 39 &&
		(x < 25 || offset > 18) &&
		Math.abs(curl - 16) < offset * 0.16
	)
		return gold;
	const u = x - 95;
	const v = y - 233;
	const angle = Math.atan2(v, u);
	const vine = Math.sqrt(u * u + v * v) - (40 + angle * 9.25);
	if (Math.abs(vine) < 2.5) return gold;
	const bud = 7 + (angle * 7) / Math.PI;
	const t = bud % 1;
	const vein =
		(Math.floor(bud) % 2 ? 1 : -1) * vine - (bud > 12 ? 10 : 18) * t * t;
	if (Math.abs(vein) < 6.4 * Math.sin(Math.PI * t))
		return vein > 1 ? gold : ochre;
	if ((u + 13) ** 2 + v * v < 22 ** 2) return rosette(u + 13, v, 22);
	return null;
}

function pattern(x: number, y: number) {
	const edgeX = width / 2 - x;
	const edgeY = height / 2 - fringe - y;
	const inset = Math.min(edgeX, edgeY);
	// Os arcos deixam espaço para uma flor em cada canto.
	const corner = Math.sqrt((edgeX - 56) ** 2 + (edgeY - 56) ** 2);
	const frame = Math.min(inset - 56, corner - 56);
	if (frame < -6) return border(x, y, inset);
	if (frame < 0) return gold;
	if (frame < 4) return night;
	if (frame < 7) return bronze;
	const radius = Math.sqrt(x * x + y * y);
	if (radius < 160) {
		const star = compass(x, y, radius);
		if (star !== null) return star;
	}
	if (y > 139) {
		const leaves = flourish(x, y);
		if (leaves !== null) return leaves;
	}
	const diamond =
		Math.abs(((x + y) % 42) - 21) + Math.abs((Math.abs(x - y) % 42) - 21);
	if (diamond < 4) return blue;
	return indigo;
}

function weave(data: Uint8ClampedArray, dyes = inks) {
	const random = harborRandom(7463);
	// O desenho é simétrico. Os fios, a franja e o desgaste são únicos.
	const quarter = new Uint8Array((width * height) / 4);
	for (let y = 0; y < height / 2 - fringe; y++) {
		for (let x = 0; x < width / 2; x++) {
			quarter[(y * width) / 2 + x] = pattern(x + 0.5, y + 0.5);
		}
	}

	// Interpolação entre manchas largas, independente da direção das fibras.
	const patchSize = 42;
	const stride = Math.ceil(width / patchSize) + 1;
	const count = stride * (Math.ceil(height / patchSize) + 1);
	const worn = Float32Array.from({ length: count }, () => random() - 0.5);
	const warp = Float32Array.from(
		{ length: width },
		() => 0.95 + random() * 0.1,
	);
	for (let row = 0; row < height; row++) {
		const y = Math.floor(Math.abs(row - height / 2 + 0.5));
		const end = y - (height / 2 - fringe);
		const weft = 0.945 + random() * 0.11;
		const shift = Math.round((random() - 0.5) * 1.23);
		const patch = Math.floor(row / patchSize) * stride;
		const overlap = (row % patchSize) / patchSize;
		for (let col = 0; col < width; col++) {
			const x = Math.min(
				width / 2 - 1,
				Math.floor(Math.abs(col + shift - width / 2 + 0.5)),
			);
			let ink = quarter[(y * width) / 2 + x];
			if (end >= 0) {
				const strand = Math.floor(
					col + 1.5 * Math.sin(col * 0.14 + row * 0.12),
				);
				const length =
					fringe - Math.abs(Math.sin(strand * 0.34 + row * 0.015)) * 7;
				if (end > length || strand % 6 === 0) continue;
				ink = strand % 3 === 1 ? bronze : gold;
			}
			const stitch = (col + (row >> 1)) % 3 === 0 ? 0.83 : 1.08;
			const idx = patch + Math.floor(col / patchSize);
			const u = (col % patchSize) / patchSize;
			const a = worn[idx] * (1 - u) + worn[idx + 1] * u;
			const b = worn[idx + stride] * (1 - u) + worn[idx + stride + 1] * u;
			const wear = a * (1 - overlap) + b * overlap;
			const shade =
				weft * warp[col] * stitch * (0.8 + random() * 0.4 + wear * 0.42);
			const dye = dyes[ink];
			const i = (row * width + col) * 4;
			data[i] = dye[0] * shade;
			data[i + 1] = dye[1] * shade;
			data[i + 2] = dye[2] * shade;
			data[i + 3] = 255;
		}
	}
}

// A trama é imutável. Cada cena conserva seu próprio canvas e recurso de GPU.
let woven: ImageData | undefined;

export function createTavernRugTexture(): THREE.CanvasTexture {
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;
	const context = canvas.getContext("2d");
	if (context) {
		if (!woven) {
			woven = context.createImageData(width, height);
			weave(woven.data);
		}
		context.putImageData(woven, 0, 0);
	}
	const texture = new THREE.CanvasTexture(canvas);
	texture.colorSpace = THREE.SRGBColorSpace;
	texture.anisotropy = 4;
	return texture;
}

let runner: Uint8Array | undefined;

export function createStudioRunnerTexture() {
	if (!runner) {
		const data = new Uint8ClampedArray(width * height * 4);
		// O mesmo tear da Lanterna Baixa com lã tingida de vinho e fios de ouro.
		weave(data, [
			[34, 16, 28],
			[76, 22, 40],
			[119, 34, 49],
			[151, 57, 55],
			[198, 116, 75],
			...inks.slice(5),
		]);
		runner = new Uint8Array(data.buffer);
	}
	const map = new THREE.DataTexture(runner, width, height);
	map.colorSpace = THREE.SRGBColorSpace;
	map.generateMipmaps = true;
	map.magFilter = THREE.LinearFilter;
	map.minFilter = THREE.LinearMipmapLinearFilter;
	map.anisotropy = 4;
	map.needsUpdate = true;
	return map;
}
