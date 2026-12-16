import {
	type Application,
	Container,
	Graphics,
	Sprite,
	Texture,
} from "pixi.js";
import {
	isLightSource,
	SCONCE_WALL_OFFSET,
	type VTTLightSource,
	type VTTLightZone,
} from "./light-zones";
import { createTorchFlameAtlas } from "./torch-flame";
import {
	flattenPolygon,
	type VisionSegment,
	visibilityPolygon,
} from "./vision";

const TORCH_GLOW = 0xff9c46;
const STEADY_GLOW = 0xffe1aa;
const WICK_Y = -3;
const FLAME_SCALE = 0.56;
const FLAME_SPEED = 0.028;

function glowTexture(): Texture | null {
	const canvas = document.createElement("canvas");
	canvas.width = canvas.height = 128;
	const ctx = canvas.getContext("2d");
	if (!ctx) return null;
	const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
	gradient.addColorStop(0, "rgba(255,255,255,0.95)");
	gradient.addColorStop(0.2, "rgba(255,255,255,0.65)");
	gradient.addColorStop(0.5, "rgba(255,255,255,0.31)");
	gradient.addColorStop(0.8, "rgba(255,255,255,0.09)");
	gradient.addColorStop(1, "rgba(255,255,255,0)");
	ctx.fillStyle = gradient;
	ctx.fillRect(0, 0, 128, 128);
	return Texture.from(canvas);
}

function drawTorchHandle(): Graphics {
	return new Graphics()
		.poly([-4.5, -2, 4, -2, 3.1, 14, 0, 24, -3, 21])
		.fill({ color: 0x3f251b })
		.poly([-3.5, 0, -0.5, 3, -0.5, 20, -2, 18])
		.fill({ color: 0x805033 })
		.poly([1.2, 3, 2.8, 2, 2.1, 14, 0.4, 19])
		.fill({ color: 0x543323 })
		.roundRect(-6, -4, 12, 8, 2)
		.fill({ color: 0x302320 })
		.moveTo(-5, -0.8)
		.lineTo(5, 0.9)
		.moveTo(-4, 2.4)
		.lineTo(3.6, 3.3)
		.stroke({ color: 0xb88652, width: 1.25, alpha: 0.9 })
		.ellipse(0, -3.4, 4.5, 1.3)
		.fill({ color: 0xe77d28 });
}

function drawSconceHandle(angle: number): Container {
	const handle = new Container();
	const bracket = new Graphics()
		.roundRect(-SCONCE_WALL_OFFSET - 2, -7, 4, 14, 1.5)
		.fill(0x3d3330)
		.moveTo(-SCONCE_WALL_OFFSET, 0)
		.lineTo(0, 0)
		.stroke({ color: 0x59423a, width: 5, cap: "round" })
		.circle(-SCONCE_WALL_OFFSET, -4, 1)
		.circle(-SCONCE_WALL_OFFSET, 4, 1)
		.fill(0xc29364);
	bracket.rotation = angle;
	handle.addChild(
		bracket,
		new Graphics()
			.poly([-6, -2, 6, -2, 3, 5, -3, 5])
			.fill(0x4c3931)
			.ellipse(0, -2, 6, 2.5)
			.fill(0xb17040)
			.ellipse(0, -2, 4.5, 1.2)
			.fill(0xe77d28),
	);
	return handle;
}

function mapEdges(width: number, height: number): VisionSegment[] {
	return [
		{ x1: 0, y1: 0, x2: width, y2: 0 },
		{ x1: width, y1: 0, x2: width, y2: height },
		{ x1: width, y1: height, x2: 0, y2: height },
		{ x1: 0, y1: height, x2: 0, y2: 0 },
	];
}

