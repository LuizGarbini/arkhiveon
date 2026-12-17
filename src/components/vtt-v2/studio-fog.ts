import * as THREE from "three";
import type { WallPoint } from "@/lib/vtt/walls";
import {
	LIVE_FOG_CUTOFF,
	paintStudioFogMask,
	paintStudioPaintedFog,
	type StudioFog,
	studioFogTextureSize,
} from "./studio-fog-mask";
import { STUDIO_OVER_FOG_LAYER } from "./studio-turn-label";

export function mountStudioFog(
	renderer: THREE.WebGLRenderer,
	camera: THREE.Camera,
	mapWidth: number,
	mapHeight: number,
	worldWidth: number,
	worldDepth: number,
	background: THREE.Color,
	cell: number,
) {
	const size = studioFogTextureSize(mapWidth, mapHeight);
	const painted = document.createElement("canvas");
	const mask = document.createElement("canvas");
	for (const canvas of [painted, mask]) {
		canvas.width = size.width;
		canvas.height = size.height;
	}
	const paintedContext = painted.getContext("2d");
	const maskContext = mask.getContext("2d", { willReadFrequently: true });
	if (!paintedContext || !maskContext) return null;
	const texture = new THREE.CanvasTexture(mask);
	texture.flipY = false;
	texture.generateMipmaps = false;
	texture.minFilter = THREE.NearestFilter;
	texture.magFilter = THREE.NearestFilter;

	const depth = new THREE.DepthTexture(1, 1, THREE.UnsignedInt248Type);
	depth.format = THREE.DepthStencilFormat;
	const target = new THREE.WebGLRenderTarget(1, 1, {
		type: renderer.extensions.has("EXT_color_buffer_float")
			? THREE.HalfFloatType
			: THREE.UnsignedByteType,
		// O estêncil separa a parte à vista das peças da silhueta atrás de móveis.
		stencilBuffer: true,
		depthTexture: depth,
		minFilter: THREE.NearestFilter,
		magFilter: THREE.NearestFilter,
		// O quadro passa por esta textura, sem o antialiasing da tela.
		samples: 4,
	});
	const material = new THREE.ShaderMaterial({
		depthTest: false,
		depthWrite: false,
		uniforms: {
			boardColor: { value: target.texture },
			boardDepth: { value: target.depthTexture },
			fogMask: { value: texture },
			projectionInverse: { value: camera.projectionMatrixInverse },
			cameraWorld: { value: camera.matrixWorld },
			worldSize: { value: new THREE.Vector2(worldWidth, worldDepth) },
			fogColor: { value: background },
			feather: {
				value: new THREE.Vector2(cell / mapWidth, cell / mapHeight),
			},
		},
		vertexShader: `
			varying vec2 screenUV;
			void main() {
				screenUV = uv;
				gl_Position = vec4(position.xy, 0.0, 1.0);
			}
		`,
		fragmentShader: `
			varying vec2 screenUV;
			uniform sampler2D boardColor;
			uniform sampler2D boardDepth;
			uniform sampler2D fogMask;
			uniform mat4 projectionInverse;
			uniform mat4 cameraWorld;
			uniform vec2 worldSize;
			uniform vec3 fogColor;
			uniform vec2 feather;

			// A borda se desfaz só para dentro da área visível. O lado coberto
			// nunca clareia, para não denunciar o que está sob a névoa.
			float softCover(vec2 at) {
				float center = texture2D(fogMask, at).a;
				float sum = 0.0;
				for (int i = 0; i < 12; i++) {
					float turn = float(i) * 2.399963;
					float reach = sqrt((float(i) + 0.5) / 12.0) * 0.28;
					sum += texture2D(fogMask, at + vec2(cos(turn), sin(turn)) * reach * feather).a;
				}
				return clamp(max(center, sum / 6.0 - center), 0.0, 1.0);
			}

			void main() {
				// Reconstrói a posição no mapa para a cobertura acompanhar a rotação.
				float depth = texture2D(boardDepth, screenUV).r;
				vec3 color = fogColor;
				if (depth < 1.0) {
					vec4 viewPos = projectionInverse * vec4(screenUV * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
					vec4 world = cameraWorld * vec4(viewPos.xyz / viewPos.w, 1.0);
					vec2 mapUV = world.xz / worldSize + 0.5;
					if (all(greaterThanEqual(mapUV, vec2(0.0))) && all(lessThanEqual(mapUV, vec2(1.0)))) {
						float cover = softCover(mapUV);
						color = mix(texture2D(boardColor, screenUV).rgb, fogColor, cover);
					}
				}
				gl_FragColor = vec4(color, 1.0);
				#include <tonemapping_fragment>
				#include <colorspace_fragment>
			}
		`,
	});
	const geometry = new THREE.PlaneGeometry(2, 2);
	const output = new THREE.Scene();
	const quad = new THREE.Mesh(geometry, material);
	quad.frustumCulled = false;
	output.add(quad);
	const outputCamera = new THREE.Camera();
	const pixels = new THREE.Vector2();
	let lastPaths: StudioFog["paths"] | undefined;

	function resize() {
		renderer.getDrawingBufferSize(pixels);
		target.setSize(pixels.x, pixels.y);
	}

	resize();
	return {
		maskTexture: texture,
		resize,
		update(fog: StudioFog) {
			if (fog.paths !== lastPaths) {
				paintStudioPaintedFog(paintedContext, mapWidth, mapHeight, fog.paths);
				lastPaths = fog.paths;
			}
			paintStudioFogMask(maskContext, painted, mapWidth, mapHeight, fog);
			texture.needsUpdate = true;
		},
		render(scene: THREE.Scene) {
			renderer.setRenderTarget(target);
			camera.layers.disable(STUDIO_OVER_FOG_LAYER);
			renderer.render(scene, camera);
			camera.layers.enable(STUDIO_OVER_FOG_LAYER);
			renderer.setRenderTarget(null);
			renderer.render(output, outputCamera);
			const { background } = scene;
			const layers = camera.layers.mask;
			const { autoClear } = renderer;
			scene.background = null;
			renderer.autoClear = false;
			camera.layers.set(STUDIO_OVER_FOG_LAYER);
			renderer.render(scene, camera);
			camera.layers.mask = layers;
			renderer.autoClear = autoClear;
			scene.background = background;
		},
		pointCovered(point: WallPoint, purpose: "map" | "combat" = "map") {
			if (
				point.x < 0 ||
				point.y < 0 ||
				point.x > mapWidth ||
				point.y > mapHeight
			)
				return true;
			const x = Math.min(
				mask.width - 1,
				Math.floor((point.x * mask.width) / mapWidth),
			);
			const y = Math.min(
				mask.height - 1,
				Math.floor((point.y * mask.height) / mapHeight),
			);
			const alpha = maskContext.getImageData(x, y, 1, 1).data[3];
			return purpose === "combat"
				? alpha >= LIVE_FOG_CUTOFF * 255
				: alpha === 255;
		},
		dispose() {
			texture.dispose();
			target.dispose();
			target.depthTexture?.dispose();
			geometry.dispose();
			material.dispose();
		},
	};
}
