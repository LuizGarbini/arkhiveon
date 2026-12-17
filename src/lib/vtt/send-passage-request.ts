import { showToast } from "@/components/ui/toast";
import { requestPassage } from "./passage-requests";
import { useVTTStore } from "./vtt-store";

/**
 * Pede ao mestre para atravessar uma passagem. Planta e vista 3D usam o mesmo
 * pedido e os mesmos avisos. `onUnavailable` é o ping das mesas cujo banco
 * ainda não guarda pedidos.
 */
export async function sendPassageRequest({
	sceneId,
	tokenId,
	passageId,
	onUnavailable,
}: {
	sceneId: string;
	tokenId: string;
	passageId: string;
	onUnavailable?: () => void;
}) {
	const outcome = await requestPassage(sceneId, tokenId, passageId).catch(
		() => "rejected" as const,
	);
	if (useVTTStore.getState().activeSceneId !== sceneId) return;
	if (outcome === "unavailable" && onUnavailable) {
		onUnavailable();
	} else if (outcome === "sent") {
		showToast("info", { title: "Pedido de passagem enviado" });
	} else {
		showToast("error", {
			title: "Não foi possível pedir a passagem",
			description:
				"Confira a conexão e se a miniatura ainda está perto da entrada.",
		});
	}
}
