import { useEffect, useMemo, useRef, useState } from "react";
import { visibilityPolygon } from "@/lib/vtt/vision";
import { blocksSight } from "@/lib/vtt/walls";
import { drawGround, drawProps } from "./map-painter";
import {
	type Layer,
	PLAYER_SIGHT,
	type Point,
	paintOverlay,
} from "./scene-preview";
import { objectArt } from "./studio-assets";
import { studioMapWalls } from "./studio-campaign-geometry";
import { buildTerrainFinish } from "./studio-finish";
import { type FloorInlay, studioFloorInlays } from "./studio-floor-inlays";
import {
	hasStudioInteriorFootprint,
	type MapProp,
	type StudioMap,
} from "./studio-model";
import { paintTerrainWater } from "./terrain-finish-painter";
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

function interiorLanternMask(map: StudioMap) {
	if (typeof Path2D === "undefined" || !hasStudioInteriorFootprint(map))
		return undefined;
	const path = new Path2D();
	for (const key of Object.keys(map.tiles)) {
		const [col, row] = key.split(",").map(Number);
		path.rect(col, row, 1, 1);
	}
	return { path, cols: map.width, rows: map.height };
}

/** Casas quadradas, com a mesma altura do mapa, mantêm o círculo redondo. */
export function playerSight(map: StudioMap): Point[] {
	const ratio = map.aspectRatio ?? map.width / map.height;
	const height = 1000;
	const width = height * ratio;
	const walls = studioMapWalls(map, width, height).filter((wall) =>
		blocksSight({ kind: wall.kind, isOpen: Boolean(wall.isOpen) }),
	);
	if (!walls.length) return [];
	return visibilityPolygon(
		{ x: map.token.x * width, y: map.token.y * height },
		height * PLAYER_SIGHT,
		walls,
	).map(({ x, y }) => ({ x: x / width, y: y / height }));
}

