// @vitest-environment jsdom
import {
	Group,
	Mesh,
	Object3D,
	OrthographicCamera,
	Raycaster,
	Sprite,
	Vector3,
} from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AREA_IMPACT_MS } from "@/lib/vtt/area-impact";
import { mountStudioTokenAura } from "./studio-token-aura";
import { mountStudioTokenMiniatures } from "./studio-token-miniature";
import {
	mountStudioTokenVitals,
	studioVitalChanges,
} from "./studio-token-vitals";

const full = { current: 20, max: 20, temporary: 4 };

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe("resposta visual dos PV", () => {
	it("mostra o dano aplicado e distingue cura de PV temporários", () => {
		const wounded = { current: 17, max: 20, temporary: 0 };
		expect(studioVitalChanges(full, { ...full, temporary: 1 })).toEqual([
			{ kind: "damage", amount: -3, temporary: true },
		]);
		expect(studioVitalChanges(full, wounded)).toEqual([
			{ kind: "damage", amount: -7 },
		]);
		expect(
			studioVitalChanges(wounded, { ...wounded, current: 19, temporary: 4 }),
		).toEqual([
			{ kind: "heal", amount: 2 },
			{ kind: "temporary", amount: 4, temporary: true },
		]);
	});

	it("mostra cura e perda de PV temporários quando o total não muda", () => {
		expect(
			studioVitalChanges(
				{ ...full, current: 16 },
				{ ...full, current: 18, temporary: 2 },
			),
		).toEqual([
			{ kind: "heal", amount: 2 },
			{ kind: "damage", amount: -2, temporary: true },
		]);
	});

	it("ignora a montagem, a troca da fonte de PV e os ajustes no máximo", () => {
		expect(studioVitalChanges(undefined, full)).toEqual([]);
		expect(studioVitalChanges(full, undefined)).toEqual([]);
		expect(studioVitalChanges(full, { ...full })).toEqual([]);
		expect(
			studioVitalChanges(full, { ...full, current: 14, fromSheet: true }),
		).toEqual([]);
		expect(
			studioVitalChanges(full, { current: 10, max: 10, temporary: 4 }),
		).toEqual([]);
	});

	it("mantém a quantidade legível sem animar e remove o marcador no prazo", () => {
		vi.useFakeTimers();
		const fillText = vi.fn();
		const fillRect = vi.fn();
		const canvasPrototype: {
			getContext(contextId: "2d"): CanvasRenderingContext2D | null;
		} = HTMLCanvasElement.prototype;
		vi.spyOn(canvasPrototype, "getContext").mockImplementation(function (
			this: HTMLCanvasElement,
		) {
			return {
				canvas: this,
				measureText: () => ({ width: 53 }),
				fillText,
				fillRect,
				beginPath: vi.fn(),
				roundRect: vi.fn(),
				clearRect: vi.fn(),
				fill: vi.fn(),
				stroke: vi.fn(),
				save: vi.fn(),
				restore: vi.fn(),
				clip: vi.fn(),
			} as unknown as CanvasRenderingContext2D;
		});
		const paint = vi.fn();
		const host = document.createElement("div");
		Object.defineProperties(host, {
			clientWidth: { value: 390 },
			clientHeight: { value: 390 },
		});
		const vitals = mountStudioTokenVitals(host, paint);
		const token = new Group();
		const body = new Object3D();
		body.name = "token-body";
		body.position.set(0, 0.5, 0);
		token.add(body);
		vitals.update("hero", token, full, true);
		expect(fillRect).toHaveBeenCalledWith(4, 4, 24, 4);
		expect(token.getObjectByName("vitals-feedback")).toBeUndefined();
		vitals.update("hero", token, { ...full, current: 18 }, true);
		const feedback = token.getObjectByName("vitals-feedback");
		expect(feedback?.visible).toBe(true);
		expect(fillText).toHaveBeenCalledWith(
			"−2",
			expect.any(Number),
			expect.any(Number),
			expect.any(Number),
		);
		const resting = new Group();
		const normal = { ...full, temporary: 0 };
		vitals.update("resting", resting, normal, true);
		const bar = resting.getObjectByName("token-vitals");
		vitals.setCompact("resting", true);
		expect(bar?.visible).toBe(false);
		vitals.setCompact("resting", false);
		expect(bar?.visible).toBe(true);
		for (const value of [
			full,
			{ ...normal, current: 1 },
			{ ...normal, current: 0 },
		]) {
			vitals.update("resting", resting, value, true);
			vitals.setCompact("resting", true);
			expect(bar?.visible).toBe(true);
		}
		vitals.remove("resting");
		const neighbor = new Group();
		neighbor.position.x = 0.25;
		vitals.update("neighbor", neighbor, full, true);
		vitals.update("neighbor", neighbor, { ...full, current: 14 }, true);
		const nearbyLabel = neighbor.getObjectByName("vitals-feedback");
		if (!(nearbyLabel instanceof Sprite)) throw new Error("PV label missing");
		const camera = new OrthographicCamera(-4, 4, 4, -4, 0.1, 20);
		camera.position.z = 8;
		const top = vitals.layoutFeedback(camera, undefined, "neighbor");
		expect(top).toBeGreaterThanOrEqual(5);
		expect(
			vitals.layoutFeedback(camera, undefined, "unrelated"),
		).toBeUndefined();
		expect(nearbyLabel.center.y).toBeLessThan(-1);
		neighbor.position.x = 3.5;
		vitals.layoutFeedback(camera);
		expect(nearbyLabel.center.y).toBe(0);
		vitals.remove("neighbor");
		if (!(feedback instanceof Sprite)) throw new Error("Marcador ausente");
		const strip = token.getObjectByName("token-vitals");
		if (!(strip instanceof Sprite)) throw new Error("Barra ausente");
		camera.position.set(0, 8, 0);
		camera.up.set(0, 0, -1);
		camera.lookAt(0, 0, 0);
		vitals.layoutFeedback(camera);
		const bottom = -strip.center.y * strip.scale.y;
		expect(bottom).toBeGreaterThan(0.38);
		expect(-feedback.center.y * feedback.scale.y).toBeGreaterThan(
			bottom + strip.scale.y,
		);
		camera.position.set(0, 0, 8);
		camera.up.set(0, 1, 0);
		camera.lookAt(0, 0, 0);
		for (const zoom of [0.2, 1, 4]) {
			camera.zoom = zoom;
			camera.updateProjectionMatrix();
			token.position.set(3.99 / zoom, 3.99 / zoom, 0);
			vitals.layoutFeedback(camera);
			const pixelsPerUnit = (390 * zoom) / 8;
			const h = feedback.scale.y * pixelsPerUnit;
			expect(h).toBeGreaterThanOrEqual(31.99);
			expect(h).toBeLessThanOrEqual(42.01);
			const anchor = feedback.getWorldPosition(new Vector3()).project(camera);
			const top = (1 - anchor.y) * 195 + (feedback.center.y - 1) * h;
			const centerX =
				(1 + anchor.x) * 195 +
				(0.5 - feedback.center.x) * feedback.scale.x * pixelsPerUnit;
			expect(top).toBeCloseTo(5);
			expect(centerX + (79 * h) / 224).toBeCloseTo(385);
		}
		token.position.x = 6;
		vitals.layoutFeedback(camera);
		expect(feedback.visible).toBe(false);
		token.position.set(0, 0, 0);
		vitals.layoutFeedback(camera);
		expect(feedback.visible).toBe(true);

		expect(vitals.animating).toBe(false);
		expect(vitals.impactAnimating).toBe(false);
		vi.advanceTimersByTime(1250);
		expect(feedback?.visible).toBe(false);
		expect(paint).toHaveBeenCalledOnce();

		vitals.update("hero", token, { ...full, current: 18, temporary: 2 }, false);
		const shield = token.getObjectByName("token-aura-absorb");
		expect(shield?.children).toHaveLength(3);
		expect(shield?.children[0].rotation.y).not.toBe(
			shield?.children[1].rotation.y,
		);
		expect(token.getObjectByName("token-hit")).toBeUndefined();
		expect(body.position.toArray()).toEqual([0, 0.5, 0]);

		vitals.update("hero", token, { ...full, current: 18 }, false);
		expect(shield?.parent).toBeNull();
		expect(token.getObjectByName("token-aura-gain")).toBeTruthy();
		vitals.update("hero", token, full, false);
		expect(vitals.animating).toBe(true);
		expect(token.getObjectByName("token-aura-heal")).toBeTruthy();
		expect(token.getObjectByName("token-aura-gain")).toBeUndefined();
		expect(vitals.impactAnimating).toBe(false);
		vitals.update("hero", token, { ...full, current: 14 }, false);
		expect(vitals.impactAnimating).toBe(true);
		expect(token.getObjectByName("token-hit")).toBeTruthy();
		expect(body.position.toArray()).not.toEqual([0, 0.5, 0]);
		expect(token.position.toArray()).toEqual([0, 0, 0]);
		vitals.tick(performance.now() + 185);
		expect(vitals.animating).toBe(true);
		vitals.tick(performance.now() + 200);
		expect(vitals.impactAnimating).toBe(false);
		expect(vitals.animating).toBe(false);
		expect(body.position.toArray()).toEqual([0, 0.5, 0]);

		vitals.update("hero", token, { ...full, current: 12 }, false);
		expect(vitals.impactAnimating).toBe(true);
		vitals.layoutFeedback(camera, () => true);
		vitals.layoutFeedback(camera, () => false);
		expect(feedback.visible).toBe(false);
		expect(vitals.impactAnimating).toBe(false);
		vitals.update("hero", token, { ...full, current: 10 }, false, () => false);
		expect(vitals.impactAnimating).toBe(false);
		expect(feedback?.visible).toBe(false);
		vitals.update("hero", token, { ...full, current: 10 }, false);
		expect(token.getObjectByName("token-hit")).toBeUndefined();
		expect(body.position.toArray()).toEqual([0, 0.5, 0]);
		vitals.update("hero", token, { ...full, current: 0 }, true);
		expect(fillText).toHaveBeenCalledWith("0 PV", 64, 10, 68);
		fillText.mockClear();
		vitals.update("hero", token, { ...full, current: 1 }, true);
		expect(fillText).not.toHaveBeenCalledWith("0 PV", 64, 10, 68);
		vitals.remove("hero");
		expect(token.children).toEqual([body]);
		vi.runAllTimers();
		expect(paint).toHaveBeenCalledOnce();
		vitals.dispose();
	});
});

