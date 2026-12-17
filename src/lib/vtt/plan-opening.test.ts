import { describe, expect, it } from "vitest";
import { viewportKeeping } from "./plan-camera";
import { planOpeningFocus } from "./plan-opening";
import type { VTTToken } from "./types";

const token = (id: string, x: number, extra: Partial<VTTToken> = {}) =>
	({
		id,
		sceneId: "cais",
		layer: "token",
		isHidden: false,
		isLocked: false,
		characterId: id,
		controlledBy: [],
		x,
		y: 10,
		...extra,
	}) as unknown as VTTToken;
const base = {
	sceneId: "cais",
	userId: "odila",
	canManage: false,
	characterOwners: [{ id: "minha", createdBy: "odila" }],
};

describe("planOpeningFocus", () => {
	it("prefere a própria peça, mesmo travada, e depois alguém do grupo", () => {
		const tokens = [token("colega", 1), token("minha", 2, { isLocked: true })];
		expect(planOpeningFocus({ ...base, tokens })).toEqual({
			rank: 2,
			point: { x: 2, y: 10 },
		});
		expect(planOpeningFocus({ ...base, tokens: [tokens[0]] })?.rank).toBe(1);
		expect(
			planOpeningFocus({ ...base, tokens, canManage: true })?.point.x,
		).toBe(1);
	});

	it("não leva a câmera até uma peça oculta, de outra cena ou sob a névoa", () => {
		const tokens = [
			token("oculta", 1, { isHidden: true }),
			token("mestre", 2, { layer: "gm" }),
			token("longe", 3, { sceneId: "farol" }),
			token("coberta", 4),
		];
		expect(
			planOpeningFocus({ ...base, tokens, covered: ({ x }) => x === 4 }),
		).toBeNull();
	});
});

describe("viewportKeeping", () => {
	const screen = { width: 400, height: 800 };
	const insets = { top: 100, right: 0, bottom: 150, left: 60 };
	const view = { x: 0, y: 0, scale: 1 };
	it("não mexe com a peça dentro da área livre", () => {
		expect(
			viewportKeeping({ x: 200, y: 400 }, view, screen, insets, 50),
		).toBeNull();
	});
	it("anda só o necessário para a peça sair de baixo das barras", () => {
		expect(
			viewportKeeping({ x: 200, y: 700 }, view, screen, insets, 50),
		).toEqual({ x: 0, y: -100, scale: 1 });
		expect(
			viewportKeeping({ x: 20, y: 120 }, view, screen, insets, 50),
		).toEqual({ x: 90, y: 30, scale: 1 });
	});
});
