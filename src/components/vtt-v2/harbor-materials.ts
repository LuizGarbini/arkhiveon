import * as THREE from "three";
import { harborRandom } from "./harbor-layout";

function canvasTexture(
	size: number,
	paint: (context: CanvasRenderingContext2D) => void,
) {
	const canvas = document.createElement("canvas");
	canvas.width = canvas.height = size;
	const context = canvas.getContext("2d");
	if (context) paint(context);
	const texture = new THREE.CanvasTexture(canvas);
	texture.colorSpace = THREE.SRGBColorSpace;
	return texture;
}

export function masonryTexture(kind: "street" | "wall" | "roof" | "wood") {
	const size = 512;
	const random = harborRandom(kind === "roof" ? 54 : 68);
	const texture = canvasTexture(size, (ctx) => {
		ctx.fillStyle = kind === "wood" ? "hsl(26 26% 14%)" : "hsl(210 12% 16%)";
		ctx.fillRect(0, 0, size, size);
		const columns = kind === "wood" ? 9 : 8;
		const rows = kind === "wall" ? 14 : kind === "wood" ? 2 : 12;
		const cellWidth = size / columns;
		const cellHeight = size / rows;
		for (let row = 0; row < rows; row++) {
			for (let column = -1; column < columns; column++) {
				const x = (column + (row % 2) / 2) * cellWidth;
				const y = row * cellHeight;
				const hue =
					kind === "wood" ? 26 : kind === "roof" ? 219 : 25 + random() * 175;
				const saturation = kind === "wood" ? 32 : kind === "roof" ? 21 : 9;
				const light = (kind === "roof" ? 24 : 35) + random() * 11;
				const slope = ctx.createLinearGradient(x, y, x, y + cellHeight);
				slope.addColorStop(0, `hsl(${hue} ${saturation}% ${light + 8}%)`);
				slope.addColorStop(0.2, `hsl(${hue} ${saturation}% ${light}%)`);
				slope.addColorStop(0.92, `hsl(${hue} ${saturation}% ${light - 6}%)`);
				ctx.fillStyle = slope;
				ctx.beginPath();
				ctx.roundRect(
					x + 1,
					y + 1,
					cellWidth - 2,
					cellHeight - 3,
					kind === "street" ? 5 : 1,
				);
				ctx.fill();
			}
		}
		for (let i = 0; i < 14500; i++) {
			ctx.fillStyle =
				random() > 0.5 ? "rgba(234,225,195,.11)" : "rgba(4,6,11,.19)";
			ctx.fillRect(
				random() * size,
				random() * size,
				random() * 3 + 0.4,
				kind === "wood" ? 1 : random() * 3 + 0.4,
			);
		}
	});
	texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
	return texture;
}

export function glowTexture() {
	return canvasTexture(96, (ctx) => {
		const glow = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
		glow.addColorStop(0, "rgba(255,200,108,.88)");
		glow.addColorStop(0.22, "rgba(255,150,58,.30)");
		glow.addColorStop(0.65, "rgba(242,101,24,.075)");
		glow.addColorStop(1, "rgba(226,74,20,0)");
		ctx.fillStyle = glow;
		ctx.fillRect(0, 0, 96, 96);
	});
}

export function waterMaterial(overlay = false) {
	return new THREE.ShaderMaterial({
		uniforms: {
			elapsed: { value: 0 },
			strength: { value: 1 },
		},
		defines: overlay ? { WATER_OVERLAY: 1 } : {},
		transparent: overlay,
		blending: overlay ? THREE.AdditiveBlending : THREE.NormalBlending,
		depthWrite: !overlay,
		vertexShader: `
			varying vec3 world;
			void main() {
				vec4 positionInWorld = modelMatrix * vec4(position, 1.0);
				world = positionInWorld.xyz;
				gl_Position = projectionMatrix * viewMatrix * positionInWorld;
			}
		`,
		fragmentShader: `
			varying vec3 world;
			uniform float elapsed;
			uniform float strength;
			void main() {
				vec2 p = world.xz;
				float t = elapsed;
				float swell = sin(p.y * 2.0 + sin(p.x * 1.35 + t * .42) * 1.55 - t * 1.45);
				float crossWave = sin(p.y * 3.6 - p.x * 2.3 + sin(p.y * .55) - t * .92);
				float fine = sin(dot(p, vec2(7.4, 9.1)) + swell * 2.0 - t * 1.2);
				float breakup = sin(p.x * 3.1 + sin(p.y * 1.62)) * sin(p.y * 3.7 - p.x * 1.2);
				float crest = pow(max(0.0, swell * .62 + crossWave * .25 + fine * .05 + breakup * .16), 5.0);
				float sheen = smoothstep(.05, .9, swell * .44 + crossWave * .30);
				vec3 color = mix(vec3(.014, .044, .064), vec3(.027, .105, .129), sheen);
				color += crest * vec3(.035, .103, .12);
				#ifdef WATER_OVERLAY
					float shimmer = sheen * 0.16 + crest * 0.57;
					gl_FragColor = vec4(vec3(.12, .48, .56), shimmer * strength);
				#else
					gl_FragColor = vec4(color, 1.0);
				#endif
				#include <tonemapping_fragment>
				#include <colorspace_fragment>
			}
		`,
	});
}
