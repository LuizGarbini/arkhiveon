// @vitest-environment jsdom
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import StudioDiceTray from "./studio-dice-tray";
import { createDiceWorkerCache } from "./studio-dice-worker-client";

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	vi.useRealTimers();
});

it("adianta a rolagem em preparação e mantém o total e os d20 visíveis até fechar", async () => {
	vi.stubGlobal("matchMedia", () => ({ matches: false }));
	vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(500);
	vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(800);
	const postMessage = vi.fn();
	const terminate = vi.fn();
	vi.stubGlobal(
		"Worker",
		class {
			postMessage = postMessage;
			terminate = terminate;
		},
	);
	const close = vi.fn();
	const settle = vi.fn();
	render(
		<StudioDiceTray
			dice={[
				{ sides: 20, landed: 4, keep: "discarded" },
				{ sides: 20, landed: 18, keep: "kept" },
			]}
			total={23}
			seed={1}
			onClose={close}
			onSettle={settle}
		/>,
	);

	expect(postMessage).toHaveBeenCalledWith(
		expect.objectContaining({
			seed: 1,
			dice: expect.arrayContaining([{ sides: 20, landed: 18, keep: "kept" }]),
		}),
	);
	fireEvent.click(screen.getByRole("button", { name: "Ver resultado" }));
	await Promise.resolve();
	expect(terminate).toHaveBeenCalledOnce();
	expect(screen.getByText("Resultado: 23")).toBeTruthy();
	expect(screen.getByText("18 mantido")).toBeTruthy();
	expect(screen.getByText(/4 descartado/)).toBeTruthy();
	expect(settle).toHaveBeenCalledOnce();
	expect(close).not.toHaveBeenCalled();

	fireEvent.click(screen.getByRole("button", { name: "Fechar rolagem" }));
	expect(close).toHaveBeenCalledOnce();
	expect(settle).toHaveBeenCalledOnce();
});

it("mostra a fórmula e o total mesmo sem peças físicas para o dado", () => {
	const settle = vi.fn();
	render(
		<StudioDiceTray
			dice={[]}
			total={7}
			seed={1}
			context={{ formula: "1d7", shownCount: 0, rolledCount: 1 }}
			onClose={vi.fn()}
			onSettle={settle}
		/>,
	);
	expect(screen.getByText("Resultado: 7")).toBeTruthy();
	expect(screen.getByText("1d7")).toBeTruthy();
	expect(settle).toHaveBeenCalledOnce();
});

it("mostra o resultado em tempo para a próxima rolagem mesmo se a física estiver demorando", async () => {
	vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
	vi.stubGlobal("matchMedia", () => ({ matches: false }));
	vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(390);
	vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(844);
	const terminate = vi.fn();
	vi.stubGlobal(
		"Worker",
		class {
			postMessage = vi.fn();
			terminate = terminate;
		},
	);
	const onClose = vi.fn();
	const onSettle = vi.fn();
	const dice = [{ sides: 6 as const, landed: 4 }];
	const props = { dice, total: 4, seed: 1, onClose, onSettle };
	const view = render(<StudioDiceTray {...props} />);
	await act(async () => {
		await vi.advanceTimersByTimeAsync(1500);
	});
	expect(screen.getByText("Preparando dados…")).toBeTruthy();
	view.rerender(<StudioDiceTray {...props} waiting={2} />);
	expect(screen.getByText("2 rolagens na fila")).toBeTruthy();
	await act(async () => {
		await vi.advanceTimersByTimeAsync(1150);
	});
	expect(onSettle).toHaveBeenCalledOnce();
	expect(terminate).toHaveBeenCalledOnce();
	expect(screen.getByText("Resultado: 4")).toBeTruthy();
	await act(async () => {
		await vi.advanceTimersByTimeAsync(880);
	});
	expect(onClose).toHaveBeenCalledOnce();
});

