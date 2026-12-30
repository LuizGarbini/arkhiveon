import { Image, type ImageSource } from "expo-image";
import {
	memo,
	type Ref,
	useId,
	useImperativeHandle,
	useMemo,
	useState,
} from "react";
import { PixelRatio, StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
	cancelAnimation,
	Easing,
	type SharedValue,
	useAnimatedReaction,
	useAnimatedStyle,
	useReducedMotion,
	useSharedValue,
	withDecay,
	withSpring,
	withTiming,
} from "react-native-reanimated";
import Svg, { Circle, G, Mask, Path, Rect } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";
import { conditionDef } from "@/lib/vtt/conditions";
import {
	DRAG_BROADCAST_INTERVAL_MS,
	type DragMove,
} from "@/lib/vtt/drag-broadcast";
import type { ExploredRect } from "@/lib/vtt/explored";
import {
	flatHexCenters,
	getFlatHexCorners,
	getPointyHexCorners,
	type Point,
	pointyHexCenters,
	snapToGrid,
	squareGridLines,
} from "@/lib/vtt/grid-math";
import type { VTTFogPath, VTTScene, VTTToken } from "@/lib/vtt/types";
import { facingFromMove, type VisionPoint } from "@/lib/vtt/vision";
import { doorIconCenter, doorIconRadius, type VTTWall } from "@/lib/vtt/walls";
import { Icon } from "./icon";
import { cellOf, type Sight, sceneOrigin, sceneSize } from "./table";
import { color, font, radius } from "./theme";
import { bump, hpTint, tap } from "./ui";

/** Maior lado, em pixels do aparelho, de cada camada desenhada (memória). */
const layerPixels = 2048;
/** A névoa tem borda macia: metade da resolução custa um quarto ao redesenhar. */
const fogPixels = 1024;
const imagePixels = 4096;
/** Tamanho na tela de uma casa ao abrir e no zoom máximo. */
const openCell = 58;
const maxCell = 190;

export interface TokenLook {
	photo: ImageSource | null;
	/** Cor do anel: minha peça, do grupo ou do mestre. */
	tint: string;
	hp: { current: number; max: number } | null;
	movable: boolean;
}

export interface MapControls {
	/** `cells`: quantas casas em volta do ponto precisam caber na tela. */
	focus: (point: Point, cells?: number) => void;
	fit: () => void;
	center: () => Point;
	live: (moves: readonly DragMove[]) => void;
}

interface Drag extends Point {
	id: string;
}

type Live = Record<string, Point>;

interface Hit extends Point {
	id: string;
	kind: "token" | "door";
	r: number;
	movable: boolean;
}

/**
 * O mapa da mesa. Tudo é desenhado em coordenadas da cena, dentro de uma vista
 * que amplia e anda na thread da interface: zoom e arrasto não passam pelo React.
 */