export function MapCanvas({
	map,
	animate,
	player,
	selected,
	draft,
	showToken,
}: {
	map: StudioMap;
	animate: boolean;
	player: boolean;
	selected: string | null;
	draft: Point[];
	showToken: boolean;
}) {
	const ground = useRef<HTMLCanvasElement>(null);
	const overlay = useRef<HTMLCanvasElement>(null);
	const time = useRef(0);
	const background = map.layers.ground ? map.background : undefined;
	const images = useObjectImages(map.props);
	const textures = useImage(textureUrl);
	const showGround = map.layers.ground;
	const { width: cols, height: rows, tiles, grid, finish, roomLabels } = map;
	const inlays = useMemo(
		() =>
			studioFloorInlays({
				width: cols,
				height: rows,
				tiles,
				roomLabels,
				finish,
				background,
				layers: { ground: showGround },
			}),
		[cols, rows, tiles, roomLabels, finish, background, showGround],
	);
	const terrain = useMemo(
		() =>
			finish && showGround
				? buildTerrainFinish({ width: cols, height: rows, tiles }, finish)
				: undefined,
		[cols, rows, tiles, finish, showGround],
	);

	const lanternMask = useMemo(() => interiorLanternMask(map), [map]);
	const sight = useMemo(
		() => (player ? playerSight(map) : undefined),
		[map, player],
	);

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
				terrain,
				inlays,
			);
		}
		const observer = new ResizeObserver(draw);
		observer.observe(canvas);
		draw();
		return () => observer.disconnect();
	}, [
		cols,
		rows,
		tiles,
		grid,
		background,
		textures,
		showGround,
		terrain,
		inlays,
	]);

	useEffect(() => {
		const canvas = overlay.current;
		const ctx = canvas?.getContext("2d");
		if (!canvas || !ctx) return;

		const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
		let raf = 0;
		let inView = true;
		let last = 0;

		function draw() {
			if (!canvas || !ctx) return;
			const size = sizeCanvas(canvas);
			if (!size) return;
			const { width, height, scale } = size;
			ctx.setTransform(scale, 0, 0, scale, 0, 0);
			paintOverlay(
				ctx,
				{
					effects: map.effects,
					mapGrid: map,
					sight,
					lanternMask,
					layers: map.layers,
					player,
					token: player || showToken ? map.token : null,
					selected,
					draft,
					paintGround:
						terrain &&
						!map.effects.some(
							(effect) =>
								effect.kind === "water" &&
								effect.visible &&
								(!player || effect.audience === "everyone"),
						)
							? () =>
									paintTerrainWater(
										ctx,
										terrain,
										cols,
										rows,
										width,
										height,
										reducedMotion.matches ? 0 : time.current,
									)
							: undefined,
					props: (layer) =>
						drawProps(ctx, map, images, layer, width, height, player, selected),
				},
				width,
				height,
				reducedMotion.matches ? 0 : time.current,
			);
		}
		function tick(now: number) {
			if (now - last >= 1000 / 30) {
				time.current += Math.min(60, now - last) / 1000;
				last = now;
				draw();
			}
			raf = requestAnimationFrame(tick);
		}
		function refresh() {
			cancelAnimationFrame(raf);
			last = performance.now();
			draw();
			if (
				animate &&
				((terrain && terrain.water.length > 0) ||
					map.effects.some(
						(effect) =>
							effect.visible &&
							map.layers[effect.layer] &&
							(!player || effect.audience === "everyone"),
					)) &&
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
		terrain,
		lanternMask,
		sight,
		cols,
		rows,
	]);

	return (
		<>
			{background && (
				<img
					className="studio-canvas-layer studio-board-art"
					alt=""
					src={background}
					decoding="async"
					draggable={false}
				/>
			)}
			<canvas ref={ground} className="studio-canvas-layer" />
			<canvas ref={overlay} className="studio-canvas-layer" />
		</>
	);
}

export function MapThumbnail({
	map,
	detailed = false,
}: {
	map: StudioMap;
	detailed?: boolean;
}) {
	const scale = detailed ? Math.min(560 / map.width, 360 / map.height) : 1;
	const canvas = useRef<HTMLCanvasElement>(null);
	const textures = useImage(textureUrl);
	const images = useObjectImages(map.props);

	useEffect(() => {
		const element = canvas.current;
		const ctx = element?.getContext("2d");
		if (!element || !ctx) return;
		const { width, height } = element;
		const terrain =
			map.finish && map.layers.ground
				? buildTerrainFinish(map, map.finish)
				: undefined;
		drawGround(
			ctx,
			map,
			map.layers.ground ? map.tiles : {},
			width,
			height,
			false,
			null,
			textures,
			false,
			terrain,
			studioFloorInlays(map),
		);
		if (detailed) {
			paintOverlay(
				ctx,
				{
					effects: map.effects,
					mapGrid: map,
					lanternMask: interiorLanternMask(map),
					layers: map.layers,
					player: false,
					token: null,
					draft: [],
					selected: null,
					props: (layer) =>
						drawProps(ctx, map, images, layer, width, height, false, null),
				},
				width,
				height,
				0,
				false,
			);
		} else {
			drawProps(ctx, map, images, "objects", width, height, false, null);
			drawProps(ctx, map, images, "overhead", width, height, false, null);
		}
	}, [map, textures, images, detailed]);

	return (
		<canvas
			ref={canvas}
			width={detailed ? Math.round(map.width * scale) : 420}
			height={detailed ? Math.round(map.height * scale) : 280}
			className={
				detailed
					? "block max-h-[min(43dvh,22rem)] max-w-full object-contain"
					: undefined
			}
		/>
	);
}

export async function renderStaticMap(
	map: StudioMap,
	{
		transparentBackground = false,
		inlays = studioFloorInlays(map),
		signal,
	}: {
		transparentBackground?: boolean;
		signal?: AbortSignal;
		inlays?: readonly FloorInlay[];
	} = {},
) {
	signal?.throwIfAborted();
	const publicProps = map.props.filter(
		(prop) =>
			prop.audience === "everyone" && prop.visible && map.layers[prop.layer],
	);
	const [background, images, textures] = await Promise.all([
		map.background ? loadImage(map.background) : null,
		loadObjectImages(objectIds(publicProps)),
		loadImage(textureUrl),
	]);
	signal?.throwIfAborted();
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
	const terrain =
		map.finish && map.layers.ground
			? buildTerrainFinish(map, map.finish)
			: undefined;
	drawGround(
		ctx,
		map,
		map.layers.ground ? map.tiles : {},
		width,
		height,
		map.grid,
		map.layers.ground ? background : null,
		textures,
		transparentBackground,
		terrain,
		inlays,
	);
	const effects = map.effects.filter(
		(effect) => effect.audience === "everyone",
	);
	const publicMap = {
		...map,
		props: publicProps,
	};
	const props = (layer: Layer) =>
		drawProps(ctx, publicMap, images, layer, width, height, false, null);
	paintOverlay(
		ctx,
		{
			effects,
			mapGrid: map,
			lanternMask: interiorLanternMask(map),
			paintGround:
				terrain &&
				!effects.some((effect) => effect.kind === "water" && effect.visible)
					? () =>
							paintTerrainWater(
								ctx,
								terrain,
								map.width,
								map.height,
								width,
								height,
								0,
							)
					: undefined,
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
	return canvas;
}

export async function exportStaticMap(map: StudioMap) {
	const canvas = await renderStaticMap(map);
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
