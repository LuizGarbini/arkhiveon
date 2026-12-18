import type { TrayDie } from "./studio-dice-model";
import type { TrayTrajectory } from "./studio-dice-physics";

export type DiceSimulationRequest = {
	dice: readonly TrayDie[];
	seed: number;
	bounds: { halfLength: number; halfWidth: number };
};

const SIMULATION_TIMEOUT_MS = 10_000;

function createWorker() {
	return new Worker(new URL("./studio-dice.worker.ts", import.meta.url), {
		type: "module",
	});
}

type NetworkHint = { saveData?: boolean; effectiveType?: string };

/**
 * O worker leva o motor de física inteiro (cerca de 780 kB compactados). Em
 * rede lenta ou com economia de dados, ele só é baixado na primeira rolagem,
 * para não disputar banda com o mapa e as miniaturas.
 */
export function canPrewarmDiceWorker(
	network: NetworkHint | undefined = typeof navigator === "undefined"
		? undefined
		: (navigator as Navigator & { connection?: NetworkHint }).connection,
) {
	if (!network) return true;
	if (network.saveData) return false;
	return !["slow-2g", "2g", "3g"].includes(network.effectiveType ?? "");
}

// Uma única reserva por mesa. Cada cálculo tem uso exclusivo do worker.
// Cancelamentos, falhas e cálculos paralelos não contaminam a próxima jogada.
export function createDiceWorkerCache() {
	let idle: Worker | undefined;
	let enabled = false;
	function discard() {
		idle?.terminate();
		idle = undefined;
	}
	function release(worker: Worker) {
		if (!enabled || idle) {
			worker.terminate();
			return;
		}
		worker.onmessage = null;
		worker.onerror = worker.onmessageerror = () => {
			if (idle === worker) discard();
		};
		idle = worker;
	}
	return {
		activate() {
			enabled = true;
			if (idle || typeof Worker === "undefined") return;
			try {
				release(createWorker());
			} catch {
				// A bandeja ainda pode tentar iniciar um worker ao rolar.
			}
		},
		deactivate() {
			enabled = false;
			discard();
		},
		take() {
			const available = idle;
			idle = undefined;
			return available;
		},
		release,
	};
}

export type DiceWorkerCache = ReturnType<typeof createDiceWorkerCache>;

export async function simulateDiceInWorker(
	request: DiceSimulationRequest,
	signal: AbortSignal,
	cache?: DiceWorkerCache,
): Promise<TrayTrajectory | null> {
	if (signal.aborted || typeof Worker === "undefined") return null;

	const worker = cache?.take() ?? createWorker();
	let reusable = false;
	try {
		return await new Promise((resolve) => {
			function finish(trajectory: TrayTrajectory | null) {
				reusable = trajectory !== null;
				clearTimeout(timeout);
				signal.removeEventListener("abort", fail);
				resolve(trajectory);
			}
			const fail = () => finish(null);
			const timeout = setTimeout(fail, SIMULATION_TIMEOUT_MS);
			signal.addEventListener("abort", fail, { once: true });
			worker.onmessage = (event: MessageEvent<TrayTrajectory | null>) =>
				finish(event.data);
			worker.onerror = fail;
			worker.onmessageerror = fail;
			try {
				worker.postMessage(request);
			} catch {
				fail();
			}
		});
	} finally {
		if (cache && reusable && !signal.aborted) cache.release(worker);
		else worker.terminate();
	}
}
