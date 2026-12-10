import { Minus, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { Button } from "@/components/ui/button";
import { HARBOR_DEPTH, HARBOR_WIDTH, type HarborLayout } from "./harbor-layout";
import { createHarborScene } from "./harbor-scene";

export type HarborView = "angled" | "top";

function openViewport(host: HTMLDivElement, onContextLost: () => void) {
	const renderer = new THREE.WebGLRenderer({
		antialias: true,
		powerPreference: "low-power",
	});
	renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.autoUpdate = false;
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	renderer.toneMappingExposure = 1.16;
	renderer.domElement.className = "block size-full touch-none";
	host.append(renderer.domElement);

	const camera = new THREE.OrthographicCamera(-26, 26, 22, -22, 0.1, 125);
	const controls = new OrbitControls(camera, renderer.domElement);
	controls.enablePan = false;
	controls.minZoom = 0.82;
	controls.maxZoom = 2.2;
	controls.maxPolarAngle = Math.PI / 2.38;
	controls.rotateSpeed = 0.55;
	let current: ReturnType<typeof createHarborScene> | undefined;
	let visible = false;
	let frame: number | undefined;
	let elapsed = 0;
	let previous: number | undefined;
	const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

	function paint() {
		if (!current) return;
		current.animate(elapsed);
		renderer.render(current.scene, camera);
	}

	function tick(time: number) {
		if (previous === undefined) previous = time;
		if (time - previous >= 28) {
			elapsed += Math.min((time - previous) / 1000, 0.1);
			previous = time;
			paint();
		}
		frame = requestAnimationFrame(tick);
	}

	function updateAnimation() {
		if (visible && !document.hidden && !reduceMotion.matches) {
			frame ??= requestAnimationFrame(tick);
		} else if (frame !== undefined) {
			cancelAnimationFrame(frame);
			frame = previous = undefined;
		}
	}

	function resize() {
		const width = host.clientWidth;
		const height = host.clientHeight;
		if (!width || !height) return;
		const ratio = width / height;
		const halfHeight = Math.max(19, 24 / ratio);
		camera.top = halfHeight;
		camera.bottom = -halfHeight;
		camera.right = halfHeight * ratio;
		camera.left = -camera.right;
		camera.updateProjectionMatrix();
		renderer.setSize(width, height, false);
		paint();
	}

	const observer = new ResizeObserver(resize);
	const intersection = new IntersectionObserver(([entry]) => {
		visible = entry.isIntersecting;
		updateAnimation();
	});
	observer.observe(host);
	intersection.observe(host);
	controls.addEventListener("change", paint);
	document.addEventListener("visibilitychange", updateAnimation);
	reduceMotion.addEventListener("change", updateAnimation);
	renderer.domElement.addEventListener("webglcontextlost", onContextLost);
	resize();

	return {
		zoomBy(factor: number) {
			camera.zoom = THREE.MathUtils.clamp(
				camera.zoom * factor,
				controls.minZoom,
				controls.maxZoom,
			);
			camera.updateProjectionMatrix();
			paint();
		},
		setLayout(layout: HarborLayout) {
			current?.dispose();
			current = createHarborScene(layout);
			renderer.shadowMap.needsUpdate = true;
			paint();
		},
		setView(view: HarborView) {
			controls.enableRotate = view === "angled";
			if (view === "top") camera.position.set(0, 45, 0.001);
			else camera.position.set(18, 36, 33);
			controls.target.set(0, 0.25, 0);
			camera.zoom = 1;
			camera.updateProjectionMatrix();
			controls.update();
			paint();
		},
		dispose() {
			observer.disconnect();
			intersection.disconnect();
			if (frame !== undefined) cancelAnimationFrame(frame);
			document.removeEventListener("visibilitychange", updateAnimation);
			reduceMotion.removeEventListener("change", updateAnimation);
			renderer.domElement.removeEventListener(
				"webglcontextlost",
				onContextLost,
			);
			controls.removeEventListener("change", paint);
			controls.dispose();
			current?.dispose();
			renderer.dispose();
			renderer.forceContextLoss();
			renderer.domElement.remove();
		},
	};
}

function HarborPlan({ layout }: { layout: HarborLayout }) {
	const { bridge, banks, houses, boats } = layout;
	return (
		<svg
			viewBox={`${-HARBOR_WIDTH / 2} ${-HARBOR_DEPTH / 2} ${HARBOR_WIDTH} ${HARBOR_DEPTH}`}
			className="size-full"
			role="img"
			aria-label="Planta do cais, com ponte, margens, edifícios e barcos"
		>
			<rect
				x={-HARBOR_WIDTH / 2}
				y={-HARBOR_DEPTH / 2}
				width={HARBOR_WIDTH}
				height={HARBOR_DEPTH}
				className="fill-primary/25"
			/>
			{banks.map(({ left, right }) => (
				<rect
					key={left}
					x={left}
					y={-HARBOR_DEPTH / 2}
					width={right - left}
					height={HARBOR_DEPTH}
					className="fill-muted"
				/>
			))}
			<rect
				x={bridge.left}
				y={bridge.z - bridge.depth / 2}
				width={bridge.right - bridge.left}
				height={bridge.depth}
				className="fill-primary/80"
			/>
			{houses.map(({ x, z, width, depth }) => (
				<rect
					key={`${x},${z}`}
					x={x - width / 2}
					y={z - depth / 2}
					width={width}
					height={depth}
					rx={0.22}
					className="fill-foreground/50"
				/>
			))}
			{boats.map(({ x, z }) => (
				<ellipse
					key={`${x},${z}`}
					cx={x}
					cy={z}
					rx={0.61}
					ry={1.52}
					className="fill-foreground/75"
				/>
			))}
		</svg>
	);
}

export function HarborViewport({
	layout,
	view,
}: {
	layout: HarborLayout;
	view: HarborView;
}) {
	const host = useRef<HTMLDivElement>(null);
	const runtime = useRef<ReturnType<typeof openViewport>>(null);
	const [fallback, setFallback] = useState(false);

	useEffect(() => {
		if (!host.current) return;
		let viewport: ReturnType<typeof openViewport> | undefined;
		try {
			viewport = openViewport(host.current, () => setFallback(true));
		} catch {
			setFallback(true);
			return;
		}
		runtime.current = viewport;
		return () => {
			if (runtime.current === viewport) {
				runtime.current = null;
				viewport.dispose();
			}
		};
	}, []);

	useEffect(() => {
		runtime.current?.setView(view);
	}, [view]);

	useEffect(() => {
		runtime.current?.setLayout(layout);
	}, [layout]);

	useEffect(() => {
		if (fallback) {
			runtime.current?.dispose();
			runtime.current = null;
		}
	}, [fallback]);

	return (
		<div className="relative min-h-[19rem] flex-1 overflow-hidden rounded-xl border border-border/70 bg-background sm:min-h-[26rem]">
			<div
				ref={host}
				role="img"
				aria-label={
					fallback
						? undefined
						: "Maquete do cais com ponte, construções e barcos"
				}
				aria-hidden={fallback || undefined}
				data-harbor-viewport
				className="absolute inset-0"
			/>
			{!fallback && (
				<div className="absolute right-2 top-2 flex gap-1 rounded-xl border border-border/70 bg-card/90 p-1 backdrop-blur-md">
					<Button
						type="button"
						size="icon-touch"
						variant="ghost"
						aria-label="Afastar o mapa"
						onClick={() => runtime.current?.zoomBy(0.83)}
					>
						<Minus />
					</Button>
					<Button
						type="button"
						size="icon-touch"
						variant="ghost"
						aria-label="Aproximar o mapa"
						onClick={() => runtime.current?.zoomBy(1.2)}
					>
						<Plus />
					</Button>
				</div>
			)}
			{fallback && (
				<div className="absolute inset-0 flex flex-col gap-3 p-4">
					<output className="text-sm text-muted-foreground">
						A visualização 3D está indisponível. Você pode continuar explorando
						a planta.
					</output>
					<div className="min-h-0 flex-1">
						<HarborPlan layout={layout} />
					</div>
				</div>
			)}
		</div>
	);
}
