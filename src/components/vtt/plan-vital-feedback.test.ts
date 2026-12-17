// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useOutcomeAnnouncer } from "@/lib/vtt/outcome-announcer";
import type { ActiveTokenOutcome } from "@/lib/vtt/token-outcomes";
import type { VTTFogPath, VTTToken } from "@/lib/vtt/types";
import { mountPlanVitalFeedback } from "./plan-vital-feedback";

function setup() {
	const host = document.createElement("div");
	const sprite = { x: 80, y: 120, visible: true };
	const scene = {
		id: "scene",
		gridSize: 50,
		fogEnabled: false,
		fogExploration: false,
	};
	const token: VTTToken = {
		id: "target",
		sceneId: scene.id,
		layer: "token",
		x: 80,
		y: 120,
		name: "Vigia",
		sizeCells: 1,
		rotation: 0,
		elevation: 0,
		conditions: [],
		auras: [],
		visionRange: 6,
		isLocked: false,
		isHidden: false,
		controlledBy: [],
	};
	const frame = {
		scene,
		screen: { width: 320, height: 640 },
		state: {
			isGM: false,
			activeSceneId: scene.id,
			fogPaths: [] as VTTFogPath[],
			fogLoadStatus: "ready",
			tokens: [token],
			viewport: { x: 0, y: 0, scale: 1 },
		},
		visionReady: true,
		sees: vi.fn(() => true),
		sprites: new Map([[token.id, sprite]]),
	};
	const layer = mountPlanVitalFeedback(host, () => frame);
	const sync = (current: number, temporary = 0) =>
		layer.sync(
			scene.id,
			frame.state.isGM,
			new Map([[token.id, { current, temporary, max: 24 }]]),
		);
	sync(20);
	return { layer, host, sprite, scene, token, frame, sync };
}
afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe("mudanças de PV na planta", () => {
	it("segue a posição real, o zoom e o prazo mesmo quando o token é redesenhado", () => {
		vi.useFakeTimers();
		const { host, layer, sprite, frame, sync } = setup();
		expect(host.childElementCount).toBe(0);
		sync(15);
		expect(host.textContent).toBe("−5");
		const label = host.querySelector("div");
		expect(label?.style.transform).toBe("translate(80px,81px)");
		sprite.x = 104;
		frame.state.viewport = { x: 20, y: 10, scale: 2 };
		layer.paint();
		expect(label?.style.transform).toBe("translate(228px,186px)");
		sprite.x = 200;
		layer.paint();
		expect(label?.hidden).toBe(true);
		sprite.x = 80;
		layer.paint();
		expect(label?.hidden).toBe(false);
		vi.advanceTimersByTime(900);
		sync(15);
		vi.advanceTimersByTime(350);
		layer.paint();
		expect(host.childElementCount).toBe(0);
		sync(18, 3);
		expect(host.textContent).toBe("+3+3PV temp.");
		sync(16, 0);
		expect(host.textContent).toBe("−5");
		layer.dispose();
		expect(host.childElementCount).toBe(0);
	});
	it("descarta o evento ao perder a visibilidade e não reproduz ao voltar", () => {
		const { host, layer, scene, frame, sync, token } = setup();
		scene.fogEnabled = true;
		sync(14);
		expect(host.textContent).toBe("");
		frame.state.fogPaths = [
			{
				id: "room",
				mode: "reveal",
				type: "rect",
				x: 50,
				y: 50,
				width: 100,
				height: 100,
			},
		];
		sync(14);
		expect(host.textContent).toBe("");
		sync(12);
		expect(host.textContent).toBe("−2");
		token.targetX = 170;
		layer.paint();
		expect(host.textContent).toBe("");
		token.targetX = 80;
		sync(12);
		expect(host.textContent).toBe("");
		sync(13);
		expect(host.textContent).toBe("+1");
		frame.state.fogLoadStatus = "loading";
		layer.paint();
		expect(host.textContent).toBe("");
		frame.state.fogLoadStatus = "ready";
		frame.visionReady = false;
		sync(17);
		expect(host.textContent).toBe("");
		layer.dispose();
	});
	it("considera visão ativa e a posição intermediária mesmo para uma ficha controlada", () => {
		const { host, layer, scene, sprite, frame, sync, token } = setup();
		scene.fogEnabled = scene.fogExploration = true;
		token.controlledBy = ["player"];
		frame.sees.mockReturnValue(false);
		sync(10);
		expect(host.childElementCount).toBe(0);
		frame.sees.mockReturnValue(true);
		sync(11);
		expect(host.textContent).toBe("+1");
		sprite.x = 100;
		frame.sees.mockReturnValueOnce(true).mockReturnValueOnce(false);
		layer.paint();
		expect(host.childElementCount).toBe(0);
		sync(11);
		expect(host.childElementCount).toBe(0);
		layer.dispose();
	});
	it("apaga ao ocultar, ao mudar de papel ou cena e ao trocar de aba", () => {
		const { host, layer, token, frame, scene, sync } = setup();
		sync(17);
		token.isHidden = true;
		layer.paint();
		expect(host.textContent).toBe("");
		frame.state.isGM = true;
		sync(15);
		expect(host.textContent).toBe("");
		sync(17);
		expect(host.textContent).toBe("+2");
		document.dispatchEvent(new Event("visibilitychange"));
		expect(host.textContent).toBe("");
		sync(16);
		expect(host.textContent).toBe("−1");
		scene.id = frame.state.activeSceneId = token.sceneId = "other";
		sync(12);
		expect(host.textContent).toBe("");
		layer.dispose();
	});
});

