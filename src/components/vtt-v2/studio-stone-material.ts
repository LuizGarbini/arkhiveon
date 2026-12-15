import * as THREE from "three";
import slateImage from "./slate-albedo.jpg";
import { studioInteriorGrain } from "./studio-interior-textures";

const size = 512;
type StoneSample = { color: Uint8Array; detail: Uint8Array; size: number };
let sample: Promise<StoneSample | null> | undefined;

const byte = (value: number) =>
	Math.round(THREE.MathUtils.clamp(value, 0, 255));

export function buildStoneSample(
	source: Uint8Array | Uint8ClampedArray,
	size: number,
): StoneSample {
	const count = size * size;
	const lightness = new Float32Array(count);
	let sum = 0;
	for (let i = 0; i < count; i++) {
		const offset = i * 4;
		const luma =
			source[offset] * 0.2126 +
			source[offset + 1] * 0.7152 +
			source[offset + 2] * 0.0722;
		lightness[i] = luma;
		sum += luma;
	}
	// Geometry already tints each stone. Preserve the scan's hue and avoid applying its darkness twice.
	const exposure = THREE.MathUtils.clamp(188 / (sum / count || 188), 0.7, 2.5);
	const average = sum / count;
	const color = new Uint8Array(count * 4);
	const detail = new Uint8Array(count * 4);
	for (let row = 0; row < size; row++) {
		for (let col = 0; col < size; col++) {
			const index = row * size + col;
			const px = index * 4;
			const luma = lightness[index];
			const broad =
				(lightness[row * size + Math.max(0, col - 3)] +
					lightness[row * size + Math.min(size - 1, col + 3)] +
					lightness[Math.max(0, row - 3) * size + col] +
					lightness[Math.min(size - 1, row + 3) * size + col]) /
				4;
			const micro = luma - broad;
			const chroma = source[px + 1] - source[px + 2];
			const damp =
				THREE.MathUtils.smoothstep(average - broad, 1, 30) *
				(1 - THREE.MathUtils.smoothstep(chroma, 1, 13));
			color[px] = byte(source[px] * exposure);
			color[px + 1] = byte(source[px + 1] * exposure);
			color[px + 2] = byte(source[px + 2] * exposure);
			color[px + 3] = 255;
			// Red feeds the bump map and green feeds roughness. The channels share one texture.
			detail[px] = byte(131 + micro * 2.4 + (luma - average) * 0.23);
			detail[px + 1] = byte(234 - damp * 136 + Math.abs(micro) * 0.33);
			detail[px + 3] = 255;
		}
	}
	return { color, detail, size };
}

function loadSlate() {
	sample ??= new Promise<StoneSample | null>((resolve) => {
		const image = new Image();
		image.onload = () => {
			try {
				const canvas = document.createElement("canvas");
				canvas.width = canvas.height = size;
				const ctx = canvas.getContext("2d", { willReadFrequently: true });
				if (!ctx) return resolve(null);
				ctx.drawImage(image, 0, 0, size, size);
				resolve(
					buildStoneSample(ctx.getImageData(0, 0, size, size).data, size),
				);
			} catch {
				resolve(null);
			}
		};
		image.onerror = () => resolve(null);
		image.src = slateImage;
	});
	return sample;
}

export function studioStoneSurface(onReady?: () => void) {
	const map = studioInteriorGrain("stone");
	const packed = new THREE.DataTexture(
		new Uint8Array([131, 250, 0, 255]),
		1,
		1,
		THREE.RGBAFormat,
	);
	packed.generateMipmaps = true;
	packed.minFilter = THREE.LinearMipmapLinearFilter;
	packed.magFilter = THREE.LinearFilter;
	packed.anisotropy = 4;
	packed.needsUpdate = true;
	let disposed = false;
	if (onReady && typeof Image !== "undefined") {
		void loadSlate().then((slate) => {
			if (!slate || disposed) return;
			// O WebGL já pode ter reservado 128×128 e 1×1 para a primeira pintura.
			// Libere essas alocações antes de subir a ardósia no tamanho definitivo.
			// Os materiais continuam apontando para as mesmas texturas do Three.
			map.dispose();
			packed.dispose();
			map.image = { data: slate.color, width: slate.size, height: slate.size };
			packed.image = {
				data: slate.detail,
				width: slate.size,
				height: slate.size,
			};
			map.needsUpdate = packed.needsUpdate = true;
			onReady();
		});
	}
	return {
		map,
		bumpMap: packed,
		roughnessMap: packed,
		dispose() {
			disposed = true;
			map.dispose();
			packed.dispose();
		},
	};
}

type StoneFace = "floor" | "wall";

