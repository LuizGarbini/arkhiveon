import type { VTTRulerMeasurement } from "./types";
import { useVTTStore } from "./vtt-store";

/** Envia mudanças de pontos na hora e limita o movimento da ponta a 25 Hz. */
export function subscribeRulerBroadcast(
	send: (measurement: VTTRulerMeasurement | null) => void,
) {
	let lastSent = -Infinity;
	let pending: ReturnType<typeof setTimeout> | undefined;
	const unsubscribe = useVTTStore.subscribe((state, previous) => {
		const measurement = state.activeMeasurement;
		const before = previous.activeMeasurement;
		if (measurement === before) return;
		clearTimeout(pending);
		const flush = () => {
			lastSent = Date.now();
			send(useVTTStore.getState().activeMeasurement);
		};
		const structural =
			!measurement ||
			!before ||
			measurement.pinned !== before.pinned ||
			measurement.waypoints?.length !== before.waypoints?.length;
		const delay = 40 - (Date.now() - lastSent);
		if (structural || delay <= 0) flush();
		else pending = setTimeout(flush, delay);
	});
	return () => {
		unsubscribe();
		clearTimeout(pending);
	};
}
