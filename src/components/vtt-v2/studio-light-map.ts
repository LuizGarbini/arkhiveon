import * as THREE from "three";
import { lightFootprint } from "@/lib/vtt/light-zones";
import type { VTTWall, WallPoint } from "@/lib/vtt/walls";
import type { StudioLightBounds } from "./studio-light-pool";

type Source = WallPoint & { radius: number };
type Channel = "fire" | "hearth" | "steady";
const channels = { fire: "255 0 0", hearth: "0 255 0", steady: "0 0 255" };

const projectLight = /* glsl */ `
	#include <project_vertex>
	vec4 studioPosition = vec4(transformed, 1.0);
	#ifdef USE_INSTANCING
		studioPosition = instanceMatrix * studioPosition;
	#endif
	studioPosition = modelMatrix * studioPosition;
	vStudioLight = vec3((studioPosition.xz - studioRect.xy) * studioRect.zw, studioPosition.y / studioUnit);
`;

const bounceLight = /* glsl */ `
	#include <lights_fragment_end>
	vec3 pool = texture2D(studioRadiance, vStudioLight.xy).rgb;
	float heightFade = 1.0 - smoothstep(1.35, 3.2, vStudioLight.z);
	float flames = dot(pool.rg, studioPulse);
	// Preserve o ponto de luz perto da chama mesmo quando a outra tocha projeta a sombra.
	float core = pool.r * pool.r * pool.r * studioPulse.x;
	vec3 warmth = vec3(1.0, 0.41, 0.12) * flames + vec3(1.0, 0.82, 0.45) * pool.b;
	vec3 bounce = (warmth + vec3(1.2, 0.66, 0.2) * core) * heightFade;
	reflectedLight.indirectDiffuse += diffuseColor.rgb * bounce * (1.15 + 0.65 * smoothstep(0.0, 0.95, vStudioLight.z));
`;

// Contorno frio que separa a miniatura do piso escuro em qualquer ângulo.
const rimLight = /* glsl */ `
	float rim = pow(1.0 - clamp(dot(normal, geometryViewDir), 0.0, 1.0), 2.4);
	reflectedLight.indirectSpecular += vec3(0.08, 0.11, 0.155) * rim;
`;
const figureRim = /* glsl */ `
	${rimLight}
	reflectedLight.indirectSpecular += bounce * 0.32 * rim;
`;

/** Cenas sem mapa de luz recebem só o contorno. */
export function applyFigureRim(material: THREE.MeshStandardMaterial) {
	material.customProgramCacheKey = () => "studio-figure-rim";
	material.onBeforeCompile = (shader) => {
		shader.fragmentShader = shader.fragmentShader.replace(
			"#include <lights_fragment_end>",
			`#include <lights_fragment_end>\n${rimLight}`,
		);
	};
}

