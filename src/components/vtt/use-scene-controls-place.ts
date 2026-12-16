import { useRollStore } from "@/lib/vtt/roll-store";

/**
 * Onde ficam os comandos flutuantes da cena. Com o painel de rolagens aberto,
 * eles vão para o lado dele: no canto cobririam os dados e o botão Rolar.
 * A largura acompanha a do painel em vtt-feed-panel.tsx.
 */
export function useSceneControlsPlace(): string {
	const feedOpen = useRollStore((state) => state.panelOpen);
	return feedOpen
		? "right-3 max-w-[calc(100%-1.5rem)] md:right-[calc(min(28rem,100vw-6.5rem)+1.5rem)] md:max-w-[calc(100%-34.5rem)]"
		: "right-3 max-w-[calc(100%-1.5rem)]";
}
