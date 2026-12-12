import type { TrayDie } from "./studio-dice-model";
import type { TrayTrajectory } from "./studio-dice-physics";

export type DiceSimulationRequest = {
	dice: readonly TrayDie[];
	seed: number;
	bounds: { halfLength: number; halfWidth: number };
};

const SIMULATION_TIMEOUT_MS = 10_000;

export async function simulateDiceInWorker(
	request: DiceSimulationRequest,
	signal: AbortSignal,
): Promise<TrayTrajectory | null> {
	if (signal.aborted || typeof Worker === "undefined") return null;

	const worker = new Worker(
		new URL("./studio-dice.worker.ts", import.meta.url),
		{
			type: "module",
		},
	);
	try {
		return await new Promise((resolve) => {
			function finish(trajectory: TrayTrajectory | null) {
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
		worker.terminate();
	}
}