export function TableMap({
	ref,
	scene,
	mapUrl,
	mapTry,
	onMapFail,
	tokens,
	looks,
	doors,
	fog,
	sights,
	explored,
	isGM,
	selectedId,
	turnId,
	reach,
	start,
	frame,
	insets,
	blocked,
	onSelect,
	onDoor,
	onMove,
	onLive,
}: {
	ref: Ref<MapControls>;
	scene: VTTScene;
	mapUrl: string | null;
	/** Muda para buscar a imagem outra vez, sem mexer na câmera. */
	mapTry: number;
	onMapFail: () => void;
	tokens: readonly VTTToken[];
	looks: ReadonlyMap<string, TokenLook>;
	doors: readonly VTTWall[];
	fog: readonly VTTFogPath[];
	sights: readonly Sight[];
	explored: readonly ExploredRect[];
	isGM: boolean;
	selectedId: string | null;
	turnId: string | null;
	/** Casas aonde a peça da vez chega, da mais perto para a mais longe. */
	reach: readonly (readonly Point[])[] | null;
	/** Onde a câmera abre; sem isso, o mapa inteiro. */
	start: Point | null;
	/** Sem `start`, a câmera abre enquadrando estes pontos (as peças à vista). */
	frame: readonly Point[];
	insets: { top: number; bottom: number };
	blocked: (from: Point, to: Point) => boolean;
	onSelect: (id: string | null) => void;
	onDoor: (id: string) => void;
	onMove: (id: string, to: Point, rotation: number | null) => void;
	onLive: (move: DragMove) => void;
}) {
	const { width, height } = sceneSize(scene);
	const cell = cellOf(scene);
	const origin = sceneOrigin(scene);
	const still = useReducedMotion();

	const view = useSharedValue({ width: 0, height: 0 });
	const scale = useSharedValue(1);
	const x = useSharedValue(0);
	const y = useSharedValue(0);
	const [placed, setPlaced] = useState(false);
	// O valor compartilhado só muda no próximo quadro; a conta da câmera usa este.
	const [size] = useState(() => ({
		width: 0,
		height: 0,
		/** Foco pedido antes de o mapa ter tamanho. */
		wish: null as { point: Point; cells?: number } | null,
	}));

	const minScale = (area: { width: number; height: number }) => {
		"worklet";
		return (
			Math.min(
				area.width / width,
				(area.height - insets.top - insets.bottom) / height,
			) * 0.94
		);
	};
	const maxScale = maxCell / cell;

	const glide = (to: { scale: number; x: number; y: number }) => {
		const config = {
			duration: still ? 0 : 520,
			easing: Easing.bezier(0.3, 0, 0.1, 1),
		};
		scale.value = withTiming(to.scale, config);
		x.value = withTiming(to.x, config);
		y.value = withTiming(to.y, config);
	};
	const middle = () => ({
		x: size.width / 2,
		y: (size.height + insets.top - insets.bottom) / 2,
	});
	const around = (point: Point, zoom: number) => ({
		scale: zoom,
		x: middle().x - point.x * zoom,
		y: middle().y - point.y * zoom,
	});
	const whole = () => around({ x: width / 2, y: height / 2 }, minScale(size));
	// As peças com três casas de folga em volta, sem passar do zoom de abrir nem
	// ficar menor que o mapa inteiro.
	const framed = () => {
		const xs = frame.map((point) => point.x);
		const ys = frame.map((point) => point.y);
		const pad = cell * 3;
		const left = Math.max(0, Math.min(...xs) - pad);
		const top = Math.max(0, Math.min(...ys) - pad);
		const boxW = Math.min(width, Math.max(...xs) + pad) - left;
		const boxH = Math.min(height, Math.max(...ys) + pad) - top;
		const zoom = Math.min(
			size.width / boxW,
			(size.height - insets.top - insets.bottom) / boxH,
		);
		return around(
			{ x: left + boxW / 2, y: top + boxH / 2 },
			Math.min(openCell / cell, Math.max(minScale(size), zoom * 0.94)),
		);
	};

	const aim = (point: Point, cells?: number) => {
		if (!cells)
			return around(point, Math.max(scale.value, (openCell / cell) * 0.8));
		const across = (cells * 2 + 1.4) * cell;
		const fit = Math.min(
			size.width / across,
			(size.height - insets.top - insets.bottom) / across,
		);
		return around(point, Math.min(openCell / cell, fit));
	};

	useImperativeHandle(ref, () => ({
		focus: (point, cells) => {
			if (size.width === 0) size.wish = { point, cells };
			else glide(aim(point, cells));
		},
		fit: () => glide(whole()),
		center: () => ({
			x: Math.min(width, Math.max(0, (middle().x - x.value) / scale.value)),
			y: Math.min(height, Math.max(0, (middle().y - y.value) / scale.value)),
		}),
		live: (moves) => {
			const next: Live = {};
			for (const move of moves) next[move.tokenId] = { x: move.x, y: move.y };
			live.value = next;
		},
	}));

	// ── Toques ─────────────────────────────────────────────────────────

	const drag = useSharedValue<Drag | null>(null);
	const live = useSharedValue<Live>({});
	const ghost = useSharedValue({ x: 0, y: 0, on: 0, bad: 0 });
	const from = useSharedValue({ x: 0, y: 0, scale: 1, fx: 0, fy: 0 });
	const [settled, setSettled] = useState({ id: "", count: 0 });
	const [lastSent] = useState(() => ({ at: 0, x: Number.NaN, y: Number.NaN }));

	const byId = useMemo(
		() => new Map(tokens.map((token) => [token.id, token])),
		[tokens],
	);
	const hits = useMemo<Hit[]>(
		() => [
			...tokens.map((token) => ({
				id: token.id,
				kind: "token" as const,
				x: token.x,
				y: token.y,
				r: (token.sizeCells * cell) / 2,
				movable: looks.get(token.id)?.movable ?? false,
			})),
			...doors.map((door) => ({
				id: door.id,
				kind: "door" as const,
				...doorIconCenter(door),
				r: doorIconRadius(cell),
				movable: false,
			})),
		],
		[cell, doors, looks, tokens],
	);

	/** O que está sob o dedo. Alvo mínimo de 44 pontos, mesmo com o mapa longe. */
	const hitAt = (px: number, py: number): Hit | null => {
		"worklet";
		const wx = (px - x.value) / scale.value;
		const wy = (py - y.value) / scale.value;
		let best: Hit | null = null;
		let bestAt = 1;
		for (const hit of hits) {
			const reach = Math.max(hit.r, 22 / scale.value);
			const at = Math.hypot(hit.x - wx, hit.y - wy) / reach;
			if (at <= bestAt) {
				bestAt = at;
				best = hit;
			}
		}
		return best;
	};

	const snapped = (id: string, point: Point): Point => {
		const token = byId.get(id);
		const inside = {
			x: Math.min(width - 1, Math.max(0, point.x)),
			y: Math.min(height - 1, Math.max(0, point.y)),
		};
		return snapToGrid(
			inside,
			scene.gridType,
			scene.gridSize,
			token?.sizeCells ?? 1,
			origin,
		);
	};

	const dragging = (id: string, px: number, py: number) => {
		const token = byId.get(id);
		if (!token) return;
		const to = snapped(id, { x: px, y: py });
		if (to.x !== lastSent.x || to.y !== lastSent.y) {
			if (!Number.isNaN(lastSent.x)) tap();
			lastSent.x = to.x;
			lastSent.y = to.y;
			ghost.value = { ...to, on: 1, bad: blocked(token, to) ? 1 : 0 };
		}
		const now = Date.now();
		if (now - lastSent.at < DRAG_BROADCAST_INTERVAL_MS) return;
		lastSent.at = now;
		onLive({ tokenId: id, x: px, y: py });
	};

	const dropped = (id: string, px: number, py: number, finished: boolean) => {
		lastSent.x = Number.NaN;
		lastSent.y = Number.NaN;
		ghost.value = { ...ghost.value, on: 0 };
		const token = byId.get(id);
		if (!token) return;
		const to = snapped(id, { x: px, y: py });
		const stays = !finished || blocked(token, to);
		const end = stays ? { x: token.x, y: token.y } : to;
		onLive({ tokenId: id, x: end.x, y: end.y });
		setSettled((last) => ({ id, count: last.count + 1 }));
		if (stays) {
			if (finished) bump();
			onMove(id, end, null);
		} else {
			tap();
			onMove(id, end, facingFromMove(token, end));
		}
	};

	const picked = (id: string) => {
		tap();
		// Na própria vez, arrastar é andar: a ficha da peça não cobre o mapa.
		if (id !== turnId) onSelect(id);
	};
	const tapped = (hit: Hit | null) => {
		if (hit) tap();
		if (hit?.kind === "door") onDoor(hit.id);
		else onSelect(hit && hit.id !== selectedId ? hit.id : null);
	};

	const clampX = (value: number, zoom: number) => {
		"worklet";
		const half = view.value.width / 2;
		return Math.min(half, Math.max(half - width * zoom, value));
	};
	const clampY = (value: number, zoom: number) => {
		"worklet";
		const half = view.value.height / 2;
		return Math.min(half, Math.max(half - height * zoom, value));
	};

	const pan = Gesture.Pan()
		.maxPointers(1)
		.minDistance(6)
		.onStart((event) => {
			cancelAnimation(x);
			cancelAnimation(y);
			cancelAnimation(scale);
			const startX = event.x - event.translationX;
			const startY = event.y - event.translationY;
			const hit = hitAt(startX, startY);
			from.value = {
				x: hit?.movable ? hit.x : x.value,
				y: hit?.movable ? hit.y : y.value,
				scale: scale.value,
				fx: 0,
				fy: 0,
			};
			if (hit?.movable) {
				drag.value = { id: hit.id, x: hit.x, y: hit.y };
				scheduleOnRN(picked, hit.id);
			}
		})
		.onUpdate((event) => {
			if (drag.value) {
				const next = {
					id: drag.value.id,
					x: from.value.x + event.translationX / scale.value,
					y: from.value.y + event.translationY / scale.value,
				};
				drag.value = next;
				scheduleOnRN(dragging, next.id, next.x, next.y);
				return;
			}
			x.value = clampX(from.value.x + event.translationX, scale.value);
			y.value = clampY(from.value.y + event.translationY, scale.value);
		})
		.onEnd((event, success) => {
			if (drag.value || !success) return;
			const halfX = view.value.width / 2;
			const halfY = view.value.height / 2;
			x.value = withDecay({
				velocity: event.velocityX,
				clamp: [halfX - width * scale.value, halfX],
			});
			y.value = withDecay({
				velocity: event.velocityY,
				clamp: [halfY - height * scale.value, halfY],
			});
		})
		.onFinalize((_event, success) => {
			const held = drag.value;
			if (!held) return;
			drag.value = null;
			scheduleOnRN(dropped, held.id, held.x, held.y, success);
		});

	const pinch = Gesture.Pinch()
		.onStart((event) => {
			cancelAnimation(x);
			cancelAnimation(y);
			cancelAnimation(scale);
			from.value = {
				x: x.value,
				y: y.value,
				scale: scale.value,
				fx: event.focalX,
				fy: event.focalY,
			};
		})
		.onUpdate((event) => {
			// Ao soltar um dos dedos o centro salta para o outro: ignora.
			if (event.numberOfPointers < 2 || drag.value) return;
			const start = from.value;
			const zoom = Math.min(
				maxScale,
				Math.max(minScale(view.value) * 0.8, start.scale * event.scale),
			);
			const ratio = zoom / start.scale;
			scale.value = zoom;
			x.value = clampX(event.focalX - (start.fx - start.x) * ratio, zoom);
			y.value = clampY(event.focalY - (start.fy - start.y) * ratio, zoom);
		});

	const press = Gesture.Tap()
		.maxDuration(350)
		.onEnd((event, success) => {
			if (success) scheduleOnRN(tapped, hitAt(event.x, event.y));
		});

	const world = useAnimatedStyle(() => ({
		transform: [
			{ translateX: x.value },
			{ translateY: y.value },
			{ scale: scale.value },
		],
	}));
	const target = useAnimatedStyle(() => ({
		opacity: withTiming(ghost.value.on, { duration: 120 }),
		transform: [
			{ translateX: withTiming(ghost.value.x, { duration: 70 }) },
			{ translateY: withTiming(ghost.value.y, { duration: 70 }) },
		],
		borderColor: ghost.value.bad ? color.destructive : color.primary,
		backgroundColor: ghost.value.bad
			? color.destructiveMuted
			: color.primaryMuted,
	}));

	// O mestre vê as peças por cima do véu; para o jogador, a névoa cobre tudo.
	const veil = scene.fogEnabled ? (
		<Fog
			explored={explored}
			exploring={scene.fogExploration && !isGM}
			height={height}
			isGM={isGM}
			paths={fog}
			sights={isGM ? noSights : sights}
			width={width}
		/>
	) : null;

	return (
		<GestureDetector gesture={Gesture.Simultaneous(pan, pinch, press)}>
			<View
				onLayout={({ nativeEvent: { layout } }) => {
					size.width = layout.width;
					size.height = layout.height;
					view.value = { width: layout.width, height: layout.height };
					if (placed) return;
					const first = size.wish
						? aim(size.wish.point, size.wish.cells)
						: start
							? around(start, Math.max(openCell / cell, minScale(size)))
							: frame.length > 0
								? framed()
								: whole();
					scale.value = first.scale;
					x.value = first.x;
					y.value = first.y;
					setPlaced(true);
				}}
				style={styles.window}
			>
				<Animated.View
					style={[
						styles.world,
						{ width, height, opacity: placed ? 1 : 0 },
						world,
					]}
				>
					<MapImage
						key={mapTry}
						height={height}
						onFail={onMapFail}
						url={mapUrl}
						width={width}
					/>
					{reach ? <ReachArea cell={cell} rings={reach} /> : null}
					<Grid scene={scene} />
					{isGM ? veil : null}
					<Animated.View
						pointerEvents="none"
						style={[
							styles.target,
							{
								width: cell,
								height: cell,
								left: -cell / 2,
								top: -cell / 2,
								borderWidth: Math.max(2, cell / 24),
								borderRadius: cell * 0.16,
							},
							target,
						]}
					/>
					{tokens.map((token) => (
						<TokenView
							key={token.id}
							cell={cell}
							drag={drag}
							live={live}
							look={looks.get(token.id)}
							onSelect={onSelect}
							selected={token.id === selectedId}
							settled={settled.id === token.id ? settled.count : 0}
							token={token}
							turn={token.id === turnId}
						/>
					))}
					{isGM ? null : veil}
					{doors.map((door) => (
						<Door key={door.id} cell={cell} door={door} onPress={onDoor} />
					))}
				</Animated.View>
			</View>
		</GestureDetector>
	);
}

