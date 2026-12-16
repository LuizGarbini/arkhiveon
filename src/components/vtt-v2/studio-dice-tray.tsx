import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import * as THREE from "three";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { stage } from "@/lib/vtt/stage";
import { dicePlaybackMs, type TrayDie } from "./studio-dice-model";
import type { TrayTrajectory } from "./studio-dice-physics";
import {
	diceGeometry,
	diceLabels,
	diceRadius,
	diceViewportBounds,
	physicalFaces,
} from "./studio-dice-shape";
import {
	type DiceWorkerCache,
	simulateDiceInWorker,
} from "./studio-dice-worker-client";

const PARKED_DICE_PX = 56;
const PARK_MS = 200;
const RESULT_HOLD_MS = 2200;
const RETURN_RESULT_HOLD_MS = 4000;
const QUEUED_RESULT_HOLD_MS = 900;
const QUEUED_PREPARATION_MS = 1100;
const QUEUED_ROLL_MS = 1450;

const materials = [
	{ body: "hsl(269, 49%, 31%)", edge: "hsl(275, 75%, 71%)" },
	{ body: "hsl(196, 48%, 24%)", edge: "hsl(180, 59%, 63%)" },
	{ body: "hsl(21, 50%, 28%)", edge: "hsl(36, 79%, 60%)" },
];

function faceTexture(label: string) {
	const image = document.createElement("canvas");
	image.width = image.height = 128;
	const context = image.getContext("2d");
	if (context) {
		context.font = "700 74px system-ui, sans-serif";
		context.textBaseline = "middle";
		context.textAlign = "center";
		context.fillStyle = "white";
		context.shadowColor = "rgba(0, 0, 0, 0.7)";
		context.shadowBlur = 7;
		context.fillText(label, 64, 65, 106);
		if (label === "6" || label === "9") {
			context.fillRect(53, 97, 22, 3);
		}
	}
	const texture = new THREE.CanvasTexture(image);
	texture.colorSpace = THREE.SRGBColorSpace;
	return texture;
}

