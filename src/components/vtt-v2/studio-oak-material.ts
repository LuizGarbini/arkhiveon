import * as THREE from "three";
import { harborRandom } from "./harbor-layout";

const boardLength = 512;
const boardWidth = 64;
// Cada faixa é uma tábua inteira. Algumas têm nós e outras têm veios mais retos.
const planks = [
	{ heart: -45, knotX: 307, knotY: 19, radius: 5.4 },
	{ heart: 82, knotX: 115, knotY: 47, radius: 3 },
	{ heart: -100, knotX: 395, knotY: 71, radius: 4.3 },
	{ heart: 44, knotX: 210, knotY: 35, radius: 4.1 },
];
const atlasHeight = boardWidth * planks.length;

const { smoothstep, lerp, clamp } = THREE.MathUtils;
const byte = (value: number) => Math.round(clamp(value, 0, 255));

function noiseField(random: () => number) {
	const grid = Float32Array.from({ length: 128 * 128 }, () => random() - 0.5);
	const at = (x: number, y: number) => grid[(x & 127) + (y & 127) * 128];
	return (x: number, y: number) => {
		const i = Math.floor(x);
		const j = Math.floor(y);
		const u = smoothstep(x - i, 0, 1);
		const v = smoothstep(y - j, 0, 1);
		return lerp(
			lerp(at(i, j), at(i + 1, j), u),
			lerp(at(i, j + 1), at(i + 1, j + 1), u),
			v,
		);
	};
}

function sampleOak() {
	const random = harborRandom(28091);
	const noise = noiseField(random);
	const color = new Uint8Array(boardLength * atlasHeight * 4);
	const relief = new Uint8Array(boardLength * atlasHeight);
	for (const [row, plank] of planks.entries()) {
		const { heart, knotX, knotY, radius } = plank;
		const pitch = 0.58 + random() * 0.4;
		const tint = random() * 13 - 6.5;
		const split = 19 + random() * 26;
		for (let y = 0; y < boardWidth; y++) {
			for (let x = 0; x < boardLength; x++) {
				const u = x + row * 713;
				const v = y + row * 97;
				const grit = random() - 0.5;
				const stain = noise(u / 61, v / 25);
				const ripple = noise(u / 22, v / 7);
				// Os veios se curvam em volta do nó e variam com o corte do tronco.
				let grain = y + 9 * noise(u / 160, v / 49) + ripple;
				let knot = 0;
				if (Math.abs(x - knotX) < 12 * radius) {
					const dx = (x - knotX) / (radius * 2.65);
					const dy = (y - knotY + ripple) / radius;
					const warp = ripple * 0.35 + grit * 0.08;
					const r2 = dx * dx + dy * dy * (1 + 0.65 * ripple) + warp;
					knot = Math.exp(-r2) * (74 + 31 * Math.cos(13 * r2));
					grain -= dy * radius * Math.exp(-0.32 * r2);
				}
				const cut = Math.sqrt(
					(grain - heart) ** 2 + ((x - 275) / 10) ** 2 + 180,
				);
				const ring =
					(1 + Math.sin(cut * pitch + noise(u / 105, grain / 8) * 2.9)) / 2;
				const pores = noise(u / 13, grain * 1.3);
				const fibers = noise(u / 65, grain * 0.88);
				const groove = ring ** 4 * (34 - pores * 37);
				const grainLight = 41 * fibers + 27 * pores - groove + grit * 10;

				const end = Math.min(x, boardLength - 1 - x);
				const edge = Math.min(end, y, boardWidth - 1 - y);
				const wear = edge + ripple * 1.15 + grit * 0.45;
				const seam = 1 - smoothstep(wear, -0.45, 2.7);
				const bevel = 1 - smoothstep(Math.abs(wear - 2.6), 0, 1.4);
				let crack = 0;
				if (end < 65) {
					const fissure = Math.abs(y - split - 3 * noise(u / 37, row) - ripple);
					crack =
						(1 - smoothstep(end, 0, 65)) * (1 - smoothstep(fissure, 0, 1.3));
				}
				// Cabeça de ferro envelhecido, com um rebaixo na madeira.
				const nx = end - 12 - 3 * ripple;
				const ny = Math.min(y, boardWidth - 1 - y) - 14 - 4 * stain;
				const nailDistance = nx * nx + ny * ny;
				const socket = 1 - smoothstep(nailDistance, 2, 12);
				const iron = 1 - smoothstep(nailDistance, 0.8, 4);

				const tone = 202 + tint + grainLight + 33 * stain + 15 * bevel;
				const shadow = 93 * seam + 106 * crack + knot + 130 * socket;
				const light = tone - shadow;
				const metal = 121 + grit * 27 - ny * 32;
				const i = (row * boardWidth + y) * boardLength + x;
				color[i * 4] = byte(lerp(light + 22, metal, iron));
				color[i * 4 + 1] = byte(lerp(light, metal, iron));
				color[i * 4 + 2] = byte(lerp(light - 35 - stain * 12, metal, iron));
				color[i * 4 + 3] = 255;
				const depth = 109 * seam + 83 * crack + 74 * socket + knot * 0.44;
				relief[i] = byte(151 + grainLight * 0.84 + 109 * iron - depth);
			}
		}
	}
	return { color, relief };
}

let sample: ReturnType<typeof sampleOak> | undefined;

export function createOakMaps() {
	sample ??= sampleOak();
	const map = new THREE.DataTexture(
		sample.color,
		boardLength,
		atlasHeight,
		THREE.RGBAFormat,
	);
	const bumpMap = new THREE.DataTexture(
		sample.relief,
		boardLength,
		atlasHeight,
		THREE.RedFormat,
	);
	map.colorSpace = THREE.SRGBColorSpace;
	for (const texture of [map, bumpMap]) {
		texture.magFilter = THREE.LinearFilter;
		texture.minFilter = THREE.LinearMipmapLinearFilter;
		texture.generateMipmaps = true;
		texture.anisotropy = 4;
		texture.needsUpdate = true;
	}
	return {
		map,
		bumpMap,
		dispose() {
			map.dispose();
			bumpMap.dispose();
		},
	};
}

/** Recorta uma tábua por instância, com o mesmo espelhamento na cor e no relevo. */
export function applyOakGrain(
	material: THREE.MeshStandardMaterial,
	axis: "x" | "z" = "x",
) {
	material.customProgramCacheKey = () => `studio-oak-${axis}`;
	material.onBeforeCompile = (shader) => {
		shader.vertexShader = shader.vertexShader.replace(
			"#include <uv_vertex>",
			/* glsl */ `
				#include <uv_vertex>
				vec2 oakUv = uv.${axis === "x" ? "xy" : "yx"};
				const float oakRows = ${planks.length.toFixed(1)};
				#ifdef USE_INSTANCING
					float board = float(gl_InstanceID) + 1.0;
					vec2 flip = step(vec2(0.5), fract(board * vec2(0.414214, 0.732051)));
					oakUv = mix(oakUv, 1.0 - oakUv, flip);
					oakUv.y += floor(oakRows * fract(board * 0.618034));
				#endif
				oakUv.y /= oakRows;
				#ifdef USE_MAP
					vMapUv = oakUv;
				#endif
				#ifdef USE_BUMPMAP
					vBumpMapUv = oakUv;
				#endif
			`,
		);
	};
	material.needsUpdate = true;
}
