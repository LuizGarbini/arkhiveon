import { create } from "zustand";

/**
 * Importar uma aventura grava as passagens depois das cenas. A cena que já
 * está aberta precisa saber disso para ler de novo.
 */
export const usePassageLinks = create(() => ({ version: 0 }));

export function passagesLinked() {
	usePassageLinks.setState(({ version }) => ({ version: version + 1 }));
}