const noSights: Sight[] = [];

/** A onda passa forte e assenta clara, para o mapa continuar legível. */
const wave = {
	from: { opacity: 0 },
	"45%": { opacity: 0.62 },
	to: { opacity: 0.36 },
};

/**
 * Até onde a peça da vez anda. Acende em ondas a partir dela, então a própria
 * animação mostra o alcance.
 */
const ReachArea = memo(function ReachArea({
	rings,
	cell,
}: {
	rings: readonly (readonly Point[])[];
	cell: number;
}) {
	const still = useReducedMotion();
	const gap = cell * 0.025;
	return (
		<View pointerEvents="none" style={styles.layer}>
			{rings.map((ring, index) => (
				<Animated.View
					// biome-ignore lint/suspicious/noArrayIndexKey: a posição é a distância.
					key={index}
					style={[
						styles.layer,
						styles.ring,
						!still && {
							animationName: wave,
							animationDuration: 420,
							animationDelay: 380 + index * 55,
							animationFillMode: "backwards",
							animationTimingFunction: "ease-out",
						},
					]}
				>
					{ring.map((center) => (
						<View
							key={`${center.x},${center.y}`}
							style={[
								styles.step,
								{
									left: center.x - cell / 2 + gap,
									top: center.y - cell / 2 + gap,
									width: cell - gap * 2,
									height: cell - gap * 2,
								},
							]}
						/>
					))}
				</Animated.View>
			))}
		</View>
	);
});

