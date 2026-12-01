import { useEffect, useMemo, useRef, useState } from "react";
import type { EffectsQuality, LavaRenderer } from "./lava-renderer";
import { drawGround, drawProps } from "./map-painter";
import { type Layer, type Point, paintOverlay } from "./scene-preview";
import { objectArt } from "./studio-assets";
import type { MapProp, StudioMap } from "./studio-model";
import textureUrl from "./terrenos.jpg";

function loadImage(url: string) {
	const image = new Image();
	image.src = url;
	return image.decode().then(() => image);
}

function useImage(url: string | undefined) {
	const [loaded, setLoaded] = useState<{
		url: string;
		image: HTMLImageElement;
	}>();
	useEffect(() => {
		if (!url) return;
		let disposed = false;
		void loadImage(url)
			.then((image) => {
				if (!disposed) setLoaded({ url, image });
			})
			.catch(() => {});
		return () => {
			disposed = true;
		};
	}, [url]);
	return loaded?.url === url ? (loaded?.image ?? null) : null;
}

const imageCache = new Map<string, Promise<HTMLImageElement>>();

function loadObjectImage(id: string) {
	const cached = imageCache.get(id);
	if (cached) return cached;
	const next = loadImage(objectArt(id)).catch((error) => {
		imageCache.delete(id);
		throw error;
	});
	imageCache.set(id, next);
	return next;
}

function objectIds(props: MapProp[]) {
	return [...new Set(props.map(({ asset }) => asset))].sort().join(",");
}

async function loadObjectImages(ids: string) {
	const results = await Promise.allSettled(
		ids
			.split(",")
			.filter(Boolean)
			.map(async (id) => [id, await loadObjectImage(id)] as const),
	);
	const images = new Map<string, HTMLImageElement>();
	for (const result of results) {
		if (result.status === "fulfilled") images.set(...result.value);
	}
	return images;
}

function useObjectImages(props: MapProp[]) {
	const ids = objectIds(props);
	const [images, setImages] = useState<ReadonlyMap<string, HTMLImageElement>>(
		() => new Map(),
	);
	useEffect(() => {
		let inactive = false;
		void loadObjectImages(ids).then((loaded) => {
			if (!inactive) setImages(loaded);
		});
		return () => {
			inactive = true;
		};
	}, [ids]);
	return images;
}

function sizeCanvas(canvas: HTMLCanvasElement, detail = false) {
	const width = canvas.clientWidth;
	const height = canvas.clientHeight;
	if (!width || !height) return null;
	const scale = Math.min(
		window.devicePixelRatio || 1,
		detail ? 2 : 1.5,
		(detail ? 3600 : 1800) / width,
		(detail ? 2800 : 1400) / height,
	);
	const w = Math.round(width * scale);
	const h = Math.round(height * scale);
	if (canvas.width !== w || canvas.height !== h) {
		canvas.width = w;
		canvas.height = h;
	}
	return { width, height, scale };
}

export type { EffectsQuality } from "./lava-renderer";

