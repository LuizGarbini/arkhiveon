import {
	Container,
	GlProgram,
	Mesh,
	MeshGeometry,
	Shader,
	Texture,
	UniformGroup,
	WebGLRenderer,
} from "pixi.js";
import type { Point, SceneEffect } from "./scene-preview";

export type EffectsQuality = "low" | "high";

const qualitySettings = {
	low: { renderLimit: 840, artLimit: 1536 },
	high: { renderLimit: 1280, artLimit: 2560 },
};

const vertex = `
in vec2 aPosition;
in vec2 aUV;
out vec2 vUV;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;

void main() {
	vUV = aUV;
	vec3 position = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.0);
	gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const fragment = `
in vec2 vUV;
out vec4 outColor;
uniform sampler2D uArt;
uniform sampler2D uMask;
uniform vec4 uBounds;
uniform float uTime;
uniform float uStrength;

float inside(vec2 local) {
	vec2 samplePoint = clamp(local, 0.0, 1.0);
	return texture(uMask, samplePoint).a * step(length(local - samplePoint), 0.0);
}

vec4 flow(vec2 uv, vec2 displacement, vec4 original) {
	vec2 local = vUV + displacement / uBounds.zw;
	// Keep source samples inside the same polygon, even on the riverbank.
	float safe = smoothstep(0.45, 0.9, inside(local));
	return mix(original, texture(uArt, uv + displacement), safe);
}

void main() {
	float mask = texture(uMask, vUV).a;
	if (mask < 0.003) discard;

	vec2 uv = uBounds.xy + vUV * uBounds.zw;
	float t = uTime;
	float bend = sin(uv.y * 43.0 - t * 2.1) + 0.4 * sin(uv.y * 91.0 + uv.x * 55.0 - t * 3.5);
	vec2 ripple = vec2(bend * 0.007, sin(uv.x * 58.0 + uv.y * 30.0 - t * 3.1) * 0.004);
	vec2 direction = vec2(0.007, -0.052);
	float phase = fract(t * 0.64);
	float secondPhase = fract(phase + 0.5);
	float blend = 1.0 - abs(2.0 * phase - 1.0);
	vec4 original = texture(uArt, uv);
	vec4 current = mix(
		flow(uv, (ripple + direction * secondPhase) * uStrength, original),
		flow(uv, (ripple + direction * phase) * uStrength, original),
		blend
	);

	// Bright cracks radiate while the darker crust keeps the colors of the artwork.
	float heat = smoothstep(0.20, 0.82, current.r) * smoothstep(0.07, 0.34, current.r - current.b);
	float pulse = 0.55 + 0.45 * sin(uv.y * 58.0 - t * 5.8 + bend);
	current.rgb += vec3(0.13, 0.065, 0.012) * heat * pulse * uStrength;
	float alpha = mask * min(1.0, uStrength * 1.35);
	outColor = current * alpha;
}
`;

type Bounds = { left: number; top: number; width: number; height: number };

function polygonBounds(points: Point[]): Bounds | null {
	let left = 1;
	let top = 1;
	let right = 0;
	let bottom = 0;
	for (const { x, y } of points) {
		left = Math.min(left, x);
		top = Math.min(top, y);
		right = Math.max(right, x);
		bottom = Math.max(bottom, y);
	}
	left = Math.max(0, left);
	top = Math.max(0, top);
	const width = Math.min(1, right) - left;
	const height = Math.min(1, bottom) - top;
	return width > 0 && height > 0 ? { left, top, width, height } : null;
}

function makeMask(points: Point[], bounds: Bounds, art: Texture) {
	const mask = document.createElement("canvas");
	const width = bounds.width * art.width;
	const height = bounds.height * art.height;
	const scale = Math.min(1, 640 / Math.max(width, height));
	mask.width = Math.max(2, Math.ceil(width * scale));
	mask.height = Math.max(2, Math.ceil(height * scale));
	const ctx = mask.getContext("2d");
	if (!ctx) return null;

	ctx.beginPath();
	for (const { x, y } of points) {
		ctx.lineTo(
			((x - bounds.left) / bounds.width) * mask.width,
			((y - bounds.top) / bounds.height) * mask.height,
		);
	}
	ctx.closePath();
	ctx.fillStyle = "white";
	ctx.filter = "blur(2px)";
	ctx.fill();
	ctx.filter = "none";
	ctx.globalCompositeOperation = "destination-in";
	ctx.fill();
	return Texture.from(mask, true);
}

function createRegion(effect: SceneEffect, art: Texture) {
	const bounds = polygonBounds(effect.points);
	if (!bounds) return null;
	const mask = makeMask(effect.points, bounds, art);
	if (!mask) return null;

	const geometry = new MeshGeometry({});
	const motion = new UniformGroup({
		uBounds: {
			value: new Float32Array([
				bounds.left,
				bounds.top,
				bounds.width,
				bounds.height,
			]),
			type: "vec4<f32>",
		},
		uTime: { value: 0, type: "f32" },
		uStrength: { value: 0, type: "f32" },
	});
	const shader = new Shader({
		glProgram: GlProgram.from({
			name: "studio-lava",
			vertex: `#version 300 es\n${vertex}`,
			fragment: `#version 300 es\n${fragment}`,
			preferredFragmentPrecision: "highp",
		}),
		resources: { uArt: art.source, uMask: mask.source, motion },
	});
	const mesh = new Mesh({ geometry, shader });
	mesh.position.set(bounds.left, bounds.top);
	mesh.scale.set(bounds.width, bounds.height);

	return {
		mesh,
		points: effect.points,
		effect,
		update(time: number) {
			motion.uniforms.uTime = (time * this.effect.speed) / 100;
			motion.uniforms.uStrength = this.effect.intensity / 100;
		},
		destroy() {
			mesh.destroy();
			geometry.destroy(true);
			shader.destroy();
			mask.destroy(true);
		},
	};
}