/**
 * Camada do tamanho da cena, desenhada menor e ampliada: um mapa de 4000 pontos
 * em tela 3x ocuparia meio gigabyte.
 */
/** "Thorgar Barbaferro" vira "Thorgar"; "O Corvo Branco" vira "O Corvo". */
function shortName(name: string) {
	const words = name.trim().split(/\s+/);
	return words[0].length > 2 ? words[0] : words.slice(0, 2).join(" ");
}

function layer(width: number, height: number, pixels: number) {
	const fit = Math.min(
		1,
		pixels / PixelRatio.get() / Math.max(width, height, 1),
	);
	return {
		width: width * fit,
		height: height * fit,
		transformOrigin: "0 0",
		transform: [{ scale: 1 / fit }],
	};
}

const MapImage = memo(function MapImage({
	url,
	onFail,
	width,
	height,
}: {
	url: string | null;
	onFail: () => void;
	width: number;
	height: number;
}) {
	return (
		<View style={[styles.ground, { width, height }]}>
			{url ? (
				<Image
					accessible={false}
					contentFit="fill"
					onError={onFail}
					source={{ uri: url }}
					style={[styles.layer, layer(width, height, imagePixels)]}
					transition={220}
				/>
			) : null}
		</View>
	);
});

/** Linhas retas são vistas simples, que continuam nítidas em qualquer zoom. */
const Grid = memo(function Grid({ scene }: { scene: VTTScene }) {
	const { width, height } = sceneSize(scene);
	const cell = cellOf(scene);
	const line = Math.max(1, cell / 64);
	const tint = { backgroundColor: scene.gridColor, opacity: scene.gridOpacity };
	const origin = sceneOrigin(scene);
	const hex = useMemo(() => {
		if (scene.gridType === "hex_pointy" || scene.gridType === "hex_flat") {
			const pointy = scene.gridType === "hex_pointy";
			const centers = (pointy ? pointyHexCenters : flatHexCenters)(
				width,
				height,
				cell,
				{ x: scene.gridOffsetX || 0, y: scene.gridOffsetY || 0 },
			);
			const corners = pointy ? getPointyHexCorners : getFlatHexCorners;
			return centers
				.map((center) => polygonPath(corners(center.x, center.y, cell / 2)))
				.join("");
		}
		return "";
	}, [
		cell,
		height,
		scene.gridOffsetX,
		scene.gridOffsetY,
		scene.gridType,
		width,
	]);
	if (scene.gridType === "none" || !(scene.gridOpacity > 0)) return null;
	if (hex)
		return (
			<View pointerEvents="none" style={styles.layer}>
				<Svg
					style={layer(width, height, layerPixels)}
					viewBox={`0 0 ${width} ${height}`}
				>
					<Path
						d={hex}
						fill="none"
						opacity={scene.gridOpacity}
						stroke={scene.gridColor}
						strokeWidth={line}
					/>
				</Svg>
			</View>
		);
	const { xs, ys } = squareGridLines(width, height, cell, origin);
	return (
		<View pointerEvents="none" style={[styles.layer, { width, height }]}>
			{xs.map((at) => (
				<View
					key={`x${at}`}
					style={[
						styles.line,
						tint,
						{ left: at - line / 2, width: line, height },
					]}
				/>
			))}
			{ys.map((at) => (
				<View
					key={`y${at}`}
					style={[
						styles.line,
						tint,
						{ top: at - line / 2, height: line, width },
					]}
				/>
			))}
		</View>
	);
});

