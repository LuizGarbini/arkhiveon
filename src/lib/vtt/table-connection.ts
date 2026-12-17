import { create } from "zustand";

/**
 * O que dizer sobre a conexão da mesa. Um tropeço do canal de poucos segundos
 * não vira aviso; a queda sim, porque ninguém está vendo o que a pessoa faz.
 */
const SOCKET_GRACE_MS = 3000;
/** O navegador volta à rede antes do canal: espera os dois antes de comemorar. */
const SETTLE_MS = 600;
const BACK_MS = 7000;

interface TableConnection {
	lost: boolean;
	/** Voltou há pouco: o aviso some sozinho. */
	back: boolean;
	/** Um movimento feito sem rede voltou à posição salva. */
	moveUndone: boolean;
	setLink: (link: "up" | "reconnecting" | "offline") => void;
	markMoveUndone: () => void;
	dismiss: () => void;
	reset: () => void;
}

let linkTimer: ReturnType<typeof setTimeout> | undefined;
let backTimer: ReturnType<typeof setTimeout> | undefined;

export const useTableConnection = create<TableConnection>((set, get) => {
	const showBack = () => {
		clearTimeout(backTimer);
		set({ lost: false, back: true });
		backTimer = setTimeout(get().dismiss, BACK_MS);
	};
	const fall = () => {
		clearTimeout(backTimer);
		set({ lost: true, back: false });
	};
	return {
		lost: false,
		back: false,
		moveUndone: false,
		setLink(link) {
			clearTimeout(linkTimer);
			if (link === "offline") return fall();
			if (link === "up") {
				if (get().lost) linkTimer = setTimeout(showBack, SETTLE_MS);
			} else if (!get().lost) linkTimer = setTimeout(fall, SOCKET_GRACE_MS);
		},
		markMoveUndone() {
			set({ moveUndone: true });
			if (!get().lost) showBack();
		},
		dismiss() {
			clearTimeout(backTimer);
			set({ back: false, moveUndone: false });
		},
		reset() {
			clearTimeout(linkTimer);
			clearTimeout(backTimer);
			set({ lost: false, back: false, moveUndone: false });
		},
	};
});
