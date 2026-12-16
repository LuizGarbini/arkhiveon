import * as THREE from "three";
import type { WallPoint } from "@/lib/vtt/walls";
import { harborRandom } from "./harbor-layout";
import type { StudioGroundField } from "./studio-ground-field";
import type { StudioTableScene } from "./studio-table-model";

type Mood = {
	/** Partículas por casa iluminada, e o limite da cena. */
	density: number;
	limit: number;
	hue: readonly [number, number];
	saturation: number;
	lightness: number;
	rise: number;
	size: number;
	mist?: { tint: string; strength: number };
};

const moods = {
	crypt: {
		density: 0.34,
		limit: 110,
		hue: [0.08, 0.13],
		saturation: 0.5,
		lightness: 0.62,
		rise: 0.1,
		size: 3.2,
		mist: { tint: "hsl(196, 26%, 60%)", strength: 0.2 },
	},
	cavern: {
		density: 0.42,
		limit: 130,
		hue: [0.42, 0.5],
		saturation: 0.5,
		lightness: 0.6,
		rise: 0.14,
		size: 3.4,
		mist: { tint: "hsl(176, 24%, 56%)", strength: 0.24 },
	},
	volcano: {
		density: 1.1,
		limit: 170,
		hue: [0.03, 0.1],
		saturation: 0.96,
		lightness: 0.58,
		rise: 1.5,
		size: 3.6,
		mist: { tint: "hsl(18, 22%, 34%)", strength: 0.22 },
	},
	hall: {
		density: 0.3,
		limit: 90,
		hue: [0.1, 0.14],
		saturation: 0.55,
		lightness: 0.66,
		rise: 0.12,
		size: 3,
	},
} satisfies Record<string, Mood>;

export type StudioMood = keyof typeof moods;

export function studioMood(
	table: Pick<StudioTableScene, "rockWalls" | "surfaceEffects">,
	carvedMasonry = false,
): StudioMood {
	if (table.rockWalls)
		return table.surfaceEffects?.some(({ kind }) => kind === "lava")
			? "volcano"
			: "cavern";
	return carvedMasonry ? "crypt" : "hall";
}

type Source = WallPoint & { radius: number };

/** A poeira só aparece onde há luz. Na forja, as fagulhas saem da lava. */
export function studioMoteSources(
	{
		lights,
		surfaceEffects,
		width,
		height,
		cell,
	}: Pick<
		StudioTableScene,
		"lights" | "surfaceEffects" | "width" | "height" | "cell"
	>,
	mood: StudioMood,
): Source[] {
	if (mood === "volcano")
		return (surfaceEffects ?? []).flatMap(({ kind, points }) => {
			if (kind !== "lava") return [];
			const xs = points.map(({ x }) => x * width);
			const ys = points.map(({ y }) => y * height);
			const [left, right] = [Math.min(...xs), Math.max(...xs)];
			const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
			return [
				{
					x: (left + right) / 2,
					y: (top + bottom) / 2,
					radius: Math.max(right - left, bottom - top) * 0.42,
				},
			];
		});
	return (lights ?? [])
		.filter(({ level }) => level !== "dark")
		.map(({ x, y, radius }) => ({ x, y, radius: Math.min(radius, cell * 3) }));
}

/**
 * Ar das salas geradas: uma chamada para as partículas e outra para a névoa
 * rasteira. As duas param quando a pessoa pede menos movimento.
 */
