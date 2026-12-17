// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { startPlanRenderer } from "./plan-renderer";

const app = vi.hoisted(() => ({
	init: vi.fn<() => Promise<void>>(),
	destroy: vi.fn(),
	destroyStage: vi.fn(),
}));
vi.mock("pixi.js", () => ({
	Application: class {
		canvas = document.createElement("canvas");
		stage = { destroy: app.destroyStage };
		init = app.init;
		destroy = () => {
			app.destroy();
			this.canvas.remove();
		};
	},
}));
const mount = () => {
	const host = document.createElement("div");
	const attach = vi.fn();
	const failed = vi.fn();
	const stop = startPlanRenderer(host, attach, failed);
	return { host, attach, failed, stop };
};

beforeEach(() => {
	vi.useFakeTimers();
	app.init.mockResolvedValue(undefined);
});
afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
	vi.clearAllMocks();
});

it("só inicia a segunda montagem no ciclo de verificação do React", async () => {
	const old = mount();
	old.stop();
	const current = mount();
	await vi.advanceTimersByTimeAsync(30);
	expect(app.init).toHaveBeenCalledOnce();
	expect(current.attach).toHaveBeenCalledOnce();
	expect(old.attach).not.toHaveBeenCalled();
	expect(current.host.childElementCount).toBe(1);
	current.stop();
	expect(current.host.childElementCount).toBe(0);
	expect(app.destroy).toHaveBeenCalledOnce();
});
it("descarta a inicialização tardia depois de sair da mesa", async () => {
	let resolveInit = () => {};
	app.init.mockReturnValueOnce(
		new Promise<void>((resolve) => {
			resolveInit = resolve;
		}),
	);
	const old = mount();
	await vi.advanceTimersByTimeAsync(30);
	old.stop();
	resolveInit();
	await vi.advanceTimersByTimeAsync(1);
	expect(old.host.childElementCount).toBe(0);
	expect(old.attach).not.toHaveBeenCalled();
	expect(old.failed).not.toHaveBeenCalled();
	expect(app.destroy).toHaveBeenCalledOnce();
});
it("dispensa o palco sem renderer se o Pixi falhar e permite tentar novamente", async () => {
	vi.spyOn(console, "error").mockImplementation(() => {});
	app.init.mockRejectedValueOnce(new Error("WebGL"));
	const stale = mount();
	await vi.advanceTimersByTimeAsync(30);
	expect(stale.failed).toHaveBeenCalledWith(true);
	expect(app.destroyStage).toHaveBeenCalledOnce();
	stale.stop();
	const next = mount();
	await vi.advanceTimersByTimeAsync(30);
	expect(next.attach).toHaveBeenCalledOnce();
	expect(next.failed).not.toHaveBeenCalled();
	next.stop();
});
it("ignora a perda do contexto de uma sessão já desmontada", async () => {
	const current = mount();
	await vi.advanceTimersByTimeAsync(30);
	const canvas = current.host.querySelector("canvas");
	canvas?.dispatchEvent(new Event("webglcontextlost"));
	expect(current.failed).toHaveBeenCalledTimes(1);
	current.stop();
	canvas?.dispatchEvent(new Event("webglcontextlost"));
	expect(current.failed).toHaveBeenCalledTimes(1);
});