const polygonPath = (points: readonly VisionPoint[]) =>
	points.length < 3
		? ""
		: `M${points.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join("L")}Z`;

/**
 * Névoa. A máscara diz quanto dela aparece em cada ponto: branco cobre tudo,
 * cinza é o que o grupo já viu (meia-luz) e preto é o que se enxerga agora.
 */
const Fog = memo(function Fog({
	width,
	height,
	paths,
	sights,
	explored,
	exploring,
	isGM,
}: {
	width: number;
	height: number;
	paths: readonly VTTFogPath[];
	sights: readonly Sight[];
	explored: readonly ExploredRect[];
	exploring: boolean;
	isGM: boolean;
}) {
	const open = exploring ? "rgb(140,140,140)" : "black";
	const memory = explored
		.map((r) => `M${r.x} ${r.y}h${r.w}v${r.h}h${-r.w}Z`)
		.join("");
	const seen = sights.flatMap((sight) => sight.polygons).map(polygonPath);
	const id = `nevoa${useId().replace(/\W/g, "")}`;
	return (
		<View pointerEvents="none" style={styles.layer}>
			<Svg
				style={layer(width, height, fogPixels)}
				viewBox={`0 0 ${width} ${height}`}
			>
				<Mask
					height={height}
					id={id}
					maskUnits="userSpaceOnUse"
					width={width}
					x={0}
					y={0}
				>
					<Rect fill="white" height={height} width={width} />
					{paths.map((path) => (
						<FogShape
							key={path.id}
							path={path}
							tint={path.mode === "hide" ? "white" : open}
						/>
					))}
					<Path d={memory} fill={open} />
					{seen.map((d, index) => (
						// biome-ignore lint/suspicious/noArrayIndexKey: polígonos sem identidade própria.
						<Path key={index} d={d} fill="black" />
					))}
				</Mask>
				<Rect
					fill={isGM ? "#10131c" : "#090a0f"}
					fillOpacity={isGM ? 0.6 : 1}
					height={height}
					mask={`url(#${id})`}
					width={width}
				/>
			</Svg>
		</View>
	);
});

