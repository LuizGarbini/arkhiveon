// @vitest-environment jsdom
import { assert, describe, expect, it, vi } from "vitest";
import {
	createFrameWriter,
	createPlanFingers,
	edgePush,
	edgeRest,
	touchedPiece,
} from "./plan-gesture";

const view = { x: 30, y: -20, scale: 0.5 };
const world = (
	from: { x: number; y: number; scale: number },
	at: { x: number; y: number },
) => ({ x: (at.x - from.x) / from.scale, y: (at.y - from.y) / from.scale });

function pinching() {
	const fingers = createPlanFingers();
	expect(fingers.down(1, { x: 100, y: 200 }, true, view)).toBe("first");
	expect(fingers.down(2, { x: 200, y: 200 }, false, view)).toBe("camera");
	return fingers;
}

describe("dedos sobre a planta", () => {
	it("o dedo que pousou numa barra não é da mesa", () => {
		const fingers = createPlanFingers();
		fingers.down(1, { x: 100, y: 200 }, true, view);
		expect(fingers.has(1)).toBe(true);
		expect(fingers.has(2)).toBe(false);
		fingers.up(1, view);
		expect(fingers.has(1)).toBe(false);
	});

	it("um dedo só não mexe na câmera", () => {
		const fingers = createPlanFingers();
		fingers.down(1, { x: 100, y: 200 }, true, view);
		expect(fingers.move(1, { x: 180, y: 260 }, 0)).toBeNull();
		expect(fingers.up(1, view)).toBe(false);
	});

	it("a pinça amplia sem soltar o que está sob os dedos, e arrasta junto", () => {
		const fingers = pinching();
		fingers.move(1, { x: 90, y: 250 }, 0);
		const next = fingers.move(2, { x: 290, y: 250 }, 0);
		assert(next);
		expect(next.scale).toBeCloseTo(1);
		const before = world(view, { x: 150, y: 200 });
		const after = world(next, { x: 190, y: 250 });
		expect(after.x).toBeCloseTo(before.x);
		expect(after.y).toBeCloseTo(before.y);
	});

	it("dois dedos juntos só deslizam, sem tremer o zoom", () => {
		const fingers = createPlanFingers();
		fingers.down(1, { x: 100, y: 200 }, true, view);
		fingers.down(2, { x: 120, y: 200 }, false, view);
		fingers.move(1, { x: 150, y: 220 }, 0);
		expect(fingers.move(2, { x: 176, y: 220 }, 0)).toEqual({
			x: view.x + 53,
			y: view.y + 20,
			scale: view.scale,
		});
	});

	it("respeita o limite de afastar, mas não força quem já passou dele", () => {
		const close = (limit: number) => {
			const fingers = pinching();
			return fingers.move(2, { x: 140, y: 200 }, limit)?.scale;
		};
		expect(close(0.3)).toBeCloseTo(0.3);
		expect(close(0.9)).toBe(view.scale);
	});

	it("levantar um dedo não deixa o outro agir até todos saírem", () => {
		const fingers = pinching();
		expect(fingers.up(2, view)).toBe(true);
		expect(fingers.camera).toBe(true);
		expect(fingers.move(1, { x: 10, y: 10 }, 0)).toBeNull();
		expect(fingers.up(1, view)).toBe(true);
		expect(fingers.camera).toBe(false);
		expect(fingers.down(3, { x: 0, y: 0 }, true, view)).toBe("first");
	});

	it("pousar o dedo de novo retoma a pinça de onde a câmera está", () => {
		const fingers = pinching();
		fingers.up(2, view);
		const now = { x: 5, y: 5, scale: 2 };
		expect(fingers.down(4, { x: 300, y: 200 }, false, now)).toBe("camera");
		expect(fingers.move(4, { x: 300, y: 200 }, 0)).toEqual(now);
	});

	it("um toque novo e único descarta dedos que o sistema engoliu", () => {
		pinching();
		const fingers = pinching();
		expect(fingers.down(9, { x: 0, y: 0 }, true, view)).toBe("first");
		expect(fingers.camera).toBe(false);
	});
});

describe("escrita por quadro", () => {
	it("grava só a última vista, e descarta a que foi cancelada", () => {
		vi.useFakeTimers({
			toFake: ["requestAnimationFrame", "cancelAnimationFrame"],
		});
		const write = vi.fn();
		const writer = createFrameWriter<number>(write);
		writer.push(1);
		writer.push(2);
		vi.advanceTimersToNextFrame();
		expect(write.mock.calls).toEqual([[2]]);
		writer.push(3);
		writer.flush();
		writer.push(4);
		writer.drop();
		vi.advanceTimersToNextFrame();
		expect(write.mock.calls).toEqual([[2], [3]]);
		vi.useRealTimers();
	});
});

describe("toque nas peças", () => {
	const small = { id: "lia", x: 100, y: 100, radius: 32 };
	it("de longe, o alvo tem 22 px de raio; de perto, o tamanho da peça", () => {
		expect(touchedPiece({ x: 240, y: 100 }, [small], 0.15)?.id).toBe("lia");
		expect(touchedPiece({ x: 260, y: 100 }, [small], 0.15)).toBeUndefined();
		expect(touchedPiece({ x: 135, y: 100 }, [small], 1)).toBeUndefined();
	});
	it("entre vizinhas, vale a mais próxima do dedo, não a de cima", () => {
		const other = { id: "marujo", x: 164, y: 100, radius: 32 };
		const order = [small, other];
		expect(touchedPiece({ x: 120, y: 100 }, order, 0.15)?.id).toBe("lia");
		expect(touchedPiece({ x: 150, y: 100 }, order, 0.15)?.id).toBe("marujo");
	});
});

describe("peça na borda", () => {
	const area = { left: 60, right: 390, top: 110, bottom: 700 };
	const inside = { x: 200, y: 400 };
	it("a câmera só anda perto da borda, e mais quanto mais perto", () => {
		expect(edgePush(inside, inside, area, 16)).toEqual({ x: 0, y: 0 });
		const near = edgePush({ x: 370, y: 400 }, inside, area, 16);
		const past = edgePush({ x: 390, y: 400 }, inside, area, 16);
		expect(near.x).toBeLessThan(0);
		expect(past.x).toBeLessThan(near.x);
		expect(edgePush({ x: 200, y: 112 }, inside, area, 16).y).toBeGreaterThan(0);
	});
	it("pegar a peça já na borda não faz o mapa fugir", () => {
		const start = { x: 375, y: 400 };
		const along = { x: 377, y: 360 };
		const rest = edgeRest(start, along, area);
		expect(rest).toEqual({ x: 375, y: 360 });
		expect(edgePush(along, rest, area, 16)).toEqual({ x: 0, y: 0 });
		expect(edgePush({ x: 365, y: 360 }, rest, area, 16).x).toBe(0);
		// Ir mais para fora ainda leva o mapa junto.
		expect(edgePush({ x: 385, y: 360 }, rest, area, 16).x).toBeLessThan(0);
		// Entrou no mapa e voltou: vale a borda inteira de novo.
		const back = edgeRest(rest, { x: 300, y: 360 }, area);
		expect(edgePush({ x: 372, y: 360 }, back, area, 16).x).toBeLessThan(0);
	});
	it("numa faixa estreita demais, fica parada", () => {
		const strip = { ...area, top: 110, bottom: 200 };
		expect(edgePush({ x: 200, y: 112 }, inside, strip, 16).y).toBe(0);
	});
});
