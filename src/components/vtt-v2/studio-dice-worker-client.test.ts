import { afterEach, describe, expect, it, vi } from "vitest";
import {
	canPrewarmDiceWorker,
	createDiceWorkerCache,
	simulateDiceInWorker,
} from "./studio-dice-worker-client";

function simulate() {
	const workers: FakeWorker[] = [];
	class FakeWorker {
		postMessage = vi.fn();
		terminate = vi.fn();
		onmessage?: (event: { data: unknown }) => void;
		onerror?: () => void;
		constructor() {
			workers.push(this);
		}
		done() {
			this.onmessage?.({ data: { frames: [], faces: [], contacts: {} } });
		}
	}
	vi.stubGlobal("Worker", FakeWorker);
	const cache = createDiceWorkerCache();
	const roll = (signal = new AbortController().signal) =>
		simulateDiceInWorker(
			{
				dice: [{ sides: 20, landed: 12 }],
				seed: 42,
				bounds: { halfLength: 5, halfWidth: 3 },
			},
			signal,
			cache,
		);
	return { workers, cache, roll };
}
afterEach(() => vi.unstubAllGlobals());

it("prepara um worker, reutiliza após o ataque e libera ao sair da mesa 3D", async () => {
	const { workers, cache, roll } = simulate();
	cache.activate();
	expect(workers).toHaveLength(1);
	expect(workers[0].postMessage).not.toHaveBeenCalled();
	const first = roll();
	workers[0].done();
	await first;
	const second = roll();
	workers[0].done();
	await second;
	expect(workers).toHaveLength(1);
	expect(workers[0].postMessage).toHaveBeenCalledTimes(2);
	cache.deactivate();
	expect(workers[0].terminate).toHaveBeenCalledOnce();
});
it("cancelar uma jogada paralela não interrompe o outro lançamento", async () => {
	const { workers, cache, roll } = simulate();
	cache.activate();
	const signal = new AbortController();
	const first = roll(signal.signal);
	const second = roll();
	expect(workers).toHaveLength(2);
	signal.abort();
	expect(await first).toBeNull();
	expect(workers[0].terminate).toHaveBeenCalledOnce();
	workers[1].done();
	expect(await second).not.toBeNull();
	const third = roll();
	expect(workers).toHaveLength(2);
	cache.deactivate();
	workers[1].done();
	await third;
	expect(workers[1].terminate).toHaveBeenCalledOnce();
});
it("descarta erros de preparação e de execução e preserva o uso avulso", async () => {
	const { workers, cache, roll } = simulate();
	cache.activate();
	workers[0].onerror?.();
	expect(workers[0].terminate).toHaveBeenCalledOnce();
	const first = roll();
	workers[1].onerror?.();
	expect(await first).toBeNull();
	expect(workers[1].terminate).toHaveBeenCalledOnce();
	cache.deactivate();
	const single = roll();
	workers[2].done();
	await single;
	expect(workers[2].terminate).toHaveBeenCalledOnce();
});

describe("canPrewarmDiceWorker", () => {
	it("aquece o worker sem informação de rede ou em rede rápida", () => {
		expect(canPrewarmDiceWorker(undefined)).toBe(true);
		expect(canPrewarmDiceWorker({ effectiveType: "4g" })).toBe(true);
	});

	it("deixa o download para a primeira rolagem em rede lenta ou com economia de dados", () => {
		expect(canPrewarmDiceWorker({ effectiveType: "3g" })).toBe(false);
		expect(canPrewarmDiceWorker({ effectiveType: "slow-2g" })).toBe(false);
		expect(canPrewarmDiceWorker({ effectiveType: "4g", saveData: true })).toBe(
			false,
		);
	});
});