it("acelera um resultado já aberto sem reiniciar seu prazo", () => {
	vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
	const onClose = vi.fn();
	const onSettle = vi.fn();
	const dice: [] = [];
	const props = { dice, total: 7, seed: 1, onClose, onSettle };
	const view = render(<StudioDiceTray {...props} />);
	act(() => {
		vi.advanceTimersByTime(700);
	});
	view.rerender(<StudioDiceTray {...props} waiting={1} />);
	act(() => {
		vi.advanceTimersByTime(199);
	});
	expect(onClose).not.toHaveBeenCalled();
	act(() => {
		vi.advanceTimersByTime(2);
	});
	expect(onClose).toHaveBeenCalledOnce();
	expect(onSettle).toHaveBeenCalledOnce();
});

it("conclui a rolagem em curso ao ativar movimento reduzido", async () => {
	const motion = Object.assign(new EventTarget(), { matches: false });
	vi.stubGlobal("matchMedia", () => motion);
	vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(390);
	vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(844);
	const terminate = vi.fn();
	const postMessage = vi.fn();
	vi.stubGlobal(
		"Worker",
		class {
			postMessage = postMessage;
			terminate = terminate;
		},
	);
	const settle = vi.fn();
	render(
		<StudioDiceTray
			dice={[{ sides: 20, landed: 18 }]}
			total={23}
			seed={1}
			context={{ formula: "1d20+5", rolledCount: 1, shownCount: 1 }}
			onClose={vi.fn()}
			onSettle={settle}
		/>,
	);

	expect(postMessage).toHaveBeenCalledOnce();
	expect(screen.getByText("Preparando dados…")).toBeTruthy();
	const reduce = Object.assign(new Event("change"), { matches: true });
	await act(async () => {
		motion.dispatchEvent(reduce);
	});
	expect(terminate).toHaveBeenCalledOnce();
	expect(settle).toHaveBeenCalledOnce();
	expect(screen.getByText("Resultado: 23")).toBeTruthy();
	expect(screen.getByText("1d20+5")).toBeTruthy();
	expect(document.querySelector("canvas")).toBeNull();
	await act(async () => {
		motion.dispatchEvent(reduce);
	});
	expect(settle).toHaveBeenCalledOnce();
});

it("conserva o atalho de revisão durante o foco e não confirma ao expirar", () => {
	vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
	const onClose = vi.fn();
	const review = vi.fn();
	render(
		<StudioDiceTray
			dice={[]}
			total={5}
			seed={1}
			onClose={onClose}
			action={{
				label: "Revisar dano",
				name: "Revisar dano da rolagem",
				run: review,
			}}
		/>,
	);
	const shortcut = screen.getByRole("button", {
		name: "Revisar dano da rolagem",
	});
	act(() => {
		vi.advanceTimersByTime(3500);
	});
	expect(onClose).not.toHaveBeenCalled();
	fireEvent.focus(shortcut);
	act(() => {
		vi.advanceTimersByTime(2200);
	});
	expect(onClose).not.toHaveBeenCalled();
	fireEvent.blur(shortcut);
	act(() => {
		vi.advanceTimersByTime(10);
	});
	expect(onClose).toHaveBeenCalledOnce();
	expect(review).not.toHaveBeenCalled();
});

it("preserva a física preparada na remontagem imediata da bandeja ao vivo", async () => {
	vi.stubGlobal("matchMedia", () => ({ matches: false }));
	vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(390);
	vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(844);
	const postMessage = vi.fn();
	const terminate = vi.fn();
	vi.stubGlobal(
		"Worker",
		class {
			postMessage = postMessage;
			terminate = terminate;
		},
	);
	const cache = createDiceWorkerCache();
	cache.activate();
	const view = render(
		<StrictMode>
			<StudioDiceTray
				dice={[{ sides: 20, landed: 17 }]}
				total={17}
				seed={2}
				workerCache={cache}
				onClose={vi.fn()}
			/>
		</StrictMode>,
	);
	await act(async () => {
		await Promise.resolve();
	});
	expect(postMessage).toHaveBeenCalledOnce();
	expect(terminate).not.toHaveBeenCalled();
	view.unmount();
	cache.deactivate();
	await act(async () => {
		await Promise.resolve();
	});
	expect(terminate).toHaveBeenCalledOnce();
});