function mountTray(
	host: HTMLDivElement,
	dice: readonly TrayDie[],
	trajectory: TrayTrajectory,
	{ halfLength, halfWidth, portrait }: ReturnType<typeof diceViewportBounds>,
	onSettle: () => void,
	rolledAt?: number,
	dock?: () => DOMRect | undefined,
) {
	const renderer = new THREE.WebGLRenderer({
		alpha: true,
		antialias: true,
		powerPreference: "low-power",
	});
	renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
	renderer.shadowMap.enabled = true;
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	renderer.toneMappingExposure = 1.28;
	renderer.domElement.className = "block size-full";
	host.append(renderer.domElement);
	const scene = new THREE.Scene();
	const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 70);
	const screenUp = portrait
		? new THREE.Vector3(1, 0, 0)
		: new THREE.Vector3(0, 0, -1);
	camera.up.copy(screenUp);
	camera.position.set(0, 13, 0);
	camera.lookAt(0, 0, 0);
	const key = new THREE.DirectionalLight("hsl(35, 66%, 89%)", 3.35);
	key.position.set(-4.5, 9, -3);
	key.castShadow = true;
	key.shadow.mapSize.set(1024, 1024);
	key.shadow.camera.left = key.shadow.camera.bottom = -halfLength - 3;
	key.shadow.camera.right = key.shadow.camera.top = halfLength + 3;
	key.shadow.normalBias = 0.025;
	key.shadow.bias = -0.0001;
	const fill = new THREE.DirectionalLight("hsl(259, 72%, 73%)", 1.7);
	fill.position.set(4, 4, 6.2);
	scene.add(
		key,
		fill,
		new THREE.HemisphereLight("hsl(240, 42%, 88%)", "hsl(258, 36%, 19%)", 1.6),
	);

	const groundGeometry = new THREE.PlaneGeometry(halfLength * 2, halfWidth * 2);
	groundGeometry.rotateX(-Math.PI / 2);
	const shadow = new THREE.ShadowMaterial({ opacity: 0.55, depthWrite: false });
	const ground = new THREE.Mesh(groundGeometry, shadow);
	ground.receiveShadow = true;
	scene.add(ground);

	const labelGeometry = new THREE.PlaneGeometry(1, 1);
	const labelMaterials = new Map<string, THREE.MeshBasicMaterial>();
	function faceInk(label: string) {
		const existing = labelMaterials.get(label);
		if (existing) return existing;
		const ink = new THREE.MeshBasicMaterial({
			map: faceTexture(label),
			transparent: true,
			depthWrite: false,
			toneMapped: false,
		});
		labelMaterials.set(label, ink);
		return ink;
	}

	const radius = diceRadius(dice.length);
	const assets: { dispose: () => void }[] = [];
	const finalFrame = trajectory.frames[trajectory.frames.length - 1];
	const meshes = dice.map((die, index) => {
		const geometry = diceGeometry(die.sides, radius);
		const edges = new THREE.EdgesGeometry(geometry, 8);
		const palette = materials[index % materials.length];
		const body = new THREE.MeshPhysicalMaterial({
			color: palette.body,
			roughness: 0.26,
			metalness: 0.18,
			clearcoat: 0.65,
			clearcoatRoughness: 0.26,
			flatShading: true,
		});
		const edge = new THREE.LineBasicMaterial({
			color: palette.edge,
			transparent: true,
			opacity: 0.62,
		});
		assets.push(geometry, edges, body, edge);
		const mesh = new THREE.Mesh(geometry, body);
		mesh.castShadow = true;
		mesh.receiveShadow = true;
		mesh.add(new THREE.LineSegments(edges, edge));
		const landed = trajectory.faces[index].index;
		const labels = diceLabels(die, landed);
		const rotation = finalFrame[index].rotation;
		const inverse = new THREE.Quaternion(
			rotation.x,
			rotation.y,
			rotation.z,
			rotation.w,
		).invert();
		const faces = physicalFaces(geometry);
		function placeNumber(
			label: string,
			center: THREE.Vector3,
			normal: THREE.Vector3,
			up: THREE.Vector3,
			size: number,
		) {
			const plane = new THREE.Mesh(labelGeometry, faceInk(label));
			plane.position.copy(center).addScaledVector(normal, 0.006);
			up.projectOnPlane(normal).normalize();
			if (up.lengthSq() < 0.1) up.set(0, 0, -1);
			const right = new THREE.Vector3().crossVectors(up, normal).normalize();
			plane.quaternion.setFromRotationMatrix(
				new THREE.Matrix4().makeBasis(right, up, normal),
			);
			// Visto de cima, a inclinação do d4 encurta a altura dos algarismos.
			plane.scale.set(size, die.sides === 4 ? size * 1.2 : size, 1);
			mesh.add(plane);
		}
		faces.forEach(({ center, normal }, face) => {
			if (die.sides === 4) {
				// O d4 aponta um vértice para cima. A mesma leitura aparece nas três faces visíveis.
				for (let corner = 0; corner < 3; corner++) {
					const vertex = new THREE.Vector3().fromBufferAttribute(
						geometry.attributes.position,
						face * 3 + corner,
					);
					const opposite = faces.reduce(
						(best, candidate, candidateIndex) =>
							candidate.normal.dot(vertex) < faces[best].normal.dot(vertex)
								? candidateIndex
								: best,
						0,
					);
					placeNumber(
						labels[opposite],
						center.clone().lerp(vertex, 0.52),
						normal,
						vertex.clone().sub(center),
						radius * 0.74,
					);
				}
				return;
			}
			const up =
				face === landed
					? screenUp.clone().applyQuaternion(inverse)
					: new THREE.Vector3(0, 1, 0);
			placeNumber(
				labels[face],
				center,
				normal,
				up,
				radius * (die.sides === 20 ? 0.72 : die.sides === 12 ? 0.81 : 0.9),
			);
		});
		scene.add(mesh);
		return { mesh, body, edge, keep: die.keep };
	});

	const frames = trajectory.frames;
	const targetQuaternion = new THREE.Quaternion();
	const duration = dicePlaybackMs(frames.length, rolledAt, Date.now());
	const started = performance.now();
	let frame = 0;
	let settled = false;
	function render(time: number) {
		const progress = Math.min(1, Math.max(0, (time - started) / duration));
		const cursor = progress * (frames.length - 1);
		const from = frames[Math.floor(cursor)];
		const to = frames[Math.ceil(cursor)];
		const blend = cursor % 1;
		meshes.forEach(({ mesh }, index) => {
			const a = from[index];
			const b = to[index];
			mesh.position.set(
				THREE.MathUtils.lerp(a.position.x, b.position.x, blend),
				THREE.MathUtils.lerp(a.position.y, b.position.y, blend),
				THREE.MathUtils.lerp(a.position.z, b.position.z, blend),
			);
			targetQuaternion.set(
				b.rotation.x,
				b.rotation.y,
				b.rotation.z,
				b.rotation.w,
			);
			mesh.quaternion
				.set(a.rotation.x, a.rotation.y, a.rotation.z, a.rotation.w)
				.slerp(targetQuaternion, blend);
		});
		const justSettled = progress === 1 && !settled;
		if (justSettled) {
			settled = true;
			for (const { body, edge, keep } of meshes) {
				if (keep === "discarded") {
					body.color.multiplyScalar(0.48);
					edge.opacity = 0.24;
				} else if (keep === "kept") {
					body.emissive.copy(edge.color);
					body.emissiveIntensity = 0.15;
					edge.opacity = 1;
				}
			}
		}
		renderer.render(scene, camera);
		if (justSettled) {
			onSettle();
			parkBesideResult();
		}
		if (!settled) frame = requestAnimationFrame(render);
	}
	// Depois de parar, os dados saem de cima das peças e formam uma fila junto
	// do total.
	function parkBesideResult() {
		const chip = dock?.();
		if (!chip?.width || !host.clientHeight) return;
		const pixelsPerUnit = host.clientHeight / (camera.top - camera.bottom);
		const slot = Math.min(PARKED_DICE_PX, (chip.left - 16) / meshes.length);
		if (slot < 12) return;
		const size = (slot * 0.9) / (radius * 2 * pixelsPerUnit);
		const point = new THREE.Vector3();
		const moves = meshes.map(({ mesh }, index) => {
			const from = mesh.position.clone();
			point.set(
				((chip.left - 8 - slot * (index + 0.5)) / host.clientWidth) * 2 - 1,
				1 - ((chip.top + chip.height / 2) / host.clientHeight) * 2,
				from.clone().project(camera).z,
			);
			return { mesh, from, to: point.unproject(camera).clone() };
		});
		const parked = performance.now();
		function step(time: number) {
			const progress = THREE.MathUtils.smoothstep(
				(time - parked) / PARK_MS,
				0,
				1,
			);
			for (const { mesh, from, to } of moves) {
				mesh.position.lerpVectors(from, to, progress);
				mesh.scale.setScalar(
					THREE.MathUtils.lerp(1, Math.min(1, size), progress),
				);
			}
			renderer.render(scene, camera);
			if (progress < 1) frame = requestAnimationFrame(step);
		}
		frame = requestAnimationFrame(step);
	}
	function resize() {
		if (!host.clientWidth || !host.clientHeight) return;
		const aspect = host.clientWidth / host.clientHeight;
		const horizontal = portrait ? halfWidth : halfLength;
		const vertical = portrait ? halfLength : halfWidth;
		const halfHeight = Math.max(vertical, horizontal / aspect);
		camera.left = -halfHeight * aspect;
		camera.right = halfHeight * aspect;
		camera.top = halfHeight;
		camera.bottom = -halfHeight;
		camera.updateProjectionMatrix();
		renderer.setSize(host.clientWidth, host.clientHeight, false);
		if (settled) render(started + duration);
	}
	const observer = new ResizeObserver(resize);
	observer.observe(host);
	renderer.domElement.addEventListener("webglcontextlost", onSettle);
	resize();
	frame = requestAnimationFrame(render);

	return {
		settle() {
			cancelAnimationFrame(frame);
			render(started + duration);
		},
		dispose() {
			observer.disconnect();
			cancelAnimationFrame(frame);
			renderer.domElement.removeEventListener("webglcontextlost", onSettle);
			for (const asset of [groundGeometry, shadow, labelGeometry, ...assets])
				asset.dispose();
			for (const ink of labelMaterials.values()) {
				ink.map?.dispose();
				ink.dispose();
			}
			key.shadow.dispose();
			renderer.dispose();
			renderer.forceContextLoss();
			renderer.domElement.remove();
		},
	};
}