function FogShape({ path, tint }: { path: VTTFogPath; tint: string }) {
	if (path.type === "rect")
		return (
			<Rect
				fill={tint}
				height={path.height ?? 0}
				width={path.width ?? 0}
				x={path.x ?? 0}
				y={path.y ?? 0}
			/>
		);
	if (path.type === "circle")
		return (
			<Circle
				cx={path.x ?? 0}
				cy={path.y ?? 0}
				fill={tint}
				r={path.radius ?? 0}
			/>
		);
	const points = path.points ?? [];
	const [first] = points;
	if (!first) return null;
	if (path.type === "polygon")
		return <Path d={polygonPath(points)} fill={tint} />;
	const r = path.brushRadius ?? 40;
	return (
		<G>
			<Circle cx={first.x} cy={first.y} fill={tint} r={r} />
			{points.length > 1 ? (
				<Path
					d={`M${points.map((p) => `${p.x} ${p.y}`).join("L")}`}
					fill="none"
					stroke={tint}
					strokeLinecap="round"
					strokeLinejoin="round"
					strokeWidth={r * 2}
				/>
			) : null}
		</G>
	);
}

/** Peça desenhada no dobro do tamanho e reduzida, para o nome ficar nítido. */
const sharp = 2;

const TokenView = memo(function TokenView({
	token,
	look,
	cell,
	drag,
	live,
	selected,
	turn,
	settled,
	onSelect,
}: {
	token: VTTToken;
	look: TokenLook | undefined;
	cell: number;
	drag: SharedValue<Drag | null>;
	live: SharedValue<Live>;
	selected: boolean;
	turn: boolean;
	/** Muda a cada soltura: a peça volta para a casa, mesmo sem ter andado. */
	settled: number;
	onSelect: (id: string) => void;
}) {
	const { id } = token;
	const tx = useSharedValue(token.x);
	const ty = useSharedValue(token.y);
	const lift = useSharedValue(0);

	useAnimatedReaction(
		() => ({ x: token.x, y: token.y, settled }),
		(next, last) => {
			if (!last || drag.value?.id === id) return;
			tx.value = withTiming(next.x, { duration: 200 });
			ty.value = withTiming(next.y, { duration: 200 });
		},
		[token.x, token.y, settled],
	);
	useAnimatedReaction(
		() => (drag.value?.id === id ? drag.value : null),
		(held, last) => {
			if (held) {
				tx.value = held.x;
				ty.value = held.y;
			}
			if (Boolean(held) !== Boolean(last))
				lift.value = withSpring(held ? 1 : 0, { damping: 16, stiffness: 260 });
		},
	);
	useAnimatedReaction(
		() => live.value[id],
		(point) => {
			if (!point || drag.value?.id === id) return;
			tx.value = withTiming(point.x, { duration: 110 });
			ty.value = withTiming(point.y, { duration: 110 });
		},
	);

	const place = useAnimatedStyle(() => ({
		zIndex: lift.value > 0.01 ? 2 : 0,
		transform: [
			{ translateX: tx.value },
			{ translateY: ty.value },
			{ scale: (1 + lift.value * 0.22) / sharp },
		],
	}));

	const size = token.sizeCells * cell * 0.92 * sharp;
	const ring = Math.max(4, size * 0.045);
	const tint = look?.tint ?? color.mutedForeground;
	const unit = cell * sharp;
	const dots = token.conditions.slice(0, 4);
	const hp = look?.hp;
	return (
		<Animated.View
			accessibilityLabel={`${token.name}${token.isHidden ? ", oculto" : ""}${hp ? `, ${hp.current} de ${hp.max} pontos de vida` : ""}`}
			accessibilityRole="button"
			accessibilityState={{ selected }}
			accessible
			onAccessibilityTap={() => onSelect(id)}
			pointerEvents="none"
			style={[
				styles.token,
				{
					width: size,
					height: size,
					left: -size / 2,
					top: -size / 2,
					opacity: token.isHidden ? 0.5 : token.layer === "gm" ? 0.6 : 1,
				},
				place,
			]}
		>
			{selected || turn ? (
				<View
					style={[
						styles.halo,
						{
							inset: -ring * 1.6,
							borderWidth: ring,
							borderRadius: size,
							borderColor: turn ? color.foreground : color.primary,
						},
					]}
				/>
			) : null}
			<View
				style={[
					styles.heading,
					{ transform: [{ rotate: `${token.rotation || 0}deg` }] },
				]}
			>
				<View
					style={{
						width: 0,
						height: 0,
						marginTop: -ring * 3.1,
						borderLeftWidth: ring * 2.2,
						borderRightWidth: ring * 2.2,
						borderBottomWidth: ring * 3,
						borderLeftColor: "transparent",
						borderRightColor: "transparent",
						borderBottomColor: tint,
					}}
				/>
			</View>
			<View
				style={[
					styles.face,
					{ borderRadius: size / 2, borderWidth: ring, borderColor: tint },
				]}
			>
				{look?.photo ? (
					<Image
						accessible={false}
						contentFit="cover"
						contentPosition="top"
						source={look.photo}
						style={styles.fill}
						transition={120}
					/>
				) : (
					<Text
						allowFontScaling={false}
						style={[styles.initial, { fontSize: size * 0.42 }]}
					>
						{token.name
							.trim()
							.replace(/^(o|a|os|as)\s+/i, "")[0]
							?.toUpperCase() ?? "?"}
					</Text>
				)}
			</View>
			<View style={[styles.below, { top: size - unit * 0.12 }]}>
				{dots.length > 0 ? (
					<View style={styles.dots}>
						{dots.map((condition) => (
							<View
								key={condition}
								style={{
									width: unit * 0.15,
									height: unit * 0.15,
									borderRadius: unit,
									borderWidth: unit * 0.02,
									borderColor: color.background,
									backgroundColor: `#${conditionDef(condition)
										.hex.toString(16)
										.padStart(6, "0")}`,
								}}
							/>
						))}
					</View>
				) : null}
				{hp && hp.max > 0 ? (
					<View
						style={[
							styles.bar,
							{ width: size * 0.8, height: unit * 0.11, borderRadius: unit },
						]}
					>
						<View
							style={{
								height: "100%",
								width: `${Math.min(1, Math.max(0, hp.current / hp.max)) * 100}%`,
								backgroundColor: hpTint(hp.current, hp.max),
							}}
						/>
					</View>
				) : null}
				<Text
					allowFontScaling={false}
					numberOfLines={1}
					style={[
						styles.name,
						{
							fontSize: unit * 0.17,
							lineHeight: unit * 0.24,
							paddingHorizontal: unit * 0.08,
							borderRadius: unit * 0.08,
							maxWidth: size * 1.06,
						},
					]}
				>
					{shortName(token.name)}
				</Text>
			</View>
			{token.isHidden ? (
				<View style={[styles.hidden, { borderRadius: unit }]}>
					<Icon color={color.foreground} name="eye-off" size={unit * 0.24} />
				</View>
			) : null}
		</Animated.View>
	);
});