export function MapCanvas({
	map,
	animate,
	player,
	selected,
	draft,
	showToken,
	effectsQuality = "low",
}: {
	map: StudioMap;
	animate: boolean;
	player: boolean;
	selected: string | null;
	draft: Point[];
	showToken: boolean;
	effectsQuality?: EffectsQuality;
}) {
	const artwork = useRef<HTMLImageElement>(null);
	const lavaLayer = useRef<HTMLDivElement>(null);
	const [lava, setLava] = useState<LavaRenderer | null>(null);
	const ground = useRef<HTMLCanvasElement>(null);
	const overlay = useRef<HTMLCanvasElement>(null);
	const time = useRef(0);
	const background = map.layers.ground ? map.background : undefined;
	const images = useObjectImages(map.props);
	const textures = useImage(textureUrl);
	const showGround = map.layers.ground;
	const { width: cols, height: rows, tiles, grid } = map;
	const lavaEffects = useMemo(
		() =>
			map.effects.filter(
				(effect) =>
					effect.kind === "lava" &&
					effect.layer === "ground" &&
					effect.points.length >= 3 &&
					effect.visible &&
					showGround &&
					(!player || effect.audience === "everyone"),
			),
		[map.effects, player, showGround],
	);
	const animateLavaTexture = Boolean(
		animate && background && lavaEffects.length,
	);

	useEffect(() => {
		const image = artwork.current;
		const host = lavaLayer.current;
		if (
			!animateLavaTexture ||
			!image ||
			image.getAttribute("src") !== background ||
			!host
		)
			return;
		let disposed = false;
		let active: LavaRenderer | undefined;
		function fallBack() {
			const failed = active;
			if (!failed) return;
			active = undefined;
			failed.canvas.removeEventListener("webglcontextlost", fallBack);
			failed.destroy();
			setLava((current) => (current === failed ? null : current));
		}
		void Promise.all([import("./lava-renderer"), image.decode()])
			.then(async ([{ createLavaRenderer }]) => {
				if (disposed) return;
				const renderer = await createLavaRenderer(image, effectsQuality);
				if (disposed) {
					renderer.destroy();
					return;
				}
				active = renderer;
				renderer.canvas.addEventListener("webglcontextlost", fallBack);
				host.appendChild(renderer.canvas);
				setLava(renderer);
			})
			.catch(() => {});
		return () => {
			disposed = true;
			fallBack();
		};
	}, [background, effectsQuality, animateLavaTexture]);

	useEffect(() => {
		const canvas = ground.current;
		const ctx = canvas?.getContext("2d");
		if (!canvas || !ctx) return;
		function draw() {
			if (!canvas || !ctx) return;
			const size = sizeCanvas(canvas, true);
			if (!size) return;
			const { width, height, scale } = size;
			ctx.setTransform(scale, 0, 0, scale, 0, 0);
			ctx.clearRect(0, 0, width, height);
			drawGround(
				ctx,
				{ width: cols, height: rows },
				showGround ? tiles : {},
				width,
				height,
				grid,
				null,
				textures,
				Boolean(background),
			);
		}
		const observer = new ResizeObserver(draw);
		observer.observe(canvas);
		draw();
		return () => observer.disconnect();
	}, [cols, rows, tiles, grid, background, textures, showGround]);

	useEffect(() => {
		const canvas = overlay.current;
		const ctx = canvas?.getContext("2d");
		if (!canvas || !ctx) return;

		const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
		let raf = 0;
		let inView = true;
		let last = 0;
		let phase = 0;
		const interval =
			1000 / (animateLavaTexture && effectsQuality === "low" ? 24 : 30);
		let texturedEffects: ReadonlySet<string> | undefined;
		if (animateLavaTexture && lava?.canvas.isConnected) {
			try {
				texturedEffects = lava.setEffects(lavaEffects);
			} catch {
				lava.canvas.hidden = true;
			}
		}

		function draw() {
			if (!canvas || !ctx) return;
			const size = sizeCanvas(canvas);
			if (!size) return;
			const { width, height, scale } = size;
			let showTexture = Boolean(
				lava?.canvas.isConnected &&
					texturedEffects?.size &&
					!reducedMotion.matches,
			);
			if (lava && showTexture) {
				try {
					lava.draw(width, height, time.current);
				} catch {
					showTexture = false;
					texturedEffects = undefined;
				}
			}
			if (lava) lava.canvas.hidden = !showTexture;
			canvas.dataset.lavaRenderer = showTexture ? "pixi" : "canvas";
			ctx.setTransform(scale, 0, 0, scale, 0, 0);
			paintOverlay(
				ctx,
				{
					effects: map.effects,
					texturedEffects: showTexture ? texturedEffects : undefined,
					layers: map.layers,
					player,
					token: player || showToken ? map.token : null,
					selected,
					draft,
					props: (layer) =>
						drawProps(ctx, map, images, layer, width, height, player, selected),
				},
				width,
				height,
				reducedMotion.matches ? 0 : time.current,
			);
		}
		function tick(now: number) {
			if (now - phase >= interval) {
				time.current += Math.min(60, now - last) / 1000;
				last = now;
				phase = now - ((now - phase) % interval);
				draw();
			}
			raf = requestAnimationFrame(tick);
		}
		function refresh() {
			cancelAnimationFrame(raf);
			last = performance.now();
			phase = last;
			draw();
			if (
				animate &&
				map.effects.some(
					(effect) =>
						effect.visible &&
						map.layers[effect.layer] &&
						(!player || effect.audience === "everyone"),
				) &&
				!reducedMotion.matches &&
				!document.hidden &&
				inView
			) {
				raf = requestAnimationFrame(tick);
			}
		}
		const resize = new ResizeObserver(draw);
		const visibility = new IntersectionObserver(([entry]) => {
			inView = entry.isIntersecting;
			refresh();
		});
		resize.observe(canvas);
		visibility.observe(canvas);
		document.addEventListener("visibilitychange", refresh);
		reducedMotion.addEventListener("change", refresh);
		refresh();
		return () => {
			cancelAnimationFrame(raf);
			resize.disconnect();
			visibility.disconnect();
			document.removeEventListener("visibilitychange", refresh);
			reducedMotion.removeEventListener("change", refresh);
		};
	}, [
		map,
		images,
		animate,
		player,
		selected,
		draft,
		showToken,
		lava,
		lavaEffects,
		animateLavaTexture,
		effectsQuality,
	]);

	return (
		<>
			{background && (
				<img
					ref={artwork}
					className="studio-canvas-layer studio-board-art"
					alt=""
					src={background}
					decoding="async"
					draggable={false}
				/>
			)}
			{animateLavaTexture && (
				<div ref={lavaLayer} className="studio-canvas-layer" />
			)}
			<canvas ref={ground} className="studio-canvas-layer" />
			<canvas ref={overlay} className="studio-canvas-layer" />
		</>
	);
}