// Um mapa de irradiância para todos os materiais da sala. Os três canais
// separam o calor das tochas, das lareiras/velas e a luz contínua.
// A textura só muda se a fonte ou o polígono de visibilidade mudar.
export function createStudioLightMap(
	bounds: StudioLightBounds,
	project: (p: WallPoint) => THREE.Vector3,
	cell: number,
	warmthGain = 1,
) {
	const { width, top, bottom } = bounds;
	const depth = bottom - top;
	if (typeof document === "undefined" || !(width > 0 && depth > 0 && cell > 0))
		return;
	const origin = project({ x: 0, y: top });
	const extent = project({ x: width, y: bottom }).sub(origin);
	const unit = (extent.x * cell) / width;
	if (!(unit > 0 && extent.z > 0)) return;
	const resolution = Math.min(16 / cell, 768 / Math.max(width, depth));
	const canvas = document.createElement("canvas");
	canvas.width = Math.max(1, Math.ceil(width * resolution));
	canvas.height = Math.max(1, Math.ceil(depth * resolution));
	const ctx = canvas.getContext("2d", { alpha: false });
	if (!ctx || typeof ctx.createRadialGradient !== "function") return;
	const texture = new THREE.CanvasTexture(canvas);
	texture.flipY = false;
	texture.generateMipmaps = false;
	texture.minFilter = THREE.LinearFilter;
	texture.name = "studio-light-map";
	const rect = new THREE.Vector4(
		origin.x,
		origin.z,
		1 / extent.x,
		1 / extent.z,
	);
	const pulse = new THREE.Vector2(warmthGain, warmthGain);
	const patches = new Map<
		object,
		{ edge: WallPoint[]; source: Source; channel: Channel; intensity: number }
	>();
	let dirty = true;
	const materials = new WeakSet<THREE.MeshStandardMaterial>();
	function bind(material: THREE.MeshStandardMaterial, figure = false) {
		if (materials.has(material)) return;
		materials.add(material);
		const previous = material.onBeforeCompile;
		const key = material.customProgramCacheKey();
		material.customProgramCacheKey = () =>
			`${key}-studio-light-${figure ? "figure" : "surface"}`;
		material.onBeforeCompile = (shader, renderer) => {
			previous.call(material, shader, renderer);
			shader.uniforms.studioRadiance = { value: texture };
			shader.uniforms.studioRect = { value: rect };
			shader.uniforms.studioUnit = { value: unit };
			shader.uniforms.studioPulse = { value: pulse };
			// transformed já inclui a pose da miniatura. As instâncias das lajes e
			// da mobília precisam também da matriz de cada peça antes da projeção.
			shader.vertexShader = /* glsl */ `
				uniform vec4 studioRect;
				uniform float studioUnit;
				varying vec3 vStudioLight;
				${shader.vertexShader.replace("#include <project_vertex>", projectLight)}
			`;
			shader.fragmentShader = /* glsl */ `
				uniform sampler2D studioRadiance;
				uniform vec2 studioPulse;
				varying vec3 vStudioLight;
				${shader.fragmentShader.replace("#include <lights_fragment_end>", figure ? bounceLight + figureRim : bounceLight)}
			`;
		};
		material.needsUpdate = true;
	}
	return {
		bind,
		bindScene(scene: THREE.Scene) {
			scene.traverse((node) => {
				if (
					node instanceof THREE.Mesh &&
					node.material instanceof THREE.MeshStandardMaterial &&
					!node.material.transparent
				)
					bind(node.material);
			});
		},
		set(
			key: object,
			source: Source,
			walls: readonly VTTWall[],
			channel: Channel,
			intensity: number,
		) {
			if (!(source.radius > 0 && intensity > 0)) {
				if (patches.delete(key)) dirty = true;
				return;
			}
			patches.set(key, {
				edge: lightFootprint(source, walls, bounds),
				source,
				channel,
				intensity,
			});
			dirty = true;
		},
		remove(key: object) {
			if (patches.delete(key)) dirty = true;
		},
		setHeat(channel: "fire" | "hearth", heat: number) {
			if (channel === "fire") pulse.x = warmthGain * (1 + heat * 0.14);
			else pulse.y = warmthGain * (1 + heat * 0.21);
		},
		paint() {
			if (!dirty) return;
			dirty = false;
			ctx.setTransform(1, 0, 0, 1, 0, 0);
			ctx.globalCompositeOperation = "source-over";
			ctx.fillStyle = "rgb(0 0 0)";
			ctx.fillRect(0, 0, canvas.width, canvas.height);
			ctx.setTransform(
				canvas.width / width,
				0,
				0,
				canvas.height / depth,
				0,
				(-top * canvas.height) / depth,
			);
			ctx.globalCompositeOperation = "lighter";
			for (const { edge, source, channel, intensity } of patches.values()) {
				if (edge.length < 3) continue;
				const { x, y, radius } = source;
				const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
				const color = channels[channel];
				gradient.addColorStop(0, `rgb(${color} / ${intensity})`);
				gradient.addColorStop(0.2, `rgb(${color} / ${intensity * 0.79})`);
				gradient.addColorStop(0.55, `rgb(${color} / ${intensity * 0.33})`);
				gradient.addColorStop(1, `rgb(${color} / 0)`);
				ctx.beginPath();
				ctx.moveTo(edge[0].x, edge[0].y);
				for (let i = 1; i < edge.length; i++) ctx.lineTo(edge[i].x, edge[i].y);
				ctx.closePath();
				ctx.fillStyle = gradient;
				ctx.fill();
			}
			texture.needsUpdate = true;
		},
		dispose() {
			texture.dispose();
			patches.clear();
		},
	};
}

export type StudioLightMap = NonNullable<
	ReturnType<typeof createStudioLightMap>
>;
