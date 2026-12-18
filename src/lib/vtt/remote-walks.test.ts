// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readDragBatch } from "./drag-broadcast";
import { createRemoteWalks } from "./remote-walks";
import type { VTTToken } from "./types";
import { useVTTStore } from "./vtt-store";

const initial = useVTTStore.getState();
const a = { x: 408, y: 312 },
	b = { x: 504, y: 360 },
	c = { x: 552, y: 408 },
	d = { x: 552, y: 456 };
const step = { x: 456, y: 360 };
const base: VTTToken = {
	id: "maga",
	sceneId: "sala",
	layer: "token",
	name: "Maga",
	...a,
	rotation: 110,
	sizeCells: 1,
	elevation: 0,
	conditions: [],
	auras: [],
	visionRange: 6,
	isHidden: false,
	isLocked: false,
	controlledBy: [],
};
const board = useVTTStore.getState;
const piece = () => board().tokens[0];
let moves: ReturnType<typeof createRemoteWalks>;
beforeEach(() => {
	vi.useFakeTimers();
	useVTTStore.setState(initial, true);
	board().setActiveSceneId("sala");
	board().setTokens([base]);
	moves = createRemoteWalks("sala");
});
afterEach(() => {
	moves.dispose();
	useVTTStore.setState(initial, true);
	vi.useRealTimers();
});
function announce(path: (typeof a)[], author = "jogador") {
	const target = path[path.length - 1];
	const batch = readDragBatch({
		moves: [{ tokenId: base.id, ...target, path }],
	});
	board().setTokenTargetPositions(batch);
	moves.observe(batch, author);
}
function confirm(point: typeof a, rotation: number, hpCurrent = 14) {
	const patch = {
		...point,
		targetX: point.x,
		targetY: point.y,
		rotation,
		hpCurrent,
	};
	board().updateToken(base.id, moves.reconcile(piece(), patch));
}
it("mantém o destino novo enquanto chegam os PV e o primeiro trecho gravado", () => {
	announce([a, step, b]);
	announce([b, c]);
	expect(piece().travelPath).toEqual([b, c]);
	const path = piece().travelPath;
	confirm(b, 90);
	expect(piece()).toMatchObject({
		...b,
		targetX: c.x,
		targetY: c.y,
		rotation: 90,
		hpCurrent: 14,
	});
	expect(piece().travelPath).toBe(path);
	vi.advanceTimersByTime(630);
	confirm(c, 135, 11);
	vi.runAllTimers();
	expect(piece()).toMatchObject({
		...c,
		targetX: c.x,
		targetY: c.y,
		rotation: 135,
		hpCurrent: 11,
	});
});
it("respeita a confirmação depois de a fila agrupar três ordens", () => {
	announce([a, step, b]);
	announce([b, c]);
	announce([c, d]);
	confirm(b, 90);
	expect(piece().targetY).toBe(d.y);
	confirm(d, 180);
	vi.runAllTimers();
	expect(piece()).toMatchObject({
		...d,
		targetX: d.x,
		targetY: d.y,
		rotation: 180,
	});
});
it("se a última confirmação se perder, volta à posição que o banco confirmou", () => {
	announce([a, step, b]);
	announce([b, c]);
	confirm(b, 90);
	vi.runAllTimers();
	expect(piece()).toMatchObject({ ...b, targetX: b.x, targetY: b.y });
	expect(piece().travelPath).toBeUndefined();
});
it("uma correção diferente da ordem anterior vale imediatamente", () => {
	announce([a, step, b]);
	announce([b, c]);
	confirm(b, 270);
	expect(piece()).toMatchObject({
		...b,
		rotation: 270,
		targetX: b.x,
		targetY: b.y,
	});
});
it("não mistura ordens de jogadores diferentes nem reinterpreta o arrasto da planta", () => {
	announce([a, step, b]);
	announce([b, c], "mestre");
	confirm(b, 90);
	expect(piece().targetX).toBe(b.x);
	announce([b, c]);
	board().setTokenTargetPosition(base.id, 10, 20);
	confirm(c, 135);
	expect(piece().targetY).toBe(c.y);
});
it("uma volta explícita à casa anterior prevalece até sem a última gravação", () => {
	announce([a, step, b]);
	announce([b, c]);
	confirm(b, 90);
	board().setTokenTargetPositions([{ tokenId: base.id, ...b }]);
	expect(piece().targetX).toBe(b.x);
	expect(piece().travelPath).toBeUndefined();
});
it("uma nova rota ou o fim da sessão não recebem correções pendentes", () => {
	announce([a, step, b]);
	announce([b, c]);
	confirm(b, 90);
	announce([c, d]);
	vi.advanceTimersByTime(500);
	expect(piece().targetY).toBe(d.y);
	confirm(c, 135);
	moves.dispose();
	expect(vi.getTimerCount()).toBe(0);
	vi.runAllTimers();
	expect(piece().targetY).toBe(d.y);
});

it("também permite percorrer o caminho de volta antes de confirmar a ida", () => {
	announce([a, step, b]);
	announce([b, step, a]);
	confirm(b, 90);
	expect(piece()).toMatchObject({ ...b, targetX: a.x, targetY: a.y });
	confirm(a, 315);
	expect(piece()).toMatchObject({
		...a,
		targetX: a.x,
		targetY: a.y,
		rotation: 315,
	});
	expect(vi.getTimerCount()).toBe(0);
});
it("descarta o prazo anterior se outra cena tiver assumido a mesa", () => {
	announce([a, step, b]);
	announce([b, c]);
	confirm(b, 90);
	const snapshot = piece();
	board().setActiveSceneId("outra");
	board().setTokens([{ ...snapshot, sceneId: "outra" }]);
	vi.runAllTimers();
	expect(piece().targetX).toBe(c.x);
});
it("não puxa de volta uma peça sob o ponteiro local", () => {
	announce([a, step, b]);
	announce([b, c]);
	confirm(b, 90);
	useVTTStore.setState({ draggedTokenId: base.id });
	vi.runAllTimers();
	expect(piece().targetX).toBe(c.x);
});

it("arrasto sem gravação volta à posição salva", () => {
	const drag = [{ tokenId: base.id, ...c }];
	board().setTokenTargetPositions(drag);
	moves.observe(drag, "jogador");
	vi.advanceTimersByTime(4000);
	// Ainda arrastando: o prazo recomeça a cada mensagem.
	moves.observe(drag, "jogador");
	vi.advanceTimersByTime(4000);
	expect(piece()).toMatchObject({ targetX: c.x, targetY: c.y });
	vi.advanceTimersByTime(2000);
	expect(piece()).toMatchObject({ ...a, targetX: a.x, targetY: a.y });
});