export function attachLightSources(
	app: Application,
	layer: Container,
	world: Container,
) {
	let texture: Texture | null = null;
	let flameAtlas: ReturnType<typeof createTorchFlameAtlas> = null;
	const animated: {
		source: VTTLightSource;
		glow: Sprite;
		bloom: Sprite;
		flame: Sprite;
		phase: number;
		wallNormal?: { x: number; y: number };
	}[] = [];
	const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
	let lastFrame = 0;
	let wasReduced = false;

	function tick() {
		const frames = flameAtlas?.frames;
		if (!frames || animated.length === 0 || document.hidden) return;
		const reduced =
			reducedMotion.matches ||
			document.documentElement.classList.contains("perf-lite");
		if (reduced && wasReduced) return;
		wasReduced = reduced;
		const now = performance.now();
		if (!reduced && now - lastFrame < 32) return;
		lastFrame = now;
		for (const { source, glow, bloom, flame, phase, wallNormal } of animated) {
			const x = world.x + source.x * world.scale.x;
			const y = world.y + source.y * world.scale.y;
			const radius = source.radius * world.scale.x;
			if (
				!reduced &&
				(x + radius < 0 ||
					y + radius < 0 ||
					x - radius > app.screen.width ||
					y - radius > app.screen.height)
			)
				continue;
			const frameIndex = reduced
				? 0
				: Math.floor(now * FLAME_SPEED + phase) % frames.length;
			const { texture: flameTexture, stretch, heat } = frames[frameIndex];
			flame.texture = flameTexture;

			// O pavio fica no mesmo ponto. A luz segue a altura e a energia do quadro.
			const coreY = WICK_Y - (19 + stretch * 0.34) * FLAME_SCALE;
			const offsetY = coreY * Math.min(1, source.radius / 90);
			// Na arandela, o brilho ao redor da chama se espalha para dentro da sala.
			// A máscara continua presa ao emissor e recorta a luz na parede.
			const spill = wallNormal ? Math.min(source.radius * 0.1, 16) : 0;
			const spillX = (wallNormal?.x ?? 0) * spill;
			const spillY = (wallNormal?.y ?? 0) * spill;
			glow.position.set(
				source.x + spillX * 0.5,
				source.y + (offsetY + spillY) * 0.5,
			);
			glow.scale.set((source.radius / 64) * (1 + heat * 0.06));
			glow.alpha = 0.53 + heat * 0.13;
			glow.tint =
				(255 << 16) |
				(Math.round(156 + heat * 21) << 8) |
				Math.round(70 + heat * 15);
			bloom.position.set(source.x + spillX, source.y + offsetY + spillY);
			bloom.scale.set(
				(Math.min(source.radius * 0.48, 110) / 64) * (1 + heat * 0.12),
			);
			bloom.alpha = (wallNormal ? 0.27 : 0.21) + heat * 0.13;
		}
	}

	app.ticker.add(tick);
	return {
		/**
		 * `bounds` é o tamanho do mapa. A névoa cobre só o mapa, então um brilho que
		 * passasse da borda denunciaria luzes que o grupo ainda não encontrou.
		 */
		update(
			zones: readonly VTTLightZone[],
			walls: readonly VisionSegment[],
			bounds: { width: number; height: number },
		) {
			const { width, height } = bounds;
			const blockers = [...walls, ...mapEdges(width, height)];
			for (const child of layer.removeChildren())
				child.destroy({ children: true });
			animated.length = 0;
			wasReduced = false;
			for (const source of zones) {
				if (!isLightSource(source) || source.level === "dark") continue;
				if (
					source.x < 0 ||
					source.y < 0 ||
					source.x > width ||
					source.y > height
				)
					continue;
				texture ??= glowTexture();
				if (!texture) return;
				const root = new Container();
				const light = new Container();
				root.addChild(light);
				const glow = new Sprite(texture);
				glow.anchor.set(0.5);
				glow.position.set(source.x, source.y);
				glow.scale.set(source.radius / 64);
				const flickers = source.source !== "steady";
				glow.tint = flickers ? TORCH_GLOW : STEADY_GLOW;
				glow.alpha = 0.57;
				glow.blendMode = "add";
				light.addChild(glow);
				const polygon = visibilityPolygon(source, source.radius, blockers, 64);
				const mask = new Graphics()
					.poly(flattenPolygon(polygon))
					.fill(0xffffff);
				root.addChild(mask);
				light.mask = mask;
				if (flickers) {
					const wallAngle =
						source.source === "sconce" ? (source.mountAngle ?? 0) : null;
					const handle =
						wallAngle === null
							? drawTorchHandle()
							: drawSconceHandle(wallAngle);
					handle.position.set(source.x, source.y);
					root.addChild(handle);
					flameAtlas ??= createTorchFlameAtlas();
					if (flameAtlas) {
						const flame = new Sprite(flameAtlas.frames[0].texture);
						flame.anchor.set(0.5, flameAtlas.anchorY);
						flame.scale.set(FLAME_SCALE);
						flame.position.set(source.x, source.y + WICK_Y);
						root.addChild(flame);

						const bloom = new Sprite(texture);
						bloom.anchor.set(0.5);
						bloom.tint = 0xffbd76;
						bloom.blendMode = "add";
						bloom.alpha = 0;
						light.addChild(bloom);

						let hash = 0;
						for (const character of source.id)
							hash = (hash * 31 + character.charCodeAt(0)) | 0;
						const phase = (hash >>> 0) % flameAtlas.frames.length;
						animated.push({
							source,
							glow,
							bloom,
							flame,
							phase,
							wallNormal:
								wallAngle === null
									? undefined
									: { x: Math.cos(wallAngle), y: Math.sin(wallAngle) },
						});
					}
				} else {
					const base = new Graphics().circle(0, 0, 4).fill(STEADY_GLOW);
					base.position.set(source.x, source.y);
					root.addChild(base);
				}

				layer.addChild(root);
			}
		},
		destroy() {
			app.ticker.remove(tick);
			for (const child of layer.removeChildren())
				child.destroy({ children: true });
			flameAtlas?.destroy();
			texture?.destroy(true);
		},
	};
}
