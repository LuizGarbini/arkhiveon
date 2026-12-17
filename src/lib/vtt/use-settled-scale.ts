import { useSyncExternalStore } from "react";
import { useVTTStore } from "./vtt-store";

const SETTLE_MS = 140;
let settled = 1;

function subscribe(changed: () => void) {
	settled = useVTTStore.getState().viewport.scale;
	let timer: ReturnType<typeof setTimeout> | undefined;
	const stop = useVTTStore.subscribe((state, previous) => {
		if (state.viewport.scale === previous.viewport.scale) return;
		clearTimeout(timer);
		timer = setTimeout(() => {
			settled = useVTTStore.getState().viewport.scale;
			changed();
		}, SETTLE_MS);
	});
	return () => {
		clearTimeout(timer);
		stop();
	};
}

/**
 * O zoom depois que a mão para. Textos e traços com medida de tela (réguas,
 * moldes, trilhas) se refazem uma vez no fim do gesto, e não a cada quadro.
 */
export function useSettledScale() {
	return useSyncExternalStore(subscribe, () => settled);
}