type Region = NonNullable<ReturnType<typeof createRegion>>;

/** A normalized layer that can also sit over artwork in an existing Pixi scene. */
export function createLavaSurface(art: Texture) {
	const view = new Container({ eventMode: "none" });
	const regions = new Map<string, Region>();
	const rendered = new Set<string>();
	return {
		view,
		setEffects(effects: readonly SceneEffect[]): ReadonlySet<string> {
			rendered.clear();
			for (const effect of effects) {
				const existing = regions.get(effect.id);
				if (existing?.points === effect.points) {
					existing.effect = effect;
					rendered.add(effect.id);
					continue;
				}
				existing?.destroy();
				regions.delete(effect.id);
				const region = createRegion(effect, art);
				if (!region) continue;
				view.addChild(region.mesh);
				regions.set(effect.id, region);
				rendered.add(effect.id);
			}
			for (const [id, region] of regions) {
				if (rendered.has(id)) continue;
				region.destroy();
				regions.delete(id);
			}
			return rendered;
		},
		update(time: number) {
			for (const region of regions.values()) region.update(time);
		},
		destroy() {
			for (const region of regions.values()) region.destroy();
			regions.clear();
			view.destroy();
		},
	};
}

function makeArtwork(image: HTMLImageElement, limit: number) {
	if (Math.max(image.naturalWidth, image.naturalHeight) <= limit) {
		return Texture.from(image, true);
	}
	const source = document.createElement("canvas");
	const scale = limit / Math.max(image.naturalWidth, image.naturalHeight);
	source.width = Math.max(1, Math.round(image.naturalWidth * scale));
	source.height = Math.max(1, Math.round(image.naturalHeight * scale));
	const ctx = source.getContext("2d");
	if (!ctx) throw new Error("Canvas 2D unavailable");
	ctx.drawImage(image, 0, 0, source.width, source.height);
	return Texture.from(source, true);
}

export async function createLavaRenderer(
	image: HTMLImageElement,
	quality: EffectsQuality,
) {
	const canvas = document.createElement("canvas");
	canvas.className = "studio-canvas-layer";
	const context = canvas.getContext("webgl2", {
		alpha: true,
		antialias: false,
		premultipliedAlpha: true,
		stencil: true,
		powerPreference: "low-power",
	});
	if (!context) throw new Error("WebGL 2 unavailable");

	const { renderLimit, artLimit } = qualitySettings[quality];
	const art = makeArtwork(image, artLimit);
	const surface = createLavaSurface(art);
	const renderer = new WebGLRenderer();
	try {
		await renderer.init({
			canvas,
			context,
			width: 1,
			height: 1,
			backgroundAlpha: 0,
			antialias: false,
			eventMode: "none",
		});
	} catch (error) {
		surface.destroy();
		art.destroy(true);
		context.getExtension("WEBGL_lose_context")?.loseContext();
		throw error;
	}
	let width = 0;
	let height = 0;

	return {
		canvas,
		setEffects: surface.setEffects,
		draw(cssWidth: number, cssHeight: number, time: number) {
			const resolution = Math.min(
				1,
				renderLimit / Math.max(cssWidth, cssHeight),
			);
			const nextWidth = Math.max(1, Math.round(cssWidth * resolution));
			const nextHeight = Math.max(1, Math.round(cssHeight * resolution));
			if (nextWidth !== width || nextHeight !== height) {
				width = nextWidth;
				height = nextHeight;
				renderer.resize(width, height);
				surface.view.scale.set(width, height);
			}
			surface.update(time);
			renderer.render(surface.view);
		},
		destroy() {
			canvas.remove();
			surface.destroy();
			art.destroy(true);
			renderer.destroy();
		},
	};
}

export type LavaRenderer = Awaited<ReturnType<typeof createLavaRenderer>>;