const Door = memo(function Door({
	door,
	cell,
	onPress,
}: {
	door: VTTWall;
	cell: number;
	onPress: (id: string) => void;
}) {
	const size = doorIconRadius(cell) * 2 * sharp;
	const at = doorIconCenter(door);
	const name = door.kind === "window" ? "Janela" : "Porta";
	const tint = door.isOpen ? color.success : color.warning;
	return (
		<View
			accessibilityLabel={`${name} ${door.isOpen ? "aberta" : "fechada"}`}
			accessibilityRole="button"
			accessible
			onAccessibilityTap={() => onPress(door.id)}
			pointerEvents="none"
			style={[
				styles.door,
				{
					width: size,
					height: size,
					left: at.x - size / 2,
					top: at.y - size / 2,
					borderRadius: size,
					borderWidth: size * 0.05,
					borderColor: tint,
					transform: [{ scale: 1 / sharp }],
				},
			]}
		>
			<Svg height={size * 0.6} viewBox="0 0 24 24" width={size * 0.6}>
				{door.kind === "window" ? (
					<Path
						d={
							door.isOpen
								? "M5 4h14v16H5zM5 4l5 3v10l-5 3M19 4l-5 3v10l5 3"
								: "M5 4h14v16H5zM12 4v16M5 12h14"
						}
						fill="none"
						stroke={tint}
						strokeLinejoin="round"
						strokeWidth={2}
					/>
				) : (
					<Path
						d={
							door.isOpen
								? "M3 21h18M6 21V3h12v18M6 3l7 3v18l-7-3M10.5 13v1"
								: "M3 21h18M6 21V3h12v18M14.5 12v1"
						}
						fill="none"
						stroke={tint}
						strokeLinecap="round"
						strokeLinejoin="round"
						strokeWidth={2}
					/>
				)}
			</Svg>
		</View>
	);
});