it("inclina a miniatura caída e a ergue a partir da pose atual, mantendo a base e a seleção no lugar", () => {
	vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
	const miniatures = mountStudioTokenMiniatures(document.createElement("div"));
	const pawn = miniatures.create("guard", "guard");
	const second = miniatures.create("guard-2", "guard");
	const scout = miniatures.create("scout", "scout");
	expect(pawn.body.geometry).toBe(second.body.geometry);
	expect(pawn.body.geometry).not.toBe(scout.body.geometry);
	const selectedRing = pawn.selected;
	expect(miniatures.setFigure(pawn, "scout")).toBe(true);
	expect(pawn.body.geometry).toBe(scout.body.geometry);
	expect(pawn.selected).toBe(selectedRing);
	expect(miniatures.setFigure(pawn, "scout")).toBe(false);
	expect(miniatures.setFacing(pawn, 90)).toBe(true);
	expect(pawn.body.rotation.y).toBeCloseTo(Math.PI / 2);
	expect(pawn.group.rotation.y).toBe(0);
	const portrait = new Sprite();
	const base = pawn.group.getObjectByName("token-base");
	if (!base) throw Error("Base ausente");
	const basePosition = base.position.clone();
	const selectionPosition = pawn.selected.position.clone();
	miniatures.setProne(pawn, true, portrait, 100, true);
	expect(miniatures.animating).toBe(true);
	miniatures.tick(190);
	expect(pawn.prone).toBeCloseTo(0.5);
	expect(pawn.body.rotation.z).toBeLessThan(0);
	expect(pawn.body.rotation.y).toBeCloseTo(Math.PI / 2);
	expect(portrait.material.rotation).toBeLessThan(0);
	expect(base.position).toEqual(basePosition);
	expect(pawn.selected.position).toEqual(selectionPosition);
	expect(pawn.group.position.length()).toBe(0);
	const midway = pawn.body.rotation.z;
	miniatures.setProne(pawn, false, portrait, 190, true);
	expect(pawn.body.rotation.z).toBe(midway);
	miniatures.tick(370);
	expect(miniatures.animating).toBe(false);
	expect(pawn.body.rotation.z).toBeCloseTo(0);
	expect(portrait.center.y).toBeCloseTo(0.5);

	miniatures.setProne(pawn, true, portrait, 380, false);
	expect(miniatures.animating).toBe(false);
	expect(pawn.prone).toBe(1);
	portrait.material.dispose();
	miniatures.dispose();
});