describe("resultados na planta", () => {
	beforeEach(() => void vi.useFakeTimers());
	// A fala agrupada é uma só para a mesa: esvazie-a entre os testes.
	afterEach(() => void vi.advanceTimersByTime(500));
	const outcome = (
		next: Partial<ActiveTokenOutcome> = {},
	): ActiveTokenOutcome => ({
		id: crypto.randomUUID(),
		tokenId: "target",
		verdict: "failed",
		started: performance.now(),
		...next,
	});
	function withOutcomes() {
		const table = setup();
		let list: readonly ActiveTokenOutcome[] = [];
		table.layer.dispose();
		const layer = mountPlanVitalFeedback(
			table.host,
			() => table.frame,
			() => list,
		);
		const sync = (current: number) =>
			layer.sync(
				table.scene.id,
				table.frame.state.isGM,
				new Map([["target", { current, temporary: 0, max: 24 }]]),
			);
		const blind = () =>
			layer.sync(table.scene.id, table.frame.state.isGM, new Map());
		return {
			...table,
			layer,
			sync,
			blind,
			show(...items: ActiveTokenOutcome[]) {
				list = [...list, ...items];
				layer.paint();
			},
		};
	}

	it("junta o resultado e a mudança real de PV no mesmo rótulo", () => {
		const { host, layer, sync, show } = withOutcomes();
		sync(20);
		show(outcome({ damage: 28 }));
		// Com a barra à vista, vale o que ela perdeu, não o dano declarado.
		expect(host.textContent).toBe("Falhou");
		sync(0);
		expect(host.textContent).toBe("Falhou−20");
		expect(host.childElementCount).toBe(1);
		expect(host.querySelector("svg path")).not.toBeNull();
		vi.advanceTimersByTime(2400);
		layer.paint();
		expect(host.childElementCount).toBe(0);
		layer.dispose();
	});

	it("sem PV à vista usa o dano do histórico e diz quando não houve dano", () => {
		const { host, layer, blind, show } = withOutcomes();
		blind();
		show(outcome({ verdict: undefined, damage: 8 }));
		expect(host.textContent).toBe("−8");
		show(outcome({ verdict: "passed", damage: 0 }));
		expect(host.textContent).toBe("PassouSem dano");
		layer.dispose();
	});

	it.each([
		["peça oculta", { isHidden: true }],
		["camada do mestre", { layer: "gm" as const }],
	])("%s: o mestre vê, o jogador não", (_, hidden) => {
		for (const isGM of [false, true]) {
			const { host, layer, blind, show, frame, token } = withOutcomes();
			Object.assign(token, hidden);
			frame.state.isGM = isGM;
			blind();
			show(outcome());
			expect(host.textContent).toBe(isGM ? "Falhou" : "");
			layer.dispose();
		}
	});

	it("sob a névoa o jogador não vê nem ouve, e o aviso não volta ao revelar", () => {
		const { host, layer, blind, show, scene, frame, token } = withOutcomes();
		useOutcomeAnnouncer.setState({ text: "" });
		scene.fogEnabled = scene.fogExploration = true;
		frame.sees.mockReturnValue(false);
		blind();
		show(outcome());
		frame.sees.mockReturnValue(true);
		layer.paint();
		vi.advanceTimersByTime(500);
		expect(host.textContent).toBe("");
		expect(useOutcomeAnnouncer.getState().text).toBe("");

		show(outcome({ verdict: "passed" }));
		vi.advanceTimersByTime(500);
		expect(host.textContent).toBe("Passou");
		expect(useOutcomeAnnouncer.getState().text).toBe(`Passou: ${token.name}.`);
		layer.paint();
		layer.dispose();
	});

	it("não reapresenta o que já estava na mesa ao abrir a planta", () => {
		const { host, frame, scene } = setup();
		const standing = [outcome()];
		const layer = mountPlanVitalFeedback(
			host,
			() => frame,
			() => standing,
		);
		layer.sync(scene.id, false, new Map());
		expect(host.textContent).toBe("");
		layer.dispose();
	});
});