export function mountStudioRoomAtmosphere(
	scene: THREE.Scene,
	table: StudioTableScene,
	field: StudioGroundField,
	project: (point: WallPoint) => THREE.Vector3,
	mood: StudioMood,
) {
	const style: Mood = moods[mood];
	const { grid, unit } = field;
	const random = harborRandom(table.walls.length * 131 + 77);
	const sources = studioMoteSources(table, mood);
	const area = sources.reduce(
		(sum, { radius }) => sum + Math.PI * (radius / table.cell) ** 2,
		0,
	);
	const count = Math.min(style.limit, Math.round(area * style.density));
	const centers: number[] = [];
	const motion: number[] = [];
	const colors: number[] = [];
	const color = new THREE.Color();
	for (let attempt = 0; attempt < count * 3; attempt++) {
		if (centers.length >= count * 3) break;
		const source = sources[Math.floor(random() * sources.length)];
		const angle = random() * Math.PI * 2;
		const reach = Math.sqrt(random()) * source.radius;
		const x = source.x + Math.cos(angle) * reach;
		const y = source.y + Math.sin(angle) * reach;
		const col = Math.floor((x / table.cell) * grid.density);
		const row = Math.floor(((y - table.top) / table.cell) * grid.density);
		if (
			col < 0 ||
			row < 0 ||
			col >= grid.columns ||
			row >= grid.rows ||
			!grid.inside[row * grid.columns + col]
		)
			continue;
		const point = project({ x, y });
		centers.push(
			point.x,
			(mood === "volcano" ? 0.06 : 0.2 + random()) * unit,
			point.z,
		);
		motion.push(random(), 0.5 + random(), random());
		color.setHSL(
			THREE.MathUtils.lerp(style.hue[0], style.hue[1], random()),
			style.saturation,
			style.lightness,
			THREE.SRGBColorSpace,
		);
		colors.push(color.r, color.g, color.b);
	}
	const root = new THREE.Group();
	root.name = "studio-room-atmosphere";
	scene.add(root);
	const elapsed = { value: 0 };
	const pixelRatio = { value: 1 };
	const moteGeometry = new THREE.BufferGeometry()
		.setAttribute("position", new THREE.Float32BufferAttribute(centers, 3))
		.setAttribute("aMotion", new THREE.Float32BufferAttribute(motion, 3))
		.setAttribute("aTint", new THREE.Float32BufferAttribute(colors, 3));
	const moteMaterial = new THREE.ShaderMaterial({
		defines: mood === "volcano" ? { EMBER: 1 } : {},
		transparent: true,
		depthWrite: false,
		blending: THREE.AdditiveBlending,
		uniforms: {
			elapsed,
			pixelRatio,
			unit: { value: unit },
			rise: { value: style.rise },
			size: { value: style.size },
		},
		vertexShader: /* glsl */ `
			attribute vec3 aMotion;
			attribute vec3 aTint;
			uniform float elapsed, pixelRatio, unit, rise, size;
			varying vec3 vTint;
			varying float vAlpha;
			void main() {
				float age = fract(elapsed * 0.11 * aMotion.y + aMotion.x);
				float swing = (age + aMotion.z) * 6.28318;
				vec3 center = position;
				center.x += unit * (0.22 * sin(swing) + age * (aMotion.z - 0.35) * 0.7);
				center.z += unit * 0.22 * cos(swing * 0.8 + aMotion.x * 5.0);
				center.y += unit * age * rise;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(center, 1.0);
				// O grão acompanha a aproximação, sem virar bola nem sumir.
				float zoom = clamp(projectionMatrix[1][1] * unit * 5.0, 0.6, 2.0);
				gl_PointSize = pixelRatio * size * zoom * (0.6 + aMotion.z * 0.8);
				vAlpha = smoothstep(0.0, 0.2, age) * (1.0 - smoothstep(0.55, 1.0, age));
				#ifdef EMBER
					vAlpha *= 0.65 + 0.35 * sin(elapsed * 7.0 + aMotion.x * 40.0);
				#else
					vAlpha *= 0.42;
				#endif
				vTint = aTint;
			}
		`,
		fragmentShader: /* glsl */ `
			varying vec3 vTint;
			varying float vAlpha;
			void main() {
				float glow = 1.0 - smoothstep(0.0, 1.0, length(gl_PointCoord - 0.5) * 2.0);
				gl_FragColor = vec4(vTint, glow * glow * vAlpha);
				#include <tonemapping_fragment>
				#include <colorspace_fragment>
			}
		`,
	});
	if (centers.length) {
		const motes = new THREE.Points(moteGeometry, moteMaterial);
		motes.name = "studio-room-motes";
		motes.frustumCulled = false;
		motes.renderOrder = 3;
		motes.raycast = () => {};
		root.add(motes);
	}

	const { min, max } = field.enclosure;
	const mistGeometry = new THREE.PlaneGeometry(
		max.x - min.x,
		max.z - min.z,
	).rotateX(-Math.PI / 2);
	const mistMaterial = new THREE.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		uniforms: {
			elapsed,
			unit: { value: unit },
			ground: { value: field.texture },
			rect: { value: field.rect },
			tint: { value: new THREE.Color(style.mist?.tint) },
			strength: { value: style.mist?.strength ?? 0 },
		},
		vertexShader: /* glsl */ `
			uniform vec4 rect;
			uniform float unit;
			varying vec2 vField;
			varying vec2 vPlace;
			void main() {
				vec4 world = modelMatrix * vec4(position, 1.0);
				vField = (world.xz - rect.xy) * rect.zw;
				vPlace = world.xz / unit;
				gl_Position = projectionMatrix * viewMatrix * world;
			}
		`,
		fragmentShader: /* glsl */ `
			uniform sampler2D ground;
			uniform vec3 tint;
			uniform float elapsed, strength;
			varying vec2 vField;
			varying vec2 vPlace;
			float hash(vec2 p) {
				vec3 v = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
				v += dot(v, v.yzx + 33.33);
				return fract((v.x + v.y) * v.z);
			}
			float noise(vec2 p) {
				vec2 i = floor(p);
				vec2 f = fract(p);
				f = f * f * (3.0 - 2.0 * f);
				return mix(
					mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
					mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y
				);
			}
			void main() {
				vec2 place = texture2D(ground, vField).rg;
				if (place.g < 0.5) discard;
				vec2 wind = vec2(elapsed * 0.09, elapsed * 0.03);
				float swell = noise(vPlace * 0.24 - wind * 0.5);
				float wisp = noise((vPlace + swell * 1.6) * vec2(0.55, 0.95) - wind);
				float density = smoothstep(0.42, 0.86, swell * 0.6 + wisp * 0.4);
				gl_FragColor = vec4(tint, density * strength * smoothstep(0.02, 0.3, place.r));
				#include <tonemapping_fragment>
				#include <colorspace_fragment>
			}
		`,
	});
	if (style.mist) {
		const mist = new THREE.Mesh(mistGeometry, mistMaterial);
		mist.name = "studio-room-mist";
		mist.position.set((min.x + max.x) / 2, unit * 0.16, (min.z + max.z) / 2);
		mist.renderOrder = 2;
		mist.raycast = () => {};
		root.add(mist);
	}
	return {
		/** Some na vista tática e para quem pede menos movimento. */
		setVisible(visible: boolean) {
			root.visible = visible;
		},
		get animating() {
			return root.visible && root.children.length > 0;
		},
		tick(seconds: number, ratio: number) {
			elapsed.value = seconds;
			pixelRatio.value = ratio;
		},
		dispose() {
			root.removeFromParent();
			for (const resource of [
				moteGeometry,
				moteMaterial,
				mistGeometry,
				mistMaterial,
			])
				resource.dispose();
		},
	};
}