it("mantém o pulso de área na miniatura e libera os objetos ao terminar", () => {
	const token = new Group();
	const aura = mountStudioTokenAura();
	aura.pulse("target", token, "area", 100);
	const rings = token.getObjectByName("token-aura-area")?.children;
	expect(rings).toHaveLength(2);
	const start = rings?.[0].scale.x ?? 0;
	aura.tick(100 + AREA_IMPACT_MS / 2);
	expect(rings?.[0].scale.x).toBeGreaterThan(start);
	aura.tick(100 + AREA_IMPACT_MS);
	expect(aura.animating).toBe(false);
	expect(token.children).toHaveLength(0);
	aura.dispose();
});

it("só exibe a aura quando a onda chega e cancela a espera se o alvo some", () => {
	const pawn = new Group();
	const aura = mountStudioTokenAura();
	const wave = { color: "hsl(24, 100%, 57%)", delay: 200, duration: 670 };
	aura.pulse("a", pawn, "area", 100, wave);
	const ring = pawn.getObjectByName("token-aura-area");
	aura.tick(299);
	expect(ring?.visible).toBe(false);
	aura.tick(300);
	expect(ring?.visible).toBe(true);
	aura.tick(770);
	expect(pawn.children).toHaveLength(0);
	aura.pulse("b", pawn, "area", 800, wave);
	aura.stop("b");
	aura.tick(1100);
	expect(pawn.children).toHaveLength(0);
	aura.dispose();
});

