/// <reference lib="webworker" />

import { simulateDiceTray } from "./studio-dice-physics";
import type { DiceSimulationRequest } from "./studio-dice-worker-client";

const scope = self as DedicatedWorkerGlobalScope;

scope.onmessage = async (event: MessageEvent<DiceSimulationRequest>) => {
	const { dice, seed, bounds } = event.data;
	const trajectory = await simulateDiceTray(dice, seed, bounds).catch(
		() => null,
	);
	scope.postMessage(trajectory);
};