const styles = StyleSheet.create({
	window: {
		flex: 1,
		overflow: "hidden",
		backgroundColor: "hsl(253, 20%, 3%)",
	},
	world: {
		position: "absolute",
		left: 0,
		top: 0,
		transformOrigin: [0, 0, 0],
	},
	layer: { position: "absolute", left: 0, top: 0 },
	ground: { position: "absolute", backgroundColor: color.card },
	line: { position: "absolute" },
	ring: { opacity: 0.36 },
	step: { position: "absolute", backgroundColor: color.primary },
	fill: { width: "100%", height: "100%" },
	target: { position: "absolute" },
	token: { position: "absolute", alignItems: "center" },
	halo: { position: "absolute" },
	heading: {
		position: "absolute",
		width: "100%",
		height: "100%",
		alignItems: "center",
	},
	face: {
		width: "100%",
		height: "100%",
		overflow: "hidden",
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: color.muted,
	},
	initial: { color: color.foreground, fontFamily: font.display },
	bar: {
		borderWidth: 2,
		borderColor: "hsla(253, 30%, 3%, 0.85)",
		overflow: "hidden",
		backgroundColor: "hsla(253, 30%, 3%, 0.85)",
	},
	below: { position: "absolute", alignItems: "center", gap: 2 },
	dots: { flexDirection: "row", gap: 2 },
	name: {
		overflow: "hidden",
		textAlign: "center",
		color: color.foreground,
		fontFamily: font.semibold,
		backgroundColor: "hsla(253, 30%, 3%, 0.72)",
	},
	hidden: {
		position: "absolute",
		right: 0,
		top: 0,
		padding: 6,
		borderRadius: radius.pill,
		backgroundColor: color.background,
	},
	door: {
		position: "absolute",
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: "hsla(253, 25%, 7%, 0.92)",
	},
});
