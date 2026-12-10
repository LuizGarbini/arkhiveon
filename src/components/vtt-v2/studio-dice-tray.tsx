import { Dices } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { Button } from "@/components/ui/button";
import {
	diceGeometry,
	diceLabels,
	diceRadius,
	physicalFaces,
	simulateDiceTray,
	TRAY_X,
	TRAY_Z,
	type TrayTrajectory,
} from "./studio-dice-physics";
import type { TrayDie } from "./studio-table-model";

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
	onSettle: () => void,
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
	const camera = new THREE.OrthographicCamera(-7, 7, 4, -4, 0.1, 70);
	camera.position.set(0, 13, 4.9);
	camera.lookAt(0, 0, 0);
	const key = new THREE.DirectionalLight("hsl(35, 66%, 89%)", 3.35);
	key.position.set(-4.5, 9, -3);
	key.castShadow = true;
	key.shadow.mapSize.set(1024, 1024);
	key.shadow.camera.left = key.shadow.camera.bottom = -9;
	key.shadow.camera.right = key.shadow.camera.top = 9;
	key.shadow.normalBias = 0.025;
	key.shadow.bias = -0.0001;
	const fill = new THREE.DirectionalLight("hsl(259, 72%, 73%)", 1.7);
	fill.position.set(4, 4, 6.2);
	scene.add(
		key,
		fill,
		new THREE.HemisphereLight("hsl(240, 42%, 88%)", "hsl(258, 36%, 19%)", 1.6),
	);

	const groundGeometry = new THREE.PlaneGeometry(TRAY_X * 2.7, TRAY_Z * 2.7);
	groundGeometry.rotateX(-Math.PI / 2);
	const shadow = new THREE.ShadowMaterial({ opacity: 0.55, depthWrite: false });
	const ground = new THREE.Mesh(groundGeometry, shadow);
	ground.receiveShadow = true;
	scene.add(ground);
	const rimGeometry = new THREE.BufferGeometry().setFromPoints([
		new THREE.Vector3(-TRAY_X, 0.012, -TRAY_Z),
		new THREE.Vector3(TRAY_X, 0.012, -TRAY_Z),
		new THREE.Vector3(TRAY_X, 0.012, TRAY_Z),
		new THREE.Vector3(-TRAY_X, 0.012, TRAY_Z),
	]);
	const rim = new THREE.LineBasicMaterial({
		color: "hsl(267, 37%, 67%)",
		transparent: true,
		opacity: 0.3,
	});
	scene.add(new THREE.LineLoop(rimGeometry, rim));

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
			plane.scale.setScalar(size);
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
						center.clone().lerp(vertex, 0.53),
						normal,
						vertex.clone().sub(center),
						radius * 0.41,
					);
				}
				return;
			}
			const up =
				face === landed
					? new THREE.Vector3(0, 0, -1).applyQuaternion(inverse)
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
		return mesh;
	});

	const frames = trajectory.frames;
	const targetQuaternion = new THREE.Quaternion();
	const duration = Math.min(3300, (frames.length - 1) * (1000 / 60));
	const started = performance.now();
	let frame = 0;
	let settled = false;
	function render(time: number) {
		const progress = Math.min(1, Math.max(0, (time - started) / duration));
		const cursor = progress * (frames.length - 1);
		const from = frames[Math.floor(cursor)];
		const to = frames[Math.ceil(cursor)];
		const blend = cursor % 1;
		meshes.forEach((mesh, index) => {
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
		renderer.render(scene, camera);
		if (progress >= 1) {
			if (!settled) {
				settled = true;
				onSettle();
			}
		} else {
			frame = requestAnimationFrame(render);
		}
	}
	function resize() {
		if (!host.clientWidth || !host.clientHeight) return;
		const aspect = host.clientWidth / host.clientHeight;
		const halfHeight = Math.max(3.92, (TRAY_X + 0.65) / aspect);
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

	return () => {
		observer.disconnect();
		cancelAnimationFrame(frame);
		renderer.domElement.removeEventListener("webglcontextlost", onSettle);
		for (const asset of [
			groundGeometry,
			shadow,
			labelGeometry,
			rimGeometry,
			rim,
			...assets,
		])
			asset.dispose();
		for (const ink of labelMaterials.values()) {
			ink.map?.dispose();
			ink.dispose();
		}
		key.shadow.dispose();
		renderer.dispose();
		renderer.forceContextLoss();
		renderer.domElement.remove();
	};
}

export default function StudioDiceTray({
	dice,
	formula,
	total,
	seed,
	onClose,
	onSettle,
}: {
	dice: TrayDie[];
	formula: string;
	total: number;
	seed: number;
	onClose: () => void;
	onSettle: () => void;
}) {
	const host = useRef<HTMLDivElement>(null);
	const [phase, setPhase] = useState<"loading" | "rolling" | "result">(
		"loading",
	);

	useEffect(() => {
		const target = host.current;
		if (!target) return;
		let dispose: (() => void) | undefined;
		let cancelled = false;
		let finishTimer: ReturnType<typeof setTimeout> | undefined;
		function finish() {
			if (cancelled || finishTimer !== undefined) return;
			setPhase("result");
			onSettle();
			finishTimer = setTimeout(onClose, 2200);
		}
		if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
			finish();
		} else {
			void simulateDiceTray(dice, seed)
				.then((trajectory) => {
					if (cancelled) return;
					if (!trajectory) {
						finish();
						return;
					}
					dispose = mountTray(target, dice, trajectory, finish);
					setPhase("rolling");
				})
				.catch(finish);
		}

		return () => {
			cancelled = true;
			clearTimeout(finishTimer);
			dispose?.();
		};
	}, [dice, seed, onClose, onSettle]);

	return (
		<section
			aria-label="Bandeja de dados"
			className="pointer-events-none absolute inset-0 z-10 isolate flex flex-col items-center justify-between overflow-hidden rounded-2xl bg-background/18 px-3 py-3"
		>
			<div
				ref={host}
				aria-hidden="true"
				className="pointer-events-none absolute inset-0"
			/>
			<div className="pointer-events-none relative flex max-w-[80%] items-center gap-2 truncate rounded-lg border border-border/70 bg-background/92 px-3 py-1.5 text-xs font-semibold text-foreground">
				<Dices size={15} className="shrink-0 text-primary" />{" "}
				<span className="truncate">{formula}</span>
			</div>
			<div className="pointer-events-auto relative flex max-w-full flex-wrap items-center justify-center gap-1.5">
				<output
					aria-live="polite"
					className="rounded-lg bg-background/90 px-3 py-2 text-sm font-semibold tabular-nums text-foreground"
				>
					{phase === "result"
						? `Resultado: ${total}`
						: phase === "loading"
							? "Preparando dados…"
							: "Rolando…"}
				</output>
				<Button
					type="button"
					size="touch"
					variant="secondary"
					onClick={onClose}
				>
					{phase === "result" ? "Fechar rolagem" : "Ver resultado"}
				</Button>
			</div>
		</section>
	);
}