it("distingue turno, alvo e área pela forma e mantém os marcadores fora da seleção", () => {
	vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
	const models = mountStudioTokenMiniatures(document.createElement("div"));
	const first = models.create("a", "mystic");
	const next = models.create("b", "scout");
	let previousRadius = 0.378;
	for (const [key, sectors] of [
		["selected", 1],
		["turn", 1],
		["target", 4],
		["area", 16],
	] as const) {
		const mesh = first[key];
		expect(mesh.geometry).toBe(next[key].geometry);
		const vertices = mesh.geometry.getAttribute("position");
		const radii = Array.from({ length: vertices.count }, (_, i) =>
			Math.hypot(vertices.getX(i), vertices.getZ(i)),
		);
		expect(Math.min(...radii)).toBeGreaterThan(previousRadius);
		previousRadius = Math.max(...radii);
		const radius = (previousRadius + Math.min(...radii)) / 2;
		const ray = new Raycaster(new Vector3(0, 1, 0), new Vector3(0, -1, 0));
		const probe = new Mesh(mesh.geometry, mesh.material);
		const covered = Array.from({ length: 256 }, (_, i) => {
			const angle = ((i + 0.5) * Math.PI * 2) / 256;
			ray.ray.origin.set(radius * Math.cos(angle), 1, radius * Math.sin(angle));
			expect(ray.intersectObject(mesh)).toHaveLength(0);
			return ray.intersectObject(probe).length > 0;
		});
		if (sectors === 1) expect(covered.every(Boolean)).toBe(true);
		else
			expect(
				covered.filter((hit, i) => hit && !covered[(i + 255) % 256]),
			).toHaveLength(sectors);
	}
	models.dispose();
});

