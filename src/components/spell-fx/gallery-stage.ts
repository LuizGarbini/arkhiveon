import * as THREE from "three";
import { mountStudioSpellFx } from "@/components/vtt-v2/studio-spell-fx";
import { createPlanPen } from "@/lib/vtt/spell-fx/plan-pen";
import { drawSpellFx, fxDuration } from "@/lib/vtt/spell-fx/registry";
import type { FxScene, SpellFx } from "@/lib/vtt/spell-fx/types";

export type GalleryShot = {
	fx: SpellFx;
	scene: FxScene;
	reduced: boolean;
	light: boolean;
	/** Parado num instante. Sem isso, toca e repete. */
	at: number | null;
};

const COLS = 13;
const ROWS = 9;
const PAUSE = 500;

function floorTexture(light: boolean) {
	const canvas = document.createElement("canvas");
	canvas.width = COLS * 64;
	canvas.height = ROWS * 64;
	const context = canvas.getContext("2d");
	if (context) paintFloor(context, 64, light);
	const texture = new THREE.CanvasTexture(canvas);
	texture.colorSpace = THREE.SRGBColorSpace;
	texture.anisotropy = 4;
	return texture;
}

function paintFloor(
	context: CanvasRenderingContext2D,
	cell: number,
	light: boolean,
) {
	for (let y = 0; y < ROWS; y++)
		for (let x = 0; x < COLS; x++) {
			const tone =
				(light ? 62 : 19) + ((x * 7 + y * 13) % 5) * (light ? 1.6 : 1.1);
			context.fillStyle = `hsl(${light ? 38 : 225} ${light ? 24 : 9}% ${tone}%)`;
			context.fillRect(x * cell, y * cell, cell, cell);
			context.strokeStyle = light ? "hsl(34 18% 48%)" : "hsl(225 10% 12%)";
			context.lineWidth = Math.max(1, cell / 42);
			context.strokeRect(x * cell, y * cell, cell, cell);
		}
}

/**
 * Palco da galeria: a mesma pena 3D da mesa e a mesma pena da planta, lado a
 * lado, com peças de mentira. Não fala com o banco nem com o estado da mesa.
 */