// O recorte fica dentro da fotografia. O espelhamento acompanha o mesmo bloco
// mesmo quando a câmera gira ou a parede baixa para revelar uma miniatura.
const stoneVertex = /* glsl */ `
	#include <uv_vertex>
	vec4 stonePosition = vec4(position, 1.0);
	#ifdef USE_INSTANCING
		stonePosition = instanceMatrix * stonePosition;
		vec2 seed = fract((float(gl_InstanceID) + 1.0) * vec2(0.754878, 0.569840));
		vec2 flip = step(vec2(0.5), seed);
		vec2 extent = (1.0 - 2.0 * flip) * (0.55 + 0.35 * fract(seed.x + seed.y));
		vec2 offset = fract(seed * 2.0) * (1.0 - abs(extent)) + flip * abs(extent);
		#ifdef USE_MAP
			vMapUv = offset + extent * vMapUv;
		#endif
		#ifdef USE_BUMPMAP
			vBumpMapUv = offset + extent * vBumpMapUv;
		#endif
		#ifdef USE_ROUGHNESSMAP
			vRoughnessMapUv = offset + extent * vRoughnessMapUv;
		#endif
	#endif
	vStoneCell = (modelMatrix * stonePosition).xyz * stoneCellsPerUnit;
`;

// A umidade atravessa as juntas. O relevo do próprio mapa de rugosidade
// recorta as bordas das manchas sem uma nova leitura de textura.
const stoneNoise = /* glsl */ `
	varying vec3 vStoneCell;
	float stoneHash(vec2 p) {
		vec3 v = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
		v += dot(v, v.yzx + 33.33);
		return fract((v.x + v.y) * v.z);
	}
	float stoneField(vec2 p) {
		vec2 i = floor(p);
		vec2 f = fract(p);
		f = f * f * (3.0 - 2.0 * f);
		return mix(
			mix(stoneHash(i), stoneHash(i + vec2(1.0, 0.0)), f.x),
			mix(stoneHash(i + vec2(0.0, 1.0)), stoneHash(i + vec2(1.0)), f.x),
			f.y
		);
	}
`;

const weathering = {
	wall: /* glsl */ `
		float base = 1.0 - smoothstep(0.05, 0.25 + 0.72 * stain, vStoneCell.y);
		float moss = base * smoothstep(0.48, 0.75, stain);
		diffuseColor.rgb *= (1.0 - 0.17 * base) * mix(vec3(1.0), vec3(0.62, 1.08, 0.48), moss);
		roughnessFactor *= 1.0 - 0.22 * stain * base;
	`,
	floor: /* glsl */ `
		float damp = smoothstep(0.52, 0.77, stain);
		diffuseColor.rgb *= mix(vec3(1.0), vec3(0.78, 0.86, 0.92), damp);
		roughnessFactor = mix(roughnessFactor, max(0.26, roughnessFactor * 0.51), damp);
		// Rachaduras finas atravessam várias lajes, só onde a pedra já cedeu.
		float broken = smoothstep(0.5, 0.68, stoneField(ground * 0.41 + 11.3));
		if (broken > 0.0) {
			float vein = abs(stoneField(ground * 1.37 + 5.1) - 0.5)
				+ 0.16 * abs(stoneField(ground * 4.9) - 0.5);
			float crack = (1.0 - smoothstep(0.012, 0.045, vein)) * broken;
			diffuseColor.rgb *= 1.0 - 0.62 * crack;
		}
	`,
};

/** Personaliza a ardósia instanciada no passe PBR da própria mesa. */
export function applyStoneWeathering(
	material: THREE.MeshStandardMaterial,
	cellSize: number,
	surface: StoneFace,
) {
	material.customProgramCacheKey = () => `studio-stone-${surface}`;
	material.onBeforeCompile = (shader) => {
		shader.uniforms.stoneCellsPerUnit = {
			value: Number.isFinite(cellSize) && cellSize > 0 ? 1 / cellSize : 1,
		};
		shader.vertexShader = `
			uniform float stoneCellsPerUnit;
			varying vec3 vStoneCell;
			${shader.vertexShader.replace("#include <uv_vertex>", stoneVertex)}
		`;
		shader.fragmentShader =
			stoneNoise +
			shader.fragmentShader.replace(
				"#include <roughnessmap_fragment>",
				/* glsl */ `
				#include <roughnessmap_fragment>
				vec2 ground = vStoneCell.xz + vStoneCell.y * vec2(0.58, -0.71);
				float stain = 0.68 * stoneField(ground * 0.73 + 3.72)
					+ 0.32 * stoneField(ground * 3.61);
				#ifdef USE_ROUGHNESSMAP
					stain += (0.51 - texelRoughness.r) * 0.35;
				#endif
				${weathering[surface]}
			`,
			);
	};
	material.needsUpdate = true;
}