it("mantém o corpo caído sobre a própria base ao girar, mudar de figura e levantar", () => {
	vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
	const models = mountStudioTokenMiniatures(document.createElement("div"));
	const token = models.create("fall", "guard");
	models.setProne(token, true, undefined, 0, false);
	for (const figure of [
		"guard",
		"mystic",
		"traveler",
		"scout",
		"wolf",
		"drake",
		"spider",
	] as const) {
		models.setFigure(token, figure);
		for (const facing of [0, 90, 218]) {
			models.setFacing(token, facing);
			token.group.updateMatrixWorld(true);
			const vertex = new Vector3();
			let lowest = Infinity;
			let radius = 0;
			const count = token.body.geometry.getAttribute("position").count;
			for (let i = 0; i < count; i++) {
				token.body
					.getVertexPosition(i, vertex)
					.applyMatrix4(token.body.matrixWorld);
				radius = Math.max(radius, Math.hypot(vertex.x, vertex.z));
				lowest = Math.min(lowest, vertex.y);
			}
			expect(radius).toBeLessThanOrEqual(0.32);
			expect(lowest).toBeCloseTo(0.172, 2);
		}
	}
	models.setProne(token, false, undefined, 0, true);
	models.tick(180);
	expect(token.bones[0].position.toArray()).toEqual([0, 0, 0]);
	expect(token.bones[0].scale.toArray()).toEqual([1, 1, 1]);
	expect(token.body.rotation.z).toBeCloseTo(0);
	models.dispose();
});

it("desvia a barra da peça em ação, mantém a barra no quadro e respeita a névoa", () => {
	const context = {
		clearRect: vi.fn(),
		beginPath: vi.fn(),
		roundRect: vi.fn(),
		fill: vi.fn(),
		stroke: vi.fn(),
		save: vi.fn(),
		restore: vi.fn(),
		clip: vi.fn(),
		fillRect: vi.fn(),
	};
	vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
		context as unknown as ReturnType<HTMLCanvasElement["getContext"]>,
	);
	const host = document.createElement("div");
	Object.defineProperties(host, {
		clientWidth: { value: 400 },
		clientHeight: { value: 400 },
	});
	const scene = mountStudioTokenVitals(host, vi.fn());
	const front = new Group(),
		actor = new Group();
	const camera = new OrthographicCamera(-4, 4, 4, -4, 0.1, 20);
	camera.position.z = 8;
	actor.position.set(0, 0.94, -1);
	scene.update("lobo", front, full, true);
	const strip = front.getObjectByName("token-vitals");
	if (!(strip instanceof Sprite)) throw Error("Barra ausente");
	scene.layoutFeedback(camera);
	const top = strip.center.y;
	expect(top).toBeLessThan(0);
	scene.layoutFeedback(camera, undefined, undefined, actor, front);
	expect(strip.center.y).toBeGreaterThan(1);
	expect(strip.position.z).toBeGreaterThan(0);
	expect(strip.material.depthTest).toBe(true);
	scene.layoutFeedback(camera, () => true, undefined, actor, front);
	expect(strip.center.y).toBeCloseTo(top);
	expect(strip.position.z).toBeCloseTo(0);
	scene.layoutFeedback(camera, undefined, undefined, front, actor);
	expect(strip.center.y).toBeGreaterThan(1);
	actor.visible = false;
	scene.layoutFeedback(camera, undefined, undefined, actor);
	expect(strip.center.y).toBeCloseTo(top);
	actor.visible = true;
	actor.position.x = 2;
	scene.layoutFeedback(camera, undefined, undefined, actor);
	expect(strip.center.y).toBeCloseTo(top);
	front.position.y = -3.95;
	actor.position.set(0, -3, -1);
	scene.layoutFeedback(camera, undefined, undefined, actor, front);
	expect(strip.center.y).toBeCloseTo(top);

	// No ângulo da estalagem, a borda inferior precisa passar acima do piso
	// mesmo quando a peça é grande e está girada.
	front.position.y = 0;
	front.scale.setScalar(1.35);
	front.rotation.y = Math.PI / 3;
	actor.position.set(0, 0, -1.6);
	camera.position.y = 3.7;
	camera.lookAt(0, 0, 0);
	scene.layoutFeedback(camera, undefined, undefined, actor, front);
	expect(strip.center.y).toBeGreaterThan(1);
	const lowerEdge = strip
		.getWorldPosition(new Vector3())
		.addScaledVector(
			new Vector3().setFromMatrixColumn(camera.matrixWorld, 1),
			-strip.center.y * strip.scale.y * front.scale.y,
		);
	expect(lowerEdge.y).toBeGreaterThan(0);
	expect(lowerEdge.project(camera).x).toBeCloseTo(0);
	scene.dispose();
});
