import { useCallback, useSyncExternalStore } from "react";

/**
 * Celular em pé ou deitado: as ferramentas descem para a borda de baixo e o
 * mapa fica com o resto. É o mesmo corte escrito em `vtt.css`.
 */
export const COMPACT_TABLE =
	"(max-width: 639px), (max-width: 1023px) and (max-height: 500px)";
/** Abaixo disto a barra de ferramentas e a pilha de baixo dividem a tela. */
const NARROW_TABLE = "(max-width: 1023px)";

function useMediaMatch(media: string) {
	const watch = useCallback(
		(notify: () => void) => {
			const query = window.matchMedia?.(media);
			query?.addEventListener?.("change", notify);
			return () => query?.removeEventListener?.("change", notify);
		},
		[media],
	);
	return useSyncExternalStore(
		watch,
		() => window.matchMedia?.(media)?.matches ?? false,
		() => false,
	);
}

export const useCompactTable = () => useMediaMatch(COMPACT_TABLE);
export const useNarrowTable = () => useMediaMatch(NARROW_TABLE);
