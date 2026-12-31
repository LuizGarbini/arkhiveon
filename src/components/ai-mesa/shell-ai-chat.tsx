import { useLocation } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState } from "react";
import { canUseMesaAssistant, isVttPath } from "@/lib/ai-mesa/gate";
import { useAuth } from "@/lib/auth";
import { useRPGStore } from "@/lib/store";

// O chat (e as regras de ficha que ele carrega) só baixa para quem tem o
// piloto ligado; o resto do app não paga por ele na entrada.
const VTTAiChat = lazy(() =>
	import("@/components/vtt/vtt-ai-chat").then((m) => ({
		default: m.VTTAiChat,
	})),
);

/**
 * Assistente da mesa no shell logado (fichas, mundo, NPCs…).
 * Mesmo componente/UX do VTT. Usa a campanha ativa do store; sem campanha
 * ativa, fora da allowlist ou sem papel de mestre/editor = nenhuma UI.
 * Em rotas `/vtt` não renderiza: lá o VTT monta o próprio FAB.
 */
export function ShellAiChat() {
	const { pathname } = useLocation();
	const { user } = useAuth();
	const activeCampaignId = useRPGStore((s) => s.activeCampaignId);
	const campaign = useRPGStore((s) =>
		s.activeCampaignId
			? s.campaigns.find((c) => c.id === s.activeCampaignId)
			: undefined,
	);
	const allowedByRole = canUseMesaAssistant(campaign, user?.id);
	const onVtt = isVttPath(pathname);

	const [enabledFor, setEnabledFor] = useState<string | null>(null);
	useEffect(() => {
		let cancelled = false;
		setEnabledFor(null);
		if (!allowedByRole || !activeCampaignId || onVtt) return;
		const campaignId = activeCampaignId;
		// O cliente da IA puxa as regras de proposta de ficha: só quem pode
		// usar o assistente (mestre/editor) chega a baixá-lo.
		void import("@/lib/ai-mesa/client")
			.then((m) => m.fetchMesaPilotEnabled(campaignId))
			.then((enabled) => {
				if (!cancelled && enabled) setEnabledFor(campaignId);
			})
			.catch(() => {});
		return () => {
			cancelled = true;
		};
	}, [activeCampaignId, allowedByRole, onVtt]);

	if (onVtt || !allowedByRole || !activeCampaignId) return null;
	if (enabledFor !== activeCampaignId) return null;

	return (
		<Suspense fallback={null}>
			<VTTAiChat
				key={activeCampaignId}
				campaignId={activeCampaignId}
				campaignName={campaign?.name || "Campanha"}
				placement="fixed"
				clientContext={{ route: pathname }}
			/>
		</Suspense>
	);
}