export function MapThumbnail({ map }: { map: StudioMap }) {
	const canvas = useRef<HTMLCanvasElement>(null);
	const textures = useImage(textureUrl);
	const images = useObjectImages(map.props);

	useEffect(() => {
		const element = canvas.current;
		const ctx = element?.getContext("2d");
		if (!element || !ctx) return;
		const { width, height } = element;
		drawGround(ctx, map, map.tiles, width, height, false, null, textures);
		drawProps(ctx, map, images, "objects", width, height, false, null);
		drawProps(ctx, map, images, "overhead", width, height, false, null);
	}, [map, textures, images]);

	return <canvas ref={canvas} width={420} height={280} />;
}

export async function exportStaticMap(map: StudioMap) {
	const [background, images, textures] = await Promise.all([
		map.background ? loadImage(map.background) : null,
		loadObjectImages(objectIds(map.props)),
		loadImage(textureUrl),
	]);
	const canvas = document.createElement("canvas");
	const ratio = map.aspectRatio ?? map.width / map.height;
	const sourceWidth =
		background && map.layers.ground ? background.naturalWidth : 0;
	const gridWidth = Math.min(map.width * 64, 2048 * Math.min(1, ratio));
	const widthLimit = 4096 * Math.min(1, ratio);
	const exportWidth = Math.min(widthLimit, Math.max(gridWidth, sourceWidth));
	canvas.width = Math.max(1, Math.round(exportWidth));
	canvas.height = Math.max(1, Math.round(canvas.width / ratio));
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("Canvas indisponível");
	const { width, height } = canvas;
	drawGround(
		ctx,
		map,
		map.layers.ground ? map.tiles : {},
		width,
		height,
		map.grid,
		map.layers.ground ? background : null,
		textures,
	);
	const effects = map.effects.filter(
		(effect) => effect.audience === "everyone",
	);
	const publicMap = {
		...map,
		props: map.props.filter((prop) => prop.audience === "everyone"),
	};
	const props = (layer: Layer) =>
		drawProps(ctx, publicMap, images, layer, width, height, false, null);
	paintOverlay(
		ctx,
		{
			effects,
			layers: map.layers,
			player: false,
			token: null,
			draft: [],
			selected: null,
			props,
		},
		width,
		height,
		0,
		false,
	);
	const blob = await new Promise<Blob>((resolve, reject) =>
		canvas.toBlob(
			(value) =>
				value ? resolve(value) : reject(new Error("Falha ao exportar PNG")),
			"image/png",
		),
	);
	const url = URL.createObjectURL(blob);
	const a = document.createElement("a");
	a.href = url;
	a.download = `${
		map.name
			.trim()
			.replace(/[^\p{L}\p{N} -]/gu, "")
			.replace(/\s+/g, "-") || "mapa"
	}.png`;
	a.click();
	window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