export default function StudioDiceTray({
	dice,
	total,
	context,
	headline,
	action,
	seed,
	onClose,
	onSettle,
	controls = "board",
	waiting = 0,
	secret = false,
	resultOnly = false,
	workerCache,
	rolledAt,
}: {
	dice: TrayDie[];
	total: number;
	context?: { formula: string; shownCount: number; rolledCount: number };
	headline?: string;
	/** Próximo passo desta rolagem, oferecido quando os dados param. */
	action?: { label: string; name?: string; run: () => void };
	seed: number;
	onClose: () => void;
	onSettle?: () => void;
	/**
	 * Onde ficam o resultado e os botões: no pé do tabuleiro, no palco da mesa
	 * ou dentro do conteúdo, como na janela de um teste.
	 */
	controls?: "board" | "stage" | "inline";
	waiting?: number;
	secret?: boolean;
	resultOnly?: boolean;
	workerCache?: DiceWorkerCache;
	rolledAt?: number;
}) {
	const host = useRef<HTMLDivElement>(null);
	const result = useRef<HTMLOutputElement>(null);
	const showResult = useRef<(() => void) | null>(null);
	const resultAt = useRef(0);
	const [animated, setAnimated] = useState(false);
	const [phase, setPhase] = useState<"loading" | "rolling" | "result">(
		"loading",
	);

	useEffect(() => {
		const target = host.current;
		if (!target) return;
		let tray: ReturnType<typeof mountTray> | undefined;
		const simulation = new AbortController();
		let cancelled = false;
		let finished = false;
		function finish() {
			if (cancelled || finished) return;
			finished = true;
			resultAt.current = performance.now();
			simulation.abort();
			setPhase("result");
			onSettle?.();
		}
		showResult.current = () => {
			if (tray) tray.settle();
			else finish();
		};
		const motion =
			dice.length && !resultOnly
				? matchMedia("(prefers-reduced-motion: reduce)")
				: null;
		function reduceMotion(event: MediaQueryListEvent) {
			if (!event.matches) return;
			tray?.dispose();
			tray = undefined;
			setAnimated(false);
			finish();
		}
		motion?.addEventListener?.("change", reduceMotion);
		if (!motion || motion.matches) {
			finish();
		} else if (target.clientWidth && target.clientHeight) {
			const bounds = diceViewportBounds(
				target.clientWidth,
				target.clientHeight,
			);
			const start = () => {
				void simulateDiceInWorker(
					{ dice, seed, bounds },
					simulation.signal,
					workerCache,
				)
					.then((trajectory) => {
						if (cancelled || finished) return;
						if (!trajectory) {
							finish();
							return;
						}
						tray = mountTray(
							target,
							dice,
							trajectory,
							bounds,
							finish,
							rolledAt,
							controls === "board"
								? () => result.current?.getBoundingClientRect()
								: undefined,
						);
						setAnimated(true);
						setPhase("rolling");
					})
					.catch(finish);
			};
			// A remontagem imediata do React cancela a primeira tentativa. Só
			// retire o worker da reserva quando a bandeja continuar montada.
			if (workerCache) queueMicrotask(start);
			else start();
		} else {
			finish();
		}

		return () => {
			cancelled = true;
			simulation.abort();
			showResult.current = null;
			motion?.removeEventListener?.("change", reduceMotion);
			tray?.dispose();
		};
	}, [dice, seed, onSettle, resultOnly, rolledAt, controls, workerCache]);

	const hasWaiting = waiting > 0;
	const hasAction = Boolean(action);
	const [interacting, setInteracting] = useState(false);
	useEffect(() => {
		if (phase === "result") {
			if (hasAction && interacting) return;
			const soloHold =
				resultOnly || hasAction ? RETURN_RESULT_HOLD_MS : RESULT_HOLD_MS;
			const hold = hasWaiting ? QUEUED_RESULT_HOLD_MS : soloHold;
			const timer = window.setTimeout(
				onClose,
				Math.max(0, hold - (performance.now() - resultAt.current)),
			);
			return () => window.clearTimeout(timer);
		}
		if (hasWaiting) {
			const timer = window.setTimeout(
				() => showResult.current?.(),
				phase === "loading" ? QUEUED_PREPARATION_MS : QUEUED_ROLL_MS,
			);
			return () => window.clearTimeout(timer);
		}
	}, [hasWaiting, onClose, phase, resultOnly, hasAction, interacting]);

	const kept =
		phase === "result" ? dice.find(({ keep }) => keep === "kept") : undefined;
	const discarded = kept && dice.find(({ keep }) => keep === "discarded");
	return (
		<>
			{createPortal(
				<div
					ref={host}
					aria-hidden="true"
					className="pointer-events-none fixed inset-0 z-[60] overflow-hidden"
				/>,
				document.body,
			)}
			<div
				{...(controls === "stage" && {
					...stage("dice"),
					"data-vtt-roll-controls": true,
				})}
				className={cn(
					"pointer-events-none flex flex-wrap items-center justify-center gap-1.5",
					controls === "stage" && "fixed z-[61]",
					controls === "board" && "absolute inset-x-3 bottom-3 z-40",
				)}
			>
				{hasWaiting && (
					<span className="basis-full text-center">
						<span className="rounded-md bg-background/90 px-2 py-1 text-xs text-muted-foreground tabular-nums">
							{waiting} {waiting === 1 ? "rolagem na fila" : "rolagens na fila"}
						</span>
					</span>
				)}
				<output
					ref={result}
					aria-live="polite"
					className="min-w-0 max-w-full rounded-xl border border-border/70 bg-card/95 px-3 py-2 text-center text-sm font-semibold tabular-nums text-foreground shadow-lg backdrop-blur-md"
				>
					{headline && !secret && (
						<span
							className="mx-auto mb-0.5 line-clamp-2 max-w-[min(24rem,calc(100vw-4rem))] text-xs font-medium text-muted-foreground [overflow-wrap:anywhere]"
							title={headline}
						>
							{headline}
						</span>
					)}
					{phase === "result"
						? `${secret ? "Resultado secreto" : "Resultado"}: ${total}`
						: phase === "loading"
							? "Preparando dados…"
							: "Rolando…"}
					{context && (
						<span className="mt-0.5 block break-all text-xs font-medium text-muted-foreground">
							{context.formula}
							{animated &&
								context.shownCount < context.rolledCount &&
								` · ${context.shownCount} de ${context.rolledCount} dados na animação`}
						</span>
					)}
					{kept && discarded && (
						<span className="mt-0.5 block text-xs font-medium">
							<span className="text-primary">{kept.landed} mantido</span>
							<span className="text-muted-foreground">
								{" "}
								· {discarded.landed} descartado
							</span>
						</span>
					)}
				</output>
				<div className="flex flex-wrap justify-center gap-2">
					{phase === "result" && action && (
						<Button
							type="button"
							size="touch"
							className="pointer-events-auto"
							aria-label={action.name}
							onFocus={() => setInteracting(true)}
							onBlur={() => setInteracting(false)}
							onPointerEnter={() => setInteracting(true)}
							onPointerLeave={() => setInteracting(false)}
							onPointerCancel={() => setInteracting(false)}
							onClick={action.run}
						>
							{action.label}
						</Button>
					)}
					<Button
						type="button"
						size="touch"
						variant="secondary"
						className="pointer-events-auto"
						onClick={
							phase === "result" ? onClose : () => showResult.current?.()
						}
					>
						{phase === "result"
							? hasWaiting
								? "Próxima rolagem"
								: "Fechar rolagem"
							: "Ver resultado"}
					</Button>
				</div>
			</div>
		</>
	);
}
