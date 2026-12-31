import { useRPGStore } from "@/lib/store";

let stopWaiting: (() => void) | null = null;

function activate(campaignId: string) {
	const state = useRPGStore.getState();
	if (state.activeCampaignId === campaignId) return;
	// Quem não participa fica onde está: a rota mostra o aviso de acesso.
	if (!state.campaigns.some((campaign) => campaign.id === campaignId)) return;
	void state.switchCampaign(campaignId);
}

/**
 * A mesa aberta pelo endereço manda: a campanha dela vira a ativa. Sem isso,
 * quem participa de duas campanhas e entra pelo link, pelo histórico ou por
 * outra aba vê as cenas de uma com as fichas, notas e papéis da outra.
 */
export function enterTableCampaign(campaignId: string) {
	leaveTableCampaign();
	if (useRPGStore.getState().hasLoadedCampaigns) {
		activate(campaignId);
		return;
	}
	// Página aberta direto na mesa: as campanhas ainda estão chegando.
	stopWaiting = useRPGStore.subscribe((state) => {
		if (!state.hasLoadedCampaigns) return;
		leaveTableCampaign();
		activate(campaignId);
	});
}

/** Saiu da mesa antes de as campanhas chegarem: não troca mais nada. */
export function leaveTableCampaign() {
	stopWaiting?.();
	stopWaiting = null;
}