export function mountGalleryStage(
	board: HTMLCanvasElement,
	plan: HTMLCanvasElement,
	read: () => GalleryShot,
	report: (time: number, duration: number) => void,
) {
	const renderer = new THREE.WebGLRenderer({ canvas: board, antialias: true });
	renderer.setPixelRatio(Math.min(2, devicePixelRatio));
	const scene = new THREE.Scene();
	const camera = new THREE.OrthographicCamera();
	camera.position.set(0, 12, 11);
	camera.lookAt(0, 0.35, 0);
	const sun = new THREE.DirectionalLight("hsl(38, 60%, 88%)", 2);
	sun.position.set(-4, 8, 5);
	scene.add(
		sun,
		new THREE.HemisphereLight("hsl(225, 40%, 78%)", "hsl(25, 20%, 25%)", 1.3),
	);
	const floorGeometry = new THREE.PlaneGeometry(COLS, ROWS).rotateX(
		-Math.PI / 2,
	);
	const floorMaterial = new THREE.MeshStandardMaterial({ roughness: 1 });
	scene.add(new THREE.Mesh(floorGeometry, floorMaterial));
	const pawnGeometry = new THREE.CapsuleGeometry(0.2, 0.5, 6, 16).translate(
		0,
		0.52,
		0,
	);
	const baseGeometry = new THREE.CylinderGeometry(
		0.4,
		0.43,
		0.09,
		28,
	).translate(0, 0.045, 0);
	const casterMaterial = new THREE.MeshStandardMaterial({
		color: "hsl(258, 30%, 46%)",
		roughness: 0.7,
	});
	const targetMaterial = new THREE.MeshStandardMaterial({
		color: "hsl(22, 16%, 46%)",
		roughness: 0.8,
	});
	const pawns = Array.from({ length: 7 }, (_, i) => {
		const pawn = new THREE.Group();
		const material = i ? targetMaterial : casterMaterial;
		pawn.add(
			new THREE.Mesh(pawnGeometry, material),
			new THREE.Mesh(baseGeometry, material),
		);
		scene.add(pawn);
		return pawn;
	});
	const effects = mountStudioSpellFx(scene, 1, { width: COLS, depth: ROWS });
	const textures = [floorTexture(false), floorTexture(true)];
	let started = performance.now();
	let frame = 0;
	let shown: GalleryShot | undefined;

	function resize(canvas: HTMLCanvasElement) {
		const ratio = Math.min(2, devicePixelRatio);
		const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
		const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
		const changed = canvas.width !== width || canvas.height !== height;
		return { width, height, changed };
	}

	function draw(now: number) {
		frame = requestAnimationFrame(draw);
		const shot = read();
		const duration = fxDuration(shot.fx, shot.scene, shot.reduced);
		if (
			shown?.fx !== shot.fx ||
			shown.scene !== shot.scene ||
			shown.reduced !== shot.reduced
		)
			started = now;
		shown = shot;
		if (now - started > duration + PAUSE) started = now;
		const time = shot.at ?? now - started;
		report(Math.min(time, duration), duration);

		const size = resize(board);
		if (size.changed)
			renderer.setSize(board.clientWidth, board.clientHeight, false);
		const aspect = size.width / size.height;
		const half = Math.max(3.3, 5.5 / aspect);
		camera.top = half;
		camera.bottom = -half;
		camera.left = -half * aspect;
		camera.right = half * aspect;
		camera.updateProjectionMatrix();
		floorMaterial.map = textures[shot.light ? 1 : 0];
		floorMaterial.needsUpdate =
			floorMaterial.map !== null && floorMaterial.version === 0;
		// No teleporte a mesa move a peça depois de validar. Aqui a troca é simulada.
		const moved = shot.scene.destination && time > duration * 0.42;
		const caster = moved ? shot.scene.destination : shot.scene.origin;
		const places = [caster, ...shot.scene.targets];
		for (const [i, pawn] of pawns.entries()) {
			const at = places[i];
			pawn.visible = Boolean(at);
			if (at) pawn.position.set(at[0], 0, at[2]);
		}
		effects.play({
			id: "galeria",
			fx: shot.fx,
			scene: shot.scene,
			startedAt: now - time,
		});
		if (time >= duration) effects.stop();
		effects.tick(now, shot.reduced);
		renderer.render(scene, camera);

		const flat = resize(plan);
		if (flat.changed) {
			plan.width = flat.width;
			plan.height = flat.height;
		}
		const context = plan.getContext("2d");
		if (!context) return;
		const cell = Math.min(flat.width / 11, flat.height / 6.8);
		const x = flat.width / 2;
		const y = flat.height / 2;
		context.globalCompositeOperation = "source-over";
		context.clearRect(0, 0, flat.width, flat.height);
		context.save();
		context.translate(x - (COLS / 2) * cell, y - (ROWS / 2) * cell);
		paintFloor(context, cell, shot.light);
		context.restore();
		for (const [i, at] of places.entries()) {
			if (!at) continue;
			context.beginPath();
			context.arc(
				x + at[0] * cell,
				y + at[2] * cell,
				cell * 0.42,
				0,
				Math.PI * 2,
			);
			context.fillStyle = i ? "hsl(22 16% 40%)" : "hsl(258 30% 44%)";
			context.fill();
			context.lineWidth = cell * 0.05;
			context.strokeStyle = i ? "hsl(22 18% 62%)" : "hsl(258 40% 70%)";
			context.stroke();
		}
		drawSpellFx(
			createPlanPen(context, cell, x, y),
			shot.fx,
			shot.scene,
			time,
			shot.reduced,
		);
	}
	frame = requestAnimationFrame(draw);

	return {
		replay() {
			started = performance.now();
		},
		dispose() {
			cancelAnimationFrame(frame);
			effects.dispose();
			for (const texture of textures) texture.dispose();
			for (const asset of [
				floorGeometry,
				floorMaterial,
				pawnGeometry,
				baseGeometry,
				casterMaterial,
				targetMaterial,
			])
				asset.dispose();
			renderer.dispose();
		},
	};
}
